const { getGroupConfig, saveData, reactFail, reactSuccess } = require("./state");
const { renderBox } = require("./ui");

const URL_REGEX = /(https?:\/\/[^\s]+|www\.[^\s]+|chat\.whatsapp\.com\/[A-Za-z0-9]+|t\.me\/[^\s]+|discord\.gg\/[^\s]+)/i;
const BAD_WORDS = [
  "خول", "متناك", "عرص", "شرموط", "شرموطة", "منيك", "قحب", "قحبة", "كلب", "حمار",
  "يلعن", "لعنة", "كس", "طيز", "زب", "احا", "يا عرص", "يا خول", "يا كلب", "يا حمار",
  "fuck", "shit", "bitch", "asshole", "dick", "bastard", "whore", "slut"
];

function cleanDigits(val) {
  return String(val || "").split(":")[0].split("@")[0].replace(/[^\d]/g, "");
}

function containsBadWord(text) {
  const lower = String(text || "").toLowerCase();
  return BAD_WORDS.some((word) => lower.includes(word.toLowerCase()));
}

async function isSenderExempt(sock, chatJid, msg, ownerJid) {
  if (msg.key.fromMe) return true;
  const sender = msg.key.participant || msg.key.remoteJid;
  const senderNum = cleanDigits(sender);
  const ownerNum = cleanDigits(ownerJid);
  if (senderNum && ownerNum && senderNum === ownerNum) return true;
  try {
    const metadata = await sock.groupMetadata(chatJid);
    const botNum = cleanDigits(sock.user?.id);
    const botLid = cleanDigits(sock.user?.lid);
    if (senderNum && ((botNum && senderNum === botNum) || (botLid && senderNum === botLid))) return true;
    const p = metadata.participants.find((item) => {
      const pNum = cleanDigits(item.id);
      const pLid = cleanDigits(item.lid);
      return (senderNum && pNum === senderNum) || (senderNum && pLid === senderNum);
    });
    return Boolean(p && (p.admin === "admin" || p.admin === "superadmin"));
  } catch {
    return false;
  }
}

async function isBotAdminInGroup(sock, chatJid) {
  try {
    const metadata = await sock.groupMetadata(chatJid);
    const botNum = cleanDigits(sock.user?.id);
    const botLid = cleanDigits(sock.user?.lid);
    const p = metadata.participants.find((item) => {
      const pNum = cleanDigits(item.id);
      const pLid = cleanDigits(item.lid);
      return (botNum && pNum === botNum) || (botLid && pLid === botLid);
    });
    return Boolean(p && (p.admin === "admin" || p.admin === "superadmin"));
  } catch {
    return false;
  }
}

async function isSenderGroupAdminOrOwner(sock, chatJid, msg, ownerJid) {
  if (msg.key.fromMe) return true;
  const sender = msg.key.participant || msg.key.remoteJid;
  const senderNum = cleanDigits(sender);
  const ownerNum = cleanDigits(ownerJid);
  if (senderNum && ownerNum && senderNum === ownerNum) return true;
  const metadata = await sock.groupMetadata(chatJid);
  const p = metadata.participants.find((item) => {
    const pNum = cleanDigits(item.id);
    const pLid = cleanDigits(item.lid);
    return (senderNum && pNum === senderNum) || (senderNum && pLid === senderNum);
  });
  return Boolean(p && (p.admin === "admin" || p.admin === "superadmin"));
}

async function handleProtectionCommand({ sock, msg, chatJid, command, ownerJid }) {
  const protectionCmds = [".منع لينكات", ".اسكت لينك", ".منع الفاظ", ".اسكت ألفاظ"];
  if (!protectionCmds.includes(command)) return false;

  if (!chatJid.endsWith("@g.us")) {
    await reactFail(sock, chatJid, msg.key);
    await sock.sendMessage(chatJid, { text: "الأمر ده مخصص للجروبات فقط." }, { quoted: msg });
    return true;
  }

  const allowed = await isSenderGroupAdminOrOwner(sock, chatJid, msg, ownerJid);
  if (!allowed) {
    await reactFail(sock, chatJid, msg.key);
    await sock.sendMessage(chatJid, { text: "الأمر ده للمشرفين فقط." }, { quoted: msg });
    return true;
  }

  const groupCfg = getGroupConfig(chatJid);

  if (command === ".منع لينكات") {
    groupCfg.antiLink = true;
    saveData();
    await reactSuccess(sock, chatJid, msg.key);
    await sock.sendMessage(chatJid, { text: renderBox("حماية الروابط", ["تم تفعيل منع اللينكات في الجروب (5 إنذارات ثم طرد)."]) }, { quoted: msg });
    return true;
  }

  if (command === ".اسكت لينك") {
    groupCfg.antiLink = false;
    groupCfg.warnings = {};
    saveData();
    await reactSuccess(sock, chatJid, msg.key);
    await sock.sendMessage(chatJid, { text: renderBox("حماية الروابط", ["تم إيقاف منع اللينكات والإنذارات في الجروب."]) }, { quoted: msg });
    return true;
  }

  if (command === ".منع الفاظ") {
    groupCfg.antiBadWords = true;
    saveData();
    await reactSuccess(sock, chatJid, msg.key);
    await sock.sendMessage(chatJid, { text: renderBox("حماية الألفاظ", ["تم تفعيل منع الألفاظ المسيئة (5 إنذارات ثم طرد)."]) }, { quoted: msg });
    return true;
  }

  if (command === ".اسكت ألفاظ") {
    groupCfg.antiBadWords = false;
    groupCfg.warnings = {};
    saveData();
    await reactSuccess(sock, chatJid, msg.key);
    await sock.sendMessage(chatJid, { text: renderBox("حماية الألفاظ", ["تم إيقاف منع الألفاظ والإنذارات في الجروب."]) }, { quoted: msg });
    return true;
  }

  return false;
}

async function registerViolationAndMaybeKick({ sock, chatJid, msg, senderJid, senderNum, groupCfg, reasonLabel }) {
  const botAdmin = await isBotAdminInGroup(sock, chatJid);
  if (!botAdmin) {
    await sock.sendMessage(chatJid, { text: "مش هعرف انفذ الامر لاني مش مشرف" }, { quoted: msg });
    return;
  }
  await sock.sendMessage(chatJid, { delete: msg.key }).catch(() => {});
  const keyId = senderNum || senderJid;
  const currentWarnings = Number(groupCfg.warnings[keyId] || 0) + 1;
  groupCfg.warnings[keyId] = currentWarnings;
  saveData();

  if (currentWarnings >= 5) {
    groupCfg.warnings[keyId] = 0;
    saveData();
    await sock.groupParticipantsUpdate(chatJid, [senderJid], "remove").catch(() => {});
    await sock.sendMessage(chatJid, {
      text: renderBox("طرد تلقائي", ["تم طرد العضو بعد وصوله لـ 5 إنذارات (" + reasonLabel + ")."])
    }, { quoted: msg });
  } else {
    await sock.sendMessage(chatJid, {
      text: renderBox("إنذار " + reasonLabel, ["إنذار رقم " + currentWarnings + " من 5."])
    }, { quoted: msg });
  }
}

async function applyGroupProtection({ sock, msg, chatJid, bodyText, ownerJid }) {
  if (!chatJid.endsWith("@g.us") || !bodyText) return false;
  const groupCfg = getGroupConfig(chatJid);
  const senderJid = msg.key.participant || msg.key.remoteJid;
  const senderNum = cleanDigits(senderJid);

  const isMuted = groupCfg.muted.some((m) => cleanDigits(m) === senderNum);
  if (isMuted && !msg.key.fromMe) {
    await sock.sendMessage(chatJid, { delete: msg.key }).catch(() => {});
    return true;
  }

  const exempt = await isSenderExempt(sock, chatJid, msg, ownerJid);
  if (exempt) return false;

  if (groupCfg.antiLink && URL_REGEX.test(bodyText)) {
    await registerViolationAndMaybeKick({ sock, chatJid, msg, senderJid, senderNum, groupCfg, reasonLabel: "لينكات" });
    return true;
  }

  if (groupCfg.antiBadWords && containsBadWord(bodyText)) {
    await registerViolationAndMaybeKick({ sock, chatJid, msg, senderJid, senderNum, groupCfg, reasonLabel: "ألفاظ" });
    return true;
  }

  return false;
}

module.exports = { handleProtectionCommand, applyGroupProtection };
    

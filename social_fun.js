const { state, saveData, getGroupConfig, reactSuccess, reactFail, reactSearch } = require("./state");
const { renderBox } = require("./ui");
const { extractTargetJids, normalizeJid, resolveTargetFromArgsOrMetadata, cleanDigits } = require("./moderation");

const ROAST_LINES = [
  "يبن العرص - وطي العب ف طيزك يكسمك 😍",
  "سموني ليعب من ساعت م لعبت ف طيز كسمك 😍",
  "يبن منيوكه 😍",
  "يبن الاحبه 😍",
  "يبن مرا متناكه 😍",
  "نام علي بطنك يبن فاجره زي م امك نامت علي بطنها امبارح يكسمك 😍",
  "تعالي اعملي بلوجوب يكسمك ولو مش بتعرف اتعلم من امك عملتلي قبل كدا",
  "اسكت يبن ميتين الكلب ي خول يبن الاحبه 😍",
  "يبن شرموطه حطيت فكسمك فوطه 😍",
  "بس يبن لبوع كفايه اللبوه امك لفت مصر كلها عشان تلاقي حد يركبها يبن مركوبه 😍"
];

const JOKES = [
  "مرة واحد بخيل اشترى لمبة موفرة... شغلها نص ساعة وطفّاها عشان يوفّر عمرها.",
  "واحد بيقول لصاحبه: أنا ذاكرت الكتاب كله، قاله: طب افتحه، قاله: ما هو مقفول أهو!",
  "مرة كسلان وقع منه القلم... سابه وقال أما يقع غيره أجيبه معاه."
];

const CHALLENGES = [
  "تحدي 60 ثانية: اكتب اسم 5 دول تبدأ بحرف الميم من غير تعديل.",
  "تحدي الجرأة: اعترف بأغرب أكلة جربتها في حياتك.",
  "تحدي السرعة: اكتب جملة مفيدة من 6 كلمات بدون حرف الألف."
];

function pickRandom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function isOwnerOrSelf(msg, ownerJid) {
  if (msg.key.fromMe) return true;
  const senderNum = cleanDigits(msg.key.participant || msg.key.remoteJid);
  const ownerNum = cleanDigits(ownerJid);
  return Boolean(senderNum && ownerNum && senderNum === ownerNum);
}

function isAllowedInPrivateMode(msg, ownerJid) {
  if (isOwnerOrSelf(msg, ownerJid)) return true;
  const senderNum = cleanDigits(msg.key.participant || msg.key.remoteJid);
  return state.allowedUsers.some((u) => cleanDigits(u) === senderNum);
}

async function handleAutoRoastReply({ sock, msg, chatJid }) {
  const senderJid = msg.key.participant || msg.key.remoteJid;
  const senderNum = cleanDigits(senderJid);
  if (!senderNum) return false;

  if (chatJid.endsWith("@g.us")) {
    const groupCfg = getGroupConfig(chatJid);
    if (!Array.isArray(groupCfg.autoRoastTargets) || !groupCfg.autoRoastTargets.length) return false;
    const matched = groupCfg.autoRoastTargets.some((t) => cleanDigits(t) === senderNum);
    if (!matched) return false;
    await sock.sendMessage(chatJid, { text: pickRandom(ROAST_LINES), mentions: [senderJid] }, { quoted: msg });
    return true;
  }

  const dmMatched = Array.isArray(state.dmRoastTargets) && state.dmRoastTargets.some((t) => cleanDigits(t) === senderNum);
  if (dmMatched) {
    await sock.sendMessage(chatJid, { text: pickRandom(ROAST_LINES), mentions: [senderJid] }, { quoted: msg });
    return true;
  }

  return false;
}

async function handleSocialAndFunCommand({ sock, msg, chatJid, command, argsText, ownerJid }) {
  const startTime = Date.now();
  const isOwner = isOwnerOrSelf(msg, ownerJid);
  const metadata = chatJid.endsWith("@g.us") ? await sock.groupMetadata(chatJid).catch(() => null) : null;

  if (command === ".عام") {
    if (!isOwner) { await reactFail(sock, chatJid, msg.key); return true; }
    state.mode = "public";
    saveData();
    await reactSuccess(sock, chatJid, msg.key);
    await sock.sendMessage(chatJid, { text: renderBox("وضع البوت", ["تم تحويل البوت إلى الوضع العام (.عام)."]) }, { quoted: msg });
    return true;
  }

  if (command === ".خاص") {
    if (!isOwner) { await reactFail(sock, chatJid, msg.key); return true; }
    state.mode = "private";
    saveData();
    await reactSuccess(sock, chatJid, msg.key);
    await sock.sendMessage(chatJid, { text: renderBox("وضع البوت", ["تم تحويل البوت إلى الوضع الخاص (.خاص)."]) }, { quoted: msg });
    return true;
  }

  if (command === ".سماح") {
    if (!isOwner) { await reactFail(sock, chatJid, msg.key); return true; }
    const targets = extractTargetJids(msg, metadata, argsText);
    const target = targets[0] || normalizeJid(argsText);
    if (!target) { await reactFail(sock, chatJid, msg.key); return true; }
    const tNum = cleanDigits(target);
    if (!state.allowedUsers.some((u) => cleanDigits(u) === tNum)) {
      state.allowedUsers.push(target);
      saveData();
    }
    await reactSuccess(sock, chatJid, msg.key);
    await sock.sendMessage(chatJid, { text: renderBox("قائمة السماح", ["تمت إضافة المستخدم إلى قائمة المسموح لهم."]) }, { quoted: msg });
    return true;
  }

  if (command === ".منع") {
    if (!isOwner) { await reactFail(sock, chatJid, msg.key); return true; }
    const targets = extractTargetJids(msg, metadata, argsText);
    const target = targets[0] || normalizeJid(argsText);
    if (!target) { await reactFail(sock, chatJid, msg.key); return true; }
    const tNum = cleanDigits(target);
    state.allowedUsers = state.allowedUsers.filter((u) => cleanDigits(u) !== tNum);
    saveData();
    await reactSuccess(sock, chatJid, msg.key);
    await sock.sendMessage(chatJid, { text: renderBox("قائمة السماح", ["تمت إزالة المستخدم من قائمة المسموح لهم."]) }, { quoted: msg });
    return true;
  }

  if (state.mode === "private" && !isAllowedInPrivateMode(msg, ownerJid)) {
    await reactFail(sock, chatJid, msg.key);
    return true;
  }

  if (command === "حاله البوت") {
    await reactSearch(sock, chatJid, msg.key);
    const uptimeSec = Math.floor(process.uptime());
    const groupCfg = chatJid.endsWith("@g.us") ? getGroupConfig(chatJid) : null;
    await sock.sendMessage(chatJid, {
      text: renderBox("حالة البوت", [
        "الوضع الحالي: " + (state.mode === "private" ? "خاص" : "عام"),
        "مدة التشغيل: " + uptimeSec + " ثانية",
        "المسموح لهم في الخاص: " + state.allowedUsers.length,
        "الملاحظات المسجلة: " + Object.keys(state.notes).length,
        groupCfg ? "منع اللينكات: " + (groupCfg.antiLink ? "مفعل" : "معطل") : "المحادثة: خاص",
        groupCfg ? "منع الألفاظ: " + (groupCfg.antiBadWords ? "مفعل" : "معطل") : "أهداف الخاص: " + state.dmRoastTargets.length
      ])
    }, { quoted: msg });
    return true;
  }

  if (command === ".بنج" || command === ".تست") {
    const latency = Date.now() - startTime;
    await reactSuccess(sock, chatJid, msg.key);
    await sock.sendMessage(chatJid, {
      text: renderBox(command === ".بنج" ? "بنج" : "اختبار الاتصال", ["البوت شغال بكفاءة.", "زمن الاستجابة: " + latency + "ms"])
    }, { quoted: msg });
    return true;
  }

  if (command === ".منشن" || command === ".منشن ادمن") {
    if (!chatJid.endsWith("@g.us")) { await reactFail(sock, chatJid, msg.key); return true; }
    await reactSearch(sock, chatJid, msg.key);
    const members = command === ".منشن ادمن"
      ? (metadata?.participants || []).filter((p) => p.admin === "admin" || p.admin === "superadmin").map((p) => p.id)
      : (metadata?.participants || []).map((p) => p.id);
    const mentionsText = members.map((jid) => "@" + cleanDigits(jid)).join(" ");
    const extra = argsText ? argsText + "\n\n" : "";
    await sock.sendMessage(chatJid, {
      text: renderBox(command === ".منشن ادمن" ? "منشن الأدمنية" : "منشن الجماعة", [extra + mentionsText]),
      mentions: members
    }, { quoted: msg });
    return true;
  }

  if (command === ".رقمه") {
    await reactSearch(sock, chatJid, msg.key);
    const targets = extractTargetJids(msg, metadata, argsText);
    const target = targets[0] || resolveTargetFromArgsOrMetadata(argsText, metadata) || normalizeJid(argsText);
    if (!target) { await reactFail(sock, chatJid, msg.key); return true; }
    await reactSuccess(sock, chatJid, msg.key);
    await sock.sendMessage(chatJid, { text: renderBox("معلومات الرقم", ["الرقم: +" + cleanDigits(target)]) }, { quoted: msg });
    return true;
  }

  if (command === ".متصلين") {
    if (!chatJid.endsWith("@g.us")) { await reactFail(sock, chatJid, msg.key); return true; }
    await reactSearch(sock, chatJid, msg.key);
    const list = (metadata?.participants || []).map((p) => "• " + (p.notify || p.username || cleanDigits(p.id)));
    await sock.sendMessage(chatJid, {
      text: renderBox("أعضاء الجروب (" + (metadata?.participants?.length || 0) + ")", list.slice(0, 35))
    }, { quoted: msg });
    return true;
  }

  if (command === ".سجل") {
    const parts = argsText.trim().split(/\s+/);
    const noteName = (parts[0] || "").replace(/^\.+/, "");
    const noteValue = parts.slice(1).join(" ").trim();
    if (!noteName || !noteValue) { await reactFail(sock, chatJid, msg.key); return true; }
    state.notes[noteName] = noteValue;
    saveData();
    await reactSuccess(sock, chatJid, msg.key);
    await sock.sendMessage(chatJid, { text: renderBox("حفظ ملاحظة", ["تم حفظ الأمر ." + noteName + " بنجاح."]) }, { quoted: msg });
    return true;
  }

  if (command.startsWith(".")) {
    const noteName = command.slice(1);
    if (noteName && Object.prototype.hasOwnProperty.call(state.notes, noteName)) {
      await reactSuccess(sock, chatJid, msg.key);
      await sock.sendMessage(chatJid, { text: state.notes[noteName] }, { quoted: msg });
      return true;
    }
  }

  if (command === ".اشتم" || command === "اشتم") {
    const targets = extractTargetJids(msg, metadata, argsText);
    const target = targets[0] || resolveTargetFromArgsOrMetadata(argsText, metadata) || normalizeJid(argsText);

    if (!chatJid.endsWith("@g.us")) {
      if (target) {
        const tNum = cleanDigits(target);
        if (!state.dmRoastTargets.some((x) => cleanDigits(x) === tNum)) {
          state.dmRoastTargets.push(target);
          saveData();
        }
        await sock.sendMessage(target, { text: pickRandom(ROAST_LINES) });
        await reactSuccess(sock, chatJid, msg.key);
        return true;
      }
      await sock.sendMessage(chatJid, { text: pickRandom(ROAST_LINES) }, { quoted: msg });
      return true;
    }

    const groupCfg = getGroupConfig(chatJid);
    if (target) {
      const tNum = cleanDigits(target);
      if (!groupCfg.autoRoastTargets.some((x) => cleanDigits(x) === tNum)) {
        groupCfg.autoRoastTargets.push(target);
        saveData();
      }
      await sock.sendMessage(chatJid, { text: pickRandom(ROAST_LINES), mentions: [target] }, { quoted: msg });
      return true;
    }

    await sock.sendMessage(chatJid, { text: pickRandom(ROAST_LINES) }, { quoted: msg });
    return true;
  }

  if (command === ".اشتم شات") {
    const targets = extractTargetJids(msg, metadata, argsText);
    const target = targets[0] || resolveTargetFromArgsOrMetadata(argsText, metadata) || normalizeJid(argsText);
    if (!target) { await reactFail(sock, chatJid, msg.key); return true; }
    await sock.sendMessage(target, { text: pickRandom(ROAST_LINES) });
    await reactSuccess(sock, chatJid, msg.key);
    return true;
  }

  if (command === ".ايقاف") {
    const targets = extractTargetJids(msg, metadata, argsText);
    const target = targets[0] || resolveTargetFromArgsOrMetadata(argsText, metadata) || normalizeJid(argsText);

    if (chatJid.endsWith("@g.us")) {
      const groupCfg = getGroupConfig(chatJid);
      if (target) {
        const tNum = cleanDigits(target);
        groupCfg.autoRoastTargets = groupCfg.autoRoastTargets.filter((x) => cleanDigits(x) !== tNum);
      } else {
        groupCfg.autoRoastTargets = [];
      }
    } else if (target) {
      const tNum = cleanDigits(target);
      state.dmRoastTargets = state.dmRoastTargets.filter((x) => cleanDigits(x) !== tNum);
    } else {
      state.dmRoastTargets = [];
    }

    saveData();
    await reactSuccess(sock, chatJid, msg.key);
    await sock.sendMessage(chatJid, { text: renderBox("إيقاف القصف", ["تم إيقاف الرد التلقائي على الهدف."]) }, { quoted: msg });
    return true;
  }

  if (command === ".ترفيه") {
    await sock.sendMessage(chatJid, { text: renderBox("ركن الترفيه", ["الأوامر المتاحة: .نكته ، .حظ ، .تحدي"]) }, { quoted: msg });
    return true;
  }

  if (command === ".نكته") {
    await sock.sendMessage(chatJid, { text: renderBox("نكتة", [pickRandom(JOKES)]) }, { quoted: msg });
    return true;
  }

  if (command === ".حظ") {
    const pct = Math.floor(Math.random() * 101);
    await sock.sendMessage(chatJid, { text: renderBox("نسبة الحظ", ["حظك اليوم: " + pct + "%"]) }, { quoted: msg });
    return true;
  }

  if (command === ".تحدي") {
    await sock.sendMessage(chatJid, { text: renderBox("تحدي اليوم", [pickRandom(CHALLENGES)]) }, { quoted: msg });
    return true;
  }

  return false;
}

module.exports = { handleSocialAndFunCommand, handleAutoRoastReply };
  

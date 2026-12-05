const fs = require("fs");
const path = require("path");

const DATA_FILE = path.join(__dirname, "bot_data.json");

const defaultData = {
  mode: "public",
  allowedUsers: [],
  notes: {},
  groups: {},
  dmRoastTargets: []
};

function loadData() {
  try {
    if (!fs.existsSync(DATA_FILE)) {
      fs.writeFileSync(DATA_FILE, JSON.stringify(defaultData, null, 2), "utf8");
      return JSON.parse(JSON.stringify(defaultData));
    }
    const raw = JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
    return {
      mode: raw.mode === "private" ? "private" : "public",
      allowedUsers: Array.isArray(raw.allowedUsers) ? raw.allowedUsers : [],
      notes: raw.notes && typeof raw.notes === "object" ? raw.notes : {},
      groups: raw.groups && typeof raw.groups === "object" ? raw.groups : {},
      dmRoastTargets: Array.isArray(raw.dmRoastTargets) ? raw.dmRoastTargets : []
    };
  } catch {
    return JSON.parse(JSON.stringify(defaultData));
  }
}

let state = loadData();

function saveData() {
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(state, null, 2), "utf8");
  } catch {}
}

function getGroupConfig(groupJid) {
  if (!state.groups[groupJid]) {
    state.groups[groupJid] = {
      antiLink: false,
      antiBadWords: false,
      warnings: {},
      muted: [],
      autoRoastTargets: []
    };
    saveData();
  } else {
    const g = state.groups[groupJid];
    g.antiLink = Boolean(g.antiLink);
    g.antiBadWords = Boolean(g.antiBadWords);
    g.warnings = g.warnings && typeof g.warnings === "object" ? g.warnings : {};
    g.muted = Array.isArray(g.muted) ? g.muted : [];
    g.autoRoastTargets = Array.isArray(g.autoRoastTargets) ? g.autoRoastTargets : [];
  }
  return state.groups[groupJid];
}

async function reactSuccess(sock, chatJid, key) {
  if (key) await sock.sendMessage(chatJid, { react: { text: "✅", key } }).catch(() => {});
}

async function reactFail(sock, chatJid, key) {
  if (key) await sock.sendMessage(chatJid, { react: { text: "❌", key } }).catch(() => {});
}

async function reactSearch(sock, chatJid, key) {
  if (key) await sock.sendMessage(chatJid, { react: { text: "🔎", key } }).catch(() => {});
}

module.exports = {
  state,
  saveData,
  getGroupConfig,
  reactSuccess,
  reactFail,
  reactSearch
};
      

const fs = require('node:fs');
const path = require('node:path');

// Every Discord server gets its own settings file.
// This prevents changing/replacing bot files from wiping another server's config.
const DATA_DIR = path.join(__dirname, '..', 'data');
const SERVERS_DIR = path.join(DATA_DIR, 'servers');
const LEGACY_FILE = path.join(__dirname, '..', 'settings.json');

const DEFAULTS = {
  prefix: '!',
  logChannelId: null,
  logsEnabled: false,
  autoroleIds: [],
  autoresponders: {},
  welcomeChannelId: null,
  welcomeMessage: 'Welcome {user} to **{server}**! 🎉',
  welcomeImage: null,
  leaveChannelId: null,
  leaveMessage: 'Goodbye {user} from **{server}**! We are now **{count}** members.',
  leaveImage: null,
  warnings: [],
  ticketCategories: [],
  ticketSupportRoleIds: [],
  ticketSupportUserIds: [],
  selfRoles: { panels: [] },
  automod: { enabled: false, words: [], links: false, invites: false, caps: false, spam: false, mentionSpam: false, duplicates: false, deleteMessage: true, timeoutMinutes: 0, ignoredChannelIds: [], ignoredRoleIds: [] },
  security: {
    antiNuke: false,
    antiLink: false,
    antiBot: false,
    antiNukeBypassUsers: [],
    antiNukeBypassRoles: [],
    antiLinkBypassUsers: [],
    antiLinkBypassRoles: [],
    antiLinkBypassChannels: []
  }
};

function ensureDirs() {
  fs.mkdirSync(SERVERS_DIR, { recursive: true });
}

function cloneDefaults() {
  return JSON.parse(JSON.stringify(DEFAULTS));
}

function normalize(current = {}) {
  return {
    ...cloneDefaults(),
    ...current,
    autoroleIds: Array.isArray(current.autoroleIds) ? current.autoroleIds : (current.autoroleId ? [current.autoroleId] : []),
    security: {
      ...cloneDefaults().security,
      ...(current.security || {}),
      antiNukeBypassUsers: Array.isArray(current.security?.antiNukeBypassUsers) ? current.security.antiNukeBypassUsers : [],
      antiNukeBypassRoles: Array.isArray(current.security?.antiNukeBypassRoles) ? current.security.antiNukeBypassRoles : [],
      antiLinkBypassUsers: Array.isArray(current.security?.antiLinkBypassUsers) ? current.security.antiLinkBypassUsers : [],
      antiLinkBypassRoles: Array.isArray(current.security?.antiLinkBypassRoles) ? current.security.antiLinkBypassRoles : [],
      antiLinkBypassChannels: Array.isArray(current.security?.antiLinkBypassChannels) ? current.security.antiLinkBypassChannels : []
    },
    automod: { ...cloneDefaults().automod, ...(current.automod || {}),
      ignoredChannelIds: Array.isArray(current.automod?.ignoredChannelIds) ? current.automod.ignoredChannelIds : [],
      ignoredRoleIds: Array.isArray(current.automod?.ignoredRoleIds) ? current.automod.ignoredRoleIds : []
    },
    ticketCategories: Array.isArray(current.ticketCategories) ? current.ticketCategories : [],
    selfRoles: { panels: Array.isArray(current.selfRoles?.panels) ? current.selfRoles.panels : [] },
    autoresponders: { ...(current.autoresponders || {}) }
  };
}

function serverFile(guildId) {
  return path.join(SERVERS_DIR, `${String(guildId)}.json`);
}

function migrateLegacyGuild(guildId) {
  if (!fs.existsSync(LEGACY_FILE)) return null;
  try {
    const old = JSON.parse(fs.readFileSync(LEGACY_FILE, 'utf8'));
    const value = old?.guilds?.[String(guildId)];
    return value ? normalize(value) : null;
  } catch {
    return null;
  }
}

function getGuildSettings(guildId) {
  ensureDirs();
  const file = serverFile(guildId);
  let current = null;

  if (fs.existsSync(file)) {
    try { current = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { current = null; }
  }

  // One-time migration from the old shared settings.json.
  if (!current) current = migrateLegacyGuild(guildId);
  const normalized = normalize(current || {});
  fs.writeFileSync(file, JSON.stringify(normalized, null, 2));
  return normalized;
}

function updateGuildSettings(guildId, changes = {}) {
  ensureDirs();
  const current = getGuildSettings(guildId);
  const next = normalize({ ...current, ...changes });
  if (Object.prototype.hasOwnProperty.call(changes, 'autoresponders')) {
    next.autoresponders = { ...(changes.autoresponders || {}) };
  }
  fs.writeFileSync(serverFile(guildId), JSON.stringify(next, null, 2));
  return next;
}

// Kept for compatibility with older modules.
function loadSettings() {
  ensureDirs();
  const guilds = {};
  for (const file of fs.readdirSync(SERVERS_DIR).filter(f => f.endsWith('.json'))) {
    try {
      const id = file.slice(0, -5);
      guilds[id] = normalize(JSON.parse(fs.readFileSync(path.join(SERVERS_DIR, file), 'utf8')));
    } catch {}
  }
  return { guilds };
}

function saveSettings(settings = {}) {
  ensureDirs();
  for (const [guildId, value] of Object.entries(settings.guilds || {})) {
    fs.writeFileSync(serverFile(guildId), JSON.stringify(normalize(value), null, 2));
  }
}

function removeGuildPrefix(guildId) {
  return updateGuildSettings(guildId, { prefix: DEFAULTS.prefix });
}

module.exports = { loadSettings, saveSettings, getGuildSettings, updateGuildSettings, removeGuildPrefix, DEFAULTS, DATA_DIR, SERVERS_DIR };

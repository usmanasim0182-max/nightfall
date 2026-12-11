const fs = require('node:fs');
const path = require('node:path');

const FILE = path.join(__dirname, '..', 'analytics.json');

function load() {
  if (!fs.existsSync(FILE)) fs.writeFileSync(FILE, JSON.stringify({ guilds: {}, totals: {} }, null, 2));
  try {
    const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    data.guilds ??= {};
    data.totals ??= {};
    return data;
  } catch {
    return { guilds: {}, totals: {} };
  }
}

function save(data) {
  fs.writeFileSync(FILE, JSON.stringify(data, null, 2));
}

function guildStats(guildId) {
  const data = load();
  data.guilds[guildId] ??= { messages: 0, commands: {}, moderation: 0, tickets: 0, startedAt: Date.now() };
  return { data, stats: data.guilds[guildId] };
}

function increment(guildId, key, amount = 1) {
  if (!guildId) return;
  const { data, stats } = guildStats(guildId);
  stats[key] = (stats[key] || 0) + amount;
  data.totals[key] = (data.totals[key] || 0) + amount;
  save(data);
}

function command(guildId, name) {
  if (!guildId) return;
  const { data, stats } = guildStats(guildId);
  stats.commands[name] = (stats.commands[name] || 0) + 1;
  data.totals.commands ??= {};
  data.totals.commands[name] = (data.totals.commands[name] || 0) + 1;
  save(data);
}

function topCommands(guildId, limit = 5) {
  const { stats } = guildStats(guildId);
  return Object.entries(stats.commands || {}).sort((a, b) => b[1] - a[1]).slice(0, limit);
}

module.exports = { load, increment, command, topCommands };

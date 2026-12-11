const fs = require("node:fs");
const path = require("node:path");

const FILE = path.join(__dirname, "..", "no_prefix.json");

function ensure() {
  if (!fs.existsSync(FILE)) fs.writeFileSync(FILE, JSON.stringify({ users: {} }, null, 2));
}

function loadRaw() {
  ensure();
  try { return JSON.parse(fs.readFileSync(FILE, "utf8")) || { users: {} }; }
  catch { return { users: {} }; }
}

function normalize(data) {
  if (Array.isArray(data.users)) {
    return data.users.map(v => {
      if (typeof v === "string") return { id: String(v), expiresAt: null };
      return { id: String(v?.id || ""), expiresAt: v?.expiresAt ? Number(v.expiresAt) : null };
    }).filter(e => e.id);
  }
  if (data.users && typeof data.users === "object") {
    return Object.entries(data.users).map(([id, value]) => ({
      id: String(id),
      expiresAt: value?.expiresAt ? Number(value.expiresAt) : null
    }));
  }
  return [];
}

function loadEntries() { return normalize(loadRaw()); }

function saveEntries(entries) {
  const users = {};
  for (const entry of entries) users[String(entry.id)] = { expiresAt: entry.expiresAt ?? null };
  const tmp = `${FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify({ users }, null, 2));
  fs.renameSync(tmp, FILE);
}

function ownerIds() {
  return new Set(String(process.env.OWNER_IDS || process.env.OWNER_ID || "")
    .split(",").map(x => x.trim()).filter(Boolean));
}
function isOwner(userId) { return ownerIds().has(String(userId)); }

function cleanup() {
  const now = Date.now();
  const entries = loadEntries();
  const active = entries.filter(e => !e.expiresAt || e.expiresAt > now);
  if (active.length !== entries.length) saveEntries(active);
  return active;
}

function has(userId) {
  if (isOwner(userId)) return true;
  return cleanup().some(e => e.id === String(userId));
}

function grant(userId, expiresAt = null) {
  const entries = cleanup().filter(e => e.id !== String(userId));
  entries.push({ id: String(userId), expiresAt: expiresAt ? Number(expiresAt) : null });
  saveEntries(entries);
}

function revoke(userId) {
  saveEntries(cleanup().filter(e => e.id !== String(userId)));
}

function list() { return cleanup(); }

function formatDuration(input) {
  if (!input) return { expiresAt: null, label: "Lifetime" };
  const m = String(input).trim().toLowerCase().match(/^(\d+)(h|d|m|y)$/);
  if (!m || Number(m[1]) < 1) return null;
  const amount = Number(m[1]);
  const multipliers = { h: 3600000, d: 86400000, m: 30 * 86400000, y: 365 * 86400000 };
  const expiresAt = Date.now() + amount * multipliers[m[2]];
  const unitNames = { h: "hour", d: "day", m: "month", y: "year" };
  return { expiresAt, label: `${amount} ${unitNames[m[2]]}${amount === 1 ? "" : "s"}` };
}

module.exports = { list, has, grant, revoke, isOwner, ownerIds, formatDuration };

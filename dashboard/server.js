const express = require("express");
const path = require("node:path");
const crypto = require("node:crypto");
const {
  ChannelType,
  PermissionFlagsBits,
  EmbedBuilder,
  ActionRowBuilder,
  StringSelectMenuBuilder
} = require("discord.js");
const { getGuildSettings, updateGuildSettings } = require("../utils/settings");
const { increment } = require("../utils/analytics");

const app = express();
const sessions = new Map();
const PORT = Number(process.env.PORT || 20055);
const CLIENT_ID = process.env.CLIENT_ID || global.__nightfallClient?.user?.id || "";
const CLIENT_SECRET = process.env.CLIENT_SECRET || "";
const PUBLIC_URL = String(process.env.PUBLIC_URL || "").replace(/\/+$/, "");

app.use(express.json({ limit: "1mb" }));
app.use(express.static(__dirname));

function baseUrl(req) {
  return PUBLIC_URL || `${req.protocol}://${req.get("host")}`;
}
function redirectUri(req) {
  return `${baseUrl(req)}/api/auth/callback`;
}
function cookieName() { return "nightfall_session"; }
function setSession(res, id) {
  res.setHeader("Set-Cookie", `${cookieName()}=${id}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${7 * 86400}`);
}
function clearSession(res) {
  res.setHeader("Set-Cookie", `${cookieName()}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
}
function getSession(req) {
  const raw = req.headers.cookie || "";
  const m = raw.match(/(?:^|;\s*)nightfall_session=([^;]+)/);
  if (!m) return null;
  const s = sessions.get(m[1]);
  if (!s || s.expires < Date.now()) {
    sessions.delete(m[1]);
    return null;
  }
  s.expires = Date.now() + 7 * 86400000;
  return s;
}
function requireAuth(req, res, next) {
  const s = getSession(req);
  if (!s) return res.status(401).json({ error: "Not authenticated" });
  req.session = s;
  next();
}
function ensureOAuth(res) {
  if (!CLIENT_ID || !CLIENT_SECRET) {
    res.status(500).json({
      error: "Dashboard OAuth is not configured. Add CLIENT_ID, CLIENT_SECRET and PUBLIC_URL to .env."
    });
    return false;
  }
  return true;
}
async function discord(pathname, options = {}) {
  const headers = { ...(options.headers || {}) };
  const r = await fetch(`https://discord.com/api/v10${pathname}`, { ...options, headers });
  const text = await r.text();
  let data;
  try { data = JSON.parse(text); } catch { data = { raw: text }; }
  if (!r.ok) throw new Error(data?.message || `Discord API ${r.status}`);
  return data;
}
function botGuild(guildId) {
  return global.__nightfallClient?.guilds?.cache?.get(String(guildId));
}
function manageableGuilds(userGuilds) {
  const MANAGE_GUILD = 0x20, ADMINISTRATOR = 0x8;
  return userGuilds.filter(g =>
    (Number(g.permissions) & (MANAGE_GUILD | ADMINISTRATOR)) !== 0 &&
    botGuild(g.id)
  );
}
async function requireGuildAccess(req, res, next) {
  try {
    const gs = await discord("/users/@me/guilds", {
      headers: { Authorization: `Bearer ${req.session.accessToken}` }
    });
    if (!manageableGuilds(gs).some(g => g.id === req.params.id)) {
      return res.status(403).json({ error: "You do not have permission to manage this server." });
    }
    next();
  } catch (e) {
    res.status(502).json({ error: e.message });
  }
}
function publicGuild(g) {
  return {
    id: g.id,
    name: g.name,
    icon: g.icon ? `https://cdn.discordapp.com/icons/${g.id}/${g.icon}.png?size=128` : null,
    manage: true
  };
}
function channelData(guild) {
  return [...guild.channels.cache.values()]
    .filter(c => [
      ChannelType.GuildText,
      ChannelType.GuildCategory,
      ChannelType.GuildAnnouncement,
      ChannelType.GuildVoice
    ].includes(c.type))
    .map(c => ({ id: c.id, name: c.name, type: String(c.type), topic: c.topic || "" }));
}
function roleData(guild) {
  return [...guild.roles.cache.values()]
    .sort((a, b) => b.position - a.position)
    .map(r => ({ id: r.id, name: r.name, managed: r.managed, position: r.position }));
}
function memberData(guild) {
  return [...guild.members.cache.values()]
    .map(m => ({ id: m.id, tag: m.user.tag || m.user.username, bot: m.user.bot }));
}
function openTickets(guild) {
  return [...guild.channels.cache.values()]
    .filter(c => c.type === ChannelType.GuildText && String(c.topic || "").includes("ticketCreator:"))
    .map(c => ({ id: c.id, name: c.name, topic: c.topic || "" }));
}
function detail(guild) {
  const settings = getGuildSettings(guild.id);
  return {
    guild: {
      id: guild.id,
      name: guild.name,
      icon: guild.iconURL?.({ extension: "png", size: 256 }) || null,
      members: guild.memberCount || guild.members.cache.size,
      channels: guild.channels.cache.size,
      roles: guild.roles.cache.size
    },
    settings,
    members: memberData(guild),
    channelList: channelData(guild),
    roleList: roleData(guild),
    tickets: openTickets(guild)
  };
}

app.get("/api/auth/me", (req, res) => {
  const s = getSession(req);
  if (!s) return res.json({ authenticated: false });
  res.json({ authenticated: true, user: s.user });
});
app.get("/api/auth/login", (req, res) => {
  if (!ensureOAuth(res)) return;
  const state = crypto.randomBytes(24).toString("hex");
  sessions.set(`oauth:${state}`, { expires: Date.now() + 10 * 60 * 1000 });
  const params = new URLSearchParams({
    client_id: CLIENT_ID,
    response_type: "code",
    redirect_uri: redirectUri(req),
    scope: "identify guilds",
    state
  });
  res.redirect(`https://discord.com/oauth2/authorize?${params.toString()}`);
});
app.get("/api/auth/callback", async (req, res) => {
  if (!ensureOAuth(res)) return;
  const state = String(req.query.state || "");
  const marker = sessions.get(`oauth:${state}`);
  sessions.delete(`oauth:${state}`);
  if (!marker || marker.expires < Date.now()) return res.status(400).send("Invalid or expired OAuth state.");
  const code = String(req.query.code || "");
  if (!code) return res.status(400).send("Discord did not return an authorization code.");

  try {
    const body = new URLSearchParams({
      client_id: CLIENT_ID,
      client_secret: CLIENT_SECRET,
      grant_type: "authorization_code",
      code,
      redirect_uri: redirectUri(req)
    });
    const token = await discord("/oauth2/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body
    });
    const user = await discord("/users/@me", {
      headers: { Authorization: `Bearer ${token.access_token}` }
    });
    const sessionId = crypto.randomBytes(32).toString("hex");
    sessions.set(sessionId, {
      accessToken: token.access_token,
      user,
      expires: Date.now() + 7 * 86400000
    });
    setSession(res, sessionId);
    res.redirect("/");
  } catch (e) {
    res.status(502).send(`Discord login failed: ${e.message}`);
  }
});
app.get("/api/auth/logout", (req, res) => {
  const s = getSession(req);
  if (s) {
    for (const [id, value] of sessions) if (value === s) sessions.delete(id);
  }
  clearSession(res);
  res.redirect("/");
});

app.get("/api/status", requireAuth, (req, res) => {
  const c = global.__nightfallClient;
  res.json({
    online: !!c?.isReady?.(),
    bot: c?.user ? { username: c.user.tag, id: c.user.id } : null
  });
});
app.get("/api/guilds", requireAuth, async (req, res) => {
  try {
    const gs = await discord("/users/@me/guilds", {
      headers: { Authorization: `Bearer ${req.session.accessToken}` }
    });
    res.json(manageableGuilds(gs).map(publicGuild));
  } catch (e) {
    res.status(502).json({ error: e.message });
  }
});

app.use("/api/guilds/:id", requireAuth, requireGuildAccess);
function dashboardGuild(req, res) {
  const g = botGuild(req.params.id);
  if (!g) {
    res.status(404).json({ error: "Bot is not in this server." });
    return null;
  }
  return g;
}

app.get("/api/guilds/:id/manage", async (req, res) => {
  try {
    const g = dashboardGuild(req, res);
    if (!g) return;
    await g.members.fetch().catch(() => {});
    res.json(detail(g));
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});
app.post("/api/guilds/:id/settings", async (req, res) => {
  const g = dashboardGuild(req, res); if (!g) return;
  updateGuildSettings(g.id, { prefix: String(req.body.prefix || "!").slice(0, 5) });
  res.json({ ok: true });
});
app.post("/api/guilds/:id/autoroles", async (req, res) => {
  const g = dashboardGuild(req, res); if (!g) return;
  const ids = Array.isArray(req.body.roleIds) ? req.body.roleIds.map(String) : [];
  updateGuildSettings(g.id, { autoroleIds: ids });
  res.json({ ok: true });
});
app.post("/api/guilds/:id/autoresponders", async (req, res) => {
  const g = dashboardGuild(req, res); if (!g) return;
  const s = getGuildSettings(g.id);
  const ar = { ...(s.autoresponders || {}) };
  const trigger = String(req.body.trigger || "").trim().toLowerCase();
  if (!trigger) return res.status(400).json({ error: "Trigger required" });
  if (req.body.action === "delete") delete ar[trigger];
  else ar[trigger] = String(req.body.reply || "");
  updateGuildSettings(g.id, { autoresponders: ar });
  res.json({ ok: true });
});
app.post("/api/guilds/:id/automod", async (req, res) => {
  const g = dashboardGuild(req, res); if (!g) return;
  const s = getGuildSettings(g.id);
  updateGuildSettings(g.id, {
    automod: {
      ...s.automod,
      enabled: !!req.body.enabled,
      words: Array.isArray(req.body.words) ? req.body.words.slice(0, 200) : [],
      links: !!req.body.links,
      invites: !!req.body.invites,
      caps: !!req.body.caps,
      deleteMessage: req.body.deleteMessage !== false,
      timeoutMinutes: Math.max(0, Math.min(60, Number(req.body.timeoutMinutes) || 0))
    }
  });
  res.json({ ok: true });
});
app.post("/api/guilds/:id/moderation", async (req, res) => {
  try {
    const g = dashboardGuild(req, res); if (!g) return;
    const m = await g.members.fetch(String(req.body.userId));
    const reason = String(req.body.reason || "Dashboard action").slice(0, 500);
    switch (req.body.action) {
      case "warn": {
        const s = getGuildSettings(g.id);
        updateGuildSettings(g.id, {
          warnings: [...(s.warnings || []), { userId: m.id, reason, at: new Date().toISOString() }]
        });
        break;
      }
      case "timeout": await m.timeout(10 * 60 * 1000, reason); break;
      case "kick": await m.kick(reason); break;
      case "ban": await m.ban({ reason }); break;
      default: return res.status(400).json({ error: "Unknown moderation action" });
    }
    increment(g.id, "moderation");
    res.json({ ok: true });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});
app.post("/api/guilds/:id/tickets/categories", async (req, res) => {
  const g = dashboardGuild(req, res); if (!g) return;
  const cats = Array.isArray(req.body.categories) ? req.body.categories.slice(0, 25) : [];
  updateGuildSettings(g.id, { ticketCategories: cats });
  res.json({ ok: true });
});
function ticketPanel(settings, title, description) {
  const cats = Array.isArray(settings.ticketCategories) ? settings.ticketCategories.slice(0, 25) : [];
  if (!cats.length) return null;
  const menu = new StringSelectMenuBuilder()
    .setCustomId("ticket_select")
    .setPlaceholder("Select a ticket type...")
    .setMinValues(1)
    .setMaxValues(1)
    .addOptions(cats.map(x => ({
      label: String(x.label || "Support").slice(0, 100),
      description: String(x.description || "Create a ticket").slice(0, 100),
      value: String(x.id),
      ...(x.emoji ? { emoji: String(x.emoji).slice(0, 32) } : {})
    })));
  return {
    embeds: [
      new EmbedBuilder()
        .setColor(0x7c3aed)
        .setTitle(String(title || "🎫 NightFall Support").slice(0, 256))
        .setDescription(String(description || "Select the reason for your ticket below.").slice(0, 4096))
    ],
    components: [new ActionRowBuilder().addComponents(menu)]
  };
}
app.post("/api/guilds/:id/tickets/panel", async (req, res) => {
  try {
    const g = dashboardGuild(req, res); if (!g) return;
    const panel = ticketPanel(
      getGuildSettings(g.id),
      req.body.title,
      req.body.description
    );
    if (!panel) return res.status(400).json({ error: "No ticket categories configured." });
    const ch = g.channels.cache.get(String(req.body.channelId));
    if (!ch || !ch.isTextBased?.()) return res.status(400).json({ error: "Invalid channel." });
    const msg = await ch.send(panel);
    res.json({ ok: true, url: msg.url });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});
app.post("/api/guilds/:id/tickets/close", async (req, res) => {
  try {
    const g = dashboardGuild(req, res); if (!g) return;
    const ch = g.channels.cache.get(String(req.body.channelId));
    if (!ch) return res.status(404).json({ error: "Ticket not found." });
    await ch.delete("Ticket closed from NightFall dashboard");
    res.json({ ok: true });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});
app.post("/api/guilds/:id/channel", async (req, res) => {
  try {
    const g = dashboardGuild(req, res); if (!g) return;
    if (req.body.action !== "delete") return res.status(400).json({ error: "Unknown action" });
    const c = g.channels.cache.get(String(req.body.id));
    if (!c) return res.status(404).json({ error: "Channel not found" });
    await c.delete("Deleted from NightFall dashboard");
    res.json({ ok: true });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});
app.post("/api/guilds/:id/role", async (req, res) => {
  try {
    const g = dashboardGuild(req, res); if (!g) return;
    if (req.body.action !== "delete") return res.status(400).json({ error: "Unknown action" });
    const r = g.roles.cache.get(String(req.body.id));
    if (!r || r.managed) return res.status(400).json({ error: "Role cannot be deleted." });
    await r.delete("Deleted from NightFall dashboard");
    res.json({ ok: true });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

function startDashboard(client) {
  global.__nightfallClient = client;
  const server = app.listen(PORT, "0.0.0.0", () =>
    console.log(`🌐 Dashboard running on port ${PORT}`)
  );
  return server;
}
module.exports = { startDashboard };

// Load .env without requiring the external dotenv package.

// Node 20+ provides process.loadEnvFile; keep a small fallback for compatibility.
try {
  if (typeof process.loadEnvFile === "function") {
    process.loadEnvFile(".env");
  } else {
    const envPath = require("node:path").join(process.cwd(), ".env");
    if (require("node:fs").existsSync(envPath)) {
      for (const line of require("node:fs").readFileSync(envPath, "utf8").split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("#")) continue;
        const eq = trimmed.indexOf("=");
        if (eq < 1) continue;
        const key = trimmed.slice(0, eq).trim();
        let value = trimmed.slice(eq + 1).trim();
        if ((value.startsWith("\"") && value.endsWith("\"")) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
        if (process.env[key] === undefined) process.env[key] = value;
      }
    }
  }
} catch (err) {
  console.warn("⚠️ Could not load .env:", err.message);
}

const {
  Client,
  Collection,
  GatewayIntentBits,
  Partials,
  EmbedBuilder,
  PermissionFlagsBits,
  Events,
  ActivityType,
  REST,
  AuditLogEvent,
  ChannelType,
  ButtonBuilder,
  ButtonStyle,
  ActionRowBuilder,
  Routes
} = require("discord.js");
const fs = require("node:fs");
const path = require("node:path");
const { sendLog } = require("./utils/logger");
const { handlePrefixMessage } = require("./utils/prefix");
const { increment, command: trackCommand } = require("./utils/analytics");
const welcomeCommand = require("./commands/welcome");
const musicCommand = require("./commands/music");
const { startDashboard } = require("./dashboard/server");
const { getGuildSettings } = require("./utils/settings");

process.env.TOKEN = process.env.TOKEN || process.env.DISCORD_TOKEN;
if (!process.env.TOKEN) throw new Error("TOKEN/DISCORD_TOKEN is missing from .env");


const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMessageReactions,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildModeration
  ],
  partials: [Partials.Channel, Partials.Message, Partials.Reaction, Partials.User]
});

client.commands = new Collection();
global.__NIGHTFALL_CLIENT = client;

// Initialize the Lavalink music system. The music module handles only SoundCloud playback.
if (typeof musicCommand.init === "function") musicCommand.init(client);

startDashboard(client);

const commandDir = path.join(__dirname, "commands");
for (const file of fs.readdirSync(commandDir).filter(f => f.endsWith(".js"))) {
  const command = require(path.join(commandDir, file));
  if (command?.data?.name) client.commands.set(command.data.name, command);
}

client.once(Events.ClientReady, async readyClient => {
  console.log(`✅ ${readyClient.user.tag} is online!`);
  console.log(`🌐 Servers: ${readyClient.guilds.cache.size}`);

  // Initialize Lavalink after Discord is ready so the manager knows the bot user ID.
  try {
    const lavalink = musicCommand.getLavalink();
    await lavalink.init({ ...readyClient.user });
    console.log("🎵 Lavalink music system initialized.");
    await musicCommand.reconnect247Guilds();
  } catch (error) {
    console.warn(`⚠️ Lavalink initialization failed: ${error?.message || error}`);
  }

  const updateWatchingPresence = () => {
    if (!readyClient.user) return;
    // Music module sets the current song activity while playing.
    if (readyClient.user.presence?.activities?.some(a => String(a.name || "").startsWith("🎵 "))) return;
    readyClient.user.setPresence({
      status: 'dnd',
      activities: [{ name: `${readyClient.guilds.cache.size} servers`, type: ActivityType.Watching }]
    });
  };
  updateWatchingPresence();
  setInterval(updateWatchingPresence, 5000).unref();

  // Guild emoji caches are kept updated by Discord.js gateway events.
  // Avoid polling every guild every 2 seconds: repeated REST fetches can
  // trigger rate limits and make commands intermittently stop responding.

  // NightFall uses guild-scoped slash commands for fast updates.
  // Clear the global list so an older global deployment cannot duplicate every command.
  const commandData = [...client.commands.values()].map(c => c.data.toJSON());
  try {
    const rest = new REST({ version: "10" }).setToken(process.env.TOKEN);
    await rest.put(Routes.applicationCommands(readyClient.user.id), { body: [] });
    console.log("🧹 Cleared stale global slash commands.");
  } catch (error) {
    console.warn(`⚠️ Could not clear global slash commands: ${error?.message || error}`);
  }
  for (const guild of readyClient.guilds.cache.values()) {
    try {
      await guild.commands.set(commandData);
      console.log(`✅ Commands synced: ${guild.name}`);
    } catch (error) {
      console.warn(`⚠️ Could not sync commands in ${guild.name}: ${error?.message || error}`);
    }
  }
});


// -------------------- Security runtime state --------------------
const destructiveActions = new Set([
  AuditLogEvent.MemberKick,
  AuditLogEvent.MemberBanAdd,
  AuditLogEvent.ChannelDelete,
  AuditLogEvent.RoleDelete,
  AuditLogEvent.WebhookDelete
].filter(v => v !== undefined));
const securityActions = new Map();
const pendingBotApprovals = new Map();

function securityOwner(guild, userId) {
  if (String(guild.ownerId) === String(userId)) return true;
  return String(process.env.OWNER_IDS || '').split(',').map(x => x.trim()).includes(String(userId));
}
function hasSecurityBypass(guild, userId, type) {
  const settings = getGuildSettings(guild.id);
  const security = settings.security || {};
  const member = guild.members.cache.get(String(userId));
  if (type === 'antiNuke') {
    if (security.antiNukeBypassUsers?.map(String).includes(String(userId))) return true;
    if (member && member.roles.cache.some(r => security.antiNukeBypassRoles?.map(String).includes(String(r.id)))) return true;
  }
  if (type === 'antiLink') {
    if (security.antiLinkBypassUsers?.map(String).includes(String(userId))) return true;
    if (member && member.roles.cache.some(r => security.antiLinkBypassRoles?.map(String).includes(String(r.id)))) return true;
  }
  return false;
}
function securityExempt(guild, userId) {
  return securityOwner(guild, userId) || hasSecurityBypass(guild, userId, 'antiNuke');
}
function pushSecurityAction(guildId, executorId, action) {
  const key = `${guildId}:${executorId}:${action}`;
  const now = Date.now();
  const list = (securityActions.get(key) || []).filter(t => now - t < 10000);
  list.push(now);
  securityActions.set(key, list);
  return list.length;
}
async function neutralizeExecutor(guild, executorId, reason) {
  if (!executorId || securityExempt(guild, executorId) || executorId === guild.client.user.id) return false;
  const member = await guild.members.fetch(executorId).catch(() => null);
  if (!member) return false;
  const me = guild.members.me;
  if (me?.permissions.has(PermissionFlagsBits.ManageRoles)) {
    for (const role of member.roles.cache.values()) {
      if (role.id === guild.id || role.managed) continue;
      if (me.roles.highest.position > role.position) await member.roles.remove(role, `NightFall Anti-Nuke: ${reason}`).catch(() => {});
    }
  }
  if (member.bannable && me?.permissions.has(PermissionFlagsBits.BanMembers)) {
    await member.ban({ reason: `NightFall Anti-Nuke: ${reason}` }).catch(() => {});
    return true;
  }
  if (member.kickable && me?.permissions.has(PermissionFlagsBits.KickMembers)) {
    await member.kick(`NightFall Anti-Nuke: ${reason}`).catch(() => {});
    return true;
  }
  return false;
}
function splitDiscord(text, max = 1900) {
  const value = String(text || '').trim();
  if (!value) return ['I could not generate a response.'];
  const out = [];
  for (let i = 0; i < value.length; i += max) out.push(value.slice(i, i + max));
  return out.slice(0, 4);
}

client.on(Events.InteractionCreate, async interaction => {
  try {
    if (interaction.isAutocomplete()) {
      const command = client.commands.get(interaction.commandName);
      if (command?.autocomplete) await command.autocomplete(interaction);
      else await interaction.respond([]);
      return;
    }

    if (interaction.isButton()) {
      const parts = String(interaction.customId || '').split(':');
      if (parts[0] === 'nf_accept_bot') {
        const guild = interaction.guild;
        const botId = parts[2];
        if (!guild || String(interaction.user.id) !== String(guild.ownerId)) {
          return interaction.reply({ content: '❌ Only the server owner can approve this bot.', flags: 64 });
        }
        const pending = pendingBotApprovals.get(`${guild.id}:${botId}`);
        if (pending) {
          clearTimeout(pending.timer);
          pendingBotApprovals.delete(`${guild.id}:${botId}`);
        }
        const channel = interaction.channel;
        await interaction.update({ content: `✅ **${botId}** was approved by ${interaction.user}. The bot may stay in the server.`, components: [] }).catch(() => {});
        setTimeout(() => channel?.delete('NightFall Anti-Bot approval complete').catch(() => {}), 3000);
        return;
      }
    }

    if (interaction.isChatInputCommand()) {
      trackCommand(interaction.guild?.id, interaction.commandName);
      const moderationCommands = new Set(["ban", "unban", "kick", "timeout", "rto", "warn"]);
      if (interaction.guild && moderationCommands.has(interaction.commandName)) increment(interaction.guild.id, "moderation");
      const command = client.commands.get(interaction.commandName);
      if (!command) return;
      if (!interaction.guild && !["help", "botinserver"].includes(interaction.commandName)) {
        return interaction.reply({ content: "❌ This command can only be used inside a server.", flags: 64 });
      }
      await command.execute(interaction);
      return;
    }

    if (interaction.isButton() || interaction.isStringSelectMenu()) {
      const help = client.commands.get("help");
      if (interaction.isButton() && help?.handleButton && await help.handleButton(interaction)) return;
      const ticket = client.commands.get("ticket");
      if (ticket?.handleButton) await ticket.handleButton(interaction);
    }
  } catch (error) {
    console.error("Interaction error:", error);
    const payload = { content: "❌ Something went wrong.", flags: 64 };
    if (interaction.replied || interaction.deferred) {
      await interaction.followUp(payload).catch(() => {});
    } else {
      await interaction.reply(payload).catch(() => {});
    }
  }
});


client.on(Events.MessageReactionAdd, async (reaction, user) => {
  if (user.bot) return;
  try {
    if (reaction.partial) await reaction.fetch();
    if (reaction.message?.partial) await reaction.message.fetch();
    const guild = reaction.message.guild;
    if (!guild) return;
    const settings = getGuildSettings(guild.id);
    const entry = (settings.selfRoles?.panels || []).find(x =>
      String(x.messageId) === String(reaction.message.id) &&
      String(x.emoji) === String(reaction.emoji.toString ? reaction.emoji.toString() : (reaction.emoji.id ? `<:${reaction.emoji.name}:${reaction.emoji.id}>` : reaction.emoji.name))
    );
    const fallback = entry || (settings.selfRoles?.panels || []).find(x =>
      String(x.messageId) === String(reaction.message.id) &&
      String(x.emoji) === String(reaction.emoji.name)
    );
    if (!fallback) return;
    const role = guild.roles.cache.get(String(fallback.roleId));
    const member = await guild.members.fetch(user.id).catch(() => null);
    if (!role || role.managed || !member) return;
    const me = guild.members.me;
    if (!me?.permissions.has(PermissionFlagsBits.ManageRoles) || role.position >= me.roles.highest.position) return;
    await member.roles.add(role, "NightFall reaction self role").catch(() => {});
  } catch (e) { console.warn("Self-role add failed:", e?.message || e); }
});

client.on(Events.MessageReactionRemove, async (reaction, user) => {
  if (user.bot) return;
  try {
    if (reaction.partial) await reaction.fetch();
    if (reaction.message?.partial) await reaction.message.fetch();
    const guild = reaction.message.guild;
    if (!guild) return;
    const settings = getGuildSettings(guild.id);
    const entry = (settings.selfRoles?.panels || []).find(x =>
      String(x.messageId) === String(reaction.message.id) &&
      (String(x.emoji) === String(reaction.emoji.name) ||
       String(x.emoji) === String(reaction.emoji.toString ? reaction.emoji.toString() : (reaction.emoji.id ? `<:${reaction.emoji.name}:${reaction.emoji.id}>` : "")))
    );
    if (!entry) return;
    const role = guild.roles.cache.get(String(entry.roleId));
    const member = await guild.members.fetch(user.id).catch(() => null);
    if (role && member) await member.roles.remove(role, "NightFall reaction self role removed").catch(() => {});
  } catch (e) { console.warn("Self-role remove failed:", e?.message || e); }
});


client.on(Events.GuildAuditLogEntryCreate, async (entry, guild) => {
  try {
    const settings = getGuildSettings(guild.id);
    if (!settings.security?.antiNuke) return;
    const action = entry.action;
    if (!destructiveActions.has(action)) return;
    const executorId = entry.executorId;
    if (!executorId || securityExempt(guild, executorId)) return;

    const count = pushSecurityAction(guild.id, executorId, action);
    const threshold = (action === AuditLogEvent.MemberKick || action === AuditLogEvent.MemberBanAdd) ? 3 : 2;
    if (count < threshold) return;

    const label = action === AuditLogEvent.MemberKick ? 'mass kicks' : action === AuditLogEvent.MemberBanAdd ? 'mass bans' : 'destructive server changes';
    const acted = await neutralizeExecutor(guild, executorId, `${label} detected (${count} actions in 10 seconds)`);
    await sendLog(guild, {
      title: '🚨 NightFall Anti-Nuke Triggered',
      color: 0xff0000,
      fields: [
        { name: 'Executor', value: `<@${executorId}> (${executorId})` },
        { name: 'Detection', value: `${label} — ${count} actions / 10s` },
        { name: 'Response', value: acted ? 'Executor neutralized (ban/kick + role removal).' : 'Could not fully neutralize executor; check my role/permissions.' }
      ]
    }).catch(() => {});
    securityActions.delete(`${guild.id}:${executorId}:${action}`);
  } catch (e) {
    console.warn('Anti-Nuke audit handler failed:', e?.message || e);
  }
});

client.on(Events.GuildMemberAdd, async member => {
  const settings = getGuildSettings(member.guild.id);

  if (member.user.bot && settings.security?.antiBot) {
    const me = member.guild.members.me;
    if (me?.permissions.has(PermissionFlagsBits.ManageChannels)) {
      const owner = await member.guild.fetchOwner().catch(() => null);
      const channel = await member.guild.channels.create({
        name: `bot-approval-${member.user.username}`.toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 90),
        type: ChannelType.GuildText,
        topic: `NightFall Anti-Bot approval for ${member.id}`,
        permissionOverwrites: [
          { id: member.guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
          { id: member.guild.members.me.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ManageChannels] },
          ...(owner ? [{ id: owner.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages] }] : [])
        ]
      }).catch(() => null);
      if (channel) {
        const button = new ButtonBuilder().setCustomId(`nf_accept_bot:${member.guild.id}:${member.id}`).setLabel('Accept Bot').setStyle(ButtonStyle.Success);
        const row = new ActionRowBuilder().addComponents(button);
        await channel.send({ content: `🤖 **Bot approval required**\n\n**Bot:** ${member.user.tag} (<@${member.id}>)\nThe server owner has **5 minutes** to approve this bot. If it is not approved, NightFall will attempt to kick it automatically.`, components: [row] }).catch(() => {});
        const key = `${member.guild.id}:${member.id}`;
        const timer = setTimeout(async () => {
          pendingBotApprovals.delete(key);
          const fresh = await member.guild.members.fetch(member.id).catch(() => null);
          if (fresh) await fresh.kick('NightFall Anti-Bot: owner did not approve within 5 minutes').catch(() => {});
          await channel.send('⏰ Approval window expired. The bot was not approved.').catch(() => {});
          setTimeout(() => channel.delete('NightFall Anti-Bot approval timeout').catch(() => {}), 3000);
        }, 5 * 60 * 1000);
        pendingBotApprovals.set(key, { timer, channelId: channel.id });
      }
    }
  }

  const roleIds = Array.isArray(settings.autoroleIds) ? settings.autoroleIds : (settings.autoroleId ? [settings.autoroleId] : []);
  if (roleIds.length) {
    const me = member.guild.members.me;
    const roles = roleIds.map(id => member.guild.roles.cache.get(id)).filter(r => r && !r.managed && me && r.position < me.roles.highest.position);
    if (roles.length && me.permissions.has(PermissionFlagsBits.ManageRoles)) await member.roles.add(roles, "Autorole").catch(() => {});
  }

  if (settings.welcomeChannelId) {
    await welcomeCommand.sendWelcome(member.guild, member.user).catch(() => {});
  }
});

client.on(Events.GuildMemberRemove, async member => {
  if (member.user?.bot) return;
  const settings = getGuildSettings(member.guild.id);
  if (settings.leaveChannelId) {
    await welcomeCommand.sendLeave(member.guild, member.user).catch(() => {});
  }
});

// Lightweight in-memory counters for Auto Mod. They reset when the bot restarts.
const automodSpam = new Map();
const automodDuplicate = new Map();
const AUTOMOD_SPAM_WINDOW = 8000;
const AUTOMOD_DUPLICATE_WINDOW = 12000;

function automodIsExempt(message, automod) {
  if (!message.member) return true;
  if (message.member.permissions.has(PermissionFlagsBits.Administrator) ||
      message.member.permissions.has(PermissionFlagsBits.ManageMessages) ||
      message.member.permissions.has(PermissionFlagsBits.ManageGuild)) return true;
  if (automod.ignoredChannelIds?.includes(message.channel.id)) return true;
  if (message.member.roles.cache.some(role => automod.ignoredRoleIds?.includes(role.id))) return true;
  return false;
}

function escaped(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function blockedWordHit(content, words) {
  const normalized = String(content || '').toLowerCase();
  for (const raw of Array.isArray(words) ? words : []) {
    const word = String(raw || '').trim().toLowerCase();
    if (!word) continue;
    // Whole-word matching for single words, normal substring matching for phrases.
    if (/^\S+$/.test(word)) {
      try {
        if (new RegExp(`(^|[^a-z0-9])${escaped(word)}($|[^a-z0-9])`, 'i').test(normalized)) return word;
      } catch {}
    } else if (normalized.includes(word)) return word;
  }
  return null;
}

function cleanupAutomodMaps(now = Date.now()) {
  for (const [key, entries] of automodSpam) {
    const fresh = entries.filter(t => now - t < AUTOMOD_SPAM_WINDOW);
    if (fresh.length) automodSpam.set(key, fresh); else automodSpam.delete(key);
  }
  for (const [key, entry] of automodDuplicate) {
    if (now - entry.at >= AUTOMOD_DUPLICATE_WINDOW) automodDuplicate.delete(key);
  }
}

client.on(Events.MessageCreate, async message => {
  if (message.author.bot || !message.guild) return;

  increment(message.guild.id, "messages");
  const settings = getGuildSettings(message.guild.id);
  const automod = settings.automod || {};

  if (automod.enabled && !automodIsExempt(message, automod)) {
    const content = message.content.trim();
    const now = Date.now();
    cleanupAutomodMaps(now);
    let reason = null;

    const word = blockedWordHit(content, automod.words);
    if (word) reason = `Blocked word: ${word}`;

    if (!reason && automod.invites && /(discord\.gg\/|discord(?:app)?\.com\/invite\/)/i.test(content)) {
      reason = "Discord invites are not allowed";
    }

    if (!reason && automod.links && /(?:https?:\/\/|www\.)/i.test(content)) {
      reason = "External links are not allowed";
    }

    if (!reason && automod.caps) {
      const letters = content.replace(/[^a-z]/gi, "");
      const upper = (content.match(/[A-Z]/g) || []).length;
      if (letters.length >= 12 && upper / letters.length >= 0.80) reason = "Excessive caps";
    }

    if (!reason && automod.mentionSpam) {
      const mentionCount = message.mentions.users.size + message.mentions.roles.size + (message.mentions.everyone ? 5 : 0);
      if (mentionCount >= 6) reason = `Mention spam (${mentionCount} mentions)`;
    }

    const userKey = `${message.guild.id}:${message.author.id}`;
    if (!reason && automod.spam) {
      const history = automodSpam.get(userKey) || [];
      history.push(now);
      automodSpam.set(userKey, history.filter(t => now - t < AUTOMOD_SPAM_WINDOW));
      if (history.length >= 5) reason = "Message spam (5+ messages in 8 seconds)";
    }

    if (!reason && automod.duplicates && content.length >= 3) {
      const normalized = content.toLowerCase().replace(/\s+/g, " ");
      const previous = automodDuplicate.get(userKey);
      if (previous && previous.content === normalized) {
        previous.count += 1;
        previous.at = now;
      } else {
        automodDuplicate.set(userKey, { content: normalized, count: 1, at: now });
      }
      const current = automodDuplicate.get(userKey);
      if (current?.content === normalized && current.count >= 3) reason = "Repeated duplicate messages";
    }

    if (reason) {
      if (automod.deleteMessage !== false) await message.delete().catch(() => {});
      const timeoutMinutes = Math.max(0, Math.min(60, Number(automod.timeoutMinutes) || 0));
      if (timeoutMinutes > 0 && message.member?.moderatable) {
        await message.member.timeout(timeoutMinutes * 60000, `NightFall Auto Mod: ${reason}`).catch(() => {});
      }

      const notice = await message.channel.send({
        content: `${message.author}, your message was removed by **NightFall Auto Mod**. **Reason:** ${reason}`
      }).catch(() => null);
      if (notice) setTimeout(() => notice.delete().catch(() => {}), 5000);

      await sendLog(message.guild, {
        title: "🛡️ Auto Mod Action",
        color: 0xff4444,
        fields: [
          { name: "User", value: `${message.author.tag} (${message.author.id})` },
          { name: "Channel", value: `${message.channel}` },
          { name: "Reason", value: reason.slice(0, 1000) }
        ]
      }).catch(() => {});
      return;
    }
  }

  // Server-wide Anti-Link (admins/moderators are exempt).
  if (settings.security?.antiLink && message.member && !hasSecurityBypass(message.guild, message.author.id, 'antiLink') && !settings.security?.antiLinkBypassChannels?.map(String).includes(String(message.channel.id)) && !message.member.permissions.has(PermissionFlagsBits.ManageMessages) && !message.member.permissions.has(PermissionFlagsBits.ManageGuild)) {
    if (/(?:https?:\/\/|www\.|discord\.gg\/|discord(?:app)?\.com\/invite\/)/i.test(message.content)) {
      await message.delete().catch(() => {});
      const notice = await message.channel.send({ content: `${message.author}, links are disabled in this server.` }).catch(() => null);
      if (notice) setTimeout(() => notice.delete().catch(() => {}), 4000);
      return;
    }
  }

  const trigger = message.content.trim().toLowerCase();
  const response = settings.autoresponders?.[trigger];
  if (response) await message.reply(response).catch(() => {});

  await handlePrefixMessage(message, client).catch(error => {
    console.error("Prefix command error:", error);
  });
});


client.login(process.env.TOKEN).catch(error => {
  console.error("❌ Discord login failed:", error?.message || error);
  process.exitCode = 1;
});

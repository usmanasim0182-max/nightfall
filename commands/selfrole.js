const { SlashCommandBuilder, PermissionFlagsBits, ChannelType, EmbedBuilder, ActionRowBuilder, StringSelectMenuBuilder } = require("discord.js");
const { getGuildSettings, updateGuildSettings } = require("../utils/settings");

function panels(settings) {
  return Array.isArray(settings.selfRoles?.panels) ? settings.selfRoles.panels : [];
}
function emojiKey(emoji) {
  return String(emoji || "").trim();
}
function parseCustomEmoji(emoji) {
  const m = String(emoji || '').trim().match(/^<a?:([A-Za-z0-9_]+):(\d{15,25})>$/);
  return m ? { name: m[1], id: m[2], animated: String(emoji).startsWith('<a:') } : null;
}

function validUnicodeEmoji(emoji) {
  const value = String(emoji || '').trim();
  if (!value || value.length > 32) return false;
  // Discord supports multi-code-point Unicode emoji (variation selectors,
  // skin tones, ZWJ sequences and flags), so don't require a single code point.
  return /\p{Extended_Pictographic}/u.test(value) || /\p{Emoji_Presentation}/u.test(value);
}

async function resolveEmoji(guild, input) {
  const raw = String(input || "").trim();
  if (!raw) return null;

  // Unicode emoji: accept normal emoji, ZWJ sequences, flags, skin tones, etc.
  const custom = parseCustomEmoji(raw);
  if (!custom) return validUnicodeEmoji(raw) ? raw : null;

  // IMPORTANT: custom emojis do NOT have to belong to this guild.
  // Discord allows bots to use external emojis when the bot/channel has
  // the Use External Emojis permission. Do not check guild.emojis here.
  // The old implementation incorrectly rejected every external emoji.
  return `<${custom.animated ? 'a' : ''}:${custom.name}:${custom.id}>`;
}

const data = new SlashCommandBuilder()
  .setName("selfrole")
  .setDescription("Manage reaction self roles")
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles.toString())
  .addSubcommand(s => s.setName("add").setDescription("Add a reaction role to a panel")
    .addStringOption(o => o.setName("messageid").setDescription("Message ID of the self-role panel").setRequired(true))
    .addStringOption(o => o.setName("emoji").setDescription("Emoji users react with").setRequired(true).setAutocomplete(true))
    .addRoleOption(o => o.setName("role").setDescription("Role to give/remove").setRequired(true))
    .addChannelOption(o => o.setName("channel").setDescription("Channel containing the panel message (recommended)").addChannelTypes(ChannelType.GuildText)))
  .addSubcommand(s => s.setName("remove").setDescription("Remove a reaction role")
    .addStringOption(o => o.setName("messageid").setDescription("Panel message ID").setRequired(true))
    .addStringOption(o => o.setName("emoji").setDescription("Emoji to remove").setRequired(true)))
  .addSubcommand(s => s.setName("list").setDescription("List configured reaction roles"))
  .addSubcommand(s => s.setName("panel").setDescription("Create a self-role panel")
    .addChannelOption(o => o.setName("channel").setDescription("Channel for the panel").addChannelTypes(ChannelType.GuildText).setRequired(true))
    .addStringOption(o => o.setName("title").setDescription("Panel title"))
    .addStringOption(o => o.setName("description").setDescription("Panel description")));

async function autocomplete(i) {
  if (i.options.getSubcommand() !== "add") return i.respond([]);
  const query = String(i.options.getString("emoji") || "").toLowerCase();
  const matches = i.guild.emojis.cache
    .filter(e => !query || e.name.toLowerCase().includes(query))
    .first(25)
    .map(e => ({ name: `${e.animated ? "✨ " : ""}${e.name}`, value: e.toString() }));
  return i.respond(matches);
}

async function execute(i) {
  // Defer immediately so Discord never shows "Application did not respond" while we fetch/test the message.
  if (!i.deferred && !i.replied) await i.deferReply({ flags: 64 });
  const reply = (payload) => i.editReply(typeof payload === "string" ? { content: payload } : payload);
  const settings = getGuildSettings(i.guild.id);
  const current = panels(settings);

  if (i.options.getSubcommand() === "add") {
    const messageId = i.options.getString("messageid", true);
    const emojiInput = emojiKey(i.options.getString("emoji", true));
    const role = i.options.getRole("role", true);
    const me = i.guild.members.me;
    const emoji = await resolveEmoji(i.guild, emojiInput);
    if (!emoji) return reply({ content: "❌ Invalid emoji. Use a normal Unicode emoji or a Discord custom emoji such as <:name:ID> / <a:name:ID>.", flags: 64 });
    if (role.managed || !me?.permissions.has(PermissionFlagsBits.ManageRoles) || role.position >= me.roles.highest.position)
      return reply({ content: "❌ I cannot assign that role. It must be below my highest role and I need Manage Roles.", flags: 64 });

    // Never scan every channel: that causes many REST requests, rate limits and
    // eventually makes Discord interactions appear to stop responding. Use the
    // selected channel, or the command channel when no channel is supplied.
    const channel = i.options.getChannel("channel") || i.channel;
    let message = null;
    if (channel?.isTextBased?.()) {
      message = await channel.messages.fetch(messageId).catch(() => null);
    }
    if (!message) return reply({ content: "❌ Panel message not found in that channel. Select the channel containing the panel in `/selfrole add`, then try again.", flags: 64 });

    // Test the actual reaction before saving the configuration. This prevents
    // broken self-roles when Discord rejects the emoji or the bot lacks a permission.
    try {
      await message.react(emoji);
    } catch (error) {
      const reason = String(error?.message || "Discord rejected the reaction");
      return reply({ content: `❌ I couldn't add that emoji reaction. **Other-server emojis are supported**, but Discord may require **Use External Emojis** and **Add Reactions** here.\n\n> ${reason.slice(0, 180)}`, flags: 64 });
    }

    const next = current.filter(x => !(String(x.messageId) === messageId && String(x.emoji) === emoji));
    next.push({ messageId, channelId: message.channel.id, emoji, roleId: role.id });
    updateGuildSettings(i.guild.id, { selfRoles: { panels: next } });
    return reply({ content: `✅ ${emoji} → ${role} self role configured. React to that message to get/remove the role.`, flags: 64 });
  }

  if (i.options.getSubcommand() === "remove") {
    const messageId = i.options.getString("messageid", true);
    const emoji = emojiKey(i.options.getString("emoji", true));
    const next = current.filter(x => !(String(x.messageId) === messageId && String(x.emoji) === emoji));
    updateGuildSettings(i.guild.id, { selfRoles: { panels: next } });
    return reply({ content: `✅ Removed ${emoji} self role from message ${messageId}.`, flags: 64 });
  }

  if (i.options.getSubcommand() === "list") {
    if (!current.length) return reply({ content: "No reaction self roles are configured.", flags: 64 });
    const text = current.map(x => `${x.emoji} → <@&${x.roleId}> (message \`${x.messageId}\`)`).join("\n");
    return i.editReply({ embeds: [new EmbedBuilder().setColor(0x5865f2).setTitle("🎭 Reaction Self Roles").setDescription(text.slice(0, 4000))], flags: 64 });
  }

  const channel = i.options.getChannel("channel", true);
  const title = i.options.getString("title") || "🎭 Self Roles";
  const description = i.options.getString("description") || "React below to get a role. Remove your reaction to remove the role.";
  const msg = await channel.send({ embeds: [new EmbedBuilder().setColor(0x5865f2).setTitle(title).setDescription(description)] });
  return reply({ content: `✅ Self-role panel created: ${msg.url}\nMessage ID: \`${msg.id}\`\nNow use \`/selfrole add\` with that message ID.`, flags: 64 });
}

module.exports = { data, execute, autocomplete, panels };

const {
  SlashCommandBuilder, PermissionFlagsBits, ChannelType, PermissionsBitField,
  ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder,
  StringSelectMenuBuilder
} = require("discord.js");
const { getGuildSettings, updateGuildSettings } = require("../utils/settings");
const { sendLog } = require("../utils/logger");
const { increment } = require("../utils/analytics");

function panelCategories(settings) {
  return (Array.isArray(settings.ticketCategories) ? settings.ticketCategories : []).slice(0, 25);
}

function configuredSupportRoles(settings) {
  return Array.isArray(settings.ticketSupportRoleIds) ? settings.ticketSupportRoleIds : [];
}

function ticketConfigFromId(settings, id) {
  return panelCategories(settings).find(x => String(x.id) === String(id));
}

function ticketIdFromTopic(topic) {
  const m = String(topic || "").match(/ticketType:([^;]+)/);
  return m ? m[1] : null;
}
function creatorFromTopic(topic) {
  const m = String(topic || "").match(/ticketCreator:(\d{17,20})/);
  return m ? m[1] : null;
}
function isTicketChannel(channel) {
  return !!channel && String(channel.topic || "").includes("ticketCreator:");
}

const data = new SlashCommandBuilder()
  .setName("ticket")
  .setDescription("NightFall ticket system")
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels.toString())
  .addSubcommand(s => s.setName("panel").setDescription("Send the ticket panel in this channel"))
  .addSubcommand(s => s.setName("setup")
    .setDescription("Add an existing Discord category as a ticket type")
    .addChannelOption(o => o.setName("category").setDescription("Existing Discord category").addChannelTypes(ChannelType.GuildCategory).setRequired(true))
    .addStringOption(o => o.setName("label").setDescription("Ticket type name")))
  .addSubcommand(s => s.setName("role")
    .setDescription("Set the staff role that can access all tickets")
    .addRoleOption(o => o.setName("role").setDescription("Staff/support role").setRequired(true)))
  .addSubcommand(s => s.setName("add").setDescription("Add a user to this ticket")
    .addUserOption(o => o.setName("user").setDescription("User").setRequired(true)))
  .addSubcommand(s => s.setName("remove").setDescription("Remove a user from this ticket")
    .addUserOption(o => o.setName("user").setDescription("User").setRequired(true)));

async function buildPanel(settings) {
  const categories = panelCategories(settings);
  if (!categories.length) return null;
  const menu = new StringSelectMenuBuilder()
    .setCustomId("ticket_select")
    .setPlaceholder("Select a ticket type...")
    .setMinValues(1).setMaxValues(1)
    .addOptions(categories.map(x => ({
      label: String(x.label || "Support").slice(0, 100),
      description: String(x.description || "Create a ticket").slice(0, 100),
      value: String(x.id),
      ...(x.emoji ? { emoji: String(x.emoji).slice(0, 32) } : {})
    })));
  return {
    embeds: [new EmbedBuilder().setColor(0x5865f2).setTitle("🎫 NightFall Support")
      .setDescription("Select the reason for your ticket below.")],
    components: [new ActionRowBuilder().addComponents(menu)]
  };
}

async function createTicket(interaction, config) {
  const guild = interaction.guild;
  const me = guild.members.me;
  const category = guild.channels.cache.get(String(config.categoryId));
  if (!category || category.type !== ChannelType.GuildCategory)
    return interaction.editReply("❌ The configured ticket category is invalid or deleted.");
  if (!me?.permissions.has(PermissionFlagsBits.ManageChannels))
    return interaction.editReply("❌ I need **Manage Channels** permission.");

  const settings = getGuildSettings(guild.id);
  const existing = guild.channels.cache.find(c => creatorFromTopic(c.topic) === interaction.user.id);
  if (existing) return interaction.editReply(`❌ You already have an open ticket: ${existing}`);

  const supportRoleIds = new Set(configuredSupportRoles(settings));
  for (const id of (config.supportRoleIds || [])) supportRoleIds.add(String(id));

  const overwrites = [
    { id: guild.id, deny: [PermissionsBitField.Flags.ViewChannel] },
    { id: interaction.user.id, allow: [
      PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.SendMessages,
      PermissionsBitField.Flags.ReadMessageHistory, PermissionsBitField.Flags.AttachFiles
    ]},
    { id: me.id, allow: [
      PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.SendMessages,
      PermissionsBitField.Flags.ReadMessageHistory, PermissionsBitField.Flags.ManageChannels,
      PermissionsBitField.Flags.ManageMessages
    ]}
  ];

  for (const roleId of supportRoleIds) {
    const role = guild.roles.cache.get(String(roleId));
    if (!role || role.managed) continue;
    overwrites.push({
      id: role.id,
      allow: [PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.SendMessages,
        PermissionsBitField.Flags.ReadMessageHistory, PermissionsBitField.Flags.ManageMessages]
    });
  }

  const base = String(config.label || "ticket").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 24) || "ticket";
  const username = String(interaction.user.username || "user").toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 20) || "user";

  try {
    const channel = await guild.channels.create({
      name: `${base}-${username}`.slice(0, 100),
      type: ChannelType.GuildText,
      parent: category.id,
      topic: `ticketCreator:${interaction.user.id};ticketType:${config.id};ticketLabel:${config.label}`,
      permissionOverwrites: overwrites
    });

    increment(guild.id, "tickets");
    const supportMentions = [...supportRoleIds]
      .map(id => guild.roles.cache.get(String(id)))
      .filter(role => role && !role.managed)
      .map(role => role.toString());
    await channel.send({
      content: [interaction.user.toString(), ...supportMentions].join(" "),
      allowedMentions: { users: [interaction.user.id], roles: supportMentions.map(x => x.replace(/[^0-9]/g, "")) },
      embeds: [new EmbedBuilder().setColor(0x5865f2)
        .setTitle(`${config.emoji || "🎫"} ${config.label || "Support Ticket"}`)
        .setDescription(config.description || "Please describe your issue. Staff will assist you shortly.")
        .setFooter({ text: "NightFall • Ticket System" })],
      components: [new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId("ticket_claim_button").setLabel("Claim").setEmoji("🙋").setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId("ticket_close_button").setLabel("Close Ticket").setEmoji("🔒").setStyle(ButtonStyle.Danger)
      )]
    });
    await sendLog(guild, { title: "🎫 Ticket Created", color: 0x5865f2,
      fields: [{ name: "User", value: `${interaction.user.tag} (${interaction.user.id})` },
        { name: "Type", value: String(config.label || "Ticket") }, { name: "Channel", value: channel.toString() }] }).catch(() => {});
    return interaction.editReply(`🎫 Ticket created: ${channel}`);
  } catch (e) {
    console.error("NightFall ticket creation error:", e);
    return interaction.editReply(`❌ Ticket creation failed: ${e.message}`);
  }
}

async function execute(i) {
  const sub = i.options.getSubcommand();
  const settings = getGuildSettings(i.guild.id);

  if (sub === "setup") {
    const category = i.options.getChannel("category", true);
    const label = i.options.getString("label") || category.name;
    const id = `ticket_${category.id}`;
    const next = [
      ...(settings.ticketCategories || []).filter(x => String(x.categoryId) !== category.id),
      { id, label, description: `${label} ticket`, emoji: "🎫", categoryId: category.id }
    ];
    updateGuildSettings(i.guild.id, { ticketCategories: next });
    return i.reply({ content: `✅ ${category} is now a ticket type named **${label}**. Use \`/ticket panel\` to publish the panel.`, flags: 64 });
  }

  if (sub === "role") {
    const role = i.options.getRole("role", true);
    if (role.managed) return i.reply({ content: "❌ Managed/integration roles cannot be used.", flags: 64 });
    updateGuildSettings(i.guild.id, { ticketSupportRoleIds: [role.id] });

    // Update all currently open tickets so the new staff role immediately gets access.
    let updated = 0;
    for (const channel of i.guild.channels.cache.values()) {
      if (!isTicketChannel(channel)) continue;
      await channel.permissionOverwrites.edit(role.id, {
        ViewChannel: true, SendMessages: true, ReadMessageHistory: true, ManageMessages: true
      }).then(() => updated++).catch(() => {});
    }
    return i.reply({ content: `✅ Ticket staff role set to ${role}. Members with this role can access tickets.${updated ? ` Updated ${updated} open ticket(s).` : ""}`, flags: 64 });
  }

  if (sub === "panel") {
    const panel = await buildPanel(settings);
    if (!panel) return i.reply({ content: "❌ No ticket type configured. Use `/ticket setup` first.", flags: 64 });
    await i.channel.send(panel);
    return i.reply({ content: "✅ Ticket panel sent.", flags: 64 });
  }

  if (!isTicketChannel(i.channel)) return i.reply({ content: "❌ This command must be used inside a ticket channel.", flags: 64 });
  const user = i.options.getUser("user", true);
  const member = await i.guild.members.fetch(user.id).catch(() => null);
  if (!member) return i.reply({ content: "❌ User not found.", flags: 64 });
  await i.channel.permissionOverwrites.edit(member.id, sub === "add"
    ? { ViewChannel: true, SendMessages: true, ReadMessageHistory: true }
    : { ViewChannel: null, SendMessages: null, ReadMessageHistory: null });
  return i.reply({ content: `✅ ${sub === "add" ? "Added" : "Removed"} ${user} ${sub === "add" ? "to" : "from"} this ticket.`, flags: 64 });
}

async function handleButton(i) {
  try {
    if (!i.guild) return;
    if (i.isStringSelectMenu() && i.customId === "ticket_select") {
      const settings = getGuildSettings(i.guild.id);
      const config = ticketConfigFromId(settings, i.values?.[0]);
      if (!config) return i.reply({ content: "❌ This ticket type is no longer configured.", flags: 64 });
      await i.deferReply({ flags: 64 });
      return createTicket(i, config);
    }
    if (!i.isButton()) return;

    if (i.customId === "ticket_claim_button") {
      if (!isTicketChannel(i.channel)) return i.reply({ content: "❌ This is not a ticket channel.", flags: 64 });
      const settings = getGuildSettings(i.guild.id);
      const roleIds = configuredSupportRoles(settings);
      const canClaim = i.member?.permissions?.has?.(PermissionFlagsBits.ManageChannels) ||
        i.member?.permissions?.has?.(PermissionFlagsBits.ManageMessages) ||
        i.member?.roles?.cache?.some?.(r => roleIds.includes(r.id));
      if (!canClaim) return i.reply({ content: "❌ Only the configured ticket staff role or staff can claim tickets.", flags: 64 });
      await i.channel.send(`🙋 **${i.user.tag}** claimed this ticket.`).catch(() => {});
      return i.reply({ content: "✅ Ticket claimed.", flags: 64 });
    }

    if (i.customId === "ticket_close_button") {
      if (!isTicketChannel(i.channel)) return i.reply({ content: "❌ This is not a ticket channel.", flags: 64 });
      const creatorId = creatorFromTopic(i.channel.topic);
      const settings = getGuildSettings(i.guild.id);
      const staffRole = configuredSupportRoles(settings);
      const canManage = creatorId === i.user.id || i.member?.permissions?.has?.(PermissionFlagsBits.ManageChannels) ||
        i.member?.permissions?.has?.(PermissionFlagsBits.ManageMessages) ||
        i.member?.roles?.cache?.some?.(r => staffRole.includes(r.id));
      if (!canManage) return i.reply({ content: "❌ Only the ticket creator or ticket staff can close this ticket.", flags: 64 });
      await i.reply({ content: "🔒 Closing ticket...", flags: 64 });
      let transcriptFile = null;
      try {
        const messages = await i.channel.messages.fetch({ limit: 100 });
        const lines = [...messages.values()].reverse().map(m => {
          const time = new Date(m.createdTimestamp).toISOString();
          const content = (m.content || "").replace(/\r?\n/g, " ");
          const attachments = [...m.attachments.values()].map(a => a.url).join(" ");
          return `[${time}] ${m.author?.tag || m.author?.username || m.author?.id}: ${content}${attachments ? ` ${attachments}` : ""}`;
        });
        transcriptFile = Buffer.from(
          `NightFall Ticket Transcript\nChannel: #${i.channel.name}\nClosed by: ${i.user.tag} (${i.user.id})\n\n${lines.join("\n")}`,
          "utf8"
        );
      } catch (e) { console.warn("Transcript generation failed:", e?.message || e); }
      const logChannel = settings.logChannelId ? i.guild.channels.cache.get(settings.logChannelId) : null;
      if (logChannel?.isTextBased() && transcriptFile) {
        await logChannel.send({
          content: `📄 **Ticket Transcript:** \`${i.channel.name}\``,
          files: [{ attachment: transcriptFile, name: `${i.channel.name}-transcript.txt` }]
        }).catch(() => {});
      }
      await sendLog(i.guild, { title: "🔒 Ticket Closed", color: 0xed4245,
        fields: [{ name: "Channel", value: i.channel.name }, { name: "Closed by", value: `${i.user.tag} (${i.user.id})` }] }).catch(() => {});
      setTimeout(() => i.channel.delete("Ticket closed").catch(() => {}), 500);
    }
  } catch (e) {
    console.error("NightFall ticket interaction error:", e);
    if (!i.replied && !i.deferred) await i.reply({ content: `❌ Ticket error: ${e.message}`, flags: 64 }).catch(() => {});
    else await i.followUp({ content: `❌ Ticket error: ${e.message}`, flags: 64 }).catch(() => {});
  }
}

async function refreshTicketPanels(guild) {
  const settings = getGuildSettings(guild.id);
  const panel = await buildPanel(settings);
  let updated = 0;
  for (const channel of guild.channels.cache.values()) {
    if (channel.type !== ChannelType.GuildText) continue;
    try {
      const messages = await channel.messages.fetch({ limit: 100 });
      for (const message of messages.values()) {
        if (message.author.id !== guild.client.user.id) continue;
        if (!message.components?.some(row => row.components?.some(c => c.customId === "ticket_select"))) continue;
        await message.edit({ components: panel ? panel.components : [] });
        updated++;
      }
    } catch {}
  }
  return updated;
}

module.exports = { data, execute, handleButton, refreshTicketPanels, panelCategories, isTicketChannel };

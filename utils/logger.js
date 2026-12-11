const { EmbedBuilder, PermissionFlagsBits } = require("discord.js");
const { getGuildSettings } = require("./settings");

async function sendLog(guild, data) {
  if (!guild) return;

  const settings = getGuildSettings(guild.id);
  if (!settings.logsEnabled || !settings.logChannelId) return;

  const channel = await guild.channels.fetch(settings.logChannelId).catch(() => null);
  if (!channel?.isTextBased()) return;

  const me = guild.members.me;
  if (me && !channel.permissionsFor(me)?.has(PermissionFlagsBits.SendMessages)) return;

  const embed = new EmbedBuilder()
    .setTitle(data.title || "📋 Server Log")
    .setDescription(data.description || "No description")
    .setColor(data.color ?? 0x5865f2)
    .setTimestamp();

  if (data.fields?.length) embed.addFields(data.fields);
  if (data.user) {
    embed.setFooter({
      text: `Action by ${data.user.tag || data.user.username}`
    });
  }

  await channel.send({ embeds: [embed] }).catch(error => {
    console.error("Log send failed:", error.message);
  });
}

module.exports = { sendLog };

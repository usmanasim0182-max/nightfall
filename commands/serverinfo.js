const { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits, ChannelType } = require("discord.js");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("serverinfo")
    .setDescription("Show detailed information about this server"),

  async execute(i) {
    const guild = i.guild;
    await guild.fetch().catch(() => {});
    const owner = await guild.fetchOwner().catch(() => null);
    const channels = guild.channels.cache;
    const publicChannels = channels.filter(c =>
      [ChannelType.GuildText, ChannelType.GuildAnnouncement, ChannelType.GuildVoice, ChannelType.GuildStageVoice, ChannelType.GuildForum].includes(c.type) &&
      c.permissionsFor(guild.roles.everyone)?.has(PermissionFlagsBits.ViewChannel)
    ).size;
    const privateChannels = channels.filter(c =>
      [ChannelType.GuildText, ChannelType.GuildAnnouncement, ChannelType.GuildVoice, ChannelType.GuildStageVoice, ChannelType.GuildForum].includes(c.type) &&
      !c.permissionsFor(guild.roles.everyone)?.has(PermissionFlagsBits.ViewChannel)
    ).size;

    const totalMembers = guild.memberCount ?? guild.members.cache.size;
    const embed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setTitle(`📊 ${guild.name}`)
      .setThumbnail(guild.iconURL({ size: 1024 }) || null)
      .addFields(
        { name: "👑 Owner", value: owner ? `${owner.user.tag}\n<@${owner.id}>` : "Unknown", inline: true },
        { name: "👥 Members", value: totalMembers.toLocaleString(), inline: true },
        { name: "🆔 Server ID", value: guild.id, inline: true },
        { name: "🌐 Public Channels", value: String(publicChannels), inline: true },
        { name: "🔒 Private Channels", value: String(privateChannels), inline: true },
        { name: "📁 Total Channels", value: String(channels.size), inline: true }
      )
      .setFooter({ text: "NightFall" })
      .setTimestamp();

    return i.reply({ embeds: [embed] });
  }
};

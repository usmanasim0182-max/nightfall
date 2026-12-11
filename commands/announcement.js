const { SlashCommandBuilder, ChannelType, PermissionFlagsBits, EmbedBuilder } = require('discord.js');
const { sendLog } = require('../utils/logger');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('announcement')
    .setDescription('Send an announcement embed')
    .addChannelOption(o => o.setName('channel').setDescription('Target text channel').addChannelTypes(ChannelType.GuildText).setRequired(true))
    .addStringOption(o => o.setName('message').setDescription('Announcement text').setRequired(true))
    .addStringOption(o => o.setName('title').setDescription('Optional title'))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
  async execute(i) {
    const channel = i.options.getChannel('channel', true);
    const message = i.options.getString('message', true);
    const title = i.options.getString('title') || '📢 Announcement';
    const embed = new EmbedBuilder().setColor(0x8b5cf6).setTitle(title).setDescription(message).setFooter({ text: i.guild.name }).setTimestamp();
    await channel.send({ embeds: [embed] });
    await sendLog(i.guild, { title: '📢 Announcement Sent', color: 0x8b5cf6, user: i.user, fields: [
      { name: 'Channel', value: channel.toString() }, { name: 'Title', value: title }, { name: 'Message', value: message.slice(0, 1024) }
    ]});
    return i.reply({ content: `✅ Announcement sent in ${channel}.`, flags: 64 });
  }
};

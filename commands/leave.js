const { SlashCommandBuilder, PermissionFlagsBits, ChannelType, EmbedBuilder } = require('discord.js');
const { getGuildSettings, updateGuildSettings } = require('../utils/settings');
const welcome = require('./welcome');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('leave')
    .setDescription('Configure member leave messages')
    .addSubcommand(s => s.setName('set').setDescription('Set the leave channel')
      .addChannelOption(o => o.setName('channel').setDescription('Text channel').addChannelTypes(ChannelType.GuildText).setRequired(true)))
    .addSubcommand(s => s.setName('message').setDescription('Set the leave message')
      .addStringOption(o => o.setName('text').setDescription('Use {user}, {server}, {count}').setRequired(true)))
    .addSubcommand(s => s.setName('image-set').setDescription('Set a custom leave image')
      .addAttachmentOption(o => o.setName('image').setDescription('Leave banner/card image').setRequired(true)))
    .addSubcommand(s => s.setName('image-remove').setDescription('Remove the custom leave image'))
    .addSubcommand(s => s.setName('disable').setDescription('Disable leave messages'))
    .addSubcommand(s => s.setName('test').setDescription('Send a test leave message')
      .addUserOption(o => o.setName('user').setDescription('User').setRequired(true)))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

  async execute(i) {
    const sub = i.options.getSubcommand();
    if (sub === 'set') {
      const channel = i.options.getChannel('channel', true);
      updateGuildSettings(i.guild.id, { leaveChannelId: channel.id });
      return i.reply(`✅ Leave channel set to ${channel}.`);
    }
    if (sub === 'message') {
      updateGuildSettings(i.guild.id, { leaveMessage: i.options.getString('text', true) });
      return i.reply('✅ Leave message updated. `{user}`, `{server}`, and `{count}` are supported.');
    }
    if (sub === 'image-set') {
      const image = i.options.getAttachment('image', true);
      if (!image.contentType?.startsWith('image/') && !image.url.match(/\.(png|jpe?g|gif|webp)(?:$|\?)/i)) return i.reply({content:'❌ Please upload a valid image.',flags:64});
      updateGuildSettings(i.guild.id, { leaveImage: image.url });
      return i.reply('✅ Custom leave image saved.');
    }
    if (sub === 'image-remove') {
      updateGuildSettings(i.guild.id, { leaveImage: null });
      return i.reply('✅ Custom leave image removed.');
    }
    if (sub === 'disable') {
      updateGuildSettings(i.guild.id, { leaveChannelId: null });
      return i.reply('✅ Leave messages disabled.');
    }
    if (sub === 'test') {
      const user = i.options.getUser('user') || i.user;
      const ok = await welcome.sendLeave(i.guild, user).catch(() => false);
      return i.reply({content: ok ? '✅ Test leave message sent.' : '❌ Set a valid leave channel first.', flags:64});
    }
  }
};

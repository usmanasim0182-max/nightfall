const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { getGuildSettings, updateGuildSettings } = require('../utils/settings');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('antibot')
    .setDescription('Require server-owner approval for newly added bots')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand(s => s.setName('enable').setDescription('Enable anti-bot approval'))
    .addSubcommand(s => s.setName('disable').setDescription('Disable anti-bot approval'))
    .addSubcommand(s => s.setName('status').setDescription('Show anti-bot status')),
  async execute(i) {
    const sub = i.options.getSubcommand();
    const settings = getGuildSettings(i.guild.id);
    if (sub === 'enable' || sub === 'disable') {
      updateGuildSettings(i.guild.id, { security: { ...(settings.security || {}), antiBot: sub === 'enable' } });
      return i.reply(`🤖 Anti-Bot **${sub === 'enable' ? 'enabled' : 'disabled'}**. New bots will require the server owner's approval within 5 minutes.`);
    }
    return i.reply(`🤖 Anti-Bot is **${settings.security?.antiBot ? 'enabled' : 'disabled'}**.`);
  }
};

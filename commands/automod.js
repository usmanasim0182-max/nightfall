const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const { getGuildSettings, updateGuildSettings } = require('../utils/settings');
const { sendLog } = require('../utils/logger');

function parseWords(value) {
  return [...new Set(String(value || '').split(',').map(x => x.trim().toLowerCase()).filter(Boolean))].slice(0, 100);
}

function automodData(current) {
  return {
    enabled: !!current.enabled,
    words: Array.isArray(current.words) ? current.words : [],
    links: !!current.links,
    invites: !!current.invites,
    caps: !!current.caps,
    spam: !!current.spam,
    mentionSpam: !!current.mentionSpam,
    duplicates: !!current.duplicates,
    deleteMessage: current.deleteMessage !== false,
    timeoutMinutes: Math.max(0, Math.min(60, Number(current.timeoutMinutes) || 0)),
    ignoredChannelIds: Array.isArray(current.ignoredChannelIds) ? current.ignoredChannelIds : [],
    ignoredRoleIds: Array.isArray(current.ignoredRoleIds) ? current.ignoredRoleIds : []
  };
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('automod')
    .setDescription('Configure NightFall Auto Mod')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild.toString())
    .addSubcommand(s => s.setName('enable').setDescription('Enable Auto Mod'))
    .addSubcommand(s => s.setName('disable').setDescription('Disable Auto Mod'))
    .addSubcommand(s => s.setName('setwords').setDescription('Set blocked words (comma separated)')
      .addStringOption(o => o.setName('words').setDescription('Example: scam,free nitro,badword').setRequired(true)))
    .addSubcommand(s => s.setName('links').setDescription('Allow or block external links')
      .addBooleanOption(o => o.setName('enabled').setDescription('Block links').setRequired(true)))
    .addSubcommand(s => s.setName('invites').setDescription('Allow or block Discord invites')
      .addBooleanOption(o => o.setName('enabled').setDescription('Block Discord invites').setRequired(true)))
    .addSubcommand(s => s.setName('caps').setDescription('Detect excessive capital letters')
      .addBooleanOption(o => o.setName('enabled').setDescription('Enable caps filter').setRequired(true)))
    .addSubcommand(s => s.setName('spam').setDescription('Detect rapid message spam')
      .addBooleanOption(o => o.setName('enabled').setDescription('Enable spam protection').setRequired(true)))
    .addSubcommand(s => s.setName('mentions').setDescription('Detect mention spam')
      .addBooleanOption(o => o.setName('enabled').setDescription('Enable mention-spam protection').setRequired(true)))
    .addSubcommand(s => s.setName('duplicates').setDescription('Detect repeated duplicate messages')
      .addBooleanOption(o => o.setName('enabled').setDescription('Enable duplicate-message protection').setRequired(true)))
    .addSubcommand(s => s.setName('timeout').setDescription('Timeout users after an Auto Mod violation')
      .addIntegerOption(o => o.setName('minutes').setDescription('0 disables automatic timeout').setMinValue(0).setMaxValue(60).setRequired(true)))
    .addSubcommand(s => s.setName('delete').setDescription('Delete messages caught by Auto Mod')
      .addBooleanOption(o => o.setName('enabled').setDescription('Delete violating messages').setRequired(true)))
    .addSubcommand(s => s.setName('ignorechannel').setDescription('Ignore Auto Mod in a channel')
      .addChannelOption(o => o.setName('channel').setDescription('Channel to ignore').addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement).setRequired(true)))
    .addSubcommand(s => s.setName('status').setDescription('Show all Auto Mod settings')),

  async execute(i) {
    const sub = i.options.getSubcommand();
    const current = automodData(getGuildSettings(i.guild.id).automod || {});

    if (sub === 'enable' || sub === 'disable') {
      current.enabled = sub === 'enable';
      updateGuildSettings(i.guild.id, { automod: current });
      await sendLog(i.guild, { title: `🛡️ Auto Mod ${current.enabled ? 'Enabled' : 'Disabled'}`, user: i.user }).catch(() => {});
      return i.reply(`✅ Auto Mod is now **${current.enabled ? 'enabled' : 'disabled'}**.`);
    }

    if (sub === 'setwords') {
      current.words = parseWords(i.options.getString('words', true));
      updateGuildSettings(i.guild.id, { automod: current });
      return i.reply(`✅ Saved **${current.words.length}** blocked word${current.words.length === 1 ? '' : 's'}.`);
    }

    const booleanMap = { links: 'links', invites: 'invites', caps: 'caps', spam: 'spam', mentions: 'mentionSpam', duplicates: 'duplicates', delete: 'deleteMessage' };
    if (booleanMap[sub]) {
      current[booleanMap[sub]] = i.options.getBoolean('enabled', true);
      updateGuildSettings(i.guild.id, { automod: current });
      return i.reply(`✅ Auto Mod **${booleanMap[sub]}** is now ${current[booleanMap[sub]] ? '**enabled**' : '**disabled**'}.`);
    }

    if (sub === 'timeout') {
      current.timeoutMinutes = i.options.getInteger('minutes', true);
      updateGuildSettings(i.guild.id, { automod: current });
      return i.reply(`✅ Automatic violation timeout set to **${current.timeoutMinutes} minute(s)**.`);
    }

    if (sub === 'ignorechannel') {
      const channel = i.options.getChannel('channel', true);
      if (![ChannelType.GuildText, ChannelType.GuildAnnouncement].includes(channel.type)) {
        return i.reply({ content: '❌ Select a text or announcement channel.', flags: 64 });
      }
      if (!current.ignoredChannelIds.includes(channel.id)) current.ignoredChannelIds.push(channel.id);
      updateGuildSettings(i.guild.id, { automod: current });
      return i.reply(`✅ Auto Mod will ignore ${channel}.`);
    }

    const ignoredChannels = current.ignoredChannelIds.length ? current.ignoredChannelIds.map(id => `<#${id}>`).join(', ') : 'None';
    return i.reply({
      flags: 64,
      content: [
        `🛡️ **Auto Mod:** ${current.enabled ? 'Enabled' : 'Disabled'}`,
        `• Blocked words: **${current.words.length}**`,
        `• Links: **${current.links ? 'ON' : 'OFF'}** | Invites: **${current.invites ? 'ON' : 'OFF'}** | Caps: **${current.caps ? 'ON' : 'OFF'}**`,
        `• Spam: **${current.spam ? 'ON' : 'OFF'}** | Mentions: **${current.mentionSpam ? 'ON' : 'OFF'}** | Duplicates: **${current.duplicates ? 'ON' : 'OFF'}**`,
        `• Delete messages: **${current.deleteMessage ? 'ON' : 'OFF'}** | Timeout: **${current.timeoutMinutes}m**`,
        `• Ignored channels: ${ignoredChannels}`
      ].join('\n')
    });
  }
};

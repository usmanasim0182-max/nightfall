const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const { getGuildSettings, updateGuildSettings } = require('../utils/settings');

function ownerOnly(i) {
  return !!i.member?.permissions?.has(PermissionFlagsBits.ManageGuild);
}
function updateList(i, key, id, remove) {
  const settings = getGuildSettings(i.guild.id);
  const security = { ...(settings.security || {}) };
  const list = Array.isArray(security[key]) ? security[key].map(String) : [];
  const sid = String(id);
  security[key] = remove ? list.filter(x => x !== sid) : (list.includes(sid) ? list : [...list, sid]);
  updateGuildSettings(i.guild.id, { security });
}
const actionOption = name => o => o.setName(name).setDescription('Add or remove this bypass').setRequired(true).addChoices({ name: 'add', value: 'add' }, { name: 'remove', value: 'remove' });

module.exports = {
  data: new SlashCommandBuilder()
    .setName('antilink')
    .setDescription('Block external links in the server')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand(s => s.setName('enable').setDescription('Enable anti-link'))
    .addSubcommand(s => s.setName('disable').setDescription('Disable anti-link'))
    .addSubcommand(s => s.setName('status').setDescription('Show anti-link status'))
    .addSubcommandGroup(g => g.setName('bypass').setDescription('Manage anti-link bypasses')
      .addSubcommand(s => s.setName('user').setDescription('Add/remove a user bypass')
        .addStringOption(actionOption('action'))
        .addUserOption(o => o.setName('user').setDescription('User').setRequired(true)))
      .addSubcommand(s => s.setName('role').setDescription('Add/remove a role bypass')
        .addStringOption(actionOption('action'))
        .addRoleOption(o => o.setName('role').setDescription('Role').setRequired(true)))
      .addSubcommand(s => s.setName('channel').setDescription('Add/remove a channel bypass')
        .addStringOption(actionOption('action'))
        .addChannelOption(o => o.setName('channel').setDescription('Channel').addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement, ChannelType.GuildForum).setRequired(true)))),
  async execute(i) {
    const group = i.options.getSubcommandGroup(false);
    const sub = i.options.getSubcommand();
    if (group === 'bypass') {
      if (!ownerOnly(i)) return i.reply({ content: '❌ **Manage Server Required:** you need the **Manage Server** permission to manage Anti-Link bypasses.', flags: 64 });
      const action = i.options.getString('action', true);
      const remove = action === 'remove';
      if (sub === 'user') {
        const user = i.options.getUser('user', true);
        updateList(i, 'antiLinkBypassUsers', user.id, remove);
        return i.reply(`🔗 Anti-Link bypass **${remove ? 'removed from' : 'added for'}** ${user}.`);
      }
      if (sub === 'role') {
        const role = i.options.getRole('role', true);
        updateList(i, 'antiLinkBypassRoles', role.id, remove);
        return i.reply(`🔗 Anti-Link bypass **${remove ? 'removed from' : 'added to'}** ${role}.`);
      }
      const channel = i.options.getChannel('channel', true);
      updateList(i, 'antiLinkBypassChannels', channel.id, remove);
      return i.reply(`🔗 Anti-Link bypass **${remove ? 'removed from' : 'added to'}** ${channel}.`);
    }
    const settings = getGuildSettings(i.guild.id);
    if (sub === 'enable' || sub === 'disable') {
      updateGuildSettings(i.guild.id, { security: { ...(settings.security || {}), antiLink: sub === 'enable' } });
      return i.reply(`🔗 Anti-Link **${sub === 'enable' ? 'enabled' : 'disabled'}**.`);
    }
    const security = settings.security || {};
    return i.reply(`🔗 Anti-Link is **${security.antiLink ? 'enabled' : 'disabled'}**.\n• Bypass users: **${security.antiLinkBypassUsers?.length || 0}**\n• Bypass roles: **${security.antiLinkBypassRoles?.length || 0}**\n• Bypass channels: **${security.antiLinkBypassChannels?.length || 0}**`);
  }
};

const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { getGuildSettings, updateGuildSettings } = require('../utils/settings');

function mode(value) { return value ? 'enabled' : 'disabled'; }
function ownerOnly(i) {
  return !!i.member?.permissions?.has(PermissionFlagsBits.ManageGuild);
}
function updateList(i, key, id, remove) {
  const settings = getGuildSettings(i.guild.id);
  const security = { ...(settings.security || {}) };
  const list = Array.isArray(security[key]) ? security[key].map(String) : [];
  const sid = String(id);
  if (remove) security[key] = list.filter(x => x !== sid);
  else if (!list.includes(sid)) security[key] = [...list, sid];
  updateGuildSettings(i.guild.id, { security });
  return !remove && !list.includes(sid);
}

const actionOption = name => o => o.setName(name).setDescription('Add or remove this bypass').setRequired(true).addChoices({ name: 'add', value: 'add' }, { name: 'remove', value: 'remove' });

module.exports = {
  data: new SlashCommandBuilder()
    .setName('antinuke')
    .setDescription('Protect the server from mass destructive actions')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand(s => s.setName('enable').setDescription('Enable anti-nuke protection'))
    .addSubcommand(s => s.setName('disable').setDescription('Disable anti-nuke protection'))
    .addSubcommand(s => s.setName('status').setDescription('Show anti-nuke status'))
    .addSubcommandGroup(g => g.setName('bypass').setDescription('Manage anti-nuke bypasses')
      .addSubcommand(s => s.setName('user').setDescription('Add/remove a user bypass')
        .addStringOption(actionOption('action'))
        .addUserOption(o => o.setName('user').setDescription('User').setRequired(true)))
      .addSubcommand(s => s.setName('role').setDescription('Add/remove a role bypass')
        .addStringOption(actionOption('action'))
        .addRoleOption(o => o.setName('role').setDescription('Role').setRequired(true)))),
  async execute(i) {
    const group = i.options.getSubcommandGroup(false);
    const sub = i.options.getSubcommand();
    if (group === 'bypass') {
      if (!ownerOnly(i)) return i.reply({ content: '❌ **Manage Server Required:** you need the **Manage Server** permission to manage Anti-Nuke bypasses.', flags: 64 });
      const action = i.options.getString('action', true);
      if (sub === 'user') {
        const user = i.options.getUser('user', true);
        updateList(i, 'antiNukeBypassUsers', user.id, action === 'remove');
        return i.reply(`🛡️ Anti-Nuke bypass **${action === 'remove' ? 'removed from' : 'added for'}** ${user}.`);
      }
      const role = i.options.getRole('role', true);
      updateList(i, 'antiNukeBypassRoles', role.id, action === 'remove');
      return i.reply(`🛡️ Anti-Nuke bypass **${action === 'remove' ? 'removed from' : 'added to'}** ${role}.`);
    }
    const settings = getGuildSettings(i.guild.id);
    if (sub === 'enable' || sub === 'disable') {
      updateGuildSettings(i.guild.id, { security: { ...(settings.security || {}), antiNuke: sub === 'enable' } });
      return i.reply(`🛡️ Anti-Nuke **${mode(sub === 'enable')}**.`);
    }
    const security = settings.security || {};
    return i.reply({ content: `🛡️ **NightFall Security**\n• Anti-Nuke: **${mode(security.antiNuke)}**\n• Anti-Link: **${mode(security.antiLink)}**\n• Anti-Bot: **${mode(security.antiBot)}**\n• Anti-Nuke bypass users: **${security.antiNukeBypassUsers?.length || 0}**\n• Anti-Nuke bypass roles: **${security.antiNukeBypassRoles?.length || 0}**` });
  }
};

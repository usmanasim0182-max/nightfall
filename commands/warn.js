const { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder } = require('discord.js');
const { getGuildSettings, updateGuildSettings } = require('../utils/settings');
const { sendLog } = require('../utils/logger');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('warn').setDescription('Warn a member')
    .addUserOption(o => o.setName('user').setDescription('Member to warn').setRequired(true))
    .addStringOption(o => o.setName('reason').setDescription('Reason for the warning'))
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers),
  async execute(i) {
    if (!i.guild) return i.reply({ content:'❌ This command can only be used in a server.', flags:64 });
    const user = i.options.getUser('user', true);
    const member = await i.guild.members.fetch(user.id).catch(() => null);
    if (!member) return i.reply({ content:'❌ That user is not a member of this server.', flags:64 });
    if (member.id === i.user.id) return i.reply({ content:'❌ You cannot warn yourself.', flags:64 });
    const me = i.guild.members.me;
    if (me && member.roles.highest.position >= me.roles.highest.position && member.id !== i.guild.ownerId) {
      return i.reply({ content:'❌ I cannot warn a member with an equal/higher role than mine.', flags:64 });
    }
    const reason = i.options.getString('reason')?.trim() || 'No reason provided';
    const settings = getGuildSettings(i.guild.id);
    const warnings = Array.isArray(settings.warnings) ? [...settings.warnings] : [];
    warnings.push({ id:`${Date.now()}_${user.id}`, userId:user.id, moderatorId:i.user.id, reason, at:Date.now() });
    updateGuildSettings(i.guild.id, { warnings });
    await sendLog(i.guild,{title:'⚠️ Member Warned',color:0xffc107,user:i.user,fields:[{name:'User',value:`${user.tag} (${user.id})`},{name:'Reason',value:reason}]});
    return i.reply({embeds:[new EmbedBuilder().setColor(0xffc107).setTitle('⚠️ Warning Issued').setDescription(`${user} has been warned.`).addFields({name:'Reason',value:reason})]});
  }
};

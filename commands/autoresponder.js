const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { getGuildSettings, updateGuildSettings } = require('../utils/settings');
const { sendLog } = require('../utils/logger');
const normalize = s => String(s || '').trim().replace(/\s+/g,' ').toLowerCase();
module.exports = {
 data:new SlashCommandBuilder().setName('autoresponder').setDescription('Manage automatic replies')
  .addSubcommand(s=>s.setName('set').setDescription('Set or update a trigger').addStringOption(o=>o.setName('trigger').setDescription('Trigger').setRequired(true)).addStringOption(o=>o.setName('reply').setDescription('Reply').setRequired(true)))
  .addSubcommand(s=>s.setName('remove').setDescription('Delete a trigger').addStringOption(o=>o.setName('trigger').setDescription('Trigger').setRequired(true)))
  .addSubcommand(s=>s.setName('list').setDescription('List triggers'))
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
 async execute(i){
  const settings=getGuildSettings(i.guild.id), sub=i.options.getSubcommand(), map={...(settings.autoresponders||{})};
  if(sub==='set'){
   const trigger=normalize(i.options.getString('trigger')), reply=i.options.getString('reply').trim();
   if(!trigger||trigger.length>100||!reply) return i.reply({content:'❌ Invalid trigger/reply.',flags:64});
   map[trigger]=reply; updateGuildSettings(i.guild.id,{autoresponders:map});
   await sendLog(i.guild,{title:'🤖 Autoresponder Saved',color:0x5865f2,user:i.user,fields:[{name:'Trigger',value:`\`${trigger}\``},{name:'Reply',value:reply.slice(0,1024)}]});
   return i.reply(`✅ Autoresponder saved for \`${trigger}\`.`);
  }
  if(sub==='remove'){
   const input=normalize(i.options.getString('trigger')); const key=Object.keys(map).find(k=>normalize(k)===input);
   if(!key) return i.reply({content:`❌ No autoresponder found for \`${input}\`.`,flags:64});
   const next={...map}; delete next[key]; updateGuildSettings(i.guild.id,{autoresponders:next});
   await sendLog(i.guild,{title:'🗑️ Autoresponder Deleted',color:0xed4245,user:i.user,fields:[{name:'Trigger',value:`\`${key}\``}]});
   return i.reply(`🗑️ Deleted autoresponder \`${key}\`.`);
  }
  const entries=Object.entries(map); if(!entries.length)return i.reply({content:'🤖 No autoresponders configured.',flags:64});
  return i.reply({content:`🤖 **Autoresponders**\n${entries.map(([k,v])=>`• \`${k}\` → ${v}`).join('\n')}`.slice(0,2000),flags:64});
 }
};

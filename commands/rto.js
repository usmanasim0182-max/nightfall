
const { SlashCommandBuilder, PermissionFlagsBits } = require("discord.js");
const { sendLog } = require("../utils/logger");
module.exports={data:new SlashCommandBuilder().setName("rto").setDescription("Remove a member's timeout")
 .addUserOption(o=>o.setName("user").setDescription("User").setRequired(true))
 .addStringOption(o=>o.setName("reason").setDescription("Reason"))
 .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers),
 async execute(i){const u=i.options.getUser("user"),r=i.options.getString("reason")||"No reason provided";const m=await i.guild.members.fetch(u.id).catch(()=>null);
  if(!m)return i.reply({content:"❌ User is not in this server.",flags:64});
  if(!m.communicationDisabledUntilTimestamp)return i.reply({content:`❌ **${u.tag}** is not currently timed out.`,flags:64});
  if(!m.moderatable)return i.reply({content:"❌ I cannot remove this member's timeout.",flags:64});
  await m.timeout(null,`${r} | Removed by ${i.user.tag}`);
  await sendLog(i.guild,{title:"🔊 Timeout Removed",color:0x00aa66,user:i.user,fields:[{name:"User",value:`${u.tag} (${u.id})`},{name:"Reason",value:r}]});
  return i.reply(`🔊 Timeout removed from **${u.tag}**.\n**Reason:** ${r}`);
 }
};

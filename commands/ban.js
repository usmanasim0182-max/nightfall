
const { SlashCommandBuilder, PermissionFlagsBits } = require("discord.js");
const { sendLog } = require("../utils/logger");
module.exports = {
 data:new SlashCommandBuilder().setName("ban").setDescription("Ban a member")
 .addUserOption(o=>o.setName("user").setDescription("User to ban").setRequired(true))
 .addStringOption(o=>o.setName("reason").setDescription("Reason"))
 .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers),
 async execute(i){
  const user=i.options.getUser("user"), reason=i.options.getString("reason")||"No reason provided";
  const m=await i.guild.members.fetch(user.id).catch(()=>null);
  if(!m) return i.reply({content:"❌ User is not in this server.",flags:64});
  if(m.id===i.user.id) return i.reply({content:"❌ You cannot ban yourself.",flags:64});
  if(!m.bannable) return i.reply({content:"❌ I cannot ban this member. Check my role position.",flags:64});
  await m.ban({reason:`${reason} | By ${i.user.tag}`});
  await sendLog(i.guild,{title:"🔨 Member Banned",color:0xff0000,user:i.user,fields:[
   {name:"User",value:`${user.tag} (${user.id})`},{name:"Reason",value:reason}]});
  return i.reply(`🔨 **${user.tag}** has been banned.\n**Reason:** ${reason}`);
 }
};

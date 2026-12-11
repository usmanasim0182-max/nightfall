
const { SlashCommandBuilder, PermissionFlagsBits } = require("discord.js");
const { sendLog } = require("../utils/logger");
module.exports={data:new SlashCommandBuilder().setName("unban").setDescription("Unban a user by ID")
 .addStringOption(o=>o.setName("userid").setDescription("Discord User ID").setRequired(true))
 .addStringOption(o=>o.setName("reason").setDescription("Reason"))
 .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers),
 async execute(i){const id=i.options.getString("userid"),r=i.options.getString("reason")||"No reason provided";try{
  const ban=await i.guild.bans.fetch(id); await i.guild.members.unban(id,`${r} | By ${i.user.tag}`);
  await sendLog(i.guild,{title:"🔓 Member Unbanned",color:0x00aa66,user:i.user,fields:[{name:"User",value:`${ban.user.tag} (${id})`},{name:"Reason",value:r}]});
  return i.reply(`🔓 **${ban.user.tag}** has been unbanned.`);
 }catch{return i.reply({content:"❌ Invalid ID or this user is not banned.",flags:64});}}
};

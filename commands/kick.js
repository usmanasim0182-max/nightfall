
const { SlashCommandBuilder, PermissionFlagsBits } = require("discord.js");
const { sendLog } = require("../utils/logger");
module.exports = { data:new SlashCommandBuilder().setName("kick").setDescription("Kick a member")
 .addUserOption(o=>o.setName("user").setDescription("User to kick").setRequired(true))
 .addStringOption(o=>o.setName("reason").setDescription("Reason"))
 .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers),
 async execute(i){const u=i.options.getUser("user"),r=i.options.getString("reason")||"No reason provided";const m=await i.guild.members.fetch(u.id).catch(()=>null);
 if(!m)return i.reply({content:"❌ User is not in this server.",flags:64});
 if(m.id===i.user.id)return i.reply({content:"❌ You cannot kick yourself.",flags:64});
 if(m.id===i.guild.ownerId)return i.reply({content:"❌ You cannot kick the server owner.",flags:64});
 if(!m.kickable)return i.reply({content:"❌ I cannot kick this member.",flags:64});
 await m.kick(`${r} | By ${i.user.tag}`);
 await sendLog(i.guild,{title:"👢 Member Kicked",color:0xff9900,user:i.user,fields:[{name:"User",value:`${u.tag} (${u.id})`},{name:"Reason",value:r}]});
 return i.reply(`👢 **${u.tag}** has been kicked.\n**Reason:** ${r}`);}
};

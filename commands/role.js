const {SlashCommandBuilder,PermissionFlagsBits}=require("discord.js");
const timers=new Map();
function addRoles(s, includeMinutes=false){
 s.addUserOption(o=>o.setName("user").setDescription("Member").setRequired(true));
 s.addRoleOption(o=>o.setName("role1").setDescription("Role 1").setRequired(true));
 if(includeMinutes) s.addIntegerOption(o=>o.setName("minutes").setDescription("Duration in minutes").setMinValue(1).setRequired(true));
 for(let n=2;n<=5;n++) s.addRoleOption(o=>o.setName(`role${n}`).setDescription(`Role ${n}`));
 return s;
}
const data=new SlashCommandBuilder().setName("role").setDescription("NightFall role management")
.addSubcommand(s=>addRoles(s.setName("add").setDescription("Give permanent role(s)")))
.addSubcommand(s=>addRoles(s.setName("remove").setDescription("Remove role(s)")))
.addSubcommand(s=>addRoles(s.setName("tempadd").setDescription("Give temporary role(s)"), true))
.addSubcommand(s=>addRoles(s.setName("tempremove").setDescription("Remove temporary role(s)")));
async function execute(i){
 const ownerIds = new Set(String(process.env.OWNER_IDS || process.env.OWNER_ID || "").split(",").map(x=>x.trim()).filter(Boolean));
 const isConfiguredOwner = ownerIds.has(String(i.user.id));
 if(!isConfiguredOwner && !i.memberPermissions?.has(PermissionFlagsBits.ManageRoles))
   return i.reply({content:"❌ **Manage Roles required:** you need the **Manage Roles** permission to use this command.",flags:64});
 const m=await i.guild.members.fetch(i.options.getUser("user",true).id).catch(()=>null),me=i.guild.members.me;
 if(!m||!me)return i.reply({content:"❌ Member not found.",flags:64});
 const sub=i.options.getSubcommand(),rs=[];
 for(let n=1;n<=5;n++){const r=i.options.getRole(`role${n}`);if(r&&!rs.some(x=>x.id===r.id))rs.push(r)}
 if(!rs.length)return i.reply({content:"❌ Select at least one role.",flags:64});

 // Discord role hierarchy is enforced against BOTH the bot and the user
 // running this command. Having the bot role above a target role does not
 // let a moderator grant/remove a role that is at or above their own role.
 const actor = i.guild.members.cache.get(i.user.id) || await i.guild.members.fetch(i.user.id).catch(()=>null);
 const isOwner = i.guild.ownerId === i.user.id;
 const ownerBypass = isConfiguredOwner;
 if(!actor)return i.reply({content:"❌ Could not determine your server role hierarchy.",flags:64});

 const actorTooLow = rs.find(r => !r.managed && !isOwner && !ownerBypass && r.position >= actor.roles.highest.position);
 if(actorTooLow)return i.reply({content:`❌ You cannot manage ${actorTooLow}. Your highest role is ${actor.roles.highest}. You can only add/remove roles below your highest role.`,flags:64});

 const botTooLow = rs.find(r => r.managed || r.position >= me.roles.highest.position);
 if(botTooLow)return i.reply({content:`❌ I cannot manage ${botTooLow}. That role must be below my highest role.`,flags:64});

 // The target member must also be below the command user's highest role
 // (unless the command user is the server owner).
 if(!isOwner && !ownerBypass && m.id !== i.user.id && m.roles.highest.position >= actor.roles.highest.position)
   return i.reply({content:`❌ You cannot manage ${m}. Their highest role (${m.roles.highest}) is at or above your highest role (${actor.roles.highest}).`,flags:64});
 const adding=sub==="add"||sub==="tempadd",temp=sub==="tempadd",mins=temp?i.options.getInteger("minutes",true):0;
 for(const r of rs){const k=`${i.guild.id}:${m.id}:${r.id}`;if(adding){await m.roles.add(r,"NightFall role");if(temp){const old=timers.get(k);if(old)clearTimeout(old);timers.set(k,setTimeout(async()=>{const x=await i.guild.members.fetch(m.id).catch(()=>null);if(x?.roles.cache.has(r.id))await x.roles.remove(r,"NightFall temporary role expired").catch(()=>{});timers.delete(k)},mins*60000))}}else{await m.roles.remove(r,"NightFall role removal");const old=timers.get(k);if(old)clearTimeout(old);timers.delete(k)}}
 return i.reply({content:`✅ ${adding?"Added":"Removed"} ${rs.length} role(s)${temp?` for ${mins} minute(s)`:''}: ${rs.map(r=>r.toString()).join(", ")}`,flags:64});
}
module.exports={data,execute};
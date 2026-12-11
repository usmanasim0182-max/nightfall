const { PermissionFlagsBits, ChannelType } = require("discord.js");
const { getGuildSettings } = require("./settings");
const { has: hasNoPrefix, isOwner } = require("./noprefix");

function splitPipe(text){return String(text||"").split("|").map(x=>x.trim()).filter(Boolean)}
function findRole(guild, token, message){return message.mentions.roles.first()||guild.roles.cache.get(String(token||"").replace(/[<@&>]/g,""))}
function findChannel(guild, token, message){return message.mentions.channels.first()||guild.channels.cache.get(String(token||"").replace(/[<#>]/g,""))}
function findUser(guild, token, message){return message.mentions.users.first()||guild.client.users.cache.get(String(token||"").replace(/[<@!>]/g,""))}

function makeOptions(commandName,args,message){
  let subcommand=null; const values={};
  const takeReason=start=>args.slice(start).join(" ").trim()||null;
  if(["prefix","log","autorole","welcome","autoresponder","np","premium","automod","ticket","role","category","selfrole"].includes(commandName)) subcommand=args.shift()?.toLowerCase();
  switch(commandName){
    case "warn": case "ban": case "kick": case "rto": values.user=findUser(message.guild,args[0],message); values.reason=takeReason(1); break;
    case "unban": values.userid=args[0]; values.reason=takeReason(1); break;
    case "timeout": values.user=findUser(message.guild,args[0],message); values.duration=args[1]; values.reason=takeReason(2); break;
    case "lock": case "unlock": subcommand=(args.shift()?.toLowerCase()||"permanent"); values.minutes=Number(args.shift()); break;
    case "purge": values.amount=Number(args[0]); break;
    case "poll": {const parts=splitPipe(args.join(" ")); values.question=parts.shift(); values.option1=parts.shift(); values.option2=parts.shift(); values.option3=parts.shift()||null; values.option4=parts.shift()||null; break;}
    case "prefix": if(subcommand==="set") values.prefix=args[0]; break;
    case "log": if(subcommand==="set") values.channel=findChannel(message.guild,args[0],message); break;
    case "autorole": if(subcommand==="set"){for(let n=1;n<=5;n++) values[`role${n}`]=findRole(message.guild,args[n-1],message)} break;
    case "welcome": case "leave": if(subcommand==="set") values.channel=findChannel(message.guild,args[0],message); else if(subcommand==="message") values.text=args.join(" "); else if(subcommand==="test") values.user=findUser(message.guild,args[0],message); break;
    case "autoresponder": if(subcommand==="set"){const parts=splitPipe(args.join(" "));values.trigger=parts.shift();values.reply=parts.join(" | ")}else values.trigger=args.join(" ").trim(); break;
    case "ticket": if(subcommand==="role") values.role=findRole(message.guild,args[0],message); else if(["add","remove"].includes(subcommand)) values.user=findUser(message.guild,args[0],message); else if(subcommand==="setup") values.category=findChannel(message.guild,args[0],message); else if(subcommand==="panel") {} break;
    case "category": if(subcommand==="remove") values.category=findChannel(message.guild,args[0],message); break;
    case "np": if(["add","give","remove"].includes(subcommand)){ values.user=findUser(message.guild,args[0],message); values.duration=args[1]||null; } break;
    case "premium": if(["add","remove"].includes(subcommand)){ values.user=findUser(message.guild,args[0],message); values.duration=args[1]||null; } break;
    case "play": values.song=args.join(" "); values.query=values.song; break;
    case "volume": values.volume=Number(args[0]); break;
    case "selfrole":
      if(subcommand==="add"){ values.messageid=args[0]; values.emoji=args[1]; values.role=findRole(message.guild,args[2],message); }
      else if(subcommand==="remove"){ values.messageid=args[0]; values.emoji=args[1]; }
      else if(subcommand==="panel"){ values.channel=findChannel(message.guild,args[0],message); values.title=args[1]||null; values.description=args.slice(2).join(" ")||null; }
      break;
    case "automod":
      if(subcommand==="setwords") values.words=args.join(" ");
      else if(["links","invites","caps","spam","mentions","duplicates","delete"].includes(subcommand)) values.enabled=["true","on","yes","1","enable"].includes(String(args[0]||"").toLowerCase());
      else if(subcommand==="timeout") values.minutes=Number(args[0]);
      else if(subcommand==="ignorechannel") values.channel=findChannel(message.guild,args[0],message);
      break;
    case "announcement": values.channel=findChannel(message.guild,args[0],message); values.message=args[1]; values.title=args.slice(2).join(" ")||null; break;
    case "giveaway": values.duration=args[0]; values.prize=args[1]; values.winners=Number(args[2]); break;
    case "role": {
      values.user=findUser(message.guild,args[0],message);
      const rest=args.slice(1);
      if(subcommand==="tempadd"){
        const minuteIndex=rest.findIndex(x=>/^\d+$/.test(String(x)));
        const minutesToken=minuteIndex >= 0 ? rest[minuteIndex] : null;
        const roleTokens=minuteIndex >= 0 ? rest.filter((_,idx)=>idx!==minuteIndex) : rest;
        for(let n=1;n<=5;n++) values[`role${n}`]=findRole(message.guild,roleTokens[n-1],message);
        values.minutes=minutesToken===null?NaN:Number(minutesToken);
      } else {
        for(let n=1;n<=5;n++) values[`role${n}`]=findRole(message.guild,rest[n-1],message);
      }
      break;
    }
  }
  return {subcommand,values};
}
function createOptions(commandName,subcommand,values){return {getSubcommand:()=>subcommand,getString:n=>values[n]??null,getUser:n=>values[n]??null,getRole:n=>values[n]??null,getChannel:n=>values[n]??null,getInteger:n=>values[n]??null,getBoolean:n=>values[n]??null}}
function hasPermission(message,command){const json=command.data?.toJSON?.(); const required=json?.default_member_permissions;if(!required)return true;try{return message.member.permissions.has(BigInt(required))}catch{return false}}

async function handlePrefixMessage(message,client){
  const settings=getGuildSettings(message.guild.id);
  const prefix=settings.prefix || "!";
  const hasPrefix=message.content.startsWith(prefix);
  const premiumUser=hasNoPrefix(message.author.id);

  // Prefix commands are available to everyone.
  // No-prefix execution is available to No-Prefix users and owners.
  if (!hasPrefix && !premiumUser) return;

  const raw = hasPrefix
    ? message.content.slice(prefix.length).trim()
    : message.content.trim();

  if(!raw)return;
  const pieces=raw.split(/\s+/);
  const commandName=pieces.shift().toLowerCase();

  // Kick and ban are slash-only for Premium/Owner no-prefix usage.
  // They remain available through their normal slash commands (and normal prefixed commands).
  if(!hasPrefix && (commandName === "kick" || commandName === "ban")) return;

  const command=client.commands.get(commandName === "leave" ? "welcome" : commandName);
  if(!command)return;

  if(commandName!=="help" && !hasPermission(message,command)){
    await message.reply("❌ You don't have permission to use this command.").catch(()=>{});
    return;
  }

  let {subcommand,values}=makeOptions(commandName,pieces,message);
  if(commandName==="leave") {
    if(subcommand==="set") subcommand="leave-set";
    else if(subcommand==="message") subcommand="leave-message";
    else if(subcommand==="disable") subcommand="leave-disable";
    else if(subcommand==="test") subcommand="leave-test";
  }

  // No-Prefix management and Premium management are owner-only.
  if((commandName==="np" || commandName==="premium")&&!isOwner(message.author.id)){
    await message.reply("❌ Owner only: this command can only be used by an OWNER_IDS account.").catch(()=>{});
    return;
  }

  const missing={
    prefix:subcommand==="set"&&!values.prefix,
    log:subcommand==="set"&&!values.channel,
    autorole:subcommand==="set"&&!values.role1,
    automod: !["enable","disable","setwords","links","invites","caps","spam","mentions","duplicates","timeout","delete","ignorechannel","status"].includes(subcommand) || (subcommand==="setwords"&&!values.words) || (["links","invites","caps","spam","mentions","duplicates","delete"].includes(subcommand)&&!pieces.length) || (subcommand==="timeout"&&(!Number.isInteger(values.minutes)||values.minutes<0||values.minutes>60)) || (subcommand==="ignorechannel"&&!values.channel),
    welcome:subcommand==="set"?!values.channel:subcommand==="message"?!values.text:subcommand==="test"?!values.user:false,
    leave:subcommand==="set"?!values.channel:subcommand==="message"?!values.text:subcommand==="test"?!values.user:false,
    autoresponder:subcommand==="set"&&(!values.trigger||!values.reply),
    np:!['add','remove','list'].includes(subcommand) || (['add','remove'].includes(subcommand) && !values.user),
    premium:!['add','remove','list'].includes(subcommand) || (['add','remove'].includes(subcommand) && !values.user),
    selfrole:!['panel','add','remove','list'].includes(subcommand) || (subcommand==="add" && (!values.messageid||!values.emoji||!values.role)) || (["remove"].includes(subcommand)&&(!values.messageid||!values.emoji)),
    selfrole:(subcommand==="add"&&(!values.messageid||!values.emoji||!values.role)) || (subcommand==="remove"&&(!values.messageid||!values.emoji)) || (subcommand==="panel"&&!values.channel) || !["add","remove","list","panel"].includes(subcommand),
    ticket:(subcommand==="setup"&&!values.category)||(subcommand==="role"&&!values.role)||(["add","remove"].includes(subcommand)&&!values.user)||!["setup","role","add","remove","panel"].includes(subcommand),
    category:subcommand==="remove"&&!values.category || !["remove"].includes(subcommand),
    poll:!values.question||!values.option1||!values.option2,
    lock:subcommand==="temp"&&(!Number.isInteger(values.minutes)||values.minutes<1),
    unlock:subcommand==="temp"&&(!Number.isInteger(values.minutes)||values.minutes<1),
    purge:!Number.isInteger(values.amount)||values.amount<1||values.amount>500,
    ban:!values.user,kick:!values.user,warn:!values.user,rto:!values.user,timeout:!values.user||!values.duration,
    unban:!values.userid,
    announcement:!values.channel||!values.message,
    giveaway:!values.duration||!values.prize||!Number.isInteger(values.winners)||values.winners<1,
    role:!values.user||!values.role1||(subcommand==="tempadd"&&(!Number.isInteger(values.minutes)||values.minutes<1)),
  }[commandName];

  if(missing){
    await message.reply("❌ Missing or invalid arguments. Use `/help` for command syntax.").catch(()=>{});
    return;
  }

  const interaction={
    guild:message.guild,user:message.author,member:message.member,
    memberPermissions:message.member.permissions,channel:message.channel,client,
    options:createOptions(commandName,subcommand,values),replied:false,deferred:false,
    isChatInputCommand:()=>false,
    deferReply:async()=>{ interaction.deferred=true; },
    editReply:async payload=>{
      const data=typeof payload==='string'?{content:payload}:{...payload};
      delete data.ephemeral; if (data.content !== undefined && typeof data.content !== "string") data.content = String(data.content); interaction.replied=true; return message.reply(data);
    },
    reply:async payload=>{
      const data=typeof payload==='string'?{content:payload}:{...payload};
      delete data.ephemeral; if (data.content !== undefined && typeof data.content !== "string") data.content = String(data.content); interaction.replied=true; return message.reply(data);
    },
    followUp:async payload=>{
      const data=typeof payload==='string'?{content:payload}:{...payload};
      delete data.ephemeral; if (data.content !== undefined && typeof data.content !== "string") data.content = String(data.content); return message.reply(data);
    }
  };
  await command.execute(interaction);
}
module.exports={handlePrefixMessage};

const { SlashCommandBuilder, PermissionFlagsBits, ChannelType, EmbedBuilder } = require("discord.js");
const { getGuildSettings, updateGuildSettings } = require("../utils/settings");
const { sendLog } = require("../utils/logger");

function render(text, guild, user, count) {
  return String(text || "")
    .replaceAll("{user}", user?.toString?.() || `<@${user?.id}>`)
    .replaceAll("{server}", guild.name)
    .replaceAll("{count}", String(count ?? guild.memberCount ?? guild.members.cache.size))
    .replaceAll("{username}", user?.username || user?.user?.username || "user")
    .replaceAll("{membercount}", String(count ?? guild.memberCount ?? guild.members.cache.size));
}

async function sendWelcome(guild, user, targetChannel = null) {
  const settings = getGuildSettings(guild.id);
  const channel = targetChannel || (settings.welcomeChannelId ? guild.channels.cache.get(settings.welcomeChannelId) : null);
  if (!channel?.isTextBased()) return false;
  const member = guild.members.cache.get(user.id) || await guild.members.fetch(user.id).catch(() => null);
  const count = guild.memberCount || guild.members.cache.size;
  const text = render(settings.welcomeMessage || "Welcome {user} to **{server}**! 🎉", guild, member || user, count);
  const embed = new EmbedBuilder().setColor(0x5865f2).setTitle("👋 Welcome!")
    .setDescription(text).addFields({name:"Member Count",value:`You are member **#${count}**`,inline:true})
    .setThumbnail(user.displayAvatarURL({ size: 256 })).setTimestamp();
  if (settings.welcomeImage) embed.setImage(settings.welcomeImage);
  await channel.send({ embeds: [embed] });
  return true;
}

async function sendLeave(guild, user, targetChannel = null) {
  const settings = getGuildSettings(guild.id);
  const channel = targetChannel || (settings.leaveChannelId ? guild.channels.cache.get(settings.leaveChannelId) : null);
  if (!channel?.isTextBased()) return false;
  const count = Math.max(0, guild.memberCount || guild.members.cache.size);
  const text = render(settings.leaveMessage || "Goodbye {user} from **{server}**! We are now **{count}** members.", guild, user, count);
  const embed = new EmbedBuilder().setColor(0xed4245).setTitle("👋 Member Left")
    .setDescription(text).addFields({name:"Members Remaining",value:`**${count}**`,inline:true})
    .setThumbnail(user.displayAvatarURL({ size: 256 })).setTimestamp();
  if (settings.leaveImage) embed.setImage(settings.leaveImage);
  await channel.send({ embeds: [embed] });
  return true;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName("welcome").setDescription("Configure welcome and leave messages")
    .addSubcommand(s => s.setName("set").setDescription("Set welcome channel")
      .addChannelOption(o => o.setName("channel").setDescription("Text channel").addChannelTypes(ChannelType.GuildText).setRequired(true)))
    .addSubcommand(s => s.setName("message").setDescription("Set welcome message")
      .addStringOption(o => o.setName("text").setDescription("Use {user}, {username}, {server}, {count}, {membercount}").setRequired(true)))
    .addSubcommand(s => s.setName("disable").setDescription("Disable welcome messages"))
    .addSubcommand(s => s.setName("test").setDescription("Send a test welcome message")
      .addUserOption(o => o.setName("user").setDescription("User (defaults to you)")))
    .addSubcommand(s => s.setName("leave-set").setDescription("Set leave channel")
      .addChannelOption(o => o.setName("channel").setDescription("Text channel").addChannelTypes(ChannelType.GuildText).setRequired(true)))
    .addSubcommand(s => s.setName("leave-message").setDescription("Set leave message")
      .addStringOption(o => o.setName("text").setDescription("Use {user}, {username}, {server}, {count}, {membercount}").setRequired(true)))
    .addSubcommand(s => s.setName("leave-disable").setDescription("Disable leave messages"))
    .addSubcommand(s => s.setName("leave-test").setDescription("Send a test leave message")
      .addUserOption(o => o.setName("user").setDescription("User (defaults to you)")))
    .addSubcommand(s => s.setName("image-set").setDescription("Set a custom welcome image")
      .addAttachmentOption(o => o.setName("image").setDescription("Welcome banner/card image").setRequired(true)))
    .addSubcommand(s => s.setName("image-remove").setDescription("Remove the custom welcome image"))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

  async execute(i) {
    const sub = i.options.getSubcommand();
    if (sub === "test" || sub === "leave-test") {
      const user = i.options.getUser("user") || i.user;
      const ok = sub === "test" ? await sendWelcome(i.guild, user).catch(() => false) : await sendLeave(i.guild, user).catch(() => false);
      if (!ok) return i.reply({content:`❌ Set a valid ${sub.startsWith("leave") ? "leave" : "welcome"} channel first.`,flags:64});
      return i.reply({content:"✅ Test message sent.",flags:64});
    }
    if (sub === "image-set") {
      const image = i.options.getAttachment("image", true);
      if (!image.contentType?.startsWith("image/") && !image.url.match(/\.(png|jpe?g|gif|webp)(?:$|\?)/i)) return i.reply({content:"❌ Please upload a valid image.",flags:64});
      updateGuildSettings(i.guild.id,{welcomeImage:image.url});
      return i.reply("✅ Custom welcome image saved. New joins will use it.");
    }
    if (sub === "image-remove") { updateGuildSettings(i.guild.id,{welcomeImage:null}); return i.reply("✅ Custom welcome image removed."); }
    if (sub === "set") {
      const channel=i.options.getChannel("channel",true); updateGuildSettings(i.guild.id,{welcomeChannelId:channel.id});
      return i.reply(`✅ Welcome channel set to ${channel}.`);
    }
    if (sub === "message") {
      const text=i.options.getString("text",true); updateGuildSettings(i.guild.id,{welcomeMessage:text});
      return i.reply("✅ Welcome message updated. `{user}`, `{username}`, `{server}`, `{count}`, and `{membercount}` are supported.");
    }
    if (sub === "disable") { updateGuildSettings(i.guild.id,{welcomeChannelId:null}); return i.reply("✅ Welcome messages disabled."); }
    if (sub === "leave-set") { const channel=i.options.getChannel("channel",true); updateGuildSettings(i.guild.id,{leaveChannelId:channel.id}); return i.reply(`✅ Leave channel set to ${channel}.`); }
    if (sub === "leave-message") { const text=i.options.getString("text",true); updateGuildSettings(i.guild.id,{leaveMessage:text}); return i.reply("✅ Leave message updated. `{user}`, `{server}`, and `{count}` are supported."); }
    if (sub === "leave-disable") { updateGuildSettings(i.guild.id,{leaveChannelId:null}); return i.reply("✅ Leave messages disabled."); }
  },
  sendWelcome,
  sendLeave
};

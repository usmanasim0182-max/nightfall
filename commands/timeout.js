const { SlashCommandBuilder, PermissionFlagsBits } = require("discord.js");
const { parseDuration, formatDuration } = require("../utils/duration");
const { sendLog } = require("../utils/logger");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("timeout")
    .setDescription("Timeout a member")
    .addUserOption(o => o.setName("user").setDescription("User to timeout").setRequired(true))
    .addStringOption(o => o.setName("duration").setDescription("10m, 2h, 7d, 2w or 1y (Discord max: 28d)").setRequired(true))
    .addStringOption(o => o.setName("reason").setDescription("Reason"))
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers),

  async execute(i) {
    const user = i.options.getUser("user");
    const raw = i.options.getString("duration");
    const reason = i.options.getString("reason") || "No reason provided";
    const duration = parseDuration(raw);

    if (!duration) {
      return i.reply({
        content: "❌ Invalid duration. Use `10s`, `10m`, `2h`, `7d`, `2w`, or `1y`.",
        flags: 64
      });
    }

    const MAX_TIMEOUT = 28 * 24 * 60 * 60 * 1000;
    if (duration.ms > MAX_TIMEOUT) {
      return i.reply({
        content: "❌ Discord native timeouts can be at most **28 days**. `w` and `y` are accepted for parsing, but values above 28 days cannot be applied as a Discord timeout.",
        flags: 64
      });
    }

    const member = await i.guild.members.fetch(user.id).catch(() => null);
    if (!member) {
      return i.reply({ content: "❌ User is not in this server.", flags: 64 });
    }

    if (member.id === i.user.id) {
      return i.reply({ content: "❌ You cannot timeout yourself.", flags: 64 });
    }

    if (!member.moderatable) {
      return i.reply({
        content: "❌ I cannot timeout this member. Check role hierarchy and my Moderate Members permission.",
        flags: 64
      });
    }

    await member.timeout(duration.ms, `${reason} | By ${i.user.tag}`);

    await sendLog(i.guild, {
      title: "⏳ Member Timed Out",
      color: 0xffaa00,
      user: i.user,
      fields: [
        { name: "User", value: `${user.tag} (${user.id})` },
        { name: "Duration", value: formatDuration(duration.ms) },
        { name: "Reason", value: reason }
      ]
    });

    return i.reply(`⏳ **${user.tag}** has been timed out for **${formatDuration(duration.ms)}**.\n**Reason:** ${reason}`);
  }
};

const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ChannelType
} = require("discord.js");
const { getGuildSettings, updateGuildSettings } = require("../utils/settings");
const { sendLog } = require("../utils/logger");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("log")
    .setDescription("Manage server logging")
    .addSubcommand(s =>
      s.setName("set")
        .setDescription("Set the log channel and enable logging")
        .addChannelOption(o =>
          o.setName("channel")
            .setDescription("Text channel")
            .addChannelTypes(ChannelType.GuildText)
            .setRequired(true)
        )
    )
    .addSubcommand(s => s.setName("enable").setDescription("Enable logging"))
    .addSubcommand(s => s.setName("disable").setDescription("Disable logging"))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

  async execute(i) {
    const sub = i.options.getSubcommand();

    if (sub === "set") {
      const channel = i.options.getChannel("channel");
      updateGuildSettings(i.guild.id, {
        logChannelId: channel.id,
        logsEnabled: true
      });

      await i.reply({
        content: `✅ Logs are enabled in ${channel}.`,
        flags: 64
      });

      await sendLog(i.guild, {
        title: "📝 Logging Configured",
        color: 0x5865f2,
        user: i.user,
        fields: [{ name: "Channel", value: channel.toString() }]
      });
      return;
    }

    if (sub === "enable") {
      if (!getGuildSettings(i.guild.id).logChannelId) {
        return i.reply({
          content: "❌ Use `/log set channel:#channel` first.",
          flags: 64
        });
      }

      updateGuildSettings(i.guild.id, { logsEnabled: true });
      return i.reply({ content: "✅ Server logging enabled.", flags: 64 });
    }

    updateGuildSettings(i.guild.id, { logsEnabled: false });
    return i.reply({ content: "✅ Server logging disabled.", flags: 64 });
  }
};

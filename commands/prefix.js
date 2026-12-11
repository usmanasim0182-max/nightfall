const { SlashCommandBuilder, PermissionFlagsBits } = require("discord.js");
const { updateGuildSettings, DEFAULTS } = require("../utils/settings");
const { sendLog } = require("../utils/logger");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("prefix")
    .setDescription("Manage this server's prefix")
    .addSubcommand(s =>
      s.setName("set")
        .setDescription("Set a prefix for this server")
        .addStringOption(o =>
          o.setName("prefix")
            .setDescription("New prefix (max 5 characters, no spaces)")
            .setRequired(true)
            .setMaxLength(5)
        )
    )
    .addSubcommand(s =>
      s.setName("remove").setDescription("Reset this server's prefix to !")
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

  async execute(i) {
    const sub = i.options.getSubcommand();

    if (sub === "set") {
      const prefix = i.options.getString("prefix");
      if (!prefix || /\s/.test(prefix)) {
        return i.reply({
          content: "❌ Prefix cannot be empty or contain spaces.",
          flags: 64
        });
      }

      updateGuildSettings(i.guild.id, { prefix });

      await sendLog(i.guild, {
        title: "⚙️ Prefix Changed",
        color: 0x5865f2,
        user: i.user,
        fields: [{ name: "New Prefix", value: `\`${prefix}\`` }]
      });

      return i.reply(`✅ Prefix changed to \`${prefix}\` for **${i.guild.name}** only.`);
    }

    updateGuildSettings(i.guild.id, { prefix: DEFAULTS.prefix });

    await sendLog(i.guild, {
      title: "⚙️ Prefix Reset",
      color: 0x5865f2,
      user: i.user,
      fields: [{ name: "Prefix", value: `\`${DEFAULTS.prefix}\`` }]
    });

    return i.reply(`✅ Custom prefix removed. Prefix is now \`${DEFAULTS.prefix}\`.`);
  }
};

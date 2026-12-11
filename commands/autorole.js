const { SlashCommandBuilder, PermissionFlagsBits } = require("discord.js");
const { updateGuildSettings } = require("../utils/settings");
const { sendLog } = require("../utils/logger");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("autorole")
    .setDescription("Configure automatic role on join")
    .addSubcommand(s =>
      s.setName("set")
        .setDescription("Set the autorole")
        .addRoleOption(o => o.setName("role1").setDescription("First role to give").setRequired(true))
        .addRoleOption(o => o.setName("role2").setDescription("Second role").setRequired(false))
        .addRoleOption(o => o.setName("role3").setDescription("Third role").setRequired(false))
        .addRoleOption(o => o.setName("role4").setDescription("Fourth role").setRequired(false))
        .addRoleOption(o => o.setName("role5").setDescription("Fifth role").setRequired(false))
    )
    .addSubcommand(s => s.setName("disable").setDescription("Disable autorole"))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles),

  async execute(i) {
    const sub = i.options.getSubcommand();

    if (sub === "set") {
      const roles = [1,2,3,4,5].map(n => i.options.getRole(`role${n}`)).filter(Boolean);
      const me = i.guild.members.me;

      if (
        roles.some(role => role.managed || role.position >= me.roles.highest.position) ||
        !me?.permissions.has(PermissionFlagsBits.ManageRoles)
      ) {
        return i.reply({
          content: "❌ I cannot assign that role. It must be a normal role below my highest role, and I need Manage Roles.",
          flags: 64
        });
      }

      updateGuildSettings(i.guild.id, { autoroleIds: roles.map(r => r.id), autoroleId: null });

      await sendLog(i.guild, {
        title: "🎭 Autorole Changed",
        color: 0x5865f2,
        user: i.user,
        fields: [{ name: "Roles", value: roles.map(r => r.toString()).join(", ") }]
      });

      return i.reply(`✅ Autoroles set: ${roles.map(r => r.toString()).join(", ")}`);
    }

    updateGuildSettings(i.guild.id, { autoroleIds: [], autoroleId: null });

    await sendLog(i.guild, {
      title: "🎭 Autorole Disabled",
      color: 0x5865f2,
      user: i.user
    });

    return i.reply("✅ Autorole disabled.");
  }
};

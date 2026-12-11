const { SlashCommandBuilder } = require("discord.js");
const { list, grant, revoke, isOwner, formatDuration } = require("../utils/noprefix");

function listText(entries) {
  if (!entries.length) return "📭 No No-Prefix users have been added.";
  return `⚡ **No-Prefix Users:**\n${entries.map(e => `• <@${e.id}> — ${e.expiresAt ? `<t:${Math.floor(e.expiresAt / 1000)}:R>` : "Lifetime"}`).join("\n")}`;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName("np")
    .setDescription("Manage NightFall No-Prefix access")
    .addSubcommand(s => s
      .setName("add")
      .setDescription("Give No-Prefix access to a user")
      .addUserOption(o => o.setName("user").setDescription("User to allow No-Prefix").setRequired(true))
      .addStringOption(o => o.setName("duration").setDescription("24h, 7d, 1m, 1y; omit for lifetime").setRequired(false)))
    .addSubcommand(s => s
      .setName("remove")
      .setDescription("Remove No-Prefix access from a user")
      .addUserOption(o => o.setName("user").setDescription("User").setRequired(true)))
    .addSubcommand(s => s
      .setName("list")
      .setDescription("List No-Prefix users")),

  async execute(i) {
    if (!isOwner(i.user.id)) {
      return i.reply({ content: "❌ **Owner Only:** only an OWNER_IDS account can manage No-Prefix access.", flags: 64 });
    }

    const sub = i.options.getSubcommand();
    if (sub === "add") {
      const user = i.options.getUser("user", true);
      const duration = i.options.getString("duration");
      const parsed = formatDuration(duration);
      if (!parsed) return i.reply({ content: "❌ Invalid duration. Use `24h`, `7d`, `1m`, or `1y`.", flags: 64 });
      grant(user.id, parsed.expiresAt);
      return i.reply(`⚡ **No-Prefix added** for ${user} — **${parsed.label}**.`);
    }

    if (sub === "remove") {
      const user = i.options.getUser("user", true);
      revoke(user.id);
      return i.reply(`✅ No-Prefix removed from ${user}.`);
    }

    return i.reply({ flags: 64, content: listText(list()) });
  }
};

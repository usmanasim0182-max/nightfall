const { SlashCommandBuilder } = require("discord.js");
const { list, grant, revoke, isOwner, formatDuration } = require("../utils/premium");

function listText(entries) {
  if (!entries.length) return "📭 No Premium users have been added.";
  return `👑 **Premium Users:**\n${entries.map(e => `• <@${e.id}> — ${e.expiresAt ? `<t:${Math.floor(e.expiresAt / 1000)}:R>` : "Lifetime"}`).join("\n")}`;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName("premium")
    .setDescription("Manage NightFall Premium")
    .addSubcommand(s => s.setName("add").setDescription("Give Premium to a user")
      .addUserOption(o => o.setName("user").setDescription("User to make Premium").setRequired(true))
      .addStringOption(o => o.setName("duration").setDescription("24h, 7d, 1m, 1y; omit for lifetime").setRequired(false)))
    .addSubcommand(s => s.setName("remove").setDescription("Remove Premium from a user")
      .addUserOption(o => o.setName("user").setDescription("User to remove").setRequired(true)))
    .addSubcommand(s => s.setName("list").setDescription("List Premium users")),

  async execute(i) {
    if (!isOwner(i.user.id)) return i.reply({ content: "❌ **Owner Only:** only an OWNER_IDS account can manage Premium.", flags: 64 });
    const sub = i.options.getSubcommand();

    if (sub === "add") {
      const user = i.options.getUser("user", true);
      const duration = i.options.getString("duration");
      const parsed = formatDuration(duration);
      if (!parsed) return i.reply({ content: "❌ Invalid duration. Use `24h`, `7d`, `1m`, or `1y`.", flags: 64 });
      grant(user.id, parsed.expiresAt);
      return i.reply(`👑 **Premium added** for ${user} — **${parsed.label}**.`);
    }

    if (sub === "remove") {
      const user = i.options.getUser("user", true);
      revoke(user.id);
      return i.reply(`✅ Premium removed from ${user}.`);
    }

    return i.reply({ flags: 64, content: listText(list()) });
  }
};

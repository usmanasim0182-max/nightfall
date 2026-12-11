const { SlashCommandBuilder, PermissionFlagsBits } = require("discord.js");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("purge")
    .setDescription("Delete recent messages from this channel")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages.toString())
    .addIntegerOption(o => o
      .setName("amount")
      .setDescription("Number of messages to delete (1-500)")
      .setMinValue(1)
      .setMaxValue(500)
      .setRequired(true)),
  async execute(i) {
    if (!i.memberPermissions?.has(PermissionFlagsBits.ManageMessages))
      return i.reply({ content: "❌ Manage Messages required.", flags: 64 });
    if (!i.channel?.isTextBased?.() || !i.channel.bulkDelete)
      return i.reply({ content: "❌ This command can only be used in a text channel.", flags: 64 });

    const amount = i.options.getInteger("amount", true);
    try {
      // Discord bulkDelete accepts at most 100 messages per request.
      // Split larger purges into batches while keeping the user-facing max at 500.
      let remaining = amount;
      let totalDeleted = 0;
      while (remaining > 0) {
        const batch = Math.min(remaining, 100);
        const deleted = await i.channel.bulkDelete(batch, true);
        totalDeleted += deleted.size;
        remaining -= batch;
        if (deleted.size === 0) break;
      }
      return i.reply({ content: `🧹 Deleted **${totalDeleted}** message(s).`, flags: 64 });
    } catch (e) {
      return i.reply({ content: `❌ Purge failed: ${e.message}`, flags: 64 });
    }
  }
};

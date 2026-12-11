const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require("discord.js");
const { getGuildSettings, updateGuildSettings } = require("../utils/settings");
const { refreshTicketPanels } = require("./ticket");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("category")
    .setDescription("Manage ticket categories")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels.toString())
    .addSubcommand(s => s
      .setName("remove")
      .setDescription("Remove a category from the ticket panel")
      .addChannelOption(o => o
        .setName("category")
        .setDescription("Ticket category to remove")
        .addChannelTypes(ChannelType.GuildCategory)
        .setRequired(true))),
  async execute(i) {
    const category = i.options.getChannel("category", true);
    const settings = getGuildSettings(i.guild.id);
    const categories = Array.isArray(settings.ticketCategories) ? settings.ticketCategories : [];
    const exists = categories.some(x => String(x.categoryId) === String(category.id));

    if (!exists) {
      return i.reply({
        content: `❌ ${category} is not currently configured as a ticket category.`,
        flags: 64
      });
    }

    const next = categories.filter(x => String(x.categoryId) !== String(category.id));
    updateGuildSettings(i.guild.id, { ticketCategories: next });

    // Remove the category from already-posted ticket panels too.
    const updatedPanels = await refreshTicketPanels(i.guild).catch(() => 0);

    return i.reply({
      content: `✅ ${category} has been removed from the ticket panel.${updatedPanels ? ` Updated ${updatedPanels} existing panel(s).` : ""}`,
      flags: 64
    });
  }
};

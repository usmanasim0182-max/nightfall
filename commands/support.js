const { SlashCommandBuilder, EmbedBuilder } = require("discord.js");

module.exports = {
  data: new SlashCommandBuilder().setName("support").setDescription("Get NightFall support information"),
  async execute(i) {
    return i.reply({ embeds: [new EmbedBuilder()
      .setColor(0x5865f2)
      .setTitle("🛟 NightFall Support")
      .setDescription("If You Need Help Or Having Any Issue Join Our Server https://discord.gg/a5vZ4tkfDM")] });
  }
};

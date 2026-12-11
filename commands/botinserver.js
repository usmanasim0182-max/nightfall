const { SlashCommandBuilder, EmbedBuilder } = require("discord.js");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("botinserver")
    .setDescription("Show how many servers the bot is currently in"),

  async execute(i) {
    const count = i.client.guilds.cache.size;
    const embed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setTitle("🤖 Bot Server Count")
      .setDescription(`I am currently in **${count.toLocaleString()}** server${count === 1 ? "" : "s"}.`)
      .setTimestamp();
    return i.reply({ embeds: [embed] });
  }
};

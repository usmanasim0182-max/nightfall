const { SlashCommandBuilder } = require("discord.js");
const music = require("./music");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("247")
    .setDescription("Keep the bot connected to voice 24/7")
    .addStringOption(o =>
      o.setName("mode")
        .setDescription("24/7 mode")
        .setRequired(true)
        .addChoices(
          { name: "On", value: "on" },
          { name: "Off", value: "off" },
          { name: "Status", value: "status" }
        )
    ),

  async execute(i) {
    try {
      const mode = i.options.getString("mode", true);

      if (mode === "status") {
        return i.reply(
          `🔒 24/7 is **${music.is247(i.guild.id) ? "ON" : "OFF"}**.`
        );
      }

      if (mode === "off") {
        await music.disable247(i.guild.id);
        return i.reply("🔓 24/7 mode is now **OFF**.");
      }

      const channel = i.member?.voice?.channel;
      if (!channel) {
        return i.reply({
          content: "❌ Join the voice channel you want me to stay in first.",
          flags: 64
        });
      }

      await music.enable247(i.guild.id, channel);
      return i.reply(`🔒 24/7 mode is **ON** in <#${channel.id}>.`);
    } catch (err) {
      console.error("24/7 command error:", err);
      return i.reply({
        content: `❌ ${err?.message || "Could not change 24/7 mode."}`,
        flags: 64
      });
    }
  }
};

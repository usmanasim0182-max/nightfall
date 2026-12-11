const { SlashCommandBuilder } = require("discord.js");
const music = require("./music");
const { has: isPremium } = require("../utils/premium");

module.exports = {
  data: new SlashCommandBuilder().setName("volume").setDescription("Set music volume")
    .addIntegerOption(o => o.setName("volume").setDescription("Volume percentage").setRequired(true).setMinValue(0).setMaxValue(400)),
  async execute(i) {
    const player = music.getPlayer(i.guild.id);
    if (!player?.queue?.current) return i.reply("❌ Nothing is playing.");
    const value = i.options.getInteger("volume", true);
    const premium = isPremium(i.user.id);
    const max = premium ? 400 : 150;
    if (value > max) return i.reply({ content: `❌ Your maximum volume is **${max}%**${premium ? "" : ". Premium users can use up to **400%**."}`, flags: 64 });
    try {
      await player.setVolume(value);
      return i.reply(`🔊 Volume set to **${value}%**.`);
    } catch (err) { return i.reply(`❌ ${err?.message || "Could not change volume."}`); }
  }
};

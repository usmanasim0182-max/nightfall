const { SlashCommandBuilder } = require("discord.js");
const music = require("./music");
const { has: isPremium } = require("../utils/premium");

module.exports = {
  data: new SlashCommandBuilder().setName("lyrics").setDescription("Show lyrics for the current song (Premium only)"),
  async execute(i) {
    if (!isPremium(i.user.id)) return i.reply({ content: "👑 **Premium only:** `/lyrics` is available to Premium users.", flags: 64 });
    const player = music.getPlayer(i.guild.id);
    const track = player?.queue?.current;
    if (!track) return i.reply("❌ Nothing is playing.");
    await i.deferReply();
    const title = track.info?.title || "";
    const author = track.info?.author || "";
    try {
      const response = await fetch(`https://api.lyrics.ovh/v1/${encodeURIComponent(author)}/${encodeURIComponent(title)}`);
      if (!response.ok) throw new Error("Lyrics not found.");
      const data = await response.json();
      const lyrics = String(data.lyrics || "").trim();
      if (!lyrics) throw new Error("Lyrics not found.");
      const chunks = lyrics.match(/[\s\S]{1,3900}/g) || [];
      return i.editReply(`🎵 **${title}** — ${author}\n\n${chunks[0]}${chunks.length > 1 ? `\n\n*Lyrics truncated. Use the current song title to find the full lyrics.*` : ""}`);
    } catch (err) {
      return i.editReply(`❌ ${err?.message || "Lyrics could not be found for this track."}`);
    }
  }
};

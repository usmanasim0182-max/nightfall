const { SlashCommandBuilder } = require("discord.js");
const music = require("./music");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("pause")
    .setDescription("Pause the current SoundCloud song"),
  execute: music.pause
};

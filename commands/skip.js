const { SlashCommandBuilder } = require("discord.js");
const music = require("./music");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("skip")
    .setDescription("Skip the current SoundCloud song"),
  execute: music.skip
};

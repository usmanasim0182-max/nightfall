const { SlashCommandBuilder } = require("discord.js");
const music = require("./music");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("resume")
    .setDescription("Resume the current SoundCloud song"),
  execute: music.resume
};

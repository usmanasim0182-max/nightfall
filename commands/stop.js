const { SlashCommandBuilder } = require("discord.js");
const music = require("./music");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("stop")
    .setDescription("Stop SoundCloud music and clear the queue"),
  execute: music.stop
};

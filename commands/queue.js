const { SlashCommandBuilder } = require("discord.js");
const music = require("./music");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("queue")
    .setDescription("Show the SoundCloud music queue"),
  execute: music.queue
};

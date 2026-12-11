const { sendLog } = require("../utils/logger");

const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  EmbedBuilder
} = require("discord.js");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("poll")
    .setDescription("Create a poll")
    .addStringOption(option =>
      option
        .setName("question")
        .setDescription("Poll question")
        .setRequired(true)
    )
    .addStringOption(option =>
      option
        .setName("option1")
        .setDescription("First option")
        .setRequired(true)
    )
    .addStringOption(option =>
      option
        .setName("option2")
        .setDescription("Second option")
        .setRequired(true)
    )
    .addStringOption(option =>
      option
        .setName("option3")
        .setDescription("Third option")
        .setRequired(false)
    )
    .addStringOption(option =>
      option
        .setName("option4")
        .setDescription("Fourth option")
        .setRequired(false)
    )
    .setDefaultMemberPermissions(
      PermissionFlagsBits.ManageMessages
    ),

  async execute(interaction) {
    const question =
      interaction.options.getString("question");

    const options = [
      interaction.options.getString("option1"),
      interaction.options.getString("option2"),
      interaction.options.getString("option3"),
      interaction.options.getString("option4")
    ].filter(Boolean);

    const emojis = ["1️⃣", "2️⃣", "3️⃣", "4️⃣"];

    const description = options
      .map(
        (option, index) =>
          `${emojis[index]} ${option}`
      )
      .join("\n\n");

    const embed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setTitle("📊 Poll")
      .setDescription(
        `**${question}**\n\n${description}`
      )
      .setFooter({
        text: `Poll by ${interaction.user.tag}`
      })
      .setTimestamp();

    const message = await interaction.channel.send({
      embeds: [embed]
    });

    for (let i = 0; i < options.length; i++) {
      await message.react(emojis[i]);
    }

    await sendLog(interaction.guild, {
      title: "📊 Poll Created",
      color: 0x5865f2,
      user: interaction.user,
      fields: [
        { name: "Question", value: question.slice(0, 1024) },
        { name: "Channel", value: interaction.channel.toString() }
      ]
    });

    await interaction.reply({
      content: "✅ Poll created!",
      flags: 64
    });
  }
};
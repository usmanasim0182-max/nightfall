const { SlashCommandBuilder, EmbedBuilder, ChannelType } = require("discord.js");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("imagelink")
    .setDescription("Get the direct URL of an uploaded image")
    .addAttachmentOption(o =>
      o.setName("image").setDescription("Upload an image").setRequired(true)
    ),

  async execute(i) {
    const image = i.options.getAttachment("image", true);
    const type = String(image.contentType || "");
    const valid = type.startsWith("image/") || /\.(png|jpe?g|gif|webp)(?:$|\?)/i.test(image.url);
    if (!valid) return i.reply({ content: "❌ Please upload a valid image file.", flags: 64 });

    return i.reply({
      embeds: [
        new EmbedBuilder()
          .setColor(0x5865f2)
          .setTitle("🖼️ Image Link")
          .setDescription(`**Direct image URL:**\n${image.url}`)
          .setImage(image.url)
          .setFooter({ text: "NightFall • Image Link" })
      ]
    });
  }
};

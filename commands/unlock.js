const { SlashCommandBuilder, PermissionFlagsBits } = require("discord.js");
const timers = new Map();

module.exports = {
  data: new SlashCommandBuilder()
    .setName("unlock")
    .setDescription("Unlock the current channel")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels.toString())
    .addSubcommand(s => s.setName("temp").setDescription("Unlock temporarily").addIntegerOption(o => o.setName("minutes").setDescription("Minutes").setMinValue(1).setMaxValue(10080).setRequired(true)))
    .addSubcommand(s => s.setName("permanent").setDescription("Unlock until manually locked")),
  async execute(i) {
    if (!i.memberPermissions?.has(PermissionFlagsBits.ManageChannels)) return i.reply({ content: "❌ Manage Channels required.", flags: 64 });
    const me = i.guild.members.me;
    if (!me?.permissionsIn(i.channel).has(PermissionFlagsBits.ManageChannels)) return i.reply({ content: "❌ I need Manage Channels permission in this channel.", flags: 64 });
    await i.channel.permissionOverwrites.edit(i.guild.roles.everyone, { SendMessages: null }, { reason: `Unlocked by ${i.user.tag}` });
    const old = timers.get(i.channel.id);
    if (old) clearTimeout(old);
    if (i.options.getSubcommand() === "temp") {
      const ms = i.options.getInteger("minutes", true) * 60000;
      timers.set(i.channel.id, setTimeout(async () => {
        await i.channel.permissionOverwrites.edit(i.guild.roles.everyone, { SendMessages: false }, { reason: "NightFall temporary unlock expired" }).catch(() => {});
        timers.delete(i.channel.id);
      }, ms));
      return i.reply(`🔓 Channel unlocked for **${i.options.getInteger("minutes", true)} minute(s)**.`);
    }
    return i.reply("🔓 Channel unlocked permanently.");
  }
};

const { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder } = require('discord.js');
const { sendLog } = require('../utils/logger');

const active = new Map();

function parseDuration(input) {
  const m = /^([1-9]\d*)(s|m|h|d)$/i.exec(input.trim());
  if (!m) return null;
  const n = Number(m[1]);
  const unit = m[2].toLowerCase();
  const ms = n * ({ s: 1000, m: 60000, h: 3600000, d: 86400000 }[unit]);
  return ms <= 7 * 86400000 ? ms : null;
}

async function finish(message, host, prize, winners) {
  const reactions = message.reactions.cache.get('🎉');
  const users = reactions ? await reactions.users.fetch() : null;
  const entries = users ? [...users.filter(u => !u.bot).values()] : [];
  const picked = entries.sort(() => Math.random() - 0.5).slice(0, winners);
  const result = picked.length ? picked.map(u => `<@${u.id}>`).join(', ') : 'No valid entries.';
  const embed = new EmbedBuilder().setColor(0x8b5cf6).setTitle('🎉 Giveaway Ended')
    .setDescription(`**Prize:** ${prize}\n**Winner${picked.length === 1 ? '' : 's'}:** ${result}\n**Hosted by:** <@${host.id}>`)
    .setTimestamp();
  await message.edit({ embeds: [embed] }).catch(() => {});
  if (picked.length) await message.channel.send(`🎉 Congratulations ${result}! You won **${prize}**!`).catch(() => {});
  active.delete(message.id);
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('giveaway')
    .setDescription('Start a giveaway')
    .addStringOption(o => o.setName('duration').setDescription('Examples: 10m, 1h, 2d (max 7d)').setRequired(true))
    .addStringOption(o => o.setName('prize').setDescription('Giveaway prize').setRequired(true))
    .addIntegerOption(o => o.setName('winners').setDescription('Number of winners (1-10)').setMinValue(1).setMaxValue(10).setRequired(true))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
  async execute(i) {
    const ms = parseDuration(i.options.getString('duration', true));
    if (!ms) return i.reply({ content: '❌ Invalid duration. Use `10s`, `10m`, `1h`, or `1d` (maximum 7d).', flags: 64 });
    const prize = i.options.getString('prize', true);
    const winners = i.options.getInteger('winners', true);
    const end = Date.now() + ms;
    const embed = new EmbedBuilder().setColor(0x8b5cf6).setTitle('🎉 Giveaway!')
      .setDescription(`React with 🎉 to enter!\n\n**Prize:** ${prize}\n**Winners:** ${winners}\n**Ends:** <t:${Math.floor(end / 1000)}:R>\n**Hosted by:** ${i.user}`)
      .setTimestamp(end);
    await i.reply({ embeds: [embed] });
    const message = await i.fetchReply();
    await message.react('🎉').catch(() => {});
    const timer = setTimeout(() => finish(message, i.user, prize, winners), ms);
    active.set(message.id, timer);
    await sendLog(i.guild, { title: '🎉 Giveaway Started', color: 0x8b5cf6, user: i.user, fields: [
      { name: 'Prize', value: prize }, { name: 'Winners', value: String(winners) }
    ]});
  },
  handleButton: null,
  finish
};

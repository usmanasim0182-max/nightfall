const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { topCommands } = require('../utils/analytics');

module.exports = {
  data: new SlashCommandBuilder().setName('analytics').setDescription('Show server and bot analytics'),
  async execute(i) {
    const { load } = require('../utils/analytics');
    const data = load();
    const stats = data.guilds[i.guild.id] || { messages: 0, moderation: 0, tickets: 0, commands: {} };
    const top = topCommands(i.guild.id).map(([name, count], n) => `${n + 1}. \`/${name}\` — ${count}`).join('\n') || 'No command data yet.';
    const embed = new EmbedBuilder().setColor(0x8b5cf6).setTitle('📈 NightFall Analytics')
      .addFields(
        { name: 'Servers', value: String(i.client.guilds.cache.size), inline: true },
        { name: 'Users', value: i.client.guilds.cache.reduce((n, g) => n + (g.memberCount || 0), 0).toLocaleString(), inline: true },
        { name: 'Messages', value: String(stats.messages || 0), inline: true },
        { name: 'Moderation Actions', value: String(stats.moderation || 0), inline: true },
        { name: 'Tickets', value: String(stats.tickets || 0), inline: true },
        { name: 'Top Commands', value: top }
      ).setFooter({ text: 'Analytics are collected by NightFall' }).setTimestamp();
    return i.reply({ embeds: [embed] });
  }
};

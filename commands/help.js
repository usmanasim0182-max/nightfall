const {
  SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle
} = require("discord.js");

const pages = [
  { title: "🌙 NightFall — Moderation", fields: [
    ["`/ban user reason`","Permanently bans a member."],["`/kick user reason`","Kicks a member."],["`/timeout user duration reason`","Temporarily times out a member."],["`/rto user reason`","Removes an active timeout."],["`/warn user reason`","Warns a member."],["`/unban userid reason`","Unbans by Discord ID."],["`/purge amount`","Bulk-deletes recent messages."],["`/lock temp minutes`","Temporarily locks the channel."],["`/lock permanent`","Locks the channel."],["`/unlock temp minutes`","Temporarily unlocks the channel."],["`/unlock permanent`","Unlocks the channel."] ]},
  { title: "🎫 NightFall — Tickets & Server Setup", fields: [
    ["`/ticket setup category label`","Registers a ticket category."],["`/ticket role role`","Sets the staff role for tickets."],["`/ticket panel`","Posts the ticket panel."],["`/ticket add user`","Adds a user to the current ticket."],["`/ticket remove user`","Removes a user from the current ticket."],["Ticket close","Saves a transcript to the configured log channel."] ,["`/category remove category`","Removes a ticket category from the panel."],["`/welcome set channel`","Sets the welcome channel."],["`/welcome message text`","Sets the welcome message."],["`/welcome disable`","Disables welcome messages."],["`/welcome test user`","Tests the welcome message."],["`/welcome leave-set channel`","Sets the leave channel."],["`/welcome leave-message text`","Sets the leave message; supports {count}."],["`/welcome leave-disable`","Disables leave messages."] ]},
  { title: "⚙️ NightFall — Automation & Roles", fields: [
    ["`/automod ...`","Configure Auto Mod filters."],["`/autoresponder ...`","Manage automatic replies."],["`/autorole set role1...role5`","Give roles automatically on join."],["`/autorole disable`","Disable join autoroles."],["`/selfrole panel`","Create a reaction self-role panel."],["`/selfrole add messageid emoji role`","Connect a reaction to a role."],["`/selfrole remove messageid emoji`","Remove a reaction role."],["`/selfrole list`","List reaction self roles."],["`/log set channel`","Set the server log channel."],["`/prefix set prefix`","Set the server prefix."],["`/role add/remove`","Add or remove roles from a member."],["`/role tempadd ...`","Give roles temporarily."] ]},
  { title: "🎉 NightFall — Community & Info", fields: [
    ["`/play song`","Play a song by name or SoundCloud URL; text searches SoundCloud only."],["`/volume volume`","Set volume up to 150%; Premium users can use up to 400%."],["`/lyrics`","Show current-song lyrics (Premium only)."],["`/skip` `/stop` `/pause` `/resume`","Control SoundCloud playback."],["`/queue` `/nowplaying` `/loop`","Manage SoundCloud queue and loop mode."],["`/247 on|off|status`","Keep the bot connected to voice 24/7."],["`/support`","Get the NightFall support server."],["`/imagelink image`","Get a direct image URL."],["`/announcement channel message title`","Send an announcement embed."],["`/giveaway duration prize winners`","Start a reaction giveaway."],["`/poll question option1 option2 ...`","Create a reaction poll."],["`/serverinfo`","Show server information."],["`/analytics`","Show usage statistics."],["`/botinserver`","Show how many servers NightFall is in."],["`/help`","Open this paginated help menu."],["`/premium add user duration`","OWNER_IDS only: give Premium for 24h, 7d, 1m, 1y, or lifetime."],["`/premium remove user`","OWNER_IDS only: remove temporary or lifetime Premium."],["`/premium list`","OWNER_IDS only: list Premium users."],["`/np add user duration` / `/np remove user` / `/np list`","OWNER_IDS only: manage No-Prefix separately from Premium; duration is optional (24h, 7d, 1m, 1y, or lifetime)."],["`/antinuke enable|disable|status`","Manage Anti-Nuke protection; detects mass kicks/bans and destructive server changes."],["`/antilink enable|disable|status`","Block external links for normal members."],["`/antibot enable|disable|status`","Require the server owner to approve newly added bots within 5 minutes."],["`/ai channel channel`","Set an AI chat channel where NightFall answers normal messages."],["`/ai disable` / `/ai status`","Disable or inspect AI chat configuration."] ]}
];

function components(page) {
  const pagesRow = new ActionRowBuilder();
  for (let n = 0; n < pages.length; n++)
    pagesRow.addComponents(new ButtonBuilder().setCustomId(`help_page_${n}`).setLabel(String(n + 1)).setStyle(n === page ? ButtonStyle.Primary : ButtonStyle.Secondary));
  const navRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId("help_prev").setLabel("Previous").setStyle(ButtonStyle.Secondary).setDisabled(page === 0),
    new ButtonBuilder().setCustomId("help_next").setLabel("Next").setStyle(ButtonStyle.Secondary).setDisabled(page === pages.length - 1)
  );
  return [pagesRow, navRow];
}
function payload(page) {
  const p = pages[page];
  return { embeds: [new EmbedBuilder().setColor(0x5865f2).setTitle(p.title)
    .addFields(p.fields.map(([name,value]) => ({name,value})))
    .setFooter({ text: `NightFall Help • Page ${page + 1}/${pages.length}` })], components: components(page) };
}
const data = new SlashCommandBuilder().setName("help").setDescription("Show all NightFall commands and features");

async function execute(i) {
  // Prefix-command adapter uses a normal Message-like object; ephemeral is invalid there.
  if (typeof i.isChatInputCommand === "function" && i.isChatInputCommand()) return i.reply({ flags: 64, ...payload(0) });
  return i.reply(payload(0));
}

async function handleButton(i) {
  if (!i.isButton() || !i.customId.startsWith("help_")) return false;
  let page = Number(i.customId.replace("help_page_", ""));
  if (i.customId === "help_prev" || i.customId === "help_next") {
    const match = i.message.embeds?.[0]?.footer?.text?.match(/Page (\d+)\/(\d+)/);
    page = Math.max(0, Math.min(pages.length - 1, (Number(match?.[1] || 1) - 1) + (i.customId === "help_next" ? 1 : -1)));
  }
  if (!Number.isInteger(page) || page < 0 || page >= pages.length) return true;
  await i.update(payload(page));
  return true;
}
module.exports = { data, execute, handleButton };

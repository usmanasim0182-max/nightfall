try {
  if (typeof process.loadEnvFile === "function") process.loadEnvFile(".env");
} catch {}

const { REST, Routes } = require("discord.js");
const fs = require("node:fs");
const path = require("node:path");

const TOKEN = process.env.TOKEN || process.env.DISCORD_TOKEN;
if (!TOKEN) throw new Error("TOKEN/DISCORD_TOKEN is missing from .env");

const commandDir = path.join(__dirname, "commands");
const commands = [];
for (const file of fs.readdirSync(commandDir).filter(f => f.endsWith(".js")).sort()) {
  const command = require(path.join(commandDir, file));
  if (command?.data?.toJSON && typeof command.execute === "function") commands.push(command.data.toJSON());
}
const names = commands.map(c => c.name);
const duplicates = names.filter((name, i) => names.indexOf(name) !== i);
if (duplicates.length) throw new Error(`Duplicate command name(s): ${[...new Set(duplicates)].join(", ")}`);

const rest = new REST({ version: "10" }).setToken(TOKEN);

(async () => {
  try {
    const me = await rest.get(Routes.user());
    const clientId = me.id;

    // One registration source only: guild commands. This prevents global+guild duplicates.
    await rest.put(Routes.applicationCommands(clientId), { body: [] });
    console.log("🧹 Cleared global slash commands.");

    const guilds = await rest.get(Routes.userGuilds());
    let synced = 0;
    for (const guild of guilds) {
      try {
        await rest.put(Routes.applicationGuildCommands(clientId, guild.id), { body: commands });
        console.log(`✅ Synced ${commands.length} commands: ${guild.name}`);
        synced++;
      } catch (e) {
        console.warn(`⚠️ ${guild.name}: ${e?.message || e}`);
      }
    }
    console.log(`🎉 NightFall command sync complete: ${synced}/${guilds.length} servers.`);
  } catch (error) {
    console.error("❌ Command deployment failed:", error?.message || error);
    process.exitCode = 1;
  }
})();

const {
  SlashCommandBuilder,
  EmbedBuilder,
  PermissionFlagsBits
} = require("discord.js");
const { LavalinkManager } = require("lavalink-client");

let client = null;
let lavalink = null;

const fs = require("node:fs");
const path = require("node:path");

const MUSIC_DATA_FILE = path.join(__dirname, "..", "data", "music247.json");
let music247 = {};

try {
  if (fs.existsSync(MUSIC_DATA_FILE)) {
    music247 = JSON.parse(fs.readFileSync(MUSIC_DATA_FILE, "utf8")) || {};
  }
} catch {
  music247 = {};
}

function save247() {
  fs.mkdirSync(path.dirname(MUSIC_DATA_FILE), { recursive: true });
  fs.writeFileSync(MUSIC_DATA_FILE, JSON.stringify(music247, null, 2));
}

function is247(guildId) {
  return Boolean(music247[guildId]?.enabled);
}

function init(botClient) {
  client = botClient;

  lavalink = new LavalinkManager({
    nodes: [{
      id: process.env.LAVALINK_NAME || "public-node",
      // Public Lavalink v4 node currently listed with SoundCloud support.
      // Environment values override these defaults.
      host: process.env.LAVALINK_HOST || "freelavalinkvinster.in",
      port: Number(process.env.LAVALINK_PORT || 443),
      authorization: process.env.LAVALINK_PASSWORD || "youshallnotpass",
      secure: String(process.env.LAVALINK_SECURE || "true").toLowerCase() === "true",
      retryAmount: 5,
      retryDelay: 10_000
    }],

    sendToShard: (guildId, payload) => {
      client.guilds.cache.get(guildId)?.shard?.send(payload);
    },

    autoSkip: true,

    client: {
      id: client.user?.id || process.env.CLIENT_ID,
      username: client.user?.username || "NightFall"
    },

    playerOptions: {
      defaultSearchPlatform: "soundcloud",
      onDisconnect: {
        autoReconnect: true,
        destroyPlayer: false
      },
      // Music players are kept alive by Lavalink. /stop and /247 off
      // explicitly destroy them when appropriate.
      onEmptyQueue: {
        destroyAfterMs: null
      }
    },

    linksAllowed: true,
    linksWhitelist: [
      "soundcloud.com",
      "www.soundcloud.com",
      "on.soundcloud.com"
    ]
  });

  client.on("raw", packet => lavalink.sendRawData(packet));

  lavalink.nodeManager
    .on("connect", node => {
      console.log(`🎵 Lavalink node connected: ${node.id}`);
    })
    .on("disconnect", (node, reason) => {
      console.warn(`⚠️ Lavalink node disconnected: ${node.id}`, reason || "");
    })
    .on("reconnecting", node => {
      console.log(`🔄 Reconnecting Lavalink node: ${node.id}`);
    })
    .on("error", (node, error) => {
      console.error(`❌ Lavalink node error (${node.id}):`, error?.message || error);
    });

  lavalink
    .on("trackStart", async (player, track) => {
      const title = String(track?.info?.title || "SoundCloud").slice(0, 120);
      // Bot presence: Watching <song name>.
      client.user?.setPresence({
        status: "dnd",
        activities: [{ name: title, type: 3 }]
      });
      // Voice-channel status: show the current song in the connected VC when Discord.js supports it.
      const guild = client.guilds.cache.get(player.guildId);
      const channel = guild?.channels?.cache?.get(player.voiceChannelId);
      if (channel?.setStatus) await channel.setStatus(`🎵 ${title}`).catch(() => {});
    })
    .on("queueEnd", async player => {
      if (!is247(player.guildId)) {
        client.user?.setPresence({
          status: "dnd",
          activities: [{ name: `${client.guilds.cache.size} servers`, type: 3 }]
        });
      }
      const guild = client.guilds.cache.get(player.guildId);
      const channel = guild?.channels?.cache?.get(player.voiceChannelId);
      if (channel?.setStatus) await channel.setStatus("").catch(() => {});
    });

  return lavalink;
}

async function enable247(guildId, channel) {
  music247[guildId] = {
    enabled: true,
    voiceChannelId: channel.id
  };
  save247();

  let player = getPlayer(guildId);
  if (!player) {
    player = getLavalink().createPlayer({
      guildId,
      voiceChannelId: channel.id,
      textChannelId: null,
      selfDeaf: true,
      selfMute: false
    });
  }

  if (!player.connected) await player.connect();
  return player;
}

async function disable247(guildId) {
  delete music247[guildId];
  save247();

  const player = getPlayer(guildId);
  if (player) await destroyPlayerIfExists(guildId);
}

async function reconnect247Guilds() {
  if (!client || !lavalink) return;

  for (const [guildId, config] of Object.entries(music247)) {
    if (!config?.enabled || !config.voiceChannelId) continue;

    const guild = client.guilds.cache.get(guildId);
    if (!guild) continue;

    const channel = guild.channels.cache.get(config.voiceChannelId);
    if (!channel || !channel.isVoiceBased?.()) continue;

    try {
      await enable247(guildId, channel);
      console.log(`🔒 24/7 reconnected: ${guild.name} -> ${channel.name}`);
    } catch (error) {
      console.warn(`⚠️ Could not reconnect 24/7 in ${guild.name}: ${error?.message || error}`);
    }
  }
}

function getLavalink() {
  if (!lavalink) throw new Error("Music system is not initialized.");
  return lavalink;
}

function getPlayer(guildId) {
  return getLavalink().players.get(guildId);
}

function isSoundCloudUrl(value) {
  try {
    const u = new URL(String(value).trim());
    return [
      "soundcloud.com",
      "www.soundcloud.com",
      "on.soundcloud.com"
    ].includes(u.hostname.toLowerCase());
  } catch {
    return false;
  }
}

async function resolveMemberVoice(interaction) {
  if (!interaction.guild) return null;

  let member = interaction.member;
  if (!member?.voice) {
    member = await interaction.guild.members.fetch(interaction.user.id).catch(() => null);
  }

  return member?.voice?.channel || null;
}

async function checkVoice(interaction) {
  const channel = await resolveMemberVoice(interaction);
  if (!channel) {
    throw new Error("Join a voice channel first.");
  }

  const me = interaction.guild.members.me ||
    await interaction.guild.members.fetchMe().catch(() => null);

  const permissions = me ? channel.permissionsFor(me) : null;

  if (
    !permissions?.has(PermissionFlagsBits.Connect) ||
    !permissions?.has(PermissionFlagsBits.Speak)
  ) {
    throw new Error("I need **Connect** and **Speak** permission in that voice channel.");
  }

  return channel;
}

function getOrCreatePlayer(interaction, channel) {
  let player = getPlayer(interaction.guild.id);

  if (!player) {
    player = getLavalink().createPlayer({
      guildId: interaction.guild.id,
      voiceChannelId: channel.id,
      textChannelId: interaction.channel.id,
      selfDeaf: true,
      selfMute: false
    });
  }

  if (player.voiceChannelId && player.voiceChannelId !== channel.id) {
    throw new Error(`I'm already connected to <#${player.voiceChannelId}>.`);
  }

  return player;
}

async function searchSoundCloud(player, song, requester) {
  const query = String(song || "").trim();
  if (!query) throw new Error("Enter a song name or music URL.");

  const host = String(process.env.LAVALINK_HOST || "").trim();
  const port = Number(process.env.LAVALINK_PORT || (process.env.LAVALINK_SECURE === "false" ? 2333 : 443));
  const secure = String(process.env.LAVALINK_SECURE || "true").toLowerCase() === "true";
  const password = process.env.LAVALINK_PASSWORD || "";
  if (!host || !password) {
    throw new Error("Lavalink is not configured. Set LAVALINK_HOST and LAVALINK_PASSWORD in your hosting environment.");
  }

  const directSC = isSoundCloudUrl(query);
  let fallbackText = query;
  if (directSC) {
    try {
      const u = new URL(query);
      fallbackText = decodeURIComponent(u.pathname.split("/").filter(Boolean).pop() || "")
        .replace(/[-_]+/g, " ").replace(/\b[a-f0-9]{8,}\b/ig, "").trim();
    } catch {}
  }

  const attempts = directSC
    ? [{ label: "SoundCloud URL", identifier: query },
       ...(fallbackText ? [{ label: "YouTube fallback", identifier: `ytsearch:${fallbackText}` }] : [])]
    : [
        { label: "SoundCloud search", identifier: `scsearch:${query}` },
        { label: "YouTube fallback", identifier: `ytsearch:${query}` }
      ];

  const protocol = secure ? "https" : "http";
  const base = `${protocol}://${host}:${port}`;
  const failures = [];

  for (const attempt of attempts) {
    let response;
    let rawBody;
    try {
      const endpoint = `${base}/v4/loadtracks?${new URLSearchParams({ identifier: attempt.identifier })}`;
      response = await fetch(endpoint, {
        headers: { Authorization: password, "User-Agent": "NightFall-Discord-Bot" },
        signal: AbortSignal.timeout(15000)
      });
      rawBody = await response.text();
    } catch (error) {
      failures.push(`${attempt.label}: ${error?.message || error}`);
      continue;
    }

    if (!rawBody || !rawBody.trim()) {
      failures.push(`${attempt.label}: empty HTTP ${response.status}`);
      continue;
    }

    let result;
    try {
      result = JSON.parse(rawBody);
    } catch {
      failures.push(`${attempt.label}: non-JSON HTTP ${response.status}`);
      continue;
    }

    if (!response.ok) {
      failures.push(`${attempt.label}: HTTP ${response.status} ${result.message || result.error || ""}`.trim());
      continue;
    }

    const loadType = String(result.loadType || "").toLowerCase();
    if (loadType === "error" || result.exception) {
      failures.push(`${attempt.label}: ${result.exception?.message || result.exception?.cause || "source lookup failed"}`);
      continue;
    }

    let rawTracks = [];
    if (Array.isArray(result.data)) rawTracks = result.data;
    else if (result.data?.encoded || result.data?.track) rawTracks = [result.data];

    if (!rawTracks.length) {
      failures.push(`${attempt.label}: no matches (${result.loadType || "unknown"})`);
      continue;
    }

    const trackUtils = lavalink?.utils;
    if (typeof trackUtils?.buildTrack !== "function") {
      throw new Error("Lavalink track builder is unavailable. Check that lavalink-client is installed and initialized.");
    }

    // buildTrack uses its owning utils object as `this` internally.
    // Calling a detached function (map(raw => buildTrack(...))) loses that context
    // and causes: Cannot read properties of undefined (reading 'LavalinkManager').
    const tracks = rawTracks
      .map(raw => trackUtils.buildTrack(raw, requester))
      .filter(Boolean);
    if (tracks.length) return tracks[0];
    failures.push(`${attempt.label}: returned tracks could not be converted`);
  }

  console.warn("[NightFall Music] All search sources failed:", failures);
  throw new Error(
    `No playable tracks found. SoundCloud and fallback search were attempted. Details: ${failures.join(" | ") || "The node returned no results"}.`
  );
}

function formatDuration(ms) {
  const total = Math.max(0, Math.floor(Number(ms || 0) / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;

  if (h) return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function nowPlayingEmbed(player) {
  const track = player?.queue?.current;
  if (!track) {
    return new EmbedBuilder()
      .setColor(0x7c3aed)
      .setTitle("🎵 Now Playing")
      .setDescription("Nothing is playing.");
  }

  return new EmbedBuilder()
    .setColor(0x7c3aed)
    .setTitle("🎵 Now Playing")
    .setDescription(`**${track.info?.title || "Unknown"}**`)
    .addFields(
      {
        name: "Artist",
        value: track.info?.author || "Unknown",
        inline: true
      },
      {
        name: "Duration",
        value: formatDuration(track.info?.length),
        inline: true
      },
      {
        name: "Source",
        value: track.info?.sourceName || "Unknown",
        inline: true
      }
    )
    .setTimestamp();
}

const data = new SlashCommandBuilder()
  .setName("play")
  .setDescription("Play a song by name or music URL")
  .addStringOption(o =>
    o
      .setName("song")
      .setDescription("Song name or SoundCloud music URL")
      .setRequired(true)
  );

async function executePlay(i) {
  if (!i.guild) {
    return i.reply({
      content: "❌ This command can only be used inside a server.",
      flags: 64
    });
  }

  await i.deferReply();

  try {
    const channel = await checkVoice(i);
    const player = getOrCreatePlayer(i, channel);

    if (!player.connected) {
      await player.connect();
    }

    const song = i.options.getString("song") || i.options.getString("query");
    if (!song) throw new Error("Enter a song name.");
    const track = await searchSoundCloud(player, song, i.user);

    player.queue.add(track);

    if (!player.playing && !player.paused) {
      await player.play();
    }

    const title = track.info?.title || "Unknown";
    const author = track.info?.author || "Unknown";

    return i.editReply(
      `🎵 Added **${title}** — **${author}**\n` +
      `🔊 Source: **${track.info?.sourceName || "Music provider"}**`
    );
  } catch (err) {
    console.error("SoundCloud music error:", err);
    return i.editReply(
      `❌ ${err?.message || "SoundCloud playback failed."}`
    );
  }
}

async function destroyPlayerIfExists(guildId) {
  const player = getPlayer(guildId);
  if (!player) return;

  try {
    await player.destroy();
  } catch {
    try { player.disconnect(); } catch {}
  }
}

module.exports = {
  data,

  async execute(i) {
    return executePlay(i);
  },

  async skip(i) {
    const player = getPlayer(i.guild.id);
    if (!player?.queue?.current) return i.reply("❌ Nothing is playing.");

    try {
      await player.skip();
      return i.reply("⏭️ Skipped.");
    } catch (err) {
      return i.reply(`❌ ${err?.message || "Could not skip."}`);
    }
  },

  async stop(i) {
    const player = getPlayer(i.guild.id);
    if (!player) return i.reply("❌ Nothing is playing.");

    const keep247 = Boolean(this.is247?.(i.guild.id));

    try {
      await player.stopPlaying(true);
      if (!keep247) await destroyPlayerIfExists(i.guild.id);
      return i.reply("⏹️ Music stopped and the queue was cleared.");
    } catch (err) {
      return i.reply(`❌ ${err?.message || "Could not stop music."}`);
    }
  },

  async pause(i) {
    const player = getPlayer(i.guild.id);
    if (!player?.queue?.current) return i.reply("❌ Nothing is playing.");

    try {
      await player.pause();
      return i.reply("⏸️ Paused.");
    } catch (err) {
      return i.reply(`❌ ${err?.message || "Could not pause."}`);
    }
  },

  async resume(i) {
    const player = getPlayer(i.guild.id);
    if (!player?.queue?.current) return i.reply("❌ Nothing is playing.");

    try {
      await player.resume();
      return i.reply("▶️ Resumed.");
    } catch (err) {
      return i.reply(`❌ ${err?.message || "Could not resume."}`);
    }
  },

  async queue(i) {
    const player = getPlayer(i.guild.id);
    if (!player) return i.reply("📭 The queue is empty.");

    const current = player.queue.current;
    const tracks = player.queue.tracks || [];

    const lines = [];
    if (current) lines.push(`🎵 **Now:** ${current.info?.title || "Unknown"}`);

    tracks.slice(0, 20).forEach((track, index) => {
      lines.push(`${index + 1}. ${track.info?.title || "Unknown"}`);
    });

    return i.reply(
      lines.length
        ? lines.join("\n")
        : "📭 The queue is empty."
    );
  },

  async nowplaying(i) {
    const player = getPlayer(i.guild.id);
    return i.reply({
      embeds: [nowPlayingEmbed(player)]
    });
  },

  async loop(i) {
    const player = getPlayer(i.guild.id);
    if (!player?.queue?.current) return i.reply("❌ Nothing is playing.");

    const mode = i.options.getString("mode", true);

    try {
      player.setRepeatMode(mode);
      return i.reply(`🔁 Loop mode set to **${mode}**.`);
    } catch (err) {
      return i.reply(`❌ ${err?.message || "Could not change loop mode."}`);
    }
  },

  init,
  getPlayer,
  getLavalink,
  destroyPlayerIfExists,
  is247,
  enable247,
  disable247,
  reconnect247Guilds
};

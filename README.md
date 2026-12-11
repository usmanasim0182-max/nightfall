# NightFall

Node.js 20+ • Discord.js 14 • Moderation • Tickets • AutoMod • AutoRole • Premium/No-Prefix • SoundCloud music • Dashboard

## Setup

1. Install Node.js 20 or newer.
2. Copy `.env.example` to `.env`.
3. Add your Discord bot token and application/client ID to `.env`.
4. Install dependencies with `npm install`.
5. Register slash commands with `npm run deploy`.
6. Start with `npm start`.

## Music / Lavalink

Music uses `lavalink-client` and Lavalink v4. The included defaults point to the public Vinster node:

- Host: `freelavalinkvinster.in`
- Port: `443`
- Secure: `true`
- Password: `youshallnotpass`

The public node directory explicitly lists SoundCloud among its supported sources. Public nodes are shared community services, so uptime, rate limits, and credentials can change. If it stops working, check the node provider's live status and current connection details, then update the `LAVALINK_*` values in `.env`.

The bot intentionally searches and plays SoundCloud only; Spotify links and YouTube searches are not enabled by this project.

## Important

- Never share your `.env` file or Discord bot token.
- The public Lavalink node is independent of this bot; a healthy bot cannot guarantee third-party node uptime.
- For stable production use, run your own Lavalink v4 instance or use a trusted paid host.

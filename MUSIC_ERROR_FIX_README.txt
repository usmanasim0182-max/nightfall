NIGHTFALL MUSIC SEARCH FIX

The error in the console is a Lavalink source error:
"Something went wrong while looking up the track."
This means the configured node accepted the request but its SoundCloud source
failed to resolve it. The bot cannot repair a broken source plugin on a remote
public node.

This patch changes /play behavior:
- For a song name: tries scsearch first, then ytsearch as a fallback.
- For a direct SoundCloud URL: tries resolving the URL, then searches using
  the readable track slug as a fallback.
- Skips Lavalink error loadTypes and continues to the next source.
- Reports diagnostic details if all sources fail.
- Displays the actual source name for the selected track.

Keep your current hosting .env and node values. Ensure the node supports the
Lavalink v4 REST API and has the SoundCloud and/or YouTube source plugins
enabled. The fallback only works if YouTube search is enabled on that node.

Install:
1. Stop the bot.
2. Upload/extract this ZIP over the project.
3. Keep the existing .env.
4. Run npm install if dependencies changed, then restart.
5. Test /play with a song title.

Verification: all JavaScript files passed `node --check` and the ZIP archive
integrity was checked. This is not a live Discord/Lavalink playback test.

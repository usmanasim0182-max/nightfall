#!/data/data/com.termux/files/usr/bin/bash
# NightFall Termux 24/7-style runner.
# Keep Termux awake while this process is running and restart Node if it exits.
termux-wake-lock 2>/dev/null || true
cd "$(dirname "$0")"
while true; do
  echo "[$(date)] Starting NightFall..."
  node index.js
  code=$?
  echo "[$(date)] NightFall stopped with code $code. Restarting in 5 seconds..."
  sleep 5
done

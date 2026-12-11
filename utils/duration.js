function parseDuration(input) {
  if (!input) return null;

  const match = String(input)
    .trim()
    .toLowerCase()
    .match(/^(\d+(?:\.\d+)?)\s*(s|m|h|d|w|y)$/);

  if (!match) return null;

  const value = Number(match[1]);
  const unit = match[2];
  const multipliers = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
    w: 7 * 24 * 60 * 60 * 1000,
    y: 365 * 24 * 60 * 60 * 1000
  };

  const ms = value * multipliers[unit];
  if (!Number.isFinite(ms) || ms <= 0) return null;

  return { ms, label: `${match[1]}${unit}` };
}

function formatDuration(ms) {
  const units = [
    ["y", 365 * 24 * 60 * 60 * 1000],
    ["w", 7 * 24 * 60 * 60 * 1000],
    ["d", 24 * 60 * 60 * 1000],
    ["h", 60 * 60 * 1000],
    ["m", 60 * 1000],
    ["s", 1000]
  ];

  for (const [name, size] of units) {
    if (ms >= size) return `${Math.round(ms / size)}${name}`;
  }

  return "0s";
}

module.exports = { parseDuration, formatDuration };

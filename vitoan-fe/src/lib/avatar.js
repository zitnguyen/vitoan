const AVATAR_BACKGROUNDS = ["b6e3f4", "ffd5dc", "c0f0c0", "ffdfbf", "d6c6f5"];

export function avatarBackground(idx = 0) {
  return AVATAR_BACKGROUNDS[idx % AVATAR_BACKGROUNDS.length];
}

export function avatarUrl(seed, idx = 0) {
  const bg = AVATAR_BACKGROUNDS[idx % AVATAR_BACKGROUNDS.length];
  return `https://api.dicebear.com/9.x/big-smile/svg?seed=${encodeURIComponent(seed)}&backgroundColor=${bg}`;
}

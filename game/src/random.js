// Seeded random numbers for Emberfall Skirmish. One small generator drives the
// map layout, the AI tie-breaks and every hit roll, so a seed replays the
// same battle exactly. No other source of randomness is used anywhere.
export function makeRng(seed) {
  let a = seed >>> 0;
  if (a === 0) a = 0x9e3779b9;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function intRng(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

export function pickRng(rng, list) {
  return list[Math.floor(rng() * list.length)];
}

export function shuffleRng(rng, list) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

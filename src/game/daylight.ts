// How the sky and the light look at each hour. Pure data, so tests can check it.
const night = ["2c3a6c", "3e4e88", "18224e", "24306a", "0a1030", "e8eefc", "8090b8", "a8bcf0", "8c9cd4", "5a5c78", "1c2444"];

/**
 * Colours: horizon away from and towards the sun, the same two for the middle sky, zenith, sun or moon, its glow,
 * sunlight or moonlight, light from the sky, light from the ground, cloud.
 * Numbers: strength of the first light, strength of the other two, share of lit windows, stars, brightness of the water.
 * At 5.5 and 18.5 sun and moon swap sides, so there the sky must be the same all round and the first light off.
 */
const frames: [hour: number, colours: string[], numbers: number[]][] = [
  [0, night, [2.4, 2.6, 0.35, 1, 0.4]], // midnight: many have gone to bed
  [4.5, night, [2, 2.6, 0.25, 1, 0.4]],
  [5.5, ["6a5a80", "6a5a80", "3a4170", "3a4170", "18204a", "ffe0c0", "c08080", "ffb080", "9098d0", "706a78", "2c2a44"], [0, 2.7, 0.26, 0.4, 0.45]], // dawn
  [6.25, ["9a8ab0", "ffb48a", "7a88bc", "f4b0a8", "4a70b0", "fff0d0", "ffc890", "ffb080", "b8bce6", "a08c88", "6a5460"], [2.6, 2.3, 0.14, 0, 0.9]], // sunrise
  [8, ["d4e2ec", "ffe9cc", "9cc4e6", "c4dcea", "4a8cd0", "fffbe6", "ffeec8", "ffe4c0", "cfe0f4", "a89c88", "7c8490"], [4, 2.6, 0.03, 0, 1.1]], // morning
  [12, ["c4dff0", "d8ecf6", "84baea", "96c6ee", "3478c8", "fffdf2", "fff6dc", "fff6e6", "d4e6fa", "b0a48e", "8a94a0"], [4.6, 2.8, 0.02, 0, 1.2]], // noon
  [16, ["d0dce4", "f6e2c0", "94b8e0", "bcd0e0", "4480c4", "fffae0", "ffe8b8", "ffe6bc", "ccd8f0", "b09c88", "84848c"], [4.4, 2.7, 0.05, 0, 1.1]], // afternoon
  [17.45, ["8f6b8f", "ffa866", "666ba8", "ed9e8f", "40599e", "fff5cc", "ffcc80", "ffa864", "b4b8e2", "b08a78", "6b4550"], [4.4, 2.6, 0.24, 0, 1]], // sunset
  [18, ["7a5c86", "f07c58", "4c4c86", "b06a80", "2a3a78", "ffd8a0", "ff9a60", "ff8a54", "9490c4", "806c70", "4a3048"], [1.2, 2.6, 0.36, 0.1, 0.6]],
  [18.5, ["5a4674", "5a4674", "343668", "343668", "141c48", "e8eefc", "a08098", "ff8a54", "9098d0", "706a78", "2c2648"], [0, 2.7, 0.44, 0.4, 0.35]], // dusk
  [20, ["344276", "485890", "1e2856", "2a3872", "0e153a", "e8eefc", "8090b8", "a8bcf0", "94a2d8", "62627c", "20284a"], [2.2, 2.7, 0.55, 1, 0.42]], // night
  [24, night, [2.4, 2.6, 0.35, 1, 0.4]],
];

const rgb = (hex: string) => [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);

/** The look at `hour` (0 to 24, with fractions), blended between the two closest frames. `sun` points to the sun, or to the moon at night. */
export function daylight(hour: number) {
  const next = frames.findIndex(f => f[0] > hour), [h0, c0, n0] = frames[next - 1], [h1, c1, n1] = frames[next];
  const k = (hour - h0) / (h1 - h0), mix = (a: number, b: number) => a + (b - a) * k;
  const [light, ambient, lit, stars, water] = n0.map((n, i) => mix(n, n1[i]));
  // shortcut: up at 6, down at 18 all year; use the date and latitude if real sun times matter.
  const day = hour >= 5.5 && hour < 18.5, along = day ? (hour - 5.5) / 13 : ((hour + 5.5) % 24) / 11;
  const angle = -0.14 + along * (Math.PI + 0.28), sun = [Math.cos(angle), Math.sin(angle), 0.26]; // east to west, leaning south
  return {
    sun: sun.map(v => v / Math.hypot(...sun)),
    colours: c0.map((c, i) => { const b = rgb(c1[i]); return rgb(c).map((a, j) => mix(a, b[j])); }),
    light, ambient, lit, stars, water,
  };
}

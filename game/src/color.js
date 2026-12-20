// Tiny colour helpers: hex mixing for fog, shading and palette blends.

export function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbCss(r, g, b, a = 1) {
  return `rgba(${r | 0},${g | 0},${b | 0},${a})`;
}

/** Blend two hex colours, t=0 gives a, t=1 gives b. Returns css. */
export function mixHex(a, b, t, alpha = 1) {
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  return rgbCss(
    ca[0] + (cb[0] - ca[0]) * t,
    ca[1] + (cb[1] - ca[1]) * t,
    ca[2] + (cb[2] - ca[2]) * t,
    alpha,
  );
}

/** Blend two hex colours and stay in hex, for further shading/fogging. */
export function mixHexToHex(a, b, t) {
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  const r = Math.round(ca[0] + (cb[0] - ca[0]) * t);
  const g = Math.round(ca[1] + (cb[1] - ca[1]) * t);
  const bl = Math.round(ca[2] + (cb[2] - ca[2]) * t);
  return `#${((r << 16) | (g << 8) | bl).toString(16).padStart(6, '0')}`;
}

/** Scale a hex colour's brightness by k (1 = unchanged). Returns css. */
export function shadeHex(hex, k, alpha = 1) {
  const c = hexToRgb(hex);
  return rgbCss(
    Math.min(255, c[0] * k),
    Math.min(255, c[1] * k),
    Math.min(255, c[2] * k),
    alpha,
  );
}

/** Apply fog: mix a css-ready hex toward the fog colour by amount. */
export function fogged(hex, fogHex, amount) {
  return mixHex(hex, fogHex, Math.max(0, Math.min(1, amount)));
}

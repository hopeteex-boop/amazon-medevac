// The river and everything that stands on its banks: a winding channel
// carved through jungle hills, twenty-seven villages with stilt huts and
// a white clinic, storm cells, and the buoy lanes where floatplanes land.
import { WORLD } from './config.js';
import { clamp, fbm, hash2, lerp, smoothstep } from './random.js';

/** Centre line of the great river at northing z (metres). */
export function riverCenter(z) {
  return 260 * Math.sin(z * 0.00135) + 150 * Math.sin(z * 0.0038 + 1.7) + 60 * Math.sin(z * 0.0091 + 0.4);
}

/** Half-width of open water at northing z. */
export function riverHalf(z) {
  return WORLD.riverHalfBase + 20 * Math.sin(z * 0.0022 + 2.1) + 8 * Math.sin(z * 0.0077);
}

/** Heading of the river's flow at z, radians from north, clockwise. */
export function riverHeading(z) {
  const dz = 40;
  return Math.atan2(riverCenter(z + dz) - riverCenter(z - dz), 2 * dz);
}

/** Signed distance from the channel centre line (positive = east bank). */
export function riverOffset(x, z) {
  return x - riverCenter(z);
}

export function isWater(x, z) {
  return Math.abs(riverOffset(x, z)) < riverHalf(z) - 4;
}

/**
 * Ground height in metres. Jungle hills rise away from the channel;
 * the river carves a flat, dark bed below water level (y = 0), with a
 * pale sand bar where the bank shelves.
 */
export function terrainHeight(x, z) {
  const d = Math.abs(riverOffset(x, z));
  const half = riverHalf(z);
  const hills = 10
    + 27 * fbm(x * 0.0016 + 7.3, z * 0.0016 - 2.1, 11)
    + 8 * fbm(x * 0.008, z * 0.008, 23);
  const ridge = smoothstep(520, 1750, d) * (95 + 125 * fbm(x * 0.0007 - 4, z * 0.0007 + 9, 31));
  // Banks shelve gently so villages and the landing lane have a clear
  // approach corridor; the high jungle stands back from the water.
  const bankRamp = 0.22 + 0.78 * smoothstep(half, half + 560, d);
  const land = Math.max(5, (hills + ridge) * bankRamp);
  const carve = smoothstep(half - 6, half + 120, d);
  return lerp(-3.2, land, carve);
}

/** Slope estimate, for shading and for "that hillside is steep" checks. */
export function terrainSlope(x, z) {
  const e = 14;
  const dx = terrainHeight(x + e, z) - terrainHeight(x - e, z);
  const dz = terrainHeight(x, z + e) - terrainHeight(x, z - e);
  return Math.min(1, Math.hypot(dx, dz) / (2 * e));
}

const VILLAGE_NAMES = [
  'Porto Esperança', 'Santa Rosa do Rio', 'Boa Vista do Lago', 'São Miguel das Águas',
  'Vila do Remanso', 'Porto das Garças', 'Santa Clara', 'Bom Jesus do Rio',
  'Vila Nova Esperança', 'Porto Alegre do Sul', 'São Pedro do Igarapé', 'Santa Luzia',
  'Vila do Jacaré', 'Porto Seguro do Norte', 'Nossa Senhora do Rio', 'Vila Três Irmãos',
  'Santa Maria do Lago', 'Porto das Flores', 'São João da Margem', 'Vila do Pescador',
  'Santa Rita do Rio', 'Boa Esperança', 'Porto do Sol Nascente', 'Vila das Palmeiras',
  'São Francisco do Rio', 'Santa Ana do Lago', 'Última Esperança',
];

/** The 27 villages, alternating banks, marching north up the river. */
export const VILLAGES = VILLAGE_NAMES.map((name, i) => {
  const z = 900 + i * 1080 + hash2(i, 77, 5) * 260;
  const side = i % 2 === 0 ? 1 : -1;
  const x = riverCenter(z) + side * (riverHalf(z) + 58);
  return { index: i, name, x, z, side, seed: 1000 + i * 131, y: terrainHeight(x, z) };
});

/** Hut layout for a village: deterministic ring of stilt houses. */
export function villageHuts(village) {
  const huts = [];
  const count = 7 + Math.floor(hash2(village.index, 3, 9) * 5);
  for (let i = 0; i < count; i += 1) {
    const t = hash2(village.index, i, 41);
    const along = (t - 0.5) * 190;
    const inland = 12 + hash2(village.index, i, 43) * 74;
    const x = village.x + village.side * inland + (hash2(village.index, i, 47) - 0.5) * 26;
    const z = village.z + along;
    huts.push({
      x, z,
      y: terrainHeight(x, z),
      w: 9 + hash2(village.index, i, 53) * 6,
      d: 8 + hash2(village.index, i, 59) * 5,
      h: 4.6 + hash2(village.index, i, 61) * 2.2,
      rot: (hash2(village.index, i, 67) - 0.5) * 0.7,
      tone: hash2(village.index, i, 71),
    });
  }
  return huts;
}

/** The four storm cells: dark towers the later sorties must thread past. */
export const STORM_CELLS = [
  { x: riverCenter(11800) + 330, z: 11800, radius: 620 },
  { x: riverCenter(17600) - 380, z: 17600, radius: 720 },
  { x: riverCenter(20500) + 300, z: 20500, radius: 660 },
  { x: riverCenter(23800) - 340, z: 23800, radius: 700 },
];

/** How deep inside a storm cell a point is: 0 clear, 1 at the core. */
export function stormIntensity(x, z) {
  let worst = 0;
  for (const cell of STORM_CELLS) {
    const d = Math.hypot(x - cell.x, z - cell.z);
    worst = Math.max(worst, 1 - smoothstep(cell.radius * 0.35, cell.radius, d));
  }
  return worst;
}

/** Buoy lane for a water landing just beyond a village. */
export function landingLane(village) {
  const z0 = village.z + 720;
  const z1 = village.z + 1420;
  return { z0, z1, x0: riverCenter(z0), x1: riverCenter(z1) };
}

/** Is a point inside the buoy lane (with a little mercy at the edges)? */
export function inLandingLane(lane, x, z) {
  if (z < lane.z0 - 60 || z > lane.z1 + 160) return false;
  const t = clamp((z - lane.z0) / (lane.z1 - lane.z0), 0, 1);
  const cx = lerp(lane.x0, lane.x1, t);
  return Math.abs(x - cx) < riverHalf(z) * 0.72;
}

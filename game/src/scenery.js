// Scenery that stands on the terrain: rainforest canopy, stilt villages
// with a white clinic, dugout boats, cumulus and the dark storm towers.
// Everything is deterministic from the lattice hash — the same jungle
// every flight, no assets, no network.
import { WORLD } from './config.js';
import { VILLAGES, STORM_CELLS, isWater, riverCenter, riverHalf, terrainHeight, villageHuts } from './terrain.js';
import { hash2, clamp } from './random.js';
import { fogged, mixHex } from './color.js';

const TRUNK = '#5a4632';
const THATCH = '#6e5130';
const THATCH_DARK = '#6d5433';
const WOOD = ['#c49a68', '#b58a58', '#cda671', '#a87f52'];
const CLINIC_WALL = '#f4efe2';
const CLINIC_ROOF = '#b8433a';

function fogAmount(depth) {
  return clamp((depth - WORLD.fogNear) / (WORLD.fogFar - WORLD.fogNear), 0, 1);
}

/** Collect tree drawables around the focus point, sorted far to near. */
export function collectTrees(focus, palette) {
  const trees = [];
  const cell = 46;
  const range = 980;
  const ix0 = Math.floor((focus.x - range) / cell);
  const ix1 = Math.floor((focus.x + range) / cell);
  const iz0 = Math.floor((focus.z - range) / cell);
  const iz1 = Math.floor((focus.z + range) / cell);
  for (let ix = ix0; ix <= ix1; ix += 1) {
    for (let iz = iz0; iz <= iz1; iz += 1) {
      const density = hash2(ix, iz, 7);
      if (density > 0.74) continue;
      const x = ix * cell + hash2(ix, iz, 8) * cell;
      const z = iz * cell + hash2(ix, iz, 9) * cell;
      const dist = Math.hypot(x - focus.x, z - focus.z);
      if (dist > range || dist < 26) continue;
      if (isWater(x, z)) continue;
      const y = terrainHeight(x, z);
      if (y < 2.4) continue;
      // Keep village clearings open so the clinic reads from the air.
      let inClearing = false;
      for (const village of VILLAGES) {
        if (Math.abs(village.z - z) < 190 && Math.hypot(village.x - x, village.z - z) < 150) {
          inClearing = true;
          break;
        }
      }
      if (inClearing) continue;
      const emergent = hash2(ix, iz, 10) > 0.93;
      const height = emergent ? 26 + hash2(ix, iz, 11) * 10 : 10 + hash2(ix, iz, 11) * 10;
      trees.push({
        x, y, z, dist, height,
        canopy: (emergent ? 16 : 11) + hash2(ix, iz, 12) * 8,
        tone: hash2(ix, iz, 13),
        palm: hash2(ix, iz, 14) > 0.82 && y < 14,
        palette,
      });
    }
  }
  trees.sort((a, b) => b.dist - a.dist);
  return trees;
}

export function drawTree(ctx, project, tree) {
  const base = project({ x: tree.x, y: tree.y, z: tree.z });
  const top = project({ x: tree.x, y: tree.y + tree.height, z: tree.z });
  if (!base || !top) return;
  const fog = fogAmount(base.depth);
  const scale = base.scale || 1;
  const canopyR = Math.max(1.6, tree.canopy * scale * 0.62);
  // Trunk, leaning a touch for palms.
  ctx.beginPath();
  ctx.moveTo(base.x, base.y);
  ctx.lineTo(top.x + (tree.palm ? canopyR * 0.22 : 0), top.y + canopyR * 0.5);
  ctx.strokeStyle = fogged(TRUNK, tree.palette.fog, fog);
  ctx.lineWidth = Math.max(1, 0.55 * scale);
  ctx.stroke();

  const cx = top.x + (tree.palm ? canopyR * 0.22 : 0);
  const cy = top.y + canopyR * 0.42;
  const baseGreen = tree.tone > 0.5 ? tree.palette.jungleHi : tree.palette.jungleLo;
  if (tree.palm) {
    // Fronds: arcs drooping from the crown.
    ctx.strokeStyle = fogged(baseGreen, tree.palette.fog, fog);
    ctx.lineWidth = Math.max(1.2, canopyR * 0.16);
    ctx.lineCap = 'round';
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * Math.PI * 2 + tree.tone * 3;
      const ex = cx + Math.cos(a) * canopyR * 1.25;
      const ey = cy + Math.sin(a) * canopyR * 0.34 + canopyR * 0.5;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.quadraticCurveTo(cx + Math.cos(a) * canopyR * 0.8, cy - canopyR * 0.42, ex, ey);
      ctx.stroke();
    }
    return;
  }
  // Broadleaf canopy: three overlapping lobes, sunlit side brighter.
  const lobes = [
    { dx: -0.42, dy: 0.16, r: 0.72, k: 0.78 },
    { dx: 0.42, dy: 0.2, r: 0.68, k: 0.9 },
    { dx: 0, dy: -0.18, r: 0.95, k: 1.08 },
  ];
  for (const lobe of lobes) {
    ctx.beginPath();
    ctx.ellipse(cx + lobe.dx * canopyR, cy + lobe.dy * canopyR,
      canopyR * lobe.r, canopyR * lobe.r * 0.78, 0, 0, Math.PI * 2);
    ctx.fillStyle = fogged(shadeToHex(baseGreen, lobe.k * tree.palette.ambient), tree.palette.fog, fog);
    ctx.fill();
  }
  // A few sun flecks on the crown.
  if (canopyR > 9) {
    ctx.fillStyle = fogged('#93bd63', tree.palette.fog, fog);
    for (let i = 0; i < 3; i += 1) {
      const fx = cx + (hash2(i, tree.x | 0, 21) - 0.5) * canopyR * 1.2;
      const fy = cy - canopyR * (0.25 + hash2(i, tree.z | 0, 22) * 0.4);
      ctx.beginPath();
      ctx.ellipse(fx, fy, canopyR * 0.11, canopyR * 0.06, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** shadeHex returns css; this keeps a hex for further fog mixing. */
function shadeToHex(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, ((n >> 16) & 255) * k);
  const g = Math.min(255, ((n >> 8) & 255) * k);
  const b = Math.min(255, (n & 255) * k);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

/** One stilt hut: walls, thatch prism roof, warm window at dusk. */
function drawHut(ctx, project, hut, palette, lamps) {
  const cos = Math.cos(hut.rot);
  const sin = Math.sin(hut.rot);
  const corner = (lx, ly, lz) => project({
    x: hut.x + lx * cos - lz * sin,
    y: hut.y + ly,
    z: hut.z + lx * sin + lz * cos,
  });
  const hw = hut.w / 2;
  const hd = hut.d / 2;
  const stilts = 2.2;
  const wallTop = stilts + hut.h;
  const ridge = wallTop + hut.h * 0.62;
  const faces = [
    { pts: [corner(-hw, stilts, hd), corner(hw, stilts, hd), corner(hw, wallTop, hd), corner(-hw, wallTop, hd)], color: WOOD[(hut.tone * 4) | 0] },
    { pts: [corner(hw, stilts, hd), corner(hw, stilts, -hd), corner(hw, wallTop, -hd), corner(hw, wallTop, hd)], color: shadeToHex(WOOD[(hut.tone * 4) | 0], 0.8) },
    { pts: [corner(-hw - 0.7, wallTop, hd + 0.7), corner(hw + 0.7, wallTop, hd + 0.7), corner(hw + 0.7, ridge, 0), corner(-hw - 0.7, ridge, 0)], color: THATCH },
    { pts: [corner(hw + 0.7, wallTop, -hd - 0.7), corner(-hw - 0.7, wallTop, -hd - 0.7), corner(-hw - 0.7, ridge, 0), corner(hw + 0.7, ridge, 0)], color: THATCH_DARK },
  ];
  let depth = 0;
  for (const face of faces) {
    if (face.pts.some((p) => p === null)) return;
    depth = face.pts[0].depth;
  }
  const fog = fogAmount(depth);
  for (const face of faces) {
    ctx.beginPath();
    ctx.moveTo(face.pts[0].x, face.pts[0].y);
    for (let i = 1; i < 4; i += 1) ctx.lineTo(face.pts[i].x, face.pts[i].y);
    ctx.closePath();
    ctx.fillStyle = fogged(shadeToHex(face.color, palette.ambient), palette.fog, fog);
    ctx.fill();
  }
  if (lamps) {
    const win = corner(0, stilts + hut.h * 0.55, hd + 0.15);
    if (win) {
      const r = Math.max(1.6, 0.5 * (win.scale || 1));
      const glow = ctx.createRadialGradient(win.x, win.y, 0, win.x, win.y, r * 5);
      glow.addColorStop(0, 'rgba(255,196,96,0.95)');
      glow.addColorStop(1, 'rgba(255,196,96,0)');
      ctx.beginPath();
      ctx.arc(win.x, win.y, r * 5, 0, Math.PI * 2);
      ctx.fillStyle = glow;
      ctx.fill();
    }
  }
}

/** The white clinic with its red cross — the drop target's landmark. */
function drawClinic(ctx, project, village, palette, lamps, time) {
  const x = village.x;
  const z = village.z;
  const y = village.y;
  const hw = 11;
  const hd = 8;
  const wallTop = 7.5;
  const ridge = 11;
  const corner = (lx, ly, lz) => project({ x: x + lx, y: y + ly, z: z + lz });
  const faces = [
    { pts: [corner(-hw, 0, hd), corner(hw, 0, hd), corner(hw, wallTop, hd), corner(-hw, wallTop, hd)], color: CLINIC_WALL },
    { pts: [corner(hw, 0, hd), corner(hw, 0, -hd), corner(hw, wallTop, -hd), corner(hw, wallTop, hd)], color: shadeToHex(CLINIC_WALL, 0.86) },
    { pts: [corner(-hw - 1, wallTop, hd + 1), corner(hw + 1, wallTop, hd + 1), corner(hw + 1, ridge, 0), corner(-hw - 1, ridge, 0)], color: CLINIC_ROOF },
    { pts: [corner(hw + 1, wallTop, -hd - 1), corner(-hw - 1, wallTop, -hd - 1), corner(-hw - 1, ridge, 0), corner(hw + 1, ridge, 0)], color: shadeToHex(CLINIC_ROOF, 0.82) },
  ];
  for (const face of faces) if (face.pts.some((p) => p === null)) return;
  const fog = fogAmount(faces[0].pts[0].depth);
  for (const face of faces) {
    ctx.beginPath();
    ctx.moveTo(face.pts[0].x, face.pts[0].y);
    for (let i = 1; i < 4; i += 1) ctx.lineTo(face.pts[i].x, face.pts[i].y);
    ctx.closePath();
    ctx.fillStyle = fogged(shadeToHex(face.color, palette.ambient), palette.fog, fog);
    ctx.fill();
    ctx.strokeStyle = 'rgba(30,36,30,0.2)';
    ctx.stroke();
  }
  // Red cross flat on the roof slope, readable from the air.
  const cross = [
    [corner(-4.6, wallTop + 1.9, hd * 0.52), corner(4.6, wallTop + 1.9, hd * 0.52),
      corner(4.6, wallTop + 2.9, hd * 0.2), corner(-4.6, wallTop + 2.9, hd * 0.2)],
    [corner(-1.5, wallTop + 0.9, hd * 0.84), corner(1.5, wallTop + 0.9, hd * 0.84),
      corner(1.5, wallTop + 3.5, hd * 0.02), corner(-1.5, wallTop + 3.5, hd * 0.02)],
  ];
  ctx.fillStyle = fogged('#c62f2f', palette.fog, fog);
  for (const pts of cross) {
    if (pts.some((p) => p === null)) continue;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < 4; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.fill();
  }
  // Flag pole with a waving white flag.
  const poleBase = corner(hw + 4, 0, hd);
  const poleTop = corner(hw + 4, 15, hd);
  if (poleBase && poleTop) {
    ctx.beginPath();
    ctx.moveTo(poleBase.x, poleBase.y);
    ctx.lineTo(poleTop.x, poleTop.y);
    ctx.strokeStyle = '#6b5a44';
    ctx.lineWidth = Math.max(1, 0.22 * (poleTop.scale || 1));
    ctx.stroke();
    const wave = Math.sin(time * 6 + village.index) * 0.35;
    const flagEnd = corner(hw + 4 + 4.6, 14.2 + wave, hd);
    const flagLow = corner(hw + 4, 12.6, hd);
    if (flagEnd && flagLow) {
      ctx.beginPath();
      ctx.moveTo(poleTop.x, poleTop.y);
      ctx.lineTo(flagEnd.x, flagEnd.y);
      ctx.lineTo(flagLow.x, flagLow.y);
      ctx.closePath();
      ctx.fillStyle = '#f7f3ea';
      ctx.fill();
    }
  }
  if (lamps) {
    const lamp = corner(0, wallTop * 0.6, hd + 0.4);
    if (lamp) {
      const r = Math.max(2, 0.8 * (lamp.scale || 1));
      const glow = ctx.createRadialGradient(lamp.x, lamp.y, 0, lamp.x, lamp.y, r * 7);
      glow.addColorStop(0, 'rgba(255,210,120,0.95)');
      glow.addColorStop(1, 'rgba(255,210,120,0)');
      ctx.beginPath();
      ctx.arc(lamp.x, lamp.y, r * 7, 0, Math.PI * 2);
      ctx.fillStyle = glow;
      ctx.fill();
    }
  }
}

/** Draw every village within range: huts, clinic, dock and boats. */
export function drawVillages(ctx, project, focus, palette, time) {
  const lamps = palette.ambient < 0.86;
  for (const village of VILLAGES) {
    const dist = Math.hypot(village.x - focus.x, village.z - focus.z);
    if (dist > 1650) continue;
    for (const hut of villageHuts(village)) drawHut(ctx, project, hut, palette, lamps);
    drawClinic(ctx, project, village, palette, lamps, time);
    // Dock reaching into the river, with a dugout canoe alongside.
    const bankX = riverCenter(village.z) + village.side * (riverHalf(village.z) - 6);
    const dockA = project({ x: village.x - village.side * 14, y: village.y + 1.2, z: village.z + 26 });
    const dockB = project({ x: bankX, y: 1.1, z: village.z + 26 });
    if (dockA && dockB) {
      ctx.beginPath();
      ctx.moveTo(dockA.x, dockA.y);
      ctx.lineTo(dockB.x, dockB.y);
      ctx.strokeStyle = fogged('#7d6242', palette.fog, fogAmount(dockA.depth));
      ctx.lineWidth = Math.max(1.5, 1.6 * (dockA.scale || 1));
      ctx.stroke();
    }
    const boatX = bankX - village.side * 7;
    const boat = project({ x: boatX, y: 0.5, z: village.z + 44 });
    if (boat) {
      const s = boat.scale || 1;
      ctx.beginPath();
      ctx.ellipse(boat.x, boat.y, Math.max(2, 1.1 * s), Math.max(1, 4.6 * s), 0.12, 0, Math.PI * 2);
      ctx.fillStyle = fogged('#6d4f30', palette.fog, fogAmount(boat.depth));
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(boat.x, boat.y, Math.max(1.2, 0.62 * s), Math.max(0.8, 3.4 * s), 0.12, 0, Math.PI * 2);
      ctx.fillStyle = fogged('#c9b083', palette.fog, fogAmount(boat.depth));
      ctx.fill();
    }
  }
}

/** Cumulus billboards and the four dark storm towers with rain curtains. */
export function drawClouds(ctx, project, focus, palette, time, stormBoost) {
  const cell = 760;
  const range = 2900;
  const clouds = [];
  const ix0 = Math.floor((focus.x - range) / cell);
  const ix1 = Math.floor((focus.x + range) / cell);
  const iz0 = Math.floor((focus.z - range) / cell);
  const iz1 = Math.floor((focus.z + range) / cell);
  for (let ix = ix0; ix <= ix1; ix += 1) {
    for (let iz = iz0; iz <= iz1; iz += 1) {
      if (hash2(ix, iz, 31) > 0.5) continue;
      const x = ix * cell + hash2(ix, iz, 32) * cell + time * 2.2;
      const z = iz * cell + hash2(ix, iz, 33) * cell;
      const y = 360 + hash2(ix, iz, 34) * 210;
      const dist = Math.hypot(x - focus.x, z - focus.z);
      if (dist > range || dist < 560) continue;
      clouds.push({ x, y, z, dist, seed: hash2(ix, iz, 35), size: 70 + hash2(ix, iz, 36) * 105 });
    }
  }
  clouds.sort((a, b) => b.dist - a.dist);
  for (const cloud of clouds) {
    const s = project(cloud);
    if (!s) continue;
    const scale = s.scale || 1;
    const w = cloud.size * scale;
    const fog = fogAmount(s.depth);
    for (let i = 0; i < 5; i += 1) {
      const dx = (hash2(i, (cloud.seed * 997) | 0, 37) - 0.5) * w * 1.15;
      const dy = (hash2(i, (cloud.seed * 991) | 0, 38) - 0.5) * w * 0.22;
      const r = w * (0.24 + hash2(i, (cloud.seed * 983) | 0, 39) * 0.2);
      ctx.beginPath();
      ctx.ellipse(s.x + dx, s.y + dy, r, r * 0.52, 0, 0, Math.PI * 2);
      ctx.fillStyle = mixHex(palette.cloud, palette.fog, fog, 0.6);
      ctx.fill();
    }
    // Flat shaded base, the way cumulus sits on its own shadow.
    ctx.beginPath();
    ctx.ellipse(s.x, s.y + w * 0.08, w * 0.5, w * 0.09, 0, 0, Math.PI * 2);
    ctx.fillStyle = mixHex(shadeToHex(palette.cloud, 0.78), palette.fog, fog, 0.55);
    ctx.fill();
  }

  // Storm towers: stacked dark billows and a rain curtain to the ground.
  for (const cellDef of STORM_CELLS) {
    const dist = Math.hypot(cellDef.x - focus.x, cellDef.z - focus.z);
    if (dist > 1650) continue;
    const base = project({ x: cellDef.x, y: 60, z: cellDef.z });
    const top = project({ x: cellDef.x, y: 560, z: cellDef.z });
    if (!base || !top) continue;
    const scale = base.scale || 1;
    const w = cellDef.radius * scale * 0.4;
    // Rain curtain.
    const curtain = ctx.createLinearGradient(0, top.y + w * 0.24, 0, base.y);
    curtain.addColorStop(0, 'rgba(70,86,96,0.42)');
    curtain.addColorStop(1, 'rgba(70,86,96,0.10)');
    ctx.beginPath();
    ctx.moveTo(base.x - w * 0.52, base.y);
    ctx.lineTo(top.x - w * 0.34, top.y + w * 0.3);
    ctx.lineTo(top.x + w * 0.34, top.y + w * 0.3);
    ctx.lineTo(base.x + w * 0.52, base.y);
    ctx.closePath();
    ctx.fillStyle = curtain;
    ctx.fill();
    // Billows, darker toward the core, lit rim on the sun side.
    const layers = 9;
    for (let i = 0; i < layers; i += 1) {
      const t = i / (layers - 1);
      const cy = top.y + (base.y - top.y) * (1 - t) * 0.72 + w * 0.05;
      const r = w * (0.3 + 0.24 * Math.sin(t * Math.PI));
      const tone = 0.42 + t * 0.34;
      for (let k = 0; k < 4; k += 1) {
        const dx = (hash2(i, k, 51) - 0.5) * w * 0.6;
        ctx.beginPath();
        ctx.ellipse(base.x + dx, cy + (hash2(i, k, 52) - 0.5) * w * 0.08,
          r * (0.55 + hash2(i, k, 53) * 0.4), r * 0.58, 0, 0, Math.PI * 2);
        ctx.fillStyle = mixHex(shadeToHex('#5d6d78', tone + stormBoost * 0.1), palette.fog, fogAmount(base.depth) * 0.7, 0.94);
        ctx.fill();
      }
    }
    // Anvil top spreading flat.
    ctx.beginPath();
    ctx.ellipse(top.x, top.y, w * 0.58, w * 0.13, 0, 0, Math.PI * 2);
    ctx.fillStyle = mixHex('#7c8b96', palette.fog, fogAmount(base.depth) * 0.7, 0.9);
    ctx.fill();
  }
}

/** A skein of egrets crossing the river, white against the canopy. */
export function drawBirds(ctx, project, focus, time) {
  const flockZ = focus.z + 520 + Math.sin(time * 0.05) * 160;
  const flockX = riverCenter(flockZ) + Math.sin(time * 0.11) * 130;
  for (let i = 0; i < 9; i += 1) {
    const row = Math.floor(i / 2);
    const side = i % 2 === 0 ? 1 : -1;
    const x = flockX + side * row * 13;
    const z = flockZ - row * 17;
    const y = 118 + Math.sin(time * 1.7 + i) * 2.4;
    const s = project({ x, y, z });
    if (!s) continue;
    const wing = Math.max(2.2, 1.7 * (s.scale || 1));
    const flap = Math.sin(time * 7 + i * 1.3) * wing * 0.55;
    ctx.beginPath();
    ctx.moveTo(s.x - wing, s.y + flap);
    ctx.quadraticCurveTo(s.x, s.y - wing * 0.3, s.x + wing, s.y + flap);
    ctx.strokeStyle = 'rgba(250,250,244,0.92)';
    ctx.lineWidth = Math.max(1.2, wing * 0.16);
    ctx.lineCap = 'round';
    ctx.stroke();
  }
}

export { shadeToHex, fogAmount };

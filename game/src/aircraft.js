// The aircraft: a white-and-red medical floatplane built from shaded
// polygons — high wing with a red cross on top, twin floats, spinning
// prop, lit nav lights. Drawn in world space through the renderer's
// projector so she banks, pitches and yaws with the flight model.
import { shadeHex } from './color.js';

// Chase-view presence pass: brighter whites, deeper reds and darker
// glass/struts so the airframe reads against jungle, river and dusk sky.
const WHITE = '#fffdf4';
const CREAM = '#f4ead2';
const RED = '#dc2222';
const RED_DARK = '#8f1414';
const GLASS = '#102a3a';
const GREY = '#646b73';
const DARK = '#272c33';

// The whole airframe draws 12% larger in chase view; camera, HUD and
// composition stay exactly where they were.
const AIRFRAME_SCALE = 1.12;

/** Rotation basis for the airframe: right, up and forward in world axes. */
export function planeBasis(plane) {
  const ch = Math.cos(plane.heading);
  const sh = Math.sin(plane.heading);
  const cp = Math.cos(plane.pitch);
  const sp = Math.sin(plane.pitch);
  const cr = Math.cos(plane.roll);
  const sr = Math.sin(plane.roll);
  const right0 = { x: ch, y: 0, z: -sh };
  const up0 = { x: -sh * sp, y: cp, z: -ch * sp };
  const forward = { x: sh * cp, y: sp, z: ch * cp };
  const right = {
    x: right0.x * cr - up0.x * sr,
    y: right0.y * cr - up0.y * sr,
    z: right0.z * cr - up0.z * sr,
  };
  const up = {
    x: right0.x * sr + up0.x * cr,
    y: right0.y * sr + up0.y * cr,
    z: right0.z * sr + up0.z * cr,
  };
  return { right, up, forward };
}

/** Local airframe point (x right, y up, z forward) to world point. */
export function planePoint(plane, basis, x, y, z) {
  return {
    x: plane.x + basis.right.x * x + basis.up.x * y + basis.forward.x * z,
    y: plane.y + basis.right.y * x + basis.up.y * y + basis.forward.y * z,
    z: plane.z + basis.right.z * x + basis.up.z * y + basis.forward.z * z,
  };
}

function faceLight(pts, sunDir) {
  const a = pts[0];
  const b = pts[1];
  const c = pts[2];
  const ux = b.x - a.x;
  const uy = b.y - a.y;
  const uz = b.z - a.z;
  const vx = c.x - a.x;
  const vy = c.y - a.y;
  const vz = c.z - a.z;
  let nx = uy * vz - uz * vy;
  let ny = uz * vx - ux * vz;
  let nz = ux * vy - uy * vx;
  const len = Math.hypot(nx, ny, nz) || 1;
  nx /= len; ny /= len; nz /= len;
  const dot = Math.abs(nx * sunDir.x + ny * sunDir.y + nz * sunDir.z);
  // Higher floor: shaded faces stay readable instead of going muddy
  // grey against the dark canopy, lit faces still pop.
  return 0.66 + 0.54 * dot;
}

/**
 * Draw the floatplane. `project` maps a world point to screen
 * {x, y, depth} or null when behind the camera. `sunDir` shades faces.
 */
export function drawFloatplane(ctx, project, plane, time, sunDir, ambient = 1) {
  const basis = planeBasis(plane);
  const P = (x, y, z) => planePoint(
    plane, basis,
    x * AIRFRAME_SCALE, y * AIRFRAME_SCALE, z * AIRFRAME_SCALE,
  );
  // The aircraft catches more light than the scenery around it, so it
  // never sinks into the background at dusk or inside the rain.
  const litAmbient = Math.min(1.16, ambient * 1.18 + 0.07);
  const polys = [];
  const quad = (pts, color, alpha = 1) => polys.push({ pts, color, alpha });
  const box = (cx, cy, cz, sx, sy, sz, colors) => {
    const x0 = cx - sx / 2;
    const x1 = cx + sx / 2;
    const y0 = cy - sy / 2;
    const y1 = cy + sy / 2;
    const z0 = cz - sz / 2;
    const z1 = cz + sz / 2;
    quad([P(x0, y1, z0), P(x1, y1, z0), P(x1, y1, z1), P(x0, y1, z1)], colors.top);
    quad([P(x0, y0, z1), P(x1, y0, z1), P(x1, y0, z0), P(x0, y0, z0)], colors.bottom);
    quad([P(x1, y0, z0), P(x1, y1, z0), P(x1, y1, z1), P(x1, y0, z1)], colors.side);
    quad([P(x0, y0, z1), P(x0, y1, z1), P(x0, y1, z0), P(x0, y0, z0)], colors.side);
    quad([P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1)], colors.front || colors.side);
    quad([P(x1, y0, z0), P(x0, y0, z0), P(x0, y1, z0), P(x1, y1, z0)], colors.back || colors.side);
  };

  // Fuselage loft: six points around each station, red cheatline low.
  const stations = [
    { z: 4.9, w: 0.34, top: 0.42, bot: -0.4 },
    { z: 3.9, w: 0.78, top: 0.78, bot: -0.78 },
    { z: 2.2, w: 0.92, top: 1.05, bot: -0.85 },
    { z: 0.2, w: 0.95, top: 1.08, bot: -0.88 },
    { z: -1.8, w: 0.78, top: 0.92, bot: -0.7 },
    { z: -3.8, w: 0.46, top: 0.66, bot: -0.4 },
    { z: -5.5, w: 0.16, top: 0.4, bot: -0.12 },
  ];
  const ringOf = (s) => [
    P(0, s.top, s.z),
    P(s.w, s.top * 0.45, s.z),
    P(s.w * 0.92, s.bot * 0.55, s.z),
    P(0, s.bot, s.z),
    P(-s.w * 0.92, s.bot * 0.55, s.z),
    P(-s.w, s.top * 0.45, s.z),
  ];
  const bandColors = [WHITE, CREAM, RED, RED_DARK, RED, CREAM];
  for (let i = 0; i < stations.length - 1; i += 1) {
    const a = ringOf(stations[i]);
    const b = ringOf(stations[i + 1]);
    for (let k = 0; k < 6; k += 1) {
      const k2 = (k + 1) % 6;
      quad([a[k], a[k2], b[k2], b[k]], bandColors[k]);
    }
  }
  // Engine cowl face and spinner.
  quad([P(-0.62, -0.62, 4.55), P(0.62, -0.62, 4.55), P(0.62, 0.66, 4.55), P(-0.62, 0.66, 4.55)], RED_DARK);

  // Cabin glass: windshield and side windows.
  quad([P(-0.8, 0.55, 2.35), P(0.8, 0.55, 2.35), P(0.72, 1.02, 1.75), P(-0.72, 1.02, 1.75)], GLASS);
  for (const side of [1, -1]) {
    quad([
      P(side * 0.96, 0.42, 1.7), P(side * 0.96, 0.42, 0.2),
      P(side * 0.9, 0.92, 0.2), P(side * 0.9, 0.92, 1.7),
    ], GLASS);
    quad([
      P(side * 0.9, 0.42, -0.1), P(side * 0.84, 0.42, -1.3),
      P(side * 0.8, 0.86, -1.3), P(side * 0.86, 0.86, -0.1),
    ], GLASS);
    // Red cross on the cabin side, the whole point of the aeroplane.
    const cx = side * 0.97;
    quad([P(cx, 0.02, -1.95), P(cx, 0.02, -2.75), P(cx, 0.3, -2.75), P(cx, 0.3, -1.95)], RED);
    quad([P(cx, -0.26, -2.2), P(cx, -0.26, -2.5), P(cx, 0.58, -2.5), P(cx, 0.58, -2.2)], RED);
  }

  // High wing: white centre with a big red cross, red tips.
  const wingY = 1.62;
  const wingZ = 0.85;
  box(-5.55, wingY, wingZ, 2.3, 0.17, 2.15, { top: RED, bottom: RED_DARK, side: RED_DARK });
  box(5.55, wingY, wingZ, 2.3, 0.17, 2.15, { top: RED, bottom: RED_DARK, side: RED_DARK });
  box(0, wingY, wingZ, 8.8, 0.19, 2.2, { top: WHITE, bottom: '#e9dfc9', side: CREAM });
  const crossY = wingY + 0.115;
  quad([P(-1.9, crossY, wingZ - 0.34), P(1.9, crossY, wingZ - 0.34), P(1.9, crossY, wingZ + 0.34), P(-1.9, crossY, wingZ + 0.34)], RED);
  quad([P(-0.34, crossY, wingZ - 1.02), P(0.34, crossY, wingZ - 1.02), P(0.34, crossY, wingZ + 1.02), P(-0.34, crossY, wingZ + 1.02)], RED);

  // Tail feathers: red fin with white cross, white stabiliser.
  box(0, 0.55, -5.15, 4.7, 0.14, 1.25, { top: WHITE, bottom: '#e9dfc9', side: RED });
  const fin = [P(0, 0.35, -4.35), P(0, 2.05, -5.0), P(0, 2.1, -5.85), P(0, 0.3, -5.95)];
  quad(fin, RED);
  for (const side of [1, -1]) {
    const fx = side * 0.05;
    quad([P(fx, 1.12, -5.62), P(fx, 1.12, -4.98), P(fx, 1.42, -4.98), P(fx, 1.42, -5.62)], WHITE);
    quad([P(fx, 0.82, -5.45), P(fx, 0.82, -5.15), P(fx, 1.72, -5.15), P(fx, 1.72, -5.45)], WHITE);
  }

  // Twin floats on struts, the river landing gear.
  for (const side of [1, -1]) {
    const fx = side * 1.6;
    box(fx, -2.05, 0.1, 0.62, 0.66, 6.6, { top: WHITE, bottom: DARK, side: RED, front: RED_DARK, back: RED_DARK });
    box(fx, -1.95, 3.65, 0.5, 0.5, 0.9, { top: WHITE, bottom: DARK, side: RED });
  }

  // Painter's algorithm over every facet, far to near.
  const drawn = [];
  for (const poly of polys) {
    const screen = poly.pts.map(project);
    if (screen.some((s) => s === null)) continue;
    const depth = screen.reduce((sum, s) => sum + s.depth, 0) / screen.length;
    drawn.push({ screen, depth, color: poly.color, light: faceLight(poly.pts, sunDir) });
  }
  drawn.sort((a, b) => b.depth - a.depth);
  for (const poly of drawn) {
    ctx.beginPath();
    ctx.moveTo(poly.screen[0].x, poly.screen[0].y);
    for (let i = 1; i < poly.screen.length; i += 1) ctx.lineTo(poly.screen[i].x, poly.screen[i].y);
    ctx.closePath();
    ctx.fillStyle = shadeHex(poly.color, poly.light * litAmbient);
    ctx.fill();
    // Firm dark outline on every facet: the silhouette and the red
    // crosses stay crisp against canopy, water and sky alike.
    ctx.strokeStyle = 'rgba(14,18,16,0.45)';
    ctx.lineWidth = Math.max(1.3, Math.min(2.4, 0.085 * (poly.screen[0].scale || 1)));
    ctx.stroke();
  }

  // Struts as honest thick lines over the facets.
  const strut = (a, b, width, color) => {
    const sa = project(a);
    const sb = project(b);
    if (!sa || !sb) return;
    ctx.beginPath();
    ctx.moveTo(sa.x, sa.y);
    ctx.lineTo(sb.x, sb.y);
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1.4, width * AIRFRAME_SCALE * (sa.scale || 1));
    ctx.lineCap = 'round';
    ctx.stroke();
  };
  for (const side of [1, -1]) {
    strut(P(side * 0.7, -0.7, 2.4), P(side * 1.6, -1.75, 2.5), 0.09, GREY);
    strut(P(side * 0.7, -0.7, -1.4), P(side * 1.6, -1.75, -1.6), 0.09, GREY);
    strut(P(side * 1.6, -1.75, 2.5), P(side * 1.6, -1.75, -1.6), 0.07, GREY);
    strut(P(side * 0.85, -0.2, 1.5), P(side * 3.1, 1.55, 1.35), 0.06, GREY);
    strut(P(side * 0.85, -0.2, 0.1), P(side * 3.1, 1.55, 0.35), 0.06, GREY);
  }
  strut(P(-1.6, -1.8, 0.4), P(1.6, -1.8, 0.4), 0.07, GREY);

  // Propeller: translucent disc, three blurred blades, spinner cone.
  const hub = project(P(0, 0.08, 5.05));
  if (hub) {
    const radius = 1.95 * AIRFRAME_SCALE * (hub.scale || 1);
    const disc = ctx.createRadialGradient(hub.x, hub.y, radius * 0.08, hub.x, hub.y, radius);
    disc.addColorStop(0, 'rgba(30,34,38,0.05)');
    disc.addColorStop(0.78, 'rgba(30,34,38,0.16)');
    disc.addColorStop(0.97, 'rgba(30,34,38,0.34)');
    disc.addColorStop(1, 'rgba(30,34,38,0)');
    ctx.beginPath();
    ctx.ellipse(hub.x, hub.y, radius, radius * 0.94, 0, 0, Math.PI * 2);
    ctx.fillStyle = disc;
    ctx.fill();
    const spin = time * (14 + plane.throttle * 46);
    ctx.strokeStyle = 'rgba(24,28,32,0.55)';
    ctx.lineCap = 'round';
    for (let i = 0; i < 3; i += 1) {
      const a = spin + (i * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.moveTo(hub.x, hub.y);
      ctx.lineTo(hub.x + Math.cos(a) * radius * 0.96, hub.y + Math.sin(a) * radius * 0.9);
      ctx.lineWidth = Math.max(2, radius * 0.09);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(hub.x, hub.y, Math.max(2.5, radius * 0.13), 0, Math.PI * 2);
    ctx.fillStyle = shadeHex(RED, litAmbient);
    ctx.fill();
  }

  // Nav lights: red port, green starboard, white tail, all blinking.
  const blink = Math.sin(time * 5.2) > 0.25 ? 1 : 0.25;
  const lights = [
    { at: P(-6.72, wingY, wingZ), color: `rgba(255,64,48,${0.95 * blink})` },
    { at: P(6.72, wingY, wingZ), color: `rgba(64,255,140,${0.95 * blink})` },
    { at: P(0, 0.55, -5.98), color: `rgba(255,250,230,${0.9 * blink})` },
  ];
  for (const light of lights) {
    const s = project(light.at);
    if (!s) continue;
    const r = Math.max(2, 0.16 * AIRFRAME_SCALE * (s.scale || 1));
    const glow = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, r * 4);
    glow.addColorStop(0, light.color);
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.beginPath();
    ctx.arc(s.x, s.y, r * 4, 0, Math.PI * 2);
    ctx.fillStyle = glow;
    ctx.fill();
  }
}

/** Screen-space nose and prop for the cockpit camera. */
export function drawCockpitNose(ctx, w, h, plane, time) {
  const cx = w / 2;
  const baseY = h * 0.79;
  // Engine cowling sweeping away below the windshield.
  const cowl = ctx.createLinearGradient(0, baseY - h * 0.16, 0, baseY);
  cowl.addColorStop(0, '#a52828');
  cowl.addColorStop(1, '#6e1a1a');
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.088, baseY);
  ctx.quadraticCurveTo(cx - w * 0.052, baseY - h * 0.09, cx - w * 0.02, baseY - h * 0.105);
  ctx.lineTo(cx + w * 0.02, baseY - h * 0.105);
  ctx.quadraticCurveTo(cx + w * 0.052, baseY - h * 0.09, cx + w * 0.088, baseY);
  ctx.closePath();
  ctx.fillStyle = cowl;
  ctx.fill();
  // Prop disc ahead of the cowl.
  const hubY = baseY - h * 0.118;
  const radius = h * 0.128;
  const disc = ctx.createRadialGradient(cx, hubY, radius * 0.1, cx, hubY, radius);
  disc.addColorStop(0, 'rgba(26,30,34,0.04)');
  disc.addColorStop(0.85, 'rgba(26,30,34,0.15)');
  disc.addColorStop(1, 'rgba(26,30,34,0)');
  ctx.beginPath();
  ctx.arc(cx, hubY, radius, 0, Math.PI * 2);
  ctx.fillStyle = disc;
  ctx.fill();
  const spin = time * (14 + plane.throttle * 46);
  ctx.strokeStyle = 'rgba(22,26,30,0.5)';
  ctx.lineCap = 'round';
  for (let i = 0; i < 3; i += 1) {
    const a = spin + (i * Math.PI * 2) / 3;
    ctx.beginPath();
    ctx.moveTo(cx, hubY);
    ctx.lineTo(cx + Math.cos(a) * radius * 0.97, hubY + Math.sin(a) * radius * 0.97);
    ctx.lineWidth = Math.max(3, radius * 0.07);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(cx, hubY, radius * 0.09, 0, Math.PI * 2);
  ctx.fillStyle = '#8c2020';
  ctx.fill();
  // Wing roots and struts framing the view.
  ctx.strokeStyle = 'rgba(226,216,196,0.34)';
  ctx.lineWidth = Math.max(2, h * 0.0045);
  for (const side of [1, -1]) {
    ctx.beginPath();
    ctx.moveTo(cx + side * w * 0.2, baseY - h * 0.01);
    ctx.lineTo(cx + side * w * 0.44, h * 0.45);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx + side * w * 0.34, baseY);
    ctx.lineTo(cx + side * w * 0.44, h * 0.45);
    ctx.stroke();
  }
}

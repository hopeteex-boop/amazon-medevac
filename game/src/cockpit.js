// Instruments and HUD: a lit gauge panel across the bottom of the view
// (airspeed, attitude, altimeter, compass, vertical speed, fuel), a
// heading tape and mission card up top, and the title / debrief overlays.
// Altitude, speed and heading are always on screen, in both cameras.
import { SUBTITLE, TAGLINE, TITLE } from './config.js';
import { clamp } from './random.js';

const PANEL = 'rgba(14,22,20,0.88)';
const PANEL_EDGE = 'rgba(255,214,140,0.35)';
const CREAM = '#f4ecd8';
const AMBER = '#ffbe55';
const GREEN = '#7fe8a8';
const RED = '#ff6a55';
const SKY = '#8fd8e8';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function gaugeFace(ctx, cx, cy, r, label) {
  const face = ctx.createRadialGradient(cx, cy - r * 0.3, r * 0.1, cx, cy, r);
  face.addColorStop(0, '#2c3a36');
  face.addColorStop(0.8, '#16211e');
  face.addColorStop(1, '#0c1412');
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = face;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,214,140,0.55)';
  ctx.lineWidth = Math.max(1.4, r * 0.045);
  ctx.stroke();
  // Lit rim: the instruments glow against the dusk.
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.94, Math.PI * 1.05, Math.PI * 1.95);
  ctx.strokeStyle = 'rgba(255,190,85,0.5)';
  ctx.lineWidth = Math.max(1.6, r * 0.07);
  ctx.stroke();
  ctx.fillStyle = 'rgba(244,236,216,0.85)';
  ctx.font = `600 ${Math.max(8, r * 0.24)}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.fillText(label, cx, cy + r * 0.62);
}

function needle(ctx, cx, cy, r, angle, color = AMBER) {
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(angle) * r * 0.18, cy - Math.sin(angle) * r * 0.18);
  ctx.lineTo(cx + Math.cos(angle) * r * 0.78, cy + Math.sin(angle) * r * 0.78);
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2, r * 0.075);
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, Math.max(2.4, r * 0.11), 0, Math.PI * 2);
  ctx.fillStyle = '#e8dcc0';
  ctx.fill();
}

function tickLabels(ctx, cx, cy, r, values, min, max, format) {
  ctx.fillStyle = 'rgba(244,236,216,0.9)';
  ctx.font = `600 ${Math.max(8, r * 0.26)}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const value of values) {
    const t = (value - min) / (max - min);
    const angle = Math.PI * 0.75 + t * Math.PI * 1.5;
    const tx = cx + Math.cos(angle) * r * 0.72;
    const ty = cy + Math.sin(angle) * r * 0.72;
    ctx.fillText(format(value), tx, ty);
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * r * 0.86, cy + Math.sin(angle) * r * 0.86);
    ctx.lineTo(cx + Math.cos(angle) * r * 0.95, cy + Math.sin(angle) * r * 0.95);
    ctx.strokeStyle = 'rgba(244,236,216,0.75)';
    ctx.lineWidth = Math.max(1.2, r * 0.04);
    ctx.stroke();
  }
  ctx.textBaseline = 'alphabetic';
}

const dialAngle = (value, min, max) => Math.PI * 0.75
  + clamp((value - min) / (max - min), 0, 1) * Math.PI * 1.5;

/** The lit instrument panel. Bigger in cockpit view, a strip in chase. */
export function drawInstrumentPanel(ctx, w, h, world) {
  const cockpit = world.cameraMode === 'cockpit';
  const panelH = cockpit ? h * 0.27 : h * 0.185;
  const panelY = h - panelH;
  const panel = ctx.createLinearGradient(0, panelY, 0, h);
  panel.addColorStop(0, '#141e1b');
  panel.addColorStop(1, '#080e0c');
  ctx.fillStyle = panel;
  ctx.fillRect(0, panelY, w, panelH);
  ctx.fillStyle = PANEL_EDGE;
  ctx.fillRect(0, panelY, w, 2);
  // Rivets along the glareshield.
  ctx.fillStyle = 'rgba(255,214,140,0.4)';
  for (let x = 26; x < w; x += 64) {
    ctx.beginPath();
    ctx.arc(x, panelY + 9, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  const inst = world.instruments();
  const cy = panelY + panelH * 0.54;
  const gaugesLeft = Math.min(430, w * 0.335);
  const gaugesRight = w - Math.min(238, w * 0.19);
  const spacing = Math.min(panelH * 0.92, (gaugesRight - gaugesLeft) / 5);
  const r = Math.min(panelH * 0.4, spacing * 0.46);
  const startX = gaugesLeft + ((gaugesRight - gaugesLeft) - spacing * 5) / 2;

  // Airspeed, knots.
  let cx = startX + spacing * 0.5;
  gaugeFace(ctx, cx, cy, r, 'KNOTS');
  tickLabels(ctx, cx, cy, r, [0, 40, 80, 120, 160], 0, 160, (v) => String(v));
  needle(ctx, cx, cy, r, dialAngle(inst.speedKt, 0, 160));
  // Stall arc in red.
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.9, dialAngle(0, 0, 160), dialAngle(47, 0, 160));
  ctx.strokeStyle = 'rgba(255,90,70,0.85)';
  ctx.lineWidth = Math.max(2, r * 0.08);
  ctx.stroke();

  // Attitude indicator: sky, river-green earth, fixed aircraft symbol.
  cx = startX + spacing * 1.5;
  gaugeFace(ctx, cx, cy, r, 'ATTITUDE');
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.9, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-world.plane.roll);
  const pitchPx = clamp(world.plane.pitch, -0.5, 0.5) * r * 1.5;
  ctx.fillStyle = '#3d7ea6';
  ctx.fillRect(-r * 1.3, -r * 1.3 + pitchPx, r * 2.6, r * 1.3);
  ctx.fillStyle = '#2e6b3e';
  ctx.fillRect(-r * 1.3, pitchPx, r * 2.6, r * 1.3);
  ctx.fillStyle = '#f4ecd8';
  ctx.fillRect(-r * 1.3, pitchPx - 1.2, r * 2.6, 2.4);
  ctx.restore();
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = Math.max(2.2, r * 0.08);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.62, cy);
  ctx.lineTo(cx - r * 0.2, cy);
  ctx.lineTo(cx, cy + r * 0.14);
  ctx.lineTo(cx + r * 0.2, cy);
  ctx.lineTo(cx + r * 0.62, cy);
  ctx.stroke();

  // Altimeter, feet, with a digital window.
  cx = startX + spacing * 2.5;
  gaugeFace(ctx, cx, cy, r, '');
  tickLabels(ctx, cx, cy, r, [0, 2, 4, 6, 8], 0, 10, (v) => String(v));
  needle(ctx, cx, cy, r, dialAngle((inst.altFt % 1000) / 100, 0, 10));
  ctx.fillStyle = 'rgba(8,14,12,0.85)';
  roundRect(ctx, cx - r * 0.42, cy + r * 0.18, r * 0.84, r * 0.34, 3);
  ctx.fill();
  ctx.fillStyle = GREEN;
  ctx.font = `700 ${Math.max(10, r * 0.3)}px "Courier New", monospace`;
  ctx.textAlign = 'center';
  ctx.fillText(String(Math.round(inst.altFt)), cx, cy + r * 0.45);

  // Compass card that turns under a fixed lubber line.
  cx = startX + spacing * 3.5;
  gaugeFace(ctx, cx, cy, r, '');
  const cardinals = [[0, 'N'], [90, 'E'], [180, 'S'], [270, 'W']];
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let deg = 0; deg < 360; deg += 30) {
    const a = ((deg - inst.headingDeg) * Math.PI) / 180 - Math.PI / 2;
    const tx = cx + Math.cos(a) * r * 0.7;
    const ty = cy + Math.sin(a) * r * 0.7;
    const cardinal = cardinals.find(([d]) => d === deg);
    ctx.fillStyle = cardinal ? AMBER : 'rgba(244,236,216,0.75)';
    ctx.font = `700 ${Math.max(9, r * (cardinal ? 0.34 : 0.24))}px Georgia, serif`;
    ctx.fillText(cardinal ? cardinal[1] : String(deg / 10), tx, ty);
  }
  ctx.textBaseline = 'alphabetic';
  ctx.beginPath();
  ctx.moveTo(cx, cy - r * 0.98);
  ctx.lineTo(cx - r * 0.12, cy - r * 0.78);
  ctx.lineTo(cx + r * 0.12, cy - r * 0.78);
  ctx.closePath();
  ctx.fillStyle = RED;
  ctx.fill();
  ctx.fillStyle = GREEN;
  ctx.font = `700 ${Math.max(10, r * 0.3)}px "Courier New", monospace`;
  ctx.fillText(`${String(Math.round(inst.headingDeg)).padStart(3, '0')}°`, cx, cy + r * 0.16);

  // Vertical speed and fuel share the last gauge stack.
  cx = startX + spacing * 4.5;
  gaugeFace(ctx, cx, cy, r, 'VERT FT/M');
  tickLabels(ctx, cx, cy, r, [-2, -1, 0, 1, 2], -2.4, 2.4, (v) => (v > 0 ? `+${v}` : String(v)));
  needle(ctx, cx, cy, r, dialAngle(inst.vsiFpm / 1000, -2.4, 2.4), SKY);

  // Annunciators and throttle quadrant at the panel edges.
  drawAnnunciators(ctx, w, panelY, panelH, world);
  drawThrottleQuadrant(ctx, w, panelY, panelH, world);
  return panelY;
}

function drawAnnunciators(ctx, w, panelY, panelH, world) {
  const inst = world.instruments();
  const lamps = [
    { label: 'STALL', on: world.plane.stalled, color: RED },
    { label: 'FLOATS', on: world.plane.onWater, color: SKY },
    { label: 'DROP RDY', on: world.objective === 'drop' && world.cratesLeft > 0 && !world.crate, color: GREEN },
    { label: 'LOW FUEL', on: inst.fuel < 22, color: AMBER },
  ];
  const lampW = Math.min(92, w * 0.072);
  const lampH = panelH * 0.3;
  let x = 18;
  const y = panelY + panelH * 0.16;
  ctx.textAlign = 'center';
  for (const lamp of lamps) {
    roundRect(ctx, x, y, lampW, lampH, 5);
    ctx.fillStyle = lamp.on ? lamp.color : 'rgba(30,42,38,0.9)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,214,140,0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = lamp.on ? '#141a17' : 'rgba(244,236,216,0.45)';
    ctx.font = `700 ${Math.min(15, Math.max(9, Math.min(lampH * 0.44, lampW * 0.185)))}px Georgia, serif`;
    ctx.fillText(lamp.label, x + lampW / 2, y + lampH * 0.68);
    x += lampW + 8;
    if (x > w * 0.32) break;
  }
  // Fuel and hull bars under the lamps.
  const barW = Math.min(268, w * 0.215);
  const barY = panelY + panelH * 0.58;
  for (const [i, bar] of [
    { label: 'FUEL', value: inst.fuel, color: inst.fuel < 22 ? RED : AMBER },
    { label: 'HULL', value: inst.hull, color: inst.hull < 35 ? RED : GREEN },
  ].entries()) {
    const yy = barY + i * panelH * 0.2;
    ctx.fillStyle = 'rgba(244,236,216,0.85)';
    ctx.font = `700 ${Math.min(13, Math.max(9, panelH * 0.11))}px Georgia, serif`;
    ctx.textAlign = 'left';
    ctx.fillText(bar.label, 18, yy + panelH * 0.1);
    roundRect(ctx, 74, yy, barW - 56, panelH * 0.11, 3);
    ctx.fillStyle = 'rgba(30,42,38,0.95)';
    ctx.fill();
    roundRect(ctx, 74, yy, (barW - 56) * clamp(bar.value / 100, 0, 1), panelH * 0.11, 3);
    ctx.fillStyle = bar.color;
    ctx.fill();
  }
}

function drawThrottleQuadrant(ctx, w, panelY, panelH, world) {
  const inst = world.instruments();
  const quadW = Math.min(210, w * 0.17);
  const x = w - quadW - 18;
  const y = panelY + panelH * 0.18;
  ctx.fillStyle = 'rgba(244,236,216,0.85)';
  ctx.font = `700 ${Math.max(9, panelH * 0.11)}px Georgia, serif`;
  ctx.textAlign = 'left';
  ctx.fillText('THROTTLE', x, y);
  // Lever track with a red knob at the current setting.
  const trackY = y + panelH * 0.14;
  roundRect(ctx, x, trackY, quadW, panelH * 0.13, 4);
  ctx.fillStyle = 'rgba(30,42,38,0.95)';
  ctx.fill();
  const knobX = x + quadW * inst.throttle;
  ctx.beginPath();
  ctx.arc(knobX, trackY + panelH * 0.065, panelH * 0.11, 0, Math.PI * 2);
  ctx.fillStyle = '#c62f2f';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,240,220,0.7)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.fillStyle = GREEN;
  ctx.font = `700 ${Math.max(10, panelH * 0.14)}px "Courier New", monospace`;
  ctx.fillText(`${Math.round(inst.throttle * 100)}%`, x, trackY + panelH * 0.38);
  ctx.fillStyle = 'rgba(244,236,216,0.75)';
  ctx.font = `600 ${Math.max(9, panelH * 0.105)}px Georgia, serif`;
  ctx.fillText(`Crates aboard: ${world.cratesLeft}`, x, trackY + panelH * 0.58);
}

/** Top-of-screen HUD: mission card, heading tape, score, target arrow. */
export function drawHud(ctx, w, h, world, project) {
  if (world.phase === 'title') return; // the title card carries the words
  const inst = world.instruments();
  // Mission card, top left.
  const cardW = Math.min(372, w * 0.34);
  roundRect(ctx, 16, 14, cardW, 92, 10);
  ctx.fillStyle = PANEL;
  ctx.fill();
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = AMBER;
  ctx.font = '700 17px Georgia, serif';
  ctx.fillText(TITLE, 30, 40);
  ctx.fillStyle = 'rgba(244,236,216,0.85)';
  ctx.font = '600 12.5px Georgia, serif';
  ctx.fillText(SUBTITLE, 30, 59);
  ctx.fillStyle = CREAM;
  ctx.font = '600 14.5px Georgia, serif';
  const objective = world.phase === 'title'
    ? 'Press Enter to fly the first sortie'
    : `Sortie ${world.sortieIndex + 1}/9 · ${world.objectiveText()}`;
  ctx.fillText(objective, 30, 84, cardW - 26);

  // Heading tape, top centre, with the target bearing marked.
  const tapeW = Math.min(430, w * 0.4);
  const tapeX = w / 2 - tapeW / 2;
  roundRect(ctx, tapeX, 14, tapeW, 46, 9);
  ctx.fillStyle = PANEL;
  ctx.fill();
  ctx.strokeStyle = PANEL_EDGE;
  ctx.stroke();
  const pxPerDeg = tapeW / 90;
  ctx.textAlign = 'center';
  for (let deg = -60; deg <= 60; deg += 15) {
    const heading = ((Math.round(inst.headingDeg / 15) * 15 + deg) % 360 + 360) % 360;
    const offset = ((heading - inst.headingDeg + 540) % 360) - 180;
    const x = w / 2 + offset * pxPerDeg;
    if (x < tapeX + 16 || x > tapeX + tapeW - 16) continue;
    if (heading % 30 === 0) {
      const label = heading === 0 ? 'N' : heading === 90 ? 'E' : heading === 180 ? 'S' : heading === 270 ? 'W' : String(heading / 10);
      ctx.fillStyle = heading % 90 === 0 ? AMBER : 'rgba(244,236,216,0.85)';
      ctx.font = `700 ${heading % 90 === 0 ? 17 : 13}px Georgia, serif`;
      ctx.fillText(label, x, 42);
    }
    ctx.fillRect(x - 0.75, 46, 1.5, 8);
  }
  ctx.beginPath();
  ctx.moveTo(w / 2, 16);
  ctx.lineTo(w / 2 - 6, 26);
  ctx.lineTo(w / 2 + 6, 26);
  ctx.closePath();
  ctx.fillStyle = RED;
  ctx.fill();

  // Digital ALT / SPD / HDG strip under the tape — always readable.
  const strip = `ALT ${Math.round(inst.altFt)} FT    SPD ${Math.round(inst.speedKt)} KT    HDG ${String(Math.round(inst.headingDeg)).padStart(3, '0')}°`;
  ctx.font = '700 16px "Courier New", monospace';
  const stripW = ctx.measureText(strip).width + 34;
  roundRect(ctx, w / 2 - stripW / 2, 68, stripW, 32, 8);
  ctx.fillStyle = 'rgba(10,18,16,0.82)';
  ctx.fill();
  ctx.strokeStyle = PANEL_EDGE;
  ctx.stroke();
  ctx.fillStyle = GREEN;
  ctx.textAlign = 'center';
  ctx.fillText(strip, w / 2, 90);

  // Score card, top right.
  const scoreW = 196;
  roundRect(ctx, w - scoreW - 16, 14, scoreW, 92, 10);
  ctx.fillStyle = PANEL;
  ctx.fill();
  ctx.strokeStyle = PANEL_EDGE;
  ctx.stroke();
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(244,236,216,0.8)';
  ctx.font = '600 12px Georgia, serif';
  ctx.fillText('SCORE', w - 32, 38);
  ctx.fillStyle = AMBER;
  ctx.font = '700 30px Georgia, serif';
  ctx.fillText(world.score.toLocaleString('en-US'), w - 32, 70);
  ctx.fillStyle = 'rgba(244,236,216,0.85)';
  ctx.font = '600 12.5px Georgia, serif';
  const mins = Math.floor(world.sortieTime / 60);
  const secs = Math.floor(world.sortieTime % 60);
  ctx.fillText(`Sortie time ${mins}:${String(secs).padStart(2, '0')}`, w - 32, 92);

  if (world.phase === 'title') return;

  // Centre reticle.
  const cy = h * 0.44;
  ctx.strokeStyle = 'rgba(255,240,210,0.75)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(w / 2, cy, 17, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(w / 2 - 30, cy);
  ctx.lineTo(w / 2 - 21, cy);
  ctx.moveTo(w / 2 + 21, cy);
  ctx.lineTo(w / 2 + 30, cy);
  ctx.stroke();

  // Target marker: diamond on the objective, arrow when off-screen.
  const target = world.currentTarget();
  const dist = Math.hypot(target.x - world.plane.x, target.z - world.plane.z);
  const s = project ? project(target) : null;
  ctx.textAlign = 'center';
  if (s && s.x > 40 && s.x < w - 40 && s.y > 110 && s.y < h * 0.78) {
    const pulse = 9 + Math.sin(world.time * 4) * 1.6;
    ctx.beginPath();
    ctx.moveTo(s.x, s.y - pulse);
    ctx.lineTo(s.x + pulse, s.y);
    ctx.lineTo(s.x, s.y + pulse);
    ctx.lineTo(s.x - pulse, s.y);
    ctx.closePath();
    ctx.strokeStyle = AMBER;
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.fillStyle = 'rgba(10,18,16,0.78)';
    const label = `${target.label} · ${Math.round(dist)} m`;
    ctx.font = '700 13px Georgia, serif';
    const labelW = ctx.measureText(label).width + 18;
    roundRect(ctx, s.x - labelW / 2, s.y - pulse - 30, labelW, 22, 6);
    ctx.fill();
    ctx.fillStyle = CREAM;
    ctx.fillText(label, s.x, s.y - pulse - 15);
  } else {
    const bearing = Math.atan2(target.x - world.plane.x, target.z - world.plane.z);
    const rel = ((bearing - world.plane.heading + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    const ax = w / 2 + Math.sin(rel) * w * 0.34;
    const ay = h * 0.3 + (Math.abs(rel) > 2.4 ? h * 0.08 : 0);
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(rel);
    ctx.beginPath();
    ctx.moveTo(0, -17);
    ctx.lineTo(11, 10);
    ctx.lineTo(0, 4);
    ctx.lineTo(-11, 10);
    ctx.closePath();
    ctx.fillStyle = AMBER;
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = CREAM;
    ctx.font = '700 13px Georgia, serif';
    ctx.fillText(`${target.label} · ${Math.round(dist)} m`, ax, ay + 34);
  }

  // Toasts above the instrument panel.
  let toastY = world.cameraMode === 'cockpit' ? h * 0.695 : h * 0.755;
  ctx.textAlign = 'center';
  for (const toast of world.toasts) {
    const alpha = clamp(toast.t / 0.6, 0, 1);
    ctx.font = '600 16px Georgia, serif';
    const tw = ctx.measureText(toast.text).width + 30;
    roundRect(ctx, w / 2 - tw / 2, toastY - 21, tw, 30, 8);
    ctx.fillStyle = `rgba(10,18,16,${0.8 * alpha})`;
    ctx.fill();
    ctx.fillStyle = `rgba(244,236,216,${alpha})`;
    ctx.fillText(toast.text, w / 2, toastY);
    toastY -= 38;
  }

  // Big centre banner for sortie starts and completions.
  if (world.banner) {
    const alpha = clamp(world.banner.t / 0.5, 0, 1);
    ctx.fillStyle = `rgba(10,18,16,${0.62 * alpha})`;
    ctx.fillRect(0, h * 0.2, w, h * 0.17);
    ctx.textAlign = 'center';
    ctx.fillStyle = `rgba(255,190,85,${alpha})`;
    ctx.font = '700 40px Georgia, serif';
    ctx.fillText(world.banner.title, w / 2, h * 0.2 + 52);
    ctx.fillStyle = `rgba(244,236,216,${alpha})`;
    ctx.font = 'italic 600 18px Georgia, serif';
    ctx.fillText(world.banner.sub, w / 2, h * 0.2 + 86, w * 0.86);
  }
}

/** Title overlay over the live demo flight. */
export function drawTitle(ctx, w, h, world) {
  const shade = ctx.createLinearGradient(0, 0, 0, h);
  shade.addColorStop(0, 'rgba(8,20,18,0.34)');
  shade.addColorStop(0.55, 'rgba(8,20,18,0.08)');
  shade.addColorStop(1, 'rgba(8,20,18,0.42)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, w, h);

  ctx.textAlign = 'center';
  // Red cross emblem.
  const ex = w / 2;
  const ey = h * 0.17;
  ctx.beginPath();
  ctx.arc(ex, ey, 34, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(247,243,234,0.96)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(198,47,47,0.9)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#c62f2f';
  ctx.fillRect(ex - 21, ey - 7, 42, 14);
  ctx.fillRect(ex - 7, ey - 21, 14, 42);

  ctx.fillStyle = '#fff6e2';
  ctx.font = `700 ${Math.min(72, w * 0.058)}px Georgia, serif`;
  ctx.shadowColor = 'rgba(6,16,14,0.65)';
  ctx.shadowBlur = 14;
  ctx.fillText(TITLE, w / 2, h * 0.17 + 92);
  ctx.shadowBlur = 0;
  ctx.fillStyle = AMBER;
  ctx.font = '700 21px Georgia, serif';
  ctx.fillText(SUBTITLE, w / 2, h * 0.17 + 128);
  ctx.fillStyle = 'rgba(244,236,216,0.94)';
  ctx.font = 'italic 600 18px Georgia, serif';
  ctx.fillText(TAGLINE, w / 2, h * 0.17 + 158);

  // Controls card.
  const cardW = Math.min(560, w * 0.52);
  const cardX = w * 0.045;
  const cardY = h * 0.545;
  roundRect(ctx, cardX, cardY, cardW, 134, 12);
  ctx.fillStyle = 'rgba(10,20,17,0.84)';
  ctx.fill();
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = CREAM;
  ctx.font = '600 16.5px Georgia, serif';
  const lines = [
    '← →  bank and turn        ↑ ↓  climb and descend',
    'Shift / Ctrl  throttle        Space  drop the crate',
    'C  cockpit camera        P  pause        R  restart        M  mute',
    'Thread the gold rings, drop to the clinic, land on the buoy lane.',
  ];
  lines.forEach((line, i) => {
    ctx.fillText(line, cardX + cardW / 2, cardY + 34 + i * 27, cardW - 30);
  });

  const pulse = 0.72 + Math.sin(world.time * 3.2) * 0.28;
  ctx.fillStyle = `rgba(255,214,140,${pulse})`;
  ctx.font = '700 24px Georgia, serif';
  ctx.fillText('Press ENTER to fly', cardX + cardW / 2, cardY + 172);
}

/** Docked / crashed / complete debrief overlay. */
export function drawDebrief(ctx, w, h, world) {
  ctx.fillStyle = 'rgba(8,18,15,0.45)';
  ctx.fillRect(0, 0, w, h);
  const cardW = Math.min(620, w * 0.8);
  const cardX = w / 2 - cardW / 2;
  const cardY = h * 0.3;
  roundRect(ctx, cardX, cardY, cardW, 210, 14);
  ctx.fillStyle = 'rgba(10,20,17,0.9)';
  ctx.fill();
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.textAlign = 'center';
  const headings = {
    docked: `${world.village.name} supplied`,
    crashed: 'The river keeps her',
    complete: 'All 27 villages reached',
  };
  ctx.fillStyle = AMBER;
  ctx.font = '700 34px Georgia, serif';
  ctx.fillText(headings[world.phase] || '', w / 2, cardY + 56, cardW - 36);
  ctx.fillStyle = CREAM;
  ctx.font = '600 18px Georgia, serif';
  const bodies = {
    docked: `Sortie ${world.sortieIndex + 1} of 9 complete · score ${world.score.toLocaleString('en-US')}`,
    crashed: `The clinics downstream wait. Score ${world.score.toLocaleString('en-US')}`,
    complete: `Nine sorties flown. Final score ${world.score.toLocaleString('en-US')}`,
  };
  ctx.fillText(bodies[world.phase] || '', w / 2, cardY + 96, cardW - 36);
  ctx.fillStyle = 'rgba(244,236,216,0.85)';
  ctx.font = 'italic 600 16px Georgia, serif';
  const footers = {
    docked: 'Fuel and crates restocked, hull patched. Press ENTER for the next sortie.',
    crashed: 'Press R to start the river run again.',
    complete: 'Press R to fly the river again.',
  };
  ctx.fillText(footers[world.phase] || '', w / 2, cardY + 136, cardW - 36);
  if (world.phase === 'docked') {
    ctx.fillStyle = GREEN;
    ctx.font = '700 16px Georgia, serif';
    ctx.fillText(`Next: ${world.sortieIndex + 2 <= 9 ? '' : ''}sortie ${world.sortieIndex + 2} upriver`, w / 2, cardY + 172);
  }
}

/** Pause veil. */
export function drawPaused(ctx, w, h) {
  ctx.fillStyle = 'rgba(8,18,15,0.5)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = CREAM;
  ctx.font = '700 38px Georgia, serif';
  ctx.fillText('Paused — the river waits', w / 2, h * 0.46);
  ctx.font = '600 17px Georgia, serif';
  ctx.fillText('Press P to fly on', w / 2, h * 0.46 + 40);
}

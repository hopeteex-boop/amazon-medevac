// The scene renderer: chase and cockpit cameras, dawn-to-dusk sky,
// heightfield jungle with a carved river, gold rings, the buoy landing
// lane, drop zone, crate, particles and weather. Canvas 2D with a
// hand-rolled projector — no library, no assets, works offline.
import { FEEL, PALETTES, SORTIES, WORLD } from './config.js';
import { isWater, riverCenter, riverHalf, terrainHeight } from './terrain.js';
import { collectTrees, drawBirds, drawClouds, drawTree, drawVillages, fogAmount, shadeToHex } from './scenery.js';
import { drawCockpitNose, drawFloatplane } from './aircraft.js';
import { angleDelta, clamp, fbm, hash2, lerp } from './random.js';
import { fogged, mixHex, mixHexToHex } from './color.js';

export class SceneRenderer {
  constructor() {
    this.camHeading = 0;
    this.camPitch = 0;
    this.snapped = false;
    this.lightning = 0;
  }

  /** Jump the camera straight behind the plane (screenshot staging). */
  snapCamera(world) {
    this.camHeading = world.plane.heading;
    this.camPitch = world.plane.pitch;
    this.snapped = true;
  }

  cameraFor(world, dt) {
    const p = world.plane;
    if (!this.snapped) {
      this.camHeading = p.heading;
      this.snapped = true;
    }
    const lag = 1 - Math.exp(-FEEL.cameraLag * dt);
    this.camHeading += angleDelta(this.camHeading, p.heading) * lag;
    this.camPitch = lerp(this.camPitch, p.pitch, lag);

    if (world.cameraMode === 'cockpit') {
      const fwd = { x: Math.sin(p.heading), z: Math.cos(p.heading) };
      return {
        pos: { x: p.x + fwd.x * 1.2, y: p.y + 1.35, z: p.z + fwd.z * 1.2 },
        heading: p.heading,
        pitch: p.pitch - 0.03,
        roll: p.roll * 0.82,
      };
    }
    const back = FEEL.cameraBack;
    const camX = p.x - Math.sin(this.camHeading) * back;
    const camZ = p.z - Math.cos(this.camHeading) * back;
    const groundY = Math.max(terrainHeight(camX, camZ), 0);
    const camY = Math.max(p.y + FEEL.cameraUp, groundY + 7);
    return {
      pos: { x: camX, y: camY, z: camZ },
      heading: this.camHeading,
      pitch: this.camPitch * 0.55 - 0.055,
      roll: p.roll * 0.34,
      lookAt: {
        x: p.x + Math.sin(this.camHeading) * FEEL.cameraLookAhead,
        y: p.y - 1.5 + Math.sin(p.pitch) * 26,
        z: p.z + Math.cos(this.camHeading) * FEEL.cameraLookAhead,
      },
    };
  }

  /** Build the world-to-screen projector for one frame. */
  makeProjector(camera, w, h, shake, time) {
    let forward;
    if (camera.lookAt) {
      const dx = camera.lookAt.x - camera.pos.x;
      const dy = camera.lookAt.y - camera.pos.y;
      const dz = camera.lookAt.z - camera.pos.z;
      const len = Math.hypot(dx, dy, dz) || 1;
      forward = { x: dx / len, y: dy / len, z: dz / len };
    } else {
      forward = {
        x: Math.sin(camera.heading) * Math.cos(camera.pitch),
        y: Math.sin(camera.pitch),
        z: Math.cos(camera.heading) * Math.cos(camera.pitch),
      };
    }
    // right = up × forward, camUp = forward × right
    let right = { x: forward.z, y: 0, z: -forward.x };
    const rLen = Math.hypot(right.x, right.z) || 1;
    right = { x: right.x / rLen, y: 0, z: right.z / rLen };
    const camUp = {
      x: forward.y * right.z - forward.z * right.y,
      y: forward.z * right.x - forward.x * right.z,
      z: forward.x * right.y - forward.y * right.x,
    };
    const focal = h * 1.04;
    const cx = w / 2 + (shake > 0 ? Math.sin(time * 61) * shake * 7 : 0);
    const cy = h / 2 + (shake > 0 ? Math.cos(time * 53) * shake * 6 : 0);
    const cosR = Math.cos(camera.roll);
    const sinR = Math.sin(camera.roll);
    const cam = camera.pos;
    return (point) => {
      const dx = point.x - cam.x;
      const dy = point.y - cam.y;
      const dz = point.z - cam.z;
      const depth = dx * forward.x + dy * forward.y + dz * forward.z;
      if (depth < 1.4) return null;
      const scale = focal / depth;
      let sx = (dx * right.x + dy * right.y + dz * right.z) * scale;
      let sy = -(dx * camUp.x + dy * camUp.y + dz * camUp.z) * scale;
      const rx = sx * cosR - sy * sinR;
      const ry = sx * sinR + sy * cosR;
      return { x: cx + rx, y: cy + ry, depth, scale };
    };
  }

  draw(ctx, w, h, world, dt) {
    const palette = PALETTES[SORTIES[world.sortieIndex].palette];
    const camera = this.cameraFor(world, dt);
    const project = this.makeProjector(camera, w, h, world.shake, world.time);
    const focus = world.plane;
    const sunDir = {
      x: Math.sin(palette.sunAz) * Math.cos(palette.sunEl),
      y: Math.sin(palette.sunEl) + 0.35,
      z: Math.cos(palette.sunAz) * Math.cos(palette.sunEl),
    };

    this.drawSky(ctx, w, h, palette, camera, project);
    drawClouds(ctx, project, focus, palette, world.time, world.stormHere || 0);
    this.drawTerrain(ctx, project, focus, palette, world.time);
    drawVillages(ctx, project, focus, palette, world.time);
    for (const tree of collectTrees(focus, palette)) drawTree(ctx, project, tree);
    if (palette.ambient > 0.86) drawBirds(ctx, project, focus, world.time);
    this.drawDropZone(ctx, project, world, palette);
    this.drawLandingLane(ctx, project, world, palette);
    this.drawRings(ctx, project, world, palette);
    this.drawCrate(ctx, project, world);
    this.drawParticles(ctx, project, world);

    if (world.cameraMode === 'cockpit') {
      drawCockpitNose(ctx, w, h, world.plane, world.time);
    } else {
      // Soft shadow on the water or canopy below the floats.
      const groundY = isWater(focus.x, focus.z) ? 0.3 : terrainHeight(focus.x, focus.z) + 0.4;
      const shadow = project({ x: focus.x + 7, y: groundY, z: focus.z - 5 });
      if (shadow) {
        const r = Math.max(3, 6.4 * (shadow.scale || 1));
        ctx.beginPath();
        ctx.ellipse(shadow.x, shadow.y, r, r * 0.32, 0, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(8,24,18,0.30)';
        ctx.fill();
      }
      drawFloatplane(ctx, project, world.plane, world.time, sunDir, palette.ambient);
    }

    this.drawWeather(ctx, w, h, world, dt);
    // Vignette to seat the eye on the aircraft.
    const vignette = ctx.createRadialGradient(w / 2, h / 2, h * 0.52, w / 2, h / 2, h * 1.05);
    vignette.addColorStop(0, 'rgba(6,16,14,0)');
    vignette.addColorStop(1, 'rgba(6,16,14,0.34)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, w, h);
    return { project, palette, camera };
  }

  drawSky(ctx, w, h, palette, camera, project) {
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.72);
    sky.addColorStop(0, palette.skyTop);
    sky.addColorStop(0.55, palette.skyMid);
    sky.addColorStop(1, palette.horizon);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Sun disc with a wide warm halo, placed by its true azimuth.
    const sunPoint = {
      x: camera.pos.x + Math.sin(palette.sunAz) * Math.cos(palette.sunEl) * 2400,
      y: camera.pos.y + Math.sin(palette.sunEl) * 2400,
      z: camera.pos.z + Math.cos(palette.sunAz) * Math.cos(palette.sunEl) * 2400,
    };
    const sun = project(sunPoint);
    if (sun && sun.x > -w * 0.4 && sun.x < w * 1.4) {
      const halo = ctx.createRadialGradient(sun.x, sun.y, 0, sun.x, sun.y, h * 0.62);
      halo.addColorStop(0, mixHex(palette.sun, palette.horizon, 0.25, 0.85));
      halo.addColorStop(0.25, mixHex(palette.horizon, palette.skyMid, 0.4, 0.38));
      halo.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, w, h);
      ctx.beginPath();
      ctx.arc(sun.x, sun.y, h * 0.038, 0, Math.PI * 2);
      ctx.fillStyle = palette.sun;
      ctx.fill();
    }

    // Two misty ridge lines on the horizon, parallaxed by heading.
    for (let layer = 0; layer < 2; layer += 1) {
      const baseY = h * (0.5 + layer * 0.035);
      const amp = h * (0.055 - layer * 0.018);
      ctx.beginPath();
      ctx.moveTo(-4, h);
      for (let x = -4; x <= w + 4; x += 14) {
        const t = x / w + camera.heading * (0.55 + layer * 0.3) + layer * 2.7;
        const ridgeY = baseY
          - Math.abs(Math.sin(t * 5.1)) * amp
          - Math.sin(t * 11.7 + 1.3) * amp * 0.4
          - Math.sin(t * 23.9) * amp * 0.16;
        ctx.lineTo(x, ridgeY);
      }
      ctx.lineTo(w + 4, h);
      ctx.closePath();
      ctx.fillStyle = mixHex(palette.ridge, palette.fog, layer === 0 ? 0.62 : 0.34, 0.9);
      ctx.fill();
    }
    // River mist band hugging the horizon.
    const mist = ctx.createLinearGradient(0, h * 0.44, 0, h * 0.62);
    mist.addColorStop(0, 'rgba(255,255,255,0)');
    mist.addColorStop(0.55, mixHex(palette.fog, palette.horizon, 0.4, 0.34));
    mist.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = mist;
    ctx.fillRect(0, h * 0.44, w, h * 0.18);
  }

  drawTerrain(ctx, project, focus, palette, time) {
    const step = WORLD.terrainStep;
    const cells = WORLD.terrainCells;
    const cx = Math.round(focus.x / step) * step;
    const cz = Math.round(focus.z / step) * step;
    const size = cells * 2 + 1;
    const heights = new Float32Array(size * size);
    for (let iz = 0; iz < size; iz += 1) {
      for (let ix = 0; ix < size; ix += 1) {
        heights[iz * size + ix] = terrainHeight(cx + (ix - cells) * step, cz + (iz - cells) * step);
      }
    }
    const quads = [];
    for (let iz = 0; iz < size - 1; iz += 1) {
      for (let ix = 0; ix < size - 1; ix += 1) {
        const x0 = cx + (ix - cells) * step;
        const z0 = cz + (iz - cells) * step;
        const h00 = heights[iz * size + ix];
        const h10 = heights[iz * size + ix + 1];
        const h01 = heights[(iz + 1) * size + ix];
        const h11 = heights[(iz + 1) * size + ix + 1];
        const midX = x0 + step / 2;
        const midZ = z0 + step / 2;
        const dist = Math.hypot(midX - focus.x, midZ - focus.z);
        if (dist > WORLD.fogFar + 260) continue;
        const corners = [
          project({ x: x0, y: Math.max(h00, -0.4), z: z0 }),
          project({ x: x0 + step, y: Math.max(h10, -0.4), z: z0 }),
          project({ x: x0 + step, y: Math.max(h11, -0.4), z: z0 + step }),
          project({ x: x0, y: Math.max(h01, -0.4), z: z0 + step }),
        ];
        if (corners.some((c) => c === null)) continue;
        const depth = corners.reduce((s, c) => s + c.depth, 0) / 4;
        quads.push({ corners, depth, dist, hAvg: (h00 + h10 + h01 + h11) / 4, hMin: Math.min(h00, h10, h01, h11), hMax: Math.max(h00, h10, h01, h11), midX, midZ, ix, iz });
      }
    }
    quads.sort((a, b) => b.depth - a.depth);
    const sparkleBucket = Math.floor(time * 2.4);
    for (const quad of quads) {
      const fog = fogAmount(quad.depth);
      let color;
      if (quad.hMax < 1.1 || quad.hAvg < 0.2) {
        // Open water: deep teal, smooth current shading, rare sparkle.
        const sparkle = hash2(quad.ix * 3 + sparkleBucket, quad.iz * 5, 61);
        const current = fbm(quad.midX * 0.004, quad.midZ * 0.004, 62);
        const waterBase = sparkle > 0.93
          ? mixHexToHex(palette.water, palette.waterHi, 0.65)
          : mixHexToHex(palette.water, palette.skyMid, 0.1 + current * 0.16);
        color = fogged(waterBase, palette.fog, sparkle > 0.93 ? fog * 0.7 : fog);
      } else if (quad.hAvg < 2.3 && quad.hMin > -0.6) {
        // Wet sand bar, mottled toward jungle so it never reads as a tile.
        const mottle = fbm(quad.midX * 0.01, quad.midZ * 0.01, 65);
        const sandBase = mixHexToHex(palette.sand, palette.jungleLo, mottle * 0.38);
        color = fogged(shadeToHex(sandBase, palette.ambient * 0.8), palette.fog, fog);
      } else {
        const t = clamp(quad.hAvg / 95, 0, 1);
        const variation = 0.955 + hash2(quad.ix, quad.iz, 63) * 0.09;
        const base = mixHexToHex(palette.jungleLo, palette.jungleHi, t);
        // Canopy texture: darker crowns speckle the lighter floor.
        const speckle = hash2(quad.ix * 7, quad.iz * 11, 64) > 0.72 ? 0.92 : 1;
        color = fogged(shadeToHex(base, variation * speckle * palette.ambient), palette.fog, fog);
      }
      ctx.beginPath();
      ctx.moveTo(quad.corners[0].x, quad.corners[0].y);
      for (let i = 1; i < 4; i += 1) ctx.lineTo(quad.corners[i].x, quad.corners[i].y);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  drawRings(ctx, project, world, palette) {
    const time = world.time;
    // Far rings first so the next ring always draws on top.
    const order = world.rings.map((ring, i) => ({ ring, i }))
      .sort((a, b) => Math.hypot(b.ring.x - world.plane.x, b.ring.z - world.plane.z)
        - Math.hypot(a.ring.x - world.plane.x, a.ring.z - world.plane.z));
    for (const { ring, i } of order) {
      if (ring.passed || ring.missed) continue;
      const isNext = i === world.ringIndex && world.objective === 'rings';
      const segments = 36;
      const pts = [];
      for (let s = 0; s <= segments; s += 1) {
        const a = (s / segments) * Math.PI * 2;
        const lx = Math.cos(a) * ring.radius;
        const ly = Math.sin(a) * ring.radius;
        const rightX = Math.cos(ring.heading);
        const rightZ = -Math.sin(ring.heading);
        pts.push(project({
          x: ring.x + rightX * lx,
          y: ring.y + ly,
          z: ring.z + rightZ * lx,
        }));
      }
      if (pts.some((p) => p === null)) continue;
      const depth = pts[0].depth;
      const fog = fogAmount(depth);
      const pulse = isNext ? 0.82 + Math.sin(time * 4.2) * 0.18 : 0.5;

      // Light pillar so the next ring can be found across the bend.
      if (isNext) {
        const foot = project({ x: ring.x, y: 0, z: ring.z });
        const crown = project({ x: ring.x, y: ring.y + ring.radius + 26, z: ring.z });
        if (foot && crown) {
          const grad = ctx.createLinearGradient(0, crown.y, 0, foot.y);
          grad.addColorStop(0, 'rgba(255,205,84,0)');
          grad.addColorStop(0.5, `rgba(255,205,84,${0.1 * pulse})`);
          grad.addColorStop(1, 'rgba(255,205,84,0.02)');
          ctx.beginPath();
          ctx.moveTo(crown.x - 3, crown.y);
          ctx.lineTo(crown.x + 3, crown.y);
          ctx.lineTo(foot.x + 5, foot.y);
          ctx.lineTo(foot.x - 5, foot.y);
          ctx.closePath();
          ctx.fillStyle = grad;
          ctx.fill();
        }
      }

      // Translucent membrane, then the glowing rim in two passes.
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let s = 1; s < pts.length; s += 1) ctx.lineTo(pts[s].x, pts[s].y);
      ctx.closePath();
      ctx.fillStyle = isNext
        ? `rgba(255,196,64,${0.13 * pulse})`
        : `rgba(94,209,196,${0.08 * (1 - fog)})`;
      ctx.fill();
      const rimWidth = Math.max(1.6, (isNext ? 0.85 : 0.55) * (pts[0].scale || 1));
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let s = 1; s < pts.length; s += 1) ctx.lineTo(pts[s].x, pts[s].y);
      ctx.strokeStyle = isNext
        ? `rgba(255,176,32,${0.4 * pulse})`
        : `rgba(94,209,196,${0.4 * (1 - fog)})`;
      ctx.lineWidth = rimWidth * 3.1;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let s = 1; s < pts.length; s += 1) ctx.lineTo(pts[s].x, pts[s].y);
      ctx.strokeStyle = isNext
        ? mixHex('#ffd76a', palette.fog, fog * 0.5)
        : mixHex('#7fe0d2', palette.fog, fog * 0.6);
      ctx.lineWidth = rimWidth;
      ctx.stroke();

      // Chevrons on the next ring pointing through the hoop.
      if (isNext) {
        const centre = project(ring);
        if (centre) {
          const r = ring.radius * (centre.scale || 1);
          ctx.fillStyle = `rgba(255,214,106,${0.9 * pulse})`;
          for (const side of [1, -1]) {
            const bx = centre.x + side * r * 0.72;
            ctx.beginPath();
            ctx.moveTo(bx, centre.y - r * 0.16);
            ctx.lineTo(bx - side * r * 0.2, centre.y);
            ctx.lineTo(bx, centre.y + r * 0.16);
            ctx.closePath();
            ctx.fill();
          }
        }
      }
    }
  }

  drawDropZone(ctx, project, world, palette) {
    if (world.objective !== 'drop' && world.phase !== 'title') return;
    const zone = world.dropZone;
    const segments = 40;
    const pts = [];
    for (let s = 0; s <= segments; s += 1) {
      const a = (s / segments) * Math.PI * 2;
      const x = zone.x + Math.cos(a) * zone.radius;
      const z = zone.z + Math.sin(a) * zone.radius;
      pts.push(project({ x, y: Math.max(terrainHeight(x, z), 0.4) + 0.8, z }));
    }
    if (pts.some((p) => p === null)) return;
    const pulse = 0.7 + Math.sin(world.time * 3.4) * 0.3;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let s = 1; s < pts.length; s += 1) ctx.lineTo(pts[s].x, pts[s].y);
    ctx.closePath();
    ctx.fillStyle = `rgba(255,120,72,${0.14 * pulse})`;
    ctx.fill();
    ctx.strokeStyle = `rgba(255,140,80,${0.9 * pulse})`;
    ctx.lineWidth = Math.max(2, 0.5 * (pts[0].scale || 1));
    ctx.setLineDash([10, 7]);
    ctx.stroke();
    ctx.setLineDash([]);
    // White cross at the centre of the clearing.
    const c = project({ x: zone.x, y: zone.y + 1.4, z: zone.z });
    if (c) {
      const arm = Math.max(4, 7 * (c.scale || 1));
      ctx.strokeStyle = 'rgba(255,250,240,0.92)';
      ctx.lineWidth = Math.max(2, arm * 0.22);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(c.x - arm, c.y);
      ctx.lineTo(c.x + arm, c.y);
      ctx.moveTo(c.x, c.y - arm * 0.42);
      ctx.lineTo(c.x, c.y + arm * 0.42);
      ctx.stroke();
    }
    void palette;
    // Predicted impact X: release when it sits on the clinic clearing.
    if (world.objective === 'drop' && !world.crate && world.cratesLeft > 0 && !world.plane.onWater) {
      const impact = world.predictDrop();
      const s = project(impact);
      if (s) {
        const inZone = Math.hypot(impact.x - zone.x, impact.z - zone.z) <= zone.radius;
        const arm = Math.max(6, 5.5 * (s.scale || 1));
        ctx.strokeStyle = inZone ? 'rgba(127,232,168,0.95)' : 'rgba(255,214,106,0.9)';
        ctx.lineWidth = Math.max(2.2, arm * 0.2);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(s.x - arm, s.y - arm * 0.45);
        ctx.lineTo(s.x + arm, s.y + arm * 0.45);
        ctx.moveTo(s.x + arm, s.y - arm * 0.45);
        ctx.lineTo(s.x - arm, s.y + arm * 0.45);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(s.x, s.y, arm * 1.25, 0, Math.PI * 2);
        ctx.strokeStyle = inZone ? 'rgba(127,232,168,0.55)' : 'rgba(255,214,106,0.45)';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
    }
  }

  drawLandingLane(ctx, project, world, palette) {
    const lane = world.lane;
    const lamps = palette.ambient < 0.86;
    const active = world.objective === 'land';
    // Lane edge lines on the water.
    for (const side of [1, -1]) {
      ctx.beginPath();
      let started = false;
      for (let z = lane.z0; z <= lane.z1; z += 90) {
        const x = riverCenter(z) + side * riverHalf(z) * 0.66;
        const s = project({ x, y: 0.45, z });
        if (!s) { started = false; continue; }
        if (!started) { ctx.moveTo(s.x, s.y); started = true; } else ctx.lineTo(s.x, s.y);
      }
      ctx.strokeStyle = active ? 'rgba(255,196,84,0.75)' : 'rgba(255,240,210,0.4)';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([12, 9]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    // Orange buoys with white caps, glowing at dusk.
    for (let z = lane.z0; z <= lane.z1; z += 110) {
      for (const side of [1, -1]) {
        const x = riverCenter(z) + side * riverHalf(z) * 0.66;
        const bob = Math.sin(world.time * 2.1 + z * 0.05 + side) * 0.22;
        const s = project({ x, y: 0.8 + bob, z });
        if (!s) continue;
        const r = Math.max(1.8, 1.05 * (s.scale || 1));
        if (lamps || active) {
          const glow = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, r * 4.2);
          glow.addColorStop(0, 'rgba(255,170,64,0.8)');
          glow.addColorStop(1, 'rgba(255,170,64,0)');
          ctx.beginPath();
          ctx.arc(s.x, s.y, r * 4.2, 0, Math.PI * 2);
          ctx.fillStyle = glow;
          ctx.fill();
        }
        ctx.beginPath();
        ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
        ctx.fillStyle = fogged('#f07b26', palette.fog, fogAmount(s.depth));
        ctx.fill();
        ctx.beginPath();
        ctx.arc(s.x, s.y - r * 0.42, r * 0.52, 0, Math.PI * 2);
        ctx.fillStyle = '#fff6e8';
        ctx.fill();
      }
    }
    // Threshold flags where the lane begins.
    for (const side of [1, -1]) {
      const x = riverCenter(lane.z0) + side * riverHalf(lane.z0) * 0.66;
      const base = project({ x, y: 0.6, z: lane.z0 });
      const top = project({ x, y: 9, z: lane.z0 });
      if (!base || !top) continue;
      ctx.beginPath();
      ctx.moveTo(base.x, base.y);
      ctx.lineTo(top.x, top.y);
      ctx.strokeStyle = '#e8e0cc';
      ctx.lineWidth = Math.max(1.4, 0.24 * (base.scale || 1));
      ctx.stroke();
      const flag = project({ x: x - side * 4.4, y: 8.2, z: lane.z0 });
      if (flag) {
        ctx.beginPath();
        ctx.moveTo(top.x, top.y);
        ctx.lineTo(flag.x, flag.y);
        ctx.lineTo(top.x, top.y + (base.y - top.y) * 0.16);
        ctx.closePath();
        ctx.fillStyle = '#f07b26';
        ctx.fill();
      }
    }
  }

  drawCrate(ctx, project, world) {
    const crate = world.crate;
    if (!crate) return;
    const s = project(crate);
    if (!s) return;
    const scale = s.scale || 1;
    const boxW = Math.max(3, 1.5 * scale);
    if (!crate.landed) {
      // Parachute canopy with shroud lines.
      const canopyY = s.y - Math.max(8, 4.4 * scale);
      const canopyR = Math.max(7, 3.4 * scale);
      ctx.beginPath();
      ctx.ellipse(s.x, canopyY, canopyR, canopyR * 0.52, 0, Math.PI, 0);
      ctx.closePath();
      ctx.fillStyle = '#f2e7d2';
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(s.x, canopyY, canopyR * 0.45, canopyR * 0.52, 0, Math.PI, 0);
      ctx.closePath();
      ctx.fillStyle = '#c62f2f';
      ctx.fill();
      ctx.strokeStyle = 'rgba(40,36,30,0.65)';
      ctx.lineWidth = 1;
      for (const side of [1, -1]) {
        ctx.beginPath();
        ctx.moveTo(s.x + side * canopyR * 0.92, canopyY);
        ctx.lineTo(s.x, s.y - boxW * 0.5);
        ctx.stroke();
      }
    }
    ctx.fillStyle = '#8a6a42';
    ctx.fillRect(s.x - boxW / 2, s.y - boxW / 2, boxW, boxW);
    ctx.strokeStyle = '#5f472a';
    ctx.lineWidth = Math.max(1, boxW * 0.09);
    ctx.strokeRect(s.x - boxW / 2, s.y - boxW / 2, boxW, boxW);
    // Red cross on the crate.
    ctx.fillStyle = '#c62f2f';
    ctx.fillRect(s.x - boxW * 0.34, s.y - boxW * 0.12, boxW * 0.68, boxW * 0.24);
    ctx.fillRect(s.x - boxW * 0.12, s.y - boxW * 0.34, boxW * 0.24, boxW * 0.68);
  }

  drawParticles(ctx, project, world) {
    for (const particle of world.particles) {
      const s = project(particle);
      if (!s) continue;
      const fade = 1 - particle.age / particle.life;
      const scale = s.scale || 1;
      if (particle.kind === 'smoke') {
        const r = Math.max(2, (2 + particle.age * 3.4) * scale * 0.5);
        ctx.beginPath();
        ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(240,120,60,${0.34 * fade})`;
        ctx.fill();
      } else if (particle.kind === 'spark') {
        const r = Math.max(1.4, 0.34 * scale);
        ctx.beginPath();
        ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255,214,106,${0.95 * fade})`;
        ctx.fill();
      } else if (particle.kind === 'leaves') {
        const r = Math.max(1.6, 0.5 * scale);
        ctx.beginPath();
        ctx.ellipse(s.x, s.y, r, r * 0.55, particle.age * 5, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(84,150,62,${0.9 * fade})`;
        ctx.fill();
      } else { // spray and splash
        const r = Math.max(1.4, 0.42 * scale);
        ctx.beginPath();
        ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(235,250,248,${0.85 * fade})`;
        ctx.fill();
      }
    }
  }

  drawWeather(ctx, w, h, world, dt) {
    const storm = world.stormHere || 0;
    if (storm > 0.22) {
      // Rain streaks slanting past the camera.
      const drops = Math.floor(150 * storm);
      ctx.strokeStyle = `rgba(210,228,232,${0.34 * storm})`;
      ctx.lineWidth = 1.3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let i = 0; i < drops; i += 1) {
        const seed = hash2(i, Math.floor(world.time * 9), 71);
        const x = seed * w * 1.15 - w * 0.07;
        const y = ((hash2(i, 3, 72) + world.time * 1.7) % 1) * h;
        ctx.moveTo(x, y);
        ctx.lineTo(x - 7, y + 22);
      }
      ctx.stroke();
      // Occasional lightning wash.
      if (Math.random() < dt * 0.24 * storm) this.lightning = 0.5;
    }
    if (this.lightning > 0.01) {
      ctx.fillStyle = `rgba(226,234,255,${this.lightning * 0.4})`;
      ctx.fillRect(0, 0, w, h);
      this.lightning = Math.max(0, this.lightning - dt * 2.4);
    }
  }
}

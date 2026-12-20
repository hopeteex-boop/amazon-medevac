// Flight model and mission logic: a forgiving floatplane, nine sorties,
// gold rings over the safe channel, parachute drops, water landings,
// fuel and hull that turn each sortie into decisions.
import { FEEL, PLANE, SCORE, SORTIES } from './config.js';
import {
  VILLAGES, inLandingLane, isWater, landingLane, riverCenter, riverHalf,
  riverHeading, stormIntensity, terrainHeight,
} from './terrain.js';
import { angleDelta, clamp, hash2, lerp } from './random.js';

export const PHASE_TITLE = 'title';
export const PHASE_FLY = 'fly';
export const PHASE_DOCKED = 'docked';
export const PHASE_CRASHED = 'crashed';
export const PHASE_COMPLETE = 'complete';

const OBJECTIVE_RINGS = 'rings';
const OBJECTIVE_DROP = 'drop';
const OBJECTIVE_LAND = 'land';

export class MedevacWorld {
  constructor() {
    this.reset();
  }

  reset() {
    this.phase = PHASE_TITLE;
    this.sortieIndex = 0;
    this.score = 0;
    this.time = 0;
    this.cameraMode = 'chase'; // or 'cockpit'
    this.shake = 0;
    this.toasts = [];
    this.banner = null;
    this.events = [];
    this.particles = [];
    this.crate = null;
    this.plane = {
      x: riverCenter(-500), y: 86, z: -500,
      heading: riverHeading(-500), pitch: 0.02, roll: 0,
      speed: 46, throttle: 0.72, vy: 0, onWater: false, stalled: false,
    };
    this.fuel = 100;
    this.hull = 100;
    this.setupSortie(0, true);
  }

  get sortie() {
    return SORTIES[this.sortieIndex];
  }

  get village() {
    return VILLAGES[this.sortie.village];
  }

  /** Lay out the rings, drop zone and landing lane for a sortie. */
  setupSortie(index, fresh = false) {
    this.sortieIndex = index;
    const sortie = this.sortie;
    const village = this.village;
    const startZ = fresh ? this.plane.z + 500 : this.plane.z + 650;
    const endZ = village.z - 420;
    this.rings = [];
    for (let i = 0; i < sortie.rings; i += 1) {
      const t = sortie.rings === 1 ? 0.5 : i / (sortie.rings - 1);
      const z = lerp(startZ, Math.max(startZ + 500, endZ), t);
      const sway = (hash2(index, i, 91) - 0.5) * riverHalf(z) * 0.85;
      this.rings.push({
        x: riverCenter(z) + sway,
        y: 52 + hash2(index, i, 93) * 46 + (i % 2) * 14,
        z,
        radius: 17,
        heading: riverHeading(z),
        passed: false,
        missed: false,
      });
    }
    this.ringIndex = 0;
    this.objective = OBJECTIVE_RINGS;
    this.cratesLeft = 2;
    this.dropZone = { x: village.x - village.side * 6, z: village.z, y: village.y, radius: 46 };
    this.lane = landingLane(village);
    this.sortieTime = 0;
    this.windDir = hash2(index, 7, 97) * Math.PI * 2;
    this.windSpeed = sortie.wind;
    if (!fresh) {
      this.fuel = 100;
      this.hull = Math.min(100, this.hull + 34);
    }
  }

  startGame() {
    if (this.phase !== PHASE_TITLE) return;
    this.phase = PHASE_FLY;
    this.showBanner(`Sortie 1 — ${this.sortie.name}`, this.sortie.brief);
    this.toast('Thread the gold rings over the channel');
    this.events.push('start');
  }

  showBanner(title, sub) {
    this.banner = { title, sub, t: FEEL.bannerSeconds };
  }

  toast(text) {
    this.toasts.push({ text, t: FEEL.toastSeconds });
    if (this.toasts.length > 3) this.toasts.shift();
  }

  /** The point the pilot should aim at right now, for HUD and arrows. */
  currentTarget() {
    if (this.objective === OBJECTIVE_RINGS && this.ringIndex < this.rings.length) {
      const ring = this.rings[this.ringIndex];
      return { x: ring.x, y: ring.y, z: ring.z, label: `Ring ${this.ringIndex + 1}/${this.rings.length}` };
    }
    if (this.objective === OBJECTIVE_DROP) {
      return { x: this.dropZone.x, y: this.dropZone.y + 30, z: this.dropZone.z, label: `Drop for ${this.village.name}` };
    }
    const midZ = (this.lane.z0 + this.lane.z1) / 2;
    return { x: riverCenter(midZ), y: 6, z: midZ, label: 'Land on the buoy lane' };
  }

  objectiveText() {
    if (this.phase === PHASE_DOCKED) return 'Docked — press Enter for the next sortie';
    if (this.objective === OBJECTIVE_RINGS) return `Thread the gold rings (${this.ringIndex}/${this.rings.length})`;
    if (this.objective === OBJECTIVE_DROP) return `Drop the crate on ${this.village.name} clinic — Space`;
    return 'Land gently on the orange buoy lane';
  }

  dropCrate() {
    if (this.phase !== PHASE_FLY || this.objective !== OBJECTIVE_DROP) return;
    if (this.crate || this.cratesLeft <= 0 || this.plane.onWater) return;
    const p = this.plane;
    this.cratesLeft -= 1;
    this.crate = {
      x: p.x, y: p.y - 2, z: p.z,
      vx: Math.sin(p.heading) * p.speed * 0.82,
      vz: Math.cos(p.heading) * p.speed * 0.82,
      vy: -1, sway: 0, landed: false, splash: false,
    };
    this.events.push('drop');
    this.toast('Crate away — parachute open');
  }

  addScore(points, label) {
    this.score += points;
    if (label) this.toast(`${label}  +${points}`);
  }

  burst(x, y, z, kind, count) {
    for (let i = 0; i < count; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const r = 4 + Math.random() * 11;
      this.particles.push({
        x, y, z, kind,
        vx: Math.cos(a) * r, vy: Math.random() * 9 - 1, vz: Math.sin(a) * r,
        life: 0.9 + Math.random() * 0.9, age: 0,
      });
    }
  }

  /** Advance the simulation. input: {bank, pitch, throttle, drop, confirm} */
  step(dt, input) {
    this.time += dt;
    this.events.length = 0;
    if (this.banner) {
      this.banner.t -= dt;
      if (this.banner.t <= 0) this.banner = null;
    }
    for (const toast of this.toasts) toast.t -= dt;
    this.toasts = this.toasts.filter((t) => t.t > 0);
    this.shake = Math.max(0, this.shake - FEEL.shakeDecay * dt * (0.4 + this.shake));
    this.updateParticles(dt);
    this.updateCrate(dt);

    if (this.phase === PHASE_TITLE) {
      this.flyAutopilot(dt);
      if (input.confirm) this.startGame();
      return;
    }
    if (this.phase === PHASE_DOCKED) {
      this.plane.speed = Math.max(0, this.plane.speed - 9 * dt);
      this.movePlane(dt);
      if (input.confirm) this.nextSortie();
      return;
    }
    if (this.phase !== PHASE_FLY) return;

    this.sortieTime += dt;
    this.flyManual(dt, input);
    this.checkObjectives(dt);
  }

  /** Gentle demo flight behind the title screen, following the river. */
  flyAutopilot(dt) {
    const p = this.plane;
    const aheadZ = p.z + 420;
    const wanted = Math.atan2(riverCenter(aheadZ) - p.x, aheadZ - p.z);
    const turn = clamp(angleDelta(p.heading, wanted), -0.4, 0.4);
    p.roll = lerp(p.roll, turn * 1.6, dt * 1.6);
    p.heading += p.roll * PLANE.turnRate * dt;
    p.pitch = lerp(p.pitch, clamp((92 - p.y) * 0.004, -0.12, 0.16), dt * 1.4);
    p.speed = lerp(p.speed, 47, dt * 0.4);
    p.throttle = 0.72;
    p.vy = Math.sin(p.pitch) * p.speed;
    this.movePlane(dt);
    if (p.z > 5200) { // loop the demo back to the start of the river
      p.z = -500;
      p.x = riverCenter(-500);
      p.y = 86;
      p.heading = riverHeading(-500);
    }
  }

  flyManual(dt, input) {
    const p = this.plane;
    const storm = stormIntensity(p.x, p.z) * (this.sortie.storm ? 1 : 0.35);
    this.stormHere = storm;

    p.throttle = clamp(p.throttle + input.throttle * PLANE.throttleRate * dt, 0, 1);
    if (this.fuel <= 0) p.throttle = Math.min(p.throttle, 0.08);

    // Bank toward the stick, ease pitch back to level hands-off.
    const bankTarget = input.bank * PLANE.bankMax;
    p.roll += clamp(bankTarget - p.roll, -PLANE.bankRate * dt, PLANE.bankRate * dt);
    if (Math.abs(input.pitch) > 0.01) {
      p.pitch = clamp(p.pitch + input.pitch * PLANE.pitchRate * dt, -PLANE.pitchMax, PLANE.pitchMax);
    } else {
      p.pitch = lerp(p.pitch, 0, PLANE.pitchReturn * dt);
    }

    // Speed chases throttle, trading height for pace in climbs and dives.
    const targetSpeed = 16 + p.throttle * (PLANE.cruiseSpeed - 16) - Math.sin(p.pitch) * 26;
    p.speed += clamp(targetSpeed - p.speed, -1, 1) * PLANE.accelRate * 60 * dt * 0.16;
    p.speed = clamp(p.speed, PLANE.minSpeed, PLANE.maxSpeed);

    p.stalled = p.speed < PLANE.stallSpeed && !p.onWater;
    if (p.stalled) p.pitch = lerp(p.pitch, -0.3, dt * 1.8);

    const turnAuthority = clamp(p.speed / 40, 0.35, 1.15);
    // Bank right, turn right: heading grows clockwise from north.
    p.heading += p.roll * PLANE.turnRate * turnAuthority * dt;

    // Wind pushes the airframe; storm gusts shove it around.
    const gust = storm * Math.sin(this.time * 2.7 + p.z * 0.01) * 5.5;
    const windX = Math.sin(this.windDir) * this.windSpeed + gust;
    const windZ = Math.cos(this.windDir) * this.windSpeed;

    const groundY = Math.max(terrainHeight(p.x, p.z), isWater(p.x, p.z) ? 0 : -10);
    const heightAbove = p.y - groundY;

    if (p.onWater) {
      p.vy = 0;
      p.y = 1.6;
      p.pitch = lerp(p.pitch, input.pitch > 0.2 && p.speed > 30 ? 0.22 : 0.03, dt * 2);
      if (p.speed > 33 && input.pitch > 0.25) {
        p.onWater = false;
        p.vy = 4.5;
        this.toast('Airborne — floats clear of the river');
        this.events.push('takeoff');
      }
      if (Math.random() < dt * 22 && p.speed > 8) {
        this.burst(p.x, 0.6, p.z, 'spray', 2);
      }
    } else {
      let vy = Math.sin(p.pitch) * p.speed * PLANE.climbFactor;
      if (p.stalled) vy -= PLANE.sinkAtStall;
      if (heightAbove < PLANE.groundEffect && isWater(p.x, p.z) && vy < 0) {
        vy *= 0.68; // cushion of air over the water, not a hovercraft
      }
      vy += storm * Math.sin(this.time * 3.9) * 3.2; // thermal bumps
      p.vy = vy;
    }

    const prevX = p.x;
    const prevY = p.y;
    const prevZ = p.z;
    p.x += (Math.sin(p.heading) * p.speed + windX) * dt;
    p.z += (Math.cos(p.heading) * p.speed + windZ) * dt;
    p.y += p.vy * dt;
    p.y = Math.min(p.y, 420);
    this.prevPos = { x: prevX, y: prevY, z: prevZ };

    // Fuel burns with throttle; storm flying burns a little more.
    // A full tank is roughly three and a half minutes at cruise.
    this.fuel = Math.max(0, this.fuel - dt * (0.1 + p.throttle * 0.42 + storm * 0.12));
    if (this.fuel <= 0 && !this.fuelWarned) {
      this.fuelWarned = true;
      this.toast('Fuel dry — glide her down to the water');
      this.events.push('warn');
    }

    this.checkGroundContact(dt);
  }

  movePlane(dt) {
    const p = this.plane;
    p.x += Math.sin(p.heading) * p.speed * dt;
    p.z += Math.cos(p.heading) * p.speed * dt;
    p.y += p.vy * dt;
  }

  checkGroundContact(dt) {
    const p = this.plane;
    if (p.onWater) {
      if (!isWater(p.x, p.z)) {
        // Ran up the bank: scrape to a stop, take damage, stay afloat-able.
        p.speed = Math.max(0, p.speed - 26 * dt);
        if (p.speed > 14) this.damage(6 * dt * 10, 'Bank scrape!');
        p.y = Math.max(1.6, terrainHeight(p.x, p.z) + 1.6);
      }
      return;
    }
    const water = isWater(p.x, p.z);
    const surfaceY = water ? 0 : terrainHeight(p.x, p.z);
    if (p.y > surfaceY + 1.6) return;

    const gentle = p.vy > -6.5 && Math.abs(p.roll) < 0.42 && p.speed < 58;
    if (water && gentle) {
      const firm = p.vy < -4 || p.speed > 46;
      p.y = 1.6;
      p.onWater = true;
      p.vy = 0;
      this.burst(p.x, 0.8, p.z, 'splash', firm ? 26 : 14);
      this.shake = Math.min(1, this.shake + (firm ? 0.55 : 0.25));
      this.events.push('splash');
      if (firm) this.damage(7, 'Firm arrival — floats complaining');
      if (this.objective === OBJECTIVE_LAND && inLandingLane(this.lane, p.x, p.z)) {
        this.completeSortie(firm);
      } else if (this.objective === OBJECTIVE_LAND) {
        this.toast('Down safe, but outside the buoy lane — take off and retry');
      } else {
        this.toast('On the water — throttle up, pull back at speed to lift off');
      }
      return;
    }

    // Hard arrival: bounce off with damage, or end the run.
    this.burst(p.x, Math.max(1, surfaceY + 1), p.z, water ? 'splash' : 'leaves', 34);
    this.shake = 1;
    this.events.push('crash');
    const hurt = water ? 22 : 34;
    if (!this.damage(hurt, water ? 'Hard splashdown!' : 'Into the canopy!')) return;
    p.y = surfaceY + 26;
    p.vy = 6;
    p.pitch = 0.12;
    p.roll *= 0.3;
    p.speed = Math.max(p.speed, 34);
    this.toast('She holds together — climb away and try again');
  }

  damage(amount, label) {
    this.hull = Math.max(0, this.hull - amount);
    if (label) this.toast(label);
    if (this.hull <= 0) {
      this.phase = PHASE_CRASHED;
      this.showBanner('The river keeps her', 'Hull gone. The villages will wait for another pilot.');
      this.events.push('gameover');
      return false;
    }
    return true;
  }

  checkObjectives() {
    const p = this.plane;
    if (this.objective === OBJECTIVE_RINGS && this.ringIndex < this.rings.length) {
      const ring = this.rings[this.ringIndex];
      const prev = this.prevPos || p;
      // Signed distance along the ring's facing, before and after the step.
      const nx = Math.sin(ring.heading);
      const nz = Math.cos(ring.heading);
      const before = (prev.x - ring.x) * nx + (prev.z - ring.z) * nz;
      const after = (p.x - ring.x) * nx + (p.z - ring.z) * nz;
      const lateral = Math.hypot(p.x - ring.x, p.y - ring.y, p.z - ring.z);
      if (before < 0 && after >= 0) {
        const offCentre = Math.hypot(
          (p.x - ring.x) - nx * after, p.y - ring.y, (p.z - ring.z) - nz * after,
        );
        if (offCentre <= ring.radius) {
          ring.passed = true;
          const centred = offCentre < ring.radius * 0.45;
          this.addScore(SCORE.ring + (centred ? SCORE.ringCentreBonus : 0),
            centred ? 'Ring dead centre' : 'Ring threaded');
          this.burst(ring.x, ring.y, ring.z, 'spark', 18);
          this.events.push('ring');
          this.ringIndex += 1;
        }
      } else if (after > 130 && lateral > ring.radius) {
        ring.missed = true;
        this.toast('Ring missed — the channel marker fades behind');
        this.events.push('miss');
        this.ringIndex += 1;
      }
      if (this.ringIndex >= this.rings.length) {
        this.objective = OBJECTIVE_DROP;
        this.toast(`Now the crate: ${this.village.name} clinic, Space to drop`);
        this.events.push('objective');
      }
    }
  }

  updateCrate(dt) {
    const crate = this.crate;
    if (!crate || crate.landed) return;
    crate.sway += dt * 2.2;
    crate.vx = lerp(crate.vx, Math.sin(this.windDir) * this.windSpeed * 0.8, dt * 1.15);
    crate.vz = lerp(crate.vz, Math.cos(this.windDir) * this.windSpeed * 0.8, dt * 1.15);
    crate.vy = lerp(crate.vy, -6.8, dt * 1.9); // parachute descent
    crate.x += (crate.vx + Math.sin(crate.sway) * 1.6) * dt;
    crate.z += crate.vz * dt;
    crate.y += crate.vy * dt;
    const groundY = isWater(crate.x, crate.z) ? 0 : terrainHeight(crate.x, crate.z);
    if (crate.y <= groundY + 1) {
      crate.y = groundY + 1;
      crate.landed = true;
      crate.splash = isWater(crate.x, crate.z);
      const dist = Math.hypot(crate.x - this.dropZone.x, crate.z - this.dropZone.z);
      if (dist <= this.dropZone.radius * 0.45) {
        this.addScore(SCORE.dropBullseye, 'Bullseye — clinic roof cheers');
        this.events.push('bullseye');
        this.finishDrop();
      } else if (dist <= this.dropZone.radius) {
        this.addScore(SCORE.dropNear, 'Crate down by the clinic');
        this.events.push('bullseye');
        this.finishDrop();
      } else if (dist <= this.dropZone.radius * 2.1 && !crate.splash) {
        this.addScore(SCORE.dropFar, 'Villagers wade out to fetch it');
        this.events.push('dropok');
        this.finishDrop();
      } else if (this.cratesLeft > 0) {
        this.toast(crate.splash ? 'Crate in the river — one more aboard, aim upwind' : 'Wide of the village — one more crate aboard');
        this.events.push('miss');
        this.crate = null;
      } else {
        this.toast('No crates left — the clinic makes do this time');
        this.events.push('miss');
        this.finishDrop();
      }
      if (this.crate && this.crate.landed) {
        this.burst(crate.x, crate.y + 1, crate.z, crate.splash ? 'splash' : 'leaves', 12);
      }
    }
  }

  /**
   * Where a crate released right now would land, simulating the same
   * parachute physics. The HUD draws this as an X so the drop is a
   * skill shot the pilot can read, not a guess.
   */
  predictDrop() {
    const p = this.plane;
    let x = p.x;
    let y = p.y - 2;
    let z = p.z;
    let vx = Math.sin(p.heading) * p.speed * 0.82;
    let vz = Math.cos(p.heading) * p.speed * 0.82;
    let vy = -1;
    const dt = 1 / 30;
    for (let i = 0; i < 30 * 40; i += 1) {
      vx = lerp(vx, Math.sin(this.windDir) * this.windSpeed * 0.8, dt * 1.15);
      vz = lerp(vz, Math.cos(this.windDir) * this.windSpeed * 0.8, dt * 1.15);
      vy = lerp(vy, -6.8, dt * 1.9);
      x += vx * dt;
      z += vz * dt;
      y += vy * dt;
      const groundY = isWater(x, z) ? 0 : terrainHeight(x, z);
      if (y <= groundY + 1) return { x, y: groundY + 1, z };
    }
    return { x, y, z };
  }

  finishDrop() {
    if (this.objective !== OBJECTIVE_DROP) return;
    this.objective = OBJECTIVE_LAND;
    this.toast('Last leg: land on the orange buoy lane');
    this.events.push('objective');
  }

  completeSortie(firm) {
    this.addScore(SCORE.landing + (firm ? 0 : SCORE.smoothLanding) + SCORE.sortieComplete,
      firm ? 'Sortie complete' : 'Greased it on — sortie complete');
    const fuelBonus = Math.round(this.fuel) * SCORE.fuelBonusPerUnit;
    if (fuelBonus > 0) this.addScore(fuelBonus, 'Fuel to spare');
    this.events.push('complete');
    if (this.sortieIndex >= SORTIES.length - 1) {
      this.phase = PHASE_COMPLETE;
      this.showBanner('All 27 villages reached', 'Nine sorties, one river, every clinic supplied.');
    } else {
      this.phase = PHASE_DOCKED;
      this.showBanner(`${this.village.name} supplied`,
        `Sortie ${this.sortieIndex + 1} of 9 done. Enter when ready for the next.`);
    }
  }

  nextSortie() {
    const next = this.sortieIndex + 1;
    this.fuelWarned = false;
    this.crate = null;
    this.setupSortie(next);
    this.phase = PHASE_FLY;
    this.plane.onWater = true;
    this.plane.speed = 6;
    this.plane.throttle = 0.25;
    this.plane.heading = riverHeading(this.plane.z);
    this.showBanner(`Sortie ${next + 1} — ${this.sortie.name}`, this.sortie.brief);
    this.toast('Throttle up, pull back past 65 kt to lift off');
    this.events.push('start');
  }

  updateParticles(dt) {
    // Orange signal smoke rises from the clinic clearing during a drop.
    if (this.phase === PHASE_FLY && this.objective === OBJECTIVE_DROP && Math.random() < dt * 7) {
      this.particles.push({
        x: this.dropZone.x + (Math.random() - 0.5) * 8,
        y: this.dropZone.y + 3,
        z: this.dropZone.z + (Math.random() - 0.5) * 8,
        kind: 'smoke', vx: 0.6, vy: 5.5, vz: 0.2,
        life: 2.6, age: 0,
      });
    }
    for (const particle of this.particles) {
      particle.age += dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.z += particle.vz * dt;
      if (particle.kind === 'smoke') particle.vy += 1.1 * dt;
      else particle.vy -= (particle.kind === 'spark' ? 2 : 13) * dt;
    }
    this.particles = this.particles.filter((p) => p.age < p.life);
  }

  /** Instrument readings in the units the gauges show. */
  instruments() {
    const p = this.plane;
    const headingDeg = ((p.heading * 180) / Math.PI % 360 + 360) % 360;
    return {
      speedKt: p.speed * 1.944,
      altFt: Math.max(0, p.y) * 3.281,
      headingDeg,
      vsiFpm: p.vy * 196.85,
      fuel: this.fuel,
      hull: this.hull,
      throttle: p.throttle,
    };
  }
}

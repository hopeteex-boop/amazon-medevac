// Screenshot scenes behind ?shot=cover|title|storm|cockpit. Each stages
// the real game state — same flight model, same renderer — at a moment
// that shows the whole promise at a glance: recognisable river terrain,
// the floatplane in frame, instruments lit, a gold ring or the buoy
// lane ahead, altitude / speed / heading on the HUD.
import { PHASE_FLY, PHASE_TITLE } from './world.js';
import { riverCenter, riverHeading } from './terrain.js';

function placePlane(world, z, y, options = {}) {
  const p = world.plane;
  p.z = z;
  p.x = riverCenter(z) + (options.offsetX || 0);
  p.y = y;
  p.heading = riverHeading(z) + (options.headingTrim || 0);
  p.pitch = options.pitch ?? 0.03;
  p.roll = options.roll ?? -0.16;
  p.speed = options.speed ?? 54;
  p.throttle = options.throttle ?? 0.8;
  p.vy = options.vy ?? 2.4;
  p.onWater = false;
  p.stalled = false;
}

/** Put the next gold ring a photogenic distance ahead of the nose. */
function ringAhead(world, distance, y, offsetX = 0) {
  const p = world.plane;
  const ring = world.rings[world.ringIndex];
  if (!ring) return;
  ring.z = p.z + Math.cos(p.heading) * distance;
  ring.x = riverCenter(ring.z) + offsetX;
  ring.y = y;
  ring.heading = riverHeading(ring.z);
  ring.passed = false;
  ring.missed = false;
  // Following rings trail up the river so the course reads ahead.
  for (let i = world.ringIndex + 1; i < world.rings.length; i += 1) {
    const next = world.rings[i];
    next.z = ring.z + (i - world.ringIndex) * 430;
    next.x = riverCenter(next.z) + (i % 2 === 0 ? -26 : 30);
    next.y = y + (i % 2 === 0 ? 16 : -8);
    next.heading = riverHeading(next.z);
    next.passed = false;
    next.missed = false;
  }
  for (let i = 0; i < world.ringIndex; i += 1) world.rings[i].passed = true;
}

export function stageShot(name, world) {
  world.reset();
  world.time = 12.34;
  world.toasts.length = 0;
  world.banner = null;

  if (name === 'title') {
    // Dawn demo flight behind the title card, first ring up the bend.
    world.phase = PHASE_TITLE;
    placePlane(world, 1000, 90, { roll: -0.2, speed: 47, throttle: 0.72 });
    world.ringIndex = 0;
    ringAhead(world, 300, 84, -12);
    world.score = 0;
    return;
  }

  if (name === 'storm') {
    // Sortie 6, inside the rain: storm tower ahead, gusts, gold ring.
    world.setupSortie(5);
    world.phase = PHASE_FLY;
    placePlane(world, 17040, 98, { roll: 0.28, pitch: 0.05, speed: 49, throttle: 0.86, offsetX: 30 });
    world.ringIndex = 3;
    world.objective = 'rings';
    ringAhead(world, 255, 92, -18);
    world.score = 7240;
    world.fuel = 57;
    world.hull = 84;
    world.sortieTime = 96;
    world.stormHere = 0.88;
    world.toast('Inside the rain — gentle hands, watch the gusts');
    return;
  }

  if (name === 'cockpit') {
    // Final sortie at blue hour: cockpit view, buoy lane lit ahead.
    world.setupSortie(8);
    world.phase = PHASE_FLY;
    world.cameraMode = 'cockpit';
    world.objective = 'land';
    world.ringIndex = world.rings.length;
    for (const ring of world.rings) ring.passed = true;
    const z = world.lane.z0 - 210;
    placePlane(world, z, 29, { roll: 0.05, pitch: -0.055, speed: 37, throttle: 0.4, vy: -2.1 });
    const midZ = (world.lane.z0 + world.lane.z1) / 2;
    world.plane.heading = Math.atan2(riverCenter(midZ) - world.plane.x, midZ - z);
    world.score = 11850;
    world.fuel = 34;
    world.hull = 91;
    world.sortieTime = 141;
    world.toast('Buoy lane lit — floats down gentle');
    return;
  }

  // Cover: dusk over a straight reach, clinic village ahead on the east
  // bank, gold ring centred in the windscreen, red cross on the wing.
  world.setupSortie(6);
  world.phase = PHASE_FLY;
  const village = world.village;
  placePlane(world, village.z - 640, 80, { roll: -0.19, pitch: 0.04, speed: 54, throttle: 0.8, offsetX: -14 });
  world.ringIndex = 3;
  world.objective = 'rings';
  ringAhead(world, 235, 76, 6);
  world.score = 6920;
  world.fuel = 68;
  world.hull = 94;
  world.sortieTime = 74;
  world.toast('Dusk delivery — insulin for the night clinic');
}

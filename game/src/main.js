// Amazon Medevac — entry point. Wires the flight model, renderer,
// instruments, input and procedural audio into one fixed-step loop.
// ?shot=cover|title|storm|cockpit stages a frozen screenshot scene.
import { STEP } from './config.js';
import { MedevacWorld, PHASE_TITLE } from './world.js';
import { SceneRenderer } from './render.js';
import { drawDebrief, drawHud, drawInstrumentPanel, drawPaused, drawTitle } from './cockpit.js';
import { PilotInput } from './input.js';
import { MedevacAudio } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const ctx = canvas.getContext('2d');

const world = new MedevacWorld();
const renderer = new SceneRenderer();
const input = new PilotInput(canvas);
const audio = new MedevacAudio();
input.onAnyGesture = () => audio.ensureStarted();

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
if (shot) {
  stageShot(shot, world);
  renderer.snapCamera(world);
}

let viewW = window.innerWidth;
let viewH = window.innerHeight;
function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  viewW = window.innerWidth;
  viewH = window.innerHeight;
  canvas.width = Math.round(viewW * dpr);
  canvas.height = Math.round(viewH * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

let paused = false;
let statusTimer = 0;

function drawFrame(dt) {
  const { project } = renderer.draw(ctx, viewW, viewH, world, dt);
  drawInstrumentPanel(ctx, viewW, viewH, world);
  drawHud(ctx, viewW, viewH, world, project);
  if (world.phase === PHASE_TITLE) drawTitle(ctx, viewW, viewH, world);
  if (world.phase === 'docked' || world.phase === 'crashed' || world.phase === 'complete') {
    drawDebrief(ctx, viewW, viewH, world);
  }
  if (paused) drawPaused(ctx, viewW, viewH);
}

if (shot) {
  // Frozen scene: render the staged frame, never advance the model.
  const renderShot = () => drawFrame(0);
  renderShot();
  window.addEventListener('resize', renderShot);
} else {
  let last = performance.now();
  let accumulator = 0;
  const frame = (now) => {
    requestAnimationFrame(frame);
    let frameDt = (now - last) / 1000;
    last = now;
    frameDt = Math.min(frameDt, 0.1);

    const commands = input.pollCommands();
    if (commands.camera) {
      world.cameraMode = world.cameraMode === 'chase' ? 'cockpit' : 'chase';
      renderer.snapCamera(world);
    }
    if (commands.pause) paused = !paused;
    if (commands.mute) {
      const muted = audio.toggleMute();
      world.toast(muted ? 'Sound off' : 'Sound on');
    }
    if (commands.restart) {
      world.reset();
      renderer.snapCamera(world);
      paused = false;
    }

    if (!paused) {
      const controls = input.poll(frameDt);
      if (controls.drop) world.dropCrate();
      accumulator += frameDt;
      let steps = 0;
      while (accumulator >= STEP && steps < 24) {
        world.step(STEP, controls);
        for (const event of world.events) audio.play(event);
        // Confirm/drop are one-shot: only the first step sees them.
        controls.confirm = false;
        controls.drop = false;
        accumulator -= STEP;
        steps += 1;
      }
      if (steps >= 24) accumulator = 0;
      audio.update(world);
    }

    drawFrame(paused ? 0 : frameDt);

    statusTimer -= frameDt;
    if (statusTimer <= 0) {
      statusTimer = 2;
      const inst = world.instruments();
      status.textContent = `Sortie ${world.sortieIndex + 1} of 9. ${world.objectiveText()} `
        + `Altitude ${Math.round(inst.altFt)} feet, speed ${Math.round(inst.speedKt)} knots, `
        + `heading ${Math.round(inst.headingDeg)} degrees. Score ${world.score}.`;
    }
  };
  requestAnimationFrame(frame);
}

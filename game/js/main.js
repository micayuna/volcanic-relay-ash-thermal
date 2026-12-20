// main.js — boot, fixed-timestep loop, render dispatch, actions.
// Boots straight into Sortie 1 chase view over the lagoon (frame 0 is the
// cover shot: plane, cyan ring, volcano, runway, full HUD). 60 FPS target,
// zero network requests, everything drawn from code.
'use strict';
var VR = window.VR;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
let W = 1280, H = 720;
function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  W = innerWidth; H = innerHeight;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
addEventListener('resize', resize); resize();

const g = VR.createGame();
const audio = VR.createAudio();
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
if (shot) VR.applyShot(g, shot);
let stallBuzzT = 0;

function finishIfDebrief() {
  const s = g.s;
  if (s.mode === 'debrief' && !s.score) {
    s.score = VR.scoreRun(s, g.sortie, g.round);
    s.best = VR.saveBest(s.bestKey, s, s.score);
  }
}
const actions = {
  flaps: () => { if (g.s.mode === 'flying') { g.s.flaps = (g.s.flaps + 1) % 3; audio.click(); } },
  gear: () => { if (g.s.mode === 'flying') { g.s.gearDown = !g.s.gearDown; audio.click(); } },
  purge: () => { if (VR.purge(g.s)) audio.purge(); },
  camera: () => { g.s.camera = g.s.camera === 'chase' ? 'cockpit' : 'chase'; audio.click(); },
  pause: () => { if (g.s.mode === 'flying') g.s.paused = !g.s.paused; },
  mute: () => { g.s.muted = !g.s.muted; audio.init(); audio.setMuted(g.s.muted); },
  help: () => { g.showHelp = !g.showHelp; },
  retry: () => { const cam = g.s.camera; g.startSortie(g.sortieIdx, g.roundIdx); g.s.camera = cam; },
  menu: () => { g.s.mode = g.s.mode === 'menu' ? 'flying' : 'menu'; g.showHelp = false; },
  sortie: i => { g.startSortie(i, g.roundIdx); g.s.mode = 'briefing'; },
  confirm: () => {
    if (g.s.mode === 'briefing' || g.s.mode === 'menu') g.startSortie(g.sortieIdx, g.roundIdx);
    else if (g.s.mode === 'debrief') actions.retry();
  },
  click: p => {
    audio.init();
    const r = g.regions.find(r => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h);
    if (!r) return;
    const [kind, arg] = r.action.split(':');
    if (kind === 'brief') { g.startSortie(Number(arg), g.roundIdx); g.s.mode = 'briefing'; }
    else if (kind === 'round') { g.roundIdx = Number(arg); g.round = VR.ROUNDS[g.roundIdx]; }
    else if (kind === 'fly') g.startSortie(g.sortieIdx, g.roundIdx);
    else if (kind === 'retry') actions.retry();
    else if (kind === 'menu') { g.s.mode = 'menu'; }
    else if (kind === 'help') g.showHelp = !g.showHelp;
    audio.click();
  }
};
const input = VR.createInput(canvas, actions);
addEventListener('pointerdown', () => audio.init(), { once: true });
addEventListener('keydown', () => audio.init(), { once: true });

let last = performance.now(), acc = 0, simT = shot ? 12.5 : 0;
let camSmooth = null, fpsEma = 60; // damped chase camera + fps meter (v4)
const STEP = 1 / 120; // fixed timestep accumulator, render-rate independent
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (dt > 0) fpsEma += (1 / dt - fpsEma) * 0.05;
  if (!shot) simT += dt;
  const s = g.s;
  if (s.mode === 'flying' && !s.paused && !shot) {
    acc += dt;
    const events = [];
    while (acc >= STEP) {
      const inp = input.sample(STEP);
      inp.brake = input.keys.has('b');
      s.brake = inp.brake;
      VR.stepFlight(s, inp, STEP, g.world, g.sortie, g.round, events);
      acc -= STEP;
      if (s.mode !== 'flying') break;
    }
    for (const e of events) {
      if (e === 'gate') audio.chime();
      else if (e === 'thud' || e === 'crash' || e === 'landed') audio.thud();
    }
    if (s.stall && simT - stallBuzzT > 0.55) { stallBuzzT = simT; audio.buzzer(); }
    finishIfDebrief();
  }
  audio.update(s);

  // ---- render -------------------------------------------------------------
  g.regions = [];
  const cockpit = s.camera === 'cockpit';
  const camTarget = VR.makeCam(s, cockpit, simT);
  // Exponentially damped camera: heading/pitch/roll/position glide
  // behind the aircraft instead of locking rigidly to it. Snaps only
  // on teleport (sortie start / shot preset), never during flight.
  if (!camSmooth || shot || Math.hypot(camTarget.x - camSmooth.x, camTarget.z - camSmooth.z) > 260) {
    camSmooth = { ...camTarget };
  } else {
    const kp = 1 - Math.exp(-dt * 5.2), ka = 1 - Math.exp(-dt * 3.6);
    camSmooth.x += (camTarget.x - camSmooth.x) * kp;
    camSmooth.y += (camTarget.y - camSmooth.y) * kp;
    camSmooth.z += (camTarget.z - camSmooth.z) * kp;
    camSmooth.heading += VR.angDiff(camTarget.heading, camSmooth.heading) * ka;
    camSmooth.pitch += (camTarget.pitch - camSmooth.pitch) * ka;
    camSmooth.roll += (camTarget.roll - camSmooth.roll) * ka;
    camSmooth.fov += (camTarget.fov - camSmooth.fov) * ka;
    camSmooth.t = simT;
  }
  const cam = camSmooth;
  VR.renderWorld(ctx, W, H, cam, s, g.world, g.sortie);
  const tel = VR.makeTelemetry(s, VR.terrainH(s.x, s.z));
  if (s.mode !== 'menu' && s.mode !== 'briefing') {
    if (cockpit) VR.drawCockpit(ctx, W, H, s, tel, simT);
    else VR.drawChasePlane(ctx, W, H, s, simT);
  }
  if (s.mode === 'flying') {
    VR.drawHUD(ctx, W, H, s, tel, g.sortie, g.round, input, simT);
    VR.drawMinimap(ctx, W - 196, 148, 180, s, g.sortie, g.world);
  }
  if (s.mode === 'menu') VR.drawMenu(g, ctx, W, H);
  else if (s.mode === 'briefing') VR.drawBriefing(g, ctx, W, H);
  else if (s.mode === 'debrief') VR.drawDebrief(g, ctx, W, H);
  if (g.showHelp) VR.drawHelp(g, ctx, W, H);
  if (s.paused && s.mode === 'flying') {
    ctx.fillStyle = 'rgba(8,14,24,0.45)'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = VR.PAL.text; ctx.font = '900 44px system-ui'; ctx.textAlign = 'center';
    ctx.fillText('❚❚ PAUSED', W / 2, H / 2 - 8);
    VR.hudLabel(ctx, 'P resume · R retry sortie · Esc menu', W / 2, H / 2 + 30, 16, VR.PAL.label, 'center');
  }
}
requestAnimationFrame(frame);

// Test/QA hook: lets the capture + logic tests drive the real game.
window.__VR = { VR, g, actions, input, canvas, fps: () => fpsEma };

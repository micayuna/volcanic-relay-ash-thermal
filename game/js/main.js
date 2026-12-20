// main.js — boot, fixed-timestep loop, render dispatch, actions.
// Boots straight into Sortie 1 chase view over the lagoon (frame 0 is the
// cover shot: built 3D bush plane + pilot, cyan ring, volcano, runway,
// slim HUD). scene3d.js renders the world on the WebGL canvas below; this
// file draws HUD/menus on the transparent canvas above and owns input,
// physics timing, quality tiers and the pause/menu/debrief flow.
'use strict';
var VR = window.VR;
const canvas = document.getElementById('game');
const glCanvas = document.getElementById('gl');
const ctx = canvas.getContext('2d');
let W = 1280, H = 720, viewScale = 1;
function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  W = innerWidth; H = innerHeight;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
  glCanvas.style.width = W + 'px'; glCanvas.style.height = H + 'px';
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (window.VR3D && VR3D.ready) VR3D.resize(W, H);
}
addEventListener('resize', resize); resize();

const g = VR.createGame();
const audio = VR.createAudio();
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
// graphics quality: Low/Med/High, saved locally; screenshots force High
g.quality = shot ? 'high' : (localStorage.getItem('vr-quality') || 'med');
function setQuality(q) {
  g.quality = ['low', 'med', 'high'].includes(q) ? q : 'med';
  if (!shot) localStorage.setItem('vr-quality', g.quality);
  if (window.VR3D && VR3D.ready) VR3D.setQuality(g.quality);
}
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
  quality: q => { setQuality(q || ['low', 'med', 'high'][(['low', 'med', 'high'].indexOf(g.quality) + 1) % 3]); audio.click(); },
  retry: () => { const cam = g.s.camera; g.startSortie(g.sortieIdx, g.roundIdx); g.s.camera = cam; },
  menu: () => { g.s.mode = g.s.mode === 'menu' ? 'flying' : 'menu'; g.showHelp = false; },
  sortie: i => { g.startSortie(i, g.roundIdx); g.s.mode = 'briefing'; },
  confirm: () => {
    if (g.s.mode === 'briefing' || g.s.mode === 'menu') g.startSortie(g.sortieIdx, g.roundIdx);
    else if (g.s.mode === 'debrief') actions.retry();
  },
  click: p0 => {
    audio.init();
    const p = { x: p0.x / viewScale, y: p0.y / viewScale };
    const r = g.regions.find(r => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h);
    if (!r) return;
    const [kind, arg] = r.action.split(':');
    if (kind === 'brief') { g.startSortie(Number(arg), g.roundIdx); g.s.mode = 'briefing'; }
    else if (kind === 'round') { g.roundIdx = Number(arg); g.round = VR.ROUNDS[g.roundIdx]; }
    else if (kind === 'fly') g.startSortie(g.sortieIdx, g.roundIdx);
    else if (kind === 'retry') actions.retry();
    else if (kind === 'menu') { g.s.mode = 'menu'; g.s.paused = false; }
    else if (kind === 'help') g.showHelp = !g.showHelp;
    else if (kind === 'quality') { setQuality(arg); return; }
    else if (kind === 'resume') g.s.paused = false;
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
  // 3D world below (scene3d.js); sky-gradient fallback for the first
  // frames before the module loads or if WebGL is unavailable.
  if (window.VR3D && VR3D.ready) {
    ctx.clearRect(0, 0, W, H); // HUD canvas is transparent over the 3D scene
    if (VR3D.quality() !== g.quality) VR3D.setQuality(g.quality);
    VR3D.update(s, cam, g.sortie, simT, Math.max(dt, 1 / 240), input.smooth);
  } else {
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, VR.PAL.sky); sky.addColorStop(0.6, VR.PAL.skyMid);
    sky.addColorStop(1, VR.PAL.haze);
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
  }
  // HUD/menus draw in a virtual >=1150x720 space scaled to fit, so panels
  // and buttons can never overlap in portrait or landscape.
  viewScale = Math.min(1, W / 1150, H / 720);
  const VW = W / viewScale, VH = H / viewScale;
  ctx.save(); ctx.scale(viewScale, viewScale);
  const tel = VR.makeTelemetry(s, VR.terrainH(s.x, s.z));
  if (s.mode === 'flying' && cockpit) VR.drawCockpit(ctx, VW, VH, s, tel, simT);
  if (s.mode === 'flying') {
    VR.drawHUD(ctx, VW, VH, s, tel, g.sortie, g.round, input, simT);
    VR.drawMinimap(ctx, VW - 164, 124, 148, s, g.sortie, g.world);
  }
  if (s.mode === 'menu') VR.drawMenu(g, ctx, VW, VH);
  else if (s.mode === 'briefing') VR.drawBriefing(g, ctx, VW, VH);
  else if (s.mode === 'debrief') VR.drawDebrief(g, ctx, VW, VH);
  if (g.showHelp) VR.drawHelp(g, ctx, VW, VH);
  if (s.paused && s.mode === 'flying') {
    ctx.fillStyle = 'rgba(8,14,24,0.5)'; ctx.fillRect(0, 0, VW, VH);
    const pw = 460, px = VW / 2 - pw / 2, py = VH / 2 - 168;
    VR.glass(ctx, px, py, pw, 336, 20);
    ctx.fillStyle = VR.PAL.text; ctx.font = '900 40px system-ui'; ctx.textAlign = 'center';
    ctx.fillText('❚❚ PAUSED', VW / 2, py + 58);
    VR.uiButton(g, ctx, px + 40, py + 84, 180, 48, '▶ RESUME (P)', 'resume', true);
    VR.uiButton(g, ctx, px + 240, py + 84, 180, 48, '↻ RETRY (R)', 'retry', false);
    VR.uiButton(g, ctx, px + 40, py + 146, 180, 48, 'CONTROLS (H)', 'help', false);
    VR.uiButton(g, ctx, px + 240, py + 146, 180, 48, 'MENU (Esc)', 'menu', false);
    VR.hudLabel(ctx, 'GRAPHICS (V cycles)', px + 40, py + 232, 12, VR.PAL.label);
    ['low', 'med', 'high'].forEach((q, i) => {
      const bx = px + 40 + i * 132, on = g.quality === q;
      ctx.fillStyle = on ? VR.PAL.gate : 'rgba(255,255,255,0.12)';
      ctx.beginPath(); ctx.roundRect(bx, py + 246, 122, 42, 10); ctx.fill();
      VR.hudLabel(ctx, q.toUpperCase(), bx + 61, py + 273, 14, on ? '#062A33' : VR.PAL.text, 'center');
      g.regions.push({ x: bx, y: py + 246, w: 122, h: 42, action: 'quality:' + q });
    });
  }
  ctx.restore();
}
requestAnimationFrame(frame);

// Test/QA hook: lets the capture + logic tests drive the real game.
window.__VR = { VR, g, actions, input, canvas, fps: () => fpsEma };

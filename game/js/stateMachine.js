// stateMachine.js — menu / briefing / flying / approach / debrief / gameover.
// The game boots straight into a flying chase view (screenshot-ready at
// frame 0); Esc opens the menu, sortie cards open a briefing, a landing or
// crash opens the debrief with rank S/A/B/C and instant Retry.
'use strict';
var VR = window.VR;
var P = VR.PAL;
var FONT = 'system-ui,-apple-system,Segoe UI,Roboto,sans-serif';

VR.createGame = () => {
  const g = { sortieIdx: 0, roundIdx: 0, showHelp: false, regions: [] };
  g.world = VR.buildWorld(20261219);
  g.startSortie = (idx, roundIdx) => {
    g.sortieIdx = idx; if (roundIdx != null) g.roundIdx = roundIdx;
    g.sortie = VR.SORTIES[g.sortieIdx];
    g.round = VR.ROUNDS[g.roundIdx];
    g.s = VR.newFlight(g.sortie, g.round);
    g.s.msg = g.sortie.job; g.s.msgT = 6;
    return g.s;
  };
  g.startSortie(0, 0);
  return g;
};

function wrap(ctx, text, x, y, maxW, lh, size, col) {
  ctx.font = `600 ${size}px ${FONT}`; ctx.fillStyle = col || P.text; ctx.textAlign = 'left';
  const words = text.split(' '); let line = '', yy = y;
  for (const w of words) {
    if (ctx.measureText(line + w).width > maxW && line) { ctx.fillText(line, x, yy); yy += lh; line = ''; }
    line += w + ' ';
  }
  if (line) ctx.fillText(line, x, yy);
  return yy + lh;
}
VR.wrapText = wrap;

function button(g, ctx, x, y, w, h, text, action, primary) {
  ctx.fillStyle = primary ? P.gate : 'rgba(255,255,255,0.13)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 11); ctx.fill();
  if (!primary) { ctx.strokeStyle = P.glassBorder; ctx.stroke(); }
  ctx.fillStyle = primary ? '#062A33' : P.text;
  ctx.font = `800 15px ${FONT}`; ctx.textAlign = 'center';
  ctx.fillText(text, x + w / 2, y + h / 2 + 5.5);
  g.regions.push({ x, y, w, h, action });
}
VR.uiButton = button;

VR.drawMenu = (g, ctx, W, H) => {
  ctx.fillStyle = 'rgba(8,14,24,0.45)'; ctx.fillRect(0, 0, W, H);
  const pw = Math.min(880, W - 60), px = (W - pw) / 2, py = 54;
  VR.glass(ctx, px, py, pw, H - 108, 20);
  VR.drawGaruda(ctx, px + 58, py + 52, 1.05);
  ctx.fillStyle = P.text; ctx.font = `900 40px ${FONT}`; ctx.textAlign = 'left';
  ctx.fillText('VOLCANIC RELAY', px + 104, py + 52);
  ctx.fillStyle = P.gateSoft; ctx.font = `800 19px ${FONT}`;
  ctx.fillText('ASH & THERMAL — bush-plane relay over a volcanic island', px + 106, py + 80);
  VR.hudLabel(ctx, 'Thread the cyan rings · ride amber thermals · purge ash · land RWY 33. Pick a sortie:', px + 34, py + 112, 14, P.label);
  VR.SORTIES.forEach((so, i) => {
    const cw = (pw - 92) / 3, cx = px + 34 + i * (cw + 12), cy = py + 130;
    ctx.fillStyle = i === g.sortieIdx ? 'rgba(0,229,255,0.16)' : 'rgba(255,255,255,0.07)';
    ctx.beginPath(); ctx.roundRect(cx, cy, cw, 196, 14); ctx.fill();
    ctx.strokeStyle = i === g.sortieIdx ? P.gate : P.glassBorder; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = P.text; ctx.font = `900 16.5px ${FONT}`;
    wrap(ctx, so.name, cx + 14, cy + 28, cw - 28, 21, 16.5, P.text);
    VR.hudLabel(ctx, so.weather + ` · ${so.gates.length} rings · fuel ${Math.round(so.fuel * 100)}%`, cx + 14, cy + 76, 11.5, P.amber);
    wrap(ctx, so.job, cx + 14, cy + 98, cw - 28, 17, 12.5, '#D7E2EE');
    g.regions.push({ x: cx, y: cy, w: cw, h: 196, action: 'brief:' + i });
  });
  VR.hudLabel(ctx, 'BLIND ROUND (weather scales):', px + 34, py + 356, 12, P.label);
  VR.ROUNDS.forEach((r, i) => {
    const bx = px + 34 + i * 196;
    ctx.fillStyle = i === g.roundIdx ? (i === 3 ? P.amber : P.gate) : 'rgba(255,255,255,0.1)';
    ctx.beginPath(); ctx.roundRect(bx, py + 366, 184, 44, 10); ctx.fill();
    VR.hudLabel(ctx, r.name, bx + 92, py + 385, 12.5, i === g.roundIdx ? '#10202E' : P.text, 'center');
    VR.hudLabel(ctx, r.note, bx + 92, py + 402, 10, i === g.roundIdx ? '#33475E' : P.label, 'center');
    g.regions.push({ x: bx, y: py + 366, w: 184, h: 44, action: 'round:' + i });
  });
  button(g, ctx, px + 34, py + 420, 300, 48, '▶  FLY SORTIE ' + (g.sortieIdx + 1), 'fly', true);
  button(g, ctx, px + 348, py + 420, 240, 48, 'CONTROLS (H)', 'help', false);
  // graphics quality tiers: Low (no composer/shadows) / Med / High (V cycles)
  VR.hudLabel(ctx, 'GRAPHICS', px + 34, py + 500, 12, P.label);
  ['low', 'med', 'high'].forEach((q, i) => {
    const bx = px + 130 + i * 128, on = (g.quality || 'med') === q;
    ctx.fillStyle = on ? P.gate : 'rgba(255,255,255,0.1)';
    ctx.beginPath(); ctx.roundRect(bx, py + 482, 118, 36, 9); ctx.fill();
    VR.hudLabel(ctx, q.toUpperCase() + (q === 'low' ? ' · FAST' : q === 'high' ? ' · ULTRA' : ''),
      bx + 59, py + 505, 12, on ? '#062A33' : P.text, 'center');
    g.regions.push({ x: bx, y: py + 482, w: 118, h: 36, action: 'quality:' + q });
  });
  VR.hudLabel(ctx, 'Keyboard + mouse · offline · best saved', px + 610, py + 450, 12, P.label);
};

VR.drawBriefing = (g, ctx, W, H) => {
  ctx.fillStyle = 'rgba(8,14,24,0.45)'; ctx.fillRect(0, 0, W, H);
  const pw = 640, px = (W - pw) / 2, py = 92;
  VR.glass(ctx, px, py, pw, 470, 20);
  ctx.fillStyle = P.text; ctx.font = `900 27px ${FONT}`; ctx.textAlign = 'left';
  ctx.fillText(g.sortie.name, px + 34, py + 52);
  VR.hudLabel(ctx, `${g.sortie.weather} · ${g.round.name} · wind ${g.sortie.wind.dir}°/${Math.round(g.sortie.wind.kt * g.round.windMul)} kt · par ${VR.fmtTime(g.sortie.parSec)}`,
    px + 34, py + 80, 13.5, P.amber);
  wrap(ctx, g.sortie.job, px + 34, py + 114, pw - 68, 23, 16, '#E4EDF6');
  const lines = [
    `1 · Fly through ${g.sortie.gates.length} cyan rings in order (diamond = next target)`,
    '2 · Amber spirals are thermals — climb free, save fuel',
    '3 · Dark dashed clouds are ash — power fades, purge with X',
    '4 · Then land RWY 33: gear G, flaps F, PAPI 2 white / 2 red, brake B',
    'Stall below the red band: nose drops — lower nose, add power (Shift)'
  ];
  lines.forEach((l, i) => VR.hudLabel(ctx, l, px + 34, py + 196 + i * 30, 14.5, P.text));
  button(g, ctx, px + 34, py + 378, 280, 52, '▶  TAKE OFF (Enter)', 'fly', true);
  button(g, ctx, px + 330, py + 378, 200, 52, '← MENU (Esc)', 'menu', false);
};

VR.drawDebrief = (g, ctx, W, H) => {
  const s = g.s, sc = s.score;
  ctx.fillStyle = 'rgba(8,14,24,0.24)'; ctx.fillRect(0, 0, W, H);
  const pw = 560, px = W - pw - 44, py = 64;
  VR.glass(ctx, px, py, pw, H - 128, 20);
  VR.drawGaruda(ctx, px + 46, py + 46, 0.85);
  ctx.fillStyle = P.text; ctx.font = `900 29px ${FONT}`; ctx.textAlign = 'left';
  ctx.fillText(s.crashed ? 'SORTIE LOST' : 'SORTIE COMPLETE', px + 88, py + 48);
  VR.hudLabel(ctx, `${g.round.name}${sc.final ? ' · FINAL CANDIDATE' : ''} · ${g.sortie.weather}`,
    px + 88, py + 74, 12.5, sc.final ? P.amber : P.gateSoft);
  // rank medallion
  const rankCol = { S: '#F2B705', A: P.safe, B: P.gateSoft, C: P.warning }[sc.rank];
  ctx.fillStyle = rankCol; ctx.beginPath(); ctx.arc(px + pw - 78, py + 66, 44, 0, 7); ctx.fill();
  ctx.fillStyle = '#14100A'; ctx.font = `900 52px ${FONT}`; ctx.textAlign = 'center';
  ctx.fillText(sc.rank, px + pw - 78, py + 84);
  VR.hudLabel(ctx, 'RANK', px + pw - 78, py + 128, 11, P.label, 'center');
  let yy = py + 144;
  for (const r of sc.rows) {
    VR.hudLabel(ctx, r.label, px + 30, yy, 13.5, '#D7E2EE');
    VR.hudValue(ctx, `${r.pts}/${r.max}`, px + pw - 30, yy, 14.5,
      r.pts >= r.max * 0.8 ? P.safe : r.pts >= r.max * 0.45 ? P.amber : P.warning, 'right');
    ctx.fillStyle = 'rgba(255,255,255,0.13)';
    ctx.beginPath(); ctx.roundRect(px + 30, yy + 7, pw - 60, 6, 3); ctx.fill();
    ctx.fillStyle = r.pts >= r.max * 0.8 ? P.safe : P.amber;
    ctx.beginPath(); ctx.roundRect(px + 30, yy + 7, (pw - 60) * (r.max ? r.pts / r.max : 0), 6, 3); ctx.fill();
    yy += 38;
  }
  yy += 4;
  ctx.fillStyle = P.text; ctx.font = `900 25px ${FONT}`; ctx.textAlign = 'left';
  ctx.fillText(`TOTAL ${sc.total} / ${sc.max}`, px + 30, yy + 12);
  if (s.best) VR.hudLabel(ctx, s.best.isNew ? '★ NEW BEST for this sortie + round'
    : `Best ${s.best.total} (rank ${s.best.rank}, ${VR.fmtTime(s.best.time)})`,
    px + 30, yy + 38, 13, P.amber);
  button(g, ctx, px + 30, H - 128, 240, 50, '↻ RETRY SORTIE (R)', 'retry', true);
  button(g, ctx, px + 284, H - 128, 240, 50, 'MENU (Esc)', 'menu', false);
};

VR.drawHelp = (g, ctx, W, H) => {
  ctx.fillStyle = 'rgba(8,14,24,0.55)'; ctx.fillRect(0, 0, W, H);
  const pw = 620, px = (W - pw) / 2, py = 60;
  VR.glass(ctx, px, py, pw, H - 120, 20);
  ctx.fillStyle = P.text; ctx.font = `900 26px ${FONT}`; ctx.textAlign = 'left';
  ctx.fillText('CONTROLS — keyboard + mouse', px + 34, py + 50);
  VR.CONTROL_LINES.forEach(([k, v], i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const x = px + 34 + col * 300, y = py + 92 + row * 40;
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath(); ctx.roundRect(x, y - 22, 132, 30, 8); ctx.fill();
    VR.hudLabel(ctx, k, x + 66, y - 2, 12, P.text, 'center');
    VR.hudLabel(ctx, v, x + 144, y - 2, 12.5, P.label);
  });
  VR.hudLabel(ctx, 'F is flaps only — throttle is Shift / Ctrl·Z / wheel, so nothing conflicts.', px + 34, H - 108, 13, P.amber);
  button(g, ctx, px + 34, H - 92, 220, 44, 'CLOSE (H)', 'help', true);
};

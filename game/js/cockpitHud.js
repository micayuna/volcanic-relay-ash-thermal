// cockpitHud.js — instruments over the 3D scene (scene3d.js draws the
// aircraft, pilot and island; this file draws what the pilot reads).
// Cockpit view: live round gauges, attitude ball, yoke, annunciators over
// the 3D nose/panel. HUD (both views, slim v5 panels): SPEED / ALTITUDE /
// HEADING tapes, stall band, VS, throttle-fuel-ash bars, gear/flaps,
// crosswind, PAPI, warnings — sized to leave the aircraft and ring clear.
'use strict';
var VR = window.VR;
var P = VR.PAL;
var FONT = 'system-ui,-apple-system,Segoe UI,Roboto,sans-serif';
var MONO = 'ui-monospace,SFMono-Regular,Menlo,monospace';

function glass(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r || 12);
  ctx.fillStyle = P.glass; ctx.fill();
  ctx.strokeStyle = P.glassBorder; ctx.lineWidth = 1.4; ctx.stroke();
}
function label(ctx, text, x, y, size, col, align) {
  ctx.fillStyle = col || P.label; ctx.font = `700 ${size || 11}px ${FONT}`;
  ctx.textAlign = align || 'left'; ctx.fillText(text, x, y);
}
function value(ctx, text, x, y, size, col, align) {
  ctx.fillStyle = col || P.text; ctx.font = `800 ${size || 26}px ${MONO}`;
  ctx.textAlign = align || 'left'; ctx.fillText(text, x, y);
}
VR.glass = glass; VR.hudLabel = label; VR.hudValue = value;

// Small original Garuda emblem: stylised gold wings + crest, tail/badge only.
VR.drawGaruda = (ctx, x, y, s) => {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.fillStyle = '#F2B705';
  for (const m of [-1, 1]) { // swept layered wings
    ctx.beginPath();
    ctx.moveTo(0, 2); ctx.quadraticCurveTo(m * 16, -12, m * 30, -16);
    ctx.quadraticCurveTo(m * 18, -4, m * 26, -2);
    ctx.quadraticCurveTo(m * 14, 2, m * 20, 8);
    ctx.quadraticCurveTo(m * 8, 8, 0, 10); ctx.closePath(); ctx.fill();
  }
  ctx.beginPath(); // body + crest
  ctx.moveTo(0, -16); ctx.quadraticCurveTo(6, -6, 4, 8);
  ctx.lineTo(0, 16); ctx.lineTo(-4, 8); ctx.quadraticCurveTo(-6, -6, 0, -16);
  ctx.fill();
  ctx.fillStyle = '#B97E04';
  ctx.beginPath(); ctx.arc(0, -13, 4.4, 0, 7); ctx.fill();
  ctx.restore();
};

// ---- cockpit: panel, six live gauges, yoke, canopy frame ----------------
VR.drawCockpit = (ctx, W, H, s, tel, t) => {
  // glareshield + panel
  const py = H * 0.775;
  ctx.fillStyle = '#141D29';
  ctx.beginPath(); ctx.roundRect(W * 0.205, py - 14, W * 0.59, H - py + 20, 22); ctx.fill();
  ctx.strokeStyle = P.glassBorder; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.fillStyle = '#0D141F'; ctx.fillRect(W * 0.205, py - 14, W * 0.59, 15);
  VR.drawGaruda(ctx, W * 0.762, py + 30, 0.55); // small dash badge
  label(ctx, 'VOLCANIC RELAY', W * 0.762, py + 58, 9, P.label, 'center');

  const gauge = (gx, gy, r, title, draw) => {
    ctx.fillStyle = '#0A0F16'; ctx.beginPath(); ctx.arc(gx, gy, r, 0, 7); ctx.fill();
    ctx.strokeStyle = '#43566B'; ctx.lineWidth = 2.4; ctx.stroke();
    draw(gx, gy, r);
    label(ctx, title, gx, gy + r + 13, 10, P.label, 'center');
  };
  const needle = (gx, gy, r, frac, col) => {
    const a = Math.PI * 0.75 + VR.clamp(frac, 0, 1) * Math.PI * 1.5;
    ctx.strokeStyle = col || '#F8FAFC'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(gx, gy);
    ctx.lineTo(gx + Math.cos(a) * r * 0.8, gy + Math.sin(a) * r * 0.8); ctx.stroke();
    ctx.fillStyle = P.amber; ctx.beginPath(); ctx.arc(gx, gy, 4, 0, 7); ctx.fill();
  };
  const ticks = (gx, gy, r, n, redFrom) => {
    for (let i = 0; i <= n; i++) {
      const a = Math.PI * 0.75 + i / n * Math.PI * 1.5;
      ctx.strokeStyle = redFrom != null && i / n >= redFrom ? P.warning : '#C7D3E0';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(gx + Math.cos(a) * r * 0.86, gy + Math.sin(a) * r * 0.86);
      ctx.lineTo(gx + Math.cos(a) * r * 0.97, gy + Math.sin(a) * r * 0.97); ctx.stroke();
    }
  };
  const gy = py + 56, gr = Math.min(47, W * 0.038);
  const xs = [0.272, 0.372, 0.472, 0.572, 0.672].map(f => W * f);
  gauge(xs[0], gy, gr, 'AIRSPEED kt', (x, y, r) => { // red stall band
    ctx.strokeStyle = P.warning; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(x, y, r * 0.9, Math.PI * 0.75,
      Math.PI * 0.75 + tel.stallSpeedKt / 160 * Math.PI * 1.5); ctx.stroke();
    ticks(x, y, r, 8); needle(x, y, r, tel.airspeedKt / 160);
    value(ctx, Math.round(tel.airspeedKt), x, y + r * 0.62, 17, P.text, 'center');
  });
  gauge(xs[1], gy, gr, 'ATTITUDE', (x, y, r) => {
    ctx.save(); ctx.beginPath(); ctx.arc(x, y, r * 0.94, 0, 7); ctx.clip();
    ctx.translate(x, y); ctx.rotate(VR.rad(-tel.rollDeg));
    const off = tel.pitchDeg * 1.7;
    ctx.fillStyle = '#3E7CB1'; ctx.fillRect(-r, -r + off, r * 2, r);
    ctx.fillStyle = '#7A5A33'; ctx.fillRect(-r, off, r * 2, r);
    ctx.fillStyle = '#FFF'; ctx.fillRect(-r, off - 1.4, r * 2, 2.8);
    ctx.restore();
    ctx.strokeStyle = P.amber; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(x - r * 0.55, y); ctx.lineTo(x - r * 0.16, y);
    ctx.moveTo(x + r * 0.16, y); ctx.lineTo(x + r * 0.55, y); ctx.stroke();
    ctx.fillStyle = P.amber; ctx.beginPath(); ctx.arc(x, y, 3.6, 0, 7); ctx.fill();
  });
  gauge(xs[2], gy, gr, 'ALTITUDE ft', (x, y, r) => {
    ticks(x, y, r, 10); needle(x, y, r, (tel.altitudeFt % 1000) / 1000);
    value(ctx, VR.fmt(tel.altitudeFt, 4), x, y + r * 0.62, 16, P.text, 'center');
  });
  gauge(xs[3], gy, gr, 'HEADING °', (x, y, r) => {
    for (let i = 0; i < 12; i++) {
      const a = VR.rad(i * 30 - tel.headingDeg) - Math.PI / 2;
      ctx.fillStyle = i === 0 ? P.warning : '#C7D3E0';
      ctx.font = `800 11px ${FONT}`; ctx.textAlign = 'center';
      ctx.fillText('NESW'[i / 3] && i % 3 === 0 ? 'NESW'[i / 3] : '·',
        x + Math.cos(a) * r * 0.78, y + Math.sin(a) * r * 0.78 + 4);
    }
    ctx.fillStyle = P.amber;
    ctx.beginPath(); ctx.moveTo(x, y - r * 0.94); ctx.lineTo(x - 6, y - r * 0.72);
    ctx.lineTo(x + 6, y - r * 0.72); ctx.closePath(); ctx.fill();
    value(ctx, VR.fmt(tel.headingDeg), x, y + 6, 19, P.text, 'center');
  });
  gauge(xs[4], gy, gr, 'VERT SPEED', (x, y, r) => {
    ticks(x, y, r, 8); needle(x, y, r, 0.5 + VR.clamp(tel.verticalSpeedFpm, -2000, 2000) / 4000,
      tel.verticalSpeedFpm < -700 ? P.warning : P.safe);
    value(ctx, (tel.verticalSpeedFpm >= 0 ? '+' : '') + Math.round(tel.verticalSpeedFpm / 10) * 10,
      x, y + r * 0.62, 14, P.text, 'center');
  });
  // yoke
  ctx.save(); ctx.translate(W * 0.465, H * 1.005); ctx.rotate(VR.rad(s.roll) * 0.7);
  ctx.strokeStyle = '#2A3A4E'; ctx.lineWidth = 13;
  ctx.beginPath(); ctx.arc(0, 0, 44, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
  ctx.lineWidth = 11; ctx.beginPath(); ctx.moveTo(0, -38); ctx.lineTo(0, 26); ctx.stroke();
  ctx.restore();
  // annunciator strip on the glareshield
  tel.activeWarnings.forEach((w, i) => {
    const wx = W * 0.3 + i * 168;
    ctx.fillStyle = Math.floor(t * 2.4) % 2 ? P.warning : '#8F1D16';
    ctx.beginPath(); ctx.roundRect(wx, py - 46, 158, 26, 7); ctx.fill();
    label(ctx, VR.WARNING_META[w].icon + ' ' + w.replace('_', ' '), wx + 79, py - 28, 13, '#FFF', 'center');
  });
};

// ---- HUD overlay (both cameras) ------------------------------------------
VR.drawHUD = (ctx, W, H, s, tel, sortie, round, input, t) => {
  // top-left: sortie / round / objective
  glass(ctx, 14, 12, 338, 72);
  label(ctx, 'VOLCANIC RELAY: ASH & THERMAL', 27, 34, 12, P.text);
  label(ctx, sortie.name, 27, 52, 11, P.gateSoft);
  const gateTxt = s.phase === 'approach' ? 'LAND RWY 33' : `RING ${Math.min(s.gateIdx + 1, sortie.gates.length)}/${sortie.gates.length}`;
  value(ctx, `${gateTxt}  ${VR.fmtTime(s.time)}`, 27, 75, 17);
  ctx.fillStyle = round.n === 4 ? P.amber : '#2A4A6B';
  ctx.beginPath(); ctx.roundRect(252, 20, 90, 22, 8); ctx.fill();
  label(ctx, round.name, 297, 35, 9.5, round.n === 4 ? '#1A1206' : P.text, 'center');
  if (s.thermalLift > 0.4) label(ctx, `▲ THERMAL +${s.thermalLift.toFixed(1)} m/s`, 210, 60, 11, P.thermal);
  if (s.inAsh) label(ctx, '✦ IN ASH — X PURGE', 210, 77, 11, '#E8B48C');

  // heading tape (top centre): tape clipped to its own lane, digital
  // readout in a separate cell so numbers can never collide (v4 fix)
  const hw = 314, hx = W / 2 - hw / 2, tapeCx = hx + 112;
  glass(ctx, hx, 12, hw, 50);
  label(ctx, 'HEADING', tapeCx, 28, 9.5, P.label, 'center');
  ctx.save(); ctx.beginPath(); ctx.rect(hx + 8, 31, 208, 28); ctx.clip();
  for (let d = -50; d <= 50; d += 10) {
    const hd = VR.norm360(Math.round(tel.headingDeg / 10) * 10 + d);
    const x = tapeCx + (d - (tel.headingDeg % 10)) * 2.35;
    ctx.strokeStyle = P.label; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(x, 57); ctx.lineTo(x, hd % 30 === 0 ? 46 : 51); ctx.stroke();
    if (hd % 30 === 0 && x > hx + 20 && x < hx + 206) {
      const names = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' };
      label(ctx, names[hd] || String(hd / 10), x, 43, 11.5, hd === 0 ? P.warning : P.text, 'center');
    }
  }
  ctx.restore();
  ctx.fillStyle = P.amber;
  ctx.beginPath(); ctx.moveTo(tapeCx, 64); ctx.lineTo(tapeCx - 7, 54); ctx.lineTo(tapeCx + 7, 54); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = P.glassBorder; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(hx + 224, 20); ctx.lineTo(hx + 224, 56); ctx.stroke();
  value(ctx, VR.fmt(tel.headingDeg) + '°', hx + 269, 50, 24, P.text, 'center');

  // speed tape (left) with stall band
  glass(ctx, 14, H * 0.32, 96, 206);
  label(ctx, 'SPEED', 62, H * 0.32 + 22, 10.5, P.label, 'center');
  value(ctx, Math.round(tel.airspeedKt), 62, H * 0.32 + 52, 32, tel.airspeedKt < tel.stallSpeedKt + 6 ? P.warning : P.text, 'center');
  label(ctx, 'knots', 62, H * 0.32 + 69, 10, P.label, 'center');
  const tapeY = v => H * 0.32 + 176 - VR.clamp(v, 0, 160) / 160 * 96;
  ctx.fillStyle = 'rgba(255,59,48,0.75)';
  ctx.fillRect(30, tapeY(tel.stallSpeedKt), 14, tapeY(0) - tapeY(tel.stallSpeedKt));
  ctx.fillStyle = P.safe; ctx.fillRect(30, tapeY(140), 14, tapeY(tel.stallSpeedKt) - tapeY(140));
  ctx.fillStyle = '#FFF';
  ctx.beginPath(); ctx.moveTo(46, tapeY(tel.airspeedKt)); ctx.lineTo(59, tapeY(tel.airspeedKt) - 7);
  ctx.lineTo(59, tapeY(tel.airspeedKt) + 7); ctx.closePath(); ctx.fill();
  label(ctx, `STALL ${tel.stallSpeedKt}`, 62, H * 0.32 + 196, 10, P.warning, 'center');

  // altitude / AGL / VS (right, above minimap space)
  const ax = W - 166;
  glass(ctx, ax, 12, 152, 100);
  label(ctx, 'ALTITUDE', ax + 13, 32, 10.5);
  value(ctx, VR.fmt(tel.altitudeFt, 4), ax + 13, 60, 29);
  label(ctx, 'ft MSL', ax + 108, 60, 10.5);
  label(ctx, `AGL ${VR.fmt(tel.aglFt, 4)} ft`, ax + 13, 82, 12.5, tel.aglFt < 400 ? P.amber : P.text);
  const vs = Math.round(tel.verticalSpeedFpm / 10) * 10;
  label(ctx, `VS ${vs >= 0 ? '▲ +' : '▼ '}${vs} fpm`, ax + 13, 103, 12.5, vs < -700 ? P.warning : P.safe);

  // bottom-left: throttle / fuel / ash bars
  glass(ctx, 14, H - 108, 226, 94);
  const bar = (y, name, frac, col, txt) => {
    label(ctx, name, 27, y + 4, 10.5);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath(); ctx.roundRect(96, y - 8, 92, 12, 6); ctx.fill();
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.roundRect(96, y - 8, 92 * VR.clamp(frac, 0, 1), 12, 6); ctx.fill();
    value(ctx, txt, 196, y + 4, 12.5, P.text, 'left');
  };
  bar(H - 82, 'THROTTLE', tel.throttle, P.amber, Math.round(tel.throttle * 100) + '%');
  bar(H - 56, 'FUEL', tel.fuel, tel.fuel < 0.18 ? P.warning : P.safe, Math.round(tel.fuel * 100) + '%');
  bar(H - 30, 'ASH LOAD', tel.ashLoad, tel.ashLoad > 0.55 ? P.warning : '#B09A8C', Math.round(tel.ashLoad * 100) + '%');

  // bottom-right: gear/flaps/wind/PAPI
  const bx = W - 240;
  glass(ctx, bx, H - 108, 226, 94);
  const chip = (x, y, w, text, on, col) => {
    ctx.fillStyle = on ? (col || P.safe) : 'rgba(255,255,255,0.13)';
    ctx.beginPath(); ctx.roundRect(x, y, w, 27, 8); ctx.fill();
    label(ctx, text, x + w / 2, y + 18, 12, on ? '#0B1410' : P.label, 'center');
  };
  chip(bx + 12, H - 96, 98, tel.gearDown ? '◆ GEAR DN' : '◇ GEAR UP', tel.gearDown,
    s.phase === 'approach' && !tel.gearDown ? P.warning : P.safe);
  chip(bx + 118, H - 96, 96, `FLAPS ${'▁▅█'[tel.flapsStage]} ${tel.flapsStage}/2`, tel.flapsStage > 0, P.gateSoft);
  const xwind = Math.round(Math.abs(Math.sin(VR.rad(tel.windDirDeg - tel.headingDeg))) * tel.windSpeedKt);
  label(ctx, `WIND ${VR.fmt(tel.windDirDeg)}°/${tel.windSpeedKt}kt · XW ${xwind}kt ${Math.sin(VR.rad(tel.windDirDeg - tel.headingDeg)) > 0 ? '←R' : 'L→'}`,
    bx + 12, H - 54, 12, xwind > 12 ? P.amber : P.text);
  label(ctx, 'PAPI', bx + 12, H - 28, 10.5);
  if (tel.papiLights) tel.papiLights.forEach((l, i) => {
    ctx.fillStyle = '#0A0F16'; ctx.fillRect(bx + 52 + i * 32, H - 44, 26, 22);
    ctx.fillStyle = l === 'W' ? '#FFFFFF' : P.warning;
    ctx.beginPath(); ctx.arc(bx + 65 + i * 32, H - 33, 8, 0, 7); ctx.fill();
  });
  else label(ctx, '— on approach —', bx + 52, H - 28, 11, P.label);

  // warnings (shape icon + words, flashing)
  tel.activeWarnings.slice(0, 2).forEach((w, i) => {
    if (Math.floor(t * 2.6) % 2 && w === 'STALL') return;
    const ww = 360, wx = W / 2 - ww / 2, wy = 116 + i * 40;
    ctx.fillStyle = 'rgba(160,25,18,0.92)';
    ctx.beginPath(); ctx.roundRect(wx, wy, ww, 34, 10); ctx.fill();
    ctx.strokeStyle = '#FF8A80'; ctx.lineWidth = 1.6; ctx.stroke();
    label(ctx, VR.WARNING_META[w].icon + '  ' + VR.WARNING_META[w].text, W / 2, wy + 22, 14.5, '#FFF', 'center');
  });
  if (s.msgT > 0 && s.msg) { // objective pill under the heading tape:
    // never over gauges, runway or ring (v4 fix for banner-over-gauge)
    ctx.font = `800 15.5px ${FONT}`;
    const mw = ctx.measureText(s.msg).width + 40;
    ctx.fillStyle = 'rgba(10,26,38,0.88)';
    ctx.beginPath(); ctx.roundRect(W / 2 - mw / 2, 70, mw, 32, 16); ctx.fill();
    ctx.strokeStyle = P.gate; ctx.lineWidth = 1.6; ctx.stroke();
    label(ctx, s.msg, W / 2, 91, 15, '#DFFBFF', 'center');
  }
  // input-device chips + camera/pause state
  if (s.camera !== 'cockpit') ['KEYS', 'MOUSE', 'WHEEL'].forEach((d, i) => {
    const lit = input && input.deviceLit(d);
    ctx.fillStyle = lit ? P.gate : 'rgba(13,19,28,0.6)';
    ctx.beginPath(); ctx.roundRect(W / 2 - 132 + i * 90, H - 38, 82, 26, 8); ctx.fill();
    label(ctx, (d === 'KEYS' ? '⌨ ' : d === 'MOUSE' ? '🖱 ' : '⇅ ') + d,
      W / 2 - 91 + i * 90, H - 20, 11.5, lit ? '#062A33' : P.label, 'center');
  });
  if (s.camera !== 'cockpit') // in cockpit this lane is the gauge labels
    label(ctx, `CHASE CAM · C${s.paused ? ' · ❚❚ PAUSED (P)' : ''}${s.muted ? ' · MUTED (M)' : ''} · H HELP`,
      W / 2, H - 52, 11, P.label, 'center');
};

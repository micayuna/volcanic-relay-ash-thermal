// cockpitHud.js — the aircraft, the cockpit and every instrument.
// Chase view: a big detailed bush plane (pilot in the canopy, orange cheat
// line, gear, flaps, nav lights, small gold Garuda emblem on the tail only).
// Cockpit view: live round gauges, attitude ball, yoke, annunciators.
// HUD (both views): SPEED / ALTITUDE / HEADING tapes, stall band, VS,
// throttle-fuel-ash bars, gear/flaps, crosswind, PAPI, warnings, minimap.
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

// ---- chase-view bush plane (rear three-quarter, pilot visible) ----------
VR.drawChasePlane = (ctx, W, H, s, t) => {
  const buffet = s.buffet ? Math.sin(t * 46) * 3.2 : 0;
  const cx = W * (s.mode === 'debrief' ? 0.27 : s.phase === 'approach' ? 0.335 : 0.375), cy = H * 0.615 + buffet - s.pitch * 1.1;
  const u = Math.min(W, H) / 100 * 1.34; // unit — plane is the hero subject
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(VR.rad(s.roll) * 0.82);
  // contact shadow hint far below is skipped in chase; prop blur first
  ctx.save(); ctx.translate(27.6 * u, -5.2 * u); ctx.rotate(0.32);
  ctx.fillStyle = 'rgba(220,235,248,0.20)';
  ctx.beginPath(); ctx.ellipse(0, 0, 2.6 * u, 12.6 * u, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(240,246,252,0.75)'; ctx.lineWidth = 0.5 * u;
  ctx.beginPath(); ctx.ellipse(0, 0, 2.6 * u, 12.6 * u, 0, 0, 7); ctx.stroke();
  ctx.strokeStyle = 'rgba(30,45,66,0.85)'; ctx.lineWidth = 1.15 * u; ctx.lineCap = 'round';
  const pa = t * 31 % 6.283;
  for (const a of [pa, pa + 3.1416]) { ctx.beginPath(); ctx.moveTo(0, 0);
    ctx.lineTo(Math.sin(a) * 1.9 * u, -Math.cos(a) * 11.8 * u); ctx.stroke(); }
  ctx.restore();
  const body = ctx.createLinearGradient(0, -14 * u, 0, 8 * u);
  body.addColorStop(0, '#FFFFFF'); body.addColorStop(0.55, '#E8EEF4'); body.addColorStop(1, '#9FB2C4');
  // far (right) wing behind fuselage
  ctx.fillStyle = '#DCE6EF';
  ctx.beginPath();
  ctx.moveTo(2 * u, -9 * u); ctx.lineTo(38 * u, -3.2 * u); ctx.lineTo(39.5 * u, 0.2 * u);
  ctx.lineTo(4 * u, -3.4 * u); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#1E3A5F';
  ctx.beginPath(); ctx.moveTo(34.6 * u, -3.9 * u); ctx.lineTo(38 * u, -3.2 * u);
  ctx.lineTo(39.5 * u, 0.2 * u); ctx.lineTo(36.2 * u, -0.4 * u); ctx.closePath(); ctx.fill();
  // fuselage
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-27 * u, 1.5 * u);
  ctx.quadraticCurveTo(-16 * u, -5 * u, -4 * u, -7.6 * u);
  ctx.quadraticCurveTo(10 * u, -9.6 * u, 20 * u, -8.6 * u);
  ctx.quadraticCurveTo(27 * u, -7.6 * u, 27.5 * u, -3.6 * u);
  ctx.quadraticCurveTo(24 * u, 1.6 * u, 12 * u, 3.4 * u);
  ctx.quadraticCurveTo(-8 * u, 5.6 * u, -22 * u, 4.6 * u);
  ctx.quadraticCurveTo(-27 * u, 4 * u, -27 * u, 1.5 * u);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(16,34,56,0.85)'; ctx.lineWidth = 0.42 * u; ctx.stroke();
  // orange cheat line + navy belly
  ctx.fillStyle = P.orange;
  ctx.beginPath();
  ctx.moveTo(-26 * u, 2.6 * u); ctx.quadraticCurveTo(0, -0.6 * u, 26.8 * u, -4.6 * u);
  ctx.lineTo(26.4 * u, -2.2 * u); ctx.quadraticCurveTo(0, 2.2 * u, -25 * u, 4.4 * u);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#1E3A5F';
  ctx.beginPath();
  ctx.moveTo(-25 * u, 4.4 * u); ctx.quadraticCurveTo(0, 2.2 * u, 26.4 * u, -2.2 * u);
  ctx.quadraticCurveTo(20 * u, 2.6 * u, 8 * u, 4.4 * u);
  ctx.quadraticCurveTo(-12 * u, 6 * u, -22 * u, 5 * u); ctx.closePath(); ctx.fill();
  // cabin windows + pilot (head, headset, shoulders) in the canopy
  ctx.fillStyle = '#17324E';
  ctx.beginPath();
  ctx.moveTo(-3 * u, -7.4 * u); ctx.quadraticCurveTo(3 * u, -10.6 * u, 10 * u, -9.8 * u);
  ctx.quadraticCurveTo(14 * u, -9.2 * u, 14.6 * u, -6.4 * u);
  ctx.lineTo(2 * u, -4.6 * u); ctx.quadraticCurveTo(-2.4 * u, -5.2 * u, -3 * u, -7.4 * u);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#2E6B8A'; // pilot jacket/shoulders
  ctx.beginPath(); ctx.ellipse(6.4 * u, -5.1 * u, 3.1 * u, 2.3 * u, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#E8B48C'; // head
  ctx.beginPath(); ctx.arc(6.6 * u, -8.0 * u, 2.15 * u, 0, 7); ctx.fill();
  ctx.fillStyle = '#243447'; // headset + cap
  ctx.beginPath(); ctx.arc(6.6 * u, -8.55 * u, 2.22 * u, Math.PI * 1.02, Math.PI * 1.98); ctx.fill();
  ctx.fillRect(4.9 * u, -8.7 * u, 0.85 * u, 1.7 * u);
  ctx.strokeStyle = '#243447'; ctx.lineWidth = 0.32 * u;
  ctx.beginPath(); ctx.moveTo(5.3 * u, -7.1 * u); ctx.quadraticCurveTo(7 * u, -6.5 * u, 8.2 * u, -7 * u); ctx.stroke();
  ctx.fillStyle = 'rgba(190,230,250,0.5)'; // canopy glint
  ctx.beginPath(); ctx.moveTo(9 * u, -9.8 * u); ctx.lineTo(13.8 * u, -8.8 * u);
  ctx.lineTo(11 * u, -5.6 * u); ctx.lineTo(7.6 * u, -6.2 * u); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#17324E'; // rear windows
  for (const wx of [-8.5, -13.5]) {
    ctx.beginPath(); ctx.roundRect(wx * u, -6.4 * u, 3.6 * u, 2.7 * u, 0.9 * u); ctx.fill();
  }
  // near (left) main wing over the fuselage, with flap deflection
  const flapDrop = s.flaps * 1.15 * u;
  const wingG = ctx.createLinearGradient(0, -14 * u, 0, -2 * u);
  wingG.addColorStop(0, '#FFFFFF'); wingG.addColorStop(0.6, '#E6EEF5'); wingG.addColorStop(1, '#A9BCD0');
  ctx.fillStyle = wingG;
  ctx.beginPath();
  ctx.moveTo(3 * u, -8.8 * u); ctx.lineTo(-36 * u, -13.5 * u); ctx.lineTo(-37.5 * u, -9.6 * u);
  ctx.lineTo(-6 * u, -3.2 * u); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(16,34,56,0.8)'; ctx.lineWidth = 0.4 * u; ctx.stroke();
  ctx.strokeStyle = 'rgba(90,115,140,0.55)'; ctx.lineWidth = 0.2 * u;
  for (const wx of [-30, -22, -14]) { ctx.beginPath();
    ctx.moveTo(wx * u, (-12.2 + (wx + 36) * 0.14) * u);
    ctx.lineTo((wx + 2.5) * u, (-7.6 + (wx + 36) * 0.14) * u); ctx.stroke(); }
  ctx.fillStyle = '#C9D6E2'; // flap surface
  ctx.beginPath();
  ctx.moveTo(-24 * u, -6.2 * u); ctx.lineTo(-6 * u, -3.2 * u);
  ctx.lineTo(-6 * u, -3.2 * u + flapDrop); ctx.lineTo(-24 * u, -6.2 * u + flapDrop);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#D93A2B'; // wingtip + red nav light
  ctx.beginPath(); ctx.moveTo(-36 * u, -13.5 * u); ctx.lineTo(-32.6 * u, -13 * u);
  ctx.lineTo(-33.6 * u, -9.9 * u); ctx.lineTo(-37.5 * u, -9.6 * u); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#FF3B30'; ctx.shadowColor = '#FF3B30'; ctx.shadowBlur = 14;
  ctx.beginPath(); ctx.arc(-37 * u, -11.6 * u, 0.62 * u, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
  ctx.fillStyle = '#2ECC71'; ctx.shadowColor = '#2ECC71'; ctx.shadowBlur = 12;
  ctx.beginPath(); ctx.arc(39 * u, -1.4 * u, 0.58 * u, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
  // wing strut
  ctx.strokeStyle = '#5B7186'; ctx.lineWidth = 0.5 * u;
  ctx.beginPath(); ctx.moveTo(-15 * u, -6.4 * u); ctx.lineTo(-2 * u, 3.6 * u); ctx.stroke();
  // tail: navy fin, orange flash, SMALL gold Garuda emblem, stabiliser
  ctx.fillStyle = '#1E3A5F';
  ctx.beginPath();
  ctx.moveTo(-27 * u, 3 * u); ctx.quadraticCurveTo(-27.5 * u, -9 * u, -23.5 * u, -15.5 * u);
  ctx.quadraticCurveTo(-19.5 * u, -16.4 * u, -17.8 * u, -13 * u);
  ctx.quadraticCurveTo(-16.5 * u, -6 * u, -15 * u, 0.5 * u);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = P.orange;
  ctx.beginPath();
  ctx.moveTo(-26.6 * u, 0.5 * u); ctx.quadraticCurveTo(-22 * u, -7 * u, -19 * u, -12.6 * u);
  ctx.lineTo(-17.6 * u, -11 * u); ctx.quadraticCurveTo(-20.4 * u, -4 * u, -23 * u, 1.6 * u);
  ctx.closePath(); ctx.fill();
  VR.drawGaruda(ctx, -22.2 * u, -8.6 * u, u * 0.085); // emblem: tail only, small
  ctx.fillStyle = '#E8EEF4';
  ctx.beginPath();
  ctx.moveTo(-20 * u, 2.4 * u); ctx.lineTo(-34 * u, 5.6 * u); ctx.lineTo(-34.6 * u, 8.4 * u);
  ctx.lineTo(-19 * u, 5.4 * u); ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-18 * u, 4.6 * u); ctx.lineTo(-8 * u, 9.8 * u); ctx.lineTo(-6.4 * u, 7.6 * u);
  ctx.lineTo(-16 * u, 3 * u); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#F4F6F8'; ctx.font = `800 ${2.5 * u}px ${MONO}`; ctx.textAlign = 'left';
  ctx.fillText('VR-19', -13.5 * u, 3.4 * u);
  // engine cowl, spinner, intake, cabin door — nose reads as a plane nose
  ctx.fillStyle = '#1E3A5F';
  ctx.beginPath(); ctx.ellipse(26.2 * u, -5.2 * u, 2.5 * u, 3.5 * u, 0.25, 0, 7); ctx.fill();
  ctx.fillStyle = '#F4F6F8';
  ctx.beginPath(); ctx.ellipse(28 * u, -5.2 * u, 1.35 * u, 1.7 * u, 0.25, 0, 7); ctx.fill();
  ctx.fillStyle = '#0E1B2C';
  ctx.beginPath(); ctx.ellipse(24.6 * u, -2.6 * u, 1.7 * u, 1.05 * u, 0.3, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(16,34,56,0.65)'; ctx.lineWidth = 0.3 * u;
  ctx.beginPath(); ctx.roundRect(0.5 * u, -5.6 * u, 8.6 * u, 8.2 * u, 1.1 * u); ctx.stroke();
  ctx.beginPath(); ctx.arc(8.2 * u, -0.6 * u, 0.42 * u, 0, 7); ctx.stroke();
  // landing gear (legs + tundra tyres) or tucked belly
  if (s.gearDown) {
    ctx.strokeStyle = '#3C4C5E'; ctx.lineWidth = 0.85 * u;
    ctx.beginPath(); ctx.moveTo(6 * u, 3.6 * u); ctx.lineTo(3.4 * u, 10.6 * u); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(15 * u, 2.6 * u); ctx.lineTo(16.5 * u, 9.4 * u); ctx.stroke();
    for (const [wx, wy, wr] of [[3.2, 12, 2.5], [16.8, 10.8, 2.1]]) {
      ctx.fillStyle = '#161C24'; ctx.beginPath(); ctx.arc(wx * u, wy * u, wr * u, 0, 7); ctx.fill();
      ctx.fillStyle = '#8FA4B8'; ctx.beginPath(); ctx.arc(wx * u, wy * u, wr * 0.42 * u, 0, 7); ctx.fill();
    }
    ctx.fillStyle = '#FFE9A8'; ctx.shadowColor = '#FFE9A8'; ctx.shadowBlur = 16;
    ctx.beginPath(); ctx.arc(20 * u, 0.5 * u, 0.8 * u, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
  }
  if (s.purgeT > 0) { // ash purge exhaust puff
    ctx.fillStyle = 'rgba(122,106,99,0.55)';
    for (let i = 0; i < 7; i++) {
      ctx.beginPath();
      ctx.arc((24 + i * 2.6) * u, (2 + Math.sin(t * 9 + i) * 1.4) * u, (1.6 + i * 0.55) * u, 0, 7);
      ctx.fill();
    }
  }
  ctx.restore();
};

// ---- cockpit: panel, six live gauges, yoke, canopy frame ----------------
VR.drawCockpit = (ctx, W, H, s, tel, t) => {
  const u = Math.min(W, H) / 100;
  // nose + prop arc
  ctx.fillStyle = '#E8EEF4';
  ctx.beginPath();
  ctx.moveTo(W * 0.36, H); ctx.quadraticCurveTo(W * 0.47, H * 0.7, W * 0.5, H * 0.68);
  ctx.quadraticCurveTo(W * 0.53, H * 0.7, W * 0.64, H); ctx.closePath(); ctx.fill();
  ctx.fillStyle = P.orange;
  ctx.beginPath(); ctx.moveTo(W * 0.455, H); ctx.quadraticCurveTo(W * 0.49, H * 0.74, W * 0.5, H * 0.7);
  ctx.quadraticCurveTo(W * 0.515, H * 0.74, W * 0.545, H); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(240,246,252,0.4)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(W / 2, H * 0.66, W * 0.115, H * 0.21, 0, 0, 7); ctx.stroke();
  // canopy pillars
  ctx.strokeStyle = '#22344A'; ctx.lineWidth = 15;
  ctx.beginPath(); ctx.moveTo(6, H); ctx.quadraticCurveTo(W * 0.1, H * 0.42, W * 0.2, 0); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(W - 6, H); ctx.quadraticCurveTo(W * 0.9, H * 0.42, W * 0.8, 0); ctx.stroke();
  ctx.lineWidth = 11;
  ctx.beginPath(); ctx.moveTo(W * 0.2, 4); ctx.quadraticCurveTo(W / 2, -H * 0.05, W * 0.8, 4); ctx.stroke();
  // glareshield + panel
  const py = H * 0.755;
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
    label(ctx, title, gx, gy + r + 15, 10, P.label, 'center');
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
  ctx.save(); ctx.translate(W * 0.465, H * 0.985); ctx.rotate(VR.rad(s.roll) * 0.7);
  ctx.strokeStyle = '#2A3A4E'; ctx.lineWidth = 13;
  ctx.beginPath(); ctx.arc(0, 0, 54, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
  ctx.lineWidth = 11; ctx.beginPath(); ctx.moveTo(0, -46); ctx.lineTo(0, 26); ctx.stroke();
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
  glass(ctx, 16, 14, 404, 86);
  label(ctx, 'VOLCANIC RELAY: ASH & THERMAL', 30, 38, 14, P.text);
  label(ctx, sortie.name, 30, 58, 11.5, P.gateSoft);
  const gateTxt = s.phase === 'approach' ? 'LAND RWY 33' : `RING ${Math.min(s.gateIdx + 1, sortie.gates.length)}/${sortie.gates.length}`;
  value(ctx, `${gateTxt}  ${VR.fmtTime(s.time)}`, 30, 86, 19);
  ctx.fillStyle = round.n === 4 ? P.amber : '#2A4A6B';
  ctx.beginPath(); ctx.roundRect(300, 24, 106, 24, 8); ctx.fill();
  label(ctx, round.name, 353, 40, 10.5, round.n === 4 ? '#1A1206' : P.text, 'center');
  if (s.thermalLift > 0.4) label(ctx, `▲ THERMAL +${s.thermalLift.toFixed(1)} m/s`, 300, 66, 11.5, P.thermal);
  if (s.inAsh) label(ctx, '✦ IN ASH — X PURGE', 300, 84, 11.5, '#E8B48C');

  // heading tape (top centre)
  const hw = 380, hx = W / 2 - hw / 2;
  glass(ctx, hx, 14, hw, 56);
  label(ctx, 'HEADING', W / 2, 32, 10.5, P.label, 'center');
  ctx.save(); ctx.beginPath(); ctx.rect(hx + 8, 36, hw - 16, 30); ctx.clip();
  for (let d = -60; d <= 60; d += 10) {
    const hd = VR.norm360(Math.round(tel.headingDeg / 10) * 10 + d);
    const x = W / 2 + (d - (tel.headingDeg % 10)) * 3.1;
    ctx.strokeStyle = P.label; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(x, 58); ctx.lineTo(x, hd % 30 === 0 ? 44 : 51); ctx.stroke();
    if (hd % 30 === 0) {
      const names = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' };
      label(ctx, names[hd] || String(hd / 10), x, 42, 12, hd === 0 ? P.warning : P.text, 'center');
    }
  }
  ctx.restore();
  ctx.fillStyle = P.amber;
  ctx.beginPath(); ctx.moveTo(W / 2, 70); ctx.lineTo(W / 2 - 7, 58); ctx.lineTo(W / 2 + 7, 58); ctx.closePath(); ctx.fill();
  value(ctx, VR.fmt(tel.headingDeg) + '°', W / 2 + hw / 2 - 14, 58, 21, P.text, 'right');

  // speed tape (left) with stall band
  glass(ctx, 16, H * 0.3, 118, 252);
  label(ctx, 'SPEED', 75, H * 0.3 + 24, 11, P.label, 'center');
  value(ctx, Math.round(tel.airspeedKt), 75, H * 0.3 + 56, 34, tel.airspeedKt < tel.stallSpeedKt + 6 ? P.warning : P.text, 'center');
  label(ctx, 'knots', 75, H * 0.3 + 74, 10.5, P.label, 'center');
  const tapeY = v => H * 0.3 + 216 - VR.clamp(v, 0, 160) / 160 * 122;
  ctx.fillStyle = 'rgba(255,59,48,0.75)';
  ctx.fillRect(34, tapeY(tel.stallSpeedKt), 16, tapeY(0) - tapeY(tel.stallSpeedKt));
  ctx.fillStyle = P.safe; ctx.fillRect(34, tapeY(140), 16, tapeY(tel.stallSpeedKt) - tapeY(140));
  ctx.fillStyle = '#FFF';
  ctx.beginPath(); ctx.moveTo(52, tapeY(tel.airspeedKt)); ctx.lineTo(66, tapeY(tel.airspeedKt) - 7);
  ctx.lineTo(66, tapeY(tel.airspeedKt) + 7); ctx.closePath(); ctx.fill();
  label(ctx, `STALL ${tel.stallSpeedKt}`, 75, H * 0.3 + 240, 10.5, P.warning, 'center');

  // altitude / AGL / VS (right, above minimap space)
  const ax = W - 196;
  glass(ctx, ax, 14, 180, 118);
  label(ctx, 'ALTITUDE', ax + 14, 36, 11);
  value(ctx, VR.fmt(tel.altitudeFt, 4), ax + 14, 68, 32);
  label(ctx, 'ft MSL', ax + 122, 68, 11);
  label(ctx, `AGL ${VR.fmt(tel.aglFt, 4)} ft`, ax + 14, 92, 13, tel.aglFt < 400 ? P.amber : P.text);
  const vs = Math.round(tel.verticalSpeedFpm / 10) * 10;
  label(ctx, `VS ${vs >= 0 ? '▲ +' : '▼ '}${vs} fpm`, ax + 14, 114, 13, vs < -700 ? P.warning : P.safe);

  // bottom-left: throttle / fuel / ash bars
  glass(ctx, 16, H - 128, 252, 112);
  const bar = (y, name, frac, col, txt) => {
    label(ctx, name, 30, y + 4, 11);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath(); ctx.roundRect(104, y - 8, 104, 13, 6); ctx.fill();
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.roundRect(104, y - 8, 104 * VR.clamp(frac, 0, 1), 13, 6); ctx.fill();
    value(ctx, txt, 216, y + 4, 13, P.text, 'left');
  };
  bar(H - 96, 'THROTTLE', tel.throttle, P.amber, Math.round(tel.throttle * 100) + '%');
  bar(H - 66, 'FUEL', tel.fuel, tel.fuel < 0.18 ? P.warning : P.safe, Math.round(tel.fuel * 100) + '%');
  bar(H - 36, 'ASH LOAD', tel.ashLoad, tel.ashLoad > 0.55 ? P.warning : '#B09A8C', Math.round(tel.ashLoad * 100) + '%');

  // bottom-right: gear/flaps/wind/PAPI
  const bx = W - 268;
  glass(ctx, bx, H - 128, 252, 112);
  const chip = (x, y, w, text, on, col) => {
    ctx.fillStyle = on ? (col || P.safe) : 'rgba(255,255,255,0.13)';
    ctx.beginPath(); ctx.roundRect(x, y, w, 27, 8); ctx.fill();
    label(ctx, text, x + w / 2, y + 18, 12, on ? '#0B1410' : P.label, 'center');
  };
  chip(bx + 14, H - 114, 106, tel.gearDown ? '◆ GEAR DN' : '◇ GEAR UP', tel.gearDown,
    s.phase === 'approach' && !tel.gearDown ? P.warning : P.safe);
  chip(bx + 130, H - 114, 108, `FLAPS ${'▁▅█'[tel.flapsStage]} ${tel.flapsStage}/2`, tel.flapsStage > 0, P.gateSoft);
  const xwind = Math.round(Math.abs(Math.sin(VR.rad(tel.windDirDeg - tel.headingDeg))) * tel.windSpeedKt);
  label(ctx, `WIND ${VR.fmt(tel.windDirDeg)}°/${tel.windSpeedKt}kt · XW ${xwind}kt ${Math.sin(VR.rad(tel.windDirDeg - tel.headingDeg)) > 0 ? '←R' : 'L→'}`,
    bx + 14, H - 62, 12.5, xwind > 12 ? P.amber : P.text);
  label(ctx, 'PAPI', bx + 14, H - 34, 11);
  if (tel.papiLights) tel.papiLights.forEach((l, i) => {
    ctx.fillStyle = '#0A0F16'; ctx.fillRect(bx + 58 + i * 34, H - 50, 28, 24);
    ctx.fillStyle = l === 'W' ? '#FFFFFF' : P.warning;
    ctx.beginPath(); ctx.arc(bx + 72 + i * 34, H - 38, 8.5, 0, 7); ctx.fill();
  });
  else label(ctx, '— on approach —', bx + 58, H - 34, 11.5, P.label);

  // warnings (shape icon + words, flashing)
  tel.activeWarnings.slice(0, 2).forEach((w, i) => {
    if (Math.floor(t * 2.6) % 2 && w === 'STALL') return;
    const ww = 360, wx = W / 2 - ww / 2, wy = 84 + i * 40;
    ctx.fillStyle = 'rgba(160,25,18,0.92)';
    ctx.beginPath(); ctx.roundRect(wx, wy, ww, 34, 10); ctx.fill();
    ctx.strokeStyle = '#FF8A80'; ctx.lineWidth = 1.6; ctx.stroke();
    label(ctx, VR.WARNING_META[w].icon + '  ' + VR.WARNING_META[w].text, W / 2, wy + 22, 14.5, '#FFF', 'center');
  });
  if (s.msgT > 0 && s.msg) {
    ctx.font = `800 17px ${FONT}`;
    const mw = ctx.measureText(s.msg).width + 44;
    glass(ctx, W / 2 - mw / 2, H - 222, mw, 40, 12);
    label(ctx, s.msg, W / 2, H - 196, 17, P.text, 'center');
  }
  // input-device chips + camera/pause state
  ['KEYS', 'MOUSE', 'WHEEL'].forEach((d, i) => {
    const lit = input && input.deviceLit(d);
    ctx.fillStyle = lit ? P.gate : 'rgba(13,19,28,0.6)';
    ctx.beginPath(); ctx.roundRect(W / 2 - 132 + i * 90, H - 42, 82, 26, 8); ctx.fill();
    label(ctx, (d === 'KEYS' ? '⌨ ' : d === 'MOUSE' ? '🖱 ' : '⇅ ') + d,
      W / 2 - 91 + i * 90, H - 24, 11.5, lit ? '#062A33' : P.label, 'center');
  });
  label(ctx, `${s.camera.toUpperCase()} CAM · C${s.paused ? ' · ❚❚ PAUSED (P)' : ''}${s.muted ? ' · MUTED (M)' : ''} · H HELP`,
    W / 2, H - 52, 11, P.label, 'center');
};

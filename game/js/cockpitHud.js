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

// ---- chase-view plane: correct high-wing bush plane, rear-left 3/4 ----
// Anatomy first (BOS): straight wing ON TOP of the cabin roof, V-struts
// down to the lower fuselage, cabin windows under the wing, vertical fin +
// horizontal stabiliser at the tail, taildragger gear. Composition is our
// own diagonal (tail foreground lower-left, nose toward the ring) — not
// the top-down example; that only set the clarity standard. Yellow/teal.
VR.drawChasePlane = (ctx, W, H, s, t) => {
  const buffet = s.buffet ? Math.sin(t * 46) * 3.2 : 0;
  const bob = s.mode === 'debrief' ? 0 : Math.sin(t * 1.65) * 2.4; // gentle ride
  const cx = W * (s.mode === 'debrief' ? 0.315 : 0.405);
  const cy = H * (s.mode === 'debrief' ? 0.55 : 0.575) + buffet + bob - s.pitch * 1.1;
  const u = Math.min(W, H) / (s.mode === 'debrief' ? 108 : 122);
  const YEL = '#F6C90E', YEL2 = '#FFD94D', YELD = '#C99700', TEAL = '#0E7C86', NAVY = '#17324E';
  const ink = 'rgba(20,32,48,0.92)';
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(VR.rad(s.roll) * 0.55);
  const poly = (pts, fill, lw) => { ctx.beginPath();
    pts.forEach((p, i) => i ? ctx.lineTo(p[0] * u, p[1] * u) : ctx.moveTo(p[0] * u, p[1] * u));
    ctx.closePath(); if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (lw) { ctx.strokeStyle = ink; ctx.lineWidth = lw * u; ctx.stroke(); } };
  const line = (a, b, col, lw) => { ctx.strokeStyle = col; ctx.lineWidth = lw * u; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(a[0] * u, a[1] * u); ctx.lineTo(b[0] * u, b[1] * u); ctx.stroke(); };
  const ell = (x, y, rx, ry, fill, lw, rot) => { ctx.beginPath();
    ctx.ellipse(x * u, y * u, rx * u, ry * u, rot || 0, 0, 7);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (lw) { ctx.strokeStyle = ink; ctx.lineWidth = lw * u; ctx.stroke(); } };
  // soft shadow under the aircraft
  ctx.fillStyle = 'rgba(10,30,20,0.20)';
  ctx.beginPath(); ctx.ellipse(-2 * u, 34 * u, 38 * u, 4 * u, -0.12, 0, 7); ctx.fill();

  // FAR half of the horizontal stabiliser (behind tail cone)
  poly([[-33, 13], [-49, 4], [-50, 9], [-35, 18]], YELD, 0.5);
  poly([[-49, 4], [-50, 9], [-44, 11], [-43.5, 6.5]], TEAL);
  // FAR wing strut (behind fuselage): wing underside -> lower longeron
  line([-22, -19], [-4, 8], '#3C4C5E', 0.85);

  // FUSELAGE: tail cone lower-left -> cabin -> engine cowl upper-right.
  // One continuous tapered body; cabin is the widest part.
  const bodyG = ctx.createLinearGradient(-10 * u, -16 * u, 6 * u, 16 * u);
  bodyG.addColorStop(0, '#FFE985'); bodyG.addColorStop(0.55, YEL2); bodyG.addColorStop(1, YELD);
  ctx.fillStyle = bodyG; ctx.beginPath();
  ctx.moveTo(-38 * u, 12 * u);                                   // tail tip top
  ctx.quadraticCurveTo(-24 * u, 2 * u, -12 * u, -6 * u);         // spine rising to cabin roof
  ctx.quadraticCurveTo(2 * u, -13 * u, 16 * u, -16 * u);         // roof -> cowl top
  ctx.quadraticCurveTo(30 * u, -19 * u, 34 * u, -15 * u);        // cowl nose top
  ctx.quadraticCurveTo(35 * u, -8 * u, 28 * u, -3 * u);          // cowl front/belly
  ctx.quadraticCurveTo(14 * u, 5 * u, 2 * u, 10 * u);            // cabin belly
  ctx.quadraticCurveTo(-16 * u, 17 * u, -30 * u, 19 * u);        // underside to tail
  ctx.quadraticCurveTo(-38 * u, 18 * u, -38 * u, 12 * u);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = ink; ctx.lineWidth = 0.6 * u; ctx.stroke();
  // teal cheatline along the flank + registration on rear fuselage
  ctx.strokeStyle = TEAL; ctx.lineWidth = 1.6 * u; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-34 * u, 15 * u);
  ctx.quadraticCurveTo(-10 * u, 8 * u, 24 * u, -5 * u); ctx.stroke();
  ctx.save(); ctx.translate(-19.5 * u, 8 * u); ctx.rotate(-0.42);
  ctx.fillStyle = NAVY; ctx.font = `800 ${3.4 * u}px ${MONO}`; ctx.textAlign = 'center';
  ctx.fillText('VR-19', 0, 0); ctx.restore();
  // cabin door outline (below the wing, where a door really is)
  ctx.strokeStyle = 'rgba(20,32,48,0.5)'; ctx.lineWidth = 0.28 * u;
  ctx.beginPath(); ctx.roundRect(-3 * u, -3 * u, 11 * u, 12 * u, 1.8 * u); ctx.stroke();

  // VERTICAL FIN: upright, on top of the tail cone, rudder hinge line
  poly([[-38, 13], [-37, -7], [-33, -11], [-27, -3], [-25, 8], [-30, 14]], YEL2, 0.55);
  poly([[-37, -7], [-33, -11], [-30.5, -6], [-34.5, 0]], TEAL); // fin flash
  line([-29.5, -4], [-28.5, 9], 'rgba(20,32,48,0.55)', 0.32);   // rudder hinge
  VR.drawGaruda(ctx, -33 * u, 3.5 * u, u * 0.07);                // small emblem, fin only
  // NEAR half of horizontal stabiliser, attached at fin base
  poly([[-34, 16], [-17, 27], [-14, 23], [-28, 13]], YEL, 0.5);
  poly([[-17, 27], [-14, 23], [-19, 20.5], [-21.5, 24]], TEAL);

  // HIGH WING: one straight wing sitting ON the cabin roof, slight
  // perspective diagonal, constant-ish chord, teal tips, nav lights.
  const wingG = ctx.createLinearGradient(-42 * u, -30 * u, 40 * u, 8 * u);
  wingG.addColorStop(0, YELD); wingG.addColorStop(0.45, YEL2); wingG.addColorStop(1, YEL);
  ctx.fillStyle = wingG; ctx.beginPath();
  ctx.moveTo(-44 * u, -27 * u);   // far tip leading edge
  ctx.lineTo(38 * u, 1 * u);      // near tip leading edge (straight LE)
  ctx.quadraticCurveTo(42 * u, 2.5 * u, 41 * u, 6 * u);
  ctx.lineTo(-36 * u, -16 * u);   // trailing edge back to far tip
  ctx.quadraticCurveTo(-45 * u, -20 * u, -44 * u, -27 * u);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = ink; ctx.lineWidth = 0.6 * u; ctx.stroke();
  poly([[-44, -27], [-35, -24], [-29, -15.5], [-36, -16]], TEAL); // far tip cap
  poly([[29, -2.5], [38, 1], [41, 6], [32, 4.5]], TEAL);          // near tip cap
  line([-30, -19.5], [30, 3.2], 'rgba(20,32,48,0.45)', 0.32);     // aileron/flap hinge
  line([-8, -13.5], [-4, -8], 'rgba(20,32,48,0.45)', 0.3);        // flap/aileron split far
  line([14, -6], [18, -0.5], 'rgba(20,32,48,0.45)', 0.3);         // split near
  ell(10, -7.5, 1.15, 0.75, 'rgba(255,255,255,0.55)', 0.22, 0.35); // fuel cap
  const flapDrop = s.flaps * 1.1; // flaps droop from trailing edge at root
  poly([[-6, -8.5], [12, -3.5], [12, -2 + flapDrop], [-6, -7 + flapDrop]], 'rgba(201,151,0,0.95)', 0.25);
  ctx.fillStyle = '#FF3B30'; ctx.shadowColor = '#FF3B30'; ctx.shadowBlur = 12;
  ctx.beginPath(); ctx.arc(-43.5 * u, -23 * u, 0.85 * u, 0, 7); ctx.fill();
  ctx.fillStyle = '#2ECC71'; ctx.shadowColor = '#2ECC71';
  ctx.beginPath(); ctx.arc(40.5 * u, 3.5 * u, 0.9 * u, 0, 7); ctx.fill(); ctx.shadowBlur = 0;

  // CABIN WINDOWS under the wing: windshield + side window, pilot inside
  poly([[9, -7], [17, -8.5], [15, -0.5], [8, 0]], '#1E4E79', 0.45);   // windshield
  poly([[-7, -3.5], [6, -5.5], [7, 2], [-5, 3]], '#1E4E79', 0.45); // side window
  poly([[10.5, -6.5], [14, -7.5], [10, -1], [8.5, -1]], 'rgba(190,230,250,0.55)'); // glint
  ctx.fillStyle = '#5B7A94'; // pilot shoulders in side window
  ctx.beginPath(); ctx.ellipse(1 * u, 1.8 * u, 3.6 * u, 1.9 * u, -0.25, 0, 7); ctx.fill();
  ctx.fillStyle = '#E8B48C';
  ctx.beginPath(); ctx.arc(2.2 * u, -1.8 * u, 2.5 * u, 0, 7); ctx.fill(); // head
  ctx.fillStyle = '#3A2A1E';
  ctx.beginPath(); ctx.ellipse(1.5 * u, -3.5 * u, 2.3 * u, 1.3 * u, -0.3, Math.PI, 7); ctx.fill();
  ctx.fillStyle = '#243447'; // headset cup + mic boom
  ctx.beginPath(); ctx.arc(1.1 * u, -1.8 * u, 1.15 * u, 0, 7); ctx.fill();
  line([1.1, -1], [4.8, 0], '#243447', 0.38);
  ell(-12, 1.5, 2.7, 1.9, '#1E4E79', 0.3, -0.45); // rear side window

  // V-STRUTS: from wing underside down to lower fuselage (both sides)
  line([20, 1], [7, 11], '#3C4C5E', 1.05);
  line([13, -1], [7, 11], '#3C4C5E', 0.8);
  line([-24, -17.5], [-6, 7], '#54687E', 0.7);

  // cowl intake, exhaust, landing light
  ell(29.5, -8, 2.2, 1.5, NAVY, 0.3, -0.4);
  line([22, -1], [17, 3.5], '#5B4632', 0.6);
  if (s.gearDown) { ctx.fillStyle = '#FFE9A8'; ctx.shadowColor = '#FFE9A8'; ctx.shadowBlur = 16;
    ctx.beginPath(); ctx.arc(25 * u, -4 * u, 0.9 * u, 0, 7); ctx.fill(); ctx.shadowBlur = 0; }
  // PROPELLER at the nose, disc perpendicular to fuselage axis, spinning
  ctx.save(); ctx.translate(36 * u, -12 * u); ctx.rotate(-0.42);
  ctx.fillStyle = 'rgba(225,238,250,0.15)';
  ctx.beginPath(); ctx.ellipse(0, 0, 2.7 * u, 12.5 * u, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(245,250,255,0.65)'; ctx.lineWidth = 0.35 * u;
  ctx.beginPath(); ctx.ellipse(0, 0, 2.7 * u, 12.5 * u, 0, 0, 7); ctx.stroke();
  const pa = Math.cos(t * 31) * 2.1, pb = Math.sin(t * 31) * 11.5;
  line([-pa, -pb], [pa, pb], 'rgba(28,40,58,0.88)', 0.85);
  ell(-pa, -pb, 0.7, 1.6, 'rgba(28,40,58,0.9)');
  ell(pa, pb, 0.7, 1.6, 'rgba(28,40,58,0.9)');
  ctx.restore();
  ell(35.5, -12, 2.1, 1.5, '#F4F6F8', 0.3, -0.42); // spinner

  // TAILDRAGGER GEAR: two main legs under cabin + small tail wheel
  if (s.gearDown) {
    line([9, 9], [14, 22], '#3C4C5E', 1.2);
    line([1, 11], [14, 22], '#3C4C5E', 0.8);
    line([-3, 12], [1, 24], '#3C4C5E', 1.1);
    ell(15, 26, 3.5, 4.5, '#10161F', 0.45);
    ell(15, 23, 3.1, 1.3, TEAL, 0.35);
    ell(15, 27.2, 1.35, 1.65, '#C7D3E0', 0.25);
    ell(2, 28, 3.1, 4, '#10161F', 0.45);
    ell(2, 25.3, 2.7, 1.15, TEAL, 0.35);
    ell(2, 29.1, 1.15, 1.45, '#C7D3E0', 0.25);
    line([-35, 19], [-36, 25], '#3C4C5E', 0.7);
    ell(-36, 27, 1.5, 1.9, '#141A22', 0.35);
  }
  if (s.purgeT > 0) { ctx.fillStyle = 'rgba(122,106,99,0.55)';
    for (let i = 0; i < 7; i++) { ctx.beginPath();
      ctx.arc((-40 - i * 2.4) * u, (16 + i * 1.3 + Math.sin(t * 9 + i)) * u, (1.6 + i * 0.55) * u, 0, 7); ctx.fill(); } }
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

  // heading tape (top centre): tape clipped to its own lane, digital
  // readout in a separate cell so numbers can never collide (v4 fix)
  const hw = 360, hx = W / 2 - hw / 2, tapeCx = hx + 128;
  glass(ctx, hx, 14, hw, 56);
  label(ctx, 'HEADING', tapeCx, 31, 10, P.label, 'center');
  ctx.save(); ctx.beginPath(); ctx.rect(hx + 10, 34, 236, 32); ctx.clip();
  for (let d = -50; d <= 50; d += 10) {
    const hd = VR.norm360(Math.round(tel.headingDeg / 10) * 10 + d);
    const x = tapeCx + (d - (tel.headingDeg % 10)) * 2.35;
    ctx.strokeStyle = P.label; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(x, 62); ctx.lineTo(x, hd % 30 === 0 ? 50 : 56); ctx.stroke();
    if (hd % 30 === 0 && x > hx + 24 && x < hx + 232) {
      const names = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' };
      label(ctx, names[hd] || String(hd / 10), x, 47, 12, hd === 0 ? P.warning : P.text, 'center');
    }
  }
  ctx.restore();
  ctx.fillStyle = P.amber;
  ctx.beginPath(); ctx.moveTo(tapeCx, 70); ctx.lineTo(tapeCx - 7, 59); ctx.lineTo(tapeCx + 7, 59); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = P.glassBorder; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(hx + 256, 22); ctx.lineTo(hx + 256, 62); ctx.stroke();
  value(ctx, VR.fmt(tel.headingDeg) + '°', hx + 308, 55, 26, P.text, 'center');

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
    const ww = 360, wx = W / 2 - ww / 2, wy = 126 + i * 40;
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
    ctx.beginPath(); ctx.roundRect(W / 2 - mw / 2, 78, mw, 34, 17); ctx.fill();
    ctx.strokeStyle = P.gate; ctx.lineWidth = 1.6; ctx.stroke();
    label(ctx, s.msg, W / 2, 100, 15.5, '#DFFBFF', 'center');
  }
  // input-device chips + camera/pause state
  ['KEYS', 'MOUSE', 'WHEEL'].forEach((d, i) => {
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

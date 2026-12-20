// minimap.js — heading-up island map, auto-zooms on approach.
// Volcano, lagoon, runway 33, lighthouse, rings (done/active/next by shape),
// thermals, ash and the aircraft arrow — the whole sortie at a glance.
'use strict';
var VR = window.VR;
var P = VR.PAL;

VR.drawMinimap = (ctx, x, y, size, s, sortie, world) => {
  const approach = s.phase === 'approach';
  const range = approach ? 2100 : 3600;                 // auto-zoom
  const cx = approach ? (s.x + VR.RUNWAY.x) / 2 : 0;
  const cz = approach ? (s.z + VR.RUNWAY.z) / 2 : 0;
  const h = VR.rad(s.heading);
  const map = (wx, wz) => {
    const dx = wx - cx, dz = wz - cz;
    const lx = dx * Math.cos(h) + dz * Math.sin(h);
    const lz = dx * Math.sin(h) - dz * Math.cos(h);
    return { x: x + size / 2 + lx / range * size, y: y + size / 2 - lz / range * size };
  };
  ctx.save();
  ctx.beginPath(); ctx.arc(x + size / 2, y + size / 2, size / 2, 0, 7); ctx.clip();
  ctx.fillStyle = P.lagoon; ctx.fillRect(x, y, size, size);
  // island blob (sampled coastline from the same height field)
  if (!VR._coastR) { // coastline sampled once, not 1,200 height calls/frame
    VR._coastR = [];
    for (let i = 0; i <= 44; i++) {
      const a = i / 44 * Math.PI * 2;
      let r = 2600;
      while (r > 200 && VR.terrainH(Math.cos(a) * r, Math.sin(a) * r) < 6) r -= 90;
      VR._coastR.push(r);
    }
  }
  ctx.fillStyle = P.veg; ctx.beginPath();
  for (let i = 0; i <= 44; i++) {
    const a = i / 44 * Math.PI * 2, r = VR._coastR[i];
    const p = map(Math.cos(a) * r, Math.sin(a) * r);
    i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y);
  }
  ctx.closePath(); ctx.fill();
  const lag = map(980, 1180);
  ctx.fillStyle = P.lagoonLight; ctx.beginPath();
  ctx.ellipse(lag.x, lag.y, size * 0.24, size * 0.18, 0, 0, 7); ctx.fill();
  const vol = map(VR.VOLCANO.x, VR.VOLCANO.z);
  ctx.fillStyle = P.ash; ctx.beginPath(); ctx.arc(vol.x, vol.y, size * 0.13, 0, 7); ctx.fill();
  ctx.fillStyle = '#FF7A33'; ctx.beginPath(); ctx.arc(vol.x, vol.y, size * 0.035, 0, 7); ctx.fill();
  ctx.textAlign = 'center'; // no VOLCANO caption: it collided with gate dots
  for (const ac of world.ashClouds) {
    const p = map(ac.x, ac.z);
    ctx.fillStyle = 'rgba(58,53,59,0.34)'; ctx.beginPath();
    ctx.arc(p.x, p.y, size * ac.r / range, 0, 7); ctx.fill();
  }
  for (const th of world.thermals) {
    const p = map(th.x, th.z);
    ctx.strokeStyle = P.thermal; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(p.x, p.y, 7, 0, 7); ctx.stroke();
    ctx.fillStyle = P.thermal; ctx.font = '800 10px system-ui'; ctx.fillText('▲', p.x, p.y + 3.5);
  }
  const r1 = map(...Object.values(VR.runwayPoint(-320, 0)).slice(0, 2));
  const r2 = map(...Object.values(VR.runwayPoint(320, 0)).slice(0, 2));
  ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(r1.x, r1.y); ctx.lineTo(r2.x, r2.y); ctx.stroke();
  const lh = map(world.lighthouse.x, world.lighthouse.z);
  ctx.fillStyle = '#FFD98A'; ctx.beginPath(); ctx.arc(lh.x, lh.y, 4, 0, 7); ctx.fill();
  sortie.gates.forEach((g, i) => {
    const p = map(g.x, g.z);
    ctx.strokeStyle = i < s.gateIdx ? P.safe : i === s.gateIdx ? P.gate : 'rgba(125,249,255,0.6)';
    ctx.lineWidth = i === s.gateIdx ? 3 : 2;
    ctx.setLineDash(i > s.gateIdx ? [4, 3] : []);
    ctx.beginPath(); ctx.arc(p.x, p.y, i === s.gateIdx ? 9 : 7, 0, 7); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = P.text; ctx.font = '800 10px system-ui';
    ctx.fillText(i < s.gateIdx ? '✓' : String(i + 1), p.x, p.y + 3.5);
  });
  // aircraft arrow (always pointing up: heading-up map) + north tick
  const ap = map(s.x, s.z);
  ctx.fillStyle = P.amber; ctx.strokeStyle = '#11161D'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(ap.x, ap.y - 11); ctx.lineTo(ap.x - 7, ap.y + 8);
  ctx.lineTo(ap.x, ap.y + 4); ctx.lineTo(ap.x + 7, ap.y + 8); ctx.closePath();
  ctx.fill(); ctx.stroke();
  const north = { x: x + size / 2 + Math.sin(-h) * (size / 2 - 13), y: y + size / 2 - Math.cos(-h) * (size / 2 - 13) };
  ctx.fillStyle = 'rgba(10,22,34,0.82)'; ctx.beginPath(); ctx.arc(north.x, north.y, 9, 0, 7); ctx.fill();
  ctx.fillStyle = '#FFD98A'; ctx.font = '800 11px system-ui'; ctx.fillText('N', north.x, north.y + 4);
  ctx.restore();
  ctx.strokeStyle = P.glassBorder; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(x + size / 2, y + size / 2, size / 2, 0, 7); ctx.stroke();
  // caption pill with its own backing so it stays readable over terrain
  const cap = approach ? 'MAP · APPROACH ZOOM' : 'MAP · HEADING-UP';
  ctx.font = '700 10px system-ui'; ctx.textAlign = 'center';
  const cw = ctx.measureText(cap).width + 16;
  ctx.fillStyle = 'rgba(10,22,34,0.78)';
  ctx.beginPath(); ctx.roundRect(x + size / 2 - cw / 2, y + size + 5, cw, 18, 9); ctx.fill();
  ctx.fillStyle = P.label; ctx.fillText(cap, x + size / 2, y + size + 18);
};

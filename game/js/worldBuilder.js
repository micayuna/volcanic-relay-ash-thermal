// worldBuilder.js — the volcanic island, drawn from code every frame.
// Software 3D on Canvas2D: perspective-projected terrain mesh (basalt cone,
// ash slopes, green jungle, sand shore, turquoise lagoon), runway 33 with
// PAPI + windsock, lighthouse, village, boats, cyan relay rings, amber
// thermal ribbons, ash plume and lava ribbon. No images, no network.
'use strict';
var VR = window.VR;
var P = VR.PAL;

// ---- terrain height field (metres) -------------------------------------
VR.VOLCANO = { x: -780, z: -980, h: 880, r: 1500 };
VR.terrainH = (x, z) => {
  const dIsland = Math.hypot(x, z);
  let h = 150 * Math.exp(-(dIsland * dIsland) / (2 * 1500 * 1500));       // island dome
  const dv = Math.hypot(x - VR.VOLCANO.x, z - VR.VOLCANO.z);
  h += VR.VOLCANO.h * Math.pow(Math.max(0, 1 - dv / VR.VOLCANO.r), 1.55); // volcano cone
  if (dv < 190) h -= (190 - dv) * 0.55;                                   // crater bowl
  h += 46 * Math.exp(-((x - 1250) ** 2 + (z + 500) ** 2) / (2 * 620 ** 2)); // east ridge
  h += 34 * Math.exp(-((x + 1550) ** 2 + (z - 650) ** 2) / (2 * 560 ** 2)); // west hill
  h += 7 * Math.sin(x * 0.011) * Math.cos(z * 0.009) + 4 * Math.sin(x * 0.03 + z * 0.02);
  // lagoon basin south-east of the island
  const dLag = Math.hypot(x - 980, z - 1180);
  h -= 88 * Math.exp(-(dLag * dLag) / (2 * 880 * 880));
  // flatten the runway strip
  const rp = VR.runwayLocal(x, z);
  if (Math.abs(rp.along) < 430 && Math.abs(rp.side) < 150) {
    const t = VR.clamp(1 - Math.max(Math.abs(rp.along) - 340, Math.abs(rp.side) - 60) / 90, 0, 1);
    h = VR.lerp(h, VR.RUNWAY.elev, t);
  }
  return h;
};
// Local runway coordinates: along = metres from centre, side = right offset.
VR.runwayLocal = (x, z) => {
  const h = VR.rad(VR.RUNWAY.heading);
  const dx = x - VR.RUNWAY.x, dz = z - VR.RUNWAY.z;
  return { along: dx * Math.sin(h) - dz * Math.cos(h), side: dx * Math.cos(h) + dz * Math.sin(h) };
};

VR.buildWorld = seed => {
  const rnd = VR.rng(seed);
  const trees = [], houses = [], rocks = [], boats = [], clouds = [];
  for (let i = 0; i < 1250; i++) {
    const a = rnd() * Math.PI * 2, r = 250 + rnd() * 2050;
    const x = Math.cos(a) * r, z = Math.sin(a) * r, h = VR.terrainH(x, z);
    if (h > 16 && h < 560 && Math.abs(VR.runwayLocal(x, z).side) > 90)
      trees.push({ x, z, h, s: 9 + rnd() * 13, tone: rnd() });
  }
  for (let i = 0; i < 26; i++) { // village by the strip + lighthouse point
    const p = VR.runwayPoint(-260 + rnd() * 420, 95 + rnd() * 130);
    houses.push({ x: p.x, z: p.z, h: VR.terrainH(p.x, p.z), s: 10 + rnd() * 9, rot: rnd() * 3, roof: rnd() });
  }
  for (let i = 0; i < 60; i++) {
    const a = rnd() * Math.PI * 2, r = 1750 + rnd() * 950;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    rocks.push({ x, z, h: Math.max(2, VR.terrainH(x, z)), s: 16 + rnd() * 42 });
  }
  for (let i = 0; i < 9; i++)
    boats.push({ x: 500 + rnd() * 1500, z: 900 + rnd() * 1200, rot: rnd() * 6.3 });
  for (let i = 0; i < 52; i++)
    clouds.push({ x: (rnd() - 0.5) * 7600, y: 980 + rnd() * 560, z: (rnd() - 0.5) * 7600, s: 105 + rnd() * 165, tone: rnd() });
  return {
    trees, houses, rocks, boats, clouds,
    lighthouse: { x: 310, z: 686 },
    thermals: [
      { x: 520, z: 500, r: 185, top: 920, lift: 4.2, label: 'THERMAL' },
      { x: -60, z: -80, r: 210, top: 980, lift: 4.6, label: 'THERMAL' },
      { x: 900, z: -350, r: 190, top: 860, lift: 3.8, label: 'THERMAL' },
      { x: -1250, z: 700, r: 200, top: 820, lift: 4.1, label: 'THERMAL' }
    ],
    ashClouds: [
      { x: -620, z: -700, y: 760, r: 430 },
      { x: -180, z: -420, y: 700, r: 360 },
      { x: -1050, z: -1250, y: 880, r: 400 }
    ]
  };
};

// ---- camera projection ---------------------------------------------------
VR.makeCam = (s, cockpit, t) => {
  const back = cockpit ? 0 : 30, up = cockpit ? 1.6 : 9.5;
  const h = VR.rad(s.heading);
  const fovKick = cockpit ? 0 : VR.clamp((s.speedKt - 105) * 0.0016, 0, 0.09);
  return {
    x: s.x - Math.sin(h) * back, y: s.y + up, z: s.z + Math.cos(h) * back,
    heading: s.heading, pitch: s.pitch * 0.55 - (cockpit ? 1 : 4.5),
    roll: s.roll * 0.45, fov: 1.12 + fovKick, t
  };
};
VR.projector = (cam, W, H, clampNear) => {
  const ch = Math.cos(VR.rad(cam.heading)), sh = Math.sin(VR.rad(cam.heading));
  const cp = Math.cos(VR.rad(cam.pitch)), sp = Math.sin(VR.rad(cam.pitch));
  const cr = Math.cos(VR.rad(cam.roll)), sr = Math.sin(VR.rad(cam.roll));
  const focal = (W * 0.5) / Math.tan(cam.fov / 2);
  return (x, y, z) => {
    let dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
    // world -> heading frame (forward = -z local)
    let lx = dx * ch + dz * sh;
    let lz = dx * sh - dz * ch;
    let ly = dy;
    // pitch
    const py = ly * cp - lz * sp, pz = ly * sp + lz * cp;
    ly = py; lz = pz;
    // roll
    const rx = lx * cr - ly * sr, ry = lx * sr + ly * cr;
    if (lz < 4 && !clampNear) return null;
    const zz = Math.max(lz, 7);
    return { x: W / 2 + rx / zz * focal, y: H / 2 - ry / zz * focal,
             d: lz, s: focal / zz, cx: rx, cy: ry, focal };
  };
};

// Clip a camera-space polygon against the near plane (d >= 12) so ground
// quads crossing the camera render as ground, not as a screen-filling fan.
VR.clipNear = (pts, W, H) => {
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const ain = a.d >= 12, bin = b.d >= 12;
    if (ain) out.push(a);
    if (ain !== bin) {
      const f = (12 - a.d) / (b.d - a.d);
      out.push({ cx: a.cx + (b.cx - a.cx) * f, cy: a.cy + (b.cy - a.cy) * f,
                 d: 12, focal: a.focal });
    }
  }
  return out.map(p => ({ x: W / 2 + p.cx / p.d * p.focal, y: H / 2 - p.cy / p.d * p.focal, d: p.d }));
};
const poly = (ctx, pts, fill) => {
  ctx.beginPath();
  pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
  ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
};
// Small dark pill label: world text never sprawls over plane/ring/HUD.
const pill = (ctx, text, x, y, col) => {
  ctx.font = '800 11.5px system-ui'; ctx.textAlign = 'center';
  const w = ctx.measureText(text).width + 18;
  const cw = (ctx.canvas && ctx.canvas.clientWidth) || 1280;
  // safe zone only: never over HUD panels, banner or minimap lane
  if (x < 175 || x > cw - 235 || y < 142) return;
  x = VR.clamp(x, w / 2 + 8, cw - w / 2 - 8);
  ctx.fillStyle = 'rgba(10,22,34,0.78)';
  ctx.beginPath(); ctx.roundRect(x - w / 2, y - 12, w, 20, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(190,230,250,0.4)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.fillStyle = col || '#EAF6FF'; ctx.fillText(text, x, y + 2);
};
const parseCol = c => c.startsWith('#')
  ? [1, 3, 5].map(i => parseInt(c.substr(i, 2), 16))
  : c.match(/\d+/g).slice(0, 3).map(Number);
const mix = (a, b, t) => {
  const pa = parseCol(a), pb = parseCol(b);
  return `rgb(${pa.map((v, i) => Math.round(VR.lerp(v, pb[i], t))).join(',')})`;
};
VR.mix = mix;

function terrainColor(h, slope, n) {
  if (h < -18) return mix('#0B4F86', P.lagoon, 0.35 + n * 0.4);           // deep sea
  if (h < 7) return mix('#7FE7DC', '#12A5C4', 0.25 + n * 0.55);          // turquoise lagoon
  if (h < 17) return mix(P.sand, '#CBB87E', n);                          // beach
  if (h < 300) { // dense jungle with sunlit clearings + field patches
    if (n > 0.86) return mix('#7FA653', '#A8C256', n);                   // meadow patch
    if (n < 0.10) return mix('#0E3524', '#17452E', n * 6);               // deep forest
    return mix('#123F2A', '#57B06B', VR.clamp(n * 1.1 + slope * 0.5, 0, 1));
  }
  if (h < 520) return mix('#4A5D43', P.ashEdge, VR.clamp((h - 300) / 220 + (n - 0.5) * 0.35, 0, 1)); // ash scrub
  if (h < 760) return mix(P.ashEdge, P.ash, VR.clamp((h - 520) / 240 + (n - 0.5) * 0.4, 0, 1));      // ash slopes
  return mix('#4A423E', '#171B21', VR.clamp((h - 700) / 180 + slope * 0.7, 0, 1)); // dark basalt crown
}

// ---- main scene render ---------------------------------------------------
VR.renderWorld = (ctx, W, H, cam, s, world, sortie) => {
  const t = cam.t, proj = VR.projector(cam, W, H), projG = VR.projector(cam, W, H, true);
  // sky + sun + haze band
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, P.sky); sky.addColorStop(0.34, P.skyMid);
  sky.addColorStop(0.55, '#8FC3E8'); sky.addColorStop(0.68, P.haze);
  sky.addColorStop(1, P.sea);
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
  const sun = proj(cam.x - 2600, cam.y + 1500, cam.z - 5200);
  if (sun) {
    const g = ctx.createRadialGradient(sun.x, sun.y, 4, sun.x, sun.y, 260);
    g.addColorStop(0, 'rgba(255,244,200,0.95)'); g.addColorStop(0.18, 'rgba(255,220,150,0.45)');
    g.addColorStop(1, 'rgba(255,220,150,0)');
    ctx.fillStyle = g; ctx.fillRect(sun.x - 260, sun.y - 260, 520, 520);
  }
  // sea sparkle (deterministic glitter field, points cached once)
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  if (!VR._sparkle) {
    VR._sparkle = [];
    const srnd = VR.rng(77);
    for (let i = 0; i < 130; i++) {
      const x = (srnd() - 0.5) * 7600, z = (srnd() - 0.5) * 7600;
      if (VR.terrainH(x, z) <= 4) VR._sparkle.push([x, z]);
    }
  }
  for (const [x, z] of VR._sparkle) {
    const p = proj(x, 1, z);
    if (p && p.d < 5200) ctx.fillRect(p.x, p.y, Math.max(1, p.s * 9), 1.4);
  }
  // terrain mesh (heights + colours cached: the island never moves)
  const N = 48, EXT = 2950, step = EXT * 2 / N, grid = [];
  if (!VR._terrainCache) {
    VR._terrainCache = [];
    for (let j = 0; j <= N; j++) {
      VR._terrainCache[j] = [];
      for (let i = 0; i <= N; i++) {
        const x = -EXT + i * step, z = -EXT + j * step;
        VR._terrainCache[j][i] = { x, z, h: VR.terrainH(x, z) };
      }
    }
  }
  for (let j = 0; j <= N; j++) {
    grid[j] = [];
    for (let i = 0; i <= N; i++) {
      const c = VR._terrainCache[j][i];
      grid[j][i] = { x: c.x, z: c.z, h: c.h, p: projG(c.x, Math.max(c.h, 0.5), c.z) };
    }
  }
  const quads = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const a = grid[j][i], b = grid[j][i + 1], c = grid[j + 1][i + 1], d = grid[j + 1][i];
    const depth = (a.p.d + b.p.d + c.p.d + d.p.d) / 4;
    if (depth > 6800) continue;
    // off-screen cull: most of the island is behind/beside the camera
    const xs = [a.p.x, b.p.x, c.p.x, d.p.x], ys = [a.p.y, b.p.y, c.p.y, d.p.y];
    if (Math.max(...xs) < -60 || Math.min(...xs) > W + 60 ||
        Math.max(...ys) < -60 || Math.min(...ys) > H + 60) continue;
    const clipped = VR.clipNear([a.p, b.p, c.p, d.p], W, H);
    if (clipped.length < 3) continue;
    if (!VR._quadCol) VR._quadCol = {};
    const key = j * 100 + i;
    if (!VR._quadCol[key]) {
      const hAvg = (a.h + b.h + c.h + d.h) / 4;
      const slope = VR.clamp(Math.abs(a.h - c.h) / 90, 0, 1);
      const n = ((i * 73856093 ^ j * 19349663) >>> 8) % 1000 / 1000;
      VR._quadCol[key] = terrainColor(hAvg, slope, n);
    }
    if (!VR._quadShade) VR._quadShade = {};
    if (!VR._quadShade[key]) {
      const shade = VR.clamp(((b.h + c.h) - (a.h + d.h)) / 190, -0.42, 0.42);
      VR._quadShade[key] = shade > 0 ? mix(VR._quadCol[key], '#FFF3D6', shade) : mix(VR._quadCol[key], '#0B1E33', -shade);
    }
    quads.push({ pts: clipped, depth: Math.max(depth, 14), col: VR._quadShade[key], key });
  }
  quads.sort((a, b) => b.depth - a.depth);
  if (!VR._hazeCol) VR._hazeCol = {};
  for (const q of quads) {
    // aerial haze, colour cached per quad + depth bucket (no per-frame mix)
    const hz = VR.clamp((q.depth - 1900) / 4200, 0, 0.62);
    if (hz <= 0.03) { poly(ctx, q.pts, q.col); continue; }
    const hk = q.key * 16 + Math.round(hz * 12);
    if (!VR._hazeCol[hk]) VR._hazeCol[hk] = mix(q.col, P.haze, Math.round(hz * 12) / 12);
    poly(ctx, q.pts, VR._hazeCol[hk]);
  }

  // collect billboards/objects, painter-sort by depth
  const objs = [];
  const add = (x, y, z, fn, maxD) => { const p = proj(x, y, z); if (p && p.d < (maxD || 6400)) objs.push({ p, fn }); };

  // volcano gullies: dark radial ravines + lit ridges so the cone reads as rock
  add(VR.VOLCANO.x, 620, VR.VOLCANO.z, () => {
    for (let i = 0; i < 26; i++) {
      const a = i / 26 * Math.PI * 2 + 0.35;
      ctx.beginPath(); let started = false;
      for (let j = 0; j <= 6; j++) {
        const f = j / 6, rr = 130 + f * 1180;
        const x = VR.VOLCANO.x + Math.cos(a + Math.sin(f * 5 + i) * 0.05) * rr;
        const z = VR.VOLCANO.z + Math.sin(a + Math.sin(f * 5 + i) * 0.05) * rr;
        const p = proj(x, VR.terrainH(x, z) + 2.5, z); if (!p) continue;
        started ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y); started = true;
      }
      ctx.strokeStyle = i % 2 ? 'rgba(16,18,24,0.52)' : 'rgba(255,238,210,0.28)';
      ctx.lineWidth = i % 2 ? 4.2 : 2.4; ctx.stroke();
    }
  });
  // lava ribbon down the volcano's south-east flank
  add(VR.VOLCANO.x + 260, 560, VR.VOLCANO.z + 420, () => {
    ctx.beginPath();
    for (let i = 0; i <= 14; i++) {
      const f = i / 14, x = VR.VOLCANO.x + 90 + f * 620 + Math.sin(f * 9) * 70;
      const z = VR.VOLCANO.z + 120 + f * 760, p = proj(x, VR.terrainH(x, z) + 3, z);
      if (!p) continue;
      i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y);
    }
    ctx.shadowColor = '#FF7A1A'; ctx.shadowBlur = 18;
    ctx.strokeStyle = 'rgba(255,90,20,0.92)'; ctx.lineWidth = 9; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,190,80,0.98)'; ctx.lineWidth = 3.6; ctx.stroke(); ctx.shadowBlur = 0;
  });
  // river: bright ribbon from the volcano foothills down to the lagoon
  add(150, 60, 350, () => {
    ctx.lineCap = 'round';
    for (const [wdt, col] of [[10, 'rgba(18,110,165,0.55)'], [5, 'rgba(56,170,215,0.75)'], [1.8, 'rgba(210,242,252,0.7)']]) {
      ctx.beginPath();
      for (let i = 0; i <= 22; i++) {
        const f = i / 22;
        const x = -420 + f * 1250 + Math.sin(f * 7.5) * 190;
        const z = -330 + f * 1330 + Math.cos(f * 5.2) * 120;
        const p = proj(x, Math.max(VR.terrainH(x, z), 1) + 2, z);
        if (!p) continue;
        i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y);
      }
      ctx.strokeStyle = col; ctx.lineWidth = wdt; ctx.stroke();
    }
  });
  // birds riding the thermal (small, alive, never over the HUD lane)
  add(520, 700, 500, () => {
    ctx.strokeStyle = 'rgba(20,36,52,0.8)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
    for (let i = 0; i < 7; i++) {
      const a = t * 0.35 + i * 0.9, rr = 150 + (i % 3) * 55;
      const p = proj(520 + Math.cos(a) * rr, 640 + Math.sin(t * 0.8 + i) * 26 + i * 9, 500 + Math.sin(a) * rr);
      if (!p || p.d > 2400) continue;
      const flap = Math.sin(t * 7 + i * 1.7) * 4, w = Math.max(4, p.s * 11);
      ctx.beginPath();
      ctx.moveTo(p.x - w, p.y + flap); ctx.quadraticCurveTo(p.x - w * 0.4, p.y - 3, p.x, p.y);
      ctx.quadraticCurveTo(p.x + w * 0.4, p.y - 3, p.x + w, p.y + flap); ctx.stroke();
    }
  });
  // crater glow + ash plume (drifting puffs)
  add(VR.VOLCANO.x, 880, VR.VOLCANO.z, () => {
    const rnd = VR.rng(4242);
    for (let i = 0; i < 18; i++) {
      const f = (rnd() + t * 0.014) % 1;
      const x = VR.VOLCANO.x + f * 1500 + (rnd() - 0.5) * 260 * f;
      const y = 850 + f * 620 + Math.sin(f * 12 + rnd() * 6) * 40;
      const z = VR.VOLCANO.z + f * 260 + (rnd() - 0.5) * 240 * f;
      const p = proj(x, y, z); if (!p) continue;
      const r = Math.max(8, p.s * (90 + f * 430));
      const g = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, r);
      const dark = i % 3 === 0;
      g.addColorStop(0, dark ? 'rgba(58,53,59,0.55)' : 'rgba(240,238,235,0.62)');
      g.addColorStop(1, 'rgba(220,220,220,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7); ctx.fill();
    }
    const c = proj(VR.VOLCANO.x, 838, VR.VOLCANO.z);
    if (c) { ctx.fillStyle = 'rgba(255,120,40,0.85)'; ctx.beginPath(); ctx.ellipse(c.x, c.y, c.s * 95, c.s * 26, 0, 0, 7); ctx.fill(); }
  });
  // clouds
  for (const c of world.clouds) add(c.x, c.y, c.z, p => {
    if (p.d < 900) return; // never a screen-filling flat blob overhead
    const r = Math.min(p.s * c.s, 150);
    // volumetric cumulus: gradient puffs, shaded bellies, lit crowns
    for (const [ox, oy, rr, lit] of [[-0.52,0.10,0.30,0],[-0.22,0.02,0.38,0],[0.10,0.04,0.42,0],[0.46,0.12,0.30,0],[-0.32,-0.15,0.33,1],[0.0,-0.27,0.40,1],[0.33,-0.13,0.31,1],[0.04,-0.45,0.27,1]]) {
      const gx = p.x + ox * r, gy = p.y + oy * r * 0.6, gr = Math.max(3, rr * r);
      if (p.d > 2600) { // far cloud: flat soft puff, gradient only up close
        ctx.fillStyle = lit ? 'rgba(248,251,253,0.88)' : 'rgba(196,214,230,0.82)';
      } else {
        const g = ctx.createRadialGradient(gx - gr * 0.3, gy - gr * 0.4, gr * 0.15, gx, gy, gr);
        g.addColorStop(0, lit ? 'rgba(255,255,255,0.96)' : 'rgba(232,240,248,0.9)');
        g.addColorStop(0.65, lit ? 'rgba(240,247,252,0.82)' : 'rgba(178,198,218,0.78)');
        g.addColorStop(1, 'rgba(190,210,228,0)');
        ctx.fillStyle = g;
      }
      ctx.beginPath(); ctx.arc(gx, gy, gr, 0, 7); ctx.fill();
    }
  });
  // trees (jungle cones) + basalt rocks + boats
  for (const tr of world.trees) add(tr.x, tr.h, tr.z, p => {
    const w = Math.max(1.5, p.s * tr.s * 0.62), hh = Math.max(3, p.s * tr.s * 1.9);
    if (p.d > 720) { // far tree: one canopy blob, no trunk (LOD for FPS)
      ctx.fillStyle = tr.tone > 0.75 ? '#3E8F57' : '#1E5C3A';
      ctx.beginPath(); ctx.arc(p.x, p.y - hh * 0.62, Math.max(1.8, w * 0.72), 0, 7); ctx.fill();
      return;
    }
    ctx.strokeStyle = '#4A3520'; ctx.lineWidth = Math.max(1, w * 0.16);
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x, p.y - hh * 0.45); ctx.stroke();
    for (const [ox, oy, rr, col] of [[-0.42,-0.52,0.52,'#17452E'],[0.42,-0.52,0.52,'#1E5C3A'],[0,-0.78,0.62,'#2E7D4F'],[-0.16,-0.95,0.4,'#46A35E']]) {
      ctx.fillStyle = tr.tone > 0.75 ? '#57B06B' : col;
      ctx.beginPath(); ctx.arc(p.x + ox * w, p.y + oy * hh, Math.max(1.6, rr * w), 0, 7); ctx.fill();
    }
  }, 2500);
  for (const r of world.rocks) add(r.x, 0, r.z, p => {
    const w = Math.max(2, p.s * r.s), hh = Math.max(3, p.s * r.s * 0.85);
    ctx.fillStyle = P.basalt;
    ctx.beginPath(); ctx.moveTo(p.x - w, p.y); ctx.lineTo(p.x - w * 0.25, p.y - hh);
    ctx.lineTo(p.x + w * 0.4, p.y - hh * 0.72); ctx.lineTo(p.x + w, p.y); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath(); ctx.ellipse(p.x, p.y + 1, w * 1.12, Math.max(1, w * 0.13), 0, 0, 7); ctx.fill();
  });
  for (const b of world.boats) add(b.x, 1, b.z, p => {
    const w = Math.max(2, p.s * 15);
    ctx.fillStyle = '#F4F6F8'; ctx.beginPath();
    ctx.moveTo(p.x - w, p.y); ctx.lineTo(p.x + w, p.y); ctx.lineTo(p.x + w * 0.6, p.y + w * 0.3);
    ctx.lineTo(p.x - w * 0.6, p.y + w * 0.3); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(p.x - w * 1.7, p.y + w * 0.42); ctx.lineTo(p.x + w * 1.7, p.y + w * 0.42); ctx.stroke();
  });
  // village houses
  for (const hs of world.houses) add(hs.x, hs.h, hs.z, p => {
    const w = Math.max(2, p.s * hs.s), hh = w * 0.62;
    ctx.fillStyle = '#F1E8D8'; ctx.fillRect(p.x - w / 2, p.y - hh, w, hh);
    ctx.fillStyle = hs.roof > 0.5 ? '#C0452F' : '#8A5A33';
    ctx.beginPath(); ctx.moveTo(p.x - w * 0.62, p.y - hh); ctx.lineTo(p.x, p.y - hh - w * 0.42);
    ctx.lineTo(p.x + w * 0.62, p.y - hh); ctx.closePath(); ctx.fill();
  });
  // lighthouse: red/white bands, gallery, rotating beam
  const lh = world.lighthouse, lhH = VR.terrainH(lh.x, lh.z);
  add(lh.x, lhH, lh.z, p => {
    const w = Math.max(3, p.s * 15), hh = Math.max(10, p.s * 92);
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 ? '#F4F6F8' : '#D93A2B';
      const y0 = p.y - hh * i / 5, y1 = p.y - hh * (i + 1) / 5;
      const w0 = w * (1 - i * 0.07), w1 = w * (1 - (i + 1) * 0.07);
      ctx.beginPath(); ctx.moveTo(p.x - w0 / 2, y0); ctx.lineTo(p.x + w0 / 2, y0);
      ctx.lineTo(p.x + w1 / 2, y1); ctx.lineTo(p.x - w1 / 2, y1); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = P.basalt; ctx.fillRect(p.x - w * 0.42, p.y - hh - w * 0.5, w * 0.84, w * 0.5);
    ctx.fillStyle = '#FFE9A8'; ctx.beginPath(); ctx.arc(p.x, p.y - hh - w * 0.25, w * 0.2, 0, 7); ctx.fill();
    const beam = Math.sin(t * 0.7) * w * 7;
    ctx.fillStyle = 'rgba(255,240,180,0.20)';
    ctx.beginPath(); ctx.moveTo(p.x, p.y - hh - w * 0.25);
    ctx.lineTo(p.x + beam, p.y - hh - w * 1.5); ctx.lineTo(p.x + beam, p.y - hh + w * 0.9); ctx.closePath(); ctx.fill();
    // no text label: the striped tower reads on its own, text only cluttered
  });

  // runway 33: slab, threshold bars, centreline, edge lights, numbers
  objs.push({ p: projG(VR.RUNWAY.x, VR.RUNWAY.elev, VR.RUNWAY.z), fn: () => {
    const c = [[-320, -18], [-320, 18], [320, 18], [320, -18]].map(([a, sd]) => {
      const q = VR.runwayPoint(a, sd); return projG(q.x, q.y + 0.6, q.z);
    });
    const rc = VR.clipNear(c, W, H);
    if (rc.length < 3) return;
    poly(ctx, rc, P.runway);
    ctx.strokeStyle = P.runwayMark; ctx.lineWidth = 2; ctx.stroke();
    const line = (a1, s1, a2, s2, col, wdt, dash) => {
      const q1 = VR.runwayPoint(a1, s1), q2 = VR.runwayPoint(a2, s2);
      const p1 = projG(q1.x, q1.y + 0.8, q1.z), p2 = projG(q2.x, q2.y + 0.8, q2.z);
      if (!p1 || !p2) return;
      ctx.strokeStyle = col; ctx.lineWidth = wdt; ctx.setLineDash(dash || []);
      ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke(); ctx.setLineDash([]);
    };
    for (let i = 0; i < 6; i++) line(-306, -14 + i * 5.6, -272, -14 + i * 5.6, P.runwayMark, 3); // threshold bars
    line(-250, 0, 300, 0, P.runwayMark, 2.4, [16, 14]);                                          // centreline
    line(-320, -18, 320, -18, P.amber, 2); line(-320, 18, 320, 18, P.amber, 2);                  // edge stripes
    for (let a = -320; a <= 320; a += 53) for (const sd of [-21, 21]) {                          // edge lights
      const q = VR.runwayPoint(a, sd), p = proj(q.x, q.y + 1.6, q.z);
      if (p) { ctx.fillStyle = '#FFD98A'; ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1.4, p.s * 2.4), 0, 7); ctx.fill(); }
    }
    const np = VR.runwayPoint(-238, 0), npp = proj(np.x, np.y + 1, np.z);
    if (npp && npp.d < 2400) {
      ctx.fillStyle = P.runwayMark; ctx.font = `800 ${Math.max(10, npp.s * 30)}px system-ui`;
      ctx.textAlign = 'center'; ctx.fillText('33', npp.x, npp.y);
    }
    // PAPI unit left of threshold + windsock
    const papi = s.papi || ['W', 'W', 'R', 'R'];
    for (let i = 0; i < 4; i++) {
      const q = VR.runwayPoint(-300, -30 - i * 7), p = proj(q.x, q.y + 2.2, q.z);
      if (!p) continue;
      const r = Math.max(2, p.s * 3.1);
      ctx.fillStyle = '#11161D'; ctx.fillRect(p.x - r, p.y - r, r * 2, r * 2);
      ctx.fillStyle = papi[i] === 'W' ? '#FFFFFF' : P.warning;
      ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.72, 0, 7); ctx.fill();
    }
    const ws = VR.runwayPoint(-210, 34), wp = proj(ws.x, ws.y, ws.z);
    if (wp) {
      const hh = Math.max(8, wp.s * 26);
      ctx.strokeStyle = '#E8EEF4'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(wp.x, wp.y); ctx.lineTo(wp.x, wp.y - hh); ctx.stroke();
      const sway = Math.sin(t * 2.4) * 0.24, dir = VR.rad(s.windDir - s.heading) + sway;
      const len = Math.max(7, wp.s * (14 + s.windKt * 0.7));
      ctx.fillStyle = P.orange;
      ctx.beginPath(); ctx.moveTo(wp.x, wp.y - hh);
      ctx.lineTo(wp.x + Math.sin(dir) * len, wp.y - hh + Math.cos(dir) * len * 0.22 + 3);
      ctx.lineTo(wp.x, wp.y - hh + 6); ctx.closePath(); ctx.fill();
      // windsock speaks for itself; wind numbers live in the HUD panel
    }
  } });

  // thermals: amber spiral ribbon + rising chevrons (shape, not colour alone)
  let thermalLabelled = false;
  for (const th of world.thermals) add(th.x, 0, th.z, () => {
    ctx.beginPath();
    let prev = null;
    for (let i = 0; i <= 40; i++) {
      const f = i / 40, a = f * 9 + t * 1.4;
      const p = proj(th.x + Math.cos(a) * th.r * 0.55, 30 + f * (th.top - 30), th.z + Math.sin(a) * th.r * 0.55);
      if (!p || p.x < -80 || p.x > W + 80 || p.y < -80 || p.y > H + 80) { prev = null; continue; }
      if (prev && Math.hypot(p.x - prev.x, p.y - prev.y) > 170) prev = null;
      prev ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y);
      prev = p;
    }
    ctx.strokeStyle = 'rgba(255,183,3,0.6)'; ctx.lineWidth = 2.6; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,225,150,0.9)'; ctx.lineWidth = 1.4; ctx.stroke();
    const top = proj(th.x, th.top * 0.62, th.z);
    if (!thermalLabelled && top && top.d > 650 && top.d < 2600) {
      thermalLabelled = true; pill(ctx, '▲▲ THERMAL +', top.x, top.y, P.thermal);
    }
  });
  // ash clouds: dark dashed-outline blobs (pattern + label, colourblind-safe)
  let ashLabelled = false;
  for (const ac of world.ashClouds) add(ac.x, ac.y, ac.z, p => {
    const r = Math.max(14, p.s * ac.r * 0.8);
    ctx.fillStyle = 'rgba(58,53,59,0.26)';
    for (const [ox, oy, rr] of [[0, 0, 0.62], [-0.5, 0.12, 0.44], [0.52, 0.1, 0.48], [0.05, -0.3, 0.42]]) {
      ctx.beginPath(); ctx.ellipse(p.x + ox * r, p.y + oy * r * 0.6, rr * r, rr * r * 0.52, 0, 0, 7); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(122,106,99,0.55)'; ctx.lineWidth = 1.6; ctx.setLineDash([9, 7]);
    ctx.beginPath(); ctx.ellipse(p.x, p.y, r * 0.94, r * 0.5, 0, 0, 7); ctx.stroke(); ctx.setLineDash([]);
    if (!ashLabelled && p.d > 800 && p.d < 3000) { ashLabelled = true;
      pill(ctx, '✦ ASH CLOUD', p.x, p.y - r * 0.56, '#E8DDD5'); }
  });

  // relay rings: active = solid cyan double ring + beacon; next = dashed soft
  sortie.gates.forEach((g, i) => {
    add(g.x, g.y, g.z, p => {
      const r = Math.max(9, p.s * g.r);
      const done = i < s.gateIdx, active = i === s.gateIdx;
      if (active) { // beacon column so the target reads from anywhere
        const b1 = proj(g.x, 0, g.z), b2 = proj(g.x, g.y + g.r, g.z);
        if (b1 && b2) { ctx.strokeStyle = 'rgba(0,229,255,0.30)'; ctx.lineWidth = 7;
          ctx.beginPath(); ctx.moveTo(b1.x, b1.y); ctx.lineTo(b2.x, b2.y); ctx.stroke(); }
      }
      ctx.save();
      if (active) { // soft halo so the target ring reads at a glance
        const halo = ctx.createRadialGradient(p.x, p.y, r * 0.7, p.x, p.y, r * 1.45);
        halo.addColorStop(0, 'rgba(0,229,255,0)'); halo.addColorStop(0.72, 'rgba(0,229,255,0.20)');
        halo.addColorStop(1, 'rgba(0,229,255,0)');
        ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(p.x, p.y, r * 1.45, 0, 7); ctx.fill();
      }
      ctx.shadowColor = active ? P.gate : 'transparent'; ctx.shadowBlur = active ? 24 : 0;
      ctx.strokeStyle = done ? P.safe : active ? P.gate : 'rgba(125,249,255,0.55)';
      ctx.lineWidth = active ? 8 : 3.4;
      ctx.setLineDash(active || done ? [] : [12, 9]);
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.92)'; ctx.lineWidth = active ? 2.4 : 1.2;
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7); ctx.stroke();
      ctx.strokeStyle = done ? 'rgba(46,204,113,0.7)' : P.gateSoft; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.86, 0, 7); ctx.stroke();
      ctx.restore(); ctx.setLineDash([]);
      if (active) { // slowly rotating tick marks: alive, smooth, readable
        ctx.strokeStyle = P.gate; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
        for (let k = 0; k < 12; k++) {
          const a = t * 0.55 + k * Math.PI / 6;
          ctx.beginPath();
          ctx.moveTo(p.x + Math.cos(a) * r * 1.07, p.y + Math.sin(a) * r * 1.07);
          ctx.lineTo(p.x + Math.cos(a) * r * 1.16, p.y + Math.sin(a) * r * 1.16);
          ctx.stroke();
        }
      }
      // chevrons point through the ring (shape cue)
      ctx.fillStyle = done ? P.safe : P.gate;
      for (const sx of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(p.x + sx * r * 1.14, p.y - 8); ctx.lineTo(p.x + sx * r * 1.3, p.y);
        ctx.lineTo(p.x + sx * r * 1.14, p.y + 8); ctx.closePath(); ctx.fill();
      }
      if (active) pill(ctx, (i + 1) + ' · ' + g.label + ' · ' +
        (Math.hypot(g.x - s.x, g.z - s.z) / 1000).toFixed(1) + ' km', p.x + r * 0.62, p.y + r + 34, '#BFF6FF');
      else if (p.d < 2400 && p.d > 500 && p.x > 80 && p.x < W - 80 && p.y > 150)
        pill(ctx, done ? '✓' : String(i + 1), p.x, p.y - r - 18, done ? P.safe : '#DFFBFF');
    });
  });

  objs.sort((a, b) => b.p.d - a.p.d);
  for (const o of objs) o.fn(o.p);

  // lead indicator to active target (diamond + range), clamped on screen
  const target = s.gateIdx < sortie.gates.length ? sortie.gates[s.gateIdx]
    : { ...VR.threshold(), y: VR.RUNWAY.elev + 26, label: 'RWY 33' };
  const tp = proj(target.x, target.y, target.z);
  const dist = Math.hypot(target.x - s.x, target.z - s.z);
  if (tp) {
    const onScreen = tp.x > 90 && tp.x < W - 90 && tp.y > 120 && tp.y < H - 150;
    const cx = VR.clamp(tp.x, 70, W - 70), cy = VR.clamp(tp.y, 130, H - 130);
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(Math.PI / 4);
    ctx.strokeStyle = P.gate; ctx.lineWidth = 2.6; ctx.strokeRect(-8, -8, 16, 16); ctx.restore();
    // range text only when the target itself is off-screen / on approach:
    // the ring pill already carries it, no duplicate label over the ring
    if (!onScreen || s.gateIdx >= sortie.gates.length)
      pill(ctx, `${target.label} ${(dist / 1000).toFixed(1)} km`, cx, cy + 30, '#DFFBFF');
  }
  return { target, distM: dist };
};

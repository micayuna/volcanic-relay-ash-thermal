// worldBuilder.js — the volcanic island as data: terrain height field and
// the seeded world (trees, village, rocks, boats, clouds, thermals, ash)
// that both the flight physics and the Three.js scene (scene3d.js) read,
// so what you see is exactly what you fly through. No images, no network.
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
// ---- chase camera target (main.js damps toward this every frame) --------
// Offset right + above + behind so the aircraft sits lower-left on a
// diagonal with the ring, runway or volcano ahead of it — never centred
// under the HUD. fov is horizontal radians; scene3d converts per aspect.
VR.makeCam = (s, cockpit, t) => {
  const back = cockpit ? 0 : 25, up = cockpit ? 1.6 : 5.0, side = cockpit ? 0 : 7.0;
  const h = VR.rad(s.heading);
  const fovKick = cockpit ? 0 : VR.clamp((s.speedKt - 105) * 0.0016, 0, 0.09);
  return {
    x: s.x - Math.sin(h) * back + Math.cos(h) * side,
    y: s.y + up,
    z: s.z + Math.cos(h) * back + Math.sin(h) * side,
    heading: s.heading, pitch: s.pitch * 0.55 - (cockpit ? 1 : 4.5),
    roll: s.roll * 0.45, fov: 1.14 + fovKick, t
  };
};

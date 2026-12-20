// shotPresets.js — the four dossier screenshots, as real game states.
// ?shot=01-chase-ring | 02-chase-approach | 03-cockpit-instrument | 04-debrief
// Each preset puts the actual aircraft/world/HUD into that moment (seeded,
// deterministic) — the capture script photographs the running game, and a
// player can open the same URLs to see exactly what the judge sees.
'use strict';
var VR = window.VR;

VR.applyShot = (g, name) => {
  const s = g.s;
  if (name.startsWith('01')) {           // chase: plane + pilot -> cyan ring
    g.startSortie(0, 0);
    Object.assign(g.s, {
      x: 1095, y: 448, z: 1195, heading: 319, pitch: 2, roll: -15,
      speedKt: 98, throttle: 0.74, fuel: 0.8, flaps: 0, gearDown: true,
      gateIdx: 0, gatesHit: 0, time: 34, vs: 1.8, camera: 'chase',
      msg: 'RING 1 · LAGOON GATE — THERMAL AHEAD ▲', msgT: 99
    });
  } else if (name.startsWith('02')) {    // chase approach: runway + PAPI
    g.startSortie(2, 3);
    const p = VR.runwayPoint(-640, -175);
    Object.assign(g.s, {
      x: p.x, y: 108, z: p.z, heading: 340, pitch: -3, roll: 5,
      speedKt: 67, throttle: 0.38, fuel: 0.58, flaps: 2, gearDown: true,
      gateIdx: 2, gatesHit: 2, phase: 'approach', time: 142, vs: -1.9,
      camera: 'chase', msg: 'FINAL RWY 33 — PAPI 2W/2R · XWIND CRAB', msgT: 99
    });
    g.s.papi = ['W', 'W', 'R', 'R'];
  } else if (name.startsWith('03')) {    // cockpit: live instruments
    g.startSortie(1, 2);
    Object.assign(g.s, {
      x: -761, y: 688, z: -27, heading: 41, pitch: 3, roll: -9,
      speedKt: 104, throttle: 0.82, fuel: 0.63, ashLoad: 0.42, flaps: 1,
      gearDown: false, gateIdx: 1, gatesHit: 1, time: 96, vs: 2.4,
      camera: 'cockpit', msg: 'ASH LOAD RISING — PURGE WITH X', msgT: 99
    });
  } else if (name.startsWith('04')) {    // debrief: rank + FINAL CANDIDATE
    g.startSortie(0, 3);
    const p = VR.runwayPoint(60, 3);
    Object.assign(g.s, {
      x: p.x, y: VR.RUNWAY.elev + 2.2, z: p.z, heading: 330, pitch: 0, roll: 0,
      speedKt: 0, throttle: 0, fuel: 0.41, ashLoad: 0.08, flaps: 2,
      gearDown: true, gateIdx: 4, gatesHit: 4, phase: 'approach',
      time: 187, vs: 0, landed: true, onGround: true, mode: 'debrief',
      touchdown: { vsFpm: -214, bankDeg: 3, offsetM: 2, gearDown: true, speedKt: 58, onRunway: true },
      camera: 'chase', msg: '', msgT: 0
    });
    g.s.score = VR.scoreRun(g.s, g.sortie, g.round);
    g.s.best = { total: g.s.score.total, rank: g.s.score.rank, time: 187, isNew: true };
  }
  return g.s;
};
VR.SHOT_NAMES = ['01-chase-ring', '02-chase-approach', '03-cockpit-instrument', '04-debrief'];

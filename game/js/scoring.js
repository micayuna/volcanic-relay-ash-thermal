// scoring.js — debrief maths: every line the pilot sees is earned in flight.
// Rings, time vs par, fuel saved by thermals, ash managed, touchdown quality
// (VS / bank / centreline / gear), damage and touch-and-go bonus -> S/A/B/C.
'use strict';
var VR = window.VR;

VR.scoreRun = (s, sortie, round) => {
  const rows = [];
  const add = (label, pts, max) => rows.push({ label, pts: Math.round(pts), max });
  add(`Relay rings ${s.gatesHit}/${sortie.gates.length}`,
      340 * s.gatesHit / sortie.gates.length, 340);
  add(s.landed ? 'Landing on RWY 33 ✓' : s.crashed ? 'Landing ✗ ' + (s.crashWhy || '') : 'Landing — not completed',
      s.landed ? 240 : 0, 240);
  const td = s.touchdown;
  if (td && td.onRunway) {
    const vsScore = VR.clamp(1 - Math.max(0, -td.vsFpm - 160) / 620, 0, 1);
    const bankScore = VR.clamp(1 - td.bankDeg / 22, 0, 1);
    const lineScore = VR.clamp(1 - td.offsetM / 17, 0, 1);
    add(`Touchdown ${td.vsFpm} fpm · bank ${td.bankDeg}° · ${td.offsetM} m off centre`,
        170 * (vsScore * 0.5 + bankScore * 0.2 + lineScore * 0.3), 170);
    add(td.gearDown ? 'Gear down ✓' : 'Gear-up scrape ✗', td.gearDown ? 60 : 0, 60);
  } else { add('Touchdown quality', 0, 170); add('Gear discipline', 0, 60); }
  add(`Time ${VR.fmtTime(s.time)} vs par ${VR.fmtTime(sortie.parSec)}`,
      110 * VR.clamp(sortie.parSec / Math.max(30, s.time), 0, 1.12) / 1.12, 110);
  add(`Fuel remaining ${Math.round(s.fuel * 100)}% (thermal flying pays)`, 80 * s.fuel, 80);
  add(`Ash load ${Math.round(s.ashLoad * 100)}% at shutdown`, 50 * (1 - s.ashLoad), 50);
  add(`Airframe damage ${Math.round(s.damage * 100)}%`, 50 * (1 - s.damage), 50);
  if (s.touchAndGo) add(`Touch-and-go ×${s.touchAndGo}`, Math.min(40, s.touchAndGo * 20), 40);
  const total = rows.reduce((a, r) => a + r.pts, 0);
  const max = rows.reduce((a, r) => a + r.max, 0);
  const pct = total / max;
  const rank = s.crashed ? 'C' : pct >= 0.86 ? 'S' : pct >= 0.7 ? 'A' : pct >= 0.5 ? 'B' : 'C';
  return { rows, total, max, pct, rank, round: round.n, final: round.n === 4 };
};

VR.fmtTime = sec => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

// Ghost / best time + best score per sortie+round in localStorage.
VR.loadBest = key => { try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; } };
VR.saveBest = (key, s, score) => {
  const prev = VR.loadBest(key);
  const rec = { time: Math.round(s.time), total: score.total, rank: score.rank };
  if (!prev || rec.total > prev.total) {
    try { localStorage.setItem(key, JSON.stringify(rec)); } catch (e) { /* private mode */ }
    return { ...rec, isNew: true };
  }
  return { ...prev, isNew: false };
};

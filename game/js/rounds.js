// rounds.js — sortie definitions + blind-round selector config (rounds 1-4).
// Three sorties, three different jobs for the same bush plane:
//  1 Relay Ring + Thermal   — thread the cyan rings, ride thermals to save fuel
//  2 Ash Courier + Purge    — deliver through the ash plume, purge the intake
//  3 Short-Field Crosswind  — two gates then a gusty short-field landing
// Wind/thermal/ash are seeded per sortie so every pilot flies the same sky;
// rounds 1-4 scale the weather for the four blind judging rounds.
'use strict';
var VR = window.VR;

// Runway 33 on the lagoon strip: threshold, axis and touchdown zone.
VR.RUNWAY = { x: 780, z: 900, heading: 330, len: 640, wid: 36, elev: 14, name: 'RWY 33' };
VR.runwayPoint = (along, side) => {
  const h = VR.rad(VR.RUNWAY.heading);
  const fx = Math.sin(h), fz = -Math.cos(h);       // forward
  const rx = Math.cos(h), rz = Math.sin(h);        // right
  return {
    x: VR.RUNWAY.x + fx * along + rx * (side || 0),
    z: VR.RUNWAY.z + fz * along + rz * (side || 0),
    y: VR.RUNWAY.elev
  };
};
VR.threshold = () => VR.runwayPoint(-VR.RUNWAY.len / 2, 0);

VR.ROUNDS = [
  { n: 1, name: 'ROUND 1', windMul: 0.8, ashMul: 0.7, thermalMul: 1.15, gust: 2, note: 'Calm check-out' },
  { n: 2, name: 'ROUND 2', windMul: 1.0, ashMul: 1.0, thermalMul: 1.0, gust: 4, note: 'Standard weather' },
  { n: 3, name: 'ROUND 3', windMul: 1.25, ashMul: 1.3, thermalMul: 0.9, gust: 7, note: 'Gusty lagoon' },
  { n: 4, name: 'ROUND 4 · FINAL', windMul: 1.45, ashMul: 1.5, thermalMul: 0.85, gust: 10, note: 'Ash & crosswind — FINAL CANDIDATE' }
];

VR.SORTIES = [
  {
    id: 'relay', name: 'SORTIE 1 · RELAY RING + THERMAL', weather: 'Clear Morning',
    job: 'Emergency relay run: thread 4 cyan rings around the volcano, ride the amber thermals to save fuel, then land on RWY 33.',
    seed: 1901, fuel: 0.82, parSec: 210,
    start: { x: 1500, z: 1750, y: 430, heading: 318, speedKt: 96, throttle: 0.72 },
    wind: { dir: 300, kt: 8 },
    gates: [
      { x: 620, z: 620, y: 470, r: 95, label: 'LAGOON GATE' },
      { x: -60, z: -80, y: 560, r: 95, label: 'THERMAL GATE' },
      { x: -820, z: -760, y: 760, r: 100, label: 'CRATER GATE' },
      { x: -1500, z: 240, y: 520, r: 95, label: 'WEST GATE' }
    ]
  },
  {
    id: 'ash', name: 'SORTIE 2 · ASH COURIER + PURGE', weather: 'Ash & Crosswind',
    job: 'Medical courier through the ash plume: ash chokes the intake and cuts power — purge with X, keep speed up, land short.',
    seed: 1902, fuel: 0.74, parSec: 240,
    start: { x: -1900, z: 1250, y: 520, heading: 62, speedKt: 102, throttle: 0.8 },
    wind: { dir: 255, kt: 14 },
    gates: [
      { x: -1150, z: 420, y: 580, r: 95, label: 'ASH EDGE' },
      { x: -420, z: -420, y: 720, r: 95, label: 'PLUME GATE' },
      { x: 420, z: -650, y: 640, r: 95, label: 'CLEAR AIR' },
      { x: 1250, z: 120, y: 500, r: 95, label: 'LAGOON GATE' }
    ]
  },
  {
    id: 'crosswind', name: 'SORTIE 3 · SHORT-FIELD CROSSWIND', weather: 'Gusty Lagoon',
    job: 'Short-field landing check: 2 gates, then crab into a gusty crosswind, PAPI 2W/2R, touch down in the zone and stop.',
    seed: 1903, fuel: 0.66, parSec: 180,
    start: { x: 1750, z: 2050, y: 380, heading: 322, speedKt: 88, throttle: 0.62 },
    wind: { dir: 240, kt: 19 },
    gates: [
      { x: 980, z: 1250, y: 360, r: 90, label: 'DOWNWIND GATE' },
      { x: 1420, z: 520, y: 330, r: 90, label: 'BASE GATE' }
    ]
  }
];

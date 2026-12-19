// hudTypes.js — Volcanic Relay: Ash & Thermal
// Shared palette (exact design tokens), math helpers and the HudTelemetry
// data contract every HUD instrument reads. Keeping telemetry in one typed
// shape means chase HUD, cockpit gauges and the debrief never disagree.
'use strict';
var VR = window.VR = window.VR || {};

VR.PAL = {
  sky: '#1E3A5F', skyMid: '#3E7CB1', haze: '#DCE8F2',
  ash: '#3A353B', ashEdge: '#7A6A63', basalt: '#2B2F36',
  veg: '#2F6B4F', vegLight: '#4C9A68', sand: '#E8D9A8',
  lagoon: '#1B6CA8', lagoonLight: '#35B6D9', sea: '#14507E',
  runway: '#3E434B', runwayMark: '#F4F6F8', amber: '#E5A93C',
  gate: '#00E5FF', gateSoft: '#7DF9FF', thermal: '#FFB703',
  warning: '#FF3B30', safe: '#2ECC71', orange: '#F26430',
  glass: 'rgba(13,19,28,0.72)', glassBorder: 'rgba(226,232,240,0.22)',
  text: '#F8FAFC', label: '#94A3B8'
};

VR.clamp = (v, a, b) => v < a ? a : v > b ? b : v;
VR.lerp = (a, b, t) => a + (b - a) * t;
VR.deg = r => r * 180 / Math.PI;
VR.rad = d => d * Math.PI / 180;
// Shortest signed difference a-b in degrees, -180..180.
VR.angDiff = (a, b) => ((a - b + 540) % 360) - 180;
VR.norm360 = d => ((d % 360) + 360) % 360;
// Deterministic seeded RNG (mulberry32) so wind, thermal and scenery are
// identical for every pilot on a given sortie + round.
VR.rng = seed => {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
};
VR.fmt = (v, w) => String(Math.round(v)).padStart(w || 3, '0');

/**
 * HudTelemetry — the exact contract shape:
 * { airspeedKt, stallSpeedKt, altitudeFt, aglFt, verticalSpeedFpm,
 *   headingDeg, pitchDeg, rollDeg, throttle 0..1, fuel 0..1, ashLoad 0..1,
 *   flapsStage 0|1|2, gearDown, windDirDeg, windSpeedKt,
 *   phase "relay"|"approach"|"debrief",
 *   papiLights ["W"|"R" x4] | null,
 *   activeWarnings Array<"TERRAIN"|"GEAR_UP"|"STALL"|"LOW_FUEL"|"ASH_PURGE"> }
 */
VR.stallSpeedKt = flapsStage => [54, 47, 41][flapsStage] || 54;

VR.makeTelemetry = (s, terrainM) => {
  const altFt = s.y * 3.28084;
  const aglFt = Math.max(0, (s.y - terrainM) * 3.28084);
  const warnings = [];
  if (s.stall) warnings.push('STALL');
  if (aglFt < 420 && s.vs < -2.2 && !s.onGround) warnings.push('TERRAIN');
  if (s.phase === 'approach' && !s.gearDown && aglFt < 900) warnings.push('GEAR_UP');
  if (s.fuel < 0.18) warnings.push('LOW_FUEL');
  if (s.ashLoad > 0.55) warnings.push('ASH_PURGE');
  return {
    airspeedKt: s.speedKt,
    stallSpeedKt: VR.stallSpeedKt(s.flaps),
    altitudeFt: altFt,
    aglFt,
    verticalSpeedFpm: s.vs * 196.85,
    headingDeg: VR.norm360(s.heading),
    pitchDeg: s.pitch,
    rollDeg: s.roll,
    throttle: s.throttle,
    fuel: s.fuel,
    ashLoad: s.ashLoad,
    flapsStage: s.flaps,
    gearDown: s.gearDown,
    windDirDeg: s.windDir,
    windSpeedKt: s.windKt,
    phase: s.mode === 'debrief' ? 'debrief' : s.phase,
    papiLights: s.papi || null,
    activeWarnings: warnings
  };
};

// PAPI: 4 lamps, white = above glidepath, red = below. 2W/2R is on path.
VR.papiFor = glideErrorDeg => {
  if (glideErrorDeg > 0.9) return ['W', 'W', 'W', 'W'];
  if (glideErrorDeg > 0.35) return ['W', 'W', 'W', 'R'];
  if (glideErrorDeg > -0.35) return ['W', 'W', 'R', 'R'];
  if (glideErrorDeg > -0.9) return ['W', 'R', 'R', 'R'];
  return ['R', 'R', 'R', 'R'];
};
VR.WARNING_META = {
  STALL: { icon: '▼', text: 'STALL — NOSE DOWN · POWER' },
  TERRAIN: { icon: '▲', text: 'TERRAIN — PULL UP' },
  GEAR_UP: { icon: '◆', text: 'GEAR UP — PRESS G' },
  LOW_FUEL: { icon: '●', text: 'LOW FUEL — LAND SOON' },
  ASH_PURGE: { icon: '✦', text: 'ASH LOAD HIGH — PURGE X' }
};

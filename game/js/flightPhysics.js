// flightPhysics.js — arcade-realist flight model, fixed-timestep.
// Bank-to-turn, pitch/roll/yaw damping, lift & drag from airspeed/flaps/gear,
// a real stall (nose drop + buffet + warning), dynamic fuel burn, thermal
// lift, ash intake fouling + manual purge, ground effect and touchdown
// physics that judges VS, bank, centreline offset and gear state — a
// gear-up arrival is a scrape with damage, never a mystery crash.
'use strict';
var VR = window.VR;

VR.newFlight = (sortie, round) => ({
  mode: 'flying', phase: 'relay',
  x: sortie.start.x, y: sortie.start.y, z: sortie.start.z,
  heading: sortie.start.heading, pitch: 1, roll: 0,
  speedKt: sortie.start.speedKt, vs: 0, throttle: sortie.start.throttle,
  fuel: sortie.fuel, ashLoad: 0, flaps: 0, gearDown: false, brake: false,
  windDir: sortie.wind.dir, windKt: Math.round(sortie.wind.kt * round.windMul),
  gust: round.gust, gateIdx: 0, gatesHit: 0, time: 0, damage: 0,
  stall: false, buffet: 0, thermalLift: 0, inAsh: false, purgeT: 0,
  onGround: false, landed: false, crashed: false, scrape: false,
  touchAndGo: 0, touchdown: null, papi: null, msg: '', msgT: 0,
  camera: 'chase', paused: false, muted: false, score: null,
  bestKey: `vr-best-${sortie.id}-r${round.n}`
});

// input: {pitch -1..1, roll -1..1, yaw -1..1, throttleDelta, brake}
VR.stepFlight = (s, input, dt, world, sortie, round, events) => {
  if (s.mode !== 'flying' || s.paused) return;
  s.time += dt;
  if (s.msgT > 0) s.msgT -= dt;
  const say = m => { s.msg = m; s.msgT = 3.2; };

  // --- controls: damped pitch/roll, bank makes the turn ------------------
  const speedFactor = VR.clamp(s.speedKt / 85, 0.45, 1.25);
  s.roll += (input.roll * 52 * speedFactor - s.roll) * Math.min(1, dt * 3.4);
  if (!input.roll) s.roll *= Math.pow(0.35, dt);                    // spiral stability
  const stallKt = VR.stallSpeedKt(s.flaps);
  s.stall = s.speedKt < stallKt && !s.onGround;
  if (s.stall) { s.pitch += (-13 - s.pitch) * Math.min(1, dt * 1.8); s.buffet = 1; }
  else {
    s.pitch += input.pitch * 26 * speedFactor * dt;
    if (!input.pitch) s.pitch += (1 - s.pitch) * Math.min(1, dt * 0.55); // trim
    s.buffet = Math.max(0, s.buffet - dt * 2);
  }
  s.pitch = VR.clamp(s.pitch, -24, 22);
  s.heading = VR.norm360(s.heading
    + Math.tan(VR.rad(VR.clamp(s.roll, -58, 58))) * 21 / Math.max(28, s.speedKt) * dt * 57.3
    + input.yaw * 11 * dt);

  // --- throttle, fuel, ash ------------------------------------------------
  s.throttle = VR.clamp(s.throttle + input.throttleDelta, 0, 1);
  if (s.fuel > 0) s.fuel = Math.max(0, s.fuel - dt * (0.0016 + s.throttle * 0.0042));
  const power = s.fuel > 0 ? s.throttle * (1 - s.ashLoad * 0.55) : 0;
  s.inAsh = world.ashClouds.some(a =>
    Math.hypot(s.x - a.x, s.z - a.z) < a.r && Math.abs(s.y - a.y) < 230);
  if (s.inAsh) s.ashLoad = VR.clamp(s.ashLoad + dt * 0.055 * round.ashMul, 0, 1);
  if (s.purgeT > 0) { s.purgeT -= dt; s.ashLoad = Math.max(0, s.ashLoad - dt * 0.34); }

  // --- airspeed: thrust vs drag (flaps/gear) vs gravity -------------------
  const drag = 0.00042 * s.speedKt * s.speedKt * (1 + s.flaps * 0.34 + (s.gearDown ? 0.3 : 0));
  let accel = power * 15.5 - drag - Math.sin(VR.rad(s.pitch)) * 21;
  if (s.onGround) accel -= (input.brake ? 15 : 2.2) + (s.scrape ? 9 : 0);
  s.speedKt = VR.clamp(s.speedKt + accel * dt, 0, 168);

  // --- vertical: lift, sink, thermal, ground effect -----------------------
  s.thermalLift = 0;
  for (const th of world.thermals) {
    const d = Math.hypot(s.x - th.x, s.z - th.z);
    if (d < th.r && s.y < th.top)
      s.thermalLift = Math.max(s.thermalLift, th.lift * round.thermalMul * (1 - d / th.r));
  }
  const terrain = VR.terrainH(s.x, s.z);
  const agl = s.y - terrain;
  const liftSink = s.stall ? -7.5 : -1.15 + s.flaps * 0.32;
  const groundEffect = agl < 16 && !s.onGround ? (16 - agl) * 0.09 : 0;
  const gust = Math.sin(s.time * 1.7 + s.x * 0.004) * s.gust * 0.055;
  s.vs = s.onGround ? 0
    : s.speedKt * 0.514 * Math.sin(VR.rad(s.pitch)) * 0.62 + liftSink
      + s.thermalLift + groundEffect + gust;

  // --- move: forward + wind drift ------------------------------------------
  const h = VR.rad(s.heading), v = s.speedKt * 0.514;
  const windTo = VR.rad(s.windDir + 180);
  s.x += (Math.sin(h) * v + Math.sin(windTo) * s.windKt * 0.31) * dt; // 0.6x arcade wind drift
  s.z += (-Math.cos(h) * v - Math.cos(windTo) * s.windKt * 0.31) * dt;
  s.y += s.vs * dt;
  s.x = VR.clamp(s.x, -3400, 3400); s.z = VR.clamp(s.z, -3400, 3400);
  s.y = Math.min(s.y, 1650);

  // --- gates ---------------------------------------------------------------
  const gate = sortie.gates[s.gateIdx];
  if (gate && Math.hypot(s.x - gate.x, s.y - gate.y, s.z - gate.z) < gate.r) {
    s.gateIdx++; s.gatesHit++;
    events.push('gate');
    if (s.gateIdx >= sortie.gates.length) {
      s.phase = 'approach';
      say('ALL RINGS CLEAR — LAND ON RWY 33 · GEAR G · FLAPS F');
    } else say(`✓ ${gate.label} — NEXT RING AHEAD`);
  }

  // --- PAPI glidepath on approach ------------------------------------------
  const thr = VR.threshold();
  const distThr = Math.hypot(s.x - thr.x, s.z - thr.z);
  if (s.phase === 'approach' && distThr < 2600) {
    const glideDeg = VR.deg(Math.atan2(s.y - VR.RUNWAY.elev, Math.max(60, distThr)));
    s.papi = VR.papiFor(glideDeg - 3.2);
  } else s.papi = null;

  // --- ground contact: landing, touch-and-go, scrape, crash ----------------
  const groundY = Math.max(terrain, 0);
  if (s.y <= groundY + 2.2) {
    const local = VR.runwayLocal(s.x, s.z);
    const onRunway = Math.abs(local.along) < VR.RUNWAY.len / 2 && Math.abs(local.side) < VR.RUNWAY.wid / 2 + 4;
    const aligned = Math.abs(VR.angDiff(s.heading, VR.RUNWAY.heading)) < 26
      || Math.abs(VR.angDiff(s.heading, VR.RUNWAY.heading + 180)) < 26;
    if (!s.onGround) { // the touchdown moment, judged once
      s.touchdown = {
        vsFpm: Math.round(s.vs * 196.85), bankDeg: Math.round(Math.abs(s.roll)),
        offsetM: Math.round(Math.abs(local.side)), gearDown: s.gearDown,
        speedKt: Math.round(s.speedKt), onRunway
      };
      events.push('thud');
      const hard = s.vs < -5.6, steep = Math.abs(s.roll) > 24;
      if (!onRunway && (hard || s.speedKt > 74)) return VR.crash(s, events, 'ROUGH TERRAIN IMPACT');
      if (onRunway && !aligned && s.speedKt > 66) return VR.crash(s, events, 'RUNWAY EXCURSION');
      if (hard || steep) { s.damage = VR.clamp(s.damage + 0.45, 0, 1); say('⚠ HARD TOUCHDOWN — AIRFRAME DAMAGE'); }
      if (!s.gearDown) {
        s.scrape = true; s.damage = VR.clamp(s.damage + 0.3, 0, 1);
        say('⚠ GEAR-UP SCRAPE — BELLY DAMAGE · THROTTLE UP OR STOP');
      } else if (onRunway && s.phase !== 'approach') {
        s.touchAndGo++; say('TOUCH-AND-GO ✓ — CLIMB BACK TO THE RINGS');
      } else if (onRunway) say('TOUCHDOWN ✓ — BRAKE B TO STOP IN THE ZONE');
    }
    s.onGround = true;
    s.y = groundY + 2.2;
    s.pitch += (0 - s.pitch) * Math.min(1, dt * 6);
    s.roll *= Math.pow(0.02, dt);
    // stopped on the runway with the job done = sortie complete
    if (onRunway && s.phase === 'approach' && s.speedKt < 7) {
      s.landed = true; s.mode = 'debrief'; events.push('landed');
    }
    if (s.damage >= 1) return VR.crash(s, events, 'AIRFRAME DAMAGE LIMIT');
  } else if (s.y > groundY + 9) {
    s.onGround = false; s.scrape = false;
  }
  if (s.fuel <= 0 && s.onGround && s.speedKt < 5 && !s.landed)
    return VR.crash(s, events, 'OUT OF FUEL — FORCED LANDING');
};

VR.crash = (s, events, why) => {
  s.crashed = true; s.crashWhy = why; s.mode = 'debrief';
  s.speedKt = 0; events.push('crash');
};

// Manual ash purge: clears the intake over ~2.5 s with a power dip.
VR.purge = s => { if (s.ashLoad > 0.03 && s.purgeT <= 0) { s.purgeT = 2.5; return true; } return false; };

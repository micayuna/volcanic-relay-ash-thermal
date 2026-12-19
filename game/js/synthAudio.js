// synthAudio.js — procedural WebAudio, zero audio files.
// Engine tone follows RPM/throttle, wind rush follows airspeed, gate chime,
// purge whoosh, stall buzzer and touchdown thud are all synthesised.
'use strict';
var VR = window.VR;

VR.createAudio = () => {
  let ctx = null, engine, engineGain, wind, windGain, master;
  const api = { muted: false, started: false };
  api.init = () => {
    if (ctx) { ctx.resume(); return; }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination);
      engine = ctx.createOscillator(); engine.type = 'sawtooth';
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 620;
      engineGain = ctx.createGain(); engineGain.gain.value = 0;
      engine.connect(lp).connect(engineGain).connect(master); engine.start();
      const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      wind = ctx.createBufferSource(); wind.buffer = buf; wind.loop = true;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900;
      windGain = ctx.createGain(); windGain.gain.value = 0;
      wind.connect(bp).connect(windGain).connect(master); wind.start();
      api.started = true;
    } catch (e) { /* audio is a bonus, never a blocker */ }
  };
  api.setMuted = m => { api.muted = m; if (master) master.gain.value = m ? 0 : 0.5; };
  api.update = s => {
    if (!ctx || api.muted) return;
    const rpm = 52 + s.throttle * 118 - s.ashLoad * 26;
    engine.frequency.setTargetAtTime(rpm, ctx.currentTime, 0.08);
    engineGain.gain.setTargetAtTime(s.mode === 'flying' ? 0.05 + s.throttle * 0.075 : 0.015, ctx.currentTime, 0.1);
    windGain.gain.setTargetAtTime(VR.clamp((s.speedKt - 42) / 900, 0, 0.16), ctx.currentTime, 0.12);
  };
  const tone = (f0, f1, dur, type, vol) => {
    if (!ctx || api.muted) return;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(f0, ctx.currentTime);
    o.frequency.exponentialRampToValueAtTime(Math.max(30, f1), ctx.currentTime + dur);
    g.gain.setValueAtTime(vol || 0.16, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    o.connect(g).connect(master); o.start(); o.stop(ctx.currentTime + dur);
  };
  api.chime = () => { tone(880, 880, 0.14, 'sine', 0.16); setTimeout(() => tone(1318, 1318, 0.22, 'sine', 0.16), 110); };
  api.purge = () => tone(1400, 260, 0.85, 'bandpass', 0.1);
  api.buzzer = () => tone(196, 185, 0.32, 'square', 0.07);
  api.thud = () => tone(96, 44, 0.34, 'sine', 0.3);
  api.click = () => tone(660, 660, 0.06, 'triangle', 0.08);
  return api;
};

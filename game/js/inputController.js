// inputController.js — keyboard + mouse, no key conflicts by design:
//   F = flaps 0/1/2 (only flaps)      Shift / Ctrl / Z = throttle up/down
//   W/S or ↑/↓ pitch · A/D or ←/→ roll · Q/E yaw · G gear · B brake
//   X ash purge · C camera chase/cockpit · P pause · M mute · H help
//   R retry sortie · Esc menu · mouse drag = fine steer · wheel = throttle
//   click = buttons / sortie cards / round selector
// The HUD shows which device is live (KEYS / MOUSE / WHEEL chips).
'use strict';
var VR = window.VR;

VR.createInput = (canvas, actions) => {
  const input = {
    keys: new Set(), mouseSteer: { x: 0, y: 0 }, dragging: false,
    wheelDelta: 0, lastDevice: 'KEYS', active: { KEYS: 0, MOUSE: 0, WHEEL: 0 },
    click: null
  };
  const mark = d => { input.lastDevice = d; input.active[d] = performance.now(); };

  addEventListener('keydown', e => {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
    if (e.repeat) return;
    input.keys.add(k); mark('KEYS');
    if (k === 'f') actions.flaps();
    else if (k === 'g') actions.gear();
    else if (k === 'x') actions.purge();
    else if (k === 'c') actions.camera();
    else if (k === 'p') actions.pause();
    else if (k === 'm') actions.mute();
    else if (k === 'h') actions.help();
    else if (k === 'v') actions.quality();
    else if (k === 'r') actions.retry();
    else if (k === 'Escape') actions.menu();
    else if (k === '1' || k === '2' || k === '3') actions.sortie(Number(k) - 1);
    else if (k === 'Enter' || k === ' ') actions.confirm();
  });
  addEventListener('keyup', e => {
    input.keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key);
  });

  const pos = e => { // CSS pixels; main.js maps them into HUD space
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (r.width ? canvas.clientWidth / r.width : 1),
             y: (e.clientY - r.top) * (r.height ? canvas.clientHeight / r.height : 1) };
  };
  canvas.addEventListener('pointerdown', e => {
    input.dragging = true; input.dragFrom = pos(e); input.moved = 0; mark('MOUSE');
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', e => {
    if (!input.dragging) return;
    const p = pos(e);
    const dx = p.x - input.dragFrom.x, dy = p.y - input.dragFrom.y;
    input.moved = Math.max(input.moved || 0, Math.hypot(dx, dy));
    // drag right = bank right, drag up = climb (fine steer, self-centring)
    input.mouseSteer.x = VR.clamp(dx / 190, -1, 1);
    input.mouseSteer.y = VR.clamp(-dy / 170, -1, 1);
    mark('MOUSE');
  });
  canvas.addEventListener('pointerup', e => {
    input.dragging = false; // mouseSteer eases back to centre in sample()
    if ((input.moved || 0) < 7) { input.click = pos(e); actions.click(input.click); }
  });
  canvas.addEventListener('wheel', e => {
    e.preventDefault(); mark('WHEEL');
    input.wheelDelta += e.deltaY < 0 ? 0.045 : -0.045; // scroll up = more power
  }, { passive: false });

  // Fold devices into one flight input each physics tick, smoothed:
  // controls attack fast and release gently, mouse steer self-centres
  // with easing instead of snapping — no jerky steps (v4 smoothness).
  input.smooth = { pitch: 0, roll: 0, yaw: 0 };
  input.sample = dt => {
    const k = input.keys;
    if (!input.dragging) {
      const ease = Math.exp(-dt * 7);
      input.mouseSteer.x *= ease; input.mouseSteer.y *= ease;
    }
    const target = {
      pitch: VR.clamp((k.has('w') || k.has('ArrowUp') ? 1 : 0)
                - (k.has('s') || k.has('ArrowDown') ? 1 : 0) + input.mouseSteer.y, -1, 1),
      roll: VR.clamp((k.has('d') || k.has('ArrowRight') ? 1 : 0)
               - (k.has('a') || k.has('ArrowLeft') ? 1 : 0) + input.mouseSteer.x, -1, 1),
      yaw: (k.has('e') ? 1 : 0) - (k.has('q') ? 1 : 0)
    };
    for (const axis of ['pitch', 'roll', 'yaw']) {
      const rate = Math.abs(target[axis]) > Math.abs(input.smooth[axis]) ? 9 : 6;
      input.smooth[axis] += (target[axis] - input.smooth[axis]) * (1 - Math.exp(-dt * rate));
    }
    let throttleDelta = input.wheelDelta;
    input.wheelDelta = 0;
    if (k.has('Shift')) throttleDelta += dt * 0.55;
    if (k.has('Control') || k.has('z')) throttleDelta -= dt * 0.55;
    return { ...input.smooth, throttleDelta, brake: k.has('b') };
  };
  input.deviceLit = d => performance.now() - input.active[d] < 1600;
  return input;
};

VR.CONTROL_LINES = [
  ['W/S · ↑/↓', 'Pitch'], ['A/D · ←/→', 'Roll / bank-to-turn'],
  ['Q / E', 'Yaw'], ['Shift / Ctrl·Z', 'Throttle up / down'],
  ['F', 'Flaps 0 → 1 → 2'], ['G', 'Gear'], ['B', 'Brake'],
  ['X', 'Ash purge'], ['C', 'Camera chase / cockpit'],
  ['P', 'Pause'], ['M', 'Mute'], ['R', 'Retry sortie'],
  ['Mouse drag', 'Fine steer'], ['Mouse wheel', 'Throttle'],
  ['Click', 'Cards & buttons'], ['Esc', 'Menu'], ['H', 'Help'],
  ['V', 'Graphics Low/Med/High']
];

// scene3d.js — Volcanic Relay v5: real-time 3D scene (Three.js, vendored
// under game/vendor/, MIT licence beside it). The island, runway, rings,
// thermals and ash are built from the same VR.buildWorld data the physics
// flies through; the hero aircraft is a built high-wing bush plane with a
// pilot you can see. Structure follows the house 3D standard: init /
// createWorld / createPlayer / update / setQuality, delta-time animation,
// damped chase camera, ACES tone mapping, PCFSoft shadows and the
// EffectComposer -> UnrealBloom(0.15) -> SMAA -> OutputPass pipeline with
// Low/Medium/High quality tiers (Low drops composer + shadows for phones).
import * as THREE from 'three';
import { EffectComposer, RenderPass, UnrealBloomPass, SMAAPass, OutputPass }
  from '../vendor/three-addons.min.js';

const VR = window.VR, P = VR.PAL;
const rad = VR.rad, clamp = VR.clamp;
let renderer, scene, camera, composer, bloomPass, sun, hemi;
let quality = 'med', ready = false, W = 1280, H = 720;
let plane, prop, propDisc, propRim, gearGroup, flapL, flapR, ailL, ailR, elevator, rudder;
let headGroup, scarfSegs = [], yoke3d, canopyGlass, strobe, beaconLight, landingLight;
let gateGroup = null, gateMeshes = [], gateLabel = null, gateSortieId = '';
let papiMats = [], windsock, lighthouseBeam, plume, plumeSeeds = [];
let thermalPts = [], boats3d = [], birds = [], cloudMesh, seaMat, lagoonMat;
let worldLabels = [];
let gearT = 1, propAngle = 0, labelTimer = 0, lastGateKey = '';
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const std = (color, rough = 0.85, metal = 0.0, extra = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra });
const emis = (color, i = 1.6, extra = {}) =>
  new THREE.MeshStandardMaterial({ color: 0x111111, emissive: color, emissiveIntensity: i, roughness: 0.4, ...extra });

function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
// Tube (strut / leg / arm) between two points.
function tube(a, b, r, material, parent) {
  const dir = V3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const len = dir.length();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 8), material);
  m.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  m.quaternion.setFromUnitVectors(V3(0, 1, 0), dir.normalize());
  m.castShadow = true;
  if (parent) parent.add(m);
  return m;
}
function box(w, h, d, material, x, y, z, parent) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  if (parent) parent.add(m);
  return m;
}
function ball(r, material, x, y, z, parent, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), material);
  m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = true;
  if (parent) parent.add(m);
  return m;
}
// Tapered wing prism: span along X, chord along Z (leading edge -Z),
// simple 6-point airfoil section so the wing has a real leading edge.
function wingMesh(span, chordRoot, chordTip, thick, material) {
  const sec = [[-0.5, 0], [-0.32, 0.5], [0.18, 0.42], [0.5, 0.05], [0.5, -0.12], [-0.1, -0.34]];
  const pos = [], idx = [];
  for (const sx of [-1, 1]) {
    const chord = sx < 0 ? chordTip : chordTip, x = sx * span / 2;
    for (const [cz, cy] of sec) pos.push(x, cy * thick, cz * chord);
  }
  const root = [];
  for (const [cz, cy] of sec) root.push(0, cy * thick, cz * chordRoot);
  // three span stations: left tip, root, right tip
  const stations = [pos.slice(0, 18), root, pos.slice(18, 36)];
  const verts = [];
  for (const st of stations) verts.push(...st);
  const n = sec.length;
  for (let s = 0; s < 2; s++) for (let i = 0; i < n; i++) {
    const a = s * n + i, b = s * n + (i + 1) % n, c = (s + 1) * n + (i + 1) % n, d = (s + 1) * n + i;
    idx.push(a, b, d, b, c, d);
  }
  for (let i = 1; i < n - 1; i++) { idx.push(0, i + 1, i); idx.push(2 * n, 2 * n + i, 2 * n + i + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, material);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
function makeLabel(text, color = '#BFF6FF', front = false) {
  const c = document.createElement('canvas'); c.width = 384; c.height = 84;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: !front }));
  sprite.scale.set(230, 50, 1); sprite.renderOrder = front ? 20 : 5;
  const set = txt => {
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 384, 84);
    ctx.textAlign = 'center';
    let fs = 34; ctx.font = `800 ${fs}px system-ui`;
    while (ctx.measureText(txt).width > 330 && fs > 19) { fs -= 2; ctx.font = `800 ${fs}px system-ui`; }
    const w = Math.min(372, ctx.measureText(txt).width + 44);
    ctx.fillStyle = 'rgba(8,22,36,0.82)';
    ctx.beginPath(); ctx.roundRect(192 - w / 2, 14, w, 56, 28); ctx.fill();
    ctx.strokeStyle = 'rgba(0,229,255,0.75)'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = color; ctx.fillText(txt, 192, 53);
    tex.needsUpdate = true;
  };
  set(text);
  return { sprite, set };
}

// ---------------------------------------------------------------- init ---
function init(canvasGl, world, sortie) {
  renderer = new THREE.WebGLRenderer({ canvas: canvasGl, antialias: true,
    preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xA9D6F0, 2600, 9800);
  camera = new THREE.PerspectiveCamera(58, 16 / 9, 0.4, 17000);
  camera.rotation.order = 'YXZ';
  hemi = new THREE.HemisphereLight(0xBFE0F5, 0x3E6B4A, 0.88);
  scene.add(hemi);
  sun = new THREE.DirectionalLight(0xFFF0D0, 3.0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -85, right: 85, top: 85, bottom: -85, near: 20, far: 620 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.6;
  scene.add(sun); scene.add(sun.target);
  const fill = new THREE.DirectionalLight(0x9FC8E8, 0.5);
  fill.position.set(2400, 1400, 3200); scene.add(fill);

  createSky();
  createWorld(world);
  createPlayer();
  createGates(sortie);

  const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 8 });
  composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  bloomPass = new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), 0.15, 0.7, 0.85);
  composer.addPass(bloomPass);
  composer.addPass(new SMAAPass(W, H));
  composer.addPass(new OutputPass());
  resize(innerWidth, innerHeight);
  setQuality(quality);
  ready = true;
  window.__VR3DReady = true;
  window.__VR3DDebug = { scene, camera, renderer, plane, THREE }; // QA hook
}
function createSky() {
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { sunDir: { value: V3(-0.42, 0.52, -0.74).normalize() } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position);' +
      ' gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `varying vec3 vDir; uniform vec3 sunDir;
      void main(){
        float h = clamp(vDir.y, -0.12, 1.0);
        // authored sRGB (#79C7F2 horizon -> #2F7FC4 -> #1E3A5F zenith), pre-linearised:
        // OutputPass applies ACES + linear->sRGB, raw sRGB values washed out pale grey-blue
        vec3 col = mix(vec3(0.475,0.780,0.949), vec3(0.184,0.498,0.769), smoothstep(-0.02,0.14,h));
        col = mix(col, vec3(0.118,0.227,0.373), smoothstep(0.10,0.42,h));
        col = pow(col, vec3(2.2));
        float s = max(dot(normalize(vDir), sunDir), 0.0);
        col += vec3(1.0,0.88,0.62) * (pow(s, 350.0) * 1.6 + pow(s, 24.0) * 0.28);
        gl_FragColor = vec4(col, 1.0);
      }`
  });
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(12500, 32, 18), skyMat));
}

// ----------------------------------------------------------- createWorld -
function terrainColor(h, x, z, slope) {
  const n = ((Math.sin(x * 0.021 + z * 0.017) + Math.sin(x * 0.007 - z * 0.011)) * 0.25 + 0.5);
  const c = new THREE.Color();
  if (h < -16) c.set('#0E5A8C').lerp(new THREE.Color('#1B7FB8'), n);
  else if (h < 3) c.set('#63D8D2').lerp(new THREE.Color('#17A8C8'), clamp((3 - h) / 19, 0, 1));
  else if (h < 17) c.set('#D9C48C').lerp(new THREE.Color('#A8B06B'), clamp((h - 3) / 14, 0, 1) * (0.4 + n * 0.6));
  else if (h < 300) {
    if (n > 0.86) c.set('#6FA843').lerp(new THREE.Color('#93C04E'), n);
    else c.set('#1B6B3A').lerp(new THREE.Color('#43A85C'), clamp(n * 0.9 + slope * 0.4, 0, 1));
  } else if (h < 430) c.set('#55784A').lerp(new THREE.Color(P.ashEdge), clamp((h - 300) / 130, 0, 1));
  else if (h < 680) c.set(P.ashEdge).lerp(new THREE.Color('#453D40'), clamp((h - 430) / 250, 0, 1));
  else c.set('#332E33').lerp(new THREE.Color('#14181F'), clamp((h - 640) / 200 + slope * 0.5, 0, 1));
  // radial gullies carved into the cone by colour: dark ravine / lit ridge
  if (h > 280) {
    const a = Math.atan2(z - VR.VOLCANO.z, x - VR.VOLCANO.x);
    const gully = Math.sin(a * 26 + Math.sin(h * 0.012) * 1.6);
    c.multiplyScalar(gully > 0.35 ? 0.72 : gully < -0.55 ? 1.22 : 1.0);
  }
  return c;
}
function createWorld(world) {
  const g = new THREE.Group(); scene.add(g);
  // terrain mesh from the physics height field, vertex-coloured
  const EXT = 3200, SEG = 160;
  const tg = new THREE.PlaneGeometry(EXT * 2, EXT * 2, SEG, SEG);
  tg.rotateX(-Math.PI / 2);
  const tp = tg.attributes.position, colors = new Float32Array(tp.count * 3);
  for (let i = 0; i < tp.count; i++) {
    const x = tp.getX(i), z = tp.getZ(i), h = VR.terrainH(x, z);
    tp.setY(i, Math.max(h, -26));
    const slope = clamp(Math.abs(VR.terrainH(x + 38, z) - h) / 60, 0, 1);
    const c = terrainColor(h, x, z, slope);
    colors.set([c.r, c.g, c.b], i * 3);
  }
  tg.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  tg.computeVertexNormals();
  const terrain = new THREE.Mesh(tg, new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.96, metalness: 0 }));
  terrain.receiveShadow = true; g.add(terrain);
  // sea + turquoise lagoon shallows
  seaMat = std('#0F6FA8', 0.16, 0.08); // opaque: transparent sea over terrain breaks depth in MSAA targets
  const sea = new THREE.Mesh(new THREE.CircleGeometry(11500, 48), seaMat);
  sea.rotation.x = -Math.PI / 2; sea.position.y = 0; sea.receiveShadow = true; g.add(sea);
  lagoonMat = std('#22C3E6', 0.22, 0.05, { transparent: true, opacity: 0.5 });
  const lagoon = new THREE.Mesh(new THREE.CircleGeometry(1180, 40), lagoonMat);
  lagoon.rotation.x = -Math.PI / 2; lagoon.position.set(980, 0.5, 1180); g.add(lagoon);

  createRunway(g);
  createVillage(g, world);
  createVegetation(g, world);
  createVolcanoDressing(g);
  createSkyObjects(g, world);
  createThermalsAndAsh(g, world);
}
function createRunway(g) {
  const rw = VR.RUNWAY, grp = new THREE.Group();
  grp.position.set(rw.x, rw.elev, rw.z); grp.rotation.y = -rad(rw.heading);
  g.add(grp);
  const tex = canvasTexture(256, 1024, (ctx, w, h) => {
    ctx.fillStyle = '#3E434B'; ctx.fillRect(0, 0, w, h);
    const rnd = VR.rng(9);
    for (let i = 0; i < 2600; i++) { ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.13)';
      ctx.fillRect(rnd() * w, rnd() * h, 2, 2); }
    ctx.fillStyle = '#E5A93C'; ctx.fillRect(6, 0, 5, h); ctx.fillRect(w - 11, 0, 5, h);
    ctx.fillStyle = '#F4F6F8';
    for (let i = 0; i < 6; i++) { ctx.fillRect(26 + i * 36, 26, 20, 92); ctx.fillRect(26 + i * 36, h - 118, 20, 92); }
    for (let y = 170; y < h - 170; y += 74) ctx.fillRect(w / 2 - 4, y, 8, 42);
    for (const y of [250, 310, h - 330, h - 270]) { ctx.fillRect(52, y, 34, 14); ctx.fillRect(w - 86, y, 34, 14); }
    ctx.font = '900 96px system-ui'; ctx.textAlign = 'center';
    ctx.save(); ctx.translate(w / 2, 238); ctx.fillText('33', 0, 0); ctx.restore();
    ctx.save(); ctx.translate(w / 2, h - 150); ctx.rotate(Math.PI); ctx.fillText('15', 0, 0); ctx.restore();
  });
  const slab = new THREE.Mesh(new THREE.BoxGeometry(rw.wid, 1.2, rw.len),
    [std('#33383F'), std('#33383F'), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }),
     std('#33383F'), std('#33383F'), std('#33383F')]);
  slab.position.y = 0.4; slab.receiveShadow = true; grp.add(slab);
  // grass shoulders + apron with cones, drums, crates
  const shoulder = new THREE.Mesh(new THREE.PlaneGeometry(240, rw.len + 220), std('#57A04E', 1));
  shoulder.rotation.x = -Math.PI / 2; shoulder.position.y = 0.12; shoulder.receiveShadow = true; grp.add(shoulder);
  const apron = box(86, 0.8, 130, std('#565D66', 0.95), 74, 0.3, -120, grp);
  apron.receiveShadow = true;
  const coneMat = std(P.orange, 0.7), white = std('#F4F6F8', 0.7);
  for (let i = 0; i < 7; i++) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(1.5, 3.6, 10), coneMat);
    cone.position.set(38 + (i % 3) * 30, 2.4, -168 + Math.floor(i / 3) * 44);
    cone.castShadow = true; grp.add(cone);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.25, 0.8, 10), white);
    band.position.copy(cone.position); band.position.y -= 0.2; grp.add(band);
  }
  for (let i = 0; i < 5; i++)
    box(5, 5, 5, std(['#B97E04', '#0E7C86', '#C0452F'][i % 3], 0.8), 96 + (i % 2) * 8, 3.2, -84 + i * 9, grp);
  for (let i = 0; i < 4; i++) {
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 6, 12), std(i % 2 ? '#0E7C86' : '#E5A93C', 0.55, 0.3));
    drum.position.set(104, 3.6, -150 + i * 10); drum.castShadow = true; grp.add(drum);
  }
  // edge lights
  const edge = new THREE.InstancedMesh(new THREE.SphereGeometry(0.85, 8, 6), emis('#FFD98A', 2.2), 26);
  const m4 = new THREE.Matrix4(); let ei = 0;
  for (let a = -320; a <= 320; a += 53) for (const sd of [-21, 21]) {
    m4.makeTranslation(sd, 1.8, -a); edge.setMatrixAt(ei++, m4);
  }
  edge.count = ei; grp.add(edge);
  // PAPI: four lamp boxes left of the threshold, colours live from physics
  papiMats = [];
  for (let i = 0; i < 4; i++) {
    box(4.4, 2.6, 3, std('#141A22', 0.7), -30 - i * 7, 1.6, 300, grp);
    const lampMat = emis('#FFFFFF', 3.2);
    const lamp = new THREE.Mesh(new THREE.CircleGeometry(1.55, 16), lampMat);
    lamp.position.set(-30 - i * 7, 1.9, 301.6); grp.add(lamp);
    papiMats.push(lampMat);
  }
  // windsock on its pole
  const ws = new THREE.Group(); ws.position.set(34, 0, 210); grp.add(ws);
  tube([0, 0, 0], [0, 17, 0], 0.32, std('#E8EEF4', 0.5, 0.4), ws);
  windsock = new THREE.Group(); windsock.position.y = 16.4; ws.add(windsock);
  const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 1.7, 11, 10, 1, true),
    std(P.orange, 0.8, 0, { side: THREE.DoubleSide }));
  sock.rotation.x = Math.PI / 2; sock.position.z = -5.5; sock.castShadow = true; windsock.add(sock);
  const sockBand = new THREE.Mesh(new THREE.CylinderGeometry(1.28, 1.52, 2.6, 10, 1, true),
    std('#F4F6F8', 0.8, 0, { side: THREE.DoubleSide }));
  sockBand.rotation.x = Math.PI / 2; sockBand.position.z = -3.4; windsock.add(sockBand);
  // threshold approach lights marching into the lagoon
  for (let i = 1; i <= 5; i++) {
    const p = VR.runwayPoint(-320 - i * 46, 0);
    const lamp = ball(1.1, emis('#BFF6FF', 2.6), p.x, Math.max(3, rw.elev - i * 1.6), p.z, g);
    lamp.castShadow = false;
    tube([p.x, -2, p.z], [p.x, lamp.position.y, p.z], 0.35, std('#3C4C5E', 0.7), g);
  }
}
function createVillage(g, world) {
  // houses: instanced walls + pyramid roofs, painted island colours
  const n = world.houses.length;
  const walls = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), std('#FFFFFF', 0.9), n);
  const roofs = new THREE.InstancedMesh(new THREE.ConeGeometry(0.78, 0.55, 4), std('#FFFFFF', 0.85), n);
  const wallCols = ['#F6E8C8', '#F2C9A0', '#BFE3EA', '#F6D5D5', '#DDEBC8', '#FFF3D6'];
  const roofCols = ['#C0452F', '#0E7C86', '#8A5A33', '#D96C33', '#2F6B4F'];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  world.houses.forEach((hs, i) => {
    const w = hs.s * 1.25, hgt = hs.s * 0.72;
    e.set(0, hs.rot, 0); q.setFromEuler(e);
    m4.compose(V3(hs.x, hs.h + hgt / 2, hs.z), q, V3(w, hgt, w * 0.85));
    walls.setMatrixAt(i, m4); walls.setColorAt(i, new THREE.Color(wallCols[i % wallCols.length]));
    e.set(0, hs.rot + Math.PI / 4, 0); q.setFromEuler(e);
    m4.compose(V3(hs.x, hs.h + hgt + hs.s * 0.26, hs.z), q, V3(w * 1.42, hs.s, w * 1.2));
    roofs.setMatrixAt(i, m4); roofs.setColorAt(i, new THREE.Color(roofCols[i % roofCols.length]));
  });
  walls.castShadow = roofs.castShadow = true; walls.receiveShadow = true;
  g.add(walls, roofs);
  // lighthouse: striped tower, gallery, lamp, rotating beam
  const lh = world.lighthouse, lhH = Math.max(VR.terrainH(lh.x, lh.z), 4);
  const grp = new THREE.Group(); grp.position.set(lh.x, lhH, lh.z); g.add(grp);
  const stripeTex = canvasTexture(128, 256, ctx => {
    for (let i = 0; i < 6; i++) { ctx.fillStyle = i % 2 ? '#F4F6F8' : '#D93A2B'; ctx.fillRect(0, i * 43, 128, 43); }
  });
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 7, 46, 18),
    new THREE.MeshStandardMaterial({ map: stripeTex, roughness: 0.75 }));
  tower.position.y = 23; tower.castShadow = true; grp.add(tower);
  const gallery = new THREE.Mesh(new THREE.CylinderGeometry(6.4, 6.4, 2, 18), std('#22344A', 0.7));
  gallery.position.y = 47; grp.add(gallery);
  ball(3.1, emis('#FFE9A8', 3.4), 0, 50.5, 0, grp);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(5.4, 6, 18), std('#22344A', 0.7));
  roof.position.y = 56; roof.castShadow = true; grp.add(roof);
  lighthouseBeam = new THREE.Mesh(new THREE.ConeGeometry(9, 150, 16, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xFFEDB8, transparent: true, opacity: 0.06,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  lighthouseBeam.rotation.z = Math.PI / 2; lighthouseBeam.position.set(75, 50.5, 0);
  const beamPivot = new THREE.Group(); beamPivot.add(lighthouseBeam); grp.add(beamPivot);
  lighthouseBeam = beamPivot;
  // pier + boats on the lagoon
  const pier = box(9, 1.6, 150, std('#8A6A45', 0.95), 560, 3.2, 1080, g);
  pier.rotation.y = 0.5;
  boats3d = world.boats.map((b, i) => {
    const boat = new THREE.Group(); boat.position.set(b.x, 0.6, b.z); boat.rotation.y = b.rot;
    const hull = box(4.6, 2.2, 15, std(i % 3 ? '#F4F6F8' : '#D96C33', 0.6), 0, 1, 0, boat);
    hull.scale.set(1, 1, 1);
    const bow = new THREE.Mesh(new THREE.ConeGeometry(2.3, 6, 4), hull.material);
    bow.rotation.set(-Math.PI / 2, Math.PI / 4, 0); bow.position.set(0, 1, -10.2); bow.scale.y = 1;
    boat.add(bow);
    tube([0, 2, -1], [0, 17, -1], 0.28, std('#5B4632', 0.8), boat);
    const sailShape = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(0, 13), new THREE.Vector2(7.5, 1)]);
    const sail = new THREE.Mesh(new THREE.ShapeGeometry(sailShape),
      std('#FFFFFF', 0.9, 0, { side: THREE.DoubleSide }));
    sail.position.set(0.2, 2.6, -0.8); sail.rotation.y = Math.PI / 2; boat.add(sail);
    const wake = new THREE.Mesh(new THREE.PlaneGeometry(7, 34),
      new THREE.MeshBasicMaterial({ color: 0xFFFFFF, transparent: true, opacity: 0.22, depthWrite: false }));
    wake.rotation.x = -Math.PI / 2; wake.position.set(0, 0.25, 22); boat.add(wake);
    g.add(boat);
    return { grp: boat, phase: i * 1.7 };
  });
}
function createVegetation(g, world) {
  const trees = world.trees, n = trees.length;
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.32, 0.55, 1, 6), std('#5B4026', 1), n);
  // two canopy shapes so the forest reads as trees, not dark balls:
  // round broadleaf crowns + tall pine cones, bright varied greens
  const isCone = i => i % 5 < 2;
  const nCone = trees.filter((_, i) => isCone(i)).length;
  const rounds = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1),
    std('#FFFFFF', 0.95, 0, { flatShading: true }), n - nCone);
  const cones = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 2.1, 8),
    std('#FFFFFF', 0.95, 0, { flatShading: true }), nCone);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const greens = ['#1E7A3C', '#27A24B', '#3CB54A', '#177245', '#57B93E', '#2E9E5B', '#14663A'];
  let ri = 0, ci = 0;
  trees.forEach((tr, i) => {
    e.set(0, tr.tone * 6.28, 0); q.setFromEuler(e);
    const rl = VR.runwayLocal(tr.x, tr.z);
    const ts = (tr.h > 445 || (Math.abs(rl.side) < 175 && Math.abs(rl.along) < 470)) ? 0.001 : 1;
    m4.compose(V3(tr.x, tr.h + tr.s * 0.26, tr.z), q, V3(1.9 * ts, tr.s * 0.55 * ts, 1.9 * ts));
    trunks.setMatrixAt(i, m4);
    const col = new THREE.Color(tr.tone > 0.995 ? '#E87AA0' : greens[i % greens.length]);
    if (isCone(i)) {
      m4.compose(V3(tr.x, tr.h + tr.s * 0.95, tr.z), q, V3(tr.s * 0.40 * ts, tr.s * 0.62 * ts, tr.s * 0.40 * ts));
      cones.setMatrixAt(ci, m4); cones.setColorAt(ci++, col);
    } else {
      m4.compose(V3(tr.x, tr.h + tr.s * 0.82, tr.z), q, V3(tr.s * 0.54 * ts, tr.s * 0.62 * ts, tr.s * 0.54 * ts));
      rounds.setMatrixAt(ri, m4); rounds.setColorAt(ri++, col);
    }
  });
  rounds.receiveShadow = cones.receiveShadow = true;
  g.add(trunks, rounds, cones);
  const rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0),
    std('#3A4048', 0.95, 0, { flatShading: true }), world.rocks.length);
  world.rocks.forEach((r, i) => {
    e.set(r.s, r.s * 2.1, 0); q.setFromEuler(e);
    m4.compose(V3(r.x, Math.max(r.h, 1), r.z), q, V3(r.s * 0.8, r.s * 0.62, r.s * 0.8));
    rocks.setMatrixAt(i, m4);
  });
  g.add(rocks);
}
function ribbon(points, width, material, lift = 1.6) {
  const pos = [], idx = [];
  points.forEach((p, i) => {
    const q = points[Math.min(i + 1, points.length - 1)], o = points[Math.max(i - 1, 0)];
    let dx = q[0] - o[0], dz = q[1] - o[1]; const l = Math.hypot(dx, dz) || 1;
    dx /= l; dz /= l;
    for (const s of [-1, 1]) {
      const x = p[0] - dz * width * s, z = p[1] + dx * width * s;
      pos.push(x, Math.max(VR.terrainH(x, z), 0.4) + lift, z);
    }
    if (i) { const a = i * 2; idx.push(a - 2, a - 1, a, a - 1, a + 1, a); }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx); geo.computeVertexNormals();
  return new THREE.Mesh(geo, material);
}
function createVolcanoDressing(g) {
  // lava ribbon down the south-east flank + glowing crater pool
  const lavaPts = [];
  for (let i = 0; i <= 16; i++) {
    const f = i / 16;
    lavaPts.push([VR.VOLCANO.x + 90 + f * 640 + Math.sin(f * 9) * 70, VR.VOLCANO.z + 120 + f * 780]);
  }
  g.add(ribbon(lavaPts, 13, emis('#D93A06', 1.0), 2.6));
  g.add(ribbon(lavaPts, 2.6, emis('#FF6A0A', 0.85), 3.4));
  const craterY = VR.terrainH(VR.VOLCANO.x, VR.VOLCANO.z);
  const pool = new THREE.Mesh(new THREE.CircleGeometry(105, 28), emis('#F2540A', 1.5));
  pool.rotation.x = -Math.PI / 2; pool.position.set(VR.VOLCANO.x, craterY + 4, VR.VOLCANO.z);
  g.add(pool);
  // river from the foothills to the lagoon
  const riverPts = [];
  for (let i = 0; i <= 22; i++) {
    const f = i / 22;
    riverPts.push([-420 + f * 850 + Math.sin(f * 7.5) * 150, -330 + f * 1360 + Math.cos(f * 5.2) * 110]); // ends west of RWY 33
  }
  g.add(ribbon(riverPts, 5.5, std('#1E86C4', 0.25, 0.05, { transparent: true, opacity: 0.8 }), 1.5));
  // ash plume: instanced puffs drifting east off the crater
  const rnd = VR.rng(4242);
  plumeSeeds = Array.from({ length: 26 }, () => ({ f: rnd(), ox: rnd() - 0.5, oz: rnd() - 0.5, dark: rnd() > 0.62 }));
  plume = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.27, depthWrite: false }),
    plumeSeeds.length);
  plumeSeeds.forEach((s, i) => plume.setColorAt(i, new THREE.Color(s.dark ? '#4A4248' : '#EDEAE6')));
  g.add(plume);
}
function createSkyObjects(g, world) {
  // cumulus: instanced flattened puffs, lit crowns via instance colour
  const puffs = [];
  const rnd = VR.rng(31);
  for (const c of world.clouds) for (let i = 0; i < 5; i++)
    puffs.push({ x: c.x + (rnd() - 0.5) * c.s * 1.5, y: c.y + 260 + (rnd() - 0.5) * c.s * 0.3,
      z: c.z + (rnd() - 0.5) * c.s * 0.9, s: c.s * (0.42 + rnd() * 0.4), tone: rnd() });
  cloudMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.92 }), puffs.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
  puffs.forEach((p, i) => {
    m4.compose(V3(p.x, p.y, p.z), q, V3(p.s, p.s * 0.34, p.s * 0.72));
    cloudMesh.setMatrixAt(i, m4);
    cloudMesh.setColorAt(i, new THREE.Color(p.tone > 0.5 ? '#FFFFFF' : '#D8E6F2'));
  });
  g.add(cloudMesh);
  // birds circling the lagoon thermal
  birds = [];
  for (let i = 0; i < 7; i++) {
    const bird = new THREE.Group();
    const wingMat = std('#22344A', 0.9, 0, { side: THREE.DoubleSide });
    const wl = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 1.5), wingMat);
    wl.position.x = -2.3; const pl = new THREE.Group(); pl.add(wl); bird.add(pl);
    const wr = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 1.5), wingMat);
    wr.position.x = 2.3; const pr = new THREE.Group(); pr.add(wr); bird.add(pr);
    ball(0.55, wingMat, 0, 0, 0, bird, 0.8, 0.7, 2.2);
    g.add(bird);
    birds.push({ grp: bird, pl, pr, phase: i * 0.9, r: 150 + (i % 3) * 55 });
  }
}
function createThermalsAndAsh(g, world) {
  thermalPts = [];
  for (const th of world.thermals) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(th.r * 0.30, th.r * 0.38, th.top, 24, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xFFB703, transparent: true, opacity: 0.011,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    col.position.set(th.x, th.top / 2, th.z); g.add(col);
    // amber spiral ribbon winding up the column
    const helix = [];
    for (let i = 0; i <= 90; i++) {
      const f = i / 90, a = f * Math.PI * 7;
      helix.push(V3(th.x + Math.cos(a) * th.r * 0.38, 26 + f * (th.top - 40), th.z + Math.sin(a) * th.r * 0.38));
    }
    const spiral = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(helix), 140, 0.8, 6),
      emis('#FFB703', 1.2, { transparent: true, opacity: 0.22 }));
    g.add(spiral);
    const label = makeLabel('▲▲ THERMAL +', '#FFD98A');
    label.sprite.scale.set(132, 29, 1);
    label.sprite.position.set(th.x, th.top * 0.66, th.z); g.add(label.sprite);
    worldLabels.push({ sprite: label.sprite, x: th.x, y: th.top * 0.66, z: th.z });
    // rising spark particles inside the column
    const count = 70, posArr = new Float32Array(count * 3), seeds = [];
    const rnd = VR.rng(th.x | 0);
    for (let i = 0; i < count; i++) seeds.push({ a: rnd() * 6.28, r: (0.15 + rnd() * 0.42) * th.r, f: rnd() });
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
    const pts = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0xFFCF6B, size: 7,
      transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
    g.add(pts);
    thermalPts.push({ th, pts, seeds });
  }
  // ash clouds: dark translucent puffs with a dashed-feel rim of smaller puffs
  const ashPuffs = [];
  const rnd = VR.rng(97);
  for (const ac of world.ashClouds) for (let i = 0; i < 16; i++)
    ashPuffs.push({ x: ac.x + (rnd() - 0.5) * ac.r * 1.5, y: ac.y + (rnd() - 0.5) * 130,
      z: ac.z + (rnd() - 0.5) * ac.r * 1.1, s: ac.r * (0.3 + rnd() * 0.34), dark: rnd() });
  const ash = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.16, depthWrite: false }),
    ashPuffs.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
  ashPuffs.forEach((p, i) => {
    m4.compose(V3(p.x, p.y, p.z), q, V3(p.s, p.s * 0.46, p.s * 0.8));
    ash.setMatrixAt(i, m4);
    ash.setColorAt(i, new THREE.Color(p.dark > 0.5 ? '#3A353B' : '#6E6058'));
  });
  g.add(ash);
  const ashLabel = makeLabel('✦ ASH CLOUD', '#E8DDD5');
  ashLabel.sprite.scale.set(140, 31, 1);
  const ac0 = world.ashClouds[1];
  ashLabel.sprite.position.set(ac0.x, ac0.y + 190, ac0.z); g.add(ashLabel.sprite);
  worldLabels.push({ sprite: ashLabel.sprite, x: ac0.x, y: ac0.y + 190, z: ac0.z });
}
// relay rings for the current sortie: cyan torus + rotating ticks + beacon
function createGates(sortie) {
  if (gateGroup) { scene.remove(gateGroup); }
  gateGroup = new THREE.Group(); scene.add(gateGroup);
  gateMeshes = []; gateSortieId = sortie.id; lastGateKey = '';
  let prev = { x: sortie.start.x, z: sortie.start.z };
  sortie.gates.forEach((gate, i) => {
    const grp = new THREE.Group(); grp.position.set(gate.x, gate.y, gate.z);
    grp.lookAt(gate.x + (gate.x - prev.x), gate.y, gate.z + (gate.z - prev.z));
    prev = gate;
    const ringMat = emis(P.gate, 2.0);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(gate.r, 2.6, 12, 56), ringMat);
    grp.add(ring);
    const inner = new THREE.Mesh(new THREE.TorusGeometry(gate.r * 0.86, 1.1, 8, 48),
      emis('#BFF6FF', 1.4, { transparent: true, opacity: 0.8 }));
    grp.add(inner);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(gate.r, 7.5, 10, 48),
      new THREE.MeshBasicMaterial({ color: 0x00E5FF, transparent: true, opacity: 0.14,
        blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    grp.add(halo);
    const ticks = new THREE.Group(); grp.add(ticks);
    const tickMat = emis(P.gate, 1.8);
    for (let k = 0; k < 12; k++) {
      const a = k / 12 * Math.PI * 2;
      const tick = box(2.1, gate.r * 0.085, 2.1, tickMat,
        Math.cos(a) * gate.r * 1.12, Math.sin(a) * gate.r * 1.12, 0, ticks);
      tick.rotation.z = a - Math.PI / 2; tick.castShadow = false;
    }
    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 4, gate.y, 10, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x00E5FF, transparent: true, opacity: 0.1,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    beacon.position.set(gate.x, gate.y / 2, gate.z); gateGroup.add(beacon);
    gateGroup.add(grp);
    gateMeshes.push({ grp, ringMat, tickMat, ticks, halo, beacon, gate, i });
  });
  gateLabel = makeLabel('', '#BFF6FF', true);
  gateGroup.add(gateLabel.sprite);
}

// ---------------------------------------------------------- createPlayer -
const YEL = () => std('#F6C90E', 0.38, 0.08, { emissive: '#7A5800', emissiveIntensity: 0.22 });
const TEALM = () => std('#0E7C86', 0.45, 0.08);
function latheSection(profile, phiStart, phiLength, material) {
  const pts = profile.map(([z, r]) => new THREE.Vector2(Math.max(r, 0.01), z));
  const geo = new THREE.LatheGeometry(pts, 30, phiStart, phiLength);
  geo.rotateX(Math.PI / 2); // lathe axis Y -> fuselage axis Z (nose -Z)
  const m = new THREE.Mesh(geo, material);
  m.scale.set(0.9, 1.06, 1); m.castShadow = true; m.receiveShadow = true;
  return m;
}
function garudaTexture() {
  return canvasTexture(160, 160, ctx => {
    ctx.translate(80, 84); ctx.fillStyle = '#F2B705';
    for (const m of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(0, 4); ctx.quadraticCurveTo(m * 34, -26, m * 64, -34);
      ctx.quadraticCurveTo(m * 38, -8, m * 56, -4);
      ctx.quadraticCurveTo(m * 30, 4, m * 43, 17);
      ctx.quadraticCurveTo(m * 17, 17, 0, 21); ctx.closePath(); ctx.fill();
    }
    ctx.beginPath();
    ctx.moveTo(0, -34); ctx.quadraticCurveTo(13, -13, 8, 17);
    ctx.lineTo(0, 34); ctx.lineTo(-8, 17);
    ctx.quadraticCurveTo(-13, -13, 0, -34); ctx.fill();
    ctx.fillStyle = '#B97E04'; ctx.beginPath(); ctx.arc(0, -28, 9, 0, 7); ctx.fill();
  });
}
function panelTexture() {
  return canvasTexture(512, 288, ctx => {
    ctx.fillStyle = '#141D29'; ctx.fillRect(0, 0, 512, 288);
    const gauge = (x, y, r, title, frac, col) => {
      ctx.fillStyle = '#0A0F16'; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
      ctx.strokeStyle = '#43566B'; ctx.lineWidth = 4; ctx.stroke();
      for (let i = 0; i <= 10; i++) {
        const a = Math.PI * 0.75 + i / 10 * Math.PI * 1.5;
        ctx.strokeStyle = '#C7D3E0'; ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8);
        ctx.lineTo(x + Math.cos(a) * r * 0.94, y + Math.sin(a) * r * 0.94); ctx.stroke();
      }
      const a = Math.PI * 0.75 + frac * Math.PI * 1.5;
      ctx.strokeStyle = col || '#F8FAFC'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * r * 0.78, y + Math.sin(a) * r * 0.78); ctx.stroke();
      ctx.fillStyle = '#E5A93C'; ctx.beginPath(); ctx.arc(x, y, 6, 0, 7); ctx.fill();
      ctx.fillStyle = '#94A3B8'; ctx.font = '700 17px system-ui'; ctx.textAlign = 'center';
      ctx.fillText(title, x, y + r + 24);
    };
    gauge(78, 92, 56, 'AIRSPEED', 0.58); gauge(218, 92, 56, 'ATTITUDE', 0.5, '#E5A93C');
    gauge(358, 92, 56, 'ALTITUDE', 0.34); gauge(472, 92, 40, 'HDG', 0.88);
    gauge(120, 224, 40, 'VERT SPD', 0.62, '#2ECC71'); gauge(252, 224, 40, 'RPM', 0.74);
    gauge(384, 224, 40, 'FUEL', 0.8, '#2ECC71');
    ctx.fillStyle = '#FF3B30'; ctx.fillRect(18, 258, 60, 18);
    ctx.fillStyle = '#E5A93C'; ctx.fillRect(88, 258, 60, 18);
    ctx.fillStyle = '#2ECC71'; ctx.fillRect(158, 258, 60, 18);
  });
}
function createPilot(parent) {
  const skin = std('#E8B48C', 0.65), jacket = std('#C65A21', 0.85);
  const px = -0.4; // left seat
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.36, 0.52, 6, 14), jacket);
  torso.position.set(px, 0.52, 0.3); torso.rotation.x = -0.14;
  torso.scale.set(1.12, 1, 0.82); torso.castShadow = true; parent.add(torso);
  box(0.62, 0.16, 0.1, std('#8A3D14', 0.9), px, 0.62, -0.02, parent); // harness strap
  const strap = box(0.13, 0.72, 0.06, std('#3A2A1E', 0.9), px - 0.12, 0.58, -0.03, parent);
  strap.rotation.z = 0.5;
  // arms: upper + forearm to hands gripping the yoke
  for (const [sx, handX] of [[-1, px - 0.27], [1, px + 0.27]]) {
    const shoulder = [px + sx * 0.42, 0.86, 0.24], elbow = [px + sx * 0.52, 0.42, -0.28];
    tube(shoulder, elbow, 0.13, jacket, parent);
    tube(elbow, [handX, 0.52, -1.18], 0.105, jacket, parent);
    ball(0.115, skin, handX, 0.52, -1.2, parent);
  }
  // legs to rudder pedals
  for (const sx of [-1, 1]) {
    tube([px + sx * 0.2, 0.02, 0.28], [px + sx * 0.24, -0.12, -0.62], 0.15, std('#3E4A5A', 0.9), parent);
    tube([px + sx * 0.24, -0.12, -0.62], [px + sx * 0.22, -0.52, -1.28], 0.11, std('#3E4A5A', 0.9), parent);
    box(0.17, 0.12, 0.42, std('#2A2018', 0.85), px + sx * 0.22, -0.56, -1.42, parent);
  }
  // head with a face: eyes, brows, nose, mouth, ears — identity, not a ball
  headGroup = new THREE.Group(); headGroup.position.set(px, 1.36, 0.3); headGroup.scale.setScalar(1.26); parent.add(headGroup);
  ball(0.345, skin, 0, 0, 0, headGroup, 0.92, 1.06, 0.98);
  ball(0.085, skin, 0, -0.03, -0.34, headGroup, 0.8, 1.1, 0.9);            // nose
  for (const sx of [-1, 1]) {
    ball(0.078, std('#FFFFFF', 0.35), sx * 0.13, 0.07, -0.295, headGroup);  // eye white
    ball(0.04, std('#1E2A38', 0.3), sx * 0.13, 0.07, -0.362, headGroup);   // pupil
    const brow = box(0.15, 0.04, 0.035, std('#3A2A1E', 0.9), sx * 0.135, 0.19, -0.31, headGroup);
    brow.rotation.z = sx * -0.18;
    ball(0.095, skin, sx * 0.32, -0.02, 0.02, headGroup, 0.45, 0.85, 0.7); // ear
    ball(0.09, std('#E89A7A', 0.8), sx * 0.21, -0.13, -0.27, headGroup, 1, 0.7, 0.45); // cheek
  }
  const mouth = box(0.14, 0.032, 0.03, std('#9C4A38', 0.8), 0, -0.2, -0.325, headGroup);
  mouth.rotation.x = 0.2;
  // leather helmet cap + ear cups + goggles pushed up on the forehead
  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.395, 24, 16, 0, Math.PI * 2, 0, 1.92), std('#8A4A24', 0.7));
  helmet.position.set(0, 0.07, 0.045); helmet.scale.set(0.94, 1.02, 1.0);
  helmet.rotation.x = 0.32; helmet.castShadow = true; headGroup.add(helmet);
  for (const sx of [-1, 1]) {
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.1, 14), std('#243447', 0.7));
    cup.rotation.z = Math.PI / 2; cup.position.set(sx * 0.34, -0.03, 0.03); headGroup.add(cup);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.07, 16),
      std('#F2A93B', 0.15, 0.25, { transparent: true, opacity: 0.82 }));
    lens.rotation.x = Math.PI / 2 - 0.5; lens.position.set(sx * 0.14, 0.3, -0.3); headGroup.add(lens);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.028, 8, 18), std('#3A2A1E', 0.7));
    rim.position.copy(lens.position); rim.rotation.x = -0.5; headGroup.add(rim);
  }
  const strapTop = new THREE.Mesh(new THREE.TorusGeometry(0.37, 0.045, 8, 24), std('#3A2A1E', 0.85));
  strapTop.position.set(0, 0.16, 0.02); strapTop.rotation.x = Math.PI / 2 - 0.42; headGroup.add(strapTop);
  tube([-0.3, -0.12, -0.1], [0, -0.42, -0.16], 0.03, std('#3A2A1E', 0.85), headGroup); // chin strap
  // red scarf: neck wrap + fluttering tail segments behind
  const scarfMat = std('#D93A2B', 0.9);
  const wrapScarf = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.115, 10, 22), scarfMat);
  wrapScarf.position.set(0, -0.36, 0.04); wrapScarf.rotation.x = Math.PI / 2 - 0.25;
  wrapScarf.castShadow = true; headGroup.add(wrapScarf);
  scarfSegs = [];
  let parentSeg = headGroup, segPos = [0.1, -0.4, 0.3];
  for (let i = 0; i < 4; i++) {
    const seg = new THREE.Group(); seg.position.set(...segPos); parentSeg.add(seg);
    const cloth = box(0.44 - i * 0.04, 0.07, 0.62, scarfMat, 0, 0, 0.31, seg);
    cloth.castShadow = true;
    scarfSegs.push(seg); parentSeg = seg; segPos = [0, 0, 0.6];
  }
}
function createPlayer() {
  plane = new THREE.Group(); plane.rotation.order = 'YXZ'; scene.add(plane);
  const yellow = YEL(), teal = TEALM(), dark = std('#22344A', 0.7);
  // fuselage in three lathed sections: cowl, cabin tub (glass above), tail cone
  plane.add(latheSection([[-4.7, 0.16], [-4.55, 0.6], [-4.1, 0.86], [-3.4, 0.98], [-2.6, 1.0], [-1.75, 0.99]], 0, Math.PI * 2, yellow));
  plane.add(latheSection([[-1.8, 0.99], [-0.6, 1.0], [0.4, 0.97], [0.95, 0.93]], -Math.PI / 2, Math.PI, yellow));
  plane.add(latheSection([[0.9, 0.93], [1.8, 0.8], [2.8, 0.62], [3.8, 0.44], [4.6, 0.3], [4.95, 0.15]], 0, Math.PI * 2, yellow));
  canopyGlass = latheSection([[-1.78, 1.0], [-0.6, 1.01], [0.4, 0.98], [0.95, 0.94]], Math.PI / 2, Math.PI,
    std('#BFE6F2', 0.08, 0.15, { transparent: true, opacity: 0.21, side: THREE.DoubleSide, depthWrite: false }));
  canopyGlass.castShadow = false; canopyGlass.renderOrder = 6; plane.add(canopyGlass);
  // cabin frame: roof strip under the wing + pillars
  box(1.15, 0.13, 2.7, yellow, 0, 1.04, -0.42, plane);
  for (const sx of [-1, 1]) {
    tube([sx * 0.86, -0.05, -1.72], [sx * 0.52, 1.0, -1.5], 0.07, yellow, plane);
    tube([sx * 0.85, -0.05, 0.88], [sx * 0.5, 0.98, 0.68], 0.07, yellow, plane);
    tube([sx * 0.89, 0.02, -0.35], [sx * 0.62, 1.02, -0.35], 0.055, yellow, plane);
    // teal cheatline sweeping along the flank
    const linePts = [[sx * 0.8, -0.32, -3.6], [sx * 0.9, -0.22, -2.2], [sx * 0.91, -0.14, -0.6],
      [sx * 0.84, -0.05, 1.0], [sx * 0.62, 0.06, 2.6], [sx * 0.4, 0.14, 3.9]]
      .map(p => V3(...p));
    const cheat = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(linePts), 32, 0.075, 8), teal);
    cheat.scale.x = 0.55; plane.add(cheat);
    // door outline + handle on the cabin side
    ball(0.05, dark, sx * 0.94, -0.12, 0.05, plane);
  }
  // interior: floor, seats, instrument panel with drawn gauges, yoke
  box(1.5, 0.1, 2.7, std('#3A4450', 0.95), 0, -0.58, -0.4, plane);
  for (const sx of [-0.4, 0.42]) {
    box(0.66, 0.18, 0.66, std('#7A4A2E', 0.9), sx, -0.28, 0.42, plane);
    const back = box(0.66, 1.0, 0.16, std('#7A4A2E', 0.9), sx, 0.22, 0.78, plane);
    back.rotation.x = 0.16;
  }
  const panelMats = [dark, dark, dark, dark,
    new THREE.MeshStandardMaterial({ map: panelTexture(), roughness: 0.6 }), dark];
  const panel = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.92, 0.16), panelMats);
  panel.position.set(0, 0.42, -1.6); panel.rotation.x = -0.14; plane.add(panel);
  box(1.66, 0.1, 0.5, std('#0D141F', 0.9), 0, 0.92, -1.62, plane); // glareshield
  yoke3d = new THREE.Group(); yoke3d.position.set(-0.4, 0.52, -1.2); plane.add(yoke3d);
  tube([0, -0.05, 0.34], [0, 0, 0], 0.05, dark, yoke3d);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.045, 8, 22, Math.PI * 1.25), dark);
  rim.rotation.z = Math.PI * 0.87; yoke3d.add(rim);
  tube([-0.27, 0.02, 0], [0.27, 0.02, 0], 0.04, dark, yoke3d);
  createPilot(plane);
  // high wing on the cabin roof, teal tips, flaps + ailerons hinged
  const wingMat = std('#F6C90E', 0.38, 0.08, { emissive: '#8A6400', emissiveIntensity: 0.42 });
  const wing = wingMesh(13.6, 2.0, 1.55, 0.26, wingMat);
  wing.position.set(0, 1.62, -1.05); plane.add(wing);
  for (const sx of [-1, 1]) {
    const tip = box(1.15, 0.2, 1.48, teal, sx * 6.28, 1.64, -1.05, plane);
    tip.rotation.z = sx * 0.02;
    ball(0.11, emis(sx < 0 ? '#FF3B30' : '#2ECC71', 3), sx * 6.82, 1.62, -1.05, plane);
    // V-struts: lower longeron up to two wing hardpoints + jury strut
    tube([sx * 0.7, -0.62, -0.7], [sx * 3.15, 1.5, -1.62], 0.065, dark, plane);
    tube([sx * 0.7, -0.62, -0.7], [sx * 3.15, 1.5, -0.5], 0.065, dark, plane);
    tube([sx * 3.15, 1.52, -1.06], [sx * 3.15, 1.06, -1.06], 0.035, dark, plane);
  }
  const hinge = (x, w, chord) => {
    const grp = new THREE.Group(); grp.position.set(x, 1.6, -0.14); plane.add(grp);
    box(w, 0.09, chord, wingMat, 0, 0, chord / 2, grp);
    return grp;
  };
  flapL = hinge(-1.55, 2.5, 0.46); flapR = hinge(1.55, 2.5, 0.46);
  ailL = hinge(-4.85, 3.1, 0.42); ailR = hinge(4.85, 3.1, 0.42);
  for (const sx of [-1, 1]) { // aileron/flap hinge lines on the wing top
    const hingeLine = box(5.6, 0.03, 0.07, std('#8A6A00', 0.7), sx * 3.35, 1.76, -0.16, plane);
    hingeLine.castShadow = false;
  }
  box(1.3, 0.04, 1.7, std('#2A2F36', 0.9), 0, 1.77, -1.05, plane); // root walkway
  const fuelCap = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.06, 14), dark);
  fuelCap.position.set(2.1, 1.78, -1.2); plane.add(fuelCap);
  tube([-3.4, 1.48, -1.7], [-3.4, 1.06, -1.95], 0.035, dark, plane); // pitot
  landingLight = emis('#FFE9A8', 2.6);
  const ll = new THREE.Mesh(new THREE.CircleGeometry(0.17, 14), landingLight);
  ll.position.set(-2.2, 1.6, -2.06); ll.rotation.y = Math.PI; plane.add(ll);
  // tail: fin + rudder, stabiliser + elevator, small Garuda emblem on fin
  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0); finShape.quadraticCurveTo(0.3, 1.5, 0.85, 1.86);
  finShape.quadraticCurveTo(1.5, 1.7, 1.72, 0.9); finShape.lineTo(1.78, 0); finShape.closePath();
  const fin = new THREE.Mesh(new THREE.ExtrudeGeometry(finShape, { depth: 0.17, bevelEnabled: false }), teal);
  fin.rotation.y = -Math.PI / 2; fin.position.set(0.085, 0.28, 3.05);
  fin.castShadow = true; plane.add(fin);
  rudder = new THREE.Group(); rudder.position.set(0, 0.3, 4.78); plane.add(rudder);
  const rudShape = new THREE.Shape();
  rudShape.moveTo(0, 0); rudShape.lineTo(0.06, 1.45); rudShape.quadraticCurveTo(0.5, 1.25, 0.62, 0.5);
  rudShape.lineTo(0.66, 0); rudShape.closePath();
  const rud = new THREE.Mesh(new THREE.ExtrudeGeometry(rudShape, { depth: 0.14, bevelEnabled: false }), yellow);
  rud.rotation.y = -Math.PI / 2; rud.position.x = 0.07; rud.castShadow = true; rudder.add(rud);
  const stab = wingMesh(4.7, 0.98, 0.76, 0.14, yellow);
  stab.position.set(0, 0.44, 4.32); plane.add(stab);
  for (const sx of [-1, 1]) box(0.72, 0.07, 0.7, teal, sx * 2.08, 0.45, 4.32, plane);
  elevator = new THREE.Group(); elevator.position.set(0, 0.44, 4.8); plane.add(elevator);
  box(4.3, 0.08, 0.42, yellow, 0, 0, 0.21, elevator);
  const garudaTex = garudaTexture();
  for (const sx of [-1, 1]) {
    const emblem = new THREE.Mesh(new THREE.PlaneGeometry(1.08, 1.08),
      new THREE.MeshStandardMaterial({ map: garudaTex, transparent: true, roughness: 0.5 }));
    emblem.position.set(sx * 0.105, 1.18, 3.95); emblem.rotation.y = sx * Math.PI / 2;
    plane.add(emblem);
    const regTex = canvasTexture(256, 64, ctx => {
      ctx.clearRect(0, 0, 256, 64); ctx.fillStyle = '#17324E';
      ctx.font = '900 46px system-ui'; ctx.textAlign = 'center'; ctx.fillText('VR-19', 128, 47);
    });
    const reg = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 0.39),
      new THREE.MeshStandardMaterial({ map: regTex, transparent: true, roughness: 0.6 }));
    reg.position.set(sx * 0.68, 0.02, 2.35); reg.rotation.y = sx * Math.PI / 2;
    plane.add(reg);
  }
  strobe = emis('#FFFFFF', 0.4);
  ball(0.09, strobe, 0, 0.42, 5.42, plane);
  beaconLight = emis('#FF3B30', 1.2);
  ball(0.1, beaconLight, 0, 2.22, 3.9, plane);
  // cowl intakes, exhaust, spinner + spinning propeller with blur disc
  for (const sx of [-1, 1]) {
    const intake = new THREE.Mesh(new THREE.CircleGeometry(0.21, 16), std('#10161F', 0.9));
    intake.position.set(sx * 0.4, -0.2, -4.63); intake.rotation.y = Math.PI; plane.add(intake);
  }
  tube([0.55, -0.72, -3.7], [0.78, -1.0, -3.15], 0.09, std('#5B4632', 0.7, 0.4), plane);
  const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.8, 18), std('#F4F6F8', 0.35, 0.15));
  spinner.rotation.x = -Math.PI / 2; spinner.position.set(0, 0, -4.95); spinner.castShadow = true;
  plane.add(spinner);
  prop = new THREE.Group(); prop.position.set(0, 0, -4.82); plane.add(prop);
  for (const sy of [-1, 1]) {
    const blade = box(0.24, 1.95, 0.09, std('#33465E', 0.55), 0, sy * 1.08, 0, prop);
    blade.rotation.y = 0.42;
    box(0.33, 0.38, 0.1, yellow, 0, sy * 1.9, 0, prop).rotation.y = 0.42;
  }
  propDisc = new THREE.Mesh(new THREE.CircleGeometry(2.12, 40),
    new THREE.MeshBasicMaterial({ color: 0xEAF2FA, transparent: true, opacity: 0.1,
      depthWrite: false, side: THREE.DoubleSide }));
  propDisc.position.set(0, 0, -4.86); propDisc.renderOrder = 4; plane.add(propDisc);
  propRim = new THREE.Mesh(new THREE.TorusGeometry(2.12, 0.02, 6, 48),
    new THREE.MeshBasicMaterial({ color: 0xFFFFFF, transparent: true, opacity: 0.16, depthWrite: false }));
  propRim.position.copy(propDisc.position); plane.add(propRim);
  // taildragger gear: sprung legs, wheel pants, tail wheel (retracts as one)
  gearGroup = new THREE.Group(); plane.add(gearGroup);
  for (const sx of [-1, 1]) {
    tube([sx * 0.62, -0.6, -0.5], [sx * 1.18, -1.74, -0.32], 0.09, dark, gearGroup);
    tube([sx * 0.28, -0.78, -1.25], [sx * 1.18, -1.74, -0.32], 0.06, dark, gearGroup);
    tube([sx * 0.62, -0.6, 0.35], [sx * 1.18, -1.74, -0.32], 0.06, dark, gearGroup);
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.21, 12, 22), std('#141A22', 0.95));
    wheel.rotation.y = Math.PI / 2; wheel.position.set(sx * 1.18, -1.78, -0.32);
    wheel.castShadow = true; gearGroup.add(wheel);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.3, 14), std('#C7D3E0', 0.4, 0.5));
    hub.rotation.z = Math.PI / 2; hub.position.copy(wheel.position); gearGroup.add(hub);
    ball(0.58, teal, sx * 1.18, -1.58, -0.32, gearGroup, 0.42, 0.66, 1.25); // wheel pant
  }
  tube([0, -0.12, 4.5], [0, -1.02, 4.82], 0.06, dark, gearGroup);
  const tailWheel = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.12, 10, 18), std('#141A22', 0.95));
  tailWheel.rotation.y = Math.PI / 2; tailWheel.position.set(0, -1.12, 4.86);
  tailWheel.castShadow = true; gearGroup.add(tailWheel);
  // antenna mast + wire to the fin, cabin step
  tube([0, 1.1, 0.95], [0, 1.72, 1.05], 0.03, dark, plane);
  const wire = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([V3(0, 1.7, 1.05), V3(0, 2.05, 3.85)]),
    new THREE.LineBasicMaterial({ color: 0x22344A }));
  plane.add(wire);
  box(0.5, 0.07, 0.34, dark, -0.95, -1.05, 0.15, plane);
}

// ---------------------------------------------------------------- update -
function update(s, cam, sortie, t, dt, inp) {
  if (!ready) return;
  if (sortie.id !== gateSortieId) createGates(sortie);
  const buffet = s.buffet ? Math.sin(t * 46) * 0.012 : 0;
  const groundAtt = s.onGround ? 0.15 : 0; // taildragger sits nose-up parked
  plane.position.set(s.x, s.y + buffet * 8, s.z);
  plane.rotation.set(rad(s.pitch) + groundAtt, -rad(s.heading), -rad(s.roll));
  // propeller, control surfaces, gear, scarf, lights — all delta-time driven
  propAngle += dt * (3 + s.throttle * 58) * (s.speedKt > 2 || s.throttle > 0.03 ? 1 : 0.12);
  prop.rotation.z = propAngle;
  const inCockpit = s.camera === 'cockpit' && s.mode === 'flying';
  propDisc.material.opacity = inCockpit ? 0.05 + s.throttle * 0.1 : 0.012 + s.throttle * 0.03;
  propRim.material.opacity = inCockpit ? 0.34 : 0.1;
  const rollIn = inp ? inp.roll : 0, pitchIn = inp ? inp.pitch : 0, yawIn = inp ? inp.yaw : 0;
  ailL.rotation.x = -rollIn * 0.42; ailR.rotation.x = rollIn * 0.42;
  flapL.rotation.x = flapR.rotation.x = s.flaps * 0.34;
  elevator.rotation.x = -pitchIn * 0.45 - (s.onGround ? 0.12 : 0);
  rudder.rotation.y = yawIn * 0.5;
  yoke3d.rotation.z = -rollIn * 0.65;
  gearT += clamp((s.gearDown ? 1 : 0) - gearT, -dt * 0.9, dt * 0.9);
  gearGroup.position.y = (1 - gearT) * 1.15;
  gearGroup.rotation.x = (1 - gearT) * -0.55;
  gearGroup.visible = gearT > 0.03;
  landingLight.emissiveIntensity = s.gearDown ? 3.2 : 0.5;
  strobe.emissiveIntensity = (t % 1.15) < 0.07 ? 6 : 0.25;
  beaconLight.emissiveIntensity = 1.1 + Math.sin(t * 5.2) * 1.0;
  const flutter = 0.35 + s.speedKt / 130;
  scarfSegs.forEach((seg, i) => {
    seg.rotation.y = Math.sin(t * 9 - i * 1.15) * 0.34 * flutter;
    seg.rotation.x = -0.1 + Math.sin(t * 7.3 - i * 0.9) * 0.2 * flutter + (s.onGround ? 0.55 : 0);
  });
  // pilot looks toward the next ring / runway, head turning inside the glass
  const target = s.gateIdx < sortie.gates.length ? sortie.gates[s.gateIdx] : VR.threshold();
  const bearing = VR.norm360(VR.deg(Math.atan2(target.x - s.x, -(target.z - s.z))));
  headGroup.rotation.y = clamp(rad(VR.angDiff(bearing, s.heading)), -0.65, 0.65) * 0.55;
  headGroup.rotation.x = clamp(-rad(s.pitch) * 0.4, -0.2, 0.25);
  // rings: active pulses cyan, done turns green, upcoming stays soft
  for (const gm of gateMeshes) {
    const active = gm.i === s.gateIdx, done = gm.i < s.gateIdx;
    gm.ringMat.emissive.set(done ? P.safe : P.gate);
    gm.ringMat.emissiveIntensity = active ? 2.3 + Math.sin(t * 4.2) * 0.7 : done ? 1.5 : 0.85;
    gm.tickMat.emissive.set(done ? P.safe : P.gate);
    gm.ticks.rotation.z = t * (active ? 0.55 : 0.18);
    gm.ticks.visible = !done;
    gm.halo.material.opacity = active ? 0.16 + Math.sin(t * 4.2) * 0.05 : 0.05;
    gm.beacon.material.opacity = active ? 0.045 : 0.012;
    const pulse = active ? 1 + Math.sin(t * 4.2) * 0.012 : 1;
    gm.grp.scale.set(pulse, pulse, pulse);
  }
  labelTimer -= dt;
  if (labelTimer <= 0) {
    labelTimer = 0.25;
    if (s.gateIdx < sortie.gates.length) {
      const gate = sortie.gates[s.gateIdx];
      const dist = Math.hypot(gate.x - s.x, gate.z - s.z);
      const key = s.gateIdx + ':' + Math.round(dist / 100);
      if (key !== lastGateKey) {
        lastGateKey = key;
        gateLabel.set(`${s.gateIdx + 1} · ${gate.label} · ${(dist / 1000).toFixed(1)} km`);
      }
      gateLabel.sprite.visible = true;
      const lw = clamp(dist * 0.17, 64, 168);
      gateLabel.sprite.scale.set(lw, lw / 4.57, 1);
      gateLabel.sprite.position.set(gate.x, gate.y - gate.r - 54, gate.z);
    } else gateLabel.sprite.visible = false;
  }
  // PAPI lamps + windsock follow the physics state
  if (s.papi) papiMats.forEach((m, i) => m.emissive.set(s.papi[i] === 'W' ? '#FFFFFF' : P.warning));
  windsock.rotation.y = -rad(VR.norm360(s.windDir + 180)) + rad(VR.RUNWAY.heading);
  windsock.rotation.x = Math.sin(t * 2.4) * 0.07 - clamp(s.windKt, 0, 24) * 0.006;
  // living world: plume drift, thermal sparks, boats, birds, beam, clouds
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
  plumeSeeds.forEach((sd, i) => {
    const f = (sd.f + t * 0.014) % 1;
    const sc = 62 + f * 320;
    m4.compose(V3(VR.VOLCANO.x + f * 1550 + sd.ox * 300 * f, 850 + f * 640, VR.VOLCANO.z + f * 280 + sd.oz * 280 * f),
      q, V3(sc, sc * 0.62, sc * 0.85));
    plume.setMatrixAt(i, m4);
  });
  plume.instanceMatrix.needsUpdate = true;
  for (const { th, pts, seeds } of thermalPts) {
    const arr = pts.geometry.attributes.position.array;
    seeds.forEach((sd, i) => {
      const f = (sd.f + t * 0.055) % 1, a = sd.a + t * 0.7 + f * 4.5;
      arr[i * 3] = th.x + Math.cos(a) * sd.r;
      arr[i * 3 + 1] = 30 + f * (th.top - 60);
      arr[i * 3 + 2] = th.z + Math.sin(a) * sd.r;
    });
    pts.geometry.attributes.position.needsUpdate = true;
  }
  boats3d.forEach(b => {
    b.grp.position.y = 0.6 + Math.sin(t * 0.9 + b.phase) * 0.35;
    b.grp.rotation.z = Math.sin(t * 0.7 + b.phase) * 0.045;
  });
  birds.forEach(b => {
    const a = t * 0.32 + b.phase;
    b.grp.position.set(520 + Math.cos(a) * b.r, 655 + Math.sin(t * 0.8 + b.phase) * 24, 500 + Math.sin(a) * b.r);
    b.grp.rotation.y = -a;
    const flap = Math.sin(t * 7 + b.phase * 2) * 0.55;
    b.pl.rotation.z = flap; b.pr.rotation.z = -flap;
  });
  lighthouseBeam.rotation.y = t * 0.55;
  for (const wl of worldLabels) { // labels shrink/hide up close, never fill the screen
    const d = Math.hypot(wl.x - s.x, wl.y - s.y, wl.z - s.z);
    const lw = clamp(d * 0.15, 42, 140);
    wl.sprite.scale.set(lw, lw / 4.57, 1);
    wl.sprite.visible = d > 330;
  }
  cloudMesh.position.x = Math.sin(t * 0.008) * 260;
  lagoonMat.opacity = 0.4 + Math.sin(t * 0.8) * 0.045;
  // sun + shadow frustum follow the aircraft
  sun.position.set(s.x - 150, s.y + 190, s.z - 265);
  sun.target.position.set(s.x, s.y, s.z);
  updateCamera(s, cam, t);
  if (quality === 'low') renderer.render(scene, camera);
  else composer.render();
  window.__VR3DFrames = (window.__VR3DFrames || 0) + 1;
}
function updateCamera(s, cam, t) {
  const cockpit = s.camera === 'cockpit' && s.mode === 'flying';
  headGroup.visible = !cockpit;
  canopyGlass.visible = !cockpit;
  propDisc.visible = true; // cockpit sees the blur disc ahead of the cowl
  prop.visible = !cockpit; // blades blur out in cockpit: disc + rim only, no black slab
  const aspect = W / Math.max(H, 1);
  camera.aspect = aspect;
  camera.fov = VR.deg(2 * Math.atan(Math.tan(cam.fov / 2) / aspect));
  camera.updateProjectionMatrix();
  if (cockpit) {
    plane.updateMatrixWorld();
    camera.position.copy(plane.localToWorld(V3(-0.4, 1.44, -1.85)));
    camera.quaternion.copy(plane.quaternion);
    camera.rotateX(-0.08); // eyes over the cowl: nose low, prop disc + ring in frame
    return;
  }
  if (s.mode === 'menu' || s.mode === 'briefing' || s.mode === 'debrief') {
    // slow orbit for menu/debrief: aircraft + pilot + island as the backdrop
    // debrief camera sits north-east of the parked plane (lagoon behind
    // the camera, runway + volcano as backdrop); menu/briefing orbit slowly
    const base = s.mode === 'debrief' ? 0.85 : rad(s.heading) + 2.55 + t * 0.055;
    const dist = s.mode === 'debrief' ? 25 : 20;
    camera.position.set(s.x + Math.sin(base) * dist, s.y + (s.mode === 'debrief' ? 4.4 : 5.2), s.z - Math.cos(base) * dist);
    camera.lookAt(s.x - (s.mode === 'debrief' ? 3.4 : 0), s.y + 0.9, s.z - (s.mode === 'debrief' ? 3.4 : 0));
    return;
  }
  camera.position.set(cam.x, cam.y, cam.z);
  const h = rad(s.heading);
  camera.lookAt(s.x + Math.sin(h) * 16, s.y + 2.0, s.z - Math.cos(h) * 16);
  camera.rotateZ(rad(cam.roll) * 0.5);
}
// ------------------------------------------------------- quality / resize -
function setQuality(q) {
  quality = ['low', 'med', 'high'].includes(q) ? q : 'med';
  if (!renderer) return quality;
  const dpr = window.devicePixelRatio || 1;
  const ratio = quality === 'low' ? 1 : quality === 'med' ? Math.min(dpr, 1.5) : Math.min(dpr, 2);
  renderer.setPixelRatio(ratio);
  renderer.setSize(W, H, false);
  renderer.shadowMap.enabled = quality !== 'low';
  sun.castShadow = quality !== 'low';
  const shadowSize = quality === 'high' ? 2048 : 1024;
  if (sun.shadow.mapSize.x !== shadowSize) {
    sun.shadow.mapSize.set(shadowSize, shadowSize);
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
  }
  if (composer) { composer.setPixelRatio(ratio); composer.setSize(W, H); }
  scene.traverse(o => { if (o.material) o.material.needsUpdate = true; });
  return quality;
}
function resize(w, h) {
  W = w; H = h;
  if (!renderer) return;
  renderer.setSize(W, H, false);
  if (composer) composer.setSize(W, H);
  camera.aspect = W / Math.max(H, 1);
  camera.updateProjectionMatrix();
}
window.VR3D = { init, createWorld, createPlayer, update, setQuality, resize,
  quality: () => quality, get ready() { return ready; } };
// Auto-init once the classic scripts have built the game state.
if (window.__VR) {
  const params = new URLSearchParams(location.search);
  quality = params.get('shot') ? 'high' : (localStorage.getItem('vr-quality') || 'med');
  init(document.getElementById('gl'), window.__VR.g.world, window.__VR.g.sortie);
}

// THROWAWAY SPEED TEST: answers "can the Quest 3 browser run sniper missions smoothly?"
import * as THREE from 'three';

// ---------- Settings ----------
const TARGET_FPS = 72;
const SECONDS_NEEDED = 20;      // measured time needed both with and without the scope
const MAX_SLOW_PERCENT = 5;     // more slow frames than this is a fail
const PLATE_DISTANCES = [100, 200, 400, 600, 800, 1000, 1300, 1609]; // metres (1609 = one mile)
const ZOOMS = [4, 8, 12, 18, 25];
const MUZZLE_SPEED = 900;       // metres per second, roughly .338 Lapua
const DRAG = 0.0005;
const STEP = 0.002;             // bullet simulation step in seconds

// ---------- Page and renderer ----------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');
renderer.xr.setFoveation(1);
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xb9cdd8);
scene.fog = new THREE.Fog(0xb9cdd8, 500, 3200);
scene.add(new THREE.HemisphereLight(0xdcecff, 0x59603f, 1.7));
const sun = new THREE.DirectionalLight(0xfff0d0, 2.2);
sun.position.set(300, 500, 200);
scene.add(sun);

const rig = new THREE.Group();
const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.05, 3500);
camera.position.y = 1.6;
rig.add(camera);
scene.add(rig);
addEventListener('resize', () => {
  if (renderer.xr.isPresenting) return;
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

// ---------- Terrain ----------
function groundHeight(x, z) {
  const fromHill = Math.max(Math.hypot(x, z) - 1.5, 0);
  const hill = 60 * Math.exp(-fromHill / 90);
  const rolling = 3 * Math.sin(x * 0.012) * Math.cos(z * 0.009) * Math.min(fromHill / 200, 1);
  const farRise = Math.max(-z - 900, 0) * 0.045;
  return hill + rolling + farRise;
}
let seed = 7;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

{
  const geometry = new THREE.PlaneGeometry(1400, 2400, 140, 240).rotateX(-Math.PI / 2).translate(0, 0, -1000);
  const p = geometry.attributes.position;
  const colors = [];
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    p.setY(i, groundHeight(p.getX(i), p.getZ(i)));
    c.set(0x7f8a55).lerp(new THREE.Color(0xa39a68), random() * 0.6);
    colors.push(c.r, c.g, c.b);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  scene.add(new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: true })));
}

// ---------- Steel targets ----------
const plates = PLATE_DISTANCES.map((distance, i) => {
  const x = (i % 2 ? 1 : -1) * (6 + distance * 0.035);
  const z = -Math.sqrt(distance * distance - x * x);
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(0.5, 24), new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide }));
  mesh.position.set(x, groundHeight(x, z) + 1.6, z);
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.6, 0.12), new THREE.MeshLambertMaterial({ color: 0x333333 }));
  post.position.set(x, groundHeight(x, z) + 0.5, z - 0.1);
  scene.add(mesh, post);
  return { distance, mesh, flash: 0 };
});

// ---------- Compound with moving guards ----------
const COMPOUND_Z = -700;
{
  const wall = new THREE.MeshLambertMaterial({ color: 0xc2b08d });
  const dark = new THREE.MeshLambertMaterial({ color: 0x2c3033 });
  for (let i = 0; i < 16; i++) {
    const w = 8 + random() * 8, h = 4 + random() * 6, d = 8 + random() * 8;
    const x = (i % 4) * 26 - 39, z = COMPOUND_Z - Math.floor(i / 4) * 28;
    const y = groundHeight(x, z);
    const house = new THREE.Mesh(new THREE.BoxGeometry(w, h + 2, d), wall);
    house.position.set(x, y + h / 2 - 1, z);
    scene.add(house);
    for (const side of [-1, 1]) {
      const opening = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.4, 0.1), dark);
      opening.position.set(x + side * w / 4, y + 1.7, z + d / 2);
      scene.add(opening);
    }
  }
}
const guards = [];
{
  const cloth = new THREE.MeshLambertMaterial({ color: 0x3e4a3a });
  const vest = new THREE.MeshLambertMaterial({ color: 0x22262a });
  const skin = new THREE.MeshLambertMaterial({ color: 0xb98563 });
  const limb = new THREE.CapsuleGeometry(0.08, 0.68, 4, 10).translate(0, -0.42, 0);
  for (let i = 0; i < 20; i++) {
    const body = new THREE.Group();
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.35, 6, 14), vest);
    torso.position.y = 1.2;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 12), skin);
    head.position.y = 1.68;
    const limbs = [[-0.11, 0.88], [0.11, 0.88], [-0.28, 1.42], [0.28, 1.42]].map(([x, y]) => {
      const m = new THREE.Mesh(limb, cloth);
      m.position.set(x, y, 0);
      if (y > 1) m.scale.setScalar(0.8);
      return m;
    });
    body.add(torso, head, ...limbs);
    scene.add(body);
    guards.push({ body, limbs, x: (i % 5) * 20 - 40, z: COMPOUND_Z + 14 - Math.floor(i / 5) * 28, phase: random() * 6, down: 0 });
  }
}

// ---------- Trees, grouped so off-screen groups are skipped ----------
{
  const tree = new THREE.ConeGeometry(2.2, 7, 8, 3).translate(0, 5, 0);
  const trunk = new THREE.CylinderGeometry(0.2, 0.3, 2, 6);
  trunk.translate(0, 1, 0);
  const green = new THREE.MeshLambertMaterial({ color: 0x40563a });
  const brown = new THREE.MeshLambertMaterial({ color: 0x5b4836 });
  // Keep trees out of the line between the starting hill and every steel target
  const blocked = (x, z) => plates.some(({ mesh: { position: p } }) => {
    const t = THREE.MathUtils.clamp((x * p.x + z * p.z) / (p.x * p.x + p.z * p.z), 0, 1);
    return Math.hypot(x - p.x * t, z - p.z * t) < 9;
  });
  const cells = new Map();
  for (let n = 0; n < 3000;) {
    const x = random() * 1300 - 650, z = 150 - random() * 2200;
    const inCompound = Math.abs(x) < 70 && z < -300 && z > -810;
    if (inCompound || Math.hypot(x, z) < 25 || blocked(x, z)) continue;
    const key = `${Math.floor(x / 330)},${Math.floor(z / 370)}`;
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(new THREE.Matrix4().compose(
      new THREE.Vector3(x, groundHeight(x, z) - 0.3, z),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), random() * 6),
      new THREE.Vector3().setScalar(0.7 + random() * 0.8)));
    n++;
  }
  for (const matrices of cells.values()) {
    for (const [geometry, material] of [[tree, green], [trunk, brown]]) {
      const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
      matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
      mesh.computeBoundingSphere();
      scene.add(mesh);
    }
  }
}

// ---------- Rifle (stand-in shapes, not the final model) ----------
const rifle = new THREE.Group();
const SCOPE_Y = 0.115, SCOPE_EYE_Z = 0.03, MUZZLE = new THREE.Vector3(0, 0.04, -0.85);
{
  const metal = new THREE.MeshStandardMaterial({ color: 0x25282a, roughness: 0.5, metalness: 0.5 });
  const stock = new THREE.MeshStandardMaterial({ color: 0x73664a, roughness: 0.8 });
  const box = (w, h, d, x, y, z, m) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    b.position.set(x, y, z);
    rifle.add(b);
    return b;
  };
  const tube = (r, length, y, z, open) => {
    const t = new THREE.Mesh(new THREE.CylinderGeometry(r, r, length, 20, 1, open), metal);
    t.rotation.x = Math.PI / 2;
    t.position.set(0, y, z);
    rifle.add(t);
  };
  box(0.045, 0.06, 0.42, 0, 0.03, -0.16, stock);
  box(0.04, 0.1, 0.26, 0, 0, 0.2, stock);
  box(0.035, 0.1, 0.04, 0, -0.04, 0.01, stock).rotation.x = 0.3;
  box(0.03, 0.07, 0.08, 0, -0.03, -0.13, metal);
  tube(0.012, 0.6, 0.04, -0.6);
  tube(0.02, 0.09, 0.04, -0.85);
  tube(0.017, 0.24, SCOPE_Y, -0.13);
  tube(0.032, 0.06, SCOPE_Y, SCOPE_EYE_Z - 0.03);
  tube(0.03, 0.08, SCOPE_Y, -0.28);
  box(0.02, 0.05, 0.02, 0, 0.08, -0.08, metal);
  box(0.02, 0.05, 0.02, 0, 0.08, -0.2, metal);
}
scene.add(rifle);

// ---------- Working scope: a second camera drawn onto the lens ----------
const scopeTarget = new THREE.WebGLRenderTarget(1024, 1024, { samples: 4, type: THREE.HalfFloatType });
const scopeCamera = new THREE.PerspectiveCamera(5, 1, 1, 3500);
const lens = new THREE.Mesh(new THREE.CircleGeometry(0.03, 40), new THREE.MeshBasicMaterial({ color: 0x0a0d10, fog: false }));
const lensOff = lens.material;
const lensOn = new THREE.MeshBasicMaterial({ map: scopeTarget.texture, fog: false });
lens.position.set(0, SCOPE_Y, SCOPE_EYE_Z + 0.001);
rifle.add(lens);
{
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  const g = canvas.getContext('2d');
  g.lineWidth = 3;
  g.beginPath(); g.moveTo(512, 0); g.lineTo(512, 1024); g.moveTo(0, 512); g.lineTo(1024, 512); g.stroke();
  g.lineWidth = 14;
  for (const [x1, y1, x2, y2] of [[0, 512, 300, 512], [724, 512, 1024, 512], [512, 724, 512, 1024]]) {
    g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
  }
  g.lineWidth = 30;
  g.beginPath(); g.arc(512, 512, 500, 0, 7); g.stroke();
  const reticle = new THREE.Mesh(new THREE.CircleGeometry(0.03, 40),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, fog: false }));
  reticle.position.set(0, SCOPE_Y, SCOPE_EYE_Z + 0.0015);
  rifle.add(reticle);
}

let zoomIndex = 1, zeroDistance = 400, zeroAngle = 0;
function renderScope() {
  rifle.updateMatrixWorld();
  scopeCamera.position.set(0, SCOPE_Y, -0.33).applyMatrix4(rifle.matrixWorld);
  scopeCamera.quaternion.copy(rifle.quaternion);
  scopeCamera.fov = 22 / ZOOMS[zoomIndex];
  scopeCamera.updateProjectionMatrix();
  const previousTarget = renderer.getRenderTarget();
  renderer.xr.enabled = false;
  rifle.visible = panel.visible = false;
  renderer.setRenderTarget(scopeTarget);
  renderer.clear();
  renderer.render(scene, scopeCamera);
  rifle.visible = panel.visible = true;
  renderer.xr.enabled = true;
  renderer.setRenderTarget(previousTarget);
}

// ---------- Bullets ----------
function stepVelocity(v) {
  v.multiplyScalar(1 - DRAG * v.length() * STEP);
  v.y -= 9.81 * STEP;
}
// Finds how far up the barrel must point so the shot lands on the crosshair at this distance
function solveZero(distance) {
  let low = 0, high = 0.1;
  const p = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i < 24; i++) {
    const angle = (low + high) / 2;
    p.set(0, MUZZLE.y - SCOPE_Y, MUZZLE.z);
    v.set(0, Math.sin(angle), -Math.cos(angle)).multiplyScalar(MUZZLE_SPEED);
    while (p.z > -distance) { stepVelocity(v); p.addScaledVector(v, STEP); }
    if (p.y < 0) low = angle; else high = angle;
  }
  return (low + high) / 2;
}
zeroAngle = solveZero(zeroDistance);

const bullets = [];
const puff = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial({ color: 0xe5d6ac, transparent: true }));
puff.visible = false;
scene.add(puff);
let puffAge = 0, message = 'Take a shot', recoil = 0, shotReadyAt = 0;

function shoot(now) {
  if (now < shotReadyAt) return;
  shotReadyAt = now + 700;
  rifle.updateMatrixWorld();
  const velocity = new THREE.Vector3(0, Math.sin(zeroAngle), -Math.cos(zeroAngle)).applyQuaternion(rifle.quaternion).multiplyScalar(MUZZLE_SPEED);
  bullets.push({ p: MUZZLE.clone().applyMatrix4(rifle.matrixWorld), v: velocity, start: rifle.position.clone(), owed: 0, age: 0 });
  recoil = 1;
  playShot();
  right?.gamepad?.hapticActuators?.[0]?.pulse(1, 90);
}
function hitSomething(a, b) {
  for (const plate of plates) {
    const q = plate.mesh.position;
    if ((a.z - q.z) * (b.z - q.z) > 0) continue;
    const at = a.clone().lerp(b, (q.z - a.z) / (b.z - a.z));
    if (at.distanceTo(q) < 0.5) { plate.flash = 1; return ['Steel', at]; }
  }
  const segment = new THREE.Line3(a, b), near = new THREE.Vector3(), center = new THREE.Vector3();
  for (const guard of guards) {
    if (guard.down > 0 || a.distanceTo(guard.body.position) > 6) continue;
    for (const [name, y, r] of [['Headshot', 1.68, 0.13], ['Body', 1.35, 0.23], ['Body', 1.0, 0.22], ['Leg', 0.6, 0.17], ['Leg', 0.25, 0.17]]) {
      center.copy(guard.body.position).y += y;
      segment.closestPointToPoint(center, true, near);
      if (near.distanceTo(center) < r) { guard.down = 4; return [name, near.clone()]; }
    }
  }
  if (b.y < groundHeight(b.x, b.z)) return ['Miss', b.clone()];
}
function updateBullets(dt) {
  const before = new THREE.Vector3();
  for (let i = bullets.length - 1; i >= 0; i--) {
    const bullet = bullets[i];
    bullet.owed += dt;
    bullet.age += dt;
    let hit;
    while (bullet.owed >= STEP && !hit) {
      bullet.owed -= STEP;
      before.copy(bullet.p);
      stepVelocity(bullet.v);
      bullet.p.addScaledVector(bullet.v, STEP);
      hit = hitSomething(before, bullet.p);
    }
    if (hit) {
      message = `${hit[0]} at ${Math.round(hit[1].distanceTo(bullet.start))} m`;
      puff.position.copy(hit[1]);
      puff.visible = true;
      puffAge = 0;
    }
    if (hit || bullet.age > 5) bullets.splice(i, 1);
  }
}

// ---------- Sound ----------
let audio;
function playShot() {
  if (!audio) return;
  const length = audio.sampleRate * 0.9;
  const buffer = audio.createBuffer(1, length, audio.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / length * 9);
  const source = audio.createBufferSource(), filter = audio.createBiquadFilter(), gain = audio.createGain();
  source.buffer = buffer;
  filter.type = 'lowpass';
  filter.frequency.value = 1400;
  gain.gain.value = 0.7;
  source.connect(filter).connect(gain).connect(audio.destination);
  source.start();
}

// ---------- Speed measurement and wrist panel ----------
const newStats = () => ({ time: 0, frames: 0, slow: 0 });
let stats = { scope: newStats(), noScope: newStats() }, warmup = 3, panelTimer = 0;
function resetStats() { stats = { scope: newStats(), noScope: newStats() }; warmup = 3; }
function verdict() {
  const { scope, noScope } = stats;
  if (noScope.time < SECONDS_NEEDED) return `Look around: ${Math.ceil(SECONDS_NEEDED - noScope.time)}s left`;
  if (scope.time < SECONDS_NEEDED) return `Use the scope: ${Math.ceil(SECONDS_NEEDED - scope.time)}s left`;
  const good = [scope, noScope].every(s => s.slow / s.frames * 100 <= MAX_SLOW_PERCENT);
  return good ? 'RESULT: SMOOTH' : 'RESULT: TOO SLOW';
}
const panelCanvas = document.createElement('canvas');
panelCanvas.width = 640; panelCanvas.height = 400;
const panelTexture = new THREE.CanvasTexture(panelCanvas);
const panel = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.125), new THREE.MeshBasicMaterial({ map: panelTexture, fog: false }));
function drawPanel() {
  const g = panelCanvas.getContext('2d');
  const line = (name, s) => `${name}: ${s.time ? (s.frames / s.time).toFixed(0) : '--'} fps, ${s.frames ? (s.slow / s.frames * 100).toFixed(1) : '--'}% slow`;
  g.fillStyle = '#1b211c'; g.fillRect(0, 0, 640, 400);
  g.fillStyle = '#f0a23a'; g.font = 'bold 48px sans-serif'; g.fillText(verdict(), 24, 64);
  g.fillStyle = '#f1f0e8'; g.font = '38px sans-serif';
  [line('No scope', stats.noScope), line('Scope', stats.scope), `Distance set: ${zeroDistance} m`, `Zoom: ${ZOOMS[zoomIndex]}x`, message]
    .forEach((text, i) => g.fillText(text, 24, 132 + i * 58));
  panelTexture.needsUpdate = true;
}

// ---------- Controllers ----------
let left, right;
for (const i of [0, 1]) {
  const hand = renderer.xr.getController(i);
  rig.add(hand);
  hand.addEventListener('connected', ({ data }) => {
    hand.gamepad = data.gamepad;
    if (data.handedness === 'right') right = hand;
    if (data.handedness === 'left') {
      left = hand;
      panel.position.set(0, 0.07, 0.06);
      panel.rotation.x = -0.9;
      hand.add(panel);
    }
  });
  hand.addEventListener('disconnected', () => {
    if (right === hand) right = undefined;
    if (left === hand) left = undefined;
  });
}
const held = {};
// True only on the frame a button or stick direction is first pressed
function pressed(name, isDown) {
  const first = isDown && !held[name];
  held[name] = isDown;
  return first;
}
const headPosition = new THREE.Vector3(), forward = new THREE.Vector3();
function updateControls(dt, now) {
  const rightPad = right?.gamepad, leftPad = left?.gamepad;
  camera.getWorldPosition(headPosition);
  if (leftPad) {
    const [, , x, y] = leftPad.axes;
    if (Math.hypot(x, y) > 0.15) {
      camera.getWorldDirection(forward).setY(0).normalize();
      rig.position.addScaledVector(forward, -y * 3 * dt);
      rig.position.x += -forward.z * x * 3 * dt;
      rig.position.z += forward.x * x * 3 * dt;
    }
    if (pressed('reset', leftPad.buttons[4]?.pressed)) resetStats();
  }
  if (rightPad) {
    const [, , x, y] = rightPad.axes;
    const turn = pressed('turnLeft', x < -0.7) ? 1 : pressed('turnRight', x > 0.7) ? -1 : 0;
    if (turn) {
      const offset = rig.position.clone().sub(headPosition).applyAxisAngle(THREE.Object3D.DEFAULT_UP, turn * Math.PI / 6);
      rig.position.copy(headPosition).add(offset);
      rig.rotation.y += turn * Math.PI / 6;
    }
    const dial = pressed('dialUp', y < -0.7) ? 100 : pressed('dialDown', y > 0.7) ? -100 : 0;
    if (dial) {
      zeroDistance = THREE.MathUtils.clamp(zeroDistance + dial, 100, 1600);
      zeroAngle = solveZero(zeroDistance);
    }
    if (pressed('zoomIn', rightPad.buttons[4]?.pressed)) zoomIndex = Math.min(zoomIndex + 1, ZOOMS.length - 1);
    if (pressed('zoomOut', rightPad.buttons[5]?.pressed)) zoomIndex = Math.max(zoomIndex - 1, 0);
  }
  // Follow the ground under the player's head
  rig.updateMatrixWorld();
  camera.getWorldPosition(headPosition);
  rig.position.y = groundHeight(headPosition.x, headPosition.z);
  rig.updateMatrixWorld(true);
  if (right) aimRifle(dt);
  if (rightPad && pressed('fire', rightPad.buttons[0]?.pressed)) shoot(now);
}
const handA = new THREE.Vector3(), handB = new THREE.Vector3(), up = new THREE.Vector3();
const aim = new THREE.Quaternion(), look = new THREE.Matrix4(), smoothAim = new THREE.Quaternion();
function aimRifle(dt) {
  right.getWorldPosition(handA);
  right.getWorldQuaternion(aim);
  let follow = 1;
  if (left?.gamepad?.buttons[1]?.pressed) {
    left.getWorldPosition(handB);
    if (handA.distanceTo(handB) > 0.12) {
      aim.setFromRotationMatrix(look.lookAt(handA, handB, up.set(0, 1, 0).applyQuaternion(aim)));
      follow = 1 - Math.exp(-dt * 14); // steadies small hand shake
    }
  }
  smoothAim.slerp(aim, follow);
  recoil *= Math.exp(-dt * 12);
  rifle.position.copy(handA);
  rifle.quaternion.copy(smoothAim);
  rifle.rotateX(recoil * 0.05);
}

// ---------- Main loop ----------
let last = 0;
const lensPosition = new THREE.Vector3();
rig.position.y = groundHeight(0, 0);
rifle.position.set(0.12, rig.position.y + 1.4, -0.45);
renderer.setAnimationLoop(now => {
  const elapsed = last ? (now - last) / 1000 : 0;
  last = now;
  const dt = Math.min(elapsed, 0.1);
  if (renderer.xr.isPresenting) updateControls(dt, now);

  for (const guard of guards) {
    guard.phase += dt;
    guard.down -= dt;
    const walk = guard.phase * 0.25;
    const x = guard.x + Math.sin(walk) * 5;
    guard.body.rotation.set(guard.down > 0 ? -Math.PI / 2 : 0, Math.cos(walk) > 0 ? Math.PI / 2 : -Math.PI / 2, 0, 'YXZ');
    if (guard.down > 0) guard.phase -= dt;
    else guard.limbs.forEach((l, i) => { l.rotation.x = Math.sin(guard.phase * 5) * 0.45 * (i % 3 ? 1 : -1); });
    guard.body.position.set(x, groundHeight(x, guard.z), guard.z);
  }
  for (const plate of plates) {
    plate.flash = Math.max(plate.flash - dt, 0);
    plate.mesh.material.color.set(plate.flash ? 0xff5a1f : 0xffffff);
  }
  updateBullets(dt);
  puffAge += dt;
  puff.scale.setScalar(0.2 + puffAge);
  puff.material.opacity = Math.max(1 - puffAge, 0);
  if (puffAge > 1) puff.visible = false;

  // The scope picture is only drawn when it is close to your face
  camera.getWorldPosition(headPosition);
  lens.getWorldPosition(lensPosition);
  const scoped = renderer.xr.isPresenting && headPosition.distanceTo(lensPosition) < 0.3;
  lens.material = scoped ? lensOn : lensOff;
  if (scoped) renderScope();

  if (renderer.xr.isPresenting) {
    warmup -= elapsed;
    if (warmup < 0 && elapsed < 1) {
      const s = scoped ? stats.scope : stats.noScope;
      s.time += elapsed;
      s.frames++;
      if (elapsed > 1.5 / TARGET_FPS) s.slow++;
    }
    if ((panelTimer -= dt) < 0) { panelTimer = 0.5; drawPanel(); }
  }
  renderer.render(scene, camera);
});

// ---------- Enter VR button ----------
const button = document.getElementById('enter');
const supported = await navigator.xr?.isSessionSupported('immersive-vr').catch(() => false);
button.disabled = !supported;
button.textContent = supported ? 'Enter VR' : 'Open this page in your Quest browser';
button.onclick = async () => {
  audio ??= new AudioContext();
  try {
    const session = await navigator.xr.requestSession('immersive-vr', { requiredFeatures: ['local-floor'] });
    // 72 is the pass mark, so ask the headset to run at exactly that rate
    if (session.supportedFrameRates?.includes(TARGET_FPS)) await session.updateTargetFrameRate(TARGET_FPS).catch(() => {});
    last = 0;
    resetStats();
    await renderer.xr.setSession(session);
  } catch (error) {
    button.textContent = `Could not start VR: ${error.message}`;
  }
};

// Used by the automated check
window.speedTest = { THREE, renderer, scene, rig, rifle, plates, guards, bullets, groundHeight, solveZero, shoot, updateBullets,
  aimAt(point, distance) {
    zeroAngle = solveZero(distance);
    const eye = new THREE.Vector3(0, SCOPE_Y, 0);
    for (let i = 0; i < 4; i++) {
      const from = eye.clone().applyQuaternion(rifle.quaternion).add(rifle.position);
      rifle.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(from, point, THREE.Object3D.DEFAULT_UP));
    }
  },
  get message() { return message; }, get stats() { return stats; }, verdict };

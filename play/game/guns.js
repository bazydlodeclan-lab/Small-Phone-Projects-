// A gun: its parts, sights, attachments, firing and reloading
import * as THREE from 'three';
import { GUNS, CAL, OPTICS, ammoFor, gunKg } from './data.js';
import { elevation } from './fx.js';
import { load, play, clamp, rand } from './core.js';

const at = ([d, y, x = 0]) => new THREE.Vector3(x / 100, y / 100, -d / 100);
const v = new THREE.Vector3(), w = new THREE.Vector3();
export const scopePicture = new THREE.WebGLRenderTarget(1024, 1024, { type: THREE.HalfFloatType, samples: 4 });
export const SCOPE_VIEW = 0.2; // how wide the scope picture looks to your eye

// Glass that shows either a red dot or the zoomed picture. The mark floats far away like on a real sight.
const VERTEX = 'varying vec3 vP; varying vec3 vC; varying vec2 vUv; void main(){ vUv=uv; vP=position; vC=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.); }';
const dotMaterial = ring => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: VERTEX, defines: { RING: ring ? 1 : 0 },
  fragmentShader: `varying vec3 vP; varying vec3 vC; varying vec2 vUv;
  void main(){ vec3 d=vP-vC; vec2 t=d.xy/-d.z; float r=length(t), w=max(fwidth(r),.0002);
    float m=1.-smoothstep(.0013,.0013+w*1.5,r);
    #if RING
      float q=abs(r-.0098); m=max(m,.85*(1.-smoothstep(.0006,.0006+w*1.3,q)));
      vec2 k=abs(t); m=max(m,.85*(1.-smoothstep(.0006,.0006+w,min(k.x,k.y)))*step(.0098,r)*(1.-step(.0125,r)));
    #endif
    float edge=1.-smoothstep(.46,.5,length(vUv-.5));
    gl_FragColor=vec4(mix(vec3(.25,.4,.42),vec3(6.,.25,.12),m),max(m,.045)*edge);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }` });
const lensMaterial = acog => new THREE.ShaderMaterial({
  uniforms: { map: { value: scopePicture.texture }, zoom: { value: 4 }, live: { value: 0 } }, vertexShader: VERTEX, defines: { VIEW: SCOPE_VIEW, ACOG: acog ? 1 : 0 },
  fragmentShader: `uniform sampler2D map; uniform float zoom, live; varying vec3 vP; varying vec3 vC; varying vec2 vUv;
  float bar(float x,float h){ float w=fwidth(x); return 1.-smoothstep(h,h+w*1.4,abs(x)); }
  void main(){ vec3 d=vP-vC; vec2 t=d.xy/-d.z; float r=length(t)/VIEW;
    vec3 c=mix(vec3(.012,.016,.02),vec3(.1,.13,.16),smoothstep(.5,.0,length(vUv-vec2(.35,.7))));
    if(live>.5){
      c=texture2D(map,.5+.5*t/VIEW).rgb;
      float mil=.001*zoom, ink=0.;
      #if ACOG
        vec2 k=t/mil; float ch=bar(k.y+abs(k.x)*1.5+.3,.35)*step(abs(k.x),1.4)*step(k.y,.35);
        ink=bar(t.x,.0005)*step(k.y,-2.); for(float i=2.;i<8.;i+=1.5) ink=max(ink,bar(k.y+i*1.2,.09)*step(abs(k.x),2.2-i*.18));
        c=mix(c,vec3(0.),ink); c=mix(c,vec3(3.,.1,.05),ch);
      #else
        vec2 k=t/mil; ink=max(bar(t.x,.0004),bar(t.y,.0004));
        vec2 f=abs(fract(k+.5)-.5); float tick=max(bar(f.x*mil,.0005)*step(abs(k.y),.28),bar(f.y*mil,.0005)*step(abs(k.x),.28))*step(max(abs(k.x),abs(k.y)),10.5);
        ink=max(ink,tick); ink=max(ink,max(bar(t.x,.003)*step(.6*VIEW,abs(t.y)),bar(t.y,.003)*step(.6*VIEW,abs(t.x))));
        c=mix(c,vec3(0.),ink); c=mix(c,vec3(4.,.1,.05),1.-smoothstep(.0010,.0018,length(t)));
      #endif
      c*=1.-smoothstep(.86,1.,r);
      c*=1.-.8*smoothstep(.43,.5,length(vUv-.5));
    }
    gl_FragColor=vec4(c,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }` });
const beamMaterial = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 2.4, 0.4), transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false });
const beamShape = new THREE.CylinderGeometry(0.0012, 0.0012, 1, 5, 1, true).rotateX(Math.PI / 2).translate(0, 0, -0.5);
const spotMaterial = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 9, 2), transparent: true, opacity: 0.95 });

// Kick in newton-seconds: bullet plus powder gas. A suppressor slows the gas, a brake turns it around
export const impulse = (c, brake = 1, supp) => ((c.pellets ?? 1) * c.g * c.v / 1000 + c.pw * (supp ? 0.85 : 1.35)) * brake;
// A push that springs back to rest: x = how far, v = how fast
export const spring = (o, x, v, w, dt) => { const k = o[v] + w * o[x], e = Math.exp(-w * dt), n = (o[x] + k * dt) * e; o[v] = (k - w * (o[x] + k * dt)) * e; o[x] = n; };

// Cuts away everything below a height, for short and drum magazines. Returns the outline of the cut
function cutBelow(root, group, y) {
  const inv = group.matrixWorld.clone().invert(), m = new THREE.Matrix4(), p = new THREE.Vector3(), foot = new THREE.Box3();
  root.updateMatrixWorld(true);
  root.traverse(o => {
    if (!o.isMesh) return;
    const g = o.geometry, A = ['position', 'normal', 'uv'].filter(k => g.attributes[k]).map(k => g.attributes[k]), wide = A.map(x => x.itemSize), out = A.map(() => []), ix = g.index, n = ix ? ix.count : A[0].count; m.multiplyMatrices(inv, o.matrixWorld);
    const corner = i => { const v = A.map((x, k) => Array.from({ length: wide[k] }, (_, c) => x.getComponent(i, c))); v.h = p.fromArray(v[0]).applyMatrix4(m).y - y; return v; };
    for (let i = 0; i < n; i += 3) {
      const t = [0, 1, 2].map(j => corner(ix ? ix.getX(i + j) : i + j)), keep = [];
      t.forEach((v, j) => { const w = t[(j + 1) % 3]; if (v.h >= 0) keep.push(v); if (v.h >= 0 !== w.h >= 0) { const u = v.h / (v.h - w.h), x = v.map((q, k) => q.map((s, c) => s + (w[k][c] - s) * u)); foot.expandByPoint(p.fromArray(x[0]).applyMatrix4(m)); keep.push(x); } });
      for (let j = 1; j + 1 < keep.length; j++) for (const v of [keep[0], keep[j], keep[j + 1]]) v.forEach((q, k) => out[k].push(...q));
    }
    o.geometry = new THREE.BufferGeometry(); ['position', 'normal', 'uv'].filter(k => g.attributes[k]).forEach((k, i) => o.geometry.setAttribute(k, new THREE.Float32BufferAttribute(out[i], wide[i])));
  });
  return foot.isEmpty() ? null : foot;
}

export class Gun {
  constructor(id, kit, slot) {
    Object.assign(this, GUNS[id]);
    this.fitted = { lens: this.lens, dot: this.dot, zoom: this.zoom }; delete this.lens; delete this.dot; // sights that come with the gun
    this.id = id; this.kit = kit; this.slot = slot;
    this.ammo = ammoFor(this.cal).includes(kit.ammo) ? kit.ammo : ammoFor(this.cal)[0]; this.round = `${this.cal}/${this.ammo}`; this.ballistics = CAL[this.round];
    this.magType = this.mags.find(x => x.cap === kit.mag) ?? { cap: this.cap }; this.stock = this.full ?? this.cap; this.cap = this.magType.cap;
    this.weight = gunKg(kit); this.length = this.m[0] / 100;
    this.group = new THREE.Group();
    this.mag = this.cap; this.chamber = 'live'; this.locked = false;
    this.mode = this.modes.length > 1 ? 1 : 0; this.wait = 0; this.pulled = true; this.burst = 0;
    this.up = 0; this.back = 0; this.side = 0; this.vUp = 0; this.vBack = 0; this.vSide = 0; this.travel = 0; this.lamp = 0;
    this.quietNow = !!(this.quiet || kit.supp);
    this.stroke = this.pump ? 0.09 : this.bolt ? 0.085 : this.cat === 'pistol' ? 0.032 : 0.07;
  }
  async build() {
    const model = (await load(`guns/${this.id}`)).scene.clone(true), N = {};
    for (const o of [...model.children]) N[o.name] = o;
    this.group.add(model); this.parts = N;
    this.moving = [N.bolt, N.charge].filter(Boolean).map(o => ({ o, z: o.position.z }));
    const own = this.kit.optic === 'builtin' || !this.kit.optic;
    if (N.optic && !own) N.optic.visible = false;
    if (N.muzzle && this.kit.supp) N.muzzle.visible = false;
    // ---- sights ----
    const o = OPTICS[this.kit.optic];
    const glass = own ? this.fitted : o;
    if (!own && this.kit.optic !== 'irons') {
      const m = (await load(`acc/${this.kit.optic}`)).scene.clone(true), size = new THREE.Box3().setFromObject(m).getSize(v);
      m.position.copy(at(this.r)); if (this.cat !== 'pistol') m.position.z += size.z / 2;
      this.group.add(m); this.opticAt = m.position;
    } else this.opticAt = new THREE.Vector3();
    if (glass?.lens) {
      const [d, y, r] = glass.lens;
      this.lens = new THREE.Mesh(new THREE.CircleGeometry(r / 100, 36), lensMaterial(this.kit.optic === 'acog' || own && this.id === 'ar15'));
      this.lens.position.copy(at([d, y])).add(this.opticAt); this.lens.position.z += 0.001;
      this.zooms = glass.zoom; this.zoom = glass.zoom[0]; this.group.add(this.lens);
    } else if (glass?.dot) {
      const [d, y, r = 1.15] = glass.dot;
      this.window = new THREE.Mesh(new THREE.CircleGeometry(r / 100, 28), dotMaterial(glass.ring || own && this.id === 'mp5'));
      this.window.position.copy(at([d, y])).add(this.opticAt); this.group.add(this.window);
    }
    const sight = this.lens || this.window;
    this.sightHeight = (sight ? sight.position.y : this.s / 100) - this.m[1] / 100;
    this.zero = this.cat === 'pistol' ? 25 : this.cat === 'sniper' ? 100 : 50;
    // ---- attachments ----
    const add = async (name, pos, top) => { const m = (await load(`acc/${name}`)).scene.clone(true); m.position.copy(at(pos)); if (top) m.position.y -= top; this.group.add(m); return m; };
    this.muzzle = at(this.m);
    if (this.kit.supp && !this.quiet) { const m = await add('supp', this.m, 0.018); if (this.cat === 'pistol') m.scale.set(0.85, 0.85, 1); this.muzzle.z -= 0.17; }
    if (this.kit.grip && this.u) { const m = await add('grip', this.u, 0.103); m.position.z += 0.017; this.f = [this.u[0], this.u[1] - 5]; this.upright = true; }
    if (this.dbal || this.kit.laser && this.l) {
      this.canLaser = true;
      const top = this.cat !== 'pistol';
      if (!this.dbal) { const m = top ? await add('dbal', this.l) : await add('light', this.l, 0.034); if (!top) { m.scale.setScalar(0.72); m.position.y += 0.009; } }
      this.emitter = this.dbal ? at([20, 9]) : at(this.l).add(v.set(top ? 0.012 : 0, top ? 0.03 : -0.012, -0.09));
      this.beam = new THREE.Mesh(beamShape, beamMaterial); this.beam.position.copy(this.emitter); this.beam.visible = false; this.beam.frustumCulled = false;
      this.group.add(this.beam);
      this.spot = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), spotMaterial); this.spot.visible = false;
    }
    // ---- magazine ----
    let shape;
    this.tube = this.pump;
    if (N.mag) shape = N.mag;
    else if (this.tube) { shape = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.065, 12).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x8f1a14, roughness: 0.5 })); this.home = at([44, 10.5]); }
    else if (this.belt) { shape = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.15, 0.16), new THREE.MeshStandardMaterial({ color: 0x3f4632, roughness: 0.8 })); this.home = at([41, 7.5, -4]); shape.position.copy(this.home); this.group.add(shape); this.parts.mag = shape; }
    else { shape = (await load('acc/pmag')).scene.clone(true); this.home = at([4.5, 5]); shape.position.copy(this.home); shape.position.y -= 0.045; shape.position.z += 0.022; this.group.add(shape); this.parts.mag = shape; }
    if (this.parts.mag && !this.belt && !this.tube && this.cap !== this.stock) { // longer, shorter or drum magazine: stretch it from where it goes in
      this.group.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(shape), hold = new THREE.Group(), mid = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
      if (!this.home) this.home = mid.clone();
      hold.position.set(0, box.max.y, 0); this.group.add(hold); hold.updateMatrixWorld(true); const wasIn = shape; hold.attach(wasIn);
      const pistol = this.cat === 'pistol', drums = this.magType.drum, part = drums ? (pistol ? 1.25 : 0.45) : 0.3 + 0.7 * this.cap / this.stock; let foot = null;
      if (part > 1) hold.scale.y = part; else if (!pistol || this.flush) foot = cutBelow(wasIn, this.group, pistol ? this.flush / 100 : box.max.y - size.y * part); if (foot && pistol) cutBelow(this.group, this.group, this.flush / 100); // short pistol magazines are full length outside
      shape = new THREE.Group(); this.group.add(shape); shape.attach(hold);
      if (this.magType.drum) { const r = this.cat === 'pistol' ? 0.032 : 0.036 + this.cap * 0.00026, drum = new THREE.Mesh(new THREE.CylinderGeometry(r, r, Math.min(0.062, size.z * 1.05), 26).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x191a1b, roughness: 0.55, metalness: 0.25 })); drum.position.set(mid.x, box.max.y - size.y * part - r * 0.75, foot ? foot.getCenter(new THREE.Vector3()).z : mid.z); shape.add(drum); const cap = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.55, r * 0.62, 0.066, 20).rotateX(Math.PI / 2), drum.material); cap.position.copy(drum.position); shape.add(cap); }
      else if (foot) { const plate = new THREE.Mesh(new THREE.BoxGeometry(foot.max.x - foot.min.x + 0.003, 0.009, foot.max.z - foot.min.z + 0.005), new THREE.MeshStandardMaterial({ color: 0x1b1c1d, roughness: 0.6, metalness: 0.3 })); foot.getCenter(plate.position); plate.position.y -= 0.003; shape.add(plate); }
      this.parts.mag = shape;
    }
    this.group.updateMatrixWorld(true);
    if (!this.home) this.home = new THREE.Box3().setFromObject(shape).getCenter(new THREE.Vector3());
    const copy = shape.clone(true); copy.visible = true;
    this.magShape = new THREE.Group(); this.magShape.add(copy);
    if (!this.tube) copy.position.sub(this.home);
    this.group.traverse(o => { if (o.isMesh) o.frustumCulled = false; });
    return this;
  }
  get modeName() { return this.modes[this.mode]; }
  point(name) { return at(this[name]).applyMatrix4(this.group.matrixWorld); }
  world(local, out = new THREE.Vector3()) { return out.copy(local).applyMatrix4(this.group.matrixWorld); }

  // called every frame while a hand holds the grip
  trigger(down, dt, game, steady, brace) {
    this.wait -= dt;
    const mode = this.modeName, fresh = down && this.pulled;
    if (!down) { this.pulled = true; if (this.burst <= 0 || mode !== 'burst') this.burst = 0; }
    if (fresh) { this.pulled = false; if (mode === 'burst') this.burst = 3; }
    const want = mode === 'auto' ? down : mode === 'burst' ? this.burst > 0 : fresh;
    if (!want || this.wait > 0) return false;
    if (mode === 'safe' || this.chamber !== 'live' || this.travel > 0.01 || this.locked) { if (fresh) play('click', { volume: 0.5 }); this.burst = 0; return false; }
    this.wait = Math.max(this.wait, -dt) + 60 / this.rpm; this.burst--;
    this.fire(game, steady, brace);
    return true;
  }
  fire(game, steady, brace = {}) { // brace: { shoulder, low, shake }
    const c = this.ballistics, q = this.group.getWorldQuaternion(new THREE.Quaternion()), pos = this.world(this.muzzle);
    const e = elevation(this.round, this.sightHeight, this.zero), forward = new THREE.Vector3(0, 0, -1).applyQuaternion(q), right = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
    for (let i = 0; i < (c.pellets ?? 1); i++) {
      const s = c.pellets ? 0.022 : this.cat === 'sniper' ? 0.00012 : 0.0006;
      const dir = new THREE.Vector3(rand(-s, s), Math.sin(e) + rand(-s, s), -Math.cos(e)).applyQuaternion(q).normalize();
      game.fx.shoot(pos, dir, this.round, null, c.tracer ?? (c.pellets ? 0 : this.quietNow ? 0.5 : 0.8));
    }
    game.fx.flash(pos, forward, 0.7 + c.kick * 0.35, this.quietNow);
    if (this.quietNow) play('quiet', { volume: 0.4 + c.quiet / 110, rate: c.pitch, reverb: 0.12 });
    else play('shot', { volume: 0.95, rate: c.pitch, reverb: 0.9 });
    // recoil from the real numbers: the kick, the gun's weight, how far the barrel sits above your grip and how well you hold it
    const J = impulse(c, this.brake, this.quietNow), pistol = this.cat === 'pistol', kg = this.weight, loose = 1 + (brace.shake ?? 0) * 0.7;
    const turnMass = pistol ? kg * 0.013 + 0.012 : kg * this.length ** 2 / 3 + 0.08, hold = (pistol ? steady ? 0.55 : 1 : (steady ? 0.5 : 1.5) * (brace.shoulder ? 1 : 1.5) * (this.upright ? 0.85 : 1)) * (brace.low ? 0.65 : 1) * loose;
    const rock = pistol ? 0 : J * 0.45 / 12 * (brace.low ? 0.3 : 1); // the push at your shoulder rocks your upper body back too
    const rise = Math.min(J * (pistol ? 0.05 : 0.13) / turnMass * hold + rock, 9);
    this.vUp += rise * rand(0.85, 1.15); this.vSide += rise * rand(-0.35, 0.35); this.vBack += Math.min(J / ((kg + (pistol ? 0.5 : 1.2)) * (steady ? 1.5 : 1) * (brace.shoulder || pistol ? 1 : 0.7)), 5);
    if (this.bolt || this.pump) this.chamber = 'spent';
    else { this.throwBrass(game); this.feed(); this.cycle = 0; if (!this.chamber && !this.open) this.locked = true; }
    game.noise(pos, this.quietNow ? c.quiet : c.noise);
    game.stats.shots++;
  }
  throwBrass(game) {
    const p = this.point('c'); p.y += 0.01;
    game.fx.eject(p, new THREE.Vector3(1, 0, 0).transformDirection(this.group.matrixWorld), this.cat === 'pistol' || this.cat === 'smg' ? 0.55 : this.cal === '.50' ? 2.2 : this.cal === '.22' ? 0.35 : 1.1, game.player.feet.y);
    this.chamber = null;
  }
  feed() { if (this.mag > 0) { this.mag--; this.chamber = 'live'; } else this.chamber = null; }

  // working the action by hand. travel = how far back it is pulled, in metres
  pull(travel, game) {
    const max = this.stroke, was = this.travel;
    this.travel = clamp(travel, 0, max);
    if (!this.opened && this.travel > max * 0.8) { this.opened = true; this.locked = false; if (this.chamber) this.throwBrass(game); play('boltBack', { volume: 0.7, rate: this.cat === 'pistol' ? 1.25 : 1 }); return true; }
    if (this.opened && this.travel < max * 0.3 && was >= max * 0.3) { this.shut(); return true; }
    return false;
  }
  shut() { if (this.opened) { this.opened = false; this.feed(); play('boltHome', { volume: 0.75, rate: this.cat === 'pistol' ? 1.25 : 1 }); } this.travel = 0; }
  grabBolt() { if (this.locked) { this.opened = true; this.locked = false; this.travel = this.stroke; } }

  dropMag() {
    if (this.mag === null || this.tube) return null;
    const m = this.magShape.clone(true); m.userData.mag = { gun: this, rounds: this.mag };
    this.group.updateMatrixWorld(); m.position.copy(this.world(this.home)); this.group.getWorldQuaternion(m.quaternion);
    this.mag = null; if (this.parts.mag) this.parts.mag.visible = false;
    play('magOut', { volume: 0.7 });
    return m;
  }
  insertMag(rounds = this.cap) {
    if (this.tube) { if (this.mag >= this.cap) return false; this.mag++; play('magIn', { volume: 0.5, rate: 1.5 }); return true; }
    this.mag = rounds; if (this.parts.mag) this.parts.mag.visible = true;
    play('magIn', { volume: 0.8 });
    return true;
  }
  needsMag() { return this.tube ? this.mag < this.cap : this.mag === null; }

  nextLamp() { if (!this.canLaser) return false; this.lamp = (this.lamp + 1) % 4; play('switch', { volume: 0.5 }); return true; }
  adjustZero(step) { const max = this.cat === 'sniper' ? 1700 : 600; this.zero = clamp(Math.round((this.zero + step) / 100) * 100, 100, max); play('switch', { volume: 0.6 }); }

  settle(dt) { // recoil fades and moving parts slide back
    const w = this.cat === 'pistol' ? 19 : 14; spring(this, 'up', 'vUp', w, dt); spring(this, 'side', 'vSide', w, dt); spring(this, 'back', 'vBack', 22, dt);
    const last = Math.min(0.075, 48 / this.rpm); if (this.cycle !== undefined && (this.cycle += dt) > last) this.cycle = undefined; // the bolt or slide flying back and forth
    const z = this.locked ? this.stroke * 0.9 : Math.max(this.travel, this.cycle !== undefined ? this.stroke * 0.95 * Math.sin(Math.PI * Math.min(1, (this.cycle + 0.012) / last)) : 0);
    for (const m of this.moving) m.o.position.z = m.z + z;
  }
  shine(game) { // laser beam and the dot where it lands
    if (!this.beam) return;
    const on = this.held && (this.lamp & 1); this.beam.visible = this.spot.visible = !!on;
    if (!on) return;
    this.world(this.emitter, v); w.set(0, 0, -1).transformDirection(this.group.matrixWorld);
    const h = game.trace(v, w, 400), d = h ?? 400;
    this.beam.scale.z = d; this.spot.visible = h !== null;
    this.spot.position.copy(v).addScaledVector(w, d - 0.01); this.spot.scale.setScalar(0.004 + d * 0.0007);
    if (!this.spot.parent) game.scene.add(this.spot);
  }
  remove() { this.group.removeFromParent(); this.spot?.removeFromParent(); }
}

// A gun: its parts, sights, attachments, firing and reloading
import * as THREE from 'three';
import { GUNS, CAL, OPTICS, ROUND, RULES, ammoFor, gunKg } from './data.js';
import { elevation } from './fx.js';
import { load, play, clamp, rand } from './core.js';

const at = ([d, y, x = 0]) => new THREE.Vector3(x / 100, y / 100, -d / 100);
const v = new THREE.Vector3(), w = new THREE.Vector3();
// Sights that come off when you mount another one, so they never block your view: [from, to, above] along the barrel. And how much taller a small red dot sits to look over a fixed front post
const OFF = { hk416: [[30, 37, 23.8], [79, 84, 24.4]], vector: [[27, 30.5, 27.4], [50, 54, 27.4]], scarl: [[22, 27.6, 24.6], [64, 68, 24.6]], scarh: [[7.5, 13, 21.9], [47, 51, 21.9]], mpx: [[25, 29.5, 24.7], [53.5, 58, 24.7]], saiga12: [[60, 70, 35.9]], m249: [[22.5, 26, 26.9], [30.5, 44.8, 27.5]] }, TALL = { m4a1: 2.2, ar15: 1.4 };
function strip(model, boxes) {
  model.updateWorldMatrix(true, true); const back = model.matrixWorld.clone().invert(), m = new THREE.Matrix4();
  model.traverse(o => { if (!o.isMesh) return; const g = o.geometry; if (!g.userData.bare) { const p = g.attributes.position, ix = g.index.array, keep = []; m.multiplyMatrices(back, o.matrixWorld); for (let i = 0; i < ix.length; i += 3) { v.set(0, 0, 0); for (let k = 0; k < 3; k++) v.add(w.fromBufferAttribute(p, ix[i + k])); v.divideScalar(3).applyMatrix4(m).multiplyScalar(100); if (!boxes.some(([a, b, y]) => -v.z > a && -v.z < b && v.y > y)) keep.push(ix[i], ix[i + 1], ix[i + 2]); }
    g.userData.bare = keep.length < ix.length ? new THREE.BufferGeometry() : g; if (g.userData.bare !== g) { Object.assign(g.userData.bare.attributes, g.attributes); g.userData.bare.setIndex(keep); g.userData.bare.boundingSphere = g.boundingSphere; } } o.geometry = g.userData.bare; });
}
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
export const lensMaterial = ({ acog, heat, bare }) => new THREE.ShaderMaterial({ // heat: a small screen that shines by itself. bare: no marks
  uniforms: { map: { value: scopePicture.texture }, zoom: { value: 4 }, live: { value: 0 }, dim: { value: 1 } }, vertexShader: VERTEX, defines: { VIEW: SCOPE_VIEW, PRISM: acog ? 1 : 0, HEAT: heat ? 1 : 0, BARE: bare ? 1 : 0, ...heat && { HOT: 'pow( min( l, 1.0 ), 0.4545 )' } },
  fragmentShader: `uniform sampler2D map; uniform float zoom, live, dim; varying vec3 vP; varying vec3 vC; varying vec2 vUv;
  float bar(float x,float h){ float w=fwidth(x); return 1.-smoothstep(h,h+w*1.4,abs(x)); }
  void main(){ vec3 d=vP-vC; vec2 t=d.xy/-d.z; float r=length(t)/VIEW;
    vec3 c=mix(vec3(.012,.016,.02),vec3(.1,.13,.16),smoothstep(.5,.0,length(vUv-vec2(.35,.7))));
    if(live>.5){
      c=texture2D(map,.5+.5*t/VIEW).rgb;
      float mil=.001*zoom, ink=0.;
      #if BARE
      #elif PRISM
        vec2 k=t/mil; float ch=bar(k.y+abs(k.x)*1.5+.3,.35)*step(abs(k.x),1.4)*step(k.y,.35);
        ink=bar(t.x,.0005)*step(k.y,-2.); for(float i=2.;i<8.;i+=1.5) ink=max(ink,bar(k.y+i*1.2,.09)*step(abs(k.x),2.2-i*.18));
        c=mix(c,vec3(0.),ink); c=mix(c,vec3(3.,.1,.05),ch);
      #else
        vec2 k=t/mil; ink=max(bar(t.x,.0004),bar(t.y,.0004));
        vec2 f=abs(fract(k+.5)-.5); float tick=max(bar(f.x*mil,.0005)*step(abs(k.y),.28),bar(f.y*mil,.0005)*step(abs(k.x),.28))*step(max(abs(k.x),abs(k.y)),10.5);
        ink=max(ink,tick); ink=max(ink,max(bar(t.x,.003)*step(.6*VIEW,abs(t.y)),bar(t.y,.003)*step(.6*VIEW,abs(t.x))));
        c=mix(c,HEAT==1?vec3(1.4,.1,.04):vec3(0.),ink); c=mix(c,vec3(4.,.1,.05),1.-smoothstep(.0010,.0018,length(t)));
      #endif
      c*=1.-smoothstep(.86,1.,r);
      c*=1.-.8*smoothstep(.43,.5,length(vUv-.5));
    }
    #if HEAT
    if(live>.5) c*=1.5/dim;
    #endif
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

// The same, but it swings a little past rest and back, the way a gun does in your hands (loose: 1 = never overshoots)
const swing = (o, x, v, w, loose, dt) => { for (let n = Math.ceil(dt / 0.003), t = dt / n; n-- > 0;) { o[v] -= (w * w * o[x] + 2 * loose * w * o[v]) * t; o[x] += o[v] * t; } };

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

// Brass cartridges for the top of a magazine, drawn once per caliber
const brass = new THREE.MeshStandardMaterial({ color: 0xc79a4a, roughness: 0.28, metalness: 0.85 }), copper = new THREE.MeshStandardMaterial({ color: 0xb5663c, roughness: 0.32, metalness: 0.8 }), plastic = new THREE.MeshStandardMaterial({ color: 0x9a1b16, roughness: 0.5 }), steel = new THREE.MeshStandardMaterial({ color: 0x9a9ca0, roughness: 0.32, metalness: 0.9 }), black = new THREE.MeshStandardMaterial({ color: 0x1a1b1c, roughness: 0.55, metalness: 0.4 }), hollow = new THREE.MeshBasicMaterial({ color: 0x050505 });
export function cartridge(cal) { // points forward, middle of the case at the origin
  const [l, w] = ROUND[cal].map(x => x / 100), r = w / 2, g = new THREE.Group(), slim = /^(5|7|\.338|\.50|4)/.test(cal) ? 0.68 : 1, turn = (pts, mat) => { const m = new THREE.Mesh(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 14).rotateX(-Math.PI / 2).translate(0, 0, l / 2), mat); g.add(m); };
  if (cal === '12ga') { turn([[0, 0], [r, 0], [r, l * 0.25], [r * 0.98, l * 0.25]], brass); turn([[r * 0.97, l * 0.25], [r * 0.97, l * 0.97], [r * 0.7, l], [0, l * 0.98]], plastic); return g; }
  const c = slim < 1 ? 0.62 : 0.68; turn([[0, 0], [r, 0], [r, l * 0.02], [r * 0.88, l * 0.03], [r, l * 0.05], ...slim < 1 ? [[r * 0.95, l * c * 0.8], [r * slim, l * c * 0.88]] : [], [r * slim * 0.98, l * c]], brass);
  turn([[r * slim * 0.93, l * c], [r * slim * 0.9, l * (c + 0.12)], [r * slim * 0.6, l * 0.93], [r * slim * 0.2, l], [0, l]], copper); return g;
}

const ROUNDS = {}; // one of each, to copy when a round that was never fired comes out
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
    this.up = 0; this.climb = 0; this.drift = 0; this.since = 9; this.ease = 14; this.back = 0; this.side = 0; this.vUp = 0; this.vBack = 0; this.vSide = 0; this.roll = 0; this.vRoll = 0; this.beats = []; this.pivot = new THREE.Vector3(); this.travel = 0; this.lamp = 0;
    this.quietNow = !!(this.quiet || kit.supp);
    this.stroke = this.pump ? 0.09 : this.bolt ? 0.085 : this.cat === 'pistol' ? 0.032 : 0.07;
  }
  async build() {
    const model = (await load(`guns/${this.id}`)).scene.clone(true), N = {};
    for (const o of [...model.children]) N[o.name] = o;
    this.group.add(model); this.parts = N;
    this.moving = [[N.bolt, true], [N.charge, this.rides || !!this.pump]].filter(([o]) => o).map(([o, fires]) => ({ o, z: o.position.z, fires }));
    this.group.updateMatrixWorld(true); this.build2(model, N);
    const own = this.kit.optic === 'builtin' || !this.kit.optic;
    if (N.optic && !own) N.optic.visible = false;
    if (OFF[this.id] && (this.id === 'saiga12' || !own && this.kit.optic !== 'irons')) strip(model, OFF[this.id]);
    if (N.muzzle && this.kit.supp) N.muzzle.visible = false;
    // ---- sights ----
    const o = OPTICS[this.kit.optic];
    const glass = own ? this.fitted : o;
    if (!own && this.kit.optic !== 'irons') {
      const m = (await load(`acc/${this.kit.optic}`)).scene.clone(true), size = new THREE.Box3().setFromObject(m).getSize(v);
      m.position.copy(at(this.r)); if (this.cat !== 'pistol') m.position.z += size.z / 2;
      const tall = this.kit.optic === 'dot' && TALL[this.id]; if (tall) { m.position.y += tall / 100; const b = new THREE.Mesh(new THREE.BoxGeometry(0.024, tall / 100 + 0.004, 0.042), new THREE.MeshStandardMaterial({ color: 0x1c1d1f, roughness: 0.55, metalness: 0.4 })); b.position.copy(at(this.r)); b.position.y += tall / 200; this.group.add(b); }
      this.group.add(m); this.opticAt = m.position;
    } else this.opticAt = new THREE.Vector3();
    if (glass?.lens) {
      const [d, y, r] = glass.lens;
      this.lens = new THREE.Mesh(new THREE.CircleGeometry(r / 100, 36), lensMaterial({ acog: this.kit.optic === 'acog' || own && this.id === 'ar15', heat: glass.heat })); this.heat = !!glass.heat;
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
    this.tube = this.pump || this.still || this.tubed;
    if (this.id === 'mgl') { this.home = at([19, 7.5]); this.drumAt = new THREE.Group(); this.drumAt.position.copy(at([0, 7.1])); this.group.add(this.drumAt); this.drumAt.updateMatrixWorld(true); this.slugs = []; for (const k of ['cyl', 'r1', 'r2', 'r3', 'r4', 'r5', 'r6']) { this.drumAt.attach(N[k]); if (k !== 'cyl') this.slugs.push(N[k]); } shape = N.r1.clone(); shape.position.sub(new THREE.Box3().setFromObject(N.r1).getCenter(v)).add(this.group.position); }
    else if (N.mag) shape = N.mag;
    else if (this.tube) { shape = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.065, 12).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x8f1a14, roughness: 0.5 })); this.home = at(this.gate ?? [44, 10.5]); }
    else if (this.belt) { shape = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.15, 0.16), new THREE.MeshStandardMaterial({ color: 0x3f4632, roughness: 0.8 })); this.home = at([50, 9.5, -1.5]); shape.position.copy(this.home); this.group.add(shape); this.parts.mag = shape; }
    else { shape = (await load('acc/pmag')).scene.clone(true); this.home = at([4.5, 5]); shape.position.copy(this.home); shape.position.y -= 0.045; shape.position.z += 0.022; shape.scale.x *= this.id === 'm9' ? 2.1 : 1.4; shape.scale.y *= 1.25; if (this.id === 'm9') shape.position.z += 0.005; this.group.add(shape); this.parts.mag = shape; }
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
    if (this.id === 'glock') { // this model has no magazine inside the grip: only the part that sticks out
      const tube = (await load('acc/pmag')).scene.clone(true), box = new THREE.Box3().setFromObject(tube), size = box.getSize(new THREE.Vector3()), out = new THREE.Box3().setFromObject(N.mag), g = new THREE.Group();
      tube.position.sub(new THREE.Vector3((box.min.x + box.max.x) / 2, box.min.y, box.max.z)); g.add(tube); g.scale.set(0.022 / size.x, 0.108 / size.y, 1.05); g.position.set((out.min.x + out.max.x) / 2, this.flush / 100 - 0.003, out.max.z - 0.001); this.group.add(g); g.updateMatrixWorld(true); this.group.updateMatrixWorld(true); shape.attach(g);
    }
    this.group.updateMatrixWorld(true);
    if (!this.home) this.home = new THREE.Box3().setFromObject(shape).getCenter(new THREE.Vector3());
    const copy = shape.clone(true); copy.visible = true;
    this.magShape = new THREE.Group(); this.magShape.add(copy);
    if (!this.tube || this.id === 'rpg') copy.position.sub(this.home);
    this.group.updateMatrixWorld(true);
    if (!this.tube && !this.belt && this.id !== 'p90') { let full = false; shape.traverse(o => { full ||= o.material?.name === 'bullets'; }); if (!full) this.topOff(shape); }
    const low = new THREE.Box3().setFromObject(this.tube ? this.magShape : shape); if (!this.tube) low.translate(v.copy(this.home).negate()); this.low = new THREE.Vector3((low.min.x + low.max.x) / 2, low.min.y + (this.id === 'akm' ? 0.055 : 0), (low.min.z + low.max.z) / 2); // where a hand holds the magazine
    this.group.traverse(o => { if (o.isMesh) o.frustumCulled = false; });
    return this;
  }
  build2(model, N) { // the small moving pieces: fire switch, trigger, bolt in a painted-shut opening, legs
    const side = (d, y, x) => { const h = new THREE.Raycaster(new THREE.Vector3(x * 0.3, y / 100, -d / 100), new THREE.Vector3(-x, 0, 0)).intersectObject(model, true)[0]; return h ? h.point.x : 0.012 * x; };
    const hang = (o, at) => { const g = new THREE.Group(); g.position.copy(at); this.group.add(g); g.updateMatrixWorld(true); g.attach(o); return g; };
    if (this.sel) {
      const [d, y, , , how] = this.sel; let o = N.sel;
      if (!o) { // this model has no switch of its own
        const L = side(d, y, -1), R = side(d, y, 1); o = new THREE.Group(); this.group.add(o);
        if (how === 'push') { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.0035, 0.0035, Math.abs(R - L) + 0.007, 14).rotateZ(Math.PI / 2), black); b.position.set((L + R) / 2 - 0.0025, y / 100, -d / 100); o.add(b); }
        else for (const x of [L, R]) { const k = Math.sign(x) || 1, b = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.004, 16).rotateZ(Math.PI / 2), black), t = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.0055, 0.018), black); b.position.set(x + k * 0.0015, y / 100, -d / 100); t.position.set(x + k * 0.003, y / 100, -d / 100 - 0.009); o.add(b, t); }
      }
      this.lever = hang(o, at([d, y])); this.lever.turnNow = 0;
    }
    if (N.trig) { const b = new THREE.Box3().setFromObject(N.trig); this.blade = hang(N.trig, new THREE.Vector3((b.min.x + b.max.x) / 2, b.max.y, (b.min.z + b.max.z) / 2)); }
    if (this.port) {
      const [d0, d1, y0, y1] = this.port, x = side((d0 + d1) / 2, (y0 + y1) / 2, 1), w = (d1 - d0) / 100, h = (y1 - y0) / 100, hole = new THREE.Mesh(new THREE.PlaneGeometry(w, h).rotateY(Math.PI / 2), hollow);
      hole.position.set(x + 0.0006, (y0 + y1) / 200, -(d0 + d1) / 200); this.shutter = new THREE.Mesh(new THREE.BoxGeometry(0.0016, h * 0.94, w * 0.98).translate(0, 0, -w * 0.49), steel); this.shutter.position.set(x + 0.0008, (y0 + y1) / 200, -d0 / 100 - w * 0.01); this.shutter.wide = w; this.group.add(hole, this.shutter);
    }
    const b = N.bolt && !this.pump && new THREE.Box3().setFromObject(N.bolt); if (b && this.cat === 'pistol') this.c = [-b.max.z * 100, this.r[1]];
    this.brassAt = this.brass ? at([...this.brass, 2]) : this.port ? new THREE.Vector3(0.02, (this.port[2] + this.port[3]) / 200, -(this.port[0] + this.port[1]) / 200) : b ? b.getCenter(new THREE.Vector3()).setX(0.015).setY(b.max.y - 0.01) : this.pump ? at([49.5, 16, 2]) : at([this.c[0], this.c[1] - 2, 2]);
    if (!this.still && !this.pump && !this.bolt && this.id !== 'p90') this.inPort();
    if (this.bolt && N.bolt) { this.knob = hang(N.bolt, new THREE.Vector3(0, this.id === 'awm' ? 0.181 : this.m[1] / 100, N.bolt.position.z)); this.moving = [{ o: this.knob, z: this.knob.position.z, fires: false }]; }
    if (this.legs) {
      const [d, y, long] = this.legs; this.bipod = new THREE.Group(); this.bipod.position.copy(at([d, y])); this.group.add(this.bipod); this.bipod.out = this.id === 'awm' ? 1 : 0; this.bipod.now = this.bipod.out;
      if (this.id !== 'awm') { // the AWM model already stands on its own legs
        const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.016, 0.03), black); this.bipod.add(clamp); this.bipod.pins = [-1, 1].map(k => { const g = new THREE.Group(), l = long / 100; g.position.set(k * 0.014, -0.004, 0); for (const [r, a0, a1, m] of [[0.0062, 0, 0.6, black], [0.0045, 0.55, 0.97, steel]]) g.add(new THREE.Mesh(new THREE.CylinderGeometry(r, r, l * (a1 - a0), 12).translate(0, -l * (a0 + a1) / 2, 0), m)); const foot = new THREE.Mesh(new THREE.SphereGeometry(0.009, 12, 8), black); foot.position.y = -l; foot.scale.y = 0.6; g.add(foot); g.side = k; this.bipod.add(g); return g; });
      }
    }
  }
  inPort() { // what you see in the opening on the side: the round in the chamber when you pull the bolt back a little, or a shell that got stuck
    this.shown = new THREE.Group(); this.shown.add(cartridge(this.cal)); this.shown.visible = false; this.group.add(this.shown);
    this.casing = new THREE.Mesh(new THREE.CylinderGeometry(...[0.5, 0.5].map(k => ROUND[this.cal][1] / 100 * k), ROUND[this.cal][0] / 100 * 0.72, 12).rotateX(Math.PI / 2), this.cal === '12ga' ? plastic : brass); this.casing.visible = false; this.group.add(this.casing);
    this.casing.position.copy(this.brassAt); this.casing.position.x += 0.006; this.casing.position.y += this.cat === 'pistol' ? 0.007 : this.id === 'm82' ? -0.02 : 0.004; this.casing.position.z += this.stroke * 0.3; this.casing.rotation.set(this.cat === 'pistol' ? 1.1 : 0.35, -0.9, 0);
    this.shown.position.copy(this.brassAt); this.shown.position.x = Math.max(0, this.brassAt.x - 0.012); if (this.cat === 'pistol') this.shown.position.y -= 0.004;
  }
  belly() { // how low the front of the gun hangs where you would rest it, in metres
    const d = this.upright ? this.u[0] : this.f[0], h = new THREE.Raycaster(new THREE.Vector3(0, -0.2, -d / 100).applyMatrix4(this.group.matrixWorld), new THREE.Vector3(0, 1, 0).transformDirection(this.group.matrixWorld)).intersectObject(this.group, true).find(x => x.object.visible && !x.object.material.isShaderMaterial);
    return h ? this.group.worldToLocal(h.point.clone()).y : this.f[1] / 100 - 0.03;
  }
  topOff(shape) { // two cartridges at the lips of the magazine
    const top = -1e9, p = new THREE.Vector3(), box = new THREE.Box3(), pts = []; let hi = top;
    shape.traverse(o => { if (!o.isMesh) return; const A = o.geometry.attributes.position; for (let i = 0; i < A.count; i++) { p.fromBufferAttribute(A, i).applyMatrix4(o.matrixWorld); pts.push([p.x, p.y, p.z]); hi = Math.max(hi, p.y); } });
    for (const [x, y, z] of pts) if (y > hi - 0.018) box.expandByPoint(p.set(x, y, z));
    const [l, w] = ROUND[this.cal].map(x => x / 100), g = new THREE.Group(), mid = (box.min.z + box.max.z) / 2, deep = Math.min(0, (box.max.z - box.min.z - l) / 2); g.name = 'rounds';
    for (const i of [0, 1]) { const c = cartridge(this.cal); c.position.set((box.min.x + box.max.x) / 2 + (this.cat === 'pistol' ? 0 : (i ? -1 : 1) * w * 0.28), hi - w * (i ? 0.95 : 0.22), mid + deep * 0); c.rotation.x = this.cat === 'pistol' ? 0.12 : 0.04; g.add(c); }
    g.position.sub(this.home); this.magShape.add(g);
  }
  roundsOn(shape, n) { // show the top rounds only when there are any. In see-through magazines every round is there and they go down one by one
    const r = shape.getObjectByName('rounds'); if (r) r.children.forEach((o, i) => { o.visible = n > i; });
    shape.traverse(o => { if (o.material?.name !== 'bullets') return; if (o.userData.own !== o.uuid) { const g = o.geometry, G = new THREE.BufferGeometry(); G.index = g.index; for (const k in g.attributes) G.setAttribute(k, g.attributes[k]); G.boundingSphere = g.boundingSphere; o.geometry = G; o.userData = { ...o.userData, own: o.uuid }; } o.geometry.setDrawRange(0, Math.round((o.geometry.index ?? o.geometry.attributes.position).count * Math.min(1, n / this.cap) / 3) * 3); });
    return shape;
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
    if (mode !== 'safe' && this.chamber === 'live' && this.travel <= 0.01 && !this.locked && rand() < this.risk(game) * 0.4) { this.chamber = 'dud'; if (!fresh) play('click', { volume: 0.7 }); game.jammed('Bad round', this); } // the pin falls and nothing happens
    if (mode === 'safe' || this.chamber !== 'live' || this.travel > 0.01 || this.locked) { if (fresh) play('click', { volume: 0.5 }); this.burst = 0; return false; }
    this.wait = Math.max(this.wait, -dt) + 60 / this.rpm; this.burst--;
    this.fire(game, steady, brace);
    return true;
  }
  fire(game, steady, brace = {}) { // brace: { shoulder, low, shake }
    const c = this.ballistics, q = this.group.getWorldQuaternion(new THREE.Quaternion()), pos = this.world(this.muzzle);
    const e = elevation(this.round, this.sightHeight, this.zero), forward = new THREE.Vector3(0, 0, -1).applyQuaternion(q), right = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
    for (let i = 0; i < (c.pellets ?? 1); i++) {
      const s = c.pellets ? c.spread ?? 0.014 : this.cat === 'sniper' ? 0.00012 : 0.0006;
      const dir = new THREE.Vector3(rand(-s, s), Math.sin(e) + rand(-s, s), -Math.cos(e)).applyQuaternion(q).normalize();
      game.fx.shoot(pos, dir, this.round, null, c.tracer, this.still && this.flyer(), this.quietNow);
    }
    game.trainer?.fired(this); game.fx.flash(pos, forward, 0.7 + c.kick * 0.35, this.quietNow);
    if (this.quietNow) play('quiet', { volume: 0.4 + c.quiet / 110, rate: c.pitch, reverb: 0.12 });
    else play('shot', { volume: 0.95, rate: c.pitch, reverb: 0.9 });
    // recoil from the real numbers: the push of the bullet and powder, the gun's weight and how well you hold it. Small guns turn in your wrists, long guns shove your shoulder back and climb
    const J = impulse(c, this.brake, this.quietNow), pistol = this.cat === 'pistol', kg = this.weight, loose = 1 + (brace.shake ?? 0) * 0.7;
    const hold = (pistol ? steady ? 1 : 1.5 : (steady ? 1 : 1.7) * (brace.shoulder ? 1 : 1.3) * (this.upright ? 0.85 : 1)) * (brace.rest ? 0.36 : brace.low ? 0.75 : 1) * loose * RULES.recoil;
    const kick = Math.min((pistol ? 0.032 * J * (J / 3) ** 0.6 / (kg + 0.9) : 0.0078 * J * (J / 8) ** 0.25 / kg ** 0.3) * hold, 0.6); // how far one shot turns the gun, in radians
    this.ease = pistol ? 14 : clamp(15 - J * 0.28, 8, 14); this.since = 0; // a big kick takes longer to come back from
    // each shot is three hits: the bullet leaving, the slide or bolt slamming into its stop, then slamming shut, which dips the muzzle
    const auto = !(this.bolt || this.pump || this.still), last = this.cycleTime, side = kick * rand(-0.08, 0.13) * (brace.left ? -1 : 1), twist = kick * rand(0, 0.08), shove = RULES.recoil * Math.min(J * 0.36 / kg ** 0.25 * (pistol ? 1.3 : steady ? 1 : 1.3) * (brace.shoulder || pistol ? 1 : 1.3), 5.5), up = kick * rand(0.88, 1.12);
    for (const [t, k] of auto ? [[0, pistol ? 0.45 : 0.6], [last * 0.25, pistol ? 0.7 : 0.55], [last, pistol ? -0.3 : -0.2]] : [[0, 1]]) this.beats.push({ t, up: up * k, side: side * k, roll: twist * k, back: shove * k });
    // what the gun turns around: the stock stays in your shoulder and the grip rides up with your hand; a pistol turns around your wrists and elbows
    if (brace.shoulder) this.pivot.set(0, (this.g[1] + 3) / 100, 0.03); else this.pivot.set(0, this.g[1] / 100 - 0.04, -this.g[0] / 100 + (pistol ? 0.17 : 0.12));
    const drift = kick * (brace.rest ? 0.06 : this.cat === 'lmg' ? 0.5 : 0.32); this.climb = Math.min(this.climb + drift * rand(0.7, 1.3), 0.4); this.drift = clamp(this.drift + drift * rand(-0.3, 0.45), -0.2, 0.2); // full auto climbs, and a little to the right, until you pull it back down
    if (this.still) { this.feed(); this.spin = (this.spin ?? 0) + 1; if (this.id === 'rpg') { const q2 = forward.clone().negate(), rear = this.world(at([0, this.m[1]])); game.fx.flash(rear, q2, 5); for (let i = 0; i < 16; i++) game.fx.smoke.add(rear, { life: rand(0.8, 2.4), size: 0.3, grow: rand(1.5, 3.4), color: [0.62, 0.6, 0.56], alpha: 0.5, v: q2.clone().multiplyScalar(rand(4, 20)).add(new THREE.Vector3(rand(-2, 2), rand(-1, 2), rand(-2, 2))) }); } }
    else if (this.bolt || this.pump) this.chamber = 'spent';
    else if (rand() < this.risk(game, steady) * 0.6 && this.mag > 0 && !this.open) { this.chamber = null; this.stuck = true; this.cycle = 0; game.jammed('Stuck shell', this); } // the empty shell did not get out of the way
    else { this.throwBrass(game, true); this.feed(); this.cycle = 0; if (!this.chamber && !this.open) this.locked = true; }
    game.team.hot = 10; game.noise(pos, this.quietNow ? c.quiet : c.noise); if (!this.quietNow) for (const x of game.squad.list) x.flashed(pos, game.world.night ? 2.5 : 1);
    game.stats.shots++;
  }
  risk(game, steady = true) { // chance of trouble with each shot. Good guns with good ammo: about one in 2,000
    const often = [0, 1, 20][RULES.jams]; if (!often || this.still || game.tutorial || game.trainer) return 0;
    return often / 2000 * (this.cal === '.22' ? 8 : 1) * (this.cap > (this.cat === 'pistol' ? 25 : 45) && this.cat !== 'lmg' ? 3 : 1) * (this.cat === 'pistol' && !steady ? 4 : 1); // cheap .22 ammo, big drums and a pistol in one loose hand all make it worse
  }
  throwBrass(game, fired = false) {
    const whole = !this.stuck && this.chamber !== 'spent' && this.chamber && !fired; this.stuck = false; // not fired yet: the whole round comes out
    const p = this.world(this.brassAt);
    game.fx.eject(p, new THREE.Vector3(1, 0, 0).transformDirection(this.group.matrixWorld), this.cat === 'pistol' || this.cat === 'smg' ? 0.55 : this.cal === '.50' ? 2.2 : this.cal === '.22' ? 0.35 : 1.1, game.player.feet.y, whole ? (ROUNDS[this.cal] ??= cartridge(this.cal)).clone(true) : null);
    this.chamber = null;
  }
  feed() { if (this.mag > 0) { this.mag--; if (this.parts.mag) this.roundsOn(this.parts.mag, this.mag); this.chamber = 'live'; } else this.chamber = null; }

  // working the action by hand. travel = how far back it is pulled, in metres
  pull(travel, game) {
    const max = this.stroke, was = this.travel;
    this.travel = clamp(travel, 0, max);
    if (!this.opened && this.travel > max * 0.8) { this.opened = true; this.locked = false; if (this.chamber || this.stuck) this.throwBrass(game); play('boltBack', { volume: 0.7, rate: this.cat === 'pistol' ? 1.25 : 1 }); return true; }
    if (this.opened && this.travel < max * 0.3 && was >= max * 0.3) { this.shut(); return true; }
    return false;
  }
  shut() { if (this.opened) { this.opened = false; this.feed(); play('boltHome', { volume: 0.75, rate: this.cat === 'pistol' ? 1.25 : 1 }); } this.travel = 0; }
  grabBolt() { if (this.locked) { this.opened = true; this.locked = false; this.travel = this.stroke; } }

  dropMag() {
    if (this.mag === null || this.tube) return null;
    const m = this.roundsOn(this.magShape.clone(true), this.mag); m.userData.mag = { gun: this, rounds: this.mag };
    this.group.updateMatrixWorld(); m.position.copy(this.world(this.home)); this.group.getWorldQuaternion(m.quaternion);
    this.mag = null; if (this.parts.mag) this.parts.mag.visible = false;
    play('magOut', { volume: 0.7 });
    return m;
  }
  flyer() { const g = this.magShape.clone(true); g.traverse(o => { o.frustumCulled = false; }); return g; }
  insertMag(rounds = this.cap) {
    if (this.still && !this.chamber) { this.chamber = 'live'; play('magIn', { volume: 0.8 }); return true; }
    if (this.tube) { if (this.mag >= this.cap) return false; this.mag++; play('magIn', { volume: 0.5, rate: 1.5 }); return true; }
    this.mag = rounds; if (this.parts.mag) this.roundsOn(this.parts.mag, rounds).visible = true;
    play('magIn', { volume: 0.8 });
    return true;
  }
  needsMag() { return this.tube ? this.mag < this.cap || !!this.still && !this.chamber : this.mag === null; }

  nextLamp() { if (!this.canLaser) return false; this.lamp = (this.lamp + 1) % 4; play('switch', { volume: 0.5 }); return true; }
  adjustZero(step) { const max = this.cat === 'sniper' ? 1700 : 600; this.zero = clamp(Math.round((this.zero + step) / 100) * 100, 100, max); play('switch', { volume: 0.6 }); }

  get cycleTime() { return Math.min(this.cat === 'pistol' ? 0.095 : 0.085, 52 / this.rpm); } // how long the slide or bolt takes to go back and forth
  settle(dt) { // recoil fades and moving parts slide back
    const w = this.ease * 1.2, B = this.beats, hit = w / 0.52;
    for (let i = B.length; i--;) { const b = B[i]; b.t -= dt; if (b.t < dt * 0.5) { this.vUp += b.up * hit; this.vSide += b.side * hit; this.vRoll += b.roll * hit * 1.4; this.vBack += b.back; B.splice(i, 1); } }
    swing(this, 'up', 'vUp', w, 0.55, dt); swing(this, 'side', 'vSide', w, 0.55, dt); swing(this, 'roll', 'vRoll', w * 1.4, 0.5, dt); swing(this, 'back', 'vBack', 24, 0.75, dt);
    this.since += dt; const calm = Math.exp(-dt / (this.since < 0.16 ? 1.1 : 0.28)); this.climb *= calm; this.drift *= calm;
    const last = this.cycleTime; if (this.cycle !== undefined && (this.cycle += dt) > last) this.cycle = undefined; // the bolt or slide flying back and forth
    const fly = this.cycle !== undefined ? this.stroke * 0.95 * Math.sin(Math.PI * Math.min(1, (this.cycle + 0.012) / last)) : 0, open = this.locked ? this.stroke * 0.9 : this.stuck ? this.stroke * 0.5 : 0, hand = Math.max(this.travel, (this.slid ?? 0) - dt * 1.7); // let go and the spring runs it home
    this.slid = hand; const turnUp = this.knob ? clamp(hand / 0.014, 0, 1) : 0, back = this.knob ? Math.max(0, hand - 0.012) : hand;
    for (const m of this.moving) m.o.position.z = m.z + Math.max(back, m.fires ? Math.max(open, fly) : 0);
    if (this.knob) this.knob.rotation.z = turnUp * 1.05;
    if (this.shutter) this.shutter.scale.z = Math.max(0.04, 1 - Math.max(hand, open, fly) / this.shutter.wide);
    if (this.lever) { const L = this.lever, [d, , one, two, how] = this.sel, want = [0, one, two, two][this.modes[0] === 'safe' ? this.mode : 1]; L.turnNow += clamp(want - L.turnNow, -dt * (how === 'push' ? 9 : 900), dt * (how === 'push' ? 9 : 900)); if (how === 'push') { if (this.id === 'uzi' || this.id === 'm590') L.position.z = -d / 100 - L.turnNow * 0.014; else L.position.x = L.turnNow * 0.005; } else L.rotation[how === 'flat' ? 'y' : 'x'] = L.turnNow * Math.PI / 180; }
    if (this.shown) { this.casing.visible = !!this.stuck; this.shown.visible = !!this.chamber && this.chamber !== 'spent' && hand > this.stroke * 0.1 && !this.opened; this.shown.position.z = this.brassAt.z + hand * 0.8; }
    if (this.slugs) { this.turned = (this.turned ?? 0) + clamp((this.spin ?? 0) - (this.turned ?? 0), -dt * 9, dt * 9); this.drumAt.rotation.z = -this.turned * Math.PI / 3; const n = this.mag + (this.chamber ? 1 : 0); this.slugs.forEach((o, i) => { o.visible = (i - (this.spin ?? 0) % 6 + 6) % 6 < n; }); }
    if (this.id === 'rpg') this.parts.mag.visible = !!this.chamber;
    if (this.blade) this.blade.rotation.x = -(this.squeeze ?? 0) * 0.22;
    if (this.bipod?.pins) { const B = this.bipod; B.now += clamp(B.out - B.now, -dt * 5, dt * 5); const e = B.now * B.now * (3 - 2 * B.now); for (const g of B.pins) g.rotation.set((1 - e) * Math.PI / 2 * 0.98, 0, g.side * 0.42 * e); }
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

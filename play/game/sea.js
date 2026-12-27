// The sea: rolling waves that break and foam where the water gets shallow
import * as THREE from 'three';
import { tex, play, rand } from './core.js';
import { lit } from './light.js';

export async function makeSea(map, group) {
  const axis = (a, b, step, near) => { const c = [a]; for (let x = a, s = step; x < b;) { x += s; if (Math.abs(x) > near) s *= 1.22; c.push(Math.min(x, b)); } return c; };
  const { level = 0, open = false } = map.sea ?? {}, right = axis(0, map.isle ? 20000 : open ? 2000 : 1400, map.isle ? 8 : open ? 2.5 : 5, map.isle ? 984 : 90), X = [...right.slice(1).reverse().map(x => -x), ...right], Z = open || map.isle ? X : axis(38, 2200, 0.8, 84), P = [], D = [], K = 6, tiles = Array.from({ length: K * K }, () => []); // open: water on every side, with a long slow swell
  for (const z of Z) for (const x of X) { P.push(x, level, z); D.push(open ? 9 : Math.min(9, -map.height(x, z))); }
  for (let j = 0; j < Z.length - 1; j++) for (let i = 0; i < X.length - 1; i++) {
    const at = j * X.length + i, b = at + X.length; if (Math.max(D[at], D[at + 1], D[b], D[b + 1]) < -0.6) continue; // dry land
    tiles[Math.floor(j * K / (Z.length - 1)) * K + Math.floor(i * K / (X.length - 1))].push(at, b, at + 1, b, b + 1, at + 1);
  }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(P, 3)).setAttribute('deep', new THREE.Float32BufferAttribute(D, 1)).setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => i % 3 === 1 ? 1 : 0), 3));
  const [waves, foam] = await Promise.all([tex('sea_n'), tex('foam')]), clock = { value: 0 };
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.1, metalness: 0, transparent: true, depthWrite: false });
  if (open) mat.defines.OPEN = '';
  mat.onBeforeCompile = s => {
    lit(s); Object.assign(s.uniforms, { uTime: clock, uSwell: { value: open ? 0.34 : 0.1 }, uWaves: { value: waves }, uFoam: { value: foam } });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute float deep; uniform float uTime, uSwell; varying vec3 vSea; varying vec2 vDeep;
      float swell(vec2 p, float d) { // height of the water at a spot
        float bend = sin(p.x * 0.045) * 1.4 + sin(p.x * 0.17 + 2.0) * 0.5;
        float roll = 0.5 + 0.5 * sin(p.y * 0.42 + uTime * 0.95 + bend), far = sin(p.y * 0.16 + p.x * 0.05 + uTime * 0.6);
        #ifdef OPEN
          far = far * 0.6 + 0.4 * sin(p.x * 0.11 - p.y * 0.07 + uTime * 0.7 + 1.3) + 0.22 * sin(p.y * 0.27 + p.x * 0.31 + uTime * 1.05); // swells from different sides
          far *= 1.0 - smoothstep(60.0, 330.0, distance(p, cameraPosition.xz)); // far away they are smaller than the net of points
        #endif
        float breaker = 0.42 * smoothstep(0.05, 0.75, d) * (1.0 - smoothstep(1.5, 4.5, d));
        return pow(roll, 5.0) * breaker + far * uSwell * smoothstep(0.6, 4.0, d) + 0.07 * sin(uTime * 0.95 + bend + 24.0) + 0.02;
      }`).replace('#include <beginnormal_vertex>', `float seaY = swell(position.xz, deep);
      vec3 objectNormal = normalize(vec3(seaY - swell(position.xz + vec2(0.5, 0.0), deep), 0.5, seaY - swell(position.xz + vec2(0.0, 0.5), deep - 0.02)));`)
      .replace('#include <begin_vertex>', 'vec3 transformed = vec3(position.x, position.y + seaY, position.z);\nvSea = position; vDeep = vec2(deep + seaY, pow(0.5 + 0.5 * sin(position.z * 0.42 + uTime * 0.95 + sin(position.x * 0.045) * 1.4 + sin(position.x * 0.17 + 2.0) * 0.5 - 0.5), 4.0));');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime; uniform sampler2D uWaves; uniform sampler2D uFoam; varying vec3 vSea; varying vec2 vDeep; float froth;')
      .replace('#include <map_fragment>', `
        float d = vDeep.x; vec2 at = vSea.xz;
        float lace = texture2D(uFoam, at * 0.17 + vec2(sin(uTime * 0.12) * 0.1, uTime * 0.03)).r, lace2 = texture2D(uFoam, at.yx * 0.071 - vec2(uTime * 0.02, 0.0)).r;
        float edge = 1.0 - smoothstep(0.02, 0.16, d + (lace - 0.5) * 0.09), trail = (1.0 - smoothstep(0.08, 0.7, d)) * smoothstep(0.2, 0.9, lace * (0.45 + lace2)) * 0.7;
        float crest = smoothstep(0.55, 0.95, vDeep.y) * smoothstep(0.15, 0.5, d) * (1.0 - smoothstep(0.9, 1.7, d)) * smoothstep(0.12, 0.55, lace + lace2 * 0.7);
        froth = clamp(edge * 0.75 + trail + crest * 1.1, 0.0, 1.0) * smoothstep(0.0, 0.02, d);
        #ifdef OPEN
          float bow = clamp((at.y - 34.7) / 24.2, 0.0, 1.0), side = max(abs(at.x) - 10.0 * pow(1.0 - bow * bow, 0.45), -60.0 - at.y); // foam where the water slaps the hull, and a few whitecaps
          float wash = (1.0 - smoothstep(0.0, 1.1 + 0.6 * sin(at.y * 0.35 + uTime * 0.7), side)) * step(at.y, 60.5);
          froth = clamp(wash * smoothstep(0.25, 0.95, lace * 0.7 + lace2 * 0.5 + wash * 0.25) * 0.75 + smoothstep(9.2, 9.42, d) * smoothstep(0.62, 0.95, lace + lace2 * 0.6) * 0.7, 0.0, 0.9);
        #endif
        vec3 water = mix(vec3(0.055, 0.17, 0.165), vec3(0.006, 0.045, 0.07), smoothstep(0.2, 5.5, d));
        diffuseColor.rgb = mix(water, vec3(0.82, 0.86, 0.86), froth);
        diffuseColor.a = max(froth, smoothstep(0.0, 1.5, d) * 0.72 + smoothstep(0.0, 0.03, d) * 0.22);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.09 + 0.2 * smoothstep(40.0, 500.0, length(vViewPosition)), 0.85, froth);')
      .replace('#include <normal_fragment_maps>', `
        float calm = smoothstep(0.0, 0.5, d) * 0.8 + 0.2, near = 1.0 - smoothstep(30.0, 420.0, length(vViewPosition)) * 0.75;
        vec2 w = (texture2D(uWaves, at * 0.19 + vec2(uTime * 0.018, -uTime * 0.05)).xy + texture2D(uWaves, at.yx * 0.043 + vec2(-uTime * 0.011, uTime * 0.009)).xy - 1.0) * vec2(1.0, 1.0) * calm * near;
        normal = normalize(normal + (viewMatrix * vec4(w.x, 0.0, -w.y, 0.0)).xyz * 0.55);`);
  };
  for (const index of tiles) { // in pieces, so the water behind you is not drawn
    if (!index.length) continue; const part = new THREE.BufferGeometry(), box = new THREE.Box3(), v = new THREE.Vector3(); for (const k in g.attributes) part.setAttribute(k, g.attributes[k]); part.setIndex(index);
    for (const i of index) box.expandByPoint(v.fromArray(P, i * 3)); part.boundingSphere = box.expandByScalar(2).getBoundingSphere(new THREE.Sphere());
    const mesh = new THREE.Mesh(part, mat); mesh.receiveShadow = true; mesh.renderOrder = 2; group.add(mesh);
  }
  let next = 0;
  return { update(dt, ear) { // one breaker after another, louder the closer you stand
    clock.value += dt; next -= dt; if (next > 0) return; next = rand(2.2, 4.2); if (open) { play('surf', { at: new THREE.Vector3(Math.sign(ear.x || 1) * 11, level, ear.z + rand(-16, 16)), volume: rand(0.3, 0.6), rate: rand(0.7, 0.95), far: 9 }); return; }
    if (map.isle) { const r = Math.hypot(ear.x, ear.z) || 1; let k = 1; while (k < 30 && map.height(ear.x + ear.x / r * k * 5, ear.z + ear.z / r * k * 5) > 0) k++; if (k < 30) play('surf', { at: new THREE.Vector3(ear.x + ear.x / r * k * 5, 0.2, ear.z + ear.z / r * k * 5), volume: rand(0.5, 0.95), rate: rand(0.8, 1.1), far: 9 }); return; }
    const x = ear.x + rand(-26, 26); let z = 80; while (z > 40 && map.height(x, z) < -0.2) z -= 1; play('surf', { at: new THREE.Vector3(x, 0.2, z), volume: rand(0.5, 0.95), rate: rand(0.8, 1.1), far: 9 });
  } };
}

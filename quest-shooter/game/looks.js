// How the game looks: realistic, cartoon or blocky. One switch that every material reads, so it changes at once without loading anything
import * as THREE from 'three';

export const LOOK = { value: 0 }; // 0 realistic, 1 cartoon, 2 blocky
const L = THREE.ShaderLib.physical;
L.fragmentShader = L.fragmentShader.replace('#include <common>', `#include <common>
uniform float look;
vec4 seen(sampler2D s, vec2 uv) {
  if (look < 0.5) return texture(s, uv);
  if (look < 1.5) { vec4 c = texture(s, uv, 4.0); c.a = texture(s, uv).a; return c; } // cartoon: colours without the fine detail
  vec2 n = vec2(textureSize(s, 0)), g = min(n, vec2(20.0)), d = max(abs(dFdx(uv)), abs(dFdy(uv))) * n; // blocky: big square pixels
  return textureLod(s, (floor(uv * g) + 0.5) / g, max(log2(n.x / g.x), log2(max(max(d.x, d.y), 1.0))));
}`)
  .replace('#include <map_fragment>', '#undef texture2D\n#define texture2D(s, uv) seen(s, uv)\n#include <map_fragment>')
  .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif (look > 0.5) roughnessFactor = max(roughnessFactor, 0.8);')
  .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nif (look > 0.5) metalnessFactor *= 0.15;')
  .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (look > 1.5) normal = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))); else if (look > 0.5) normal = nonPerturbedNormal;')
  .replace('#include <opaque_fragment>', `if (look > 0.5) {
    vec3 grey = vec3(0.3, 0.6, 0.1), base = max(diffuseColor.rgb, vec3(0.012)); float g = dot(base, grey), l = max(dot(outgoingLight, grey) / g, 0.0005);
    vec3 tint = clamp(outgoingLight / (base * l), 0.75, 1.35); base = max(mix(vec3(g), base, look > 1.5 ? 1.4 : 1.8), 0.0) * min(pow(g, -0.3) * 0.75, 1.5); // cleaner, brighter colours
    if (look < 1.5) l = exp2(floor(log2(l) * 1.1 + 0.5) / 1.1); // light comes in steps
    outgoingLight = base * l * tint;
    if (look < 1.5) { float rim = abs(dot(normalize(vViewPosition), nonPerturbedNormal)); outgoingLight *= 1.0 - 0.85 * smoothstep(0.34, 0.2, rim) * smoothstep(0.002, 0.008, fwidth(rim)) * smoothstep(90.0, 25.0, length(vViewPosition)); } // a dark line around round things
  }
  #include <opaque_fragment>`);

// ---------- Blocky people: boxes on the same skeleton, so they walk, aim and fall like the real ones ----------
const SKIN = 0xd9a37c, CLOTHES = { // shirt, sleeves, trousers, shoes, hat (or none), vest (or none)
  gunman1: [0x7b3f35, 0x7b3f35, 0x3d4a63, 0x2a211c], gunman2: [0x3f6b8c, 0x3f6b8c, 0x55504a, 0x2a211c], gunman3: [0x6d6a4a, 0x6d6a4a, 0x4b4437, 0x2a211c, 0x3a352c], gunman4: [0x59643f, 0x59643f, 0x6b5f47, 0x2a211c, 0x8c3b30],
  fsb: [0x4d5a3c, 0x55633f, 0x55633f, 0x1c1c1c, 0x39432c, 0x2f3626], swat: [0x3a4250, 0x3a4250, 0x343b48, 0x17181b, 0x23272f, 0x1f232a],
};
const V = () => new THREE.Vector3(), made = new Map(), paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }); paint.defines.HOT = '0.6 + 0.24 * face + 0.12 * d'; // warm in thermal vision
function shape(mesh, name) {
  const S = mesh.skeleton, toMesh = mesh.bindMatrix.clone().invert(), id = n => S.bones.findIndex(b => b.name === n), at = n => V().setFromMatrixPosition(S.boneInverses[id(n)].clone().invert().premultiply(toMesh));
  const hips = at('Hips'), neck = at('Neck'), up = V().subVectors(neck, hips).normalize(), side = V().subVectors(at('LeftArm'), at('RightArm')).normalize(), front = V().crossVectors(side, up).normalize(), m = at('LeftUpLeg').distanceTo(at('LeftFoot')) / 0.84, [shirt, sleeve, legs, shoes, hat, vest] = CLOTHES[name] ?? CLOTHES.gunman1, P = [], N = [], C = [], I = [], W = [], color = new THREE.Color();
  const box = (bone, a, b, wide, deep, tint, shift = 0) => { // from a to b, sizes in metres
    const y = V().subVectors(b, a), long = y.length(); y.divideScalar(long); const z = V().copy(front).addScaledVector(y, -front.dot(y)); if (z.lengthSq() < 0.2) z.copy(up).addScaledVector(y, -up.dot(y)); z.normalize(); const x = V().crossVectors(y, z), g = new THREE.BoxGeometry(wide * m, long, deep * m).toNonIndexed().applyMatrix4(new THREE.Matrix4().makeBasis(x, y, z).setPosition(V().addVectors(a, b).multiplyScalar(0.5).addScaledVector(z, shift * m)));
    color.setHex(tint); const k = id(bone); for (let i = 0; i < 36; i++) { P.push(...g.attributes.position.array.slice(i * 3, i * 3 + 3)); N.push(...g.attributes.normal.array.slice(i * 3, i * 3 + 3)); C.push(color.r, color.g, color.b); I.push(k, 0, 0, 0); W.push(1, 0, 0, 0); }
  };
  const to = (p, x, y, z) => p.clone().addScaledVector(side, x * m).addScaledVector(up, y * m).addScaledVector(front, z * m), mid = V().lerpVectors(hips, neck, 0.42), chest = id('Spine2') >= 0 ? 'Spine2' : 'Spine1';
  box('Hips', to(hips, 0, -0.1, 0), mid, 0.36, 0.22, legs); box(chest, mid, to(neck, 0, 0.02, 0), 0.42, 0.24, shirt); if (vest) box(chest, to(mid, 0, -0.02, 0), to(neck, 0, -0.05, 0), 0.45, 0.31, vest);
  const head = at('Head'); box('Head', to(head, 0, -0.03, 0.02), to(head, 0, 0.25, 0.02), 0.27, 0.27, SKIN); for (const s of [-1, 1]) box('Head', to(head, s * 0.06, 0.1, 0.155), to(head, s * 0.06, 0.15, 0.155), 0.045, 0.02, 0x1b1b1f); box('Head', to(head, 0, hat ? 0.17 : 0.2, 0.01), to(head, 0, hat ? 0.3 : 0.28, 0.01), 0.3, 0.3, hat ?? 0x33241a);
  for (const s of ['Left', 'Right']) {
    const hand = at(s + 'Hand'), el = at(s + 'ForeArm'), foot = at(s + 'Foot'); box(s + 'Arm', at(s + 'Arm'), el, 0.14, 0.14, sleeve); box(s + 'ForeArm', el, hand, 0.13, 0.13, sleeve); box(s + 'Hand', hand, V().subVectors(hand, el).setLength(0.11 * m).add(hand), 0.11, 0.11, vest ? 0x222222 : SKIN);
    box(s + 'UpLeg', at(s + 'UpLeg'), at(s + 'Leg'), 0.18, 0.19, legs); box(s + 'Leg', at(s + 'Leg'), foot, 0.17, 0.18, legs); box(s + 'Foot', to(foot, 0, -0.08, 0.05), to(foot, 0, 0.03, 0.05), 0.17, 0.3, shoes);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(I, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(W, 4)); return g;
}
export function blocks(mesh, name) { // the box version of this soldier
  if (!made.has(name)) made.set(name, shape(mesh, name)); const o = new THREE.SkinnedMesh(made.get(name), paint); o.bind(mesh.skeleton, mesh.bindMatrix); o.receiveShadow = true; o.frustumCulled = mesh.frustumCulled; o.boundingSphere = mesh.boundingSphere; mesh.parent.add(o); o.position.copy(mesh.position); o.quaternion.copy(mesh.quaternion); o.scale.copy(mesh.scale); return o;
}

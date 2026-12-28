// Daylight in every spot of a map: rooms are darker than the street and brighter near windows and doors.
// The amounts are worked out once per map and saved in assets/light. Also adds fine grain to walls seen up close.
import * as THREE from 'three';
import { LOOK } from './looks.js';

const one = new THREE.Data3DTexture(new Uint8Array([255]), 1, 1, 1);
const U = { look: LOOK, skyMap: { value: one }, skyLow: { value: new THREE.Vector3(-1e4, -1e4, -1e4) }, skySize: { value: new THREE.Vector3(1, 1, 1) }, skyDeep: { value: -1e4 }, deepLit: { value: 0 }, grain: { value: null }, burst: { value: new THREE.Vector4(0, 0, 0, 0) }, lampTint: { value: new THREE.Vector3(1, 0.98, 0.88) } };
let fields = [], field = null; // the huge maps have one for every camp and village; field is the one near you

const L = THREE.ShaderLib.physical;
L.vertexShader = L.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSkyAt;\n#ifdef GRAIN\nvarying vec3 vFace;\n#endif')
  .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
  vec4 skyAt = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    skyAt = instanceMatrix * skyAt;
  #endif
  vec3 skyWay = transformNormalByInverseViewMatrix(transformedNormal, viewMatrix);
  skyAt = modelMatrix * skyAt;
  #ifdef GRAIN
    vFace = skyWay;
  #endif
  vSkyAt = skyAt.xyz;
  #ifndef USE_SKINNING
    vSkyAt += normalize(skyWay) * 0.45;
  #endif`);
L.fragmentShader = L.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSkyAt;\nuniform mediump sampler3D skyMap;\nuniform vec3 skyLow;\nuniform vec3 skySize;\nuniform float skyDeep;\nuniform float deepLit;\nuniform vec4 burst;\nuniform vec3 lampTint;\n#ifdef GRAIN\nvarying vec3 vFace;\nuniform sampler2D grain;\n#endif')
  .replace('#include <map_fragment>', `#include <map_fragment>
  #ifdef GRAIN
    vec3 face = abs(vFace);
    vec2 spot = face.y > max(face.x, face.z) ? vSkyAt.xz : face.x > face.z ? vSkyAt.zy : vSkyAt.xy;
    float speck = texture2D(grain, spot * 0.9).r;
    diffuseColor.rgb *= 0.36 + speck * 1.28;
  #endif`)
  .replace('#include <aomap_fragment>', `#include <aomap_fragment>
  vec3 skyIn = (vSkyAt - skyLow) / skySize;
  vec3 skyOut = abs(skyIn - 0.5); skyOut.y = skyIn.y - 0.5; // open sky begins past the sides and the top, never under the floor
  float skyEdge = vSkyAt.y < skyDeep ? 0.0 : smoothstep(0.42, 0.5, max(skyOut.x, max(skyOut.y, skyOut.z)));
  vec2 skyLamp = texture(skyMap, clamp(skyIn, 0.0, 1.0)).rg * 1.0625;
  float sky = mix(skyLamp.r, 1.0, skyEdge), lamp = skyLamp.g * skyLamp.g * (1.0 - skyEdge);
  reflectedLight.indirectDiffuse *= sky;
  reflectedLight.indirectSpecular *= sky + lamp * 0.35;
  if (vSkyAt.y < skyDeep) lamp += deepLit * min(1.0, lamp * 60.0);
  reflectedLight.indirectDiffuse += lamp * 3.1 * lampTint * BRDF_Lambert(diffuseColor.rgb) * (0.82 + 0.18 * (vec4(normal, 0.0) * viewMatrix).y);
  if (burst.w > 0.0) { vec3 fire = burst.xyz - vSkyAt; float far = dot(fire, fire); reflectedLight.indirectDiffuse += burst.w / (0.6 + far) * vec3(1.0, 0.72, 0.4) * max(0.0, dot((vec4(normal, 0.0) * viewMatrix).xyz, fire / sqrt(far + 0.01)) * 0.8 + 0.2) * BRDF_Lambert(diffuseColor.rgb); }`);

export const lit = s => { Object.assign(s.uniforms, U); };
THREE.MeshStandardMaterial.prototype.onBeforeCompile = lit;

// adds grain to a wall, box or other hard thing
export function rough(m) { if (m.defines.GRAIN === undefined) { m.defines.GRAIN = ''; m.needsUpdate = true; } }

export async function daylight(id, grain, deep = -1e4, night = false) { // deep: below this height you are underground, where the lights are on day and night
  U.grain.value = grain; U.skyDeep.value = deep; U.deepLit.value = night && deep > -1e3 ? 0.3 : 0;
  for (const f of fields) f.tex?.dispose();
  U.skyMap.value = one; fields = []; field = null; U.skyLow.value.setScalar(-1e4); U.skySize.value.setScalar(1);
  const r = id === 'ghost' || id === 'field' ? null : await fetch(`./assets/light/${id}.gz`); if (!r?.ok) return; // these two lie under the open sky
  const all = new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  for (let at = 0; at < all.length;) {
    const [nx, ny, nz, two] = new Uint16Array(all.buffer, at, 4), [x, y, z, step, up] = new Float32Array(all.buffer, at + 8, 5), n = nx * ny * nz * (two ? 2 : 1);
    fields.push({ two, data: all.slice(at + 28, at + 28 + n), nx, ny, nz, x, y, z, step, up }); at += 28 + n + 3 & ~3;
  }
  show(fields[0]);
}
function picture(f) { const t = new THREE.Data3DTexture(f.data, f.nx, f.ny, f.nz); t.format = f.two ? THREE.RGFormat : THREE.RedFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t; }
function show(f) { field = f; U.skyMap.value = f.tex ??= picture(f); U.skyLow.value.set(f.x, f.y, f.z); U.skySize.value.set(f.nx * f.step, f.ny * f.up, f.nz * f.step); }
export function lightNear(p, way) { // the light of the place you are at, or the one you look at through a scope
  if (fields.length < 2) return; let best = field, least = 1e9;
  for (const f of fields) {
    const w = f.nx * f.step / 2, d = f.nz * f.step / 2, x = f.x + w - p.x, z = f.z + d - p.z, l = way && x * way.x + z * way.z, off = !way ? Math.hypot(Math.max(0, Math.abs(x) - w), Math.max(0, Math.abs(z) - d)) : l > 0 ? Math.abs(x * way.z - z * way.x) / l : 1e8;
    if (off < least) { least = off; best = f; }
  }
  if (best !== field) show(best);
}
export function skyAt(p) { // 1 out in the open, near 0 deep inside a building
  const f = field; if (!f) return 1;
  const i = Math.floor((p.x - f.x) / f.step), j = Math.floor((p.y - f.y) / f.up), k = Math.floor((p.z - f.z) / f.step);
  return i < 0 || j < 0 || k < 0 || i >= f.nx || j >= f.ny || k >= f.nz ? 1 : f.two ? Math.min(1, f.data[(i + f.nx * (j + f.ny * k)) * 2] / 240 + (f.data[(i + f.nx * (j + f.ny * k)) * 2 + 1] / 240) ** 2 * 0.8) : f.data[i + f.nx * (j + f.ny * k)] / 240;
}

export function openSky(x, y, z, wide, tall, step) { // a place with no walls worked out ahead, so its lamps have something to fill
  const nx = Math.ceil(wide / step), ny = Math.ceil(tall / step), data = new Uint8Array(nx * nx * ny * 2); for (let i = 0; i < data.length; i += 2) data[i] = 240;
  const f = { two: 1, data, nx, ny, nz: nx, x: x - wide / 2, y, z: z - wide / 2, step, up: step }; fields.push(f); if (!field) show(f);
}
export const cells = p => fields.find(f => p.x > f.x && p.z > f.z && p.x < f.x + f.nx * f.step && p.z < f.z + f.nz * f.step) ?? (fields.length === 1 ? field : null);
// the light of lamps at night: how bright each spot is. Leave out to go back to the map's own lamps
export function lampLevels(f, sum) {
  U.lampTint.value.set(1, sum ? 0.84 : 0.98, sum ? 0.6 : 0.88); if (!f || !sum) return; const n = f.nx * f.ny * f.nz;
  if (!f.two) { const d = new Uint8Array(n * 2); for (let i = 0; i < n; i++) d[i * 2] = f.data[i]; f.tex?.dispose(); f.data = d; f.two = 1; f.tex = picture(f); if (f === field) show(f); }
  f.own ??= f.data.slice(); for (let i = 0; i < n; i++) { const own = f.own[i * 2 + 1] / 240; f.data[i * 2 + 1] = Math.min(255, Math.sqrt(own * own + (sum ? sum[i] : 0) / 3) * 240); }
  if (f.tex) f.tex.needsUpdate = true;
}
export function lampAt(p) { // lamp light at a spot: 0 dark, 1 right under a lamp
  const f = field; if (!f?.two) return 0; const i = Math.floor((p.x - f.x) / f.step), j = Math.floor((p.y - f.y) / f.up), k = Math.floor((p.z - f.z) / f.step);
  return i < 0 || j < 0 || k < 0 || i >= f.nx || j >= f.ny || k >= f.nz ? 0 : under(p, (f.data[(i + f.nx * (j + f.ny * k)) * 2 + 1] / 240) ** 2);
}
const under = (p, l) => p.y < U.skyDeep.value ? l + U.deepLit.value * Math.min(1, l * 60) : l;
// gunfire and explosions light up what is around them for a moment
export function flare(p, strength) { U.burst.value.set(p.x, p.y, p.z, Math.max(U.burst.value.w, strength)); }
export const burning = () => U.burst.value.w;
export function fade(dt) { const b = U.burst.value; b.w = b.w > 0.02 ? b.w * Math.exp(-dt * 42) : 0; }

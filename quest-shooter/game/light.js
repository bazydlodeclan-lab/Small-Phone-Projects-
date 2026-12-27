// Daylight in every spot of a map: rooms are darker than the street and brighter near windows and doors.
// The amounts are worked out once per map and saved in assets/light. Also adds fine grain to walls seen up close.
import * as THREE from 'three';
import { LOOK } from './looks.js';

const one = new THREE.Data3DTexture(new Uint8Array([255]), 1, 1, 1);
const U = { look: LOOK, skyMap: { value: one }, skyLow: { value: new THREE.Vector3(-1e4, -1e4, -1e4) }, skySize: { value: new THREE.Vector3(1, 1, 1) }, skyDeep: { value: -1e4 }, deepLit: { value: 0 }, grain: { value: null }, burst: { value: new THREE.Vector4(0, 0, 0, 0) }, lampTint: { value: new THREE.Vector3(1, 0.98, 0.88) } };
let field = null;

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
  if (U.skyMap.value !== one) U.skyMap.value.dispose();
  U.skyMap.value = one; field = null; U.skyLow.value.setScalar(-1e4); U.skySize.value.setScalar(1);
  const r = id === 'woods' || id === 'ghost' || id === 'field' || id === 'valley' || id === 'island' || id === 'desert' ? null : await fetch(`./assets/light/${id}.gz`); if (!r?.ok) return; // the huge maps lie under the open sky
  const all = new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  const [nx, ny, nz, two] = new Uint16Array(all.buffer, 0, 4), [x, y, z, step, up] = new Float32Array(all.buffer, 8, 5), data = all.slice(28);
  const t = new THREE.Data3DTexture(data, nx, ny, nz); t.format = two ? THREE.RGFormat : THREE.RedFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true;
  U.skyMap.value = t; U.skyLow.value.set(x, y, z); U.skySize.value.set(nx * step, ny * up, nz * step);
  field = { two, data, nx, ny, nz, x, y, z, step, up };
}
export function skyAt(p) { // 1 out in the open, near 0 deep inside a building
  const f = field; if (!f) return 1;
  const i = Math.floor((p.x - f.x) / f.step), j = Math.floor((p.y - f.y) / f.up), k = Math.floor((p.z - f.z) / f.step);
  return i < 0 || j < 0 || k < 0 || i >= f.nx || j >= f.ny || k >= f.nz ? 1 : f.two ? Math.min(1, f.data[(i + f.nx * (j + f.ny * k)) * 2] / 240 + (f.data[(i + f.nx * (j + f.ny * k)) * 2 + 1] / 240) ** 2 * 0.8) : f.data[i + f.nx * (j + f.ny * k)] / 240;
}

export const cells = () => field;
// the light of lamps at night: how bright each spot is. Leave out to go back to the map's own lamps
export function lampLevels(sum) {
  const f = field; U.lampTint.value.set(1, sum ? 0.84 : 0.98, sum ? 0.6 : 0.88); if (!f || !sum) return; const n = f.nx * f.ny * f.nz;
  if (!f.two) { const d = new Uint8Array(n * 2); for (let i = 0; i < n; i++) d[i * 2] = f.data[i]; const t = new THREE.Data3DTexture(d, f.nx, f.ny, f.nz); t.format = THREE.RGFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; U.skyMap.value.dispose(); U.skyMap.value = t; f.data = d; f.two = 1; }
  f.own ??= f.data.slice(); for (let i = 0; i < n; i++) { const own = f.own[i * 2 + 1] / 240; f.data[i * 2 + 1] = Math.min(255, Math.sqrt(own * own + (sum ? sum[i] : 0) / 3) * 240); }
  U.skyMap.value.needsUpdate = true;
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

// Daylight in every spot of a map: rooms are darker than the street and brighter near windows and doors.
// The amounts are worked out once per map and saved in assets/light. Also adds fine grain to walls seen up close.
import * as THREE from 'three';

const one = new THREE.Data3DTexture(new Uint8Array([255]), 1, 1, 1);
const U = { skyMap: { value: one }, skyLow: { value: new THREE.Vector3(-1e4, -1e4, -1e4) }, skySize: { value: new THREE.Vector3(1, 1, 1) }, grain: { value: null } };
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
L.fragmentShader = L.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSkyAt;\nuniform mediump sampler3D skyMap;\nuniform vec3 skyLow;\nuniform vec3 skySize;\n#ifdef GRAIN\nvarying vec3 vFace;\nuniform sampler2D grain;\n#endif')
  .replace('#include <map_fragment>', `#include <map_fragment>
  #ifdef GRAIN
    vec3 face = abs(vFace);
    vec2 spot = face.y > max(face.x, face.z) ? vSkyAt.xz : face.x > face.z ? vSkyAt.zy : vSkyAt.xy;
    float speck = texture2D(grain, spot * 0.9).r;
    diffuseColor.rgb *= 0.36 + speck * 1.28;
  #endif`)
  .replace('#include <aomap_fragment>', `#include <aomap_fragment>
  vec3 skyIn = (vSkyAt - skyLow) / skySize;
  vec3 skyOut = abs(skyIn - 0.5);
  float skyEdge = smoothstep(0.42, 0.5, max(skyOut.x, max(skyOut.y, skyOut.z)));
  vec2 skyLamp = texture(skyMap, clamp(skyIn, 0.0, 1.0)).rg * 1.0625;
  float sky = mix(skyLamp.r, 1.0, skyEdge), lamp = skyLamp.g * skyLamp.g * (1.0 - skyEdge);
  reflectedLight.indirectDiffuse *= sky;
  reflectedLight.indirectSpecular *= sky + lamp * 0.35;
  reflectedLight.indirectDiffuse += lamp * 3.1 * vec3(1.0, 0.98, 0.88) * BRDF_Lambert(diffuseColor.rgb) * (0.82 + 0.18 * (vec4(normal, 0.0) * viewMatrix).y);`);

export const lit = s => { Object.assign(s.uniforms, U); };
THREE.MeshStandardMaterial.prototype.onBeforeCompile = lit;

// adds grain to a wall, box or other hard thing
export function rough(m) { if (m.defines.GRAIN === undefined) { m.defines.GRAIN = ''; m.needsUpdate = true; } }

export async function daylight(id, grain) {
  U.grain.value = grain;
  if (U.skyMap.value !== one) U.skyMap.value.dispose();
  U.skyMap.value = one; field = null; U.skyLow.value.setScalar(-1e4); U.skySize.value.setScalar(1);
  const r = await fetch(`./assets/light/${id}.gz`); if (!r.ok) return;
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

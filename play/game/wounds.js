// Bullet holes, cuts and blood soaking through the clothes. They stick to the body and keep spreading while it bleeds
import * as THREE from 'three';
import { warm } from './thermal.js';
import { lit } from './light.js';
const MAX = 12, V = () => new THREE.Vector3(), a = V(), m = new THREE.Matrix4(), m2 = new THREE.Matrix4();
const NOISE = `
  uniform vec4 uSpot[${MAX}]; uniform vec4 uWay[${MAX}]; uniform int uCount; uniform vec3 uUp; varying vec3 vSkin; float gWet;
  float h31(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
  float soft(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }`;

export class Wounds {
  constructor(meshes, bones) { // meshes: the detailed and the simple version of the same soldier
    this.bones = bones; this.list = []; const mesh = meshes[0], S = mesh.skeleton, hips = S.bones.indexOf(bones.Hips); this.S = S; this.scale = V().setFromMatrixScale(bones.Hips.matrixWorld).x;
    this.u = { uSpot: { value: Array.from({ length: MAX }, () => new THREE.Vector4()) }, uWay: { value: Array.from({ length: MAX }, () => new THREE.Vector4()) }, uCount: { value: 0 }, uUp: { value: V() } };
    this.toHips = S.boneInverses[hips].clone(); const head = this.bind(S.bones.indexOf(bones.Head), V()); this.u.uUp.value.copy(head).normalize();
    for (const o of meshes) {
      const i = o.skeleton.bones.indexOf(bones.Hips), own = { value: new THREE.Matrix4().makeScale(this.scale, this.scale, this.scale).multiply(o.skeleton.boneInverses[i]).multiply(o.bindMatrix) }, u = this.u; o.material = warm(o.material.clone(), 'body');
      o.material.onBeforeCompile = s => { lit(s);
        Object.assign(s.uniforms, u, { uToHips: own }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 uToHips; varying vec3 vSkin;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSkin=(uToHips*vec4(position,1.)).xyz;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + NOISE).replace('#include <map_fragment>', `#include <map_fragment>
          gWet=0.; if(uCount>0){ float hole=0., rim=0., n1=soft(vSkin*34.)-.5, n2=soft(vSkin*150.)-.5;
            for(int i=0;i<${MAX};i++){ if(i>=uCount) break; vec3 v=vSkin-uSpot[i].xyz; float R=uSpot[i].w, H=uWay[i].w, dn=dot(v,uUp);
              if(R>.001){ vec3 s=v-uUp*dn*(dn<0.?.46:-.12); float d=length(s)+n1*R*.55+n2*.006; gWet=max(gWet,1.-smoothstep(R*.72,R,d)); }
              float al=dot(v,uWay[i].xyz); if(abs(al)<.12&&H>0.){ float d=length(v-al*uWay[i].xyz)+n2*H*.9; hole=max(hole,1.-smoothstep(H*.75,H,d)); rim=max(rim,1.-smoothstep(H*1.1,H*2.1,d)); } }
            diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.42,.03,.02)+vec3(.075,.002,.001),gWet*.96); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.09,.006,.004),rim*.8*min(1.,gWet*4.)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.006,.001,.001),hole); }`)
          .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.3,gWet*.85);');
      };
      o.material.customProgramCacheKey = () => 'wounds';
    }
  }
  bind(i, p) { return p.applyMatrix4(m.multiplyMatrices(this.toHips, m2.copy(this.S.boneInverses[i]).invert())).multiplyScalar(this.scale); } // from a bone's own space to the still, standing body
  add(bone, point, dir, hole, wound, share = 1) {
    const i = this.S.bones.indexOf(bone), inv = m2.copy(bone.matrixWorld).invert(), p = point.clone().applyMatrix4(inv), d = point.clone().add(a.copy(dir).multiplyScalar(0.1)).applyMatrix4(inv), local = p.clone(); this.bind(i, p); this.bind(i, d).sub(p).normalize();
    if (this.list.length >= MAX) this.list.shift(); const e = { p, d, hole, wound, share, out: 0, bone, local }; this.list.push(e); this.write(); return e;
  }
  spread(dt, extra = 0) { for (const e of this.list) if (e.wound) e.out = Math.min(1100, e.out + Math.max(e.wound.treated ? 0 : e.wound.bleed ?? 0, extra) * dt * e.share); if (this.list.length) this.write(); }
  write() { this.list.forEach((e, i) => { this.u.uSpot.value[i].set(e.p.x, e.p.y, e.p.z, e.wound ? 0.016 + 0.0172 * Math.cbrt(e.out) : 0); this.u.uWay.value[i].set(e.d.x, e.d.y, e.d.z, e.hole); }); this.u.uCount.value = this.list.length; }
  where(e, out) { return out.copy(e.local).applyMatrix4(e.bone.matrixWorld); }
}

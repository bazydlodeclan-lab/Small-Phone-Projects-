// Thermal vision: people and engines glow white, the ground is grey, the sky is cold and black. Light and smoke do not matter
import * as THREE from 'three';
import { load, play } from './core.js';
import { lensMaterial } from './guns.js';

// ---------- The picture ----------
// A very negative exposure means heat instead of light: below -5000 on the screen, below -9000 in a scope's own picture. What is left over is how strongly the ground shows.
// A material says how hot it looks with HOT, from 0 black to 1 white. d is how much light falls on it, face is 1 where it looks at you and 0 at its edges: a warm round thing fades towards its edges. m is the light without most of the paint, because colors and patterns have no heat. skin finds bare skin, which is hotter than cloth
export const HEAT = { eyes: -5000, scope: -9000 }, HOT = { body: '0.42 + 0.3 * face * face + 0.06 * d + 0.24 * skin', hand: '0.52 + 0.24 * face + 0.08 * d', engine: '0.36 + 0.2 * face + 0.22 * d', burnt: '0.8 + 0.18 * face', flash: '0.98', sky: '0.03 + 0.07 * d', glass: 'pow( min( l, 1.0 ), 0.4545 )' };
THREE.ShaderChunk.common += '\n#ifndef TONE_MAPPING\n#define HEATABLE\nuniform float toneMappingExposure;\n#endif';
THREE.ShaderChunk.tonemapping_fragment = `
#ifdef TONE_MAPPING
#define COLD 5000.0
#elif defined( HEATABLE )
#define COLD 9000.0
#endif
#ifdef COLD
if ( toneMappingExposure < 500.0 - COLD ) {
  float g = - toneMappingExposure - COLD, l = max( 0.0, dot( gl_FragColor.rgb, vec3( 0.3, 0.5, 0.2 ) ) ), d, dots = fract( sin( dot( floor( gl_FragCoord.xy * 0.5 ), vec2( 12.9898, 78.233 ) ) + fract( g * 37.0 ) * 91.7 ) * 43758.5453 ) - 0.5;
  float face = 1.0, skin = 0.0, m = l;
  #ifdef STANDARD
  face = abs( dot( normal, normalize( vViewPosition ) ) ); skin = smoothstep( 1.25, 1.6, diffuseColor.r / ( diffuseColor.g + 0.004 ) ) * smoothstep( 0.05, 0.16, diffuseColor.r );
  m *= 0.42 / sqrt( dot( diffuseColor.rgb, vec3( 0.3, 0.5, 0.2 ) ) + 0.02 );
  #endif
  d = 1.0 - exp( - m * g );
  #ifndef HOT
  #define HOT 0.13 + 0.44 * smoothstep( 0.0, 1.0, d ) * ( 0.7 + 0.3 * face ) + 0.5 * smoothstep( 5.0, 16.0, l )
  #endif
  gl_FragColor.rgb = vec3( pow( clamp( HOT + dots * 0.045, 0.0, 1.0 ), 2.2 ) );
} else
#endif
{
  ${THREE.ShaderChunk.tonemapping_fragment}
}`;
THREE.ShaderChunk.fog_fragment = `
#ifdef COLD
if ( toneMappingExposure > 500.0 - COLD )
#endif
{
  ${THREE.ShaderChunk.fog_fragment}
}`; // haze does not hide heat
for (const k of ['backgroundCube', 'background', 'cube']) THREE.ShaderLib[k].fragmentShader = `#include <common>\n#define HOT ${HOT.sky}\n` + THREE.ShaderLib[k].fragmentShader.replace('#include <common>', '');
export const warm = (m, how) => { m.defines = { ...m.defines, HOT: HOT[how] }; m.needsUpdate = true; return m; };
export const warmAll = (o, how) => o.traverse(k => { if (k.isMesh) for (const m of [k.material].flat()) if (m.defines?.HOT !== HOT[how]) warm(m, how); });
export const gain = world => world.night ? 30 : 3.4; // how strongly the ground shows

// ---------- The viewer you hold in your hand ----------
const GRIP = new THREE.Vector3(0, -0.05, -0.1), v = new THREE.Vector3();
export class Viewer {
  constructor(game) { this.game = game; this.o = new THREE.Group(); this.zoom = 3; this.zooms = [2, 12]; this.heat = true; game.scene.add(this.o); this.o.visible = false; }
  async ready() {
    this.o.add((await load('acc/thermal')).scene.clone(true)); const black = new THREE.MeshStandardMaterial({ color: 0x141516, roughness: 0.75 }), grip = new THREE.Mesh(new THREE.CapsuleGeometry(0.0155, 0.082, 4, 14).translate(0, -0.052, -0.1), black); grip.receiveShadow = true;
    this.lens = new THREE.Mesh(new THREE.CircleGeometry(0.0158, 36), lensMaterial({ heat: true, bare: true })); this.lens.position.set(0, 0.0443, 0.0012); this.o.add(grip, this.lens);
  }
  get have() { return this.game.player.wear?.viewer === 'thermal'; }
  get hand() { return Object.values(this.game.player.hands).find(h => h.item?.type === 'viewer'); }
  update(dt) {
    const p = this.game.player, h = this.hand; this.o.visible = this.have && !this.game.ui.flat && !this.game.away; if (!this.have) { if (h) h.item = null; return; }
    if (!h) { p.place(this.o, 'viewer', v.set(0, 0.03, -0.1)); return; }
    this.o.quaternion.copy(h.turn); this.o.position.copy(h.pos).sub(v.copy(GRIP).applyQuaternion(h.turn)); this.o.updateMatrixWorld(true);
    if (h.pressed(0)) { this.zoom = this.zoom < 5 ? 6 : this.zoom < 9 ? 12 : 3; play('click', { volume: 0.5 }); h.buzz?.(0.3, 20); }
  }
}

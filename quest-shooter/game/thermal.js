// Thermal vision: people and engines glow white, the ground is grey, the sky is cold and black. Light and smoke do not matter
import * as THREE from 'three';
import { load, play } from './core.js';
import { lensMaterial } from './guns.js';

// ---------- The picture ----------
// A very negative exposure means heat instead of light: below -5000 on the screen, below -9000 in a scope's own picture. What is left over is how strongly the ground shows.
// A material says how hot it is with HOT, from 0 to 1. d is how much light falls on it, so you still see folds and faces
export const HEAT = { eyes: -5000, scope: -9000 }, HOT = { body: '0.7 + 0.22 * d', hand: '0.5 + 0.2 * d', engine: '0.36 + 0.26 * d', burnt: '0.88 + 0.1 * d', flash: '0.95', sky: '0.012 + 0.03 * d', glass: 'min( l, 1.0 )' };
THREE.ShaderChunk.common += '\n#ifndef TONE_MAPPING\n#define HEATABLE\nuniform float toneMappingExposure;\n#endif';
THREE.ShaderChunk.tonemapping_fragment = `
#ifdef TONE_MAPPING
#define COLD 5000.0
#elif defined( HEATABLE )
#define COLD 9000.0
#endif
#ifdef COLD
if ( toneMappingExposure < 500.0 - COLD ) {
  float g = - toneMappingExposure - COLD, l = max( 0.0, dot( gl_FragColor.rgb, vec3( 0.3, 0.5, 0.2 ) ) ), d = 1.0 - exp( - l * g ), dots = fract( sin( dot( floor( gl_FragCoord.xy * 0.5 ), vec2( 12.9898, 78.233 ) ) + fract( g * 37.0 ) * 91.7 ) * 43758.5453 ) - 0.5;
  #ifndef HOT
  #define HOT 0.035 + 0.13 * d + 0.7 * smoothstep( 5.0, 16.0, l )
  #endif
  gl_FragColor.rgb = vec3( clamp( ( HOT ) * ( 1.0 + dots * 0.22 ), 0.0, 1.0 ) );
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
export const gain = world => world.night ? 14 : 1.6; // how strongly the ground shows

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

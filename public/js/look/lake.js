// A small glacial lake. Its mirror image comes from drawing the camp a second
// time from below the water (planar reflection). With the effect off it is a
// plain sheet of blue.
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { flatMat, mulberry32 } from '../util.js';
import { U } from './uniforms.js';

U.uLake.value.set(7.55, 0.6, 2.15, 1.5);

// Shoreline: 1 at the water's edge, less inside.
const wobble = (a) => 1 + 0.09 * Math.sin(a * 3 + 0.6) + 0.06 * Math.sin(a * 5 + 2);
export function lakeDistance(x, z) {
  const l = U.uLake.value;
  const dx = (x - l.x) / l.z, dz = (z - l.y) / l.w;
  return Math.hypot(dx, dz) / wobble(Math.atan2(dz, dx));
}

const vertexShader = /* glsl */ `
  uniform mat4 textureMatrix;
  varying vec4 vMirror;
  varying vec3 vWorld;
  varying float vShore;
  attribute float shore;
  void main() {
    vMirror = textureMatrix * vec4( position, 1.0 );
    vec4 w = modelMatrix * vec4( position, 1.0 );
    vWorld = w.xyz;
    vShore = shore;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;
const fragmentShader = /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform sampler2D uNormalTex;
  uniform vec3 color, uAmbient, uSunCol, uSunDir;
  uniform float uRefl, uTime;
  varying vec4 vMirror;
  varying vec3 vWorld;
  varying float vShore;
  void main() {
    vec3 light = uAmbient + uSunCol * max( uSunDir.y, 0.0 ) * 0.3183;
    vec3 flatWater = color * light;
    vec3 col = flatWater;
    if ( uRefl > 0.001 ) {
      vec2 p = vWorld.xz;
      vec2 r1 = texture2D( uNormalTex, p * 0.13 + uTime * vec2( 0.010, 0.006 ) ).xy * 2.0 - 1.0;
      vec2 r2 = texture2D( uNormalTex, p * 0.31 - uTime * vec2( 0.008, 0.013 ) ).xy * 2.0 - 1.0;
      vec2 ripple = ( r1 + r2 ) * 0.5;
      vec3 V = normalize( cameraPosition - vWorld );
      vec3 N = normalize( vec3( ripple.x * 0.09, 1.0, ripple.y * 0.09 ) );
      vec2 uv = vMirror.xy / vMirror.w + ripple * vec2( 0.010, 0.022 );
      vec3 mirror = texture2D( tDiffuse, uv ).rgb;
      float fres = mix( 0.42, 1.0, pow( 1.0 - max( dot( N, V ), 0.0 ), 3.0 ) );
      vec3 deep = mix( vec3( 0.012, 0.07, 0.085 ), vec3( 0.09, 0.2, 0.18 ), smoothstep( 0.55, 1.0, vShore ) ) * light * 2.2;
      vec3 wet = mix( deep, mirror, fres );
      vec3 H = normalize( V + uSunDir );
      wet += uSunCol * pow( max( dot( N, H ), 0.0 ), 900.0 ) * 3.0;
      col = mix( flatWater, wet, uRefl );
    }
    gl_FragColor = vec4( col, 1.0 );
    #include <colorspace_fragment>
  }
`;

export class Lake {
  constructor(parent) {
    const l = U.uLake.value;
    // Fan of rings, so the shader knows how far each point is from the shore.
    const SEG = 56, RINGS = 5;
    const pos = [], shore = [], idx = [];
    for (let i = 0; i <= RINGS; i++) {
      for (let j = 0; j < SEG; j++) {
        const a = (j / SEG) * Math.PI * 2, k = (i / RINGS) * wobble(a);
        pos.push(Math.cos(a) * k * l.z, -Math.sin(a) * k * l.w, 0);
        shore.push(i / RINGS);
        if (i < RINGS) {
          const j2 = (j + 1) % SEG, p = i * SEG;
          idx.push(p + j, p + j2, p + SEG + j, p + j2, p + SEG + j2, p + SEG + j);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('shore', new THREE.Float32BufferAttribute(shore, 1));
    geo.setIndex(idx);

    this.water = new Reflector(geo, {
      color: 0x4d8fa8, textureWidth: 640, textureHeight: 640, multisample: 0, clipBias: 0.002,
      shader: { name: 'LakeShader', uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } }, vertexShader, fragmentShader },
    });
    const m = this.water.material;
    for (const k of ['uRefl', 'uTime', 'uNormalTex', 'uSunDir', 'uSunCol', 'uAmbient']) m.uniforms[k] = U[k];
    m.side = THREE.DoubleSide;
    // Skip the second drawing of the camp while the effect is off.
    const draw = this.water.onBeforeRender;
    this.water.onBeforeRender = (renderer, scene, camera) => { if (U.uRefl.value > 0.001) draw.call(this.water, renderer, scene, camera); };
    this.water.rotation.x = -Math.PI / 2;
    this.water.position.set(l.x, 0.05, l.y);
    parent.add(this.water);

    // Stones along the shore.
    const rnd = mulberry32(77);
    const colors = [0x8a8278, 0x7a736a, 0x9a9186];
    for (let i = 0; i < 34; i++) {
      const a = (i / 34) * Math.PI * 2 + rnd() * 0.12;
      const s = 0.13 + rnd() * rnd() * 0.3;
      const k = wobble(a) * (1.03 + rnd() * 0.08);
      const st = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), flatMat(colors[i % 3], 'stone'));
      st.position.set(l.x + Math.cos(a) * k * l.z, s * 0.25, l.y + Math.sin(a) * k * l.w);
      st.scale.set(1.15, 0.7, 1);
      st.rotation.set(rnd(), rnd() * 6, rnd());
      st.castShadow = st.receiveShadow = true;
      parent.add(st);
    }
  }
}

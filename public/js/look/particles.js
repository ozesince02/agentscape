// Things in the air: falling snow, snow blowing off the summits, and sparks
// from the fire. All movement is worked out on the graphics card.
import * as THREE from 'three';
import { mulberry32 } from '../util.js';
import { U } from './uniforms.js';

const vertexShader = /* glsl */ `
  attribute vec4 seed; // four random numbers
  attribute float type; // 0 snow, 1 spark, 2 summit snow
  uniform float uTime, uParticles, uPixels;
  uniform vec3 uFire;
  varying float vAlpha;
  varying float vType;
  varying float vHeat;
  void main() {
    vec3 p;
    float size;
    vType = type;
    vHeat = 0.0;
    if ( type < 0.5 ) {
      vec3 box = vec3( 54.0, 26.0, 54.0 );
      vec3 drift = vec3( 0.75, -0.95 - seed.w * 0.6, 0.35 ) * uTime;
      p = mod( seed.xyz * box + drift, box ) - vec3( 27.0, 3.0, 27.0 );
      p.x += sin( uTime * 0.7 + seed.w * 40.0 ) * 0.5;
      p.z += cos( uTime * 0.6 + seed.y * 40.0 ) * 0.5;
      size = 0.05 + seed.w * seed.w * 0.09;
      vAlpha = 0.85 * smoothstep( 27.0, 20.0, max( abs( p.x ), abs( p.z ) ) );
    } else if ( type < 1.5 ) {
      float life = fract( seed.x + uTime * ( 0.22 + seed.y * 0.2 ) );
      float a = seed.z * 6.283 + life * 4.0;
      p = uFire + vec3( cos( a ) * ( 0.15 + life * 0.7 ) + life * life * 1.2, 0.4 + life * ( 2.4 + seed.w * 2.6 ), sin( a ) * ( 0.15 + life * 0.7 ) );
      size = 0.055 * ( 1.0 - life * 0.6 );
      vHeat = 1.0 - life;
      vAlpha = ( 1.0 - life ) * ( 0.6 + 0.4 * sin( uTime * 20.0 + seed.w * 60.0 ) );
    } else {
      // Plumes from the tops of the two tall peaks behind the camp.
      float life = fract( seed.x + uTime * 0.035 );
      vec3 top = seed.w < 0.6 ? vec3( -60.0, 66.0, -215.0 ) : vec3( -30.0, 42.0, -230.0 );
      p = top + vec3( life * 46.0, sin( life * 3.0 + seed.y * 3.0 ) * 4.0 - life * 3.0 + ( seed.y - 0.7 ) * 6.0 * ( 0.3 + life ), ( seed.z - 0.5 ) * 12.0 * ( 0.2 + life ) );
      size = 2.2 + life * 7.0;
      vAlpha = 0.15 * sin( 3.14159 * pow( life, 0.6 ) );
    }
    vec4 mv = viewMatrix * vec4( p, 1.0 );
    gl_Position = projectionMatrix * mv;
    float px = size * uPixels * projectionMatrix[1][1] / - mv.z;
    vAlpha *= uParticles * min( 1.0, px / 1.6 );
    if ( type < 0.5 ) vAlpha *= smoothstep( 1.5, 7.0, - mv.z ); // nothing right in front of the lens
    gl_PointSize = max( px, 1.6 );
    // Leave out part of the crowd when the effect is turned down.
    if ( type < 0.5 && seed.y > 0.25 + uParticles * 0.75 ) gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 );
  }
`;
const fragmentShader = /* glsl */ `
  uniform vec3 uAmbient, uSunCol, uFogLin;
  varying float vAlpha;
  varying float vType;
  varying float vHeat;
  void main() {
    float d = length( gl_PointCoord - 0.5 ) * 2.0;
    float a = smoothstep( 1.0, 0.15, d ) * vAlpha;
    if ( a < 0.003 ) discard;
    vec3 snow = min( max( uAmbient * 1.8, uFogLin * 1.25 ) + uSunCol * 0.28 + 0.06, vec3( 1.15 ) );
    vec3 spark = mix( vec3( 1.6, 0.25, 0.03 ), vec3( 3.0, 1.5, 0.4 ), vHeat );
    gl_FragColor = vec4( vType > 0.5 && vType < 1.5 ? spark : snow, a );
    #include <colorspace_fragment>
  }
`;

export class Particles {
  constructor(scene, firePos) {
    const rnd = mulberry32(2024);
    const counts = [2600, 70, 420];
    const seed = [], type = [];
    counts.forEach((n, t) => { for (let i = 0; i < n; i++) { seed.push(rnd(), rnd(), rnd(), rnd()); type.push(t); } });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(type.length * 3), 3));
    g.setAttribute('seed', new THREE.Float32BufferAttribute(seed, 4));
    g.setAttribute('type', new THREE.Float32BufferAttribute(type, 1));
    this.pixels = { value: 500 };
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: { uTime: U.uTime, uParticles: U.uParticles, uAmbient: U.uAmbient, uSunCol: U.uSunCol, uFogLin: U.uFogLin, uFire: { value: firePos.clone() }, uPixels: this.pixels },
      vertexShader, fragmentShader, transparent: true, depthWrite: false,
    }));
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    scene.add(this.points);
  }
}

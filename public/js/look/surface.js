// One material for every solid thing in the camp. With all effects at zero it
// gives the original flat look. The shared uniforms then add, live:
//   uNoise  patchy natural color (procedural noise)
//   uBump   fine bumps that catch the light (normal map)
//   uRough  wet, icy or polished patches (roughness map)
//   uSss    light glowing through thin or soft things (subsurface scattering)
//   uSky    light from the painted sky in place of a plain two-color fill (HDR environment)
import * as THREE from 'three';
import { U } from './uniforms.js';

const KIND = { plain: 0, ground: 1, stone: 2, cliff: 3, snow: 4, wood: 5, cloth: 6, leaf: 7, metal: 8, cloud: 9, glass: 10 };

// scale: how often the texture repeats per meter. bump: bump strength.
// rough: average dullness (0 mirror, 1 chalk). vary: how much it changes from
// place to place. spec: how strongly it reflects. glow: how much light passes through.
const PRESET = {
  plain: { scale: 0.7, bump: 0.35, rough: 0.7, vary: 0.4, spec: 1, glow: 0 },
  ground: { scale: 0.22, bump: 0.7, rough: 0.92, vary: 0.35, spec: 0.8, glow: 0 },
  stone: { scale: 0.42, bump: 1.7, rough: 0.7, vary: 0.75, spec: 1.3, glow: 0 },
  cliff: { scale: 0.035, bump: 1.1, rough: 0.75, vary: 0.6, spec: 1.2, glow: 0 },
  snow: { scale: 0.028, bump: 0.6, rough: 0.55, vary: 0.6, spec: 1.2, glow: 0.55 },
  wood: { scale: 0.6, bump: 0.9, rough: 0.62, vary: 0.4, spec: 1.1, glow: 0 },
  cloth: { scale: 1.4, bump: 0.25, rough: 0.85, vary: 0.2, spec: 0.5, glow: 1.2 },
  leaf: { scale: 1.1, bump: 0.6, rough: 0.6, vary: 0.4, spec: 1, glow: 0.8 },
  metal: { scale: 0.45, bump: 0.18, rough: 0.34, vary: 0.45, spec: 4, glow: 0 },
  cloud: { scale: 0.02, bump: 0, rough: 1, vary: 0, spec: 0, glow: 0.7 },
  glass: { scale: 0.5, bump: 0.05, rough: 0.12, vary: 0.1, spec: 2.5, glow: 0 },
};

const VERT_PARS = /* glsl */ `
#include <common>
varying vec3 vLookP; // where to read the texture
varying vec3 vLookW; // place in the world
`;
const VERT_MAIN = /* glsl */ `
#include <worldpos_vertex>
{
  vec4 lw = vec4( transformed, 1.0 );
  #ifdef USE_INSTANCING
    lw = instanceMatrix * lw;
  #endif
  lw = modelMatrix * lw;
  vLookW = lw.xyz;
  #if LOOK_KIND == 6
    vLookP = position; // cloth moves, so the weave has to move with it
  #elif defined( USE_INSTANCING )
    vLookP = lw.xyz;
  #else
    vLookP = mat3( modelMatrix ) * position;
  #endif
}
`;

export const NOISE_GLSL = /* glsl */ `
float lookHash( vec3 p ) {
  p = fract( p * 0.3183099 + vec3( 0.1, 0.17, 0.13 ) );
  p *= 17.0;
  return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) );
}
float lookNoise( vec3 x ) {
  vec3 i = floor( x ), f = fract( x );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix(
    mix( mix( lookHash( i ), lookHash( i + vec3( 1, 0, 0 ) ), f.x ), mix( lookHash( i + vec3( 0, 1, 0 ) ), lookHash( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
    mix( mix( lookHash( i + vec3( 0, 0, 1 ) ), lookHash( i + vec3( 1, 0, 1 ) ), f.x ), mix( lookHash( i + vec3( 0, 1, 1 ) ), lookHash( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z );
}
float lookFbm( vec3 p ) {
  float s = 0.0, a = 0.5;
  for ( int i = 0; i < 4; i ++ ) { s += a * lookNoise( p ); p = p * 2.03 + 7.1; a *= 0.5; }
  return s / 0.9375;
}
`;

const FRAG_PARS = /* glsl */ `
#include <common>
varying vec3 vLookP;
varying vec3 vLookW;
uniform float uNoise, uBump, uRough, uSss, uSky, uTime;
uniform vec3 uSunDir, uSunCol, uLampPos, uLampCol, uFogLin, uHalo;
uniform vec4 uLake;
uniform sampler2D uNoiseTex, uNormalTex;
uniform float sScale, sBump, sRoughBase, sVary, sSpec, sGlow;
${NOISE_GLSL}
// Read a picture from three sides and blend, so no surface needs to be unwrapped.
vec3 lookWeights( vec3 n ) { vec3 w = pow( abs( n ), vec3( 5.0 ) ); return w / ( w.x + w.y + w.z ); }
vec4 lookTri( sampler2D t, vec3 p, vec3 w ) {
  return texture2D( t, p.zy ) * w.x + texture2D( t, p.xz ) * w.y + texture2D( t, p.xy ) * w.z;
}
vec3 lookBump( vec3 n, vec3 p, float k ) {
  vec3 w = lookWeights( n );
  vec2 a = texture2D( uNormalTex, p.zy ).xy * 2.0 - 1.0;
  vec2 b = texture2D( uNormalTex, p.xz ).xy * 2.0 - 1.0;
  vec2 c = texture2D( uNormalTex, p.xy ).xy * 2.0 - 1.0;
  return normalize( n + k * ( vec3( 0.0, a.y, a.x ) * w.x + vec3( b.x, 0.0, b.y ) * w.y + vec3( c.x, c.y, 0.0 ) * w.z ) );
}
`;

// Color
const FRAG_COLOR = /* glsl */ `
#include <color_fragment>
vec3 lookN = normalize( cross( dFdx( vLookW ), dFdy( vLookW ) ) );
if ( dot( lookN, cameraPosition - vLookW ) < 0.0 ) lookN = - lookN;
vec3 lookBase = diffuseColor.rgb;
#if LOOK_KIND == 1
  float lakeD = length( ( vLookW.xz - uLake.xy ) / uLake.zw );
  float lookWet = lookN.y > 0.3 ? 1.0 - smoothstep( 1.0, 1.55, lakeD + ( lookNoise( vLookW * 1.6 ) - 0.5 ) * 0.5 ) : 0.0;
#endif
if ( uNoise > 0.001 ) {
  vec3 c = diffuseColor.rgb;
  #if LOOK_KIND == 1
    float n1 = lookFbm( vLookP * 0.3 ), n2 = lookFbm( vLookP * 1.1 + 19.0 ), n3 = lookNoise( vLookP * 11.0 );
    float snowy = smoothstep( 0.55, 0.75, c.b );
    float top = smoothstep( 0.35, 0.7, lookN.y );
    vec3 dry = vec3( 0.42, 0.33, 0.13 ), lush = vec3( 0.13, 0.22, 0.055 ), earth = vec3( 0.27, 0.18, 0.105 );
    vec3 g = mix( lush, dry, smoothstep( 0.36, 0.62, n1 ) );
    g = mix( g, earth, smoothstep( 0.56, 0.68, n2 ) * 0.85 );
    g *= 0.72 + 0.56 * n3;
    vec3 rockSide = c * ( 0.6 + 0.85 * lookFbm( vLookP * vec3( 0.5, 2.2, 0.5 ) ) );
    vec3 snowC = vec3( 0.86, 0.9, 0.96 ) * ( 0.9 + 0.15 * n3 );
    vec3 topC = mix( mix( c, g, 0.85 ), mix( g, snowC, smoothstep( 0.36, 0.5, n2 ) ), snowy );
    c = mix( rockSide, topC, top );
  #elif LOOK_KIND == 3 || LOOK_KIND == 4
    // Snow settles in gullies and slides off steep ribs, so the snow line breaks up.
    float gully = lookFbm( vLookP * vec3( 0.11, 0.045, 0.11 ) );
    float fine = lookFbm( vLookP * vec3( 0.5, 0.2, 0.5 ) );
    #if LOOK_KIND == 3
      float cover = smoothstep( 0.62, 0.7, gully * 0.75 + fine * 0.25 + lookN.y * 0.22 + clamp( vLookW.y * 0.0035, -0.1, 0.12 ) );
      c = mix( c * ( 0.55 + 0.95 * fine ), vec3( 0.88, 0.92, 0.98 ), cover );
    #else
      float bare = smoothstep( 0.60, 0.67, gully * 0.7 + fine * 0.3 - lookN.y * 0.12 + 0.04 );
      c = mix( c * ( 0.9 + 0.14 * fine ), vec3( 0.17, 0.16, 0.2 ) * ( 0.6 + 0.9 * fine ), bare * 0.9 );
    #endif
  #elif LOOK_KIND == 2
    float n1 = lookFbm( vLookP * 1.4 ), n2 = lookNoise( vLookP * 14.0 );
    c *= 0.62 + 0.8 * n1;
    c *= 0.86 + 0.28 * n2;
    c = mix( c, vec3( 0.32, 0.29, 0.1 ), smoothstep( 0.58, 0.68, lookFbm( vLookP * 2.6 + 31.0 ) ) * 0.55 ); // lichen
  #elif LOOK_KIND == 5
    float g1 = lookNoise( vLookP * vec3( 3.0, 22.0, 22.0 ) ), g2 = lookFbm( vLookP * 2.0 );
    c *= 0.66 + 0.42 * g1 + 0.3 * g2;
  #elif LOOK_KIND == 9
    c *= 0.9 + 0.2 * lookFbm( vLookP * 0.05 );
  #elif LOOK_KIND != 10
    c *= 0.74 + 0.52 * lookFbm( vLookP * 3.0 );
  #endif
  diffuseColor.rgb = mix( diffuseColor.rgb, c, uNoise );
}
`;

// Shine
const FRAG_ROUGH = /* glsl */ `
#include <roughnessmap_fragment>
float lookSpec = 0.0;
roughnessFactor = 1.0;
if ( uRough + uSky > 0.001 ) {
  vec3 wgt = lookWeights( lookN );
  float pat = lookTri( uNoiseTex, vLookP * sScale * 0.7, wgt ).g;
  float r = clamp( sRoughBase + ( pat - 0.5 ) * sVary * 1.6, 0.06, 1.0 );
  #if LOOK_KIND == 1
    float damp = max( lookWet, smoothstep( 0.62, 0.74, lookTri( uNoiseTex, vLookP * 0.05, wgt ).g ) * step( 0.5, lookN.y ) * 0.85 );
    r = mix( r, 0.14, damp );
    diffuseColor.rgb *= 1.0 - 0.45 * damp * uRough; // wet things look darker
  #elif LOOK_KIND == 2
    diffuseColor.rgb *= 1.0 - 0.3 * smoothstep( 0.45, 0.2, r ) * uRough;
  #endif
  roughnessFactor = mix( 1.0, r, uRough );
  lookSpec = sSpec * max( uRough, uSky * 0.25 );
}
`;

// Bumps
const FRAG_NORMAL = /* glsl */ `
#include <normal_fragment_maps>
if ( uBump * sBump > 0.001 ) {
  vec3 wn = transformNormalByInverseViewMatrix( normal, viewMatrix );
  wn = lookBump( wn, vLookP * sScale, uBump * sBump );
  #if LOOK_KIND == 1 || LOOK_KIND == 2 || LOOK_KIND == 3 || LOOK_KIND == 4
    vec3 turned = vec3( vLookP.x * 0.8 - vLookP.z * 0.6, vLookP.y, vLookP.x * 0.6 + vLookP.z * 0.8 ); // hides the repeat
    wn = lookBump( wn, turned * sScale * 4.3 + 0.37, uBump * sBump * 0.55 );
  #endif
  normal = normalize( ( viewMatrix * vec4( wn, 0.0 ) ).xyz );
}
`;

const FRAG_PHYS = /* glsl */ `
#include <lights_physical_fragment>
material.specularColor *= lookSpec;
material.specularColorBlended *= lookSpec;
material.specularF90 *= min( lookSpec, 1.0 );
`;

// The two-color fill light fades out as the painted sky takes over.
const FRAG_LIGHTS = /* glsl */ `
#include <lights_fragment_begin>
irradiance *= 1.0 - 0.8 * uSky;
`;

// Glow-through
const FRAG_END = /* glsl */ `
#include <lights_fragment_end>
if ( uSss * sGlow > 0.001 ) {
  vec3 L = normalize( ( viewMatrix * vec4( uSunDir, 0.0 ) ).xyz );
  float nl = dot( normal, L );
  float toSun = saturate( dot( geometryViewDir, - normalize( L + normal * 0.3 ) ) );
  // Light that has travelled through something comes out more colorful.
  float peak = max( max( diffuseColor.r, diffuseColor.g ), max( diffuseColor.b, 0.001 ) );
  vec3 through = peak * pow( diffuseColor.rgb / peak, vec3( 1.5 ) );
  #if LOOK_KIND == 6
    vec3 glowLight = through * ( max( - nl, 0.0 ) * 2.0 + pow( toSun, 2.0 ) * 1.2 );
  #elif LOOK_KIND == 4 || LOOK_KIND == 9
    float wrap = max( ( nl + 0.55 ) / 1.55, 0.0 ) - max( nl, 0.0 );
    vec3 glowLight = diffuseColor.rgb * ( wrap * vec3( 0.75, 0.92, 1.25 ) + pow( toSun, 4.0 ) * 0.9 );
  #else
    float wrap = max( ( nl + 0.5 ) / 1.5, 0.0 ) - max( nl, 0.0 );
    vec3 glowLight = through * ( wrap * 1.1 + pow( toSun, 2.5 ) * 2.6 );
  #endif
  reflectedLight.directDiffuse += uSunCol * glowLight * RECIPROCAL_PI * uSss * sGlow;
  #if LOOK_KIND == 6
    vec3 dl = vLookW - uLampPos;
    totalEmissiveRadiance += uLampCol * through * uSss / ( 0.35 + dot( dl, dl ) * 1.3 );
  #endif
}
`;

// Distant haze picks up the glow around the sun, so there is no seam where the
// far clouds meet the sky.
const FRAG_FOG = /* glsl */ `
#ifdef USE_FOG
  float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
  float fsd = max( dot( normalize( vLookW - cameraPosition ), uSunDir ), 0.0 );
  vec3 sunny = linearToOutputTexel( vec4( uFogLin + uHalo * ( pow( fsd, 10.0 ) * 0.30 + pow( fsd, 90.0 ) * 0.5 ), 1.0 ) ).rgb;
  gl_FragColor.rgb = mix( gl_FragColor.rgb, mix( fogColor, sunny, uSky ), fogFactor );
#endif
`;

export function surface(params = {}, kind = 'plain', tweak = {}) {
  const p = { ...PRESET[kind], ...tweak };
  const mat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, flatShading: true, ...params });
  mat.defines = { ...mat.defines, LOOK_KIND: KIND[kind] };
  const own = {
    sScale: { value: p.scale }, sBump: { value: p.bump }, sRoughBase: { value: p.rough },
    sVary: { value: p.vary }, sSpec: { value: p.spec }, sGlow: { value: p.glow },
  };
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, U, own);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', VERT_PARS)
      .replace('#include <worldpos_vertex>', VERT_MAIN);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', FRAG_PARS)
      .replace('#include <color_fragment>', FRAG_COLOR)
      .replace('#include <roughnessmap_fragment>', FRAG_ROUGH)
      .replace('#include <normal_fragment_maps>', FRAG_NORMAL)
      .replace('#include <lights_physical_fragment>', FRAG_PHYS)
      .replace('#include <lights_fragment_begin>', FRAG_LIGHTS)
      .replace('#include <lights_fragment_end>', FRAG_END)
      .replace('#include <fog_fragment>', FRAG_FOG);
  };
  mat.customProgramCacheKey = () => 'look-surface';
  return mat;
}

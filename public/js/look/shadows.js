// Soft shadows. A real shadow is crisp where it touches the thing casting it and
// blurs further away. Three.js uses one fixed blur, so this replaces its lookup:
// a shadow radius of 1 keeps the original crisp edge, and above 1 the blur grows
// with the distance to whatever is casting the shadow.
import * as THREE from 'three';

let done = false;
export function enableSoftShadows() {
  if (done) return;
  done = true;
  const chunk = THREE.ShaderChunk.shadowmap_pars_fragment;
  const start = chunk.indexOf('shadow = (', chunk.indexOf('float getShadow('));
  const endMark = ') * 0.2;';
  const end = chunk.indexOf(endMark, start);
  if (start < 0 || end < 0) { console.warn('Soft shadows: this version of three.js changed its shadow code, so they are off.'); return; }
  const original = chunk.slice(start, end + endMark.length);
  const soft = /* glsl */ `
    if ( shadowRadius <= 1.001 ) {
      ${original}
    } else {
      // How far away is whatever blocks the sun? Ask again from points nearer the sun.
      vec2 wide = shadowRadius * texelSize * 1.1;
      float hit = 0.0, far = 0.0;
      for ( int i = 0; i < 6; i ++ ) {
        vec2 o = vogelDiskSample( i, 6, phi ) * wide;
        hit += 1.0 - texture( shadowMap, vec3( shadowCoord.xy + o, shadowCoord.z ) );
        far += ( 1.0 - texture( shadowMap, vec3( shadowCoord.xy + o, shadowCoord.z - 0.006 ) ) )
             + ( 1.0 - texture( shadowMap, vec3( shadowCoord.xy + o, shadowCoord.z - 0.018 ) ) )
             + ( 1.0 - texture( shadowMap, vec3( shadowCoord.xy + o, shadowCoord.z - 0.045 ) ) );
      }
      if ( hit > 0.001 ) {
        float blur = mix( 0.09, 1.0, saturate( far / ( hit * 3.0 ) ) );
        vec2 r = max( shadowRadius * blur, 1.2 ) * texelSize;
        float s = 0.0;
        for ( int i = 0; i < 14; i ++ ) s += texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( i, 14, phi ) * r, shadowCoord.z - blur * 0.0009 ) );
        shadow = s / 14.0;
      }
    }`;
  THREE.ShaderChunk.shadowmap_pars_fragment = chunk.replace(original, soft);
}

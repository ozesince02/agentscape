// Light from the whole sky. An HDRI is normally a photo of a sky, wrapped
// around the scene and used as its light. A photo would be stuck at one hour,
// so this paints a high-range sky from the real sun position and uses that,
// repainting it as the sun moves.
import * as THREE from 'three';

export const SKY_GLSL = /* glsl */ `
  uniform vec3 zenith, horizon, sunColor, sunDir;
  uniform float glow, uSky, uTime;
  float skHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float skNoise(vec2 x) {
    vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(skHash(i), skHash(i + vec2(1, 0)), f.x), mix(skHash(i + vec2(0, 1)), skHash(i + vec2(1, 1)), f.x), f.y);
  }
  float skFbm(vec2 p) {
    float s = 0.0, a = 0.5;
    for (int i = 0; i < 5; i++) { s += a * skNoise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.1; a *= 0.5; }
    return s;
  }
  vec3 skyColor(vec3 d) {
    float h = d.y;
    vec3 col = h > 0.0 ? mix(horizon, zenith, pow(h, 0.5)) : horizon;
    float sd = max(dot(d, sunDir), 0.0);
    col += sunColor * (pow(sd, 10.0) * 0.30 + pow(sd, 90.0) * 0.5) * glow;
    if (uSky > 0.001 && h > 0.0) {
      // High, thin, wind-combed cloud lit by the sun.
      vec2 p = d.xz / (h + 0.22);
      p = mat2(0.8, 0.6, -0.6, 0.8) * p;
      vec2 warp = vec2(skFbm(p * 0.7 + 4.0), skFbm(p * 0.7 + 9.0)) - 0.5;
      float streak = skFbm(p * vec2(0.8, 3.0) + warp * 2.2 + uTime * 0.003);
      float cloud = smoothstep(0.40, 0.70, streak) * smoothstep(0.02, 0.2, h);
      vec3 lit = horizon * 0.55 + sunColor * (0.38 + 0.9 * pow(sd, 6.0)) + zenith * 0.15;
      vec3 rich = col * mix(1.0, 0.86, smoothstep(0.1, 0.8, h));
      col = mix(col, mix(rich, lit, cloud * 0.75), uSky);
    }
    return col;
  }
`;

const fragmentShader = /* glsl */ `
  ${SKY_GLSL}
  uniform vec3 ground;
  varying vec3 vDir;
  void main() {
    vec3 d = normalize(vDir);
    vec3 up = skyColor(vec3(d.x, max(d.y, 0.001), d.z));
    gl_FragColor = vec4(mix(ground, up, smoothstep(-0.12, 0.03, d.y)), 1.0);
  }
`;

export class SkyLight {
  constructor(renderer, scene, skyUniforms) {
    this.scene = scene;
    this.gen = new THREE.PMREMGenerator(renderer);
    this.room = new THREE.Scene();
    // Always painted with the full sky, whatever the switch says; the switch
    // only decides how much of this light reaches the camp.
    this.uniforms = { ...skyUniforms, uSky: { value: 1 } };
    this.room.add(new THREE.Mesh(
      new THREE.SphereGeometry(10, 48, 32),
      new THREE.ShaderMaterial({
        uniforms: this.uniforms, side: THREE.BackSide, depthWrite: false, fragmentShader,
        vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      }),
    ));
    this.key = '';
    this.last = -Infinity;
    this.target = null;
  }

  update(env, place) {
    const key = `${place}-${env.evening}-${Math.round(env.altDeg * 1.5)}`;
    const now = performance.now();
    if (key === this.key || now - this.last < 200) return;
    this.key = key;
    this.last = now;
    const next = this.gen.fromScene(this.room, 0, 0.1, 100);
    this.scene.environment = next.texture;
    this.target?.dispose();
    this.target = next;
  }
}

// Sky dome, stars and lighting, all driven by the real sun position.
import * as THREE from 'three';
import { sunPosition } from './sun.js';
import { clamp, smoothstep } from './util.js';
import { U } from './look/uniforms.js';
import { SKY_GLSL } from './look/skylight.js';
import { enableSoftShadows } from './look/shadows.js';

enableSoftShadows(); // before any material is built

const DEG = 180 / Math.PI;

// Looks keyed by sun altitude in degrees. Colors are sRGB hex.
const KEYS = [
  { alt: -90, zenith: 0x03060f, horizon: 0x0a1128, sun: 0x000000, sunI: 0, hemiSky: 0x1d2a55, hemiGround: 0x0b0d16, hemiI: 0.55, alpen: 0x000000, alpenI: 0, stars: 1 },
  { alt: -18, zenith: 0x050a1c, horizon: 0x111b3c, sun: 0x000000, sunI: 0, hemiSky: 0x223062, hemiGround: 0x0c0f1a, hemiI: 0.6, alpen: 0x000000, alpenI: 0, stars: 1 },
  { alt: -11, zenith: 0x0d1736, horizon: 0x2c2c5a, sun: 0x000000, sunI: 0, hemiSky: 0x2e3a70, hemiGround: 0x15131f, hemiI: 0.7, alpen: 0x6a4a8a, alpenI: 0.15, stars: 0.6 },
  { alt: -6, zenith: 0x1c2a5c, horizon: 0x6e4f7c, sun: 0x000000, sunI: 0, hemiSky: 0x4a4f8a, hemiGround: 0x2a1f2a, hemiI: 0.85, alpen: 0xb0628c, alpenI: 0.45, stars: 0.15 },
  { alt: -2, zenith: 0x2f4a86, horizon: 0xe0898c, sun: 0xff8a70, sunI: 0.15, hemiSky: 0x7a79b0, hemiGround: 0x3a2a30, hemiI: 1.0, alpen: 0xff7d9c, alpenI: 0.95, stars: 0 },
  { alt: 2, zenith: 0x4870b2, horizon: 0xf5ae7c, sun: 0xff9a5c, sunI: 1.0, hemiSky: 0x9a9cc8, hemiGround: 0x4a3a32, hemiI: 1.1, alpen: 0xffa070, alpenI: 0.8, stars: 0 },
  { alt: 7, zenith: 0x5a8ed4, horizon: 0xf2cfa2, sun: 0xffc48c, sunI: 2.2, hemiSky: 0xaec4e4, hemiGround: 0x5a4a3a, hemiI: 1.25, alpen: 0xffb080, alpenI: 0.25, stars: 0 },
  { alt: 16, zenith: 0x4c8be0, horizon: 0xbcd8f2, sun: 0xfff0dc, sunI: 3.0, hemiSky: 0xbcd6f4, hemiGround: 0x6a5a48, hemiI: 1.35, alpen: 0x000000, alpenI: 0, stars: 0 },
  { alt: 40, zenith: 0x2e76dc, horizon: 0xa8cff4, sun: 0xffffff, sunI: 3.3, hemiSky: 0xc4dcf8, hemiGround: 0x6e5e4c, hemiI: 1.4, alpen: 0x000000, alpenI: 0, stars: 0 },
  { alt: 90, zenith: 0x2a70d8, horizon: 0xa4ccf2, sun: 0xffffff, sunI: 3.4, hemiSky: 0xc4dcf8, hemiGround: 0x6e5e4c, hemiI: 1.4, alpen: 0x000000, alpenI: 0, stars: 0 },
];
const COLOR_FIELDS = ['zenith', 'horizon', 'sun', 'hemiSky', 'hemiGround', 'alpen'];
const NUM_FIELDS = ['sunI', 'hemiI', 'alpenI', 'stars'];
// Preconvert to THREE.Color (linear).
for (const k of KEYS) for (const f of COLOR_FIELDS) k[f] = new THREE.Color(k[f]);

const tmp = {};
for (const f of COLOR_FIELDS) tmp[f] = new THREE.Color();
const tmpColor = new THREE.Color();
const eveningTint = new THREE.Color(0xff9a4a);

function sampleLook(altDeg, evening) {
  let i = 0;
  while (i < KEYS.length - 2 && altDeg > KEYS[i + 1].alt) i++;
  const a = KEYS[i], b = KEYS[i + 1];
  const t = clamp((altDeg - a.alt) / (b.alt - a.alt), 0, 1);
  const out = {};
  for (const f of COLOR_FIELDS) out[f] = tmp[f].copy(a[f]).lerp(b[f], t);
  for (const f of NUM_FIELDS) out[f] = a[f] + (b[f] - a[f]) * t;
  // Sunsets lean orange, sunrises lean pink.
  if (evening) {
    const w = smoothstep(-8, -1, altDeg) * (1 - smoothstep(4, 12, altDeg)) * 0.35;
    out.horizon.lerp(eveningTint, w);
    out.sun.lerp(eveningTint, w);
  }
  return out;
}

const vertexShader = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = position;
    vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    gl_Position = p.xyww;
  }
`;
const fragmentShader = /* glsl */ `
  ${SKY_GLSL}
  uniform float sunVis;
  varying vec3 vDir;
  void main() {
    vec3 d = normalize(vDir);
    vec3 col = skyColor(d);
    float sd = max(dot(d, sunDir), 0.0);
    col += sunColor * smoothstep(0.9990, 0.9995, sd) * sunVis * mix(1.5, 6.0, uSky);
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

function makeStars() {
  const pos = [], col = [];
  const c = new THREE.Color();
  const add = (v, bright) => {
    pos.push(v.x * 800, v.y * 800, v.z * 800);
    c.setHSL(0.58 + Math.random() * 0.1, 0.3, bright);
    col.push(c.r, c.g, c.b);
  };
  for (let i = 0; i < 2600; i++) {
    const v = new THREE.Vector3().randomDirection();
    add(v, 0.45 + Math.random() * 0.55);
  }
  // Milky Way: a dense band around a tilted great circle.
  const axis = new THREE.Vector3(0.3, 0.55, 0.78).normalize();
  const u = new THREE.Vector3(1, 0, 0).cross(axis).normalize();
  const w = axis.clone().cross(u);
  for (let i = 0; i < 5000; i++) {
    const a = Math.random() * Math.PI * 2;
    const spread = (Math.random() + Math.random() + Math.random() - 1.5) * 0.16;
    const v = u.clone().multiplyScalar(Math.cos(a)).addScaledVector(w, Math.sin(a)).addScaledVector(axis, spread).normalize();
    add(v, 0.25 + Math.random() * 0.4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const m = new THREE.PointsMaterial({ size: 1.7, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 1, depthWrite: false, fog: false });
  const pts = new THREE.Points(g, m);
  pts.frustumCulled = false;
  return pts;
}

export class Sky {
  constructor(scene) {
    this.scene = scene;
    this.uniforms = {
      zenith: { value: new THREE.Color() },
      horizon: { value: new THREE.Color() },
      sunColor: { value: new THREE.Color() },
      sunDir: { value: new THREE.Vector3(0, 1, 0) },
      sunVis: { value: 1 },
      glow: { value: 1 },
      ground: { value: new THREE.Color() },
      uSky: U.uSky,
      uTime: U.uTime,
    };
    this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(1000, 32, 20),
      new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader, fragmentShader, side: THREE.BackSide, depthWrite: false, fog: false }),
    );
    this.dome.frustumCulled = false;
    this.dome.renderOrder = -10;
    scene.add(this.dome);

    this.starPivot = new THREE.Group();
    this.stars = makeStars();
    this.starPivot.add(this.stars);
    scene.add(this.starPivot);

    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = -19; sc.right = 19; sc.top = 19; sc.bottom = -19; sc.near = 1; sc.far = 140;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.03;
    this.sun.shadow.needsUpdate = true;
    scene.add(this.sun, this.sun.target);

    this.moon = new THREE.DirectionalLight(0x9db4ff, 0);
    this.moon.position.set(-30, 50, 20);
    scene.add(this.moon);

    this.hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
    scene.add(this.hemi);

    scene.fog = new THREE.Fog(0xa4ccf2, 90, 520);
    this.sunDir = new THREE.Vector3();
    this.env = {};
  }

  // Returns everything other parts of the scene need to react to the time of day.
  update(date, lat, lng, camera) {
    const { altitude, azimuth } = sunPosition(date, lat, lng);
    const altDeg = altitude * DEG;
    // SunCalc azimuth is from south, positive toward west. Scene: north = -z, east = +x.
    const dir = this.sunDir.set(-Math.sin(azimuth) * Math.cos(altitude), Math.sin(altitude), Math.cos(azimuth) * Math.cos(altitude)).normalize();
    const evening = Math.sin(azimuth) > 0; // sun in the west
    const look = sampleLook(altDeg, evening);

    const u = this.uniforms;
    u.zenith.value.copy(look.zenith);
    u.horizon.value.copy(look.horizon);
    u.sunColor.value.copy(look.sun);
    u.sunDir.value.copy(dir);
    u.sunVis.value = smoothstep(-3, 1, altDeg);
    u.glow.value = 0.4 + smoothstep(-10, 2, altDeg) * 0.8;

    // Sunlight: fades out as the sun drops behind the peaks.
    this.sun.color.copy(look.sun);
    this.sun.intensity = look.sunI * smoothstep(-1.5, 3, altDeg);
    this.sun.position.copy(dir).multiplyScalar(70);
    this.sun.position.y = Math.max(this.sun.position.y, 4);
    // No need to redraw shadows at night. (Switching castShadow itself would
    // make every material rebuild at sunrise.)
    this.sun.shadow.autoUpdate = this.sun.intensity > 0.05;
    U.uSunDir.value.copy(dir);
    U.uSunCol.value.copy(this.sun.color).multiplyScalar(this.sun.intensity);

    // Moonlight-ish fill at night (no moon disc).
    const night = 1 - smoothstep(-14, -3, altDeg);
    this.moon.intensity = night * 0.7;

    this.hemi.color.copy(look.hemiSky);
    this.hemi.groundColor.copy(look.hemiGround);
    this.hemi.intensity = look.hemiI;
    U.uAmbient.value.copy(look.hemiSky).multiplyScalar(look.hemiI / Math.PI);
    // What the sky light sees below the horizon: the sea of clouds.
    u.ground.value.copy(look.hemiSky).multiplyScalar(look.hemiI * 0.2)
      .add(tmpColor.copy(this.sun.color).multiplyScalar(this.sun.intensity * 0.09))
      .lerp(tmpColor.copy(look.hemiGround).multiplyScalar(look.hemiI * 0.3), 0.45);

    this.scene.fog.color.copy(look.horizon);
    U.uFogLin.value.copy(look.horizon);
    U.uHalo.value.copy(look.sun).multiplyScalar(u.glow.value);

    this.stars.material.opacity = look.stars;
    this.stars.visible = look.stars > 0.01;
    // Turn the sky around the celestial pole (tilted by latitude).
    const pole = new THREE.Vector3(0, Math.sin(lat / DEG), -Math.cos(lat / DEG));
    const sidereal = ((date.getTime() / 86164091) % 1) * Math.PI * 2;
    this.starPivot.quaternion.setFromAxisAngle(pole, sidereal);

    if (camera) {
      this.dome.position.copy(camera.position);
      this.starPivot.position.copy(camera.position);
    }

    Object.assign(this.env, {
      date,
      altDeg,
      evening,
      night, // 0 day .. 1 full night
      dark: 1 - smoothstep(-6, 4, altDeg), // how much lamps should glow
      alpenColor: look.alpen,
      alpenI: look.alpenI,
      sunDir: dir,
      horizon: look.horizon,
    });
    return this.env;
  }
}

export function phaseName(env, now = new Date()) {
  const a = env.altDeg;
  const ev = env.evening;
  if (a < -18) return { name: 'Night', note: 'stars over the peaks' };
  if (a < -6) return ev ? { name: 'Dusk', note: 'the last light fades' } : { name: 'Dawn', note: 'the sky is waking' };
  if (a < 1) return ev ? { name: 'Sunset', note: 'alpenglow on the peaks' } : { name: 'Sunrise', note: 'alpenglow on the peaks' };
  if (a < 10) return ev ? { name: 'Golden hour', note: 'long warm shadows' } : { name: 'Early morning', note: 'crisp and cold' };
  const h = now.getHours();
  if (h < 11) return { name: 'Morning', note: 'clear skies' };
  if (h < 14) return { name: 'Midday', note: 'bright snow, short shadows' };
  return { name: 'Afternoon', note: 'clouds drifting below' };
}

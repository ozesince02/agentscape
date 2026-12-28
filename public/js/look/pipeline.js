// Everything that happens to the picture after the camp has been drawn:
// shade in corners, light beams, motion blur and the color mood.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { U } from './uniforms.js';
import { GRADES } from './grades.js';

const vertexShader = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

const COMMON = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D tDepth;
  uniform mat4 uInvProj, uInvView;
  uniform vec3 uCam;
  float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
  vec3 viewPos(vec2 uv) {
    vec4 p = uInvProj * vec4(vec3(uv, texture2D(tDepth, uv).r) * 2.0 - 1.0, 1.0);
    return p.xyz / p.w;
  }
`;

// Half-size pass. RGB: light hanging in the air. A: how open each point is.
const AIR = /* glsl */ `
  ${COMMON}
  uniform sampler2DShadow uShadow;
  uniform mat4 uShadowMat;
  uniform vec3 uSunDir, uSunCol, uAmbient;
  uniform vec3 uGlowPos[3], uGlowCol[3];
  uniform vec2 uRes, uSunUv;
  uniform float uAo, uVol, uHasShadow, uFocal, uTime, uSunFront;

  float open(vec3 P) {
    if (-P.z > 420.0) return 1.0;
    vec2 e = 1.0 / uRes;
    vec3 r = viewPos(vUv + vec2(e.x, 0.0)) - P, l = P - viewPos(vUv - vec2(e.x, 0.0));
    vec3 u = viewPos(vUv + vec2(0.0, e.y)) - P, d = P - viewPos(vUv - vec2(0.0, e.y));
    vec3 N = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d));
    float R = clamp(-P.z * 0.034, 0.85, 4.5);
    float span = R * uFocal / -P.z;
    float phi = ign(gl_FragCoord.xy) * 6.2831853;
    float sum = 0.0;
    for (int i = 0; i < 12; i++) {
      float a = (float(i) + 0.5) / 12.0;
      float t = float(i) * 2.399963 + phi;
      vec3 v = viewPos(vUv + vec2(cos(t) * uRes.y / uRes.x, sin(t)) * a * span) - P;
      float vv = dot(v, v);
      float f = max(1.0 - vv / (R * R), 0.0);
      sum += f * f * f * max(dot(v, N) * R - 0.012 * -P.z * 0.06, 0.0) / (vv + 0.01 * R * R);
    }
    float ao = clamp(1.0 - sum / 12.0 * 5.5, 0.0, 1.0);
    return mix(ao, 1.0, smoothstep(45.0, 190.0, -P.z) * 0.85 + smoothstep(190.0, 380.0, -P.z) * 0.15);
  }

  // Exact brightness of a small lamp seen through even haze.
  float lampHaze(vec3 ro, vec3 rd, vec3 lp, float far) {
    vec3 q = ro - lp;
    float b = dot(rd, q), s = 1.0 / sqrt(max(dot(q, q) - b * b, 0.12));
    return s * (atan((far + b) * s) - atan(b * s));
  }

  vec3 air(vec3 P) {
    vec3 W = (uInvView * vec4(P, 1.0)).xyz;
    vec3 rd = W - uCam;
    float dist = length(rd);
    rd /= dist;
    float jit = ign(gl_FragCoord.xy + 17.0);
    float cosA = dot(rd, uSunDir);
    vec3 sum = vec3(0.0);
    float sunPower = max(uSunCol.r, max(uSunCol.g, uSunCol.b));
    if (sunPower > 0.01) {
      // Walk through the air above the camp, asking at each step whether the sun reaches it.
      vec3 q = uCam - vec3(0.0, 2.0, 0.0);
      float b = dot(q, rd), c = dot(q, q) - 19.0 * 19.0, h = b * b - c;
      if (h > 0.0 && uHasShadow > 0.5) {
        h = sqrt(h);
        float t0 = max(-b - h, 0.0), t1 = min(-b + h, dist);
        if (t1 > t0) {
          float dt = (t1 - t0) / 20.0, acc = 0.0;
          for (int i = 0; i < 20; i++) {
            vec3 p = uCam + rd * (t0 + (float(i) + jit) * dt);
            vec3 s = (uShadowMat * vec4(p, 1.0)).xyz;
            float haze = exp(-max(p.y, 0.0) * 0.16) * (0.75 + 0.25 * sin(p.x * 0.6 + uTime * 0.25) * sin(p.z * 0.5 - uTime * 0.2));
            acc += texture(uShadow, vec3(s.xy, s.z - 0.0015)) * haze * dt;
          }
          float g = 0.62, phase = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * cosA, 1.5);
          sum += uSunCol * acc * (0.0016 + 0.0042 * phase);
        }
      }
      // Beams fanning out past the peaks when the sun is near the view.
      if (uSunFront > 0.0) {
        vec2 stepUv = (uSunUv - vUv) / 22.0;
        float len = length((uSunUv - vUv) * vec2(uRes.x / uRes.y, 1.0));
        float lit = 0.0, w = 1.0, tw = 0.0;
        vec2 uv = vUv + stepUv * jit;
        for (int i = 0; i < 22; i++) {
          vec2 k = clamp(uv, 0.0, 1.0);
          lit += step(0.99999, texture2D(tDepth, k).r) * w; tw += w; w *= 0.953; uv += stepUv;
        }
        sum += uSunCol * (lit / tw) * exp(-len * 2.6) * 0.12 * uSunFront;
      }
    }
    sum /= 1.0 + 0.9 * max(sum.r, max(sum.g, sum.b)); // never wash the picture out completely
    for (int i = 0; i < 3; i++) sum += uGlowCol[i] * lampHaze(uCam, rd, uGlowPos[i], dist);
    return sum;
  }

  void main() {
    vec3 P = viewPos(vUv);
    gl_FragColor = vec4(uVol > 0.001 ? air(P) : vec3(0.0), uAo > 0.001 ? open(P) : 1.0);
  }
`;

const BLUR = /* glsl */ `
  ${COMMON}
  uniform sampler2D tAir;
  uniform vec2 uStep;
  void main() {
    float z = viewPos(vUv).z;
    vec4 sum = vec4(0.0); float tw = 0.0;
    for (int i = -4; i <= 4; i++) {
      vec2 uv = vUv + uStep * float(i);
      float w = exp(-float(i * i) * 0.11) * exp(-abs(viewPos(uv).z - z) / (0.25 + abs(z) * 0.012));
      sum += texture2D(tAir, uv) * w; tw += w;
    }
    gl_FragColor = sum / tw;
  }
`;

const FINAL = /* glsl */ `
  ${COMMON}
  uniform sampler2D tColor, tAir;
  uniform mat4 uPrev;
  uniform float uAo, uVol, uBlur, uGrade, uHasAir, uTime;
  uniform vec3 uLift, uGain, uFogLin;
  uniform float uMist;
  uniform float uSat, uCon, uVig, uGrain, uFade;
  // The air picture is half size. Prefer its pixels that are at the same
  // distance, so thin poles do not get ragged edges.
  vec4 airAt(vec2 uv) {
    vec2 e = 0.5 / vec2(textureSize(tAir, 0));
    float z = viewPos(uv).z, tw = 0.0;
    vec4 sum = vec4(0.0);
    for (int i = 0; i < 4; i++) {
      vec2 p = uv + e * vec2(i < 2 ? -1.0 : 1.0, (i == 0 || i == 2) ? -1.0 : 1.0);
      float w = 0.001 + exp(-abs(viewPos(p).z - z) / (0.1 + abs(z) * 0.01));
      sum += texture2D(tAir, p) * w; tw += w;
    }
    return sum / tw;
  }
  vec3 picture(vec2 uv, bool still) {
    vec3 c = texture2D(tColor, uv).rgb;
    if (uHasAir > 0.5) {
      vec4 a = still ? airAt(uv) : texture2D(tAir, uv);
      float bright = max(c.r, max(c.g, c.b));
      float shade = mix(1.0, a.a, uAo * (1.0 - smoothstep(1.0, 2.0, bright)));
      c *= vec3(shade, mix(shade, 1.0, 0.04), mix(shade, 1.0, 0.1)); // shade is slightly blue
      if (uMist > 0.001) {
        // Mist lies low and thickens with distance.
        vec3 v = viewPos(uv);
        float y = (uInvView * vec4(v, 1.0)).y;
        c = mix(c, uFogLin, uMist * (1.0 - exp(-length(v) * 0.013)) * exp(-max(y + 6.0, 0.0) * 0.045));
      }
      c += a.rgb * uVol;
    }
    return c;
  }
  vec3 toScreen(vec3 c) {
    c = clamp(c, 0.0, 1.0);
    return mix(1.055 * pow(c, vec3(0.41666)) - 0.055, c * 12.92, vec3(lessThanEqual(c, vec3(0.0031308))));
  }
  void main() {
    vec3 c;
    vec2 move = vec2(0.0);
    if (uBlur > 0.0001) {
      vec4 w = uInvView * vec4(viewPos(vUv), 1.0);
      vec4 before = uPrev * w;
      move = (vUv - (before.xy / before.w * 0.5 + 0.5)) * uBlur;
      float l = length(move);
      if (l > 0.09) move *= 0.09 / l;
      if (before.w <= 0.0) move = vec2(0.0);
    }
    if (dot(move, move) > 1e-7) {
      c = vec3(0.0);
      float j = ign(gl_FragCoord.xy) - 0.5;
      for (int i = 0; i < 12; i++) c += picture(clamp(vUv + move * ((float(i) + 0.5 + j) / 12.0 - 0.5), 0.0, 1.0), false);
      c /= 12.0;
    } else c = picture(vUv, true);

    vec3 plain = toScreen(c);
    if (uGrade > 0.001) {
      // Roll off the brightest parts gently, the way film does.
      vec3 soft = c * 1.04;
      soft = mix(soft, 0.72 + 0.28 * (1.0 - exp(-(soft - 0.72) / 0.28)), step(0.72, soft));
      vec3 g = toScreen(soft);
      float l = dot(g, vec3(0.299, 0.587, 0.114));
      g = mix(vec3(l), g, uSat);
      g = mix(g, g * g * (3.0 - 2.0 * g), (uCon - 1.0) * 1.6);
      g = g * uGain + uLift * (1.0 - l);
      g = g * (1.0 - uFade) + uFade;
      vec2 q = (vUv - 0.5) * vec2(1.05, 1.0);
      g *= 1.0 - uVig * smoothstep(0.18, 0.75, dot(q, q) * 1.9);
      g += (fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 91.7, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * uGrain;
      plain = mix(plain, g, uGrade);
    }
    plain += (ign(gl_FragCoord.xy) - 0.5) / 255.0; // hides banding in the sky
    gl_FragColor = vec4(plain, 1.0);
  }
`;

export class Pipeline {
  constructor(renderer, scene, camera, sun) {
    Object.assign(this, { renderer, scene, camera, sun });
    const half = { type: THREE.HalfFloatType, depthBuffer: false };
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    this.rt.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    this.airA = new THREE.WebGLRenderTarget(4, 4, half);
    this.airB = new THREE.WebGLRenderTarget(4, 4, half);
    this.viewProj = new THREE.Matrix4();
    this.prev = new THREE.Matrix4();
    this.hasPrev = false;

    this.common = {
      tDepth: { value: this.rt.depthTexture }, uInvProj: { value: camera.projectionMatrixInverse }, uInvView: { value: camera.matrixWorld },
      uCam: { value: new THREE.Vector3() }, uTime: U.uTime,
    };
    this.glow = [0, 1, 2].map(() => ({ pos: new THREE.Vector3(), col: new THREE.Color(0, 0, 0) }));
    const mat = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms: { ...this.common, ...uniforms }, depthTest: false, depthWrite: false, toneMapped: false });
    this.air = mat(AIR, {
      uShadow: { value: null }, uShadowMat: { value: sun.shadow.matrix }, uHasShadow: { value: 0 },
      uSunDir: U.uSunDir, uSunCol: U.uSunCol, uAmbient: U.uAmbient,
      uGlowPos: { value: this.glow.map((g) => g.pos) }, uGlowCol: { value: this.glow.map((g) => g.col) },
      uRes: { value: new THREE.Vector2() }, uSunUv: { value: new THREE.Vector2() }, uSunFront: { value: 0 }, uFocal: { value: 1 },
      uAo: { value: 0 }, uVol: { value: 0 },
    });
    this.blur = mat(BLUR, { tAir: { value: null }, uStep: { value: new THREE.Vector2() } });
    this.final = mat(FINAL, {
      tColor: { value: this.rt.texture }, tAir: { value: this.airA.texture }, uPrev: { value: this.prev },
      uAo: { value: 0 }, uVol: { value: 0 }, uBlur: { value: 0 }, uGrade: { value: 0 }, uHasAir: { value: 0 }, uMist: { value: 0 }, uFogLin: U.uFogLin,
      uLift: { value: new THREE.Vector3() }, uGain: { value: new THREE.Vector3(1, 1, 1) },
      uSat: { value: 1 }, uCon: { value: 1 }, uVig: { value: 0 }, uGrain: { value: 0 }, uFade: { value: 0 },
    });
    this.quad = new FullScreenQuad(this.final);
    this.setSize();
  }

  setSize() {
    const s = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    const w = Math.max(2, s.x), h = Math.max(2, s.y);
    this.rt.setSize(w, h);
    this.airA.setSize(w >> 1, h >> 1);
    this.airB.setSize(w >> 1, h >> 1);
    this.air.uniforms.uRes.value.set(w >> 1, h >> 1);
  }

  pass(material, target) {
    this.quad.material = material;
    this.renderer.setRenderTarget(target);
    this.quad.render(this.renderer);
  }

  // Draw one view. amt holds the strength of each effect. through: go through
  // the effects even if they are all at zero (so two halves match).
  render(amt, { grade, dt, through = false }) {
    const { renderer, scene, camera } = this;
    if (!through && !(amt.ao > 0.001 || amt.beams > 0.001 || amt.blur > 0.001 || amt.grade > 0.001)) {
      renderer.setRenderTarget(null);
      renderer.render(scene, camera);
      return;
    }
    // The split view clips only the screen, not the off-screen pictures.
    renderer.setRenderTarget(this.rt);
    renderer.render(scene, camera);

    this.common.uCam.value.setFromMatrixPosition(camera.matrixWorld);
    const air = this.air.uniforms, fin = this.final.uniforms;
    const wantAir = amt.ao > 0.001 || amt.beams > 0.001;
    fin.uHasAir.value = wantAir ? 1 : 0;
    fin.uMist.value = THREE.MathUtils.smoothstep(amt.beams, 0.78, 1) * 0.7;
    fin.uAo.value = air.uAo.value = amt.ao;
    fin.uVol.value = air.uVol.value = amt.beams;
    if (wantAir) {
      const depth = this.sun.shadow.map?.depthTexture ?? null;
      air.uShadow.value = depth;
      air.uHasShadow.value = depth ? 1 : 0;
      air.uFocal.value = camera.projectionMatrix.elements[5] * 0.5;
      const v = new THREE.Vector4(U.uSunDir.value.x, U.uSunDir.value.y, U.uSunDir.value.z, 0).applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix);
      air.uSunFront.value = v.w > 0.05 ? THREE.MathUtils.smoothstep(v.w, 0.05, 0.4) : 0;
      if (v.w > 0.05) air.uSunUv.value.set(v.x / v.w * 0.5 + 0.5, v.y / v.w * 0.5 + 0.5);
      this.pass(this.air, this.airA);
      const r = air.uRes.value;
      this.blur.uniforms.tAir.value = this.airA.texture;
      this.blur.uniforms.uStep.value.set(1 / r.x, 0);
      this.pass(this.blur, this.airB);
      this.blur.uniforms.tAir.value = this.airB.texture;
      this.blur.uniforms.uStep.value.set(0, 1 / r.y);
      this.pass(this.blur, this.airA);
    }
    // Same streak length whatever the frame rate: as if the shutter were open for 1/24 s.
    fin.uBlur.value = this.hasPrev && dt > 0 && dt < 0.2 ? amt.blur * Math.min(1.4, (1 / 24) / dt) : 0;
    fin.uGrade.value = amt.grade;
    const g = GRADES[grade] || GRADES.film;
    fin.uLift.value.fromArray(g.lift);
    fin.uGain.value.fromArray(g.gain);
    fin.uSat.value = g.sat; fin.uCon.value = g.con; fin.uVig.value = g.vig; fin.uGrain.value = g.grain; fin.uFade.value = g.fade;
    this.pass(this.final, null);
  }

  // Call once per frame after drawing, so the next frame knows how the camera moved.
  remember() {
    this.prev.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
    this.hasPrev = true;
  }
}

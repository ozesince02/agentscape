// Values shared by every shader in the scene. Changing one of these switches an
// effect on or off everywhere without rebuilding any material.
import * as THREE from 'three';

const f = (v = 0) => ({ value: v });

export const U = {
  // How strong each effect is right now, 0 to 1.
  uNoise: f(), uBump: f(), uRough: f(), uSss: f(), uSky: f(), uRefl: f(), uParticles: f(),
  // Scene state the effects need.
  uTime: f(),
  uSunDir: f(new THREE.Vector3(0, 1, 0)),
  uSunCol: f(new THREE.Color(1, 1, 1)), // color times intensity
  uFogLin: f(new THREE.Color()),
  uHalo: f(new THREE.Color()), // glow of the sky around the sun
  uAmbient: f(new THREE.Color(0.3, 0.3, 0.3)),
  uLampPos: f(new THREE.Vector3()),
  uLampCol: f(new THREE.Color(0, 0, 0)), // the lamp inside the tent
  uLake: f(new THREE.Vector4(0, 0, 1, 1)), // center x, z, half width, half depth
  // Pictures made from noise at startup.
  uNoiseTex: f(null), uNormalTex: f(null),
};

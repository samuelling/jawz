// The sea around the shark: surface, light, haze, seabed, rock, kelp, sky and spray.
// Optics that the physics also uses (beam attenuation c, diffuse attenuation K,
// light level) are read from the same parameters, so the picture and the hunt agree.
import * as THREE from 'three';
import { Sky } from '../vendor/Sky.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { loadGLB } from './loadglb.js';

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (i, j, k = 0) => { let h = (i * 374761393 + j * 668265263 + k * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// ---- shapes shared by JS and GLSL ----
export const BED = 28;
export function bedY(x, z) {
  return -BED + 17 * smooth(-5, -28, z + 6 * Math.sin(x * 0.031) + 3 * Math.sin(x * 0.073 + 1.0)) + 0.9 * Math.sin(x * 0.045 + 1.3 * Math.sin(z * 0.03)) + 0.6 * Math.sin(z * 0.07 + x * 0.021 + 2.0) + 0.25 * Math.sin(x * 0.19 + z * 0.13);
}
const WAVES = [[1, 0.3, 38, 0.30], [0.8, -0.6, 21, 0.16], [0.2, 1, 11, 0.08], [-0.5, 0.85, 6, 0.045], [0.9, 0.4, 3.2, 0.022]].map(([dx, dz, lam, a]) => {
  const n = Math.hypot(dx, dz), k = 2 * Math.PI / lam; return { kx: dx / n * k, kz: dz / n * k, w: Math.sqrt(9.81 * k), a };
});
export function waveY(x, z, t) { let y = 0; for (const w of WAVES) y += w.a * Math.sin(w.kx * x + w.kz * z - w.w * t); return y; }

const GLSL_BED = `
float bedY(vec2 p){ float r = smoothstep(-5.0, -28.0, p.y + 6.0*sin(p.x*0.031) + 3.0*sin(p.x*0.073 + 1.0));
  return -${BED.toFixed(1)} + 17.0*r + 0.9*sin(p.x*0.045 + 1.3*sin(p.y*0.03)) + 0.6*sin(p.y*0.07 + p.x*0.021 + 2.0) + 0.25*sin(p.x*0.19 + p.y*0.13); }`;
const GLSL_WAVE = `
uniform float uTime;
vec3 wave(vec2 p){ vec3 r = vec3(0.0); float ph;
${WAVES.map(w => `  ph = ${w.kx.toFixed(5)}*p.x + ${w.kz.toFixed(5)}*p.y - ${w.w.toFixed(5)}*uTime; r += vec3(${w.a.toFixed(4)}*sin(ph), ${(w.a * w.kx).toFixed(6)}*cos(ph), ${(w.a * w.kz).toFixed(6)}*cos(ph));`).join('\n')}
  return r; }`;                                                     // height, d/dx, d/dz

const GLSL_WATER = `
uniform float uFogC, uInScat, uCausticAmp, uUnder, uAirC;
uniform vec3 uFogDeep, uFogShallow, uKd, uSunDirW, uSunColW, uSeaBody, uHaze;
uniform sampler2D uCaustic;
vec3 waterColor(vec3 dir){ float up = clamp(dir.y*0.5 + 0.5, 0.0, 1.0);
  vec3 c = mix(uFogDeep, uFogShallow, pow(up, 2.2));
  c += uSunColW * 0.10 * pow(max(dot(dir, uSunDirW), 0.0), 5.0);
  return c * uInScat; }
float causticAt(vec3 p, float t){ float depth = max(-p.y, 0.0);
  vec2 q = p.xz + uSunDirW.xz * (depth / max(uSunDirW.y, 0.25)); float lod = log2(1.0 + depth*0.45) + 0.4;
  float a = textureLod(uCaustic, q*0.27 + t*vec2(0.045, 0.026), lod).r, b = textureLod(uCaustic, q*0.19 - t*vec2(0.028, 0.041) + 0.37, lod).r;
  return (a + b) * 2.0; }
vec3 waterLight(vec3 light, vec3 p, vec3 n, float t){
  if (p.y >= 0.0) return light;
  float depth = -p.y, c = causticAt(p, t), facing = smoothstep(-0.25, 0.55, dot(n, uSunDirW));
  light *= mix(1.0, 0.42 + 0.58*c + 0.6*max(c - 1.25, 0.0), facing * uCausticAmp * exp(-depth*0.045));
  return light * 0.78 * exp(-uKd * depth); }
vec3 waterFog(vec3 col, vec3 p){
  vec3 v = p - cameraPosition; float d = length(v), frac;
  if (uUnder < 0.5) frac = p.y < 0.0 ? clamp(-p.y / max(cameraPosition.y - p.y, 1e-3), 0.0, 1.0) : 0.0;
  else frac = p.y <= 0.0 ? 1.0 : clamp(-cameraPosition.y / max(p.y - cameraPosition.y, 1e-3), 0.0, 1.0);
  vec3 fc = uUnder < 0.5 ? uSeaBody : waterColor(v / d);
  col = mix(fc, col, exp(-uFogC * d * frac));
  return mix(uHaze, col, exp(-uAirC * d * (1.0 - frac))); }`;

export function createWorld(renderer, scene, camera, P) {
  const tl = new THREE.TextureLoader(), tex = (f, srgb, rep = true) => { const t = tl.load('./assets/' + f); if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; };
  const U = {
    uTime: { value: 0 }, uFogC: { value: 0.1 }, uInScat: { value: 1 }, uCausticAmp: { value: 1 }, uUnder: { value: 1 }, uAirC: { value: 0.00035 },
    uFogDeep: { value: new THREE.Color() }, uFogShallow: { value: new THREE.Color() }, uKd: { value: new THREE.Vector3() }, uSeaBody: { value: new THREE.Color() }, uHaze: { value: new THREE.Color() },
    uSunDirW: { value: new THREE.Vector3(0, 1, 0) }, uSunColW: { value: new THREE.Color() }, uCaustic: { value: tex('caustics.jpg') },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() }, uSky: { value: null }, uUnit: { value: 1 },
  };
  const W = { U, light: -1, trueHaze: false, t: 0, under: true };

  // ---- give any standard material the water's light, caustics and haze ----
  W.inject = (sh, opt = {}) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPos; varying vec3 vWN;')
      .replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 wp_ = vec4(transformed, 1.0); vec3 wn_ = objectNormal;
      #ifdef USE_INSTANCING
        wp_ = instanceMatrix * wp_; wn_ = mat3(instanceMatrix) * wn_;
      #endif
        vWPos = (modelMatrix * wp_).xyz; vWN = normalize(mat3(modelMatrix) * wn_); }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPos; varying vec3 vWN; uniform float uTime;' + GLSL_WATER)
      .replace('#include <opaque_fragment>', `outgoingLight = waterLight(outgoingLight, vWPos, normalize(vWN), uTime);
      #include <opaque_fragment>
      gl_FragColor.rgb = waterFog(gl_FragColor.rgb, vWPos);`);
  };
  W.waterize = m => { m.onBeforeCompile = sh => W.inject(sh); return m; };
  const envs = []; W.env = (m, base, wet) => envs.push({ m, base, wet });        // sky reflections only when out of the water

  // ---- sky, sun, environment ----
  const sky = new Sky(); sky.scale.setScalar(9000); sky.material.fragmentShader = sky.material.fragmentShader.replace('gl_FragColor = vec4( retColor, 1.0 );', 'gl_FragColor = vec4( min( retColor, vec3( 30.0 ) ), 1.0 );');
  Object.assign(sky.material.uniforms.turbidity, { value: 3.2 }); sky.material.uniforms.rayleigh.value = 2.1; sky.material.uniforms.mieCoefficient.value = 0.004; sky.material.uniforms.mieDirectionalG.value = 0.82;
  scene.add(sky);
  const skyScene = new THREE.Scene(); const sky2 = new THREE.Mesh(sky.geometry, sky.material); sky2.scale.setScalar(9000); skyScene.add(sky2);
  const cubeRT = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const cubeCam = new THREE.CubeCamera(1, 20000, cubeRT); U.uSky.value = cubeRT.texture;
  const pmrem = new THREE.PMREMGenerator(renderer); let envRT = null;
  const sun = new THREE.DirectionalLight(0xffffff, 1); scene.add(sun); scene.add(sun.target);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x000000, 1); scene.add(hemi);
  const SUN_AZ = -0.38;                                               // sun ahead and to the camera's side of the swimming line
  W.setLight = light => {
    if (Math.abs(light - W.light) < 1e-4) return; W.light = light;
    const el = THREE.MathUtils.degToRad(-0.4 + 50 * Math.pow(light, 3)), s = Math.max(Math.sin(el), 0.03);
    const d = new THREE.Vector3(Math.cos(el) * Math.cos(SUN_AZ), Math.sin(el), Math.cos(el) * Math.sin(SUN_AZ));
    U.uSunDir.value.copy(d); sky.material.uniforms.sunPosition.value.copy(d);
    // refracted sun direction under water (Snell), pointing toward the sun
    const hz = Math.hypot(d.x, d.z), sinT = hz / 1.333, cosT = Math.sqrt(1 - sinT * sinT);
    U.uSunDirW.value.set(d.x / hz * sinT, cosT, d.z / hz * sinT);
    const skyRel = f => (1 - Math.exp(-(1.6110731556870734 - (Math.PI / 2 - f)) / 1.5)) / 0.4232;
    const unit = skyRel(Math.max(el, 0)), amb = Math.pow(Math.pow(10, -2.4 * (1 - light)), 0.22);
    const T = new THREE.Color(Math.exp(-0.07 / s), Math.exp(-0.13 / s), Math.exp(-0.25 / s));
    const cosI = Math.max(Math.sin(el), 0), fres = 0.02 + 0.98 * Math.pow(1 - cosI, 5);
    W.unit = unit; W.amb = amb; U.uUnit.value = unit;
    U.uSunCol.value.copy(T).multiplyScalar(7.0 * unit);
    U.uSunColW.value.copy(T).multiplyScalar(4.0 * unit * (1 - fres) * smooth(-0.01, 0.12, Math.sin(el)));
    sun.color.copy(T); sun.intensity = 3.4 * unit * smooth(-0.01, 0.10, Math.sin(el)); sun.position.copy(d).multiplyScalar(100);
    const warm = smooth(0.35, 0.0, Math.sin(el));
    hemi.color.setRGB(0.62 + 0.25 * warm, 0.78, 0.92 - 0.2 * warm); hemi.groundColor.setRGB(0.07, 0.10, 0.12); hemi.intensity = 1.5 * unit;
    U.uFogShallow.value.setRGB(0.045 + 0.05 * warm, 0.33, 0.47 - 0.08 * warm).multiplyScalar(unit);
    U.uFogDeep.value.setRGB(0.003, 0.034, 0.062).multiplyScalar(unit);
    U.uSeaBody.value.setRGB(0.010, 0.085, 0.105).multiplyScalar(unit);
    U.uHaze.value.setRGB(0.55 + 0.25 * warm, 0.66, 0.78 - 0.15 * warm).multiplyScalar(unit * 0.9);
    cubeCam.update(renderer, skyScene);
    if (envRT) envRT.dispose(); envRT = pmrem.fromCubemap(cubeRT.texture); scene.environment = envRT.texture;
  };

  // ---- underwater backdrop: the colour of the water column in every direction ----
  const back = new THREE.Mesh(new THREE.SphereGeometry(8000, 32, 16), new THREE.ShaderMaterial({
    uniforms: U, side: THREE.BackSide, depthWrite: false, depthTest: false,
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = modelViewMatrix * vec4(position, 0.0); gl_Position = projectionMatrix * vec4(p.xyz, 1.0); gl_Position.z = gl_Position.w; }',
    fragmentShader: `varying vec3 vD; uniform float uTime;${GLSL_WATER}
      void main(){ gl_FragColor = vec4(waterColor(normalize(vD)), 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
  })); back.renderOrder = -10; back.frustumCulled = false; scene.add(back);

  // ---- sea surface, seen from above or from below ----
  const rings = [0]; for (let r = 0.6; r < 7000; r *= 1.09) rings.push(r); rings.push(9000);
  const SEG = 96, sp = [], si = [];
  for (let i = 0; i < rings.length; i++) for (let j = 0; j < SEG; j++) { const a = j / SEG * Math.PI * 2; sp.push(rings[i] * Math.cos(a), 0, rings[i] * Math.sin(a)); }
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < SEG; j++) { const a = i * SEG + j, b = i * SEG + (j + 1) % SEG, c = a + SEG, d = b + SEG; si.push(a, b, c, b, d, c); }
  const sgeo = new THREE.BufferGeometry(); sgeo.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); sgeo.setIndex(si);
  const FOAM = 6, foam = Array.from({ length: FOAM }, () => new THREE.Vector4(0, 0, -1e3, 0)); let foamI = 0;
  const surface = new THREE.Mesh(sgeo, new THREE.ShaderMaterial({
    uniforms: { ...U, uNorm: { value: tex('waternormals.jpg') }, uFoam: { value: foam } }, side: THREE.DoubleSide, transparent: true, depthWrite: false,
    vertexShader: `varying vec3 vW; varying vec3 vWave; ${GLSL_WAVE}
      void main(){ vec3 w = position + vec3(cameraPosition.x, 0.0, cameraPosition.z); float fade = exp(-length(position.xz) / 260.0);
        vec3 wv = wave(w.xz) * fade; w.y = wv.x; vWave = wv; vW = w; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
    fragmentShader: `varying vec3 vW; varying vec3 vWave; uniform sampler2D uNorm; uniform samplerCube uSky; uniform vec3 uSunDir, uSunCol; uniform vec4 uFoam[${FOAM}]; uniform float uTime, uUnit;
      ${GLSL_WATER}
      void main(){
        vec3 v = vW - cameraPosition; float d = length(v); vec3 I = v / d;
        vec2 uv = vW.xz;
        vec3 n1 = texture2D(uNorm, uv*0.045 + uTime*vec2(0.012, 0.006)).xyz, n2 = texture2D(uNorm, uv*0.13 - uTime*vec2(0.010, 0.021)).xyz, n3 = texture2D(uNorm, uv*0.41 + uTime*vec2(-0.03, 0.02)).xyz;
        vec2 nd = (n1.xy + n2.xy - 1.0) * 0.55 + (n3.xy - 0.5) * 0.35;
        float near = exp(-d / 420.0);
        vec3 N = normalize(vec3(-vWave.y - nd.x * (0.25 + 0.75*near), 1.0, -vWave.z - nd.y * (0.25 + 0.75*near)));
        float fm = 0.0, cells = texture2D(uCaustic, uv*0.33 + n2.xy*0.05).r * 4.0, lace = clamp(0.55*cells + 0.9*(n3.x - 0.5) + 0.25, 0.0, 1.5);
        for (int i = 0; i < ${FOAM}; i++) { float age = uTime - uFoam[i].z; if (age < 0.0 || age > 40.0) continue;
          float r = length(vW.xz - uFoam[i].xy) * (1.0 + 0.25*(n1.x - 0.5)), R = 0.12 + uFoam[i].w * (0.8 + (1.0 - exp(-age * 0.6)) * 3.2), life = exp(-age / (2.0 + 4.0 * min(uFoam[i].w, 1.0)));
          float body = smoothstep(R, R * 0.2, r) * life;
          float th = mix(1.05, 0.02, clamp(body * 1.25, 0.0, 1.0));
          fm += uFoam[i].w * smoothstep(R * 1.05, R * 0.8, r) * smoothstep(th, th + 0.22, lace) * (0.35 + 0.65 * life); }
        fm = clamp(fm, 0.0, 1.0);
        vec3 col; float alpha = 1.0;
        if (uUnder < 0.5) {
          if (dot(N, I) > -0.02) N = normalize(N - I * (dot(N, I) + 0.02));
          float F = 0.02 + 0.98 * pow(1.0 - max(dot(N, -I), 0.0), 5.0);
          vec3 R = reflect(I, N); R.y = abs(R.y) + 0.01;
          vec3 skyc = textureCube(uSky, R).rgb;
          vec3 spec = uSunCol * (pow(max(dot(normalize(R), uSunDir), 0.0), 900.0) * 6.0 + pow(max(dot(normalize(R), uSunDir), 0.0), 60.0) * 0.06);
          vec3 body = uSeaBody * (1.0 + 2.5 * max(0.0, vWave.x) );
          col = mix(body, skyc, F) + spec;
          col = mix(col, uHaze * 1.9 + uSunCol * 0.10, fm * 0.96);
          col = mix(uHaze, col, exp(-uAirC * d * 1.6));
          alpha = max(mix(0.88, 1.0, max(F, fm)), smoothstep(8.0, 30.0, d)) * smoothstep(0.0, 0.6, d);
        } else {
          vec3 Nd = -N; vec3 T = refract(I, Nd, 1.333);
          vec3 Rf = reflect(I, Nd); Rf.y = -abs(Rf.y);
          vec3 mirror = waterColor(Rf) * 0.85;
          if (dot(T, T) < 0.5) col = mirror;
          else { float F = 0.02 + 0.98 * pow(1.0 - max(dot(T, N), 0.0), 5.0);
            vec3 skyc = textureCube(uSky, T).rgb + uSunCol * (pow(max(dot(T, uSunDir), 0.0), 1500.0) * 9.0 + pow(max(dot(T, uSunDir), 0.0), 30.0) * 0.10);
            col = mix(skyc * vec3(0.80, 0.97, 0.93), mirror, F); }
          col = mix(col, (uFogShallow * 2.2 + uSunColW * 0.2) * (0.35 + 0.65 * n2.z), fm * 0.8);
          col = mix(waterColor(I), col, exp(-uFogC * d));
        }
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })); surface.frustumCulled = false; surface.renderOrder = 5; scene.add(surface);
  W.foam = (x, z, power) => { foam[foamI].set(x, z, W.t, power); foamI = (foamI + 1) % FOAM; };

  // ---- shafts of light: slices through the same caustic field that lights the animals ----
  const NCARD = 22, cg = new THREE.BufferGeometry(), cp = [], ci = [];
  for (let i = 0; i < NCARD; i++) { const dz = 1.2 + 34 * Math.pow((i + 0.5) / NCARD, 1.5); cp.push(-1, -1, dz, 1, -1, dz, 1, 1, dz, -1, 1, dz); ci.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); }
  cg.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3)); cg.setIndex(ci);
  const rays = new THREE.Mesh(cg, new THREE.ShaderMaterial({
    uniforms: { ...U, uRay: { value: 1 }, uTan: { value: new THREE.Vector2(1, 1) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec3 vW; varying float vSlab; uniform vec2 uTan;
      void main(){ vec4 pv = vec4(position.x * uTan.x * position.z * 1.05, position.y * uTan.y * position.z * 1.05, -position.z, 1.0);
        vW = (inverse(viewMatrix) * pv).xyz; vSlab = 0.9 + position.z * 0.075; gl_Position = projectionMatrix * pv; }`,
    fragmentShader: `varying vec3 vW; varying float vSlab; uniform float uTime, uRay; ${GLSL_WATER}
      void main(){ if (vW.y > -0.05) discard;
        vec3 v = vW - cameraPosition; float d = length(v); vec3 dir = v / d; float depth = -vW.y;
        vec2 q = vW.xz + uSunDirW.xz * (depth / max(uSunDirW.y, 0.25));
        float a = texture2D(uCaustic, q*0.060 + uTime*vec2(0.016, 0.009)).r, b = texture2D(uCaustic, q*0.043 - uTime*vec2(0.010, 0.015) + 0.37).r;
        float c = pow(smoothstep(0.10, 0.62, min(a, b) * 2.4), 1.4);
        float fwd = 0.25 + 0.75 * pow(max(dot(dir, uSunDirW), 0.0), 3.0);
        vec3 col = uSunColW * exp(-uKd * depth * 0.8) * c * fwd * exp(-uFogC * d) * vSlab * 0.016 * uRay * sqrt(uFogC * 14.0) * smoothstep(0.05, 3.5, depth);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })); rays.frustumCulled = false; rays.renderOrder = 7; scene.add(rays);

  // ---- drifting particles ----
  const NS = 2600, BOX = 36, pb = new Float32Array(NS * 4);
  for (let i = 0; i < NS; i++) { pb[i * 4] = Math.random() * BOX; pb[i * 4 + 1] = Math.random() * BOX; pb[i * 4 + 2] = Math.random() * BOX; pb[i * 4 + 3] = Math.random(); }
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NS * 3), 3)); pg.setAttribute('aBase', new THREE.BufferAttribute(pb, 4));
  const snow = new THREE.Points(pg, new THREE.ShaderMaterial({
    uniforms: { ...U, uPx: { value: 1 } }, transparent: true, depthWrite: false,
    vertexShader: `attribute vec4 aBase; varying float vA; varying vec3 vL; uniform float uTime, uPx; ${GLSL_WATER}
      void main(){ vec3 p = aBase.xyz + vec3(-0.05, -0.012, 0.02) * uTime + 0.15 * sin(uTime * 0.3 + aBase.w * 40.0 + aBase.yzx);
        p = mod(p - cameraPosition + ${(BOX / 2).toFixed(1)}, ${BOX.toFixed(1)}) - ${(BOX / 2).toFixed(1)} + cameraPosition;
        vec4 mv = viewMatrix * vec4(p, 1.0); float d = -mv.z;
        gl_PointSize = clamp(uPx * (0.012 + 0.03 * aBase.w * aBase.w) / max(d, 0.3), 1.0, 26.0);
        vA = (p.y > -0.1 ? 0.0 : 1.0) * exp(-uFogC * d) * smoothstep(0.25, 1.2, d) * (0.25 + 0.5 * aBase.w);
        vL = (uFogShallow * 2.4 + uSunColW * 0.25 * causticAt(p, uTime)) * exp(-uKd * max(-p.y, 0.0));
        gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying float vA; varying vec3 vL;
      void main(){ float r = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vL, vA * smoothstep(0.5, 0.1, r));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })); snow.frustumCulled = false; snow.renderOrder = 6; scene.add(snow);

  // ---- spray and bubbles ----
  const NP = 9000, ppos = new Float32Array(NP * 3), pvel = new Float32Array(NP * 3), pinf = new Float32Array(NP * 2).fill(-1); let pI = 0;
  const sprayGeo = new THREE.BufferGeometry(); sprayGeo.setAttribute('position', new THREE.BufferAttribute(ppos, 3)); sprayGeo.setAttribute('aInf', new THREE.BufferAttribute(pinf, 2));
  const spray = new THREE.Points(sprayGeo, new THREE.ShaderMaterial({
    uniforms: { ...U, uPx: { value: 1 } }, transparent: true, depthWrite: false,
    vertexShader: `attribute vec2 aInf; varying float vA; varying vec3 vC; uniform float uPx; uniform vec3 uSunCol; ${GLSL_WATER}
      void main(){ vec4 mv = viewMatrix * vec4(position, 1.0); float d = max(-mv.z, 0.3), life = aInf.x, bub = aInf.y;
        gl_PointSize = clamp(uPx * mix(0.030, 0.035, bub) * (0.5 + 2.2 * pow(fract(life * 7.3), 3.0)) / d, 1.0, 40.0);
        vA = life < 0.0 ? 0.0 : smoothstep(0.0, 0.25, life) * mix(0.75, 0.5, bub);
        vec3 c = bub > 0.5 ? (uFogShallow * 3.0 + uSunColW * 0.4) * exp(-uKd * max(-position.y, 0.0)) : uHaze * 1.8 + uSunCol * 0.08;
        vC = waterFog(c, position); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying float vA; varying vec3 vC;
      void main(){ float r = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vC, vA * smoothstep(0.5, 0.15, r));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })); spray.frustumCulled = false; spray.renderOrder = 8; scene.add(spray);
  const emit = (x, y, z, vx, vy, vz, life, bub) => { const i = pI; pI = (pI + 1) % NP; ppos.set([x, y, z], i * 3); pvel.set([vx, vy, vz], i * 3); pinf[i * 2] = life; pinf[i * 2 + 1] = bub; };
  const rn = () => Math.random() * 2 - 1;
  // a body breaking the surface at (x, z) moving with velocity (vx, vy)
  W.splash = (x, z, vx, vy, power) => {
    const n = Math.round(1100 * power), up = Math.abs(vy);
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, r = 0.25 + 0.7 * Math.random(), s = (0.35 + Math.random()) * (1.6 + 0.55 * up);
      emit(x + r * Math.cos(a), 0.05, z + r * Math.sin(a), vx * 0.5 + Math.cos(a) * s * (0.25 + 0.7 * Math.random()), s * (0.5 + 1.3 * Math.random() * Math.random()), Math.sin(a) * s * (0.25 + 0.7 * Math.random()), 1.2 + Math.random() * 1.2, 0); }
    for (let i = 0; i < n * 0.6; i++) emit(x + rn() * 1.2, -0.2 - Math.random() * 2.2 * power, z + rn() * 1.2, rn() * 0.5, 0.3 + Math.random() * 0.6, rn() * 0.5, 1.5 + Math.random() * 2.5, 1);
    W.foam(x, z, Math.min(1.6, 0.6 + power));
  };
  W.spit = (x, y, z, vx, vy) => { for (let i = 0; i < 14; i++) emit(x + rn() * 0.4, y, z + rn() * 0.5, vx * 0.6 + rn() * 1.2, vy * 0.5 + Math.random() * 1.5, rn() * 1.4, 0.8 + Math.random(), 0); };

  // ---- seabed ----
  const BN = 170, BS = 1.6, bgeo = new THREE.PlaneGeometry(BN * BS, BN * BS, BN, BN); bgeo.rotateX(-Math.PI / 2);
  const sandMap = tex('sand_diff.jpg', true), sandNor = tex('sand_nor.jpg', false);
  sandMap.repeat.setScalar(BN * BS / 5); sandNor.repeat.setScalar(BN * BS / 5);
  const bedMat = new THREE.MeshStandardMaterial({ map: sandMap, normalMap: sandNor, roughness: 0.95, metalness: 0, envMapIntensity: 0.0 });
  const bedU = { uOrigin: { value: new THREE.Vector2() } };
  bedMat.onBeforeCompile = sh => {
    sh.uniforms.uOrigin = bedU.uOrigin;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform vec2 uOrigin;' + GLSL_BED)
      .replace('#include <beginnormal_vertex>', `vec2 wxz = position.xz + uOrigin; float e = 0.4, h0 = bedY(wxz);
        vec3 objectNormal = normalize(vec3(h0 - bedY(wxz + vec2(e, 0.0)), e, h0 - bedY(wxz + vec2(0.0, e))));`)
      .replace('#include <begin_vertex>', 'vec3 transformed = vec3(position.x, h0, position.z);');
    W.inject(sh);
    sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { float m = 0.5 + 0.5 * sin(vWPos.x * 0.11 + 2.0 * sin(vWPos.z * 0.07)) * sin(vWPos.z * 0.09 + 1.7 * sin(vWPos.x * 0.05));
        float reef = smoothstep(-6.0, -24.0, vWPos.z + 6.0*sin(vWPos.x*0.031) + 3.0*sin(vWPos.x*0.073 + 1.0));
        diffuseColor.rgb *= mix(vec3(0.95, 0.92, 0.84), vec3(0.42, 0.44, 0.36), clamp(0.55 * m * m + 0.75 * reef, 0.0, 1.0)); }`);
  };
  const bed = new THREE.Mesh(bgeo, bedMat); bed.frustumCulled = false; scene.add(bed);

  // ---- boulders, the island and kelp ----
  const loader = new GLTFLoader(), dummy = new THREE.Object3D();
  const rockSets = [], ROCKS = 260, CELL = 9;
  let rockKey = '';
  function placeRocks(cx) {
    const key = Math.floor(cx / CELL); if (key === rockKey || !rockSets.length) return; rockKey = key;
    const n = rockSets.map(() => 0);
    for (let i = key - 9; i <= key + 9; i++) for (let j = -11; j <= 6; j++) {
      const z0 = j * CELL, reef = smooth(-4, -22, z0), dens = 0.10 + 0.9 * reef + 0.25 * (Math.sin(i * 0.9) * Math.sin(j * 1.3 + i * 0.4) > 0.55 ? 1 : 0);
      for (let k = 0; k < 3; k++) {
        if (hash(i, j, k) > dens * (k === 0 ? 1 : 0.6)) continue;
        const t = Math.floor(hash(i, j, k + 10) * rockSets.length); if (n[t] >= ROCKS) continue;
        const x = (i + hash(i, j, k + 20)) * CELL, z = z0 + hash(i, j, k + 30) * CELL, sc = (0.5 + 2.6 * Math.pow(hash(i, j, k + 40), 2.2)) * (1 + 1.1 * reef);
        dummy.position.set(x, bedY(x, z), z); dummy.rotation.set((hash(i, j, k + 50) - 0.5) * 0.5, hash(i, j, k + 60) * 6.283, (hash(i, j, k + 70) - 0.5) * 0.5);
        dummy.scale.set(sc, sc * (0.6 + 0.6 * hash(i, j, k + 80)), sc); dummy.updateMatrix(); rockSets[t].setMatrixAt(n[t]++, dummy.matrix);
      }
    }
    rockSets.forEach((m, t) => { m.count = n[t]; m.instanceMatrix.needsUpdate = true; });
  }
  const island = new THREE.Group(); scene.add(island);
  const ready = Promise.all([1, 2, 3].map(i => loadGLB(loader, `boulder${i}`))).then(gl => {
    const mats = [];
    gl.forEach((g, t) => {
      let src; g.scene.traverse(o => { if (o.isMesh) src = o; });
      const bt = f => { const x = tex(f, f.includes('diff'), false); x.flipY = false; return x; };
      const mat = new THREE.MeshStandardMaterial({ map: bt(`boulder${t + 1}_diff.jpg`), normalMap: bt(`boulder${t + 1}_nor.jpg`), roughness: 0.9, metalness: 0, envMapIntensity: 0.15 }); mat.color.setRGB(0.62, 0.62, 0.56);
      mat.onBeforeCompile = sh => { W.inject(sh);
        sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
          { float wet = smoothstep(1.6, 0.2, vWPos.y), top = smoothstep(0.35, 0.8, normalize(vWN).y);
            float under = smoothstep(0.3, -1.5, vWPos.y);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.78, 0.72), top * smoothstep(2.0, 4.5, vWPos.y) * 0.75);       // guano above the splash line
            diffuseColor.rgb *= mix(1.0, 0.45, wet * (1.0 - under));                                                        // wet rock at the waterline
            diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.38, 0.50, 0.30) + vec3(0.012, 0.03, 0.012), under * (0.45 + 0.4 * top)); }`); };
      const im = new THREE.InstancedMesh(src.geometry, mat, ROCKS); im.frustumCulled = false; im.count = 0; scene.add(im); rockSets.push(im); mats.push(mat);
      // the island: the same Cape granite, much bigger, piled into a low reef
      const ni = 26, isl = new THREE.InstancedMesh(src.geometry, mat, ni);
      for (let k = 0; k < ni; k++) { const u = hash(k, t, 5) * 2 - 1, v = hash(k, t, 6) * 2 - 1, sc = 9 + 22 * hash(k, t, 7) * (1 - 0.6 * Math.abs(u));
        dummy.position.set(u * 150, -sc * 0.35 - 2.5 + 5.5 * (1 - u * u) * hash(k, t, 9), v * 26); dummy.rotation.set(0, hash(k, t, 8) * 6.283, 0); dummy.scale.set(sc * 1.5, sc * 0.52, sc * 1.1); dummy.updateMatrix(); isl.setMatrixAt(k, dummy.matrix); }
      isl.frustumCulled = false; island.add(isl);
    });
  }).catch(e => console.warn('boulders did not load', e));

  // kelp (sea bamboo): one long stipe, a float at the top, strap blades streaming in the surge
  const kp = [], kinfo = [], kidx = []; let kv = 0;
  const SSEG = 14, SRAD = 5;
  for (let i = 0; i <= SSEG; i++) for (let j = 0; j < SRAD; j++) { const a = j / SRAD * 6.283, r = 0.06 * (0.55 + 0.45 * i / SSEG) * (i > SSEG - 3 ? 1.9 : 1); kp.push(r * Math.cos(a), i / SSEG, r * Math.sin(a)); kinfo.push(0, 0, a, 0); }
  for (let i = 0; i < SSEG; i++) for (let j = 0; j < SRAD; j++) { const a = i * SRAD + j, b = i * SRAD + (j + 1) % SRAD; kidx.push(a, a + SRAD, b, b, a + SRAD, b + SRAD); }
  kv = (SSEG + 1) * SRAD;
  const NBL = 16, BSEG = 7;
  for (let b = 0; b < NBL; b++) { const ang = b / NBL * 6.283 + (b % 3) * 0.4, len = 0.7 + 0.5 * ((b * 7) % 5) / 4;
    for (let i = 0; i <= BSEG; i++) for (const sd of [-1, 1]) { kp.push(sd * 0.15 * (1 - 0.8 * Math.pow(i / BSEG, 2.5)) * (0.35 + 0.65 * Math.min(1, i / 1.5)), 1, 0); kinfo.push(1, i / BSEG, ang, len); }
    for (let i = 0; i < BSEG; i++) { const a = kv + i * 2; kidx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    kv += (BSEG + 1) * 2; }
  const kgeo = new THREE.BufferGeometry(); kgeo.setAttribute('position', new THREE.Float32BufferAttribute(kp, 3)); kgeo.setAttribute('aK', new THREE.Float32BufferAttribute(kinfo, 4)); kgeo.setIndex(kidx); kgeo.computeVertexNormals();
  const KELP = 520, kinst = new Float32Array(KELP * 4), kAttr = new THREE.InstancedBufferAttribute(kinst, 4); kgeo.setAttribute('aI', kAttr);
  const kmat = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.30, 0.22, 0.05), roughness: 0.55, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.1 });
  kmat.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aK; attribute vec4 aI; uniform float uTime; varying float vBlade;')
      .replace('#include <beginnormal_vertex>', `float kH = aI.x, kph = aI.y;
        vec2 sway = vec2(sin(uTime * 0.55 + kph) + 0.35 * sin(uTime * 1.3 + kph * 2.1), 0.6 * sin(uTime * 0.43 + kph * 1.7));
        vec3 objectNormal = aK.x > 0.5 ? vec3(0.25 * sin(aK.z), 1.0, 0.25 * cos(aK.z)) : vec3(normal);`)
      .replace('#include <begin_vertex>', `vec3 transformed; vBlade = aK.x;
        { float hy = min(position.y, 1.0); vec3 top = vec3(sway.x * 0.10 * kH, kH, sway.y * 0.10 * kH);
          if (aK.x < 0.5) transformed = vec3(position.x + sway.x * 0.10 * kH * hy * hy, hy * kH, position.z + sway.y * 0.10 * kH * hy * hy);
          else { float t = aK.y, L = aK.w * 3.4 * aI.z; vec2 out_ = vec2(cos(aK.z), sin(aK.z));
            vec2 flow = normalize(vec2(0.8 + 0.5 * sway.x, 0.35 * sway.y)); vec2 dir = normalize(mix(out_, flow, 0.35 + 0.6 * t));
            vec3 c = top + vec3(dir.x, 0.0, dir.y) * (t * L) + vec3(0.0, -0.45 * t * t * L + 0.12 * L * sin(t * 5.0 + uTime * 1.1 + aK.z * 3.0 + kph) * t, 0.0);
            c.y = min(c.y, aI.w - 0.7);
            transformed = c + vec3(-dir.y, 0.0, dir.x) * position.x; } }`);
    W.inject(sh);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vBlade;').replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= mix(0.55, 1.25, vBlade);');
    sh.uniforms.uTime = U.uTime;
  };
  const kelp = new THREE.InstancedMesh(kgeo, kmat, KELP); kelp.frustumCulled = false; kelp.count = 0; scene.add(kelp);
  let kelpKey = '';
  function placeKelp(cx) {
    const C = 4.5, key = Math.floor(cx / C); if (key === kelpKey) return; kelpKey = key; let n = 0;
    for (let i = key - 17; i <= key + 17 && n < KELP; i++) for (let j = -17; j <= -3 && n < KELP; j++) {
      const dens = smooth(-11, -20, j * C) * (0.45 + 0.55 * (Math.sin(i * 0.37) * Math.sin(j * 0.51 + i * 0.13) > -0.2 ? 1 : 0));
      if (hash(i, j, 99) > dens * 0.62) continue;
      const x = (i + hash(i, j, 98)) * C, z = (j + hash(i, j, 97)) * C, y = bedY(x, z), h = Math.min(-y - 1.0, 5.5 + 6.5 * hash(i, j, 96));
      dummy.position.set(x, y - 0.1, z); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1); dummy.updateMatrix(); kelp.setMatrixAt(n, dummy.matrix);
      kinst.set([h, hash(i, j, 95) * 6.283, 0.7 + 0.6 * hash(i, j, 94), -y], n * 4); n++;
    }
    kelp.count = n; kelp.instanceMatrix.needsUpdate = true; kAttr.needsUpdate = true;
  }

  // ---- per-frame ----
  const v2 = new THREE.Vector2();
  W.ready = ready;
  W.lowQuality = () => { renderer.setPixelRatio(1); rays.geometry.setDrawRange(0, 12 * 6); snow.geometry.setDrawRange(0, 1300); };
  W.update = (dt, focusX, light, trueHaze) => {
    W.t += dt; U.uTime.value = W.t; W.setLight(light);
    const cy = camera.position.y, under = cy < waveY(camera.position.x, camera.position.z, W.t); W.under = under; U.uUnder.value = under ? 1 : 0;
    const K = P.waterK, depth = Math.max(0, -cy);
    U.uKd.value.set(K * 2.2, K * 0.72, K * 0.9); U.uFogC.value = P.waterC * (trueHaze ? 1 : 0.35);
    U.uInScat.value = under ? Math.exp(-K * 0.72 * depth) : 1;
    const ex = W.amb / W.unit * (under ? 1.6 * Math.exp(0.72 * K * 0.72 * depth) : 0.40);
    W.ex = W.ex ? W.ex + (ex - W.ex) * Math.min(1, Math.max(dt, 0.016) * 5) : ex; renderer.toneMappingExposure = W.ex;
    U.uCausticAmp.value = smooth(0.0, 0.25, U.uSunDir.value.y);
    for (const e of envs) e.m.envMapIntensity = e.base * (e.wet() ? 0.06 : 1);
    sky.visible = !under; back.visible = under; rays.visible = under; snow.visible = under;
    back.position.copy(camera.position); sky.position.copy(camera.position);
    rays.material.uniforms.uTan.value.set(Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect, Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    rays.material.uniforms.uRay.value = smooth(0.0, 0.2, U.uSunDir.value.y);
    renderer.getSize(v2); const px = v2.y * renderer.getPixelRatio() / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    snow.material.uniforms.uPx.value = px; spray.material.uniforms.uPx.value = px;
    const ox = Math.round(focusX / BS) * BS; bed.position.x = ox; bedU.uOrigin.value.set(ox, 0); sandMap.offset.set(ox / 5, 0); sandNor.offset.set(ox / 5, 0);
    placeRocks(focusX); placeKelp(focusX); island.position.set(focusX + 120, 0, -235);
    for (let i = 0; i < NP; i++) { if (pinf[i * 2] < 0) continue; const o = i * 3, bub = pinf[i * 2 + 1] > 0.5; pinf[i * 2] -= dt;
      if (bub) { pvel[o + 1] = Math.min(pvel[o + 1] + 0.8 * dt, 0.9); pvel[o] *= 0.97; pvel[o + 2] *= 0.97; } else pvel[o + 1] -= 9.81 * dt;
      ppos[o] += pvel[o] * dt; ppos[o + 1] += pvel[o + 1] * dt; ppos[o + 2] += pvel[o + 2] * dt;
      if (bub ? ppos[o + 1] > -0.03 : ppos[o + 1] < 0) pinf[i * 2] = -1; }
    sprayGeo.attributes.position.needsUpdate = true; sprayGeo.attributes.aInf.needsUpdate = true;
  };
  return W;
}

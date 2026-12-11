// The sculpted shark and seal: loading, skin, and how the swimming model bends them.
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import meta from '../assets/models.js';
import { loadGLB } from './loadglb.js';

export const X0 = 0.42;                 // centre of mass from the nose, in body lengths
export const NSPINE = 49;

const NOISE = `
float h31(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
float vnoise(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0 - 2.0*f);
  return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p){ return 0.5*vnoise(p) + 0.25*vnoise(p*2.03 + 7.1) + 0.125*vnoise(p*4.01 + 3.3) + 0.0625*vnoise(p*8.05 + 1.7); }`;

const pick = g => { let m; g.scene.traverse(o => { if (o.isMesh) m = o; }); return m; };

export async function loadCreatures(world) {
  const loader = new GLTFLoader();
  const [sg, lg] = await Promise.all([loadGLB(loader, 'shark'), loadGLB(loader, 'seal')]);

  // ---------------- shark ----------------
  const su = { uSpine: { value: Array.from({ length: NSPINE }, (_, i) => new THREE.Vector3(X0 - i / (NSPINE - 1), 0, 0)) }, uGape: { value: 0 }, uHinge: { value: new THREE.Vector2(...meta.shark.hinge) } };
  const smat = new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0, envMapIntensity: 0.55, transparent: false });
  smat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, su);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 color; uniform vec3 uSpine[${NSPINE}]; uniform float uGape; uniform vec2 uHinge;
      varying vec3 vRest; varying vec3 vRestN; varying vec4 vAttr;`)
      .replace('#include <beginnormal_vertex>', `float ss_ = clamp(${X0.toFixed(2)} - position.x, 0.0, 1.0) * ${(NSPINE - 1).toFixed(1)}; int i0_ = int(floor(ss_)); int i1_ = min(i0_ + 1, ${NSPINE - 1});
        vec3 sp_ = mix(uSpine[i0_], uSpine[i1_], ss_ - float(i0_)); float cps_ = cos(sp_.z), sps_ = sin(sp_.z);
        vec3 objectNormal = vec3(normal.x * cps_ + normal.z * sps_, normal.y, -normal.x * sps_ + normal.z * cps_);
        vRest = position; vRestN = normal; vAttr = color;`)
      .replace('#include <begin_vertex>', `vec3 transformed = position;
        { float ja = -uGape * color.r; vec2 pj = transformed.xy - uHinge; float cj = cos(ja), sj = sin(ja);
          transformed.xy = uHinge + vec2(cj * pj.x - sj * pj.y, sj * pj.x + cj * pj.y);
          float lat = transformed.z; transformed.x = sp_.x + (transformed.x - position.x) + lat * sps_; transformed.z = sp_.y + lat * cps_; }`);
    world.inject(sh);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest; varying vec3 vRestN; varying vec4 vAttr;' + NOISE)
      .replace('#include <color_fragment>', `#include <color_fragment>
      float skinRough = 0.5;
      { float s = ${X0.toFixed(2)} - vRest.x, y = vRest.y, az = abs(vRest.z);
        // where the dark back meets the white belly: low on the head, lowest behind the pectorals, rising to the keel
        float yb = mix(-0.004, -0.008, smoothstep(0.0, 0.066, s)); yb = mix(yb, -0.013, smoothstep(0.066, 0.12, s)); yb = mix(yb, -0.024, smoothstep(0.12, 0.20, s));
        yb = mix(yb, -0.034, smoothstep(0.20, 0.36, s)); yb = mix(yb, -0.026, smoothstep(0.42, 0.56, s)); yb = mix(yb, -0.010, smoothstep(0.56, 0.72, s)); yb = mix(yb, -0.002, smoothstep(0.72, 0.82, s));
        yb += 0.0075 * (fbm(vec3(s * 46.0, 3.0, 0.0)) - 0.47) + 0.0035 * (fbm(vec3(s * 170.0, 9.0, az * 40.0)) - 0.47);
        float white = smoothstep(yb + 0.0022, yb - 0.0022, y);
        float pect = smoothstep(0.100, 0.118, az) * step(-0.14, y);                       // out on the pectoral fins
        float under = smoothstep(0.10, -0.25, normalize(vRestN).y);
        white = mix(white, under * (1.0 - smoothstep(0.185, 0.215, az)), pect);            // white beneath, black tips
        white *= 1.0 - smoothstep(0.805, 0.86, s);                                         // the tail is dark on both lobes
        float mott = fbm(vRest * 26.0), fine = vnoise(vRest * 420.0);
        vec3 dark = vec3(0.066, 0.076, 0.086) * (0.66 + 0.74 * mott) * (0.92 + 0.16 * fine);
        dark = mix(dark, vec3(0.105, 0.092, 0.074), 0.35 * smoothstep(0.45, 0.8, fbm(vRest * 9.0 + 4.0)));      // bronze patches
        vec3 pale = vec3(0.70, 0.71, 0.69) * (0.88 + 0.18 * mott);
        // old scratches on the head and flank
        float sc = smoothstep(0.972, 0.995, sin(dot(vRest.xy, vec2(150.0, 430.0)) + 1.6 * vnoise(vRest * 7.0))) * smoothstep(0.60, 0.78, vnoise(vRest * 17.0 + 2.0)) * smoothstep(0.5, 0.1, s);
        dark = mix(dark, vec3(0.22, 0.23, 0.24), 0.45 * sc);
        vec3 skin = mix(dark, pale, white);
        // sensory pores on the snout
        skin *= 1.0 - 0.55 * smoothstep(0.78, 0.86, vnoise(vRest * 520.0)) * smoothstep(0.085, 0.03, s);
        float cav = smoothstep(0.15, 0.95, vAttr.b);
        skin *= mix(0.28, 1.0, cav);
        float inMouth = (1.0 - smoothstep(0.35, 0.8, vAttr.b)) * step(0.045, s) * step(s, 0.15) * step(az, 0.056) * step(y, -0.012) * step(-0.07, y);
        skin = mix(skin, vec3(0.26, 0.055, 0.06), inMouth);
        if (vAttr.g > 0.75) { skin = vec3(0.006, 0.007, 0.010); skinRough = 0.06; }
        else if (vAttr.g > 0.25) { skin = vec3(0.86, 0.83, 0.74); skinRough = 0.22; }
        else skinRough = mix(0.50, 0.26, step(0.0, vWPos.y)) + 0.10 * fine;
        diffuseColor.rgb = skin; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = skinRough;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n if (vAttr.g < 0.25) normal = normalize(normal + 0.07 * (vec3(vnoise(vRest * 340.0), vnoise(vRest * 340.0 + 7.3), vnoise(vRest * 340.0 + 13.1)) - 0.5) + 0.05 * (vec3(vnoise(vRest * 60.0), vnoise(vRest * 60.0 + 5.1), vnoise(vRest * 60.0 + 9.7)) - 0.5));');
  };
  smat.customProgramCacheKey = () => 'shark';
  const shark = pick(sg); shark.geometry.deleteAttribute('uv'); shark.material = smat; shark.frustumCulled = false;

  // ---------------- seal ----------------
  const lu = { uFlap: { value: 0 }, uWet: { value: 1 } };
  const lmat = new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0, envMapIntensity: 0.7 });
  lmat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, lu);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 color; uniform float uFlap; varying vec3 vRest; varying vec3 vRestN; varying vec4 vAttr;')
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(normal); vRest = position; vRestN = normal; vAttr = color;')
      .replace('#include <begin_vertex>', `vec3 transformed = position;
        { float s = ${X0.toFixed(2)} - position.x, az = abs(position.z), w = smoothstep(0.075, 0.14, az) * step(0.24, s) * step(s, 0.62);
          float a = uFlap * w * sign(position.z); vec2 q = vec2(az - 0.07, position.y + 0.035); float c = cos(a), sn = sin(abs(a)) * sign(uFlap);
          transformed.y = mix(position.y, -0.035 + q.y * c + q.x * sn, w); transformed.z = mix(position.z, sign(position.z) * (0.07 + q.x * c - q.y * sn), w);
          transformed.y += 0.012 * sin(s * 9.0 - uFlap * 2.0) * smoothstep(0.5, 0.95, s); }`);
    world.inject(sh);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest; varying vec3 vRestN; varying vec4 vAttr;' + NOISE)
      .replace('#include <color_fragment>', `#include <color_fragment>
      float skinRough = 0.3;
      { float n = fbm(vRest * 60.0), belly = smoothstep(0.2, -0.6, normalize(vRestN).y);
        vec3 fur = mix(vec3(0.040, 0.034, 0.030), vec3(0.085, 0.068, 0.050), 0.55 * belly) * (0.75 + 0.5 * n);
        fur *= mix(0.3, 1.0, smoothstep(0.15, 0.95, vAttr.b));
        skinRough = 0.22 + 0.25 * n;
        if (vAttr.g > 0.75) { fur = vec3(0.004); skinRough = 0.05; }
        diffuseColor.rgb = fur; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = skinRough;');
  };
  lmat.customProgramCacheKey = () => 'seal';
  const seal = pick(lg); seal.geometry.deleteAttribute('uv'); seal.material = lmat; seal.frustumCulled = false;
  return { shark, seal, su, lu, meta };
}

// Centreline for the shader: body wave from the swimming model, then a stiff tail fin at the foil's own angle.
export function setSpine(su, hN, yaw, tailAngle) {
  const a = su.uSpine.value, SJ = 0.88, B0 = 0.80, ds = 1 / (NSPINE - 1);
  const xj = X0 - SJ, cj = hN(SJ);
  for (let i = 0; i < NSPINE; i++) {
    const s = i * ds;
    if (s <= SJ) { let t = Math.min(1, Math.max(0, (s - B0) / (SJ - B0))); t = t * t * (3 - 2 * t); a[i].set(X0 - s, hN(s), yaw(s) * (1 - t) + tailAngle * t); }
    else a[i].set(xj - Math.cos(tailAngle) * (s - SJ), cj + Math.sin(tailAngle) * (s - SJ), tailAngle);
  }
}

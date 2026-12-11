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

const RIG = `
uniform vec4 uJawL, uJawU, uHead, uHyo, uHyd; uniform vec3 uAng; uniform float uTailK;
vec2 aff(vec4 b, vec2 p){ return vec2(b.x*p.x - b.y*p.y + b.z, b.y*p.x + b.x*p.y + b.w); }
vec2 turn(vec2 v, float a){ float c = cos(a), s = sin(a); return vec2(c*v.x - s*v.y, s*v.x + c*v.y); }`;
const SPINE = `float ss_ = clamp(${X0.toFixed(2)} - position.x, 0.0, 1.0) * ${(NSPINE - 1).toFixed(1)}; int i0_ = int(floor(ss_)); int i1_ = min(i0_ + 1, ${NSPINE - 1});
        vec3 sp_ = mix(uSpine[i0_], uSpine[i1_], ss_ - float(i0_)); float cps_ = cos(sp_.z), sps_ = sin(sp_.z);`;
const pick = g => { let m; g.scene.traverse(o => { if (o.isMesh) m = o; }); return m; };

export async function loadCreatures(world) {
  const loader = new GLTFLoader();
  const [sg, lg, kg] = await Promise.all([loadGLB(loader, 'shark'), loadGLB(loader, 'seal'), loadGLB(loader, 'skeleton')]);

  // ---------------- shark ----------------
  const v4 = () => ({ value: new THREE.Vector4(1, 0, 0, 0) });
  const su = { uSpine: { value: Array.from({ length: NSPINE }, (_, i) => new THREE.Vector3(X0 - i / (NSPINE - 1), 0, 0)) },
    uJawL: v4(), uJawU: v4(), uHead: v4(), uHyo: v4(), uHyd: v4(), uAng: { value: new THREE.Vector3() }, uTailK: { value: 1 }, uXray: { value: 0 } };
  const smat = new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0, envMapIntensity: 0.55, transparent: false });
  smat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, su);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 color; uniform vec3 uSpine[${NSPINE}];${RIG}
      varying vec3 vRest; varying vec3 vRestN; varying vec4 vAttr;`)
      .replace('#include <beginnormal_vertex>', `${SPINE}
        float wH_ = 1.0 - smoothstep(0.125, 0.21, ${X0.toFixed(2)} - position.x), isEye_ = step(0.75, color.g);
        float wL_ = color.r * (1.0 - isEye_), wU_ = color.a * (1.0 - isEye_);
        vec3 n0_ = normal; n0_.xy = turn(n0_.xy, wL_ * uAng.x + wU_ * uAng.y + wH_ * uAng.z);
        vec3 objectNormal = vec3(n0_.x * cps_ + n0_.z * sps_, n0_.y, -n0_.x * sps_ + n0_.z * cps_);
        vRest = position; vRestN = normal; vAttr = color;`)
      .replace('#include <begin_vertex>', `vec3 transformed = position;
        { vec2 p = position.xy, q = p + wL_ * (aff(uJawL, p) - p) + wU_ * (aff(uJawU, p) - p);
          q = mix(q, aff(uHead, q), wH_); q.y *= mix(1.0, uTailK, smoothstep(0.80, 0.86, ${X0.toFixed(2)} - position.x));
          float lat = position.z; transformed.x = sp_.x + (q.x - position.x) + lat * sps_; transformed.y = q.y; transformed.z = sp_.y + lat * cps_; }`);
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
        // nostrils: dark slits under the snout
        { vec2 nq = vec2((s - 0.0345) / 0.0030, (az - 0.0200) / 0.0062); nq = vec2(nq.x + 0.5 * nq.y, nq.y); skin *= 1.0 - 0.9 * smoothstep(1.0, 0.55, length(nq)) * step(vRestN.y, 0.0); }
        float cav = smoothstep(0.15, 0.95, vAttr.b);
        skin *= mix(0.28, 1.0, cav);
        float lining = smoothstep(0.06, 0.20, vAttr.g) * (1.0 - step(0.75, vAttr.g)) * (1.0 - smoothstep(0.40, 0.78, vAttr.b));
        skin = mix(skin, mix(vec3(0.20, 0.045, 0.05), vec3(0.62, 0.40, 0.38), smoothstep(0.25, 0.9, vAttr.b)), lining);
        if (vAttr.g > 0.75) { skin = vec3(0.006, 0.007, 0.010); skinRough = 0.06; }
        else skinRough = mix(0.50, 0.26, step(0.0, vWPos.y)) + 0.10 * fine - 0.2 * lining;
        diffuseColor.rgb = skin; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = skinRough;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n if (vAttr.g < 0.25) normal = normalize(normal + 0.07 * (vec3(vnoise(vRest * 340.0), vnoise(vRest * 340.0 + 7.3), vnoise(vRest * 340.0 + 13.1)) - 0.5) + 0.05 * (vec3(vnoise(vRest * 60.0), vnoise(vRest * 60.0 + 5.1), vnoise(vRest * 60.0 + 9.7)) - 0.5));');
  };
  smat.customProgramCacheKey = () => 'shark';
  const shark = pick(sg); shark.geometry.deleteAttribute('uv'); shark.material = smat; shark.frustumCulled = false;

  // ---------------- skeleton: braincase, jaws, hyoid arch, teeth, vertebral column ----------------
  const kmat = new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0, envMapIntensity: 0.3 });
  kmat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, su);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 color; uniform vec3 uSpine[${NSPINE}];${RIG}
      varying vec4 vAttr; varying vec3 vRest;`)
      .replace('#include <beginnormal_vertex>', `${SPINE}
        int id_ = int(color.r * 5.0 + 0.5); float a_ = id_ == 1 ? uAng.y : id_ == 2 ? uAng.x : 0.0; if (id_ < 5) a_ += uAng.z;
        vec3 n0_ = normal; n0_.xy = turn(n0_.xy, a_);
        vec3 objectNormal = vec3(n0_.x * cps_ + n0_.z * sps_, n0_.y, -n0_.x * sps_ + n0_.z * cps_);
        vAttr = color; vRest = position;`)
      .replace('#include <begin_vertex>', `vec3 transformed = position;
        { vec2 p = position.xy, q = id_ == 1 ? aff(uJawU, p) : id_ == 2 ? aff(uJawL, p) : id_ == 3 ? aff(uHyo, p) : id_ == 4 ? aff(uHyd, p) : p;
          if (id_ < 5) q = aff(uHead, q);
          float lat = position.z; transformed.x = sp_.x + (q.x - position.x) + lat * sps_; transformed.y = q.y; transformed.z = sp_.y + lat * cps_; }`);
    world.inject(sh);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vAttr; varying vec3 vRest; uniform float uXray, uUnit;' + NOISE)
      .replace('#include <color_fragment>', `#include <color_fragment>
      float boneRough = 0.6;
      { float tooth = step(0.5, vAttr.g), n = fbm(vRest * 180.0);
        vec3 cart = vec3(0.66, 0.63, 0.52) * (0.80 + 0.35 * n) * mix(0.45, 1.0, smoothstep(0.2, 0.95, vAttr.b));
        diffuseColor.rgb = mix(cart, vec3(0.90, 0.88, 0.80), tooth); boneRough = mix(0.62, 0.18, tooth); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = boneRough;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * 0.55 * uXray * uUnit;');
    sh.uniforms.uUnit = world.U.uUnit;
  };
  kmat.customProgramCacheKey = () => 'skeleton';
  const skeleton = pick(kg); skeleton.geometry.deleteAttribute('uv'); skeleton.material = kmat; skeleton.frustumCulled = false;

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
  return { shark, seal, skeleton, su, lu, meta };
}

// Centreline for the shader. The column has a fixed length: the swimming model supplies the bend at each
// station, and positions are built by stepping along the column from the centre of mass, so nothing stretches.
// Past the peduncle the tail fin is stiff and sits at the foil's own angle.
const psi = new Float64Array(NSPINE);
export function setSpine(su, hN, yaw, tailAngle) {
  const a = su.uSpine.value, SJ = 0.88, B0 = 0.80, ds = 1 / (NSPINE - 1), i0 = Math.round(X0 / ds);
  for (let i = 0; i < NSPINE; i++) { const s = i * ds; let t = Math.min(1, Math.max(0, (s - B0) / (SJ - B0))); t = t * t * (3 - 2 * t); psi[i] = yaw(Math.min(s, SJ)) * (1 - t) + tailAngle * t; }
  a[i0].set(X0 - i0 * ds, hN(i0 * ds), psi[i0]);
  for (let i = i0 + 1; i < NSPINE; i++) { const m = 0.5 * (psi[i] + psi[i - 1]); a[i].set(a[i - 1].x - Math.cos(m) * ds, a[i - 1].y + Math.sin(m) * ds, psi[i]); }
  for (let i = i0 - 1; i >= 0; i--) { const m = 0.5 * (psi[i] + psi[i + 1]); a[i].set(a[i + 1].x + Math.cos(m) * ds, a[i + 1].y - Math.sin(m) * ds, psi[i]); }
}

import * as THREE from 'three';

// Pantulan bidang datar untuk permukaan yang rata: jalan dan laut.
// Cara kerjanya: kamera cermin diletakkan di bawah bidang, scene dirender dari sana ke sebuah
// texture, lalu texture itu ditempel ke material jalan dan laut lewat koordinat layar.

const CLIP_BIAS = 0.003;

// uniform yang dipakai bersama oleh semua material yang memantulkan
export const reflectionUniforms = {
  tReflect: { value: null },
  textureMatrix: { value: new THREE.Matrix4() },
  uReflOn: { value: 0 },
};

// Menambah pantulan ke MeshStandardMaterial. strength: makin besar makin kelihatan (laut > aspal).
// Permukaan yang kasar memantulkan lebih lemah, jadi rough dikurangi dari pantulan.
export function addPlanarReflection(material, strength) {
  material.userData.planarReflection = true;
  material.userData.reflStrength = strength;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.tReflect = reflectionUniforms.tReflect;
    shader.uniforms.textureMatrix = reflectionUniforms.textureMatrix;
    shader.uniforms.uReflOn = reflectionUniforms.uReflOn;
    // uniform disimpan supaya kekuatan pantulan bisa diubah nanti (jalan basah saat hujan)
    material.userData.reflU = { value: material.userData.reflStrength };
    shader.uniforms.uReflStrength = material.userData.reflU;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform mat4 textureMatrix;\nvarying vec4 vReflCoord;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n  vReflCoord = textureMatrix * (modelMatrix * vec4(transformed, 1.0));');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D tReflect;\nuniform float uReflOn;\nuniform float uReflStrength;\nvarying vec4 vReflCoord;')
      .replace('#include <opaque_fragment>', `
  if (uReflOn > 0.5) {
    vec3 reflCol = texture2D(tReflect, vReflCoord.xy / vReflCoord.w).rgb;
    float ndv = clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0);
    float fres = 0.04 + 0.96 * pow(1.0 - ndv, 5.0);
    float amt = clamp(fres * uReflStrength * (1.0 - 0.8 * roughnessFactor), 0.0, 1.0);
    outgoingLight = mix(outgoingLight, reflCol, amt);
  }
  #include <opaque_fragment>`);
  };
  return material;
}

// ubah kekuatan pantulan material yang sudah dibuat (misal jalan jadi lebih mengkilap saat hujan)
export function setReflStrength(material, v) {
  material.userData.reflStrength = v;
  if (material.userData.reflU) material.userData.reflU.value = v;
}

export class PlanarReflection {
  constructor(renderer, scene, { planeY = 0.02, scale = 0.5 } = {}) {
    this.renderer = renderer;
    this.scene = scene;
    this.planeY = planeY; // tinggi jalan dan laut
    this.scale = scale;   // resolusi pantulan dibanding layar (0.5 = setengah)
    this.enabled = false;
    this.surfaces = [];   // mesh jalan dan laut: disembunyikan saat render cermin
    this.rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
    reflectionUniforms.tReflect.value = this.rt.texture;
    this.mirror = new THREE.PerspectiveCamera();
    this._p = new THREE.Vector3();
    this._q = new THREE.Quaternion();
    this._fwd = new THREE.Vector3();
    this._up = new THREE.Vector3();
    this._target = new THREE.Vector3();
    this._plane = new THREE.Plane();
    this._clip = new THREE.Vector4();
  }

  setSize(cssW, cssH) {
    const pr = this.renderer.getPixelRatio();
    this.rt.setSize(Math.max(1, Math.round(cssW * pr * this.scale)), Math.max(1, Math.round(cssH * pr * this.scale)));
  }

  setEnabled(on) {
    this.enabled = on;
  }

  setSurfaces(list) {
    this.surfaces = list;
  }

  // dipanggil sekali per frame, sebelum scene utama digambar
  render(camera) {
    const h = this.planeY;
    const on = this.enabled && this.surfaces.length > 0 && camera.position.y > h;
    reflectionUniforms.uReflOn.value = on ? 1 : 0;
    if (!on) return;

    // kamera cermin: posisi, arah pandang, dan arah atas dipantulkan terhadap bidang y = h
    const m = this.mirror;
    camera.getWorldPosition(this._p);
    camera.getWorldQuaternion(this._q);
    this._fwd.set(0, 0, -1).applyQuaternion(this._q);
    this._up.set(0, 1, 0).applyQuaternion(this._q);
    m.position.set(this._p.x, 2 * h - this._p.y, this._p.z);
    this._fwd.y = -this._fwd.y;
    this._up.y = -this._up.y;
    m.up.copy(this._up);
    this._target.copy(m.position).add(this._fwd);
    m.lookAt(this._target);
    m.near = camera.near;
    m.far = camera.far;
    m.projectionMatrix.copy(camera.projectionMatrix);
    m.updateMatrixWorld();

    // matriks untuk mengubah posisi dunia jadi koordinat texture pantulan (dipakai di shader)
    const tm = reflectionUniforms.textureMatrix.value;
    tm.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    tm.multiply(m.projectionMatrix);
    tm.multiply(m.matrixWorldInverse);

    // bidang potong miring: yang ada di bawah permukaan tidak ikut terpantul (lihat Lengyel, oblique clip)
    this._plane.setFromNormalAndCoplanarPoint(this._fwd.set(0, 1, 0), this._target.set(0, h, 0));
    this._plane.applyMatrix4(m.matrixWorldInverse);
    this._clip.set(this._plane.normal.x, this._plane.normal.y, this._plane.normal.z, this._plane.constant);
    const pm = m.projectionMatrix.elements;
    const qx = (Math.sign(this._clip.x) + pm[8]) / pm[0];
    const qy = (Math.sign(this._clip.y) + pm[9]) / pm[5];
    const qw = (1.0 + pm[10]) / pm[14];
    const dot = this._clip.x * qx + this._clip.y * qy - 1.0 * this._clip.z + this._clip.w * qw;
    this._clip.multiplyScalar(2.0 / dot);
    pm[2] = this._clip.x;
    pm[6] = this._clip.y;
    pm[10] = this._clip.z + 1.0 - CLIP_BIAS;
    pm[14] = this._clip.w;

    // jalan dan laut sendiri tidak ikut digambar (texture yang sedang ditulis tidak boleh dibaca)
    const hidden = [];
    for (const s of this.surfaces) {
      if (s.visible) {
        hidden.push(s);
        s.visible = false;
      }
    }
    const r = this.renderer;
    const prev = r.getRenderTarget();
    r.setRenderTarget(this.rt);
    r.render(this.scene, m);
    r.setRenderTarget(prev);
    for (const s of hidden) s.visible = true;
  }
}

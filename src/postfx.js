import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { PlanarReflection } from './reflection.js';

// Pipa gambar. Urutannya: bayangan > pantulan jalan > render scene > ambient occlusion > bloom > tone mapping ACES.
// Semua efek selalu dibuat, lalu dinyala-matikan lewat apply() tanpa membangun ulang apa pun.
// Angka di bawah bisa diubah untuk mengatur seberapa kuat efeknya.
const BLOOM = { strength: 0.3, radius: 0.3, threshold: 1.2 }; // hanya bagian yang sangat terang yang bersinar
const AO = { radius: 0.5, distanceExponent: 1, thickness: 1, scale: 1, blend: 0.9 };

// msaa: anti-alias untuk target render (0 di HP supaya ringan)
export function createPipeline(renderer, scene, camera, { msaa = 4 } = {}) {
  // bayangan dihitung sekali per frame di render(), bukan di setiap pass yang memakai scene
  renderer.shadowMap.autoUpdate = false;

  const pr = renderer.getPixelRatio();
  const { x: w, y: h } = renderer.getSize(new THREE.Vector2());
  const target = new THREE.WebGLRenderTarget(w * pr, h * pr, { type: THREE.HalfFloatType, samples: msaa });
  const composer = new EffectComposer(renderer, target);
  composer.setSize(w, h);

  const reflection = new PlanarReflection(renderer, scene);
  reflection.setSize(w, h);

  composer.addPass(new RenderPass(scene, camera));

  const gtao = new GTAOPass(scene, camera, w * pr, h * pr);
  gtao.output = GTAOPass.OUTPUT.Default;
  gtao.blendIntensity = AO.blend;
  gtao.updateGtaoMaterial({
    radius: AO.radius,
    distanceExponent: AO.distanceExponent,
    thickness: AO.thickness,
    scale: AO.scale,
  });
  composer.addPass(gtao);

  const bloom = new UnrealBloomPass(new THREE.Vector2(w, h), BLOOM.strength, BLOOM.radius, BLOOM.threshold);
  composer.addPass(bloom);

  // tone mapping dan ruang warna sRGB dikerjakan di sini, mengikuti renderer.toneMapping
  composer.addPass(new OutputPass());

  return {
    // s: { ao, bloom, reflection } dari graphics.js
    apply(s) {
      gtao.enabled = s.ao;
      bloom.enabled = s.bloom;
      reflection.setEnabled(s.reflection);
    },
    setSurfaces(list) {
      reflection.setSurfaces(list);
    },
    render() {
      renderer.shadowMap.needsUpdate = true; // satu kali hitung bayangan per frame
      reflection.render(camera);
      composer.render();
    },
    setSize(cssW, cssH) {
      composer.setSize(cssW, cssH);
      reflection.setSize(cssW, cssH);
    },
  };
}

import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

// Pipa pasca-proses. Urutannya: render scene > ambient occlusion > bloom > tone mapping ACES.
// Angka di bawah bisa diubah untuk mengatur seberapa kuat efeknya.
const BLOOM = { strength: 0.3, radius: 0.3, threshold: 1.2 }; // hanya bagian yang sangat terang yang bersinar
const AO = { radius: 0.5, distanceExponent: 1, thickness: 1, scale: 1, blend: 0.9 };

// ao: ambient occlusion (kontak bayangan di sudut tembok dan bawah mobil). Dimatikan di HP supaya ringan.
// msaa: anti-alias untuk target render. Renderer tidak lagi menghaluskan tepi kalau lewat composer.
export function createPipeline(renderer, scene, camera, { ao = true, msaa = 4 } = {}) {
  const pr = renderer.getPixelRatio();
  const { x: w, y: h } = renderer.getSize(new THREE.Vector2());
  const target = new THREE.WebGLRenderTarget(w * pr, h * pr, { type: THREE.HalfFloatType, samples: msaa });
  const composer = new EffectComposer(renderer, target);
  composer.setSize(w, h);

  composer.addPass(new RenderPass(scene, camera));
  if (ao) {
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
  }
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(w, h), BLOOM.strength, BLOOM.radius, BLOOM.threshold));
  // tone mapping dan ruang warna sRGB dikerjakan di sini, mengikuti renderer.toneMapping
  composer.addPass(new OutputPass());

  return {
    render: () => composer.render(),
    setSize: (cssW, cssH) => composer.setSize(cssW, cssH),
  };
}

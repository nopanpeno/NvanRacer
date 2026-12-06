import * as THREE from 'three';
import { Car } from './car.js';
import { readInput } from './input.js';

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87b8e8);
scene.fog = new THREE.Fog(0x87b8e8, 60, 220);

const camera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.1, 400);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
document.body.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xffffff, 0x445544, 1.3));
const sun = new THREE.DirectionalLight(0xffffff, 1.2);
sun.position.set(30, 50, 20);
scene.add(sun);

// tanah + garis kotak biar terasa bergerak
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(1000, 1000),
  new THREE.MeshStandardMaterial({ color: 0x3b6b3b })
);
ground.rotation.x = -Math.PI / 2;
scene.add(ground);

const grid = new THREE.GridHelper(1000, 200, 0x2a4f2a, 0x2a4f2a);
grid.position.y = 0.01;
scene.add(grid);

// tiang acak sebagai penanda
const pillarGeo = new THREE.BoxGeometry(1, 4, 1);
const pillarMat = new THREE.MeshStandardMaterial({ color: 0xf1c40f });
for (let i = 0; i < 60; i++) {
  const p = new THREE.Mesh(pillarGeo, pillarMat);
  p.position.set((Math.random() - 0.5) * 300, 2, (Math.random() - 0.5) * 300);
  if (p.position.length() < 10) continue; // jangan tepat di titik start
  scene.add(p);
}

const car = new Car();
scene.add(car.mesh);

// kamera ikut dari belakang, halus
const camOffset = new THREE.Vector3(0, 4, 9);
const camTarget = new THREE.Vector3();
const camPos = new THREE.Vector3();
camera.position.copy(car.mesh.position).add(camOffset);

function updateCamera(dt) {
  camPos.copy(camOffset).applyAxisAngle(new THREE.Vector3(0, 1, 0), car.heading).add(car.mesh.position);
  const k = 1 - Math.exp(-5 * dt); // gerak halus, tidak tergantung FPS
  camera.position.lerp(camPos, k);
  camTarget.copy(car.mesh.position);
  camTarget.y += 1;
  camera.lookAt(camTarget);
}

// tampilan kecepatan
const hud = document.createElement('div');
hud.style.cssText =
  'position:fixed;left:16px;bottom:16px;color:#fff;font:700 28px system-ui,sans-serif;text-shadow:0 2px 4px #000a';
document.body.appendChild(hud);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05); // batasi biar tidak loncat saat tab lambat
  car.update(dt, readInput());
  updateCamera(dt);
  hud.textContent = `${Math.round(Math.abs(car.speed) * 3.6)} km/j`;
  renderer.render(scene, camera);
});

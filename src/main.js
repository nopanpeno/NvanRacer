import * as THREE from 'three';
import { Car } from './car.js';
import { Track } from './track.js';
import { LapTimer } from './lap.js';
import { Hud } from './hud.js';
import { Bot } from './bot.js';
import { Progress, placeOf, separate } from './race.js';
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

const track = new Track();
scene.add(track.group);

// grid start: 4 slot, 2 baris. Pemain di baris belakang, kiri.
const GRID = [
  { back: 6, lat: -3 },
  { back: 6, lat: 3 },
  { back: 14, lat: -3 },
  { back: 14, lat: 3 },
];

function placeOnGrid(car, slot) {
  const pose = track.gridPose(slot.back, slot.lat);
  car.mesh.position.copy(pose.position);
  car.heading = pose.heading;
  car.mesh.rotation.y = pose.heading;
}

const car = new Car();
placeOnGrid(car, GRID[2]);
scene.add(car.mesh);

const bots = [
  new Bot(track, { color: 0x2a9d8f, maxSpeed: 37, lane: -2 }),
  new Bot(track, { color: 0xf4a261, maxSpeed: 33, lane: 2 }),
  new Bot(track, { color: 0x8e6bd6, maxSpeed: 29, lane: 0 }),
];
[GRID[0], GRID[1], GRID[3]].forEach((slot, i) => {
  placeOnGrid(bots[i].car, slot);
  scene.add(bots[i].car.mesh);
});

const racers = [car, ...bots.map((b) => b.car)];
const progress = racers.map(
  (r) => new Progress(track.count, track.nearest(r.mesh.position.x, r.mesh.position.z))
);

// kamera ikut dari belakang, halus
const camOffset = new THREE.Vector3(0, 4, 9);
const camTarget = new THREE.Vector3();
const camPos = new THREE.Vector3();
camera.position.copy(camOffset).applyAxisAngle(new THREE.Vector3(0, 1, 0), car.heading).add(car.mesh.position);

function updateCamera(dt) {
  camPos.copy(camOffset).applyAxisAngle(new THREE.Vector3(0, 1, 0), car.heading).add(car.mesh.position);
  const k = 1 - Math.exp(-5 * dt); // gerak halus, tidak tergantung FPS
  camera.position.lerp(camPos, k);
  camTarget.copy(car.mesh.position);
  camTarget.y += 1;
  camera.lookAt(camTarget);
}

const hud = new Hud();
const timer = new LapTimer(track.count);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05); // batasi biar tidak loncat saat tab lambat
  car.update(dt, readInput());
  track.constrain(car, dt);
  // bot mulai jalan saat pemain mulai jalan (hitung mundur ada di step 7)
  if (timer.started) for (const bot of bots) bot.update(dt);
  separate(racers);
  updateCamera(dt);
  const idx = track.nearest(car.mesh.position.x, car.mesh.position.z);
  timer.update(dt, idx, Math.abs(car.speed) > 0.5);
  racers.forEach((r, i) =>
    progress[i].update(track.nearest(r.mesh.position.x, r.mesh.position.z))
  );
  hud.update(
    Math.round(Math.abs(car.speed) * 3.6),
    timer,
    performance.now(),
    placeOf(progress, 0),
    racers.length
  );
  renderer.render(scene, camera);
});

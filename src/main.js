import * as THREE from 'three';
import { Car } from './car.js';
import { Track } from './track.js';
import { LapTimer, loadBest } from './lap.js';
import { Hud } from './hud.js';
import { Bot } from './bot.js';
import { Progress, Race, placeOf, separate } from './race.js';
import { readInput } from './input.js';
import { Sound } from './audio.js';
import { Ui, loadLaps, loadModel } from './ui.js';
import { TouchControls } from './touch.js';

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

let selectedModel = loadModel();
const car = new Car({ model: selectedModel });
placeOnGrid(car, GRID[2]);
scene.add(car.mesh);

const bots = [
  new Bot(track, { color: 0x2a9d8f, maxSpeed: 37, lane: -2 }),
  new Bot(track, { color: 0xf4a261, maxSpeed: 33, lane: 2, model: 'formula' }),
  new Bot(track, { color: 0x8e6bd6, maxSpeed: 29, lane: 0 }),
];
[GRID[0], GRID[1], GRID[3]].forEach((slot, i) => {
  placeOnGrid(bots[i].car, slot);
  scene.add(bots[i].car.mesh);
});

const racers = [car, ...bots.map((b) => b.car)];

// ---- status permainan: menu -> countdown -> racing -> finished ----
let state = 'menu';
let countdown = 0;
let shownCount = 0;
let goUntil = 0;
let totalLaps = loadLaps();
let timer, progress, race, raceLaps, bestAtStart;

function resetRace() {
  [car, ...bots.map((b) => b.car)].forEach((c, i) => {
    placeOnGrid(c, [GRID[2], GRID[0], GRID[1], GRID[3]][i]);
    c.speed = 0;
  });
  timer = new LapTimer(track.count, selectedModel);
  progress = racers.map((r) => new Progress(track.count, track.nearest(r.mesh.position.x, r.mesh.position.z)));
  race = new Race(track.count, racers.length, totalLaps);
  raceLaps = [];
  bestAtStart = loadBest(selectedModel);
}

const sound = new Sound();
const hud = new Hud();
hud.setVisible(false);
const touch = new TouchControls();

function startRace(laps) {
  totalLaps = laps;
  sound.unlock();
  camera.clearViewOffset();
  resetRace();
  ui.hideMenu();
  ui.hideResult();
  hud.setVisible(true);
  touch.setVisible(true);
  state = 'countdown';
  countdown = 3;
  shownCount = 0;
}

function toMenu() {
  ui.hideResult();
  ui.setCountdown(null);
  hud.setVisible(false);
  touch.setVisible(false);
  resetRace();
  state = 'menu';
  ui.showMenu(loadBest(selectedModel));
}

function finishRace(now) {
  state = 'finished';
  touch.setVisible(false);
  const raceBest = raceLaps.length ? Math.min(...raceLaps) : null;
  ui.showResult({
    place: race.finalPlace(0),
    total: racers.length,
    raceTime: race.finishTime[0],
    bestRaceLap: raceBest,
    best: loadBest(selectedModel),
    newRecord: raceBest != null && (bestAtStart == null || raceBest < bestAtStart),
  });
  sound.fanfare();
}

function toggleSound() {
  ui.setMuted(sound.toggleMute());
}

const ui = new Ui({
  laps: totalLaps,
  model: selectedModel,
  muted: sound.muted,
  touch: touch.enabled,
  onStart: startRace,
  onRetry: () => startRace(totalLaps),
  onMenu: toMenu,
  onModelChange: (id) => {
    selectedModel = id;
    car.setModel(id);
    resetRace();
    ui.setBest(loadBest(id));
  },
  onToggleSound: toggleSound,
});
window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyM' && !e.repeat) toggleSound();
});

resetRace();
ui.showMenu(loadBest(selectedModel));

// ---- kamera ----
const camOffset = new THREE.Vector3(0, 4, 9);
const camTarget = new THREE.Vector3();
const camPos = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

function updateCamera(dt) {
  camPos.copy(camOffset).applyAxisAngle(UP, car.heading).add(car.mesh.position);
  const k = 1 - Math.exp(-5 * dt); // gerak halus, tidak tergantung FPS
  camera.position.lerp(camPos, k);
  camTarget.copy(car.mesh.position);
  camTarget.y += 1;
  camera.lookAt(camTarget);
}

// di menu: kamera muter pelan mengelilingi mobil pemain
function menuCamera(seconds) {
  const a = seconds * 0.35;
  const c = car.mesh.position;
  camera.position.set(c.x + Math.cos(a) * 7.5, 2.6, c.z + Math.sin(a) * 7.5);
  camera.lookAt(c.x, 0.7, c.z);

  // layar lebar: panel menu di kiri, geser gambar supaya mobil di ruang kosong sebelah kanan
  const w = window.innerWidth;
  const h = window.innerHeight;
  if (w >= 700) {
    const free = (0.06 * w + Math.min(0.92 * w, 420) + w) / 2;
    camera.setViewOffset(w, h, -(free - w / 2), 0, w, h);
  } else {
    camera.clearViewOffset();
  }
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05); // batasi biar tidak loncat saat tab lambat
  const now = performance.now();

  if (state === 'menu') {
    menuCamera(now / 1000);
    sound.setEngine(0, false);
    renderer.render(scene, camera);
    return;
  }

  if (state === 'countdown') {
    countdown -= dt;
    const n = Math.ceil(countdown);
    if (n > 0 && n !== shownCount) {
      shownCount = n;
      ui.setCountdown(String(n));
      sound.beep(440);
    }
    if (countdown <= 0) {
      state = 'racing';
      ui.setCountdown('GO!');
      sound.beep(880, 0.4);
      goUntil = now + 800;
    }
  }
  if (goUntil && now > goUntil) {
    ui.setCountdown(null);
    goUntil = 0;
  }

  // pemain hanya bisa gas saat balapan. Setelah finis: rem sendiri.
  const input = state === 'racing' ? readInput() : { throttle: 0, steer: 0, brake: state === 'finished' };
  car.update(dt, input);
  track.constrain(car, dt);
  if (state === 'racing' || state === 'finished') for (const bot of bots) bot.update(dt);
  separate(racers);

  if (state === 'racing') {
    const idx = track.nearest(car.mesh.position.x, car.mesh.position.z);
    if (timer.update(dt, idx, Math.abs(car.speed) > 0.5) === 'lap') {
      raceLaps.push(timer.lastLap);
      sound.beep(660, 0.12);
    }
    racers.forEach((r, i) => progress[i].update(track.nearest(r.mesh.position.x, r.mesh.position.z)));
    race.update(dt, progress);
    if (race.hasFinished(0)) finishRace(now);
  }

  sound.setEngine(Math.min(Math.abs(car.speed) / car.maxSpeed, 1), state === 'racing' || state === 'countdown');
  updateCamera(dt);
  hud.update(
    Math.round(Math.abs(car.speed) * 3.6),
    timer,
    now,
    placeOf(progress, 0),
    racers.length,
    race.lapOf(progress[0]),
    totalLaps
  );
  renderer.render(scene, camera);
});

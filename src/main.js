import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Car } from './car.js';
import { Track } from './track.js';
import { MAPS } from './maps.js';
import { buildScenery } from './scenery.js';
import { disposeTree, gfx } from './util.js';
import { LapTimer, loadBest } from './lap.js';
import { Hud } from './hud.js';
import { Bot } from './bot.js';
import { Progress, Race, placeOf, separate } from './race.js';
import { readInput, clearInput, takeItem } from './input.js';
import { Items } from './items.js';
import { Sound } from './audio.js';
import { Ui, loadLaps, loadModel, loadMap, loadMode, loadDuel } from './ui.js';
import { DUEL_LEVELS } from './modes.js';
import { KEJ_LAPS, KEJ_MAPS, kejMapId, kejView, loadKejuaraan, newKejuaraan, pointsFor, recordRound, saveKejuaraan } from './kejuaraan.js';
import { GhostRecorder, RaceRecorder, RECORD_STEP, ghostPose, loadGhost } from './ghost.js';
import { Effects } from './effects.js';
import { TouchControls } from './touch.js';
import { createPipeline } from './postfx.js';
import { loadGraphics } from './graphics.js';
import { Rain } from './rain.js';
import { loadWeather, rainSky, setRoadWet } from './weather.js';
import { compensateToneMapping } from './tone.js';
import { loadProgres, saveProgres, playerStats, isOwned, buyUpgrade, unlock, resetProgres, payout } from './progres.js';

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87b8e8);
scene.fog = new THREE.Fog(0x87b8e8, 60, 220);

const CAM_FOV = 65;
const BOOST_FOV = 72; // layar sedikit melebar saat dorongan (item)
const camera = new THREE.PerspectiveCamera(CAM_FOV, window.innerWidth / window.innerHeight, 0.1, 500);

const isTouch = navigator.maxTouchPoints > 0; // HP: pixel dan bayangan lebih kecil supaya ringan
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
// layar sentuh cukup 1.5 kali. Di atas itu hampir tidak terlihat, tapi beban tiap pass pasca-proses naik
renderer.setPixelRatio(Math.min(window.devicePixelRatio, isTouch ? 1.5 : 2));
// tampilan lebih realistis: tone mapping film, bayangan matahari, dan pantulan lingkungan
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.5;
gfx.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); // garis jalan tetap tajam dari sudut rendah
document.body.appendChild(renderer.domElement);
// semua gambar lewat pipa pasca-proses: bayangan, pantulan jalan, AO, bloom, dan tone mapping.
// Pengaturan dari menu (tersimpan di browser). Di HP bawaannya Sedang, anti-alias dimatikan.
const graphics = loadGraphics(isTouch);
const pipeline = createPipeline(renderer, scene, camera, { msaa: isTouch ? 0 : 4 });
pipeline.apply(graphics);
// asap knalpot, debu Gurun, dan bekas ban. Di layar sentuh jumlahnya dikurangi (lihat effects.js)
const fx = new Effects(scene, { touch: isTouch });
fx.setParticles(graphics.partikel);
// hujan: partikel tetes dan jalan basah. Grafis Rendah memakai tetes lebih sedikit.
const rain = new Rain(scene);
rain.setDensity(graphics.partikel ? 1 : 0.35);
let weather = loadWeather(); // cerah atau hujan, dipilih di menu

const hemi = new THREE.HemisphereLight(0xffffff, 0x445544, 1.3);
const sun = new THREE.DirectionalLight(0xffffff, 1.2);
const SHADOW_EXT = 60;  // kotak bayangan: 60 unit ke tiap arah dari mobil pemain
const sunDir = new THREE.Vector3(-1, 1, -1).normalize();
sun.castShadow = true;
sun.shadow.mapSize.set(isTouch ? 1024 : 2048, isTouch ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -SHADOW_EXT, right: SHADOW_EXT, top: SHADOW_EXT, bottom: -SHADOW_EXT, near: 1, far: 400 });
sun.shadow.camera.updateProjectionMatrix();
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.03;
scene.add(hemi, sun, sun.target);

// bayangan matahari ikut mobil pemain
function followSun(p) {
  sun.target.position.copy(p);
  sun.position.copy(p).addScaledVector(sunDir, 150);
}

// ---- map: bentuk trek dan suasana. Ganti map = buang yang lama, bangun yang baru ----
const bots = []; // diisi di bawah
let selectedMap = loadMap();
let prefMap = selectedMap; // map pilihan pemain di menu. Di Kejuaraan map ikut ronde, pilihan ini tetap
let track = null;
let world = null;
let skyGroup = null;
let skyBase = null; // warna langit dari map (sudah dikoreksi tone mapping), sebelum cuaca
let skyTheme = null;

function loadWorld(id) {
  if (world) {
    scene.remove(world);
    disposeTree(world);
  }
  if (skyGroup) {
    scene.remove(skyGroup);
    disposeTree(skyGroup);
    skyGroup = null;
  }
  const def = MAPS[id];
  const th = def.theme;
  track = new Track(def);
  items.setTrack(track); // kotak item diletakkan ulang sesuai trek baru
  const scenery = buildScenery(def, track);
  world = new THREE.Group();
  world.add(track.group, scenery.group);
  scene.add(world);
  // permukaan datar yang ikut memantulkan (jalan dan laut) dicari sekali per map
  const surfaces = [];
  world.traverse((o) => {
    if (o.isMesh && o.material?.userData?.planarReflection) surfaces.push(o);
  });
  pipeline.setSurfaces(surfaces);
  skyGroup = scenery.sky;
  if (skyGroup) scene.add(skyGroup);

  // langit dan kabut ikut kena tone mapping di pipa pasca-proses, jadi warnanya dibalik dulu
  // supaya tampilannya tetap sama seperti warna yang dirancang di maps.js
  const skyRaw = new THREE.Color(th.sky);
  skyBase = compensateToneMapping([skyRaw.r, skyRaw.g, skyRaw.b]);
  skyTheme = th;
  paintSky();
  hemi.color.set(th.hemiSky);
  hemi.groundColor.set(th.hemiGround);
  hemi.intensity = th.hemiIntensity * 0.75; // isi lebih tipis, supaya bayangan matahari terlihat
  sun.color.set(th.sunColor);
  sun.intensity = th.sunIntensity * 1.35;
  sun.position.set(...th.sunPos);
  sunDir.set(...th.sunPos).normalize();
  world.traverse((o) => {
    if (!o.isMesh) return;
    o.receiveShadow = true;
    o.castShadow = !!o.isInstancedMesh; // pohon, tembok, gedung ikut melempar bayangan
  });

  for (const bot of bots) bot.track = track;
  fx.setMap(id);
  paintWorld(); // jalan basah sesuai cuaca yang dipilih, juga untuk map baru
}

// langit dan kabut sesuai cuaca. Hujan: lebih kelabu, gelap, dan kabut lebih dekat.
function paintSky() {
  const wet = weather === 'hujan';
  const sky = wet ? rainSky(skyBase) : skyBase;
  scene.background.setRGB(sky[0], sky[1], sky[2], THREE.LinearSRGBColorSpace);
  scene.fog.color.setRGB(sky[0], sky[1], sky[2], THREE.LinearSRGBColorSpace);
  scene.fog.near = wet ? skyTheme.fogNear * 0.7 : skyTheme.fogNear;
  scene.fog.far = wet ? skyTheme.fogFar * 0.7 : skyTheme.fogFar;
  // kubah langit ikut diredupkan (warnanya dari titik-titik langit, jadi dikali warna abu-abu)
  skyGroup?.traverse((o) => {
    if (o.material?.vertexColors) o.material.color.setRGB(...(wet ? [0.74, 0.77, 0.82] : [1, 1, 1]));
  });
}

// jalan: basah atau kering. Dipanggil saat map baru dan saat cuaca berganti.
function paintWorld() {
  const wet = weather === 'hujan';
  world?.traverse((o) => {
    if (o.isMesh && o.material?.userData?.road) setRoadWet(o.material, wet);
  });
  paintSky();
}

// cuaca berganti (dari menu): partikel hujan, jalan, langit, dan laju mobil pemain serta bot
function applyWeather(id) {
  weather = id;
  const wet = id === 'hujan';
  rain.setOn(wet);
  car.wet = wet;
  for (const b of bots) b.car.wet = wet;
  paintWorld();
}
// kotak, oli, dan rudal. Dibuat sebelum loadWorld karena loadWorld meletakkan kotak di trek
const items = new Items(scene);
loadWorld(selectedMap);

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

// progres pemain: koin, upgrade, dan model yang sudah dibuka
let progres = loadProgres();
let selectedModel = loadModel();
if (!isOwned(progres, selectedModel)) selectedModel = 'sport';
const car = new Car({ model: selectedModel, gasRamp: 2.2 }); // gas naik pelan, tidak langsung penuh
car.configure(selectedModel, playerStats(progres, selectedModel));
placeOnGrid(car, GRID[2]);
scene.add(car.mesh);

bots.push(
  new Bot(track, { color: 0x2a9d8f, maxSpeed: 44, lane: -2 }),
  new Bot(track, { color: 0xf4a261, maxSpeed: 41, lane: 2, model: 'formula' }),
  new Bot(track, { color: 0x8e6bd6, maxSpeed: 38, lane: 0 })
);
[GRID[0], GRID[1], GRID[3]].forEach((slot, i) => {
  placeOnGrid(bots[i].car, slot);
  scene.add(bots[i].car.mesh);
});
applyWeather(weather); // mobil pemain dan bot ikut cuaca yang tersimpan

// ---- mode: Balapan (3 bot), Time Trial (sendirian + ghost), Duel (1 bot, tingkat dipilih), Kejuaraan (4 ronde) ----
let mode = loadMode();
let duel = loadDuel();
let kej = loadKejuaraan(); // progres Kejuaraan (disimpan di browser)
let activeBots = bots;
let racers = [car, ...bots.map((b) => b.car)];

// slot grid tiap mode, urut: pemain lalu bot yang ikut
const SLOT_BALAPAN = [GRID[2], GRID[0], GRID[1], GRID[3]];
const SLOTS = {
  balapan: SLOT_BALAPAN,
  kejuaraan: SLOT_BALAPAN,
  duel: [GRID[2], GRID[3]],
  timetrial: [GRID[2]],
};

function applyMode() {
  activeBots = mode === 'balapan' || mode === 'kejuaraan' ? bots : mode === 'duel' ? [bots[0]] : [];
  racers = [car, ...activeBots.map((b) => b.car)];
  for (const b of bots) {
    b.car.mesh.visible = activeBots.includes(b);
    b.resetSpeed();
  }
  if (mode === 'duel') bots[0].setSpeed(DUEL_LEVELS[duel].speed);
}
applyMode();

// ---- ghost (Time Trial) ----
let ghost = null;       // { car, model }: mobil transparan
let ghostData = null;   // jalur lap tercepat yang dimainkan ulang
let ghostRec = null;
let newGhost = false;   // ghost baru tersimpan di balapan ini
let raceRec = null;     // rekam posisi pemain selama balapan, untuk tonton ulang
let lastResult = null;  // isi layar hasil, dipakai lagi saat kembali dari tonton ulang

// getaran kamera dan tabrakan (dipakai di loop)
let shake = 0;                        // kekuatan getaran sekarang (unit dunia)
const shakeOff = new THREE.Vector3(); // getaran yang sudah ditambahkan ke posisi kamera
let wallTouch = false;                // sedang menempel tembok (getaran hanya saat mulai menempel)
let carTouch = new Set();             // indeks mobil lain yang sedang bersentuhan dengan pemain

// tonton ulang lap terakhir: rekaman, posisi putar, dan panjangnya
let replayFrames = null;
let replayT = 0;
let replayLen = 0;

function restoreBotVisibility() {
  for (const b of bots) b.car.mesh.visible = activeBots.includes(b);
}

function makeGhostCar(model) {
  const g = new Car({ color: 0x9ad7ff, model });
  g.body.traverse((o) => {
    o.castShadow = false; // ghost tidak melempar bayangan
    if (!o.material) return;
    o.material = o.material.clone();
    o.material.transparent = true;
    o.material.opacity = 0.4;
    o.material.depthWrite = false;
  });
  g.mesh.visible = false;
  scene.add(g.mesh);
  return g;
}

function showGhostCar(data) {
  if (!ghost || ghost.model !== selectedModel) {
    if (ghost) {
      scene.remove(ghost.car.mesh);
      disposeTree(ghost.car.body);
    }
    ghost = { car: makeGhostCar(selectedModel), model: selectedModel };
  }
  ghostData = data;
}

function setupGhost() {
  newGhost = false;
  ghostData = null;
  if (ghost) ghost.car.mesh.visible = false;
  ghostRec = null;
  if (mode !== 'timetrial') return;
  const data = loadGhost(selectedMap, selectedModel);
  ghostRec = new GhostRecorder(selectedMap, selectedModel, data ? data.time : null);
  if (data) showGhostCar(data);
}

// ---- status permainan: menu -> countdown -> racing -> finished ----
let state = 'menu';
let countdown = 0;
let shownCount = 0;
let goUntil = 0;
let totalLaps = loadLaps();
let timer, progress, race, raceLaps, bestAtStart;

function resetRace() {
  racers.forEach((c, i) => {
    placeOnGrid(c, SLOTS[mode][i]);
    c.speed = 0;
  });
  timer = new LapTimer(track.count, selectedMap, selectedModel);
  progress = racers.map((r) => new Progress(track.count, track.nearest(r.mesh.position.x, r.mesh.position.z)));
  race = new Race(track.count, racers.length, totalLaps);
  raceLaps = [];
  bestAtStart = loadBest(selectedMap, selectedModel);
  raceRec = new RaceRecorder();
  fx.reset();
  restoreBotVisibility();
  items.reset(racers, mode !== 'timetrial'); // Time Trial tanpa item
  wallTouch = false;
  carTouch = new Set();
  setupGhost();
}

const sound = new Sound();
const hud = new Hud();
hud.setTrack(track);
hud.setVisible(false);
const touch = new TouchControls();

// jeda: simpan keadaan sebelumnya (hitung mundur atau balapan) lalu lanjutkan dari situ
let pausedFrom = null;

function pauseGame() {
  if (state !== 'racing' && state !== 'countdown') return;
  pausedFrom = state;
  state = 'paused';
  clearInput();
  touch.release();
  sound.suspend();
  ui.setPauseButton(false);
  ui.showPause();
}

function resumeGame() {
  if (state !== 'paused') return;
  state = pausedFrom;
  ui.hidePause();
  ui.setPauseButton(true);
  sound.resume();
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
}

function startRace(laps) {
  totalLaps = laps;
  sound.unlock();
  camera.clearViewOffset();
  clearShake();
  resetRace();
  ui.hideMenu();
  ui.hideResult();
  ui.hideKejStandings();
  ui.hideReplay();
  ui.hidePause();
  ui.setPauseButton(true);
  hud.setVisible(true);
  touch.setVisible(true);
  state = 'countdown';
  countdown = 3;
  shownCount = 0;
}

function toMenu() {
  ui.hideResult();
  ui.hideReplay();
  ui.hidePause();
  ui.hideKejStandings();
  ui.setPauseButton(false);
  sound.resume();
  ui.setCountdown(null);
  hud.setVisible(false);
  touch.setVisible(false);
  showMap(mapForMode());
  resetRace();
  state = 'menu';
  ui.setKej(kejView(kej));
  ui.showMenu(loadBest(selectedMap, selectedModel));
}

function finishRace(now) {
  state = 'finished';
  // balapan selesai: oli dan rudal berhenti, efek item di mobil dihapus, layar kembali normal
  items.stop();
  car.clearEffects();
  if (camera.fov !== CAM_FOV) {
    camera.fov = CAM_FOV;
    camera.updateProjectionMatrix();
  }
  ui.setPauseButton(false);
  touch.setVisible(false);
  if (mode === 'kejuaraan') {
    finishKejRound();
    return;
  }
  const raceBest = raceLaps.length ? Math.min(...raceLaps) : null;
  // koin dari posisi finis. Time Trial tidak memberi koin
  const koin = mode === 'timetrial' ? 0 : payout(race.finalPlace(0), totalLaps);
  progres.koin += koin;
  saveProgres(progres);
  ui.setProgres(progres);
  lastResult = {
    mode,
    ghostTime: ghostData ? ghostData.time : null,
    newGhost,
    place: race.finalPlace(0),
    total: racers.length,
    raceTime: race.finishTime[0],
    bestRaceLap: raceBest,
    best: loadBest(selectedMap, selectedModel),
    newRecord: raceBest != null && (bestAtStart == null || raceBest < bestAtStart),
    koin,
    koinTotal: progres.koin,
  };
  ui.showResult(lastResult);
  sound.fanfare();
}

// ---- Kejuaraan: 4 ronde berurutan. Map ikut ronde, pilihan map di menu (prefMap) tidak diubah ----
// map yang dipakai: di Kejuaraan ikut ronde, di mode lain ikut pilihan pemain
function mapForMode() {
  return mode === 'kejuaraan' ? kejMapId(kej) : prefMap;
}

// ganti trek ke map lain (pilihan pemain tidak ikut berubah)
function showMap(id) {
  if (id === selectedMap) return;
  selectedMap = id;
  loadWorld(id);
  hud.setTrack(track);
}

function startKejRound() {
  showMap(kejMapId(kej));
  startRace(KEJ_LAPS);
}

function startKejuaraan() {
  if (kej.round >= KEJ_MAPS.length) {
    kej = newKejuaraan();
    saveKejuaraan(kej);
  }
  startKejRound();
}

function resetKejuaraan() {
  kej = newKejuaraan();
  saveKejuaraan(kej);
  ui.setKej(kejView(kej));
}

// ronde selesai: urutan finis dicatat sekali lalu disimpan, jadi ronde ini tidak dihitung ulang
function finishKejRound() {
  const order = race.finalOrder(progress);
  const place = order.indexOf(0) + 1;
  // koin kejuaraan: dihitung per ronde, sama seperti balapan biasa
  progres.koin += payout(place, KEJ_LAPS);
  saveProgres(progres);
  ui.setProgres(progres);
  kej = recordRound(kej, order);
  saveKejuaraan(kej);
  const view = kejView(kej);
  state = 'standings';
  hud.setVisible(false);
  ui.setKej(view);
  if (view.done) {
    const champ = view.champion;
    ui.showKejStandings({
      title: 'Kejuaraan selesai',
      text: `${champ.id === 0 ? 'Kamu juara' : `${champ.name} juara`} kejuaraan dengan ${champ.points} poin.`,
      standings: view.standings,
      next: null,
    });
  } else {
    ui.showKejStandings({
      title: `Ronde ${kej.round} dari ${KEJ_MAPS.length} selesai`,
      text: `Kamu finis posisi ${place} di ${MAPS[selectedMap].label}, dapat ${pointsFor(place)} poin.`,
      standings: view.standings,
      next: MAPS[view.mapId].label,
    });
  }
  sound.fanfare();
}

// tonton ulang: mobil pemain memutar rekaman lap terakhir, kamera di belakangnya
function replayPose(t) {
  const [x, z, h] = ghostPose({ frames: replayFrames }, t);
  car.mesh.position.set(x, 0, z);
  car.heading = h;
  car.mesh.rotation.y = h;
}

function startReplay() {
  if (state !== 'finished') return;
  const rec = raceRec.lastLap();
  if (rec.frames.length < 2) return;
  replayFrames = rec.frames;
  replayLen = rec.frames.length * RECORD_STEP;
  replayT = 0;
  state = 'replay';
  clearShake();
  fx.clearPuffs();
  hud.setVisible(false);
  ui.hideResult();
  ui.showReplay();
  // hanya mobil pemain yang diputar: bot dan ghost disembunyikan
  for (const b of bots) b.car.mesh.visible = false;
  if (ghost) ghost.car.mesh.visible = false;
  replayPose(0);
}

function exitReplay() {
  if (state !== 'replay') return;
  state = 'finished';
  ui.hideReplay();
  restoreBotVisibility();
  ui.showResult(lastResult);
}

function toggleSound() {
  ui.setMuted(sound.toggleMute());
}

const ui = new Ui({
  laps: totalLaps,
  model: selectedModel,
  map: prefMap,
  mode,
  duel,
  kej: kejView(kej),
  muted: sound.muted,
  touch: touch.enabled,
  graphics,
  weather,
  onWeatherChange: (id) => applyWeather(id),
  onGraphicsChange: (s) => {
    pipeline.apply(s);
    fx.setParticles(s.partikel);
    rain.setDensity(s.partikel ? 1 : 0.35);
  },
  onStart: (laps) => (mode === 'kejuaraan' ? startKejuaraan() : startRace(laps)),
  onRetry: () => (mode === 'kejuaraan' ? startKejRound() : startRace(totalLaps)),
  onMenu: toMenu,
  onKejNext: startKejRound,
  onKejNew: startKejuaraan,
  onKejReset: resetKejuaraan,
  progres,
  onGarageBuy: (model, key) => {
    if (!buyUpgrade(progres, model, key)) return;
    saveProgres(progres);
    if (model === selectedModel) car.configure(model, playerStats(progres, model));
    ui.setProgres(progres);
  },
  onGarageUnlock: (model) => {
    if (!unlock(progres, model)) return;
    saveProgres(progres);
    ui.setProgres(progres);
  },
  onGarageReset: () => {
    progres = resetProgres();
    saveProgres(progres);
    if (!isOwned(progres, selectedModel)) {
      selectedModel = 'sport';
      ui.setModelSelected(selectedModel);
    }
    car.configure(selectedModel, playerStats(progres, selectedModel));
    resetRace();
    ui.setBest(loadBest(selectedMap, selectedModel));
    ui.setProgres(progres);
  },
  onReplay: startReplay,
  onReplayExit: exitReplay,
  onPause: pauseGame,
  onResume: resumeGame,
  onModelChange: (id) => {
    if (!isOwned(progres, id)) {
      // model terkunci: kembali ke model yang dipakai, lalu buka garasi untuk membelinya
      ui.setModelSelected(selectedModel);
      ui.showGarage(id);
      return;
    }
    selectedModel = id;
    car.configure(id, playerStats(progres, id));
    resetRace();
    ui.setBest(loadBest(selectedMap, id));
  },
  onMapChange: (id) => {
    selectedMap = id;
    prefMap = id;
    loadWorld(id);
    hud.setTrack(track);
    resetRace();
    ui.setBest(loadBest(id, selectedModel));
  },
  onModeChange: (id) => {
    mode = id;
    applyMode();
    showMap(mapForMode());
    resetRace();
    ui.setBest(loadBest(selectedMap, selectedModel));
  },
  onDuelChange: (id) => {
    duel = id;
    applyMode();
    resetRace();
  },
  onToggleSound: toggleSound,
});
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (e.code === 'KeyM') toggleSound();
  if (state === 'replay') {
    if (e.code === 'Escape') exitReplay(); // Esc saat tonton ulang kembali ke layar hasil
    return;
  }
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (state === 'paused') resumeGame();
    else pauseGame();
  }
});
// tab disembunyikan atau pindah aplikasi: jeda otomatis
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pauseGame();
});

showMap(mapForMode()); // kalau mode terakhir Kejuaraan, menu memakai map ronde berikutnya
resetRace();
ui.showMenu(loadBest(selectedMap, selectedModel));

// ---- kamera ----
const camOffset = new THREE.Vector3(0, 4, 9);
const camTarget = new THREE.Vector3();
const camPos = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

// getaran kamera: tabrakan memberi getaran sebentar yang cepat hilang
function addShake(amount) {
  shake = Math.min(0.5, Math.max(shake, amount));
}

function clearShake() {
  camera.position.sub(shakeOff);
  shakeOff.set(0, 0, 0);
  shake = 0;
}

// suara dan getaran item. Yang terdengar hanya yang mengenai atau dilakukan pemain
function onItemEvent(ev) {
  if (ev.type === 'hit' || ev.type === 'slip') {
    if (ev.who !== 0) return;
    if (ev.type === 'hit') {
      addShake(0.3);
      sound.beep(120, 0.35, 'sawtooth');
    } else {
      addShake(0.15);
      sound.beep(140, 0.25);
    }
    return;
  }
  if (ev.who !== 0) return;
  if (ev.type === 'pick') sound.beep(520, 0.1);
  else if (ev.type === 'boost') sound.beep(700, 0.25);
  else if (ev.type === 'oil') sound.beep(200, 0.15);
  else if (ev.type === 'rocket') sound.beep(330, 0.3);
}

function updateCamera(dt) {
  followSun(car.mesh.position);
  // dorongan: layar melebar sedikit, lalu kembali normal
  const fovWant = state === 'racing' && car.boostT > 0 ? BOOST_FOV : CAM_FOV;
  if (Math.abs(camera.fov - fovWant) > 0.05) {
    camera.fov += (fovWant - camera.fov) * (1 - Math.exp(-6 * dt));
    camera.updateProjectionMatrix();
  }
  camPos.copy(camOffset).applyAxisAngle(UP, car.heading).add(car.mesh.position);
  camera.position.sub(shakeOff); // buang getaran frame sebelumnya, lalu gerak halus seperti biasa
  const k = 1 - Math.exp(-5 * dt); // gerak halus, tidak tergantung FPS
  camera.position.lerp(camPos, k);
  shake *= Math.exp(-12 * dt); // hilang dalam sekitar 0.3 detik
  shakeOff.set((Math.random() * 2 - 1) * shake, (Math.random() * 2 - 1) * shake, 0);
  camera.position.add(shakeOff);
  camTarget.copy(car.mesh.position);
  camTarget.y += 1;
  camera.lookAt(camTarget);
}

// di menu: kamera muter pelan mengelilingi mobil pemain
function menuCamera(seconds) {
  const a = seconds * 0.35;
  const c = car.mesh.position;
  shakeOff.set(0, 0, 0); // posisi kamera ditulis ulang di sini, jadi getaran lama dibuang
  shake = 0;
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
  pipeline.setSize(window.innerWidth, window.innerHeight);
});

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05); // batasi biar tidak loncat saat tab lambat
  const now = performance.now();
  const useItem = takeItem(); // tekan E atau ITEM, dibuang kalau tidak sedang balapan
  if (skyGroup) skyGroup.position.copy(camera.position);

  if (state === 'menu') {
    menuCamera(now / 1000);
    followSun(car.mesh.position);
    sound.setEngine(0, false);
    pipeline.render();
    return;
  }

  if (state === 'paused') {
    sound.setEngine(0, false);
    pipeline.render();
    return;
  }

  // klasemen antar ronde Kejuaraan: mobil diam, kamera tetap
  if (state === 'standings') {
    sound.setEngine(0, false);
    pipeline.render();
    return;
  }

  // tonton ulang: posisi mobil pemain diambil dari rekaman, tanpa fisika dan tanpa bot
  if (state === 'replay') {
    replayT = Math.min(replayT + dt, replayLen);
    replayPose(replayT);
    sound.setEngine(0, false);
    updateCamera(dt);
    pipeline.render();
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

  // pakai item pemain (hanya saat balapan). Efeknya langsung dipakai frame ini
  if (useItem && state === 'racing') {
    const ev = items.use(0, racers, progress);
    if (ev) onItemEvent(ev);
  }

  // pemain hanya bisa gas saat balapan. Setelah finis: rem sendiri.
  const input = state === 'racing' ? readInput() : { throttle: 0, steer: 0, brake: state === 'finished' };
  car.update(dt, input);
  // getaran saat mulai menempel tembok. Kecepatan dicatat sebelum gesekan tembok memperlambat mobil.
  const spdBeforeWall = Math.abs(car.speed);
  const hitWall = track.constrain(car, dt);
  if (hitWall && !wallTouch) addShake(0.1 + 0.3 * Math.min(1, spdBeforeWall / car.maxSpeed));
  wallTouch = hitWall;
  if (state === 'racing' || state === 'finished') {
    // penyesuaian jarak ringan (±3%): bot yang tertinggal jauh sedikit dipercepat, yang jauh di depan sedikit diperlambat
    if (state === 'racing' && progress) {
      activeBots.forEach((bot, k) => {
        const lead = progress[0].value;
        const gap = (progress[k + 1]?.value ?? lead) - lead; // positif = bot di depan pemain
        bot.rubber = gap < -0.3 * track.count ? 1.03 : gap > 0.3 * track.count ? 0.97 : 1;
      });
    }
    for (const bot of activeBots) bot.update(dt, racers);
  }
  // getaran saat mulai bersentuhan dengan mobil lain (bot)
  const contacts = separate(racers);
  const touchNow = new Set();
  for (const [a, b] of contacts) {
    if (a !== 0 && b !== 0) continue;
    const other = a === 0 ? b : a;
    touchNow.add(other);
    if (!carTouch.has(other)) {
      const s = Math.abs(car.speed) + Math.abs(racers[other].speed);
      if (s > 3) addShake(0.08 + 0.25 * Math.min(1, s / 50));
    }
  }
  carTouch = touchNow;

  let nearIdx = 0; // titik trek terdekat mobil pemain, dipakai debu Gurun
  if (state === 'racing') {
    const idx = track.nearest(car.mesh.position.x, car.mesh.position.z);
    nearIdx = idx;
    const event = timer.update(dt, idx, Math.abs(car.speed) > 0.5);
    if (event === 'lap') {
      raceLaps.push(timer.lastLap);
      sound.beep(660, 0.12);
    }
    raceRec.update(dt, car, timer.lapStart); // penanda awal lap dari timer, lihat ghost.js
    if (ghostRec) {
      const saved = ghostRec.update(timer, event, car);
      if (saved) {
        newGhost = true;
        showGhostCar(saved); // lap baru langsung jadi ghost
      }
      // ghost muncul saat pemain melewati garis start, lalu jalan searah waktu lap pemain
      if (ghost && ghostData) {
        const started = timer.lapStart > 0;
        ghost.car.mesh.visible = started;
        if (started) {
          const [x, z, h] = ghostPose(ghostData, timer.current);
          ghost.car.mesh.position.set(x, 0, z);
          ghost.car.heading = h;
          ghost.car.mesh.rotation.y = h;
        }
      }
    }
    racers.forEach((r, i) => progress[i].update(track.nearest(r.mesh.position.x, r.mesh.position.z)));
    race.update(dt, progress);
    // kotak diambil, oli, rudal, dan bot yang memakai item
    for (const ev of items.update(dt, racers, progress)) onItemEvent(ev);
    if (race.hasFinished(0)) finishRace(now);
  }

  sound.setEngine(Math.min(Math.abs(car.speed) / car.maxSpeed, 1), state === 'racing' || state === 'countdown');
  fx.update(dt, { car, track, racing: state === 'racing', throttle: input.throttle, nearIdx });
  rain.update(dt, car.mesh.position);
  updateCamera(dt);
  hud.update(
    Math.round(Math.abs(car.speed) * 3.6),
    timer,
    now,
    placeOf(progress, 0),
    racers.length,
    race.lapOf(progress[0]),
    totalLaps,
    mode,
    ghostData ? ghostData.time : null,
    mode === 'kejuaraan' ? `RONDE ${kej.round + 1}/${KEJ_MAPS.length}` : null
  );
  hud.setItem({
    id: items.slot[0] ?? null,
    touch: touch.enabled,
    on: items.enabled,
    ready: items.canUse(0, progress),
  });
  hud.updateMap(racers);
  pipeline.render();
});

// offline: aset game disimpan lewat service worker. Hanya di build produksi (lihat public/sw.js)
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {});
}

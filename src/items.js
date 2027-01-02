import * as THREE from 'three';
import { makeCanvas } from './util.js';

// Item di trek: kotak item, oli, dan rudal. Dipakai Balapan, Duel, dan Kejuaraan (Time Trial tidak punya item).
// Efek di mobil (dorongan, melambat, kehilangan cengkeram) ada di car.js.

export const ITEM_NAME = { boost: 'Boost', oil: 'Oli', rocket: 'Rudal' };
const ITEM_IDS = ['boost', 'oil', 'rocket'];

const BOX_R = 2.4;            // jarak mobil ke kotak supaya kotak terambil (unit)
const BOX_Y = 1.1;            // tinggi kotak melayang
const BOX_RESPAWN = 3;        // detik kotak hilang setelah diambil
const MAX_BOXES = 24;         // kapasitas InstancedMesh (8 titik x 3 kotak)
const SPOT_GAP = 230;         // kira-kira satu titik kotak tiap 230 unit trek
const START_GAP = 45;         // tidak ada kotak dalam jarak ini dari garis start (grid)
const LANES = [-0.4, 0, 0.4]; // posisi kotak di lebar jalan, dikali halfWidth
const WALL_CLEAR = 8;         // titik yang harus bebas dari celah tembok di kiri dan kanan kotak

const BOOST_TIME = 2;         // detik dorongan (efek di car.js)
const OIL_LIFE = 12;          // detik genangan tetap ada
const OIL_MAX = 8;            // genangan aktif paling banyak; kalau penuh, yang paling lama dihapus
const OIL_R = 2.2;            // radius genangan (unit)
const OIL_BEHIND = 4;         // genangan dijatuhkan sejauh ini di belakang mobil
const OIL_EDGE = 1.5;         // genangan tidak dijatuhkan lebih dekat dari ini ke tepi jalan

const MISSILE_SPEED = 52;     // unit per detik, sedikit lebih cepat dari mobil supaya bisa menyusul
const MISSILE_TURN = 5;       // rad per detik, kecepatan belok mengejar
const MISSILE_TIME = 3;       // detik terbang. Lewat dari ini rudal hilang
const MISSILE_HIT = 3;        // jarak kena (unit)
const MISSILE_Y = 1.2;        // tinggi rudal dari tanah
const SLOW_TIME = 1.5;        // detik melambat setelah kena rudal (efek di car.js)

const BOT_THINK = 0.5;        // bot menilai pakai item tiap 0.5 detik
const BOT_COOLDOWN = 3;       // bot tidak pakai item lagi selama ini setelah memakai satu

// tekstur kotak: kuning dengan tanda tanya, dibuat sekali
function questionTexture() {
  const c = makeCanvas(128, 128);
  const g = c.getContext('2d');
  g.fillStyle = '#ffc83d';
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = '#7a4a00';
  g.lineWidth = 10;
  g.strokeRect(8, 8, 112, 112);
  g.fillStyle = '#5a3200';
  g.font = '900 90px system-ui, Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('?', 64, 70);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Semua aturan item: kotak di trek, ambil, pakai (pemain dan bot), oli, dan rudal.
// Pemakaian item mengembalikan kejadian { type, who } supaya main.js bisa memberi suara dan getaran.
export class Items {
  constructor(scene) {
    this.track = null;
    this.spacing = 2;       // jarak antar titik trek (unit), diisi di setTrack
    this.enabled = false;   // false di Time Trial
    this.slot = [];         // item yang dipegang tiap pembalap (null = kosong)
    this.thinkT = [];       // hitung mundur keputusan bot
    this.cool = [];         // jeda bot setelah pakai item
    this.boxes = [];        // { x, z, hide }: hide > 0 = kotak sedang hilang
    this.t = 0;             // waktu untuk putaran kotak

    // kotak: satu InstancedMesh untuk semua kotak. Kotak yang hilang diberi skala nol.
    const boxGeo = new THREE.BoxGeometry(1.6, 1.6, 1.6);
    const boxMat = new THREE.MeshStandardMaterial({ map: questionTexture(), emissive: 0x4a3000, roughness: 0.35 });
    this.boxMesh = new THREE.InstancedMesh(boxGeo, boxMat, MAX_BOXES);
    this.boxMesh.count = 0;
    this.boxMesh.frustumCulled = false; // matriks diubah tiap frame, jadi bola pembatas tidak dipakai
    scene.add(this.boxMesh);
    this.m = new THREE.Matrix4();
    this.p = new THREE.Vector3();
    this.q = new THREE.Quaternion();
    this.s = new THREE.Vector3();
    this.up = new THREE.Vector3(0, 1, 0);

    // genangan oli: pool tetap, dipakai ulang
    const oilGeo = new THREE.CircleGeometry(OIL_R, 16);
    oilGeo.rotateX(-Math.PI / 2); // rebah di jalan, menghadap ke atas
    const oilMat = new THREE.MeshStandardMaterial({
      color: 0x0c0e12,
      roughness: 0.1,
      metalness: 0.4,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    this.oils = [];
    for (let k = 0; k < OIL_MAX; k++) {
      const mesh = new THREE.Mesh(oilGeo, oilMat);
      mesh.visible = false;
      scene.add(mesh);
      this.oils.push({ mesh, life: 0, hit: null });
    }

    // rudal: satu pool untuk tiap pembalap (paling banyak 4). Bentuknya menghadap -Z, sama seperti mobil
    const bodyGeo = new THREE.CylinderGeometry(0.3, 0.3, 2.4, 8);
    bodyGeo.rotateX(Math.PI / 2);
    const noseGeo = new THREE.ConeGeometry(0.3, 0.8, 8);
    noseGeo.rotateX(-Math.PI / 2);
    noseGeo.translate(0, 0, -1.6);
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0xdfe3e8, roughness: 0.4 });
    const noseMat = new THREE.MeshStandardMaterial({ color: 0xe63946, emissive: 0x6a0d14, roughness: 0.5 });
    this.missiles = [];
    for (let k = 0; k < 4; k++) {
      const group = new THREE.Group();
      group.add(new THREE.Mesh(bodyGeo, bodyMat), new THREE.Mesh(noseGeo, noseMat));
      group.visible = false;
      scene.add(group);
      this.missiles.push({ group, on: false, target: -1, t: 0, x: 0, z: 0, heading: 0 });
    }
  }

  // ganti trek: kotak diletakkan ulang berdasarkan jarak di sepanjang trek
  setTrack(track) {
    this.track = track;
    this.spacing = track.length / track.count;
    this.boxes = [];
    const spots = Math.min(8, Math.max(3, Math.round(track.length / SPOT_GAP)));
    for (let k = 0; k < spots; k++) {
      const s = ((k + 0.5) / spots) * track.length; // jarak dari garis start
      if (Math.min(s, track.length - s) < START_GAP) continue; // jauh dari grid
      let i = Math.round(s / this.spacing) % track.count;
      let found = false;
      for (let tries = 0; tries < 30 && !found; tries++) {
        if (this.wallClear(i)) found = true;
        else i = (i + 1) % track.count;
      }
      if (!found) continue;
      const p = track.points[i];
      const l = track.lefts[i];
      for (const f of LANES) {
        const off = f * track.halfWidth;
        this.boxes.push({ x: p.x + l.x * off, z: p.z + l.z * off, hide: 0 });
      }
    }
    this.boxMesh.count = this.boxes.length;
    this.drawBoxes();
  }

  // titik di sekitar i tidak ada celah tembok (celah = tempat mobil boleh keluar jalan)
  wallClear(i) {
    const n = this.track.count;
    for (let k = -WALL_CLEAR; k <= WALL_CLEAR; k++) {
      if (this.track.open[(i + k + n) % n] !== 0) return false;
    }
    return true;
  }

  // balapan baru: semua item kosong, oli dan rudal hilang, efek mobil dihapus
  reset(racers, enabled) {
    this.enabled = enabled;
    this.slot = racers.map(() => null);
    this.thinkT = racers.map((_, i) => (i * BOT_THINK) / Math.max(1, racers.length));
    this.cool = racers.map(() => 0);
    for (const car of racers) car.clearEffects();
    for (const b of this.boxes) b.hide = 0;
    this.stop();
    this.boxMesh.visible = enabled;
    this.drawBoxes();
  }

  // hentikan oli dan rudal (saat balapan selesai). Kotak tetap di tempatnya.
  stop() {
    for (const o of this.oils) {
      o.life = 0;
      o.mesh.visible = false;
    }
    for (const m of this.missiles) {
      m.on = false;
      m.group.visible = false;
    }
  }

  // pembalap i punya item yang bisa dipakai sekarang? Rudal butuh mobil tepat di depan
  canUse(i, progress) {
    if (!this.enabled || !this.slot[i]) return false;
    if (this.slot[i] === 'rocket') return this.aheadOf(i, progress) >= 0;
    return true;
  }

  // pakai item pembalap i. Kembalikan kejadian, atau null kalau tidak bisa dipakai
  use(i, racers, progress) {
    if (!this.canUse(i, progress)) return null;
    const item = this.slot[i];
    const car = racers[i];
    if (item === 'boost') car.boost(BOOST_TIME);
    else if (item === 'oil') this.dropOil(car);
    else this.fireMissile(i, this.aheadOf(i, progress), racers);
    this.slot[i] = null;
    return { type: item, who: i };
  }

  // satu frame balapan: kotak, oli, rudal, dan keputusan bot. Kembalikan daftar kejadian.
  update(dt, racers, progress) {
    if (!this.enabled) return [];
    const events = [];
    this.t += dt;
    for (const b of this.boxes) if (b.hide > 0) b.hide -= dt;
    this.pickUp(racers, events);
    this.updateOil(dt, racers, events);
    this.updateMissiles(dt, racers, events);
    this.think(dt, racers, progress, events);
    this.drawBoxes();
    return events;
  }

  // ambil kotak: hanya kalau slot kosong. Satu kotak memberi satu item acak
  pickUp(racers, events) {
    racers.forEach((car, i) => {
      if (this.slot[i]) return;
      const p = car.mesh.position;
      for (const b of this.boxes) {
        if (b.hide > 0) continue;
        if (Math.hypot(p.x - b.x, p.z - b.z) > BOX_R) continue;
        b.hide = BOX_RESPAWN;
        this.slot[i] = ITEM_IDS[Math.floor(Math.random() * ITEM_IDS.length)];
        events.push({ type: 'pick', who: i });
        return;
      }
    });
  }

  // oli: mobil yang masuk genangan kehilangan cengkeram sekali per genangan
  updateOil(dt, racers, events) {
    for (const o of this.oils) {
      if (o.life <= 0) continue;
      o.life -= dt;
      if (o.life <= 0) {
        o.mesh.visible = false;
        continue;
      }
      racers.forEach((car, i) => {
        if (o.hit.has(i)) return;
        const p = car.mesh.position;
        if (Math.hypot(p.x - o.mesh.position.x, p.z - o.mesh.position.z) > OIL_R) return;
        o.hit.add(i);
        // setengah kemungkinan berputar ke kiri, setengah ke kanan (0.5 sampai 1.5 rad)
        const kick = (Math.random() < 0.5 ? -1 : 1) * (0.5 + Math.random());
        car.slip(kick);
        events.push({ type: 'slip', who: i });
      });
    }
  }

  // rudal: mengejar target sampai kena atau habis waktu. Kena = target melambat
  updateMissiles(dt, racers, events) {
    for (const m of this.missiles) {
      if (!m.on) continue;
      m.t -= dt;
      const target = racers[m.target];
      if (!target || m.t <= 0) {
        this.killMissile(m);
        continue;
      }
      const tp = target.mesh.position;
      const dx = tp.x - m.x;
      const dz = tp.z - m.z;
      let diff = Math.atan2(-dx, -dz) - m.heading;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      m.heading += THREE.MathUtils.clamp(diff, -MISSILE_TURN * dt, MISSILE_TURN * dt);
      m.x -= Math.sin(m.heading) * MISSILE_SPEED * dt;
      m.z -= Math.cos(m.heading) * MISSILE_SPEED * dt;
      if (Math.hypot(tp.x - m.x, tp.z - m.z) < MISSILE_HIT) {
        target.slowDown(SLOW_TIME);
        events.push({ type: 'hit', who: m.target });
        this.killMissile(m);
        continue;
      }
      m.group.position.set(m.x, MISSILE_Y, m.z);
      m.group.rotation.y = m.heading;
    }
  }

  killMissile(m) {
    m.on = false;
    m.group.visible = false;
  }

  // bot: pakai item kalau situasinya cocok, dengan kemungkinan supaya tidak terlalu sering
  think(dt, racers, progress, events) {
    racers.forEach((car, i) => {
      if (i === 0) return; // pemain dikendalikan tombol
      this.cool[i] = Math.max(0, this.cool[i] - dt);
      this.thinkT[i] -= dt;
      if (this.thinkT[i] > 0) return;
      this.thinkT[i] = BOT_THINK;
      const item = this.slot[i];
      if (!item || this.cool[i] > 0) return;
      const ahead = this.aheadOf(i, progress);
      const behind = this.behindOf(i, progress);
      const gapAhead = ahead >= 0 ? (progress[ahead].value - progress[i].value) * this.spacing : Infinity;
      const gapBehind = behind >= 0 ? (progress[i].value - progress[behind].value) * this.spacing : Infinity;
      let go = false;
      if (item === 'boost') go = ahead >= 0 && gapAhead > 30 && Math.random() < 0.6; // jauh di belakang
      else if (item === 'rocket') go = ahead >= 0 && gapAhead < 40 && Math.random() < 0.5; // target dekat
      else if (item === 'oil') go = gapBehind < 15 && Math.random() < 0.5; // sedang dikejar
      if (!go) return;
      const ev = this.use(i, racers, progress);
      if (ev) {
        events.push(ev);
        this.cool[i] = BOT_COOLDOWN;
      }
    });
  }

  // pembalap tepat di depan (urutan progres terdekat), -1 kalau tidak ada
  aheadOf(i, progress) {
    let best = -1;
    let bestD = Infinity;
    const v = progress[i].value;
    progress.forEach((p, j) => {
      const d = p.value - v;
      if (j !== i && d > 0 && d < bestD) {
        bestD = d;
        best = j;
      }
    });
    return best;
  }

  // pembalap tepat di belakang, -1 kalau tidak ada
  behindOf(i, progress) {
    let best = -1;
    let bestD = Infinity;
    const v = progress[i].value;
    progress.forEach((p, j) => {
      const d = v - p.value;
      if (j !== i && d > 0 && d < bestD) {
        bestD = d;
        best = j;
      }
    });
    return best;
  }

  // genangan di belakang mobil. Kalau terlalu dekat tepi jalan, ditarik ke dalam jalan
  dropOil(car) {
    const tr = this.track;
    const h = car.heading;
    const pos = car.mesh.position;
    const x = pos.x + Math.sin(h) * OIL_BEHIND;
    const z = pos.z + Math.cos(h) * OIL_BEHIND;
    const i = tr.nearest(x, z);
    const p = tr.points[i];
    const l = tr.lefts[i];
    const lim = tr.halfWidth - OIL_EDGE;
    const off = THREE.MathUtils.clamp((x - p.x) * l.x + (z - p.z) * l.z, -lim, lim);
    let o = this.oils.find((g) => g.life <= 0);
    if (!o) o = this.oils.reduce((a, b) => (b.life < a.life ? b : a)); // penuh: hapus yang paling lama
    o.life = OIL_LIFE;
    o.hit = new Set();
    o.mesh.position.set(p.x + l.x * off, 0.07, p.z + l.z * off);
    o.mesh.visible = true;
  }

  // rudal dari depan mobil, mengejar mobil di depan (index target)
  fireMissile(shooter, target, racers) {
    const m = this.missiles.find((g) => !g.on);
    if (!m) return;
    const car = racers[shooter];
    const h = car.heading;
    const pos = car.mesh.position;
    m.on = true;
    m.target = target;
    m.t = MISSILE_TIME;
    m.x = pos.x - Math.sin(h) * 3;
    m.z = pos.z - Math.cos(h) * 3;
    m.heading = h;
    m.group.position.set(m.x, MISSILE_Y, m.z);
    m.group.rotation.y = h;
    m.group.visible = true;
  }

  // kotak diputar dan melayang. Kotak yang hilang diberi skala nol
  drawBoxes() {
    const { m, p, q, s, up } = this;
    this.boxes.forEach((b, k) => {
      p.set(b.x, BOX_Y + Math.sin(this.t * 2 + k) * 0.15, b.z);
      q.setFromAxisAngle(up, this.t * 1.6 + k);
      s.setScalar(b.hide > 0 ? 0 : 1);
      m.compose(p, q, s);
      this.boxMesh.setMatrixAt(k, m);
    });
    this.boxMesh.instanceMatrix.needsUpdate = true;
  }
}

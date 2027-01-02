// Ghost untuk Time Trial: rekam jalur lap tercepat, lalu putar ulang sebagai mobil transparan.
// Disimpan per map dan per model mobil, di localStorage.
const STEP = 0.05; // detik antar sampel (20 sampel per detik)
const keyFor = (map, model) => `nvanracer.ghost.${map}.${model}`;
const r2 = (v) => Math.round(v * 100) / 100;

export function loadGhost(map, model) {
  try {
    const g = JSON.parse(localStorage.getItem(keyFor(map, model)));
    const ok =
      g && Number.isFinite(g.time) && g.time > 0 && Array.isArray(g.frames) && g.frames.length > 2 &&
      g.frames.every((f) => Array.isArray(f) && f.length === 3 && f.every(Number.isFinite));
    return ok ? g : null;
  } catch {
    return null;
  }
}

function saveGhost(map, model, ghost) {
  try {
    localStorage.setItem(keyFor(map, model), JSON.stringify(ghost));
  } catch {
    // localStorage penuh atau mati. Abaikan.
  }
}

// Titik jalur ghost pada detik ke-t dalam lap: [x, z, arah], diinterpolasi antar sampel.
export function ghostPose(ghost, t) {
  const f = ghost.frames;
  const k = Math.max(0, t) / STEP;
  const i0 = Math.min(Math.floor(k), f.length - 1);
  const i1 = Math.min(i0 + 1, f.length - 1);
  const u = Math.min(k - i0, 1);
  const a = f[i0];
  const b = f[i1];
  let dh = b[2] - a[2];
  dh = Math.atan2(Math.sin(dh), Math.cos(dh)); // lewat jalur terpendek
  return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + dh * u];
}

export const RECORD_STEP = STEP;

// Rekam posisi mobil pemain selama balapan, untuk Tonton ulang lap terakhir.
// Sampel sama seperti ghost (x, z, arah), jadi bisa diputar lagi dengan ghostPose.
// Penanda lap diambil dari timer (awal lap berubah), jadi lap yang tidak sah pun tetap tercatat.
export class RaceRecorder {
  constructor() {
    this.frames = [];
    this.marks = [];     // indeks sampel tiap kali awal lap berubah
    this.t = 0;          // detik balapan yang sudah direkam
    this.lapStart = null;
  }

  update(dt, car, lapStart) {
    if (lapStart !== this.lapStart) {
      this.lapStart = lapStart;
      this.marks.push(this.frames.length);
    }
    this.t += dt;
    while (this.frames.length * STEP <= this.t) {
      this.frames.push([r2(car.mesh.position.x), r2(car.mesh.position.z), r2(car.heading)]);
    }
  }

  // rekaman dari awal lap terakhir sampai finis. Kalau balapan cuma 1 lap, dari awal balapan.
  lastLap() {
    const m = this.marks;
    const from = m.length >= 2 ? m[m.length - 2] : 0;
    return { frames: this.frames.slice(from) };
  }
}

// Dipanggil tiap frame balapan. Merekam lap yang sedang berjalan.
// Kalau satu lap sah selesai lebih cepat dari ghost lama, ghost baru disimpan dan dikembalikan.
export class GhostRecorder {
  constructor(map, model, bestTime) {
    this.map = map;
    this.model = model;
    this.best = bestTime; // waktu ghost yang sudah tersimpan, atau null
    this.frames = [];
    this.lapStart = null;
  }

  update(timer, event, car) {
    if (!timer.started) return null;
    let saved = null;
    if (timer.lapStart !== this.lapStart) {
      // lap baru mulai. Lap sah yang baru selesai dan lebih cepat jadi ghost.
      if (event === 'lap' && this.frames.length > 2 && (this.best == null || timer.lastLap < this.best)) {
        saved = { time: timer.lastLap, frames: this.frames };
        this.best = timer.lastLap;
        saveGhost(this.map, this.model, saved);
      }
      this.frames = [];
      this.lapStart = timer.lapStart;
    }
    const t = timer.current;
    while (this.frames.length * STEP <= t) {
      this.frames.push([r2(car.mesh.position.x), r2(car.mesh.position.z), r2(car.heading)]);
    }
    return saved;
  }
}

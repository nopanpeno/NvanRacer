// Rekor lap disimpan per map dan per model mobil.
// Kunci lama tetap dibaca: 'nvanracer.bestLap' (Sport) dan 'nvanracer.bestLap.<model>' dulu hanya ada satu map (Sirkuit).
const keyFor = (map, model) => `nvanracer.bestLap.${map}.${model}`;
const CHECKPOINTS = 3; // titik periksa: 1/4, 1/2, 3/4 trek

export function formatTime(sec) {
  if (sec == null) return '--:--.---';
  const ms = Math.round(sec * 1000);
  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const r = ms % 1000;
  return `${m}:${String(s).padStart(2, '0')}.${String(r).padStart(3, '0')}`;
}

function readKey(key) {
  const v = parseFloat(localStorage.getItem(key));
  return Number.isFinite(v) && v > 0 ? v : null;
}

export function loadBest(map = 'sirkuit', model = 'sport') {
  try {
    const v = readKey(keyFor(map, model));
    if (v != null || map !== 'sirkuit') return v;
    return readKey(`nvanracer.bestLap.${model}`) ?? (model === 'sport' ? readKey('nvanracer.bestLap') : null);
  } catch {
    return null;
  }
}

function saveBest(map, model, sec) {
  try {
    localStorage.setItem(keyFor(map, model), String(sec));
  } catch {
    // localStorage mati (mode privat). Abaikan.
  }
}

// Hitung lap dari posisi mobil di trek (nomor titik jalan terdekat).
// Lap sah hanya kalau semua titik periksa dilewati berurutan, jadi
// tidak bisa curang dengan mundur atau putar balik di garis start.
export class LapTimer {
  constructor(pointCount, map = 'sirkuit', model = 'sport') {
    this.n = pointCount;
    this.map = map;
    this.model = model;
    this.started = false;
    this.time = 0;       // jam balapan, detik
    this.lapStart = 0;
    this.lap = 1;
    this.lastLap = null;
    this.best = loadBest(map, model);
    this.newBest = false; // true sesaat setelah rekor baru
    this.nextCp = 1;
    this.prevIdx = null;
  }

  get current() {
    return this.started ? this.time - this.lapStart : 0;
  }

  // dipanggil tiap frame. Kembalikan 'lap' saat satu lap selesai.
  update(dt, idx, moving) {
    if (!this.started) {
      this.prevIdx = idx;
      if (moving) this.started = true; // jam mulai saat mobil mulai jalan
      return null;
    }

    this.time += dt;
    const n = this.n;
    const prev = this.prevIdx;
    this.prevIdx = idx;
    let event = null;

    // titik periksa berikutnya
    if (this.nextCp <= CHECKPOINTS) {
      const start = (this.nextCp * n) / (CHECKPOINTS + 1);
      if (idx >= start && idx < start + n / 6) this.nextCp++;
    }

    const forwardWrap = prev > n * 0.75 && idx < n * 0.25;
    const backwardWrap = prev < n * 0.25 && idx > n * 0.75;

    if (backwardWrap) {
      this.nextCp = 1; // mundur lewat garis: harus ulang
    } else if (forwardWrap) {
      if (this.nextCp > CHECKPOINTS) {
        const t = this.time - this.lapStart;
        this.lastLap = t;
        this.newBest = this.best == null || t < this.best;
        if (this.newBest) {
          this.best = t;
          saveBest(this.map, this.model, t);
        }
        this.lap++;
        event = 'lap';
      }
      // lap sah atau tidak, lap baru mulai di garis
      this.lapStart = this.time;
      this.nextCp = 1;
    }
    return event;
  }
}

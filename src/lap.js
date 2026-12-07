const LEGACY_KEY = 'nvanracer.bestLap'; // rekor lama = model Sport
const keyFor = (model) => `nvanracer.bestLap.${model}`;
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

// rekor lap tercepat per model mobil
export function loadBest(model = 'sport') {
  try {
    const v = readKey(keyFor(model));
    return v ?? (model === 'sport' ? readKey(LEGACY_KEY) : null);
  } catch {
    return null;
  }
}

function saveBest(model, sec) {
  try {
    localStorage.setItem(keyFor(model), String(sec));
  } catch {
    // localStorage mati (mode privat). Abaikan.
  }
}

// Hitung lap dari posisi mobil di trek (nomor titik jalan terdekat).
// Lap sah hanya kalau semua titik periksa dilewati berurutan, jadi
// tidak bisa curang dengan mundur atau putar balik di garis start.
export class LapTimer {
  constructor(pointCount, model = 'sport') {
    this.n = pointCount;
    this.model = model;
    this.started = false;
    this.time = 0;       // jam balapan, detik
    this.lapStart = 0;
    this.lap = 1;
    this.lastLap = null;
    this.best = loadBest(model);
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
          saveBest(this.model, t);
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

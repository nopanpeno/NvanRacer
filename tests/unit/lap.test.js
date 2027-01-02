import { describe, it, expect, beforeEach } from 'vitest';
import { formatTime, loadBest, LapTimer } from '../../src/lap.js';

// localStorage sederhana untuk Node (di Node tidak ada)
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};
beforeEach(() => store.clear());

const N = 120; // jumlah titik jalan di trek tes

// kirim urutan posisi (nomor titik) ke timer. Mobil dianggap sudah jalan.
function drive(timer, path, dt = 0.1) {
  return path.map((idx) => timer.update(dt, idx, true));
}

describe('formatTime', () => {
  it('tanpa waktu jadi strip', () => {
    expect(formatTime(null)).toBe('--:--.---');
  });
  it('nol', () => {
    expect(formatTime(0)).toBe('0:00.000');
  });
  it('menit, detik, dan milidetik', () => {
    expect(formatTime(61.5)).toBe('1:01.500');
  });
  it('dibulatkan ke milidetik terdekat', () => {
    expect(formatTime(12.3456)).toBe('0:12.346');
  });
});

describe('loadBest', () => {
  it('map lain tanpa rekor jadi null', () => {
    expect(loadBest('gurun', 'sport')).toBeNull();
  });
  it('rekor dipisah per map dan per model', () => {
    store.set('nvanracer.bestLap.gurun.sport', '30');
    expect(loadBest('gurun', 'sport')).toBe(30);
    expect(loadBest('malam', 'sport')).toBeNull();
    expect(loadBest('gurun', 'formula')).toBeNull();
  });
  it('kunci lama tetap dibaca untuk Sirkuit dan Sport', () => {
    store.set('nvanracer.bestLap', '45.5');
    expect(loadBest('sirkuit', 'sport')).toBe(45.5);
    expect(loadBest('sirkuit', 'formula')).toBeNull();
  });
  it('nilai tidak valid diabaikan', () => {
    store.set('nvanracer.bestLap.gurun.sport', 'abc');
    expect(loadBest('gurun', 'sport')).toBeNull();
    store.set('nvanracer.bestLap.gurun.sport', '-3');
    expect(loadBest('gurun', 'sport')).toBeNull();
  });
});

describe('LapTimer', () => {
  it('lap dihitung setelah tiga titik periksa berurutan lalu garis start', () => {
    const t = new LapTimer(N, 'sirkuit', 'sport');
    const ev = drive(t, [0, 10, 31, 61, 91, 115, 3]);
    expect(ev.filter(Boolean)).toEqual(['lap']);
    expect(t.lap).toBe(2);
    expect(t.lastLap).toBeCloseTo(0.6, 5);
    expect(t.newBest).toBe(true);
  });

  it('rekor baru disimpan ke localStorage per map dan model', () => {
    const t = new LapTimer(N, 'sirkuit', 'sport');
    drive(t, [0, 10, 31, 61, 91, 115, 3]);
    expect(Number(store.get('nvanracer.bestLap.sirkuit.sport'))).toBeCloseTo(0.6, 5);
  });

  it('lap yang melewatkan titik periksa tidak dihitung', () => {
    const t = new LapTimer(N, 'sirkuit', 'sport');
    const ev = drive(t, [0, 10, 61, 91, 115, 3]); // titik periksa pertama (sekitar 30) dilewati
    expect(ev.filter(Boolean)).toEqual([]);
    expect(t.lap).toBe(1);
  });

  it('mundur lewat garis start mengulang titik periksa', () => {
    const t = new LapTimer(N, 'sirkuit', 'sport');
    drive(t, [0, 10, 115]); // dari dekat start langsung ke ujung lain: dihitung mundur
    expect(t.nextCp).toBe(1);
    const ev = drive(t, [31, 61, 91, 115, 3]);
    expect(ev.filter(Boolean)).toEqual(['lap']);
  });

  it('belum dihitung sebelum mobil mulai jalan', () => {
    const t = new LapTimer(N, 'sirkuit', 'sport');
    for (const idx of [0, 10, 31, 61, 91, 115, 3]) t.update(0.1, idx, false);
    expect(t.started).toBe(false);
    expect(t.lap).toBe(1);
  });
});

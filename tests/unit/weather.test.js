import { describe, it, expect, beforeEach } from 'vitest';
import { loadWeather, saveWeather, rainSky, setRoadWet, WET_REFL, WET_ROUGH, WET_TINT } from '../../src/weather.js';

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};
beforeEach(() => store.clear());

describe('pilihan cuaca tersimpan', () => {
  it('default cerah', () => {
    expect(loadWeather()).toBe('cerah');
  });
  it('pilihan hujan dibaca lagi', () => {
    saveWeather('hujan');
    expect(loadWeather()).toBe('hujan');
  });
  it('nilai tidak dikenal kembali ke cerah', () => {
    store.set('nvanracer.cuaca', 'salju');
    expect(loadWeather()).toBe('cerah');
  });
});

describe('rainSky', () => {
  it('abu-abu tetap abu-abu dan jadi lebih gelap', () => {
    const out = rainSky([0.5, 0.5, 0.5]);
    out.forEach((v) => expect(v).toBeCloseTo(0.41, 5));
  });
  it('warna jenuh jadi kurang jenuh', () => {
    const [r, g] = rainSky([1, 0, 0]);
    expect(r - g).toBeLessThan(1 * 0.82);
  });
});

describe('setRoadWet', () => {
  function fakeMaterial() {
    return {
      roughness: 0.95,
      color: { v: 1, setScalar(v) { this.v = v; } },
      userData: { reflStrength: 1.2 },
    };
  }
  it('jalan basah lebih licin dan lebih mengkilap', () => {
    const m = fakeMaterial();
    setRoadWet(m, true);
    expect(m.roughness).toBe(WET_ROUGH);
    expect(m.color.v).toBe(WET_TINT);
    expect(m.userData.reflStrength).toBe(WET_REFL);
  });
  it('kembali kering', () => {
    const m = fakeMaterial();
    setRoadWet(m, true);
    setRoadWet(m, false);
    expect(m.roughness).toBe(0.95);
    expect(m.color.v).toBe(1);
    expect(m.userData.reflStrength).toBe(1.2);
  });
});

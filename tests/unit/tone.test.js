import { describe, it, expect } from 'vitest';
import { acesFilmic, compensateToneMapping } from '../../src/tone.js';

describe('acesFilmic', () => {
  it('hitam tetap hampir hitam', () => {
    for (const v of acesFilmic([0, 0, 0])) expect(Math.abs(v)).toBeLessThan(0.01);
  });

  it('hasil selalu di 0 sampai 1, walau masukannya sangat terang', () => {
    for (const r of [0, 0.5, 1, 4, 20]) {
      for (const g of [0, 0.5, 1, 4, 20]) {
        for (const v of acesFilmic([r, g, 1])) {
          expect(v).toBeGreaterThanOrEqual(0);
          expect(v).toBeLessThanOrEqual(1);
        }
      }
    }
  });

  it('abu-abu makin terang makin terang', () => {
    let prev = -1;
    for (const v of [0.1, 0.3, 0.5, 0.8, 1, 2]) {
      const out = acesFilmic([v, v, v])[0];
      expect(out).toBeGreaterThan(prev);
      prev = out;
    }
  });
});

describe('compensateToneMapping', () => {
  it('setelah lewat ACES, hasilnya kembali ke warna yang diminta', () => {
    const target = [0.2, 0.45, 0.7];
    const out = acesFilmic(compensateToneMapping(target));
    out.forEach((v, i) => expect(Math.abs(v - target[i])).toBeLessThan(0.01));
  });
});

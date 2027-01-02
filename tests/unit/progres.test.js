import { describe, it, expect } from 'vitest';
import { upgradeCost, payout, MAX_LEVEL, RALLY_PRICE } from '../../src/progres.js';

describe('upgradeCost', () => {
  it('naik tiap level', () => {
    expect(upgradeCost(0)).toBe(60);
    expect(upgradeCost(1)).toBe(100);
    expect(upgradeCost(4)).toBe(220);
  });
  it('level maks dan harga Rally masuk akal', () => {
    expect(MAX_LEVEL).toBe(5);
    expect(RALLY_PRICE).toBeGreaterThan(upgradeCost(0));
  });
});

describe('payout', () => {
  it('koin per posisi finis untuk 3 lap', () => {
    expect(payout(1, 3)).toBe(100);
    expect(payout(2, 3)).toBe(70);
    expect(payout(3, 3)).toBe(50);
    expect(payout(4, 3)).toBe(30);
  });
  it('jumlah lap lain dikali laps / 3 lalu dibulatkan', () => {
    expect(payout(2, 5)).toBe(117); // 70 * 5 / 3 = 116.67
    expect(payout(1, 1)).toBe(33); // 100 / 3 = 33.33
  });
  it('posisi di luar 1 sampai 4 dijepit', () => {
    expect(payout(0, 3)).toBe(100);
    expect(payout(9, 3)).toBe(30);
  });
});

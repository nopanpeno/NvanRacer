import { describe, it, expect } from 'vitest';
import { findOpenSections } from '../../src/openings.js';

const START_KEEP = 45;
const MIN_LEN = 24;
const OPEN_LEN = 44;
const HALF_WIDTH = 6;

// lurus panjang: semua titik searah sumbu x
function straight(n, spacing = 2) {
  const points = [];
  const tangents = [];
  for (let i = 0; i < n; i++) {
    points.push({ x: i * spacing, z: 0 });
    tangents.push({ x: 1, z: 0 });
  }
  return { points, tangents };
}

describe('findOpenSections', () => {
  it('lurusan panjang mendapat celah yang bergantian kiri dan kanan', () => {
    const { points, tangents } = straight(400);
    const s = findOpenSections(points, tangents, HALF_WIDTH);
    expect(s.length).toBeGreaterThan(0);
    s.forEach((sec, i) => {
      expect(sec.side).toBe(i % 2 === 0 ? 1 : -1);
    });
  });

  it('setiap celah berada di dalam batas dan panjangnya sesuai aturan', () => {
    const n = 400;
    const { points, tangents } = straight(n);
    for (const sec of findOpenSections(points, tangents, HALF_WIDTH)) {
      expect(sec.from).toBeGreaterThanOrEqual(START_KEEP);
      expect(sec.to).toBeLessThanOrEqual(n - START_KEEP);
      const len = sec.to - sec.from + 1;
      expect(len).toBeGreaterThanOrEqual(MIN_LEN);
      expect(len).toBeLessThanOrEqual(OPEN_LEN);
    }
  });

  it('belokan tajam tidak dapat celah', () => {
    const n = 400;
    const points = [];
    const tangents = [];
    for (let i = 0; i < n; i++) {
      const a = i * 0.1; // belok 0.1 rad per titik: sudah terlalu tajam dalam jarak LOOK
      points.push({ x: Math.cos(a) * i, z: Math.sin(a) * i });
      tangents.push({ x: Math.cos(a), z: Math.sin(a) });
    }
    expect(findOpenSections(points, tangents, HALF_WIDTH)).toEqual([]);
  });

  it('bagian trek yang berdekatan dengan bagian lain tidak dapat celah', () => {
    const n = 400;
    const points = [];
    const tangents = [];
    for (let i = 0; i < n; i++) {
      // paruh kedua berjalan di jalur yang sama, 5 unit di samping
      points.push(i < n / 2 ? { x: i * 2, z: 0 } : { x: (i - n / 2) * 2, z: 5 });
      tangents.push({ x: 1, z: 0 });
    }
    expect(findOpenSections(points, tangents, HALF_WIDTH)).toEqual([]);
  });
});

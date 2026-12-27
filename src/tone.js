// Tone mapping ACES, sama persis dengan ACESFilmicToneMapping di three.js, ditulis dalam JS.
// Modul ini tidak bergantung pada three, supaya bisa diuji langsung.

// matriks disimpan sebagai kolom (sama seperti mat3 di GLSL)
const COLS_IN = [
  [0.59719, 0.35458, 0.04823],
  [0.076, 0.90834, 0.01566],
  [0.0284, 0.13383, 0.83777],
];
const COLS_OUT = [
  [1.60475, -0.53108, -0.07367],
  [-0.10208, 1.10813, -0.00605],
  [-0.00327, -0.07276, 1.07602],
];

const mul = (cols, v) => [0, 1, 2].map((i) => cols[0][i] * v[0] + cols[1][i] * v[1] + cols[2][i] * v[2]);
const rrtFit = (v) => (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.432951) + 0.238081);

// rgb linear -> hasil ACES (exposure 1), sudah dijepit ke 0..1
export function acesFilmic(rgb) {
  const x = mul(COLS_IN, rgb.map((v) => v / 0.6));
  const y = mul(COLS_OUT, x.map(rrtFit));
  return y.map((v) => Math.min(Math.max(v, 0), 1));
}

// Mencari warna linear yang, setelah lewat ACES, hasilnya sama dengan `target` (linear).
// Dipakai untuk langit dan kabut: pipa pasca-proses ikut men-tone-map keduanya, jadi warnanya
// dibalik dulu supaya tampilan map tetap sama seperti sebelumnya.
export function compensateToneMapping(target) {
  let c = target.slice();
  for (let i = 0; i < 40; i++) {
    const out = acesFilmic(c);
    c = c.map((v, k) => Math.max(0, v + (target[k] - out[k])));
  }
  return c;
}

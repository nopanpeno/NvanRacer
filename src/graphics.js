// Pengaturan grafis: kualitas dipilih dari tiga preset, atau efeknya diatur satu per satu.
// Disimpan di browser pemain (localStorage), jadi berlaku lagi saat dibuka berikutnya.
const KEY = 'nvanracer.grafis';

export const PRESETS = {
  rendah: { label: 'Rendah', ao: false, bloom: false, reflection: false, partikel: false },
  sedang: { label: 'Sedang', ao: false, bloom: true, reflection: false, partikel: true },
  tinggi: { label: 'Tinggi', ao: true, bloom: true, reflection: true, partikel: true },
};
export const PRESET_IDS = Object.keys(PRESETS);

export const EFFECTS = [
  { key: 'reflection', label: 'Pantulan jalan' },
  { key: 'ao', label: 'Ambient occlusion' },
  { key: 'bloom', label: 'Cahaya (bloom)' },
  { key: 'partikel', label: 'Partikel (asap, debu)' },
];

function pick(s) {
  // pengaturan lama belum punya partikel: ikut cahaya (bloom), jadi Rendah tetap tanpa partikel
  const partikel = s.partikel === undefined ? !!s.bloom : !!s.partikel;
  return { ao: !!s.ao, bloom: !!s.bloom, reflection: !!s.reflection, partikel };
}

// HP mulai dari Sedang (tanpa pantulan dan AO), PC mulai dari Tinggi
export function loadGraphics(touch) {
  try {
    const v = JSON.parse(localStorage.getItem(KEY));
    if (v && typeof v === 'object') return pick(v);
  } catch {
    // abaikan, pakai bawaan
  }
  return pick(touch ? PRESETS.sedang : PRESETS.tinggi);
}

export function saveGraphics(s) {
  try {
    localStorage.setItem(KEY, JSON.stringify(pick(s)));
  } catch {
    // abaikan
  }
}

// nama preset kalau pengaturannya cocok dengan salah satu, kalau tidak null (kustom)
export function matchPreset(s) {
  return PRESET_IDS.find((id) => EFFECTS.every(({ key }) => PRESETS[id][key] === s[key])) ?? null;
}

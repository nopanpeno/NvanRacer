// Mode permainan. Balapan = lawan 3 bot. Time Trial = sendirian dengan ghost. Duel = satu lawan satu.
// Kejuaraan = 4 balapan berurutan dengan poin (lihat kejuaraan.js).
export const MODES = {
  balapan: { label: 'Balapan', intro: 'Lawan 3 bot. Kejar lap tercepat.' },
  timetrial: { label: 'Time Trial', intro: 'Sendirian. Kejar lap tercepat dan bayangan (ghost) lap terbaikmu.' },
  duel: { label: 'Duel', intro: 'Satu lawan satu. Pilih seberapa cepat lawanmu.' },
  kejuaraan: { label: 'Kejuaraan', intro: '4 balapan berurutan: Sirkuit, Gurun, Kota Malam, lalu Pantai. Tiap ronde 3 lap melawan 3 bot. Kumpulkan poin.' },
};
export const MODE_IDS = Object.keys(MODES);

// kecepatan maks bot di Duel (mobil Sport pemain: 40, Formula: 43). Ekstrem di atas Formula.
export const DUEL_LEVELS = {
  mudah: { label: 'Mudah', speed: 34 },
  sedang: { label: 'Sedang', speed: 39 },
  sulit: { label: 'Sulit', speed: 44 },
  ekstrem: { label: 'Ekstrem', speed: 49 },
};
export const DUEL_IDS = Object.keys(DUEL_LEVELS);

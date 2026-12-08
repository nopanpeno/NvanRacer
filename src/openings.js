// Celah di tembok: bagian lurus trek yang tidak dipagari, diganti bahu jalan lebar
// (kerikil, pasir, atau aspal tua). Mobil boleh keluar ke bahu tapi melambat.
// Dipilih otomatis dari bentuk trek, jadi map baru langsung dapat celah tanpa setelan.

export const RUNOFF = 8;        // lebar bahu di luar tepi jalan (unit)

const LOOK = 12;                // titik di depan untuk menilai lurus (sekitar 24 unit)
const TURN_MAX = 0.4;           // belokan paling besar yang masih dianggap hampir lurus (radian)
const START_KEEP = 45;          // jauhkan dari garis start (gerbang, tribun, grid)
const FAR_APART = 30;           // titik yang selisih nomornya sekecil ini dianggap tetangga
const TRIM = 6;                 // sisakan tembok di ujung lurusan
const OPEN_LEN = 44;            // panjang satu celah (titik, 2 unit per titik)
const CLOSED_LEN = 16;          // tembok antara dua celah
const MIN_LEN = 24;             // celah lebih pendek dari ini dibuang

// Kembalikan daftar { from, to, side }. side = +1 kiri jalan, -1 kanan (searah `lefts`).
// from..to termasuk ujungnya. Tidak pernah melewati titik 0.
export function findOpenSections(points, tangents, halfWidth) {
  const n = points.length;
  const need = halfWidth * 2 + RUNOFF + 6; // bahu tidak boleh mepet bagian jalan lain
  const ok = new Array(n).fill(false);

  for (let i = START_KEEP; i < n - START_KEEP; i++) {
    const a = tangents[i];
    const b = tangents[i + LOOK];
    const turn = Math.acos(Math.max(-1, Math.min(1, a.x * b.x + a.z * b.z)));
    if (turn >= TURN_MAX) continue;

    let clear = true;
    for (let j = 0; j < n; j++) {
      const gap = Math.abs(i - j);
      if (Math.min(gap, n - gap) <= FAR_APART) continue;
      if ((points[j].x - points[i].x) ** 2 + (points[j].z - points[i].z) ** 2 < need * need) {
        clear = false;
        break;
      }
    }
    ok[i] = clear;
  }

  const sections = [];
  let side = 1;
  for (let i = 0; i < n; ) {
    if (!ok[i]) { i++; continue; }
    let end = i;
    while (end + 1 < n && ok[end + 1]) end++;
    // lurusan i..end: sisakan ujung, lalu bagi jadi celah dan tembok bergantian
    for (let s = i + TRIM; s + MIN_LEN - 1 <= end - TRIM; s += OPEN_LEN + CLOSED_LEN) {
      const to = Math.min(s + OPEN_LEN - 1, end - TRIM);
      if (to - s + 1 < MIN_LEN) break;
      sections.push({ from: s, to, side });
      side = -side; // kiri dan kanan bergantian
    }
    i = end + 1;
  }
  return sections;
}

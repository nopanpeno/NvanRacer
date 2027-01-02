// Mode Kejuaraan: 4 balapan berurutan (tiap ronde 3 lap, lawan 3 bot), poin per posisi finis.
// Progres disimpan di browser, jadi bisa dilanjutkan setelah dibuka ulang.
import { MAPS } from './maps.js';

export const KEJ_MAPS = ['sirkuit', 'gurun', 'malam', 'pantai'];
export const KEJ_LAPS = 3;
// poin untuk posisi finis 1, 2, 3, 4 (ada 4 pembalap)
export const KEJ_POINTS = [10, 7, 5, 3];
// indeks pembalap sama dengan urutan racers di main.js: 0 = pemain, 1..3 = bot
export const RACER_NAMES = ['Kamu', 'Bot Toska', 'Bot Oranye', 'Bot Ungu'];
export const RACER_COLORS = ['#e63946', '#2a9d8f', '#f4a261', '#8e6bd6'];

const KEY = 'nvanracer.kejuaraan';
const N = RACER_NAMES.length;

export function newKejuaraan() {
  return { v: 1, round: 0, results: [] };
}

// urutan finis harus berisi setiap pembalap tepat sekali
function isOrder(o) {
  return Array.isArray(o) && o.length === N && [...o].sort((a, b) => a - b).every((v, i) => v === i);
}

// baca progres. Kalau tidak ada atau rusak, mulai kejuaraan baru
export function loadKejuaraan() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (
      s && s.v === 1 &&
      Number.isInteger(s.round) && s.round >= 0 && s.round <= KEJ_MAPS.length &&
      Array.isArray(s.results) && s.results.length === s.round && s.results.every(isOrder)
    ) {
      return { v: 1, round: s.round, results: s.results };
    }
  } catch {
    // rusak atau localStorage mati: mulai baru
  }
  return newKejuaraan();
}

export function saveKejuaraan(s) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // mode privat: progres hanya ada selama halaman dibuka
  }
}

export function pointsFor(place) {
  return KEJ_POINTS[place - 1] ?? 0;
}

// map ronde berikutnya (ronde terakhir kalau kejuaraan sudah selesai)
export function kejMapId(s) {
  return KEJ_MAPS[Math.min(s.round, KEJ_MAPS.length - 1)];
}

// catat hasil satu ronde. Ronde yang sudah tercatat tidak dihitung ulang.
export function recordRound(s, order) {
  if (s.round >= KEJ_MAPS.length || !isOrder(order)) return s;
  return { v: 1, round: s.round + 1, results: [...s.results, order] };
}

// poin, jumlah juara, dan posisi tiap pembalap. Urut: poin, lalu juara, lalu nomor pembalap.
export function standingsOf(s) {
  const rows = RACER_NAMES.map((name, id) => ({ id, name, color: RACER_COLORS[id], points: 0, wins: 0, place: 0 }));
  for (const order of s.results) {
    order.forEach((id, i) => {
      rows[id].points += pointsFor(i + 1);
      if (i === 0) rows[id].wins++;
    });
  }
  rows.sort((a, b) => b.points - a.points || b.wins - a.wins || a.id - b.id);
  // pembalap dengan poin dan juara yang sama dapat posisi yang sama
  for (const r of rows) {
    r.place = rows.filter((o) => o.points > r.points || (o.points === r.points && o.wins > r.wins)).length + 1;
  }
  return rows;
}

// data untuk menu dan layar klasemen
export function kejView(s) {
  const standings = standingsOf(s);
  const rounds = KEJ_MAPS.map((id, r) => {
    const order = s.results[r] ?? null;
    const place = order ? order.indexOf(0) + 1 : null;
    return { id, label: MAPS[id].label, place, points: place ? pointsFor(place) : null };
  });
  const done = s.round >= KEJ_MAPS.length;
  return {
    round: s.round,
    done,
    started: s.round > 0,
    mapId: kejMapId(s),
    rounds,
    standings,
    me: standings.find((r) => r.id === 0),
    champion: done ? standings[0] : null,
  };
}

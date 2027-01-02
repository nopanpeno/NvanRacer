// Progres pemain: koin dari balapan, upgrade mobil, dan model Rally yang harus dibeli.
// Disimpan di localStorage dengan try/catch. Bot tidak memakai statistik ini.
import { MODELS } from './models.js';

const KEY = 'nvanracer.progres';
const FREE = ['sport', 'formula']; // model yang bisa dipakai dari awal
export const RALLY_PRICE = 300;
export const MAX_LEVEL = 5;
// koin per posisi finis (1 sampai 4) untuk balapan 3 lap. Jumlah lap lain dikali laps / 3
const PAYOUT = [100, 70, 50, 30];

export const UPGRADES = [
  { key: 'speed', label: 'Kecepatan maks', perLevel: 0.03 },
  { key: 'power', label: 'Tenaga', perLevel: 0.06 },
  { key: 'turn', label: 'Belok', perLevel: 0.04 },
];

// biaya untuk naik dari level ini ke level berikutnya
export function upgradeCost(level) {
  return 60 + 40 * level;
}

export function payout(place, laps = 3) {
  const i = Math.min(PAYOUT.length, Math.max(1, place)) - 1;
  return Math.round((PAYOUT[i] * laps) / 3);
}

function blank() {
  return { koin: 0, owned: [], upg: {} };
}

export function loadProgres() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!raw || typeof raw !== 'object') return blank();
    return {
      koin: Math.max(0, Math.floor(Number(raw.koin) || 0)),
      owned: Array.isArray(raw.owned) ? raw.owned.filter((id) => MODELS[id]) : [],
      upg: raw.upg && typeof raw.upg === 'object' ? raw.upg : {},
    };
  } catch {
    return blank();
  }
}

export function saveProgres(p) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    // penyimpanan tidak tersedia (mode privat): progres hanya bertahan selama halaman terbuka
  }
}

export function resetProgres() {
  return blank();
}

export function isOwned(p, model) {
  return FREE.includes(model) || p.owned.includes(model);
}

export function level(p, model, key) {
  const v = Number(p.upg?.[model]?.[key]);
  return Number.isFinite(v) ? Math.min(MAX_LEVEL, Math.max(0, Math.floor(v))) : 0;
}

// statistik mobil pemain setelah upgrade, untuk Car.configure
export function playerStats(p, model) {
  const base = (MODELS[model] ?? MODELS.sport).handling;
  const mul = (key) => 1 + UPGRADES.find((u) => u.key === key).perLevel * level(p, model, key);
  const maxSpeed = base.maxSpeed * mul('speed');
  return {
    maxSpeed,
    handling: { ...base, maxSpeed, accel: base.accel * mul('power'), turn: base.turn * mul('turn') },
  };
}

// beli satu level upgrade. Kembalikan true kalau berhasil
export function buyUpgrade(p, model, key) {
  const lv = level(p, model, key);
  if (lv >= MAX_LEVEL) return false;
  const cost = upgradeCost(lv);
  if (p.koin < cost) return false;
  p.koin -= cost;
  p.upg[model] = { ...(p.upg[model] ?? {}), [key]: lv + 1 };
  return true;
}

// buka model yang dikunci. Kembalikan true kalau berhasil
export function unlock(p, model) {
  if (isOwned(p, model) || !MODELS[model]) return false;
  if (p.koin < RALLY_PRICE) return false;
  p.koin -= RALLY_PRICE;
  p.owned.push(model);
  return true;
}

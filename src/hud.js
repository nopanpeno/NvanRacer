import { formatTime } from './lap.js';
import { Minimap } from './minimap.js';

const BASE =
  'position:fixed;color:#fff;font:700 20px system-ui,sans-serif;text-shadow:0 2px 4px #000a;pointer-events:none;';

function box(css) {
  const el = document.createElement('div');
  el.style.cssText = BASE + css;
  document.body.appendChild(el);
  return el;
}

export class Hud {
  constructor() {
    this.speed = box('right:16px;top:calc(var(--nr-map, 150px) + 24px);font-size:28px;'); // di bawah minimap
    this.laps = box('left:16px;top:16px;line-height:1.5;');
    this.map = new Minimap();
    this.flashUntil = 0;
  }

  setVisible(visible) {
    const d = visible ? '' : 'none';
    this.speed.style.display = d;
    this.laps.style.display = d;
    this.map.setVisible(visible);
  }

  // ganti map: gambar ulang bentuk trek di peta kecil
  setTrack(track) {
    this.map.setTrack(track);
  }

  // racers[0] = pemain
  updateMap(racers) {
    this.map.update(racers);
  }

  // mode 'timetrial': tanpa posisi, ada waktu ghost (ghostTime, atau null kalau belum ada)
  // ronde: teks nomor ronde Kejuaraan (null di mode lain)
  update(speedKmh, timer, nowMs, place, total, lap, totalLaps, mode = 'balapan', ghostTime = null, ronde = null) {
    this.speed.textContent = `${speedKmh} km/j`;

    if (timer.newBest) {
      this.flashUntil = nowMs + 3000;
      timer.newBest = false;
    }
    const flash = nowMs < this.flashUntil;

    this.laps.innerHTML = '';
    const rows = [
      ...(ronde ? [[ronde, '']] : []),
      ...(mode === 'timetrial' ? [] : [[`POSISI ${place}/${total}`, '']]),
      [`LAP ${lap}/${totalLaps}`, ''],
      ['Waktu', formatTime(timer.current)],
      ['Terakhir', formatTime(timer.lastLap)],
      ['Terbaik', formatTime(timer.best) + (flash ? '  REKOR BARU!' : '')],
      ...(mode === 'timetrial' ? [['Ghost', formatTime(ghostTime)]] : []),
    ];
    for (const [label, value] of rows) {
      const row = document.createElement('div');
      row.textContent = value ? `${label}  ${value}` : label;
      if (label === 'Terbaik' && flash) row.style.color = '#7CFC8A';
      this.laps.appendChild(row);
    }
  }
}

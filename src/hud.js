import { formatTime } from './lap.js';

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
    this.speed = box('left:16px;bottom:16px;font-size:28px;');
    this.laps = box('left:16px;top:16px;line-height:1.5;');
    this.flashUntil = 0;
  }

  setVisible(visible) {
    const d = visible ? '' : 'none';
    this.speed.style.display = d;
    this.laps.style.display = d;
  }

  update(speedKmh, timer, nowMs, place, total, lap, totalLaps) {
    this.speed.textContent = `${speedKmh} km/j`;

    if (timer.newBest) {
      this.flashUntil = nowMs + 3000;
      timer.newBest = false;
    }
    const flash = nowMs < this.flashUntil;

    this.laps.innerHTML = '';
    const rows = [
      [`POSISI ${place}/${total}`, ''],
      [`LAP ${lap}/${totalLaps}`, ''],
      ['Waktu', formatTime(timer.current)],
      ['Terakhir', formatTime(timer.lastLap)],
      ['Terbaik', formatTime(timer.best) + (flash ? '  REKOR BARU!' : '')],
    ];
    for (const [label, value] of rows) {
      const row = document.createElement('div');
      row.textContent = value ? `${label}  ${value}` : label;
      if (label === 'Terbaik' && flash) row.style.color = '#7CFC8A';
      this.laps.appendChild(row);
    }
  }
}

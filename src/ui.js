import { formatTime } from './lap.js';
import { MODELS, MODEL_IDS } from './models.js';
import { MAPS, MAP_IDS } from './maps.js';
import { MODES, MODE_IDS, DUEL_LEVELS, DUEL_IDS } from './modes.js';
import { PRESETS, PRESET_IDS, EFFECTS, matchPreset, saveGraphics } from './graphics.js';

const LAPS_KEY = 'nvanracer.laps';
const MODEL_KEY = 'nvanracer.model';
const MAP_KEY = 'nvanracer.map';
const MODE_KEY = 'nvanracer.mode';
const DUEL_KEY = 'nvanracer.duel';
export const LAP_CHOICES = [1, 3, 5];

export function loadLaps() {
  try {
    const v = parseInt(localStorage.getItem(LAPS_KEY), 10);
    return LAP_CHOICES.includes(v) ? v : 3;
  } catch {
    return 3;
  }
}

export function loadModel() {
  try {
    const v = localStorage.getItem(MODEL_KEY);
    return MODEL_IDS.includes(v) ? v : 'sport';
  } catch {
    return 'sport';
  }
}

export function loadMap() {
  try {
    const v = localStorage.getItem(MAP_KEY);
    return MAP_IDS.includes(v) ? v : 'sirkuit';
  } catch {
    return 'sirkuit';
  }
}

export function loadMode() {
  try {
    const v = localStorage.getItem(MODE_KEY);
    return MODE_IDS.includes(v) ? v : 'balapan';
  } catch {
    return 'balapan';
  }
}

export function loadDuel() {
  try {
    const v = localStorage.getItem(DUEL_KEY);
    return DUEL_IDS.includes(v) ? v : 'sedang';
  } catch {
    return 'sedang';
  }
}

function saveKey(key, v) {
  try {
    localStorage.setItem(key, v);
  } catch {
    // abaikan
  }
}

function saveMap(v) {
  try {
    localStorage.setItem(MAP_KEY, v);
  } catch {
    // abaikan
  }
}

function saveModel(v) {
  try {
    localStorage.setItem(MODEL_KEY, v);
  } catch {
    // abaikan
  }
}

function saveLaps(v) {
  try {
    localStorage.setItem(LAPS_KEY, String(v));
  } catch {
    // abaikan
  }
}

const CSS = `
.nr-overlay{position:fixed;inset:0;z-index:10;display:flex;align-items:center;justify-content:center;
  background:rgba(8,12,16,.55);font-family:system-ui,sans-serif;color:#fff;padding:16px;box-sizing:border-box}
.nr-overlay[hidden]{display:none}
@media (min-width:700px){.nr-overlay.nr-menu{justify-content:flex-start;padding-left:6vw}}
.nr-panel{max-height:calc(100dvh - 32px);overflow-y:auto;width:min(92vw,420px);background:rgba(16,20,24,.92);border:1px solid #2c3640;
  border-radius:14px;padding:24px;box-sizing:border-box;display:flex;flex-direction:column;gap:14px}
.nr-panel h1{margin:0;font-size:32px;letter-spacing:.5px}
.nr-panel h2{margin:0;font-size:26px}
.nr-panel p{margin:0;color:#c9d2da;line-height:1.4}
.nr-row{display:flex;justify-content:space-between;gap:12px}
.nr-row span:last-child{font-variant-numeric:tabular-nums;font-weight:700}
.nr-label{font-size:14px;color:#c9d2da}
.nr-group{display:flex;gap:8px;margin-top:6px}
.nr-btn{min-height:44px;padding:0 16px;border-radius:10px;border:1px solid #3a4652;background:#1d252c;
  color:#fff;font:600 16px system-ui,sans-serif;cursor:pointer}
.nr-btn:hover{background:#26313a}
.nr-btn:focus-visible{outline:3px solid #7CFC8A;outline-offset:2px}
.nr-btn[aria-pressed="true"]{background:#e63946;border-color:#e63946}
.nr-btn.nr-primary{background:#e63946;border-color:#e63946;font-size:18px}
.nr-btn.nr-primary:hover{background:#f04c58}
.nr-group .nr-btn{flex:1}
.nr-panel p.nr-good{color:#7CFC8A;font-weight:700}
.nr-pausebtn{position:fixed;right:16px;top:calc(var(--nr-map, 150px) + 68px);width:48px;height:48px;border-radius:50%;z-index:6;
  border:2px solid rgba(255,255,255,.65);background:rgba(16,20,24,.55);display:flex;gap:5px;align-items:center;
  justify-content:center;padding:0;cursor:pointer;-webkit-tap-highlight-color:transparent}
.nr-pausebtn[hidden]{display:none}
.nr-pausebtn:hover{background:rgba(38,49,58,.75)}
.nr-pausebtn:focus-visible{outline:3px solid #7CFC8A;outline-offset:2px}
.nr-pausebtn span{width:5px;height:18px;background:#fff;border-radius:2px}
.nr-count{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;pointer-events:none;
  font:800 clamp(64px,18vw,160px) system-ui,sans-serif;color:#fff;text-shadow:0 4px 16px #000a}
.nr-count[hidden]{display:none}
.nr-replay{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:6;display:flex;gap:12px;align-items:center;
  max-width:calc(100vw - 32px);box-sizing:border-box;padding:8px 8px 8px 16px;border-radius:12px;background:rgba(16,20,24,.72);
  border:1px solid #2c3640;color:#fff;font:600 15px system-ui,sans-serif}
.nr-replay[hidden]{display:none}
.nr-replay .nr-btn{min-height:40px}
`;

function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  Object.assign(node, props);
  for (const c of children) node.append(c);
  return node;
}

export class Ui {
  constructor({ laps, model, map, mode, duel, muted, touch, graphics, onGraphicsChange, onStart, onRetry, onMenu, onReplay, onReplayExit, onPause, onResume, onModelChange, onMapChange, onModeChange, onDuelChange, onToggleSound }) {
    document.head.append(el('style', { textContent: CSS }));
    this.laps = laps;

    // ---- menu ----
    this.bestText = el('span', { textContent: '--:--.---' });
    this.lapButtons = LAP_CHOICES.map((n) => {
      const b = el('button', { className: 'nr-btn', type: 'button', textContent: String(n) });
      b.setAttribute('aria-pressed', String(n === laps));
      b.addEventListener('click', () => {
        this.laps = n;
        saveLaps(n);
        this.lapButtons.forEach((x, i) => x.setAttribute('aria-pressed', String(LAP_CHOICES[i] === n)));
      });
      return b;
    });
    // pilih mode
    this.intro = el('p', { textContent: MODES[mode].intro });
    this.modeButtons = MODE_IDS.map((id) => {
      const b = el('button', { className: 'nr-btn', type: 'button', textContent: MODES[id].label });
      b.setAttribute('aria-pressed', String(id === mode));
      b.addEventListener('click', () => {
        saveKey(MODE_KEY, id);
        this.setMode(id);
        onModeChange(id);
      });
      return b;
    });
    const modeLabel = el('span', { className: 'nr-label', id: 'nr-mode-label', textContent: 'Mode' });
    const modeGroup = el('div', { className: 'nr-group' }, this.modeButtons);
    modeGroup.setAttribute('role', 'group');
    modeGroup.setAttribute('aria-labelledby', 'nr-mode-label');

    // tingkat lawan, hanya di Duel
    this.duelButtons = DUEL_IDS.map((id) => {
      const b = el('button', { className: 'nr-btn', type: 'button', textContent: DUEL_LEVELS[id].label });
      b.setAttribute('aria-pressed', String(id === duel));
      b.addEventListener('click', () => {
        saveKey(DUEL_KEY, id);
        this.duelButtons.forEach((x, i) => x.setAttribute('aria-pressed', String(DUEL_IDS[i] === id)));
        onDuelChange(id);
      });
      return b;
    });
    const duelLabel = el('span', { className: 'nr-label', id: 'nr-duel-label', textContent: 'Kekuatan lawan' });
    const duelGroup = el('div', { className: 'nr-group' }, this.duelButtons);
    duelGroup.setAttribute('role', 'group');
    duelGroup.setAttribute('aria-labelledby', 'nr-duel-label');
    this.duelBox = el('div', { hidden: mode !== 'duel' }, [duelLabel, duelGroup]);

    // pilih model mobil
    this.blurb = el('p', { className: 'nr-label', textContent: MODELS[model].blurb });
    this.modelButtons = MODEL_IDS.map((id) => {
      const b = el('button', { className: 'nr-btn', type: 'button', textContent: MODELS[id].label });
      b.setAttribute('aria-pressed', String(id === model));
      b.addEventListener('click', () => {
        saveModel(id);
        this.blurb.textContent = MODELS[id].blurb;
        this.modelButtons.forEach((x, i) => x.setAttribute('aria-pressed', String(MODEL_IDS[i] === id)));
        onModelChange(id);
      });
      return b;
    });
    const modelLabel = el('span', { className: 'nr-label', id: 'nr-model-label', textContent: 'Model mobil' });
    const modelGroup = el('div', { className: 'nr-group' }, this.modelButtons);
    modelGroup.setAttribute('role', 'group');
    modelGroup.setAttribute('aria-labelledby', 'nr-model-label');

    // pilih map
    this.mapBlurb = el('p', { className: 'nr-label', textContent: MAPS[map].blurb });
    this.mapButtons = MAP_IDS.map((id) => {
      const b = el('button', { className: 'nr-btn', type: 'button', textContent: MAPS[id].label });
      b.setAttribute('aria-pressed', String(id === map));
      b.addEventListener('click', () => {
        saveMap(id);
        this.mapBlurb.textContent = MAPS[id].blurb;
        this.mapButtons.forEach((x, i) => x.setAttribute('aria-pressed', String(MAP_IDS[i] === id)));
        onMapChange(id);
      });
      return b;
    });
    const mapLabel = el('span', { className: 'nr-label', id: 'nr-map-label', textContent: 'Map' });
    const mapGroup = el('div', { className: 'nr-group' }, this.mapButtons);
    mapGroup.setAttribute('role', 'group');
    mapGroup.setAttribute('aria-labelledby', 'nr-map-label');

    this.startBtn = el('button', { className: 'nr-btn nr-primary', type: 'button', textContent: 'Mulai Balapan' });
    this.startBtn.addEventListener('click', () => onStart(this.laps));
    this.soundBtn = el('button', { className: 'nr-btn', type: 'button' });
    this.soundBtn.addEventListener('click', onToggleSound);
    this.pauseSoundBtn = el('button', { className: 'nr-btn', type: 'button' });
    this.pauseSoundBtn.addEventListener('click', onToggleSound);
    this.setMuted(muted);

    // ---- pengaturan grafis: tombol di menu, lalu panel sendiri ----
    this.graphics = { ...graphics };
    this.onGraphicsChange = onGraphicsChange;
    this.graphicsBtn = el('button', { className: 'nr-btn', type: 'button' });
    this.graphicsBtn.addEventListener('click', () => this.showGraphics());
    this.presetButtons = PRESET_IDS.map((id) => {
      const b = el('button', { className: 'nr-btn', type: 'button', textContent: PRESETS[id].label });
      b.addEventListener('click', () => this.changeGraphics({ ...PRESETS[id] }));
      return b;
    });
    this.effectButtons = EFFECTS.map(({ key }) => {
      const b = el('button', { className: 'nr-btn', type: 'button' });
      b.addEventListener('click', () => this.changeGraphics({ ...this.graphics, [key]: !this.graphics[key] }));
      return b;
    });
    const presetLabel = el('span', { className: 'nr-label', id: 'nr-preset-label', textContent: 'Kualitas' });
    const presetGroup = el('div', { className: 'nr-group' }, this.presetButtons);
    presetGroup.setAttribute('role', 'group');
    presetGroup.setAttribute('aria-labelledby', 'nr-preset-label');
    const effectLabel = el('span', { className: 'nr-label', id: 'nr-effect-label', textContent: 'Efek' });
    const effectGroup = el('div', { style: 'display:flex;flex-direction:column;gap:8px;margin-top:6px' }, this.effectButtons);
    effectGroup.setAttribute('role', 'group');
    effectGroup.setAttribute('aria-labelledby', 'nr-effect-label');
    this.graphicsDone = el('button', { className: 'nr-btn nr-primary', type: 'button', textContent: 'Selesai' });
    this.graphicsDone.addEventListener('click', () => this.hideGraphics());
    this.graphicsPanel = el('div', { className: 'nr-overlay', hidden: true }, [
      el('div', { className: 'nr-panel' }, [
        el('h2', { textContent: 'Pengaturan grafis' }),
        el('p', { textContent: 'Kualitas tinggi lebih berat, terutama di HP. Pilih preset, atau atur efeknya satu per satu.' }),
        el('div', {}, [presetLabel, presetGroup]),
        el('div', {}, [effectLabel, effectGroup]),
        this.graphicsDone,
      ]),
    ]);
    this.graphicsPanel.setAttribute('role', 'dialog');
    this.graphicsPanel.setAttribute('aria-label', 'Pengaturan grafis');
    this.graphicsPanel.addEventListener('keydown', (e) => {
      if (e.code !== 'Escape') return;
      e.stopPropagation(); // Esc di sini menutup panel, tidak menjeda balapan
      this.hideGraphics();
    });
    this.refreshGraphics();

    const lapLabel = el('span', { className: 'nr-label', id: 'nr-laps-label', textContent: 'Jumlah lap' });
    const lapGroup = el('div', { className: 'nr-group' }, this.lapButtons);
    lapGroup.setAttribute('role', 'group');
    lapGroup.setAttribute('aria-labelledby', 'nr-laps-label');

    this.menu = el('div', { className: 'nr-overlay nr-menu' }, [
      el('div', { className: 'nr-panel' }, [
        el('h1', { textContent: 'NvanRacer' }),
        this.intro,
        el('div', { className: 'nr-row' }, [el('span', { textContent: 'Lap terbaik (map dan model ini)' }), this.bestText]),
        el('div', {}, [modeLabel, modeGroup]),
        this.duelBox,
        el('div', {}, [mapLabel, mapGroup, this.mapBlurb]),
        el('div', {}, [modelLabel, modelGroup, this.blurb]),
        el('div', {}, [lapLabel, lapGroup]),
        this.startBtn,
        this.soundBtn,
        this.graphicsBtn,
        el('p', { className: 'nr-label', textContent: touch
            ? 'Tahan tombol di layar: panah untuk belok, GAS untuk maju, REM untuk rem dan mundur.'
            : 'Panah atau WASD untuk gas dan belok. Spasi untuk rem. M untuk suara.' }),
      ]),
    ]);

    // ---- hitung mundur ----
    this.count = el('div', { className: 'nr-count', hidden: true });

    // ---- hasil ----
    this.resultTitle = el('h2');
    this.resultRows = el('div', { style: 'display:flex;flex-direction:column;gap:8px' });
    this.retryBtn = el('button', { className: 'nr-btn nr-primary', type: 'button', textContent: 'Main Lagi' });
    this.retryBtn.addEventListener('click', onRetry);
    this.replayBtn = el('button', { className: 'nr-btn', type: 'button', textContent: 'Tonton ulang' });
    this.replayBtn.addEventListener('click', onReplay);
    this.menuBtn = el('button', { className: 'nr-btn', type: 'button', textContent: 'Kembali ke Menu' });
    this.menuBtn.addEventListener('click', onMenu);
    this.result = el('div', { className: 'nr-overlay', hidden: true }, [
      el('div', { className: 'nr-panel' }, [this.resultTitle, this.resultRows, this.retryBtn, this.replayBtn, this.menuBtn]),
    ]);

    // ---- bilah saat tonton ulang: kembali ke layar hasil ----
    this.replayBack = el('button', { className: 'nr-btn nr-primary', type: 'button', textContent: 'Kembali ke hasil' });
    this.replayBack.addEventListener('click', onReplayExit);
    this.replayBar = el('div', { className: 'nr-replay', hidden: true }, [
      el('span', { textContent: 'Tonton ulang lap terakhir' }),
      this.replayBack,
    ]);

    // ---- tombol jeda dan panel jeda ----
    this.pauseBtn = el('button', { className: 'nr-pausebtn', type: 'button', hidden: true }, [el('span'), el('span')]);
    this.pauseBtn.setAttribute('aria-label', 'Jeda');
    this.pauseBtn.title = 'Jeda (Esc)';
    this.pauseBtn.addEventListener('click', () => {
      this.pauseBtn.blur(); // supaya Spasi (rem) tidak menekan tombol ini lagi
      onPause();
    });
    this.resumeBtn = el('button', { className: 'nr-btn nr-primary', type: 'button', textContent: 'Lanjutkan' });
    this.resumeBtn.addEventListener('click', onResume);
    this.restartBtn = el('button', { className: 'nr-btn', type: 'button', textContent: 'Ulangi Balapan' });
    this.restartBtn.addEventListener('click', onRetry);
    this.quitBtn = el('button', { className: 'nr-btn', type: 'button', textContent: 'Kembali ke Menu' });
    this.quitBtn.addEventListener('click', onMenu);
    this.pause = el('div', { className: 'nr-overlay', hidden: true }, [
      el('div', { className: 'nr-panel' }, [
        el('h2', { textContent: 'Jeda' }),
        this.resumeBtn,
        this.restartBtn,
        this.pauseSoundBtn,
        this.quitBtn,
        ...(touch ? [] : [el('p', { className: 'nr-label', textContent: 'Esc atau P untuk lanjut.' })]),
      ]),
    ]);
    this.pause.setAttribute('role', 'dialog');
    this.pause.setAttribute('aria-label', 'Jeda');

    document.body.append(this.menu, this.graphicsPanel, this.count, this.result, this.replayBar, this.pauseBtn, this.pause);
  }

  // ganti mode di menu: teks pengantar, tombol aktif, dan pilihan tingkat Duel
  setMode(id) {
    this.intro.textContent = MODES[id].intro;
    this.modeButtons.forEach((x, i) => x.setAttribute('aria-pressed', String(MODE_IDS[i] === id)));
    this.duelBox.hidden = id !== 'duel';
  }

  setMuted(muted) {
    const text = `Suara: ${muted ? 'mati' : 'nyala'}`;
    this.soundBtn.textContent = text;
    this.pauseSoundBtn.textContent = text;
  }

  setPauseButton(visible) {
    this.pauseBtn.hidden = !visible;
  }

  showPause() {
    this.pause.hidden = false;
    this.resumeBtn.focus();
  }

  hidePause() {
    this.pause.hidden = true;
  }

  setBest(best) {
    this.bestText.textContent = formatTime(best);
  }

  showMenu(best) {
    this.setBest(best);
    this.menu.hidden = false;
    this.startBtn.focus();
  }

  hideMenu() {
    this.menu.hidden = true;
    this.graphicsPanel.hidden = true;
  }

  // tampilan tombol grafis dan preset sesuai pengaturan sekarang
  refreshGraphics() {
    const preset = matchPreset(this.graphics);
    this.graphicsBtn.textContent = `Grafis: ${preset ? PRESETS[preset].label : 'Kustom'}`;
    this.presetButtons.forEach((x, i) => x.setAttribute('aria-pressed', String(PRESET_IDS[i] === preset)));
    this.effectButtons.forEach((x, i) => {
      const { key, label } = EFFECTS[i];
      const on = this.graphics[key];
      x.textContent = `${label}: ${on ? 'nyala' : 'mati'}`;
      x.setAttribute('aria-pressed', String(on));
    });
  }

  // dipanggil dari tombol grafis: simpan, perbarui tampilan, lalu terapkan ke render
  changeGraphics(s) {
    this.graphics = { ao: s.ao, bloom: s.bloom, reflection: s.reflection, partikel: s.partikel };
    saveGraphics(this.graphics);
    this.refreshGraphics();
    this.onGraphicsChange(this.graphics);
  }

  showGraphics() {
    this.graphicsPanel.hidden = false;
    this.presetButtons[0].focus();
  }

  hideGraphics() {
    this.graphicsPanel.hidden = true;
    this.graphicsBtn.focus();
  }

  setCountdown(text) {
    this.count.hidden = text == null;
    this.count.textContent = text ?? '';
  }

  showResult({ mode = 'balapan', place, total, raceTime, bestRaceLap, best, newRecord, ghostTime = null, newGhost = false }) {
    if (mode === 'timetrial') this.resultTitle.textContent = 'Selesai!';
    else if (mode === 'duel') this.resultTitle.textContent = place === 1 ? 'Menang!' : 'Kalah';
    else this.resultTitle.textContent = place === 1 ? 'Juara 1!' : `Posisi ${place} dari ${total}`;
    this.resultRows.innerHTML = '';
    const rows = [
      ['Waktu total', formatTime(raceTime)],
      ['Lap tercepat balapan', formatTime(bestRaceLap)],
      ['Rekor lap', formatTime(best)],
      ...(mode === 'timetrial' ? [['Ghost', formatTime(ghostTime)]] : []),
    ];
    for (const [label, value] of rows) {
      this.resultRows.append(el('div', { className: 'nr-row' }, [el('span', { textContent: label }), el('span', { textContent: value })]));
    }
    if (newRecord) this.resultRows.append(el('p', { className: 'nr-good', textContent: 'Rekor lap baru!' }));
    if (newGhost) this.resultRows.append(el('p', { className: 'nr-good', textContent: 'Ghost baru tersimpan!' }));
    this.result.hidden = false;
    this.retryBtn.focus();
  }

  hideResult() {
    this.result.hidden = true;
  }

  showReplay() {
    this.replayBar.hidden = false;
    this.replayBack.focus();
  }

  hideReplay() {
    this.replayBar.hidden = true;
  }
}

// Garasi: layar upgrade mobil pemain dan pembelian model yang terkunci.
import { MODELS, MODEL_IDS } from './models.js';
import { UPGRADES, MAX_LEVEL, RALLY_PRICE, upgradeCost, level, isOwned } from './progres.js';

function el(tag, props = {}, children = []) {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...children);
  return n;
}

export class Garage {
  constructor({ onBuy, onUnlock, onReset }) {
    this.onBuy = onBuy;
    this.onUnlock = onUnlock;
    this.onReset = onReset;
    this.model = 'sport';
    this.progres = null;

    this.tabs = MODEL_IDS.map((id) => {
      const b = el('button', { className: 'nr-btn', type: 'button' });
      b.addEventListener('click', () => {
        this.model = id;
        this.render();
      });
      return b;
    });
    this.koinText = el('p', { className: 'nr-label' });
    this.body = el('div', {});
    this.done = el('button', { className: 'nr-btn nr-primary', type: 'button', textContent: 'Selesai' });
    this.done.addEventListener('click', () => this.close());
    this.resetBtn = el('button', { className: 'nr-btn', type: 'button', textContent: 'Reset progres' });
    this.resetBtn.addEventListener('click', () => {
      if (window.confirm('Reset semua koin, upgrade, dan model yang sudah dibuka? Tidak bisa dibatalkan.')) this.onReset();
    });

    this.panel = el('div', { className: 'nr-overlay', hidden: true }, [
      el('div', { className: 'nr-panel' }, [
        el('h2', { textContent: 'Garasi' }),
        this.koinText,
        el('div', { className: 'nr-group' }, this.tabs),
        this.body,
        el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;margin-top:12px' }, [this.resetBtn, this.done]),
      ]),
    ]);
    this.panel.setAttribute('role', 'dialog');
    this.panel.setAttribute('aria-label', 'Garasi');
    this.panel.addEventListener('keydown', (e) => {
      if (e.code !== 'Escape') return;
      e.stopPropagation(); // Esc di sini menutup garasi, tidak menjeda balapan
      this.close();
    });
  }

  open(progres, model) {
    this.progres = progres;
    if (model) this.model = model;
    this.panel.hidden = false;
    this.render();
    this.done.focus();
  }

  close() {
    this.panel.hidden = true;
  }

  refresh(progres) {
    this.progres = progres;
    if (!this.panel.hidden) this.render();
  }

  render() {
    const p = this.progres;
    this.koinText.textContent = `Koin: ${p.koin}`;
    this.tabs.forEach((b, i) => {
      const id = MODEL_IDS[i];
      b.textContent = MODELS[id].label + (isOwned(p, id) ? '' : ' (terkunci)');
      b.setAttribute('aria-pressed', String(id === this.model));
    });

    const id = this.model;
    this.body.innerHTML = '';
    this.body.append(el('p', { className: 'nr-label', textContent: MODELS[id].blurb }));
    if (!isOwned(p, id)) {
      const btn = el('button', {
        className: 'nr-btn nr-primary',
        type: 'button',
        textContent: `Buka ${MODELS[id].label} (${RALLY_PRICE} koin)`,
        disabled: p.koin < RALLY_PRICE,
      });
      btn.addEventListener('click', () => this.onUnlock(id));
      this.body.append(btn);
      return;
    }
    for (const u of UPGRADES) {
      const lv = level(p, id, u.key);
      const maxed = lv >= MAX_LEVEL;
      const cost = upgradeCost(lv);
      const btn = el('button', {
        className: 'nr-btn',
        type: 'button',
        textContent: maxed ? 'Maks' : `Tingkatkan (${cost} koin)`,
        disabled: maxed || p.koin < cost,
      });
      btn.addEventListener('click', () => this.onBuy(id, u.key));
      this.body.append(el('div', { className: 'nr-row' }, [el('span', { textContent: `${u.label} ${lv}/${MAX_LEVEL}` }), btn]));
    }
  }
}

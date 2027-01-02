import { touchState, pressItem } from './input.js';

const CSS = `
.nr-touch{position:fixed;left:0;right:0;bottom:0;display:flex;justify-content:space-between;align-items:flex-end;
  padding:16px;padding-bottom:max(16px,env(safe-area-inset-bottom));pointer-events:none;z-index:5}
.nr-touch[hidden]{display:none}
.nr-tgroup{display:flex;gap:12px;align-items:flex-end}
.nr-tgroup.nr-col{flex-direction:column}
.nr-tbtn{pointer-events:auto;width:84px;height:84px;border-radius:50%;border:2px solid rgba(255,255,255,.55);
  background:rgba(255,255,255,.18);color:#fff;font:800 17px system-ui,sans-serif;letter-spacing:.5px;
  touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent}
.nr-tbtn.nr-big{width:104px;height:104px;font-size:20px}
.nr-tbtn.nr-on{background:rgba(230,57,70,.8);border-color:#fff}
.nr-tbtn.nr-item{width:64px;height:64px;font-size:14px}
`;

// Tombol di layar untuk HP: kiri/kanan di kiri bawah, GAS dan REM di kanan bawah, ITEM di atas keduanya.
// Pakai pointer events, jadi banyak jari sekaligus bisa (belok sambil gas).
export class TouchControls {
  constructor() {
    this.enabled = window.matchMedia('(pointer: coarse)').matches;
    this.wanted = false;

    document.head.append(Object.assign(document.createElement('style'), { textContent: CSS }));

    const left = this.button('◀', 'left', 'Belok kiri');
    const right = this.button('▶', 'right', 'Belok kanan');
    const gas = this.button('GAS', 'up', 'Gas', true);
    const brake = this.button('REM', 'down', 'Rem dan mundur');

    this.root = document.createElement('div');
    this.root.className = 'nr-touch';
    this.root.hidden = true;
    const steerGroup = document.createElement('div');
    steerGroup.className = 'nr-tgroup';
    steerGroup.append(left, right);
    const pedalGroup = document.createElement('div');
    pedalGroup.className = 'nr-tgroup nr-col';
    pedalGroup.append(this.itemButton(), gas, brake);
    this.root.append(steerGroup, pedalGroup);
    document.body.append(this.root);

    // laptop layar sentuh: tombol muncul saat layar pertama kali disentuh
    window.addEventListener(
      'touchstart',
      () => {
        this.enabled = true;
        this.apply();
      },
      { once: true, passive: true }
    );
    window.addEventListener('blur', () => this.release());
    document.addEventListener('visibilitychange', () => this.release());
  }

  button(label, key, aria, big = false) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'nr-tbtn' + (big ? ' nr-big' : '');
    b.textContent = label;
    b.setAttribute('aria-label', aria);
    const set = (on) => {
      touchState[key] = on;
      b.classList.toggle('nr-on', on);
    };
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      b.setPointerCapture(e.pointerId);
      set(true);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      b.addEventListener(type, () => set(false));
    }
    b.addEventListener('contextmenu', (e) => e.preventDefault());
    this.buttons = this.buttons || [];
    this.buttons.push([b, key]);
    return b;
  }

  // tombol item: satu tekan = pakai item (tidak ditahan seperti GAS dan REM)
  itemButton() {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'nr-tbtn nr-item';
    b.textContent = 'ITEM';
    b.setAttribute('aria-label', 'Pakai item');
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      pressItem();
    });
    b.addEventListener('contextmenu', (e) => e.preventDefault());
    return b;
  }

  release() {
    for (const [b, key] of this.buttons) {
      touchState[key] = false;
      b.classList.remove('nr-on');
    }
  }

  setVisible(visible) {
    this.wanted = visible;
    if (!visible) this.release();
    this.apply();
  }

  apply() {
    this.root.hidden = !(this.enabled && this.wanted);
  }
}

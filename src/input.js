// Baca keyboard (panah atau WASD, spasi = rem) dan tombol sentuh.
const keys = new Set();

// diisi oleh tombol di layar (touch.js)
export const touchState = { up: false, down: false, left: false, right: false };

window.addEventListener('keydown', (e) => {
  keys.add(e.code);
  if (e.target instanceof HTMLButtonElement) return; // biarkan tombol menu bekerja
  if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => keys.clear());

export function readInput() {
  const up = keys.has('ArrowUp') || keys.has('KeyW') || touchState.up;
  const down = keys.has('ArrowDown') || keys.has('KeyS') || touchState.down;
  const left = keys.has('ArrowLeft') || keys.has('KeyA') || touchState.left;
  const right = keys.has('ArrowRight') || keys.has('KeyD') || touchState.right;
  return {
    throttle: (up ? 1 : 0) - (down ? 1 : 0),
    steer: (left ? 1 : 0) - (right ? 1 : 0),
    brake: keys.has('Space'),
  };
}

// lepas semua tombol (dipakai saat jeda, supaya mobil tidak jalan sendiri setelah lanjut)
export function clearInput() {
  keys.clear();
  for (const k of Object.keys(touchState)) touchState[k] = false;
}

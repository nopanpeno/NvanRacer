// Baca keyboard. Panah atau WASD. Spasi = rem.
const keys = new Set();

window.addEventListener('keydown', (e) => {
  keys.add(e.code);
  if (e.target instanceof HTMLButtonElement) return; // biarkan tombol menu bekerja
  if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => keys.clear());

export function readInput() {
  const up = keys.has('ArrowUp') || keys.has('KeyW');
  const down = keys.has('ArrowDown') || keys.has('KeyS');
  const left = keys.has('ArrowLeft') || keys.has('KeyA');
  const right = keys.has('ArrowRight') || keys.has('KeyD');
  return {
    throttle: (up ? 1 : 0) - (down ? 1 : 0),
    steer: (left ? 1 : 0) - (right ? 1 : 0),
    brake: keys.has('Space'),
  };
}

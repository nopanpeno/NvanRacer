// Pengaturan grafis yang dipakai tekstur. Diisi main.js sesuai kemampuan kartu grafis.
export const gfx = { anisotropy: 1 };

export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

export const hex = (n) => '#' + n.toString(16).padStart(6, '0');

// Buang geometri, material, dan tekstur sebuah pohon objek (dipakai saat ganti map atau model).
// Material dan tekstur sering dipakai bersama banyak mesh, jadi tiap benda dibuang sekali saja.
export function disposeTree(root) {
  const done = new Set();
  const once = (thing) => {
    if (!thing || done.has(thing)) return;
    done.add(thing);
    thing.dispose();
  };
  root.traverse((o) => {
    // InstancedMesh punya buffer matriks dan warna sendiri. Buffer itu hanya dibuang lewat dispose() objeknya.
    if (o.isInstancedMesh) o.dispose();
    once(o.geometry);
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of mats) {
      once(m.map);
      once(m.emissiveMap);
      once(m.bumpMap);
      once(m.roughnessMap);
      once(m);
    }
  });
}

import * as THREE from 'three';

// Dua model mobil, dibuat dari bentuk sederhana (tanpa file model).
// Depan mobil = arah -Z. Lebar = sumbu X. Tinggi = sumbu Y.

const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.1, ...o });

const GLASS = () => mat(0x101c2a, { roughness: 0.15, metalness: 0.5 });
const DARK = () => mat(0x15181b, { roughness: 0.8 });
const CHROME = () => mat(0xd5dbe0, { roughness: 0.3, metalness: 0.4 });
const TIRE = () => mat(0x0c0c0d, { roughness: 0.95 });
const HEADLIGHT = () => mat(0xfff2c2, { emissive: 0xffe9a0, emissiveIntensity: 1.2 });
// lampu belakang: redup biasa, terang saat rem (diatur car.js lewat `brakeLights`)
export const TAIL_IDLE = 0.35;
export const TAIL_BRAKE = 3.2;
const TAILLIGHT = (list) => {
  const m = mat(0x8a0000, { emissive: 0xff1a1a, emissiveIntensity: TAIL_IDLE });
  list.push(m);
  return m;
};
// cat mobil: ada lapisan clear coat, jadi ada kilau dan pantulan.
// Tepi yang miring terhadap kamera diberi sedikit cahaya biru (fresnel rim) supaya siluet mobil lebih terbaca.
const paintOf = (color) => {
  const m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.4, metalness: 0.2, clearcoat: 0.9, clearcoatRoughness: 0.12 });
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `#include <opaque_fragment>
  float rim = pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 3.0);
  gl_FragColor.rgb += rim * vec3(0.55, 0.7, 0.95) * 0.18;`
    );
  };
  return m;
};

function box(w, h, d, material, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  return m;
}

// lampu dan spion: bentuk kapsul halus (elipsoid), bukan balok
function lamp(w, h, d, material, x, y, z) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), material);
  m.scale.set(w / 2, h / 2, d / 2);
  m.position.set(x, y, z);
  return m;
}

// Badan dari siluet samping: titik [z, y], ditarik selebar `width`.
// Tepinya dibulatkan (bevel) supaya cahaya jatuh halus, tidak seperti balok.
const EDGE = 0.045;
function profile(points, width, material) {
  const shape = new THREE.Shape();
  points.forEach(([z, y], i) => (i ? shape.lineTo(z, y) : shape.moveTo(z, y)));
  const depth = width - 2 * EDGE;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: EDGE,
    bevelSize: EDGE * 0.9,
    bevelSegments: 3,
    curveSegments: 4,
  });
  geo.translate(0, 0, -depth / 2); // pusatkan lebar di sumbu Z sebelum diputar
  geo.rotateY(-Math.PI / 2);
  return new THREE.Mesh(geo, material);
}

// Roda: pivot (belok) > spin (putar). Velg lima sisi supaya putarannya terlihat.
function wheel({ r, w, rim = 0xc9d0d6 }, x, y, z, front) {
  const pivot = new THREE.Group();
  pivot.position.set(x, y, z);
  const spin = new THREE.Group();
  const tire = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 28), TIRE());
  tire.rotation.z = Math.PI / 2;
  const rimMesh = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.6, r * 0.6, w + 0.03, 5), mat(rim, { roughness: 0.35, metalness: 0.4 }));
  rimMesh.rotation.z = Math.PI / 2;
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.16, r * 0.16, w + 0.06, 8), DARK());
  hub.rotation.z = Math.PI / 2;
  spin.add(tire, rimMesh, hub);
  pivot.add(spin);
  return { pivot, spin, r, front };
}

// ---------------- SPORT: coupe dua pintu, sayap belakang ----------------
function buildSport(color) {
  const group = new THREE.Group();
  const paint = paintOf(color);
  const dark = DARK();
  const glass = GLASS();
  const brakeLights = [];

  // badan bawah dan kabin
  group.add(
    profile(
      [[1.8, 0.3], [1.8, 0.62], [1.74, 0.72], [1.5, 0.79], [1.1, 0.83], [0.95, 0.84], [-0.9, 0.84], [-1.5, 0.8], [-1.78, 0.7], [-1.86, 0.55], [-1.86, 0.32]],
      1.8,
      paint
    )
  );
  // kaca depan melengkung ke atap, bukan trapesium
  group.add(
    profile([[0.95, 0.83], [0.7, 1.1], [0.5, 1.25], [0.2, 1.29], [-0.3, 1.29], [-0.65, 1.2], [-0.95, 0.83]], 1.5, glass)
  );
  group.add(box(1.52, 0.05, 0.92, paint, 0, 1.29, 0.1)); // atap

  // garis balap di kap dan bagasi
  group.add(box(0.28, 0.02, 0.85, mat(0xf5f5f5), 0, 0.845, -1.3));
  group.add(box(0.28, 0.02, 0.8, mat(0xf5f5f5), 0, 0.845, 1.4));

  // lampu depan dan belakang
  for (const s of [-1, 1]) {
    group.add(lamp(0.42, 0.14, 0.08, HEADLIGHT(), 0.6 * s, 0.52, -1.84));
    group.add(lamp(0.46, 0.13, 0.08, TAILLIGHT(brakeLights), 0.6 * s, 0.62, 1.81));
  }
  group.add(box(1.3, 0.14, 0.07, dark, 0, 0.36, -1.86)); // gril bawah
  group.add(box(1.6, 0.12, 0.08, dark, 0, 0.34, 1.82)); // bumper belakang
  for (const s of [-1, 1]) {
    group.add(box(0.07, 0.1, 2.3, dark, 0.9 * s, 0.32, 0)); // rok samping
    group.add(lamp(0.2, 0.12, 0.16, paint, 0.98 * s, 0.98, -0.8)); // spion
    const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.2, 10), CHROME());
    ex.rotation.x = Math.PI / 2;
    ex.position.set(0.4 * s, 0.33, 1.88);
    group.add(ex);
  }

  // sayap belakang
  group.add(box(1.75, 0.06, 0.38, dark, 0, 1.05, 1.62));
  for (const s of [-1, 1]) {
    group.add(box(0.06, 0.24, 0.12, dark, 0.6 * s, 0.93, 1.62));
    group.add(box(0.05, 0.14, 0.4, paint, 0.9 * s, 1.07, 1.62)); // ujung sayap
  }

  const spec = { r: 0.37, w: 0.3 };
  const wheels = [
    wheel(spec, -0.93, 0.37, -1.15, true),
    wheel(spec, 0.93, 0.37, -1.15, true),
    wheel(spec, -0.93, 0.37, 1.15, false),
    wheel(spec, 0.93, 0.37, 1.15, false),
  ];
  wheels.forEach((w) => group.add(w.pivot));
  return { group, wheels, brakeLights };
}

// ---------------- FORMULA: roda terbuka, sayap depan dan belakang ----------------
function buildFormula(color) {
  const group = new THREE.Group();
  const paint = paintOf(color);
  const dark = DARK();
  const white = mat(0xf2f2f2);
  const brakeLights = [];

  // badan utama dengan hidung runcing
  group.add(
    profile(
      [[1.65, 0.3], [1.65, 0.6], [1.5, 0.7], [1.0, 0.8], [0.6, 0.86], [-0.3, 0.8], [-1.0, 0.62], [-1.8, 0.5], [-2.1, 0.44], [-2.16, 0.32]],
      0.8,
      paint
    )
  );
  group.add(box(0.2, 0.02, 1.2, white, 0, 0.87, -1.4)); // garis putih di hidung

  // pod samping dan lubang udara
  for (const s of [-1, 1]) {
    group.add(box(0.5, 0.42, 1.7, paint, 0.62 * s, 0.52, 0.2));
    group.add(box(0.42, 0.28, 0.06, dark, 0.62 * s, 0.56, -0.66));
    group.add(box(0.5, 0.05, 0.9, dark, 0.62 * s, 0.3, 0.2)); // lantai
  }

  // kokpit, helm, halo, kotak udara
  group.add(box(0.5, 0.12, 0.8, dark, 0, 0.88, -0.05));
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 10), mat(0xffd23f, { roughness: 0.3 }));
  helmet.position.set(0, 1.0, 0.05);
  group.add(helmet);
  group.add(box(0.36, 0.5, 0.42, paint, 0, 1.02, 0.62)); // kotak udara
  group.add(box(0.5, 0.045, 0.045, dark, 0, 1.22, -0.42)); // halo
  for (const s of [-1, 1]) group.add(box(0.045, 0.3, 0.045, dark, 0.22 * s, 1.07, -0.18));
  group.add(box(0.045, 0.3, 0.045, dark, 0, 1.07, -0.5));

  // sayap depan
  group.add(box(2.1, 0.05, 0.6, dark, 0, 0.2, -1.95));
  group.add(box(1.2, 0.04, 0.4, paint, 0, 0.28, -1.8));
  for (const s of [-1, 1]) group.add(box(0.05, 0.24, 0.68, paint, 1.05 * s, 0.3, -1.95));

  // sayap belakang
  group.add(box(1.7, 0.06, 0.5, dark, 0, 1.18, 1.72));
  group.add(box(1.5, 0.05, 0.3, paint, 0, 0.98, 1.85));
  group.add(box(0.1, 0.6, 0.12, dark, 0, 0.9, 1.55));
  for (const s of [-1, 1]) group.add(box(0.05, 0.55, 0.62, paint, 0.85 * s, 1.0, 1.75));
  group.add(lamp(0.3, 0.1, 0.08, TAILLIGHT(brakeLights), 0, 0.5, 1.68));
  // lampu rem kedua di sayap belakang, supaya kelihatan dari kamera di belakang
  group.add(lamp(0.9, 0.06, 0.08, TAILLIGHT(brakeLights), 0, 1.12, 1.99));

  // roda terbuka + lengan suspensi
  const front = { r: 0.4, w: 0.38, rim: 0xe6c200 };
  const rear = { r: 0.46, w: 0.52, rim: 0xe6c200 };
  const wheels = [
    wheel(front, -1.02, 0.4, -1.35, true),
    wheel(front, 1.02, 0.4, -1.35, true),
    wheel(rear, -1.0, 0.46, 1.2, false),
    wheel(rear, 1.0, 0.46, 1.2, false),
  ];
  wheels.forEach((w) => group.add(w.pivot));
  for (const s of [-1, 1]) {
    group.add(box(0.7, 0.04, 0.05, dark, 0.7 * s, 0.42, -1.35));
    group.add(box(0.7, 0.04, 0.05, dark, 0.7 * s, 0.48, 1.2));
  }
  return { group, wheels, brakeLights };
}

// Rally: sport yang lebih tinggi dan kokoh. Lebih kuat belok, tapi lebih lambat di lurusan
function buildRally(color) {
  const r = buildSport(color);
  r.group.scale.set(1.03, 1.14, 1.03);
  return r;
}

export const MODELS = {
  sport: {
    label: 'Sport',
    blurb: 'Seimbang dan mudah dikendalikan.',
    handling: { maxSpeed: 40, accel: 25, brake: 50, drag: 8, turn: 2.2 },
    build: buildSport,
  },
  formula: {
    label: 'Formula',
    blurb: 'Lebih kencang dan gesit di lurusan, tapi lebih sulit belok.',
    handling: { maxSpeed: 43, accel: 29, brake: 55, drag: 7, turn: 1.95 },
    build: buildFormula,
  },
  rally: {
    label: 'Rally',
    blurb: 'Lebih tinggi dan kuat belok, tapi lebih lambat di lurusan. Harus dibeli di garasi.',
    handling: { maxSpeed: 38, accel: 27, brake: 50, drag: 9, turn: 2.35 },
    build: buildRally,
  },
};

export const MODEL_IDS = Object.keys(MODELS);

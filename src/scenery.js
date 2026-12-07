import * as THREE from 'three';

// Suasana tiap map: tanah, pohon, batu, kaktus, gedung, lampu, langit.
// Semua dibuat dari bentuk sederhana dan InstancedMesh (satu gambar per jenis benda).
// Acak memakai benih tetap, jadi map selalu tampil sama.

const WALL_GAP = 1.2; // jarak aman benda dari tepi tembok

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function distToTrack(track, x, z, stopBelow = 0) {
  let best = Infinity;
  for (let i = 0; i < track.count; i++) {
    const p = track.points[i];
    const d = (p.x - x) ** 2 + (p.z - z) ** 2;
    if (d < best) {
      best = d;
      if (best < stopBelow * stopBelow) return Math.sqrt(best);
    }
  }
  return Math.sqrt(best);
}

function bounds(track, margin) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const p of track.points) {
    x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x);
    z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z);
  }
  return { x0: x0 - margin, x1: x1 + margin, z0: z0 - margin, z1: z1 + margin };
}

// titik acak di sekitar trek, tidak menutupi jalan dan tidak saling tindih
function scatter(track, rand, count, { clear, radius = () => 0, margin = 110 }) {
  const b = bounds(track, margin);
  const edge = track.halfWidth + WALL_GAP;
  const out = [];
  for (let tries = 0; out.length < count && tries < count * 40; tries++) {
    const x = b.x0 + rand() * (b.x1 - b.x0);
    const z = b.z0 + rand() * (b.z1 - b.z0);
    const r = radius();
    const need = edge + clear + r;
    if (distToTrack(track, x, z, need) < need) continue;
    if (out.some((o) => (o.x - x) ** 2 + (o.z - z) ** 2 < (o.r + r + 2) ** 2)) continue;
    out.push({ x, z, r });
  }
  return out;
}

const IDENT = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3();
const _a = new THREE.Matrix4();
const _b = new THREE.Matrix4();

// parts: [{ geo, mat, local?: Matrix4, palette?: Color[] }], placements: [{ x, z, y?, rot?, s?, sx?, sy?, sz?, tint? }]
function instance(group, parts, placements) {
  if (!placements.length) return;
  for (const part of parts) {
    const mesh = new THREE.InstancedMesh(part.geo, part.mat, placements.length);
    placements.forEach((pl, i) => {
      _q.setFromEuler(_e.set(0, pl.rot ?? 0, 0));
      _v.set(pl.x, pl.y ?? 0, pl.z);
      _s.set(pl.sx ?? pl.s ?? 1, pl.sy ?? pl.s ?? 1, pl.sz ?? pl.s ?? 1);
      _a.compose(_v, _q, _s);
      _b.multiplyMatrices(_a, part.local ?? IDENT);
      mesh.setMatrixAt(i, _b);
      if (part.palette) mesh.setColorAt(i, part.palette[Math.floor((pl.tint ?? 0) * part.palette.length) % part.palette.length]);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    group.add(mesh);
  }
}

const local = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) =>
  new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(sx, sy, sz)
  );

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, metalness: 0, flatShading: true, ...o });
const colors = (list) => list.map((c) => new THREE.Color(c));

// ---------------- tiap tema ----------------

function trees(group, track, rand) {
  const spots = scatter(track, rand, 170, { clear: 5, radius: () => 1.6 });
  const pl = spots.map((o) => ({ x: o.x, z: o.z, s: 0.8 + rand() * 0.9, rot: rand() * 6.28, tint: rand() }));
  instance(group, [
    { geo: new THREE.CylinderGeometry(0.25, 0.35, 1.6, 6), mat: std(0x6b4a2b), local: local(0, 0.8, 0) },
    { geo: new THREE.ConeGeometry(1.8, 3.2, 7), mat: std(0xffffff), local: local(0, 3.0, 0), palette: colors([0x2f6b34, 0x377a3a, 0x285c2e]) },
    { geo: new THREE.ConeGeometry(1.4, 2.6, 7), mat: std(0xffffff), local: local(0, 4.7, 0), palette: colors([0x38803c, 0x2f6b34, 0x41914a]) },
  ], pl);
}

function desert(group, track, rand) {
  // batu
  const rocks = scatter(track, rand, 110, { clear: 3, radius: () => 1 + rand() * 2.8 });
  instance(group, [
    { geo: new THREE.IcosahedronGeometry(1, 0), mat: std(0xffffff), local: local(0, 0.3, 0, 0, 0, 0, 1, 0.65, 1), palette: colors([0x9c7a54, 0xb08a5e, 0x84694a, 0xa5855f]) },
  ], rocks.map((o) => ({ x: o.x, z: o.z, s: o.r, rot: rand() * 6.28, tint: rand() })));

  // kaktus
  const cacti = scatter(track, rand, 90, { clear: 4, radius: () => 1.6 });
  const green = std(0x3f7f3a);
  instance(group, [
    { geo: new THREE.CylinderGeometry(0.35, 0.4, 3.2, 7), mat: green, local: local(0, 1.6, 0) },
    { geo: new THREE.CylinderGeometry(0.2, 0.2, 1.0, 6), mat: green, local: local(0.65, 1.5, 0, 0, 0, Math.PI / 2) },
    { geo: new THREE.CylinderGeometry(0.2, 0.2, 1.3, 6), mat: green, local: local(1.15, 2.05, 0) },
    { geo: new THREE.CylinderGeometry(0.2, 0.2, 0.9, 6), mat: green, local: local(-0.6, 1.0, 0, 0, 0, Math.PI / 2) },
    { geo: new THREE.CylinderGeometry(0.2, 0.2, 1.1, 6), mat: green, local: local(-1.05, 1.5, 0) },
  ], cacti.map((o) => ({ x: o.x, z: o.z, s: 0.8 + rand() * 0.8, rot: rand() * 6.28 })));

  // bukit batu besar di kejauhan
  const bb = bounds(track, 0);
  const cx = (bb.x0 + bb.x1) / 2, cz = (bb.z0 + bb.z1) / 2;
  let R = 0;
  for (const p of track.points) R = Math.max(R, Math.hypot(p.x - cx, p.z - cz));
  const mesas = [];
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2 + rand() * 0.2;
    const d = R + 60 + rand() * 70;
    mesas.push({ x: cx + Math.cos(a) * d, z: cz + Math.sin(a) * d, sx: 22 + rand() * 22, sz: 22 + rand() * 22, sy: 30 + rand() * 45, rot: rand() * 6.28, tint: rand() });
  }
  instance(group, [
    { geo: new THREE.CylinderGeometry(0.75, 1, 1, 7), mat: std(0xffffff), local: local(0, 0.5, 0), palette: colors([0xc8743a, 0xb5632f, 0xd98a4a]) },
  ], mesas);
}

function windowTexture(rand) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, 128, 128);
  const lit = ['#ffe9a8', '#ffd27a', '#9fdcff', '#ffffff'];
  // 4 x 4 jendela. Baris paling bawah dan kolom paling kiri dibiarkan gelap
  // supaya titik (0,0) hitam (dipakai untuk atap).
  for (let r = 0; r < 4; r++) {
    for (let k = 0; k < 4; k++) {
      if (r === 3 || k === 0) continue;
      if (rand() < 0.55) {
        g.fillStyle = lit[Math.floor(rand() * lit.length)];
        g.fillRect(k * 32 + 6, r * 32 + 6, 20, 18);
      }
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function buildingGeometry(w, h, d) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.attributes.uv;
  // urutan sisi BoxGeometry: +x, -x, +y, -y, +z, -z (masing-masing 4 titik)
  const sizes = [d, d, 0, 0, w, w];
  for (let face = 0; face < 6; face++) {
    for (let k = 0; k < 4; k++) {
      const i = face * 4 + k;
      if (face === 2 || face === 3) {
        uv.setXY(i, 0, 0); // atap dan dasar: hitam
      } else {
        uv.setXY(i, uv.getX(i) * (sizes[face] / 16), uv.getY(i) * (h / 16));
      }
    }
  }
  geo.translate(0, h / 2, 0);
  return geo;
}

function city(group, track, rand) {
  const textures = [windowTexture(rand), windowTexture(rand), windowTexture(rand)];
  const mats = textures.map(
    (t, i) => new THREE.MeshStandardMaterial({ color: [0x161b2b, 0x1b2236, 0x12192a][i], emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.9, roughness: 0.9 })
  );

  const spots = scatter(track, rand, 130, { clear: 5, radius: () => 7 + rand() * 7, margin: 90 });
  for (const o of spots) {
    const w = o.r * 1.5 + 4, d = o.r * 1.4 + 4, h = 18 + rand() * 75;
    const m = new THREE.Mesh(buildingGeometry(w, h, d), mats[Math.floor(rand() * mats.length)]);
    m.position.set(o.x, 0, o.z);
    m.rotation.y = rand() * 0.3 - 0.15;
    group.add(m);
  }

  // lampu jalan di kedua sisi
  const lamps = [];
  const off = track.halfWidth + 2.4;
  for (let i = 0; i < track.count; i += 12) {
    const p = track.points[i], l = track.lefts[i];
    for (const side of [1, -1]) lamps.push({ x: p.x + l.x * off * side, z: p.z + l.z * off * side });
  }
  instance(group, [
    { geo: new THREE.CylinderGeometry(0.12, 0.16, 6.6, 6), mat: std(0x2a2f3a), local: local(0, 3.3, 0) },
    { geo: new THREE.SphereGeometry(0.5, 8, 6), mat: new THREE.MeshBasicMaterial({ color: 0xffe9a8 }), local: local(0, 6.7, 0) },
  ], lamps);
}

// bintang, bulan, dan matahari ikut kamera supaya terasa jauh tak terhingga
function sky(kind, rand) {
  const g = new THREE.Group();
  if (kind === 'city') {
    const n = 420;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = rand() * Math.PI * 2;
      const el = 0.12 + rand() * 1.3;
      pos[i * 3] = Math.cos(a) * Math.cos(el) * 380;
      pos[i * 3 + 1] = Math.sin(el) * 380;
      pos[i * 3 + 2] = Math.sin(a) * Math.cos(el) * 380;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.add(new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, fog: false })));
    const moon = new THREE.Mesh(new THREE.SphereGeometry(16, 16, 12), new THREE.MeshBasicMaterial({ color: 0xf2f4ff, fog: false }));
    moon.position.set(-170, 170, -300);
    g.add(moon);
  } else if (kind === 'desert') {
    const sun = new THREE.Mesh(new THREE.SphereGeometry(26, 16, 12), new THREE.MeshBasicMaterial({ color: 0xfff1c9, fog: false }));
    sun.position.set(-190, 120, -300);
    g.add(sun);
  } else {
    return null;
  }
  return g;
}

export function buildScenery(def, track) {
  const rand = mulberry32(def.scenery.length * 9973 + track.count);
  const group = new THREE.Group();

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(1400, 1400),
    new THREE.MeshStandardMaterial({ color: def.theme.ground, roughness: 1 })
  );
  ground.rotation.x = -Math.PI / 2;
  group.add(ground);

  const grid = new THREE.GridHelper(1400, 280, def.theme.grid, def.theme.grid);
  grid.position.y = 0.01;
  group.add(grid);

  if (def.scenery === 'trees') trees(group, track, rand);
  if (def.scenery === 'desert') desert(group, track, rand);
  if (def.scenery === 'city') city(group, track, rand);

  return { group, sky: sky(def.scenery, rand) };
}

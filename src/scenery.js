import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { gfx, makeCanvas, hex } from './util.js';
import { RUNOFF } from './openings.js';
import { addPlanarReflection } from './reflection.js';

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

// titik (x, z) dengan jari-jari r jatuh di ruang kosong celah tembok (bahu jalan dan sekitarnya)?
function inOpening(track, x, z, r) {
  const reach = track.halfWidth + RUNOFF + r + 2;
  for (const s of track.sections) {
    for (let i = s.from; i <= s.to; i++) {
      const p = track.points[i];
      const l = track.lefts[i];
      const dx = x - p.x;
      const dz = z - p.z;
      if (dx * dx + dz * dz > reach * reach) continue;
      if ((dx * l.x + dz * l.z) * s.side > 0) return true; // hanya di sisi yang terbuka
    }
  }
  return false;
}

function bounds(track, margin) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const p of track.points) {
    x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x);
    z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z);
  }
  return { x0: x0 - margin, x1: x1 + margin, z0: z0 - margin, z1: z1 + margin };
}

// titik acak di sekitar trek, tidak menutupi jalan dan tidak saling tindih.
// avoid = lingkaran { x, z, r } yang harus dihindari. maxDist = paling jauh dari trek.
function scatter(track, rand, count, { clear, radius = () => 0, margin = 110, avoid = [], maxDist = Infinity }) {
  const b = bounds(track, margin);
  const edge = track.halfWidth + WALL_GAP;
  const placed = [...avoid];
  const out = [];
  for (let tries = 0; out.length < count && tries < count * 40; tries++) {
    const x = b.x0 + rand() * (b.x1 - b.x0);
    const z = b.z0 + rand() * (b.z1 - b.z0);
    const r = radius();
    const need = edge + clear + r;
    const d = distToTrack(track, x, z, maxDist === Infinity ? need : 0);
    if (d < need || d > maxDist) continue;
    if (inOpening(track, x, z, r)) continue; // celah tembok dibiarkan kosong
    if (placed.some((o) => (o.x - x) ** 2 + (o.z - z) ** 2 < (o.r + r + 2) ** 2)) continue;
    const spot = { x, z, r };
    placed.push(spot);
    out.push(spot);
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

// Gabungkan benda statis yang memakai material sama jadi satu mesh: satu material = satu draw call.
// parts: [{ geo, mat, m? }], m = Matrix4 yang menaruh geo di tempatnya. geo asal tidak diubah (dipakai salinan).
function mergeStatic(parts) {
  const byMat = new Map();
  for (const { geo, mat, m } of parts) {
    const g = geo.clone();
    if (m) g.applyMatrix4(m);
    if (!byMat.has(mat)) byMat.set(mat, []);
    byMat.get(mat).push(g);
  }
  return [...byMat].map(([mat, geos]) => new THREE.Mesh(geos.length === 1 ? geos[0] : mergeGeometries(geos), mat));
}

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, metalness: 0, flatShading: true, ...o });
const colors = (list) => list.map((c) => new THREE.Color(c));

// ---------------- tiap tema ----------------

function trees(group, track, rand, avoid) {
  const taken = [...avoid]; // tiap kelompok menghindari kelompok sebelumnya
  const place = (count, opts) => {
    const spots = scatter(track, rand, count, { ...opts, avoid: taken });
    taken.push(...spots);
    return spots;
  };

  // pinus
  const pines = place(110, { clear: 5, radius: () => 1.6 }).map((o) => ({
    x: o.x, z: o.z, s: 0.8 + rand() * 0.9, rot: rand() * 6.28, tint: rand(),
  }));
  instance(group, [
    { geo: new THREE.CylinderGeometry(0.25, 0.35, 1.6, 6), mat: std(0x6b4a2b), local: local(0, 0.8, 0) },
    { geo: new THREE.ConeGeometry(1.8, 3.2, 7), mat: std(0xffffff), local: local(0, 3.0, 0), palette: colors([0x2f6b34, 0x377a3a, 0x285c2e]) },
    { geo: new THREE.ConeGeometry(1.4, 2.6, 7), mat: std(0xffffff), local: local(0, 4.7, 0), palette: colors([0x38803c, 0x2f6b34, 0x41914a]) },
  ], pines);

  // pohon bulat: batang pendek, tajuk dua gumpal
  const oaks = place(60, { clear: 5, radius: () => 2.4 }).map((o) => ({
    x: o.x, z: o.z, s: 0.8 + rand() * 0.7, rot: rand() * 6.28, tint: rand(),
  }));
  instance(group, [
    { geo: new THREE.CylinderGeometry(0.28, 0.4, 2.2, 6), mat: std(0x5e4127), local: local(0, 1.1, 0) },
    { geo: new THREE.IcosahedronGeometry(2.1, 1), mat: std(0xffffff), local: local(0, 3.6, 0, 0, 0, 0, 1, 0.85, 1), palette: colors([0x4c9a45, 0x5aa84e, 0x429040, 0x6bb55a]) },
    { geo: new THREE.IcosahedronGeometry(1.5, 1), mat: std(0xffffff), local: local(0.9, 4.5, 0.5), palette: colors([0x5aa84e, 0x6bb55a, 0x4c9a45]) },
  ], oaks);

  // semak
  const bushes = place(140, { clear: 2.5, radius: () => 0.9 }).map((o) => ({
    x: o.x, z: o.z, s: 0.7 + rand() * 0.9, rot: rand() * 6.28, tint: rand(),
  }));
  instance(group, [
    { geo: new THREE.IcosahedronGeometry(0.9, 0), mat: std(0xffffff), local: local(0, 0.5, 0, 0, 0, 0, 1, 0.75, 1), palette: colors([0x3f8a3c, 0x4c9a45, 0x35763a]) },
  ], bushes);

  // bunga: gerombolan titik warna di rumput
  const flowers = [];
  for (const c of place(46, { clear: 3, radius: () => 1.6 })) {
    const k = Math.floor(rand() * 4) / 4; // satu warna tiap gerombol
    for (let j = 0; j < 7; j++) {
      const a = rand() * 6.28, d = rand() * 1.6;
      flowers.push({ x: c.x + Math.cos(a) * d, z: c.z + Math.sin(a) * d, s: 0.8 + rand() * 0.5, tint: k + 0.01 });
    }
  }
  instance(group, [
    { geo: new THREE.IcosahedronGeometry(0.2, 0), mat: std(0xffffff, { flatShading: true }), local: local(0, 0.22, 0), palette: colors([0xffffff, 0xffd23f, 0xff6b9a, 0xb28cff]) },
  ], flowers);
}

// kolam kecil: air datar dengan tepi pasir
function ponds(group, track, rand, avoid) {
  const spots = scatter(track, rand, 3, { clear: 10, radius: () => 11 + rand() * 8, margin: 140, avoid });
  const water = new THREE.MeshStandardMaterial({ color: 0x3f93c9, roughness: 0.12, metalness: 0.25 });
  const sand = std(0xc2b280);
  const parts = [];
  for (const o of spots) {
    const squash = 0.65 + rand() * 0.25;
    const rot = rand() * Math.PI;
    parts.push(
      { geo: new THREE.CylinderGeometry(o.r * 1.12, o.r * 1.12, 0.06, 28), mat: sand, m: local(o.x, 0.03, o.z, 0, rot, 0, 1, 1, squash) },
      { geo: new THREE.CylinderGeometry(o.r, o.r, 0.16, 28), mat: water, m: local(o.x, 0.08, o.z, 0, rot, 0, 1, 1, squash) }
    );
  }
  for (const mesh of mergeStatic(parts)) group.add(mesh);
  return spots;
}

// rumput potong bergaris di sisi trek: terasa lebih cepat saat melaju. Pinggir luarnya memudar.
function verge(group, track, th) {
  const W = 64, H = 64;
  const c = makeCanvas(W, H);
  const g = c.getContext('2d');
  g.fillStyle = hex(th.verge[0]);
  g.fillRect(0, 0, W, H / 2);
  g.fillStyle = hex(th.verge[1]);
  g.fillRect(0, H / 2, W, H / 2);
  g.globalCompositeOperation = 'destination-in';
  const fade = g.createLinearGradient(0, 0, W, 0);
  fade.addColorStop(0, 'rgba(0,0,0,1)');
  fade.addColorStop(0.55, 'rgba(0,0,0,0.9)');
  fade.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = fade;
  g.fillRect(0, 0, W, H);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = gfx.anisotropy;
  const mat = new THREE.MeshStandardMaterial({
    map: tex, transparent: true, depthWrite: false, roughness: 1, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });

  const STRIPE = 6;       // lebar satu garis, unit
  const WIDTH = 7;        // lebar pita rumput potong
  const n = track.count;
  for (const side of [1, -1]) {
    const pos = [];
    const uv = [];
    const idx = [];
    let dist = 0;
    for (let i = 0; i <= n; i++) {
      const p = track.points[i % n];
      const l = track.lefts[i % n];
      if (i > 0) dist += p.distanceTo(track.points[(i - 1) % n]);
      // mulai dari luar tembok, atau luar bahu jalan kalau di celah
      const open = track.open[i % n] === side;
      const inner = track.halfWidth + (open ? track.openWidth[i % n] + 0.9 : 1);
      const outer = track.halfWidth + RUNOFF + 0.9 + WIDTH;
      pos.push(p.x + l.x * inner * side, 0.015, p.z + l.z * inner * side, p.x + l.x * outer * side, 0.015, p.z + l.z * outer * side);
      uv.push(0, dist / (STRIPE * 2), 1, dist / (STRIPE * 2));
      if (i < n) {
        const a = i * 2;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    group.add(new THREE.Mesh(geo, mat));
  }
}

// tumpukan ban di sisi luar tikungan tajam
function tireStacks(group, track) {
  const n = track.count;
  const spots = [];
  for (let i = 20; i < n - 20; i += 3) {
    const t0 = track.tangents[i];
    const t1 = track.tangents[(i + 20) % n];
    const turn = Math.acos(Math.max(-1, Math.min(1, t0.x * t1.x + t0.z * t1.z)));
    if (turn < 0.5) continue;
    const l = track.lefts[i];
    const side = t1.x * l.x + t1.z * l.z > 0 ? -1 : 1; // sisi luar tikungan
    if (track.open[i] === side) continue;
    const p = track.points[i];
    const off = track.halfWidth + 1.7;
    spots.push({ x: p.x + l.x * off * side, z: p.z + l.z * off * side });
  }
  const tire = (y, color) => ({
    geo: new THREE.CylinderGeometry(0.55, 0.55, 0.42, 12),
    mat: std(color, { flatShading: false, roughness: 0.8 }),
    local: local(0, y, 0),
  });
  instance(group, [tire(0.21, 0x16181b), tire(0.63, 0xf2f2f2), tire(1.05, 0x16181b)], spots);
}

function desert(group, track, rand, avoid) {
  // batu
  const rocks = scatter(track, rand, 110, { clear: 3, radius: () => 1 + rand() * 2.8, avoid });
  instance(group, [
    { geo: new THREE.IcosahedronGeometry(1, 0), mat: std(0xffffff), local: local(0, 0.3, 0, 0, 0, 0, 1, 0.65, 1), palette: colors([0x9c7a54, 0xb08a5e, 0x84694a, 0xa5855f]) },
  ], rocks.map((o) => ({ x: o.x, z: o.z, s: o.r, rot: rand() * 6.28, tint: rand() })));

  // kaktus
  const cacti = scatter(track, rand, 90, { clear: 4, radius: () => 1.6, avoid });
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

// pantai: laut di sisi kanan trek (x besar), pasir, dan pohon kelapa di sisi daratan
const SAND_X0 = 172; // pasir mulai di luar bahu dan pematang jalan terjauh
const SEA_X = 200;   // garis air
function beach(group, track, rand, avoid, th) {
  // pita pasir antara jalan dan laut
  const sand = new THREE.Mesh(
    new THREE.PlaneGeometry(SEA_X - SAND_X0, 1400),
    new THREE.MeshStandardMaterial({ color: th.sand, roughness: 1 })
  );
  sand.rotation.x = -Math.PI / 2;
  sand.position.set((SEA_X + SAND_X0) / 2, 0.02, 0);
  group.add(sand);

  // laut yang tenang memantulkan langit dan pantai dengan jelas
  const sea = new THREE.Mesh(
    new THREE.PlaneGeometry(1400, 1400),
    addPlanarReflection(new THREE.MeshStandardMaterial({ color: th.sea, roughness: 0.15, metalness: 0.2 }), 1.0)
  );
  sea.rotation.x = -Math.PI / 2;
  sea.position.set(SEA_X + 700, 0.03, 0);
  group.add(sea);

  // pohon kelapa: batang melengkung tipis dan tajuk daun. Hanya di daratan.
  const palms = scatter(track, rand, 120, { clear: 4, radius: () => 2.2, avoid })
    .filter((o) => o.x < SEA_X - 12);
  instance(group, [
    { geo: new THREE.CylinderGeometry(0.22, 0.34, 5.2, 6), mat: std(0x8a6a44), local: local(0, 2.6, 0, 0, 0, 0.12) },
    { geo: new THREE.IcosahedronGeometry(1.7, 0), mat: std(0xffffff), local: local(0, 5.4, 0, 0, 0, 0, 1.4, 0.35, 1.4), palette: colors([0x3f9a4a, 0x4cae58, 0x2f8a40]) },
    { geo: new THREE.IcosahedronGeometry(1.1, 0), mat: std(0xffffff), local: local(0.5, 5.8, 0.2, 0, 0, 0, 1.2, 0.5, 1.2), palette: colors([0x4cae58, 0x3f9a4a]) },
  ], palms.map((o) => ({ x: o.x, z: o.z, s: 0.8 + rand() * 0.5, rot: rand() * 6.28, tint: rand() })));

  // pasir dan batu kecil di tepi pantai
  const rocks = scatter(track, rand, 40, { clear: 3, radius: () => 1 + rand() * 1.6, avoid })
    .filter((o) => o.x < SEA_X - 6);
  instance(group, [
    { geo: new THREE.IcosahedronGeometry(1, 0), mat: std(0xffffff), local: local(0, 0.25, 0, 0, 0, 0, 1, 0.5, 1), palette: colors([0x9c9186, 0xb3a89c, 0x847a70]) },
  ], rocks.map((o) => ({ x: o.x, z: o.z, s: o.r, rot: rand() * 6.28, tint: rand() })));
}

function windowTexture(rand) {
  const c = makeCanvas(128, 128);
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
  t.anisotropy = gfx.anisotropy;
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

function glowTexture() {
  const c = makeCanvas(64, 64);
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 1, 32, 32, 31);
  grad.addColorStop(0, 'rgba(255,255,255,0.75)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.28)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function city(group, track, rand, avoid) {
  const textures = [windowTexture(rand), windowTexture(rand), windowTexture(rand)];
  const mats = textures.map(
    (t, i) => new THREE.MeshStandardMaterial({ color: [0x161b2b, 0x1b2236, 0x12192a][i], emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.9, roughness: 0.35, metalness: 0.3 })
  );

  const spots = scatter(track, rand, 130, { clear: 5, radius: () => 7 + rand() * 7, margin: 90, avoid });
  const trims = [];
  const antennaGeo = new THREE.CylinderGeometry(0.12, 0.2, 1, 6);
  antennaGeo.translate(0, 0.5, 0); // pangkal antena di dasar, tinggi diatur lewat scale
  const antennaMat = std(0x3a404c, { flatShading: false });
  // badan, mahkota, dan antena semua gedung dikumpulkan dulu, lalu digabung per material (lihat mergeStatic)
  const parts = [];
  for (const o of spots) {
    const w = o.r * 1.5 + 4, d = o.r * 1.4 + 4, h = 18 + rand() * 75;
    const rot = rand() * 0.3 - 0.15;
    // badan utama, lalu sebagian gedung punya mahkota (menara kecil di atas) dan antena
    const base = local(o.x, 0, o.z, 0, rot, 0);
    parts.push({ geo: buildingGeometry(w, h, d), mat: mats[Math.floor(rand() * mats.length)], m: base });
    let top = h;
    if (rand() < 0.5) {
      const w2 = w * (0.5 + rand() * 0.15), d2 = d * (0.5 + rand() * 0.15), h2 = 8 + rand() * 16;
      parts.push({ geo: buildingGeometry(w2, h2, d2), mat: mats[Math.floor(rand() * mats.length)], m: base.clone().multiply(local(0, h, 0)) });
      top = h + h2;
    }
    if (rand() < 0.5) {
      const sy = 6 + rand() * 10;
      parts.push({ geo: antennaGeo, mat: antennaMat, m: base.clone().multiply(local(0, top, 0, 0, 0, 0, 1, sy, 1)) });
    }

    // garis neon di pinggir atap: empat balok tipis, warna acak per gedung
    const tint = rand();
    const c = Math.cos(rot), sn = Math.sin(rot);
    for (const [ox, oz, sx, sz] of [
      [0, d / 2 + 0.2, w + 0.8, 0.4], [0, -d / 2 - 0.2, w + 0.8, 0.4],
      [w / 2 + 0.2, 0, 0.4, d + 0.8], [-w / 2 - 0.2, 0, 0.4, d + 0.8],
    ]) {
      trims.push({ x: o.x + ox * c + oz * sn, z: o.z - ox * sn + oz * c, y: h, sx, sy: 1, sz, rot, tint });
    }
  }
  for (const mesh of mergeStatic(parts)) group.add(mesh);
  instance(group, [
    {
      geo: new THREE.BoxGeometry(1, 0.5, 1),
      mat: new THREE.MeshBasicMaterial({ color: 0xffffff }),
      local: local(0, 0.25, 0),
      palette: colors([0x00d4ff, 0xff2bd6, 0xffd23f, 0x7cff6b]),
    },
  ], trims);

  // lampu jalan di kedua sisi, dengan genangan cahaya di aspal
  const lamps = [];
  const pools = [];
  const off = track.halfWidth + 2.4;
  for (let i = 0; i < track.count; i += 12) {
    const p = track.points[i], l = track.lefts[i];
    for (const side of [1, -1]) {
      if (track.open[i] === side) continue; // celah tembok: tidak ada tiang lampu
      lamps.push({ x: p.x + l.x * off * side, z: p.z + l.z * off * side });
      pools.push({ x: p.x + l.x * (track.halfWidth - 3.5) * side, z: p.z + l.z * (track.halfWidth - 3.5) * side });
    }
  }
  instance(group, [
    { geo: new THREE.CylinderGeometry(0.12, 0.16, 6.6, 6), mat: std(0x2a2f3a), local: local(0, 3.3, 0) },
    { geo: new THREE.SphereGeometry(0.5, 8, 6), mat: new THREE.MeshBasicMaterial({ color: 0xffe9a8 }), local: local(0, 6.7, 0) },
  ], lamps);
  instance(group, [
    {
      geo: new THREE.PlaneGeometry(16, 16),
      mat: new THREE.MeshBasicMaterial({ map: glowTexture(), color: 0xffd9a0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
      local: local(0, 0.09, 0, -Math.PI / 2),
    },
  ], pools);
}

// ---------------- hiasan umum ----------------

// tanah berbintik: bercak terang dan gelap yang menyambung, supaya terasa bergerak saat melaju
function groundTexture(color, rand, grass = false) {
  const S = 256;
  const c = makeCanvas(S, S);
  const g = c.getContext('2d');
  const base = new THREE.Color(color);
  g.fillStyle = '#' + base.getHexString();
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < 150; i++) {
    const x = rand() * S, y = rand() * S, r = 8 + rand() * 26;
    const col = base.clone().offsetHSL(0, 0, (rand() - 0.5) * 0.2);
    g.fillStyle = `rgba(${Math.round(col.r * 255)},${Math.round(col.g * 255)},${Math.round(col.b * 255)},0.38)`;
    for (const dx of [-S, 0, S]) {
      for (const dy of [-S, 0, S]) {
        g.beginPath();
        g.arc(x + dx, y + dy, r, 0, Math.PI * 2);
        g.fill();
      }
    }
  }
  for (let i = 0; i < 700; i++) {
    g.fillStyle = rand() < 0.5 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.1)';
    g.fillRect(rand() * S, rand() * S, 1.5, 1.5);
  }
  if (grass) {
    // helai rumput: goresan pendek terang dan gelap
    g.lineWidth = 1;
    for (let i = 0; i < 2600; i++) {
      const x = rand() * S, y = rand() * S, h = 3 + rand() * 5;
      g.strokeStyle = rand() < 0.5 ? 'rgba(170,230,130,0.2)' : 'rgba(10,40,10,0.14)';
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + (rand() - 0.5) * 3, y - h);
      g.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1400 / 36, 1400 / 36);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = gfx.anisotropy;
  return t;
}

// bukit (rumput) atau bukit pasir di kejauhan
function hills(group, track, rand, palette, { count, rMin, rMax, hMin, hMax }) {
  const spots = scatter(track, rand, count, {
    clear: 14, radius: () => rMin + rand() * (rMax - rMin), margin: 300, maxDist: 300,
  });
  instance(group, [
    { geo: new THREE.IcosahedronGeometry(1, 1), mat: std(0xffffff), palette: colors(palette) },
  ], spots.map((o) => ({
    x: o.x, z: o.z, sx: o.r, sz: o.r * (0.8 + rand() * 0.4), sy: hMin + rand() * (hMax - hMin), rot: rand() * 6.28, tint: rand(),
  })));
  return spots;
}

// penonton dari depan: kepala dan bahu acak dengan baju beragam, di atas kursi gelap
function crowdTexture(rand) {
  const W = 256, H = 64;
  const c = makeCanvas(W, H);
  const g = c.getContext('2d');
  g.fillStyle = '#23283a';
  g.fillRect(0, 0, W, H);
  const shirts = ['#e63946', '#f1c40f', '#2a9d8f', '#4cc9f0', '#f4a261', '#f2f2f2', '#8e6bd6', '#264653', '#e76f51'];
  const skins = ['#f1d0b0', '#e8b890', '#c68b5c', '#8d5a3b'];
  for (let row = 0; row < 6; row++) {
    const y = row * 11 + 6;
    for (let k = 0; k < 22; k++) {
      const x0 = rand() * W;
      const sw = 4 + rand() * 2.5;
      const r = 2.1 + rand() * 0.4;
      const shirt = shirts[Math.floor(rand() * shirts.length)];
      const skin = skins[Math.floor(rand() * skins.length)];
      // digambar tiga kali (kiri, tengah, kanan) supaya sambungan tekstur mulus
      for (const dx of [-W, 0, W]) {
        const x = x0 + dx;
        g.fillStyle = shirt;
        g.beginPath();
        g.ellipse(x, y + 4, sw, 4.5, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = skin;
        g.beginPath();
        g.arc(x, y - 1, r, 0, Math.PI * 2);
        g.fill();
      }
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = gfx.anisotropy;
  return t;
}

// tribun penonton di sisi kiri lurusan start. Kembalikan lingkaran yang harus dihindari hiasan lain.
// Dibuat dari lantai dan muka tangga yang tipis, pagar dengan tiang, dan kanopi dengan tiang ramping.
function grandstand(group, track, rand) {
  const t = track.tangents[0], l = track.lefts[0], p = track.points[0];
  const LEN = 36, TIERS = 5, ROW = 2.2, STEP = 1.2;
  const crowd = crowdTexture(rand);
  const seat = std(0x2b303a, { flatShading: false, roughness: 0.85 });
  const steel = new THREE.MeshStandardMaterial({ color: 0xb4bcc6, roughness: 0.4, metalness: 0.6 });
  const roofMat = new THREE.MeshStandardMaterial({ color: track.colors.wallA, roughness: 0.55, side: THREE.DoubleSide });
  // muka tangga menghadap jalan: penonton sebagai tekstur, satu material untuk semua lantai
  const tex = crowd.clone();
  tex.repeat.set(LEN / 6, 1);
  tex.needsUpdate = true;
  const riser = new THREE.MeshStandardMaterial({ map: tex, roughness: 1 });
  const g = new THREE.Group();

  // lokal: X sepanjang trek, +Z menghadap jalan, deret naik ke arah -Z
  const parts = [];
  const postSpots = [];
  for (let k = 0; k < TIERS; k++) {
    const h = STEP * (k + 1); // tinggi lantai tempat duduk
    const z = -k * ROW;       // sisi depan lantai ini
    parts.push({ geo: new THREE.PlaneGeometry(LEN, ROW), mat: seat, m: local(0, h, z - ROW / 2, -Math.PI / 2) }); // lantai
    parts.push({ geo: new THREE.PlaneGeometry(LEN, STEP), mat: riser, m: local(0, h - STEP / 2, z) }); // muka tangga
    // pagar di tepi depan lantai
    parts.push({ geo: new THREE.CylinderGeometry(0.035, 0.035, LEN, 6), mat: steel, m: local(0, h + 0.9, z, 0, 0, Math.PI / 2) });
    for (let x = -LEN / 2; x <= LEN / 2; x += 4) postSpots.push([x, h, z]);
  }
  // tiang pagar tetap InstancedMesh: hanya bagian ini yang melempar bayangan (sama seperti sebelumnya)
  const posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.035, 0.035, 0.9, 5), steel, postSpots.length);
  const pm = new THREE.Matrix4();
  postSpots.forEach(([x, h, z], i) => posts.setMatrixAt(i, pm.makeTranslation(x, h + 0.45, z)));
  g.add(posts);

  // kanopi tipis dengan tiang ramping di depan (dekat jalan) dan di belakang
  const roofH = STEP * TIERS + 5.2;
  const depth = TIERS * ROW + 3;
  parts.push({ geo: new THREE.PlaneGeometry(LEN + 4, depth), mat: roofMat, m: local(0, roofH, 1.2 - depth / 2, -Math.PI / 2) });
  const pole = new THREE.CylinderGeometry(0.14, 0.14, roofH, 6);
  for (const x of [-LEN / 2 + 0.6, 0, LEN / 2 - 0.6]) {
    for (const z of [0.6, -TIERS * ROW - 0.6]) {
      parts.push({ geo: pole, mat: steel, m: local(x, roofH / 2, z) });
    }
  }
  for (const mesh of mergeStatic(parts)) g.add(mesh);

  const dist = track.halfWidth + 9;
  g.position.set(p.x + l.x * dist + t.x * 6, 0, p.z + l.z * dist + t.z * 6);
  g.rotation.y = Math.atan2(-t.z, t.x);
  group.add(g);

  return { x: g.position.x + l.x * 5.5, z: g.position.z + l.z * 5.5, r: 26 };
}

// langit gradasi, awan, bintang, bulan, matahari. Ikut posisi kamera supaya terasa jauh tak terhingga.
function sky(def, rand) {
  const th = def.theme;
  const g = new THREE.Group();

  // kubah gradasi: warna cakrawala sama dengan kabut, jadi tanah menyatu mulus dengan langit
  const R = 450;
  const geo = new THREE.SphereGeometry(R, 24, 14);
  const horizon = new THREE.Color(th.sky);
  const top = new THREE.Color(th.skyTop);
  const pos = geo.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const k = Math.min(1, Math.max(0, pos.getY(i) / R));
    c.copy(horizon).lerp(top, Math.pow(k, 0.6));
    col.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const dome = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false, toneMapped: false }));
  dome.renderOrder = -10;
  dome.frustumCulled = false;
  g.add(dome);

  if (th.clouds) {
    const puffs = [];
    for (let i = 0; i < th.clouds; i++) {
      const a = rand() * Math.PI * 2;
      const el = 0.1 + rand() * 0.35;
      const cx = Math.cos(a) * Math.cos(el) * 400, cy = Math.sin(el) * 400, cz = Math.sin(a) * Math.cos(el) * 400;
      const n = 3 + Math.floor(rand() * 3);
      for (let j = 0; j < n; j++) {
        puffs.push({
          x: cx + (rand() - 0.5) * 70, y: cy + (rand() - 0.5) * 8, z: cz + (rand() - 0.5) * 70,
          sx: 26 + rand() * 26, sy: 7 + rand() * 6, sz: 18 + rand() * 14, rot: a,
        });
      }
    }
    instance(g, [
      { geo: new THREE.IcosahedronGeometry(1, 1), mat: new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x6d7683, flatShading: true, fog: false }) },
    ], puffs);
  }

  if (def.scenery === 'city') {
    const n = 420;
    const sp = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = rand() * Math.PI * 2;
      const el = 0.12 + rand() * 1.3;
      sp[i * 3] = Math.cos(a) * Math.cos(el) * 380;
      sp[i * 3 + 1] = Math.sin(el) * 380;
      sp[i * 3 + 2] = Math.sin(a) * Math.cos(el) * 380;
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    g.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, fog: false })));
    const moon = new THREE.Mesh(new THREE.SphereGeometry(16, 16, 12), new THREE.MeshBasicMaterial({ color: 0xf2f4ff, fog: false, toneMapped: false }));
    moon.position.set(-170, 170, -300);
    g.add(moon);
  } else if (def.scenery === 'desert') {
    const sun = new THREE.Mesh(new THREE.SphereGeometry(26, 16, 12), new THREE.MeshBasicMaterial({ color: 0xfff1c9, fog: false, toneMapped: false }));
    sun.position.set(-190, 120, -300);
    g.add(sun);
  }
  return g;
}

export function buildScenery(def, track) {
  const th = def.theme;
  const rand = mulberry32(def.scenery.length * 9973 + track.count);
  const group = new THREE.Group();

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(1400, 1400),
    new THREE.MeshStandardMaterial({ map: groundTexture(th.ground, rand, th.grass), roughness: 1 })
  );
  ground.rotation.x = -Math.PI / 2;
  group.add(ground);

  if (th.grid != null) {
    const grid = new THREE.GridHelper(1400, 280, th.grid, th.grid);
    grid.position.y = 0.01;
    group.add(grid);
  }

  // yang besar dulu: tribun, lalu bukit. Hiasan kecil menghindari keduanya.
  const avoid = [grandstand(group, track, rand)];
  if (def.scenery === 'trees') {
    avoid.push(...hills(group, track, rand, th.hills, { count: 16, rMin: 45, rMax: 95, hMin: 14, hMax: 36 }));
    avoid.push(...ponds(group, track, rand, avoid));
    trees(group, track, rand, avoid);
    verge(group, track, th);
    tireStacks(group, track);
  }
  if (def.scenery === 'desert') {
    avoid.push(...hills(group, track, rand, th.hills, { count: 14, rMin: 40, rMax: 85, hMin: 8, hMax: 18 }));
    desert(group, track, rand, avoid);
  }
  if (def.scenery === 'city') city(group, track, rand, avoid);
  if (def.scenery === 'beach') beach(group, track, rand, avoid, th);

  return { group, sky: sky(def, rand) };
}

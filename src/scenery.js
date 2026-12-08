import * as THREE from 'three';
import { gfx, makeCanvas, hex } from './util.js';
import { RUNOFF } from './openings.js';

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

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, metalness: 0, flatShading: true, ...o });
const colors = (list) => list.map((c) => new THREE.Color(c));

// ---------------- tiap tema ----------------

function trees(group, track, rand, avoid) {
  const spots = scatter(track, rand, 170, { clear: 5, radius: () => 1.6, avoid });
  const pl = spots.map((o) => ({ x: o.x, z: o.z, s: 0.8 + rand() * 0.9, rot: rand() * 6.28, tint: rand() }));
  instance(group, [
    { geo: new THREE.CylinderGeometry(0.25, 0.35, 1.6, 6), mat: std(0x6b4a2b), local: local(0, 0.8, 0) },
    { geo: new THREE.ConeGeometry(1.8, 3.2, 7), mat: std(0xffffff), local: local(0, 3.0, 0), palette: colors([0x2f6b34, 0x377a3a, 0x285c2e]) },
    { geo: new THREE.ConeGeometry(1.4, 2.6, 7), mat: std(0xffffff), local: local(0, 4.7, 0), palette: colors([0x38803c, 0x2f6b34, 0x41914a]) },
  ], pl);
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
    (t, i) => new THREE.MeshStandardMaterial({ color: [0x161b2b, 0x1b2236, 0x12192a][i], emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.9, roughness: 0.9 })
  );

  const spots = scatter(track, rand, 130, { clear: 5, radius: () => 7 + rand() * 7, margin: 90, avoid });
  const trims = [];
  for (const o of spots) {
    const w = o.r * 1.5 + 4, d = o.r * 1.4 + 4, h = 18 + rand() * 75;
    const rot = rand() * 0.3 - 0.15;
    const m = new THREE.Mesh(buildingGeometry(w, h, d), mats[Math.floor(rand() * mats.length)]);
    m.position.set(o.x, 0, o.z);
    m.rotation.y = rot;
    group.add(m);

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
function groundTexture(color, rand) {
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

function crowdTexture(rand) {
  const c = makeCanvas(128, 32);
  const g = c.getContext('2d');
  g.fillStyle = '#1d2129';
  g.fillRect(0, 0, 128, 32);
  const shirts = ['#e63946', '#f1c40f', '#2a9d8f', '#4cc9f0', '#f4a261', '#ffffff', '#8e6bd6'];
  for (let r = 0; r < 4; r++) {
    for (let k = 0; k < 16; k++) {
      g.fillStyle = shirts[Math.floor(rand() * shirts.length)];
      g.fillRect(k * 8 + 1, r * 8 + 3, 6, 5);
      g.fillStyle = '#e8b890';
      g.beginPath();
      g.arc(k * 8 + 4, r * 8 + 2, 1.8, 0, Math.PI * 2);
      g.fill();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = gfx.anisotropy;
  return t;
}

// tribun penonton di sisi kiri lurusan start. Kembalikan lingkaran yang harus dihindari hiasan lain.
function grandstand(group, track, rand) {
  const t = track.tangents[0], l = track.lefts[0], p = track.points[0];
  const LEN = 36, TIERS = 5, ROW = 2.2, STEP = 1.2;
  const crowd = crowdTexture(rand);
  const dark = std(0x2b303a);
  const top = std(0x3a404c);
  const g = new THREE.Group();

  // lokal: X sepanjang trek, +Z menghadap jalan, deret naik ke arah -Z
  for (let k = 0; k < TIERS; k++) {
    const h = STEP * (k + 1);
    const tex = crowd.clone();
    tex.repeat.set(LEN / 6, k + 1);
    tex.needsUpdate = true;
    const front = new THREE.MeshStandardMaterial({ map: tex, roughness: 1 });
    const m = new THREE.Mesh(new THREE.BoxGeometry(LEN, h, ROW), [dark, dark, top, dark, front, dark]);
    m.position.set(0, h / 2, -k * ROW - ROW / 2);
    g.add(m);
  }
  const roofH = STEP * TIERS + 5.2;
  const roof = new THREE.Mesh(new THREE.BoxGeometry(LEN + 2, 0.4, TIERS * ROW + 2), std(track.colors.wallA));
  roof.position.set(0, roofH, -(TIERS * ROW) / 2 + 0.2);
  g.add(roof);
  for (const x of [-LEN / 2, LEN / 2]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.4, roofH, 0.4), dark);
    post.position.set(x, roofH / 2, 0.4);
    g.add(post);
  }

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
  const dome = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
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
    const moon = new THREE.Mesh(new THREE.SphereGeometry(16, 16, 12), new THREE.MeshBasicMaterial({ color: 0xf2f4ff, fog: false }));
    moon.position.set(-170, 170, -300);
    g.add(moon);
  } else if (def.scenery === 'desert') {
    const sun = new THREE.Mesh(new THREE.SphereGeometry(26, 16, 12), new THREE.MeshBasicMaterial({ color: 0xfff1c9, fog: false }));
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
    new THREE.MeshStandardMaterial({ map: groundTexture(th.ground, rand), roughness: 1 })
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
    trees(group, track, rand, avoid);
  }
  if (def.scenery === 'desert') {
    avoid.push(...hills(group, track, rand, th.hills, { count: 14, rMin: 40, rMax: 85, hMin: 8, hMax: 18 }));
    desert(group, track, rand, avoid);
  }
  if (def.scenery === 'city') city(group, track, rand, avoid);

  return { group, sky: sky(def, rand) };
}

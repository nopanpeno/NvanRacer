import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { gfx, makeCanvas, hex } from './util.js';
import { RUNOFF, findOpenSections } from './openings.js';
import { addPlanarReflection } from './reflection.js';

const SPACING = 2;        // jarak antar titik jalan (unit)
const WALL_THICK = 0.8;
const WALL_HEIGHT = 1.2;
const BERM_THICK = 0.6;   // pematang rendah di ujung luar bahu jalan
const BERM_HEIGHT = 0.4;

// Tembok beton berprofil seperti Jersey barrier: bawah lebar, atas meruncing dan membulat.
// Pusat di (0,0,0), panjang 1 searah Z, jadi bisa dipakai di InstancedMesh seperti balok.
function barrierGeometry(thick, height) {
  const T = thick, H = height;
  const shape = new THREE.Shape();
  shape.moveTo(-T / 2, 0);
  shape.lineTo(T / 2, 0);
  shape.lineTo(T / 2, H * 0.45);
  shape.lineTo(T * 0.22, H * 0.8);
  shape.quadraticCurveTo(T * 0.12, H, 0, H);
  shape.quadraticCurveTo(-T * 0.12, H, -T * 0.22, H * 0.8);
  shape.lineTo(-T / 2, H * 0.45);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false, curveSegments: 4 });
  geo.translate(0, -H / 2, -0.5);
  return geo;
}
const CAR_MARGIN = 1.4;   // jarak aman mobil dari tembok
const OFFROAD_DRAG = 1.5; // makin besar, makin cepat mobil melambat di bahu jalan
const TAPER = 10;         // titik yang dipakai bahu untuk menyempit di tiap ujung celah
const ROAD_TILE = 16;     // panjang satu ulangan tekstur jalan (unit)

function texture(canvas, repeatX = 1, repeatY = 1, wrapX = THREE.ClampToEdgeWrapping) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = wrapX;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = gfx.anisotropy;
  return t;
}

// aspal: bintik warna, relief kasar (bump), dan kekasaran yang bervariasi (roughness).
// Ketiganya memakai noise yang sama, jadi bintik terang juga terasa sedikit lebih timbul dan kasar.
function roadMaterial(theme) {
  const W = 256, H = 256;
  const c = makeCanvas(W, H);
  const g = c.getContext('2d');
  const bumpC = makeCanvas(W, H);
  const bump = bumpC.getContext('2d');
  const roughC = makeCanvas(W, H);
  const rough = roughC.getContext('2d');
  g.fillStyle = hex(theme.road);
  g.fillRect(0, 0, W, H);
  bump.fillStyle = '#808080'; // abu-abu tengah = datar, tidak ada relief
  bump.fillRect(0, 0, W, H);
  rough.fillStyle = '#ffffff';
  rough.fillRect(0, 0, W, H);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 2600; i++) {
    const light = rnd() < 0.5;
    const x = rnd() * W, y = rnd() * H, w = 1 + rnd() * 2, h = 1 + rnd() * 2;
    g.fillStyle = light ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.12)';
    g.fillRect(x, y, w, h);
    bump.fillStyle = light ? '#a0a0a0' : '#606060';
    bump.fillRect(x, y, w, h);
    rough.fillStyle = light ? '#ffffff' : '#c8c8c8';
    rough.fillRect(x, y, w, h);
  }
  // garis tepi
  g.fillStyle = 'rgba(245,245,245,0.92)';
  g.fillRect(W * 0.035, 0, W * 0.03, H);
  g.fillRect(W * 0.935, 0, W * 0.03, H);
  // garis tengah putus-putus: dua garis per ulangan
  g.fillStyle = hex(theme.lineColor ?? 0xffffff);
  g.fillRect(W * 0.485, 0, W * 0.03, H * 0.25);
  g.fillRect(W * 0.485, H * 0.5, W * 0.03, H * 0.25);
  // cat garis lebih halus dari aspal
  rough.fillStyle = '#a8a8a8';
  rough.fillRect(W * 0.035, 0, W * 0.03, H);
  rough.fillRect(W * 0.935, 0, W * 0.03, H);
  rough.fillRect(W * 0.485, 0, W * 0.03, H * 0.25);
  rough.fillRect(W * 0.485, H * 0.5, W * 0.03, H * 0.25);

  // relief dan kekasaran adalah data, bukan warna: harus linear, bukan sRGB
  const bumpMap = texture(bumpC);
  bumpMap.colorSpace = THREE.NoColorSpace;
  const roughnessMap = texture(roughC);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  // jalan basah yang memantulkan langit dan objek di sekitarnya (pantulan bidang, lihat reflection.js)
  const mat = addPlanarReflection(
    new THREE.MeshStandardMaterial({
      map: texture(c),
      bumpMap,
      bumpScale: 1.5,
      roughnessMap,
      roughness: 0.95,
      side: THREE.DoubleSide,
    }),
    1.2
  );
  mat.userData.road = true; // dicari saat cuaca berubah (lihat weather.js)
  return mat;
}

function checkerTexture(cols) {
  const cell = 16;
  const c = makeCanvas(cols * cell, 2 * cell);
  const g = c.getContext('2d');
  for (let r = 0; r < 2; r++) {
    for (let k = 0; k < cols; k++) {
      g.fillStyle = (r + k) % 2 ? '#f4f4f4' : '#111111';
      g.fillRect(k * cell, r * cell, cell, cell);
    }
  }
  const t = texture(c);
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

function bannerTexture(theme) {
  const c = makeCanvas(1024, 160);
  const g = c.getContext('2d');
  g.fillStyle = '#15181d';
  g.fillRect(0, 0, 1024, 160);
  g.fillStyle = hex(theme.wallA);
  g.fillRect(0, 0, 1024, 18);
  g.fillRect(0, 142, 1024, 18);
  g.fillStyle = hex(theme.wallB);
  g.fillRect(0, 18, 1024, 6);
  g.fillRect(0, 136, 1024, 6);
  g.fillStyle = '#ffffff';
  g.font = '800 92px system-ui, Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('NVANRACER', 512, 84);
  const t = texture(c);
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}


export class Track {
  // def = satu isi dari maps.js: { points, halfWidth, theme }
  constructor(def) {
    // garis start di titik kontrol ke-`start` (putar daftar supaya titik itu jadi nomor 0)
    const k = def.start ?? 0;
    const pts = def.points.slice(k).concat(def.points.slice(0, k));
    const curve = new THREE.CatmullRomCurve3(
      pts.map(([x, z]) => new THREE.Vector3(x, 0, z)),
      true,
      'centripetal'
    );

    this.def = def;
    this.length = curve.getLength();
    const samples = Math.round(this.length / SPACING);
    this.points = curve.getSpacedPoints(samples - 1); // jarak antar titik rata
    this.points.pop(); // titik terakhir = titik pertama
    this.count = this.points.length;
    this.halfWidth = def.halfWidth;
    this.colors = def.theme;

    this.tangents = [];
    this.lefts = [];
    for (let i = 0; i < this.count; i++) {
      const next = this.points[(i + 1) % this.count];
      const t = next.clone().sub(this.points[i]).setY(0).normalize();
      this.tangents.push(t);
      this.lefts.push(new THREE.Vector3(t.z, 0, -t.x)); // kiri dari arah jalan
    }

    // celah di tembok: open[i] = sisi yang terbuka di titik i (+1 kiri, -1 kanan, 0 tertutup)
    this.sections = findOpenSections(this.points, this.tangents, this.halfWidth);
    // openWidth[i] = lebar bahu di titik i. Menyempit miring di ujung celah, supaya mobil di bahu
    // tidak loncat ke tembok.
    this.open = new Int8Array(this.count);
    this.openWidth = new Float32Array(this.count);
    for (const s of this.sections) {
      for (let i = s.from; i <= s.to; i++) {
        this.open[i] = s.side;
        const depth = Math.min(i - s.from, s.to - i) + 1;
        this.openWidth[i] = RUNOFF * Math.min(1, depth / TAPER);
      }
    }

    this.group = new THREE.Group();
    this.group.add(
      this.buildRoad(),
      this.buildStartLine(),
      this.buildGantry(),
      ...this.buildShoulders(),
      ...this.buildWalls()
    );
  }

  // posisi dan arah mobil di garis start
  startPose() {
    const p = this.points[0];
    const t = this.tangents[0];
    return { position: p.clone(), heading: Math.atan2(-t.x, -t.z) };
  }

  // slot di grid: back = jarak di belakang garis, lat = geser kiri (+) atau kanan (-)
  gridPose(back, lat) {
    const p = this.points[0];
    const t = this.tangents[0];
    const l = this.lefts[0];
    const position = new THREE.Vector3(
      p.x - t.x * back + l.x * lat,
      0,
      p.z - t.z * back + l.z * lat
    );
    return { position, heading: Math.atan2(-t.x, -t.z) };
  }

  buildRoad() {
    const positions = [];
    const uvs = [];
    const normals = [];
    const indices = [];
    const n = this.count;
    let dist = 0;
    // satu pasang titik ekstra di akhir (sama dengan titik 0) supaya tekstur menyambung tanpa lompatan di tengah jalan
    for (let i = 0; i <= n; i++) {
      const p = this.points[i % n];
      const l = this.lefts[i % n];
      if (i > 0) dist += p.distanceTo(this.points[i - 1]);
      positions.push(
        p.x + l.x * this.halfWidth, 0.03, p.z + l.z * this.halfWidth,
        p.x - l.x * this.halfWidth, 0.03, p.z - l.z * this.halfWidth
      );
      normals.push(0, 1, 0, 0, 1, 0);
      const v = dist / ROAD_TILE;
      uvs.push(0, v, 1, v);
      if (i < n) {
        const a = i * 2;
        const b = (i + 1) * 2;
        indices.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    const mat = roadMaterial(this.colors);
    return new THREE.Mesh(geo, mat);
  }

  // garis start kotak-kotak. Sambungan tekstur jalan ada di sini, jadi tertutup.
  buildStartLine() {
    const t = this.tangents[0];
    const cols = Math.round((this.halfWidth * 2) / 1.2);
    const line = new THREE.Mesh(
      new THREE.PlaneGeometry(this.halfWidth * 2, 2.4),
      new THREE.MeshStandardMaterial({ map: checkerTexture(cols), roughness: 0.9 })
    );
    line.rotation.x = -Math.PI / 2;
    const group = new THREE.Group();
    group.add(line);
    group.position.copy(this.points[0]).setY(0.06);
    group.rotation.y = Math.atan2(-t.x, -t.z);
    return group;
  }

  // gerbang di atas garis start. Tiang di luar tembok, balok di atas mobil dan kamera.
  buildGantry() {
    const t = this.tangents[0];
    const x = this.halfWidth + 1.8;
    const dark = new THREE.MeshStandardMaterial({ color: 0x2a2f38, roughness: 0.7, metalness: 0.2 });
    const banner = new THREE.MeshStandardMaterial({
      map: bannerTexture(this.colors),
      emissive: 0xffffff,
      emissiveMap: null,
      emissiveIntensity: 0,
      roughness: 0.6,
    });
    banner.emissiveMap = banner.map;
    banner.emissiveIntensity = this.colors.neonWalls ? 1.0 : 0.3;

    const group = new THREE.Group();
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.6, 7.6, 0.6), dark);
      post.position.set(side * x, 3.8, 0);
      group.add(post);
    }
    const beam = new THREE.Mesh(
      new THREE.BoxGeometry(x * 2 + 1.2, 1.7, 0.7),
      [dark, dark, dark, dark, banner, banner] // +x, -x, +y, -y, +z, -z
    );
    beam.position.set(0, 7.7, 0);
    group.add(beam);
    group.position.copy(this.points[0]);
    group.rotation.y = Math.atan2(-t.x, -t.z);
    return group;
  }

  // bahu jalan di celah tembok: pita datar di luar tepi jalan. Semua celah digabung jadi satu mesh.
  buildShoulders() {
    const geos = [];
    for (const s of this.sections) {
      const positions = [];
      const indices = [];
      for (let i = s.from; i <= s.to; i++) {
        const p = this.points[i];
        const l = this.lefts[i];
        const a = this.halfWidth * s.side;
        const b = (this.halfWidth + this.openWidth[i]) * s.side;
        positions.push(p.x + l.x * a, 0.02, p.z + l.z * a, p.x + l.x * b, 0.02, p.z + l.z * b);
        if (i < s.to) {
          const k = (i - s.from) * 2;
          indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      geos.push(geo);
    }
    if (!geos.length) return [];
    const mat = new THREE.MeshStandardMaterial({
      color: this.colors.shoulder ?? 0x8a8a80,
      roughness: 1,
      side: THREE.DoubleSide,
    });
    return [new THREE.Mesh(mergeGeometries(geos), mat)];
  }

  // tembok: pembatas beton berprofil, dicat merah putih di kiri dan kanan.
  // Di celah, tembok diganti pematang rendah di ujung luar bahu jalan.
  buildWalls() {
    const out = [];
    const wallGeo = barrierGeometry(WALL_THICK, WALL_HEIGHT);
    const bermGeo = barrierGeometry(BERM_THICK, BERM_HEIGHT);
    for (const side of [1, -1]) {
      const walls = [];
      const berms = [];
      for (let i = 0; i < this.count; i++) (this.open[i] === side ? berms : walls).push(i);
      // malam: tembok neon yang menyala sendiri
      const material = () =>
        this.colors.neonWalls
          ? new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })
          : new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 });
      out.push(
        this.wallRow(walls, side, wallGeo, material(), () => this.halfWidth + WALL_THICK / 2, WALL_HEIGHT),
        this.wallRow(berms, side, bermGeo, material(), (i) => this.halfWidth + this.openWidth[i] + BERM_THICK / 2, BERM_HEIGHT)
      );
    }
    return out.filter(Boolean);
  }

  // satu baris kotak di sisi jalan, untuk titik-titik di `list`. offAt(i) = jarak dari tengah jalan.
  wallRow(list, side, geo, material, offAt, height) {
    if (!list.length) return null;
    const mesh = new THREE.InstancedMesh(geo, material, list.length);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const pos = new THREE.Vector3();
    const scale = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    const red = new THREE.Color(this.colors.wallA);
    const white = new THREE.Color(this.colors.wallB);

    list.forEach((i, k) => {
      const p = this.points[i];
      const next = this.points[(i + 1) % this.count];
      const l = this.lefts[i];
      const off = offAt(i);
      pos.set(p.x + l.x * off * side, height / 2, p.z + l.z * off * side);
      const len = p.distanceTo(next) * 1.05; // sedikit tumpang tindih, tanpa celah
      scale.set(1, 1, len);
      q.setFromAxisAngle(up, Math.atan2(this.tangents[i].x, this.tangents[i].z));
      m.compose(pos, q, scale);
      mesh.setMatrixAt(k, m);
      mesh.setColorAt(k, Math.floor(i / 4) % 2 ? red : white);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
    return mesh;
  }

  // titik jalan terdekat dari posisi (x, z)
  nearest(x, z) {
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < this.count; i++) {
      const p = this.points[i];
      const d = (p.x - x) ** 2 + (p.z - z) ** 2;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }

  // jaga mobil tetap di dalam tembok. Kembalikan true kalau kena tembok.
  constrain(car, dt) {
    const pos = car.mesh.position;
    const i = this.nearest(pos.x, pos.z);
    const p = this.points[i];
    const l = this.lefts[i];

    const offset = (pos.x - p.x) * l.x + (pos.z - p.z) * l.z;
    // di celah tembok, sisi yang terbuka punya bahu jalan: boleh keluar tapi melambat
    const open = this.open[i] !== 0 && this.open[i] === Math.sign(offset);
    if (open && Math.abs(offset) > this.halfWidth - 0.5) car.speed *= Math.exp(-OFFROAD_DRAG * dt);
    const limit = (open ? this.halfWidth + this.openWidth[i] : this.halfWidth) - CAR_MARGIN;
    if (Math.abs(offset) <= limit) return false;

    // dorong balik ke batas
    const excess = offset - Math.sign(offset) * limit;
    pos.x -= l.x * excess;
    pos.z -= l.z * excess;

    // gesek tembok: pelan, dan arah mobil ikut melurus
    car.speed *= Math.exp(-3 * dt);
    const t = this.tangents[i];
    const trackHeading = Math.atan2(-t.x, -t.z);
    const forward = car.speed >= 0 ? trackHeading : trackHeading + Math.PI;
    let diff = forward - car.heading;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    if (Math.abs(diff) < 1.2) car.heading += diff * Math.min(1, 3 * dt);
    car.mesh.rotation.y = car.heading;
    return true;
  }
}

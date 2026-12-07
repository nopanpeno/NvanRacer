import * as THREE from 'three';

const SPACING = 2;        // jarak antar titik jalan (unit)
const WALL_THICK = 0.8;
const WALL_HEIGHT = 1.2;
const CAR_MARGIN = 1.4;   // jarak aman mobil dari tembok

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

    this.group = new THREE.Group();
    this.group.add(this.buildRoad(), this.buildStartLine(), ...this.buildWalls());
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
    const indices = [];
    for (let i = 0; i < this.count; i++) {
      const p = this.points[i];
      const l = this.lefts[i];
      positions.push(
        p.x + l.x * this.halfWidth, 0.03, p.z + l.z * this.halfWidth,
        p.x - l.x * this.halfWidth, 0.03, p.z - l.z * this.halfWidth
      );
      const a = i * 2;
      const b = ((i + 1) % this.count) * 2;
      // hadap atas (CCW dilihat dari atas)
      indices.push(a, a + 1, b, a + 1, b + 1, b);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ color: this.colors.road, side: THREE.DoubleSide });
    return new THREE.Mesh(geo, mat);
  }

  buildStartLine() {
    const t = this.tangents[0];
    const line = new THREE.Mesh(
      new THREE.BoxGeometry(this.halfWidth * 2, 0.05, 1.5),
      new THREE.MeshStandardMaterial({ color: 0xffffff })
    );
    line.position.copy(this.points[0]).setY(0.06);
    line.rotation.y = Math.atan2(-t.x, -t.z);
    return line;
  }

  // tembok: kotak-kotak kecil merah putih di kiri dan kanan
  buildWalls() {
    const walls = [];
    const geo = new THREE.BoxGeometry(WALL_THICK, WALL_HEIGHT, 1);
    for (const side of [1, -1]) {
      // malam: tembok neon yang menyala sendiri
      const wallMat = this.colors.neonWalls
        ? new THREE.MeshBasicMaterial({ color: 0xffffff })
        : new THREE.MeshStandardMaterial({ color: 0xffffff });
      const mesh = new THREE.InstancedMesh(geo, wallMat, this.count);
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const pos = new THREE.Vector3();
      const scale = new THREE.Vector3();
      const up = new THREE.Vector3(0, 1, 0);
      const red = new THREE.Color(this.colors.wallA);
      const white = new THREE.Color(this.colors.wallB);

      for (let i = 0; i < this.count; i++) {
        const p = this.points[i];
        const next = this.points[(i + 1) % this.count];
        const l = this.lefts[i];
        const off = this.halfWidth + WALL_THICK / 2;
        pos.set(p.x + l.x * off * side, WALL_HEIGHT / 2, p.z + l.z * off * side);
        const len = p.distanceTo(next) * 1.05; // sedikit tumpang tindih, tanpa celah
        scale.set(1, 1, len);
        q.setFromAxisAngle(up, Math.atan2(this.tangents[i].x, this.tangents[i].z));
        m.compose(pos, q, scale);
        mesh.setMatrixAt(i, m);
        mesh.setColorAt(i, Math.floor(i / 4) % 2 ? red : white);
      }
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor.needsUpdate = true;
      walls.push(mesh);
    }
    return walls;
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
    const limit = this.halfWidth - CAR_MARGIN;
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

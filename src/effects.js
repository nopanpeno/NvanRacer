import * as THREE from 'three';

// Efek visual yang murah: asap knalpot, debu pasir di Gurun, dan bekas ban.
// Semua memakai pool tetap: partikel mati dipakai ulang, jadi tidak ada objek baru saat balapan.
// Partikel digambar sebagai quad yang selalu menghadap kamera, satu draw call per jenis.
// Di layar sentuh jumlah dan laju partikel dikurangi. Partikel bisa dimatikan lewat grafis (Rendah).

const SMOKE = { max: 40, maxTouch: 20, rate: 26, rateTouch: 12 };  // asap aktif maksimal, emisi per detik
const DUST = { max: 60, maxTouch: 24, rate: 12, rateTouch: 5 };    // debu aktif maksimal, emisi per detik (umur 4-6 detik)
const SKID_MAX = 800;       // potongan bekas ban, semua roda jadi satu. Ring buffer: yang paling tua ditimpa
const SKID_LIFE = 6;        // detik sampai bekas ban hilang
const SKID_MIN_STEP = 0.6;  // jarak minimal antar potongan (unit), supaya tidak banyak potongan kecil
const SKID_HALF = 0.28;     // setengah lebar bekas ban (dilebihkan supaya terlihat dari kamera di belakang)
const SKID_SLIDE = 40;      // geser samping di atas ini = ban slip (kecepatan^2 / jari-jari belokan, lihat car.slide)
const WIND = new THREE.Vector3(1.8, 0.05, -0.5); // arah angin di Gurun

// partikel: quad menghadap kamera, bulat lembut dibuat di shader (tanpa file gambar)
const PUFF_VS = `
attribute float aAlpha;
varying vec2 vUv;
varying float vAlpha;
void main() {
  vUv = uv;
  vAlpha = aAlpha;
  vec4 c = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  c.xy += position.xy * length(instanceMatrix[0].xyz);
  gl_Position = projectionMatrix * c;
}`;
const PUFF_FS = `
uniform vec3 uColor;
varying vec2 vUv;
varying float vAlpha;
void main() {
  float d = length(vUv - 0.5) * 2.0;
  float a = (1.0 - smoothstep(0.1, 1.0, d)) * vAlpha;
  if (a < 0.004) discard;
  gl_FragColor = vec4(uColor, a);
}`;

// bekas ban: potongan datar di jalan, memudar sesuai umurnya (dihitung di shader)
const SKID_VS = `
attribute float aBirth;
uniform float uNow;
uniform float uLife;
varying float vFade;
void main() {
  vFade = 1.0 - (uNow - aBirth) / uLife;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}`;
const SKID_FS = `
uniform vec3 uColor;
varying float vFade;
void main() {
  float a = 0.7 * clamp(vFade, 0.0, 1.0);
  if (a < 0.004) discard;
  gl_FragColor = vec4(uColor, a);
}`;

// Pool partikel: satu InstancedMesh, satu draw call. Posisi dan ukuran lewat matriks instance.
class Puffs {
  constructor(parent, { max, color, grow, drag }) {
    this.max = max;
    this.grow = grow;   // ukuran membesar sampai (1 + grow) kali di akhir umur
    this.drag = drag;   // peredam kecepatan per detik (0 = tidak diredam, dipakai debu yang terbawa angin)
    this.life = new Float32Array(max); // 0 = kosong
    this.age = new Float32Array(max);
    this.size = new Float32Array(max);
    this.amp = new Float32Array(max);  // alpha awal
    this.pos = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3);
    this.next = 0;

    const geo = new THREE.PlaneGeometry(1, 1);
    this.alphaAttr = new THREE.InstancedBufferAttribute(new Float32Array(max), 1);
    this.alphaAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aAlpha', this.alphaAttr);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(color) } },
      vertexShader: PUFF_VS,
      fragmentShader: PUFF_FS,
      transparent: true,
      depthWrite: false,
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false; // batas bola geometri hanya di titik asal, jadi tidak boleh dibuang
    this.mesh.renderOrder = 1;
    parent.add(this.mesh);
  }

  spawn(x, y, z, vx, vy, vz, life, size, alpha) {
    // cari slot kosong. Kalau penuh, timpa yang paling lama (ring)
    let i = this.next;
    for (let k = 0; k < this.max; k++) {
      const j = (this.next + k) % this.max;
      if (this.life[j] <= 0) {
        i = j;
        break;
      }
    }
    this.next = (i + 1) % this.max;
    const o = i * 3;
    this.life[i] = life;
    this.age[i] = 0;
    this.size[i] = size;
    this.amp[i] = alpha;
    this.pos[o] = x;
    this.pos[o + 1] = y;
    this.pos[o + 2] = z;
    this.vel[o] = vx;
    this.vel[o + 1] = vy;
    this.vel[o + 2] = vz;
  }

  update(dt) {
    const damp = Math.exp(-this.drag * dt);
    const arr = this.mesh.instanceMatrix.array;
    for (let i = 0; i < this.max; i++) {
      const o = i * 3;
      if (this.life[i] > 0) {
        this.age[i] += dt;
        if (this.age[i] >= this.life[i]) {
          this.life[i] = 0;
        } else {
          for (let k = 0; k < 3; k++) {
            this.vel[o + k] *= damp;
            this.pos[o + k] += this.vel[o + k] * dt;
          }
        }
      }
      const alive = this.life[i] > 0;
      const t = alive ? this.age[i] / this.life[i] : 1;
      const s = alive ? this.size[i] * (1 + this.grow * t) : 0;
      // muncul cepat, lalu memudar sampai habis
      this.alphaAttr.array[i] = alive ? this.amp[i] * Math.min(1, t * 5) * (1 - t) : 0;
      // matriks instance: skala seragam dan posisi (sisanya identitas)
      const m = i * 16;
      arr[m] = arr[m + 5] = arr[m + 10] = s;
      arr[m + 12] = this.pos[o];
      arr[m + 13] = this.pos[o + 1];
      arr[m + 14] = this.pos[o + 2];
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.alphaAttr.needsUpdate = true;
  }

  clear() {
    this.life.fill(0);
    this.update(0);
  }
}

// Bekas ban: ring buffer potongan quad. Setiap potongan menyimpan waktu lahirnya.
class Skid {
  constructor(parent) {
    this.pos = new Float32Array(SKID_MAX * 4 * 3);
    this.birth = new Float32Array(SKID_MAX * 4).fill(-1e6); // -1e6 = belum dipakai, langsung hilang
    const index = new Uint16Array(SKID_MAX * 6);
    for (let s = 0; s < SKID_MAX; s++) {
      const b = s * 4;
      index.set([b, b + 1, b + 2, b + 1, b + 3, b + 2], s * 6);
    }
    this.posAttr = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage);
    this.birthAttr = new THREE.BufferAttribute(this.birth, 1).setUsage(THREE.DynamicDrawUsage);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', this.posAttr);
    geo.setAttribute('aBirth', this.birthAttr);
    geo.setIndex(new THREE.BufferAttribute(index, 1));
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        uNow: { value: 0 },
        uLife: { value: SKID_LIFE },
        uColor: { value: new THREE.Color(0x08090b) },
      },
      vertexShader: SKID_VS,
      fragmentShader: SKID_FS,
      transparent: true,
      depthWrite: false,
      polygonOffset: true, // di atas permukaan jalan, tidak berkedip
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.frustumCulled = false;
    parent.add(this.mesh);
    this.head = 0;
  }

  setTime(now) {
    this.mat.uniforms.uNow.value = now;
  }

  // tambah satu potongan dari titik a ke b, lebarnya tegak lurus (rx, rz)
  segment(ax, az, bx, bz, rx, rz, now) {
    const s = this.head;
    this.head = (s + 1) % SKID_MAX;
    const y = 0.06;
    const put = (k, x, z) => {
      this.pos[k * 3] = x;
      this.pos[k * 3 + 1] = y;
      this.pos[k * 3 + 2] = z;
      this.birth[k] = now;
    };
    const v = s * 4;
    put(v, ax - rx * SKID_HALF, az - rz * SKID_HALF);
    put(v + 1, ax + rx * SKID_HALF, az + rz * SKID_HALF);
    put(v + 2, bx - rx * SKID_HALF, bz - rz * SKID_HALF);
    put(v + 3, bx + rx * SKID_HALF, bz + rz * SKID_HALF);
    this.posAttr.needsUpdate = true;
    this.birthAttr.needsUpdate = true;
  }

  clear() {
    this.birth.fill(-1e6);
    this.birthAttr.needsUpdate = true;
  }
}

export class Effects {
  constructor(scene, { touch = false } = {}) {
    this.touch = touch;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.particles = true; // asap dan debu, dimatikan oleh grafis Rendah
    this.dustOn = false;   // debu hanya di map Gurun
    this.smoke = new Puffs(this.group, {
      max: touch ? SMOKE.maxTouch : SMOKE.max,
      color: 0xc9cdd3,
      grow: 2.6,
      drag: 1.6,
    });
    this.dust = new Puffs(this.group, {
      max: touch ? DUST.maxTouch : DUST.max,
      color: 0xd8b888,
      grow: 0.3,
      drag: 0,
    });
    this.skid = new Skid(this.group);
    this.smokeAcc = 0; // pecahan emisi yang belum jadi partikel
    this.dustAcc = 0;
    this.now = 0;
    // titik terakhir tiap roda belakang (kiri, kanan) saat ban slip
    this.hasPrev = [false, false];
    this.prevX = [0, 0];
    this.prevZ = [0, 0];
  }

  // asap dan debu nyala atau mati (dari grafis). Mati = langsung dibersihkan.
  setParticles(on) {
    this.particles = !!on;
    if (!this.particles) {
      this.smoke.clear();
      this.dust.clear();
    }
  }

  setMap(id) {
    this.dustOn = id === 'gurun';
    this.dust.clear();
  }

  // balapan baru atau kembali ke menu: semua efek dibersihkan
  reset() {
    this.smoke.clear();
    this.dust.clear();
    this.skid.clear();
    this.hasPrev = [false, false];
  }

  // saat tonton ulang: asap dan debu dibersihkan, bekas ban tetap ada
  clearPuffs() {
    this.smoke.clear();
    this.dust.clear();
    this.hasPrev = [false, false];
  }

  // racing: balapan berjalan. throttle: gas pemain (-1..1). nearIdx: titik trek terdekat mobil pemain.
  update(dt, { car, track, racing, throttle, nearIdx }) {
    this.now += dt;
    const th = Math.sin(car.heading);
    const co = Math.cos(car.heading);
    const on = racing && this.particles;

    if (on && throttle > 0) {
      this.smokeAcc += (this.touch ? SMOKE.rateTouch : SMOKE.rate) * dt;
      while (this.smokeAcc >= 1) {
        this.smokeAcc -= 1;
        this.spawnSmoke(car, th, co);
      }
    } else {
      this.smokeAcc = 0;
    }

    if (on && this.dustOn) {
      this.dustAcc += (this.touch ? DUST.rateTouch : DUST.rate) * dt;
      while (this.dustAcc >= 1) {
        this.dustAcc -= 1;
        this.spawnDust(track, nearIdx);
      }
    } else {
      this.dustAcc = 0;
    }

    this.skidMarks(car, th, co, racing && car.slide > SKID_SLIDE && Math.abs(car.speed) > 6);

    this.smoke.update(dt);
    this.dust.update(dt);
    this.skid.setTime(this.now);
  }

  spawnSmoke(car, th, co) {
    // dua knalpot di belakang, kiri dan kanan. Sumbu lokal +Z = belakang mobil
    const side = (Math.random() * 2 - 1) * 0.4;
    const lz = 1.95;
    const x = car.mesh.position.x + side * co + lz * th;
    const z = car.mesh.position.z - side * th + lz * co;
    // dorongan ke belakang dan sedikit ke atas, lalu melambat sendiri
    const sp = 1.2 + Math.random() * 1.2;
    this.smoke.spawn(
      x, 0.4 + Math.random() * 0.1, z,
      th * sp, 0.5 + Math.random() * 0.5, co * sp,
      0.8 + Math.random() * 0.5,
      0.6 + Math.random() * 0.2,
      0.4 + Math.random() * 0.15
    );
  }

  spawnDust(track, nearIdx) {
    // titik di sekitar mobil (30 titik ke depan atau belakang), lalu sisi acak di dalam jalur dekat trek
    const n = track.count;
    const j = (nearIdx + Math.floor(Math.random() * 61) - 30 + n) % n;
    const p = track.points[j];
    const l = track.lefts[j];
    const side = (Math.random() * 2 - 1) * (track.halfWidth + 10);
    const jit = () => (Math.random() * 2 - 1) * 0.3;
    const sp = 0.8 + Math.random() * 0.4;
    this.dust.spawn(
      p.x + l.x * side, 0.3 + Math.random() * 1.6, p.z + l.z * side,
      WIND.x * sp + jit(), WIND.y + jit() * 0.3, WIND.z * sp + jit(),
      4 + Math.random() * 2,
      0.35 + Math.random() * 0.25,
      0.35 + Math.random() * 0.2
    );
  }

  // potongan bekas ban dari kedua roda belakang, selama ban slip
  skidMarks(car, th, co, slipping) {
    const cx = car.mesh.position.x;
    const cz = car.mesh.position.z;
    const rx = co; // arah kanan mobil (sumbu lokal X di dunia)
    const rz = -th;
    for (let w = 0; w < 2; w++) {
      if (!slipping) {
        this.hasPrev[w] = false;
        continue;
      }
      const side = w === 0 ? -0.9 : 0.9;
      const px = cx + side * co + 1.15 * th; // roda belakang, sumbu lokal +Z
      const pz = cz - side * th + 1.15 * co;
      if (!this.hasPrev[w]) {
        this.setPrev(w, px, pz);
        continue;
      }
      const dx = px - this.prevX[w];
      const dz = pz - this.prevZ[w];
      const d = Math.hypot(dx, dz);
      if (d > 6) { // lompat jauh (misal baru di-reset): mulai ulang rantainya
        this.setPrev(w, px, pz);
        continue;
      }
      if (d < SKID_MIN_STEP) continue;
      this.skid.segment(this.prevX[w], this.prevZ[w], px, pz, rx, rz, this.now);
      this.setPrev(w, px, pz);
    }
  }

  setPrev(w, x, z) {
    this.hasPrev[w] = true;
    this.prevX[w] = x;
    this.prevZ[w] = z;
  }
}

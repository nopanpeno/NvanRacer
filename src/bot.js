import { Car } from './car.js';
import { MODELS } from './models.js';

const LOOK_AHEAD = 12;   // titik di depan yang dituju (sekitar 24 unit)
const CORNER_LOOK = 20;  // titik di depan untuk menilai tikungan dekat
const FAR_LOOK = 34;     // titik jauh untuk melihat tikungan yang datang, supaya rem lebih awal
const FAR_WEIGHT = 0.85; // tikungan jauh dihitung sedikit lebih ringan dari yang dekat
const SIDE_LOOK = 9;     // jarak di depan (unit) untuk mengecek mobil lain di jalur
const SIDE_WIDTH = 2.6;  // mobil lain dianggap menghalangi kalau lebih dekat dari ini ke samping (unit)
const SHIFT = 2.0;       // geseran saat menghindar (unit)
const EDGE = 1.6;        // jarak aman dari tepi jalan saat bergeser (unit)

// Bot ikut garis trek. Beda bot = beda kecepatan dan jalur.
export class Bot {
  constructor(track, { color, maxSpeed, lane, model = 'sport' }) {
    this.track = track;
    this.lane = lane; // geser dari tengah jalan
    this.topSpeed = maxSpeed;
    this.baseSpeed = maxSpeed;
    this.shift = 0;  // geseran saat menghindar mobil lain (unit), dihaluskan
    this.rubber = 1; // pengali kecepatan dari penyesuaian jarak, diatur dari main.js
    // tampilan boleh beda, tapi cara jalan bot tetap sama (sudah disetel untuk Sport)
    this.car = new Car({ color, maxSpeed, model, handling: MODELS.sport.handling });
  }

  // ubah kecepatan maksimal (dipakai mode Duel)
  setSpeed(v) {
    this.topSpeed = v;
    this.car.fixed.maxSpeed = v;
    this.car.maxSpeed = v;
  }

  resetSpeed() {
    this.setSpeed(this.baseSpeed);
  }

  // tingkat tikungan antara dua titik (0 = lurus)
  turnAhead(idx, look) {
    const { track } = this;
    const n = track.count;
    const t0 = track.tangents[idx];
    const t1 = track.tangents[(idx + look) % n];
    return Math.acos(Math.max(-1, Math.min(1, t0.x * t1.x + t0.z * t1.z)));
  }

  // geseran jalur untuk menghindar: kalau ada mobil lain di depan dan dekat jalur kita, geser ke sisi yang kosong
  avoidShift(others, idx) {
    const { track, car } = this;
    const fwdX = -Math.sin(car.heading);
    const fwdZ = -Math.cos(car.heading);
    const l = track.lefts[idx];
    const px = car.mesh.position.x;
    const pz = car.mesh.position.z;
    const limit = track.halfWidth - EDGE;
    for (const o of others) {
      if (o === car) continue;
      const rx = o.mesh.position.x - px;
      const rz = o.mesh.position.z - pz;
      const ahead = rx * fwdX + rz * fwdZ;
      if (ahead <= 0 || ahead > SIDE_LOOK) continue;
      const lat = rx * l.x + rz * l.z; // posisi mobil itu ke samping: + kiri, - kanan
      if (Math.abs(lat) >= SIDE_WIDTH) continue;
      // menjauh dari mobil itu, tapi tetap di dalam jalan
      const wanted = lat > 0 ? -SHIFT : SHIFT;
      const inside = Math.max(-limit, Math.min(limit, this.lane + wanted));
      return inside - this.lane;
    }
    return 0;
  }

  update(dt, others = []) {
    const { track, car } = this;
    const n = track.count;
    const idx = track.nearest(car.mesh.position.x, car.mesh.position.z);

    // menghindar: geser jalur kalau ada mobil di depan, lalu kembali saat jalan kosong
    const want = this.avoidShift(others, idx);
    this.shift += (want - this.shift) * Math.min(1, dt * 3);
    const laneNow = this.lane + this.shift;

    // arah: tuju titik di depan, geser ke jalur sendiri
    const aim = track.points[(idx + LOOK_AHEAD) % n];
    const left = track.lefts[(idx + LOOK_AHEAD) % n];
    const dx = aim.x + left.x * laneNow - car.mesh.position.x;
    const dz = aim.z + left.z * laneNow - car.mesh.position.z;
    let diff = Math.atan2(-dx, -dz) - car.heading;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    const steer = Math.max(-1, Math.min(1, diff * 3));

    // kecepatan: pelan sebelum tikungan, dan mulai melambat lebih awal kalau tikungan tajam terlihat jauh
    const turn = Math.max(this.turnAhead(idx, CORNER_LOOK), this.turnAhead(idx, FAR_LOOK) * FAR_WEIGHT);
    // kecepatan maks sekarang: ikut dorongan dan melambat (kena rudal) dari item, lalu penyesuaian jarak
    const target = car.topNow() * Math.max(0.5, 1 - turn * 0.5) * this.rubber;

    const tooFast = car.speed > target + 1;
    car.update(dt, {
      throttle: car.speed < target ? 1 : 0,
      steer,
      brake: tooFast,
    });
    track.constrain(car, dt);
  }
}

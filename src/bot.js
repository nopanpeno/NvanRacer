import { Car } from './car.js';
import { MODELS } from './models.js';

const LOOK_AHEAD = 12;   // titik di depan yang dituju (sekitar 24 unit)
const CORNER_LOOK = 20;  // titik di depan untuk menilai tikungan

// Bot ikut garis trek. Beda bot = beda kecepatan dan jalur.
export class Bot {
  constructor(track, { color, maxSpeed, lane, model = 'sport' }) {
    this.track = track;
    this.lane = lane; // geser dari tengah jalan
    this.topSpeed = maxSpeed;
    this.baseSpeed = maxSpeed;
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

  update(dt) {
    const { track, car } = this;
    const n = track.count;
    const idx = track.nearest(car.mesh.position.x, car.mesh.position.z);

    // arah: tuju titik di depan, geser ke jalur sendiri
    const aim = track.points[(idx + LOOK_AHEAD) % n];
    const left = track.lefts[(idx + LOOK_AHEAD) % n];
    const dx = aim.x + left.x * this.lane - car.mesh.position.x;
    const dz = aim.z + left.z * this.lane - car.mesh.position.z;
    let diff = Math.atan2(-dx, -dz) - car.heading;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    const steer = Math.max(-1, Math.min(1, diff * 3));

    // kecepatan: pelan sebelum tikungan tajam
    const t0 = track.tangents[idx];
    const t1 = track.tangents[(idx + CORNER_LOOK) % n];
    const turn = Math.acos(Math.max(-1, Math.min(1, t0.x * t1.x + t0.z * t1.z)));
    // kecepatan maks sekarang: ikut dorongan dan melambat (kena rudal) dari item
    const target = car.topNow() * Math.max(0.5, 1 - turn * 0.5);

    const tooFast = car.speed > target + 1;
    car.update(dt, {
      throttle: car.speed < target ? 1 : 0,
      steer,
      brake: tooFast,
    });
    track.constrain(car, dt);
  }
}

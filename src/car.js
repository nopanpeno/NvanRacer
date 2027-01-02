import * as THREE from 'three';
import { MODELS, TAIL_IDLE, TAIL_BRAKE } from './models.js';
import { disposeTree } from './util.js';
import { WET_TURN, WET_TOP } from './weather.js';

// Fisika palsu: mobil geser maju sesuai arah, belok sesuai sudut.
const MAX_REVERSE = 12;

// Efek item (aturan pakai dan lama efek ada di items.js)
const BOOST_ACCEL = 1.6; // tenaga dikali saat dorongan
const BOOST_TOP = 1.25;  // kecepatan maks dikali saat dorongan
const SLOW_TOP = 0.55;   // kecepatan maks dikali saat kena rudal
const SLIP_TIME = 1;     // detik kehilangan cengkeram di oli

// bayangan lembut: gradien bulat, dibuat sekali dan dipakai semua mobil
let shadowTexture = null;
function getShadowTexture() {
  if (!shadowTexture) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(64, 64, 6, 64, 64, 62);
    grad.addColorStop(0, 'rgba(0,0,0,0.55)');
    grad.addColorStop(0.6, 'rgba(0,0,0,0.3)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    shadowTexture = new THREE.CanvasTexture(c);
  }
  return shadowTexture;
}

export class Car {
  // handling dan maxSpeed bisa dipaksa dari luar (dipakai bot). Kalau tidak, ikut model.
  // gasRamp = berapa cepat gas naik dari 0 ke penuh, per detik (2 = setengah detik).
  // Kosong = gas langsung penuh (bot).
  constructor({ color = 0xe63946, model = 'sport', maxSpeed, handling, gasRamp = null } = {}) {
    this.color = color;
    this.fixed = { maxSpeed, handling };
    this.gasRamp = gasRamp;
    this.gas = 0;       // gas yang sedang dipakai, 0..1
    this.braking = false;
    this.speed = 0;
    this.heading = 0; // 0 = menghadap -Z
    this.steerVis = 0;
    this.roll = 0;
    this.pitch = 0;
    this.slide = 0;    // perkiraan geser samping (m/s2): kecepatan x laju belok. Dipakai bekas ban.
    this.boostT = 0;   // sisa dorongan (detik)
    this.slowT = 0;    // sisa melambat karena rudal (detik)
    this.wet = false;  // aspal basah saat hujan: belok dan laju batas sedikit turun (lihat weather.js)
    this.slipT = 0;    // sisa kehilangan cengkeram karena oli (detik)
    this.slipKick = 0; // putaran total (rad) selama kehilangan cengkeram

    this.mesh = new THREE.Group();

    // bayangan bulat di tanah
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 5.6),
      new THREE.MeshBasicMaterial({ map: getShadowTexture(), transparent: true, depthWrite: false })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.04;
    this.mesh.add(shadow);

    this.setModel(model);
  }

  // ganti model dan statistik sekaligus (dipakai untuk upgrade pemain). stats null = bawaan model
  configure(model, stats = null) {
    this.fixed = stats ? { maxSpeed: stats.maxSpeed, handling: stats.handling } : {};
    this.setModel(model);
  }

  setModel(model) {
    if (this.body) {
      this.mesh.remove(this.body);
      disposeTree(this.body);
    }
    const def = MODELS[model] ?? MODELS.sport;
    this.model = MODELS[model] ? model : 'sport';
    const built = def.build(this.color);
    this.body = built.group;
    this.wheels = built.wheels;
    this.brakeLights = built.brakeLights;
    this.braking = false;
    this.mesh.add(this.body);
    this.body.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    this.handling = this.fixed.handling ?? def.handling;
    this.maxSpeed = this.fixed.maxSpeed ?? this.handling.maxSpeed;
  }

  // efek item: dorongan, melambat, dan kehilangan cengkeram
  boost(sec) {
    this.boostT = sec;
  }

  slowDown(sec) {
    this.slowT = sec;
  }

  slip(kick) {
    this.slipT = SLIP_TIME;
    this.slipKick = kick;
  }

  clearEffects() {
    this.boostT = 0;
    this.slowT = 0;
    this.slipT = 0;
    this.slipKick = 0;
  }

  // kecepatan maks sekarang, sudah termasuk dorongan dan melambat
  topNow() {
    let top = this.maxSpeed;
    if (this.boostT > 0) top *= BOOST_TOP;
    if (this.slowT > 0) top *= SLOW_TOP;
    if (this.wet) top *= WET_TOP;
    return top;
  }

  update(dt, input) {
    const h = this.handling;
    const prevSpeed = this.speed;
    this.boostT = Math.max(0, this.boostT - dt);
    this.slowT = Math.max(0, this.slowT - dt);
    this.slipT = Math.max(0, this.slipT - dt);
    const top = this.topNow();
    // kehilangan cengkeram: belokan diabaikan dan mobil berputar pelan sampai habis
    const steer = this.slipT > 0 ? 0 : input.steer;
    if (this.slipT > 0) this.heading += (this.slipKick / SLIP_TIME) * dt;

    // gas naik pelan sampai penuh, lepas gas langsung nol
    if (input.throttle > 0) {
      this.gas = this.gasRamp ? Math.min(1, this.gas + this.gasRamp * dt) : 1;
    } else {
      this.gas = 0;
    }

    // gas dan rem
    if (input.throttle > 0) {
      this.speed += h.accel * (this.boostT > 0 ? BOOST_ACCEL : 1) * this.gas * dt;
    } else if (input.throttle < 0) {
      // tekan mundur: rem dulu kalau masih maju
      this.speed -= (this.speed > 0 ? h.brake : h.accel) * dt;
    } else {
      const d = Math.min(Math.abs(this.speed), h.drag * dt);
      this.speed -= Math.sign(this.speed) * d;
    }

    if (input.brake) {
      const d = Math.min(Math.abs(this.speed), h.brake * dt);
      this.speed -= Math.sign(this.speed) * d;
    }

    if (this.slipT > 0) this.speed *= Math.exp(-1.5 * dt); // roda selip, laju turun
    // di atas batas (habis dorongan atau kena rudal): turun pelan, tidak langsung
    if (this.speed > top) this.speed += (top - this.speed) * Math.min(1, 3 * dt);
    this.speed = THREE.MathUtils.clamp(this.speed, -MAX_REVERSE, top);

    // lampu rem nyala saat rem atau saat tekan mundur sambil masih maju
    this.setBraking(!!input.brake || (input.throttle < 0 && prevSpeed > 0.5));

    // belok: makin pelan, makin kecil belokan. Mundur belok terbalik.
    const speedFactor = Math.min(Math.abs(this.speed) / 8, 1);
    const dir = this.speed >= 0 ? 1 : -1;
    const yaw = steer * h.turn * speedFactor * dir * (this.wet ? WET_TURN : 1); // laju belok, rad/detik
    this.heading += yaw * dt;
    // fisika ini tidak punya slip sungguhan. Geser samping dihitung dari belokan cepat, untuk bekas ban saja.
    this.slide = Math.abs(this.speed * yaw);

    // geser maju
    this.mesh.position.x -= Math.sin(this.heading) * this.speed * dt;
    this.mesh.position.z -= Math.cos(this.heading) * this.speed * dt;
    this.mesh.rotation.y = this.heading;

    this.animate(dt, steer, speedFactor, dt > 0 ? (this.speed - prevSpeed) / dt : 0);
  }

  setBraking(on) {
    if (on === this.braking) return;
    this.braking = on;
    for (const m of this.brakeLights) m.emissiveIntensity = on ? TAIL_BRAKE : TAIL_IDLE;
  }

  // gerak tampilan saja: roda berputar dan belok, badan miring
  animate(dt, steer, speedFactor, accel) {
    const k = 1 - Math.exp(-10 * dt);

    this.steerVis += (steer * 0.45 - this.steerVis) * k;
    for (const w of this.wheels) {
      w.spin.rotation.x -= (this.speed * dt) / w.r;
      if (w.front) w.pivot.rotation.y = this.steerVis;
    }

    const rollTarget = -steer * speedFactor * 0.045;
    const pitchTarget = THREE.MathUtils.clamp(accel * 0.0014, -0.045, 0.045);
    this.roll += (rollTarget - this.roll) * k;
    this.pitch += (pitchTarget - this.pitch) * k;
    this.body.rotation.z = this.roll;
    this.body.rotation.x = this.pitch;
  }
}

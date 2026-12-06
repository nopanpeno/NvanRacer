import * as THREE from 'three';

// Fisika palsu: mobil geser maju sesuai arah, belok sesuai sudut.
const MAX_SPEED = 40;      // unit per detik
const MAX_REVERSE = 12;
const ACCEL = 25;
const BRAKE = 50;
const DRAG = 8;            // pelan sendiri kalau lepas gas
const TURN_RATE = 2.2;     // radian per detik

export class Car {
  constructor({ color = 0xe63946, maxSpeed = MAX_SPEED } = {}) {
    this.maxSpeed = maxSpeed;
    this.speed = 0;
    this.heading = 0; // 0 = menghadap -Z

    this.mesh = new THREE.Group();

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(1.6, 0.5, 3.2),
      new THREE.MeshStandardMaterial({ color })
    );
    body.position.y = 0.45;

    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(1.2, 0.4, 1.4),
      new THREE.MeshStandardMaterial({ color: 0x1d3557 })
    );
    cabin.position.set(0, 0.9, 0.2);

    const wheelGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.3, 12);
    wheelGeo.rotateZ(Math.PI / 2);
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111111 });
    for (const [x, z] of [[-0.85, -1.1], [0.85, -1.1], [-0.85, 1.1], [0.85, 1.1]]) {
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.position.set(x, 0.35, z);
      this.mesh.add(w);
    }

    this.mesh.add(body, cabin);
  }

  update(dt, input) {
    // gas dan rem
    if (input.throttle > 0) {
      this.speed += ACCEL * dt;
    } else if (input.throttle < 0) {
      // tekan mundur: rem dulu kalau masih maju
      this.speed -= (this.speed > 0 ? BRAKE : ACCEL) * dt;
    } else {
      const d = Math.min(Math.abs(this.speed), DRAG * dt);
      this.speed -= Math.sign(this.speed) * d;
    }

    if (input.brake) {
      const d = Math.min(Math.abs(this.speed), BRAKE * dt);
      this.speed -= Math.sign(this.speed) * d;
    }

    this.speed = THREE.MathUtils.clamp(this.speed, -MAX_REVERSE, this.maxSpeed);

    // belok: makin pelan, makin kecil belokan. Mundur belok terbalik.
    const speedFactor = Math.min(Math.abs(this.speed) / 8, 1);
    const dir = this.speed >= 0 ? 1 : -1;
    this.heading += input.steer * TURN_RATE * speedFactor * dir * dt;

    // geser maju
    this.mesh.position.x -= Math.sin(this.heading) * this.speed * dt;
    this.mesh.position.z -= Math.cos(this.heading) * this.speed * dt;
    this.mesh.rotation.y = this.heading;
  }
}

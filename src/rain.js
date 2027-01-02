import * as THREE from 'three';

// Partikel hujan: garis-garis pendek yang jatuh di sekitar mobil. Satu objek, satu panggilan gambar.
const COUNT = 700;
const BOX = { x: 30, y: 16, z: 30 }; // kotak hujan, dihitung dari posisi mobil
const FALL = [26, 36];               // kecepatan jatuh (satuan dunia per detik)
const STREAK = [0.35, 1.5, 0.0];     // dari kepala tetes ke ekornya (garis hampir tegak)

export class Rain {
  constructor(scene) {
    this.on = false;
    this.active = COUNT;
    this.ox = new Float32Array(COUNT);
    this.oy = new Float32Array(COUNT);
    this.oz = new Float32Array(COUNT);
    this.vy = new Float32Array(COUNT);
    for (let i = 0; i < COUNT; i++) {
      this.respawn(i, true);
    }
    this.pos = new Float32Array(COUNT * 6);
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.mat = new THREE.LineBasicMaterial({
      color: 0xc4d8ea,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
    });
    this.obj = new THREE.LineSegments(this.geo, this.mat);
    this.obj.frustumCulled = false; // posisinya ikut mobil, jadi tidak perlu dihitung ulang
    this.obj.visible = false;
    this.obj.renderOrder = 2;
    scene.add(this.obj);
  }

  respawn(i, anywhere) {
    this.ox[i] = (Math.random() * 2 - 1) * BOX.x;
    this.oy[i] = anywhere ? Math.random() * BOX.y : BOX.y;
    this.oz[i] = (Math.random() * 2 - 1) * BOX.z;
    this.vy[i] = FALL[0] + Math.random() * (FALL[1] - FALL[0]);
  }

  // kepadatan 0..1: grafis Rendah memakai sedikit tetes saja
  setDensity(d) {
    this.active = Math.round(COUNT * Math.max(0, Math.min(1, d)));
    this.geo.setDrawRange(0, this.active * 2);
  }

  setOn(on) {
    this.on = !!on;
    this.obj.visible = this.on;
  }

  update(dt, center) {
    if (!this.on) return;
    const cx = center.x, cy = center.y, cz = center.z;
    const p = this.pos;
    for (let i = 0; i < this.active; i++) {
      this.oy[i] -= this.vy[i] * dt;
      if (this.oy[i] < -2) this.respawn(i, false);
      const hx = cx + this.ox[i], hy = cy + this.oy[i], hz = cz + this.oz[i];
      const k = i * 6;
      p[k] = hx;
      p[k + 1] = hy;
      p[k + 2] = hz;
      p[k + 3] = hx + STREAK[0];
      p[k + 4] = hy + STREAK[1];
      p[k + 5] = hz + STREAK[2];
    }
    this.geo.attributes.position.needsUpdate = true;
  }
}

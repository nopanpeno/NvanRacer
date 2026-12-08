// Peta kecil di pojok kanan atas: bentuk trek + titik tiap mobil.
// Trek digambar sekali per map (kanvas cadangan). Tiap frame cuma titik mobil.
const SIZE = 150;   // sisi peta paling besar, piksel CSS (layar pendek: lebih kecil, lihat --nr-map)
const PAD = 12;     // ruang kosong di tepi

export class Minimap {
  constructor() {
    // ukuran peta dibagi ke speed dan tombol jeda lewat variabel CSS, supaya tumpukan di kanan atas tidak numpuk
    document.documentElement.style.setProperty('--nr-map', `min(${SIZE}px, 28vh)`);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.dpr = dpr;
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.canvas.height = Math.round(SIZE * dpr);
    this.canvas.style.cssText =
      'position:fixed;right:16px;top:16px;width:var(--nr-map);height:var(--nr-map);' +
      'border-radius:12px;background:rgba(10,14,20,0.55);border:1px solid rgba(255,255,255,0.18);' +
      'pointer-events:none;z-index:4;';
    document.body.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d');

    this.base = document.createElement('canvas'); // gambar trek
    this.base.width = this.base.height = this.canvas.width;
    this.scale = 1;
    this.ox = 0;
    this.oz = 0;
  }

  setVisible(visible) {
    this.canvas.style.display = visible ? '' : 'none';
  }

  // dipanggil tiap ganti map
  setTrack(track) {
    const pts = track.points;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const p of pts) {
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minZ = Math.min(minZ, p.z);
      maxZ = Math.max(maxZ, p.z);
    }
    const w = this.canvas.width;
    const pad = PAD * this.dpr;
    // satu skala untuk dua sumbu, trek di tengah
    this.scale = Math.min((w - 2 * pad) / (maxX - minX || 1), (w - 2 * pad) / (maxZ - minZ || 1));
    this.ox = w / 2 - ((minX + maxX) / 2) * this.scale;
    this.oz = w / 2 - ((minZ + maxZ) / 2) * this.scale;

    const g = this.base.getContext('2d');
    g.clearRect(0, 0, w, w);
    g.lineJoin = 'round';
    g.lineCap = 'round';
    const road = Math.max(4 * this.dpr, track.halfWidth * 2 * this.scale);
    const path = () => {
      g.beginPath();
      pts.forEach((p, i) => {
        const [x, y] = this.toMap(p.x, p.z);
        if (i) g.lineTo(x, y);
        else g.moveTo(x, y);
      });
      g.closePath();
    };
    path();
    g.strokeStyle = 'rgba(255,255,255,0.9)'; // tepi
    g.lineWidth = road + 2 * this.dpr;
    g.stroke();
    path();
    g.strokeStyle = '#2b3038'; // aspal
    g.lineWidth = road;
    g.stroke();

    // garis start
    const [sx, sy] = this.toMap(pts[0].x, pts[0].z);
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(sx, sy, 3 * this.dpr, 0, Math.PI * 2);
    g.fill();
  }

  toMap(x, z) {
    return [x * this.scale + this.ox, z * this.scale + this.oz];
  }

  // racers[0] = pemain
  update(racers) {
    const { ctx, canvas, dpr } = this;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(this.base, 0, 0);

    // bot dulu, pemain terakhir supaya selalu di atas
    for (let i = racers.length - 1; i >= 0; i--) {
      const car = racers[i];
      const [x, y] = this.toMap(car.mesh.position.x, car.mesh.position.z);
      ctx.beginPath();
      ctx.arc(x, y, (i === 0 ? 5 : 3.5) * dpr, 0, Math.PI * 2);
      ctx.fillStyle = i === 0 ? '#ffffff' : '#' + car.color.toString(16).padStart(6, '0');
      ctx.fill();
      ctx.lineWidth = (i === 0 ? 2 : 1.2) * dpr;
      ctx.strokeStyle = i === 0 ? '#ff3b3b' : 'rgba(0,0,0,0.7)';
      ctx.stroke();
    }
  }
}

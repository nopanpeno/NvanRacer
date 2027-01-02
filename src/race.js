// Ukur kemajuan tiap pembalap di trek, untuk urutan posisi.
// progress naik terus tiap titik jalan dilewati (tidak balik ke 0 tiap lap).
export class Progress {
  constructor(pointCount, startIdx) {
    this.n = pointCount;
    // start di belakang garis: kemajuan negatif
    this.value = startIdx > pointCount / 2 ? startIdx - pointCount : startIdx;
    this.prevIdx = startIdx;
  }

  update(idx) {
    const n = this.n;
    let d = idx - this.prevIdx;
    if (d < -n / 2) d += n;
    if (d > n / 2) d -= n;
    this.value += d;
    this.prevIdx = idx;
  }
}

// posisi 1..N dari daftar progress (indeks 0 = pemain)
export function placeOf(progresses, i) {
  let place = 1;
  for (let j = 0; j < progresses.length; j++) {
    if (j !== i && progresses[j].value > progresses[i].value) place++;
  }
  return place;
}

// dorong mobil yang terlalu dekat supaya tidak saling tembus.
// Kembalikan daftar pasangan [a, b] yang sedang bersentuhan (dipakai untuk getaran kamera).
export function separate(cars, minDist = 2.6) {
  const touching = [];
  for (let a = 0; a < cars.length; a++) {
    for (let b = a + 1; b < cars.length; b++) {
      const pa = cars[a].mesh.position;
      const pb = cars[b].mesh.position;
      const dx = pb.x - pa.x;
      const dz = pb.z - pa.z;
      const d = Math.hypot(dx, dz);
      if (d >= minDist || d < 1e-6) continue;
      touching.push([a, b]);
      const push = (minDist - d) / 2;
      pa.x -= (dx / d) * push;
      pa.z -= (dz / d) * push;
      pb.x += (dx / d) * push;
      pb.z += (dz / d) * push;
    }
  }
  return touching;
}

// Aturan balapan: berapa lap, siapa finis duluan, waktu total.
export class Race {
  constructor(pointCount, racerCount, totalLaps) {
    this.n = pointCount;
    this.totalLaps = totalLaps;
    this.clock = 0;          // detik sejak GO
    this.finished = [];      // nomor pembalap, urut finis
    this.finishTime = new Array(racerCount).fill(null);
  }

  update(dt, progresses) {
    this.clock += dt;
    const goal = this.totalLaps * this.n;
    progresses.forEach((p, i) => {
      if (this.finishTime[i] == null && p.value >= goal) {
        this.finishTime[i] = this.clock;
        this.finished.push(i);
      }
    });
  }

  hasFinished(i) {
    return this.finishTime[i] != null;
  }

  // posisi akhir 1..N, 0 kalau belum finis
  finalPlace(i) {
    return this.finished.indexOf(i) + 1;
  }

  // urutan lengkap: yang sudah finis (sesuai waktu finis), lalu yang belum finis menurut jarak tempuh
  finalOrder(progresses) {
    const rest = progresses
      .map((_, i) => i)
      .filter((i) => !this.hasFinished(i))
      .sort((a, b) => progresses[b].value - progresses[a].value);
    return [...this.finished, ...rest];
  }

  // nomor lap yang sedang dijalani, 1..totalLaps
  lapOf(progress) {
    const lap = Math.floor(Math.max(0, progress.value) / this.n) + 1;
    return Math.min(lap, this.totalLaps);
  }
}

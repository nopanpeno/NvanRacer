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

// dorong mobil yang terlalu dekat supaya tidak saling tembus
export function separate(cars, minDist = 2.6) {
  for (let a = 0; a < cars.length; a++) {
    for (let b = a + 1; b < cars.length; b++) {
      const pa = cars[a].mesh.position;
      const pb = cars[b].mesh.position;
      const dx = pb.x - pa.x;
      const dz = pb.z - pa.z;
      const d = Math.hypot(dx, dz);
      if (d >= minDist || d < 1e-6) continue;
      const push = (minDist - d) / 2;
      pa.x -= (dx / d) * push;
      pa.z -= (dz / d) * push;
      pb.x += (dx / d) * push;
      pb.z += (dz / d) * push;
    }
  }
}

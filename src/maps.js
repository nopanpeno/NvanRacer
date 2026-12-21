// Empat map. Tiap map: bentuk trek (titik kontrol x, z) dan tema (warna, suasana).
// Trek tertutup, dihaluskan jadi spline. Kalau mengubah titik, jalankan tes trek
// (jarak antar bagian jalan dan radius tikungan) supaya tidak saling tabrak.

export const MAPS = {
  sirkuit: {
    label: 'Sirkuit',
    blurb: 'Rumput dan pohon. Trek pendek dengan tikungan lebar.',
    halfWidth: 9,
    points: [
      [0, -120], [80, -110], [130, -40], [100, 30], [40, 50],
      [30, 110], [-40, 140], [-110, 100], [-120, 20], [-80, -50], [-60, -100],
    ],
    theme: {
      sky: 0x87b8e8, skyTop: 0x3d78cc, fogNear: 60, fogFar: 220,
      hemiSky: 0xffffff, hemiGround: 0x445544, hemiIntensity: 1.3,
      sunColor: 0xffffff, sunIntensity: 1.2, sunPos: [30, 50, 20],
      ground: 0x437a43, grid: null, shoulder: 0x9a9582,
      grass: true, verge: [0x58a050, 0x4b9145], // rumput potong bergaris di sisi trek
      road: 0x3a3d42, lineColor: 0xf2f2f2,
      hills: [0x3d7a3f, 0x356b37, 0x468a48], clouds: 11,
      wallA: 0xd62828, wallB: 0xf5f5f5,
    },
    scenery: 'trees',
  },

  gurun: {
    label: 'Gurun',
    blurb: 'Pasir, batu, dan kaktus. Trek panjang dengan belokan berliku.',
    halfWidth: 8,
    start: 1,
    points: [
      [-136, -96], [-56, -120], [32, -104], [104, -120], [172, -80], [188, -16],
      [152, 36], [96, 40], [68, 80], [96, 124], [160, 136], [180, 188],
      [120, 220], [32, 204], [-24, 164], [-88, 172], [-148, 136], [-160, 72],
      [-120, 24], [-148, -32],
    ],
    theme: {
      sky: 0xf2c08a, skyTop: 0x6c9fd8, fogNear: 70, fogFar: 260,
      hemiSky: 0xffe6c4, hemiGround: 0x8a6a40, hemiIntensity: 1.35,
      sunColor: 0xffd9a0, sunIntensity: 1.5, sunPos: [-60, 40, 30],
      ground: 0xd9b36c, grid: null, shoulder: 0xb88a4a,
      road: 0x4a4540, lineColor: 0xf5ecd6,
      hills: [0xd9b36c, 0xcfa55c, 0xe0bc7a], clouds: 5,
      wallA: 0x2b2b2b, wallB: 0xf2b705,
    },
    scenery: 'desert',
  },

  malam: {
    label: 'Kota Malam',
    blurb: 'Malam hari di tengah gedung. Lurusan panjang dan tikungan tajam.',
    halfWidth: 9,
    start: 1,
    points: [
      [-140, -80], [-40, -80], [60, -80], [140, -80], [175, -50], [175, 10],
      [145, 40], [102, 40], [70, 56], [60, 76], [70, 98], [102, 110], [150, 112], [175, 140],
      [160, 185], [100, 200], [20, 200], [-40, 170], [-90, 185], [-150, 170],
      [-175, 120], [-165, 40], [-175, -20], [-170, -55],
    ],
    theme: {
      sky: 0x16213f, skyTop: 0x04070f, fogNear: 40, fogFar: 190,
      hemiSky: 0x7488cc, hemiGround: 0x262640, hemiIntensity: 1.7,
      sunColor: 0x9db0ff, sunIntensity: 0.95, sunPos: [-40, 60, 30],
      ground: 0x12141f, grid: 0x1d3a5c, shoulder: 0x3a4660,
      road: 0x2e3139, lineColor: 0xffd23f,
      wallA: 0x00d4ff, wallB: 0xff2bd6, neonWalls: true,
    },
    scenery: 'city',
  },

  pantai: {
    label: 'Pantai',
    blurb: 'Jalan pesisir dengan laut di sisi kanan. Pohon kelapa dan tikungan tajam.',
    halfWidth: 9,
    points: [
      [-130, -120], [-40, -150], [60, -135], [130, -95], [150, -30], [150, 25],
      [112, 70], [125, 110], [85, 150], [20, 115], [-15, 70], [-70, 105],
      [-125, 145], [-165, 85], [-140, 20], [-160, -50],
    ],
    theme: {
      sky: 0x9fd8f0, skyTop: 0x3a8fd8, fogNear: 90, fogFar: 280,
      hemiSky: 0xffffff, hemiGround: 0xc8b48a, hemiIntensity: 1.4,
      sunColor: 0xfff4d6, sunIntensity: 1.3, sunPos: [-30, 60, -20],
      ground: 0x6aa84f, grid: null, shoulder: 0xd8c08a, grass: true, sand: 0xe6c98f,
      road: 0x3a3d42, lineColor: 0xf2f2f2,
      clouds: 9, sea: 0x2f8fc4,
      wallA: 0x1f7fbf, wallB: 0xf5f5f5,
    },
    scenery: 'beach',
  },
};

export const MAP_IDS = Object.keys(MAPS);

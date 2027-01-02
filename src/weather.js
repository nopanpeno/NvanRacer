// Cuaca: cerah atau hujan. Hujan membuat aspal licin (belok dan laju sedikit turun),
// jalan lebih mengkilap, langit lebih kelabu, dan ada partikel hujan (lihat rain.js).

export const WEATHER = {
  cerah: { label: 'Cerah', intro: 'Cerah: aspal kering, cengkeram penuh.' },
  hujan: { label: 'Hujan', intro: 'Hujan: aspal licin. Belok dan laju sedikit lebih pelan.' },
};
export const WEATHER_IDS = Object.keys(WEATHER);

export const WET_TURN = 0.86; // pengali laju belok saat aspal basah
export const WET_TOP = 0.94;  // pengali batas laju saat aspal basah
export const WET_REFL = 1.7;  // kekuatan pantulan jalan basah (kering 1.2)
export const WET_ROUGH = 0.55; // kekasaran jalan basah (kering 0.95)
export const WET_TINT = 0.72; // warna jalan basah dikali ini (lebih gelap)

import { setReflStrength } from './reflection.js';

const KEY = 'nvanracer.cuaca';

export function loadWeather() {
  try {
    const v = localStorage.getItem(KEY);
    return WEATHER_IDS.includes(v) ? v : 'cerah';
  } catch {
    return 'cerah';
  }
}

export function saveWeather(id) {
  try {
    localStorage.setItem(KEY, id);
  } catch {
    // abaikan
  }
}

// langit dan kabut saat hujan: ditarik ke abu-abu dan dibuat lebih gelap. rgb linear 0..1
export function rainSky(rgb) {
  const g = (rgb[0] + rgb[1] + rgb[2]) / 3;
  return rgb.map((c) => (c * 0.4 + g * 0.6) * 0.82);
}

// jalan (material yang diberi tanda road di track.js): basah atau kering
export function setRoadWet(material, wet) {
  material.roughness = wet ? WET_ROUGH : 0.95;
  material.color.setScalar(wet ? WET_TINT : 1);
  setReflStrength(material, wet ? WET_REFL : 1.2);
}

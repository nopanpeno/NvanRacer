# NvanRacer

Game balap 3D di browser. Lawan 3 bot, kejar lap tercepat, dan pecahkan rekormu sendiri.

**Main sekarang:** https://nopanpeno.github.io/NvanRacer/

![Sirkuit](docs/sirkuit.jpg)

| Gurun | Kota Malam |
| --- | --- |
| ![Gurun](docs/gurun.jpg) | ![Kota Malam](docs/kota-malam.jpg) |

## Fitur

- 4 map dengan bentuk trek dan suasana yang beda
- 4 mode: Balapan (lawan 3 bot), Time Trial (sendirian, ada ghost lap tercepat), Duel (satu lawan satu, lawan Mudah/Sedang/Sulit), dan Kejuaraan (4 balapan berurutan di 4 map, 3 lap tiap ronde, poin per posisi finis, klasemen di antara ronde, progres tersimpan di browser)
- Grafik lebih realistis: tone mapping film, bayangan matahari yang ikut mobil pemain, pantulan lingkungan, dan cat mobil berlapis clear coat. HP memakai bayangan lebih kecil
- Efek cahaya: lampu depan, lampu rem, dan jendela malam bersinar (bloom). Preset Tinggi menambah kontak bayangan di sudut tembok dan bawah mobil (ambient occlusion). Aspal punya relief dan kekasaran yang bervariasi, dan tepi mobil diberi cahaya biru tipis
- Pantulan jalan dan laut: mobil dan lingkungan tercermin di aspal basah dan permukaan laut (planar reflection). Efek ini ikut preset Tinggi
- Objek dibuat lebih mirip aslinya: tembok beton berprofil dengan puncak membulat, tribun dengan tangga, pagar, dan kanopi, gedung Kota Malam dengan menara kecil dan antena, serta bodi mobil dengan tepi membulat dan lampu berbentuk kapsul
- Pengaturan grafis lewat tombol "Grafis" di menu: preset Rendah, Sedang, dan Tinggi, atau atur pantulan jalan, ambient occlusion, dan bloom satu per satu. Pilihan disimpan di browser. Default PC adalah Tinggi, dan default HP adalah Sedang
- Garasi: koin didapat dari posisi finis (tidak di Time Trial). Pakai koin untuk menaikkan kecepatan maks, tenaga, dan belok mobil pemain (5 level tiap statistik), atau membuka model Rally
- Duel punya 4 tingkat lawan: Mudah, Sedang, Sulit, dan Ekstrem
- Cuaca: Cerah atau Hujan (dipilih di menu, berlaku untuk semua mode). Saat hujan, aspal basah dan licin (belok dan laju batas sedikit turun), jalan lebih mengkilap, langit lebih kelabu, dan ada partikel tetes hujan. Preset Rendah memakai tetes lebih sedikit
- Sirkuit punya rumput potong bergaris, pohon pinus dan bulat, semak, bunga, kolam, dan tumpukan ban di tikungan tajam
- Tembok punya celah di bagian lurus: bahu jalan lebar tempat mobil boleh keluar, tapi melambat
- 2 model mobil dengan cara kendali yang beda
- Balapan lawan 3 bot, pilih 1, 3, atau 5 lap
- Hitung mundur, posisi balapan langsung, dan layar hasil
- Efek visual: asap knalpot, debu pasir di Gurun, bekas ban saat belok cepat, dan getaran kamera saat tabrakan. Partikel mati di preset Rendah
- Tonton ulang lap terakhir di layar hasil, dengan kamera di belakang mobil
- Rekor lap tercepat, disimpan per map dan per model mobil
- Tombol jeda saat balapan (lanjut, ulangi, atau kembali ke menu)
- Bisa dimainkan di laptop (keyboard) dan HP (tombol sentuh)
- Bisa dipasang ke layar utama HP atau PC (PWA). Setelah pernah dibuka dengan internet, game bisa dibuka dan dimainkan tanpa internet
- Suara mesin dan efek dibuat dari kode, tanpa file audio

## Cara main

| Aksi | Keyboard | Layar sentuh |
| --- | --- | --- |
| Gas | `W` atau panah atas | tombol **GAS** |
| Rem dan mundur | `S` atau panah bawah | tombol **REM** |
| Belok | `A` `D` atau panah kiri kanan | tombol panah kiri dan kanan |
| Rem (tanpa mundur) | `Spasi` | - |
| Jeda | `Esc` atau `P` | tombol jeda di kanan atas |
| Suara nyala atau mati | `M` | tombol di menu atau panel jeda |

Banyak jari sekaligus bisa, jadi belok sambil gas jalan. Balapan jeda sendiri kalau tab disembunyikan.

## Map

| Map | Suasana | Panjang trek |
| --- | --- | --- |
| Sirkuit | Rumput, pohon, bukit, langit biru. Tikungan lebar | sekitar 820 unit |
| Gurun | Pasir, kaktus, batu, bukit pasir. Trek sempit dan berliku | sekitar 1380 unit |
| Kota Malam | Gedung berjendela menyala, lampu jalan, tembok neon. Lurusan panjang dan tikungan tajam | sekitar 1330 unit |
| Pantai | Jalan pesisir, laut di sisi kanan, pasir, dan pohon kelapa. Tikungan tajam di ujung | sekitar 1130 unit |

## Model mobil

| Model | Kecepatan maks | Tenaga | Belok | Catatan |
| --- | --- | --- | --- | --- |
| Sport | 40 | 25 | 2,2 | Seimbang, mudah dikendalikan |
| Formula | 43 | 29 | 1,95 | Lebih kencang, tapi lebih berat saat belok |

## Jalankan di komputer

Butuh [Node.js](https://nodejs.org) 20 atau lebih baru.

```bash
npm install
npm run dev        # buka alamat yang tampil di terminal
```

Perintah lain:

```bash
npm run build      # hasil build ada di folder dist
npm run preview    # coba hasil build di alamat lokal
```

## Deploy ke GitHub Pages

Deploy jalan otomatis lewat GitHub Actions (`.github/workflows/deploy.yml`) setiap ada push ke `main`.

1. Di repo: **Settings > Pages > Source**, pilih **GitHub Actions**.
2. Merge perubahan ke `main`.
3. Tunggu tab **Actions** hijau. Game tampil di `https://<username>.github.io/NvanRacer/`.

`base` di `vite.config.js` harus sama persis dengan nama repo (`/NvanRacer/`, huruf besar kecil juga). Kalau nama repo diganti, ubah juga di sana.

## Isi proyek

```
src/
  main.js      alur permainan: menu, hitung mundur, balapan, jeda, hasil
  maps.js      data map: bentuk trek, lebar jalan, warna, suasana
  track.js     membangun jalan, tembok, garis start, gerbang. Menjaga mobil tetap di jalan
  openings.js  memilih celah tembok otomatis dari bentuk trek
  modes.js     daftar mode dan tingkat lawan Duel
  kejuaraan.js urutan map Kejuaraan, poin, klasemen, dan progres tersimpan
  ghost.js     rekam dan putar ulang lap tercepat (Time Trial) dan lap terakhir (Tonton ulang)
  effects.js   asap knalpot, debu Gurun, dan bekas ban (pool tetap)
  scenery.js   hiasan tiap map: tanah, pohon, kaktus, gedung, tribun, langit
  models.js    bentuk dan cara kendali tiap model mobil
  car.js       gerak mobil, putaran roda, kemiringan badan
  bot.js       bot lawan: ikut garis trek dan melambat sebelum tikungan
  race.js      posisi balapan, urutan finis (termasuk urutan akhir ronde), mobil saling dorong
  lap.js       hitung lap, waktu, rekor tersimpan
  input.js     keyboard dan tombol sentuh jadi satu masukan
  touch.js     tombol sentuh di layar
  ui.js        menu, hitung mundur, panel jeda, layar hasil
  hud.js       tampilan posisi, lap, waktu, kecepatan
  audio.js     suara dari WebAudio
  util.js      alat bantu (buang memori, kanvas)
docs/          tangkapan layar untuk README
```

## Mengubah dan menambah

**Map baru.** Tambah satu isi di `src/maps.js`: daftar titik trek `[x, z]` yang tertutup, lebar jalan (`halfWidth`), warna di `theme`, dan nama suasana di `scenery`. Aturan titik trek:

- Dua bagian jalan yang berjauhan di sepanjang trek harus berjarak sedikitnya `2 x (halfWidth + 1) + 4` unit.
- Tikungan paling tajam punya radius sedikitnya `halfWidth + 4`.
- `start` memilih titik kontrol untuk garis start. Pilih yang ada di bagian lurus supaya empat mobil muat di grid.

Celah tembok dipilih otomatis di bagian lurus yang lega. Warna bahu jalan diatur lewat `theme.shoulder`.

Suasana baru (misalnya salju) ditambah sebagai fungsi di `src/scenery.js`.

**Model mobil baru.** Tambah satu isi di `src/models.js`: fungsi `build` yang menyusun bentuk, dan angka `handling`. Depan mobil menghadap arah `-Z`.

**Kesulitan bot.** Kecepatan maks dan jalur tiap bot ada di `src/main.js` (`new Bot(...)`). Makin besar `maxSpeed`, makin sulit dikalahkan.

## Catatan teknis

- Fisika dibuat sederhana: mobil geser sesuai arah dan belok sesuai sudut. Rasanya cepat dan mudah, tanpa mesin fisika.
- Tidak ada file model, gambar, atau audio. Semua dibuat dari kode, jadi game kecil dan cepat dimuat.
- Rekor lap, pilihan map, model, jumlah lap, dan pengaturan suara disimpan di `localStorage` peramban. Di mode privat semuanya tetap jalan, hanya tidak tersimpan.
- Dibuat dengan [Three.js](https://threejs.org) dan [Vite](https://vite.dev).

## Tes

- `npm test`: tes unit untuk logika murni (waktu lap dan rekor, celah di tembok, tone mapping, koin dan biaya garasi, cuaca). Cepat, tanpa browser
- `npm run test:e2e`: tes di browser. Membangun game, menyalakan server preview, lalu membalap di keempat map dan mengecek pilihan cuaca tersimpan. Pakai Chrome di `CHROME_PATH` kalau diisi, kalau tidak pakai Chromium bawaan Playwright (`npx playwright install chromium`)

Tes juga jalan otomatis di GitHub Actions (`.github/workflows/ci.yml`) untuk setiap pull request.

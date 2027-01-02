// Service worker NvanRacer: menyimpan game di browser supaya bisa dibuka tanpa internet.
// Halaman utama dicoba dari jaringan dulu (versi baru langsung terpasang). Aset lain (kode, ikon)
// dari cache dulu. Nama file aset sudah diberi hash oleh Vite, jadi aman disimpan lama.
const CACHE = 'nvanracer-v1';
const PRECACHE = ['./', 'index.html', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png'];

// simpan aset awal, termasuk file kode dan gaya yang dirujuk index.html (namanya berubah tiap build)
async function precache() {
  const base = self.registration.scope;
  const c = await caches.open(CACHE);
  await c.addAll(PRECACHE.map((p) => new URL(p, base).href));
  const html = await (await c.match(new URL('index.html', base).href)).text();
  const urls = new Set();
  for (const m of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    const u = new URL(m[1], base).href;
    if (u.startsWith(base)) urls.add(u);
  }
  // kalau ada yang gagal, game tetap terpasang; aset itu akan disimpan saat dipakai nanti
  await Promise.all([...urls].map((u) => c.add(u).catch(() => {})));
}

self.addEventListener('install', (e) => {
  e.waitUntil(precache().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('nvanracer-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin || !url.href.startsWith(self.registration.scope)) return;

  if (req.mode === 'navigate') {
    // halaman: jaringan dulu. Kalau gagal (offline), pakai salinan yang tersimpan
    const indexUrl = new URL('index.html', self.registration.scope).href;
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) caches.open(CACHE).then((c) => c.put(indexUrl, res.clone()));
          return res;
        })
        .catch(() => caches.match(indexUrl))
    );
    return;
  }

  // aset: dari cache dulu. Kalau belum ada, ambil dari jaringan lalu simpan.
  // ignoreVary: header Vary (mis. Origin) sering beda antara salinan install dan permintaan halaman,
  // padahal isinya sama. Nama aset sudah berhash, jadi aman.
  e.respondWith(
    caches.match(req, { ignoreVary: true }).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok) caches.open(CACHE).then((c) => c.put(req, res.clone()));
          return res;
        })
    )
  );
});

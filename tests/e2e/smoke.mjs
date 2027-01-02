// Tes asap di browser: menu terbuka, tiap map bisa dibalap beberapa detik tanpa error,
// lalu pilihan cuaca tetap ada setelah halaman dimuat ulang.
// Jalankan lewat `npm run test:e2e` (membangun dulu, lalu menyalakan server preview sendiri).
// Browser: pakai Chrome di CHROME_PATH kalau ada, kalau tidak pakai Chromium bawaan Playwright
// (`npx playwright install chromium`).
import { chromium } from 'playwright';
import { preview } from 'vite';

const PORT = 4173;
const BASE = `http://127.0.0.1:${PORT}/NvanRacer/`;
const MAP_LABELS = ['Sirkuit', 'Gurun', 'Kota Malam', 'Pantai'];
const RACE_MS = 3000;

const errors = [];
const ignored = /404|GPU stall/; // 404 ikon browser dan peringatan GPU di SwiftShader itu wajar

function button(page, name) {
  return page.getByRole('button', { name, exact: true });
}

async function runMap(page, label) {
  await button(page, label).click();
  await button(page, 'Mulai Balapan').click();
  await page.waitForTimeout(RACE_MS);
  // buka jeda lalu kembali ke menu, supaya jalur keluar balapan juga ikut teruji
  await page.keyboard.press('Escape');
  await button(page, 'Kembali ke Menu').click();
  await button(page, 'Mulai Balapan').waitFor({ timeout: 10000 });
}

async function main() {
  const server = await preview({ preview: { port: PORT, strictPort: true, host: '127.0.0.1' }, logLevel: 'warn' });
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || undefined,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'],
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on('pageerror', (e) => errors.push(`PAGEERROR ${e.message}`));
    page.on('console', (m) => {
      if (m.type() === 'error' && !ignored.test(m.text())) errors.push(`CONSOLE ${m.text().slice(0, 200)}`);
    });

    await page.goto(BASE, { waitUntil: 'load' });
    await page.waitForSelector('canvas', { timeout: 30000 });
    await button(page, 'Mulai Balapan').waitFor({ timeout: 30000 });
    console.log('menu tampil');

    for (const label of MAP_LABELS) {
      await runMap(page, label);
      console.log(`balapan ${label} selesai tanpa error`);
    }

    // cuaca: pilihan Hujan disimpan dan masih aktif setelah dimuat ulang
    await button(page, 'Hujan').click();
    await page.reload({ waitUntil: 'load' });
    await button(page, 'Hujan').waitFor({ timeout: 30000 });
    const pressed = await button(page, 'Hujan').getAttribute('aria-pressed');
    if (pressed !== 'true') errors.push('CUACA Hujan tidak tersimpan setelah muat ulang');
    console.log('cuaca tersimpan:', pressed === 'true');
  } finally {
    await browser.close();
    await server.close();
  }

  if (errors.length) {
    console.error(`\n${errors.length} masalah ditemukan:`);
    for (const e of errors) console.error(' -', e);
    process.exitCode = 1;
  } else {
    console.log('\nSemua tes browser lolos');
  }
}

main().catch((e) => {
  console.error('GAGAL', e);
  process.exit(1);
});

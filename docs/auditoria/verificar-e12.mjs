// Verificación de E-12: una ubicación actualizada en segundo plano por las reglas de contexto
// no debe marcarse como "Guardadas" en Entorno.
import { _android as android } from 'playwright-core';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
const OUT = process.argv[2];
const SERIAL = 'emulator-5554';
const adb = (...a) => execFileSync('D:/Android/platform-tools/adb.exe', ['-s', SERIAL, ...a], { encoding: 'utf8', env: { ...process.env, MSYS_NO_PATHCONV: '1' } });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
fs.mkdirSync(OUT, { recursive: true });
const device = (await android.devices()).find((d) => d.serial() === SERIAL);
adb('shell', 'am', 'force-stop', 'com.cuyosaludable.app');
adb('emu', 'geo', 'fix', '-89.5926', '20.9674', '10');
adb('shell', 'am', 'start', '-n', 'com.cuyosaludable.app/.MainActivity');
await sleep(4000);
const page = await (await device.webView({ pkg: 'com.cuyosaludable.app' })).page();
const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('lastLocation') || 'null'));
console.log('ubicación guardada al abrir: hace', saved ? Math.round((Date.now() - saved.timestamp) / 60000) : '-', 'min');
adb('emu', 'geo', 'fix', '-89.5926', '20.9674', '10');
await page.waitForURL('**/tabs/cuyos', { timeout: 20000 });
// Mis cuyos pide a las reglas de contexto que vuelvan a leer el GPS (en segundo plano)
await page.waitForFunction((t) => JSON.parse(localStorage.getItem('lastLocation') || '{}').timestamp > t, saved?.timestamp ?? 0, { timeout: 40000 });
console.log('el servicio de contexto actualizó la ubicación en segundo plano');
await page.locator('ion-tab-button[tab="entorno"]').click();
await page.locator('app-location .coords').filter({ visible: true }).waitFor();
await sleep(1500);
const badge = await page.evaluate(() => [...document.querySelectorAll('app-location .coords ion-badge')].map((b) => b.textContent.trim()));
console.log('etiquetas en "Tus coordenadas":', JSON.stringify(badge));
fs.writeFileSync(`${OUT}/e12-entorno.png`, execFileSync('D:/Android/platform-tools/adb.exe', ['-s', SERIAL, 'exec-out', 'screencap', '-p'], { maxBuffer: 64e6 }));
console.log(badge.some((b) => b.startsWith('Guardadas')) ? 'FALLA: se marcó como Guardadas' : 'PASA: la ubicación nueva no se marca como Guardadas');
process.exit(0);

// Evidencia de la geolocalización en el emulador Android (video + capturas):
// explicación previa -> permiso RECHAZADO en el diálogo real de Android -> mensaje de error ->
// reintento y permiso CONCEDIDO -> coordenadas, mapa y clima -> ubicación del teléfono APAGADA ->
// se vuelve a encender y el teléfono "viaja" a otra ciudad.
//
// La posición del GPS del emulador se fija con `adb emu geo fix <longitud> <latitud> <altitud>`.
// Requisitos: emulador encendido con el APK instalado, API accesible (10.0.2.2 = la PC) y `npm i playwright-core`.
// Uso: ADB=<ruta adb> ANDROID_SERIAL=emulator-5554 API_URL=http://10.0.2.2/proyecto/api node generar-demo-geolocalizacion.mjs <salida>
import { _android as android } from 'playwright-core';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const OUT = process.argv[2] ?? 'geolocalizacion';
const SHOTS = path.join(OUT, 'capturas');
const ADB = process.env.ADB ?? 'adb';
const API_URL = process.env.API_URL ?? 'http://10.0.2.2/proyecto/api';
const PACKAGE = 'com.cuyosaludable.app';
const VIDEO_ON_DEVICE = '/sdcard/cuyo-geolocalizacion.mp4';
const DURANGO = ['-104.6532', '24.0277', '1890'];
const MAZATLAN = ['-106.4111', '23.2494', '10'];

fs.rmSync(SHOTS, { recursive: true, force: true });
fs.mkdirSync(SHOTS, { recursive: true });

const env = { ...process.env, MSYS_NO_PATHCONV: '1' };
const adb = (...args) => execFileSync(ADB, args, { encoding: 'utf8', env });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const geoFix = ([lon, lat, alt]) => adb('emu', 'geo', 'fix', lon, lat, alt);
const locationEnabled = (on) => adb('shell', 'cmd', 'location', 'set-location-enabled', String(on));

// ---------- Diálogos nativos de Android (fuera del WebView): uiautomator ----------
function findNode(xml, predicate) {
  for (const match of xml.matchAll(/<node [^>]*>/g)) {
    const node = match[0];
    const attr = (name) => node.match(new RegExp(`${name}="([^"]*)"`))?.[1] ?? '';
    const info = { text: attr('text'), id: attr('resource-id'), bounds: attr('bounds') };
    if (predicate(info)) {
      const [x1, y1, x2, y2] = info.bounds.match(/\d+/g).map(Number);
      return { ...info, x: Math.round((x1 + x2) / 2), y: Math.round((y1 + y2) / 2) };
    }
  }
  return null;
}
async function waitNative(description, predicate, timeout = 30000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    try {
      adb('shell', 'uiautomator', 'dump', '/sdcard/ui.xml');
      const node = findNode(adb('shell', 'cat', '/sdcard/ui.xml'), predicate);
      if (node) return node;
    } catch {
      // el volcado puede fallar mientras cambia la pantalla: se reintenta
    }
    await sleep(800);
  }
  throw new Error(`No apareció en pantalla: ${description}`);
}
const tapAt = (node) => adb('shell', 'input', 'tap', String(node.x), String(node.y));
/**
 * En el emulador un toque se puede perder: se repite SOLO si el mismo botón sigue en pantalla.
 * (Repetir a ciegas es peligroso: un segundo "No permitir" haría el rechazo permanente.)
 */
async function tapUntilClosed(node, idOrText) {
  for (let i = 0; i < 5; i++) {
    tapAt(node);
    await sleep(3000);
    try {
      adb('shell', 'uiautomator', 'dump', '/sdcard/ui.xml');
      const xml = adb('shell', 'cat', '/sdcard/ui.xml');
      if (!xml.includes(idOrText)) return;
    } catch {
      return;
    }
    console.log('  (el toque no se registró, se repite)');
  }
}

// ---------- Capturas ----------
const results = [];
let n = 0;
async function shot(name, note) {
  n++;
  const file = `${String(n).padStart(2, '0')}-${name}.png`;
  fs.writeFileSync(path.join(SHOTS, file), execFileSync(ADB, ['exec-out', 'screencap', '-p'], { maxBuffer: 64 * 1024 * 1024 }));
  results.push({ file, note });
  console.log(`  ${file}  ${note}`);
}

// ---------- App limpia, permiso sin conceder, GPS en Durango ----------
locationEnabled(true);
geoFix(DURANGO);
adb('shell', 'pm', 'clear', PACKAGE); // borra datos y permisos: la app pedirá el permiso como la primera vez
adb('shell', 'settings', 'put', 'system', 'show_touches', '1');
const recorder = spawn(ADB, ['shell', 'screenrecord', '--bit-rate', '5000000', '--time-limit', '175', VIDEO_ON_DEVICE], { env });
await sleep(1000);
adb('shell', 'am', 'start', '-n', `${PACKAGE}/.MainActivity`);
await sleep(4000);

const devices = await android.devices();
const device = devices.find((d) => d.serial() === process.env.ANDROID_SERIAL) ?? devices[0];
const page = await (await device.webView({ pkg: PACKAGE })).page();
const visible = (selector, options) => page.locator(selector, options).filter({ visible: true });
const pause = (ms = 900) => sleep(ms);
const toast = (text, timeout = 20000) =>
  page.waitForFunction((t) => [...document.querySelectorAll('ion-toast')].some((e) => e.message.includes(t)), text, { timeout });
const dismissToasts = () => page.evaluate(() => document.querySelectorAll('ion-toast').forEach((t) => t.dismiss()));
const isPermissionDialog = (x) => x.id.startsWith('com.android.permissioncontroller:id/permission_');

try {
  // ===== Login =====
  await visible('ion-button.server-button').waitFor();
  await visible('ion-button.server-button').click();
  await page.locator('ion-alert input').fill(API_URL);
  await page.locator('ion-alert button', { hasText: 'Guardar' }).click();
  await toast('Conectado');
  await pause(800);
  await dismissToasts();
  await page.locator('ion-input input[type="email"]').fill('demo@correo.com');
  await page.locator('ion-input input[type="password"]').fill('123456');
  await page.locator('ion-button[type="submit"]').click();
  await page.waitForURL('**/tabs/cuyos');
  await pause(1500);

  // ===== 1. Explicación antes de pedir el permiso =====
  await page.locator('ion-tab-button[tab="entorno"]').click();
  await visible('.rationale').waitFor();
  await pause(1500);
  await shot('explicacion-permiso', 'Antes de pedir el permiso se explica para qué se usa la ubicación');

  // ===== 2. Diálogo del sistema: el usuario RECHAZA =====
  await visible('ion-button', { hasText: 'Permitir y obtener mi ubicación' }).click();
  const deny = await waitNative('botón "No permitir"', (x) => x.id === 'com.android.permissioncontroller:id/permission_deny_button');
  await sleep(1200);
  await shot('dialogo-permiso-android', 'Diálogo real de permiso de Android');
  await tapUntilClosed(deny, 'permission_deny_button');
  await visible('.error.denied').waitFor({ timeout: 20000 });
  await pause(1500);
  await shot('permiso-rechazado', 'Permiso rechazado: mensaje claro y pasos para activarlo');

  // ===== 3. Reintento: el usuario CONCEDE =====
  // El GPS del emulador se fija otra vez justo antes de conceder el permiso (si no, devuelve su posición por defecto)
  geoFix(DURANGO);
  await sleep(2000);
  geoFix(DURANGO);
  await visible('.error ion-button', { hasText: 'Intentar de nuevo' }).click();
  const allow = await waitNative('botón "Mientras la app está en uso"', (x) =>
    ['com.android.permissioncontroller:id/permission_allow_foreground_only_button', 'com.android.permissioncontroller:id/permission_allow_one_time_button'].includes(x.id),
  );
  await sleep(1000);
  await tapUntilClosed(allow, allow.id);
  await visible('.coords').waitFor({ timeout: 40000 });
  await visible('.weather .temp').waitFor({ timeout: 40000 });
  await pause(2500);
  await shot('coordenadas-durango', 'Latitud, longitud, precisión, altitud y mapa (Durango)');
  await page.evaluate(() => {
    const card = document.querySelector('.weather');
    const content = [...document.querySelectorAll('app-location ion-content')].find((c) => c.offsetParent);
    if (card && content) content.scrollToPoint(0, card.getBoundingClientRect().top - 120, 500);
  });
  await pause(1500);
  await shot('clima-durango', 'Funcionalidad basada en ubicación: clima y recomendaciones para los cuyos');

  // ===== 4. Ubicación del teléfono APAGADA =====
  locationEnabled(false);
  // Android 16 muestra su propio aviso "No location access": se cierra (el mensaje de la app queda abajo)
  try {
    const close = await waitNative('aviso del sistema', (x) => /^(close|cerrar)$/i.test(x.text), 10000);
    await tapUntilClosed(close, 'No location access');
  } catch {
    // en otras versiones de Android no aparece
  }
  await page.evaluate(() => [...document.querySelectorAll('app-location ion-content')].find((c) => c.offsetParent)?.scrollToTop(300));
  await pause(800);
  await visible('ion-button', { hasText: 'Actualizar ubicación' }).click();
  // Google Play Services puede ofrecer encenderla: el usuario dice que no
  try {
    const noThanks = await waitNative('diálogo para activar la ubicación', (x) => /^(no, thanks|no thanks|no, gracias)$/i.test(x.text), 8000);
    await shot('pedir-activar-ubicacion', 'Android ofrece activar la ubicación');
    await tapUntilClosed(noThanks, noThanks.text);
  } catch {
    // sin diálogo: el plugin responde directamente que la ubicación está apagada
  }
  await visible('.error').waitFor({ timeout: 30000 });
  await pause(1500);
  await shot('ubicacion-desactivada', 'Ubicación apagada: se explica cómo activarla y se conserva la última posición');

  // ===== 5. Se enciende de nuevo y el teléfono "viaja" a Mazatlán =====
  locationEnabled(true);
  geoFix(MAZATLAN);
  await sleep(3000);
  geoFix(MAZATLAN);
  await visible('.error ion-button', { hasText: 'Intentar de nuevo' }).click();
  await page.waitForFunction(() => document.querySelector('.coords')?.textContent?.includes('23.2'), null, { timeout: 40000 });
  await visible('.weather .temp').waitFor({ timeout: 30000 });
  await pause(2500);
  await shot('coordenadas-mazatlan', 'Nueva ubicación (Mazatlán): coordenadas, mapa y clima se actualizan');
  await page.evaluate(() => {
    const card = document.querySelector('.weather');
    const content = [...document.querySelectorAll('app-location ion-content')].find((c) => c.offsetParent);
    if (card && content) content.scrollToPoint(0, card.getBoundingClientRect().top - 120, 500);
  });
  await pause(1800);
  await shot('clima-mazatlan', 'Clima y recomendaciones en la nueva ubicación');
} catch (error) {
  console.error('ERROR', error);
  await shot('error', String(error.message ?? error).slice(0, 80));
  process.exitCode = 1;
} finally {
  locationEnabled(true);
  fs.writeFileSync(path.join(OUT, 'capturas.json'), JSON.stringify(results, null, 2));
  await device.close().catch(() => {});
  try {
    adb('shell', 'pkill', '-INT', 'screenrecord');
  } catch {
    // La grabación ya terminó sola (límite de tiempo de screenrecord): no hay nada que detener
  }
  await sleep(3000);
  recorder.kill();
  adb('pull', VIDEO_ON_DEVICE, path.join(OUT, 'demo-geolocalizacion.mp4'));
  adb('shell', 'settings', 'put', 'system', 'show_touches', '0');
}
// La conexión de Playwright con el dispositivo puede quedar abierta y el proceso no terminaría: se cierra aquí
process.exit(process.exitCode ?? 0);

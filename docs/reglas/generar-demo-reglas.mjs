// Evidencia de las reglas de contexto en el emulador Android: 5 escenarios, cada uno con sus capturas y su video.
//
// Las variables de contexto se controlan desde fuera de la app, como cambiarían en la vida real:
//   Zona .......... adb emu geo fix <longitud> <latitud> <altitud>       (GPS del emulador)
//   Conexión ...... adb shell cmd connectivity airplane-mode enable|disable
//   Batería ....... adb emu power capacity <0-100> · adb emu power ac on|off
//   Traslado ...... se inicia desde la propia app (pestaña Traslado)
//   Clima ......... es el real de cada ciudad (Open-Meteo) en el momento de la prueba
//
// Requisitos: emulador encendido con el APK instalado, API accesible y `npm i playwright-core`.
// Uso: ADB=<ruta adb> ANDROID_SERIAL=emulator-5554 API_URL=http://10.0.2.2/proyecto/api node generar-demo-reglas.mjs <salida>
import { _android as android } from 'playwright-core';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const OUT = process.argv[2] ?? 'reglas';
const SHOTS = path.join(OUT, 'capturas');
const VIDEOS = path.join(OUT, 'video');
const ADB = process.env.ADB ?? 'adb';
const SERIAL = process.env.ANDROID_SERIAL;
const API_URL = process.env.API_URL ?? 'http://10.0.2.2/proyecto/api';
const PACKAGE = 'com.cuyosaludable.app';

// Ciudades (longitud, latitud, altitud). El clima de cada una es el real al momento de la prueba.
const GUADALAJARA = ['-103.3496', '20.6597', '1566'];
const MERIDA = ['-89.5926', '20.9674', '10'];
const MERIDA_NORTE = ['-89.5926', '21.0074', '10']; // 4.4 km al norte: fuera de la zona de la casa

for (const dir of [SHOTS, VIDEOS]) {
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
}

const env = { ...process.env, MSYS_NO_PATHCONV: '1' };
const base = SERIAL ? ['-s', SERIAL] : [];
const adb = (...args) => execFileSync(ADB, [...base, ...args], { encoding: 'utf8', env });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const geoFix = async ([lon, lat, alt]) => {
  // El GPS del emulador a veces ignora el primer "fix": se envía dos veces
  adb('emu', 'geo', 'fix', lon, lat, alt);
  await sleep(1500);
  adb('emu', 'geo', 'fix', lon, lat, alt);
  await sleep(1500);
};
const airplane = (on) => adb('shell', 'cmd', 'connectivity', 'airplane-mode', on ? 'enable' : 'disable');
const battery = (level, charging) => {
  adb('emu', 'power', 'ac', charging ? 'on' : 'off');
  adb('emu', 'power', 'status', charging ? 'charging' : 'discharging');
  adb('emu', 'power', 'capacity', String(level));
};

// ---------- Videos: uno por escenario (screenrecord tiene un límite de 3 min por archivo) ----------
let recorder = null;
let recording = '';
async function startVideo(name) {
  recording = name;
  recorder = spawn(ADB, [...base, 'shell', 'screenrecord', '--bit-rate', '4000000', '--time-limit', '170', `/sdcard/${name}.mp4`], { env });
  await sleep(1200);
}
async function stopVideo() {
  if (!recorder) return;
  try {
    adb('shell', 'pkill', '-INT', 'screenrecord');
  } catch {
    // La grabación ya terminó sola (límite de tiempo de screenrecord): no hay nada que detener
  }
  await sleep(2500);
  recorder.kill();
  recorder = null;
  adb('pull', `/sdcard/${recording}.mp4`, path.join(VIDEOS, `${recording}.mp4`));
  adb('shell', 'rm', `/sdcard/${recording}.mp4`);
}

// ---------- Diálogos nativos de Android (permiso de ubicación) ----------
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
      // el volcado puede fallar mientras cambia la pantalla
    }
    await sleep(800);
  }
  throw new Error(`No apareció en pantalla: ${description}`);
}

// ---------- Capturas ----------
const results = [];
let n = 0;
async function shot(name, note) {
  n++;
  const file = `${String(n).padStart(2, '0')}-${name}.png`;
  fs.writeFileSync(path.join(SHOTS, file), execFileSync(ADB, [...base, 'exec-out', 'screencap', '-p'], { maxBuffer: 64 * 1024 * 1024 }));
  results.push({ file, note, scenario: recording });
  console.log(`  ${file}  ${note}`);
}

// ---------- Estado inicial: app limpia, con internet, batería llena y en Guadalajara ----------
airplane(false);
battery(100, true);
await geoFix(GUADALAJARA);
adb('shell', 'pm', 'clear', PACKAGE);
adb('shell', 'settings', 'put', 'system', 'show_touches', '1');
adb('shell', 'am', 'start', '-n', `${PACKAGE}/.MainActivity`);
await sleep(4000);

const devices = await android.devices();
const device = devices.find((d) => d.serial() === SERIAL) ?? devices[0];
const page = await (await device.webView({ pkg: PACKAGE })).page();
const visible = (selector, options) => page.locator(selector, options).filter({ visible: true });
const pause = (ms = 900) => sleep(ms);
const toast = (text, timeout = 20000) =>
  page.waitForFunction((t) => [...document.querySelectorAll('ion-toast')].some((e) => e.message.includes(t)), text, { timeout });
const dismissToasts = () => page.evaluate(() => document.querySelectorAll('ion-toast').forEach((t) => t.dismiss()));
const tab = (name) => page.locator(`ion-tab-button[tab="${name}"]`).click();
/** Reglas encendidas según los chips de la pantalla de contexto. */
const activeRules = () => page.evaluate(() => [...document.querySelectorAll('app-context .rule-chips span.on')].map((e) => e.textContent.trim()).join(','));
async function waitRules(expected, timeout = 40000) {
  const end = Date.now() + timeout;
  let current = '';
  while (Date.now() < end) {
    current = await activeRules();
    if (current === expected) return;
    await sleep(1000);
  }
  throw new Error(`Se esperaban las reglas [${expected}] y están [${current}]`);
}
// Ionic pasa el aria-label del <ion-button> al botón interno: se ubica por su posición en la barra
/** Abre Contexto y reglas (la pestaña Perfil recuerda la última página abierta). */
async function openContext() {
  await tab('perfil');
  await pause(800);
  if (!(await visible('app-context').count())) {
    await visible('ion-item', { hasText: 'Contexto y reglas' }).click();
  }
  await visible('app-context .decisions').waitFor();
}
/**
 * En Contexto: vuelve a leer las variables hasta que la zona muestre el texto esperado.
 * Cada intento reenvía la posición al GPS del emulador (a veces descarta un "fix").
 */
async function waitZone(text, fix, timeout = 60000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const zone = await page.locator('app-context .vars').textContent();
    if (zone.includes(text)) return;
    adb('emu', 'geo', 'fix', ...fix);
    await sleep(1500);
    await visible('app-context ion-toolbar ion-buttons[slot="end"] ion-button').click().catch(() => {});
    await sleep(3500);
  }
  throw new Error(`La zona no cambió a "${text}"`);
}
const scrollContext = (selector) =>
  page.evaluate((sel) => {
    const content = [...document.querySelectorAll('app-context ion-content')].find((c) => c.offsetParent);
    const target = sel ? document.querySelector(sel) : null;
    if (!content) return;
    if (!target) return content.scrollToTop(300);
    return content.getScrollElement().then((el) => content.scrollToPoint(0, el.scrollTop + target.getBoundingClientRect().top - 70, 400));
  }, selector);
const scrollPage = (host, selector) =>
  page.evaluate(
    ([h, sel]) => {
      const content = [...document.querySelectorAll(`${h} ion-content`)].find((c) => c.offsetParent);
      const target = document.querySelector(sel);
      if (content && target) return content.getScrollElement().then((el) => content.scrollToPoint(0, el.scrollTop + target.getBoundingClientRect().top - 90, 400));
    },
    [host, selector],
  );

try {
  // ===== Preparación (fuera de los videos): login, permiso de ubicación y casa en Guadalajara =====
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
  await shot('sin-casa', 'Antes de definir la casa: Mis cuyos invita a guardarla');

  await tab('entorno');
  await visible('ion-button', { hasText: 'Permitir y obtener mi ubicación' }).click();
  const allow = await waitNative('permiso de ubicación', (x) =>
    ['com.android.permissioncontroller:id/permission_allow_foreground_only_button', 'com.android.permissioncontroller:id/permission_allow_one_time_button'].includes(x.id),
  );
  adb('shell', 'input', 'tap', String(allow.x), String(allow.y));
  await visible('.weather .temp').waitFor({ timeout: 40000 });
  await pause(1000);

  // ===== Escenario 1: en casa (Guadalajara, clima ideal) y con internet → R1 =====
  await startVideo('escenario-1-en-casa-clima-ideal');
  await openContext();
  await pause(1500);
  await visible('ion-button', { hasText: 'Usar mi ubicación actual como casa' }).click();
  await waitRules('R1');
  await scrollContext(null);
  await pause(1500);
  await shot('e1-contexto', 'Escenario 1: en casa, con internet, clima ideal → solo R1 activa');
  await scrollContext('app-context .rule');
  await pause(1500);
  await shot('e1-reglas', 'Escenario 1: condiciones de R1 cumplidas; R2 no, porque el clima es ideal');
  await tab('cuyos');
  await visible('app-context-banner .banner.ok').waitFor({ timeout: 20000 });
  await pause(2000);
  await shot('e1-mis-cuyos', 'Escenario 1: Mis cuyos muestra el clima de la casa (R1)');
  await stopVideo();

  // ===== Escenario 2: la casa está en Mérida (calor) → R1 + R2 =====
  await startVideo('escenario-2-en-casa-con-calor');
  await geoFix(MERIDA);
  await openContext();
  await waitZone('Fuera de casa', MERIDA);
  await pause(1000);
  await visible('ion-button', { hasText: 'Mover la casa a mi ubicación actual' }).click();
  await waitRules('R1,R2');
  await scrollContext(null);
  await pause(1500);
  await shot('e2-contexto', 'Escenario 2: casa en Mérida con calor → R1 y R2 activas');
  await scrollContext('app-context .rule');
  await pause(1500);
  await shot('e2-reglas', 'Escenario 2: R2 se cumple: en casa, con internet, clima al día y de riesgo');
  await tab('cuyos');
  await visible('app-context-banner .banner.alert').waitFor({ timeout: 20000 });
  await pause(2000);
  await shot('e2-alerta-calor', 'Escenario 2: alerta de calor con recomendaciones en Mis cuyos (R2)');
  await stopVideo();

  // ===== Escenario 3: en casa SIN internet → R1 y R2 se apagan =====
  await startVideo('escenario-3-sin-internet');
  airplane(true);
  await visible('app-context-banner .banner.muted').waitFor({ timeout: 30000 });
  await pause(2000);
  await shot('e3-mis-cuyos', 'Escenario 3: sin internet las alertas de clima quedan en pausa');
  await openContext();
  await waitRules('');
  await scrollContext(null);
  await pause(1500);
  await shot('e3-contexto', 'Escenario 3: variable Conexión = sin conexión → ninguna regla activa');
  airplane(false);
  await page.waitForFunction(() => document.querySelector('app-context .vars')?.textContent?.includes('En línea'), null, { timeout: 60000 });
  await waitRules('R1,R2');
  await pause(1500);
  await shot('e3-reconecta', 'Escenario 3: vuelve la conexión y R1 y R2 se reactivan solas');
  await stopVideo();

  // ===== Escenario 4: fuera de casa → R3; con un traslado en curso, R3 se apaga =====
  await startVideo('escenario-4-fuera-de-casa');
  await geoFix(MERIDA_NORTE);
  await openContext();
  await waitZone('Fuera de casa', MERIDA_NORTE);
  await waitRules('R3');
  await scrollContext(null);
  await pause(1500);
  await shot('e4-contexto', 'Escenario 4: a 4.4 km de casa → R3 activa (R1 y R2 se apagan)');
  await tab('cuyos');
  await visible('app-context-banner .banner.trip').waitFor({ timeout: 20000 });
  await pause(2000);
  await shot('e4-sugerir-traslado', 'Escenario 4: Mis cuyos sugiere activar el modo traslado (R3)');
  await visible('app-context-banner ion-button', { hasText: 'Ir a Traslado' }).click();
  await visible('ion-button', { hasText: 'Iniciar traslado' }).click();
  await pause(2500);
  await tab('cuyos');
  await page.waitForFunction(() => !document.querySelector('app-context-banner .banner.trip'), null, { timeout: 15000 });
  await pause(2000);
  await shot('e4-traslado-en-curso', 'Escenario 4: con el traslado en curso la sugerencia desaparece (variable Traslado)');
  await tab('traslado');
  await visible('ion-button', { hasText: 'Terminar traslado' }).click();
  await pause(1000);
  await stopVideo();

  // ===== Escenario 5: de vuelta en casa con batería al 15 % → R1 + R4 (prioridad de R4) =====
  await startVideo('escenario-5-bateria-baja');
  await geoFix(MERIDA);
  battery(15, false);
  await openContext();
  await waitZone('En casa', MERIDA);
  await page.waitForFunction(() => [...document.querySelectorAll('app-context .rule-chips span.on')].some((e) => e.textContent.includes('R4')), null, { timeout: 40000 });
  await scrollContext(null);
  await pause(1500);
  await shot('e5-contexto', 'Escenario 5: batería al 15 % sin cargar → R4; R1 sigue, pero sin actualizar el clima solo');
  await scrollContext('app-context .rule');
  await pause(1500);
  await shot('e5-prioridad', 'Escenario 5: R1 indica que su actualización automática está en pausa por R4');
  await tab('cuyos');
  await visible('app-context-banner .banner.saver').waitFor({ timeout: 20000 });
  await pause(2000);
  await shot('e5-mis-cuyos', 'Escenario 5: Mis cuyos avisa el modo ahorro (R4)');
  await tab('entorno');
  await scrollPage('app-location', '.coords');
  await pause(2000);
  await shot('e5-entorno-sin-mapa', 'Escenario 5: Entorno oculta el mapa para ahorrar batería (R4)');
  await tab('traslado');
  await visible('ion-button', { hasText: 'Iniciar' }).click();
  await pause(3000);
  await shot('e5-traslado-ahorro', 'Escenario 5: el traslado funciona sin gráfica en vivo ni vibración (R4)');
  await visible('ion-button', { hasText: 'Terminar traslado' }).click();
  battery(80, true);
  await openContext();
  await visible('app-context ion-toolbar ion-buttons[slot="end"] ion-button').click();
  await page.waitForFunction(() => ![...document.querySelectorAll('app-context .rule-chips span.on')].some((e) => e.textContent.includes('R4')), null, { timeout: 30000 });
  await scrollContext(null);
  await pause(2000);
  await shot('e5-cargando', 'Escenario 5: al conectar el cargador R4 se desactiva');
  await stopVideo();
} catch (error) {
  console.error('ERROR', error);
  await shot('error', String(error.message ?? error).slice(0, 80));
  process.exitCode = 1;
} finally {
  await stopVideo().catch(() => {});
  airplane(false);
  battery(100, true);
  fs.writeFileSync(path.join(OUT, 'capturas.json'), JSON.stringify(results, null, 2));
  await device.close().catch(() => {});
  adb('shell', 'settings', 'put', 'system', 'show_touches', '0');
}
// La conexión de Playwright con el dispositivo puede quedar abierta y el proceso no terminaría: se cierra aquí
process.exit(process.exitCode ?? 0);

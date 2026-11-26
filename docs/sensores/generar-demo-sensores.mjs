// Evidencia de los sensores de movimiento en el emulador Android (video + capturas).
// Se simula un traslado al veterinario con el teléfono acostado sobre la transportadora:
// reposo -> camino con vibración -> baches (sacudidas + vibración) -> curva (giroscopio) ->
// transportadora inclinada -> fin del traslado y resumen.
//
// Los sensores virtuales del emulador se controlan con la consola:
//   adb emu sensor set acceleration <x>:<y>:<z>    (m/s², incluye la gravedad)
//   adb emu sensor set gyroscope <x>:<y>:<z>       (rad/s)
// Requisitos: emulador encendido con el APK instalado, API accesible y `npm i playwright-core`.
// Uso: ADB=<ruta adb> ANDROID_SERIAL=emulator-5554 API_URL=http://10.0.2.2/proyecto/api node generar-demo-sensores.mjs <salida>
import { _android as android } from 'playwright-core';
import { execFile, execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';

const OUT = process.argv[2] ?? 'sensores';
const SHOTS = path.join(OUT, 'capturas');
const ADB = process.env.ADB ?? 'adb';
const API_URL = process.env.API_URL ?? 'http://10.0.2.2/proyecto/api';
const PACKAGE = 'com.cuyosaludable.app';
const VIDEO_ON_DEVICE = '/sdcard/cuyo-sensores.mp4';
const G = 9.81;

fs.rmSync(SHOTS, { recursive: true, force: true });
fs.mkdirSync(SHOTS, { recursive: true });

const env = { ...process.env, MSYS_NO_PATHCONV: '1' };
const adb = (...args) => execFileSync(ADB, args, { encoding: 'utf8', env });
const adbAsync = promisify(execFile);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const v3 = ([x, y, z]) => `${x.toFixed(2)}:${y.toFixed(2)}:${z.toFixed(2)}`;
const setGyro = (rad) => adb('emu', 'sensor', 'set', 'gyroscope', v3(rad));

// ---------- Simulador del viaje: cambia el acelerómetro del emulador sin parar ----------
const noise = (amount) => (Math.random() * 2 - 1) * amount;
const PATTERNS = {
  reposo: () => [0, 0, G],
  camino: () => [noise(0.5), noise(0.5), G + noise(0.9)],
  curva: () => [2.4 + noise(0.3), noise(0.3), G + noise(0.4)],
  inclinada: () => [4.1 + noise(0.1), 2.6 + noise(0.1), 8.5 + noise(0.1)],
};
/** La transportadora se inclina poco a poco (~1.5 s), como en la realidad: un cambio instantáneo sería un golpe. */
const ramp = (from, to, steps = 30) =>
  Array.from({ length: steps }, (_, i) => {
    const t = (i + 1) / steps;
    const v = from.map((a, k) => a + (to[k] - a) * t);
    const scale = G / Math.hypot(...v);
    return v.map((a) => a * scale);
  });
const FLAT = [0, 0, G];
const TILTED = [4.1, 2.6, 8.5];
const BUMP = [[1.5, 2.5, 17.5], [-1, -1.5, 3.5], [0.6, 1, 14], [0, 0, G]];
let pattern = 'reposo';
let pendingBump = [];
let simulating = true;
async function simulate() {
  while (simulating) {
    const value = pendingBump.length ? pendingBump.shift() : PATTERNS[pattern]();
    await adbAsync(ADB, ['emu', 'sensor', 'set', 'acceleration', v3(value)], { env }).catch(() => {});
    await sleep(40);
  }
}
const bump = () => (pendingBump = [...BUMP]);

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

// ---------- App limpia, teléfono acostado y quieto ----------
adb('emu', 'sensor', 'set', 'acceleration', v3([0, 0, G]));
setGyro([0, 0, 0]);
adb('shell', 'pm', 'clear', PACKAGE);
adb('shell', 'settings', 'put', 'system', 'show_touches', '1');
const startedAt = adb('shell', 'date', '+%H:%M:%S').trim();
const recorder = spawn(ADB, ['shell', 'screenrecord', '--bit-rate', '5000000', '--time-limit', '170', VIDEO_ON_DEVICE], { env });
await sleep(1000);
adb('shell', 'am', 'start', '-n', `${PACKAGE}/.MainActivity`);
await sleep(4000);
const simulator = simulate();

const devices = await android.devices();
const device = devices.find((d) => d.serial() === process.env.ANDROID_SERIAL) ?? devices[0];
const page = await (await device.webView({ pkg: PACKAGE })).page();
const visible = (selector, options) => page.locator(selector, options).filter({ visible: true });
const pause = (ms = 900) => sleep(ms);
const toast = (text, timeout = 20000) =>
  page.waitForFunction((t) => [...document.querySelectorAll('ion-toast')].some((e) => e.message.includes(t)), text, { timeout });
const dismissToasts = () => page.evaluate(() => document.querySelectorAll('ion-toast').forEach((t) => t.dismiss()));
/** Desplaza la pestaña Traslado hasta una tarjeta (o arriba del todo). */
const scrollTo = (selector) =>
  page.evaluate((sel) => {
    const content = [...document.querySelectorAll('app-trip ion-content')].find((c) => c.offsetParent);
    const card = sel ? document.querySelector(sel) : null;
    if (!content) return;
    if (!card) return content.scrollToTop(400);
    return content.getScrollElement().then((el) => content.scrollToPoint(0, el.scrollTop + card.getBoundingClientRect().top - 70, 500));
  }, selector);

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

  // ===== 1. Pestaña Traslado: qué hace =====
  await page.locator('ion-tab-button[tab="traslado"]').click();
  await visible('.intro').waitFor();
  await pause(2000);
  await shot('modo-traslado', 'Pestaña Traslado: qué mide y para qué sirve');

  // ===== 2. Inicia la lectura con el teléfono quieto =====
  await visible('ion-button', { hasText: 'Iniciar traslado' }).click();
  await visible('app-motion-chart').waitFor({ timeout: 10000 });
  await pause(4000);
  await shot('lectura-en-reposo', 'Sensor leyendo en reposo: en calma, intensidad cerca de 0');

  // ===== 3. En camino: vibración normal del auto =====
  pattern = 'camino';
  await pause(6000);
  await shot('camino', 'En camino: la vibración del auto aparece en la gráfica');

  // ===== 4. Baches: sacudidas fuertes (la app vibra) =====
  bump();
  await page.waitForFunction(() => document.querySelector('.now ion-badge')?.textContent?.includes('Sacudida'), null, { timeout: 10000, polling: 20 });
  await shot('sacudida', 'Un bache: sacudida fuerte, el teléfono vibra y se cuenta');
  await pause(2500);
  bump();
  await pause(2500);
  await shot('baches-resumen', 'Dos baches: el resumen en vivo cuenta las sacudidas');

  // ===== 5. Curva: el giroscopio detecta el giro =====
  await scrollTo('.sensor-table');
  pattern = 'curva';
  setGyro([0, 0, 0.9]);
  await pause(2500);
  await shot('curva-giroscopio', 'Curva: giroscopio (°/s), aceleración lateral y orientación');
  setGyro([0, 0, 0]);
  pattern = 'camino';
  await pause(3000);

  // ===== 6. La transportadora queda inclinada =====
  await scrollTo('app-level-bubble');
  pendingBump = ramp(FLAT, TILTED);
  pattern = 'inclinada';
  await pause(7000);
  await shot('transportadora-inclinada', 'Transportadora inclinada 30°: el nivel de burbuja avisa');
  pendingBump = ramp(TILTED, FLAT);
  pattern = 'reposo';
  await pause(3500);
  await shot('transportadora-nivelada', 'De nuevo nivelada');

  // ===== 7. Un bache más y se termina el traslado =====
  await scrollTo(null);
  pattern = 'camino';
  await pause(3000);
  bump();
  await pause(3000);
  pattern = 'reposo';
  await pause(2500);
  await visible('ion-button', { hasText: 'Terminar traslado' }).click();
  await visible('.summary ul').waitFor();
  await scrollTo('.summary');
  await pause(2500);
  await shot('resumen-traslado', 'Fin del traslado: duración, sacudidas, máxima, tiempo en calma y recomendaciones');

  // ===== 8. Explicación de cada dato =====
  await scrollTo('.explain');
  await pause(2500);
  await shot('explicacion-datos', 'Explicación en la app de qué mide cada sensor');
} catch (error) {
  console.error('ERROR', error);
  await shot('error', String(error.message ?? error).slice(0, 80));
  process.exitCode = 1;
} finally {
  simulating = false;
  await simulator;
  adb('emu', 'sensor', 'set', 'acceleration', v3([0, 0, G]));
  setGyro([0, 0, 0]);
  fs.writeFileSync(path.join(OUT, 'capturas.json'), JSON.stringify(results, null, 2));
  // Prueba de que la app pidió vibrar (servicio de vibración de Android)
  try {
    // Solo las de esta grabación (el historial de Android guarda también las anteriores)
    const vibrations = adb('shell', 'dumpsys', 'vibrator_manager')
      .split('\n')
      .filter((line) => line.includes(PACKAGE) && (line.match(/\d\d:\d\d:\d\d/)?.[0] ?? '') >= startedAt);
    fs.writeFileSync(path.join(OUT, 'vibraciones.txt'), vibrations.join('\n'));
    console.log(`  vibraciones registradas por Android para la app: ${vibrations.length}`);
  } catch {
    // dumpsys no disponible
  }
  await device.close().catch(() => {});
  try {
    adb('shell', 'pkill', '-INT', 'screenrecord');
  } catch {
    // La grabación ya terminó sola (límite de tiempo de screenrecord): no hay nada que detener
  }
  await sleep(3000);
  recorder.kill();
  adb('pull', VIDEO_ON_DEVICE, path.join(OUT, 'demo-sensores.mp4'));
  adb('shell', 'settings', 'put', 'system', 'show_touches', '0');
}
// La conexión de Playwright con el dispositivo puede quedar abierta y el proceso no terminaría: se cierra aquí
process.exit(process.exitCode ?? 0);

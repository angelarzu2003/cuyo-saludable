// Genera las capturas de la sincronización local <-> remota (persistencia local, pérdida y
// recuperación de conexión, cola offline, indicador online/offline).
// Requisitos: la app compilada y la API corriendo (XAMPP), Microsoft Edge y `npm i playwright-core`.
// Uso:  node generar-evidencias-sync.mjs docs/sincronizacion           (XAMPP en http://localhost)
//       BASE_URL=http://localhost:8099 node generar-evidencias-sync.mjs docs/sincronizacion
// El panel oscuro inferior lo agrega ESTE script (no es parte de la app): muestra el estado de la red
// simulado, la cola guardada en localStorage y las últimas peticiones a la API.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const OUT = process.argv[2] ?? 'sincronizacion';
const SHOTS = path.join(OUT, 'capturas');
const BASE = process.env.BASE_URL ?? 'http://localhost';
const APP = `${BASE}/proyecto/app`;
const API = `${BASE}/proyecto/api`;
const VIEW = { width: 420, height: 900 };
const PANEL_H = 218;

fs.rmSync(SHOTS, { recursive: true, force: true });
fs.mkdirSync(SHOTS, { recursive: true });

const browser = await chromium.launch({ channel: 'msedge' });
const ctx = await browser.newContext({
  viewport: VIEW,
  deviceScaleFactor: 2,
  serviceWorkers: 'block', // así el modo sin conexión aplica a todas las peticiones
});

// ---------- Panel de evidencia (lo dibuja este script, NO es parte de la app) ----------
await ctx.addInitScript(({ PANEL_H }) => {
  const install = () => {
    if (document.getElementById('ev-panel') || !document.body) return;
    const style = document.createElement('style');
    style.textContent = `
      ion-app { bottom: ${PANEL_H}px !important; height: auto !important; }
      #ev-panel { position: fixed; left: 0; right: 0; bottom: 0; height: ${PANEL_H}px; box-sizing: border-box;
        background: #0f172a; color: #e2e8f0; font: 11.5px/1.45 Consolas, monospace; padding: 7px 10px;
        border-top: 3px solid #38bdf8; z-index: 2147483647; overflow: hidden; }
      #ev-title { font: 600 10px system-ui; color: #94a3b8; letter-spacing: .04em; text-transform: uppercase; }
      #ev-step { font: 700 13.5px system-ui; color: #7dd3fc; margin: 2px 0 4px; }
      .ev-line { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .ev-k { color: #94a3b8; } .on { color: #4ade80; } .off { color: #f87171; } .down { color: #fb923c; }
      .GET { color: #60a5fa; } .POST { color: #34d399; } .PUT { color: #fbbf24; } .DELETE { color: #f87171; }
      .ok { color: #4ade80; } .warn { color: #fb923c; } .err { color: #f87171; } .wait { color: #e2e8f0; }`;
    document.head.appendChild(style);
    const panel = document.createElement('div');
    panel.id = 'ev-panel';
    panel.innerHTML = '<div id="ev-title">Panel agregado por el script de captura · no es parte de la app</div>' +
      '<div id="ev-step"></div><div id="ev-net" class="ev-line"></div><div id="ev-queue" class="ev-line"></div>' +
      '<div id="ev-write" class="ev-line"></div><div id="ev-log"></div>';
    document.body.appendChild(panel);
  };
  const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
  const queueText = () => {
    try {
      const queue = JSON.parse(localStorage.getItem('syncQueue') ?? '[]');
      const items = queue.map((op) => op.type).join(', ');
      return `<span class="ev-k">localStorage.syncQueue:</span> ${queue.length} pendiente(s)${items ? ' → ' + esc(items) : ''}`;
    } catch {
      return '';
    }
  };
  window.__ev = {
    render(step, net, rows, lastWrite) {
      install();
      const stepEl = document.getElementById('ev-step');
      if (!stepEl) return;
      const line = (r) => {
        const cls = r.status === null ? 'wait' : r.status >= 200 && r.status < 300 ? 'ok' : r.status === 0 ? 'err' : 'warn';
        const status = r.status === null ? '⏳' : r.status === 0 ? '✖ sin respuesta' : `${r.status >= 400 ? '✖' : '✔'} ${r.status}`;
        return `<span class="${cls}">${status}</span> <b class="${r.method}">${r.method}</b> ${esc(r.path)}`;
      };
      stepEl.textContent = step;
      document.getElementById('ev-net').innerHTML = `<span class="ev-k">Red (simulada):</span> ${net}`;
      document.getElementById('ev-queue').innerHTML = queueText();
      document.getElementById('ev-write').innerHTML =
        `<span class="ev-k">Última escritura en la API:</span> ${lastWrite ? line(lastWrite) : '—'}`;
      document.getElementById('ev-log').innerHTML = rows.map((r) => `<div class="ev-line">${line(r)}</div>`).join('');
    },
  };
  document.addEventListener('DOMContentLoaded', install);
  setInterval(() => {
    const el = document.getElementById('ev-queue');
    if (el) el.innerHTML = queueText();
  }, 300);
}, { PANEL_H });

const page = await ctx.newPage();
const rows = [];
let step = '';
const NET = {
  ok: '<span class="on">● en línea</span>',
  offline: '<span class="off">● sin internet</span> (DevTools → Offline)',
  down: '<span class="down">● internet OK, servidor apagado</span> (API rechaza conexiones)',
  slow: '<span class="on">● en línea</span> · retraso de 1.2 s por petición para ver el estado "Sincronizando"',
  lost: '<span class="down">● se pierde la respuesta</span> (el servidor guarda, pero la respuesta no llega)',
};
let mode = 'ok';
const lastWrite = () => rows.filter((r) => r.method !== 'GET').at(-1) ?? null;
const render = () =>
  page.evaluate(([s, n, r, w]) => window.__ev?.render(s, n, r, w), [step, NET[mode], rows.slice(-3), lastWrite()]).catch(() => {});
const apiPath = (url) => decodeURI(new URL(url).pathname.replace('/proyecto', '')) + new URL(url).search;
const ids = new Map();
page.on('request', (req) => {
  if (!req.url().startsWith(API) || req.method() === 'OPTIONS') return;
  const row = { method: req.method(), path: apiPath(req.url()), status: null };
  ids.set(req, row);
  rows.push(row);
  render();
});
page.on('response', (res) => {
  const row = ids.get(res.request());
  if (row) {
    row.status = res.status();
    render();
  }
});
page.on('requestfailed', (req) => {
  const row = ids.get(req);
  if (row) {
    row.status = 0;
    render();
  }
});
page.on('load', () => render());
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));

// Simulación de la red: sin internet, servidor apagado, lento, o respuesta perdida
await ctx.route(`${API}/**`, async (route) => {
  if (mode === 'offline') return route.abort('internetdisconnected');
  if (mode === 'down') return route.abort('connectionrefused');
  if (mode === 'slow') await new Promise((r) => setTimeout(r, 1200));
  if (mode === 'lost' && route.request().method() === 'POST') {
    await route.fetch(); // el servidor SÍ recibe y guarda la petición...
    return route.abort('connectionreset'); // ...pero la respuesta nunca llega a la app
  }
  return route.continue();
});
async function setMode(value) {
  mode = value;
  await ctx.setOffline(value === 'offline');
  await render();
}

// ---------- Utilidades ----------
const results = [];
let n = 0;
const pause = (ms = 700) => page.waitForTimeout(ms);
async function setStep(text) {
  step = text;
  await render();
}
async function shot(name, note) {
  n++;
  const file = `${String(n).padStart(2, '0')}-${name}.png`;
  await render();
  await page.screenshot({ path: path.join(SHOTS, file) });
  results.push({ file, step, note });
  console.log(`📸 ${file}  ${note ?? ''}`);
}
/** Espera un toast que contenga el texto y devuelve su mensaje. */
async function toast(text, timeout = 20000) {
  await page.waitForFunction(
    (t) => [...document.querySelectorAll('ion-toast')].some((e) => !e.classList.contains('overlay-hidden') && e.message.includes(t)),
    text,
    { timeout },
  );
  await page.waitForTimeout(450);
  return page.evaluate((t) => [...document.querySelectorAll('ion-toast')].find((e) => e.message.includes(t)).message, text);
}
async function dismissToasts() {
  await page.evaluate(() => document.querySelectorAll('ion-toast').forEach((t) => t.dismiss()));
  await pause(300);
}
const visible = (selector, options) => page.locator(selector, options).filter({ visible: true });
const input = (name) => visible(`ion-input[formControlName="${name}"] input`);
async function typeInto(locator, text) {
  await locator.fill('');
  await locator.pressSequentially(text, { delay: 30 });
}
/** Va a la pestaña y vuelve a su página raíz (tocar la pestaña activa regresa a la raíz en Ionic). */
async function tab(name) {
  const button = page.locator(`ion-tab-button[tab="${name}"]`);
  await button.click();
  await pause(350);
  await button.click();
  await pause(350);
}
async function addFoods() {
  await visible('.food-card').first().waitFor();
  const add = async (food, times) => {
    const button = visible('.food-card', { hasText: food }).locator('ion-button:has(ion-icon[name="add-circle"])');
    for (let i = 0; i < times; i++) await button.click();
  };
  await add('Heno', 3);
  await add('Agua fresca', 1);
  await add('Pimiento', 2);
}
async function apiGet(apiPathname) {
  return page.evaluate(async ([api, p]) => {
    const token = JSON.parse(localStorage.getItem('token'));
    return fetch(api + p, { headers: { Authorization: 'Bearer ' + token } }).then((r) => r.json());
  }, [API, apiPathname]);
}

try {
  // ===== 1. En línea: consulta remota y descarga inicial =====
  await page.goto(`${APP}/login`);
  await setStep('1 · En línea: inicio de sesión y descarga inicial');
  await typeInto(page.locator('ion-input input[type="email"]'), 'demo@correo.com');
  await typeInto(page.locator('ion-input input[type="password"]'), '123456');
  await page.locator('ion-button[type="submit"]').click();
  await page.waitForURL('**/tabs/cuyos');
  await visible('ion-item[detail]').first().waitFor();
  await page.waitForFunction(() => localStorage.getItem('lastSyncAt') !== null);
  await pause(800);
  await shot('online-consulta-remota', 'Indicador "En línea" (punto verde). Los datos vienen de GET /cuyos y se guardan en el dispositivo');

  // Evaluación en línea de Pelusa (para luego eliminarla sin conexión)
  await setStep('1 · En línea: POST /evaluations (Pelusa)');
  await visible('ion-item[detail]', { hasText: 'Pelusa' }).click();
  await visible('ion-button', { hasText: 'Evaluar su dieta' }).click();
  await addFoods();
  await visible('ion-footer ion-button', { hasText: 'Evaluar' }).click();
  await page.locator('ion-modal app-diet-result').waitFor();
  await page.locator('ion-modal ion-button', { hasText: 'Cerrar' }).click();
  await pause(500);
  await tab('historial');
  await visible('ion-item[detail]').first().click(); // abre el detalle en línea (queda en caché)
  await visible('ion-button', { hasText: 'Eliminar evaluación' }).waitFor();
  await page.goBack();

  // El script bloquea el Service Worker; esto hace lo que haría él: dejar cargados todos los
  // archivos de la app para que los componentes (toasts, alertas...) funcionen sin conexión
  await page.evaluate(async () => {
    const ngsw = await fetch('/proyecto/app/ngsw.json').then((r) => r.json());
    const chunks = Object.keys(ngsw.hashTable).filter((file) => /\/chunk-.*\.js$/.test(file));
    await Promise.all(chunks.map((file) => import(file).catch(() => undefined)));
  });

  await tab('perfil');
  await setStep('1 · En línea: "Sincronizar ahora" (subida + descarga)');
  await visible('ion-button', { hasText: 'Sincronizar ahora' }).click();
  const manualToast = await toast('Información actualizada');
  await shot('online-perfil', `Conectado con el servidor · última sincronización · 0 cambios. Toast: "${manualToast}"`);
  await dismissToasts();

  // ===== 2. Pérdida de internet =====
  await tab('cuyos');
  await pause(600);
  await setStep('2 · Pérdida de internet (evento "offline" del navegador)');
  await setMode('offline');
  const offlineToast = await toast('Sin conexión');
  await visible('app-offline-banner .offline').waitFor();
  await shot('perdida-de-internet', `Barra gris + franja naranja "Sin internet" + indicador "Sin conexión". Toast: "${offlineToast}"`);
  await dismissToasts();

  // ===== 3. Persistencia local: leer y escribir sin conexión =====
  await setStep('3 · Sin conexión: lectura desde la copia local');
  await visible('ion-item[detail]', { hasText: 'Pelusa' }).click();
  await visible('ion-content h1', { hasText: 'Pelusa' }).waitFor();
  await pause(500);
  await shot('lectura-offline', 'La ficha y el historial se leen de la caché local (ninguna petición llega a la API)');

  await setStep('3 · Sin conexión: editar un cuyo (PUT en cola)');
  await visible('ion-button:has(ion-icon[name="create-outline"])').click();
  await input('weight_g').waitFor();
  await pause(400);
  await typeInto(input('weight_g'), '980');
  await visible('ion-button[type="submit"]').click();
  const editToast = await toast('Guardado en el dispositivo');
  await visible('ion-badge', { hasText: 'Cambios sin sincronizar' }).waitFor();
  await shot('editar-offline', `Toast: "${editToast}" · el cambio queda en la cola local`);
  await dismissToasts();

  await setStep('3 · Sin conexión: registrar un cuyo nuevo (POST en cola, id temporal)');
  await tab('cuyos');
  await pause(500);
  await visible('ion-fab-button').click();
  await input('name').waitFor();
  await typeInto(input('name'), 'Copito');
  await visible('ion-segment-button[value="macho"]').click();
  await typeInto(input('age_months'), '3');
  await typeInto(input('weight_g'), '450');
  await visible('ion-button[type="submit"]').click();
  await toast('Guardado en el dispositivo');
  await visible('ion-content h1', { hasText: 'Copito' }).waitFor();
  await dismissToasts();
  await shot('crear-offline', `Copito existe solo en el dispositivo, con id temporal negativo (URL: ${new URL(page.url()).pathname.split('/').pop()})`);

  await setStep('3 · Sin conexión: evaluar la dieta de Copito (POST en cola)');
  await visible('ion-button', { hasText: 'Evaluar su dieta' }).click();
  await addFoods();
  await visible('ion-footer ion-button', { hasText: 'Evaluar' }).click();
  const evalToast = await toast('se evaluará al reconectar');
  await shot('evaluar-offline', `Toast: "${evalToast}"`);
  await dismissToasts();

  await setStep('3 · Sin conexión: eliminar una evaluación (DELETE en cola)');
  await tab('historial');
  await visible('ion-item[detail]').first().click();
  await visible('ion-button', { hasText: 'Eliminar evaluación' }).click();
  await page.locator('ion-alert .alert-button-role-destructive').click();
  await toast('Se eliminará del servidor');
  await visible('ion-item', { hasText: 'Copito' }).waitFor();
  await dismissToasts();
  await shot('historial-offline', 'La evaluación eliminada ya no aparece; la de Copito está "Pendiente"');

  await tab('cuyos');
  await pause(700);
  await setStep('3 · Sin conexión: la lista muestra los cambios locales');
  await shot('lista-offline-pendientes', 'Copito y Pelusa marcados "Sin sincronizar" · contador naranja en el indicador');

  await tab('perfil');
  await setStep('3 · Cola de sincronización guardada en el dispositivo');
  await visible('ion-item', { hasText: 'Registrar cuyo' }).waitFor();
  await visible('ion-item', { hasText: 'Cambios por sincronizar' }).scrollIntoViewIfNeeded();
  await page.evaluate(() => document.querySelector('app-profile ion-content')?.scrollToPoint(0, 560, 0));
  await pause(600);
  await shot('perfil-cola-offline', 'Los 4 cambios en el orden en que se enviarán (persisten en localStorage aunque se cierre la app)');

  // ===== 4. Vuelve internet, pero el servidor no responde =====
  await setStep('4 · Vuelve internet, pero el servidor (Apache) está apagado');
  await setMode('down');
  await page.waitForFunction(() => document.body.innerText.includes('Servidor no disponible'), null, { timeout: 15000 });
  await pause(500);
  await shot('servidor-no-disponible', 'El latido (GET /health) falla: "Servidor no disponible". La cola sigue intacta');

  await setStep('4 · Se cierra y se vuelve a abrir la app (servidor todavía apagado)');
  await page.reload();
  await page.waitForFunction(() => document.body.innerText.includes('Servidor no disponible'), null, { timeout: 20000 });
  await visible('ion-item', { hasText: 'Registrar cuyo' }).waitFor();
  await page.evaluate(() => document.querySelector('app-profile ion-content')?.scrollToPoint(0, 560, 0));
  await dismissToasts();
  await pause(600);
  await shot('reabrir-app-sin-servidor', 'Tras cerrar y abrir la app, la sesión, los datos y la cola siguen en el dispositivo');

  // ===== 5. Recuperación de la conexión y sincronización =====
  await setStep('5 · Recuperación: el latido detecta que el servidor volvió');
  await setMode('slow');
  await visible('app-offline-banner .syncing').waitFor({ timeout: 20000 });
  await pause(400);
  await shot('sincronizando', 'Franja azul + indicador "Sincronizando": se envía la cola en orden');
  const syncToast = await toast('Se sincronizaron', 30000);
  await visible('app-offline-banner .online').waitFor();
  await shot('conexion-restablecida', `Franja verde "Conexión restablecida". Toast: "${syncToast}"`);
  await dismissToasts();
  await setMode('ok');

  await tab('cuyos');
  await page.waitForFunction(() => !document.body.innerText.includes('Sin sincronizar'), null, { timeout: 15000 });
  await pause(500);
  await setStep('5 · Información local y remota sincronizadas');
  await shot('lista-sincronizada', 'Copito ya tiene id real del servidor; sin cambios pendientes');

  await tab('historial');
  await visible('ion-item[detail]', { hasText: 'Copito' }).waitFor();
  await pause(500);
  await shot('historial-sincronizado', 'La evaluación de Copito ya fue calculada y guardada por el servidor');

  // ===== 6. Se pierde la respuesta a mitad de la petición (idempotencia) =====
  await tab('cuyos');
  await pause(500);
  await setStep('6 · Se pierde la respuesta: el servidor guarda, la app no se entera');
  await setMode('lost');
  await visible('ion-fab-button').click();
  await input('name').waitFor();
  await typeInto(input('name'), 'Nube');
  await typeInto(input('weight_g'), '700');
  await visible('ion-button[type="submit"]').click();
  await toast('Guardado en el dispositivo');
  await shot('respuesta-perdida', 'Sin respuesta: la app lo encola con el MISMO client_id que ya usó');
  await dismissToasts();
  await setStep('6 · Reintento: el servidor reconoce el client_id y no duplica');
  await setMode('ok');
  await toast('Se sincronizaron', 30000);
  await tab('cuyos');
  await pause(1200);
  await shot('reintento-sin-duplicados', 'Solo existe un "Nube": el reintento respondió 200 con el cuyo ya creado');
  await dismissToasts();

  // ===== Verificación contra el servidor =====
  const { cuyos } = await apiGet('/cuyos');
  const { evaluations } = await apiGet('/evaluations');
  const check = {
    copito: cuyos.filter((c) => c.name === 'Copito').length === 1,
    nube: cuyos.filter((c) => c.name === 'Nube').length === 1,
    pelusa980: cuyos.find((c) => c.name === 'Pelusa')?.weight_g === 980,
    evaluacionCopito: evaluations.some((e) => e.cuyo_name === 'Copito'),
    evaluacionPelusaEliminada: !evaluations.some((e) => e.cuyo_name === 'Pelusa'),
    colaVacia: (await page.evaluate(() => JSON.parse(localStorage.getItem('syncQueue')).length)) === 0,
  };
  console.log('\nVerificación en el servidor:', check);
  if (!Object.values(check).every(Boolean)) process.exitCode = 1;
} catch (error) {
  console.error('❌', error);
  await page.screenshot({ path: path.join(OUT, 'error.png') });
  process.exitCode = 1;
} finally {
  if (errors.length) console.log('Errores de la página:', errors);
  fs.writeFileSync(path.join(OUT, 'capturas.json'), JSON.stringify(results, null, 2));
  await browser.close();
}

#!/usr/bin/env node
/*
 * Avisa al celular (ntfy) cuando quedan pocas frases sugeridas sin mostrar, para pedir una tanda nueva.
 *
 *   node actualizacion/sugerencias/aviso.js            revisa la nube y avisa si hace falta (una vez por nivel y por lote)
 *   node actualizacion/sugerencias/aviso.js --ver      solo muestra cuántas quedan, sin enviar nada
 *   node actualizacion/sugerencias/aviso.js --probar   manda un aviso de prueba
 *
 * Usa el mismo canal de ntfy que los avisos de LinkedIn (notify.py y su linkedin.env; el nombre del canal no se imprime).
 * Los mensajes son genéricos: no llevan citas ni datos personales.
 * Variables opcionales: SYNC_KEY (clave de sincronización), NOTIFY_PY (ruta de notify.py), PYTHON (intérprete), UMBRAL (por defecto 3).
 */
'use strict';
var fs = require('fs'), path = require('path'), cp = require('child_process');
var URL_SYNC = 'https://subrayados-sync.juanmartinatencio.workers.dev/sync';
var ESTADO = path.join(__dirname, 'aviso-estado.json');
var NOTIFY = process.env.NOTIFY_PY || 'C:\\Users\\tinch\\.claude\\linkedin\\notify.py';
var PY = [process.env.PYTHON, 'C:\\Users\\tinch\\AppData\\Local\\Python\\pythoncore-3.14-64\\python.exe', 'C:\\Users\\tinch\\AppData\\Local\\Python\\bin\\python.exe'].filter(function (p) { return p && fs.existsSync(p); })[0] || 'python';   // ruta completa: el "python" a secas no funciona dentro del programador de tareas
var LOG = path.join(__dirname, 'aviso.log');
function log(m) { console.log(m); try { fs.appendFileSync(LOG, new Date().toISOString() + ' ' + m + '\n'); } catch (e) {} }
var UMBRAL = parseInt(process.env.UMBRAL || '3', 10);
var args = process.argv.slice(2);

function enviar(msg, prio) {
  if (!fs.existsSync(NOTIFY)) { log('No encuentro notify.py (' + NOTIFY + '). Definí NOTIFY_PY.'); return false; }
  try { cp.execFileSync(PY, ['-X', 'utf8', NOTIFY, msg, '--title', 'Mis subrayados', '--priority', String(prio || 3)], { stdio: ['ignore', 'ignore', 'inherit'], timeout: 40000 }); return true; }
  catch (e) { log('No se pudo enviar el aviso.'); return false; }
}
if (args.indexOf('--probar') > -1) { process.exit(enviar('Prueba: el aviso de frases sugeridas de Mis subrayados funciona.', 3) ? 0 : 1); }

var key = process.env.SYNC_KEY, f = path.join(__dirname, '..', '..', 'sync-clave.txt');
if (!key && fs.existsSync(f)) key = (fs.readFileSync(f, 'utf8').split(/\r?\n/)[1] || '').trim();
if (!key) { log('Falta la clave de sincronización (SYNC_KEY o sync-clave.txt).'); process.exit(1); }

var SEV = { ok: 0, bajo: 1, cero: 2 };
fetch(URL_SYNC, { method: 'POST', headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' }, body: '{"entries":{}}' })
  .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
  .then(function (d) {
    var s = d.entries.sug && d.entries.sug.v;
    if (!s || !s.items) { log('No hay lote de frases en la nube.'); return; }
    var usadas = {}; Object.keys(d.entries).forEach(function (k) { if (k.indexOf('sugf:') === 0 && d.entries[k].v) usadas[k.slice(5)] = true; });
    var quedan = s.items.filter(function (i) { return !usadas[i.id]; }).length;
    var nivel = quedan === 0 ? 'cero' : quedan <= UMBRAL ? 'bajo' : 'ok';
    log('Lote ' + s.lote + ': quedan ' + quedan + ' de ' + s.items.length + ' frases sin mostrar (' + nivel + ').');
    if (args.indexOf('--ver') > -1) return;

    var est = fs.existsSync(ESTADO) ? JSON.parse(fs.readFileSync(ESTADO, 'utf8')) : {};
    if (est.lote !== s.lote) est = { lote: s.lote, nivel: 'ok' };
    if (SEV[nivel] > SEV[est.nivel]) {
      var msg = nivel === 'cero' ? 'Ya no quedan frases sugeridas nuevas. Pedile a Claude una tanda nueva.' : 'Quedan ' + quedan + ' frases sugeridas. Pedile a Claude una tanda nueva.';
      if (enviar(msg, nivel === 'cero' ? 4 : 3)) { est.nivel = nivel; fs.writeFileSync(ESTADO, JSON.stringify(est)); log('Aviso enviado.'); }
      else process.exit(1);
    } else if (SEV[nivel] < SEV[est.nivel]) { est.nivel = nivel; fs.writeFileSync(ESTADO, JSON.stringify(est)); }
  })
  .catch(function (e) { log('No se pudo revisar la nube: ' + e.message); process.exit(1); });

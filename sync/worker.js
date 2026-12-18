/*
 * Worker de sincronización de "Mis subrayados" (Cloudflare Workers + KV).
 *
 * Guarda, por cada clave de sincronización, un mapa de entradas { clave: { v: valor, t: marca de tiempo } }.
 * Al recibir entradas, se queda con la más nueva de cada clave (gana la última escritura).
 * La clave de sincronización nunca se guarda: solo se acepta si su huella SHA-256 está en ALLOWED_HASHES.
 *
 * GET  /sync   -> { entries, now }
 * POST /sync   { entries } -> { entries, now, changed }
 * POST /aviso  { probar? } -> revisa las frases sugeridas y avisa por ntfy si hace falta (con la misma clave)
 *
 * Todos los días (disparador "cron" del Worker) revisa cuántas frases sugeridas quedan sin mostrar y manda un aviso
 * genérico al celular cuando quedan 3 o menos, y otra vez cuando se acaban (una vez por nivel y por lote).
 * El canal de ntfy se deriva de la huella de la clave: no hay que guardar ningún secreto adicional.
 */
var MAX = 2000000;
var UMBRAL = 3;
var CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Max-Age': '86400'
};
function json(obj, status) {
  return new Response(JSON.stringify(obj), { status: status || 200, headers: Object.assign({ 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }, CORS) });
}
async function sha256(s) {
  var buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf)).map(function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
}
async function canal(hash) { return 'subrayados-' + (await sha256('ntfy:' + hash)).slice(0, 24); }

async function enviar(topic, msg, prio) {
  try {
    var r = await fetch('https://ntfy.sh/' + topic, { method: 'POST', body: msg, headers: { 'Title': 'Mis subrayados', 'Priority': String(prio || 3) } });
    return r.ok;
  } catch (e) { return false; }
}

/* cuántas frases sugeridas quedan sin mostrar y, si hace falta, aviso al celular */
async function revisar(env, hash, opts) {
  opts = opts || {};
  var topic = await canal(hash);
  if (opts.probar) return { topic: topic, enviado: await enviar(topic, 'Prueba: el aviso de frases sugeridas de Mis subrayados funciona desde la nube.', 3) };
  var data = (await env.KV.get('d:' + hash, 'json')) || { entries: {} };
  var s = data.entries.sug && data.entries.sug.v;
  if (!s || !s.items) return { topic: topic, lote: null, quedan: null, nivel: 'sin-lote', enviado: false };
  var usadas = {};
  Object.keys(data.entries).forEach(function (k) { if (k.indexOf('sugf:') === 0 && data.entries[k].v) usadas[k.slice(5)] = true; });
  var quedan = s.items.filter(function (i) { return !usadas[i.id]; }).length;
  var nivel = quedan === 0 ? 'cero' : quedan <= UMBRAL ? 'bajo' : 'ok';
  var SEV = { ok: 0, bajo: 1, cero: 2 };
  var est = (await env.KV.get('a:' + hash, 'json')) || {};
  if (est.lote !== s.lote) est = { lote: s.lote, nivel: 'ok' };
  var enviado = false;
  if (SEV[nivel] > SEV[est.nivel]) {
    var msg = nivel === 'cero' ? 'Ya no quedan frases sugeridas nuevas. Pedile a Claude una tanda nueva.' : 'Quedan ' + quedan + ' frases sugeridas. Pedile a Claude una tanda nueva.';
    enviado = await enviar(topic, msg, nivel === 'cero' ? 4 : 3);
    if (enviado) { est.nivel = nivel; await env.KV.put('a:' + hash, JSON.stringify(est)); }
  } else if (SEV[nivel] < SEV[est.nivel]) {
    est.nivel = nivel; await env.KV.put('a:' + hash, JSON.stringify(est));
  }
  return { topic: topic, lote: s.lote, quedan: quedan, nivel: nivel, enviado: enviado };
}

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    var url = new URL(req.url);
    if (url.pathname !== '/sync' && url.pathname !== '/aviso') return json({ error: 'not found' }, 404);
    var key = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
    if (key.length < 24) return json({ error: 'unauthorized' }, 401);
    var hash = await sha256(key);
    var allowed = (env.ALLOWED_HASHES || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
    if (allowed.indexOf(hash) < 0) return json({ error: 'unauthorized' }, 401);

    if (url.pathname === '/aviso') {
      if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);
      var op = {}; try { op = JSON.parse(await req.text() || '{}'); } catch (e) {}
      return json(await revisar(env, hash, { probar: !!op.probar }));
    }

    var kvKey = 'd:' + hash;
    var data = (await env.KV.get(kvKey, 'json')) || { entries: {} };
    if (req.method === 'GET') return json({ entries: data.entries, now: Date.now() });
    if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);

    var text = await req.text();
    if (text.length > MAX) return json({ error: 'too large' }, 413);
    var body; try { body = JSON.parse(text); } catch (e) { return json({ error: 'bad json' }, 400); }
    var inc = (body && body.entries) || {}, changed = false;
    Object.keys(inc).forEach(function (k) {
      var e = inc[k];
      if (!e || typeof e.t !== 'number' || k.length > 200) return;
      var cur = data.entries[k];
      if (!cur || e.t > cur.t) { data.entries[k] = { v: e.v, t: e.t }; changed = true; }
    });
    if (changed) await env.KV.put(kvKey, JSON.stringify(data));
    return json({ entries: data.entries, now: Date.now(), changed: changed });
  },

  /* disparador diario (cron): revisa y avisa */
  async scheduled(event, env, ctx) {
    var hs = (env.ALLOWED_HASHES || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
    ctx.waitUntil(Promise.all(hs.map(function (h) { return revisar(env, h); })));
  }
};

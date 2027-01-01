'use strict';

// Recorrido de las visitas en la web.
//   POST /api/recorrido → la web manda lo que pasó en la visita (shared/recorrido.js). Público y anónimo.
//   GET  /api/recorrido?dias=30&origen=… → resumen para /ops/recorrido. Solo con sesión OPS.
// web_eventos no tiene policies (migración 016): se usa service role. No se guarda la IP.

const { httpsRequest, rateLimit, getIp, opsAuth } = require('./shared');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const PAGINA = /^\/(agendar|demo\/[a-z0-9][a-z0-9-]{1,40})?$/;
const TIPOS = ['vista', 'seccion', 'tiempo', 'salida', 'clic', 'duda', 'rubro', 'calculadora', 'respuesta', 'campo', 'error', 'demo_reserva', 'sin_presupuesto', 'agendo'];
const EQUIPOS = ['celular', 'tablet', 'computador'];
const HOSTS = ['https://horizonweb.cl', 'https://www.horizonweb.cl'];
const BOTS = /bot|crawl|spider|facebookexternalhit|preview|lighthouse|headless/i;

// Por si un texto trae un correo o un teléfono: se borra antes de guardar.
function limpio(v, max) {
  return String(v == null ? '' : v).replace(/\S+@\S+/g, '').replace(/\+?\d[\d\s().-]{7,}\d/g, '').replace(/[<>"`\\\u0000-\u001f]/g, '').trim().slice(0, max);
}
function entero(v, max) { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(Math.max(n, 0), max) : 0; }

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const SB_URL = process.env.SUPABASE_URL, SB_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const sb = { apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY, 'Content-Type': 'application/json' };

  if (req.method === 'POST') {
    if (HOSTS.indexOf(String(req.headers.origin || '')) < 0) return res.status(403).end();
    if (BOTS.test(String(req.headers['user-agent'] || ''))) return res.status(204).end();
    if (rateLimit('rec:' + getIp(req), 60_000, 60)) return res.status(429).end();
    const b = req.body || {};
    if (!UUID.test(String(b.visita)) || !Array.isArray(b.eventos)) return res.status(400).end();
    const filas = b.eventos.slice(0, 40)
      .filter(e => e && TIPOS.includes(e.tipo) && PAGINA.test(String(e.pagina)))
      .map(e => ({
        visita: b.visita, pagina: e.pagina, tipo: e.tipo,
        detalle: e.tipo === 'calculadora' ? String(e.detalle).replace(/[^\d|]/g, '').slice(0, 24) : limpio(e.detalle, 120),
        valor: entero(e.valor, 86_400_000), t: entero(e.t, 604_800),
        origen: limpio(b.origen, 100), dispositivo: EQUIPOS.includes(b.dispositivo) ? b.dispositivo : null,
      }));
    if (!filas.length) return res.status(204).end();
    if (!SB_URL || !SB_KEY) return res.status(503).end();
    try {
      const r = await httpsRequest('POST', `${SB_URL}/rest/v1/web_eventos`, { ...sb, Prefer: 'return=minimal' }, filas);
      if (r.status >= 400) { console.error('[recorrido] Supabase', r.status, r.body); return res.status(502).end(); }
      return res.status(204).end();
    } catch (err) { console.error('[recorrido]', err.message); return res.status(502).end(); }
  }

  if (req.method !== 'GET') return res.status(405).json({ error: 'Método no permitido' });
  if (rateLimit('recg:' + getIp(req), 60_000, 60)) return res.status(429).json({ error: 'Demasiadas solicitudes' });
  if (!await opsAuth(req)) return res.status(401).json({ error: 'No autorizado' });
  if (!SB_URL || !SB_KEY) return res.status(503).json({ error: 'Supabase no configurado' });
  try {
    const q = req.query || {};
    const r = await httpsRequest('POST', `${SB_URL}/rest/v1/rpc/recorrido_resumen`, sb,
      { p_dias: entero(q.dias, 400) || 30, p_origen: q.origen ? String(q.origen).slice(0, 100) : null });
    if (r.status === 404) return res.status(503).json({ error: 'Falta correr la migración 016 en Supabase' });
    if (r.status !== 200) { console.error('[recorrido] resumen', r.status, r.body); return res.status(502).json({ error: 'No se pudo leer' }); }
    return res.status(200).json(JSON.parse(r.body));
  } catch (err) { return res.status(500).json({ error: 'Error interno' }); }
};

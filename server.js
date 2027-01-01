'use strict';

require('dotenv').config();

const express = require('express');
const path = require('path');
const { sanitize, rateLimit, getIp, httpsPost } = require('./api/shared');

// OPS modules — required at startup so errors surface immediately
const opsData     = require('./api/ops/dashboard');
const opsLeads    = require('./api/ops/leads');
const opsDemos    = require('./api/ops/demos');
const opsLicencias = require('./api/ops/licencias');
const pruebaAviso = require('./api/prueba-aviso');
const documentos  = require('./api/documentos');
const promoteLead = require('./api/ops/promote-lead');
const tasks       = require('./api/ops/tasks');
const agente      = require('./api/ops/agente');
const ingest      = require('./api/ops/ingest');
const waHandler   = require('./api/saas/whatsapp');
const mpHandler   = require('./api/saas/mercadopago');
const portal      = require('./api/portal');
const recursos    = require('./api/recursos');
const pagos       = require('./api/pagos');
const mcCompra    = require('./api/mesa-cero-compra');
const demos       = require('./api/demos');
const demoChat    = require('./api/demo-chat');

const app = express();
const PORT = process.env.PORT || 3000;

// ── Security headers ──────────────────────────────────────────────────────────
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' https://connect.facebook.net https://cdn.jsdelivr.net https://va.vercel-scripts.com https://cdn.vercel-insights.com",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com",
      "img-src 'self' data: https:",
      "connect-src 'self' https://dkitbnrpwmwrfnmztdfc.supabase.co https://khvfhvpqhcchgxrtmrjo.supabase.co https://graph.facebook.com https://www.facebook.com https://connect.facebook.net https://api.mercadopago.com https://va.vercel-scripts.com https://cdn.vercel-insights.com https://vitals.vercel-insights.com",
      "frame-src https://horizon-propuestas.vercel.app https://horizon-propuestas-git-claude-plan-acele-694a99-horizon-landing.vercel.app",
      "frame-ancestors 'none'",
    ].join('; ')
  );
  next();
});

// ── Body parsing ──────────────────────────────────────────────────────────────
app.use(express.json({ limit: '256kb' }));

// ── Rate limiting middleware ──────────────────────────────────────────────────
function rateLimitMiddleware(windowMs, max) {
  return (req, res, next) => {
    if (rateLimit(getIp(req), windowMs, max)) {
      return res.status(429).json({ error: 'Demasiadas solicitudes. Intenta más tarde.' });
    }
    next();
  };
}

// ── Health endpoint ───────────────────────────────────────────────────────────
app.get('/health', (_req, res) => res.json({ status: 'ok' }));

// ── API: leads ────────────────────────────────────────────────────────────────
app.post('/api/leads', rateLimitMiddleware(60_000, 10), async (req, res) => {
  const N8N_WEBHOOK_URL = process.env.N8N_WEBHOOK_URL;
  if (!N8N_WEBHOOK_URL) {
    console.error('[leads] N8N_WEBHOOK_URL not configured');
    return res.status(503).json({ error: 'Servicio no disponible' });
  }

  // Validate URL safety (no localhost / non-HTTPS)
  try {
    const u = new URL(N8N_WEBHOOK_URL);
    if (u.protocol !== 'https:') throw new Error('Non-HTTPS webhook URL');
    if (['localhost', '127.0.0.1', '0.0.0.0', '::1'].includes(u.hostname)) throw new Error('Invalid webhook host');
  } catch (err) {
    console.error('[leads] Invalid N8N_WEBHOOK_URL:', err.message);
    return res.status(503).json({ error: 'Servicio no disponible' });
  }

  const body = req.body || {};
  const lead = {
    nombre:   sanitize(body.nombre),
    email:    sanitize(body.email),
    empresa:  sanitize(body.empresa),
    telefono: sanitize(body.telefono, 30),
    mensaje:  sanitize(body.mensaje, 1000),
    fuente:   sanitize(body.fuente, 100) || 'web',
    plan:     sanitize(body.plan, 100),
    origen:   sanitize(body.origen, 100),
  };

  try {
    const r = await httpsPost(N8N_WEBHOOK_URL, { 'Content-Type': 'application/json' }, lead);
    if (r.status >= 200 && r.status < 300) return res.json({ ok: true });
    console.error('[leads] upstream returned', r.status);
    return res.status(502).json({ error: 'Error al registrar el lead' });
  } catch (err) {
    console.error('[leads] upstream error:', err.message);
    const status = err.message === 'Request timeout' ? 504 : 502;
    return res.status(status).json({ error: 'Error al registrar el lead' });
  }
});

// ── Static files ──────────────────────────────────────────────────────────────
app.use(express.static(path.join(__dirname)));

// ── URL rewrites (mirrors vercel.json) ───────────────────────────────────────
const rewrites = {
  '/':                '/Pages/HORIZON_Landing_2026.html',
  '/terreno':         '/Pages/terreno/index.html',
  '/terreno/esencial': '/Pages/terreno/esencial.html',
  '/terreno/pro':     '/Pages/terreno/pro.html',
  '/terreno/radiografia': '/Pages/terreno/radiografia.html',
  '/recursos':        '/Pages/recursos/index.html',
  // /crm redirige al pipeline unificado en OPS
  '/reunion':         '/Pages/reunion/index.html',
  '/agendar':         '/Pages/agendar/index.html',
  '/privacidad':      '/Pages/privacidad.html',
  '/booking-confirm': '/Pages/booking-confirm/index.html',
  '/pago-demo':       '/Pages/pago-demo/index.html',
};

Object.entries(rewrites).forEach(([from, to]) => {
  app.get(from, (_req, res) => res.sendFile(path.join(__dirname, to)));
});

// /crm → redirect al pipeline OPS unificado
app.get('/crm', (_req, res) => res.redirect(301, '/ops/pipeline'));
app.get('/demo/cafe-boutique', (_req, res) => res.redirect(302, '/demo/pasteleria-cafe')); // demo genérica
app.get('/demo/:slug', (_req, res) => res.sendFile(path.join(__dirname, 'Pages/demo/index.html'))); // web de cada demo (plantilla única)
// Los 4 planes anteriores y /servicios llevan a los dos packs (temporal: las páginas siguen en Pages/)
app.get(['/plan-01', '/plan-02', '/plan-03', '/plan-04', '/plan-05', '/servicios'], (_req, res) => res.redirect(302, '/#planes'));

// Recursos: /recursos/<slug> y /recursos/r/<token> los resuelve la misma página
app.get('/recursos/*', (_req, res) => res.sendFile(path.join(__dirname, 'Pages/recursos/index.html')));

// Portal con token dinámico
app.get('/visita/:slug/panel', (_req, res) => res.sendFile(path.join(__dirname, 'Pages/visita/panel.html')));
app.get('/api/demo-panel', require('./api/demo-panel'));
app.get(['/visita', '/visita/:slug'], (_req, res) => res.sendFile(path.join(__dirname, 'Pages/visita/index.html')));
app.get('/c/:token/:doc', (req, res) => { req.query = { ...req.query, t: req.params.token, doc: req.params.doc }; return documentos(req, res); });
app.get('/c/:token', (_req, res) => res.sendFile(path.join(__dirname, 'Pages/portal/index.html')));
app.get('/api/portal',  rateLimitMiddleware(60_000, 30), portal);
app.get('/api/recorrido',  require('./api/recorrido')); // recorrido anónimo de las visitas
app.post('/api/recorrido', require('./api/recorrido'));
app.get('/api/recursos',  recursos);
app.post('/api/recursos', recursos);
app.post('/api/portal', rateLimitMiddleware(60_000, 20), portal);
app.post('/api/pagos', pagos);   // pago desde el portal + webhook de Mercado Pago (?webhook=1)
app.get('/api/demos',  demos);   // demos express de agentes WhatsApp (DEMOS_TOKEN)
app.post('/api/demos', demos);
app.get('/api/demo-chat',  demoChat); // chat web de las demos (mismo motor n8n demo-ia)
app.post('/api/demo-chat', demoChat);
app.options('/api/demo-chat', demoChat);

// ── OPS — Centro de Operaciones ──────────────────────────────────────────────
const opsPages = {
  '/ops':            'OPS/index.html',
  '/ops/login':      'OPS/login.html',
  '/entrar':         'OPS/login.html',
  '/ops/pipeline':   'OPS/pipeline.html',
  '/ops/proyectos':  'OPS/proyectos.html',
  '/ops/proyecto':   'OPS/proyecto-detalle.html',
  '/ops/agente':          'OPS/agente.html',
  '/ops/deep-work':       'OPS/deep-work.html',
  '/ops/leads-activos':   'OPS/leads-activos.html',
  '/ops/demos':           'OPS/demos.html',
  '/ops/recorrido':       'OPS/recorrido.html',
  '/ops/objetivos':       'OPS/objetivos.html',
  '/ops/agenda':          'OPS/agenda.html',
  '/ops/tareas':          'OPS/tareas.html',
  '/ops/notas':           'OPS/notas.html',
  '/ops/saas-clientes':   'OPS/saas-clientes.html',
  '/ops/licencias':       'OPS/licencias.html',
  '/ops/recursos':        'OPS/recursos.html',
};
Object.entries(opsPages).forEach(([from, to]) => {
  app.get(from, (_req, res) => res.sendFile(path.join(__dirname, to)));
});

// ── Verticales SaaS ──────────��───────────────────��───────────────────────────
const saasPages = {
  '/saas/login':                      'verticales/peluquerias/login.html',
  '/verticales/peluquerias/login':    'verticales/peluquerias/login.html',
  '/verticales/peluquerias/dashboard':'verticales/peluquerias/dashboard.html',
};
Object.entries(saasPages).forEach(([from, to]) => {
  app.get(from, (_req, res) => res.sendFile(path.join(__dirname, to)));
});

// SaaS API — WhatsApp
app.all('/api/saas/whatsapp/:action', waHandler);

// SaaS API — MercadoPago
app.all('/api/saas/mp/:action', mpHandler);

// OPS API endpoints
app.get('/api/ops/dashboard',     opsData);
app.get('/api/ops/leads',         opsLeads);
app.get('/api/ops/demos',         opsDemos);
app.get('/api/ops/licencias',     opsLicencias);
app.post('/api/ops/licencias',    opsLicencias);
app.post('/api/prueba-aviso',     pruebaAviso);
app.post('/api/mesa-cero-compra', mcCompra);   // compra en línea de Mesa Cero + webhook de Mercado Pago (?webhook=1)
app.post('/api/ops/promote-lead', promoteLead);
app.get('/api/ops/tasks',         tasks);
app.post('/api/ops/tasks',        tasks);
app.patch('/api/ops/tasks/:id',   tasks);
app.delete('/api/ops/tasks/:id',  tasks);
app.post('/api/ops/agente',       agente);
app.post('/api/ops/ingest',       ingest);

// ── 404 fallback ──────────────────────────────────────────────────────────────
app.use((_req, res) => res.status(404).sendFile(path.join(__dirname, 'Pages/HORIZON_Landing_2026.html')));

// ── Start ─────────────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`[horizon-web] servidor corriendo en puerto ${PORT}`);
  if (!process.env.N8N_WEBHOOK_URL) console.warn('[horizon-web] ADVERTENCIA: N8N_WEBHOOK_URL no configurada');
  if (!process.env.SUPABASE_URL) console.warn('[horizon-web] ADVERTENCIA: SUPABASE_URL no configurada');
});

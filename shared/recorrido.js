/**
 * Recorrido de la visita: qué ve, qué toca, cuánto se queda y dónde se va. Queda en /ops/recorrido.
 *
 * - Anónimo: un número al azar por pestaña (sessionStorage). Sin cookies, IP, nombre ni lo que la persona escribe.
 * - Cada bloque de la página se nombra con data-seccion. Sin ese atributo no se mide.
 * - Se apaga en un navegador con localStorage hz_recorrido = 'no' (botón en /privacidad; OPS lo deja puesto
 *   para no contar las visitas del equipo) o si el navegador pide no ser rastreado (Global Privacy Control).
 */
(function () {
  'use strict';
  var nada = function () {};
  window.hzRecorrido = nada;
  function leer(s, k) { try { return window[s].getItem(k) || ''; } catch (e) { return ''; } }
  function guardar(s, k, v) { try { window[s].setItem(k, v); } catch (e) {} }

  if (['horizonweb.cl', 'www.horizonweb.cl'].indexOf(location.hostname) < 0) return;
  if (leer('localStorage', 'hz_recorrido') === 'no' || navigator.globalPrivacyControl || navigator.webdriver) return;
  if (!window.crypto || !crypto.randomUUID) return;

  var visita = leer('sessionStorage', 'hz_visita'), inicio = +leer('sessionStorage', 'hz_inicio');
  if (!visita || !inicio) {
    visita = crypto.randomUUID(); inicio = Date.now();
    guardar('sessionStorage', 'hz_visita', visita); guardar('sessionStorage', 'hz_inicio', inicio);
  }
  var pagina = location.pathname.replace(/\/+$/, '') || '/';
  var ancho = Math.min(screen.width, screen.height);
  var dispositivo = !matchMedia('(pointer: coarse)').matches ? 'computador' : ancho < 600 ? 'celular' : 'tablet';
  var cola = [];

  function anotar(tipo, detalle, valor) {
    cola.push({ tipo: tipo, pagina: pagina, detalle: String(detalle || '').slice(0, 120), valor: valor || 0, t: Math.round((Date.now() - inicio) / 1000) });
    if (cola.length >= 25) enviar();
  }
  function enviar() {
    while (cola.length) {
      var cuerpo = JSON.stringify({ visita: visita, dispositivo: dispositivo, origen: leer('sessionStorage', 'hz_origen'), eventos: cola.splice(0, 40) });
      var ok = navigator.sendBeacon && navigator.sendBeacon('/api/recorrido', new Blob([cuerpo], { type: 'application/json' }));
      if (!ok) fetch('/api/recorrido', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: cuerpo, keepalive: true }).catch(nada);
    }
  }
  window.hzRecorrido = function (tipo, detalle) { anotar(tipo, detalle); if (CIERRE[tipo]) contar(CIERRE[tipo]); enviar(); };

  // Eventos de Vercel Analytics (plan Pro). Cada uno cuenta una vez por página, con el rubro y el anuncio de origen.
  var CIERRE = { agendo: 'Agendó diagnóstico', sin_presupuesto: 'Dejó contacto sin presupuesto', demo_reserva: 'Tomó hora en la demo' };
  // Antes de mandar el primero pregunta si queda cupo este mes (tope en api/recorrido.js). Sin un sí claro, no manda nada.
  var contados = {}, espera = [], cupo = leer('sessionStorage', 'hz_cupo');
  function resolver(v) { cupo = v; espera.splice(0).forEach(function (e) { if (v === 'si') mandar(e); }); }
  if (!cupo) fetch('/api/recorrido?cuota=1').then(function (r) { return r.json(); })
    .then(function (d) { var v = d.contar === true ? 'si' : 'no'; guardar('sessionStorage', 'hz_cupo', v); resolver(v); })
    .catch(function () { resolver('no'); });
  function mandar(e) {
    window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };
    window.va('event', e);
  }
  function contar(nombre, datos) {
    var k = nombre + JSON.stringify(datos || {}); if (contados[k]) return; contados[k] = 1;
    var e = { name: nombre, data: Object.assign({ rubro: leer('sessionStorage', 'hz_rubro') || 'general', anuncio: leer('sessionStorage', 'hz_origen') || 'directo' }, datos) };
    if (cupo === 'si') mandar(e); else if (!cupo) espera.push(e);
  }

  // Hitos para que Meta aprenda quién avanza. Solo salen si la persona aceptó el píxel.
  var hitos = {};
  function hito(n) { if (!hitos[n] && window.hzMedir && window.hzMedir.hito) { hitos[n] = 1; window.hzMedir.hito(n); } }

  // ── Sección que está mirando y segundos activos en cada una ──
  var bloques = [].slice.call(document.querySelectorAll('[data-seccion]'));
  var actual = '', vistas = {}, segundos = {}, ultimoUso = Date.now();
  function mirando() {
    var medio = innerHeight / 2, mejor = '', alto = 0;
    for (var i = bloques.length - 1; i >= 0; i--) {
      var r = bloques[i].getBoundingClientRect();
      if (!r.height || (bloques[i].tagName === 'ASIDE' && r.width < innerWidth * .6)) continue; // en computador la calculadora va al lado del texto
      if (r.top <= medio && r.bottom >= medio) return bloques[i].dataset.seccion;
      var v = Math.min(r.bottom, innerHeight) - Math.max(r.top, 0);
      if (v > alto) { alto = v; mejor = bloques[i].dataset.seccion; }
    }
    return mejor || actual || 'pagina';
  }
  ['scroll', 'pointerdown', 'pointermove', 'keydown', 'touchmove'].forEach(function (n) { addEventListener(n, function () { ultimoUso = Date.now(); }, { passive: true }); });
  setInterval(function () {
    if (document.visibilityState !== 'visible' || Date.now() - ultimoUso > 60000) return; // pestaña olvidada: no suma
    actual = mirando();
    segundos[actual] = (segundos[actual] || 0) + 1;
    if (!vistas[actual]) { vistas[actual] = 1; anotar('seccion', actual); if (actual === 'precios') { hito('VioPrecios'); contar('Vio precios'); } }
  }, 1000);
  function volcar() { for (var k in segundos) anotar('tiempo', k, segundos[k]); segundos = {}; }
  setInterval(function () { volcar(); enviar(); }, 10000);

  // ── Salida: cambia de página, de app o cierra ──
  var fuera = false;
  function salir() { if (fuera) return; fuera = true; volcar(); anotar('salida', actual || mirando()); enviar(); }
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') salir(); else fuera = false; });
  addEventListener('pagehide', salir);
  addEventListener('pageshow', function () { fuera = false; });

  // ── Toques ──
  document.addEventListener('click', function (e) {
    var el = e.target.closest && e.target.closest('a, button, summary'); if (!el || el.closest('#hzAviso')) return;
    var href = el.getAttribute('href') || '', d = el.dataset;
    if (el.tagName === 'SUMMARY') { if (!el.parentNode.open) { anotar('duda', el.textContent.trim()); contar('Abrió una duda', { duda: el.textContent.trim().slice(0, 120) }); } return; }
    var desde = { desde: d.origin || pagina };
    if (href.indexOf('/demo/') === 0) { hito('AbrioDemo'); contar('Abrió la demo', desde); }
    else if (/wa\.me\//.test(href)) contar('Tocó WhatsApp', desde);
    else if (/^\/agendar\b/.test(href)) contar('Tocó agendar', desde);
    anotar('clic', /wa\.me\//.test(href) ? 'whatsapp' : d.origin || (el.matches('.cal-day, [data-f]') ? 'elegir-dia' : el.matches('.slot, [data-h]') ? 'elegir-hora'
      : d.reservar ? 'reservar' : d.prod ? 'ver-producto' : el.id || el.textContent.trim().replace(/\s+/g, ' ').slice(0, 60) || el.getAttribute('aria-label')));
  }, true);

  // ── Formularios: en qué campo van y qué error les sale. Nunca lo que escriben. ──
  var campos = {};
  document.addEventListener('focusin', function (e) {
    var c = e.target; if (!c.matches || !c.matches('input:not([type=range]):not([type=radio]), select, textarea') || campos[c.id || c.name]) return;
    campos[c.id || c.name] = 1; anotar('campo', c.id || c.name);
  });
  var tCalc;
  document.addEventListener('change', function (e) {
    var c = e.target;
    if (c.type === 'radio' && c.closest('#stepQ')) return anotar('respuesta', c.name + ': ' + c.value.replace('<', 'menos de '));
    if (c.type === 'range' && c.closest('#calculadora')) {
      clearTimeout(tCalc); hito('UsoCalculadora'); contar('Usó la calculadora');
      tCalc = setTimeout(function () { anotar('calculadora', ['cQ', 'cP', 'cT'].map(function (i) { return document.getElementById(i).value; }).join('|')); }, 1200);
    }
  });
  if (window.MutationObserver) document.querySelectorAll('.status').forEach(function (s) {
    new MutationObserver(function () { if (s.classList.contains('error') && s.textContent) { anotar('error', s.textContent); contar('Error al agendar'); } }).observe(s, { childList: true });
  });

  // ── Entrada ──
  anotar('vista', (function () { try { return document.referrer ? new URL(document.referrer).hostname : ''; } catch (e) { return ''; } })(), Math.round(performance.now()));
  if (document.documentElement.dataset.rubro) anotar('rubro', document.documentElement.dataset.rubro); // versión que mostró la portada según el anuncio
  if (pagina === '/agendar') { hito('EmpezoAgendar'); contar('Entró a agendar'); }
  enviar();
})();

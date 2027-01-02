/**
 * Medición de anuncios: origen de la visita + píxel de Meta.
 *
 * - Origen: guarda en la sesión qué anuncio trajo a la persona (utm_*), para que
 *   /agendar lo mande con el lead. No sale del sitio: queda en OPS (leads.origen).
 * - Píxel: carga siempre en producción, sin aviso. No carga si la persona lo apagó en /privacidad
 *   ni en los equipos del equipo HORIZON (OPS les deja hz_recorrido = 'no').
 *
 * Va en las páginas públicas. NO incluirlo en /c/ (portal), /visita, /reunion, /booking-confirm,
 * /pago-demo, /terreno/radiografia ni OPS: sus URL pueden llevar tokens o emails y el píxel las envía a Meta.
 * En /recursos no mide los resultados (/recursos/r/<token>).
 */
(function () {
  'use strict';

  // Identificador del conjunto de datos en Meta (Administrador de eventos). Es público.
  // Vacío = no se carga nada de Meta.
  var PIXEL_ID = '951374770950769';

  var HOSTS = ['horizonweb.cl', 'www.horizonweb.cl'];
  var K_ORIGEN = 'hz_origen', K_PERMISO = 'hz_medicion';
  var activo = /^\d{10,20}$/.test(PIXEL_ID) && HOSTS.indexOf(location.hostname) > -1;

  function leer(s, k) { try { return window[s].getItem(k) || ''; } catch (e) { return ''; } }
  function guardar(s, k, v) { try { window[s].setItem(k, v); } catch (e) {} }

  // ── Origen ──
  var qs = new URLSearchParams(location.search), origen = '';
  function limpio(k, max) { return (qs.get(k) || '').replace(/[^\wáéíóúñü.\- ]/gi, '').trim().slice(0, max); }
  if (qs.get('utm_source')) {
    origen = [limpio('utm_source', 16), limpio('utm_campaign', 36), limpio('utm_content', 40)].filter(Boolean).join(' / ');
  } else if (qs.get('fbclid')) {
    origen = 'meta / sin etiqueta';
  }
  if (origen) guardar('sessionStorage', K_ORIGEN, origen);
  else origen = leer('sessionStorage', K_ORIGEN);

  // ── Píxel ──
  var cargado = false;
  function urlSegura() { // el píxel manda la URL completa: nunca con tokens ni datos de contacto
    return !/^\/(c|recursos\/r)\//.test(location.pathname) && !/@|%40|[?&](r|t|token|email|correo|tel|telefono|nombre|name|phone)=/i.test(location.search);
  }
  function cargar() {
    if (!activo || cargado || !urlSegura()) return;
    cargado = true;
    var n = window.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
    window._fbq = n; n.push = n; n.loaded = true; n.version = '2.0'; n.queue = [];
    var s = document.createElement('script');
    s.async = true; s.src = 'https://connect.facebook.net/en_US/fbevents.js';
    document.head.appendChild(s);
    window.fbq.disablePushState = true; // no reportar solo los cambios de URL
    window.fbq('set', 'autoConfig', false, PIXEL_ID); // sin leer botones ni formularios por su cuenta
    window.fbq('init', PIXEL_ID);
    window.fbq('track', 'PageView');
  }

  // ── Decisión de la persona (botón en /privacidad) ──
  function apagado() { return leer('localStorage', K_PERMISO) === 'no'; }
  function cambiar() {
    if (apagado()) { guardar('localStorage', K_PERMISO, ''); cargar(); return; }
    guardar('localStorage', K_PERMISO, 'no');
    ['_fbp', '_fbc'].forEach(function (c) {
      document.cookie = c + '=; Max-Age=0; path=/';
      document.cookie = c + '=; Max-Age=0; path=/; domain=.horizonweb.cl';
    });
    if (cargado) location.reload(); // la página vuelve sin el píxel
  }

  window.hzMedir = {
    origen: function () { return origen; },
    evento: function (nombre, datos) { if (cargado && urlSegura()) window.fbq('track', nombre, datos || {}); },
    hito: function (nombre) { if (cargado && urlSegura()) window.fbq('trackCustom', nombre); },
    cambiarPermiso: cambiar,
    apagado: apagado,
    activo: activo
  };

  if (!apagado() && leer('localStorage', 'hz_recorrido') !== 'no') cargar();

  document.addEventListener('click', function (e) {
    if (e.target.closest && e.target.closest('a[href^="https://wa.me/"]')) window.hzMedir.evento('Contact');
  });
})();

/**
 * Medición de anuncios: origen de la visita + píxel de Meta.
 *
 * - Origen: guarda en la sesión qué anuncio trajo a la persona (utm_*), para que
 *   /agendar lo mande con el lead. No sale del sitio: queda en OPS (leads.origen).
 * - Píxel: carga solo si hay PIXEL_ID, estamos en producción y la persona aceptó.
 *
 * Solo en la landing, /agendar y /privacidad. NO incluirlo en /c/ (portal), /recursos,
 * /booking-confirm ni OPS: sus URL pueden llevar tokens o emails y el píxel las envía a Meta.
 */
(function () {
  'use strict';

  // Identificador del conjunto de datos en Meta (Administrador de eventos). Es público.
  // Vacío = no se carga nada de Meta ni se muestra el aviso.
  var PIXEL_ID = '1488223756209461';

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
  function cargar() {
    if (!activo || cargado) return;
    cargado = true;
    var n = window.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
    window._fbq = n; n.push = n; n.loaded = true; n.version = '2.0'; n.queue = [];
    var s = document.createElement('script');
    s.async = true; s.src = 'https://connect.facebook.net/en_US/fbevents.js';
    document.head.appendChild(s);
    window.fbq('set', 'autoConfig', false, PIXEL_ID); // sin leer botones ni formularios por su cuenta
    window.fbq('init', PIXEL_ID);
    window.fbq('track', 'PageView');
  }

  // ── Permiso ──
  function decidir(v) {
    guardar('localStorage', K_PERMISO, v);
    var a = document.getElementById('hzAviso'); if (a) a.remove();
    if (v === 'si') cargar();
    else {
      ['_fbp', '_fbc'].forEach(function (c) {
        document.cookie = c + '=; Max-Age=0; path=/';
        document.cookie = c + '=; Max-Age=0; path=/; domain=.horizonweb.cl';
      });
      if (cargado) location.reload(); // retiró el permiso: la página vuelve sin el píxel
    }
  }
  function aviso() {
    if (!activo || document.getElementById('hzAviso')) return;
    var css = document.createElement('style');
    css.textContent = '#hzAviso{position:fixed;left:16px;right:16px;bottom:16px;z-index:60;max-width:460px;padding:18px;border-radius:18px;background:#fff;color:#1A1626;border:1px solid #E6DACB;box-shadow:0 24px 48px -20px rgba(26,22,38,.4);font-size:15px;line-height:1.5}' +
      '#hzAviso a{color:inherit;text-decoration:underline}#hzAviso div{display:flex;gap:10px;margin-top:14px}' +
      '#hzAviso button{flex:1;min-height:44px;border-radius:12px;border:1px solid #1A1626;background:#fff;color:#1A1626;font-family:inherit;font-size:15px;font-weight:700;cursor:pointer}';
    document.head.appendChild(css);
    var a = document.createElement('section');
    a.id = 'hzAviso'; a.setAttribute('aria-label', 'Permiso de medición');
    a.innerHTML = '<p>¿Nos dejas medir tu visita con Meta? Sirve para saber qué anuncios funcionan. El sitio anda igual si dices que no. <a href="/privacidad">Ver detalle</a></p>' +
      '<div><button type="button" data-v="no">No, gracias</button><button type="button" data-v="si">Sí, acepto</button></div>';
    a.addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) decidir(b.dataset.v); });
    document.body.appendChild(a);
  }

  window.hzMedir = {
    origen: function () { return origen; },
    evento: function (nombre, datos) { if (cargado) window.fbq('track', nombre, datos || {}); },
    hito: function (nombre) { if (cargado) window.fbq('trackCustom', nombre); },
    cambiarPermiso: aviso,
    activo: activo
  };

  var permiso = leer('localStorage', K_PERMISO);
  if (permiso === 'si') cargar();
  else if (permiso !== 'no') aviso();

  document.addEventListener('click', function (e) {
    if (e.target.closest && e.target.closest('a[href^="https://wa.me/"]')) window.hzMedir.evento('Contact');
  });
})();

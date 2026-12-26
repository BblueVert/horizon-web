# PRD: módulo Instagram en OPS
> Versión 1.1 · 26 diciembre 2026 · Estado: v1.0 aprobada por Benja; la sección 11 (Meta Ads) está por validar. Arquitectura: `HORIZON-INSTAGRAM-ARQUITECTURA.md`.

## 1. Objetivo
Manejar el Instagram de HORIZON desde OPS: preparar y publicar contenido, responder comentarios, ver el rendimiento de cada pieza y saber cuál termina en un lead o un diagnóstico agendado.

## 2. Usuarios
- **Benja (admin de OPS):** único usuario de la v1.
- **Clientes de HORIZON:** fuera de la v1, pero los datos se separan por cuenta desde el inicio para no rehacer el módulo después.

## 3. Lo que ya existe y se reutiliza
- Login y permisos de OPS (`ops_admins`), menú, `ops.css` y tabla `leads`.
- `verifyHmac` de `api/shared.js` para validar los avisos de Meta.
- Skills `reels`, `carrusel` y `stories`: hoy generan archivos locales; faltaría llevarlos a OPS como borradores.
- n8n para las tareas programadas.

## 4. Alcance de la v1

| Bloque | Qué hace |
|---|---|
| **Conexión** | Conectar la cuenta con el login de Instagram, renovar el acceso solo y avisar si se cae |
| **Métricas** | Lista de piezas con vistas, alcance, guardados, compartidos, comentarios y, en reels, tiempo promedio y % que lo salta. Historial diario por pieza |
| **Comentarios** | Bandeja única, clasificación (pregunta, interesado, spam, otro), respuesta sugerida por IA, y responder u ocultar |
| **Comentario a lead** | Palabra clave → respuesta privada con el recurso → lead `new` en el pipeline, con la pieza de origen |
| **Publicación** | Borrador → aprobado → programado → publicado, para foto, carrusel, reel y story |
| **Contenido con IA** | Ideas y textos en la voz de HORIZON, usando qué piezas rindieron mejor |

### Reglas
- Nada se publica sin que Benja lo apruebe.
- Las respuestas parten como sugerencia. El envío automático se limita a palabras clave que Benja active.
- No se ofrece el diagnóstico a quien llega por contenido de Modo 1.

## 5. Límites de Meta
- **No se puede saber quién vio, guardó o compartió una pieza.** Las métricas llegan como totales. Sí se puede rastrear por persona a quien comenta o escribe.
- La cuenta debe ser profesional (empresa o creador). No hace falta una página de Facebook [1].
- El acceso dura 60 días y se renueva por API [2].
- Las métricas pueden atrasarse hasta 48 horas; las de stories solo están disponibles 24 horas [3].
- Imágenes solo en JPEG y archivos en una URL pública. Las stories por API no llevan stickers de link ni encuesta [4].
- Tope diario de publicaciones por API: la documentación dice 100 en una página y 50 en otra [4][5]. Sobra para nuestro calendario.
- Respuesta privada: una por comentario, dentro de 7 días. Para seguir, la persona tiene que contestar, y ahí se abren 24 horas [6].
- **Riesgo principal:** los avisos de comentarios en tiempo real piden Acceso Avanzado, que pasa por revisión de Meta [7][8]. Mientras tanto, el plan es consultar los comentarios cada pocos minutos; se prueba en el entregable 1.

> Fuente: resúmenes de búsqueda sobre la documentación de Meta. El entorno no pudo abrir las páginas completas, así que cada punto se confirma con la cuenta real en el entregable 1.

## 6. Fuera de alcance de la v1
- Seguir, dar like o comentar en cuentas ajenas, y mensajes masivos en frío.
- Agente que conversa solo por DM.
- TikTok y publicaciones orgánicas en Facebook. Los anuncios pagados se tratan en la sección 11.
- Edición de video dentro de OPS.
- Venderlo a clientes: exige la revisión de Meta.

## 7. Seguridad y costo
- Token de acceso solo en servidor, cifrado y sin acceso desde el navegador. RLS en todas las tablas.
- Avisos de Meta con firma validada y sin duplicar si llegan dos veces.
- Comentarios y usuarios son datos personales: se guarda lo mínimo y a la IA va el texto sin el nombre de usuario.
- Costos a estimar en arquitectura: IA por comentario, almacenamiento de videos y plan de Vercel.

## 8. Roadmap propuesto

| # | Entregable | Se valida cuando |
|---|---|---|
| 1 | Conexión y métricas (solo lectura) | Los números de 5 piezas coinciden con la app de Instagram |
| 2 | Bandeja de comentarios con respuesta sugerida | 10 comentarios reales respondidos desde OPS |
| 3 | Palabra clave → respuesta privada → lead | Una prueba completa aparece en el pipeline |
| 4 | Publicar y programar | Una pieza de cada formato publicada a la hora programada |
| 5 | Contenido con IA según rendimiento | Una semana de contenido aprobada desde OPS |

## 9. Cómo se mide
- 100% de los comentarios con pregunta respondidos en menos de 24 horas.
- Leads y diagnósticos agendados por pieza.
- Las 3 piezas semanales del calendario base publicadas.

## 10. Supuestos por confirmar
- La cuenta es `@horizon.webs` y es profesional.
- n8n está disponible en línea para las tareas programadas.

## 11. Meta Ads (por validar)
Versión para leer: https://claude.ai/artifact/ErKoWAm32xGYPLafdpfhGr (privada).

- **Presupuesto:** $100.000 CLP al mes, a nivel de campaña (CBO). Falta confirmar si incluye IVA.
- **Estructura inicial:** 1 campaña, 1 conjunto, 12 anuncios distintos (4 personas × 3 ángulos). Segunda ronda: hasta 20. Con $100.000 se lee por persona y ángulo, no por anuncio.
- **Personas, lenguaje y método de mensajes:** https://claude.ai/artifact/NsV3WHTNzryZ12w9EtC5e4 (privado, por validar con 5 dueños reales antes de producir).
- **Producción:** Benja graba lo de confianza (cámara, local); ChatGPT o Gemini generan escenas e imágenes. Nunca clientes, testimonios ni resultados generados con IA.
- **Destino:** página del sitio que muestra el sistema. El anuncio no ofrece el diagnóstico: eso lo hace la página.
- **Optimización:** visitas a la página. Meta propuesta: 2 diagnósticos al mes.
- **Techo:** $140.000 por diagnóstico ($490.000 / 3,5 diagnósticos por cierre, supuesto sin validar).
- **Bucle:** ciclos de 4 semanas (lanzar, medir, decidir, documentar). Un solo cambio por vez.
- **Documentos de Axis:** M2MF define el público, Paradigmas los ángulos, Aceleradora la oferta, One-Pager el proceso y Estructura de Contenido el calendario. Cada ciclo les devuelve lo aprendido.
- **Requisitos antes de gastar:** píxel de Meta (con CSP en `vercel.json` y `server.js`), conservar el anuncio de origen hasta `/agendar` (hoy solo se guarda si llega como `?source=`), página de privacidad y límite de gasto en la cuenta.
- **Humano en el loop:** crear campañas, activarlas y cambiar presupuesto siempre lo aprueba Benja.
- **Orden:** la medición y el primer ciclo van después del entregable 1; el gasto de anuncios en OPS, al final.

## Fuentes
1. https://developers.facebook.com/documentation/instagram-platform/overview.md
2. https://developers.facebook.com/documentation/instagram-platform/reference/refresh_access_token.md
3. https://developers.facebook.com/documentation/instagram-platform/reference/instagram-media/insights.md
4. https://developers.facebook.com/documentation/instagram-platform/content-publishing.md
5. https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/content_publishing_limit
6. https://developers.facebook.com/documentation/instagram-platform/private-replies.md
7. https://developers.facebook.com/documentation/instagram-platform/webhooks/setup
8. https://developers.facebook.com/documentation/instagram-platform/app-review

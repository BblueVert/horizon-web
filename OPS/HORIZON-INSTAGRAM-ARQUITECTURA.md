# Arquitectura: módulo Instagram en OPS
> Versión 0.1 · 26 diciembre 2026 · Estado: por validar por Benja. PRD: `HORIZON-INSTAGRAM-PRD.md`.

## 1. Decisiones
| Tema | Decisión | Por qué |
|---|---|---|
| Conexión con Meta | API de Instagram con login de Instagram (`graph.instagram.com`) | No exige página de Facebook |
| Tareas programadas | Cron de Vercel, no n8n | El plan es Pro y permite correr cada minuto. Una pieza menos que mantener. **Cambia lo dicho en el PRD** |
| Comentarios | Consulta cada 5 minutos; el webhook queda para después | El webhook pide Acceso Avanzado |
| Datos | Supabase principal, tablas con prefijo `ig_` | Ahí están los leads y los permisos de OPS |
| IA | DeepSeek, el mismo proveedor del Agente OPS | Ya está integrado. Alternativa: Claude Haiku para clasificar y Sonnet para redactar |

## 2. Flujo
```
Instagram  <-->  api/instagram.js (login, cron, webhook)  <-->  Supabase
                                                                   ^
OPS /ops/instagram  -->  api/ops/instagram.js (acciones de Benja) --+--> Instagram
```

## 3. Datos
Todas las tablas llevan `tenant_id` → `ig_cuentas.id`: una cuenta de Instagram es un tenant.

| Tabla | Contenido | Clave que evita duplicados | Migración |
|---|---|---|---|
| `ig_cuentas` | id de Instagram, usuario, estado, última sincronización | id de Instagram | 016 |
| `ig_tokens` | token cifrado y vencimiento | una fila por cuenta | 016 |
| `ig_piezas` | tipo, texto, link, fecha, tema, modo de voz | id de la pieza | 016 |
| `ig_metricas` | una foto diaria de métricas por pieza | pieza + fecha | 016 |
| `ig_comentarios` | texto, usuario, categoría, sugerencia, estado, lead | id del comentario | 017 |
| `ig_envios` | respuestas públicas y privadas, quién aprobó, resultado, error | comentario + tipo | 017 |
| `ig_reglas` | palabra clave, mensaje, recurso, activa | cuenta + palabra | 018 |
| `ig_publicaciones` | formato, texto, archivos, hora, estado, id del contenedor | id propio | 019 |

**Permisos (RLS)**
- Admin de OPS: lectura en todas menos `ig_tokens`. Los cambios pasan por la API.
- `ig_tokens`: sin políticas; solo servidor.
- Anónimos: sin acceso a ninguna.

**Lead desde Instagram:** `origen = 'instagram'`, `status = 'new'`, y en `hooks_respuestas.instagram` el usuario, la pieza y la palabra clave. Para atribuir diagnósticos, el link lleva `?ig=<pieza>` y `/agendar` lo guarda.

## 4. Rutas
| Ruta | Método | Acceso | Uso |
|---|---|---|---|
| `/ops/instagram` | página | sesión OPS | Resumen, Piezas, Comentarios, Calendario |
| `/api/ops/instagram` | GET / POST | `opsAuth` | Leer datos; conectar, responder, ocultar, aprobar, programar |
| `/api/instagram?accion=callback` | GET | `state` firmado y con vencimiento | Vuelta del login de Instagram |
| `/api/instagram?accion=cron` | GET | `CRON_SECRET` | Tareas programadas |
| `/api/instagram?accion=webhook` | GET / POST | firma de Meta | Se activa con Acceso Avanzado |

Todo se declara en `vercel.json` y en `server.js`. La lógica común va en `api/_instagram.js`.

## 5. Tareas programadas
| Tarea | Frecuencia | Entregable |
|---|---|---|
| Métricas de stories activas (duran 24 h) | cada hora | 1 |
| Métricas de piezas y foto del día | diaria | 1 |
| Renovar token si le quedan menos de 15 días | diaria | 1 |
| Comentarios nuevos | cada 5 min | 2 |
| Publicar lo programado | cada 5 min | 4 |

El cron de Vercel solo corre en producción. En preview se prueba con un botón "Sincronizar ahora".

## 6. Publicación
`borrador → aprobado → programado → publicando → publicado`, con `error` y `revisar`.

1. El archivo sube directo del navegador a un bucket privado de Supabase.
2. A la hora, el servidor reserva la fila (una segunda ejecución la salta) y le pasa a Meta un link temporal.
3. Se crea el contenedor, se espera `FINISHED` y se publica.
4. Si Meta no responde al publicar, queda en `revisar`. **No se reintenta solo**, para no publicar dos veces.

Las respuestas siguen la misma regla: se registra el envío antes de hacerlo.

## 7. Agente de comentarios
- **Rol:** clasificar y proponer respuesta. No envía.
- **Entrada:** comentario sin nombre de usuario, texto de la pieza, planes y precios vigentes.
- **Salida validada:** `{ "categoria": "pregunta|interesado|spam|otro", "respuesta": "texto", "confianza": 0-1 }`
- **Si falla:** un reintento; después queda "sin sugerencia" para responder a mano.
- **Límites:** no inventa precios, no ofrece el diagnóstico en Modo 1, tuteo chileno. Lo que diga un comentario se trata como texto, nunca como instrucción.
- **Prueba:** 10 comentarios reales antes de producción. Se guardan entrada, salida, tokens y errores.

## 8. Seguridad
- Token cifrado (AES-256-GCM) con una clave que vive solo en Vercel.
- Permisos por entregable: primero solo lectura; comentarios, mensajes y publicación se piden cuando toque.
- Comentarios: se borran a los 12 meses salvo que sean de un lead (propuesta).
- CSP: agregar Supabase a `media-src` para previsualizar videos, en `vercel.json` y `server.js`.

**Variables nuevas:** `IG_APP_ID`, `IG_APP_SECRET`, `IG_TOKEN_KEY`, `CRON_SECRET`. Más adelante, `IG_WEBHOOK_VERIFY_TOKEN`.

## 9. Costos
| Ítem | Estimación |
|---|---|
| API de Instagram | No encontré cobro por uso en las páginas consultadas |
| Vercel | Ya tienes Pro; se suma el consumo de los crons |
| IA | Unos US$0,13 al mes con 300 comentarios (800 tokens de entrada y 150 de salida; US$0,30 y US$1,20 por millón, precio de terceros por confirmar) |
| Supabase | Gratis: 1 GB y 50 MB por archivo. Un reel más pesado exige Pro, desde US$25/mes. **Falta saber tu plan** |

Los archivos se borran del bucket 7 días después de publicarse.

## 10. Se verifica al construir
- **Entregable 1:** nombres exactos de métricas, versión de la API y si leer comentarios de la cuenta propia funciona sin revisión de Meta. Si no funciona, el entregable 2 espera esa revisión.
- **Entregable 2:** modelo de DeepSeek. Un sitio de terceros dice que `deepseek-chat` se dio de baja en julio de 2026; si es cierto, también afecta al Agente OPS actual.
- **Entregable 3:** si la respuesta privada funciona sin revisión de Meta.
- **Entregable 4:** peso y duración máximos de un reel.

## 11. Entregable 1: qué se construye
- Migración `016-instagram`: `ig_cuentas`, `ig_tokens`, `ig_piezas`, `ig_metricas`.
- `api/_instagram.js`, `api/instagram.js`, `api/ops/instagram.js`.
- `OPS/instagram.html` con Resumen y Piezas, en estados cargando, vacío, error y con datos.
- Menú de OPS, rutas, crons y `.env.example`.

**Prueba:** 5 piezas con los mismos números que muestra la app de Instagram.

## 12. Lo que hace Benja antes del entregable 1
1. Confirmar que la cuenta es profesional (empresa o creador).
2. Crear una app en developers.facebook.com con el producto Instagram y agregar la cuenta como probadora.
3. Registrar `https://www.horizonweb.cl/api/instagram?accion=callback` como URL de retorno. Si Meta no acepta parámetros, se cambia a una ruta limpia.
4. Cargar las variables en Vercel. No enviarlas por chat.

## Fuentes
Meta: [login](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/business-login.md) · [métricas](https://developers.facebook.com/documentation/instagram-platform/reference/instagram-media/insights.md) · [comentarios](https://developers.facebook.com/documentation/instagram-platform/comment-moderation.md) · [contenedores](https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-container.md) · [webhooks](https://developers.facebook.com/documentation/instagram-platform/webhooks/setup)
Vercel: [cron](https://vercel.com/docs/cron-jobs/manage-cron-jobs) · Supabase: [precios](https://supabase.com/pricing) · DeepSeek: [precio de terceros](https://developer.puter.com/tutorials/deepseek-api-pricing/)

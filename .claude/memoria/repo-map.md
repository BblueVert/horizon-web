# Mapa del repo — dónde vive cada cosa

| Ruta | Qué es | Por qué ahí |
|---|---|---|
| `Pages/` | Landing, planes, recursos, agendar, portal (`/c/:token`) | Sitio público, rutas en `vercel.json` |
| `OPS/` + `api/ops/` | CRM interno y su API | Herramienta del equipo, login en `/ops/login` |
| `api/` | Endpoints públicos (leads, agenda, portal, recursos, SaaS) | Funciones Vercel; `server.js` las monta en local |
| `verticales/peluquerias/` | SaaS Binks Barber | Producto vertical, Supabase SaaS |
| `verticales/minimarket/` | Agente de pedidos por WhatsApp para minimarket (Baileys + DeepSeek, detalle y mayorista) | Servicio Node aparte con su propio Supabase; no corre en Vercel |
| `verticales/demos/` | Bot de demos express (número Horizon Pruebas): una ficha JSON por negocio, una demo por chat. Skill `demo-express` + `api/demos.js` | Para mostrar agentes en terreno sin dejarlos listos |
| `verticales/_core/` | Config compartida de verticales | Reutilizable para próximos nichos |
| `shared/` | Íconos (`hz-icons.js`) | Compartido entre módulos |
| `Identidad/` | Logos, og-image, logos de partners y manual de identidad (`manual/`: datos, prompts de imágenes, HTML) | Activos de marca |
| `ESTRATEGIA/` | Buyer persona, market fit, ecosistema, PRD, plan 2026 | Fuente de verdad de negocio |
| `SISTEMA-DE-CIERRE.md` | Embudo de venta y modos de voz | Referencia de copy y CRM |
| `supabase-migration-*.sql` | Migraciones numeradas | Se corren a mano en Supabase |
| `.claude/` | Kit de agentes (memoria, skills, hooks, subagentes) | Capas 1–4 |
| `plugins/horizon-kit/` + `.claude-plugin/` | Plugin distribuible | Capa 5 |
| `CONTENIDO/` | Salida de contenido generado | Local: ignorado por git y Vercel |

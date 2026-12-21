# Portadas de los proyectos (portafolio v2)

Fuente editable de las 4 portadas de la grilla "Proyectos" de `../v2/index.html` (salen en `../v2/img/portadas/`).

- `portadas.html`: las 4 portadas a 1000×1250, cada una con la identidad de su proyecto (Floremané: logo y foto editorial · Fitt: logotipo, campaña y app V3.1 · HORIZON: logo y degradado de marca · Mesa Cero: wordmark Archivo 800 #E5402C).
- Celulares: kit real de `Identidad/mockups/celular/` (`componer.py`, ángulos derecha/izquierda). Nada vectorial.
- Textos: solo frases reales de cada proyecto (campaña de Fitt, README de Mesa Cero, bajada del logo de Floremané).

Regenerar: `node rend.js` (Playwright) → `out-*.png`, y exportar a 800×1000 WebP en `../v2/img/portadas/`.

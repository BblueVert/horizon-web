# Mockup de celular real

Celular fotografiado (no vectorial), recortado del fondo y con la pantalla transparente para poner cualquier interfaz, gráfica o imagen.

| Archivo | Qué es |
|---|---|
| `celular-marco.png` | El teléfono recortado (589×1202 px), sin fondo y con la pantalla vacía (transparente). |
| `celular-reflejo.png` | Brillo del vidrio, sacado de la foto original. Va encima de la interfaz. |
| `celular.json` | Medidas de la pantalla dentro del marco (x 34, y 33, 522×1131 px). |
| `componer.py` | Pone la interfaz dentro y exporta en 5 ángulos. |

## Uso

```bash
# una vista
python3 componer.py interfaz.png salida.webp --angulo izquierda
# los 5 ángulos (frontal, izquierda, derecha, inclinado, acostado) con fondo de color
python3 componer.py interfaz.png salida/ --todos --fondo "#0b0a0a"
```

- La interfaz se diseña vertical, ideal 1080×2340 (o 390×844 a 3x). Se ajusta en modo "cover" y se alinea arriba.
- Sin `--fondo` sale con transparencia (PNG o WebP). `--sin-sombra` quita la sombra.
- En la web, el giro 3D real con el mouse o el dedo está en el portafolio: `Identidad/portafolio/v2/index.html`, clase `.phone3d` + atributo `data-tilt`.

## Límites

- Los ángulos son perspectiva de la foto frontal: el canto del teléfono no aparece. Para un giro de más de ~25° o una vista lateral hace falta un modelo 3D o una foto del teléfono en ese ángulo.
- Resolución pensada para web. Para impresión grande, conviene una foto original de mayor tamaño.

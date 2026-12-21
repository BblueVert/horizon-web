#!/usr/bin/env python3
"""Pone una interfaz (o cualquier imagen) dentro del celular real y la exporta en distintos ángulos.

Uso:
  python3 componer.py interfaz.png salida.webp
  python3 componer.py interfaz.png salida.webp --angulo izquierda --fondo "#0b0a0a"
  python3 componer.py interfaz.png carpeta/ --todos      (frontal, izquierda, derecha, inclinado, acostado)

La interfaz se ajusta en modo "cover" a la pantalla (522x1131 px en el marco).
Diséñala vertical, ideal 1080x2340 (o 390x844 a 2x/3x). Sin fondo = PNG/WebP con transparencia.
Requiere Pillow y numpy.
"""
import argparse, json, math, os
import numpy as np
from PIL import Image, ImageFilter

AQUI = os.path.dirname(os.path.abspath(__file__))
META = json.load(open(os.path.join(AQUI, "celular.json")))
ESCALA = 2  # se trabaja al doble para que la perspectiva no pierda nitidez

ANGULOS = {
    # nombre: (giro lateral en grados, inclinación hacia atrás en grados)
    "frontal": (0, 0),
    "izquierda": (-24, 0),
    "derecha": (24, 0),
    "inclinado": (-16, 10),
    "acostado": (0, 38),
}


def cover(img, w, h):
    iw, ih = img.size
    s = max(w / iw, h / ih)
    img = img.resize((round(iw * s), round(ih * s)), Image.LANCZOS)
    x, y = (img.width - w) // 2, 0  # se alinea arriba: las interfaces empiezan arriba
    return img.crop((x, y, x + w, y + h))


def frontal(interfaz):
    marco = Image.open(os.path.join(AQUI, "celular-marco.png")).convert("RGBA")
    reflejo = Image.open(os.path.join(AQUI, "celular-reflejo.png")).convert("RGBA")
    p = META["pantalla"]
    lienzo = Image.new("RGBA", marco.size, (0, 0, 0, 0))
    ui = cover(interfaz.convert("RGBA"), p["ancho"] + 4, p["alto"] + 4)
    lienzo.paste(ui, (p["x"] - 2, p["y"] - 2))
    # recorta la interfaz a la silueta del teléfono (esquinas redondeadas incluidas)
    sil = np.asarray(marco)[..., 3].copy()
    sil = np.asarray(Image.fromarray(sil).filter(ImageFilter.MaxFilter(1)))
    hueco = np.zeros_like(sil)
    hueco[p["y"]:p["y"] + p["alto"], p["x"]:p["x"] + p["ancho"]] = 255
    a = np.asarray(lienzo).copy()
    a[..., 3] = np.minimum(a[..., 3], hueco)
    lienzo = Image.fromarray(a, "RGBA")
    lienzo.alpha_composite(marco)
    lienzo.alpha_composite(reflejo)
    return lienzo


def coeficientes(origen, destino):
    m = []
    for (x, y), (u, v) in zip(destino, origen):
        m.append([x, y, 1, 0, 0, 0, -u * x, -u * y])
        m.append([0, 0, 0, x, y, 1, -v * x, -v * y])
    A = np.array(m, dtype=float)
    B = np.array(origen, dtype=float).reshape(8)
    return np.linalg.solve(A, B).tolist()


def girar(img, giro, inclinacion):
    if giro == 0 and inclinacion == 0:
        return img
    img = img.resize((img.width * ESCALA, img.height * ESCALA), Image.LANCZOS)
    w, h = img.size
    d = 2.6 * h  # distancia de cámara: perspectiva suave, como lente normal
    gy, gx = math.radians(giro), math.radians(inclinacion)
    pts = []
    for x, y in [(0, 0), (w, 0), (w, h), (0, h)]:
        X, Y, Z = x - w / 2, y - h / 2, 0.0
        X, Z = X * math.cos(gy), X * math.sin(gy)           # giro lateral
        Y, Z = Y * math.cos(gx), Z + Y * math.sin(gx) * -1   # inclinación hacia atrás
        f = d / (d + Z)
        pts.append((X * f, Y * f))
    xs, ys = [p[0] for p in pts], [p[1] for p in pts]
    pad = 20
    W, H = int(max(xs) - min(xs)) + pad * 2, int(max(ys) - min(ys)) + pad * 2
    dest = [(p[0] - min(xs) + pad, p[1] - min(ys) + pad) for p in pts]
    c = coeficientes([(0, 0), (w, 0), (w, h), (0, h)], dest)
    out = img.transform((W, H), Image.PERSPECTIVE, c, Image.BICUBIC)
    return out.resize((W // ESCALA, H // ESCALA), Image.LANCZOS)


def sombra(img, fondo):
    a = np.asarray(img)[..., 3]
    s = Image.fromarray((a * 0.55).astype("uint8")).filter(ImageFilter.GaussianBlur(28))
    pad = 70
    W, H = img.width + pad * 2, img.height + pad * 2
    base = Image.new("RGBA", (W, H), fondo if fondo else (0, 0, 0, 0))
    negro = Image.new("RGBA", s.size, (0, 0, 0, 255))
    negro.putalpha(s)
    base.alpha_composite(negro, (pad + 10, pad + 28))
    base.alpha_composite(img, (pad, pad))
    return base


def exportar(img, ruta):
    ext = os.path.splitext(ruta)[1].lower()
    if ext in (".jpg", ".jpeg"):
        img.convert("RGB").save(ruta, quality=90)
    elif ext == ".webp":
        img.save(ruta, quality=88, method=6)
    else:
        img.save(ruta, optimize=True)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("interfaz")
    ap.add_argument("salida")
    ap.add_argument("--angulo", default="frontal", choices=list(ANGULOS))
    ap.add_argument("--todos", action="store_true", help="exporta todos los ángulos a la carpeta de salida")
    ap.add_argument("--fondo", default=None, help='color de fondo, ej. "#0b0a0a"; sin esto queda transparente')
    ap.add_argument("--sin-sombra", action="store_true")
    a = ap.parse_args()
    fondo = a.fondo
    if fondo:
        fondo = tuple(int(fondo.lstrip("#")[i:i + 2], 16) for i in (0, 2, 4)) + (255,)
    base = frontal(Image.open(a.interfaz))
    nombres = list(ANGULOS) if a.todos else [a.angulo]
    for n in nombres:
        img = girar(base, *ANGULOS[n])
        if not a.sin_sombra:
            img = sombra(img, fondo)
        elif fondo:
            f = Image.new("RGBA", img.size, fondo)
            f.alpha_composite(img)
            img = f
        if a.todos:
            os.makedirs(a.salida, exist_ok=True)
            ruta = os.path.join(a.salida, f"celular-{n}.webp")
        else:
            ruta = a.salida
        exportar(img, ruta)
        print(ruta, img.size)


if __name__ == "__main__":
    main()

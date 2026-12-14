#!/usr/bin/env python3
"""Render an offline 60-second Cima Meta CLI evidence replay to MP4."""

import argparse
import subprocess
import sys
import textwrap
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

WIDTH, HEIGHT, FPS = 1280, 720, 24
SCENES = [
    ("deploy.txt", "01 · CONTRATOS EN TESTNET", "Despliegue · direcciones públicas"),
    ("invest.txt", "02 · INVERSIÓN", "La cuenta de prueba invierte XLM"),
    ("position-before.txt", "03 · POSICIÓN INICIAL", "Lectura antes de accrue"),
    ("accrue.txt", "04 · ACCRUE SIMULADO", "El admin aporta 5 XLM al vault"),
    ("position-after.txt", "05 · POSICIÓN DESPUÉS", "Comparación · meta de ahorro: 105 XLM"),
]


def font(size, bold=False):
    name = "DejaVuSans-Bold.ttf" if bold else "DejaVuSans.ttf"
    return ImageFont.truetype(f"/usr/share/fonts/truetype/dejavu/{name}", size)


def wrap_evidence(content, width=96):
    lines = []
    for line in content.splitlines():
        lines.extend(textwrap.wrap(line, width=width, replace_whitespace=False,
                                   drop_whitespace=False) or [""])
    return lines or ["(archivo vacío)"]


def render_scene(index, title, subtitle, content):
    image = Image.new("RGB", (WIDTH, HEIGHT), "#071a25")
    draw = ImageDraw.Draw(image)
    draw.rectangle((0, 0, WIDTH, 12), fill="#25d6a2")
    draw.text((64, 42), "CIMA META  /  AHORRAR PARA ALGO CONCRETO", font=font(23, True), fill="#25d6a2")
    draw.text((64, 94), title, font=font(39, True), fill="white")
    draw.text((64, 151), subtitle, font=font(23), fill="#b9d4df")
    draw.rounded_rectangle((52, 202, 1228, 606), radius=18, fill="#102b38", outline="#28505c", width=2)
    draw.text((78, 219), "REPLAY · EVIDENCIA CLI TESTNET · NO ES EJECUCIÓN EN VIVO",
              font=font(16, True), fill="#ffd166")
    lines = wrap_evidence(content)
    available_height = 322
    size = min(20, available_height // max(1, len(lines)))
    if size < 11:
        raise ValueError(f"evidencia demasiado extensa ({len(lines)} líneas tras ajustar); dividir el archivo fuente")
    body_font = font(size)
    y = 253
    for line in lines:
        draw.text((80, y), line, font=body_font, fill="#e6f5f7")
        y += size + 5
    draw.text((64, 631), "XLM · 1 XLM = 10.000.000 stroops   |   accrue simula rendimiento, no genera intereses",
              font=font(17), fill="#b9d4df")
    draw.text((1133, 675), f"{index}/5", font=font(18, True), fill="#25d6a2")
    return image


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input_dir", type=Path, help="directorio con los cinco .txt de evidencia CLI")
    parser.add_argument("output_mp4", type=Path, help="ruta local del MP4 resultante")
    args = parser.parse_args()

    try:
        sources = []
        for filename, title, subtitle in SCENES:
            path = args.input_dir / filename
            if not path.is_file():
                raise ValueError(f"falta archivo de entrada: {path}")
            sources.append((title, subtitle, path.read_text(encoding="utf-8")))
        args.output_mp4.parent.mkdir(parents=True, exist_ok=True)
        command = ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y",
                   "-f", "rawvideo", "-pixel_format", "rgb24", "-video_size", f"{WIDTH}x{HEIGHT}",
                   "-framerate", str(FPS), "-i", "-", "-t", "60", "-an", "-c:v", "libx264",
                   "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(args.output_mp4)]
        process = subprocess.Popen(command, stdin=subprocess.PIPE)
        try:
            for index, (title, subtitle, content) in enumerate(sources, 1):
                frame = render_scene(index, title, subtitle, content)
                data = frame.tobytes()
                for _ in range(FPS * 12):
                    process.stdin.write(data)
            process.stdin.close()
            code = process.wait()
        except Exception:
            process.kill()
            process.wait()
            raise
        if code:
            raise RuntimeError(f"ffmpeg terminó con código {code}")
        print(f"MP4 local: {args.output_mp4} (60 s, 1280x720, sin audio)")
    except (OSError, ValueError, RuntimeError) as error:
        print(f"error: {error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

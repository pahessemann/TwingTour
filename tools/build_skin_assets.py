"""Build skin images from the illustrated base cars.

Each base car (frontend/assets/cars/<model>.webp) is painted in the reference
yellow. The script repaints the yellow body with the main colour of every skin
palette from backend/services/seed_service.py and writes
frontend/assets/skins/<slug>.webp.

Usage: python tools/build_skin_assets.py   (needs Pillow and numpy)
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from backend.services.seed_service import SKINS  # noqa: E402

CARS = ROOT / "frontend" / "assets" / "cars"
OUT = ROOT / "frontend" / "assets" / "skins"
WIDTH = 384


def rgb_to_hsv(rgb):
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    maxc = rgb.max(axis=-1)
    minc = rgb.min(axis=-1)
    delta = maxc - minc
    s = np.where(maxc > 0, delta / np.maximum(maxc, 1e-6), 0)
    safe = np.maximum(delta, 1e-6)
    h = np.where(maxc == r, ((g - b) / safe) % 6, np.where(maxc == g, (b - r) / safe + 2, (r - g) / safe + 4)) / 6
    h = np.where(delta > 0, h, 0)
    return h, s, maxc


def hsv_to_rgb(h, s, v):
    i = np.floor(h * 6).astype(int) % 6
    f = h * 6 - np.floor(h * 6)
    p, q, t = v * (1 - s), v * (1 - f * s), v * (1 - (1 - f) * s)
    choices = [(v, t, p), (q, v, p), (p, v, t), (p, q, v), (t, p, v), (v, p, q)]
    out = np.zeros(h.shape + (3,))
    for index, (cr, cg, cb) in enumerate(choices):
        mask = i == index
        out[..., 0] = np.where(mask, cr, out[..., 0])
        out[..., 1] = np.where(mask, cg, out[..., 1])
        out[..., 2] = np.where(mask, cb, out[..., 2])
    return out


def hex_rgb(value):
    value = value.lstrip("#")
    return np.array([int(value[i:i + 2], 16) / 255 for i in (0, 2, 4)])


def repaint(base, colour, ghost=False):
    data = np.asarray(base).astype(float) / 255
    rgb, alpha = data[..., :3], data[..., 3]
    h, s, v = rgb_to_hsv(rgb)
    hue_deg = h * 360
    body = (hue_deg > 36) & (hue_deg < 64) & (s > 0.32) & (v > 0.3) & (alpha > 0.05)
    v_ref = np.percentile(v[body], 90)
    s_ref = np.percentile(s[body], 60)
    th, ts, tv = (x.item() for x in rgb_to_hsv(hex_rgb(colour)[None, :]))
    rel_v = v / v_ref
    rel_s = np.clip(s / s_ref, 0, 1.3)
    new_v = np.clip(tv * rel_v + (1 - tv) * np.clip(rel_v - 1, 0, 1) * 0.6, 0, 1)
    if tv < 0.35:
        new_v = np.clip(tv * (0.55 + 0.45 * rel_v) + 0.06 * (rel_v > 1.02), 0, 1)
    new = hsv_to_rgb(np.full(h.shape, th), np.clip(ts * rel_s, 0, 1), new_v)
    out = rgb.copy()
    out[body] = new[body]
    alpha_out = alpha * (0.78 if ghost else 1)
    return Image.fromarray((np.dstack([out, alpha_out]) * 255).round().astype(np.uint8), "RGBA")


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    bases = {}
    for skin in SKINS:
        model = skin.get("model", "twingo-1")
        if model not in bases:
            image = Image.open(CARS / f"{model}.webp").convert("RGBA")
            bases[model] = image.resize((WIDTH, round(image.height * WIDTH / image.width)), Image.LANCZOS)
        result = repaint(bases[model], skin["palette"][0], ghost=skin.get("pattern") == "ghost")
        result.save(OUT / f"{skin['slug']}.webp", "WEBP", quality=86, method=6)
    print(f"{len(SKINS)} skins written to {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()

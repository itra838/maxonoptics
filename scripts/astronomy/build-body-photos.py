"""Builds public/sky/*.webp, the Moon and planet photos of the Sky Explorer, from NASA originals.

    pip install numpy pillow
    python scripts/astronomy/build-body-photos.py <folder for the downloads>

Every globe comes out as a square whose edges the disk just touches, north up, transparent outside,
which is what lib/astronomy/body-photos.ts promises to the code that draws them at true size.
"""
import sys
import urllib.request
from pathlib import Path

import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
SRC = Path(sys.argv[1])
OUT = Path(__file__).resolve().parents[2] / "public" / "sky"
SRC.mkdir(parents=True, exist_ok=True)
OUT.mkdir(parents=True, exist_ok=True)


def original(nasa_id):
    f = SRC / f"{nasa_id}.jpg"
    if not f.exists():
        urllib.request.urlretrieve(f"https://images-assets.nasa.gov/image/{nasa_id}/{nasa_id}~orig.jpg", f)
    return Image.open(f).convert("RGB")


def save(img, name):
    img.save(OUT / f"{name}.webp", quality=80 if name.endswith("-hd") else 86, method=6)


def masked(img, size):
    """Square image to `size`, cut to its inscribed circle with a soft one-pixel edge."""
    img = img.convert("RGB").resize((size, size), Image.LANCZOS)
    y, x = np.mgrid[0:size, 0:size] + 0.5 - size / 2
    a = np.clip(size / 2 - np.hypot(x, y) + 0.5, 0, 1)
    return Image.fromarray(np.dstack([np.asarray(img), (a * 255).astype(np.uint8)]), "RGBA")


def globe(name, nasa_id, box, size, turn=0):
    """Cut a full disk out of a photo. `box`: disk edges in the original (left, top, right, bottom)."""
    img = original(nasa_id)
    if turn:
        img = img.rotate(turn, Image.BICUBIC, center=((box[0] + box[2]) / 2, (box[1] + box[3]) / 2))
    save(masked(img.crop(box), size), name)


def sphere(size):
    """Latitude, longitude (radians) and distance from the centre for each pixel of a globe seen square-on."""
    y, x = np.mgrid[0:size, 0:size]
    x = (x + 0.5) / size * 2 - 1
    y = 1 - (y + 0.5) / size * 2
    r = np.minimum(np.hypot(x, y), 0.9999)
    z = np.sqrt(1 - r * r)
    return np.arcsin(np.clip(y, -1, 1)), np.arctan2(x, z), z


def jupiter(size, name="jupiter"):
    """Cassini's cylindrical map (longitude falls to the right, 180 px = 18 degrees) wrapped on a globe."""
    m = np.asarray(original("PIA07782").resize((3600, 1800), Image.LANCZOS)).astype(float)
    lat, lon, z = sphere(size * 2)
    col = (1330 + 250 + np.degrees(lon) * 10).astype(int) % 3600  # Great Red Spot left of centre
    row = np.clip((90 - np.degrees(lat)) * 10, 0, 1799).astype(int)
    out = m[row, col] * (0.35 + 0.65 * z ** 0.55)[..., None]
    save(masked(Image.fromarray(out.clip(0, 255).astype(np.uint8)), size), name)


def saturn(size, name="saturn"):
    """Cassini's own colours along Saturn's central meridian, the strip behind the rings filled in."""
    a = np.asarray(original("PIA11141")).astype(float)
    top, bottom = 356, 1957
    strip = a[top:bottom, 2290:2331].mean(1)
    y = 1 - (np.arange(len(strip)) + 0.5) / len(strip) * 2
    ok = (y < 0.15) | (y > 0.33)  # rings and their shadow
    # The photo's own shading towards the poles is replaced by the shading of a globe.
    flat = strip / (0.35 + 0.65 * np.sqrt(np.clip(1 - y * y, 0.02, 1)) ** 0.55)[:, None]
    ok &= np.abs(y) < 0.94
    order = np.argsort(y[ok])
    lat, _, z = sphere(size * 2)
    v = np.sin(lat)
    out = np.dstack([np.interp(v, y[ok][order], flat[ok][order, c]) for c in range(3)])
    out *= (0.35 + 0.65 * z ** 0.55)[..., None]
    save(masked(Image.fromarray(out.clip(0, 255).astype(np.uint8)), size), name)


def rings(size, name="saturn-rings"):
    """Cassini's sweep across the rings (6.25 km per pixel, A ring edge at x = 11080) turned full circle."""
    a = np.asarray(original("PIA11142")).astype(float)
    mid = a.shape[0] // 2
    line = a[mid - 20 : mid + 20].mean(0)
    n = size * 2
    y, x = np.mgrid[0:n, 0:n] + 0.5 - n / 2
    km = np.hypot(x, y) / (n / 2) * 136775
    col = 11080 - (136775 - km) / 6.25
    rgb = np.dstack([np.interp(col, np.arange(len(line)), line[:, c], left=0, right=0) for c in range(3)])
    peak = rgb.max(2)
    alpha = np.clip(peak / 150, 0, 1) * (km <= 136775)
    rgb = np.where(peak[..., None] > 0, rgb / np.maximum(alpha, 1e-3)[..., None], 0).clip(0, 255)
    img = Image.fromarray(np.dstack([rgb, alpha * 255]).astype(np.uint8), "RGBA")
    save(img.resize((size, size), Image.LANCZOS), name)


# The LRO full Moon photo is turned 17 degrees; found by matching it to the north-up Clementine map (PIA00302).
MOON_TURN = -17

if __name__ == "__main__":
    # Each globe twice: a light one for everywhere, and "-hd", which the framing view swaps in when
    # zoomed in. The hd sizes stay at or under what each original really holds.
    for hd in (False, True):
        s = "-hd" if hd else ""
        globe("moon" + s, "GSFC_20171208_Archive_e000868", (245, 248, 2994, 2997), 2748 if hd else 1024, MOON_TURN)
        globe("mercury" + s, "PIA15160", (97, 97, 2049, 2049), 1600 if hd else 640)
        # Cut a hair inside the limb, where these three fade into their own night side.
        globe("venus" + s, "PIA23791", (97, 82, 975, 1013), 900 if hd else 640)
        globe("mars" + s, "PIA00407", (0, 0, 6787, 6787), 1600 if hd else 640)
        jupiter(1200 if hd else 640, "jupiter" + s)
        saturn(1200 if hd else 640, "saturn" + s)
        globe("uranus" + s, "PIA18182", (175, 176, 1535, 1536), 1200 if hd else 512)
        globe("neptune" + s, "PIA01492", (127, 182, 1951, 2006), 1600 if hd else 640)
        rings(2000 if hd else 1024, "saturn-rings" + s)
    card = original("PIA11141").crop((250, 260, 4350, 2060))
    save(card.resize((1025, 450), Image.LANCZOS), "saturn-card")

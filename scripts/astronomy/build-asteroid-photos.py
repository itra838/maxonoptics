"""Pictures of the asteroids Sky Explorer lists, plus their sizes.

Photos: "42 asteroids imaged by ESO's VLT", ESO/M. Kornmesser/Vernazza et al./MISTRAL algorithm
(ONERA/CNRS), CC BY 4.0, https://www.eso.org/public/images/eso2114a/. Cut out, scaled, in grey.
The rest: 3D shape models from DAMIT (Durech et al. 2010, A&A 513, A46), CC BY 4.0,
https://damit.cuni.cz, which we light from one side and draw ourselves. Diameters: NASA/JPL SBDB.

Writes public/sky/asteroids/<number>.webp and data/astronomy/asteroid-looks.json.
Run: python3 scripts/astronomy/build-asteroid-photos.py <work folder>   (needs numpy, pillow, scipy)
"""

import csv, json, os, subprocess, sys, time
import numpy as np
from PIL import Image
from scipy import ndimage as nd

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "public", "sky", "asteroids")
KM_PER_PX = 100 / 65  # the poster's own scale bar


def fetch(url, name, *extra):
    if not os.path.exists(name) or os.path.getsize(name) < 300:
        subprocess.run(["curl", "-sf", "-m", "120", "-o", name, *extra, url], check=False)
        time.sleep(0.3)
    return os.path.exists(name) and os.path.getsize(name) >= 300


K = 6083 / 1800  # the circles below were read off a copy 1800 px wide
rows = [
    ("Ceres Vesta Pallas Hygiea Interamnia Europa Davida", [(232, 167), (508, 163), (768, 163), (997, 163), (1217, 163), (1429, 160), (1623, 161)]),
    ("Sylvia Eunomia Euphrosyne Juno Bamberga Psyche Thisbe", [(227, 408), (506, 408), (763, 408), (996, 408), (1212, 408), (1424, 408), (1619, 408)]),
    ("Doris Fortuna Themis Amphitrite Egeria Iris Elektra", [(227, 593), (508, 593), (768, 593), (996, 593), (1217, 593), (1423, 593), (1619, 594)]),
    ("Hebe Eugenia Daphne Metis Eleonora Nemesis Kalliope", [(227, 764), (504, 764), (766, 764), (996, 764), (1216, 764), (1423, 764), (1620, 764)]),
    ("Nemausa Parthenope Flora Ino Adeona Melpomene Lamberta", [(227, 928), (506, 928), (764, 928), (1000, 929), (1217, 927), (1427, 929), (1620, 929)]),
    (
        "Julia Kleopatra Athamantis Victoria Lutetia Ausonia Urania",
        [(227, 1078), (508, 1078), (768, 1078), (998, 1078), (1217, 1077), (1425, 1076), (1617, 1078)],
    ),
]


def eso_photos(tif):
    """name -> (picture, km across the square)"""
    A = np.asarray(Image.open(tif).convert("RGB"))
    radius = [60, 40, 34, 30, 26, 22]
    out = {}
    for ri, (names, centres) in enumerate(rows):
        for nm, (x, y) in zip(names.split(), centres):
            r = int({"Ceres": 100, "Kleopatra": 27}.get(nm, radius[ri]) * K)
            cx, cy = int(x * K), int(y * K)
            box = A[cy - r : cy + r, cx - r : cx + r]
            # the background is dark blue, so red alone tells the asteroid from it
            l, k = nd.label(box[..., 0] > 24)
            m = nd.binary_fill_holes(l == np.argmax(nd.sum(l > 0, l, range(1, k + 1))) + 1)
            alpha = nd.gaussian_filter(m.astype(float), 1.2)
            ys, xs = np.where(m)
            y0, y1, x0, x1 = max(0, ys.min() - 4), ys.max() + 5, max(0, xs.min() - 4), xs.max() + 5
            s = max(y1 - y0, x1 - x0)
            gray = np.asarray(Image.fromarray(box).convert("L"))
            cut = Image.merge("LA", (Image.fromarray(gray[y0:y1, x0:x1]), Image.fromarray((alpha[y0:y1, x0:x1] * 255).astype("uint8"))))
            sq = Image.new("LA", (s, s), (0, 0))
            sq.paste(cut, ((s - (x1 - x0)) // 2, (s - (y1 - y0)) // 2))
            z = 384 if nm == "Ceres" else max(160, min(256, s))
            out[nm] = (sq.resize((z, z), Image.LANCZOS), s * KM_PER_PX)
    return out


def load(f):
    v = []
    t = []
    for l in open(f):
        p = l.split()
        if not p:
            continue
        if p[0] == "v":
            v.append([float(x) for x in p[1:4]])
        elif p[0] == "f":
            q = [int(x.split("/")[0]) - 1 for x in p[1:]]
            for i in range(1, len(q) - 1):
                t.append([q[0], q[i], q[i + 1]])
    return np.array(v), np.array(t)


def turn(v):
    """Angle that shows the broad side, a little past it for depth."""
    xy = v[:, :2]
    return max(np.linspace(0, np.pi, 36, False), key=lambda a: np.ptp(xy @ [np.cos(a), np.sin(a)])) + 0.35


def render(f, S=480):
    v, t = load(f)
    c = (v.max(0) + v.min(0)) / 2
    v = v - c
    # seen from above the equator, turned to its broad side: x right, z up
    xy = v[:, :2]
    best = turn(v)
    X = xy @ [np.cos(best), np.sin(best)]
    Y = xy @ [-np.sin(best), np.cos(best)]
    Z = v[:, 2]
    P = np.stack([X, Z, -Y], 1)  # third axis toward the viewer
    span = max(np.ptp(P[:, 0]), np.ptp(P[:, 1]))
    P[:, :2] -= (P[:, :2].max(0) + P[:, :2].min(0)) / 2
    k = (S - 24) / span
    fn = np.cross(P[t[:, 1]] - P[t[:, 0]], P[t[:, 2]] - P[t[:, 0]])
    if np.einsum("ij,ij->", fn, P[t].mean(1)) < 0:
        fn = -fn
    vn = np.zeros_like(P)
    [np.add.at(vn, t[:, i], fn) for i in range(3)]
    vn /= np.linalg.norm(vn, axis=1, keepdims=True) + 1e-12
    L = np.array([-0.55, 0.35, 0.76])
    L /= np.linalg.norm(L)
    zb = np.full((S, S), -1e30)
    N = np.zeros((S, S, 3))
    sx = S / 2 + P[:, 0] * k
    sy = S / 2 - P[:, 1] * k
    for (a, b, c), n in zip(t, fn):
        if n[2] <= 0:
            continue
        xs, ys = sx[[a, b, c]], sy[[a, b, c]]
        x0, x1, y0, y1 = int(xs.min()), int(xs.max()) + 2, int(ys.min()), int(ys.max()) + 2
        gx, gy = np.meshgrid(np.arange(x0, min(x1, S)), np.arange(y0, min(y1, S)))
        d = (ys[1] - ys[2]) * (xs[0] - xs[2]) + (xs[2] - xs[1]) * (ys[0] - ys[2])
        if abs(d) < 1e-9:
            continue
        u = ((ys[1] - ys[2]) * (gx - xs[2]) + (xs[2] - xs[1]) * (gy - ys[2])) / d
        w = ((ys[2] - ys[0]) * (gx - xs[2]) + (xs[0] - xs[2]) * (gy - ys[2])) / d
        q = 1 - u - w
        m = (u >= -1e-6) & (w >= -1e-6) & (q >= -1e-6)
        z = u * P[a, 2] + w * P[b, 2] + q * P[c, 2]
        m &= z > zb[gy, gx]
        if m.any():
            zb[gy[m], gx[m]] = z[m]
            N[gy[m], gx[m]] = u[m, None] * vn[a] + w[m, None] * vn[b] + q[m, None] * vn[c]
    N /= np.linalg.norm(N, axis=2, keepdims=True) + 1e-12
    mask = zb > -1e29
    mu0 = np.clip(N @ L, 0, 1)
    mu = np.clip(N[..., 2], 0.05, 1)
    s = 0.5 * mu0 / (mu0 + mu) * 2 * 0.75 + 0.35 * mu0  # Lommel-Seeliger with a little Lambert
    g = (np.clip(28 + 205 * s, 0, 255) * mask).astype("uint8")
    im = Image.merge("LA", (Image.fromarray(g), Image.fromarray((mask * 255).astype("uint8"))))
    # premultiplied shrink so the edge stays clean
    a = np.asarray(im).astype(float)
    pm = Image.fromarray((a[..., 0] * a[..., 1] / 255).astype("uint8")).resize((160, 160), Image.LANCZOS)
    al = Image.fromarray(a[..., 1].astype("uint8")).resize((160, 160), Image.LANCZOS)
    p, q = np.asarray(pm).astype(float), np.asarray(al).astype(float)
    return Image.merge("LA", (Image.fromarray(np.clip(p * 255 / np.maximum(q, 1), 0, 255).astype("uint8")), al))


def across(f):
    """Width of the drawn square as a multiple of the diameter of a ball of the same volume."""
    v, t = load(f)
    v = v - (v.max(0) + v.min(0)) / 2
    ball = (abs(np.einsum("ij,ij->i", v[t[:, 0]], np.cross(v[t[:, 1]], v[t[:, 2]])).sum()) / np.pi) ** (1 / 3)
    X = v[:, :2] @ [np.cos(turn(v)), np.sin(turn(v))]
    return max(np.ptp(X), np.ptp(v[:, 2])) * 480 / 456 / ball


def main(work):
    os.makedirs(OUT, exist_ok=True)
    os.makedirs(work, exist_ok=True)
    os.chdir(work)
    fetch("https://cdn.eso.org/images/original/eso2114a.tif", "eso.tif")
    fetch(
        "https://ssd-api.jpl.nasa.gov/sbdb_query.api",
        "sbdb.json",
        "-G",
        "--data-urlencode",
        "fields=pdes,name,diameter",
        "-d",
        "sb-kind=a",
        "--data-urlencode",
        'sb-cdata={"AND":["H|LT|9","q|LT|2.6"]}',
    )
    for t in ("asteroids", "asteroid_models"):
        fetch(f"https://damit.cuni.cz/projects/damit/exports/table/{t}", f"{t}.csv")
    table = lambda f: list(csv.DictReader(open(f, encoding="utf-8-sig")))
    ids = {a["number"]: a["id"] for a in table("asteroids.csv")}
    models = {}
    for m in table("asteroid_models.csv"):
        models.setdefault(m["asteroid_id"], []).append(m)
    photos = eso_photos("eso.tif")
    looks = {}
    for num, name, km in json.load(open("sbdb.json"))["data"]:
        km = float(km)
        look = {"km": round(km)}
        pic = None
        if name in photos:
            pic, wide = photos[name]
            look |= {"pic": "photo", "wide": round(wide)}
        else:
            # best first: rated quality, then shapes with hollows, then the newest
            for m in sorted(models.get(ids.get(num), []), key=lambda m: (float(m["quality_flag"] or 0), m["nonconvex"] == "1", int(m["id"])), reverse=True)[:3]:
                f = f"shape-{m['id']}.obj"
                if fetch(f"https://damit.cuni.cz/projects/damit/generated_files/open/AsteroidModel/{m['id']}/shape.obj", f):
                    pic = render(f)
                    look |= {"pic": "model", "wide": round(km * across(f)), "model": int(m["id"])}
                    break
        if pic:
            pic.convert("RGBA").save(os.path.join(OUT, f"{num}.webp"), quality=82, method=6)
        looks[num] = look
    with open(os.path.join(ROOT, "data", "astronomy", "asteroid-looks.json"), "w") as f:
        json.dump(looks, f, separators=(",", ":"))
        f.write("\n")
    print(
        len(looks),
        "asteroids:",
        sum(l.get("pic") == "photo" for l in looks.values()),
        "photos,",
        sum(l.get("pic") == "model" for l in looks.values()),
        "shapes",
    )


main(sys.argv[1])

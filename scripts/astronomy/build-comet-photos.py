"""Real photos of the comets Sky Explorer lists, from the Zwicky Transient Facility's public archive.

IRSA serves the images without usage restrictions (https://irsa.ipac.caltech.edu/data_use_terms.html);
we credit ZTF and IRSA. Positions come from NASA/JPL Horizons. For each comet in COMETS every frame of
the window that shows it is lined up on the comet and the middle value of each pixel is kept, so the
stars, which are in another place each time, drop out.

Writes public/sky/comets/<name>.webp (the comet alone, transparent), <name>-sky.webp (one frame as
taken) and data/astronomy/comet-photos.json. Comets that show only as a dot are left out: a dot tells
nobody anything, and the outline does. To add a comet: pick a week when it was bright and in
the northern sky, add a line, run again, and look at the two pictures.

    pip install numpy pillow scipy astropy
    python3 scripts/astronomy/build-comet-photos.py <folder for the downloads> [part of a name]
"""

import csv, io, json, math, os, re, subprocess, sys, time, urllib.parse
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta

import numpy as np
from astropy.io import fits
from astropy.wcs import WCS
from PIL import Image
from scipy import ndimage as nd

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "public", "sky", "comets")
DATA = os.path.join(ROOT, "data", "astronomy", "comet-photos.json")
IRSA = "https://irsa.ipac.caltech.edu/ibe"
N = 384

# name as JPL lists it, first night, nights, width in arcminutes
COMETS = [
    ("C/2024 T5 (ATLAS)", "2026-09-25", 9, 12),
    ("161P/Hartley-IRAS", "2026-09-22", 9, 10),
    ("C/2023 R1 (PANSTARRS)", "2026-05-31", 9, 12),
    ("240P/NEAT", "2025-12-13", 7, 14),
    ("220P/McNaught", "2026-06-11", 9, 14),
    ("235P/LINEAR", "2026-02-04", 8, 10),
    ("24P/Schaumasse", "2026-01-16", 9, 14),
    ("C/2025 T1 (ATLAS)", "2025-11-30", 7, 14),
    ("C/2025 Q3 (ATLAS)", "2025-12-18", 9, 5),
    ("210P/Christensen", "2025-12-08", 2, 12),
]


def curl(url, name, query=None):
    """Download once, three tries."""
    for _ in range(3):
        if os.path.exists(name) and os.path.getsize(name) > 40:
            return name
        full = url + ("?" + urllib.parse.urlencode(query, quote_via=urllib.parse.quote) if query else "")
        subprocess.run(["curl", "-sf", "-m", "120", "-o", name, full], check=False)
    return name if os.path.exists(name) and os.path.getsize(name) > 40 else None


def positions(name, slug, start, nights):
    """Hourly: Julian date, RA, Dec, distance from Earth."""
    des = re.match(r"\d+P|[CP]/\d{4} \w+(-\w)?", name).group(0)
    f = curl(
        "https://ssd.jpl.nasa.gov/api/horizons.api",
        f"{slug}-{start}.eph",
        dict(
            format="text",
            COMMAND=f"'DES={des};CAP;NOFRAG'",
            EPHEM_TYPE="OBSERVER",
            CENTER="'I41@399'",
            START_TIME=f"'{start}'",
            STOP_TIME=f"'{start + timedelta(nights)}'",
            STEP_SIZE="'1h'",
            QUANTITIES="'1,20'",
            CSV_FORMAT="YES",
            ANG_FORMAT="DEG",
            CAL_FORMAT="JD",
        ),
    )
    rows = open(f).read().split("$$SOE")[1].split("$$EOE")[0].strip().split("\n")
    return np.array([[float(p[i]) for i in (0, 3, 4, 5)] for p in (r.split(",") for r in rows)])


def frames(slug, eph, start, nights, size):
    """Every public frame with the comet well inside it."""
    mid = eph[len(eph) // 2]
    dra = (eph[:, 1] - mid[1] + 540) % 360 - 180
    w, h = 2 * np.abs(dra * math.cos(math.radians(mid[2]))).max() + 0.1, 2 * np.abs(eph[:, 2] - mid[2]).max() + 0.1
    f = curl(
        f"{IRSA}/search/ztf/products/sci",
        f"{slug}-{start}-{nights}.csv",
        dict(
            POS=f"{mid[1]},{mid[2]}",
            SIZE=f"{w:.3f},{h:.3f}",
            WHERE=f"obsjd>{eph[0, 0]} AND obsjd<{eph[-1, 0]}",
            ct="csv",
            COLUMNS="obsjd,filefracday,field,ccdid,qid,filtercode,maglimit,ra1,dec1,ra2,dec2,ra3,dec3,ra4,dec4",
        ),
    )
    if not f:
        return []
    found = []
    for r in csv.DictReader(io.StringIO(open(f).read())):
        jd = float(r["obsjd"])
        ra, dec = mid[1] + np.interp(jd, eph[:, 0], dra), np.interp(jd, eph[:, 0], eph[:, 2])
        c = [(((float(r[f"ra{i}"]) - ra + 540) % 360 - 180) * math.cos(math.radians(dec)), float(r[f"dec{i}"]) - dec) for i in (1, 2, 3, 4)]
        side = [(c[i][0] * c[(i + 1) % 4][1] - c[(i + 1) % 4][0] * c[i][1]) / math.dist(c[i], c[(i + 1) % 4]) for i in range(4)]
        if (min(side) > 0 or max(side) < 0) and min(map(abs, side)) > size / 130 and float(r["maglimit"]) > 18.8:
            found.append(dict(r, jd=jd, ra=ra % 360, dec=dec))
    return sorted(found, key=lambda r: -float(r["maglimit"]))[:16]


def picture(slug, r, size):
    """The frame resampled with north up and the comet in the middle; sky level off, common brightness scale."""
    d = r["filefracday"]
    path = f"{d[:4]}/{d[4:8]}/{d[8:]}/ztf_{d}_{int(r['field']):06d}_{r['filtercode']}_c{int(r['ccdid']):02d}_o_q{r['qid']}_sciimg.fits"
    f = curl(f"{IRSA}/data/ztf/products/sci/{path}?center={r['ra']:.6f},{r['dec']:.6f}&size={size * 75:.0f}arcsec&gzip=false", f"{slug}-{d}-{r['filtercode']}-{size}.fits")
    if not f:
        return None
    h = fits.open(f)[0]
    j, i = np.mgrid[0:N, 0:N]
    step = size / 60 / N
    ra = r["ra"] - (i - N / 2 + 0.5) * step / math.cos(math.radians(r["dec"]))
    dec = r["dec"] - (j - N / 2 + 0.5) * step
    x, y = WCS(h.header).all_world2pix(ra.ravel(), dec.ravel(), 0)
    a = nd.map_coordinates(np.nan_to_num(h.data.astype(float)), [y, x], order=1, cval=np.nan).reshape(N, N)
    return (a - np.nanmedian(a[R > N * 0.42])) * 10 ** (-0.4 * (h.header.get("MAGZP", 26) - 26))


yy, xx = np.mgrid[0:N, 0:N] - N / 2 + 0.5
R = np.hypot(xx, yy)


def noise(a):
    v = a[(R > N * 0.4) & np.isfinite(a)]
    return 1.48 * np.median(np.abs(v - np.median(v)))


def alone(S):
    """Brightness 0..1 of the comet with everything unconnected to it removed."""
    sg = noise(S)
    fine, mid, wide = (nd.gaussian_filter(S, s) for s in (0.8, 1.8, 5))
    n2, n5 = noise(mid), noise(wide)
    # sharp where it is bright, smoother where it fades into the noise
    w = nd.gaussian_filter(np.clip((mid / n2 - 6) / 25, 0, 1), 1.5)
    A = fine * w + (mid * 0.5 + nd.gaussian_filter(S, 3) * 0.5) * (1 - w)
    lab, _ = nd.label(wide > 6 * n5)
    k = lab[N // 2, N // 2]
    if not k:
        return None, sg
    keep = nd.gaussian_filter(nd.binary_dilation(nd.binary_opening(nd.binary_fill_holes(lab == k), iterations=3) | (R < 8), iterations=5).astype(float), 5 + 0.05 * math.sqrt((lab == k).sum()))
    top = np.percentile(A[R < 5], 90)
    a = np.arcsinh(np.clip(A - 2 * n2, 0, None) / sg * 1.5) / np.arcsinh(top / sg * 1.5)
    return np.clip(a, 0, 1) ** 1.35 * np.clip(keep, 0, 1) ** 1.5 * np.clip((N * 0.5 - R) / (N * 0.09), 0, 1), sg


def tail_pa(a):
    """Direction of the light beyond the head, or None when it is spread evenly."""
    m = (a > 0.03) & (R > N * 0.1) & (R < N * 0.42)
    if m.sum() < 60:
        return None
    w = a[m]
    e, n = (-xx[m] / R[m] * w).sum() / w.sum(), (-yy[m] / R[m] * w).sum() / w.sum()
    return round(math.degrees(math.atan2(e, n)) % 360) if math.hypot(e, n) > 0.45 else None


def main(work, only=""):
    os.makedirs(OUT, exist_ok=True)
    os.makedirs(work, exist_ok=True)
    os.chdir(work)
    looks = json.load(open(DATA)) if os.path.exists(DATA) else {}
    looks = {k: v for k, v in looks.items() if k in [c[0] for c in COMETS]}
    for name, start, nights, size in COMETS:
        if only not in name:
            continue
        start = date.fromisoformat(start)
        slug = re.sub(r"[^a-z0-9]+", "-", re.sub(r" \(.*$", "", name).lower())
        eph = positions(name, slug, start, nights)
        shots = frames(slug, eph, start, nights, size)
        with ThreadPoolExecutor(5) as pool:
            got = list(zip(shots, pool.map(lambda r: picture(slug, r, size), shots)))
        got = [(r, a) for r, a in got if a is not None and np.isfinite(a).mean() > 0.97]
        if not got:
            print(name, "no frames")
            continue
        S = np.stack([np.nan_to_num(a) for _, a in got])
        # a little under the middle value: stars that overlap in a few frames go too
        S = np.percentile(S, 35, 0) if len(got) > 5 else np.median(S, 0) if len(got) > 2 else S.min(0)
        edge = (R > N * 0.42) & (S < np.percentile(S, 80))
        plane = np.linalg.lstsq(np.c_[xx[edge], yy[edge], np.ones(edge.sum())], S[edge], rcond=None)[0]
        S = S - (plane[0] * xx + plane[1] * yy + plane[2])
        a, sg = alone(S)
        if a is None:
            print(name, len(got), "frames, comet not visible")
            continue
        rgba = np.dstack([np.full((N, N), c, "uint8") for c in (228, 240, 238)] + [(a * 255).astype("uint8")])
        Image.fromarray(rgba, "RGBA").save(f"{OUT}/{slug}.webp", quality=80, alpha_quality=85, method=6)
        r, one = next(((r, a) for r, a in got if r["filtercode"] == "zr"), got[0])
        sky = np.arcsinh(np.nan_to_num(nd.gaussian_filter(one, 0.6)) / noise(one) / 1.5) / np.arcsinh(45)
        Image.fromarray((np.clip(sky + 0.06, 0, 1) * 255).astype("uint8")).save(f"{OUT}/{slug}-sky.webp", quality=72, method=6)
        day = date(1970, 1, 1) + timedelta(int(r["jd"] - 2440587.5))
        looks[name] = dict(date=day.isoformat(), wide=round(size / 60, 4), earth=round(float(np.interp(r["jd"], eph[:, 0], eph[:, 3])), 3), tailPa=tail_pa(a))
        print(name, len(got), "frames", looks[name], flush=True)
        json.dump(looks, open(DATA, "w"), indent=1)


main(*sys.argv[1:])

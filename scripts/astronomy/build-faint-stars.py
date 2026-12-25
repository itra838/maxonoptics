"""Builds public/stars/*.bin: every star from magnitude 6.5 to 11, for the framing view's star chart.

    pip download --no-deps starplot==0.15.8 && unzip it    (MIT; ships the "Big Sky" mag 11 list,
    pip install pandas pyarrow                              compiled from Hipparcos, Tycho-1, Tycho-2)
    python scripts/astronomy/build-faint-stars.py <folder>/starplot/data/library/bigsky.0.4.0.stars.mag11.parquet

One file per patch of sky (10 degrees of declination, about as wide), brightest first, 6 bytes a star:
RA and Dec as 16-bit fractions of the patch, magnitude as (mag - 6) * 40, colour as (B-V + 0.5) * 80.
The patch layout must match lib/sky-planner/faint-stars.ts.
"""
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "public" / "stars"
OUT.mkdir(parents=True, exist_ok=True)

d = pd.read_parquet(sys.argv[1])
d = d[d.magnitude > 6].sort_values("magnitude")
ra, dec, mag = (d[c].to_numpy() for c in ("ra_degrees", "dec_degrees", "magnitude"))
bv = d.bv.fillna(0.6).to_numpy()  # no colour measured: draw it a neutral white


def unit(a, b):
    a, b = np.radians(a), np.radians(b)
    return np.c_[np.cos(b) * np.cos(a), np.cos(b) * np.sin(a), np.sin(b)]


# Leave out the stars the main chart already has (within 30 arcseconds).
have = np.array([s[:2] for s in json.loads((ROOT / "data/astronomy/stars.json").read_text())["stars"]])
have = unit(have[:, 0] * 15, have[:, 1])
bright = np.flatnonzero(mag < 7.2)
near = np.concatenate([(unit(ra[i], dec[i]) @ have.T).max(1) for i in np.array_split(bright, 40)])
keep = np.ones(len(ra), bool)
keep[bright[near > np.cos(np.radians(30 / 3600))]] = False
ra, dec, mag, bv = ra[keep], dec[keep], mag[keep], bv[keep]

band = np.clip(((dec + 90) // 10).astype(int), 0, 17)
total = 0
for b in range(18):
    n = max(1, round(36 * np.cos(np.radians(b * 10 - 85))))
    col = np.clip((ra / 360 * n).astype(int), 0, n - 1)
    for c in range(n):
        i = np.flatnonzero((band == b) & (col == c))
        rec = np.zeros(len(i), dtype=[("ra", "<u2"), ("dec", "<u2"), ("mag", "u1"), ("bv", "u1")])
        rec["ra"] = np.clip((ra[i] / 360 * n - c) * 65536, 0, 65535)
        rec["dec"] = np.clip(((dec[i] + 90) / 10 - b) * 65536, 0, 65535)
        rec["mag"] = np.clip(np.round((mag[i] - 6) * 40), 0, 255)
        rec["bv"] = np.clip(np.round((bv[i] + 0.5) * 80), 0, 255)
        (OUT / f"{b}-{c}.bin").write_bytes(rec.tobytes())
        total += len(i)
print(total, "stars")

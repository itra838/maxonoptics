"""Cuts the world sky-glow map into small files for Sky Explorer: public/data/glow/<row>-<col>.bin.

Source: Hotham 2026, "Open world map of artificial sky brightness", https://doi.org/10.5281/zenodo.23757708
(CC BY 4.0), file world_sky.png: 5 arcminute cells, 75 N to 60 S, zenith glow in the red channel.
Every file covers 15 x 15 degrees as 182 x 182 bytes (one cell of margin on each side, so values can be
interpolated across the seams), zlib-compressed. lib/sky-planner/sky-glow.ts reads them.

    python3 scripts/astronomy/build-sky-glow.py <world_sky.png>
"""
import sys
import zlib
from pathlib import Path

import numpy as np
from PIL import Image

grid = np.array(Image.open(sys.argv[1]))[..., 0]
assert grid.shape == (1620, 4320), grid.shape
padded = np.pad(np.pad(grid, ((0, 0), (1, 1)), mode="wrap"), ((1, 1), (0, 0)), mode="edge")
out = Path("public/data/glow")
out.mkdir(parents=True, exist_ok=True)
total = 0
for row in range(9):
    for col in range(24):
        tile = padded[row * 180 : row * 180 + 182, col * 180 : col * 180 + 182]
        data = zlib.compress(tile.tobytes(), 9)
        (out / f"{row}-{col}.bin").write_bytes(data)
        total += len(data)
print(f"216 files, {total / 1024:.0f} KB")

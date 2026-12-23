# OpenNGC

`public/data/openngc.json` and the `pa` (position angle) values in `dso-catalog.json` are derived
from **OpenNGC** by Mattia Verga, https://github.com/mattiaverga/OpenNGC, licensed under the
Creative Commons Attribution-ShareAlike 4.0 International licence (CC BY-SA 4.0),
https://creativecommons.org/licenses/by-sa/4.0/.

Changes: duplicate entries, non-existent objects and single stars were removed, and the fields were
reduced to name, type, position, magnitude, size, position angle, constellation, surface brightness,
common names and cross identifications (scripts/astronomy/build-openngc.mjs).

These derived data files are shared under the same licence, CC BY-SA 4.0.

"""Crop the five supplied 4x3 portrait grids into individual JPGs: public/portraits/<profile-id>.jpg.

Grid borders are detected from the near-white separator bands (not hard-coded), each tile is cropped inside the separators with a small
inset so no border survives, and tiles are saved at NATIVE resolution (no upscaling), optimised JPEG.
Tile -> profile assignment (see PROFILE_ASSIGNMENT below): by apparent seniority for professionals and by first-name gender convention only;
NOTHING about nationality, ethnicity or language is inferred from a face. Swap any two rows in the CSV output to change a pairing.
Usage: python tools/process_portraits.py GRID1 GRID2 GRID3 GRID4 GRID5 MANIFEST.csv OUT_DIR ASSIGNMENT_CSV   (grids in the order the user supplied them)
"""
import csv, sys, numpy as np
from pathlib import Path
from PIL import Image

grids, manifest, out_dir, assign_csv = sys.argv[1:6], sys.argv[6], Path(sys.argv[7]), sys.argv[8]
F = {1: [1, 3, 6, 8, 10, 12], 2: [1, 3, 6, 8, 9, 11], 3: [1, 3, 6, 8, 10, 11], 4: [1, 3, 6, 8, 9, 11], 5: [1, 3, 6, 8, 9, 11]}  # tiles showing feminine presentation (visual review)
tiles_f = [(g, t) for g in range(1, 6) for t in range(1, 13) if t in F[g]]
tiles_m = [(g, t) for g in range(1, 6) for t in range(1, 13) if t not in F[g]]
# professionals: manually reviewed by apparent seniority (most senior face -> most years of experience)
PRO_FIXED = {  # id: (grid, tile)
    "p-james-mitchell": (2, 7), "p-marcus-reed": (4, 12), "p-tom": (3, 4), "p-gabriel-santos": (1, 5), "p-andres": (4, 4),
    "p-david": (5, 4), "p-javier": (5, 10), "p-daniel-park": (2, 4), "p-rahul": (3, 9), "p-wei": (2, 10),
    "p-lucia": (3, 11), "p-elena-rossi": (4, 6), "p-olivia-bennett": (2, 3), "p-carolina": (3, 8),
    "p-aisha-robinson": (5, 9), "p-sarah": (3, 6), "p-nadia-hassan": (5, 8), "p-mariana": (2, 6), "p-priya": (1, 3), "p-emily": (4, 9),
}
# students whose first names are unisex/ambiguous are given masculine-presenting tiles so the pools balance (30/30); documented limitation
STUDENT_M = ["s-mateo", "s-arjun", "s-daniel-rivera", "s-lucas-moreau", "s-ethan-brooks", "s-diego-vargas", "s-rafael-costa", "s-alejandro-ruiz", "s-zain-ahmed",
             "s-oliver-wilson", "s-minjun-choi", "s-samuel-mensah", "s-nicolas-silva", "s-benjamin-clark", "s-adrian-fischer", "s-noah-williams",
             "s-yuki-tanaka", "s-alex-morgan", "s-linh-nguyen", "s-nicha-srisuk"]

def bands(vals, n):
    wh = np.where(vals)[0]; g = []; s = None
    for x in wh:
        if s is None or x != prev + 1:
            if s is not None: g.append((s, prev))
            s = x
        prev = x
    if s is not None: g.append((s, prev))
    return g

def tile_boxes(path):
    im = Image.open(path).convert("RGB"); a = np.asarray(im).astype(float)
    def axis(ax):
        m = a.mean(axis=ax).mean(axis=1); sd = a.std(axis=ax).mean(axis=1)
        b = bands((m > 238) & (sd < 12), len(m))
        assert len(b) == (5 if ax == 0 else 4), f"{path}: expected separators, got {b}"
        return [(b[i][1] + 1 + 3, b[i + 1][0] - 3) for i in range(len(b) - 1)]  # inset 3px inside the separators
    cols, rows = axis(0), axis(1)
    return im, [(c0, r0, c1, r1) for (r0, r1) in rows for (c0, c1) in cols]

rows_m = list(csv.DictReader(open(manifest)))
ids = [r["id"] for r in rows_m]
students = [r["id"] for r in rows_m if r["role"] == "student"]
student_f = [i for i in students if i not in STUDENT_M]
used = set(PRO_FIXED.values())
pool_f = [t for t in tiles_f if t not in used]; pool_m = [t for t in tiles_m if t not in used]
assert len(pool_f) == len(student_f) == 20 and len(pool_m) == len(STUDENT_M) == 20, (len(pool_f), len(student_f), len(pool_m), len(STUDENT_M))
assign = dict(PRO_FIXED)
assign.update(zip(student_f, pool_f)); assign.update(zip(STUDENT_M, pool_m))
assert set(assign) == set(ids) and len(set(assign.values())) == 60
out_dir.mkdir(parents=True, exist_ok=True)
loaded = {}
res = []
for pid in ids:
    g, t = assign[pid]
    if g not in loaded: loaded[g] = tile_boxes(grids[g - 1])
    im, boxes = loaded[g]
    crop = im.crop(boxes[t - 1])
    fn = next(r["filename"] for r in rows_m if r["id"] == pid)
    crop.save(out_dir / fn, "JPEG", quality=88, optimize=True, progressive=True)
    res.append((pid, fn, g, t, crop.size))
with open(assign_csv, "w", newline="") as f:
    w = csv.writer(f); w.writerow(["id", "filename", "source_grid", "tile_row_major", "width", "height"])
    for pid, fn, g, t, sz in res: w.writerow([pid, fn, g, t, sz[0], sz[1]])
print(len(res), "portraits;", "sizes", sorted({r[4] for r in res})[:5])

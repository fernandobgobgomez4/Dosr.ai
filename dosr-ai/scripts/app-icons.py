"""DOSR-AI accent icons: one flat PNG per accent, drawn from the shipped
icon's own geometry (assets/images/icon.png, 1024 canvas, centre 512,512).

Fernando picked the look on 2026-10-13 (review page
https://claude.ai/artifact/SByBcamcFdqiwcmGhdUja4): every blade and the dot
in the accent, on the shipped dark tile. The emerald one is that look in the
store icon's own green.

Per accent, three files in assets/images/app-icons/:
  <name>-ios.png         1024 px, opaque square; iOS rounds it. Registered in
                         app.json for expo-alternate-app-icons (native build).
  <name>-android-fg.png  1024 px adaptive-icon foreground, transparent, the
                         mark inside the 66% safe circle at the shipped scale.
  <name>-swatch.png      512 px, corners already rounded (iOS 22.37%),
                         transparent outside: the icon as a tile.
  <name>-mark.png        512 px, the mark alone (no tile, hub cut out), filling
                         the box. What the accent options float: one flat
                         picture, so it stays crisp at 34 pt.

Run from dosr-ai/:  pip install pillow && python scripts/app-icons.py
A new accent is one line in ACCENTS below, then re-run. Drawn at 4x and
downsampled so the edges are smooth.
"""
import math
import os
import sys
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "assets", "images", "app-icons")
SS = 4  # supersample

# One blade; the other five are this one turned 60°. Same numbers as
# components/ProUnlock.tsx BLADE and components/ShutterToast.tsx.
BLADE = [(-293, -169), (-11, -245), (40, -107)]
DISC_R, DOT_R = 85, 26

TILE = dict(bg="#070709", disc="#0b0f0c")  # the shipped icon's own colours

# The theme's `hi` shade for each accent (lib/theme.ts ACCENTS): the base
# shade sinks into the dark tile at swatch size. Emerald is the shipped green.
ACCENTS = {
    "emerald": "#5be49b",
    "violet": "#c4b5fd",
    "cyan": "#67e8f9",
    "amber": "#fbbf24",
    "crimson": "#dc2626",
    "platinum": "#fafafa",  # E20
    "steel": "#cbd5e1",  # E20
}


def theme_hi(key):
    """An accent's `hi` shade read straight from lib/theme.ts, so the icon can't drift from the app."""
    import re
    src = open(os.path.join(HERE, "..", "lib", "theme.ts"), encoding="utf-8").read()
    m = re.search(r"\b%s:\s*\{[^}]*?hi:\s*'(#[0-9a-fA-F]{6})'" % key, src)
    if not m:
        raise SystemExit(f"no hi shade for {key} in lib/theme.ts")
    return m.group(1)


# E24 + E27 accents: read from the theme, not copied here.
for _k in ("ink", "bone", "rosegold", "orchid", "petrol", "mulberry", "lime", "azure", "coral", "raspberry", "peach", "yellow", "purple"):
    ACCENTS[_k] = theme_hi(_k)


def rot(p, deg):
    a = math.radians(deg)
    x, y = p
    return (x * math.cos(a) - y * math.sin(a), x * math.sin(a) + y * math.cos(a))


def draw_mark(d, cx, cy, s, color):
    for k in range(6):
        pts = [(cx + s * rot(p, 60 * k)[0], cy + s * rot(p, 60 * k)[1]) for p in BLADE]
        d.polygon(pts, fill=color)
    d.ellipse([cx - DISC_R * s, cy - DISC_R * s, cx + DISC_R * s, cy + DISC_R * s], fill=TILE["disc"])
    d.ellipse([cx - DOT_R * s, cy - DOT_R * s, cx + DOT_R * s, cy + DOT_R * s], fill=color)


def render(name, color):
    N = 1024 * SS
    # iOS: opaque square
    im = Image.new("RGB", (N, N), TILE["bg"])
    draw_mark(ImageDraw.Draw(im), N / 2, N / 2, SS, color)
    im.resize((1024, 1024), Image.LANCZOS).save(f"{OUT}/{name}-ios.png", optimize=True)
    # Android adaptive foreground: 0.80 is the shipped foreground's scale, inside the safe circle
    fg = Image.new("RGBA", (N, N), (0, 0, 0, 0))
    draw_mark(ImageDraw.Draw(fg), N / 2, N / 2, SS * 0.80, color)
    fg.resize((1024, 1024), Image.LANCZOS).save(f"{OUT}/{name}-android-fg.png", optimize=True)
    # In-app swatch: the tile already rounded, 512 px
    S = 512 * SS
    sw = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(sw)
    d.rounded_rectangle([0, 0, S - 1, S - 1], radius=S * 0.2237, fill=TILE["bg"])
    draw_mark(d, S / 2, S / 2, SS / 2, color)
    sw.resize((512, 512), Image.LANCZOS).save(f"{OUT}/{name}-swatch.png", optimize=True)
    # Floating mark: no tile, hub cut out, so it hovers on whatever is behind it (Fernando 10-13)
    mk = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(mk)
    cx = cy = S / 2
    sc = SS / 2 * 1.42  # fills the 512 box: the mark's reach is 338 units
    for k in range(6):
        pts = [(cx + sc * rot(p, 60 * k)[0], cy + sc * rot(p, 60 * k)[1]) for p in BLADE]
        d.polygon(pts, fill=color)
    d.ellipse([cx - DISC_R * sc, cy - DISC_R * sc, cx + DISC_R * sc, cy + DISC_R * sc], fill=(0, 0, 0, 0))
    d.ellipse([cx - DOT_R * sc, cy - DOT_R * sc, cx + DOT_R * sc, cy + DOT_R * sc], fill=color)
    mk.resize((512, 512), Image.LANCZOS).save(f"{OUT}/{name}-mark.png", optimize=True)


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    only = set(sys.argv[1:])  # names to draw; none = all
    picked = {k: v for k, v in ACCENTS.items() if not only or k in only}
    for name, color in picked.items():
        render(name, color)
    print(f"wrote {len(picked)} accents x 3 files to {os.path.normpath(OUT)}")

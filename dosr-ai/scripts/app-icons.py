"""DOSR-AI accent icons: one flat PNG per accent, drawn from the shipped
icon's own geometry (assets/images/icon.png, 1024 canvas, centre 512,512).

Fernando picked the look on 2026-10-13 (review page
https://claude.ai/artifact/SByBcamcFdqiwcmGhdUja4): every blade and the dot
in the accent, on the shipped dark tile. The emerald one is that look in the
store icon's own green.

Per accent, four files in assets/images/app-icons/ (plus the default store icon, render_store):
  <name>-ios.png         1024 px, opaque square; iOS rounds it. Registered in
                         app.json for expo-alternate-app-icons (native build).
  <name>-android-fg.png  1024 px adaptive-icon foreground, transparent, the
                         mark at ANDROID_FG_SCALE, inside the 66 dp safe circle.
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
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "assets", "images", "app-icons")
SS = 4  # supersample

# One blade; the other five are this one turned 60°. Same numbers as
# components/ProUnlock.tsx BLADE and components/ShutterToast.tsx.
BLADE = [(-293, -169), (-11, -245), (40, -107)]
DISC_R, DOT_R = 85, 26

TILE = dict(bg="#070709", disc="#0b0f0c")  # the shipped icon's own colours

# Mark size (C121, 12-17: option A "Bigger", lab https://claude.ai/artifact/VPvRyQCvjBRmurq7TnoaaM).
# iOS: the mark 24% larger, reaching 419 of the 512 half-tile, clear of iOS's rounded corners.
IOS_SCALE = 1.24
# Android adaptive foreground: the 108 dp canvas only promises the 66 dp circle (radius 313 px of
# 1024) survives every launcher mask. The mark reaches 338 units, so 0.925 is as big as it can go
# (0.80 before: +16%). The store foreground was a touch past it (0.947); it moves to 0.925 too.
ANDROID_FG_SCALE = 0.925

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
for _k in ("ink", "bone", "rosegold", "orchid", "petrol", "mulberry", "lime", "azure", "coral"):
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
    draw_mark(ImageDraw.Draw(im), N / 2, N / 2, SS * IOS_SCALE, color)
    im.resize((1024, 1024), Image.LANCZOS).save(f"{OUT}/{name}-ios.png", optimize=True)
    # Android adaptive foreground, inside the 66 dp safe circle (ANDROID_FG_SCALE)
    fg = Image.new("RGBA", (N, N), (0, 0, 0, 0))
    draw_mark(ImageDraw.Draw(fg), N / 2, N / 2, SS * ANDROID_FG_SCALE, color)
    fg.resize((1024, 1024), Image.LANCZOS).save(f"{OUT}/{name}-android-fg.png", optimize=True)
    # In-app swatch: the tile already rounded, 512 px
    S = 512 * SS
    sw = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(sw)
    d.rounded_rectangle([0, 0, S - 1, S - 1], radius=S * 0.2237, fill=TILE["bg"])
    draw_mark(d, S / 2, S / 2, SS / 2 * IOS_SCALE, color)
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


STORE_GREEN, STORE_WHITE = "#5be49b", "#e8f0ea"
MONO = (255, 255, 255, 255)  # Android themed icons read only the alpha; the system tints it
IMAGES = os.path.join(HERE, "..", "assets", "images")


def render_store():
    """The default store icon (icon.png, icon-ios.png): one green blade, five white, green dot, on the
    dark tile, at IOS_SCALE. The Android themed-icon monochrome grows by the same 24% (0.63 -> 0.78 of
    the iOS size, inside the safe circle). android-icon-foreground.png comes back just inside the safe
    circle (ANDROID_FG_SCALE; its blade tips poked past it before). The splash is left alone."""
    N = 1024 * SS
    im = Image.new("RGB", (N, N), TILE["bg"])
    d = ImageDraw.Draw(im)
    s, c = SS * IOS_SCALE, N / 2
    for k in range(6):
        d.polygon([(c + s * rot(p, 60 * k)[0], c + s * rot(p, 60 * k)[1]) for p in BLADE], fill=STORE_GREEN if k == 0 else STORE_WHITE)
    d.ellipse([c - DISC_R * s, c - DISC_R * s, c + DISC_R * s, c + DISC_R * s], fill=TILE["disc"])
    d.ellipse([c - DOT_R * s, c - DOT_R * s, c + DOT_R * s, c + DOT_R * s], fill=STORE_GREEN)
    out = im.resize((1024, 1024), Image.LANCZOS)
    out.save(f"{IMAGES}/icon.png", optimize=True)
    out.save(f"{IMAGES}/icon-ios.png", optimize=True)
    fg = Image.new("RGBA", (N, N), (0, 0, 0, 0))
    d = ImageDraw.Draw(fg)
    s = SS * ANDROID_FG_SCALE
    for k in range(6):
        d.polygon([(c + s * rot(p, 60 * k)[0], c + s * rot(p, 60 * k)[1]) for p in BLADE], fill=STORE_GREEN if k == 0 else STORE_WHITE)
    d.ellipse([c - DISC_R * s, c - DISC_R * s, c + DISC_R * s, c + DISC_R * s], fill=(0, 0, 0, 0))  # the background's own dark shows through
    d.ellipse([c - DOT_R * s, c - DOT_R * s, c + DOT_R * s, c + DOT_R * s], fill=STORE_GREEN)
    fg.resize((1024, 1024), Image.LANCZOS).save(f"{IMAGES}/android-icon-foreground.png", optimize=True)
    mono = Image.new("RGBA", (N, N), (0, 0, 0, 0))
    d = ImageDraw.Draw(mono)
    s = SS * 0.78
    for k in range(6):
        d.polygon([(c + s * rot(p, 60 * k)[0], c + s * rot(p, 60 * k)[1]) for p in BLADE], fill=MONO)
    # Blades only, like the shipped monochrome: the hub stays clear.
    d.ellipse([c - DISC_R * s, c - DISC_R * s, c + DISC_R * s, c + DISC_R * s], fill=(0, 0, 0, 0))
    mono.resize((1024, 1024), Image.LANCZOS).save(f"{IMAGES}/android-icon-monochrome.png", optimize=True)


if __name__ == "__main__":
    render_store()
    os.makedirs(OUT, exist_ok=True)
    for name, color in ACCENTS.items():
        render(name, color)
    print(f"wrote the store icon + {len(ACCENTS)} accents x 4 files to {os.path.normpath(OUT)}")

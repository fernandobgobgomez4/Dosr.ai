# L5 · Accents round 2 (2026-12-15)
Artifact: https://claude.ai/artifact/G381G3haALbHCUjypkpMZz
Base: E20 wip c917d8b (only E20 has the fixed-Hand rule). Patch code/lab.patch: 7 candidates in ACCENTS + PICKABLE_ACCENTS + MUTED_ACCENT, app-icons.py lines (+ ICON_OUT env).
Candidates (base / hi): bone #ede3d1/#f7f1e6, graphite #82828c/#a1a1aa, rosegold #dfa0a8/#ecbcc2, ink #4a80f0/#7aa2f7, orchid #e879d6/#f0a3e4, blush #f0b6c8/#f8d0dc, lilac #c9b5f0/#ddd0f7. All >= 0.14 OKLab from the 4 Hand colours (oklab.py).
Dropped before the strip: copper, champagne (<0.14 food), moss, sage (<0.14 dose).
Recommended five: Platinum (default), Steel, Violet, Rose gold, Ink. Min pairwise 0.11 (Steel/Rose gold).
Icons: icons/ (all accents x ios/android-fg/swatch/mark) from scripts/app-icons.py.
Calls: C1 the five · C2 Ink or Orchid fifth · C3 Bone/Blush/Lilac/Graphite out · C4 new icons need a store build.

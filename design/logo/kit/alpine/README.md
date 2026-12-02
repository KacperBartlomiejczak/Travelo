# Travelo logo — Alpine Origin variant

Added 2026-12-01 (alpine-redesign step 23f, D56–D58). Same geometry as `../expo/`; only colours change. The Sunline
originals in `../expo/` stay untouched.

| Role | Light | Dark |
|---|---|---|
| t and wordmark (`textPrimary`) | #18231D | #F2F6F2 |
| Sun (`primary`) | #174B38 | #75C995 |
| Ground (`background`) | #F8FAF7 | #101813 |

- SVGs are the `../expo/*.svg` files with the Sunline hexes swapped (light files: ink, coral, paper; `-dark` files:
  paper, dark coral, dark ground). Monochrome stays black.
- PNGs rendered with the `logo-design` skill's `render_png.py` (Chrome backend) at the same sizes as `../expo/`.
- `travelo.icon/` is the Icon Composer bundle recoloured (fill = light background). Not checked in Icon Composer yet.
- Copied into the app: `assets/images/` (icon, Android adaptive, favicon, splash) and `assets/expo.icon/`.

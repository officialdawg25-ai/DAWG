#!/usr/bin/env python3
"""Regenerate DAWG app icons, splash screens and web icons from the brand artwork.

Sources (keep these committed):
  assets/brand/wolf-mark.png      white wolf mark on transparency (cleaned from source-wolf.jpg)
  assets/brand/dawg-wordmark.png  white DAWG word art on transparency

Run after `npx cap add …` or whenever the artwork changes:  npm run assets:generate
Requires Pillow (pip install pillow).
"""
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
BRAND = ROOT / "assets" / "brand"
BG = (17, 17, 15, 255)          # --black #11110f
MARK = (200, 200, 194, 255)     # the logo's original light grey
WORD = (240, 240, 234, 255)

wolf_src = Image.open(BRAND / "wolf-mark.png").convert("RGBA")
word_src = Image.open(BRAND / "dawg-wordmark.png").convert("RGBA")


def tinted(src: Image.Image, colour, height=None, width=None) -> Image.Image:
    if height:
        size = (round(src.width * height / src.height), round(height))
    else:
        size = (round(width), round(src.height * width / src.width))
    alpha = src.getchannel("A").resize(size, Image.LANCZOS)
    out = Image.new("RGBA", size, colour)
    out.putalpha(alpha)
    return out


def paste_centre(canvas: Image.Image, art: Image.Image, cx: float, cy: float) -> None:
    canvas.alpha_composite(art, (round(cx - art.width / 2), round(cy - art.height / 2)))


def icon(size: int, mark_ratio=0.60, background=True, round_mask=False) -> Image.Image:
    canvas = Image.new("RGBA", (size, size), BG if background else (0, 0, 0, 0))
    # nudge right slightly: the mark's visual weight sits left of its bounding box
    paste_centre(canvas, tinted(wolf_src, MARK, height=size * mark_ratio), size * 0.515, size * 0.5)
    if round_mask:
        mask = Image.new("L", (size, size), 0)
        ImageDraw.Draw(mask).ellipse((0, 0, size - 1, size - 1), fill=255)
        canvas.putalpha(mask)
    return canvas


def splash(w: int, h: int) -> Image.Image:
    canvas = Image.new("RGBA", (w, h), BG)
    s = min(w, h)
    wolf = tinted(wolf_src, MARK, height=s * 0.22)
    word = tinted(word_src, WORD, width=s * 0.44)
    gap = s * 0.05
    total = wolf.height + gap + word.height
    top = (h - total) / 2
    paste_centre(canvas, wolf, w / 2, top + wolf.height / 2)
    paste_centre(canvas, word, w / 2, top + wolf.height + gap + word.height / 2)
    return canvas


def save(img: Image.Image, path: Path, opaque=True) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    (img.convert("RGB") if opaque else img).save(path, optimize=True)
    print("wrote", path.relative_to(ROOT), img.size)


# Android
res = ROOT / "android/app/src/main/res"
if res.exists():
    for f in res.glob("mipmap-*/ic_launcher.png"):
        save(icon(Image.open(f).width), f)
    for f in res.glob("mipmap-*/ic_launcher_round.png"):
        save(icon(Image.open(f).width, round_mask=True), f, opaque=False)
    for f in res.glob("mipmap-*/ic_launcher_foreground.png"):
        # adaptive icon: 108dp canvas, keep the mark inside the 66dp safe zone
        save(icon(Image.open(f).width, mark_ratio=0.42, background=False), f, opaque=False)
    for f in res.glob("drawable*/splash.png"):
        w, h = Image.open(f).size
        save(splash(w, h), f)

# iOS
xc = ROOT / "ios/App/App/Assets.xcassets"
if xc.exists():
    save(icon(1024, mark_ratio=0.58), xc / "AppIcon.appiconset/AppIcon-512@2x.png")
    for f in (xc / "Splash.imageset").glob("*.png"):
        save(splash(2732, 2732), f)

# Web / PWA
pub = ROOT / "public"
save(icon(192), pub / "icon-192.png")
save(icon(512), pub / "icon-512.png")
save(icon(512, mark_ratio=0.46), pub / "icon-maskable-512.png")
save(icon(180), pub / "apple-touch-icon.png")
save(icon(32, mark_ratio=0.78), pub / "favicon-32.png")

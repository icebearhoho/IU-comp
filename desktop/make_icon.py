"""Generate desktop/onemore.ico matching the ONE MORE logo in AppShell.tsx."""
from pathlib import Path
from PIL import Image, ImageDraw

INDIGO = (37, 64, 122, 255)   # #25407a
WHITE = (255, 255, 255, 255)
CHALK = (227, 178, 60, 255)   # #e3b23c


def render_icon(size: int = 512) -> Image.Image:
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    s = size / 32.0

    # Rounded square background
    draw.rounded_rectangle([0, 0, size - 1, size - 1], radius=7 * s, fill=INDIGO)

    # Marker sheet outline (M7 9 h18 v14 H7 z)
    stroke = max(1, round(2 * s))
    draw.rectangle([7 * s, 9 * s, 25 * s, 23 * s], outline=WHITE, width=stroke)

    # Tailor's chalk notch at top-center (M16 9 v5)
    notch_w = max(1, round(2.4 * s))
    x_mid = 16 * s
    y0, y1 = 9 * s, 14 * s
    draw.line([(x_mid, y0), (x_mid, y1)], fill=CHALK, width=notch_w)
    r = notch_w / 2.0
    draw.ellipse([x_mid - r, y0 - r, x_mid + r, y0 + r], fill=CHALK)
    draw.ellipse([x_mid - r, y1 - r, x_mid + r, y1 + r], fill=CHALK)
    return img


def main() -> None:
    out = Path(__file__).resolve().parent / "onemore.ico"
    base = render_icon(512)
    sizes = [(256, 256), (128, 128), (64, 64), (48, 48), (32, 32), (16, 16)]
    base.save(out, format="ICO", sizes=sizes)
    print(f"Wrote {out}")


if __name__ == "__main__":
    main()

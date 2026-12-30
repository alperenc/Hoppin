"""Create matching template images for the passport and trail add actions.

The 24pt line icons use the same round cap, stroke and separate + badge.
PNG images are transparent and are tinted by the platform's native bar item.
"""
from pathlib import Path
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parents[1] / 'assets' / 'toolbar'
OUT.mkdir(parents=True, exist_ok=True)
SHAPES = {
    'passport-add': [
        [(4, 20), (4, 5), (5.1, 3.2), (6.9, 2.5), (18.5, 2.5), (19.5, 3.5), (19.5, 11.8)],
        [(4, 20), (5.1, 18.2), (7, 17.5), (12, 17.5)],
        [(4, 20), (5.1, 21.1), (7, 21.5), (12, 21.5)],
        [(7.8, 3), (7.8, 17.5)],
        [(11, 7.5), (15.5, 7.5)],
        [(11, 10.5), (14.5, 10.5)],
    ],
    'trail-add': [
        [(3, 20), (3, 6.2), (9, 3), (15, 6), (21, 3), (21, 11.8)],
        [(3, 20), (9, 17), (12, 18.5)],
        [(9, 3), (9, 17)],
        [(15, 6), (15, 11.8)],
    ],
}
PLUS = [[(18, 14.7), (18, 21.3)], [(14.7, 18), (21.3, 18)]]
STROKE = 1.7
for name, lines in SHAPES.items():
    for density in (1, 2, 3):
        high = density * 8
        image = Image.new('RGBA', (24*high, 24*high))
        draw = ImageDraw.Draw(image)
        for points in lines + PLUS:
            xy = [(round(x*high), round(y*high)) for x,y in points]
            width = round(STROKE*high)
            draw.line(xy, fill=(0,0,0,255), width=width, joint='curve')
            radius = width/2
            for x,y in xy:
                draw.ellipse((x-radius, y-radius, x+radius, y+radius), fill=(0,0,0,255))
        file = f'{name}{"@"+str(density)+"x" if density>1 else ""}.png'
        image.resize((24*density,24*density),Image.Resampling.LANCZOS).save(OUT/file)

# Genera le icone di My F*cking ADHD (web + Android) da SVG con Chromium headless.
# Requisiti: pip install playwright pillow && playwright install chromium
import pathlib
from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
WEB = ROOT / 'public' / 'icons'
RES = ROOT / 'app' / 'android' / 'app' / 'src' / 'main' / 'res'

HEAD = ('M34 112 L34 95 C24 88 18 76 18 62 C18 38 38 20 62 20 C84 20 100 36 101 57 L107 70 '
        'C108 72 107 74 104 74 L101 74 L101 81 C101 84 99 86 96 86 L92 86 L92 92 '
        'C92 97 88 100 83 100 L72 100 L72 112 Z')
CLOUD = ''.join(f'<circle cx="{x}" cy="{y}" r="{r}"/>' for x, y, r in
                [(38, 46, 12), (52, 36, 15), (68, 38, 13), (78, 50, 10), (64, 54, 13), (46, 56, 12)])
SCRIBBLE = ('M40 46 c5 -11 20 -8 16 1 c-4 9 -17 3 -9 -6 c8 -9 23 -2 17 7 c-5 8 -16 4 -12 -3 '
            'c4 -7 16 -5 15 4 c-1 6 -9 8 -13 3')

def art(fg='#2fd3b5', cloud='#ffffff', ink='#3b2a8f', extras=True):
    ex = ''
    if extras:
        ex = ('<text x="84" y="31" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="17" fill="#ffd34d">?</text>'
              '<path d="M24 26 l4 -8 l1 5 l4 -1 l-4 9 l-1 -5z" fill="#ffd34d"/>'
              '<circle cx="96" cy="44" r="2.2" fill="#ff8fa8"/><circle cx="18" cy="44" r="1.8" fill="#8fd3ff"/>')
    return (f'<path d="{HEAD}" fill="{fg}"/>'
            f'<g fill="{cloud}" style="filter:drop-shadow(0 1.5px 0 rgba(0,0,0,.18))">{CLOUD}</g>'
            f'<path d="{SCRIBBLE}" stroke="{ink}" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'
            f'{ex}')

BG = ('<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#6a55f2"/>'
      '<stop offset="1" stop-color="#1d1858"/></linearGradient></defs>')

def icon(radius=26, scale=0.8):
    off = 60 - 60 * scale
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">{BG}<rect width="120" height="120" rx="{radius}" fill="url(#g)"/>'
            f'<g transform="translate({off},{off + 2}) scale({scale})">{art()}</g></svg>')

def foreground():  # icona adattiva Android: disegno nella zona sicura centrale
    s = 0.56
    off = 60 - 60 * s
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><g transform="translate({off},{off + 1}) scale({s})">{art()}</g></svg>'

def notif():  # icona piccola delle notifiche: bianca su trasparente, scarabocchio "bucato"
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><defs><mask id="m">'
            f'<rect width="120" height="120" fill="#000"/><path d="{HEAD}" fill="#fff"/><g fill="#fff">{CLOUD}</g>'
            f'<path d="{SCRIBBLE}" stroke="#000" stroke-width="5" fill="none" stroke-linecap="round"/></mask></defs>'
            '<rect width="120" height="120" fill="#fff" mask="url(#m)"/></svg>')

def splash(w, h):
    size = min(w, h) * 0.34
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}">'
            f'<rect width="{w}" height="{h}" fill="#0e0f24"/>'
            f'<g transform="translate({(w - size) / 2},{(h - size) / 2 - size * 0.12}) scale({size / 120})">{BG}'
            f'<rect width="120" height="120" rx="28" fill="url(#g)"/><g transform="translate(12,14) scale(.8)">{art()}</g></g>'
            f'<text x="{w / 2}" y="{(h + size) / 2 + size * 0.16}" text-anchor="middle" font-family="Arial Black,Arial,sans-serif" '
            f'font-weight="900" font-size="{size * 0.16}" fill="#f3f2ff">My F*cking ADHD</text></svg>')

def render(page, svg, w, h, out):
    page.set_viewport_size({'width': w, 'height': h})
    page.set_content(f'<html><body style="margin:0;background:transparent">{svg.replace("<svg ", f"<svg width=\"{w}\" height=\"{h}\" ", 1) if "width=" not in svg.split(">")[0] else svg}</body></html>')
    out.parent.mkdir(parents=True, exist_ok=True)
    page.screenshot(path=str(out), omit_background=True)

DENS = {'mdpi': 1, 'hdpi': 1.5, 'xhdpi': 2, 'xxhdpi': 3, 'xxxhdpi': 4}

with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page()
    (WEB / 'icon.svg').write_text(icon())
    for name, size, svg in [('icon-192.png', 192, icon()), ('icon-512.png', 512, icon()),
                            ('icon-maskable-512.png', 512, icon(0, 0.62)), ('apple-touch-icon.png', 180, icon(0)),
                            ('badge-96.png', 96, notif())]:
        render(pg, svg, size, size, WEB / name)
    if RES.exists():
        for d, k in DENS.items():
            render(pg, icon(26), int(48 * k), int(48 * k), RES / f'mipmap-{d}' / 'ic_launcher.png')
            render(pg, icon(60), int(48 * k), int(48 * k), RES / f'mipmap-{d}' / 'ic_launcher_round.png')
            render(pg, foreground(), int(108 * k), int(108 * k), RES / f'mipmap-{d}' / 'ic_launcher_foreground.png')
            render(pg, notif(), int(24 * k), int(24 * k), RES / f'drawable-{d}' / 'ic_stat_mfa.png')
        for f in RES.glob('drawable*/splash.png'):
            w, h = Image.open(f).size
            render(pg, splash(w, h), w, h, f)
    b.close()
print('icone generate')

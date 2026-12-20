"""Gera o logo recortado e os ícones do app a partir de recursos/logo-lle-original.png."""
from PIL import Image
import os
base = os.path.join(os.path.dirname(__file__), '..', 'public')
orig = Image.open(os.path.join(os.path.dirname(__file__), '..', 'recursos', 'logo-lle-original.png')).convert('RGBA')
# fundo branco
bg = Image.new('RGBA', orig.size, (255, 255, 255, 255)); bg.alpha_composite(orig)
rgb = bg.convert('RGB')
# recorte do conteúdo (pixels não brancos)
gray = rgb.convert('L').point(lambda v: 255 if v < 235 else 0)
bbox = gray.getbbox()
pad = 6
crop = rgb.crop((max(0, bbox[0]-pad), max(0, bbox[1]-pad), min(rgb.width, bbox[2]+pad), min(rgb.height, bbox[3]+pad)))
crop.save(os.path.join(base, 'logo-lle.png'))
# ícone: só o desenho dos prédios (lado esquerdo do logo)
left = rgb.crop((bbox[0], bbox[1], int(rgb.width*0.30), bbox[3]))
g2 = left.convert('L').point(lambda v: 255 if v < 235 else 0)
b2 = g2.getbbox(); mark = left.crop(b2)
for size in (180, 192, 512):
    icon = Image.new('RGB', (size, size), (255, 255, 255))
    inner = int(size * 0.66)
    m = mark.copy(); m.thumbnail((inner, inner), Image.LANCZOS)
    icon.paste(m, ((size - m.width)//2, (size - m.height)//2))
    icon.save(os.path.join(base, f'icon-{size}.png'))
print('ok', crop.size, mark.size)

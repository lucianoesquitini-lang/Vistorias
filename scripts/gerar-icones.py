"""Gera o logo, a marca e os ícones do app a partir dos arquivos em recursos/.

Logo atual (dez/2026), arquivos da pasta Muse > Logo LLE:
- recursos/logo-lle-original.png: logo inteiro, fundo transparente
- recursos/logo-lle-avatar.png: só "lle" com a barra, fundo branco (ícones)
- recursos/logo-lle-avatar-transparente.png: o mesmo, sem o fundo branco (rodapé e cabeçalho do relatório)

Saídas em public/:
- logo-lle.png: logo inteiro recortado, transparente (capa do relatório)
- logo-lle-marca.png: "lle" recortado, transparente (cabeçalho das páginas e rodapé)
- icon-*.png: "lle" sobre fundo branco (ícone do app; no iPhone não pode ser transparente)
"""
from PIL import Image
import os
aqui = os.path.dirname(__file__)
base = os.path.join(aqui, '..', 'public')
rec = os.path.join(aqui, '..', 'recursos')


def recortar(img, folga=0.04):
    """Recorta o conteúdo (pixels não transparentes e não brancos) com uma folga."""
    rgba = img.convert('RGBA')
    bg = Image.new('RGBA', rgba.size, (255, 255, 255, 255)); bg.alpha_composite(rgba)
    bbox = bg.convert('L').point(lambda v: 255 if v < 235 else 0).getbbox()
    pad = int(folga * (bbox[3] - bbox[1]))
    return rgba.crop((max(0, bbox[0]-pad), max(0, bbox[1]-pad), min(rgba.width, bbox[2]+pad), min(rgba.height, bbox[3]+pad)))


def reduzir(img, largura):
    if img.width > largura:
        img = img.resize((largura, round(img.height * largura / img.width)), Image.LANCZOS)
    return img


logo = reduzir(recortar(Image.open(os.path.join(rec, 'logo-lle-original.png'))), 1000)
logo.save(os.path.join(base, 'logo-lle.png'))
marca = reduzir(recortar(Image.open(os.path.join(rec, 'logo-lle-avatar-transparente.png'))), 400)
marca.save(os.path.join(base, 'logo-lle-marca.png'))
avatar = Image.open(os.path.join(rec, 'logo-lle-avatar.png')).convert('RGB')
for size in (180, 192, 512):
    avatar.resize((size, size), Image.LANCZOS).save(os.path.join(base, f'icon-{size}.png'))
print('ok', logo.size, marca.size)

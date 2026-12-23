"""Gera os ícones do app a partir do ícone do site (o "M" da MakubeX) + um ✓ laranja.

Uso: python ferramentas/gerar_icones.py
Lê:  E:\\JorgeMakubeX\\Design\\JM_ID\\SITE do Studio\\public\\icon-512.png
Grava em app/public/: icon-192.png, icon-512.png, maskable-512.png,
apple-touch-icon.png (180) e favicon-48.png.
"""
from pathlib import Path

from PIL import Image, ImageDraw

ORIGEM = Path(r"E:\JorgeMakubeX\Design\JM_ID\SITE do Studio\public\icon-512.png")
DESTINO = Path(__file__).resolve().parent.parent / "app" / "public"
FUNDO = (3, 4, 8, 255)
LARANJA = (240, 90, 40, 255)
BRANCO = (255, 255, 255, 255)
SS = 4  # desenha 4x maior e reduz no fim, pra borda ficar lisa


def desenho(escala_geral: float) -> Image.Image:
    """Ícone 512x512 (na escala SS). escala_geral < 1 encolhe tudo pro centro (versão maskable)."""
    t = 512 * SS
    tela = Image.new("RGBA", (t, t), FUNDO)
    m = Image.open(ORIGEM).convert("RGBA")

    # o M, um pouco menor e centralizado
    esc_m = 0.74 * escala_geral
    lado = round(512 * SS * esc_m)
    m_grande = m.resize((lado, lado), Image.LANCZOS)
    pos = (t - lado) // 2
    tela.alpha_composite(m_grande, (pos, pos))

    # o selo com ✓ no canto de baixo à direita
    centro_rel = 368 - 256  # distância do centro do ícone até o centro do selo (em 512)
    cx = cy = t / 2 + centro_rel * SS * escala_geral
    r = 64 * SS * escala_geral
    anel = 78 * SS * escala_geral
    d = ImageDraw.Draw(tela)
    d.ellipse((cx - anel, cy - anel, cx + anel, cy + anel), fill=FUNDO)
    d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=LARANJA)

    pontos = [(-0.42, 0.03), (-0.12, 0.33), (0.44, -0.27)]
    pts = [(cx + x * r, cy + y * r) for x, y in pontos]
    largura = round(0.21 * r)
    d.line(pts, fill=BRANCO, width=largura, joint="curve")
    for x, y in (pts[0], pts[-1]):
        meia = largura / 2
        d.ellipse((x - meia, y - meia, x + meia, y + meia), fill=BRANCO)
    return tela


def salvar(img: Image.Image, nome: str, tamanho: int) -> None:
    final = img.resize((tamanho, tamanho), Image.LANCZOS).convert("RGB")
    final.save(DESTINO / nome, optimize=True)
    print(f"ok  {nome}  {tamanho}x{tamanho}")


def main() -> None:
    DESTINO.mkdir(parents=True, exist_ok=True)
    normal = desenho(1.0)
    salvar(normal, "icon-512.png", 512)
    salvar(normal, "icon-192.png", 192)
    salvar(normal, "apple-touch-icon.png", 180)
    salvar(normal, "favicon-48.png", 48)
    salvar(desenho(0.8), "maskable-512.png", 512)


if __name__ == "__main__":
    main()

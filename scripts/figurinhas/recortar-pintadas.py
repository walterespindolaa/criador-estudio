#!/usr/bin/env python3
"""Recorta as folhas de figurinhas pintadas (Walter, 31/12/2026: "ficaram bem melhor essas
figurinhas, é assim que eu quero as de engenheiro, de cozinha e tal").

Cada folha é um PNG com 16 figurinhas em grade 4x4 sobre fundo cinza liso. O script:
  1. tira o fundo: acha a cor do fundo pelas bordas da folha e apaga tudo que é fundo e está
     ligado à borda (a borda branca da figurinha segura o apagamento, o miolo fica inteiro);
  2. a sombra leve some junto: ela é cinza mais escuro que o fundo, então conta como fundo;
  3. a beirada vira transparência suave em vez de serrilhado (sem halo cinza: o pixel da
     beirada é pintado de branco e só a opacidade varia);
  4. separa as peças por componentes ligados e confere se deu 16, na ordem da grade;
  5. salva cada peça em WebP com transparência (lado maior 640 px) e uma miniatura (256 px).

Só PIL e numpy, que já vêm no python3 do sistema. Nada é instalado.

Uso:
  python3 scripts/figurinhas/recortar-pintadas.py <pasta-das-folhas> [pasta-de-saida]
  (saída padrão: public/figurinhas/pintadas)

Pra entrar folha nova: ponha o PNG na pasta, acrescente a linha em FOLHAS com os 16 nomes de
arquivo (sem acento) na ordem de leitura e None onde a peça fica de fora, e cadastre a peça em
src/modules/figurinhas/nichos/pintadas.ts. Folha que não está na pasta é pulada (com aviso), então
dá pra rodar só com as folhas novas sem refazer as antigas.
"""
import os
import sys

import numpy as np
from PIL import Image, ImageFilter

LADO = 640       # lado maior da peça
LADO_MINI = 256  # lado maior da miniatura da gaveta
ALVO_KB = 60     # peso alvo por peça
MARGEM = 6       # folga em volta do recorte, em px da folha

# modo "borda": figurinha com contorno branco. modo "bordado": patch sem contorno branco.
# None = peça que fica de fora (o motivo está no comentário da linha).
FOLHAS = {
    "brasil-a": ("borda", "brasil", [
        "chope", "engradado", "arara", "tucano",
        "coco-verde", "caipirinha", "mesa-de-bar", "chinelos",
        "caramelo", "filtro-de-barro", "bananas", "costela-de-adao",
        "capelinha", "carro-amarelo", "cadeira-de-praia", "calcadao"]),
    "engenharia": ("borda", "engenharia", [
        "capacete", "planta", "nivel", "trena",
        "betoneira", "grua", "cone", "carrinho-de-mao",
        "colher-de-pedreiro", "tijolos", "colete", "botas",
        "teodolito", "calculadora", "viga", "caneca"]),
    "arquitetura": ("borda", "arquitetura", [
        "maquete", "planta", "compasso", "escalimetro",
        "esquadro", "leque-de-cores", "amostras", "poltrona",
        "pendente", "vaso", "croqui", "notebook",
        "luminaria", "papel-manteiga", "espresso", "chave"]),
    "cozinha": ("borda", "cozinha", [
        "chapeu-de-chef", "panela", "frigideira", "colher-e-fouet",
        "hamburguer", "pizza", "espaguete", "sacola",
        "moto-de-entrega", "cloche", "sal-e-pimenta", "faca-e-tabua",
        "salada", "prato-feito", "pudim", "bandeja"]),
    "cafe-bar": ("borda", "cafebar", [
        "cappuccino", "moka", "copo-pra-viagem", "cafe-gelado",
        "croissant", "donut", "bolo", "pao",
        "cupcake", "cookies", "drinque", "gim-tonica",
        "vinho", "chope", "coqueteleira", "azeitonas"]),
    "fitness": ("borda", "fitness", [
        "halter", "anilha", "kettlebell", "coqueteleira",
        "whey", "bateria", "biceps", "ganso",
        # o tênis ficou de fora: as listras do lado lembram o logotipo de uma marca de tênis
        "gato", "capivara", "garrafa", None,
        "corda", "bolsa", "banana", "pizza"]),
    "patches": ("bordado", "patch", [
        "coracao", "arco-iris", "margarida", "morango",
        "urso", "sol", "olho-grego", "coracao-espelhado",
        "estrela-do-mar", "maca", "cerejas", "ganso",
        "taca", "peixinho", "flor", "borboleta"]),
    "papelaria": ("borda", "papelaria", [
        "tachinha-rosa", "tachinha-verde", "tachinha-vermelha", "tachinha-preta",
        "clipe-prata", "clipe-rosa", "clipe-dourado", "prendedor-preto",
        "prendedor-rosa", "clipe-jacare", "alfinete", "pregador",
        "fita-crepe", "washi-xadrez", "etiqueta-kraft", "post-it"]),
    # Walter, 31/12/2026: segunda leva ("agora vc ta no caminho certo com as referencias").
    "brasil-comida": ("borda", "brasil", [
        "coxinha", "pao-de-queijo", "acai", "brigadeiro",
        "pastel", "cafe-coado", "bolo-de-milho", "tapioca",
        "espetinho", "feijoada", "cafe-com-leite", "cerveja",
        "melancia", "mamao", "laranjas", "pipoca"]),
    "rotina": ("borda", "rotina", [
        "cafe-gelado", "matcha", "tulipas", "batom",
        # o perfume ficou de fora: o frasco quadrado com tampa lapidada é a silhueta de um perfume famoso.
        # o fone ficou de fora: é o desenho do fone branco com haste de uma marca de celular.
        None, "serum", "piranha", "oculos-de-sol",
        "ecobag", None, "planner", "notebook",
        "vela", "sapatilhas", "camera", "laco"]),
    # folha com dois segmentos: prefixo vazio e o nome já vem inteiro
    "saude-direito": ("borda", "", [
        "saude-estetoscopio", "saude-jaleco", "saude-maleta", "saude-seringa",
        "saude-remedio", "saude-coracao", "saude-dente", "saude-escova-de-dente",
        "direito-balanca", "direito-martelo", "direito-livros", "direito-documento",
        "direito-assinatura", "direito-pasta", "direito-forum", "direito-placa-de-mesa"]),
    "beleza": ("borda", "beleza", [
        "secador", "tesoura-e-pente", "escova", "modelador",
        "esmalte", "unhas", "lixa", "pinceis",
        "sombras", "rimel", "mascara-facial", "rolo-de-jade",
        "creme", "cadeira", "espelho", "borrifador"]),
    "fitas": ("borda", "papelaria", [
        "fita-amarela", "fita-rosa", "fita-verde-agua", "fita-preta",
        "fita-bolinha-vermelha", "fita-bolinha-azul", "fita-listrada", "fita-floral",
        # Walter, 31/12/2026: a fita transparente saiu cinza opaca e ficou de fora ("tira").
        None, "papel-pautado", "papel-quadriculado", "papel-kraft",
        "lacre-de-cera", "etiqueta-branca", "coracao-de-papel", "tira-de-filme"]),
    "verao": ("borda", "verao", [
        "sol", "guarda-sol", "picole", "sorvete",
        "protetor-solar", "chapeu-de-palha", "oculos-de-sol", "prancha",
        "bola-de-praia", "concha", "coqueiro", "boia-flamingo",
        "onda", "bolsa-de-praia", "abacaxi", "limonada"]),
}

# Folhas em que nenhuma peça tem vão de verdade (Walter, 31/12/2026). Nelas o "buraco fechado" não é
# apagado: o miolo da fita transparente e a tampa cinza da bola de praia têm o tom do fundo e seriam furados.
SEM_VAO = {"fitas", "verao"}


def dilatar(m, r):
    """Engorda a máscara em r pixels (vizinhança quadrada), só com numpy."""
    out = m.copy()
    for _ in range(r):
        p = np.pad(out, 1)
        out = p[1:-1, 1:-1] | p[:-2, 1:-1] | p[2:, 1:-1] | p[1:-1, :-2] | p[1:-1, 2:] | p[:-2, :-2] | p[:-2, 2:] | p[2:, :-2] | p[2:, 2:]
    return out


def rotular(m):
    """Componentes ligados (8 vizinhos) por fileiras de pixels. Devolve o mapa de rótulos e, por
    rótulo, [área, x0, y0, x1, y1]. Sem scipy: união de trechos linha a linha."""
    h, w = m.shape
    pai = [0]

    def achar(a):
        while pai[a] != a:
            pai[a] = pai[pai[a]]
            a = pai[a]
        return a

    trechos = []  # (linha, ini, fim, rótulo)
    antes = []
    for y in range(h):
        d = np.diff(np.concatenate(([0], m[y].view(np.int8), [0])))
        inis, fins = np.flatnonzero(d == 1), np.flatnonzero(d == -1)
        agora, j = [], 0
        for s, e in zip(inis.tolist(), fins.tolist()):
            while j < len(antes) and antes[j][1] < s:
                j += 1
            rot, k = 0, j
            while k < len(antes) and antes[k][0] <= e:
                r = achar(antes[k][2])
                if not rot:
                    rot = r
                elif r != rot:
                    pai[max(r, rot)] = min(r, rot)
                    rot = min(r, rot)
                k += 1
            if not rot:
                rot = len(pai)
                pai.append(rot)
            agora.append((s, e, rot))
            trechos.append((y, s, e, rot))
        antes = agora
    mapa = np.zeros((h, w), np.int32)
    info = {}
    for y, s, e, rot in trechos:
        r = achar(rot)
        mapa[y, s:e] = r
        i = info.get(r)
        if i is None:
            info[r] = [e - s, s, y, e, y + 1]
        else:
            i[0] += e - s
            i[1] = min(i[1], s)
            i[3] = max(i[3], e)
            i[4] = y + 1
    return mapa, info


def recortar_folha(caminho, modo, sem_vao=False):
    """Devolve a lista das 16 peças (RGBA, tamanho da folha), na ordem de leitura."""
    rgb = np.asarray(Image.open(caminho).convert("RGB")).astype(np.int16)
    h, w, _ = rgb.shape
    mn, mx = rgb.min(axis=2), rgb.max(axis=2)
    # cor do fundo: o que mais aparece na moldura da folha
    moldura = np.concatenate([mn[:24].ravel(), mn[-24:].ravel(), mn[:, :24].ravel(), mn[:, -24:].ravel()])
    fundo = int(np.median(moldura))
    cinza = (mx - mn) <= 16

    if modo == "borda":
        # fundo e sombra: cinza, do tom do fundo pra mais escuro (a sombra do canto dobrado do post-it é bem
        # escura). O branco da borda (acima de fundo+10) barra o apagamento, então o miolo não corre risco.
        # a sombra pega um pouco da cor da peça (a do post-it é amarelada), por isso a folga na saturação
        cand = ((mx - mn) <= 34) & (mn >= fundo - 150) & (mx <= fundo + 10)
        semente = cand
    else:
        # patch bordado não tem borda branca: o que separa o fundo do bordado branco é a textura.
        # Fundo e sombra são lisos; linha bordada varia de pixel pra pixel.
        cz = Image.fromarray(mn.astype(np.uint8))
        varia5 = np.asarray(cz.filter(ImageFilter.MaxFilter(5))).astype(np.int16) - np.asarray(cz.filter(ImageFilter.MinFilter(5)))
        varia3 = np.asarray(cz.filter(ImageFilter.MaxFilter(3))).astype(np.int16) - np.asarray(cz.filter(ImageFilter.MinFilter(3)))
        # na hora de encostar no patch a sombra pode vir tingida pela linha vizinha (vão dos cabos da cereja)
        cand = ((mx - mn) <= 30) & (mn >= 50) & (mx <= fundo + 10) & (varia3 <= 16)
        semente = cinza & (mn >= fundo - 110) & (mx <= fundo + 7) & (varia5 <= 9)
        # só começa a apagar de onde há folga (sem vazar por uma fresta fina do bordado)
        semente = ~dilatar(~semente, 2)

    mapa, info = rotular(semente)
    da_borda = set(np.unique(np.concatenate([mapa[0], mapa[-1], mapa[:, 0], mapa[:, -1]])).tolist()) - {0}
    apagado = np.isin(mapa, list(da_borda))
    # buraco fechado (o vão entre os cabos da cereja, o miolo de uma alça): fundo liso que a borda da folha
    # não alcança. Só conta se for grande e do tom do fundo.
    for rot, (area, x0, y0, x1, y1) in info.items():
        if sem_vao or rot in da_borda or area < 400:
            continue
        zona = mapa[y0:y1, x0:x1] == rot
        media = float(mn[y0:y1, x0:x1][zona].mean())
        # no bordado o vão pega a sombra do patch, então o tom médio pode ser bem mais escuro que o fundo
        if fundo - (60 if modo == "bordado" else 5) <= media <= fundo + 5:
            print(f"  buraco fechado apagado em {os.path.basename(caminho)}: {area} px em ({x0},{y0})")
            apagado[y0:y1, x0:x1] |= zona
    if modo == "bordado":
        # devolve a folga e encosta no patch: avança pela sombra (cinza e lisa, de qualquer tom)
        for _ in range(150):
            mais = dilatar(apagado, 1) & cand & ~apagado
            if not mais.any():
                break
            apagado |= mais

    frente = ~apagado
    mapa, info = rotular(frente)
    grandes = sorted(((v, k) for k, v in info.items() if v[0] > 6000), key=lambda t: -t[0][0])
    if len(grandes) != 16:
        raise SystemExit(f"{caminho}: esperava 16 peças, achei {len(grandes)} (áreas {[g[0][0] for g in grandes]})")
    # ordem de leitura: quatro linhas pelo centro vertical, cada uma da esquerda pra direita
    grandes.sort(key=lambda t: (t[0][2] + t[0][4]) / 2)
    ordem = []
    for i in range(0, 16, 4):
        ordem += sorted(grandes[i:i + 4], key=lambda t: (t[0][1] + t[0][3]) / 2)

    pecas = []
    for (area, x0, y0, x1, y1), rot in ordem:
        a0, b0, a1, b1 = max(0, x0 - MARGEM), max(0, y0 - MARGEM), min(w, x1 + MARGEM), min(h, y1 + MARGEM)
        dentro = mapa[b0:b1, a0:a1] == rot
        pedaco = rgb[b0:b1, a0:a1].copy()
        pmn = mn[b0:b1, a0:a1]
        alfa = dentro.astype(np.float32)
        if modo == "borda":
            # beirada: faixa de 2 px pros dois lados do corte. Ali o pixel é mistura de branco com fundo,
            # então a opacidade sai da conta (quanto de branco tem) e a cor vira branco puro: sem halo cinza.
            faixa = dilatar(dentro, 2) & dilatar(~dentro, 2) & ((pedaco.max(axis=2) - pmn) <= 22)
            piso = fundo + 5
            a = np.clip((pmn.astype(np.float32) - piso) / (249 - piso), 0, 1)
            alfa = np.where(faixa, a, alfa)
            pedaco[faixa] = 255
        else:
            # bordado: tira 1 px da beirada (resto de sombra) e amacia o corte
            dentro = ~dilatar(~dentro, 1)
            alfa = np.asarray(Image.fromarray((dentro * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8))).astype(np.float32) / 255
            alfa = np.where(dentro, alfa, alfa * 0.6)
        # pedaço de outra peça que tenha entrado na folga não vem junto
        alfa[(mapa[b0:b1, a0:a1] != rot) & (mapa[b0:b1, a0:a1] != 0)] = 0
        img = np.dstack([pedaco.astype(np.uint8), (alfa * 255).round().astype(np.uint8)])
        pecas.append(Image.fromarray(img))
    return pecas


def redimensionar(img, lado):
    k = lado / max(img.size)
    tam = (max(1, round(img.width * k)), max(1, round(img.height * k)))
    # com a cor multiplicada pela opacidade a beirada não escurece na troca de tamanho
    return img.convert("RGBa").resize(tam, Image.LANCZOS).convert("RGBA")


def salvar(img, destino, alvo_kb, qualidade=84):
    """WebP com transparência; desce a qualidade até caber no alvo."""
    while True:
        img.save(destino, "WEBP", quality=qualidade, method=6, alpha_quality=92)
        kb = os.path.getsize(destino) / 1024
        if kb <= alvo_kb or qualidade <= 62:
            return kb, qualidade
        qualidade -= 6


def main():
    if len(sys.argv) < 2:
        raise SystemExit(__doc__)
    entrada = sys.argv[1]
    raiz = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    saida = sys.argv[2] if len(sys.argv) > 2 else os.path.join(raiz, "public", "figurinhas", "pintadas")
    os.makedirs(os.path.join(saida, "mini"), exist_ok=True)
    total = total_mini = n = 0
    for folha, (modo, prefixo, nomes) in FOLHAS.items():
        caminho = os.path.join(entrada, f"{folha}.png")
        if not os.path.exists(caminho):
            print(f"(folha {folha}.png não está na pasta: pulada)")
            continue
        pecas = recortar_folha(caminho, modo, folha in SEM_VAO)
        for peca, nome in zip(pecas, nomes):
            if not nome:
                continue
            arq = f"{prefixo}-{nome}.webp" if prefixo else f"{nome}.webp"
            kb, q = salvar(redimensionar(peca, LADO), os.path.join(saida, arq), ALVO_KB)
            kbm, _ = salvar(redimensionar(peca, LADO_MINI), os.path.join(saida, "mini", arq), 14, 78)
            total += kb
            total_mini += kbm
            n += 1
            print(f"{arq:36s} origem {peca.width}x{peca.height}  {kb:5.1f} KB (q{q})  mini {kbm:4.1f} KB")
    print(f"{n} peças: {total / 1024:.2f} MB + miniaturas {total_mini / 1024:.2f} MB = {(total + total_mini) / 1024:.2f} MB")


if __name__ == "__main__":
    main()

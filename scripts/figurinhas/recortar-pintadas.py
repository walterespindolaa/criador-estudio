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
  5. tira o anel branco de adesivo (Walter, 31/12/2026: "nao pode ter essa borda branca em
     todas... tem q ser opcional"): o anel é branco puro e a pintura é creme, então dá pra
     separar. A peça é guardada SEM borda e a borda vira desenho do código (nichos/borda.ts).
     Patch bordado e papelaria nunca tiveram anel. Vão branco dentro da peça só é apagado nas
     peças listadas em VAOS_BRANCOS, pra não furar brilho de vidro e de metal;
  6. salva cada peça em WebP com transparência (lado maior 480 px) e uma miniatura (224 px).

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

LADO = 480       # lado maior da peça (a peça sai da folha com uns 300 a 430 px: mais que isso é só peso)
LADO_MINI = 224  # lado maior da miniatura da gaveta
ALVO_KB = 36     # peso alvo por peça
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
    # Walter, 31/12/2026: terceira leva ("falta mais nichos, cade o de academia, o de direito,
    # nutrição, psicologa, etc etc"). Cada folha traz dois nichos: prefixo vazio, nome inteiro.
    "nutricao-psicologia": ("borda", "", [
        "nutricao-salada", "nutricao-suco-verde", "nutricao-maca-com-fita", "nutricao-marmita",
        "nutricao-abacate", "nutricao-balanca", "nutricao-garrafa", "nutricao-cesta",
        "psicologia-poltrona", "psicologia-lencos", "psicologia-cerebro-de-flores", "psicologia-coracao-com-curativo",
        "psicologia-caderno-com-cha", "psicologia-planta", "psicologia-novelo", "psicologia-vela"]),
    "odonto-fisio": ("borda", "", [
        "odonto-dente", "odonto-espelho-e-sonda", "odonto-cadeira", "odonto-creme-dental",
        "odonto-fio-dental", "odonto-alinhador", "odonto-aparelho", "odonto-mascara-e-luvas",
        "fisio-tapete", "fisio-bola", "fisio-faixa-elastica", "fisio-rolo",
        "fisio-halteres", "fisio-maca", "fisio-coluna", "fisio-bandagem"]),
    "imoveis-pet": ("borda", "", [
        "imoveis-casa", "imoveis-predio", "imoveis-chaves", "imoveis-placa",
        "imoveis-caixa-de-mudanca", "imoveis-porta", "imoveis-planta", "imoveis-aperto-de-mao",
        "pet-cachorro", "pet-gato-na-caixa", "pet-patas", "pet-osso",
        "pet-pote-de-racao", "pet-estetoscopio", "pet-guia-e-coleira", "pet-escova"]),
    "moda-eventos": ("borda", "", [
        "moda-vestido", "moda-salto", "moda-bolsa", "moda-arara",
        "moda-sacola", "moda-manequim", "moda-linha-e-tesoura", "moda-etiqueta",
        # a câmera no tripé ficou de fora: o anel vermelho na lente e o detalhe vermelho no punho
        # lembram as câmeras de duas marcas conhecidas.
        None, "eventos-ring-light", "eventos-claquete", "eventos-baloes",
        "eventos-bolo", "eventos-champanhe", "eventos-globo-de-espelhos", "eventos-presente"]),
    "educacao-financas": ("borda", "", [
        "educacao-livros", "educacao-lousa", "educacao-capelo", "educacao-lapis-e-borracha",
        "educacao-mochila", "educacao-globo", "educacao-caderno", "educacao-lampada",
        "financas-calculadora", "financas-cofrinho", "financas-moedas-e-notas", "financas-grafico",
        "financas-pasta", "financas-carteira", "financas-cartao", "financas-calendario"]),
    # Walter, 31/12/2026: quarta leva ("tem como fazer um pra mercado financeiro tambem? um cristao
    # tambem, e outro tipo o da imagem 3 em diante"). Folhas já SEM anel branco: modo "traco" (peça de
    # traço escuro por fora em fundo cinza claro liso, separada pela célula da grade 4x4, porque
    # carinha e par de pernas são pedaços soltos).
    # Walter, 31/12/2026: "sem borda branca po". A primeira folha de mercado tinha borda creme no patch e foi
    # trocada pela v2: o bordado vai até a beirada, só com acabamento escuro, em fundo cinza claro liso.
    "mercado-patches-v2": ("tecido", "mercado", [
        "velas", "touro", "urso", "foguete",
        "diamante", "saco-de-moedas", "pizza", "alvo",
        # o maço de notas ficou de fora: nota verde com cinta lembra cédula de dólar
        "barras", "notebook", "celular", None,
        "alerta", "escudo", "duas-velas", "ampulheta"]),
    "cristao": ("traco", "fe", [
        "cruz", "biblia", "pomba", "maos-em-oracao",
        "vela", "capela", "coracao-com-cruz", "sol-nascendo",
        "peixe", "coroa", "lamparina", "trigo",
        "pao-e-calice", "ancora", "lirio", "globo-com-coracao"]),
    "mascotes-comida": ("traco", "mascote", [
        "cafe", "copo-de-cafe", "donut", "croissant",
        "hamburguer", "pizza", "sorvete", "pipoca",
        "caixa-de-leite", "batata-frita", "cachorro-quente", "bolo",
        "taco", "refrigerante", "abacate", "ovo-frito"]),
    "mascotes-oficios": ("traco", "mascote", [
        # a câmera instantânea ficou de fora: a faixa de arco-íris na frente é marca registrada de uma fabricante
        "televisao", "radio", None, "celular-antigo",
        "claquete", "ingresso", "microfone", "lampada",
        "dente", "halter", "casinha", "calculadora",
        "tesoura", "capacete", "livro", "lapis"]),
    "doodles": ("traco", "doodle", [
        "coracao", "sol", "picole", "margarida",
        "passarinho", "cacto", "nuvem", "cogumelo",
        "olhos", "boca", "paz-e-amor", "ok",
        "toca-discos", "vaso-bravo", "estrela", "raio"]),
    "rostos": ("traco", "rosto", [
        "feliz", "gargalhada", "piscando", "surpreso",
        "sonolento", "bravo", "apaixonado", "lingua",
        "timido", "oculos-escuros", "assobiando", "chorando",
        "sorrisao", "desconfiado", "encantado", "bigode"]),
    "bracos-pernas": ("traco", "", [
        "braco-acenando", "braco-joinha", "braco-paz", "braco-apontando",
        "braco-ok", "braco-punho", "braco-rock", "braco-pare",
        "pernas-paradas", "pernas-cruzadas", "pernas-correndo", "pernas-chutando",
        "pernas-tortas", "pernas-andando", "pernas-juntas", "pernas-marchando"]),
}

# Folhas em que nenhuma peça tem vão de verdade (Walter, 31/12/2026). Nelas o "buraco fechado" não é
# apagado: o miolo da fita transparente e a tampa cinza da bola de praia têm o tom do fundo e seriam furados.
SEM_VAO = {"fitas", "verao"}
# Folga a mais no tom do fundo, por folha, pra folha em que o fundo clareia perto de uma peça.
# Vazio hoje: testei na ring light (o miolo dela é pintado claro, não é fundo) e não mudou nada.
FOLGA_FUNDO = {}


# Peças em que sobra anel branco PRESO num vão fechado (entre os fios do fouet, dentro da alça).
# A lista é à mão porque brilho pintado também é branco puro: nas outras peças o vão fechado fica.
VAOS_BRANCOS = {
    "arquitetura-compasso", "arquitetura-esquadro", "arquitetura-pendente", "arquitetura-luminaria", "arquitetura-chave",
    "engenharia-grua", "engenharia-carrinho-de-mao", "engenharia-teodolito",
    "cozinha-sacola", "cozinha-colher-e-fouet", "cafebar-donut", "cafebar-cappuccino",
    "fitness-anilha", "fitness-kettlebell", "fitness-garrafa", "fitness-corda", "fitness-bolsa",
    "brasil-engradado", "brasil-mesa-de-bar", "brasil-costela-de-adao", "brasil-cafe-coado",
    "papelaria-clipe-prata", "papelaria-clipe-rosa", "papelaria-clipe-dourado", "papelaria-prendedor-preto",
    "papelaria-prendedor-rosa", "papelaria-alfinete", "papelaria-clipe-jacare",
    "rotina-matcha", "rotina-ecobag", "rotina-camera", "rotina-tulipas",
    "saude-estetoscopio", "saude-maleta", "direito-balanca", "direito-pasta",
    "beleza-tesoura-e-pente", "beleza-secador", "beleza-modelador", "beleza-cadeira",
    "verao-boia-flamingo", "verao-bolsa-de-praia",
    "nutricao-maca-com-fita", "nutricao-garrafa", "nutricao-cesta", "psicologia-planta", "psicologia-caderno-com-cha",
    "odonto-mascara-e-luvas", "fisio-tapete", "fisio-faixa-elastica", "fisio-halteres", "fisio-maca",
    "imoveis-chaves", "imoveis-placa", "pet-estetoscopio", "pet-guia-e-coleira", "educacao-mochila",
    "moda-bolsa", "moda-arara", "moda-sacola", "moda-linha-e-tesoura", "eventos-ring-light", "eventos-baloes",
}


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


BRANCO_ANEL = 250  # o anel de adesivo é branco puro (254 ou 255 nos três canais); branco pintado é
                   # amarelado e manchado (canal mais baixo até uns 243), por isso o corte fica entre os dois


LIMITE_ILHOTA = 1500


def tirar_anel(dentro, pedaco, vaos=False):
    """Tira o anel branco de adesivo de uma peça e devolve (opacidade, cor) sem ele.
    O anel é branco PURO e liso; chapéu de chef, jaleco, dente, papel e prato são brancos PINTADOS
    (aquarela amarelada), então não entram. O que sai:
      1. a casca de fora (3 px), que é a mistura do anel com o fundo cinza da folha;
      2. todo branco puro ligado a essa casca (o anel inteiro, por mais largo que fique num canto);
      3. branco puro preso num vão fechado (entre os fios do fouet, dentro de uma alça), se for
         grande o bastante pra não ser brilho pintado.
    Na beirada que sobra, o pixel é mistura de branco com o traço da peça: a conta desfaz a mistura
    (a cor volta a ser a do traço e o branco vira transparência), então não fica halo nem serrilhado."""
    pmn, pmx = pedaco.min(axis=2), pedaco.max(axis=2)
    puro = dentro & (pmn >= BRANCO_ANEL)
    casca = dentro & dilatar(~dentro, 3) & ((pmx - pmn) <= 26)
    fora = casca.copy()
    while True:
        mais = dilatar(fora, 1) & puro & ~fora
        if not mais.any():
            break
        fora |= mais
    # resto do anel que não é branco puro (o anel pega um tom perto de peça colorida e some do corte
    # de cima): ilhota clara, pequena e encostada no que já saiu. Mancha clara GRANDE é objeto branco
    # pintado (chapéu, papel, prato) e fica.
    claro = dentro & ~fora & (pmn >= 242) & ((pmx - pmn) <= 14)
    mapa, info = rotular(claro)
    borda_fora = dilatar(fora, 1)
    for rot, (area, x0, y0, x1, y1) in info.items():
        if area >= LIMITE_ILHOTA:
            continue
        zona = mapa[y0:y1, x0:x1] == rot
        if (zona & borda_fora[y0:y1, x0:x1]).any():
            fora[y0:y1, x0:x1] |= zona
    # vãos fechados de branco puro: só nas peças da lista (brilho pintado também é branco puro,
    # o globo de espelhos e o cloche furavam)
    if vaos:
        mapa, info = rotular(dentro & (pmn >= 246) & ~fora)
        for rot, (area, x0, y0, x1, y1) in info.items():
            if area < 60:
                continue
            fora[y0:y1, x0:x1] |= mapa[y0:y1, x0:x1] == rot
    fica = dentro & ~fora
    # farelo: pedacinho solto que é só resto claro do anel
    mapa, info = rotular(fica)
    for rot, (area, x0, y0, x1, y1) in info.items():
        zona = mapa[y0:y1, x0:x1] == rot
        if area < 40 or (area < 400 and float(pmn[y0:y1, x0:x1][zona].mean()) > 232):
            fica[y0:y1, x0:x1] &= ~zona
    # desfaz a mistura na beirada (2 px): observado = a * traço + (1 - a) * branco
    lum = pedaco.mean(axis=2)
    lum_fica = np.where(fica, lum, 255).astype(np.uint8)
    escuro = np.asarray(Image.fromarray(lum_fica).filter(ImageFilter.MinFilter(5))).astype(np.float32)
    beira = fica & dilatar(~fica, 2)
    a = np.clip((255.0 - lum) / np.maximum(255.0 - escuro, 1.0), 0, 1)
    # peça branca sem traço na beirada (o vizinho mais escuro ainda é claro): não dá pra desfazer, fica cheia
    a = np.where(escuro > 228, 1.0, a)
    a = np.where(a < 0.12, 0.0, a)
    alfa = np.where(beira, a, fica.astype(np.float32)).astype(np.float32)
    cor = pedaco.astype(np.float32)
    seguro = np.maximum(alfa, 0.12)[..., None]
    cor = np.where(beira[..., None], 255.0 - (255.0 - cor) / seguro, cor)
    return alfa, np.clip(cor, 0, 255).astype(np.int16)


def recortar_folha(caminho, modo, sem_vao=False, com_vaos=(), folga=0):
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
        cand = ((mx - mn) <= 34) & (mn >= fundo - 150) & (mx <= fundo + 10 + folga)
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
        if fundo - (60 if modo == "bordado" else 5) <= media <= fundo + 5 + folga:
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
    for indice, ((area, x0, y0, x1, y1), rot) in enumerate(ordem):
        a0, b0, a1, b1 = max(0, x0 - MARGEM), max(0, y0 - MARGEM), min(w, x1 + MARGEM), min(h, y1 + MARGEM)
        dentro = mapa[b0:b1, a0:a1] == rot
        pedaco = rgb[b0:b1, a0:a1].copy()
        pmn = mn[b0:b1, a0:a1]
        alfa = dentro.astype(np.float32)
        if modo == "borda":
            # Walter, 31/12/2026: "nao pode ter essa borda branca em todas... tem q ser opcional".
            # A peça passa a ser guardada SEM o anel branco de adesivo; a borda vira efeito desenhado
            # por código quando a pessoa liga (ver src/modules/figurinhas/nichos/borda.ts).
            alfa, pedaco = tirar_anel(dentro, pedaco, vaos=indice in com_vaos)
        else:
            # bordado: tira 1 px da beirada (resto de sombra) e amacia o corte
            dentro = ~dilatar(~dentro, 1)
            alfa = np.asarray(Image.fromarray((dentro * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8))).astype(np.float32) / 255
            alfa = np.where(dentro, alfa, alfa * 0.6)
        # pedaço de outra peça que tenha entrado na folga não vem junto
        alfa[(mapa[b0:b1, a0:a1] != rot) & (mapa[b0:b1, a0:a1] != 0)] = 0
        img = Image.fromarray(np.dstack([pedaco.astype(np.uint8), (alfa * 255).round().astype(np.uint8)]))
        # sem o anel a peça encolhe: recorta justo de novo, com 2 px de folga pra beirada macia
        cx = img.getchannel("A").getbbox()
        if cx:
            img = img.crop((max(0, cx[0] - 2), max(0, cx[1] - 2), min(img.width, cx[2] + 2), min(img.height, cx[3] + 2)))
        pecas.append(img)
    return pecas


def recortar_tecido(caminho):
    """Patch bordado fotografado sobre TECIDO cinza (Walter, 31/12/2026, quarta leva). O fundo tem a
    trama do tecido, então o modo "bordado" (que conta com fundo liso) não serve. Aqui a imagem é
    alisada antes: tecido e sombra são cinza sem cor, e a borda bordada do patch é creme (tem cor).
    O fundo sai a partir da borda da folha e para na borda creme; o miolo do patch não é tocado."""
    img = Image.open(caminho).convert("RGB")
    rgb = np.asarray(img).astype(np.int16)
    liso = np.asarray(img.filter(ImageFilter.GaussianBlur(2.2))).astype(np.int16)
    h, w, _ = rgb.shape
    mn, mx = liso.min(axis=2), liso.max(axis=2)
    cand = ((mx - mn) <= TECIDO_SAT) & (mn >= 105)
    mapa, info = rotular(cand)
    da_borda = set(np.unique(np.concatenate([mapa[0], mapa[-1], mapa[:, 0], mapa[:, -1]])).tolist()) - {0}
    frente = ~np.isin(mapa, list(da_borda))
    # tira farelo e fecha furinho: o patch é uma peça só, sem vão
    frente = dilatar(~dilatar(~frente, 3), 3)
    mapa, info = rotular(frente)
    # cada peça é o que cai na célula dela da grade 4x4 (pelo centro do pedaço): "duas velas" são dois
    # pedaços soltos na mesma célula
    celulas = {}
    for rot, (area, x0, y0, x1, y1) in info.items():
        if area > 3000:
            celulas.setdefault((min(3, int((y0 + y1) / 2 * 4 / h)), min(3, int((x0 + x1) / 2 * 4 / w))), []).append((rot, x0, y0, x1, y1))
    if len(celulas) != 16:
        raise SystemExit(f"{caminho}: esperava 16 células com patch, achei {len(celulas)}")
    pecas = []
    for chave in sorted(celulas):
        ps = celulas[chave]
        x0, y0, x1, y1 = min(q[1] for q in ps), min(q[2] for q in ps), max(q[3] for q in ps), max(q[4] for q in ps)
        a0, b0, a1, b1 = max(0, x0 - MARGEM), max(0, y0 - MARGEM), min(w, x1 + MARGEM), min(h, y1 + MARGEM)
        dentro = np.isin(mapa[b0:b1, a0:a1], [q[0] for q in ps])
        # preenche qualquer buraco de dentro (miolo cinza bordado que o alisamento deixou passar)
        mp, inf = rotular(~dentro)
        borda_local = set(np.unique(np.concatenate([mp[0], mp[-1], mp[:, 0], mp[:, -1]])).tolist()) - {0}
        # ...menos o vão que é fundo de verdade (liso e claro, como o da folha): entre a seta e as barras
        # do gráfico o fundo aparece, e fechado ali viraria uma mancha clara (Walter: "sem borda branca po")
        dentro = ~np.isin(mp, list(borda_local))
        bruto = rgb[b0:b1, a0:a1].min(axis=2)
        mv, iv = rotular(cand[b0:b1, a0:a1] & dentro)
        for r2, (ar, c0, d0, c1, d1) in iv.items():
            if ar < 300:
                continue
            miolo = ~dilatar(~(mv == r2), 3)
            gr = float(np.abs(bruto - liso[b0:b1, a0:a1].min(axis=2))[miolo].mean()) if miolo.any() else 99
            # bordado tem textura de fio (fica acima de 15); fundo de folha é liso, mesmo com sombra (fica abaixo de 7)
            if gr <= 9:
                dentro &= ~dilatar(mv == r2, 2)
        dentro = ~dilatar(~dentro, 2)
        alfa = np.asarray(Image.fromarray((dentro * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.9))).astype(np.float32) / 255
        alfa = np.where(dentro, alfa, alfa * 0.5)
        pecas.append(Image.fromarray(np.dstack([rgb[b0:b1, a0:a1].astype(np.uint8), (alfa * 255).round().astype(np.uint8)])))
    return pecas


TECIDO_SAT = 13  # até aqui é cinza de tecido ou de sombra; a linha creme da borda do patch passa disso


def recortar_traco(caminho):
    """Folha SEM anel branco (Walter, 31/12/2026, quarta leva): peça de traço escuro por fora, fundo
    cinza claro liso. O fundo sai a partir da borda da folha; o branco de olho, dente, luva e tênis é
    fechado pelo traço, então fica opaco. Cada pedaço solto vai pra célula da grade 4x4 em que cai o
    centro dele (carinha e par de pernas são vários pedaços)."""
    rgb = np.asarray(Image.open(caminho).convert("RGB")).astype(np.int16)
    h, w, _ = rgb.shape
    mn, mx = rgb.min(axis=2), rgb.max(axis=2)
    # o fundo clareia e escurece de leve ao longo da folha: o tom é medido por região (borrão largo do
    # que parece fundo), não um número só
    plano = ((mx - mn) <= 9) & (mn >= 185)
    cz = Image.fromarray(np.where(plano, mn, 0).astype(np.uint8)).filter(ImageFilter.GaussianBlur(40))
    peso = Image.fromarray((plano * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(40))
    local = np.asarray(cz).astype(np.float32) / np.maximum(np.asarray(peso).astype(np.float32) / 255, 0.05)
    # folga larga pro lado escuro (a folha das carinhas tem manchas de fundo mais escuro) e teto em 246:
    # o branco de olho e de dente passa de 248, então nunca entra, mesmo se o traço tiver uma fresta
    cand = ((mx - mn) <= 12) & (mn >= local - 22) & (mn <= np.minimum(local + 14, 246))
    mapa, info = rotular(cand)
    da_borda = set(np.unique(np.concatenate([mapa[0], mapa[-1], mapa[:, 0], mapa[:, -1]])).tolist()) - {0}
    apagado = np.isin(mapa, list(da_borda))
    # vão fechado (entre o braço e o corpo, entre as pernas): fundo liso que a borda não alcança.
    # Só sai se for bem do tom do fundo e liso; branco de olho e de luva é mais claro que isso.
    for rot, (area, x0, y0, x1, y1) in info.items():
        if rot in da_borda or area < 120:
            continue
        zona = mapa[y0:y1, x0:x1] == rot
        v = mn[y0:y1, x0:x1][zona].astype(np.float32)
        if abs(float(v.mean()) - float(local[y0:y1, x0:x1][zona].mean())) <= 6 and float(v.std()) <= 3.5:
            apagado[y0:y1, x0:x1] |= zona
    # come 1 px pra dentro: a beirada é mistura do traço com o fundo
    fica = ~apagado
    lum = rgb.mean(axis=2).astype(np.float32)
    beira = fica & dilatar(apagado, 2)
    escuro = np.asarray(Image.fromarray(np.where(fica, lum, 255).astype(np.uint8)).filter(ImageFilter.MinFilter(5))).astype(np.float32)
    # observado = a * traço + (1 - a) * fundo: desfaz a mistura, a cor volta a ser a do traço
    a = np.clip((local - lum) / np.maximum(local - escuro, 1.0), 0, 1)
    a = np.where(escuro > local - 30, 1.0, a)  # beirada clara sem traço (brilho, vapor): fica cheia
    a = np.where(a < 0.15, 0.0, a)
    alfa = np.where(beira, a, fica.astype(np.float32)).astype(np.float32)
    seguro = np.maximum(alfa, 0.15)[..., None]
    cor = rgb.astype(np.float32)
    cor = np.where(beira[..., None], local[..., None] - (local[..., None] - cor) / seguro, cor)
    cor = np.clip(cor, 0, 255).astype(np.uint8)
    # pedaços por célula
    mapa, info = rotular(alfa > 0)
    cw, ch = w / 4, h / 4
    caixas = [None] * 16
    dono = np.zeros(max(info) + 1 if info else 1, np.int32) - 1
    for rot, (area, x0, y0, x1, y1) in info.items():
        if area < 30:
            continue
        i = min(3, int(((y0 + y1) / 2) // ch)) * 4 + min(3, int(((x0 + x1) / 2) // cw))
        dono[rot] = i
        c = caixas[i]
        caixas[i] = [x0, y0, x1, y1] if c is None else [min(c[0], x0), min(c[1], y0), max(c[2], x1), max(c[3], y1)]
    celula = dono[mapa]
    celula[mapa == 0] = -1
    pecas = []
    for i, c in enumerate(caixas):
        if c is None:
            raise SystemExit(f"{caminho}: célula {i} vazia")
        x0, y0, x1, y1 = max(0, c[0] - 2), max(0, c[1] - 2), min(w, c[2] + 2), min(h, c[3] + 2)
        al = np.where(celula[y0:y1, x0:x1] == i, alfa[y0:y1, x0:x1], 0)
        pecas.append(Image.fromarray(np.dstack([cor[y0:y1, x0:x1], (al * 255).round().astype(np.uint8)])))
    return pecas


def redimensionar(img, lado):
    # peça pequena na folha (carinha, par de pernas) não é ampliada: seria só peso
    k = min(1.0, lado / max(img.size))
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
        pecas = recortar_tecido(caminho) if modo == "tecido" else recortar_traco(caminho) if modo == "traco" else recortar_folha(caminho, modo, folha in SEM_VAO, {i for i, n in enumerate(nomes) if n and (f"{prefixo}-{n}" if prefixo else n) in VAOS_BRANCOS}, FOLGA_FUNDO.get(folha, 0))
        for peca, nome in zip(pecas, nomes):
            if not nome:
                continue
            arq = f"{prefixo}-{nome}.webp" if prefixo else f"{nome}.webp"
            # quarta leva: traço chapado comprime melhor que aquarela, então o alvo é menor (a pasta tem teto de 14 MB)
            kb, q = salvar(redimensionar(peca, LADO if modo in ("borda", "bordado") else 440), os.path.join(saida, arq), ALVO_KB if modo in ("borda", "bordado") else 26)
            kbm, _ = salvar(redimensionar(peca, LADO_MINI), os.path.join(saida, "mini", arq), 9, 78)
            total += kb
            total_mini += kbm
            n += 1
            print(f"{arq:36s} origem {peca.width}x{peca.height}  {kb:5.1f} KB (q{q})  mini {kbm:4.1f} KB")
    print(f"{n} peças: {total / 1024:.2f} MB + miniaturas {total_mini / 1024:.2f} MB = {(total + total_mini) / 1024:.2f} MB")


if __name__ == "__main__":
    main()

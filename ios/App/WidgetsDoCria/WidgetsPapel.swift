import WidgetKit
import SwiftUI
import AppIntents

// WIDGETS POR PAPEL (Walter, 29/11/2026: "Aprovado, pode codar"). Mockup em
// https://claude.ai/artifact/3bGmoaMqB37attEFHUKeYN. Social mídia vê tudo de
// todos os clientes, com o nome do cliente em cada linha; prestador vê o que
// entregar, pra quem e quando; criador ganha a sequência de semanas. Tocar
// numa linha abre aquele item. Quem tem dois papéis escolhe no widget "Hoje no
// Cria" qual mostrar.

// MARK: Escolha de papel (iPhone e iPad)

struct EscolhaDePapel: WidgetConfigurationIntent {
    static var title: LocalizedStringResource = "Papel"
    static var description = IntentDescription("Qual papel este widget mostra.")
    @Parameter(title: "Mostrar", default: .automatico) var papel: PapelEscolhido
}

struct ProvedorComPapel: AppIntentTimelineProvider {
    func placeholder(in context: Context) -> Entrada { Provedor.exemplo() }
    func snapshot(for configuration: EscolhaDePapel, in context: Context) async -> Entrada {
        context.isPreview ? exemplo(configuration.papel) : comPapel(entrada(Date(), lerRetrato()), configuration.papel)
    }
    func timeline(for configuration: EscolhaDePapel, in context: Context) async -> Timeline<Entrada> {
        let r = lerRetrato()
        return Timeline(entries: momentosDoRetrato(r).map { comPapel(entrada($0, r), configuration.papel) }, policy: .atEnd)
    }
    func comPapel(_ e: Entrada, _ p: PapelEscolhido) -> Entrada {
        var x = e
        if p != .automatico { x.papel = p.rawValue }
        return x
    }
    func exemplo(_ p: PapelEscolhido) -> Entrada {
        var e = Provedor.exemplo()
        e.papel = p == .automatico ? "criador" : p.rawValue
        return e
    }
}

extension Provedor {
    // Exemplo da galeria com os três papéis preenchidos.
    static func exemplo() -> Entrada {
        let social = DadosSocial(
            aprovacoes: 4, revisar: 2, saemHoje: 5,
            maisAntiga: MaisAntiga(cliente: "Studio Bela", dias: 2),
            itens: [
                ItemComCliente(cliente: "Studio Bela", texto: "Aprovação parada há 2 dias", rota: "/", hora: nil),
                ItemComCliente(cliente: "Padaria Pão Quente", texto: "Entrega da Ana pra revisar", rota: "/", hora: nil),
                ItemComCliente(cliente: "Clínica Sorriso", texto: "Reels sai às 18h", rota: "/", hora: nil),
            ],
            captacao: Captacao(quando: "Amanhã · 9h", cliente: "Padaria Pão Quente", onde: "Loja do Centro", rota: "/"),
            agenda: [
                ItemComCliente(cliente: "Clínica Sorriso", texto: "Reunião de pauta", rota: "/", hora: "10h"),
                ItemComCliente(cliente: "Studio Bela", texto: "Carrossel sai", rota: "/", hora: "14h"),
            ],
            clientes: [], erros: 1, comParceiros: 6, atrasadasParceiros: 1)
        let prestador = DadosPrestador(
            proxima: Entrega(quando: "Hoje · 18h", titulo: "Carrossel Black Friday", cliente: "Padaria Pão Quente", rota: "/"),
            semana: [
                Demanda(dia: "Hoje", cliente: "Padaria Pão Quente", titulo: "Carrossel", status: "fazendo", rota: "/"),
                Demanda(dia: "Hoje", cliente: "Studio Bela", titulo: "Capa", status: "ajuste", rota: "/"),
                Demanda(dia: "Ter", cliente: "Clínica Sorriso", titulo: "Reels", status: "nova", rota: "/"),
            ],
            receber: AReceber(valor: "R$ 1.240", pecas: 3, quando: "dia 5"),
            hoje: 2, ajustes: 1, novas: 2, atrasadas: 0)
        let r = Retrato(logado: true, dia: nil, hoje: nil, porDia: nil, qtdHoje: nil, meta: Meta(feitos: 2, total: 4), semana: nil,
                        papel: "criador", papeis: ["criador"], sequencia: Sequencia(semanas: 5, recorde: 7),
                        social: social, prestador: prestador)
        var e = Entrada(date: Date(), logado: true,
                       post: PostDoDia(id: "", titulo: "3 erros que travam seu Reels", formato: "Reels", status: "Produzindo", hora: "18h", rede: "Instagram"),
                       meta: Meta(feitos: 2, total: 4),
                       semana: ["feito", "vazio", "feito", "hoje", "marcado", "vazio", "vazio"].enumerated().map { DiaDaSemana(letra: ["S", "T", "Q", "Q", "S", "S", "D"][$0.offset], estado: $0.element, qtd: $0.offset == 4 ? 2 : 1) },
                       hojeIndice: 3, retrato: r, papel: "criador")
        e.hojeIso = isoDoDia(Date())
        e.qtdHoje = 1
        e.horaBoa = "19h"
        e.depois = [
            ProximoPost(id: "", titulo: "Bastidores da gravação", formato: "Stories", status: "Planejamento", hora: "10h", rede: "Instagram", dia: "2999-01-01", min: 600),
            ProximoPost(id: "", titulo: "Como eu planejo a semana", formato: "Vídeo", status: "Ideia", hora: nil, rede: "YouTube", dia: "2999-01-02", min: nil),
        ]
        return e
    }
}

// MARK: Pedaços

struct NumeroCaixa: View {
    let numero: Int; let texto: String; var destaque = false
    var body: some View {
        VStack(alignment: .leading, spacing: 1) {
            Text("\(numero)").titulo(24).foregroundStyle(destaque ? Cor.laranja : Cor.tinta)
            Text(texto).texto(10.5).foregroundStyle(Cor.cinza).lineLimit(2).minimumScaleFactor(0.85).multilineTextAlignment(.leading)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .padding(.horizontal, 9).padding(.vertical, 7)
        .background(FundoDeForma(forma: RoundedRectangle(cornerRadius: 12), cor: Cor.caixa))
    }
}

struct ClienteChip: View {
    let nome: String
    var body: some View {
        // Nome de cliente some com o iPhone bloqueado (Walter, 29/12/2026).
        Text(nome).texto(10.5, 700).lineLimit(1).privacySensitive()
            .foregroundStyle(Cor.azul).padding(.horizontal, 7).padding(.vertical, 2)
            .background(FundoDeForma(forma: Capsule(), cor: Cor.azulClaro))
    }
}

struct LinhaCliente: View {
    let item: ItemComCliente
    /// O próximo da agenda fica com a hora em laranja (29/12/2026).
    var proximo = false
    var body: some View {
        Link(destination: Endereco.rota(item.rota)) {
            HStack(spacing: 7) {
                if let h = item.hora { Text(h).texto(12, 700).foregroundStyle(proximo ? Cor.laranja : Cor.tinta).frame(width: 38, alignment: .leading).lineLimit(1).minimumScaleFactor(0.8) }
                ClienteChip(nome: item.cliente).layoutPriority(1)
                Text(item.texto).texto(12).foregroundStyle(Cor.tinta).lineLimit(1)
                Spacer(minLength: 0)
            }
            .padding(.vertical, 4)
            .overlay(alignment: .top) { Rectangle().fill(Cor.apagado).frame(height: 1) }
        }
    }
}

struct SemDados: View {
    let icone: String; let titulo: String; let texto: String
    /// Fora da conta, o convite é entrar (29/12/2026).
    var logado = true
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Rotulo(icone: icone, texto: titulo)
            Text(logado ? texto : "Entre no Cria pra ver aqui.").titulo(15).foregroundStyle(Cor.tinta).lineLimit(4).minimumScaleFactor(0.8)
            Spacer(minLength: 0)
        }.frame(maxWidth: .infinity, alignment: .leading)
    }
}

/// Aviso de retrato velho: o app não foi aberto hoje, então o que é "de hoje"
/// (agenda, posts que saem) pode ter mudado.
struct AvisoVelho: View {
    var body: some View {
        Chip(texto: "Abra o Cria pra atualizar", fundo: Cor.amareloClaro, cor: Cor.amareloTexto)
    }
}

/// Linha do "A seguir" do criador: quando, título e rede. Tocar abre o post.
struct LinhaProximo: View {
    let p: ProximoPost; let hojeIso: String
    var body: some View {
        Link(destination: p.id.isEmpty ? Endereco.postDeHoje : Endereco.rota("/app/criando?post=\(p.id)")) {
            HStack(spacing: 7) {
                Text([rotuloDoDia(p.dia, hojeIso), p.hora].compactMap { $0 }.joined(separator: " "))
                    .texto(12, 700).foregroundStyle(Cor.tinta).frame(width: 82, alignment: .leading).lineLimit(1).minimumScaleFactor(0.8)
                Text(p.titulo).texto(12).foregroundStyle(Cor.tinta).lineLimit(1)
                Spacer(minLength: 2)
                Chip(texto: p.rede ?? p.formato, fundo: Cor.laranjaClaro, cor: Cor.laranja)
            }
            .padding(.vertical, 4)
            .overlay(alignment: .top) { Rectangle().fill(Cor.apagado).frame(height: 1) }
        }
    }
}

/// Os números da social mídia, na ordem do que mais pede atenção. Cada widget
/// pega quantos cabem.
struct NumeroSocial { let n: Int; let texto: String; let curto: String; let destaque: Bool; let destino: URL }

func numerosDaSocial(_ s: DadosSocial, velho: Bool) -> [NumeroSocial] {
    var lista: [NumeroSocial] = []
    if let n = s.erros, n > 0 {
        lista.append(NumeroSocial(n: n, texto: "com erro ao publicar", curto: "com erro", destaque: true, destino: Endereco.rota("/socialmidia/criapost")))
    }
    lista.append(NumeroSocial(n: s.aprovacoes, texto: "aprovações paradas", curto: "aprovações paradas", destaque: s.aprovacoes > 0, destino: Endereco.atalho("aprovacoes")))
    lista.append(NumeroSocial(n: s.revisar, texto: "entregas pra revisar", curto: "pra revisar", destaque: false, destino: Endereco.atalho("entregas-revisar")))
    // "Saem hoje" só vale no dia do retrato.
    if !velho {
        lista.append(NumeroSocial(n: s.saemHoje, texto: "posts saem hoje", curto: "saem hoje", destaque: false, destino: Endereco.atalho("agenda")))
    }
    if let n = s.comParceiros {
        let atraso = s.atrasadasParceiros ?? 0
        lista.append(NumeroSocial(n: n, texto: atraso > 0 ? "com parceiros, \(atraso) em atraso" : "peças com parceiros", curto: "com parceiros",
                                  destaque: atraso > 0, destino: Endereco.atalho("entregas-revisar")))
    }
    return lista
}

func corDoStatus(_ s: String) -> (Color, Color, String) {
    switch s {
    case "fazendo": return (Cor.amareloClaro, Cor.amareloTexto, "Fazendo")
    case "ajuste": return (Cor.laranjaClaro, Cor.laranja, "Ajuste")
    case "aprovada": return (Cor.verdeClaro, Cor.verde, "Aprovada")
    case "entregue": return (Cor.apagado, Cor.cinza, "Entregue")
    default: return (Cor.azulClaro, Cor.azul, "Nova")
    }
}

// MARK: Hoje no Cria (escolhe o papel)

struct HojeView: View {
    let e: Entrada
    @Environment(\.widgetFamily) var familia
    var body: some View {
        Group {
            if !e.logado { SemLogin() }
            else if e.papel == "social" { OperacaoConteudo(e: e) }
            else if e.papel == "prestador" { DemandasConteudo(e: e) }
            else if familia == .systemLarge || familia == .systemExtraLarge {
                // Walter, 29/12/2026: o grande do criador ganhou o "A seguir"
                // (os próximos posts, com dia, hora e rede) e três botões de ação.
                VStack(alignment: .leading, spacing: 9) {
                    PostDeHojeView(e: e).medio.frame(height: 100)
                    Rectangle().fill(Cor.apagado).frame(height: 1)
                    Link(destination: Endereco.atalho("sai-hoje")) { SemanaView(e: e).dias }
                    Rectangle().fill(Cor.apagado).frame(height: 1)
                    Rotulo(icone: "lista", texto: "A seguir", cor: Cor.cinza)
                    if e.depois.isEmpty {
                        Text("Nada mais marcado. Que tal planejar os próximos dias?").texto(12.5, 600).foregroundStyle(Cor.cinza).lineLimit(2)
                    } else {
                        VStack(spacing: 0) { ForEach(Array(e.depois.prefix(2).enumerated()), id: \.offset) { LinhaProximo(p: $0.element, hojeIso: e.hojeIso) } }
                    }
                    Spacer(minLength: 0)
                    HStack(spacing: 6) {
                        BotaoAcao(icone: "mais", texto: "Nova ideia", destino: Endereco.novaIdeia, cheio: true, largo: true)
                        BotaoAcao(icone: "mic", texto: "Falar", destino: Endereco.ideiaPorVoz, largo: true)
                        BotaoAcao(icone: "video", texto: "Prompter", destino: Endereco.atalho("prompter"), largo: true)
                    }
                }
            }
            else if familia == .systemMedium { PostDeHojeView(e: e).medio }
            else if let p = e.post { PostDeHojeView(e: e).pequeno(p) }
            else { DiaLivre() }
        }
        .widgetURL(urlPadrao)
        .moldura(Cor.creme)
    }
    var urlPadrao: URL {
        if !e.logado { return Endereco.inicio }
        switch e.papel {
        case "social": return Endereco.atalho("aprovacoes")
        case "prestador": return Endereco.atalho("minhas-demandas")
        default: return urlDoPost(e)
        }
    }
}

struct HojeWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "HojeNoCria", intent: EscolhaDePapel.self, provider: ProvedorComPapel()) { HojeView(e: $0) }
            .configurationDisplayName("Hoje no Cria")
            .description("O seu dia no papel que você usa: criador, social mídia ou prestador. No grande, os próximos posts e botões de ação.")
            .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .systemExtraLarge])
    }
}

// MARK: Social mídia · Hoje na operação

struct OperacaoConteudo: View {
    let e: Entrada
    @Environment(\.widgetFamily) var familia
    var body: some View {
        if let s = e.retrato?.social {
            // Walter, 29/12/2026: erro ao publicar vem na frente; entram as peças
            // na mão dos parceiros; cada caixa abre a sua tela.
            let numeros = numerosDaSocial(s, velho: e.velho)
            VStack(alignment: .leading, spacing: 8) {
                HStack {
                    Rotulo(icone: "caixa", texto: "Hoje na operação")
                    Spacer(minLength: 0)
                    if e.velho && familia != .systemSmall { AvisoVelho() }
                }
                if familia == .systemSmall {
                    VStack(alignment: .leading, spacing: 4) {
                        ForEach(Array(numeros.prefix(3).enumerated()), id: \.offset) { linhaNumero($0.element.n, $0.element.curto, destaque: $0.element.destaque) }
                    }
                    Spacer(minLength: 0)
                } else {
                    // Caixas da mesma altura, mesmo com rótulo de uma ou duas linhas.
                    HStack(spacing: 7) {
                        ForEach(Array(numeros.prefix(familia == .systemMedium ? 3 : 4).enumerated()), id: \.offset) { _, x in
                            Link(destination: x.destino) { NumeroCaixa(numero: x.n, texto: x.texto, destaque: x.destaque) }
                        }
                    }.fixedSize(horizontal: false, vertical: true)
                    let n = familia == .systemMedium ? 1 : familia == .systemExtraLarge ? 9 : 5
                    if s.itens.isEmpty {
                        Text("Nada parado. Bom dia de trabalho!").texto(13, 600).foregroundStyle(Cor.cinza)
                    } else {
                        VStack(spacing: 0) { ForEach(Array(s.itens.prefix(n).enumerated()), id: \.offset) { LinhaCliente(item: $0.element) } }
                    }
                    Spacer(minLength: 0)
                }
            }.frame(maxWidth: .infinity, alignment: .leading)
        } else {
            SemDados(icone: "caixa", titulo: "Hoje na operação", texto: "Pra quem cuida de clientes no Cria. Entre como social mídia pra ver aqui.", logado: e.logado)
        }
    }
    func linhaNumero(_ n: Int, _ t: String, destaque: Bool = false) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: 5) {
            Text("\(n)").titulo(22).foregroundStyle(destaque && n > 0 ? Cor.laranja : Cor.tinta)
            Text(t).texto(11.5).foregroundStyle(Cor.cinza).lineLimit(1)
        }
    }
}

struct AprovacoesView: View {
    let e: Entrada
    @Environment(\.widgetFamily) var familia
    var body: some View {
        let s = e.retrato?.social
        Group {
            switch familia {
            case .accessoryCircular:
                VStack(spacing: 0) {
                    Text("\(s?.aprovacoes ?? 0)").titulo(20).widgetAccentable()
                    Text("aprovar").texto(9)
                }
            case .accessoryRectangular:
                VStack(alignment: .leading, spacing: 1) {
                    HStack(spacing: 4) {
                        Icone(nome: "check", tamanho: 11)
                        Text(s.map { "\($0.aprovacoes) esperando cliente" } ?? "Esperando cliente").texto(11, 700).lineLimit(1)
                    }.widgetAccentable()
                    if let m = s?.maisAntiga {
                        // O nome do cliente some com o iPhone bloqueado (29/12/2026).
                        Text(m.cliente).titulo(15).lineLimit(1).privacySensitive()
                        Text(m.dias > 0 ? "a mais antiga, há \(m.dias) \(m.dias == 1 ? "dia" : "dias")" : "a mais antiga, de hoje").texto(11.5).lineLimit(1)
                    } else {
                        Text(!e.logado ? "Entre no Cria" : s == nil ? "Entre como social mídia" : "Nenhuma aprovação parada").titulo(15).lineLimit(2)
                    }
                }.frame(maxWidth: .infinity, alignment: .leading)
            default:
                if let s {
                    VStack(alignment: .leading, spacing: 4) {
                        Rotulo(icone: "check", texto: "Aprovações")
                        Spacer(minLength: 0)
                        Text("\(s.aprovacoes)").titulo(38).foregroundStyle(s.aprovacoes > 0 ? Cor.laranja : Cor.tinta).widgetAccentable()
                        if let m = s.maisAntiga {
                            // Há quantos dias a mais antiga espera: é o que faz cobrar (29/12/2026).
                            Text(m.dias > 0 ? "a mais antiga há \(m.dias) \(m.dias == 1 ? "dia" : "dias")" : "esperando o cliente")
                                .texto(11.5).foregroundStyle(Cor.cinza).lineLimit(1).minimumScaleFactor(0.85)
                            ClienteChip(nome: m.cliente)
                        } else {
                            Text("Tudo aprovado. Nada parado com cliente.").texto(11.5).foregroundStyle(Cor.cinza).lineLimit(2)
                        }
                    }.frame(maxWidth: .infinity, alignment: .leading)
                } else {
                    SemDados(icone: "check", titulo: "Aprovações", texto: "Pra quem cuida de clientes no Cria.", logado: e.logado)
                }
            }
        }
        .widgetURL(e.logado ? Endereco.atalho("aprovacoes") : Endereco.inicio)
        .moldura(familia == .systemSmall ? Cor.creme : Color.clear)
    }
}

struct AprovacoesWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "AprovacoesSocial", provider: Provedor()) { AprovacoesView(e: $0) }
            .configurationDisplayName("Aprovações")
            .description("Quantos posts esperam o cliente aprovar, de todos os clientes.")
            .supportedFamilies([.systemSmall, .accessoryCircular, .accessoryRectangular])
    }
}

struct RevisarView: View {
    let e: Entrada
    var body: some View {
        VStack(spacing: 0) {
            Text("\(e.retrato?.social?.revisar ?? 0)").titulo(20).widgetAccentable()
            Text("revisar").texto(9)
        }
        .widgetURL(Endereco.atalho("entregas-revisar"))
        .moldura(Color.clear)
    }
}

struct RevisarWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "EntregasRevisar", provider: Provedor()) { RevisarView(e: $0) }
            .configurationDisplayName("Entregas pra revisar")
            .description("Entregas dos prestadores esperando a sua revisão.")
            .supportedFamilies([.accessoryCircular])
    }
}

/// Rótulo de "quando" recalculado no dia da entrada (29/12/2026): antes o
/// "Hoje · 18h" vinha pronto do retrato e ficava errado depois da meia-noite.
/// Devolve nil quando o dia já passou.
func quandoDe(_ dia: String?, _ hora: String?, _ pronto: String, _ e: Entrada) -> String? {
    guard let dia, !e.hojeIso.isEmpty else { return pronto }
    if dia < e.hojeIso { return nil }
    return [rotuloDoDia(dia, e.hojeIso), hora].compactMap { $0 }.joined(separator: " · ")
}

struct CaptacaoView: View {
    let e: Entrada
    @Environment(\.widgetFamily) var familia
    var body: some View {
        let c = e.retrato?.social?.captacao
        // Captação que já passou não é mais "a próxima".
        let quando = c.flatMap { quandoDe($0.dia, $0.hora, $0.quando, e) }
        Group {
            if familia == .accessoryRectangular {
                VStack(alignment: .leading, spacing: 1) {
                    HStack(spacing: 4) { Icone(nome: "video", tamanho: 11); Text("Próxima captação").texto(11, 700) }.widgetAccentable()
                    if let c, let quando {
                        Text(quando).titulo(15).lineLimit(1)
                        Text(c.cliente).texto(11.5, 600).lineLimit(1).privacySensitive()
                    } else {
                        Text(e.logado ? "Nenhuma marcada" : "Entre no Cria").titulo(15).lineLimit(2)
                    }
                }.frame(maxWidth: .infinity, alignment: .leading)
            } else if let c, let quando {
                VStack(alignment: .leading, spacing: 4) {
                    Rotulo(icone: "video", texto: "Próxima captação")
                    Spacer(minLength: 0)
                    Text(quando).titulo(19).foregroundStyle(Cor.tinta).lineLimit(1).minimumScaleFactor(0.8)
                    Text(c.cliente).texto(12.5, 700).foregroundStyle(Cor.tinta).lineLimit(2).privacySensitive()
                    if let onde = c.onde { Text(onde).texto(11.5).foregroundStyle(Cor.cinza).lineLimit(1).privacySensitive() }
                }.frame(maxWidth: .infinity, alignment: .leading)
            } else {
                SemDados(icone: "video", titulo: "Próxima captação",
                         texto: e.retrato?.social == nil ? "Pra quem cuida de clientes no Cria." : "Nenhuma captação marcada. Toque pra abrir a agenda.", logado: e.logado)
            }
        }
        .widgetURL(!e.logado ? Endereco.inicio : c.map { Endereco.rota($0.rota) } ?? Endereco.atalho("agenda"))
        .moldura(familia == .systemSmall ? Cor.creme : Color.clear)
    }
}

struct CaptacaoWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "ProximaCaptacao", provider: Provedor()) { CaptacaoView(e: $0) }
            .configurationDisplayName("Próxima captação")
            .description("A próxima gravação marcada, com o cliente e o lugar.")
            .supportedFamilies([.systemSmall, .accessoryRectangular])
    }
}

struct AgendaView: View {
    let e: Entrada
    @Environment(\.widgetFamily) var familia
    var body: some View {
        let s = e.retrato?.social
        // Walter, 29/12/2026: o que já passou sai da lista e o próximo ganha
        // destaque, sem abrir o app. Item sem horário fica até o fim do dia.
        let todos = s?.agenda ?? []
        let aVir = e.velho ? [] : todos.filter { ($0.min ?? Int.max) >= e.minAgora }
        Group {
            if familia == .accessoryRectangular {
                VStack(alignment: .leading, spacing: 1) {
                    HStack(spacing: 4) {
                        Icone(nome: "calendario", tamanho: 11)
                        Text(aVir.isEmpty ? "Agenda de hoje" : "Agenda · \(aVir.count == 1 ? "falta 1" : "faltam \(aVir.count)")").texto(11, 700).lineLimit(1)
                    }.widgetAccentable()
                    ForEach(Array(aVir.prefix(2).enumerated()), id: \.offset) { _, i in
                        Text("\(i.hora.map { "\($0) " } ?? "")\(i.cliente) · \(i.texto)").texto(12, 600).lineLimit(1).privacySensitive()
                    }
                    if aVir.isEmpty {
                        Text(!e.logado ? "Entre no Cria" : e.velho ? "Abra o Cria pra ver" : todos.isEmpty ? "Nada marcado hoje" : "Tudo feito por hoje").titulo(15).lineLimit(1)
                    }
                }.frame(maxWidth: .infinity, alignment: .leading)
            } else if s != nil {
                VStack(alignment: .leading, spacing: 6) {
                    HStack {
                        Rotulo(icone: "calendario", texto: aVir.isEmpty ? "Agenda de hoje" : "Agenda de hoje · \(aVir.count == 1 ? "falta 1" : "faltam \(aVir.count)")")
                        Spacer(minLength: 0)
                        BotaoAcao(icone: "mais", texto: "Tarefa", destino: Endereco.atalho("nova-tarefa"))
                    }
                    if e.velho {
                        Text("A agenda é de outro dia. Abra o Cria pra ver a de hoje.").texto(13, 600).foregroundStyle(Cor.cinza).lineLimit(2)
                    } else if todos.isEmpty {
                        Text("Nada marcado hoje. Que tal adiantar a semana?").texto(13, 600).foregroundStyle(Cor.cinza).lineLimit(2)
                    } else if aVir.isEmpty {
                        Text("Tudo feito por hoje. \(todos.count) \(todos.count == 1 ? "item cumprido" : "itens cumpridos").").texto(13, 600).foregroundStyle(Cor.cinza).lineLimit(2)
                    } else {
                        VStack(spacing: 0) {
                            ForEach(Array(aVir.prefix(familia == .systemMedium ? 3 : 8).enumerated()), id: \.offset) {
                                LinhaCliente(item: $0.element, proximo: $0.offset == 0 && $0.element.min != nil)
                            }
                        }
                    }
                    Spacer(minLength: 0)
                }.frame(maxWidth: .infinity, alignment: .leading)
            } else {
                SemDados(icone: "calendario", titulo: "Agenda de hoje", texto: "Pra quem cuida de clientes no Cria.", logado: e.logado)
            }
        }
        .widgetURL(e.logado ? Endereco.atalho("agenda") : Endereco.inicio)
        .moldura(familia == .accessoryRectangular ? Color.clear : Cor.creme)
    }
}

struct AgendaWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "AgendaDeHoje", provider: Provedor()) { AgendaView(e: $0) }
            .configurationDisplayName("Agenda de hoje")
            .description("O que ainda falta hoje, com o cliente de cada item. O que já passou sai da lista.")
            .supportedFamilies([.systemMedium, .systemLarge, .accessoryRectangular])
    }
}

// MARK: Prestador

/// Demanda com o rótulo do dia recalculado no dia da entrada (29/12/2026).
func diaDaDemanda(_ d: Demanda, _ e: Entrada) -> String {
    guard let iso = d.diaIso, !e.hojeIso.isEmpty else { return d.dia }
    return iso < e.hojeIso ? "Atraso" : rotuloDoDia(iso, e.hojeIso)
}

func abertas(_ p: DadosPrestador) -> [Demanda] { p.semana.filter { $0.status != "entregue" && $0.status != "aprovada" } }

/// Quantas peças são pra hoje e quantas passaram do prazo, contadas na hora da
/// entrada quando o retrato traz o dia de cada uma.
func contasDoPrestador(_ p: DadosPrestador, _ e: Entrada) -> (hoje: Int, atrasadas: Int) {
    let lista = abertas(p)
    guard lista.contains(where: { $0.diaIso != nil }), !e.hojeIso.isEmpty else { return (p.hoje, p.atrasadas ?? 0) }
    return (lista.filter { $0.diaIso == e.hojeIso }.count, lista.filter { ($0.diaIso ?? "9999") < e.hojeIso }.count)
}

struct DemandasConteudo: View {
    let e: Entrada
    @Environment(\.widgetFamily) var familia
    var body: some View {
        if let p = e.retrato?.prestador {
            if familia == .systemSmall {
                ProximaEntregaConteudo(p: p, e: e)
            } else {
                let contas = contasDoPrestador(p, e)
                VStack(alignment: .leading, spacing: 6) {
                    HStack(spacing: 4) {
                        Rotulo(icone: "lista", texto: "Demandas da semana")
                        Spacer(minLength: 0)
                        // Atraso e ajuste primeiro: é o que trava o cachê (29/12/2026).
                        if contas.atrasadas > 0 { Chip(texto: "\(contas.atrasadas) em atraso", fundo: Cor.laranja, cor: Cor.sobreLaranja) }
                        if p.ajustes > 0 { Chip(texto: "\(p.ajustes) \(p.ajustes == 1 ? "ajuste" : "ajustes")", fundo: Cor.laranjaClaro, cor: Cor.laranja) }
                        if contas.atrasadas == 0 && p.ajustes == 0 && contas.hoje > 0 { Chip(texto: "\(contas.hoje) pra hoje", fundo: Cor.amareloClaro, cor: Cor.amareloTexto) }
                    }
                    if p.semana.isEmpty {
                        Text(p.novas > 0 ? "Nada com prazo nesta semana. \(p.novas) \(p.novas == 1 ? "demanda nova espera" : "demandas novas esperam") você."
                             : "Nenhuma demanda nesta semana. Semana livre!").texto(13, 600).foregroundStyle(Cor.cinza).lineLimit(3)
                    } else {
                        let n = familia == .systemMedium ? 3 : familia == .systemExtraLarge ? 10 : 6
                        VStack(spacing: 0) { ForEach(Array(p.semana.prefix(n).enumerated()), id: \.offset) { linha($0.element) } }
                    }
                    Spacer(minLength: 0)
                }.frame(maxWidth: .infinity, alignment: .leading)
            }
        } else {
            SemDados(icone: "lista", titulo: "Demandas", texto: "Pra quem faz as peças: designer, editor e filmmaker.", logado: e.logado)
        }
    }
    func linha(_ d: Demanda) -> some View {
        let (fundo, cor, nome) = corDoStatus(d.status)
        let dia = diaDaDemanda(d, e)
        return Link(destination: Endereco.rota(d.rota)) {
            HStack(spacing: 7) {
                Text(dia).texto(12, 700).foregroundStyle(dia == "Atraso" ? Cor.laranja : Cor.tinta).frame(width: 44, alignment: .leading).lineLimit(1).minimumScaleFactor(0.8)
                ClienteChip(nome: d.cliente).layoutPriority(1)
                Text(d.titulo).texto(12).foregroundStyle(Cor.tinta).lineLimit(1)
                Spacer(minLength: 2)
                Chip(texto: nome, fundo: fundo, cor: cor)
            }
            .padding(.vertical, 4)
            .overlay(alignment: .top) { Rectangle().fill(Cor.apagado).frame(height: 1) }
        }
    }
}

struct DemandasWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "DemandasDaSemana", provider: Provedor()) { e in
            DemandasConteudo(e: e)
                .widgetURL(e.logado ? Endereco.atalho("minhas-demandas") : Endereco.inicio)
                .moldura(Cor.creme)
        }
        .configurationDisplayName("Demandas da semana")
        .description("As peças da semana, com o cliente e o status de cada uma. Atraso e ajuste aparecem primeiro.")
        .supportedFamilies([.systemMedium, .systemLarge, .systemExtraLarge])
    }
}

struct ProximaEntregaConteudo: View {
    let p: DadosPrestador
    let e: Entrada
    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            if let x = p.proxima {
                let quando = quandoDe(x.dia, x.hora, x.quando, e)
                // Prazo vencido: o rótulo muda e fica laranja (29/12/2026).
                Rotulo(icone: "relogio", texto: quando == nil ? "Entrega em atraso" : "Próxima entrega")
                Spacer(minLength: 0)
                Text(quando ?? "Atrasada").titulo(19).foregroundStyle(quando == nil ? Cor.laranja : Cor.tinta).lineLimit(1).minimumScaleFactor(0.8)
                Text(x.titulo).texto(12.5, 700).foregroundStyle(Cor.tinta).lineLimit(2)
                ClienteChip(nome: x.cliente)
            } else {
                Rotulo(icone: "relogio", texto: "Próxima entrega")
                Spacer(minLength: 0)
                Text("Nada pra entregar agora").titulo(16).foregroundStyle(Cor.tinta).lineLimit(3)
                if p.novas > 0 { Text("\(p.novas) \(p.novas == 1 ? "demanda nova" : "demandas novas") pra ver").texto(11.5, 700).foregroundStyle(Cor.laranja).lineLimit(1) }
            }
        }.frame(maxWidth: .infinity, alignment: .leading)
    }
}

struct ProximaEntregaView: View {
    let e: Entrada
    @Environment(\.widgetFamily) var familia
    var body: some View {
        let p = e.retrato?.prestador
        Group {
            switch familia {
            case .accessoryCircular:
                VStack(spacing: 0) {
                    Text("\(p.map { contasDoPrestador($0, e).hoje } ?? 0)").titulo(20).widgetAccentable()
                    Text("hoje").texto(9)
                }
            case .accessoryRectangular:
                VStack(alignment: .leading, spacing: 1) {
                    let quando = p?.proxima.flatMap { quandoDe($0.dia, $0.hora, $0.quando, e) }
                    HStack(spacing: 4) {
                        Icone(nome: "relogio", tamanho: 11)
                        Text(p?.proxima == nil ? "Próxima entrega" : quando.map { "Entrega · \($0)" } ?? "Entrega em atraso").texto(11, 700).lineLimit(1)
                    }.widgetAccentable()
                    Text(p?.proxima?.titulo ?? (!e.logado ? "Entre no Cria" : p == nil ? "Entre como prestador" : "Nada pra entregar agora")).titulo(15).lineLimit(1)
                    if let c = p?.proxima?.cliente { Text(c).texto(11.5, 600).lineLimit(1).privacySensitive() }
                }.frame(maxWidth: .infinity, alignment: .leading)
            default:
                if let p { ProximaEntregaConteudo(p: p, e: e) }
                else { SemDados(icone: "relogio", titulo: "Próxima entrega", texto: "Pra quem faz as peças: designer, editor e filmmaker.", logado: e.logado) }
            }
        }
        .widgetURL(!e.logado ? Endereco.inicio : p?.proxima.map { Endereco.rota($0.rota) } ?? Endereco.atalho("minhas-demandas"))
        .moldura(familia == .systemSmall ? Cor.creme : Color.clear)
    }
}

struct ProximaEntregaWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "ProximaEntrega", provider: Provedor()) { ProximaEntregaView(e: $0) }
            .configurationDisplayName("Próxima entrega")
            .description("A próxima peça a entregar, com o prazo e o cliente.")
            .supportedFamilies([.systemSmall, .accessoryCircular, .accessoryRectangular])
    }
}

struct AjustesView: View {
    let e: Entrada
    var body: some View {
        VStack(spacing: 0) {
            Text("\(e.retrato?.prestador?.ajustes ?? 0)").titulo(20).widgetAccentable()
            Text("ajuste").texto(9)
        }
        .widgetURL(Endereco.atalho("minhas-demandas"))
        .moldura(Color.clear)
    }
}

struct AjustesWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "AjustesPedidos", provider: Provedor()) { AjustesView(e: $0) }
            .configurationDisplayName("Ajustes pedidos")
            .description("Quantas peças voltaram com ajuste pedido.")
            .supportedFamilies([.accessoryCircular])
    }
}

struct ReceberView: View {
    let e: Entrada
    @Environment(\.widgetFamily) var familia
    var body: some View {
        let r = e.retrato?.prestador?.receber
        Group {
            if familia == .accessoryRectangular {
                // Tela bloqueada: sem o valor (Walter, 29/11/2026).
                VStack(alignment: .leading, spacing: 1) {
                    HStack(spacing: 4) { Icone(nome: "carteira", tamanho: 11); Text("A receber").texto(11, 700) }.widgetAccentable()
                    Text(r.map { "\($0.pecas) \($0.pecas == 1 ? "peça aprovada" : "peças aprovadas")" } ?? (e.logado ? "Nada a receber" : "Entre no Cria")).titulo(15).lineLimit(2)
                }.frame(maxWidth: .infinity, alignment: .leading)
            } else if let r {
                VStack(alignment: .leading, spacing: 4) {
                    Rotulo(icone: "carteira", texto: "A receber", cor: Cor.verde)
                    Spacer(minLength: 0)
                    // Com o aparelho bloqueado, o iPhone e o iPad escondem o valor.
                    Text(r.valor).titulo(28).foregroundStyle(Cor.tinta).lineLimit(1).minimumScaleFactor(0.7).privacySensitive()
                    Text("\(r.pecas) \(r.pecas == 1 ? "peça aprovada" : "peças aprovadas")\(r.quando.map { " · cai \($0)" } ?? "")")
                        .texto(11.5).foregroundStyle(Cor.cinza).lineLimit(2)
                }.frame(maxWidth: .infinity, alignment: .leading)
            } else {
                SemDados(icone: "carteira", titulo: "A receber", texto: e.retrato?.prestador == nil ? "Pra quem faz as peças: designer, editor e filmmaker." : "Nada a receber agora. Entregou, aprovou, aparece aqui.", logado: e.logado)
            }
        }
        .widgetURL(e.logado ? Endereco.atalho("extrato") : Endereco.inicio)
        .moldura(familia == .systemSmall ? Cor.creme : Color.clear)
    }
}

struct ReceberWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "AReceber", provider: Provedor()) { ReceberView(e: $0) }
            .configurationDisplayName("A receber")
            .description("O cachê das peças aprovadas que ainda vai cair.")
            .supportedFamilies([.systemSmall, .accessoryRectangular])
    }
}

// MARK: Criador · Sequência de semanas

struct SequenciaView: View {
    let e: Entrada
    @Environment(\.widgetFamily) var familia
    var body: some View {
        let q = e.retrato?.sequencia ?? Sequencia(semanas: 0, recorde: 0)
        Group {
            if familia == .accessoryCircular {
                VStack(spacing: 0) {
                    Icone(nome: "chama", tamanho: 14).widgetAccentable()
                    Text("\(q.semanas)").titulo(18)
                }
            } else if !e.logado {
                SemLogin()
            } else if familia == .systemMedium {
                // Walter, 29/12/2026: no médio, a sequência de um lado e a meta
                // desta semana do outro (o mesmo bloco do "Post de hoje").
                HStack(spacing: 12) {
                    sequencia(q).frame(maxWidth: .infinity, alignment: .leading)
                    Rectangle().fill(Cor.apagado).frame(width: 1.5).padding(.vertical, 2)
                    BlocoMeta(e: e, comSequencia: false).frame(width: 118, alignment: .leading)
                }
            } else {
                sequencia(q, comMeta: true).frame(maxWidth: .infinity, alignment: .leading)
            }
        }
        .widgetURL(Endereco.inicio)
        .moldura(familia == .accessoryCircular ? Color.clear : Cor.creme)
    }

    func sequencia(_ q: Sequencia, comMeta: Bool = false) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Rotulo(icone: "chama", texto: "Sequência")
            Spacer(minLength: 0)
            Text(q.semanas == 1 ? "1 semana" : "\(q.semanas) semanas").titulo(28).foregroundStyle(Cor.tinta).lineLimit(1).minimumScaleFactor(0.7)
            Text(q.semanas == 0 ? "bata a meta desta semana pra começar" : "batendo a meta seguidas").texto(11.5).foregroundStyle(Cor.cinza).lineLimit(2)
            HStack(spacing: 4) {
                ForEach(0..<6, id: \.self) { i in
                    let cheia = i < min(q.semanas, 5)
                    Capsule().fill(i == 5 ? Cor.amarelo : cheia ? Cor.verde : Cor.apagado).frame(height: 7).widgetAccentable(cheia)
                }
            }.padding(.top, 2)
            // No pequeno a meta da semana entra numa linha só (29/12/2026).
            if comMeta { Text("Nesta semana: \(e.meta.feitos) de \(e.meta.total)").texto(10.5, 700).foregroundStyle(Cor.cinza).lineLimit(1) }
            else if q.recorde > q.semanas { Text("Recorde: \(q.recorde) semanas").texto(10.5).foregroundStyle(Cor.cinza) }
        }
    }
}

struct SequenciaWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "SequenciaDeSemanas", provider: Provedor()) { SequenciaView(e: $0) }
            .configurationDisplayName("Sequência de semanas")
            .description("Quantas semanas seguidas você bateu a meta de posts e como está a meta desta semana.")
            .supportedFamilies([.systemSmall, .systemMedium, .accessoryCircular])
    }
}

// Os widgets dos papéis num pacote à parte (o pacote principal tem limite de itens).
struct WidgetsDosPapeis: WidgetBundle {
    var body: some Widget {
        HojeWidget()
        SequenciaWidget()
        AprovacoesWidget()
        RevisarWidget()
        CaptacaoWidget()
        AgendaWidget()
        ProximaEntregaWidget()
        DemandasWidget()
        AjustesWidget()
        ReceberWidget()
    }
}

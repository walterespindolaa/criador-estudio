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
        var lista = [comPapel(entrada(Date(), r), configuration.papel)]
        var dia = Calendar.current.startOfDay(for: Date())
        for _ in 0..<7 {
            dia = Calendar.current.date(byAdding: .day, value: 1, to: dia)!
            lista.append(comPapel(entrada(dia, r), configuration.papel))
        }
        return Timeline(entries: lista, policy: .atEnd)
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
            clientes: [])
        let prestador = DadosPrestador(
            proxima: Entrega(quando: "Hoje · 18h", titulo: "Carrossel Black Friday", cliente: "Padaria Pão Quente", rota: "/"),
            semana: [
                Demanda(dia: "Hoje", cliente: "Padaria Pão Quente", titulo: "Carrossel", status: "fazendo", rota: "/"),
                Demanda(dia: "Hoje", cliente: "Studio Bela", titulo: "Capa", status: "ajuste", rota: "/"),
                Demanda(dia: "Ter", cliente: "Clínica Sorriso", titulo: "Reels", status: "nova", rota: "/"),
            ],
            receber: AReceber(valor: "R$ 1.240", pecas: 3, quando: "dia 5"),
            hoje: 2, ajustes: 1, novas: 2)
        let r = Retrato(logado: true, dia: nil, hoje: nil, porDia: nil, qtdHoje: nil, meta: Meta(feitos: 2, total: 4), semana: nil,
                        papel: "criador", papeis: ["criador"], sequencia: Sequencia(semanas: 5, recorde: 7),
                        social: social, prestador: prestador)
        return Entrada(date: Date(), logado: true,
                       post: PostDoDia(id: "", titulo: "3 erros que travam seu Reels", formato: "Reels", status: "Produzindo", hora: "18h"),
                       meta: Meta(feitos: 2, total: 4),
                       semana: ["feito", "vazio", "feito", "hoje", "marcado", "vazio", "vazio"].enumerated().map { DiaDaSemana(letra: ["S", "T", "Q", "Q", "S", "S", "D"][$0.offset], estado: $0.element) },
                       hojeIndice: 3, retrato: r, papel: "criador")
    }
}

// MARK: Pedaços

struct NumeroCaixa: View {
    let numero: Int; let texto: String; var destaque = false
    var body: some View {
        VStack(alignment: .leading, spacing: 1) {
            Text("\(numero)").titulo(24).foregroundStyle(destaque ? Cor.laranja : Cor.tinta)
            Text(texto).texto(10.5).foregroundStyle(Cor.cinza).lineLimit(2).minimumScaleFactor(0.85)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .padding(.horizontal, 9).padding(.vertical, 7)
        .background(RoundedRectangle(cornerRadius: 12).fill(Cor.caixa))
    }
}

struct ClienteChip: View {
    let nome: String
    var body: some View {
        Text(nome).texto(10.5, 700).lineLimit(1)
            .foregroundStyle(Cor.azul).padding(.horizontal, 7).padding(.vertical, 2)
            .background(Capsule().fill(Cor.azulClaro))
    }
}

struct LinhaCliente: View {
    let item: ItemComCliente
    var body: some View {
        Link(destination: Endereco.rota(item.rota)) {
            HStack(spacing: 7) {
                if let h = item.hora { Text(h).texto(12, 700).foregroundStyle(Cor.tinta).frame(width: 34, alignment: .leading) }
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
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Rotulo(icone: icone, texto: titulo)
            Text(texto).titulo(15).foregroundStyle(Cor.tinta).lineLimit(4).minimumScaleFactor(0.8)
            Spacer(minLength: 0)
        }.frame(maxWidth: .infinity, alignment: .leading)
    }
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
                VStack(spacing: 12) {
                    PostDeHojeView(e: e).medio
                    Rectangle().fill(Cor.apagado).frame(height: 1)
                    SemanaView(e: e).conteudo
                }
            }
            else if familia == .systemMedium { PostDeHojeView(e: e).medio }
            else if let p = e.post { PostDeHojeView(e: e).pequeno(p) }
            else { DiaLivre() }
        }
        .widgetURL(urlPadrao)
        .containerBackground(Cor.creme, for: .widget)
    }
    var urlPadrao: URL {
        switch e.papel {
        case "social": return Endereco.atalho("aprovacoes")
        case "prestador": return Endereco.atalho("minhas-demandas")
        default: return e.post == nil && e.logado ? Endereco.novaIdeia : Endereco.postDeHoje
        }
    }
}

struct HojeWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "HojeNoCria", intent: EscolhaDePapel.self, provider: ProvedorComPapel()) { HojeView(e: $0) }
            .configurationDisplayName("Hoje no Cria")
            .description("O seu dia no papel que você usa: criador, social mídia ou prestador.")
            .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .systemExtraLarge])
    }
}

// MARK: Social mídia · Hoje na operação

struct OperacaoConteudo: View {
    let e: Entrada
    @Environment(\.widgetFamily) var familia
    var body: some View {
        if let s = e.retrato?.social {
            VStack(alignment: .leading, spacing: 8) {
                Rotulo(icone: "caixa", texto: "Hoje na operação")
                if familia == .systemSmall {
                    VStack(alignment: .leading, spacing: 4) {
                        linhaNumero(s.aprovacoes, "aprovações paradas", destaque: true)
                        linhaNumero(s.revisar, "pra revisar")
                        linhaNumero(s.saemHoje, "saem hoje")
                    }
                    Spacer(minLength: 0)
                } else {
                    // Caixas da mesma altura, mesmo com rótulo de uma ou duas linhas.
                    HStack(spacing: 7) {
                        NumeroCaixa(numero: s.aprovacoes, texto: "aprovações paradas", destaque: s.aprovacoes > 0)
                        NumeroCaixa(numero: s.revisar, texto: "entregas pra revisar")
                        NumeroCaixa(numero: s.saemHoje, texto: "posts saem hoje")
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
            SemDados(icone: "caixa", titulo: "Hoje na operação", texto: "Pra quem cuida de clientes no Cria. Entre como social mídia pra ver aqui.")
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
                    Text("\(s?.aprovacoes ?? 0)").titulo(20)
                    Text("aprovar").texto(9)
                }
            case .accessoryRectangular:
                VStack(alignment: .leading, spacing: 1) {
                    HStack(spacing: 4) { Icone(nome: "check", tamanho: 11); Text("Esperando cliente").texto(11, 700) }
                    if let m = s?.maisAntiga {
                        Text("\(m.cliente), há \(m.dias) \(m.dias == 1 ? "dia" : "dias")").titulo(15).lineLimit(2)
                    } else {
                        Text(s == nil ? "Entre como social mídia" : "Nenhuma aprovação parada").titulo(15).lineLimit(2)
                    }
                }.frame(maxWidth: .infinity, alignment: .leading)
            default:
                if let s {
                    VStack(alignment: .leading, spacing: 4) {
                        Rotulo(icone: "check", texto: "Aprovações")
                        Spacer(minLength: 0)
                        Text("\(s.aprovacoes)").titulo(42).foregroundStyle(Cor.tinta)
                        Text(s.maisAntiga.map { "esperando cliente · a mais antiga é da \($0.cliente)" } ?? "esperando cliente")
                            .texto(11.5).foregroundStyle(Cor.cinza).lineLimit(2)
                    }.frame(maxWidth: .infinity, alignment: .leading)
                } else {
                    SemDados(icone: "check", titulo: "Aprovações", texto: "Pra quem cuida de clientes no Cria.")
                }
            }
        }
        .widgetURL(Endereco.atalho("aprovacoes"))
        .containerBackground(familia == .systemSmall ? Cor.creme : Color.clear, for: .widget)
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
            Text("\(e.retrato?.social?.revisar ?? 0)").titulo(20)
            Text("revisar").texto(9)
        }
        .widgetURL(Endereco.atalho("entregas-revisar"))
        .containerBackground(Color.clear, for: .widget)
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

struct CaptacaoView: View {
    let e: Entrada
    @Environment(\.widgetFamily) var familia
    var body: some View {
        let c = e.retrato?.social?.captacao
        Group {
            if familia == .accessoryRectangular {
                VStack(alignment: .leading, spacing: 1) {
                    HStack(spacing: 4) { Icone(nome: "video", tamanho: 11); Text("Próxima captação").texto(11, 700) }
                    Text(c.map { "\($0.quando) · \($0.cliente)" } ?? "Nenhuma marcada").titulo(15).lineLimit(2)
                }.frame(maxWidth: .infinity, alignment: .leading)
            } else if let c {
                VStack(alignment: .leading, spacing: 4) {
                    Rotulo(icone: "video", texto: "Próxima captação")
                    Spacer(minLength: 0)
                    Text(c.quando).titulo(19).foregroundStyle(Cor.tinta).lineLimit(1).minimumScaleFactor(0.8)
                    Text(c.cliente).texto(12.5, 700).foregroundStyle(Cor.tinta).lineLimit(2)
                    if let onde = c.onde { Text(onde).texto(11.5).foregroundStyle(Cor.cinza).lineLimit(1) }
                }.frame(maxWidth: .infinity, alignment: .leading)
            } else {
                SemDados(icone: "video", titulo: "Próxima captação", texto: e.retrato?.social == nil ? "Pra quem cuida de clientes no Cria." : "Nenhuma captação marcada.")
            }
        }
        .widgetURL(c.map { Endereco.rota($0.rota) } ?? Endereco.inicio)
        .containerBackground(familia == .systemSmall ? Cor.creme : Color.clear, for: .widget)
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
        Group {
            if familia == .accessoryRectangular {
                VStack(alignment: .leading, spacing: 1) {
                    HStack(spacing: 4) { Icone(nome: "calendario", tamanho: 11); Text("Agenda de hoje").texto(11, 700) }
                    ForEach(Array((s?.agenda ?? []).prefix(2).enumerated()), id: \.offset) { _, i in
                        Text("\(i.hora ?? "") \(i.cliente) · \(i.texto)").texto(12, 600).lineLimit(1)
                    }
                    if (s?.agenda ?? []).isEmpty { Text("Nada marcado hoje").titulo(15) }
                }.frame(maxWidth: .infinity, alignment: .leading)
            } else if let s {
                VStack(alignment: .leading, spacing: 6) {
                    Rotulo(icone: "calendario", texto: "Agenda de hoje")
                    if s.agenda.isEmpty {
                        Text("Nada marcado hoje.").texto(13, 600).foregroundStyle(Cor.cinza)
                    } else {
                        VStack(spacing: 0) {
                            ForEach(Array(s.agenda.prefix(familia == .systemMedium ? 3 : 8).enumerated()), id: \.offset) { LinhaCliente(item: $0.element) }
                        }
                    }
                    Spacer(minLength: 0)
                }.frame(maxWidth: .infinity, alignment: .leading)
            } else {
                SemDados(icone: "calendario", titulo: "Agenda de hoje", texto: "Pra quem cuida de clientes no Cria.")
            }
        }
        .widgetURL(Endereco.atalho("agenda"))
        .containerBackground(familia == .accessoryRectangular ? Color.clear : Cor.creme, for: .widget)
    }
}

struct AgendaWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "AgendaDeHoje", provider: Provedor()) { AgendaView(e: $0) }
            .configurationDisplayName("Agenda de hoje")
            .description("O que tem hoje, com o cliente de cada item.")
            .supportedFamilies([.systemMedium, .systemLarge, .accessoryRectangular])
    }
}

// MARK: Prestador

struct DemandasConteudo: View {
    let e: Entrada
    @Environment(\.widgetFamily) var familia
    var body: some View {
        if let p = e.retrato?.prestador {
            if familia == .systemSmall {
                ProximaEntregaConteudo(p: p)
            } else {
                VStack(alignment: .leading, spacing: 6) {
                    HStack {
                        Rotulo(icone: "lista", texto: "Demandas da semana")
                        Spacer()
                        if p.ajustes > 0 { Chip(texto: "\(p.ajustes) \(p.ajustes == 1 ? "ajuste" : "ajustes")", fundo: Cor.laranjaClaro, cor: Cor.laranja) }
                    }
                    if p.semana.isEmpty {
                        Text("Nenhuma demanda nesta semana.").texto(13, 600).foregroundStyle(Cor.cinza)
                    } else {
                        let n = familia == .systemMedium ? 3 : familia == .systemExtraLarge ? 10 : 6
                        VStack(spacing: 0) { ForEach(Array(p.semana.prefix(n).enumerated()), id: \.offset) { linha($0.element) } }
                    }
                    Spacer(minLength: 0)
                }.frame(maxWidth: .infinity, alignment: .leading)
            }
        } else {
            SemDados(icone: "lista", titulo: "Demandas", texto: "Pra quem faz as peças: designer, editor e filmmaker.")
        }
    }
    func linha(_ d: Demanda) -> some View {
        let (fundo, cor, nome) = corDoStatus(d.status)
        return Link(destination: Endereco.rota(d.rota)) {
            HStack(spacing: 7) {
                Text(d.dia).texto(12, 700).foregroundStyle(Cor.tinta).frame(width: 34, alignment: .leading)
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
                .widgetURL(Endereco.atalho("minhas-demandas"))
                .containerBackground(Cor.creme, for: .widget)
        }
        .configurationDisplayName("Demandas da semana")
        .description("As peças da semana, com o cliente e o status de cada uma.")
        .supportedFamilies([.systemMedium, .systemLarge, .systemExtraLarge])
    }
}

struct ProximaEntregaConteudo: View {
    let p: DadosPrestador
    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Rotulo(icone: "relogio", texto: "Próxima entrega")
            Spacer(minLength: 0)
            if let x = p.proxima {
                Text(x.quando).titulo(19).foregroundStyle(Cor.tinta).lineLimit(1).minimumScaleFactor(0.8)
                Text(x.titulo).texto(12.5, 700).foregroundStyle(Cor.tinta).lineLimit(2)
                ClienteChip(nome: x.cliente)
            } else {
                Text("Nada pra entregar agora").titulo(16).foregroundStyle(Cor.tinta).lineLimit(3)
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
                    Text("\(p?.hoje ?? 0)").titulo(20)
                    Text("hoje").texto(9)
                }
            case .accessoryRectangular:
                VStack(alignment: .leading, spacing: 1) {
                    HStack(spacing: 4) { Icone(nome: "relogio", tamanho: 11); Text(p?.proxima.map { "Entrega · \($0.quando)" } ?? "Próxima entrega").texto(11, 700).lineLimit(1) }
                    Text(p?.proxima?.titulo ?? (p == nil ? "Entre como prestador" : "Nada pra entregar agora")).titulo(15).lineLimit(2)
                }.frame(maxWidth: .infinity, alignment: .leading)
            default:
                if let p { ProximaEntregaConteudo(p: p) }
                else { SemDados(icone: "relogio", titulo: "Próxima entrega", texto: "Pra quem faz as peças: designer, editor e filmmaker.") }
            }
        }
        .widgetURL(p?.proxima.map { Endereco.rota($0.rota) } ?? Endereco.atalho("minhas-demandas"))
        .containerBackground(familia == .systemSmall ? Cor.creme : Color.clear, for: .widget)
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
            Text("\(e.retrato?.prestador?.ajustes ?? 0)").titulo(20)
            Text("ajuste").texto(9)
        }
        .widgetURL(Endereco.atalho("minhas-demandas"))
        .containerBackground(Color.clear, for: .widget)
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
                    HStack(spacing: 4) { Icone(nome: "carteira", tamanho: 11); Text("A receber").texto(11, 700) }
                    Text(r.map { "\($0.pecas) \($0.pecas == 1 ? "peça aprovada" : "peças aprovadas")" } ?? "Nada a receber").titulo(15).lineLimit(2)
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
                SemDados(icone: "carteira", titulo: "A receber", texto: e.retrato?.prestador == nil ? "Pra quem faz as peças: designer, editor e filmmaker." : "Nada a receber agora.")
            }
        }
        .widgetURL(Endereco.atalho("extrato"))
        .containerBackground(familia == .systemSmall ? Cor.creme : Color.clear, for: .widget)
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
                    Icone(nome: "chama", tamanho: 14)
                    Text("\(q.semanas)").titulo(18)
                }
            } else if !e.logado {
                SemLogin()
            } else {
                VStack(alignment: .leading, spacing: 4) {
                    Rotulo(icone: "chama", texto: "Sequência")
                    Spacer(minLength: 0)
                    Text(q.semanas == 1 ? "1 semana" : "\(q.semanas) semanas").titulo(28).foregroundStyle(Cor.tinta).lineLimit(1).minimumScaleFactor(0.7)
                    Text(q.semanas == 0 ? "bata a meta desta semana pra começar" : "batendo a meta seguidas").texto(11.5).foregroundStyle(Cor.cinza).lineLimit(2)
                    HStack(spacing: 4) {
                        ForEach(0..<6, id: \.self) { i in
                            let cheia = i < min(q.semanas, 5)
                            Capsule().fill(i == 5 ? Cor.amarelo : cheia ? Cor.verde : Cor.apagado).frame(height: 7)
                        }
                    }.padding(.top, 2)
                    if q.recorde > q.semanas { Text("Recorde: \(q.recorde) semanas").texto(10.5).foregroundStyle(Cor.cinza) }
                }.frame(maxWidth: .infinity, alignment: .leading)
            }
        }
        .widgetURL(Endereco.inicio)
        .containerBackground(familia == .accessoryCircular ? Color.clear : Cor.creme, for: .widget)
    }
}

struct SequenciaWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "SequenciaDeSemanas", provider: Provedor()) { SequenciaView(e: $0) }
            .configurationDisplayName("Sequência de semanas")
            .description("Quantas semanas seguidas você bateu a meta de posts.")
            .supportedFamilies([.systemSmall, .accessoryCircular])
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

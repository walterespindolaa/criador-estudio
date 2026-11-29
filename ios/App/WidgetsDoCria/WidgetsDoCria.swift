import WidgetKit
import SwiftUI
import AppIntents

// WIDGETS DO CRIA (Walter, 26/11/2026: "Sim, faz todos"). Mockup em
// CRIA/mockup-widget-app.html. O widget não fala com o servidor: lê o retrato
// que o app grava na pasta comum (App Group) ao abrir e ao voltar
// (src/lib/widgetNativo). Tocar abre o app pelo endereço do app
// (br.com.criasocialclub.app://atalho/...). Ícones Lucide, cores da marca,
// Baloo 2 nos títulos e Roboto no texto, iguais ao app.

// MARK: Marca

// Modo escuro (29/11/2026): cada cor tem a versão clara e a escura; o widget
// segue o iPhone. Os widgets de fundo laranja cheio usam o laranja fixo.
enum Cor {
    static func hex(_ v: UInt32, _ a: CGFloat = 1) -> UIColor {
        UIColor(red: CGFloat((v >> 16) & 255) / 255, green: CGFloat((v >> 8) & 255) / 255, blue: CGFloat(v & 255) / 255, alpha: a)
    }
    static func dupla(_ claro: UIColor, _ escuro: UIColor) -> Color {
        Color(UIColor { $0.userInterfaceStyle == .dark ? escuro : claro })
    }
    static let laranja = dupla(hex(0xEA4918), hex(0xFF7A4F))
    static let laranjaFixo = Color(hex(0xEA4918))
    static let sobreLaranja = dupla(.white, hex(0x1F1C17))
    static let creme = dupla(hex(0xF5F3E7), hex(0x1F1C17))
    static let fundo = dupla(.white, hex(0x1F1C17))
    static let caixa = dupla(.white, hex(0x2C2821))
    static let amarelo = Color(hex(0xFFCF03))
    static let verde = dupla(hex(0x01A652), hex(0x5FD08E))
    static let azul = dupla(hex(0x0050C8), hex(0x9DBBFF))
    static let tinta = dupla(hex(0x0A0A0A), hex(0xF5F3E7))
    static let cinza = dupla(hex(0x5B574E), hex(0xB9B1A0))
    static let laranjaClaro = dupla(hex(0xFFE3D9), hex(0x3A2118))
    static let amareloClaro = dupla(hex(0xFFF6C7), hex(0x3A320F))
    static let amareloTexto = dupla(hex(0x8A6D00), hex(0xF2D46B))
    static let verdeClaro = dupla(hex(0xE1F5E9), hex(0x173325))
    static let azulClaro = dupla(hex(0xE8EEFF), hex(0x1E2A47))
    static let apagado = dupla(UIColor.black.withAlphaComponent(0.08), UIColor.white.withAlphaComponent(0.12))
}

enum Letra {
    // Fonte variável: o peso vai pelo eixo "wght".
    static func fonte(_ nome: String, _ tamanho: CGFloat, _ peso: CGFloat) -> Font {
        let eixo = UIFontDescriptor.AttributeName(rawValue: kCTFontVariationAttribute as String)
        let desc = UIFontDescriptor(name: nome, size: tamanho).addingAttributes([eixo: [0x77676874: peso]])
        return Font(UIFont(descriptor: desc, size: tamanho))
    }
    static func titulo(_ t: CGFloat) -> Font { fonte("Baloo 2", t, 800) }
    static func texto(_ t: CGFloat, _ peso: CGFloat = 500) -> Font { fonte("Roboto", t, peso) }
    // Texto grande do iPhone (29/11/2026): a letra acompanha o ajuste do
    // sistema, com teto, porque o widget tem tamanho fixo.
    static func escala(_ d: DynamicTypeSize) -> CGFloat {
        switch d {
        case .xSmall: return 0.88
        case .small: return 0.92
        case .medium: return 0.96
        case .large: return 1
        case .xLarge: return 1.08
        case .xxLarge: return 1.16
        case .xxxLarge: return 1.24
        default: return 1.32
        }
    }
}

struct LetraEscalada: ViewModifier {
    @Environment(\.dynamicTypeSize) var tamanho
    let nome: String; let pontos: CGFloat; let peso: CGFloat
    func body(content: Content) -> some View {
        content.font(Letra.fonte(nome, pontos * Letra.escala(tamanho), peso))
    }
}

extension View {
    func titulo(_ t: CGFloat) -> some View { modifier(LetraEscalada(nome: "Baloo 2", pontos: t, peso: 800)) }
    func texto(_ t: CGFloat, _ peso: CGFloat = 500) -> some View { modifier(LetraEscalada(nome: "Roboto", pontos: t, peso: peso)) }
}

// MARK: Dados

struct Entrada: TimelineEntry {
    let date: Date
    let logado: Bool
    let post: PostDoDia?
    let meta: Meta
    let semana: [DiaDaSemana]
    let hojeIndice: Int
    var retrato: Retrato? = nil
    /// Papel que este widget mostra: "criador", "social" ou "prestador".
    var papel: String = "criador"
}

func isoDoDia(_ d: Date) -> String {
    let c = Calendar.current.dateComponents([.year, .month, .day], from: d)
    return String(format: "%04d-%02d-%02d", c.year ?? 0, c.month ?? 0, c.day ?? 0)
}

func entrada(_ data: Date, _ r: Retrato?) -> Entrada {
    let semanaPadrao = ["S", "T", "Q", "Q", "S", "S", "D"].map { DiaDaSemana(letra: $0, estado: "vazio") }
    let indice = (Calendar.current.component(.weekday, from: data) + 5) % 7 // segunda = 0
    guard let r, r.logado else {
        return Entrada(date: data, logado: false, post: nil, meta: Meta(feitos: 0, total: 3), semana: semanaPadrao, hojeIndice: indice)
    }
    let hojeIso = isoDoDia(data)
    // O dia virou depois do retrato: pega o post desse dia no porDia.
    let post = r.dia == hojeIso ? r.hoje : r.porDia?[hojeIso]
    var semana = r.semana ?? semanaPadrao
    if r.dia != hojeIso, semana.count == 7 {
        semana = semana.enumerated().map { i, d in
            DiaDaSemana(letra: d.letra, estado: d.estado == "feito" ? "feito" : i == indice ? "hoje" : d.estado == "hoje" ? "vazio" : d.estado)
        }
    }
    return Entrada(date: data, logado: true, post: post, meta: r.meta ?? Meta(feitos: 0, total: 3), semana: semana, hojeIndice: indice,
                   retrato: r, papel: r.papel ?? "criador")
}

struct Provedor: TimelineProvider {
    func placeholder(in context: Context) -> Entrada { Provedor.exemplo() }
    func getSnapshot(in context: Context, completion: @escaping (Entrada) -> Void) {
        completion(context.isPreview ? placeholder(in: context) : entrada(Date(), lerRetrato()))
    }
    func getTimeline(in context: Context, completion: @escaping (Timeline<Entrada>) -> Void) {
        // Agora e cada meia-noite dos próximos 7 dias: o widget troca o "hoje"
        // sozinho, mesmo sem abrir o app.
        let r = lerRetrato()
        var entradas = [entrada(Date(), r)]
        var dia = Calendar.current.startOfDay(for: Date())
        for _ in 0..<7 {
            dia = Calendar.current.date(byAdding: .day, value: 1, to: dia)!
            entradas.append(entrada(dia, r))
        }
        completion(Timeline(entries: entradas, policy: .atEnd))
    }
}

// MARK: Pedaços

struct Icone: View {
    let nome: String
    var tamanho: CGFloat = 12
    var body: some View { Image(nome).resizable().renderingMode(.template).frame(width: tamanho, height: tamanho) }
}

struct Rotulo: View {
    let icone: String; let texto: String; var cor: Color = Cor.laranja
    var body: some View {
        HStack(spacing: 4) {
            Icone(nome: icone, tamanho: 11)
            // Só o rótulo em maiúscula; a hora ("10h16") fica como se lê.
            Text(Self.caixaAlta(texto)).texto(10.5, 700).tracking(0.6).lineLimit(1)
        }.foregroundStyle(cor)
    }
    static func caixaAlta(_ t: String) -> String {
        let partes = t.components(separatedBy: " · ")
        return ([partes[0].uppercased()] + partes.dropFirst()).joined(separator: " · ")
    }
}

struct Chip: View {
    let texto: String; let fundo: Color; let cor: Color; var icone: String? = nil
    var body: some View {
        HStack(spacing: 3) {
            if let icone { Icone(nome: icone, tamanho: 10) }
            Text(texto).texto(11, 700).lineLimit(1)
        }
        .foregroundStyle(cor).padding(.horizontal, 8).padding(.vertical, 3)
        .background(Capsule().fill(fundo))
    }
}

struct Barra: View {
    let feitos: Int; let total: Int
    var body: some View {
        GeometryReader { g in
            ZStack(alignment: .leading) {
                Capsule().fill(Cor.apagado)
                Capsule().fill(Cor.laranja).frame(width: g.size.width * min(1, CGFloat(feitos) / CGFloat(max(1, total))))
            }
        }.frame(height: 7)
    }
}

struct SemLogin: View {
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Rotulo(icone: "lampada", texto: "Cria")
            Text("Entre no Cria pra ver seu dia aqui").titulo(16).foregroundStyle(Cor.tinta)
            Spacer(minLength: 0)
        }.frame(maxWidth: .infinity, alignment: .leading)
    }
}

struct DiaLivre: View {
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Rotulo(icone: "lampada", texto: "Hoje está livre")
            Text("Que tal anotar uma ideia?").titulo(17).foregroundStyle(Cor.tinta).lineLimit(3)
            Spacer(minLength: 0)
            Chip(texto: "Nova ideia", fundo: Cor.laranja, cor: Cor.sobreLaranja, icone: "mais")
        }.frame(maxWidth: .infinity, alignment: .leading)
    }
}

// MARK: A · Post de hoje (creme)

struct PostDeHojeView: View {
    let e: Entrada
    @Environment(\.widgetFamily) var familia

    var body: some View {
        Group {
            if !e.logado { SemLogin() }
            else if familia == .systemMedium { medio }
            else if let p = e.post { pequeno(p) }
            else { DiaLivre() }
        }
        .widgetURL(e.logado && e.post == nil && familia != .systemMedium ? Endereco.novaIdeia : Endereco.postDeHoje)
        .containerBackground(Cor.creme, for: .widget)
    }

    func pequeno(_ p: PostDoDia) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Rotulo(icone: "calendario", texto: p.hora.map { "Hoje · \($0)" } ?? "Hoje")
            Text(p.titulo).titulo(17).foregroundStyle(Cor.tinta).lineLimit(3).minimumScaleFactor(0.85)
            Spacer(minLength: 0)
            HStack(spacing: 4) {
                Chip(texto: p.formato, fundo: Cor.laranjaClaro, cor: Cor.laranja)
                Chip(texto: p.status, fundo: Cor.amareloClaro, cor: Cor.amareloTexto)
            }
        }.frame(maxWidth: .infinity, alignment: .leading)
    }

    var medio: some View {
        HStack(spacing: 12) {
            VStack(alignment: .leading, spacing: 6) {
                if let p = e.post {
                    Rotulo(icone: "calendario", texto: p.hora.map { "Post de hoje · \($0)" } ?? "Post de hoje")
                    Text(p.titulo).titulo(17).foregroundStyle(Cor.tinta).lineLimit(3).minimumScaleFactor(0.85)
                    Spacer(minLength: 0)
                    Chip(texto: "Abrir roteiro", fundo: Cor.laranja, cor: Cor.sobreLaranja, icone: "roteiro")
                } else {
                    Rotulo(icone: "lampada", texto: "Hoje está livre")
                    Text("Que tal anotar uma ideia?").titulo(17).foregroundStyle(Cor.tinta)
                    Spacer(minLength: 0)
                    Link(destination: Endereco.novaIdeia) { Chip(texto: "Nova ideia", fundo: Cor.laranja, cor: Cor.sobreLaranja, icone: "mais") }
                }
            }.frame(maxWidth: .infinity, alignment: .leading)
            Rectangle().fill(Cor.apagado).frame(width: 1.5).padding(.vertical, 2)
            VStack(alignment: .leading, spacing: 4) {
                Rotulo(icone: "alvo", texto: "Meta da semana", cor: Cor.cinza)
                HStack(alignment: .firstTextBaseline, spacing: 3) {
                    Text("\(e.meta.feitos)").titulo(30).foregroundStyle(Cor.tinta)
                    Text("de \(e.meta.total)").titulo(17).foregroundStyle(Cor.cinza)
                }
                Barra(feitos: e.meta.feitos, total: e.meta.total)
                Text("posts publicados").texto(11).foregroundStyle(Cor.cinza)
            }.frame(width: 118, alignment: .leading)
        }
    }
}

struct PostDeHojeWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "PostDeHoje", provider: Provedor()) { PostDeHojeView(e: $0) }
            .configurationDisplayName("Post de hoje")
            .description("O post marcado pra hoje e, no médio, a meta da semana.")
            .supportedFamilies([.systemSmall, .systemMedium])
    }
}

// MARK: B · Laranja cheio

struct PostLaranjaView: View {
    let e: Entrada
    var body: some View {
        Group {
            if !e.logado { SemLogin().foregroundStyle(.white) }
            else if let p = e.post {
                VStack(alignment: .leading, spacing: 6) {
                    Rotulo(icone: "calendario", texto: p.hora.map { "Hoje · \($0)" } ?? "Hoje", cor: Cor.amarelo)
                    Text(p.titulo).titulo(17).foregroundStyle(.white).lineLimit(3).minimumScaleFactor(0.85)
                    Spacer(minLength: 0)
                    Text("\(p.formato) · \(p.status)").texto(12).foregroundStyle(.white.opacity(0.9))
                }.frame(maxWidth: .infinity, alignment: .leading)
            } else {
                VStack(alignment: .leading, spacing: 6) {
                    Rotulo(icone: "lampada", texto: "Hoje está livre", cor: Cor.amarelo)
                    Text("Que tal anotar uma ideia?").titulo(17).foregroundStyle(.white)
                    Spacer(minLength: 0)
                    Chip(texto: "Nova ideia", fundo: Cor.amarelo, cor: Cor.tinta, icone: "mais")
                }.frame(maxWidth: .infinity, alignment: .leading)
            }
        }
        .widgetURL(e.post == nil && e.logado ? Endereco.novaIdeia : Endereco.postDeHoje)
        .containerBackground(Cor.laranjaFixo, for: .widget)
    }
}

struct PostLaranjaWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "PostDeHojeLaranja", provider: Provedor()) { PostLaranjaView(e: $0) }
            .configurationDisplayName("Post de hoje laranja")
            .description("O post de hoje com a cara do Cria.")
            .supportedFamilies([.systemSmall])
    }
}

struct AnelMeta: View {
    let meta: Meta; var traco: CGFloat = 9; var fundo: Color = .white.opacity(0.25); var cor: Color = Cor.amarelo
    var body: some View {
        ZStack {
            Circle().stroke(fundo, lineWidth: traco)
            Circle().trim(from: 0, to: min(1, CGFloat(meta.feitos) / CGFloat(max(1, meta.total))))
                .stroke(cor, style: StrokeStyle(lineWidth: traco, lineCap: .round))
                .rotationEffect(.degrees(-90))
        }
    }
}

struct MetaView: View {
    let e: Entrada
    @Environment(\.widgetFamily) var familia
    var body: some View {
        Group {
            if familia == .accessoryCircular {
                Gauge(value: Double(min(e.meta.feitos, e.meta.total)), in: 0...Double(max(1, e.meta.total))) {
                    Icone(nome: "alvo")
                } currentValueLabel: {
                    Text("\(e.meta.feitos)/\(e.meta.total)").titulo(14)
                }.gaugeStyle(.accessoryCircular)
            } else {
                VStack(spacing: 6) {
                    ZStack {
                        AnelMeta(meta: e.meta)
                        Text("\(e.meta.feitos)/\(e.meta.total)").titulo(26).foregroundStyle(.white)
                    }.frame(width: 92, height: 92)
                    Text("Meta da semana").texto(12, 700).foregroundStyle(.white)
                }.frame(maxWidth: .infinity, maxHeight: .infinity)
            }
        }
        .widgetURL(Endereco.inicio)
        .containerBackground(familia == .accessoryCircular ? Color.clear : Cor.laranjaFixo, for: .widget)
    }
}

struct MetaWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "MetaDaSemana", provider: Provedor()) { MetaView(e: $0) }
            .configurationDisplayName("Meta da semana")
            .description("Quantos posts você publicou nesta semana, da sua meta.")
            .supportedFamilies([.systemSmall, .accessoryCircular])
    }
}

// MARK: C · Sua semana

struct SemanaView: View {
    let e: Entrada
    @Environment(\.dynamicTypeSize) var tamanho
    var body: some View {
        conteudo
        .widgetURL(e.post == nil && e.logado ? Endereco.novaIdeia : Endereco.postDeHoje)
        .containerBackground(Cor.fundo, for: .widget)
    }

    var conteudo: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Rotulo(icone: "alvo", texto: "Sua semana")
                Spacer()
                Chip(texto: "\(e.meta.feitos) de \(e.meta.total) posts", fundo: Cor.verdeClaro, cor: Cor.verde)
            }
            HStack(spacing: 0) {
                ForEach(Array(e.semana.enumerated()), id: \.offset) { i, d in
                    VStack(spacing: 5) {
                        Text(d.letra).texto(11, 700).foregroundStyle(i == e.hojeIndice ? Cor.laranja : Cor.cinza)
                        bolinha(d.estado)
                    }.frame(maxWidth: .infinity)
                }
            }
            Spacer(minLength: 0)
            if !e.logado {
                Text("Entre no Cria pra ver sua semana").texto(12.5, 700).foregroundStyle(Cor.tinta)
            } else if let p = e.post {
                (Text("Hoje: ").foregroundColor(Cor.laranja).font(Letra.texto(13 * Letra.escala(tamanho), 800)) + Text(p.titulo).foregroundColor(Cor.tinta).font(Letra.texto(13 * Letra.escala(tamanho), 600))).lineLimit(1)
            } else {
                (Text("Hoje: ").foregroundColor(Cor.laranja).font(Letra.texto(13 * Letra.escala(tamanho), 800)) + Text("livre, que tal uma ideia?").foregroundColor(Cor.tinta).font(Letra.texto(13 * Letra.escala(tamanho), 600))).lineLimit(1)
            }
        }
    }

    @ViewBuilder func bolinha(_ estado: String) -> some View {
        switch estado {
        case "feito": Circle().fill(Cor.verde).frame(width: 22, height: 22)
        case "hoje": Circle().fill(Cor.laranja).frame(width: 22, height: 22)
        case "marcado": Circle().strokeBorder(Cor.cinza.opacity(0.5), style: StrokeStyle(lineWidth: 2, dash: [3, 3])).frame(width: 22, height: 22)
        default: Circle().fill(Cor.apagado).frame(width: 22, height: 22)
        }
    }
}

struct SemanaWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "SuaSemana", provider: Provedor()) { SemanaView(e: $0) }
            .configurationDisplayName("Sua semana")
            .description("Os 7 dias: verde no dia postado, laranja no de hoje.")
            .supportedFamilies([.systemMedium])
    }
}

// MARK: Nova ideia por voz

struct VozView: View {
    let e: Entrada
    @Environment(\.widgetFamily) var familia
    var body: some View {
        Group {
            if familia == .accessoryCircular {
                ZStack {
                    AccessoryWidgetBackground()
                    Icone(nome: "mic", tamanho: 24)
                }
            } else {
                VStack(alignment: .leading, spacing: 6) {
                    ZStack {
                        Circle().fill(Cor.laranjaFixo)
                        Icone(nome: "mic", tamanho: 24).foregroundStyle(.white)
                    }.frame(width: 48, height: 48)
                    Spacer(minLength: 0)
                    Text("Falar uma ideia").titulo(18).foregroundStyle(Cor.tinta)
                    Text("Toca e fala. Vai pras suas Ideias.").texto(11.5).foregroundStyle(Cor.cinza).lineLimit(2)
                }.frame(maxWidth: .infinity, alignment: .leading)
            }
        }
        .widgetURL(Endereco.ideiaPorVoz)
        .containerBackground(familia == .accessoryCircular ? Color.clear : Cor.amarelo, for: .widget)
    }
}

struct VozWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "NovaIdeiaVoz", provider: Provedor()) { VozView(e: $0) }
            .configurationDisplayName("Nova ideia por voz")
            .description("Um toque e o Cria abre ouvindo. A ideia vai pras suas Ideias.")
            .supportedFamilies([.systemSmall, .accessoryCircular])
    }
}

// MARK: Tela bloqueada · post de hoje

struct BloqueadaView: View {
    let e: Entrada
    @Environment(\.widgetFamily) var familia
    var body: some View {
        Group {
            if familia == .accessoryInline {
                if let p = e.post { Text("Hoje: \(p.titulo)") } else { Text("Hoje livre no Cria") }
            } else {
                VStack(alignment: .leading, spacing: 1) {
                    HStack(spacing: 4) {
                        Icone(nome: "calendario", tamanho: 11)
                        Text(e.post?.hora.map { "Post de hoje · \($0)" } ?? "Post de hoje").texto(11, 700)
                    }
                    Text(e.post?.titulo ?? (e.logado ? "Hoje está livre" : "Entre no Cria")).titulo(15).lineLimit(2)
                }.frame(maxWidth: .infinity, alignment: .leading)
            }
        }
        .widgetURL(e.post == nil && e.logado ? Endereco.novaIdeia : Endereco.postDeHoje)
        .containerBackground(Color.clear, for: .widget)
    }
}

struct BloqueadaWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "PostDeHojeBloqueada", provider: Provedor()) { BloqueadaView(e: $0) }
            .configurationDisplayName("Post de hoje")
            .description("O post de hoje na tela bloqueada.")
            .supportedFamilies([.accessoryRectangular, .accessoryInline])
    }
}

// MARK: Botão da tela bloqueada e da Central de Controle (iOS 18)

@available(iOS 18.0, *)
struct IdeiaPorVozControle: ControlWidget {
    var body: some ControlWidgetConfiguration {
        StaticControlConfiguration(kind: "br.com.criasocialclub.app.ideia-por-voz") {
            ControlWidgetButton(action: AbrirIdeiaPorVozIntent()) {
                Label("Ideia por voz", systemImage: "mic.fill")
            }
        }
        .displayName("Ideia por voz no Cria")
        .description("Abre o Cria já ouvindo a sua ideia.")
    }
}

@main
struct WidgetsDoCria: WidgetBundle {
    var body: some Widget {
        // Nova ideia por voz em primeiro na galeria (Walter, 26/11/2026).
        VozWidget()
        PostDeHojeWidget()
        PostLaranjaWidget()
        MetaWidget()
        SemanaWidget()
        BloqueadaWidget()
        if #available(iOS 18.0, *) { IdeiaPorVozControle() }
        // Papéis (29/11/2026): Hoje no Cria, social mídia, prestador e sequência.
        WidgetsDosPapeis().body
    }
}

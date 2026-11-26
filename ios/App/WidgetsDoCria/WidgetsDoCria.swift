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

enum Cor {
    static let laranja = Color(red: 0.918, green: 0.286, blue: 0.094)   // #EA4918
    static let creme = Color(red: 0.961, green: 0.953, blue: 0.906)     // #F5F3E7
    static let amarelo = Color(red: 1.0, green: 0.812, blue: 0.012)     // #FFCF03
    static let verde = Color(red: 0.004, green: 0.651, blue: 0.322)     // #01A652
    static let tinta = Color(red: 0.039, green: 0.039, blue: 0.039)     // #0A0A0A
    static let cinza = Color(red: 0.357, green: 0.341, blue: 0.306)     // #5B574E
    static let laranjaClaro = Color(red: 1.0, green: 0.89, blue: 0.851) // #FFE3D9
    static let amareloClaro = Color(red: 1.0, green: 0.965, blue: 0.78) // #FFF6C7
    static let verdeClaro = Color(red: 0.882, green: 0.961, blue: 0.914) // #E1F5E9
    static let apagado = Color.black.opacity(0.08)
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
}

enum Endereco {
    static let postDeHoje = URL(string: "br.com.criasocialclub.app://atalho/post-de-hoje")!
    static let novaIdeia = URL(string: "br.com.criasocialclub.app://atalho/nova-ideia")!
    static let ideiaPorVoz = URL(string: "br.com.criasocialclub.app://atalho/ideia-por-voz")!
    static let inicio = URL(string: "br.com.criasocialclub.app://atalho/inicio")!
}

// MARK: Dados

struct PostDoDia: Codable { let id: String; let titulo: String; let formato: String; let status: String; let hora: String? }
struct DiaDaSemana: Codable { let letra: String; let estado: String }
struct Meta: Codable { let feitos: Int; let total: Int }
struct Retrato: Codable {
    let logado: Bool
    let dia: String?
    let hoje: PostDoDia?
    let porDia: [String: PostDoDia]?
    let qtdHoje: Int?
    let meta: Meta?
    let semana: [DiaDaSemana]?
}

struct Entrada: TimelineEntry {
    let date: Date
    let logado: Bool
    let post: PostDoDia?
    let meta: Meta
    let semana: [DiaDaSemana]
    let hojeIndice: Int
}

func isoDoDia(_ d: Date) -> String {
    let c = Calendar.current.dateComponents([.year, .month, .day], from: d)
    return String(format: "%04d-%02d-%02d", c.year ?? 0, c.month ?? 0, c.day ?? 0)
}

func lerRetrato() -> Retrato? {
    guard let txt = UserDefaults(suiteName: "group.br.com.criasocialclub.app")?.string(forKey: "widget"),
          let dados = txt.data(using: .utf8) else { return nil }
    return try? JSONDecoder().decode(Retrato.self, from: dados)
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
    return Entrada(date: data, logado: true, post: post, meta: r.meta ?? Meta(feitos: 0, total: 3), semana: semana, hojeIndice: indice)
}

struct Provedor: TimelineProvider {
    func placeholder(in context: Context) -> Entrada {
        Entrada(date: Date(), logado: true,
                post: PostDoDia(id: "", titulo: "3 erros que travam seu Reels", formato: "Reels", status: "Produzindo", hora: "18h"),
                meta: Meta(feitos: 2, total: 4),
                semana: ["feito", "vazio", "feito", "hoje", "marcado", "vazio", "vazio"].enumerated().map { DiaDaSemana(letra: ["S", "T", "Q", "Q", "S", "S", "D"][$0.offset], estado: $0.element) },
                hojeIndice: 3)
    }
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
            Text(Self.caixaAlta(texto)).font(Letra.texto(10.5, 700)).tracking(0.6).lineLimit(1)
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
            Text(texto).font(Letra.texto(11, 700)).lineLimit(1)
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
            Text("Entre no Cria pra ver seu dia aqui").font(Letra.titulo(16)).foregroundStyle(Cor.tinta)
            Spacer(minLength: 0)
        }.frame(maxWidth: .infinity, alignment: .leading)
    }
}

struct DiaLivre: View {
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Rotulo(icone: "lampada", texto: "Hoje está livre")
            Text("Que tal anotar uma ideia?").font(Letra.titulo(17)).foregroundStyle(Cor.tinta).lineLimit(3)
            Spacer(minLength: 0)
            Chip(texto: "Nova ideia", fundo: Cor.laranja, cor: .white, icone: "mais")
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
            Text(p.titulo).font(Letra.titulo(17)).foregroundStyle(Cor.tinta).lineLimit(3).minimumScaleFactor(0.85)
            Spacer(minLength: 0)
            HStack(spacing: 4) {
                Chip(texto: p.formato, fundo: Cor.laranjaClaro, cor: Cor.laranja)
                Chip(texto: p.status, fundo: Cor.amareloClaro, cor: Color(red: 0.54, green: 0.43, blue: 0))
            }
        }.frame(maxWidth: .infinity, alignment: .leading)
    }

    var medio: some View {
        HStack(spacing: 12) {
            VStack(alignment: .leading, spacing: 6) {
                if let p = e.post {
                    Rotulo(icone: "calendario", texto: p.hora.map { "Post de hoje · \($0)" } ?? "Post de hoje")
                    Text(p.titulo).font(Letra.titulo(17)).foregroundStyle(Cor.tinta).lineLimit(3).minimumScaleFactor(0.85)
                    Spacer(minLength: 0)
                    Chip(texto: "Abrir roteiro", fundo: Cor.laranja, cor: .white, icone: "roteiro")
                } else {
                    Rotulo(icone: "lampada", texto: "Hoje está livre")
                    Text("Que tal anotar uma ideia?").font(Letra.titulo(17)).foregroundStyle(Cor.tinta)
                    Spacer(minLength: 0)
                    Link(destination: Endereco.novaIdeia) { Chip(texto: "Nova ideia", fundo: Cor.laranja, cor: .white, icone: "mais") }
                }
            }.frame(maxWidth: .infinity, alignment: .leading)
            Rectangle().fill(Cor.apagado).frame(width: 1.5).padding(.vertical, 2)
            VStack(alignment: .leading, spacing: 4) {
                Rotulo(icone: "alvo", texto: "Meta da semana", cor: Cor.cinza)
                HStack(alignment: .firstTextBaseline, spacing: 3) {
                    Text("\(e.meta.feitos)").font(Letra.titulo(30)).foregroundStyle(Cor.tinta)
                    Text("de \(e.meta.total)").font(Letra.titulo(17)).foregroundStyle(Cor.cinza)
                }
                Barra(feitos: e.meta.feitos, total: e.meta.total)
                Text("posts publicados").font(Letra.texto(11)).foregroundStyle(Cor.cinza)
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
                    Text(p.titulo).font(Letra.titulo(17)).foregroundStyle(.white).lineLimit(3).minimumScaleFactor(0.85)
                    Spacer(minLength: 0)
                    Text("\(p.formato) · \(p.status)").font(Letra.texto(12)).foregroundStyle(.white.opacity(0.9))
                }.frame(maxWidth: .infinity, alignment: .leading)
            } else {
                VStack(alignment: .leading, spacing: 6) {
                    Rotulo(icone: "lampada", texto: "Hoje está livre", cor: Cor.amarelo)
                    Text("Que tal anotar uma ideia?").font(Letra.titulo(17)).foregroundStyle(.white)
                    Spacer(minLength: 0)
                    Chip(texto: "Nova ideia", fundo: Cor.amarelo, cor: Cor.tinta, icone: "mais")
                }.frame(maxWidth: .infinity, alignment: .leading)
            }
        }
        .widgetURL(e.post == nil && e.logado ? Endereco.novaIdeia : Endereco.postDeHoje)
        .containerBackground(Cor.laranja, for: .widget)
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
                    Text("\(e.meta.feitos)/\(e.meta.total)").font(Letra.titulo(14))
                }.gaugeStyle(.accessoryCircular)
            } else {
                VStack(spacing: 6) {
                    ZStack {
                        AnelMeta(meta: e.meta)
                        Text("\(e.meta.feitos)/\(e.meta.total)").font(Letra.titulo(26)).foregroundStyle(.white)
                    }.frame(width: 92, height: 92)
                    Text("Meta da semana").font(Letra.texto(12, 700)).foregroundStyle(.white)
                }.frame(maxWidth: .infinity, maxHeight: .infinity)
            }
        }
        .widgetURL(Endereco.inicio)
        .containerBackground(familia == .accessoryCircular ? Color.clear : Cor.laranja, for: .widget)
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
    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Rotulo(icone: "alvo", texto: "Sua semana")
                Spacer()
                Chip(texto: "\(e.meta.feitos) de \(e.meta.total) posts", fundo: Cor.verdeClaro, cor: Cor.verde)
            }
            HStack(spacing: 0) {
                ForEach(Array(e.semana.enumerated()), id: \.offset) { i, d in
                    VStack(spacing: 5) {
                        Text(d.letra).font(Letra.texto(11, 700)).foregroundStyle(i == e.hojeIndice ? Cor.laranja : Cor.cinza)
                        bolinha(d.estado)
                    }.frame(maxWidth: .infinity)
                }
            }
            Spacer(minLength: 0)
            if !e.logado {
                Text("Entre no Cria pra ver sua semana").font(Letra.texto(12.5, 700)).foregroundStyle(Cor.tinta)
            } else if let p = e.post {
                (Text("Hoje: ").foregroundColor(Cor.laranja).font(Letra.texto(13, 800)) + Text(p.titulo).foregroundColor(Cor.tinta).font(Letra.texto(13, 600))).lineLimit(1)
            } else {
                (Text("Hoje: ").foregroundColor(Cor.laranja).font(Letra.texto(13, 800)) + Text("livre, que tal uma ideia?").foregroundColor(Cor.tinta).font(Letra.texto(13, 600))).lineLimit(1)
            }
        }
        .widgetURL(e.post == nil && e.logado ? Endereco.novaIdeia : Endereco.postDeHoje)
        .containerBackground(.white, for: .widget)
    }

    @ViewBuilder func bolinha(_ estado: String) -> some View {
        switch estado {
        case "feito": Circle().fill(Cor.verde).frame(width: 22, height: 22)
        case "hoje": Circle().fill(Cor.laranja).frame(width: 22, height: 22)
        case "marcado": Circle().strokeBorder(Color.black.opacity(0.2), style: StrokeStyle(lineWidth: 2, dash: [3, 3])).frame(width: 22, height: 22)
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
                        Circle().fill(Cor.laranja)
                        Icone(nome: "mic", tamanho: 24).foregroundStyle(.white)
                    }.frame(width: 48, height: 48)
                    Spacer(minLength: 0)
                    Text("Falar uma ideia").font(Letra.titulo(18)).foregroundStyle(Cor.tinta)
                    Text("Toca e fala. Vai pras suas Ideias.").font(Letra.texto(11.5)).foregroundStyle(Cor.cinza).lineLimit(2)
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
                        Text(e.post?.hora.map { "Post de hoje · \($0)" } ?? "Post de hoje").font(Letra.texto(11, 700))
                    }
                    Text(e.post?.titulo ?? (e.logado ? "Hoje está livre" : "Entre no Cria")).font(Letra.titulo(15)).lineLimit(2)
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
    }
}

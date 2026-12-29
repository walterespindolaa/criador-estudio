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
    // Fundo do widget de voz: amarelo no claro e um âmbar fechado no escuro,
    // pra o texto (que troca de cor) continuar legível (29/12/2026).
    static let amareloDeFundo = dupla(hex(0xFFCF03), hex(0x3A320F))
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
    /// O post que o widget mostra: o de hoje que ainda vai sair ou, sem nenhum
    /// hoje, o próximo marcado.
    let post: PostDoDia?
    let meta: Meta
    let semana: [DiaDaSemana]
    let hojeIndice: Int
    var retrato: Retrato? = nil
    /// Papel que este widget mostra: "criador", "social" ou "prestador".
    var papel: String = "criador"
    // Walter, 29/12/2026 ("melhore os widgets visto que temos mais funcoes"):
    // cada entrada sabe a hora dela, pra passar pro post seguinte, riscar a
    // agenda que já foi e recalcular "Hoje" e "Amanhã" sem o app aberto.
    var hojeIso: String = ""
    var minAgora: Int = 0
    var ehHoje: Bool = true
    var passou: Bool = false
    var quando: String? = nil
    var qtdHoje: Int = 0
    var depois: [ProximoPost] = []
    var horaBoa: String? = nil
    /// O retrato é de outro dia: o app não foi aberto hoje.
    var velho: Bool = false
}

func isoDoDia(_ d: Date) -> String {
    let c = Calendar.current.dateComponents([.year, .month, .day], from: d)
    return String(format: "%04d-%02d-%02d", c.year ?? 0, c.month ?? 0, c.day ?? 0)
}

func dataDoDia(_ iso: String) -> Date? {
    let p = iso.prefix(10).split(separator: "-").compactMap { Int($0) }
    guard p.count == 3 else { return nil }
    return Calendar.current.date(from: DateComponents(year: p[0], month: p[1], day: p[2]))
}

/// O mesmo rótulo do site (widgetPapeis.rotuloDoDia), contado a partir do dia
/// da entrada: Hoje, Amanhã, dia da semana (até 6 dias) ou dd/mm.
func rotuloDoDia(_ dia: String, _ hoje: String) -> String {
    guard let a = dataDoDia(hoje), let b = dataDoDia(dia) else { return dia }
    let n = Calendar.current.dateComponents([.day], from: a, to: b).day ?? 0
    if n == 0 { return "Hoje" }
    if n == 1 { return "Amanhã" }
    if n > 1 && n < 7 { return ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"][Calendar.current.component(.weekday, from: b) - 1] }
    return "\(dia.dropFirst(8).prefix(2))/\(dia.dropFirst(5).prefix(2))"
}

func horaCurta(_ min: Int) -> String { min % 60 == 0 ? "\(min / 60)h" : String(format: "%dh%02d", min / 60, min % 60) }

func entrada(_ data: Date, _ r: Retrato?) -> Entrada {
    let semanaPadrao = ["S", "T", "Q", "Q", "S", "S", "D"].map { DiaDaSemana(letra: $0, estado: "vazio") }
    let indice = (Calendar.current.component(.weekday, from: data) + 5) % 7 // segunda = 0
    let hojeIso = isoDoDia(data)
    let hm = Calendar.current.dateComponents([.hour, .minute], from: data)
    let agora = (hm.hour ?? 0) * 60 + (hm.minute ?? 0)
    guard let r, r.logado else {
        return Entrada(date: data, logado: false, post: nil, meta: Meta(feitos: 0, total: 3), semana: semanaPadrao, hojeIndice: indice,
                       hojeIso: hojeIso, minAgora: agora)
    }
    var semana = r.semana ?? semanaPadrao
    if r.dia != hojeIso, semana.count == 7 {
        semana = semana.enumerated().map { i, d in
            DiaDaSemana(letra: d.letra, estado: d.estado == "feito" ? "feito" : i == indice ? "hoje" : d.estado == "hoje" ? "vazio" : d.estado, qtd: d.qtd)
        }
    }
    var e = Entrada(date: data, logado: true, post: nil, meta: r.meta ?? Meta(feitos: 0, total: 3), semana: semana, hojeIndice: indice,
                    retrato: r, papel: r.papel ?? "criador", hojeIso: hojeIso, minAgora: agora)
    e.velho = r.dia != nil && r.dia != hojeIso
    e.horaBoa = r.horasBoas?.first { $0 >= agora }.map(horaCurta)
    guard let fila = r.proximos else {
        // Retrato antigo, sem a fila: o dia virou, pega o post desse dia no porDia.
        let post = r.dia == hojeIso ? r.hoje : r.porDia?[hojeIso]
        var antigo = Entrada(date: data, logado: true, post: post, meta: e.meta, semana: semana, hojeIndice: indice,
                             retrato: r, papel: e.papel, hojeIso: hojeIso, minAgora: agora)
        antigo.qtdHoje = r.dia == hojeIso ? (r.qtdHoje ?? 0) : 0
        antigo.velho = e.velho
        return antigo
    }
    let deHoje = fila.filter { $0.dia == hojeIso }
    let futuros = fila.filter { $0.dia > hojeIso }
    let aVir = deHoje.filter { ($0.min ?? -1) >= agora }
    let semHora = deHoje.filter { $0.min == nil }
    // Post com horário que já passou e segue sem publicar: sem outro com hora
    // pela frente, ele volta pra frente com "era 18h", pra pessoa não esquecer.
    // O "Agendado" fica de fora: a essa hora o Cria já publicou sozinho.
    let vencidos = deHoje.filter { ($0.min ?? Int.max) < agora && $0.status != "Agendado" }
    let ordem: [ProximoPost]
    var passou = false
    if aVir.isEmpty, let ultimo = vencidos.last { ordem = [ultimo] + semHora + futuros; passou = true }
    else { ordem = aVir + semHora + futuros }
    let atual = ordem.first
    var pronta = Entrada(date: data, logado: true, post: atual?.post, meta: e.meta, semana: semana, hojeIndice: indice,
                         retrato: r, papel: e.papel, hojeIso: hojeIso, minAgora: agora)
    pronta.ehHoje = atual.map { $0.dia == hojeIso } ?? true
    pronta.passou = passou
    pronta.quando = atual.flatMap { a in a.dia == hojeIso ? nil : [rotuloDoDia(a.dia, hojeIso), a.hora].compactMap { $0 }.joined(separator: " ") }
    pronta.qtdHoje = aVir.count + semHora.count + vencidos.count
    pronta.depois = Array(ordem.dropFirst())
    pronta.horaBoa = e.horaBoa
    pronta.velho = e.velho
    return pronta
}

/// As horas em que o widget muda sozinho: agora, cada meia-noite dos próximos
/// 7 dias e um minuto depois de cada horário do retrato (post, agenda, hora
/// boa). Tudo sai do retrato gravado, sem rede: é barato pro iPhone.
func momentosDoRetrato(_ r: Retrato?, agora: Date = Date()) -> [Date] {
    let cal = Calendar.current
    var datas: [Date] = []
    var dia = cal.startOfDay(for: agora)
    for _ in 0..<7 {
        dia = cal.date(byAdding: .day, value: 1, to: dia)!
        datas.append(dia)
    }
    if let r, r.logado {
        func momento(_ iso: String?, _ min: Int?) {
            guard let iso, let min, let d = dataDoDia(iso), let m = cal.date(byAdding: .minute, value: min + 1, to: d) else { return }
            datas.append(m)
        }
        for p in r.proximos ?? [] { momento(p.dia, p.min) }
        for m in r.horasBoas ?? [] { momento(r.dia, m) }
        for i in r.social?.agenda ?? [] { momento(r.dia, i.min) }
    }
    let limite = dia
    let unicos = Set(datas.filter { $0 > agora && $0 <= limite }).sorted()
    return [agora] + unicos.prefix(47)
}

struct Provedor: TimelineProvider {
    func placeholder(in context: Context) -> Entrada { Provedor.exemplo() }
    func getSnapshot(in context: Context, completion: @escaping (Entrada) -> Void) {
        completion(context.isPreview ? placeholder(in: context) : entrada(Date(), lerRetrato()))
    }
    func getTimeline(in context: Context, completion: @escaping (Timeline<Entrada>) -> Void) {
        // O app pede o redesenho sempre que grava um retrato novo; fora isso,
        // a linha do tempo se renova sozinha quando acaba (7 dias).
        let r = lerRetrato()
        completion(Timeline(entries: momentosDoRetrato(r).map { entrada($0, r) }, policy: .atEnd))
    }
}

// MARK: Pedaços

// Walter, 29/12/2026: o fundo de cada widget passa por aqui. No StandBy (iPhone
// deitado carregando) o iPhone tira o fundo e a tela é preta: o texto usa as
// cores do modo escuro pra não sumir. Na tela bloqueada e no modo "tingido" do
// iOS 18 o sistema já pinta tudo de uma cor só.
struct Moldura: ViewModifier {
    @Environment(\.widgetRenderingMode) var modo
    @Environment(\.showsWidgetContainerBackground) var comFundo
    @Environment(\.colorScheme) var esquema
    let fundo: Color
    func body(content: Content) -> some View {
        content
            .environment(\.colorScheme, !comFundo && modo == .fullColor ? .dark : esquema)
            .containerBackground(fundo, for: .widget)
    }
}

extension View {
    func moldura(_ fundo: Color) -> some View { modifier(Moldura(fundo: fundo)) }
}

/// Forma cheia atrás de um texto (chip, caixa, botão). No modo tingido tudo
/// vira a mesma cor, então a forma fica quase transparente e o texto aparece.
struct FundoDeForma<S: Shape>: View {
    @Environment(\.widgetRenderingMode) var modo
    let forma: S; let cor: Color
    var body: some View { forma.fill(modo == .fullColor ? cor : Color.primary.opacity(0.16)) }
}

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
            Text(Self.caixaAlta(texto)).texto(10.5, 700).tracking(0.6).lineLimit(1).minimumScaleFactor(0.8)
        }.foregroundStyle(cor).widgetAccentable()
    }
    static func caixaAlta(_ t: String) -> String {
        let partes = t.components(separatedBy: " · ")
        return ([partes[0].uppercased()] + partes.dropFirst()).joined(separator: " · ")
    }
}

// Walter, 29/12/2026: com mais de um post no dia, o rótulo diz quantos saem
// hoje, antes do horário do próximo. Sem post hoje, diz quando é o próximo.
func rotuloDeHoje(_ e: Entrada, _ base: String) -> String {
    if !e.ehHoje, let q = e.quando { return "Próximo · \(q)" }
    let inicio = e.qtdHoje > 1 ? "\(e.qtdHoje) saem hoje" : base
    guard let h = e.post?.hora else { return inicio }
    return e.passou ? "\(inicio) · era \(h)" : "\(inicio) · \(h)"
}

/// Onde o toque leva: o post mostrado (pelo id), a folha de ideia no dia livre
/// ou o Início (que pede o login) pra quem está fora da conta.
func urlDoPost(_ e: Entrada) -> URL {
    if !e.logado { return Endereco.inicio }
    guard let p = e.post else { return Endereco.novaIdeia }
    if !p.id.isEmpty, e.retrato?.proximos != nil { return Endereco.rota("/app/criando?post=\(p.id)") }
    return Endereco.postDeHoje
}

/// "Reels · Instagram": o formato e, quando o post tem rede escolhida, a rede.
func formatoERede(_ p: PostDoDia) -> String { p.rede.map { "\(p.formato) · \($0)" } ?? p.formato }

struct Chip: View {
    let texto: String; let fundo: Color; let cor: Color; var icone: String? = nil
    var body: some View {
        HStack(spacing: 3) {
            if let icone { Icone(nome: icone, tamanho: 10) }
            Text(texto).texto(11, 700).lineLimit(1)
        }
        .foregroundStyle(cor).padding(.horizontal, 8).padding(.vertical, 3)
        .background(FundoDeForma(forma: Capsule(), cor: fundo))
    }
}

/// Botão de ação dentro do widget médio e grande (no pequeno o iPhone só
/// aceita um toque pro widget inteiro).
struct BotaoAcao: View {
    let icone: String; let texto: String; let destino: URL; var cheio = false; var largo = false
    var body: some View {
        Link(destination: destino) {
            HStack(spacing: 4) {
                Icone(nome: icone, tamanho: 11)
                Text(texto).texto(11.5, 700).lineLimit(1)
            }
            .foregroundStyle(cheio ? Cor.sobreLaranja : Cor.laranja)
            .padding(.horizontal, 9).padding(.vertical, largo ? 8 : 5)
            .frame(maxWidth: largo ? .infinity : nil)
            .background(FundoDeForma(forma: Capsule(), cor: cheio ? Cor.laranja : Cor.laranjaClaro))
        }
    }
}

struct Barra: View {
    let feitos: Int; let total: Int
    var body: some View {
        GeometryReader { g in
            ZStack(alignment: .leading) {
                Capsule().fill(Cor.apagado)
                Capsule().fill(Cor.laranja).frame(width: g.size.width * min(1, CGFloat(feitos) / CGFloat(max(1, total)))).widgetAccentable()
            }
        }.frame(height: 7)
    }
}

struct SemLogin: View {
    /// Em cima do laranja cheio o texto é branco e o rótulo, amarelo.
    var sobreLaranja = false
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Rotulo(icone: "lampada", texto: "Cria", cor: sobreLaranja ? Cor.amarelo : Cor.laranja)
            Text("Entre no Cria pra ver seu dia aqui").titulo(16).foregroundStyle(sobreLaranja ? .white : Cor.tinta)
            Spacer(minLength: 0)
            Text("Toque pra entrar").texto(11.5, 700).foregroundStyle(sobreLaranja ? Color.white.opacity(0.9) : Cor.cinza)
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
        .widgetURL(urlDoPost(e))
        .moldura(Cor.creme)
    }

    func pequeno(_ p: PostDoDia) -> some View {
        VStack(alignment: .leading, spacing: 5) {
            Rotulo(icone: "calendario", texto: rotuloDeHoje(e, "Hoje"), cor: e.passou ? Cor.amareloTexto : Cor.laranja)
            Text(p.titulo).titulo(17).foregroundStyle(Cor.tinta).lineLimit(3).minimumScaleFactor(0.85)
            Spacer(minLength: 0)
            // A rede entra junto do formato (29/12/2026); o status segue no chip.
            Text(formatoERede(p)).texto(11.5, 600).foregroundStyle(Cor.cinza).lineLimit(1).minimumScaleFactor(0.85)
            Chip(texto: p.status, fundo: Cor.amareloClaro, cor: Cor.amareloTexto)
        }.frame(maxWidth: .infinity, alignment: .leading)
    }

    var medio: some View {
        HStack(spacing: 12) {
            VStack(alignment: .leading, spacing: 5) {
                if let p = e.post {
                    Rotulo(icone: "calendario", texto: rotuloDeHoje(e, "Post de hoje"), cor: e.passou ? Cor.amareloTexto : Cor.laranja)
                    Text(p.titulo).titulo(17).foregroundStyle(Cor.tinta).lineLimit(2).minimumScaleFactor(0.85)
                    // Sem horário marcado, o widget sugere a próxima hora boa do dia.
                    Text(e.ehHoje && p.hora == nil && e.horaBoa != nil ? "\(formatoERede(p)) · hora boa: \(e.horaBoa!)" : "\(formatoERede(p)) · \(p.status)")
                        .texto(11.5, 600).foregroundStyle(Cor.cinza).lineLimit(1).minimumScaleFactor(0.85)
                    Spacer(minLength: 0)
                    HStack(spacing: 6) {
                        Chip(texto: "Roteiro", fundo: Cor.laranja, cor: Cor.sobreLaranja, icone: "roteiro")
                        BotaoAcao(icone: "video", texto: "Prompter", destino: Endereco.atalho("prompter"))
                    }
                } else {
                    Rotulo(icone: "lampada", texto: "Hoje está livre")
                    Text("Que tal anotar uma ideia?").titulo(17).foregroundStyle(Cor.tinta).lineLimit(2).minimumScaleFactor(0.8)
                    if let h = e.horaBoa { Text("Hora boa pra postar hoje: \(h)").texto(11.5, 600).foregroundStyle(Cor.cinza).lineLimit(1) }
                    Spacer(minLength: 0)
                    HStack(spacing: 6) {
                        BotaoAcao(icone: "mais", texto: "Nova ideia", destino: Endereco.novaIdeia, cheio: true)
                        BotaoAcao(icone: "mic", texto: "Falar", destino: Endereco.ideiaPorVoz)
                    }
                }
            }.frame(maxWidth: .infinity, alignment: .leading)
            Rectangle().fill(Cor.apagado).frame(width: 1.5).padding(.vertical, 2)
            BlocoMeta(e: e).frame(width: 112, alignment: .leading)
        }
    }
}

/// Meta da semana em bloco: usado no médio do "Post de hoje" e da "Sequência".
struct BlocoMeta: View {
    let e: Entrada
    /// A sequência de semanas entra embaixo, menos no widget da própria sequência.
    var comSequencia = true
    var body: some View {
        let falta = max(0, e.meta.total - e.meta.feitos)
        VStack(alignment: .leading, spacing: 4) {
            Rotulo(icone: "alvo", texto: "Meta da semana", cor: Cor.cinza)
            HStack(alignment: .firstTextBaseline, spacing: 3) {
                Text("\(e.meta.feitos)").titulo(30).foregroundStyle(Cor.tinta).widgetAccentable()
                Text("de \(e.meta.total)").titulo(17).foregroundStyle(Cor.cinza)
            }
            Barra(feitos: e.meta.feitos, total: e.meta.total)
            Text(falta == 0 ? "meta batida" : falta == 1 ? "falta 1 post" : "faltam \(falta) posts").texto(11).foregroundStyle(falta == 0 ? Cor.verde : Cor.cinza)
            if comSequencia, let q = e.retrato?.sequencia, q.semanas > 0 {
                HStack(spacing: 3) {
                    Icone(nome: "chama", tamanho: 10)
                    Text(q.semanas == 1 ? "1 semana seguida" : "\(q.semanas) semanas seguidas").texto(10.5, 700).lineLimit(1).minimumScaleFactor(0.8)
                }.foregroundStyle(Cor.laranja)
            }
        }
    }
}

struct PostDeHojeWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "PostDeHoje", provider: Provedor()) { PostDeHojeView(e: $0) }
            .configurationDisplayName("Post de hoje")
            .description("O próximo post a sair, com o horário e a rede. No médio, a meta da semana.")
            .supportedFamilies([.systemSmall, .systemMedium])
    }
}

// MARK: B · Laranja cheio

struct PostLaranjaView: View {
    let e: Entrada
    var body: some View {
        Group {
            if !e.logado { SemLogin(sobreLaranja: true) }
            else if let p = e.post {
                VStack(alignment: .leading, spacing: 6) {
                    Rotulo(icone: "calendario", texto: rotuloDeHoje(e, "Hoje"), cor: Cor.amarelo)
                    Text(p.titulo).titulo(17).foregroundStyle(.white).lineLimit(3).minimumScaleFactor(0.85)
                    Spacer(minLength: 0)
                    Text(formatoERede(p)).texto(12, 700).foregroundStyle(.white).lineLimit(1).minimumScaleFactor(0.85)
                    Text(p.status).texto(11.5).foregroundStyle(.white.opacity(0.9)).lineLimit(1)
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
        .widgetURL(urlDoPost(e))
        .moldura(Cor.laranjaFixo)
    }
}

struct PostLaranjaWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "PostDeHojeLaranja", provider: Provedor()) { PostLaranjaView(e: $0) }
            .configurationDisplayName("Post de hoje laranja")
            .description("O próximo post a sair, com a cara do Cria.")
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
                .widgetAccentable()
        }
    }
}

struct MetaView: View {
    let e: Entrada
    @Environment(\.widgetFamily) var familia
    var body: some View {
        let falta = max(0, e.meta.total - e.meta.feitos)
        Group {
            if familia == .accessoryCircular {
                Gauge(value: Double(min(e.meta.feitos, e.meta.total)), in: 0...Double(max(1, e.meta.total))) {
                    Icone(nome: "alvo")
                } currentValueLabel: {
                    Text("\(e.meta.feitos)/\(e.meta.total)").titulo(14)
                }.gaugeStyle(.accessoryCircular).widgetAccentable()
            } else if !e.logado {
                SemLogin(sobreLaranja: true)
            } else {
                VStack(spacing: 4) {
                    ZStack {
                        AnelMeta(meta: e.meta)
                        Text("\(e.meta.feitos)/\(e.meta.total)").titulo(24).foregroundStyle(.white)
                    }.frame(width: 80, height: 80)
                    Text("Meta da semana").texto(12, 700).foregroundStyle(.white).lineLimit(1)
                    // O que falta pra bater a meta, em vez de só o número (29/12/2026).
                    Text(falta == 0 ? "Meta batida!" : falta == 1 ? "falta 1 post" : "faltam \(falta) posts")
                        .texto(11).foregroundStyle(.white.opacity(0.9)).lineLimit(1)
                }.frame(maxWidth: .infinity, maxHeight: .infinity)
            }
        }
        .widgetURL(Endereco.inicio)
        .moldura(familia == .accessoryCircular ? Color.clear : Cor.laranjaFixo)
    }
}

struct MetaWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "MetaDaSemana", provider: Provedor()) { MetaView(e: $0) }
            .configurationDisplayName("Meta da semana")
            .description("Quantos posts você publicou nesta semana e quantos faltam pra meta.")
            .supportedFamilies([.systemSmall, .accessoryCircular])
    }
}

// MARK: C · Sua semana

/// Bolinha do dia: verde no postado, laranja no de hoje, tracejada no marcado.
/// Com mais de um post no dia, o número aparece dentro (29/12/2026). No modo
/// tingido o "hoje" vira um anel, pra não se confundir com o postado.
struct Bolinha: View {
    @Environment(\.widgetRenderingMode) var modo
    let dia: DiaDaSemana
    var body: some View {
        let n = dia.qtd ?? 0
        ZStack {
            switch dia.estado {
            case "feito": Circle().fill(Cor.verde).widgetAccentable()
            case "hoje":
                if modo == .fullColor { Circle().fill(Cor.laranja) }
                else { Circle().strokeBorder(Color.primary, lineWidth: 3) }
            case "marcado": Circle().strokeBorder(Cor.cinza.opacity(0.6), style: StrokeStyle(lineWidth: 2, dash: [3, 3]))
            default: Circle().fill(Cor.apagado)
            }
            if n > 1 {
                Text("\(n)").texto(11, 800)
                    .foregroundStyle(dia.estado == "marcado" || modo != .fullColor ? Cor.cinza : Cor.sobreLaranja)
            }
        }.frame(width: 22, height: 22)
    }
}

struct SemanaView: View {
    let e: Entrada
    @Environment(\.dynamicTypeSize) var tamanho
    var body: some View {
        conteudo(acoes: true)
        .widgetURL(urlDoPost(e))
        .moldura(Cor.fundo)
    }

    /// Cabeçalho e os 7 dias: também entra no grande do "Hoje no Cria".
    var dias: some View {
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
                        Bolinha(dia: d)
                    }.frame(maxWidth: .infinity)
                }
            }
        }
    }

    func conteudo(acoes: Bool) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            dias
            Spacer(minLength: 0)
            HStack(spacing: 6) {
                linhaDeHoje.frame(maxWidth: .infinity, alignment: .leading)
                // Walter, 29/12/2026: dois botões de ação no médio.
                if acoes && e.logado {
                    BotaoAcao(icone: "mais", texto: "Ideia", destino: Endereco.novaIdeia, cheio: true)
                    BotaoAcao(icone: "video", texto: "Prompter", destino: Endereco.atalho("prompter"))
                }
            }
        }
    }

    @ViewBuilder var linhaDeHoje: some View {
        let forte = Letra.texto(13 * Letra.escala(tamanho), 800)
        let normal = Letra.texto(13 * Letra.escala(tamanho), 600)
        if !e.logado {
            Text("Entre no Cria pra ver sua semana").texto(12.5, 700).foregroundStyle(Cor.tinta).lineLimit(1)
        } else if let p = e.post {
            (Text(e.ehHoje ? "Hoje: " : "\(e.quando ?? "Próximo"): ").foregroundColor(Cor.laranja).font(forte) + Text(p.titulo).foregroundColor(Cor.tinta).font(normal)).lineLimit(1)
        } else {
            (Text("Hoje: ").foregroundColor(Cor.laranja).font(forte) + Text("livre, que tal uma ideia?").foregroundColor(Cor.tinta).font(normal)).lineLimit(1)
        }
    }
}

struct SemanaWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "SuaSemana", provider: Provedor()) { SemanaView(e: $0) }
            .configurationDisplayName("Sua semana")
            .description("Os 7 dias: verde no dia postado, laranja no de hoje, tracejado no marcado. Com botões de ideia e Prompter.")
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
                    Icone(nome: "mic", tamanho: 24).widgetAccentable()
                }
            } else {
                VStack(alignment: .leading, spacing: 6) {
                    ZStack {
                        FundoDeForma(forma: Circle(), cor: Cor.laranjaFixo)
                        Icone(nome: "mic", tamanho: 24).foregroundStyle(.white)
                    }.frame(width: 48, height: 48)
                    Spacer(minLength: 0)
                    Text("Falar uma ideia").titulo(18).foregroundStyle(Cor.tinta)
                    Text("Toca e fala. Vai pras suas Ideias.").texto(11.5).foregroundStyle(Cor.cinza).lineLimit(2)
                }.frame(maxWidth: .infinity, alignment: .leading)
            }
        }
        .widgetURL(Endereco.ideiaPorVoz)
        // Amarelo fixo: o texto escuro vale no claro e no escuro. No StandBy o
        // fundo some e a Moldura troca o texto pro claro.
        .moldura(familia == .accessoryCircular ? Color.clear : Cor.amareloDeFundo)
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
                // Uma linha só, ao lado da data: o horário vem antes do título.
                if !e.logado { Text("Entre no Cria") }
                else if let p = e.post {
                    Text("\(e.ehHoje ? (p.hora ?? "Hoje") : (e.quando ?? "Próximo")): \(p.titulo)")
                } else { Text("Hoje livre no Cria") }
            } else {
                VStack(alignment: .leading, spacing: 1) {
                    HStack(spacing: 4) {
                        Icone(nome: "calendario", tamanho: 11)
                        Text(rotuloDeHoje(e, "Post de hoje")).texto(11, 700).lineLimit(1)
                    }.widgetAccentable()
                    Text(e.post?.titulo ?? (e.logado ? "Hoje está livre" : "Entre no Cria")).titulo(15).lineLimit(e.post == nil ? 1 : 2)
                    if e.post == nil && e.logado { Text("Toque pra anotar uma ideia").texto(11.5).lineLimit(1) }
                }.frame(maxWidth: .infinity, alignment: .leading)
            }
        }
        .widgetURL(urlDoPost(e))
        .moldura(Color.clear)
    }
}

struct BloqueadaWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "PostDeHojeBloqueada", provider: Provedor()) { BloqueadaView(e: $0) }
            .configurationDisplayName("Próximo post")
            .description("O próximo post a sair, com o horário, na tela bloqueada.")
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

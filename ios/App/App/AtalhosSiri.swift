import AppIntents
import Foundation

// SIRI E APP ATALHOS (Walter, 26/11/2026: "pode fazer na siri e outras"; por
// papel em 29/11/2026). As ações aparecem no app Atalhos, no Spotlight e no
// botão de Ação do iPhone. As que abrem uma tela mandam um endereço
// "br.com.criasocialclub.app://atalho/..." pro site; as que só respondem leem
// o retrato que o app grava pros widgets (Comum/RetratoDoCria.swift).

private func abrir(_ caminho: String) {
    AtalhoDoApp.shared.abrir(URL(string: "br.com.criasocialclub.app://atalho/\(caminho)")!)
}

// MARK: Criador

@available(iOS 16.0, *)
struct IdeiaPorVozIntent: AppIntent {
    static var title: LocalizedStringResource = "Ideia por voz"
    static var description = IntentDescription("Abre o Cria já ouvindo a sua ideia.")
    static var openAppWhenRun: Bool = true
    @MainActor func perform() async throws -> some IntentResult { abrir("ideia-por-voz"); return .result() }
}

@available(iOS 16.0, *)
struct GravarComPrompterIntent: AppIntent {
    static var title: LocalizedStringResource = "Gravar com o Prompter"
    static var description = IntentDescription("Abre o Prompter do Cria.")
    static var openAppWhenRun: Bool = true
    @MainActor func perform() async throws -> some IntentResult { abrir("prompter"); return .result() }
}

@available(iOS 16.0, *)
struct PostDeHojeIntent: AppIntent {
    static var title: LocalizedStringResource = "Post de hoje"
    static var description = IntentDescription("Abre o roteiro do post marcado pra hoje.")
    static var openAppWhenRun: Bool = true
    @MainActor func perform() async throws -> some IntentResult { abrir("post-de-hoje"); return .result() }
}

// Walter, 29/12/2026: "Nova ideia" com texto opcional, pro app Atalhos e pra
// automação (ex.: ditar no relógio e mandar pro Cria). O texto vai no endereço
// e já entra no título da folha de ideia; sem texto, abre a folha em branco.
// Fica fora das frases da Siri porque o iPhone aceita no máximo 10 e frase não
// carrega texto livre; a frase "Nova ideia no Cria" segue na Ideia por voz.
@available(iOS 16.0, *)
struct NovaIdeiaIntent: AppIntent {
    static var title: LocalizedStringResource = "Nova ideia"
    static var description = IntentDescription("Abre o Cria na folha de ideia nova. Se vier um texto, ele já entra na ideia.")
    static var openAppWhenRun: Bool = true
    @Parameter(title: "Texto da ideia") var texto: String?
    @MainActor func perform() async throws -> some IntentResult {
        var c = URLComponents(string: "br.com.criasocialclub.app://atalho/nova-ideia")!
        let limpo = (texto ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        if !limpo.isEmpty { c.queryItems = [URLQueryItem(name: "texto", value: String(limpo.prefix(300)))] }
        if let url = c.url { AtalhoDoApp.shared.abrir(url) }
        return .result()
    }
}

// Walter, 29/12/2026: abre o calendário do Estou Criando no mês de hoje.
@available(iOS 16.0, *)
struct OQueSaiHojeIntent: AppIntent {
    static var title: LocalizedStringResource = "O que sai hoje"
    static var description = IntentDescription("Abre o calendário do Cria no dia de hoje.")
    static var openAppWhenRun: Bool = true
    @MainActor func perform() async throws -> some IntentResult { abrir("sai-hoje"); return .result() }
}

// Responde sem abrir o app.
@available(iOS 16.0, *)
struct QuantoFaltaMetaIntent: AppIntent {
    static var title: LocalizedStringResource = "Quanto falta pra minha meta"
    static var description = IntentDescription("Diz quantos posts faltam pra meta da semana.")
    func perform() async throws -> some IntentResult & ProvidesDialog {
        guard let r = lerRetrato(), r.logado, let m = r.meta else {
            return .result(dialog: "Abra o Cria uma vez pra eu saber da sua meta.")
        }
        let falta = max(0, m.total - m.feitos)
        if falta == 0 { return .result(dialog: "Meta batida! Você publicou \(m.feitos) de \(m.total) nesta semana.") }
        var frase = "Faltam \(falta) \(falta == 1 ? "post" : "posts"). Você publicou \(m.feitos) de \(m.total) nesta semana."
        if let p = r.hoje { frase += " O próximo é \"\(p.titulo)\"\(p.hora.map { ", hoje às \($0)" } ?? ", hoje")." }
        return .result(dialog: IntentDialog(stringLiteral: frase))
    }
}

// MARK: Social mídia

@available(iOS 16.0, *)
struct ClienteEntity: AppEntity {
    static var typeDisplayRepresentation: TypeDisplayRepresentation = "Cliente"
    static var defaultQuery = ClienteQuery()
    let id: String
    let nome: String
    var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(nome)") }
}

// A lista de clientes vem do retrato que o app grava ao abrir.
@available(iOS 16.0, *)
struct ClienteQuery: EntityStringQuery {
    private func todos() -> [ClienteEntity] {
        (lerRetrato()?.social?.clientes ?? []).map { ClienteEntity(id: $0.id, nome: $0.nome) }
    }
    func entities(for identifiers: [String]) async throws -> [ClienteEntity] {
        todos().filter { identifiers.contains($0.id) }
    }
    func entities(matching string: String) async throws -> [ClienteEntity] {
        let busca = string.folding(options: [.diacriticInsensitive, .caseInsensitive], locale: .current)
        return todos().filter { $0.nome.folding(options: [.diacriticInsensitive, .caseInsensitive], locale: .current).contains(busca) }
    }
    func suggestedEntities() async throws -> [ClienteEntity] { todos() }
}

@available(iOS 16.0, *)
struct NovoPostProClienteIntent: AppIntent {
    static var title: LocalizedStringResource = "Novo post pro cliente"
    static var description = IntentDescription("Abre um post novo na conta do cliente.")
    static var openAppWhenRun: Bool = true
    @Parameter(title: "Cliente") var cliente: ClienteEntity
    @MainActor func perform() async throws -> some IntentResult {
        abrir("novo-post?cliente=\(cliente.id.addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? "")")
        return .result()
    }
}

@available(iOS 16.0, *)
struct AbrirClienteIntent: AppIntent {
    static var title: LocalizedStringResource = "Abrir o cliente"
    static var description = IntentDescription("Abre a conta do cliente no Cria.")
    static var openAppWhenRun: Bool = true
    @Parameter(title: "Cliente") var cliente: ClienteEntity
    @MainActor func perform() async throws -> some IntentResult {
        abrir("cliente?id=\(cliente.id.addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? "")")
        return .result()
    }
}

@available(iOS 16.0, *)
struct AprovacoesIntent: AppIntent {
    static var title: LocalizedStringResource = "Aprovações no Cria"
    static var description = IntentDescription("Abre os posts que esperam o cliente aprovar.")
    static var openAppWhenRun: Bool = true
    @MainActor func perform() async throws -> some IntentResult { abrir("aprovacoes"); return .result() }
}

@available(iOS 16.0, *)
struct EntregasRevisarIntent: AppIntent {
    static var title: LocalizedStringResource = "Entregas pra revisar"
    static var description = IntentDescription("Abre as entregas dos prestadores que esperam a sua revisão.")
    static var openAppWhenRun: Bool = true
    @MainActor func perform() async throws -> some IntentResult { abrir("entregas-revisar"); return .result() }
}

@available(iOS 16.0, *)
struct NovaTarefaIntent: AppIntent {
    static var title: LocalizedStringResource = "Nova tarefa no Cria"
    static var description = IntentDescription("Abre uma tarefa nova.")
    static var openAppWhenRun: Bool = true
    @MainActor func perform() async throws -> some IntentResult { abrir("nova-tarefa"); return .result() }
}

// MARK: Prestador

@available(iOS 16.0, *)
struct MinhasDemandasIntent: AppIntent {
    static var title: LocalizedStringResource = "Minhas demandas"
    static var description = IntentDescription("Abre as peças que você tem pra fazer.")
    static var openAppWhenRun: Bool = true
    @MainActor func perform() async throws -> some IntentResult { abrir("minhas-demandas"); return .result() }
}

@available(iOS 16.0, *)
struct MarcarComoEntregueIntent: AppIntent {
    static var title: LocalizedStringResource = "Marcar como entregue"
    static var description = IntentDescription("Abre a sua próxima entrega pra você colar o link e marcar.")
    static var openAppWhenRun: Bool = true
    @MainActor func perform() async throws -> some IntentResult { abrir("marcar-entregue"); return .result() }
}

// Responde sem abrir o app.
@available(iOS 16.0, *)
struct OQueEntregoHojeIntent: AppIntent {
    static var title: LocalizedStringResource = "O que entrego hoje"
    static var description = IntentDescription("Diz as peças que você entrega hoje.")
    func perform() async throws -> some IntentResult & ProvidesDialog {
        guard let r = lerRetrato(), r.logado, let p = r.prestador else {
            return .result(dialog: "Abra o Cria como prestador uma vez pra eu saber das suas entregas.")
        }
        let hoje = p.semana.filter { $0.dia == "Hoje" && $0.status != "entregue" && $0.status != "aprovada" }
        if hoje.isEmpty { return .result(dialog: "Nada pra entregar hoje.") }
        let lista = hoje.prefix(3).map { "\($0.titulo) da \($0.cliente)" }.joined(separator: "; ")
        let ajustes = hoje.filter { $0.status == "ajuste" }.count
        let frase = "\(hoje.count == 1 ? "1 peça" : "\(hoje.count) peças") hoje: \(lista).\(ajustes > 0 ? " \(ajustes) com ajuste pedido." : "")"
        return .result(dialog: IntentDialog(stringLiteral: frase))
    }
}

// MARK: Frases da Siri (até 10)

@available(iOS 16.0, *)
struct AtalhosDoCria: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(intent: IdeiaPorVozIntent(), phrases: [
            "Nova ideia no \(.applicationName)",
            "Anotar ideia no \(.applicationName)",
            "Ideia por voz no \(.applicationName)",
        ])
        AppShortcut(intent: QuantoFaltaMetaIntent(), phrases: [
            "Quanto falta pra minha meta no \(.applicationName)",
            "Como está minha meta no \(.applicationName)",
        ])
        AppShortcut(intent: PostDeHojeIntent(), phrases: [
            "Post de hoje no \(.applicationName)",
            "Qual o post de hoje no \(.applicationName)",
        ])
        AppShortcut(intent: GravarComPrompterIntent(), phrases: [
            "Gravar com o \(.applicationName)",
            "Abrir o Prompter do \(.applicationName)",
        ])
        AppShortcut(intent: AprovacoesIntent(), phrases: [
            "Aprovações no \(.applicationName)",
            "Ver aprovações no \(.applicationName)",
        ])
        AppShortcut(intent: NovoPostProClienteIntent(), phrases: [
            "Novo post pro \(\.$cliente) no \(.applicationName)",
            "Novo post pro cliente \(\.$cliente) no \(.applicationName)",
        ])
        AppShortcut(intent: AbrirClienteIntent(), phrases: [
            "Abrir o cliente \(\.$cliente) no \(.applicationName)",
            "Abrir \(\.$cliente) no \(.applicationName)",
        ])
        AppShortcut(intent: EntregasRevisarIntent(), phrases: [
            "Entregas pra revisar no \(.applicationName)",
        ])
        AppShortcut(intent: MinhasDemandasIntent(), phrases: [
            "Minhas demandas no \(.applicationName)",
        ])
        AppShortcut(intent: OQueEntregoHojeIntent(), phrases: [
            "O que entrego hoje no \(.applicationName)",
            "Minhas entregas de hoje no \(.applicationName)",
        ])
    }
}

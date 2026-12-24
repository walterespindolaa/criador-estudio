import Foundation
import AppIntents

// RETRATO DO CRIA (26/11/2026, papéis em 29/11/2026). O app grava na pasta
// comum (App Group) um retrato já montado pelo site (src/lib/widgetNativo.ts);
// os widgets, a Siri e os atalhos do ícone leem daqui. Este arquivo entra no
// app e na extensão dos widgets.

let grupoDoApp = "group.br.com.criasocialclub.app"

struct PostDoDia: Codable { let id: String; let titulo: String; let formato: String; let status: String; let hora: String? }
struct DiaDaSemana: Codable { let letra: String; let estado: String }
struct Meta: Codable { let feitos: Int; let total: Int }
struct Sequencia: Codable { let semanas: Int; let recorde: Int }

// Social mídia: tudo de todos os clientes.
struct ItemComCliente: Codable { let cliente: String; let texto: String; let rota: String; let hora: String? }
struct Captacao: Codable { let quando: String; let cliente: String; let onde: String?; let rota: String }
struct MaisAntiga: Codable { let cliente: String; let dias: Int }
struct ClienteDoRetrato: Codable { let id: String; let nome: String }
struct DadosSocial: Codable {
    let aprovacoes: Int
    let revisar: Int
    let saemHoje: Int
    let maisAntiga: MaisAntiga?
    let itens: [ItemComCliente]
    let captacao: Captacao?
    let agenda: [ItemComCliente]
    let clientes: [ClienteDoRetrato]
}

// Prestador: o que entregar, pra quem e quando.
struct Entrega: Codable { let quando: String; let titulo: String; let cliente: String; let rota: String }
struct Demanda: Codable { let dia: String; let cliente: String; let titulo: String; let status: String; let rota: String }
struct AReceber: Codable { let valor: String; let pecas: Int; let quando: String? }
struct DadosPrestador: Codable {
    let proxima: Entrega?
    let semana: [Demanda]
    let receber: AReceber?
    let hoje: Int
    let ajustes: Int
    let novas: Int
}

struct Retrato: Codable {
    let logado: Bool
    let dia: String?
    let hoje: PostDoDia?
    let porDia: [String: PostDoDia]?
    let qtdHoje: Int?
    let meta: Meta?
    let semana: [DiaDaSemana]?
    // Papéis (29/11/2026). "criador", "social" ou "prestador".
    let papel: String?
    let papeis: [String]?
    let sequencia: Sequencia?
    let social: DadosSocial?
    let prestador: DadosPrestador?
}

func lerRetrato() -> Retrato? {
    guard let txt = UserDefaults(suiteName: grupoDoApp)?.string(forKey: "widget"),
          let dados = txt.data(using: .utf8) else { return nil }
    return try? JSONDecoder().decode(Retrato.self, from: dados)
}

enum Endereco {
    static func atalho(_ nome: String) -> URL { URL(string: "br.com.criasocialclub.app://atalho/\(nome)")! }
    /// Abre uma tela do Cria pelo caminho (/socialmidia/...). O site confere o caminho.
    static func rota(_ caminho: String) -> URL {
        var c = URLComponents(string: "br.com.criasocialclub.app://atalho/abrir")!
        c.queryItems = [URLQueryItem(name: "rota", value: caminho)]
        return c.url ?? atalho("inicio")
    }
    static let postDeHoje = atalho("post-de-hoje")
    static let novaIdeia = atalho("nova-ideia")
    static let ideiaPorVoz = atalho("ideia-por-voz")
    static let inicio = atalho("inicio")
}

// Quem tem dois papéis escolhe no widget qual mostrar (iPhone e iPad).
@available(iOS 16.0, *)
enum PapelEscolhido: String, AppEnum {
    case automatico, criador, social, prestador
    static var typeDisplayRepresentation: TypeDisplayRepresentation = "Papel"
    static var caseDisplayRepresentations: [PapelEscolhido: DisplayRepresentation] = [
        .automatico: "O último aberto no app",
        .criador: "Criador",
        .social: "Social mídia",
        .prestador: "Prestador",
    ]
}

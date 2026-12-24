import Foundation
import UIKit
import Capacitor
import WidgetKit
import AppIntents

// RETRATO PROS WIDGETS (26/11/2026, papéis em 29/11/2026). O site manda o
// retrato já montado (src/lib/widgetNativo); aqui grava na pasta comum do app
// (App Group), pede pro iPhone redesenhar os widgets, troca os atalhos do
// ícone pelo papel aberto e atualiza a lista de clientes da Siri.
@objc(DadosWidget)
public class DadosWidget: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "DadosWidget"
    public let jsName = "DadosWidget"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "salvar", returnType: CAPPluginReturnPromise)
    ]

    #if DEBUG
    // Só no desenvolvimento: "-retratoDeTeste <arquivo.json>" grava um retrato de
    // exemplo (social mídia e prestador) pra conferir os widgets no simulador, e
    // o site não sobrescreve enquanto o app estiver aberto assim.
    private var emTeste = false
    #endif

    override public func load() {
        #if DEBUG
        let args = CommandLine.arguments
        if let i = args.firstIndex(of: "-retratoDeTeste"), i + 1 < args.count,
           let txt = try? String(contentsOfFile: args[i + 1], encoding: .utf8) {
            emTeste = true
            UserDefaults(suiteName: grupoDoApp)?.set(txt, forKey: "widget")
            WidgetCenter.shared.reloadAllTimelines()
            let papel = lerRetrato()?.papel ?? "criador"
            DispatchQueue.main.async { UIApplication.shared.shortcutItems = Self.atalhos(papel: papel) }
        }
        #endif
        // Primeira abertura: os atalhos do criador até o login dizer o papel.
        DispatchQueue.main.async {
            if UIApplication.shared.shortcutItems?.isEmpty ?? true {
                UIApplication.shared.shortcutItems = Self.atalhos(papel: "criador")
            }
        }
    }

    @objc func salvar(_ call: CAPPluginCall) {
        #if DEBUG
        if emTeste { call.resolve(); return }
        #endif
        let dados = call.getString("dados") ?? "{}"
        UserDefaults(suiteName: grupoDoApp)?.set(dados, forKey: "widget")
        WidgetCenter.shared.reloadAllTimelines()
        let papel = lerRetrato()?.papel ?? "criador"
        DispatchQueue.main.async { UIApplication.shared.shortcutItems = Self.atalhos(papel: papel) }
        if #available(iOS 16.0, *) { AtalhosDoCria.updateAppShortcutParameters() }
        call.resolve()
    }

    // Atalhos do ícone (toque longo) por papel. Eram fixos no Info.plist; agora
    // mudam ao entrar, conforme o login.
    static func atalhos(papel: String) -> [UIApplicationShortcutItem] {
        let lista: [(String, String, String)]
        switch papel {
        case "social":
            lista = [("aprovacoes", "Aprovações", "atalho-aprovacoes"),
                     ("entregas-revisar", "Entregas pra revisar", "atalho-revisar"),
                     ("nova-tarefa", "Nova tarefa", "atalho-tarefa"),
                     ("novo-post", "Novo post", "atalho-novo-post")]
        case "prestador":
            lista = [("minhas-demandas", "Minhas demandas", "atalho-demandas"),
                     ("entrego-hoje", "O que entrego hoje", "atalho-relogio"),
                     ("marcar-entregue", "Marcar como entregue", "atalho-entregue")]
        default:
            lista = [("nova-ideia", "Nova ideia", "atalho-ideia"),
                     ("ideia-por-voz", "Ideia por voz", "atalho-voz"),
                     ("prompter", "Prompter", "atalho-prompter"),
                     ("post-de-hoje", "Post de hoje", "atalho-hoje")]
        }
        return lista.map { nome, titulo, icone in
            UIApplicationShortcutItem(type: "br.com.criasocialclub.app.\(nome)", localizedTitle: titulo, localizedSubtitle: nil,
                                      icon: UIApplicationShortcutIcon(templateImageName: icone),
                                      userInfo: ["url": "br.com.criasocialclub.app://atalho/\(nome)" as NSString])
        }
    }
}

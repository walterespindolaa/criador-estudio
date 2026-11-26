import AppIntents
import Foundation

// AÇÃO "IDEIA POR VOZ" DO BOTÃO DA TELA BLOQUEADA E DA CENTRAL DE CONTROLE
// (iOS 18, 26/11/2026). Este arquivo entra no app e na extensão dos widgets: o
// iPhone abre o app (openAppWhenRun) e roda a versão do app, que manda pra Nova
// ideia já ouvindo. Na extensão não faz nada além de pedir pra abrir o app.
@available(iOS 16.0, *)
struct AbrirIdeiaPorVozIntent: AppIntent {
    static var title: LocalizedStringResource = "Ideia por voz no Cria"
    static var description = IntentDescription("Abre o Cria já ouvindo a sua ideia.")
    static var openAppWhenRun: Bool = true

    @MainActor
    func perform() async throws -> some IntentResult {
        #if !WIDGET_EXTENSION
        AtalhoDoApp.shared.abrir(URL(string: "br.com.criasocialclub.app://atalho/ideia-por-voz")!)
        #endif
        return .result()
    }
}

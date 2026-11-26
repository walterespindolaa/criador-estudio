import UIKit
import Capacitor

// ATALHOS DO APP (26/11/2026). Atalho do ícone (toque longo), Siri e o app
// Atalhos chegam aqui como um endereço "br.com.criasocialclub.app://atalho/...".
// O site recebe pelo mesmo caminho da volta do Google (App appUrlOpen) e decide
// a tela (components/nativo/AtalhosDoApp). Se o app ainda está abrindo, guarda
// e entrega quando a tela do Capacitor aparecer.
final class AtalhoDoApp {
    static let shared = AtalhoDoApp()
    private var pronto = false
    private var pendente: URL?

    func telaPronta() {
        pronto = true
        if let url = pendente {
            pendente = nil
            entregar(url)
        }
    }

    func abrir(_ url: URL) {
        if pronto { entregar(url) } else { pendente = url }
    }

    @discardableResult
    func abrir(_ item: UIApplicationShortcutItem) -> Bool {
        guard let texto = item.userInfo?["url"] as? String, let url = URL(string: texto) else { return false }
        abrir(url)
        return true
    }

    private func entregar(_ url: URL) {
        NotificationCenter.default.post(name: .capacitorOpenURL, object: ["url": url, "options": [:] as [String: Any]])
    }
}

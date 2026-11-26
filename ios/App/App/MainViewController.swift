import UIKit
import Capacitor

// Tela principal do app (26/11/2026): a mesma do Capacitor, só registrando os
// plugins que moram dentro do próprio app (hoje, o Entrar com a Apple).
class MainViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(EntrarComApple())
    }
}

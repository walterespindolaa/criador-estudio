import UIKit
import Capacitor

// Tela principal do app (26/11/2026): a mesma do Capacitor, só registrando os
// plugins que moram dentro do próprio app (Entrar com a Apple, Compartilhado, SegundoPlano, Contador e CompraApple).
class MainViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(EntrarComApple())
        bridge?.registerPluginInstance(Compartilhado())
        bridge?.registerPluginInstance(SegundoPlano())
        bridge?.registerPluginInstance(Contador())
        bridge?.registerPluginInstance(CompraApple())
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        AtalhoDoApp.shared.telaPronta()
    }
}

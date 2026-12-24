import Foundation
import Capacitor

// O QUE CHEGOU PELO COMPARTILHAR (26/11/2026). A extensão "CompartilharComCria"
// guarda o pacote na pasta comum do app (App Group). Aqui o site pega e apaga,
// pra não mostrar duas vezes. Os arquivos ficam no disco até o próximo
// compartilhamento; o site lê pelo endereço que o Capacitor dá pra eles.
@objc(Compartilhado)
public class Compartilhado: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "Compartilhado"
    public let jsName = "Compartilhado"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "pegar", returnType: CAPPluginReturnPromise)
    ]
    private let grupo = "group.br.com.criasocialclub.app"

    @objc func pegar(_ call: CAPPluginCall) {
        guard let defaults = UserDefaults(suiteName: grupo),
              let bruto = defaults.string(forKey: "compartilhado"),
              let dados = bruto.data(using: .utf8),
              let pacote = try? JSONSerialization.jsonObject(with: dados) as? [String: Any] else {
            call.resolve(["tem": false])
            return
        }
        defaults.removeObject(forKey: "compartilhado")
        var resposta = pacote
        resposta["tem"] = true
        call.resolve(resposta)
    }
}

import UIKit
import Capacitor

// ENVIO DE VÍDEO EM SEGUNDO PLANO (26/11/2026, item 7). Enquanto um vídeo sobe,
// o site pede ao iPhone pra continuar rodando quando a pessoa sai do app. O iOS
// dá um tempo extra (em geral perto de 30 segundos); se não der pra terminar,
// o envio por partes (tus) retoma de onde parou quando ela volta.
@objc(SegundoPlano)
public class SegundoPlano: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "SegundoPlano"
    public let jsName = "SegundoPlano"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "comecar", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "terminar", returnType: CAPPluginReturnPromise)
    ]
    private var tarefas: [String: UIBackgroundTaskIdentifier] = [:]

    @objc func comecar(_ call: CAPPluginCall) {
        let id = UUID().uuidString
        DispatchQueue.main.async {
            let tarefa = UIApplication.shared.beginBackgroundTask(withName: "Envio de vídeo do Cria") { [weak self] in
                self?.encerrar(id)
            }
            self.tarefas[id] = tarefa
            call.resolve(["id": id])
        }
    }

    @objc func terminar(_ call: CAPPluginCall) {
        let id = call.getString("id") ?? ""
        DispatchQueue.main.async {
            self.encerrar(id)
            call.resolve()
        }
    }

    private func encerrar(_ id: String) {
        guard let tarefa = tarefas.removeValue(forKey: id), tarefa != .invalid else { return }
        UIApplication.shared.endBackgroundTask(tarefa)
    }
}

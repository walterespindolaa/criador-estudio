import Foundation
import Capacitor
import WidgetKit

// RETRATO PROS WIDGETS (26/11/2026). O site manda o post de hoje, a meta e a
// semana já montados (src/lib/widgetNativo); aqui grava na pasta comum do app
// (App Group) e pede pro iPhone redesenhar os widgets.
@objc(DadosWidget)
public class DadosWidget: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "DadosWidget"
    public let jsName = "DadosWidget"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "salvar", returnType: CAPPluginReturnPromise)
    ]

    @objc func salvar(_ call: CAPPluginCall) {
        let dados = call.getString("dados") ?? "{}"
        UserDefaults(suiteName: "group.br.com.criasocialclub.app")?.set(dados, forKey: "widget")
        WidgetCenter.shared.reloadAllTimelines()
        call.resolve()
    }
}

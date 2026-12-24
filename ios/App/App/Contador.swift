import UIKit
import Capacitor
import UserNotifications

// CONTADOR NO ÍCONE (26/11/2026, item 8): posts de hoje + aprovações
// pendentes. O número só aparece se a pessoa deixou o Cria mandar avisos (o
// mesmo pedido dos avisos do dia, que inclui o número no ícone).
@objc(Contador)
public class Contador: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "Contador"
    public let jsName = "Contador"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "definir", returnType: CAPPluginReturnPromise)
    ]

    @objc func definir(_ call: CAPPluginCall) {
        let n = max(0, call.getInt("n") ?? 0)
        if #available(iOS 16.0, *) {
            UNUserNotificationCenter.current().setBadgeCount(n) { _ in call.resolve() }
        } else {
            DispatchQueue.main.async {
                UIApplication.shared.applicationIconBadgeNumber = n
                call.resolve()
            }
        }
    }
}

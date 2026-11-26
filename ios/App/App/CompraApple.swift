import Foundation
import Capacitor
import StoreKit

// ASSINATURA PELA APPLE NO IPHONE (Walter, 26/11/2026: "Sim, pela Apple").
// Plugin do próprio app, StoreKit 2 direto, sem pacote de terceiros. O site e o
// PWA seguem no Stripe; aqui só o app do iPhone.
//
// - produtos: lê da App Store os planos (preço já na moeda e no formato da
//   pessoa, como a Apple exige mostrar).
// - comprar: abre a folha de compra da Apple com o id da conta do Cria
//   (appAccountToken), pra a assinatura cair na conta certa no servidor.
// - restaurar: o "Restaurar compras" que a Apple exige.
// Toda compra confirmada devolve o recibo assinado (jws); o site manda pra
// função apple-assinatura, que confere a assinatura da Apple e libera o plano.
@objc(CompraApple)
public class CompraApple: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "CompraApple"
    public let jsName = "CompraApple"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "produtos", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "comprar", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "restaurar", returnType: CAPPluginReturnPromise)
    ]

    private var ouvinte: Task<Void, Never>?

    override public func load() {
        // Renovação, compra aprovada depois (Pedir para Comprar) ou feita em
        // outro aparelho: chega aqui. Avisa o site, que manda pro servidor.
        ouvinte = Task.detached { [weak self] in
            for await resultado in Transaction.updates {
                guard case .verified(let t) = resultado else { continue }
                await t.finish()
                self?.notifyListeners("compra", data: ["jws": resultado.jwsRepresentation, "produto": t.productID])
            }
        }
    }

    deinit { ouvinte?.cancel() }

    @objc func produtos(_ call: CAPPluginCall) {
        let ids = call.getArray("ids", String.self) ?? []
        Task {
            do {
                let lista = try await Product.products(for: ids)
                var saida: [[String: Any]] = []
                for p in lista {
                    var item: [String: Any] = [
                        "id": p.id,
                        "nome": p.displayName,
                        "preco": p.displayPrice,
                        "valor": NSDecimalNumber(decimal: p.price).doubleValue,
                    ]
                    if let assinatura = p.subscription {
                        item["periodo"] = Self.periodo(assinatura.subscriptionPeriod)
                        // Teste grátis da Apple (se o Walter configurar um). Só
                        // aparece pra quem a Apple diz que ainda tem direito.
                        if let intro = assinatura.introductoryOffer {
                            item["introDireito"] = await assinatura.isEligibleForIntroOffer
                            item["introPeriodo"] = Self.periodo(intro.period)
                            item["introGratis"] = intro.paymentMode == .freeTrial
                        }
                    }
                    saida.append(item)
                }
                call.resolve(["produtos": saida])
            } catch {
                call.reject("Não consegui falar com a App Store.", "loja", error)
            }
        }
    }

    @objc func comprar(_ call: CAPPluginCall) {
        guard let id = call.getString("id"),
              let conta = call.getString("conta"), let token = UUID(uuidString: conta) else {
            call.reject("Faltou o plano ou a conta.", "dados")
            return
        }
        Task {
            do {
                guard let produto = try await Product.products(for: [id]).first else {
                    call.reject("Esse plano não está na App Store.", "sem_produto")
                    return
                }
                let resultado = try await produto.purchase(options: [.appAccountToken(token)])
                switch resultado {
                case .success(let verificado):
                    guard case .verified(let t) = verificado else {
                        call.reject("A Apple não confirmou a compra.", "nao_verificada")
                        return
                    }
                    await t.finish()
                    call.resolve(["estado": "comprado", "jws": verificado.jwsRepresentation, "produto": t.productID])
                case .pending:
                    // Pedir para Comprar (família) ou banco confirmando: chega depois pelo ouvinte.
                    call.resolve(["estado": "pendente"])
                case .userCancelled:
                    call.resolve(["estado": "cancelado"])
                @unknown default:
                    call.resolve(["estado": "cancelado"])
                }
            } catch {
                call.reject(error.localizedDescription, "erro", error)
            }
        }
    }

    @objc func restaurar(_ call: CAPPluginCall) {
        Task {
            do { try await AppStore.sync() } catch { /* sem conta na App Store: segue com o que tiver */ }
            var recibos: [String] = []
            for await resultado in Transaction.currentEntitlements {
                if case .verified = resultado { recibos.append(resultado.jwsRepresentation) }
            }
            call.resolve(["recibos": recibos])
        }
    }

    private static func periodo(_ p: Product.SubscriptionPeriod) -> String {
        switch p.unit {
        case .day: return "\(p.value)d"
        case .week: return "\(p.value)w"
        case .month: return "\(p.value)m"
        case .year: return "\(p.value)y"
        @unknown default: return "\(p.value)"
        }
    }
}

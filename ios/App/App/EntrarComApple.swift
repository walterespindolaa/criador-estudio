import Foundation
import Capacitor
import AuthenticationServices

// ENTRAR COM A APPLE (Walter, 26/11/2026). Plugin do próprio app, sem pacote de
// terceiros: só chama o "Entrar com a Apple" do iOS e devolve o token pro site,
// que entra no Supabase com signInWithIdToken. A Apple exige essa opção porque o
// app tem login com Google (diretriz 4.8).
@objc(EntrarComApple)
public class EntrarComApple: CAPPlugin, CAPBridgedPlugin, ASAuthorizationControllerDelegate, ASAuthorizationControllerPresentationContextProviding {
    public let identifier = "EntrarComApple"
    public let jsName = "EntrarComApple"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "entrar", returnType: CAPPluginReturnPromise)
    ]

    private var chamada: CAPPluginCall?

    @objc func entrar(_ call: CAPPluginCall) {
        // O site manda o nonce já em SHA-256; a Apple devolve ele dentro do token
        // e o Supabase confere com o original.
        let nonce = call.getString("nonce") ?? ""
        chamada = call
        DispatchQueue.main.async {
            let pedido = ASAuthorizationAppleIDProvider().createRequest()
            pedido.requestedScopes = [.fullName, .email]
            if !nonce.isEmpty { pedido.nonce = nonce }
            let controle = ASAuthorizationController(authorizationRequests: [pedido])
            controle.delegate = self
            controle.presentationContextProvider = self
            controle.performRequests()
        }
    }

    public func presentationAnchor(for controller: ASAuthorizationController) -> ASPresentationAnchor {
        return bridge?.webView?.window ?? ASPresentationAnchor()
    }

    public func authorizationController(controller: ASAuthorizationController, didCompleteWithAuthorization authorization: ASAuthorization) {
        guard let call = chamada else { return }
        chamada = nil
        guard let cred = authorization.credential as? ASAuthorizationAppleIDCredential,
              let dados = cred.identityToken,
              let token = String(data: dados, encoding: .utf8) else {
            call.reject("sem_token")
            return
        }
        call.resolve([
            "token": token,
            "nome": cred.fullName?.givenName ?? "",
            "sobrenome": cred.fullName?.familyName ?? "",
            "email": cred.email ?? ""
        ])
    }

    public func authorizationController(controller: ASAuthorizationController, didCompleteWithError error: Error) {
        guard let call = chamada else { return }
        chamada = nil
        let cancelou = (error as? ASAuthorizationError)?.code == .canceled
        call.reject(cancelou ? "cancelado" : error.localizedDescription, cancelou ? "cancelado" : "erro")
    }
}

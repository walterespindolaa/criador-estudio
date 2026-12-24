import UIKit
import UniformTypeIdentifiers

// COMPARTILHAR COM O CRIA (Walter, 26/11/2026: "sobre compartilhar das redes
// sociais pode ja fazer pro iphone"). A pessoa aperta Compartilhar num Reels,
// TikTok ou post do LinkedIn e escolhe o Cria. Esta extensão guarda o link, o
// texto e até 4 fotos ou vídeos na pasta comum do app (App Group) e abre o Cria,
// que mostra o "Você compartilhou isto com o Cria" e salva como ideia ou
// referência (o mesmo fluxo do PWA, components/pwa/SharedIntake).
class ShareViewController: UIViewController {
    private let grupo = "group.br.com.criasocialclub.app"
    private let endereco = URL(string: "br.com.criasocialclub.app://compartilhar")!
    private var feito = false

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = UIColor.black.withAlphaComponent(0.25)
        let cartao = UIView()
        cartao.backgroundColor = UIColor(red: 0.98, green: 0.98, blue: 0.96, alpha: 1)
        cartao.layer.cornerRadius = 28
        cartao.translatesAutoresizingMaskIntoConstraints = false
        let rotulo = UILabel()
        rotulo.text = "Mandando pro Cria..."
        rotulo.font = .systemFont(ofSize: 17, weight: .semibold)
        rotulo.textAlignment = .center
        rotulo.numberOfLines = 0
        rotulo.tag = 1
        rotulo.translatesAutoresizingMaskIntoConstraints = false
        cartao.addSubview(rotulo)
        view.addSubview(cartao)
        NSLayoutConstraint.activate([
            cartao.centerXAnchor.constraint(equalTo: view.centerXAnchor),
            cartao.centerYAnchor.constraint(equalTo: view.centerYAnchor),
            cartao.widthAnchor.constraint(equalToConstant: 300),
            rotulo.topAnchor.constraint(equalTo: cartao.topAnchor, constant: 28),
            rotulo.bottomAnchor.constraint(equalTo: cartao.bottomAnchor, constant: -28),
            rotulo.leadingAnchor.constraint(equalTo: cartao.leadingAnchor, constant: 24),
            rotulo.trailingAnchor.constraint(equalTo: cartao.trailingAnchor, constant: -24),
        ])
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        if feito { return }
        feito = true
        Task { await receber() }
    }

    private func receber() async {
        var textos: [String] = []
        var arquivos: [[String: String]] = []
        let gerente = FileManager.default
        let pasta = gerente.containerURL(forSecurityApplicationGroupIdentifier: grupo)?
            .appendingPathComponent("compartilhado", isDirectory: true)
        if let pasta {
            try? gerente.removeItem(at: pasta)
            try? gerente.createDirectory(at: pasta, withIntermediateDirectories: true)
        }

        for item in (extensionContext?.inputItems as? [NSExtensionItem]) ?? [] {
            if let t = item.attributedContentText?.string.trimmingCharacters(in: .whitespacesAndNewlines), !t.isEmpty {
                textos.append(t)
            }
            for anexo in item.attachments ?? [] {
                if anexo.hasItemConformingToTypeIdentifier(UTType.url.identifier),
                   let u = try? await anexo.loadItem(forTypeIdentifier: UTType.url.identifier) as? URL, !u.isFileURL {
                    textos.append(u.absoluteString)
                    continue
                }
                if anexo.hasItemConformingToTypeIdentifier(UTType.plainText.identifier),
                   let s = try? await anexo.loadItem(forTypeIdentifier: UTType.plainText.identifier) as? String {
                    textos.append(s)
                    continue
                }
                guard let pasta, arquivos.count < 4 else { continue }
                for (tipo, nome) in [(UTType.movie, "video"), (UTType.image, "image")]
                where anexo.hasItemConformingToTypeIdentifier(tipo.identifier) {
                    if let destino = await copiar(anexo, tipo: tipo, para: pasta) {
                        arquivos.append(["caminho": destino.path, "tipo": nome])
                    }
                    break
                }
            }
        }

        // Sem repetir o mesmo link que veio no texto e no anexo.
        var vistos = Set<String>()
        let texto = textos.filter { vistos.insert($0).inserted }.joined(separator: "\n")
        let pacote: [String: Any] = ["texto": texto, "arquivos": arquivos, "em": Date().timeIntervalSince1970 * 1000]
        if let dados = try? JSONSerialization.data(withJSONObject: pacote) {
            UserDefaults(suiteName: grupo)?.set(String(data: dados, encoding: .utf8), forKey: "compartilhado")
        }

        await MainActor.run {
            (view.viewWithTag(1) as? UILabel)?.text = "Pronto! Abra o Cria pra salvar."
            abrirOCria()
        }
        try? await Task.sleep(nanoseconds: 900_000_000)
        await MainActor.run { extensionContext?.completeRequest(returningItems: nil) }
    }

    private func copiar(_ anexo: NSItemProvider, tipo: UTType, para pasta: URL) async -> URL? {
        await withCheckedContinuation { cont in
            anexo.loadFileRepresentation(forTypeIdentifier: tipo.identifier) { arquivo, _ in
                guard let arquivo else { cont.resume(returning: nil); return }
                let destino = pasta.appendingPathComponent(UUID().uuidString + "." + (arquivo.pathExtension.isEmpty ? "bin" : arquivo.pathExtension))
                do {
                    try FileManager.default.copyItem(at: arquivo, to: destino)
                    cont.resume(returning: destino)
                } catch {
                    cont.resume(returning: nil)
                }
            }
        }
    }

    // Extensão não pode chamar UIApplication.open direto. Sobe a cadeia de
    // telas até o UIApplication e chama o mesmo método por baixo. Se o iOS
    // recusar, o texto já diz pra abrir o Cria, e o app pega ao abrir.
    private func abrirOCria() {
        let seletor = NSSelectorFromString("openURL:options:completionHandler:")
        var atual: UIResponder? = self
        while let r = atual {
            if let app = r as? UIApplication, app.responds(to: seletor) {
                typealias Abrir = @convention(c) (AnyObject, Selector, NSURL, NSDictionary, AnyObject?) -> Void
                let f = unsafeBitCast(app.method(for: seletor), to: Abrir.self)
                f(app, seletor, endereco as NSURL, NSDictionary(), nil)
                return
            }
            atual = r.next
        }
    }
}

import AppIntents
import Foundation

// SIRI E APP ATALHOS (Walter, 26/11/2026: "pode fazer na siri e outras").
// "E aí Siri, nova ideia no Cria" abre o app já ouvindo a ideia. As mesmas
// ações aparecem no app Atalhos, no Spotlight e no botão de Ação do iPhone.

@available(iOS 16.0, *)
struct IdeiaPorVozIntent: AppIntent {
    static var title: LocalizedStringResource = "Ideia por voz"
    static var description = IntentDescription("Abre o Cria já ouvindo a sua ideia.")
    static var openAppWhenRun: Bool = true

    @MainActor
    func perform() async throws -> some IntentResult {
        AtalhoDoApp.shared.abrir(URL(string: "br.com.criasocialclub.app://atalho/ideia-por-voz")!)
        return .result()
    }
}

@available(iOS 16.0, *)
struct GravarComPrompterIntent: AppIntent {
    static var title: LocalizedStringResource = "Gravar com o Prompter"
    static var description = IntentDescription("Abre o Prompter do Cria.")
    static var openAppWhenRun: Bool = true

    @MainActor
    func perform() async throws -> some IntentResult {
        AtalhoDoApp.shared.abrir(URL(string: "br.com.criasocialclub.app://atalho/prompter")!)
        return .result()
    }
}

@available(iOS 16.0, *)
struct PostDeHojeIntent: AppIntent {
    static var title: LocalizedStringResource = "Post de hoje"
    static var description = IntentDescription("Abre o roteiro do post marcado pra hoje.")
    static var openAppWhenRun: Bool = true

    @MainActor
    func perform() async throws -> some IntentResult {
        AtalhoDoApp.shared.abrir(URL(string: "br.com.criasocialclub.app://atalho/post-de-hoje")!)
        return .result()
    }
}

@available(iOS 16.0, *)
struct AtalhosDoCria: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(intent: IdeiaPorVozIntent(), phrases: [
            "Nova ideia no \(.applicationName)",
            "Anotar ideia no \(.applicationName)",
            "Ideia por voz no \(.applicationName)",
        ])
        AppShortcut(intent: GravarComPrompterIntent(), phrases: [
            "Gravar com o \(.applicationName)",
            "Abrir o Prompter do \(.applicationName)",
        ])
        AppShortcut(intent: PostDeHojeIntent(), phrases: [
            "Post de hoje no \(.applicationName)",
            "Qual o post de hoje no \(.applicationName)",
        ])
    }
}

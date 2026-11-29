package br.com.criasocialclub.app;

import android.content.Context;
import android.content.Intent;
import android.content.pm.ShortcutInfo;
import android.content.pm.ShortcutManager;
import android.graphics.drawable.Icon;
import android.net.Uri;
import android.os.Build;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayList;
import java.util.List;

/* RETRATO PROS WIDGETS NO ANDROID (26/11/2026, papéis em 29/11/2026). O site
   manda o retrato já montado (src/lib/widgetNativo e widgetPapeis); aqui grava,
   pede pros widgets se redesenharem e troca os atalhos do ícone (toque longo)
   pelo papel do login aberto. Mesmo formato do iPhone. */
@CapacitorPlugin(name = "DadosWidget")
public class DadosWidgetPlugin extends Plugin {
    @Override
    public void load() {
        // Primeira abertura: os atalhos do criador até o login dizer o papel.
        if (Build.VERSION.SDK_INT >= 25) {
            ShortcutManager sm = getContext().getSystemService(ShortcutManager.class);
            if (sm != null && sm.getDynamicShortcuts().isEmpty()) definirAtalhos(getContext(), "criador");
        }
    }

    @PluginMethod
    public void salvar(PluginCall call) {
        String dados = call.getString("dados", "{}");
        WidgetsCria.gravar(getContext(), dados);
        WidgetsCria.atualizarTodos(getContext());
        definirAtalhos(getContext(), WidgetsPapel.papel(WidgetsCria.ler(getContext())));
        call.resolve();
    }

    static void definirAtalhos(Context c, String papel) {
        if (Build.VERSION.SDK_INT < 25) return;
        ShortcutManager sm = c.getSystemService(ShortcutManager.class);
        if (sm == null) return;
        String[][] lista;
        switch (papel) {
            case "social":
                lista = new String[][]{{"aprovacoes", "Aprovações"}, {"entregas-revisar", "Entregas pra revisar"}, {"nova-tarefa", "Nova tarefa"}, {"novo-post", "Novo post"}};
                break;
            case "prestador":
                lista = new String[][]{{"minhas-demandas", "Minhas demandas"}, {"entrego-hoje", "O que entrego hoje"}, {"marcar-entregue", "Marcar como entregue"}};
                break;
            default:
                lista = new String[][]{{"ideia-por-voz", "Ideia por voz"}, {"nova-ideia", "Nova ideia"}, {"prompter", "Prompter"}, {"post-de-hoje", "Post de hoje"}};
        }
        List<ShortcutInfo> atalhos = new ArrayList<>();
        int rank = 0;
        for (String[] a : lista) {
            Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse("br.com.criasocialclub.app://atalho/" + a[0]), c, MainActivity.class);
            atalhos.add(new ShortcutInfo.Builder(c, a[0])
                .setShortLabel(a[1])
                .setIcon(Icon.createWithResource(c, icone(a[0])))
                .setIntent(i)
                .setRank(rank++)
                .build());
        }
        try { sm.setDynamicShortcuts(atalhos); } catch (Exception e) { /* limite do sistema: segue sem */ }
    }

    static int icone(String nome) {
        switch (nome) {
            case "aprovacoes": return R.drawable.atalho_aprovacoes;
            case "entregas-revisar": return R.drawable.atalho_revisar;
            case "nova-tarefa": return R.drawable.atalho_tarefa;
            case "novo-post": return R.drawable.atalho_novo_post;
            case "minhas-demandas": return R.drawable.atalho_demandas;
            case "entrego-hoje": return R.drawable.atalho_relogio;
            case "marcar-entregue": return R.drawable.atalho_entregue;
            case "ideia-por-voz": return R.drawable.atalho_voz;
            case "prompter": return R.drawable.atalho_prompter;
            case "post-de-hoje": return R.drawable.atalho_hoje;
            default: return R.drawable.atalho_ideia;
        }
    }
}

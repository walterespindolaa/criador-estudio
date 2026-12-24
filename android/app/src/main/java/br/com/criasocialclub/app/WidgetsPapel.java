package br.com.criasocialclub.app;

import android.content.Context;
import android.view.View;
import android.widget.RemoteViews;
import org.json.JSONArray;
import org.json.JSONObject;

/* WIDGETS POR PAPEL NO ANDROID (Walter, 29/11/2026: "Aprovado, pode codar").
   Os mesmos do iPhone. No Android o widget mostra o papel do último login
   aberto no app (no iPhone dá pra escolher). Leem o retrato que o app grava
   (src/lib/widgetPapeis.ts). Tocar abre a tela certa pelo endereço do app. */
final class WidgetsPapel {
    private WidgetsPapel() {}

    static String papel(JSONObject r) { return r.optString("papel", "criador"); }

    /* Widget pequeno de um número ou uma entrega (layout widget_numero). */
    static RemoteViews numero(Context c, int icone, String rotulo, String grande, String l1, String l2, String atalho, int req) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_numero);
        v.setImageViewResource(R.id.icone, icone);
        v.setTextViewText(R.id.rotulo, rotulo.toUpperCase(new java.util.Locale("pt", "BR")));
        v.setTextViewText(R.id.grande, grande);
        v.setViewVisibility(R.id.grande, grande.isEmpty() ? View.GONE : View.VISIBLE);
        v.setTextViewText(R.id.linha1, l1);
        v.setViewVisibility(R.id.linha1, l1.isEmpty() ? View.GONE : View.VISIBLE);
        v.setTextViewText(R.id.linha2, l2);
        v.setViewVisibility(R.id.linha2, l2.isEmpty() ? View.GONE : View.VISIBLE);
        v.setOnClickPendingIntent(R.id.raiz, WidgetsCria.abrir(c, atalho, req));
        return v;
    }

    /* Rota de uma tela do Cria pelo endereço do app ("atalho/abrir?rota=..."). */
    static String rota(String caminho) {
        return "abrir?rota=" + android.net.Uri.encode(caminho);
    }

    static String plural(int n, String um, String varios) { return n + " " + (n == 1 ? um : varios); }

    /* Hoje no Cria: social mídia, prestador ou criador. */
    static RemoteViews hoje(Context c, JSONObject r) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_hoje_papel);
        int[] linhas = {R.id.linha1, R.id.linha2, R.id.linha3, R.id.linha4};
        int[] dias = {R.id.dia1, R.id.dia2, R.id.dia3, R.id.dia4};
        int[] clis = {R.id.cli1, R.id.cli2, R.id.cli3, R.id.cli4};
        int[] txts = {R.id.txt1, R.id.txt2, R.id.txt3, R.id.txt4};
        for (int l : linhas) v.setViewVisibility(l, View.GONE);
        v.setViewVisibility(R.id.vazio, View.GONE);
        String p = papel(r);
        JSONObject s = r.optJSONObject("social");
        JSONObject pr = r.optJSONObject("prestador");
        if (!WidgetsCria.logado(r)) {
            v.setTextViewText(R.id.rotulo, "CRIA");
            v.setViewVisibility(R.id.numeros, View.GONE);
            v.setTextViewText(R.id.vazio, "Entre no Cria pra ver seu dia aqui");
            v.setViewVisibility(R.id.vazio, View.VISIBLE);
            v.setOnClickPendingIntent(R.id.raiz, WidgetsCria.abrir(c, "inicio", 90));
        } else if ("social".equals(p) && s != null) {
            v.setImageViewResource(R.id.icone, R.drawable.w_caixa);
            v.setTextViewText(R.id.rotulo, "HOJE NA OPERAÇÃO");
            v.setViewVisibility(R.id.numeros, View.VISIBLE);
            v.setTextViewText(R.id.num1, String.valueOf(s.optInt("aprovacoes")));
            v.setTextColor(R.id.num1, c.getColor(s.optInt("aprovacoes") > 0 ? R.color.cria_laranja : R.color.cria_tinta));
            v.setTextViewText(R.id.num1_txt, "aprovações paradas");
            v.setTextViewText(R.id.num2, String.valueOf(s.optInt("revisar")));
            v.setTextViewText(R.id.num2_txt, "entregas pra revisar");
            v.setTextViewText(R.id.num3, String.valueOf(s.optInt("saemHoje")));
            v.setTextViewText(R.id.num3_txt, "posts saem hoje");
            JSONArray itens = s.optJSONArray("itens");
            int n = itens == null ? 0 : Math.min(4, itens.length());
            for (int i = 0; i < n; i++) {
                JSONObject it = itens.optJSONObject(i);
                v.setViewVisibility(linhas[i], View.VISIBLE);
                v.setViewVisibility(dias[i], View.GONE);
                v.setTextViewText(clis[i], it.optString("cliente"));
                v.setTextViewText(txts[i], it.optString("texto"));
                v.setOnClickPendingIntent(linhas[i], WidgetsCria.abrir(c, rota(it.optString("rota", "/socialmidia/aprovacoes")), 91 + i));
            }
            if (n == 0) { v.setTextViewText(R.id.vazio, "Nada parado. Bom dia de trabalho!"); v.setViewVisibility(R.id.vazio, View.VISIBLE); }
            v.setOnClickPendingIntent(R.id.raiz, WidgetsCria.abrir(c, "aprovacoes", 90));
        } else if ("prestador".equals(p) && pr != null) {
            v.setImageViewResource(R.id.icone, R.drawable.w_lista);
            int aj = pr.optInt("ajustes");
            v.setTextViewText(R.id.rotulo, "DEMANDAS DA SEMANA" + (aj > 0 ? " · " + plural(aj, "ajuste", "ajustes") : ""));
            v.setViewVisibility(R.id.numeros, View.GONE);
            JSONArray sem = pr.optJSONArray("semana");
            int n = sem == null ? 0 : Math.min(4, sem.length());
            for (int i = 0; i < n; i++) {
                JSONObject d = sem.optJSONObject(i);
                v.setViewVisibility(linhas[i], View.VISIBLE);
                v.setViewVisibility(dias[i], View.VISIBLE);
                v.setTextViewText(dias[i], d.optString("dia"));
                v.setTextViewText(clis[i], d.optString("cliente"));
                v.setTextViewText(txts[i], d.optString("titulo") + " · " + nomeStatus(d.optString("status")));
                v.setOnClickPendingIntent(linhas[i], WidgetsCria.abrir(c, rota(d.optString("rota", "/socialmidia/demandas")), 91 + i));
            }
            if (n == 0) { v.setTextViewText(R.id.vazio, "Nenhuma demanda nesta semana."); v.setViewVisibility(R.id.vazio, View.VISIBLE); }
            v.setOnClickPendingIntent(R.id.raiz, WidgetsCria.abrir(c, "minhas-demandas", 90));
        } else {
            // Criador: post de hoje e meta da semana.
            v.setImageViewResource(R.id.icone, R.drawable.w_calendario);
            JSONObject post = WidgetsCria.postDeHoje(r);
            int[] m = WidgetsCria.meta(r);
            v.setTextViewText(R.id.rotulo, WidgetsCria.rotulo(post == null ? "Hoje está livre" : "Post de hoje", post));
            v.setViewVisibility(R.id.numeros, View.VISIBLE);
            v.setTextViewText(R.id.num1, String.valueOf(m[0]));
            v.setTextColor(R.id.num1, c.getColor(R.color.cria_tinta));
            v.setTextViewText(R.id.num1_txt, "de " + m[1] + " posts na semana");
            JSONObject q = r.optJSONObject("sequencia");
            v.setTextViewText(R.id.num2, String.valueOf(q == null ? 0 : q.optInt("semanas")));
            v.setTextViewText(R.id.num2_txt, "semanas batendo a meta");
            v.setViewVisibility(R.id.caixa3, View.GONE);
            v.setTextViewText(R.id.vazio, post == null ? "Que tal anotar uma ideia?" : post.optString("titulo"));
            v.setViewVisibility(R.id.vazio, View.VISIBLE);
            v.setOnClickPendingIntent(R.id.raiz, WidgetsCria.abrir(c, post == null ? "nova-ideia" : "post-de-hoje", 90));
        }
        return v;
    }

    static String nomeStatus(String s) {
        switch (s) {
            case "fazendo": return "Fazendo";
            case "ajuste": return "Ajuste";
            case "aprovada": return "Aprovada";
            case "entregue": return "Entregue";
            default: return "Nova";
        }
    }
}

package br.com.criasocialclub.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import java.util.Calendar;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

/* WIDGETS DO CRIA NO ANDROID (Walter, 26/11/2026: "Sim, faz"). Os mesmos do
   iPhone, com o de voz em primeiro: Nova ideia por voz, Post de hoje (creme e
   laranja), Hoje e meta, Meta da semana e Sua semana. Leem o retrato que o app
   grava ao abrir (DadosWidgetPlugin) e viram o dia sozinhos pelo porDia.
   Tocar abre o app pelo endereço do app (br.com.criasocialclub.app://atalho/...). */
final class WidgetsCria {
    static final String PREFS = "cria_widget";
    static final Class<?>[] TODOS = {
        WidgetVoz.class, WidgetPostHoje.class, WidgetPostLaranja.class,
        WidgetHojeEMeta.class, WidgetMeta.class, WidgetSemana.class,
        // Por papel (29/11/2026): social mídia, prestador e sequência.
        WidgetHojePapel.class, WidgetSequencia.class, WidgetAprovacoes.class, WidgetCaptacao.class,
        WidgetProximaEntrega.class, WidgetReceber.class,
    };

    private WidgetsCria() {}

    static void gravar(Context c, String json) {
        c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString("widget", json).apply();
    }

    static JSONObject ler(Context c) {
        SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        try { return new JSONObject(p.getString("widget", "{}")); } catch (Exception e) { return new JSONObject(); }
    }

    static boolean logado(JSONObject j) { return j.optBoolean("logado", false); }

    static String hojeIso() {
        Calendar c = Calendar.getInstance();
        return String.format(Locale.US, "%04d-%02d-%02d", c.get(Calendar.YEAR), c.get(Calendar.MONTH) + 1, c.get(Calendar.DAY_OF_MONTH));
    }

    /* Post de hoje; se o dia virou depois do retrato, pega o do porDia. */
    static JSONObject postDeHoje(JSONObject j) {
        String hoje = hojeIso();
        if (hoje.equals(j.optString("dia"))) return j.optJSONObject("hoje");
        JSONObject porDia = j.optJSONObject("porDia");
        return porDia == null ? null : porDia.optJSONObject(hoje);
    }

    static int[] meta(JSONObject j) {
        JSONObject m = j.optJSONObject("meta");
        int total = m == null ? 3 : Math.max(1, m.optInt("total", 3));
        return new int[]{ m == null ? 0 : m.optInt("feitos", 0), total };
    }

    /* Índice de hoje na semana (segunda = 0). */
    static int indiceHoje() {
        int d = Calendar.getInstance().get(Calendar.DAY_OF_WEEK); // domingo = 1
        return (d + 5) % 7;
    }

    static String[] semana(JSONObject j) {
        String[] estados = {"vazio", "vazio", "vazio", "vazio", "vazio", "vazio", "vazio"};
        JSONArray s = j.optJSONArray("semana");
        if (s != null) for (int i = 0; i < 7 && i < s.length(); i++) {
            JSONObject d = s.optJSONObject(i);
            if (d != null) estados[i] = d.optString("estado", "vazio");
        }
        if (!hojeIso().equals(j.optString("dia"))) {
            int hoje = indiceHoje();
            for (int i = 0; i < 7; i++) {
                if ("feito".equals(estados[i])) continue;
                if (i == hoje) estados[i] = "hoje";
                else if ("hoje".equals(estados[i])) estados[i] = "vazio";
            }
        }
        return estados;
    }

    /* "Post de hoje" + hora: só o rótulo em maiúscula, a hora como se lê. */
    static String rotulo(String base, JSONObject post) {
        String hora = post == null ? "" : post.optString("hora", "");
        String r = base.toUpperCase(new Locale("pt", "BR"));
        return hora.isEmpty() || "null".equals(hora) ? r : r + " · " + hora;
    }

    static PendingIntent abrir(Context c, String atalho, int req) {
        Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse("br.com.criasocialclub.app://atalho/" + atalho), c, MainActivity.class);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(c, req, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    static void atualizarTodos(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        for (Class<?> cls : TODOS) {
            int[] ids = m.getAppWidgetIds(new ComponentName(c, cls));
            if (ids.length == 0) continue;
            Intent i = new Intent(c, cls);
            i.setAction(AppWidgetManager.ACTION_APPWIDGET_UPDATE);
            i.putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids);
            c.sendBroadcast(i);
        }
    }
}

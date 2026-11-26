package br.com.criasocialclub.app;

import android.content.Context;
import android.view.View;
import android.widget.RemoteViews;
import org.json.JSONObject;

/* Post de hoje e meta da semana (opção A, médio). */
public class WidgetHojeEMeta extends WidgetBase {
    @Override
    protected RemoteViews montar(Context c, JSONObject r) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_hoje_meta);
        JSONObject p = WidgetsCria.postDeHoje(r);
        int[] m = WidgetsCria.meta(r);
        if (!WidgetsCria.logado(r)) {
            v.setTextViewText(R.id.rotulo, "CRIA");
            v.setTextViewText(R.id.titulo, "Entre no Cria pra ver seu dia aqui");
            v.setViewVisibility(R.id.botao, View.GONE);
            v.setOnClickPendingIntent(R.id.raiz, WidgetsCria.abrir(c, "inicio", 40));
        } else if (p == null) {
            v.setTextViewText(R.id.rotulo, "HOJE ESTÁ LIVRE");
            v.setTextViewText(R.id.titulo, "Que tal anotar uma ideia?");
            v.setTextViewText(R.id.botao, "+  Nova ideia");
            v.setViewVisibility(R.id.botao, View.VISIBLE);
            v.setOnClickPendingIntent(R.id.raiz, WidgetsCria.abrir(c, "nova-ideia", 40));
        } else {
            v.setTextViewText(R.id.rotulo, WidgetsCria.rotulo("Post de hoje", p));
            v.setTextViewText(R.id.titulo, p.optString("titulo"));
            v.setTextViewText(R.id.botao, "Abrir roteiro");
            v.setViewVisibility(R.id.botao, View.VISIBLE);
            v.setOnClickPendingIntent(R.id.raiz, WidgetsCria.abrir(c, "post-de-hoje", 40));
        }
        v.setTextViewText(R.id.meta_feitos, String.valueOf(m[0]));
        v.setTextViewText(R.id.meta_total, "de " + m[1]);
        v.setProgressBar(R.id.meta_barra, m[1], Math.min(m[0], m[1]), false);
        return v;
    }
}

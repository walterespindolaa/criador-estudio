package br.com.criasocialclub.app;

import android.content.Context;
import android.view.View;
import android.widget.RemoteViews;
import org.json.JSONObject;

/* Post de hoje, creme (opção A, pequeno). Dia livre: convida pra Nova ideia. */
public class WidgetPostHoje extends WidgetBase {
    @Override
    protected RemoteViews montar(Context c, JSONObject r) {
        return montarPost(c, r, R.layout.widget_post, 20);
    }

    static RemoteViews montarPost(Context c, JSONObject r, int layout, int req) {
        RemoteViews v = new RemoteViews(c.getPackageName(), layout);
        JSONObject p = WidgetsCria.postDeHoje(r);
        if (!WidgetsCria.logado(r)) {
            v.setTextViewText(R.id.rotulo, "CRIA");
            v.setTextViewText(R.id.titulo, "Entre no Cria pra ver seu dia aqui");
            v.setViewVisibility(R.id.chips, View.GONE);
            v.setViewVisibility(R.id.botao_ideia, View.GONE);
            v.setOnClickPendingIntent(R.id.raiz, WidgetsCria.abrir(c, "inicio", req));
        } else if (p == null) {
            v.setTextViewText(R.id.rotulo, "HOJE ESTÁ LIVRE");
            v.setTextViewText(R.id.titulo, "Que tal anotar uma ideia?");
            v.setViewVisibility(R.id.chips, View.GONE);
            v.setViewVisibility(R.id.botao_ideia, View.VISIBLE);
            v.setOnClickPendingIntent(R.id.raiz, WidgetsCria.abrir(c, "nova-ideia", req));
        } else {
            v.setTextViewText(R.id.rotulo, WidgetsCria.rotulo("Hoje", p));
            v.setTextViewText(R.id.titulo, p.optString("titulo"));
            v.setTextViewText(R.id.chip_formato, p.optString("formato"));
            v.setTextViewText(R.id.chip_status, p.optString("status"));
            v.setViewVisibility(R.id.chips, View.VISIBLE);
            v.setViewVisibility(R.id.botao_ideia, View.GONE);
            v.setOnClickPendingIntent(R.id.raiz, WidgetsCria.abrir(c, "post-de-hoje", req));
        }
        return v;
    }
}

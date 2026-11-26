package br.com.criasocialclub.app;

import android.content.Context;
import android.widget.RemoteViews;
import org.json.JSONObject;

/* Meta da semana em anel (opção B). */
public class WidgetMeta extends WidgetBase {
    @Override
    protected RemoteViews montar(Context c, JSONObject r) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_meta);
        int[] m = WidgetsCria.meta(r);
        v.setTextViewText(R.id.meta_texto, m[0] + "/" + m[1]);
        v.setProgressBar(R.id.meta_anel, m[1], Math.min(m[0], m[1]), false);
        v.setOnClickPendingIntent(R.id.raiz, WidgetsCria.abrir(c, "inicio", 50));
        return v;
    }
}

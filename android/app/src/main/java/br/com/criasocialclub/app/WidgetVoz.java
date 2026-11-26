package br.com.criasocialclub.app;

import android.content.Context;
import android.widget.RemoteViews;
import org.json.JSONObject;

/* Nova ideia por voz: um toque e o Cria abre ouvindo. */
public class WidgetVoz extends WidgetBase {
    @Override
    protected RemoteViews montar(Context c, JSONObject r) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_voz);
        v.setOnClickPendingIntent(R.id.raiz, WidgetsCria.abrir(c, "ideia-por-voz", 10));
        return v;
    }
}

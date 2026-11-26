package br.com.criasocialclub.app;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.widget.RemoteViews;
import org.json.JSONObject;

/* Base dos widgets do Cria: lê o retrato e desenha cada um. */
public abstract class WidgetBase extends AppWidgetProvider {
    protected abstract RemoteViews montar(Context c, JSONObject retrato);

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        JSONObject r = WidgetsCria.ler(c);
        for (int id : ids) m.updateAppWidget(id, montar(c, r));
    }
}

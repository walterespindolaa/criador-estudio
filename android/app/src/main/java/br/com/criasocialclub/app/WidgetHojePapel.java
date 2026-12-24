package br.com.criasocialclub.app;

import android.content.Context;
import android.widget.RemoteViews;
import org.json.JSONObject;

/* Hoje no Cria (29/11/2026), widget por papel. Ver WidgetsPapel. */
public class WidgetHojePapel extends WidgetBase {
    @Override
    protected RemoteViews montar(Context c, JSONObject r) {
        return WidgetsPapel.hoje(c, r);
    }
}

package br.com.criasocialclub.app;

import android.content.Context;
import android.widget.RemoteViews;
import org.json.JSONObject;

/* Post de hoje laranja (opção B). */
public class WidgetPostLaranja extends WidgetBase {
    @Override
    protected RemoteViews montar(Context c, JSONObject r) {
        return WidgetPostHoje.montarPost(c, r, R.layout.widget_post_laranja, 30);
    }
}

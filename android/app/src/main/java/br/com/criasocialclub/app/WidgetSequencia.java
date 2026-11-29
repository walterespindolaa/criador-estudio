package br.com.criasocialclub.app;

import android.content.Context;
import android.widget.RemoteViews;
import org.json.JSONObject;

/* Sequência de semanas (29/11/2026), widget por papel. Ver WidgetsPapel. */
public class WidgetSequencia extends WidgetBase {
    @Override
    protected RemoteViews montar(Context c, JSONObject r) {
        JSONObject q = r.optJSONObject("sequencia");
        int n = q == null ? 0 : q.optInt("semanas");
        int rec = q == null ? 0 : q.optInt("recorde");
        return WidgetsPapel.numero(c, R.drawable.w_chama, "Sequência", n == 1 ? "1 semana" : n + " semanas",
            n == 0 ? "bata a meta desta semana pra começar" : "batendo a meta seguidas", rec > n ? "Recorde: " + rec + " semanas" : "", "inicio", 104);
    }
}

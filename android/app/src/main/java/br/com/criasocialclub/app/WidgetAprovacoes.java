package br.com.criasocialclub.app;

import android.content.Context;
import android.widget.RemoteViews;
import org.json.JSONObject;

/* Aprovações (29/11/2026), widget por papel. Ver WidgetsPapel. */
public class WidgetAprovacoes extends WidgetBase {
    @Override
    protected RemoteViews montar(Context c, JSONObject r) {
        JSONObject s = r.optJSONObject("social");
        if (s == null) return WidgetsPapel.numero(c, R.drawable.w_check, "Aprovações", "", "Pra quem cuida de clientes no Cria.", "", "inicio", 100);
        JSONObject m = s.optJSONObject("maisAntiga");
        return WidgetsPapel.numero(c, R.drawable.w_check, "Aprovações", String.valueOf(s.optInt("aprovacoes")), "esperando cliente",
            m == null ? "" : "a mais antiga é da " + m.optString("cliente"), "aprovacoes", 100);
    }
}

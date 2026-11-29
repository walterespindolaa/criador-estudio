package br.com.criasocialclub.app;

import android.content.Context;
import android.widget.RemoteViews;
import org.json.JSONObject;

/* A receber (29/11/2026), widget por papel. Ver WidgetsPapel. */
public class WidgetReceber extends WidgetBase {
    @Override
    protected RemoteViews montar(Context c, JSONObject r) {
        JSONObject p = r.optJSONObject("prestador");
        JSONObject x = p == null ? null : p.optJSONObject("receber");
        if (x == null) return WidgetsPapel.numero(c, R.drawable.w_carteira, "A receber", "", p == null ? "Pra quem faz as peças: designer, editor e filmmaker." : "Nada a receber agora.", "", "extrato", 102);
        int n = x.optInt("pecas");
        return WidgetsPapel.numero(c, R.drawable.w_carteira, "A receber", x.optString("valor"), WidgetsPapel.plural(n, "peça aprovada", "peças aprovadas"), "", "extrato", 102);
    }
}

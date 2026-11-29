package br.com.criasocialclub.app;

import android.content.Context;
import android.widget.RemoteViews;
import org.json.JSONObject;

/* Próxima entrega (29/11/2026), widget por papel. Ver WidgetsPapel. */
public class WidgetProximaEntrega extends WidgetBase {
    @Override
    protected RemoteViews montar(Context c, JSONObject r) {
        JSONObject p = r.optJSONObject("prestador");
        if (p == null) return WidgetsPapel.numero(c, R.drawable.w_relogio, "Próxima entrega", "", "Pra quem faz as peças: designer, editor e filmmaker.", "", "inicio", 101);
        JSONObject x = p.optJSONObject("proxima");
        if (x == null) return WidgetsPapel.numero(c, R.drawable.w_relogio, "Próxima entrega", "", "Nada pra entregar agora", "", "minhas-demandas", 101);
        return WidgetsPapel.numero(c, R.drawable.w_relogio, "Próxima entrega", x.optString("quando"), x.optString("titulo"), x.optString("cliente"),
            WidgetsPapel.rota(x.optString("rota", "/socialmidia/demandas")), 101);
    }
}

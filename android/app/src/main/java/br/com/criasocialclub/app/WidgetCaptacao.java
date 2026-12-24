package br.com.criasocialclub.app;

import android.content.Context;
import android.widget.RemoteViews;
import org.json.JSONObject;

/* Próxima captação (29/11/2026), widget por papel. Ver WidgetsPapel. */
public class WidgetCaptacao extends WidgetBase {
    @Override
    protected RemoteViews montar(Context c, JSONObject r) {
        JSONObject s = r.optJSONObject("social");
        JSONObject x = s == null ? null : s.optJSONObject("captacao");
        if (x == null) return WidgetsPapel.numero(c, R.drawable.w_video, "Próxima captação", "", s == null ? "Pra quem cuida de clientes no Cria." : "Nenhuma captação marcada.", "", "agenda", 103);
        String onde = x.optString("onde", "");
        return WidgetsPapel.numero(c, R.drawable.w_video, "Próxima captação", x.optString("quando"), x.optString("cliente"), "null".equals(onde) ? "" : onde, "agenda", 103);
    }
}

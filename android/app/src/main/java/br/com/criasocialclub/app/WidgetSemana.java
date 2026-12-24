package br.com.criasocialclub.app;

import android.content.Context;
import android.widget.RemoteViews;
import org.json.JSONObject;

/* Sua semana (opção C): verde no dia postado, laranja no de hoje. */
public class WidgetSemana extends WidgetBase {
    private static final int[] BOLINHAS = {R.id.dia0, R.id.dia1, R.id.dia2, R.id.dia3, R.id.dia4, R.id.dia5, R.id.dia6};
    private static final int[] LETRAS = {R.id.letra0, R.id.letra1, R.id.letra2, R.id.letra3, R.id.letra4, R.id.letra5, R.id.letra6};

    @Override
    protected RemoteViews montar(Context c, JSONObject r) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_semana);
        String[] estados = WidgetsCria.semana(r);
        int hoje = WidgetsCria.indiceHoje();
        for (int i = 0; i < 7; i++) {
            int fundo = "feito".equals(estados[i]) ? R.drawable.bolinha_feito
                : "hoje".equals(estados[i]) ? R.drawable.bolinha_hoje
                : "marcado".equals(estados[i]) ? R.drawable.bolinha_marcado : R.drawable.bolinha_vazio;
            v.setImageViewResource(BOLINHAS[i], fundo);
            v.setTextColor(LETRAS[i], c.getColor(i == hoje ? R.color.cria_laranja : R.color.cria_cinza));
        }
        int[] m = WidgetsCria.meta(r);
        v.setTextViewText(R.id.chip_meta, m[0] + " de " + m[1] + " posts");
        JSONObject p = WidgetsCria.postDeHoje(r);
        String hojeTxt = !WidgetsCria.logado(r) ? "Entre no Cria pra ver sua semana"
            : p == null ? "livre, que tal uma ideia?" : p.optString("titulo");
        v.setTextViewText(R.id.hoje_texto, hojeTxt);
        v.setOnClickPendingIntent(R.id.raiz, WidgetsCria.abrir(c, p == null ? "nova-ideia" : "post-de-hoje", 60));
        return v;
    }
}

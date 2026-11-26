package br.com.criasocialclub.app;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/* RETRATO PROS WIDGETS NO ANDROID (26/11/2026). O site manda o post de hoje, a
   meta e a semana já montados (src/lib/widgetNativo); aqui grava e pede pros
   widgets se redesenharem. Mesmo formato do iPhone. */
@CapacitorPlugin(name = "DadosWidget")
public class DadosWidgetPlugin extends Plugin {
    @PluginMethod
    public void salvar(PluginCall call) {
        String dados = call.getString("dados", "{}");
        WidgetsCria.gravar(getContext(), dados);
        WidgetsCria.atualizarTodos(getContext());
        call.resolve();
    }
}

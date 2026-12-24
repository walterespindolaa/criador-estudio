package br.com.criasocialclub.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

// Tela principal do app (26/11/2026): a do Capacitor, registrando os plugins
// que moram dentro do próprio app.
public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(CompartilhadoPlugin.class);
        registerPlugin(DadosWidgetPlugin.class);
        registerPlugin(CompraGooglePlugin.class);
        super.onCreate(savedInstanceState);
    }
}

package br.com.criasocialclub.app;

import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.OpenableColumns;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.UUID;

/* COMPARTILHAR COM O CRIA NO ANDROID (26/11/2026). A pessoa aperta Compartilhar
   num Reels, TikTok ou post do LinkedIn e escolhe o Cria. O Android abre o app
   com o link, o texto e até 4 fotos ou vídeos. Os arquivos são copiados pra
   pasta do app e o site pega tudo com pegar(), igual ao iPhone. */
@CapacitorPlugin(name = "Compartilhado")
public class CompartilhadoPlugin extends Plugin {
    private JSObject pendente = null;

    @Override
    public void load() {
        receber(getActivity().getIntent());
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        if (receber(intent)) notifyListeners("chegou", new JSObject());
    }

    @PluginMethod
    public void pegar(PluginCall call) {
        if (pendente == null) {
            JSObject vazio = new JSObject();
            vazio.put("tem", false);
            call.resolve(vazio);
            return;
        }
        JSObject r = pendente;
        pendente = null;
        call.resolve(r);
    }

    private boolean receber(Intent intent) {
        if (intent == null) return false;
        String acao = intent.getAction();
        if (!Intent.ACTION_SEND.equals(acao) && !Intent.ACTION_SEND_MULTIPLE.equals(acao)) return false;

        StringBuilder texto = new StringBuilder();
        String assunto = intent.getStringExtra(Intent.EXTRA_SUBJECT);
        String corpo = intent.getStringExtra(Intent.EXTRA_TEXT);
        if (assunto != null && !assunto.trim().isEmpty()) texto.append(assunto.trim());
        if (corpo != null && !corpo.trim().isEmpty() && !corpo.trim().equals(assunto)) {
            if (texto.length() > 0) texto.append("\n");
            texto.append(corpo.trim());
        }

        ArrayList<Uri> uris = new ArrayList<>();
        if (Intent.ACTION_SEND.equals(acao)) {
            Uri u = intent.getParcelableExtra(Intent.EXTRA_STREAM);
            if (u != null) uris.add(u);
        } else {
            ArrayList<Uri> lista = intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
            if (lista != null) uris.addAll(lista);
        }

        File pasta = new File(getContext().getCacheDir(), "compartilhado");
        if (pasta.exists()) {
            File[] velhos = pasta.listFiles();
            if (velhos != null) for (File f : velhos) f.delete();
        }
        pasta.mkdirs();

        JSArray arquivos = new JSArray();
        for (int i = 0; i < uris.size() && i < 4; i++) {
            Uri u = uris.get(i);
            String tipo = getContext().getContentResolver().getType(u);
            // Só foto e vídeo; qualquer outro tipo é ignorado.
            if (tipo == null || !(tipo.startsWith("image/") || tipo.startsWith("video/"))) continue;
            String ext = extensao(u, tipo);
            File destino = new File(pasta, UUID.randomUUID().toString() + ext);
            try (InputStream in = getContext().getContentResolver().openInputStream(u);
                 OutputStream out = new FileOutputStream(destino)) {
                if (in == null) continue;
                byte[] buf = new byte[64 * 1024];
                int n;
                while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                JSObject a = new JSObject();
                a.put("caminho", destino.getAbsolutePath());
                a.put("tipo", tipo.startsWith("video/") ? "video" : "image");
                arquivos.put(a);
            } catch (Exception e) {
                destino.delete();
            }
        }

        if (texto.length() == 0 && arquivos.length() == 0) return false;
        JSObject p = new JSObject();
        p.put("tem", true);
        p.put("texto", texto.toString());
        p.put("arquivos", arquivos);
        p.put("em", System.currentTimeMillis());
        pendente = p;
        // Não recebe o mesmo compartilhamento de novo ao recriar a tela.
        intent.setAction(Intent.ACTION_MAIN);
        return true;
    }

    private String extensao(Uri u, String tipo) {
        try (Cursor c = getContext().getContentResolver().query(u, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                String nome = c.getString(0);
                int ponto = nome == null ? -1 : nome.lastIndexOf('.');
                if (ponto > 0) return nome.substring(ponto);
            }
        } catch (Exception ignorado) { }
        String sub = tipo.substring(tipo.indexOf('/') + 1);
        return "." + (sub.contains(";") ? sub.substring(0, sub.indexOf(';')) : sub);
    }
}

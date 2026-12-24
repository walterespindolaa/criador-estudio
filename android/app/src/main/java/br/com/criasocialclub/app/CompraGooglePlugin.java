package br.com.criasocialclub.app;

import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.PurchasesUpdatedListener;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/*
 * ASSINATURA PELA GOOGLE PLAY NO APP DO ANDROID (Walter, 24/12/2026: "quero ja
 * avancar no google play"). Mesmo papel do CompraApple.swift no iPhone: lista os
 * planos com o preço da loja, abre a compra e devolve o token da compra. Quem
 * confere e libera o plano é a função google-assinatura no servidor, que também
 * confirma (acknowledge) a compra na Google. Sem confirmar em 3 dias a Google
 * devolve o dinheiro, então o app nunca libera nada sozinho.
 *
 * `conta` (id da conta no Cria) vai como obfuscatedAccountId: é como o servidor
 * sabe de quem é a compra. É um UUID, sem dado pessoal.
 */
@CapacitorPlugin(name = "CompraGoogle")
public class CompraGooglePlugin extends Plugin implements PurchasesUpdatedListener {

    private BillingClient cliente;
    private final Map<String, ProductDetails> detalhes = new HashMap<>();
    // Compra aberta esperando a resposta da Google (uma por vez).
    private PluginCall compraAberta;
    private String produtoAberto;

    @Override
    public void load() {
        cliente = BillingClient.newBuilder(getContext())
            .setListener(this)
            .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
            .enableAutoServiceReconnection()
            .build();
    }

    private interface Pronto { void ok(); }

    private void conectar(PluginCall call, Pronto depois) {
        if (cliente.isReady()) { depois.ok(); return; }
        cliente.startConnection(new BillingClientStateListener() {
            @Override
            public void onBillingSetupFinished(BillingResult r) {
                if (r.getResponseCode() == BillingClient.BillingResponseCode.OK) depois.ok();
                else call.reject("Não consegui falar com a Google Play.", "loja");
            }
            @Override
            public void onBillingServiceDisconnected() { /* a reconexão automática cuida */ }
        });
    }

    @PluginMethod
    public void produtos(PluginCall call) {
        JSArray ids = call.getArray("ids");
        if (ids == null) { call.reject("Faltou a lista de planos.", "dados"); return; }
        conectar(call, () -> {
            List<QueryProductDetailsParams.Product> lista = new ArrayList<>();
            try {
                for (Object o : ids.toList()) {
                    lista.add(QueryProductDetailsParams.Product.newBuilder()
                        .setProductId(String.valueOf(o))
                        .setProductType(BillingClient.ProductType.SUBS)
                        .build());
                }
            } catch (Exception e) { call.reject("Lista de planos inválida.", "dados"); return; }
            if (lista.isEmpty()) { JSObject v = new JSObject(); v.put("produtos", new JSArray()); call.resolve(v); return; }
            QueryProductDetailsParams p = QueryProductDetailsParams.newBuilder().setProductList(lista).build();
            cliente.queryProductDetailsAsync(p, (r, resultado) -> {
                if (r.getResponseCode() != BillingClient.BillingResponseCode.OK) {
                    call.reject("Não consegui falar com a Google Play.", "loja");
                    return;
                }
                JSArray saida = new JSArray();
                for (ProductDetails d : resultado.getProductDetailsList()) {
                    ProductDetails.SubscriptionOfferDetails oferta = planoBase(d);
                    if (oferta == null) continue;
                    detalhes.put(d.getProductId(), d);
                    List<ProductDetails.PricingPhase> fases = oferta.getPricingPhases().getPricingPhaseList();
                    ProductDetails.PricingPhase fase = fases.get(fases.size() - 1);
                    JSObject item = new JSObject();
                    item.put("id", d.getProductId());
                    item.put("nome", d.getName());
                    item.put("preco", fase.getFormattedPrice());
                    item.put("valor", fase.getPriceAmountMicros() / 1_000_000.0);
                    item.put("periodo", fase.getBillingPeriod());
                    saida.put(item);
                }
                JSObject v = new JSObject();
                v.put("produtos", saida);
                call.resolve(v);
            });
        });
    }

    // O plano base (sem oferta promocional). Teste grátis da loja não entra:
    // o teste do Cria é o de 7 dias do próprio app (decisão de 2026-11-26).
    private static ProductDetails.SubscriptionOfferDetails planoBase(ProductDetails d) {
        List<ProductDetails.SubscriptionOfferDetails> ofertas = d.getSubscriptionOfferDetails();
        if (ofertas == null || ofertas.isEmpty()) return null;
        for (ProductDetails.SubscriptionOfferDetails o : ofertas) if (o.getOfferId() == null) return o;
        return ofertas.get(0);
    }

    @PluginMethod
    public void comprar(PluginCall call) {
        String id = call.getString("id");
        String conta = call.getString("conta");
        if (id == null || conta == null) { call.reject("Faltou o plano ou a conta.", "dados"); return; }
        if (compraAberta != null) { call.reject("Já tem uma compra aberta.", "ocupado"); return; }
        ProductDetails d = detalhes.get(id);
        if (d == null) { call.reject("Esse plano não está na Google Play.", "sem_produto"); return; }
        ProductDetails.SubscriptionOfferDetails oferta = planoBase(d);
        if (oferta == null) { call.reject("Esse plano não está na Google Play.", "sem_produto"); return; }
        conectar(call, () -> {
            List<BillingFlowParams.ProductDetailsParams> itens = new ArrayList<>();
            itens.add(BillingFlowParams.ProductDetailsParams.newBuilder()
                .setProductDetails(d)
                .setOfferToken(oferta.getOfferToken())
                .build());
            BillingFlowParams fluxo = BillingFlowParams.newBuilder()
                .setProductDetailsParamsList(itens)
                .setObfuscatedAccountId(conta)
                .build();
            compraAberta = call;
            produtoAberto = id;
            getActivity().runOnUiThread(() -> {
                BillingResult r = cliente.launchBillingFlow(getActivity(), fluxo);
                if (r.getResponseCode() != BillingClient.BillingResponseCode.OK) {
                    terminar(estado("cancelado", null, null));
                }
            });
        });
    }

    private static JSObject estado(String e, String token, String produto) {
        JSObject v = new JSObject();
        v.put("estado", e);
        if (token != null) v.put("token", token);
        if (produto != null) v.put("produto", produto);
        return v;
    }

    private void terminar(JSObject v) {
        PluginCall c = compraAberta;
        compraAberta = null;
        produtoAberto = null;
        if (c != null) c.resolve(v);
    }

    @Override
    public void onPurchasesUpdated(BillingResult r, List<Purchase> compras) {
        int codigo = r.getResponseCode();
        if (codigo == BillingClient.BillingResponseCode.OK && compras != null) {
            for (Purchase p : compras) {
                String produto = p.getProducts().isEmpty() ? null : p.getProducts().get(0);
                boolean desta = compraAberta != null && produto != null && produto.equals(produtoAberto);
                if (p.getPurchaseState() == Purchase.PurchaseState.PURCHASED) {
                    if (desta) terminar(estado("comprado", p.getPurchaseToken(), produto));
                    else avisar(p, produto);
                } else if (p.getPurchaseState() == Purchase.PurchaseState.PENDING && desta) {
                    terminar(estado("pendente", null, produto));
                }
            }
            if (compraAberta != null) terminar(estado("cancelado", null, null));
            return;
        }
        if (codigo == BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED) {
            terminar(estado("ja_tem", null, null));
            return;
        }
        terminar(estado("cancelado", null, null));
    }

    // Compra que chega fora da hora (pendente que foi paga depois).
    private void avisar(Purchase p, String produto) {
        JSObject v = new JSObject();
        v.put("token", p.getPurchaseToken());
        v.put("produto", produto);
        notifyListeners("compra", v);
    }

    @PluginMethod
    public void restaurar(PluginCall call) {
        conectar(call, () -> cliente.queryPurchasesAsync(
            QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.SUBS).build(),
            (r, compras) -> {
                JSArray saida = new JSArray();
                if (r.getResponseCode() == BillingClient.BillingResponseCode.OK && compras != null) {
                    for (Purchase p : compras) {
                        if (p.getPurchaseState() != Purchase.PurchaseState.PURCHASED) continue;
                        JSObject item = new JSObject();
                        item.put("token", p.getPurchaseToken());
                        item.put("produto", p.getProducts().isEmpty() ? null : p.getProducts().get(0));
                        saida.put(item);
                    }
                }
                JSObject v = new JSObject();
                v.put("compras", saida);
                call.resolve(v);
            }));
    }

    @Override
    protected void handleOnDestroy() {
        if (cliente != null) cliente.endConnection();
    }
}

package com.keepenglish.app;

import android.app.Activity;
import android.net.Uri;
import android.webkit.WebView;
import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;
import org.json.JSONObject;
import java.util.Collections;
import java.util.List;
import java.util.function.BooleanSupplier;
import java.util.function.Consumer;

/** Google Play owns checkout/pricing; the backend owns all entitlements. */
final class PlayBillingController {
    private static final String PRODUCT_ID = "keep_english_premium";
    private static final String BASE_PLAN_ID = "monthly";
    private final Activity activity;
    private final WebView webView;
    private final SubscriptionAccess access;
    private final BillingClient client;
    private final BooleanSupplier canLaunch;
    private final Runnable onAccessChanged;
    private String purchaseRequestId;
    private boolean purchasesChecked;
    private boolean connecting;
    private boolean closed;

    PlayBillingController(Activity activity, WebView webView, Runnable onAccessChanged, BooleanSupplier canLaunch) {
        this.activity = activity; this.webView = webView; this.canLaunch = canLaunch; this.onAccessChanged = onAccessChanged;
        access = new SubscriptionAccess(activity, onAccessChanged);
        client = BillingClient.newBuilder(activity)
                .setListener(this::onPurchasesUpdated)
                .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
                .enableAutoServiceReconnection().build();
        connect();
        refreshEntitlements();
    }

    private void connect() {
        if (closed || connecting || client.isReady()) return;
        connecting = true;
        client.startConnection(new BillingClientStateListener() {
            @Override public void onBillingSetupFinished(BillingResult result) {
                connecting = false;
                if (closed) return;
                if (result.getResponseCode() == BillingClient.BillingResponseCode.OK) restore(null);
                else { purchasesChecked = true; refreshEntitlements(); }
            }
            @Override public void onBillingServiceDisconnected() { connecting = false; }
        });
    }

    boolean canShowAds() { return !closed && purchasesChecked && access.canShowAds() && !isPurchaseInProgress(); }
    boolean isPurchaseInProgress() { return purchaseRequestId != null; }
    void refreshEntitlements() { access.refresh(null); }
    void onResume() {
        if (isPurchaseInProgress()) return;
        if (client.isReady()) restore(null); else { connect(); refreshEntitlements(); }
    }

    void requestProduct(String requestId) {
        queryProduct(requestId, product -> {
            ProductDetails.SubscriptionOfferDetails offer = findOffer(product);
            if (offer == null) { error(requestId, "product_unavailable"); return; }
            ProductDetails.PricingPhase phase = offer.getPricingPhases().getPricingPhaseList().get(0);
            try {
                JSONObject data = new JSONObject().put("formattedPrice", phase.getFormattedPrice())
                        .put("currencyCode", phase.getPriceCurrencyCode()).put("billingPeriod", phase.getBillingPeriod());
                dispatch(requestId, "product", data);
            } catch (org.json.JSONException exception) { error(requestId, "billing_unavailable"); }
        });
    }

    private ProductDetails.SubscriptionOfferDetails findOffer(ProductDetails product) {
        List<ProductDetails.SubscriptionOfferDetails> offers = product.getSubscriptionOfferDetails();
        if (offers == null) return null;
        for (ProductDetails.SubscriptionOfferDetails offer : offers) {
            if (!BASE_PLAN_ID.equals(offer.getBasePlanId()) || offer.getOfferId() != null) continue;
            List<ProductDetails.PricingPhase> phases = offer.getPricingPhases().getPricingPhaseList();
            if (phases.size() == 1 && "P1M".equals(phases.get(0).getBillingPeriod())
                    && phases.get(0).getRecurrenceMode() == ProductDetails.RecurrenceMode.INFINITE_RECURRING) return offer;
        }
        return null;
    }

    private void queryProduct(String requestId, Consumer<ProductDetails> callback) {
        if (closed || !client.isReady()) { connect(); error(requestId, "billing_unavailable"); return; }
        QueryProductDetailsParams.Product product = QueryProductDetailsParams.Product.newBuilder()
                .setProductId(PRODUCT_ID).setProductType(BillingClient.ProductType.SUBS).build();
        client.queryProductDetailsAsync(QueryProductDetailsParams.newBuilder()
                .setProductList(Collections.singletonList(product)).build(), (result, details) -> {
            if (closed) return;
            if (result.getResponseCode() != BillingClient.BillingResponseCode.OK || details.getProductDetailsList().isEmpty()) {
                error(requestId, "product_unavailable"); return;
            }
            callback.accept(details.getProductDetailsList().get(0));
        });
    }

    void purchase(String requestId) {
        if (isPurchaseInProgress() || !canLaunch.getAsBoolean()) { error(requestId, "billing_busy"); return; }
        purchaseRequestId = requestId;
        access.refresh(result -> {
            if (!result.valid || !result.available || result.accountId == null) {
                finishError(requestId, result.error == null ? "billing_unavailable" : result.error); return;
            }
            if (result.premium) { purchaseRequestId = null; dispatch(requestId, "completed", null); return; }
            queryProduct(requestId, product -> launch(requestId, result.accountId, product));
        });
    }

    private void launch(String requestId, String accountId, ProductDetails product) {
        ProductDetails.SubscriptionOfferDetails offer = findOffer(product);
        if (offer == null || !canLaunch.getAsBoolean()) { finishError(requestId, "product_unavailable"); return; }
        BillingFlowParams.ProductDetailsParams params = BillingFlowParams.ProductDetailsParams.newBuilder()
                .setProductDetails(product).setOfferToken(offer.getOfferToken()).build();
        BillingResult result = client.launchBillingFlow(activity, BillingFlowParams.newBuilder()
                .setProductDetailsParamsList(Collections.singletonList(params)).setObfuscatedAccountId(accountId).build());
        if (result.getResponseCode() == BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED) { purchaseRequestId = null; restore(requestId); return; }
        if (result.getResponseCode() != BillingClient.BillingResponseCode.OK) finishError(requestId, "billing_unavailable");
    }

    private void onPurchasesUpdated(BillingResult result, List<Purchase> purchases) {
        String requestId = purchaseRequestId;
        if (result.getResponseCode() == BillingClient.BillingResponseCode.USER_CANCELED) {
            purchaseRequestId = null; dispatch(requestId, "cancelled", null); return;
        }
        if (result.getResponseCode() != BillingClient.BillingResponseCode.OK || purchases == null) {
            finishError(requestId, "billing_unavailable"); return;
        }
        processPurchases(requestId, purchases);
    }

    void restore(String requestId) {
        if (isPurchaseInProgress()) { error(requestId, "billing_busy"); return; }
        if (closed || !client.isReady()) { connect(); error(requestId, "billing_unavailable"); return; }
        purchasesChecked = false;
        client.queryPurchasesAsync(QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.SUBS).build(), (result, purchases) -> {
            if (closed) return;
            if (result.getResponseCode() != BillingClient.BillingResponseCode.OK) { purchasesChecked = true; refreshEntitlements(); error(requestId, "billing_unavailable"); return; }
            processPurchases(requestId, purchases);
        });
    }

    private void processPurchases(String requestId, List<Purchase> purchases) {
        for (Purchase purchase : purchases) {
            if (!purchase.getProducts().contains(PRODUCT_ID)) continue;
            if (purchase.getPurchaseState() == Purchase.PurchaseState.PENDING) {
                purchaseRequestId = null; purchasesChecked = true; refreshEntitlements(); dispatch(requestId, "pending", null); return;
            }
            if (purchase.getPurchaseState() != Purchase.PurchaseState.PURCHASED) continue;
            access.verify(purchase.getPurchaseToken(), result -> {
                purchaseRequestId = null;
                purchasesChecked = true; onAccessChanged.run();
                if (result.valid && result.error == null) dispatch(requestId, "completed", null);
                else {
                    if (!result.valid) access.refresh(null);
                    error(requestId, result.error == null ? "billing_unavailable" : result.error);
                }
            });
            return;
        }
        purchaseRequestId = null;
        access.refresh(result -> {
            purchasesChecked = true; onAccessChanged.run();
            if (result.valid) dispatch(requestId, "completed", null);
            else error(requestId, "billing_unavailable");
        });
    }

    private void finishError(String requestId, String code) { purchaseRequestId = null; error(requestId, code); }
    private void error(String requestId, String code) {
        if (requestId != null && requestId.equals(purchaseRequestId)) purchaseRequestId = null;
        try { dispatch(requestId, "error", new JSONObject().put("code", code)); }
        catch (org.json.JSONException exception) { android.util.Log.w("KeepEnglish", "Could not encode the billing result."); }
    }

    private void dispatch(String requestId, String type, JSONObject data) {
        if (requestId == null || closed) return;
        try {
            JSONObject detail = new JSONObject().put("requestId", requestId).put("type", type);
            if (data != null) detail.put("data", data);
            String script = "window.dispatchEvent(new CustomEvent('keepEnglishBilling',{detail:" + detail + "}));";
            webView.post(() -> {
                if (closed || activity.isDestroyed() || webView.getUrl() == null) return;
                Uri page = Uri.parse(webView.getUrl()); Uri base = Uri.parse(BuildConfig.WEB_BASE_URL);
                if ("https".equals(page.getScheme()) && base.getHost().equals(page.getHost()) && base.getPort() == page.getPort()) webView.evaluateJavascript(script, null);
            });
        } catch (org.json.JSONException exception) { android.util.Log.w("KeepEnglish", "Could not encode the billing result."); }
    }

    void close() { closed = true; access.close(); client.endConnection(); }
}

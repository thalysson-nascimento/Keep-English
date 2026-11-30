package com.keepenglish.app;

import android.app.Activity;
import android.content.SharedPreferences;
import android.webkit.CookieManager;
import org.json.JSONObject;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.function.Consumer;

/** Reads entitlements over HTTPS using the existing Better Auth session cookie. */
final class SubscriptionAccess {
    static final class Result {
        final boolean valid;
        final boolean premium;
        final boolean available;
        final String accountId;
        final long expiresAt;
        final String error;
        Result(boolean valid, boolean premium, boolean available, String accountId, long expiresAt, String error) {
            this.valid = valid; this.premium = premium; this.available = available;
            this.accountId = accountId; this.expiresAt = expiresAt; this.error = error;
        }
    }

    private final Activity activity;
    private final Runnable onChanged;
    private final SharedPreferences cache;
    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private boolean resolved;
    private boolean closed;

    SubscriptionAccess(Activity activity, Runnable onChanged) {
        this.activity = activity; this.onChanged = onChanged;
        cache = activity.getSharedPreferences("verified-subscription", 0);
    }

    boolean canShowAds() { return resolved && cache.getLong("expiresAt", 0) <= System.currentTimeMillis(); }

    void refresh(Consumer<Result> callback) { request(null, callback); }
    void verify(String purchaseToken, Consumer<Result> callback) { request(purchaseToken, callback); }

    private void request(String purchaseToken, Consumer<Result> callback) {
        if (closed) return;
        resolved = false;
        final String cookie = CookieManager.getInstance().getCookie(BuildConfig.WEB_BASE_URL);
        executor.execute(() -> {
            Result result = fetch(cookie, purchaseToken);
            activity.runOnUiThread(() -> {
                if (closed || activity.isDestroyed()) return;
                if (result.valid) {
                    cache.edit().putLong("expiresAt", result.premium ? result.expiresAt : 0).apply();
                    resolved = true;
                }
                onChanged.run();
                if (callback != null) callback.accept(result);
            });
        });
    }

    private Result fetch(String cookie, String purchaseToken) {
        HttpURLConnection connection = null;
        try {
            URL base = new URL(BuildConfig.WEB_BASE_URL);
            URL endpoint = new URL(base, purchaseToken == null ? "/api/billing/status" : "/api/billing/verify");
            if (!"https".equals(endpoint.getProtocol())) return failure("billing_unavailable");
            connection = (HttpURLConnection) endpoint.openConnection();
            connection.setInstanceFollowRedirects(false);
            connection.setConnectTimeout(8000); connection.setReadTimeout(12000);
            connection.setRequestProperty("Accept", "application/json");
            connection.setRequestProperty("Cache-Control", "no-store");
            if (cookie != null) connection.setRequestProperty("Cookie", cookie);
            if (purchaseToken != null) {
                connection.setRequestMethod("POST"); connection.setDoOutput(true);
                connection.setRequestProperty("Origin", base.getProtocol() + "://" + base.getAuthority());
                connection.setRequestProperty("Content-Type", "application/json");
                byte[] body = new JSONObject().put("purchaseToken", purchaseToken).toString().getBytes(StandardCharsets.UTF_8);
                try (java.io.OutputStream output = connection.getOutputStream()) { output.write(body); }
            }
            int status = connection.getResponseCode();
            if (status == 401) return new Result(true, false, false, null, 0, "sign_in_required");
            if (status == 403) return failure("account_mismatch");
            if (status != 200) return failure("billing_unavailable");
            StringBuilder body = new StringBuilder();
            try (InputStream input = connection.getInputStream()) {
                byte[] bytes = new byte[4096]; int count;
                while ((count = input.read(bytes)) != -1) {
                    if (body.length() + count > 16384) return failure("billing_unavailable");
                    body.append(new String(bytes, 0, count, StandardCharsets.UTF_8));
                }
            }
            JSONObject response = new JSONObject(body.toString());
            boolean premium = response.getJSONObject("entitlements").getBoolean("adsDisabled");
            String accountId = response.getString("accountId");
            if (!accountId.matches("[a-f0-9]{64}")) return failure("billing_unavailable");
            long expiresAt = 0;
            JSONObject subscription = response.optJSONObject("subscription");
            if (premium && subscription != null) {
                SimpleDateFormat format = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US);
                format.setTimeZone(TimeZone.getTimeZone("UTC"));
                Date expiry = format.parse(subscription.getString("expiresAt"));
                if (expiry != null) expiresAt = expiry.getTime();
            }
            return new Result(true, premium && expiresAt > System.currentTimeMillis(), response.getBoolean("available"), accountId, expiresAt, null);
        } catch (Exception error) {
            // Do not log URLs, cookies, purchase tokens or service errors.
            return failure("billing_unavailable");
        } finally { if (connection != null) connection.disconnect(); }
    }

    private Result failure(String code) { return new Result(false, false, false, null, 0, code); }
    void close() { closed = true; executor.shutdownNow(); }
}

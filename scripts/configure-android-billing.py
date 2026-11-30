"""Install the reviewed Google Play integration in the companion Android project."""
import argparse
from pathlib import Path

parser = argparse.ArgumentParser()
parser.add_argument('--android-root', required=True, type=Path)
args = parser.parse_args()
root = args.android_root.resolve()
java = root / 'app/src/main/java/com/keepenglish/app'
activity = java / 'MainActivity.java'
source = activity.read_text(encoding='utf-8')

if 'private PlayBillingController billingController;' not in source:
    replacements = {
        'private WebView webView;': 'private WebView webView;\n    private PlayBillingController billingController;',
        'webView.addJavascriptInterface(new AudioBridge(), "KeepEnglishAudio");': 'webView.addJavascriptInterface(new AudioBridge(), "KeepEnglishAudio");\n        webView.addJavascriptInterface(new BillingBridge(), "KeepEnglishBilling");',
        'webView.setWebViewClient(new WebViewClient() {': '''webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                if (billingController != null && isAllowedPage(Uri.parse(url))) billingController.refreshEntitlements();
            }

            @Override
            public void doUpdateVisitedHistory(WebView view, String url, boolean isReload) {
                if (billingController != null && isAllowedPage(Uri.parse(url))) billingController.refreshEntitlements();
            }''',
        'webView.loadUrl(BuildConfig.WEB_BASE_URL);': '''billingController = new PlayBillingController(this, webView, () -> {
            if (billingController != null && !billingController.canShowAds()) startupAd = null;
            if (adsInitialized) loadStartupAd();
        }, () -> activityResumed && !startupAdShowing && !rewardedAdInProgress && !isFinishing());
        webView.loadUrl(BuildConfig.WEB_BASE_URL);''',
        'if (!adsInitialized || startupAdLoading) {': 'if (!adsInitialized || startupAdLoading || billingController == null || !billingController.canShowAds()) {',
        '|| rewardedAdInProgress || isFinishing()) {': '|| rewardedAdInProgress || billingController == null || !billingController.canShowAds() || isFinishing()) {',
        'if (rewardedAdInProgress || startupAdShowing || !activityResumed || isFinishing()) {': 'if (rewardedAdInProgress || startupAdShowing || !activityResumed\n                || billingController == null || !billingController.canShowAds() || isFinishing()) {',
        'if (!startupAdShowing && !rewardedAdInProgress) {': 'if (!startupAdShowing && !rewardedAdInProgress\n                && (billingController == null || !billingController.isPurchaseInProgress())) {',
        'activityResumed = true;': 'activityResumed = true;\n        if (billingController != null) billingController.onResume();',
        'protected void onDestroy() {': 'protected void onDestroy() {\n        if (billingController != null) billingController.close();',
        'webView.removeJavascriptInterface("KeepEnglishAudio");': 'webView.removeJavascriptInterface("KeepEnglishAudio");\n            webView.removeJavascriptInterface("KeepEnglishBilling");',
        '    private final class AudioBridge {': '''    private final class BillingBridge {
        @JavascriptInterface public int getVersion() { return 1; }
        private void run(String requestId, java.util.function.Consumer<String> action) {
            runOnUiThread(() -> {
                String currentUrl = webView == null ? null : webView.getUrl();
                if (requestId != null && requestId.matches("[0-9a-fA-F-]{36}") && currentUrl != null
                        && isAllowedPage(Uri.parse(currentUrl)) && billingController != null) action.accept(requestId);
            });
        }
        @JavascriptInterface public void requestProduct(String requestId) { run(requestId, id -> billingController.requestProduct(id)); }
        @JavascriptInterface public void purchase(String requestId) { run(requestId, id -> billingController.purchase(id)); }
        @JavascriptInterface public void restorePurchases(String requestId) { run(requestId, id -> billingController.restore(id)); }
        @JavascriptInterface public void refreshEntitlements(String requestId) { run(requestId, id -> billingController.refreshEntitlements()); }
    }

    private final class AudioBridge {''',
    }
    for old, new in replacements.items():
        assert source.count(old) == 1, f'Unexpected Android source near {old}; review before applying.'
        source = source.replace(old, new)
    activity.write_text(source, encoding='utf-8')

source = activity.read_text(encoding='utf-8')
old_ad_refresh = 'if (adsInitialized) loadStartupAd();'
if old_ad_refresh in source:
    assert source.count(old_ad_refresh) == 1, 'Unexpected startup ad callback; review the Android source.'
    source = source.replace(old_ad_refresh, '''if (adsInitialized) {
                if (startupAd == null) loadStartupAd();
                else showStartupAdIfAvailable();
            }''')
    activity.write_text(source, encoding='utf-8')

for name in ('SubscriptionAccess.java', 'PlayBillingController.java'):
    (java / name).write_text((Path(__file__).parent / 'android-billing' / name).read_text(encoding='utf-8'), encoding='utf-8')

build_file = root / 'app/build.gradle'
build = build_file.read_text(encoding='utf-8')
if 'com.android.billingclient:billing:' not in build:
    build = build.replace('dependencies {', "dependencies {\n    implementation 'com.android.billingclient:billing:9.1.0'")
    build_file.write_text(build, encoding='utf-8')
manifest_file = root / 'app/src/main/AndroidManifest.xml'
manifest = manifest_file.read_text(encoding='utf-8')
if 'com.android.vending.BILLING' not in manifest:
    manifest = manifest.replace('    <application', '    <uses-permission android:name="com.android.vending.BILLING" />\n\n    <application')
    manifest_file.write_text(manifest, encoding='utf-8')
proguard_file = root / 'app/proguard-rules.pro'
proguard = proguard_file.read_text(encoding='utf-8')
if 'MainActivity$BillingBridge' not in proguard:
    proguard += '\n-keepclassmembers class com.keepenglish.app.MainActivity$BillingBridge {\n    @android.webkit.JavascriptInterface <methods>;\n}\n'
    proguard_file.write_text(proguard, encoding='utf-8')
print('Installed Google Play Billing 9.1.0, authenticated purchase verification and ad entitlement guards.')
readme_file = root / 'README.md'
readme = readme_file.read_text(encoding='utf-8')
if '## Assinatura Google Play' not in readme:
    readme += '''
## Assinatura Google Play

O app inclui Play Billing 9.1.0 para a assinatura mensal `keep_english_premium`, plano básico `monthly`.
O preço vem da conta Google Play do comprador. Compras e restaurações são verificadas no servidor
usando a sessão Better Auth existente; o Android não concede Premium com um evento local.
O anúncio App Open aguarda a reconciliação das compras e a consulta do benefício no servidor.

A configuração do produto, preços, conta de serviço, RTDN, declarações da Play Console e termos
está documentada em `../keep-english/.doc/08-assinatura-google-play.md`.
Publique o AAB em teste interno e configure contas de licença para testar a cobrança Google.
'''
    readme_file.write_text(readme, encoding='utf-8')

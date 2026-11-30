"""Apply the reviewed WebView reward bridge update to the companion Android project."""
import argparse
from pathlib import Path

parser = argparse.ArgumentParser()
parser.add_argument('--android-root', required=True, type=Path)
args = parser.parse_args()
root = args.android_root.resolve()
activity = root / 'app/src/main/java/com/keepenglish/app/MainActivity.java'
source = activity.read_text(encoding='utf-8')
if 'getRewardedInterstitialVersion' not in source:
    source = source.replace('import com.google.android.gms.ads.rewardedinterstitial.RewardedInterstitialAd;', 'import com.google.android.gms.ads.rewardedinterstitial.RewardedInterstitialAd;\nimport com.google.android.gms.ads.rewarded.ServerSideVerificationOptions;')
    old = 'public void onAdLoaded(@NonNull RewardedInterstitialAd ad) {'
    assert source.count(old) == 1, 'Unexpected rewarded ad loader; review the Android source.'
    source = source.replace(old, old + '\n                        ad.setServerSideVerificationOptions(new ServerSideVerificationOptions.Builder()\n                                .setCustomData(requestId)\n                                .build());')
    old_bridge = '''        @JavascriptInterface
        public void showRewardedInterstitial(String requestId) {
            String currentUrl = webView == null ? null : webView.getUrl();
            if (requestId == null || requestId.length() > 128 || currentUrl == null
                    || !isAllowedPage(Uri.parse(currentUrl))) {
                return;
            }
            runOnUiThread(() -> MainActivity.this.showRewardedInterstitial(requestId));
        }'''
    new_bridge = '''        @JavascriptInterface
        public int getRewardedInterstitialVersion() {
            return 2;
        }

        @JavascriptInterface
        public void showRewardedInterstitial(String requestId) {
            runOnUiThread(() -> {
                String currentUrl = webView == null ? null : webView.getUrl();
                if (requestId == null || !requestId.matches("[0-9a-fA-F-]{36}")
                        || currentUrl == null || !isAllowedPage(Uri.parse(currentUrl))) {
                    return;
                }
                MainActivity.this.showRewardedInterstitial(requestId);
            });
        }'''
    assert old_bridge in source, 'Unexpected JavaScript bridge; review the Android source.'
    source = source.replace(old_bridge, new_bridge)
    source = source.replace('runOnUiThread(() -> webView.evaluateJavascript(script, null));', '''runOnUiThread(() -> {
            String currentUrl = webView == null ? null : webView.getUrl();
            if (currentUrl != null && isAllowedPage(Uri.parse(currentUrl))) {
                webView.evaluateJavascript(script, null);
            }
        });''')
    activity.write_text(source, encoding='utf-8')
    print('Updated Android reward bridge with server-side verification.')
else:
    print('Android reward bridge already updated.')

# Keep the existing JavaScript method/event names compatible with published web clients.
# The production unit is Rewarded, which must use RewardedAd, not RewardedInterstitialAd.
source = activity.read_text(encoding='utf-8')
if 'import com.google.android.gms.ads.rewardedinterstitial.RewardedInterstitialAd;' in source:
    startup_guard = 'if (!activityResumed || startupAdShowing || startupAdShownThisForeground || isFinishing()) {'
    reward_guard = 'if (rewardedAdInProgress || isFinishing()) {'
    pause_guard = 'if (!startupAdShowing) {'
    for expected in (startup_guard, reward_guard, pause_guard):
        assert source.count(expected) == 1, 'Unexpected ad lifecycle; review the Android source.'
    source = source.replace('com.google.android.gms.ads.rewardedinterstitial.', 'com.google.android.gms.ads.rewarded.')
    source = source.replace('RewardedInterstitialAd', 'RewardedAd')
    source = source.replace(startup_guard, 'if (!activityResumed || startupAdShowing || startupAdShownThisForeground\n                || rewardedAdInProgress || isFinishing()) {')
    source = source.replace(reward_guard, 'if (rewardedAdInProgress || startupAdShowing || !activityResumed || isFinishing()) {')
    source = source.replace(pause_guard, 'if (!startupAdShowing && !rewardedAdInProgress) {')
    source = source.replace('Rewarded interstitial failed', 'Rewarded ad failed')
    source = source.replace('"Rewarded ad failed to show: " + error.getMessage()', '"Rewarded ad failed to show: " + error')
    source = source.replace('"Rewarded ad failed to load: " + error.getMessage()', '"Rewarded ad failed to load: " + error')
    activity.write_text(source, encoding='utf-8')
    print('Updated ad loader to RewardedAd and prevented overlapping fullscreen ads.')
elif 'import com.google.android.gms.ads.rewarded.RewardedAd;' in source:
    print('Rewarded ad format already updated.')
else:
    raise SystemExit('Unknown rewarded ad implementation; review the Android source.')

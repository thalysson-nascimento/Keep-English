// Real subscription card and translations; only Google Play and HTTP are fixtures.
import { build } from "esbuild";
import { createServer } from "node:http";
import { resolve } from "node:path";

const port = 8769;
const result = await build({
  stdin: {
    contents: `import { createRoot } from 'react-dom/client';
      import { SubscriptionCard } from './src/features/billing/presentation/subscription-card';
      import { LocaleProvider } from './src/shared/i18n/locale-provider';
      import { checkSubscriptionFlow } from './tests/subscription-flow.browser.mjs';
      import './src/app/globals.css';
      createRoot(document.getElementById('root')).render(<LocaleProvider locale="pt-BR"><SubscriptionCard /></LocaleProvider>);
      if (new URLSearchParams(location.search).has('check')) void checkSubscriptionFlow();`,
    loader: "tsx",
    resolveDir: resolve("."),
  },
  outfile: "preview.js",
  bundle: true,
  write: false,
  jsx: "automatic",
  plugins: [
    {
      name: "link-fixture",
      setup(builder) {
        builder.onResolve({ filter: /^next\/link$/ }, () => ({
          path: "link",
          namespace: "fixtures",
        }));
        builder.onLoad({ filter: /.*/, namespace: "fixtures" }, () => ({
          contents:
            "export default function Link(props) { return <a {...props} />; }",
          loader: "jsx",
          resolveDir: resolve("."),
        }));
      },
    },
  ],
});
const script = result.outputFiles.find((file) => file.path.endsWith(".js"));
const css = result.outputFiles.find((file) => file.path.endsWith(".css"));
let premium = false;
createServer((request, response) => {
  const url = new URL(request.url, `http://127.0.0.1:${port}`);
  if (url.pathname === "/preview.js") {
    response.setHeader("Content-Type", "application/javascript");
    return response.end(script.contents);
  }
  if (url.pathname === "/preview.css") {
    response.setHeader("Content-Type", "text/css");
    return response.end(css.contents);
  }
  if (url.pathname === "/mock-purchase") {
    premium = url.searchParams.get("mode") === "success";
    return response.end("OK");
  }
  if (url.pathname === "/api/billing/status") {
    const needsManagement =
      new URL(request.headers.referer).searchParams.get("mode") === "on-hold";
    response.setHeader("Content-Type", "application/json");
    return response.end(
      JSON.stringify({
        available: true,
        accountId: "a".repeat(64),
        productId: "keep_english_premium",
        basePlanId: "monthly",
        entitlements: {
          adsDisabled: premium,
          unlimitedTests: premium,
          unlimitedBattles: premium,
        },
        subscription:
          premium || needsManagement
            ? {
                state: needsManagement
                  ? "SUBSCRIPTION_STATE_ON_HOLD"
                  : "SUBSCRIPTION_STATE_ACTIVE",
                expiresAt: new Date(Date.now() + 86400000).toISOString(),
                autoRenewing: true,
              }
            : null,
        referralPremiumEndsAt: null,
      }),
    );
  }
  if (url.pathname !== "/") {
    response.statusCode = 404;
    return response.end();
  }
  premium = false;
  response.setHeader("Content-Type", "text/html; charset=utf-8");
  response.end(`<!doctype html><html lang="pt-BR"><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Prévia Premium</title><link rel="stylesheet" href="/preview.css"></head><body style="max-width:520px;margin:auto;padding:16px"><div id="root"></div><script>
    const params = new URLSearchParams(location.search), mode = params.get('mode') || 'success', currency = params.get('currency') || 'BRL';
    const price = {BRL:'R$ 9,99',USD:'$4.99',CAD:'CA$ 4,99',EUR:'4,99 €'}[currency];
    function emit(requestId,type,data) { window.dispatchEvent(new CustomEvent('keepEnglishBilling',{detail:{requestId,type,data}})); if(type!=='product') document.body.dataset.nativeResult=type; }
    window.KeepEnglishBilling = { getVersion:()=>1, requestProduct:id=>emit(id,'product',{formattedPrice:price,currencyCode:currency,billingPeriod:'P1M'}), purchase:async id=>{await fetch('/mock-purchase?mode='+mode);emit(id,mode==='success'?'completed':mode==='pending'?'pending':mode==='mismatch'?'error':'cancelled',{code:'account_mismatch'});}, restorePurchases:id=>emit(id,'completed'), refreshEntitlements:()=>{} };
  </script><script src="/preview.js"></script></body></html>`);
}).listen(port, "127.0.0.1", () =>
  console.log(`Subscription preview: http://127.0.0.1:${port}`),
);

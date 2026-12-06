// Real referral banner and card with translations; only the HTTP API is a fixture.
// ?state=new (default) | pending | premium
import { build } from "esbuild";
import { createServer } from "node:http";
import { resolve } from "node:path";

const port = 8771;
const day = 86_400_000;
const result = await build({
  stdin: {
    contents: `import { createRoot } from 'react-dom/client';
      import { ReferralBanner } from './src/features/referral/presentation/referral-banner';
      import { ReferralCard } from './src/features/referral/presentation/referral-card';
      import { LocaleProvider } from './src/shared/i18n/locale-provider';
      import './src/app/globals.css';
      createRoot(document.getElementById('root')).render(
        <LocaleProvider locale="pt-BR"><ReferralBanner /><ReferralCard /></LocaleProvider>);`,
    loader: "tsx",
    resolveDir: resolve("."),
  },
  outfile: "preview.js",
  bundle: true,
  write: false,
  jsx: "automatic",
});
const script = result.outputFiles.find((file) => file.path.endsWith(".js"));
const css = result.outputFiles.find((file) => file.path.endsWith(".css"));

function statusFor(state) {
  const link = {
    url: `http://127.0.0.1:${port}/registro?ref=a1cs_TQy`,
    expiresAt: new Date(Date.now() + 5 * day).toISOString(),
  };
  if (state === "premium")
    return {
      link,
      convertedCount: 2,
      pendingCount: 1,
      premiumEndsAt: new Date(Date.now() + 14 * day).toISOString(),
      hasReferred: true,
      isPremium: true,
    };
  if (state === "pending")
    return {
      link,
      convertedCount: 0,
      pendingCount: 1,
      premiumEndsAt: null,
      hasReferred: true,
      isPremium: false,
    };
  return {
    link: null,
    convertedCount: 0,
    pendingCount: 0,
    premiumEndsAt: null,
    hasReferred: false,
    isPremium: false,
  };
}

createServer((request, response) => {
  const url = new URL(request.url, `http://127.0.0.1:${port}`);
  const state =
    new URL(request.headers.referer ?? url).searchParams.get("state") ?? "new";
  const json = (body) => {
    response.setHeader("Content-Type", "application/json");
    response.end(JSON.stringify(body));
  };
  if (url.pathname === "/preview.js") {
    response.setHeader("Content-Type", "application/javascript");
    return response.end(script.contents);
  }
  if (url.pathname === "/preview.css") {
    response.setHeader("Content-Type", "text/css");
    return response.end(css.contents);
  }
  if (url.pathname === "/api/referral") return json(statusFor(state));
  if (url.pathname === "/api/referral/link")
    return json(statusFor("pending").link);
  if (url.pathname !== "/") {
    response.statusCode = 404;
    return response.end();
  }
  response.setHeader("Content-Type", "text/html; charset=utf-8");
  response.end(
    `<!doctype html><html lang="pt-BR"><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Prévia indicação</title><link rel="stylesheet" href="/preview.css"></head><body style="max-width:420px;margin:auto;padding:16px"><div id="root"></div><script src="/preview.js"></script></body></html>`,
  );
}).listen(port, "127.0.0.1", () =>
  console.log(`Referral preview: http://127.0.0.1:${port}`),
);

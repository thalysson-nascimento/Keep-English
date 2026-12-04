// Real test screen and translations with isolated HTTP/navigation/audio fixtures.
import { build } from "esbuild";
import { createServer } from "node:http";
import { resolve } from "node:path";
import { readFile } from "node:fs/promises";

const port = 8768;
const result = await build({
  stdin: {
    contents: `import { createRoot } from 'react-dom/client';
      import { VocabularyTestScreen } from './src/features/tests/presentation/vocabulary-test-screen';
      import { TestResult } from './src/features/tests/presentation/test-result';
      import { LocaleProvider } from './src/shared/i18n/locale-provider';
      import { checkVocabularyTestFlow } from './tests/vocabulary-test-flow.browser.mjs';
      import './src/app/globals.css';
      const params = new URLSearchParams(location.search);
      const stars = Number(params.get('stars') ?? 2);
      const score = [10,15,18,20][stars];
      const repeated = params.has('repeated');
      const result = { status: 'completed', examId:'cm000000000000000000000002', score,total:20,goal:20,stars,bestStars:repeated ? 3 : stars,earnedStars:repeated ? 0 : stars,earnedXp:repeated ? 0 : [0,40,60,80][stars],rewardedXp:repeated ? 80 : [0,40,60,80][stars],maxXp:80,attempts:repeated ? 2 : 1,completedAt:Date.now() };
      createRoot(document.getElementById('root')).render(
        <LocaleProvider locale={params.get('locale') ?? 'pt-BR'}>{location.pathname === '/resultado' ? <TestResult result={result} unlimitedTests={params.has('premium')} /> : <VocabularyTestScreen />}</LocaleProvider>
      );
      if (new URLSearchParams(location.search).has('check')) void checkVocabularyTestFlow();`,
    loader: "tsx",
    resolveDir: resolve("."),
  },
  outfile: "preview.js",
  bundle: true,
  write: false,
  jsx: "automatic",
  plugins: [
    {
      name: "test-fixtures",
      setup(builder) {
        builder.onResolve({ filter: /^next\/navigation$/ }, () => ({
          path: "navigation",
          namespace: "fixtures",
        }));
        builder.onResolve({ filter: /^next\/link$/ }, () => ({
          path: "link",
          namespace: "fixtures",
        }));
        builder.onResolve({ filter: /^next\/image$/ }, () => ({
          path: "image",
          namespace: "fixtures",
        }));
        builder.onResolve({ filter: /infrastructure\/test-audio$/ }, () => ({
          path: "audio",
          namespace: "fixtures",
        }));
        builder.onLoad({ filter: /.*/, namespace: "fixtures" }, ({ path }) => {
          if (path === "image")
            return {
              contents:
                "export default function Image({priority,...props}) { return <img {...props} />; }",
              loader: "jsx",
              resolveDir: resolve("."),
            };
          if (path === "link")
            return {
              contents:
                "export default function Link(props) { return <a {...props} />; }",
              loader: "jsx",
              resolveDir: resolve("."),
            };
          if (path === "audio")
            return {
              contents:
                "export const playCorrectAnswerSound = async () => {}; export const speakTestWord = () => {};",
            };
          return {
            contents:
              'function navigate(url) { if (new URLSearchParams(location.search).has("check")) document.body.dataset.destination = url; else location.assign(url); } const router = { replace: navigate, push: navigate }; export const useRouter = () => router;',
          };
        });
      },
    },
  ],
});
const script = result.outputFiles.find((file) => file.path.endsWith(".js"));
const css = result.outputFiles.find((file) => file.path.endsWith(".css"));
const word = {
  id: "cm000000000000000000000001",
  word: "apple",
  translation: "maçã",
};
let completionCount = 0;
createServer(async (request, response) => {
  const url = new URL(request.url, `http://127.0.0.1:${port}`);
  if (url.pathname === "/preview.js") {
    response.setHeader("Content-Type", "application/javascript");
    return response.end(script.contents);
  }
  if (url.pathname === "/preview.css") {
    response.setHeader("Content-Type", "text/css");
    return response.end(css.contents);
  }
  if (
    /^\/images\/rewards\/star-(earned|empty|sparkles)\.svg$/.test(url.pathname)
  ) {
    response.setHeader("Content-Type", "image/svg+xml");
    return response.end(await readFile(resolve("public", `.${url.pathname}`)));
  }
  if (url.pathname === "/api/tests/session") {
    completionCount = 0;
    response.setHeader("Content-Type", "application/json");
    return response.end(
      JSON.stringify({
        sessionId: "00000000-0000-4000-8000-000000000001",
        examId: "cm000000000000000000000002",
        cooldownBypass: false,
        words: [word],
        goal: 1,
        todayWords: 1,
        lastTestAt: null,
        now: Date.now(),
        questions: [{ ...word, options: null }],
      }),
    );
  }
  if (url.pathname === "/api/tests/complete") {
    completionCount += 1;
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const { answers } = JSON.parse(Buffer.concat(chunks).toString());
    const mode = new URL(request.headers.referer).searchParams.get("mode");
    response.setHeader("Content-Type", "application/json");
    if (mode === "retry" && completionCount === 1) {
      response.statusCode = 500;
      return response.end(JSON.stringify({ error: "Simulated save failure" }));
    }
    if (mode === "cooldown") {
      response.statusCode = 409;
      return response.end(JSON.stringify({ status: "cooldown" }));
    }
    // Override the local answer count to verify that the summary uses server data.
    const score =
      mode === "server-score" ? 0 : Number(answers[0]?.answer === "apple");
    return response.end(
      JSON.stringify({
        status: "completed",
        score,
        total: 1,
        completedAt: Date.now(),
        examId: "cm000000000000000000000002",
        goal: 5,
        stars: score === 1 ? 3 : 0,
        bestStars: score === 1 ? 3 : 0,
        earnedStars: score === 1 ? 3 : 0,
        earnedXp: score === 1 ? 20 : 0,
        rewardedXp: score === 1 ? 20 : 0,
        maxXp: 20,
        attempts: 1,
      }),
    );
  }
  if (url.pathname === "/api/tests/reward") {
    response.setHeader("Content-Type", "application/json");
    return response.end(
      JSON.stringify(
        request.method === "POST"
          ? {
              requestId: "00000000-0000-4000-8000-000000000001",
              granted: false,
            }
          : { status: "granted" },
      ),
    );
  }
  if (url.pathname === "/teste" && url.searchParams.has("retry")) {
    response.setHeader("Content-Type", "text/html; charset=utf-8");
    return response.end(`<h1>Nova tentativa</h1><script>
      const entries = navigation.entries();
      const stale = entries.some(entry => new URL(entry.url).pathname === '/resultado');
      document.body.dataset.testResult = !stale && sessionStorage.getItem('result-retry') === 'confirmed' ? 'passed' : 'failed';
    </script>`);
  }
  if (url.pathname === "/testes") {
    response.setHeader("Content-Type", "text/html; charset=utf-8");
    return response.end(
      `<h1>Desempenho — destino simulado</h1><p>Resultados gravados: ${completionCount}</p>
       <script>
         const mode = sessionStorage.getItem('vocabulary-test-finished');
         if (mode === 'history') {
           const entries = navigation.entries();
           const previous = entries[navigation.currentEntry.index - 1];
           const returnsToOrigin = previous && new URL(previous.url).pathname === '/history-origin';
           const hasCompletedTest = entries.some(entry => new URL(entry.url).pathname === '/teste');
           document.body.dataset.testResult = returnsToOrigin && !hasCompletedTest ? 'passed' : 'failed';
           document.body.dataset.history = JSON.stringify(entries.map(entry => entry.url));
         } else if (mode?.startsWith('result-')) {
           document.body.dataset.testResult = navigation.entries().some(entry => new URL(entry.url).pathname === '/resultado') ? 'failed' : 'passed';
         } else document.body.dataset.testResult = mode ? 'passed' : 'failed';
       </script>`,
    );
  }
  if (url.pathname === "/history-origin") {
    response.setHeader("Content-Type", "text/html; charset=utf-8");
    return response.end(`<h1>Antes do teste</h1><script>
      addEventListener('pageshow', () => {
        if (sessionStorage.getItem('vocabulary-test-finished') === 'history') {
          document.body.dataset.testResult = 'passed';
        } else {
          history.pushState(null, '', '/teste?check=1&mode=history');
          location.reload();
        }
      });
    </script>`);
  }
  response.setHeader("Content-Type", "text/html; charset=utf-8");
  response.end(
    `<!doctype html><html lang="pt-BR"><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Prévia do teste</title><link rel="stylesheet" href="/preview.css"></head><body><div id="root"></div><script src="/preview.js"></script></body></html>`,
  );
}).listen(port, "127.0.0.1", () =>
  console.log(`Test screen preview: http://127.0.0.1:${port}`),
);

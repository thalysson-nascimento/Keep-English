// Real games components with translations; only the HTTP API and Next's Link/Image are stand-ins.
// Run with: node --import tsx tests/preview-games.mjs
// ?view=home | hub | levels | play (&level=1)
import { build } from "esbuild";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { resolve } from "node:path";
import { findGame } from "../src/features/games/domain/game-catalog.ts";

const port = 8772;
const nextShims = {
  name: "next-shims",
  setup(builder) {
    builder.onResolve(
      { filter: /^next\/(link|image|navigation)$/ },
      (args) => ({
        path: args.path,
        namespace: "shim",
      }),
    );
    builder.onLoad({ filter: /.*/, namespace: "shim" }, (args) => ({
      loader: "tsx",
      resolveDir: resolve("."),
      contents: args.path.endsWith("link")
        ? "export default function Link({ href, replace, ...props }) { return <a href={href} {...props} />; }"
        : args.path.endsWith("navigation")
          ? "export const useRouter = () => ({ back: () => history.back(), replace: (url) => location.replace(url) });"
          : "export default function Image({ unoptimized, priority, ...props }) { return <img {...props} />; }",
    }));
  },
};
const result = await build({
  stdin: {
    contents: `import { createRoot } from 'react-dom/client';
      import { GamesHomeCard } from './src/features/games/presentation/games-home-card';
      import { GamesHub } from './src/features/games/presentation/games-hub';
      import { GameLevels } from './src/features/games/presentation/game-levels';
      import { GamePlay } from './src/features/games/presentation/game-play';
      import { LocaleProvider } from './src/shared/i18n/locale-provider';
      import './src/app/globals.css';
      const params = new URLSearchParams(location.search);
      const view = params.get('view') ?? 'home';
      const level = Number(params.get('level') ?? 1);
      const screens = {
        home: <div style={{ maxWidth: 440, margin: "auto", padding: 16 }}><GamesHomeCard /></div>,
        hub: <GamesHub />,
        levels: <GameLevels gameId="body" />,
        play: <GamePlay gameId="body" level={level} />,
      };
      createRoot(document.getElementById('root')).render(
        <LocaleProvider locale={params.get('locale') ?? 'pt-BR'}>{screens[view]}</LocaleProvider>);`,
    loader: "tsx",
    resolveDir: resolve("."),
  },
  outfile: "preview.js",
  bundle: true,
  write: false,
  jsx: "automatic",
  plugins: [nextShims],
  define: { "process.env.NODE_ENV": '"development"' },
});
const script = result.outputFiles.find((file) => file.path.endsWith(".js"));
const css = result.outputFiles.find((file) => file.path.endsWith(".css"));

const levels = (stars) =>
  [6, 6, 6, 6, 6].map((size, index) => ({
    level: index + 1,
    size,
    bestStars: stars[index] ?? 0,
    unlocked: index === 0 || stars[index - 1] === 3,
  }));
const status = {
  correctWords: 15,
  games: ["body", "house", "fruits", "airport", "animals", "clothes"].map(
    (id, index) => ({
      id,
      correctWords: index === 0 ? 15 : 0,
      levels: levels(index === 0 ? [3, 2] : []),
    }),
  ),
};

createServer(async (request, response) => {
  const url = new URL(request.url, `http://127.0.0.1:${port}`);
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
  if (url.pathname.startsWith("/games/")) {
    response.setHeader("Content-Type", "image/webp");
    return response.end(await readFile(`public${url.pathname}`));
  }
  if (url.pathname === "/api/games") return json(status);
  if (url.pathname.startsWith("/api/games/")) {
    let body = "";
    for await (const chunk of request) body += chunk;
    const answers = JSON.parse(body).answers;
    const words = findGame("body").words;
    const score = answers.filter(
      (a) =>
        words.find((w) => w.id === a.wordId)?.en ===
        a.answer.trim().toLowerCase(),
    ).length;
    const total = answers.length;
    const stars =
      score === total
        ? 3
        : score / total >= 0.85
          ? 2
          : score / total >= 0.7
            ? 1
            : 0;
    return json({
      status: "ok",
      score,
      total,
      stars,
      bestStars: stars,
      earnedXp: total * [0, 2, 3, 4][stars],
      earnedStars: stars,
      nextUnlocked: stars === 3,
    });
  }
  if (url.pathname !== "/") {
    response.statusCode = 404;
    return response.end();
  }
  response.setHeader("Content-Type", "text/html; charset=utf-8");
  response.end(
    `<!doctype html><html lang="pt-BR"><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Prévia jogos</title><link rel="stylesheet" href="/preview.css"></head><body style="margin:0"><div id="root"></div><script src="/preview.js"></script></body></html>`,
  );
}).listen(port, "127.0.0.1", () =>
  console.log(`Games preview: http://127.0.0.1:${port}`),
);

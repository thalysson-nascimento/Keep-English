// Real dashboards and reward dialog; only HTTP, Android SDK and Next adapters are fixtures.
import { build } from "esbuild";
import { createServer } from "node:http";
import { resolve } from "node:path";

const port = 8769;
const result = await build({
  stdin: {
    contents: `import { createRoot } from 'react-dom/client';
      import { HomeScreen } from './src/features/home/presentation/home-screen';
      import { HomeHeaderStats } from './src/features/home/presentation/home-header-stats';
      import { AppShell } from './src/shared/components/app-shell';
      import { TestsScreen } from './src/features/tests/presentation/tests-screen';
      import { VocabularyTestScreen } from './src/features/tests/presentation/vocabulary-test-screen';
      import { LocaleProvider } from './src/shared/i18n/locale-provider';
      import { checkTestAccessFlow } from './tests/test-access-flow.browser.mjs';
      import './src/app/globals.css';
      const mode = new URLSearchParams(location.search).get('mode');
      if (mode === 'home-day-rollover') {
        let time = Date.parse('2026-12-05T02:59:59.800Z');
        Date.now = () => time;
        window.advanceStudyDay = () => { time = Date.parse('2026-12-05T03:00:00.100Z'); window.studyDayAdvanced = true; };
      }
      const screen = location.pathname === '/teste' ? <VocabularyTestScreen />
        : mode?.startsWith('home') || mode === 'activity' ? <HomeScreen /> : <TestsScreen />;
      createRoot(document.getElementById('root')).render(
        <LocaleProvider locale="pt-BR">{mode === 'activity' ? <AppShell headerStats={<HomeHeaderStats />}>{screen}</AppShell> : screen}</LocaleProvider>);
      const preview = new URLSearchParams(location.search).get('preview');
      if (preview === 'activity') {
        const open = () => {
          const trigger = document.querySelector('button[aria-label="Ver calendário de atividade"]');
          if (trigger) trigger.click(); else setTimeout(open, 40);
        };
        open();
      } else if (preview === null) void checkTestAccessFlow();`,
    loader: "tsx",
    resolveDir: resolve("."),
  },
  outfile: "preview.js",
  bundle: true,
  write: false,
  jsx: "automatic",
  plugins: [
    {
      name: "navigation-and-audio-fixtures",
      setup(builder) {
        builder.onResolve(
          { filter: /^next\/(navigation|link|image)$/ },
          ({ path }) => ({ path, namespace: "fixtures" }),
        );
        builder.onResolve({ filter: /infrastructure\/test-audio$/ }, () => ({
          path: "audio",
          namespace: "fixtures",
        }));
        builder.onLoad({ filter: /.*/, namespace: "fixtures" }, ({ path }) => {
          if (path === "next/image")
            return {
              contents:
                "export default function Image({priority,...props}) { return <img {...props} />; }",
              loader: "jsx",
              resolveDir: resolve("."),
            };
          if (path === "next/link")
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
              "const router = { replace: url => location.replace(url), push: url => location.assign(url) }; export const useRouter = () => router; export const usePathname = () => location.pathname;",
          };
        });
      },
    },
  ],
});
const script = result.outputFiles.find((file) => file.path.endsWith(".js"));
const css = result.outputFiles.find((file) => file.path.endsWith(".css"));
const states = new Map();
const word = {
  id: "cm000000000000000000000001",
  word: "apple",
  translation: "maçã",
  example: null,
  createdAt: new Date().toISOString(),
};
const previousTest = Date.now();
const homeData = (today, goal) => ({
  cooldownBypass: false,
  greetingPeriod: "morning",
  goalReached: today >= goal,
  total: today,
  today,
  week: today,
  streak: 1,
  goal,
  goalActive: true,
  latestCompletedGoal: goal,
  days: Array.from({ length: 7 }, (_, i) => ({
    date: `2026-11-${24 + i}`,
    count: today,
    goal,
    hit: true,
  })),
  recentWords: [word],
  lastTestAt: null,
  now: Date.now(),
});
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
  const mode = new URL(request.headers.referer || url).searchParams.get("mode");
  const state = states.get(mode) || { granted: false, polls: 0 };
  states.set(mode, state);
  const access = {
    unlimitedTests: false,
    cooldownBypass: state.granted,
    wordCount: 1,
    goal: 3,
    todayWords: 3,
    lastTestAt: previousTest,
    now: Date.now(),
  };
  if (url.pathname.startsWith("/api/")) {
    response.setHeader("Content-Type", "application/json");
    if (url.pathname === "/api/billing/status")
      return response.end(
        JSON.stringify({
          available: true,
          accountId: "a".repeat(64),
          productId: "keep_english_premium",
          basePlanId: "monthly",
          entitlements: {
            adsDisabled: false,
            unlimitedTests: false,
            unlimitedBattles: false,
          },
          subscription: null,
          referralPremiumEndsAt: null,
        }),
      );
    if (url.pathname === "/api/home/summary")
      return response.end(JSON.stringify({ streak: 3, xp: 944 }));
    if (url.pathname === "/api/home/activity") {
      const month = url.searchParams.get("month");
      const today = new Date(Date.now() - 3 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 10);
      return response.end(
        JSON.stringify({
          month,
          today,
          activeDays: ["01", "03", "05"]
            .map((day) => `${month}-${day}`)
            .filter((day) => day <= today),
        }),
      );
    }
    if (url.pathname === "/api/tests/reward") {
      if (request.method === "POST") {
        state.granted = mode === "already-granted";
        return response.end(
          JSON.stringify({
            requestId: "00000000-0000-4000-8000-000000000001",
            granted: state.granted,
          }),
        );
      }
      if (mode === "verification-error") {
        response.statusCode = 503;
        return response.end(JSON.stringify({ error: "Unavailable" }));
      }
      state.polls += 1;
      state.granted = mode !== "delayed" || state.polls > 1;
      return response.end(
        JSON.stringify({ status: state.granted ? "granted" : "pending" }),
      );
    }
    if (url.pathname === "/api/home/daily-goal") {
      state.goalEnabled = true;
      return response.end(JSON.stringify({ status: "enabled" }));
    }
    if (url.pathname === "/api/home") {
      if (request.headers["x-study-next-day"] === "1") state.dayReset = true;
      const noGoal =
        (mode === "home-no-goal" && !state.goalEnabled) ||
        (mode === "home-day-rollover" && state.dayReset);
      const emptyDay = mode === "home-no-goal" || state.dayReset;
      const today = emptyDay ? 0 : mode === "home-day-rollover" ? 1 : 3;
      const goal = mode === "home-completed-goal" && state.goalEnabled ? 5 : 3;
      if (mode === "home-unlimited")
        return response.end(
          JSON.stringify({ ...homeData(20, 20), unlimitedWords: true }),
        );
      if (mode === "home-unlimited-locked")
        return response.end(
          JSON.stringify({ ...homeData(3, 3), unlimitedWords: true }),
        );
      return response.end(
        JSON.stringify({
          unlimitedTests: false,
          cooldownBypass: state.granted,
          greetingPeriod: "morning",
          goalReached: today >= goal,
          dailyRewardXp: mode === "home-completed-goal" ? 6 : 0,
          total: 1,
          today,
          week: 1,
          streak: 1,
          goal,
          goalActive: !noGoal,
          pendingGoal: mode === "home-no-goal" ? 3 : null,
          latestCompletedGoal: emptyDay ? null : 3,
          days: Array.from({ length: 7 }, (_, i) => ({
            date: `2026-11-${24 + i}`,
            count: 1,
            goal: 1,
            hit: true,
          })),
          recentWords: [word],
          lastTestAt: previousTest,
          now:
            mode === "home-day-rollover"
              ? Date.parse(
                  state.dayReset
                    ? "2026-12-05T03:00:00.100Z"
                    : "2026-12-05T02:59:59.800Z",
                )
              : Date.now(),
        }),
      );
    }
    if (url.pathname === "/api/tests/session")
      return response.end(
        JSON.stringify({
          ...access,
          sessionId: "00000000-0000-4000-8000-000000000001",
          examId: "cm000000000000000000000002",
          words: [word],
          questions: [{ ...word, options: null }],
        }),
      );
    if (url.pathname === "/api/tests")
      return response.end(
        JSON.stringify({
          total: 1,
          bestScore: 100,
          averageScore: 100,
          latestScore: 100,
          records: [
            {
              id: "cm000000000000000000000002",
              score: 1,
              total: 1,
              completedAt: previousTest,
            },
          ],
          access,
        }),
      );
    response.statusCode = 404;
    return response.end("{}");
  }
  response.setHeader("Content-Type", "text/html; charset=utf-8");
  response.end(
    `<!doctype html><html lang="pt-BR"><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/preview.css"></head><body><div id="root"></div><script src="/preview.js"></script></body></html>`,
  );
}).listen(port, "127.0.0.1", () =>
  console.log(`Access flow preview: http://127.0.0.1:${port}`),
);

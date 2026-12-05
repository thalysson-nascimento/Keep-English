async function waitFor(read, description) {
  for (let attempt = 0; attempt < 300; attempt += 1) {
    const value = read();
    if (value) return value;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error(`Timed out: ${description}`);
}
function assert(value, description) {
  if (!value) throw new Error(description);
}
function button(text) {
  return [...document.querySelectorAll("button")].find(
    (element) => element.textContent.trim().replace(/^🎯\s*/, "") === text,
  );
}
export async function checkTestAccessFlow() {
  const mode = new URLSearchParams(location.search).get("mode");
  try {
    if (mode === "home-no-goal") {
      const addWord = () =>
        document.querySelector('button[aria-label="Anotar palavra"]');
      await waitFor(addWord, "daily goal gate");
      assert(
        addWord().disabled,
        "Words stay blocked until today's goal is defined",
      );
      button("3").click();
      assert(
        addWord().disabled,
        "Selecting a goal alone must not unlock word creation",
      );
      (
        await waitFor(() => {
          const enable = button("Habilitar meta diária");
          return enable && !enable.disabled && enable;
        }, "enable daily goal")
      ).click();
      await waitFor(
        () => addWord() && !addWord().disabled,
        "confirmed daily goal unlocks word creation",
      );
      document.body.dataset.testResult = "passed";
      return;
    }
    if (mode === "home-day-rollover") {
      const originalFetch = window.fetch;
      let homeRequests = 0;
      window.fetch = (...args) => {
        if (String(args[0]) === "/api/home") {
          homeRequests++;
          if (window.studyDayAdvanced)
            args[1] = { ...args[1], headers: { "x-study-next-day": "1" } };
        }
        return originalFetch(...args);
      };
      const addWord = () =>
        document.querySelector('button[aria-label="Anotar palavra"]');
      await waitFor(
        () => addWord() && !addWord().disabled,
        "previous day active goal",
      );
      const initialRequests = homeRequests;
      window.advanceStudyDay();
      await waitFor(
        () => addWord()?.disabled,
        "new study day requires its own goal",
      );
      await new Promise((done) => setTimeout(done, 1200));
      assert(
        homeRequests === initialRequests + 1,
        "The day change refreshes account data once",
      );
      document.body.dataset.testResult = "passed";
      return;
    }
    if (location.pathname === "/teste") {
      await waitFor(() => button("Começar teste"), "new test intro");
      assert(
        !window.accessFlowDocument,
        "A new test must use a fresh document",
      );
      assert(
        !document.querySelector('section[aria-label="Ver resultado"]'),
        "A new test must not restore its previous result",
      );
      document.body.dataset.testResult = "passed";
      return;
    }
    window.accessFlowDocument = true;
    let ads = 0;
    window.KeepEnglishAds = {
      getRewardedInterstitialVersion: () => 2,
      showRewardedInterstitial(requestId) {
        ads += 1;
        setTimeout(
          () =>
            window.dispatchEvent(
              new CustomEvent("keepEnglishRewardedInterstitial", {
                detail: {
                  requestId,
                  earned: mode !== "incomplete",
                  ...(mode === "ad-error" ? { error: "ad_failed" } : {}),
                },
              }),
            ),
          40,
        );
      },
    };
    const originalFetch = window.fetch;
    window.fetch = async (...args) => {
      const response = await originalFetch(...args);
      if (
        String(args[0]).startsWith("/api/tests/reward?") &&
        mode === "delayed"
      ) {
        const body = await response.clone().json();
        if (body.status === "pending") {
          await waitFor(
            () => !document.querySelector("dialog[open]"),
            "closed modal while verification is pending",
          );
          assert(
            button("Fazer teste")?.disabled,
            "Native reward must not unlock a test before server verification",
          );
          document.body.dataset.pendingChecked = "true";
        }
      }
      return response;
    };
    const trigger = await waitFor(
      () => button("Assistir anúncio para antecipar teste"),
      "reward button",
    );
    assert(button("Fazer teste")?.disabled, "Test must start locked");
    trigger.click();
    (await waitFor(() => button("Assistir"), "watch button")).click();
    if (["incomplete", "ad-error", "verification-error"].includes(mode)) {
      await waitFor(
        () => document.querySelector('[role="alert"]'),
        "reward error",
      );
      assert(
        button("Fazer teste")?.disabled,
        "A failed or unverified reward must keep the test locked",
      );
      assert(
        Boolean(document.querySelector("dialog[open]")) ===
          (mode !== "verification-error"),
        "Modal must close after an earned reward, including verification failure",
      );
      document.body.dataset.testResult = "passed";
      return;
    }
    const start = await waitFor(
      () => document.querySelector('a[href="/teste"]'),
      "unlocked test button",
    );
    assert(
      !document.querySelector("dialog[open]"),
      "Reward modal must be closed",
    );
    assert(
      !button("Assistir anúncio para antecipar teste"),
      "Reward button must disappear",
    );
    assert(location.pathname === "/", "Reward must remain on the dashboard");
    assert(
      ads === (mode === "already-granted" ? 0 : 1),
      "A verified request must not show another ad",
    );
    if (mode === "delayed")
      assert(
        document.body.dataset.pendingChecked === "true",
        "Pending state must be checked",
      );
    // Preserve the scenario across the real test entry navigation.
    start.href += `?mode=${encodeURIComponent(mode)}`;
    start.click();
  } catch (error) {
    document.body.dataset.testResult = "failed";
    const details = document.createElement("pre");
    details.textContent = String(error);
    document.body.append(details);
  }
}

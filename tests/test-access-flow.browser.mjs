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
    const infinite = () =>
      document.querySelector("button:has(svg.lucide-infinity)");
    const addButton = () =>
      document.querySelector('button[aria-label="Anotar palavra"]');
    if (mode === "home-unlimited-locked") {
      await waitFor(infinite, "infinity option");
      assert(infinite().disabled, "Premium waits for the biggest goal");
      assert(
        !document.body.textContent.includes("Premium"),
        "Subscribers see no Premium label",
      );
      document.body.dataset.testResult = "passed";
      return;
    }
    if (mode === "home-unlimited") {
      await waitFor(infinite, "infinity option");
      assert(!infinite().disabled, "The biggest goal releases the option");
      assert(addButton().disabled, "Words wait for the option to be enabled");
      infinite().click();
      (
        await waitFor(() => {
          const enable = button("Habilitar meta diária");
          return enable && !enable.disabled && enable;
        }, "unlimited words can be enabled")
      ).click();
      await waitFor(() => !addButton().disabled, "unlimited words enabled");
      document.body.dataset.testResult = "passed";
      return;
    }
    if (mode === "home-premium-offer") {
      let purchases = 0;
      const answer = (requestId, type, data) =>
        setTimeout(() =>
          window.dispatchEvent(
            new CustomEvent("keepEnglishBilling", {
              detail: { requestId, type, data },
            }),
          ),
        );
      window.KeepEnglishBilling = {
        getVersion: () => 1,
        requestProduct: (id) =>
          answer(id, "product", {
            formattedPrice: "R$ 9,99",
            currencyCode: "BRL",
            billingPeriod: "P1M",
          }),
        purchase: (id) => {
          purchases += 1;
          answer(id, "cancelled");
        },
      };
      await waitFor(infinite, "infinity option");
      const options = [
        ...infinite()
          .closest("div:has(> button + button)")
          .querySelectorAll("button"),
      ].map((element) => element.getBoundingClientRect());
      assert(options.length === 6, "Every goal is shown");
      assert(
        options.every(
          ({ top, left }, index) =>
            top === options[0].top &&
            (!index || left - options[index - 1].right >= 5),
        ),
        "Goals share one line, spaced",
      );
      infinite().click();
      const dialog = await waitFor(
        () => document.querySelector("dialog[open]"),
        "Premium dialog",
      );
      const subscribe = await waitFor(
        () => button("Assinar por R$ 9,99/mês"),
        "subscribe button",
      );
      const bounds = dialog.getBoundingClientRect();
      assert(
        bounds.left >= 0 &&
          bounds.right <= innerWidth &&
          bounds.top >= 0 &&
          bounds.bottom <= innerHeight &&
          dialog.scrollWidth <= dialog.clientWidth,
        "Dialog fits the screen",
      );
      subscribe.click();
      await waitFor(() => purchases === 1, "Google Play purchase");
      document
        .querySelector('button[aria-label="Fechar detalhes do Premium"]')
        .click();
      await waitFor(
        () => !document.querySelector("dialog[open]"),
        "X closes the dialog",
      );
      document.body.dataset.testResult = "passed";
      return;
    }
    if (mode === "home-completed-goal") {
      const addWord = () =>
        document.querySelector('button[aria-label="Anotar palavra"]');
      await waitFor(addWord, "completed daily goal");
      assert(
        addWord().disabled,
        "A completed goal blocks word creation until a new goal",
      );
      button("3").click();
      await waitFor(
        () => button("Definir próxima meta diária")?.disabled,
        "completed goal cannot be re-enabled",
      );
      button("5").click();
      (
        await waitFor(() => {
          const enable = button("Habilitar meta diária");
          return enable && !enable.disabled && enable;
        }, "a bigger goal can be enabled today")
      ).click();
      await waitFor(
        () => addWord() && !addWord().disabled,
        "the new goal unlocks word creation",
      );
      document.body.dataset.testResult = "passed";
      return;
    }
    if (mode === "activity") {
      const trigger = () =>
        document.querySelector(
          'button[aria-label="Ver calendário de atividade"]',
        );
      (await waitFor(trigger, "header streak button")).click();
      const dialog = await waitFor(
        () => document.querySelector("dialog[open]"),
        "activity sheet",
      );
      await waitFor(
        () => dialog.querySelector('li[data-active="true"]'),
        "activity days",
      );
      assert(
        document.body.style.overflow === "hidden",
        "Background scrolling is locked",
      );
      assert(
        getComputedStyle(dialog, "::backdrop").backdropFilter.includes("blur"),
        "Background is blurred",
      );
      const active = dialog.querySelector('li[data-active="true"]');
      assert(
        active.querySelector("svg") &&
          Number(getComputedStyle(active.querySelector("span")).fontWeight) >=
            700,
        "Active day has a flame and a bold date",
      );
      assert(
        document.querySelector('button[aria-label="Próximo mês"]').disabled,
        "Future months are blocked",
      );
      document.querySelector('button[aria-label="Mês anterior"]').click();
      await waitFor(
        () => dialog.querySelectorAll('li[data-active="true"]').length === 3,
        "previous month activity",
      );
      assert(
        !document.querySelector('button[aria-label="Próximo mês"]').disabled,
        "Can return to current month",
      );
      await new Promise((resolve) => setTimeout(resolve, 400));
      const bounds = dialog.getBoundingClientRect();
      assert(
        bounds.left >= 0 &&
          bounds.right <= innerWidth + 1 &&
          bounds.bottom <= innerHeight + 1,
        "Sheet fits the viewport",
      );
      assert(
        dialog.scrollWidth <= dialog.clientWidth,
        "Calendar has no horizontal overflow",
      );
      document
        .querySelector('button[aria-label="Fechar calendário de atividade"]')
        .click();
      await waitFor(
        () => !document.querySelector("dialog[open]"),
        "close animation finishes",
      );
      assert(
        document.body.style.overflow !== "hidden",
        "Background scrolling is restored",
      );
      trigger().click();
      const reopened = await waitFor(
        () => document.querySelector("dialog[open]"),
        "reopen activity",
      );
      reopened.dispatchEvent(new Event("cancel", { cancelable: true }));
      await waitFor(
        () => !document.querySelector("dialog[open]"),
        "escape closes the sheet",
      );
      document.body.dataset.testResult = "passed";
      return;
    }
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

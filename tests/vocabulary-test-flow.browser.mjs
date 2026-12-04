// Run against the real React screen in preview-vocabulary-test.mjs?check=1.
async function waitFor(read, description) {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const value = read();
    if (value) return value;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error(`Timed out: ${description}`);
}

function button(label) {
  return [...document.querySelectorAll("button")].find(
    (element) => element.textContent.trim() === label,
  );
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

export async function checkVocabularyTestFlow() {
  if (location.pathname === "/resultado") return checkResultFlow();
  const mode = new URLSearchParams(location.search).get("mode");
  try {
    (await waitFor(() => button("Começar teste"), "start button")).click();
    const input = await waitFor(
      () => document.querySelector("input"),
      "answer input",
    );
    const setter = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    ).set;
    setter.call(input, "apple");
    input.dispatchEvent(new Event("input", { bubbles: true }));
    (
      await waitFor(() => {
        const confirm = button("Confirmar");
        return confirm && !confirm.disabled && confirm;
      }, "enabled confirm button")
    ).click();
    (await waitFor(() => button("Ver resultado"), "submit button")).click();
    if (mode === "retry" || mode === "cooldown") {
      await waitFor(
        () =>
          [...document.querySelectorAll("p[aria-live]")].find((element) =>
            element.textContent.includes(
              mode === "cooldown" ? "30 minutos" : "registrar",
            ),
          ),
        "save error",
      );
      assert(
        !document.querySelector('section[aria-label="Ver resultado"]'),
        "Save failure must not show a summary",
      );
      assert(
        !document.body.dataset.destination,
        "Save failure must not navigate",
      );
      if (mode === "cooldown") {
        document.body.dataset.testResult = "passed";
        return;
      }
      (await waitFor(() => button("Ver resultado"), "retry button")).click();
    }
    const summary = await waitFor(
      () => document.querySelector("main")?.closest("div"),
      "saved summary",
    );
    const expectedScore = mode === "server-score" ? "0/1" : "1/1";
    assert(
      summary.textContent.includes(expectedScore),
      "Summary must use the server score",
    );
    assert(
      summary.textContent.includes("Acertos") &&
        summary.textContent.includes("Erros"),
      "Summary must show answer statistics",
    );
    assert(
      !document.body.dataset.destination,
      "Summary must remain visible before finishing",
    );
    sessionStorage.setItem("vocabulary-test-finished", mode);
    button("Continuar").click();
    // The destination verifies a real document replacement and Back navigation.
  } catch (error) {
    document.body.dataset.testResult = "failed";
    const details = document.createElement("pre");
    details.textContent = String(error);
    document.body.append(details);
  }
}

async function checkResultFlow() {
  const params = new URLSearchParams(location.search);
  const stars = Number(params.get("stars") ?? 2);
  const mode = params.get("mode");
  try {
    await waitFor(
      () => document.querySelector('[role="progressbar"]'),
      "reward progress",
    );
    const images = [...document.querySelectorAll('[role="img"] img')].filter(
      (image) => !image.src.includes("sparkles"),
    );
    assert(images.length === 3, "Always show three separate star images");
    assert(
      images.filter((image) => image.src.includes("earned")).length === stars,
      "Golden stars follow the confirmed rating",
    );
    await waitFor(
      () => images.every((image) => image.complete && image.naturalWidth > 0),
      "star SVG assets",
    );
    assert(
      document.documentElement.scrollWidth <= innerWidth,
      "The result must fit the mobile viewport",
    );
    assert(
      Boolean(button("Tentar novamente")) === stars < 3,
      "Only incomplete results offer a retry",
    );
    const fill = document.querySelector(
      '[role="progressbar"]',
    ).firstElementChild;
    assert(
      getComputedStyle(fill).animationName !== "none" ||
        matchMedia("(prefers-reduced-motion: reduce)").matches,
      "Reward progress animates unless motion is reduced",
    );
    const starAnimations = images.map((image) =>
      getComputedStyle(image.parentElement),
    );
    if (matchMedia("(prefers-reduced-motion: reduce)").matches)
      assert(
        starAnimations.every((style) => style.animationName === "none"),
        "Reduced motion disables star entrances",
      );
    else
      assert(
        new Set(starAnimations.map((style) => style.animationDelay)).size === 3,
        "Each star enters in sequence",
      );
    if (params.has("repeated"))
      assert(
        document.body.textContent.includes(
          "Você já conquistou essa recompensa",
        ),
        "An unchanged retry explains zero XP",
      );
    if (mode === "watch" || mode === "premium") {
      let ads = 0;
      window.KeepEnglishAds = {
        getRewardedInterstitialVersion: () => 2,
        showRewardedInterstitial(requestId) {
          ads++;
          setTimeout(
            () =>
              window.dispatchEvent(
                new CustomEvent("keepEnglishRewardedInterstitial", {
                  detail: { requestId, earned: true },
                }),
              ),
            30,
          );
        },
      };
      sessionStorage.setItem("result-retry", "confirmed");
      button("Tentar novamente").click();
      if (mode === "premium") return;
      await waitFor(
        () => document.querySelector("dialog[open]"),
        "retry reward dialog",
      );
      assert(ads === 0, "Opening the modal must not start the ad");
      button("Cancelar").click();
      assert(
        !document.querySelector("dialog[open]"),
        "Cancel closes the modal and keeps the result",
      );
      button("Tentar novamente").click();
      (await waitFor(() => button("Assistir"), "watch ad button")).click();
      return;
    }
    sessionStorage.setItem(
      "vocabulary-test-finished",
      `result-${mode ?? stars}`,
    );
    if (mode === "close") document.querySelector("header button").click();
    else button("Continuar").click();
  } catch (error) {
    document.body.dataset.testResult = "failed";
    const pre = document.createElement("pre");
    pre.textContent = String(error);
    document.body.append(pre);
  }
}

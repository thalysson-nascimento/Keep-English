async function waitFor(read, description) {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const value = read();
    if (value) return value;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error(`Timed out: ${description}`);
}
function assert(condition, message) {
  if (!condition) throw new Error(message);
}
export async function checkSubscriptionFlow() {
  try {
    const params = new URLSearchParams(location.search);
    const mode = params.get("mode") || "success";
    if (mode === "on-hold") {
      await waitFor(
        () =>
          document.body.textContent.includes("assinatura precisa de atenção"),
        "payment recovery state",
      );
      assert(
        document.querySelector(
          'a[href*="play.google.com/store/account/subscriptions"]',
        ),
        "Held subscriptions need a manage link",
      );
      assert(
        ![...document.querySelectorAll("button")].some((element) =>
          element.textContent.includes("Assinar por"),
        ),
        "Held subscriptions must not trigger a duplicate purchase",
      );
      document.body.dataset.testResult = "passed";
      return;
    }
    const currency = params.get("currency") || "BRL";
    const expectedPrice = {
      BRL: "R$ 9,99",
      USD: "$4.99",
      CAD: "CA$ 4,99",
      EUR: "4,99 €",
    }[currency];
    const subscribe = await waitFor(
      () =>
        [...document.querySelectorAll("button")].find((element) =>
          element.textContent.includes("Assinar por"),
        ),
      "localized offer",
    );
    assert(
      subscribe.textContent.includes(expectedPrice),
      "Price must be the exact Google Play formatted price",
    );
    assert(
      document.body.textContent.includes("renovação automática"),
      "Recurring terms must be visible before purchase",
    );
    subscribe.click();
    if (mode === "success") {
      await waitFor(
        () =>
          document.body.textContent.includes(
            "Sua assinatura Premium está ativa",
          ),
        "verified premium",
      );
      assert(
        document.querySelector(
          'a[href*="play.google.com/store/account/subscriptions"]',
        ),
        "Manage/cancel link must be available",
      );
      assert(
        ![...document.querySelectorAll("button")].some((element) =>
          element.textContent.includes("Assinar por"),
        ),
        "Active subscribers must not be asked to buy again",
      );
    } else {
      await waitFor(
        () => document.body.dataset.nativeResult,
        "native purchase response",
      );
      if (mode !== "cancelled")
        await waitFor(
          () =>
            document.body.textContent.includes(
              mode === "pending"
                ? "pagamento está pendente"
                : "pertence a outra conta",
            ),
          "purchase status",
        );
      await waitFor(() => !subscribe.disabled, "purchase controls re-enabled");
      assert(
        !document.body.textContent.includes(
          "Sua assinatura Premium está ativa",
        ),
        "Pending, canceled and foreign purchases must not appear active",
      );
    }
    document.body.dataset.testResult = "passed";
  } catch (error) {
    document.body.dataset.testResult = "failed";
    const details = document.createElement("pre");
    details.textContent = String(error);
    document.body.append(details);
  }
}

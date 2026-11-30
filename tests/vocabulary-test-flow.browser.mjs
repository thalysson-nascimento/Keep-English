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
      () => document.querySelector('section[aria-label="Ver resultado"]'),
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
    button("Finalizar e ver desempenho").click();
    assert(
      document.body.dataset.destination === "/testes",
      "Finish must navigate to performance",
    );
    document.body.dataset.testResult = "passed";
  } catch (error) {
    document.body.dataset.testResult = "failed";
    const details = document.createElement("pre");
    details.textContent = String(error);
    document.body.append(details);
  }
}

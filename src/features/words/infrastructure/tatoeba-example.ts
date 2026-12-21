import { z } from "zod";

const tatoebaSchema = z.object({
  data: z.array(z.object({ text: z.string().optional() })).optional(),
});

/** Also bundled in the Android app. Empty when there is no sentence; rejects when the service fails. */
export async function findExample(word: string): Promise<string> {
  const normalized = word.trim().toLowerCase();
  const words = normalized.split(/\s+/);
  const forms = new Set([normalized]);

  if (words.length >= 3) {
    return `${word[0]?.toUpperCase() ?? ""}${word.slice(1)}${
      /[.!?]$/.test(word) ? "" : "."
    }`;
  }

  if (words.length === 1) {
    if (/ies$/.test(normalized)) {
      forms.add(`${normalized.slice(0, -3)}y`);
    } else if (/(ses|xes|ches|shes)$/.test(normalized)) {
      forms.add(normalized.slice(0, -2));
    } else if (/s$/.test(normalized)) {
      forms.add(normalized.slice(0, -1));
    }

    if (/ing$/.test(normalized) && normalized.length > 5) {
      forms.add(normalized.slice(0, -3));
    }

    if (/ed$/.test(normalized) && normalized.length > 4) {
      forms.add(normalized.slice(0, -2));
      forms.add(normalized.slice(0, -1));
    }
  }

  const query = words.length === 2 ? `"${normalized}"` : [...forms].join(" | ");
  const url = new URL("https://api.tatoeba.org/v1/sentences");
  url.search = new URLSearchParams({
    lang: "eng",
    q: query,
    sort: "relevance",
    is_unapproved: "no",
    word_count: "4-14",
    limit: "20",
    showtrans: "none",
  }).toString();

  const response = await fetch(url, { signal: AbortSignal.timeout(10000) });

  if (!response.ok) {
    throw new Error(`O Tatoeba respondeu com HTTP ${response.status}.`);
  }

  const result = tatoebaSchema.parse(await response.json());
  const sentences = (result.data ?? [])
    .map(({ text }) => text)
    .filter((text): text is string => Boolean(text));
  const escapedForms = [...forms].map((form) =>
    form.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
  );
  const exactWord = new RegExp(`\\b(${escapedForms.join("|")})\\b`, "i");

  return (
    sentences.find((sentence) => exactWord.test(sentence)) ?? sentences[0] ?? ""
  );
}

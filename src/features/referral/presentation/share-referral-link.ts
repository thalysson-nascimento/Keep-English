export type ShareResult = "shared" | "copied" | "cancelled";

interface ShareDependencies {
  share?: (data: ShareData) => Promise<void>;
  writeText: (value: string) => Promise<void>;
}

function getBrowserDependencies(): ShareDependencies {
  return {
    share: navigator.share ? (data) => navigator.share(data) : undefined,
    writeText: (value) => navigator.clipboard.writeText(value),
  };
}

function isCancelled(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

// Opens the Android share sheet; copies the link where it is unavailable.
export async function shareReferralLink(
  link: { url: string },
  text: string,
  deps: ShareDependencies = getBrowserDependencies(),
): Promise<ShareResult> {
  if (deps.share) {
    try {
      await deps.share({ text, url: link.url });
      return "shared";
    } catch (error) {
      if (isCancelled(error)) return "cancelled";
    }
  }
  await deps.writeText(link.url);
  return "copied";
}

"use client";

declare global {
  interface Window {
    KeepEnglishAudio?: {
      isTextToSpeechReady: () => boolean;
      speakEnglishWord: (word: string) => void;
    };
  }
}

export function speakTestWord(word: string): void {
  const text = word.trim();

  if (!text) {
    return;
  }

  const nativeAudio = window.KeepEnglishAudio;

  if (nativeAudio?.isTextToSpeechReady()) {
    nativeAudio.speakEnglishWord(text);
    return;
  }

  if (typeof window.speechSynthesis === "undefined") {
    return;
  }

  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "en-US";
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utterance);
}

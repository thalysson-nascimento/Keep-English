"use client";

let correctAnswerAudioContext: AudioContext | null = null;

function scheduleCorrectAnswerSound(context: AudioContext): Promise<void> {
  const notes = [
    { frequency: 784, offset: 0 },
    { frequency: 1046.5, offset: 0.12 },
  ];

  return new Promise((resolve) => {
    let remainingNotes = notes.length;

    for (const note of notes) {
      const oscillator = context.createOscillator();
      const volume = context.createGain();
      const startAt = context.currentTime + note.offset;
      const endAt = startAt + 0.2;

      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(note.frequency, startAt);
      volume.gain.setValueAtTime(0.001, startAt);
      volume.gain.exponentialRampToValueAtTime(0.12, startAt + 0.015);
      volume.gain.exponentialRampToValueAtTime(0.001, endAt);
      oscillator.connect(volume);
      volume.connect(context.destination);
      oscillator.onended = () => {
        remainingNotes -= 1;
        if (remainingNotes === 0) {
          resolve();
        }
      };
      oscillator.start(startAt);
      oscillator.stop(endAt);
    }
  });
}

export function playCorrectAnswerSound(): Promise<void> {
  if (typeof window.AudioContext === "undefined") {
    return Promise.resolve();
  }

  try {
    correctAnswerAudioContext ??= new window.AudioContext();
  } catch (error) {
    console.error("Could not initialize the correct-answer sound.", error);
    return Promise.resolve();
  }

  const context = correctAnswerAudioContext;

  if (context.state === "suspended") {
    return context.resume().then(
      () => scheduleCorrectAnswerSound(context),
      (error: unknown) => {
        console.error("Could not resume the correct-answer sound.", error);
      },
    );
  }

  return scheduleCorrectAnswerSound(context);
}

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

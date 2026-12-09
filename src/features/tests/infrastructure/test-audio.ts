"use client";

let correctAnswerAudioContext: AudioContext | null = null;

interface Note {
  frequency: number;
  offset: number;
}

const correctNotes: Note[] = [
  { frequency: 784, offset: 0 },
  { frequency: 1046.5, offset: 0.12 },
];
// A short falling "bonk", softer than the success chime.
const wrongNotes: Note[] = [
  { frequency: 311, offset: 0 },
  { frequency: 207.7, offset: 0.14 },
];

function scheduleNotes(
  context: AudioContext,
  notes: Note[],
  type: OscillatorType,
): Promise<void> {
  return new Promise((resolve) => {
    let remainingNotes = notes.length;

    for (const note of notes) {
      const oscillator = context.createOscillator();
      const volume = context.createGain();
      const startAt = context.currentTime + note.offset;
      const endAt = startAt + 0.2;

      oscillator.type = type;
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

function playNotes(notes: Note[], type: OscillatorType): Promise<void> {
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
      () => scheduleNotes(context, notes, type),
      (error: unknown) => {
        console.error("Could not resume the correct-answer sound.", error);
      },
    );
  }

  return scheduleNotes(context, notes, type);
}

export function playCorrectAnswerSound(): Promise<void> {
  return playNotes(correctNotes, "sine");
}

export function playWrongAnswerSound(): Promise<void> {
  return playNotes(wrongNotes, "triangle");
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

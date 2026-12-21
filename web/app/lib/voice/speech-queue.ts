type SpeechEngine<T> = { cancel(): void; speak(utterance: T): void };

/** Cancel pending playback as well as active speech before starting a new utterance. */
export function createSpeechQueue<T>(engine: SpeechEngine<T>, delay = 150) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let generation = 0;
  return {
    speak(utterance: T) {
      generation++;
      if (timer !== null) clearTimeout(timer);
      engine.cancel();
      const current = generation;
      timer = setTimeout(() => {
        timer = null;
        if (current === generation) engine.speak(utterance);
      }, delay);
    },
    stop() {
      generation++;
      if (timer !== null) { clearTimeout(timer); timer = null; }
      engine.cancel();
    },
  };
}

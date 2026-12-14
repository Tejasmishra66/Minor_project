import { describe, expect, it, vi } from "vitest";
import { getSpeechRecognitionConstructor, speakText, stopSpeech } from "../src/browserSpeech.js";

describe("browser speech helpers", () => {
  it("supports standard and WebKit speech recognition constructors", () => {
    const standard = class StandardRecognition {};
    const webkit = class WebkitRecognition {};
    expect(getSpeechRecognitionConstructor({ SpeechRecognition: standard, webkitSpeechRecognition: webkit })).toBe(standard);
    expect(getSpeechRecognitionConstructor({ webkitSpeechRecognition: webkit })).toBe(webkit);
    expect(getSpeechRecognitionConstructor({})).toBeNull();
  });

  it("cancels current and queued utterances, ignores stale callbacks, and permits replay", () => {
    const utterances = [];
    const queue = [];
    const cancel = vi.fn(() => {
      const cancelled = queue.splice(0);
      cancelled.forEach((utterance) => utterance.onerror?.({ error: "canceled" }));
    });
    class Utterance { constructor(text) { this.text = text; } }
    const scope = { speechSynthesis: { speak: (utterance) => { utterances.push(utterance); queue.push(utterance); }, cancel }, SpeechSynthesisUtterance: Utterance };
    const playbackStates = [];
    expect(speakText("Tell me about your project", scope, (state) => playbackStates.push(state))).toBe(true);
    expect(utterances[0].text).toBe("Tell me about your project");
    utterances[0].onstart();
    expect(playbackStates).toEqual(["starting", "speaking"]);

    // Include another queued utterance to verify cancel clears the browser's whole queue.
    const queuedUtterance = new Utterance("Queued question");
    scope.speechSynthesis.speak(queuedUtterance);
    expect(queue).toHaveLength(2);
    expect(stopSpeech(scope)).toBe(true);
    expect(cancel).toHaveBeenCalledTimes(2); // one before speak, one on stop
    expect(queue).toHaveLength(0);
    expect(playbackStates.at(-1)).toBe("idle");

    // Native engines may dispatch cancellation callbacks after cancel() returns.
    const statesAfterStop = [...playbackStates];
    utterances[0].onend();
    utterances[0].onerror({ error: "canceled" });
    expect(playbackStates).toEqual(statesAfterStop);
    expect(utterances).toHaveLength(2); // original plus the deliberate queued fixture; no automatic replay

    const replayStates = [];
    expect(speakText("Tell me about your project", scope, (state) => replayStates.push(state))).toBe(true);
    expect(utterances).toHaveLength(3);
    // A late callback from the stopped utterance must not alter the replay's state.
    const statesBeforeLateCallback = [...replayStates];
    utterances[0].onend();
    expect(replayStates).toEqual(statesBeforeLateCallback);
    utterances[2].onstart();
    expect(replayStates.at(-1)).toBe("speaking");
    stopSpeech(scope);
    expect(queue).toHaveLength(0);
    expect(replayStates.at(-1)).toBe("idle");
    expect(speakText("", scope)).toBe(false);
    expect(speakText("hello", {})).toBe(false);
  });
});

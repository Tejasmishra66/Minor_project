/** Browser-native speech helpers with vendor-prefixed recognition support. */
let playbackSequence = 0;
let activePlayback = null;

export function getSpeechRecognitionConstructor(scope = globalThis) {
  return scope.SpeechRecognition || scope.webkitSpeechRecognition || null;
}

function resolveSynthesis(scope) {
  return scope?.speechSynthesis || scope?.window?.speechSynthesis || globalThis.window?.speechSynthesis || globalThis.speechSynthesis;
}

function resolveUtterance(scope) {
  return scope?.SpeechSynthesisUtterance || scope?.window?.SpeechSynthesisUtterance || globalThis.window?.SpeechSynthesisUtterance || globalThis.SpeechSynthesisUtterance;
}

export function speakText(text, scope = globalThis, onPlaybackState = () => {}) {
  const synthesis = resolveSynthesis(scope);
  const Utterance = resolveUtterance(scope);
  if (!synthesis || !Utterance || !String(text || "").trim()) return false;

  stopSpeech(scope);
  const playbackId = ++playbackSequence;
  const utterance = new Utterance(String(text));
  const updateIfCurrent = (state) => {
    if (activePlayback?.id === playbackId) onPlaybackState(state);
  };
  utterance.onstart = () => updateIfCurrent("speaking");
  utterance.onend = () => {
    updateIfCurrent("idle");
    if (activePlayback?.id === playbackId) activePlayback = null;
  };
  utterance.onerror = () => {
    updateIfCurrent("idle");
    if (activePlayback?.id === playbackId) activePlayback = null;
  };
  activePlayback = { id: playbackId, synthesis, onPlaybackState };
  onPlaybackState("starting");
  synthesis.speak(utterance);
  return true;
}

export function stopSpeech(scope = globalThis) {
  const synthesis = resolveSynthesis(scope);
  if (!synthesis) return false;

  const stoppedPlayback = activePlayback?.synthesis === synthesis ? activePlayback : null;
  // Invalidate before cancel(): browsers may dispatch onerror/onend as part of cancellation.
  if (stoppedPlayback) activePlayback = null;
  synthesis.cancel?.();
  stoppedPlayback?.onPlaybackState("idle");
  return true;
}

// Recursos do tablet. Todos são opcionais: se o aparelho não tiver, a tela funciona do mesmo jeito.

export function speak(text) {
  try {
    const synth = window.speechSynthesis;
    if (!synth) return;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'pt-BR';
    u.rate = 0.9;
    const voice = synth.getVoices().find((v) => /^pt[-_]BR/i.test(v.lang));
    if (voice) u.voice = voice;
    synth.speak(u);
  } catch {
    // sem voz neste aparelho
  }
}

// Mantém a tela acesa. O Android solta o bloqueio quando o app sai da frente; pede de novo ao voltar.
export function keepAwake() {
  let lock = null;
  let stopped = false;
  const ask = async () => {
    if (stopped || document.visibilityState !== 'visible') return;
    try {
      lock = await navigator.wakeLock?.request('screen');
      if (stopped) lock?.release();
    } catch {
      // bateria fraca ou sem suporte
    }
  };
  ask();
  document.addEventListener('visibilitychange', ask);
  return () => {
    stopped = true;
    document.removeEventListener('visibilitychange', ask);
    lock?.release().catch(() => {});
  };
}

// Tela cheia e livre para ficar deitada ou em pé (o app no celular é só em pé).
export async function goFullscreen() {
  try {
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' });
    await window.screen.orientation?.lock?.('any');
  } catch {
    // o navegador não deixou; segue na tela normal
  }
}

export function leaveFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
}

// PWA install prompt + service worker registration (offline caching is handled by the generated service worker).
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const listeners = new Set<() => void>();
export const installPrompt: { event: BeforeInstallPromptEvent | null; prompt: () => Promise<void> } = {
  event: null,
  async prompt() {
    const e = installPrompt.event;
    if (!e) return;
    await e.prompt();
    await e.userChoice;
    installPrompt.event = null;
    listeners.forEach((f) => f());
  }
};

export function onInstallChange(f: () => void): () => void {
  listeners.add(f);
  return () => listeners.delete(f);
}

export function initPwa(onNeedRefresh: (reload: () => void) => void): void {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    installPrompt.event = e as BeforeInstallPromptEvent;
    listeners.forEach((f) => f());
  });
  // Native shells (Android/Windows) bundle every file locally, so no service worker there.
  if (import.meta.env.PROD && import.meta.env.VITE_TARGET !== 'native' && 'serviceWorker' in navigator) {
    import('virtual:pwa-register').then(({ registerSW }) => {
      const update = registerSW({
        immediate: true,
        onNeedRefresh() {
          onNeedRefresh(() => update(true));
        }
      });
    }).catch(() => undefined);
  }
}

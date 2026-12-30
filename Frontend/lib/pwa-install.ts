export type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

declare global {
  interface Window {
    __bextudioInstall?: {
      prompt: InstallPromptEvent | null;
      installed: boolean;
      pending: boolean;
    };
  }
}

// Capture the one-shot browser event before React hydrates. All install
// controls (including controls mounted after navigation) share this state.
export const installBootstrap = `(() => {
  if (window.__bextudioInstall) return;
  const state = window.__bextudioInstall = { prompt: null, installed: false, pending: false };
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    state.prompt = event;
    window.dispatchEvent(new Event('bextudio:install-change'));
  });
  window.addEventListener('appinstalled', () => {
    state.prompt = null;
    state.installed = true;
    state.pending = false;
    window.dispatchEvent(new Event('bextudio:install-change'));
  });
})();`;

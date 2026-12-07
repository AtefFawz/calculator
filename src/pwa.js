/** Progressive Web App glue: service worker, install prompt (Android/desktop), iOS hint and update banner. */

const IOS_HINT_KEY = "calculator:ios-hint-dismissed";

const isStandalone = () => window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const isIos = () =>
  /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

function safeGet(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* ignore */
  }
}

/**
 * @param {{ installButton: HTMLButtonElement, iosHint: HTMLDialogElement, updateBanner: HTMLElement, updateButton: HTMLButtonElement }} ui
 */
export function initPwa({ installButton, iosHint, updateBanner, updateButton }) {
  /** @type {any} */
  let installPrompt = null;

  const refreshInstallButton = () => {
    installButton.hidden = isStandalone() || !(installPrompt || isIos());
  };

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault(); // keep the event so the install button can trigger it
    installPrompt = event;
    refreshInstallButton();
  });

  window.addEventListener("appinstalled", () => {
    installPrompt = null;
    refreshInstallButton();
  });

  installButton.addEventListener("click", async () => {
    if (installPrompt) {
      installPrompt.prompt();
      await installPrompt.userChoice.catch(() => undefined);
      installPrompt = null;
      refreshInstallButton();
    } else if (isIos()) {
      iosHint.showModal();
    }
  });

  iosHint.addEventListener("close", () => safeSet(IOS_HINT_KEY, "1"));
  refreshInstallButton();
  // iOS has no install event: offer the instructions once, the first time the app is opened in the browser.
  if (isIos() && !isStandalone() && safeGet(IOS_HINT_KEY) === null) {
    setTimeout(() => iosHint.showModal(), 1500);
  }

  registerServiceWorker({ updateBanner, updateButton });
}

function registerServiceWorker({ updateBanner, updateButton }) {
  if (!("serviceWorker" in navigator)) return;

  const reloadOnTakeover = () => {
    let reloaded = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (reloaded) return;
      reloaded = true;
      window.location.reload();
    });
  };

  const offerUpdate = (worker) => {
    updateBanner.hidden = false;
    updateButton.onclick = () => worker.postMessage({ type: "SKIP_WAITING" });
  };

  window.addEventListener("load", async () => {
    try {
      const registration = await navigator.serviceWorker.register("sw.js", { scope: "./" });
      reloadOnTakeover();
      if (registration.waiting && navigator.serviceWorker.controller) offerUpdate(registration.waiting);
      registration.addEventListener("updatefound", () => {
        const worker = registration.installing;
        worker?.addEventListener("statechange", () => {
          if (worker.state === "installed" && navigator.serviceWorker.controller) offerUpdate(worker);
        });
      });
    } catch {
      /* unsupported context (file://, http): the app still works online */
    }
  });
}

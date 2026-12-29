/**
 * Registers the ExpensePro PWA Service Worker strictly in production builds
 * (prevents stale bundle conflicts during localhost CRA hot-reload development).
 */
export const registerServiceWorker = () => {
  if (typeof window === "undefined") return;
  if (!("serviceWorker" in navigator)) return;
  if (process.env.NODE_ENV !== "production") return;

  window.addEventListener("load", () => {
    const swUrl = `${process.env.PUBLIC_URL || ""}/sw.js`;

    navigator.serviceWorker
      .register(swUrl)
      .then((registration) => {
        // When a newer service worker finishes installing, activate it smoothly
        registration.addEventListener("updatefound", () => {
          const installingWorker = registration.installing;
          if (!installingWorker) return;

          installingWorker.addEventListener("statechange", () => {
            if (
              installingWorker.state === "installed" &&
              navigator.serviceWorker.controller
            ) {
              installingWorker.postMessage({ type: "SKIP_WAITING" });
            }
          });
        });
      })
      .catch(() => {
        // Silent fail — app continues working normally without offline shell
      });
  });
};

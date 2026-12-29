// The editor as an installed app: the service worker (sw.js), notifications
// while the window is not looked at, and installing it.

const isSupported = (): boolean => "serviceWorker" in navigator && isSecureContext;

export function registerApp(): void {
  if (isSupported()) void navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" }).catch(() => {});
}

export const canNotify = (): boolean => isSupported() && "Notification" in window;

/** Asks for the permission; the browser only shows the question after a click. */
export async function askToNotify(): Promise<boolean> {
  return canNotify() && (await Notification.requestPermission()) === "granted";
}

export const isLookedAt = (): boolean => !document.hidden && document.hasFocus();

/** Tells something outside of the page, when nobody looks at it. */
export async function notify(title: string, body: string, tag: string): Promise<void> {
  if (isLookedAt() || !canNotify() || Notification.permission !== "granted") return;
  const registration = await navigator.serviceWorker.ready;
  await registration.showNotification(title, { body, tag, icon: "./icons/icon-192.png" });
}

interface InstallPrompt extends Event {
  prompt(): Promise<unknown>;
}

let installPrompt: InstallPrompt | null = null;

/** Keeps the browser's offer to install, for a button of our own. */
export function watchInstall(changed: () => void): void {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    installPrompt = event as InstallPrompt;
    changed();
  });
  window.addEventListener("appinstalled", () => {
    installPrompt = null;
    changed();
  });
}

export const installer = (): (() => void) | null => {
  const prompt = installPrompt;
  return prompt && (() => void prompt.prompt());
};

interface LaunchQueue {
  setConsumer(consumer: (launch: { files?: ReadonlyArray<{ getFile(): Promise<File> }> }) => void): void;
}

/** Opens .slate files the system hands to the installed app. */
export function openLaunchedFiles(open: (file: File) => void): void {
  const { launchQueue } = window as { launchQueue?: LaunchQueue };
  launchQueue?.setConsumer(({ files }) => void files?.[0]?.getFile().then(open));
}

// The way to a local app through the editor's own server, so that the editor can reach into its pages.

const proxyUrlFor = (href: string): string => new URL(`api/live/proxy?url=${encodeURIComponent(href)}`, document.baseURI).href;

function toDataUrl(blob: Blob): Promise<string | null> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(blob);
  });
}

export interface LiveProxy {
  /** Where the view finds a page of the app; null when the page is not of the app. */
  urlFor(href: string): string | null;
  /** The app's own address of the page a window shows; null when the editor cannot tell. */
  originalUrl(win: Window | null): string | null;
  /** Reads a picture of the app as a data URL. Others the editor may not read. */
  readPicture(address: string): Promise<string | null>;
}

export function createLiveProxy(origin: string): LiveProxy {
  const isOfApp = (address: string): boolean => {
    try {
      return new URL(address).origin === origin;
    } catch {
      return false;
    }
  };
  return {
    urlFor: (href) => (isOfApp(href) ? proxyUrlFor(href) : null),
    originalUrl(win) {
      try {
        const { pathname, search, hash } = win!.location;
        return `${origin}${pathname}${search}${hash}`;
      } catch {
        return null;
      }
    },
    async readPicture(address) {
      if (!isOfApp(address)) return null;
      const response = await fetch(proxyUrlFor(address));
      return response.ok ? toDataUrl(await response.blob()) : null;
    },
  };
}

// Reads files next to the page or in the downloads folder. A page from disk may
// not read other files, but it may show them: they open in a hidden frame that
// has no storage and no way to the editor, and can only hand over a message.

const MOST_TIME = 20_000;

/** A style sheet reports whether there is a file; `not all` keeps it from styling anything. */
const isThere = (address: string): Promise<boolean> =>
  new Promise((done) => {
    const link = document.createElement("link");
    const finish = (isFound: boolean): void => {
      link.remove();
      done(isFound);
    };
    Object.assign(link, { rel: "stylesheet", media: "not all", href: address });
    link.addEventListener("load", () => finish(true));
    link.addEventListener("error", () => finish(false));
    document.head.append(link);
  });

/** What the file hands over; undefined when it is not whole yet or hands over nothing. */
function openApart(address: string): Promise<unknown> {
  const frame = document.createElement("iframe");
  frame.setAttribute("sandbox", "allow-scripts");
  frame.hidden = true;
  frame.src = address;
  return new Promise((done) => {
    let content: unknown;
    const finish = (): void => {
      window.clearTimeout(timer);
      window.removeEventListener("message", hear);
      frame.remove();
      done(content);
    };
    const hear = ({ source, data }: MessageEvent): void => {
      if (source === frame.contentWindow) content = data;
    };
    const timer = window.setTimeout(finish, MOST_TIME);
    window.addEventListener("message", hear);
    // The message is on its way when the frame has loaded.
    frame.addEventListener("load", () => window.setTimeout(finish));
    document.body.append(frame);
  });
}

export async function readApart(addresses: string[]): Promise<unknown[]> {
  const found = await Promise.all(addresses.map(isThere));
  return Promise.all(addresses.filter((_, index) => found[index]).map(openApart));
}

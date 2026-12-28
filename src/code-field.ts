// A text field for code: the browser's own textarea on top, for typing,
// selecting and undo, with transparent letters, and the colored text behind it.
// Only the lines on screen are drawn, so a design of any size stays quick.

import { START, tokensToHtml, tokenizeLine, type Language, type LineState } from "./highlight.ts";

export interface CodeField {
  readonly element: HTMLTextAreaElement;
  value: string;
}

/** Lines drawn above and below the visible ones, for scrolling. */
const SPARE_LINES = 12;

export function createCodeField(element: HTMLTextAreaElement, language: Language): CodeField {
  const holder = document.createElement("div");
  holder.className = "code-field";
  const paint = document.createElement("pre");
  paint.setAttribute("aria-hidden", "true");
  element.replaceWith(holder);
  holder.append(paint, element);
  element.wrap = "off";
  element.spellcheck = false;

  let lines: string[] = [""];
  /** What each line starts inside of, as far as it is known. */
  let states: LineState[] = [START];
  let drawn = "";
  let request = 0;

  const draw = (): void => {
    request = 0;
    const height = parseFloat(getComputedStyle(element).lineHeight) || 18;
    const first = Math.max(0, Math.floor(element.scrollTop / height) - SPARE_LINES);
    const last = Math.min(lines.length, Math.ceil((element.scrollTop + element.clientHeight) / height) + SPARE_LINES);
    while (states.length <= first) states.push(tokenizeLine(language, lines[states.length - 1], states[states.length - 1]).state);
    const html: string[] = [];
    for (let index = first; index < last; index += 1) {
      const { tokens, state } = tokenizeLine(language, lines[index], states[index]);
      states[index + 1] = state;
      html.push(tokensToHtml(tokens));
    }
    // The empty line keeps the block as high as its lines when the last one is empty.
    const next = `${html.join("\n")}\n`;
    if (next !== drawn) paint.innerHTML = drawn = next;
    paint.style.transform = `translate(${-element.scrollLeft}px, ${first * height - element.scrollTop}px)`;
  };

  const schedule = (): void => {
    request ||= requestAnimationFrame(draw);
  };

  const read = (): void => {
    const next = element.value.split("\n");
    let same = 0;
    while (same < next.length && same < lines.length && next[same] === lines[same]) same += 1;
    lines = next;
    states = states.slice(0, same + 1);
    schedule();
  };

  element.addEventListener("input", read);
  // Drawn at once: a frame later the colors would trail behind the caret.
  element.addEventListener("scroll", draw, { passive: true });
  if (typeof ResizeObserver !== "undefined") new ResizeObserver(schedule).observe(element);
  read();

  return {
    element,
    get value() {
      return element.value;
    },
    set value(text) {
      element.value = text;
      read();
    },
  };
}

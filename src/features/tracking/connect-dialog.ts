// Leads through connecting Jira and Confluence: which site, who signs in, and
// what the project is about. Every step is checked before the next one opens.

import { checkSite, connectAtlassian, type Connection } from "../../api/atlassian.ts";
import { ApiError } from "../../api/http.ts";
import { m } from "../../paraglide/messages.js";
import { errorMessage } from "../../shared/text.ts";
import { say } from "../../ui/alert.ts";
import { button, el } from "../../ui/dom.ts";
import { glyph } from "../../ui/glyphs.ts";
import { removeAfterExit } from "../../ui/leave.ts";
import { sourcePicker } from "./source-picker.ts";

const TOKEN_PAGE = "https://id.atlassian.com/manage-profile/security/api-tokens";

export interface ConnectOptions {
  /** What is known from an earlier sign-in. */
  known: Connection | null;
  /** The project whose sources are chosen in the last step; null for a design outside of projects. */
  project: string | null;
  sources(): readonly string[];
  nameOf(source: string): string;
  setSources(sources: string[]): Promise<void>;
  connected(connection: Connection): void;
}

type Step = "site" | "account" | "sources";
const STEPS: readonly Step[] = ["site", "account", "sources"];

interface Field {
  box: HTMLElement;
  input: HTMLInputElement;
}

function field(label: string, hint: string, settings: Partial<HTMLInputElement>): Field {
  const box = el("label", "connect-field");
  const input = el("input", "input");
  Object.assign(input, { required: true, spellcheck: false, ...settings });
  box.append(el("span", "connect-label", label), input);
  if (hint) box.append(el("small", "", hint));
  return { box, input };
}

export function openConnectDialog(options: ConnectOptions): void {
  const { known, project } = options;
  const dialog = el("dialog", "ask connect");
  dialog.setAttribute("aria-labelledby", "connect-title");
  const title = el("h2", "", m.connect_title());
  title.id = "connect-title";
  const names: Record<Step, string> = { site: m.connect_step_site(), account: m.connect_step_account(), sources: m.connect_step_sources() };
  const progress = el("ol", "connect-steps");
  const form = el("form");
  const body = el("div", "connect-body");
  const status = el("p", "connect-status");
  status.setAttribute("role", "status");
  const back = button("btn btn-ghost btn-sm", m.back(), () => show(step === "sources" ? "account" : "site"));
  const cancel = button("btn btn-outline btn-sm", m.dialog_cancel(), () => dialog.close());
  const next = el("button", "btn btn-primary btn-sm");
  next.type = "submit";
  const foot = el("footer");
  foot.append(back, cancel, next);
  form.append(body, status, foot);

  let step: Step = "site";
  let connection: Connection | null = known?.connected ? known : null;

  const site = field(m.connect_site(), m.connect_site_hint(), { placeholder: m.connect_site_placeholder(), value: known?.site ?? "", autocomplete: "off" });
  const email = field(m.connect_email(), "", { type: "email", value: known?.email ?? "", autocomplete: "email" });
  const token = field(m.connect_token(), "", { type: "password", autocomplete: "off" });

  const drawSite = (): HTMLElement[] => [el("p", "", m.connect_intro()), site.box];

  const drawAccount = (): HTMLElement[] => {
    const how = el("ol", "connect-how");
    const open = el("a", "btn btn-outline btn-sm", m.connect_token_open());
    Object.assign(open, { href: TOKEN_PAGE, target: "_blank", rel: "noreferrer" });
    open.prepend(glyph("open"));
    const first = el("li", "", m.connect_how_open());
    first.append(open);
    how.append(first, el("li", "", m.connect_how_create()), el("li", "", m.connect_how_paste()));
    return [email.box, how, token.box, el("p", "connect-safe", m.connect_safe())];
  };

  const drawSources = (): HTMLElement[] => {
    const who = el("div", "connect-who");
    const words = el("div");
    words.append(el("strong", "", m.connect_done({ name: connection?.name || connection?.email || "" })), el("small", "", connection?.site ?? ""));
    who.append(glyph("success"), words);
    for (const [name, isOpen] of [
      ["Jira", connection?.jira],
      ["Confluence", connection?.confluence],
    ] as const) {
      const state = el("span", `connect-product${isOpen ? " on" : ""}`, name);
      state.title = isOpen ? m.connect_product_on({ name }) : m.connect_product_off({ name });
      if (!isOpen) state.append(el("small", "", m.connect_product_none()));
      who.append(state);
    }
    if (!project) return [who, el("p", "", m.connect_no_project())];
    const chosen = el("ul", "connect-chosen");
    const drawChosen = (): void => {
      chosen.replaceChildren(
        ...options.sources().map((source) => {
          const row = el("li");
          const name = options.nameOf(source);
          row.append(glyph("check"), el("span", "", name === source ? source : `${name} (${source})`));
          return row;
        }),
      );
    };
    const picker = sourcePicker(async (source) => {
      if (!options.sources().includes(source)) await options.setSources([...options.sources(), source]);
      drawChosen();
    }, options.sources);
    drawChosen();
    return [who, el("p", "", m.connect_sources_intro({ project })), picker, chosen];
  };

  const show = (wanted: Step): void => {
    step = wanted;
    say(status, "");
    const place = STEPS.indexOf(step);
    progress.replaceChildren(
      ...STEPS.map((id, index) => {
        const item = el("li", index < place ? "done" : "");
        if (index === place) item.setAttribute("aria-current", "step");
        const mark = el("span", "connect-number");
        mark.append(index < place ? glyph("check") : String(index + 1));
        item.append(mark, names[id]);
        return item;
      }),
    );
    body.replaceChildren(...{ site: drawSite, account: drawAccount, sources: drawSources }[step]());
    back.classList.toggle("hidden", step === "site");
    cancel.classList.toggle("hidden", step === "sources");
    next.textContent = { site: m.connect_next(), account: m.connect_sign_in(), sources: m.connect_finish() }[step];
    const first = step === "site" ? site.input : step === "account" ? (email.input.value ? token.input : email.input) : body.querySelector("input");
    first?.focus();
  };

  const failed = (cause: unknown): void => {
    const trouble = cause instanceof ApiError ? cause.trouble : undefined;
    if (trouble === "site" && step !== "site") show("site");
    say(status, trouble === "signIn" ? m.connect_refused() : trouble === "site" ? m.connect_no_site() : errorMessage(cause), "error");
    const input = step === "site" ? site.input : token.input;
    input.setAttribute("aria-invalid", "true");
    input.focus();
    input.select();
  };
  for (const { input } of [site, email, token]) {
    input.addEventListener("input", () => {
      input.removeAttribute("aria-invalid");
      say(status, "");
    });
  }

  const proceed = async (): Promise<void> => {
    if (step === "sources") return dialog.close();
    next.disabled = true;
    say(status, step === "site" ? m.connect_checking_site() : m.connect_checking_account(), "busy");
    try {
      if (step === "site") {
        site.input.value = await checkSite(site.input.value);
        show("account");
      } else {
        connection = await connectAtlassian({ site: site.input.value, email: email.input.value, token: token.input.value });
        token.input.value = "";
        options.connected(connection);
        show("sources");
      }
    } catch (cause) {
      failed(cause);
    } finally {
      next.disabled = false;
    }
  };
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!next.disabled) void proceed();
  });

  dialog.append(title, progress, form);
  dialog.addEventListener("keydown", (event) => event.stopPropagation());
  dialog.addEventListener("close", () => removeAfterExit(dialog));
  document.body.append(dialog);
  dialog.showModal();
  show(known?.connected ? "sources" : known?.site ? "account" : "site");
}

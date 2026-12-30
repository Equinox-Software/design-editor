// Leads through connecting Jira and Confluence: which site, who signs in, and
// what the project is about. Every step is checked before the next one opens.

import { checkSite, connectAtlassian, type Connection } from "../../api/atlassian.ts";
import { ApiError } from "../../api/http.ts";
import { m } from "../../paraglide/messages.js";
import { errorMessage } from "../../shared/text.ts";
import { say } from "../../ui/alert.ts";
import { button, el } from "../../ui/dom.ts";
import { glyph } from "../../ui/glyphs.ts";
import { createDialog } from "../../ui/dialog.ts";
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
  const box = el("label", "flex flex-col gap-1.25 [&_.input]:w-full [&_.input[aria-invalid]]:border-error [&_small]:text-muted [&_small]:text-sm");
  const input = el("input", "input");
  Object.assign(input, { required: true, spellcheck: false, ...settings });
  box.append(el("span", "text-sm font-semibold", label), input);
  if (hint) box.append(el("small", "", hint));
  return { box, input };
}

export function openConnectDialog(options: ConnectOptions): void {
  const { known, project } = options;
  const dialog = createDialog({
    title: m.connect_title(),
    size: "medium",
    className: "connect [&_.dialog-foot_.btn-ghost]:mr-auto",
    onSubmit: () => {
      if (!next.disabled) void proceed();
    },
  });
  const names: Record<Step, string> = { site: m.connect_step_site(), account: m.connect_step_account(), sources: m.connect_step_sources() };
  const progress = el(
    "ol",
    "flex gap-1.5 mt-0.5 mb-4 mx-0 p-0 list-none [&_li]:flex [&_li]:flex-1 [&_li]:items-center [&_li]:gap-1.75 [&_li]:pt-2.25 [&_li]:border-t-2 [&_li]:border-t-base-300 [&_li]:text-muted [&_li]:text-sm [&_li.done]:border-primary [&_li.done]:text-base-content [&_li[aria-current]]:border-primary [&_li[aria-current]]:text-base-content [&_li[aria-current]]:font-semibold max-sm:[&_li:not([aria-current])]:flex-none max-sm:[&_li:not([aria-current])]:text-[0]",
  );
  const body = el(
    "div",
    "flex flex-col gap-3 min-h-37.5 [&_p]:m-0 motion-safe:[&>*]:[transition:opacity_0.16s_ease-out,translate_0.18s_var(--ease-out)] motion-safe:starting:[&>*]:opacity-0 motion-safe:starting:[&>*]:[translate:0_4px]",
  );
  const status = el("p", "connect-status [.connect_&]:my-3 [.connect_&]:mx-0 empty:hidden");
  status.setAttribute("role", "status");
  const back = button("btn btn-ghost btn-sm", m.back(), () => show(step === "sources" ? "account" : "site"));
  const next = el("button", "btn btn-primary btn-sm");
  next.type = "submit";
  dialog.body.append(progress, body, status);
  dialog.foot.append(back, next);

  let step: Step = "site";
  let connection: Connection | null = known?.connected ? known : null;

  const site = field(m.connect_site(), m.connect_site_hint(), { placeholder: m.connect_site_placeholder(), value: known?.site ?? "", autocomplete: "off" });
  const email = field(m.connect_email(), "", { type: "email", value: known?.email ?? "", autocomplete: "email" });
  const token = field(m.connect_token(), "", { type: "password", autocomplete: "off" });

  const drawSite = (): HTMLElement[] => [el("p", "", m.connect_intro()), site.box];

  const drawAccount = (): HTMLElement[] => {
    const how = el("ol", "grid gap-1.75 m-0 py-3 pr-3 pl-7.5 rounded-lg bg-base-200 text-base [&_.btn]:ml-2.5");
    const open = el("a", "btn btn-outline btn-sm", m.connect_token_open());
    Object.assign(open, { href: TOKEN_PAGE, target: "_blank", rel: "noreferrer" });
    open.prepend(glyph("open"));
    const first = el("li", "", m.connect_how_open());
    first.append(open);
    how.append(first, el("li", "", m.connect_how_create()), el("li", "", m.connect_how_paste()));
    return [email.box, how, token.box, el("p", "connect-safe [.connect_&]:text-muted [.connect_&]:text-sm", m.connect_safe())];
  };

  const drawSources = (): HTMLElement[] => {
    const who = el(
      "div",
      "flex flex-wrap items-center gap-2 py-2.5 px-3 border border-base-300 rounded-lg text-base [&>svg]:text-success [&>div]:grid [&>div]:flex-[1_1_160px] [&>div]:min-w-0 [&_div_small]:wrap-anywhere [&_div_small]:text-muted",
    );
    const words = el("div");
    words.append(el("strong", "", m.connect_done({ name: connection?.name || connection?.email || "" })), el("small", "", connection?.site ?? ""));
    who.append(glyph("success"), words);
    for (const [name, isOpen] of [
      ["Jira", connection?.jira],
      ["Confluence", connection?.confluence],
    ] as const) {
      const state = el(
        "span",
        `inline-flex gap-1.25 py-0.5 px-2.25 border border-base-300 rounded-xl text-muted text-sm [&.on]:border-transparent [&.on]:bg-primary-soft [&.on]:text-primary connect-product${isOpen ? " on" : ""}`,
        name,
      );
      state.title = isOpen ? m.connect_product_on({ name }) : m.connect_product_off({ name });
      if (!isOpen) state.append(el("small", "", m.connect_product_none()));
      who.append(state);
    }
    if (!project) return [who, el("p", "", m.connect_no_project())];
    const chosen = el(
      "ul",
      "connect-chosen grid gap-1.25 m-0 p-0 list-none text-base [&_li]:flex [&_li]:items-center [&_li]:gap-1.75 [&_svg]:flex-none [&_svg]:text-success",
    );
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
        const mark = el("span", "grid flex-none size-4.5 place-items-center rounded-full bg-primary-soft text-primary text-xs font-semibold [&_svg]:size-2.75");
        mark.append(index < place ? glyph("check") : String(index + 1));
        item.append(mark, names[id]);
        return item;
      }),
    );
    body.replaceChildren(...{ site: drawSite, account: drawAccount, sources: drawSources }[step]());
    back.classList.toggle("hidden", step === "site");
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

  dialog.open();
  show(known?.connected ? "sources" : known?.site ? "account" : "site");
}

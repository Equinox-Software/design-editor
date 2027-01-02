// Components as daisyUI has them.

import type { IconRef } from "../../core/design/model.ts";
import { classes, type DaisyClasses, imagePath } from "./daisyui-classes.ts";
import { iconElement } from "./daisyui-icon.ts";
import type { Layer } from "./layer.ts";
import { type Content, type Element, element, textContent } from "./markup.ts";
import { hrefOf, type Library, type Target, type WidgetView } from "./screen-writer.ts";
import type { ColorFamily } from "./theme-colors.ts";
import type { Item, Widget, WidgetKind, WidgetOf } from "./widget.ts";

type Writers = { [Kind in WidgetKind]: (widget: WidgetOf<Kind>, view: WidgetView) => Element };

/** Whole class names, so that Tailwind CSS finds them in this table as well. */
const BUTTONS: Record<ColorFamily, string> = {
  primary: "btn-primary",
  secondary: "btn-secondary",
  accent: "btn-accent",
  neutral: "btn-neutral",
  info: "btn-info",
  success: "btn-success",
  warning: "btn-warning",
  error: "btn-error",
};
const BADGES: Record<ColorFamily, string> = {
  primary: "badge-primary",
  secondary: "badge-secondary",
  accent: "badge-accent",
  neutral: "badge-neutral",
  info: "badge-info",
  success: "badge-success",
  warning: "badge-warning",
  error: "badge-error",
};
const LOOKS = { filled: "", outlined: "btn-outline", plain: "btn-ghost" } as const;
const ALERTS = { error: "alert-error", warning: "alert-warning", success: "alert-success", info: "alert-info" } as const;
const CHOICES = { checkbox: "checkbox checkbox-primary", radio: "radio radio-primary", switch: "toggle toggle-primary" } as const;

const sized = (h: number, small: string, large: string): string => (h < 34 ? small : h >= 46 ? large : "");
const hrefIn = (target: Target | undefined): string | undefined => (target && "href" in target ? target.href : undefined);
const textWith = (text: string, icon: IconRef | undefined, size = 20): Content[] => (icon ? [iconElement(icon, size), element("span", {}, [text])] : [text]);

export function daisyWidgets(styles: DaisyClasses): Library["widget"] {
  const placed = ({ layer, place }: WidgetView): string[] => styles.place({ ...place, height: undefined }, layer.node);
  const isWide = ({ place }: WidgetView): boolean => place.width === "fill";
  const nameOf = ({ layer }: WidgetView): string => layer.node.name;

  function buttonClasses(widget: { look: "filled" | "outlined" | "plain"; family: ColorFamily | null; ink: string }, view: WidgetView): string {
    const { node, h } = view.layer;
    const own = !widget.family && [
      ...(widget.look === "filled" ? [styles.color("bg", node.fill)] : []),
      styles.color("text", widget.ink),
      node.border ? styles.color("border", node.border.color) : widget.look === "filled" ? "border-transparent" : "",
    ];
    return classes("btn", widget.family && BUTTONS[widget.family], LOOKS[widget.look], sized(h, "btn-sm", "btn-lg"), own);
  }
  const button = (view: WidgetView, name: string, attributes: Element["attributes"], children: Content[]): Element => {
    const href = hrefIn(view.target);
    return href ? element("a", { href, class: name, ...attributes }, children) : element("button", { type: "button", class: name, ...attributes }, children);
  };

  function field(widget: WidgetOf<"field">, view: WidgetView): Element {
    const { type, label, placeholder, value, help, mark } = widget;
    const alone = !label && !help;
    const place = classes(isWide(view) && "w-full", placed(view));
    const size = alone ? place : "w-full";
    const height = sized(view.layer.node.h, "-sm", "-lg");
    const common = { ...(placeholder ? { placeholder } : {}), "aria-label": label ?? nameOf(view) };
    const input = (name: string | undefined): Element =>
      element("input", { type: type === "autocomplete" ? "text" : type, ...common, ...(value ? { value } : {}), class: name });
    const build = (): Element => {
      if (type === "textarea") return element("textarea", { ...common, class: classes("textarea", size) }, value ? [value] : []);
      if (type === "select")
        return element(
          "select",
          { "aria-label": common["aria-label"], class: classes("select", height && (height === "-sm" ? "select-sm" : "select-lg"), size) },
          [element("option", {}, [value ?? placeholder ?? "Choose"])],
        );
      if (type === "file") return input(classes("file-input", height && (height === "-sm" ? "file-input-sm" : "file-input-lg"), size));
      const name = classes("input", height && (height === "-sm" ? "input-sm" : "input-lg"), size);
      if (!widget.icon && !widget.endIcon && !mark) return input(name);
      const before = widget.icon ? [iconElement(widget.icon, 20)] : [];
      const after = widget.endIcon ? [iconElement(widget.endIcon, 20)] : mark ? [element("span", {}, [mark])] : [];
      return element("label", { class: name }, [...before, input("grow"), ...after]);
    };
    if (alone) return build();
    return element("fieldset", { class: classes("fieldset", place) }, [
      ...(label ? [element("legend", { class: "fieldset-legend" }, [label])] : []),
      build(),
      ...(help ? [element("p", { class: "label" }, [help])] : []),
    ]);
  }

  const entry = (item: Item, name?: string): Element =>
    item.link
      ? element("a", { href: hrefOf(item.link), class: name }, textWith(item.text, item.icon))
      : element("button", { type: "button", class: name }, textWith(item.text, item.icon));

  const writers: Writers = {
    button: (widget, view) =>
      button(view, classes(buttonClasses(widget, view), isWide(view) && "w-full", placed(view)), {}, [
        ...(widget.icon ? [iconElement(widget.icon, 20)] : []),
        widget.icon || widget.endIcon ? element("span", {}, [widget.label]) : widget.label,
        ...(widget.endIcon ? [iconElement(widget.endIcon, 20)] : []),
      ]),
    "icon-button": (widget, view) =>
      button(
        view,
        classes(buttonClasses(widget, view), widget.isFloating || isRound(view.layer) ? "btn-circle" : "btn-square", placed(view)),
        { "aria-label": widget.label },
        [iconElement(widget.icon)],
      ),
    field,
    choice({ type, label, isOn }, view) {
      const input = (name: string): Element =>
        element("input", {
          type: type === "radio" ? "radio" : "checkbox",
          class: name,
          ...(isOn ? { checked: true } : {}),
          ...(label ? {} : { "aria-label": nameOf(view) }),
        });
      if (!label) return input(classes(CHOICES[type], placed(view)));
      return element("label", { class: classes("label", placed(view)) }, [input(CHOICES[type]), element("span", {}, [label])]);
    },
    slider: ({ value }, view) =>
      element("input", {
        type: "range",
        min: "0",
        max: "100",
        value: String(value),
        "aria-label": nameOf(view),
        class: classes("range range-primary", isWide(view) && "w-full", placed(view)),
      }),
    rating: ({ value, most }, view) =>
      element(
        "div",
        { class: classes("rating", placed(view)) },
        Array.from({ length: most }, (_, at) =>
          element("input", {
            type: "radio",
            name: view.layer.node.name,
            class: "mask mask-star-2",
            "aria-label": `${at + 1} of ${most}`,
            ...(at + 1 === value ? { checked: true } : {}),
          }),
        ),
      ),
    link: ({ label }, view) => element("a", { href: hrefIn(view.target) ?? "#", class: classes("link", placed(view)) }, [label]),
    chip({ label, icon, look, family, ink }, view) {
      const { node } = view.layer;
      const isSmall = node.children.some(({ type, fontSize }) => type === "text" && fontSize <= 12);
      const own = !family && [
        look === "filled" ? styles.color("bg", node.fill) : node.border ? styles.color("border", node.border.color) : "",
        styles.color("text", ink),
      ];
      const name = classes("badge", isSmall && "text-xs", family && BADGES[family], look === "outlined" && "badge-outline", own, placed(view));
      const href = hrefIn(view.target);
      return element(href ? "a" : "span", { ...(href ? { href } : {}), class: name }, textWith(label, icon, 16));
    },
    badge: ({ label, family, ink }, view) =>
      element(
        "span",
        { class: classes("badge badge-sm", family ? BADGES[family] : [styles.color("bg", view.layer.node.fill), styles.color("text", ink)], placed(view)) },
        [label],
      ),
    avatar({ label, icon, image }, view) {
      const { node, w } = view.layer;
      const inside = image
        ? [element("img", { src: imagePath(image), alt: node.name })]
        : label
          ? [element("span", {}, [label])]
          : icon
            ? [iconElement(icon, 20)]
            : [];
      const ink = node.children.find(({ type }) => type === "text" || type === "icon")?.textColor;
      const name = classes("rounded-full", styles.width(w), node.fill !== "none" && styles.color("bg", node.fill), ink && styles.color("text", ink));
      return element("div", { class: classes("avatar", !image && "avatar-placeholder", placed(view)) }, [element("div", { class: name }, inside)]);
    },
    key: ({ label }, view) => element("kbd", { class: classes("kbd", placed(view)) }, [label]),
    tabs: ({ items, active }, view) =>
      element(
        "div",
        { role: "tablist", class: classes("tabs tabs-border", placed(view)) },
        items.map((item, at) => {
          const tab = entry(item, classes("tab", at === active && "tab-active"));
          return { ...tab, attributes: { ...tab.attributes, role: "tab", ...(at === active ? { "aria-selected": "true" } : {}) } };
        }),
      ),
    "bottom-nav": ({ items, active }, view) =>
      element(
        "nav",
        { class: classes("dock relative", placed(view)) },
        items.map((item, at) => {
          const inside = [...(item.icon ? [iconElement(item.icon)] : []), element("span", { class: "dock-label" }, [item.text])];
          const name = at === active ? "dock-active" : undefined;
          return item.link ? element("a", { href: hrefOf(item.link), class: name }, inside) : element("button", { type: "button", class: name }, inside);
        }),
      ),
    options: ({ items, active }, view) =>
      element(
        "div",
        { role: "group", "aria-label": nameOf(view), class: classes("join", placed(view)) },
        items.map(({ text }, at) => element("button", { type: "button", class: classes("join-item btn", at === active && "btn-active") }, [text])),
      ),
    breadcrumbs: ({ items }, view) =>
      element("nav", { class: classes("breadcrumbs", placed(view)) }, [
        element(
          "ul",
          {},
          items.map(({ text, link }, at) => element("li", {}, at < items.length - 1 ? [element("a", { href: link ? hrefOf(link) : "#" }, [text])] : [text])),
        ),
      ]),
    pagination: ({ count, page }, view) =>
      element(
        "nav",
        { "aria-label": nameOf(view), class: classes("join", placed(view)) },
        pagesAround(page, count).map((number) =>
          number === null
            ? element("span", { class: "join-item btn btn-disabled" }, ["…"])
            : element("button", { type: "button", class: classes("join-item btn", number === page && "btn-active") }, [String(number)]),
        ),
      ),
    stepper: ({ items, active }, view) =>
      element(
        "ul",
        { class: classes("steps", placed(view)) },
        items.map(({ text }, at) => element("li", { class: classes("step", at <= active && "step-primary") }, [text])),
      ),
    menu: ({ items }, view) =>
      element(
        "ul",
        { class: classes("menu", placed(view), styles.paint({ ...view.layer, children: [] })) },
        items.map((item) => element("li", {}, [entry(item)])),
      ),
    list: ({ items }, view) =>
      element(
        "ul",
        { class: classes("list", placed(view), styles.paint({ ...view.layer, children: [] })) },
        items.map((item) => element("li", { class: "list-row" }, item.link ? [entry(item)] : textWith(item.text, item.icon))),
      ),
    table: ({ head, rows }, view) =>
      element("div", { class: classes("overflow-x-auto", placed(view), styles.paint({ ...view.layer, children: [] })) }, [
        element("table", { class: "table" }, [
          element("thead", {}, [
            element(
              "tr",
              {},
              head.map((cell) => element("th", {}, [cell])),
            ),
          ]),
          element(
            "tbody",
            {},
            rows.map((cells) =>
              element(
                "tr",
                {},
                cells.map((cell) => element("td", {}, [cell])),
              ),
            ),
          ),
        ]),
      ]),
    accordion: ({ items }, view) =>
      element(
        "div",
        { class: classes("join join-vertical", placed(view)) },
        items.map(({ title, content, isOpen }) =>
          element("details", { class: "collapse-arrow join-item collapse border border-base-300", ...(isOpen ? { open: true } : {}) }, [
            element("summary", { class: "collapse-title" }, [title]),
            element("div", { class: "collapse-content" }, textContent(content, "br")),
          ]),
        ),
      ),
    stat: ({ title, value, note }, view) =>
      element("div", { class: classes("stats", placed(view), styles.paint({ ...view.layer, children: [] })) }, [
        element("div", { class: "stat" }, [
          element("div", { class: "stat-title" }, [title]),
          element("div", { class: "stat-value" }, [value]),
          ...(note ? [element("div", { class: "stat-desc" }, [note])] : []),
        ]),
      ]),
    timeline: ({ items }, view) =>
      element(
        "ul",
        { class: classes("timeline timeline-vertical timeline-compact", placed(view)) },
        items.map(({ text }, at) =>
          element("li", {}, [
            ...(at > 0 ? [element("hr")] : []),
            element("div", { class: "timeline-middle" }, ["●"]),
            element("div", { class: "timeline-end" }, [text]),
            ...(at < items.length - 1 ? [element("hr")] : []),
          ]),
        ),
      ),
    chat: ({ text }, view) =>
      element("div", { class: classes("chat chat-start", placed(view)) }, [element("div", { class: "chat-bubble" }, textContent(text, "br"))]),
    alert: ({ severity, title, text, icon }, view) =>
      element("div", { role: "alert", class: classes("alert alert-soft", ALERTS[severity], placed(view)) }, [
        ...(icon ? [iconElement(icon)] : []),
        title
          ? element("div", {}, [element("h3", { class: "font-bold" }, [title]), element("p", {}, textContent(text, "br"))])
          : element("span", {}, textContent(text, "br")),
      ]),
    snackbar: ({ text, action }, view) =>
      element("div", { class: "toast" }, [
        element("div", { role: "status", class: "alert" }, [
          element("span", {}, [text]),
          ...(action ? [button(view, "btn btn-ghost btn-sm", {}, [action])] : []),
        ]),
      ]),
    progress: ({ value }, view) =>
      element("progress", {
        value: String(value),
        max: "100",
        "aria-label": nameOf(view),
        class: classes("progress progress-primary", isWide(view) && "w-full", placed(view)),
      }),
    "progress-ring": ({ value, label }, view) =>
      element(
        "div",
        {
          role: "progressbar",
          "aria-valuenow": String(value),
          "aria-label": nameOf(view),
          style: `--value:${value}; --size:${Math.round(view.layer.w)}px;`,
          class: classes("radial-progress text-primary", placed(view)),
        },
        label ? [label] : [],
      ),
    spinner: (_widget, view) =>
      element("span", { role: "status", "aria-label": nameOf(view), class: classes("loading loading-spinner", styles.width(view.layer.w), placed(view)) }),
    skeleton: ({ isRound }, view) =>
      element("div", {
        class: classes(
          "skeleton",
          isRound && "rounded-full",
          isWide(view) ? `h-${Math.round(view.layer.h) / 4}` : styles.size(view.layer.w, view.layer.h),
          styles.place({ ...view.place, width: undefined, height: undefined }),
        ),
      }),
    divider({ isVertical }, view) {
      const color = view.layer.node.border?.color ?? view.layer.node.fill;
      const line = color === "none" ? "border-base-300" : styles.color("border", color);
      return isVertical
        ? element("div", { class: classes("self-stretch border-l", line, placed(view)) })
        : element("hr", { class: classes(line, placed(view)) });
    },
  };
  return (widget, view) => (writers[widget.kind] as (widget: Widget, view: WidgetView) => Element)(widget, view);
}

const isRound = ({ node, w, h }: Layer): boolean => node.type === "ellipse" || node.radius >= Math.min(w, h) / 2;

/** The first, the last and the pages beside the current one; null stands for those left out. */
function pagesAround(page: number, count: number): Array<number | null> {
  const pages = Array.from({ length: Math.min(count, 1000) }, (_, at) => at + 1).filter(
    (number) => count <= 7 || number === 1 || number === count || Math.abs(number - page) <= 1,
  );
  return pages.flatMap((number, at) => (at > 0 && number - pages[at - 1] > 1 ? [null, number] : [number]));
}

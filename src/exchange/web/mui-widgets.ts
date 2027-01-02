// Components as MUI has them.

import type { IconRef } from "../../core/design/model.ts";
import type { JsValue } from "./js-code.ts";
import type { Layer } from "./layer.ts";
import { code, type Element, element, elementCode, js, textContent } from "./markup.ts";
import { type Imports, sxOf } from "./mui-elements.ts";
import { imagePath, length, type MuiStyles, type Sx } from "./mui-style.ts";
import { muiFamily } from "./mui-theme.ts";
import { hrefOf, type Library, type Target, type WidgetView } from "./screen-writer.ts";
import type { Item, Widget, WidgetKind, WidgetOf } from "./widget.ts";

type Attributes = Element["attributes"];
type Writers = { [Kind in WidgetKind]: (widget: WidgetOf<Kind>, view: WidgetView) => Element };

const targetAttributes = (target: Target | undefined): Attributes =>
  !target ? {} : "href" in target ? { href: target.href } : { onClick: code(target.handler) };
const linkAttributes = ({ link }: Item): Attributes => (link ? { component: "a", href: hrefOf(link) } : {});
const at = (index: number): Attributes => ({ value: js(index) });

/** Sizes of MUI by the height a control has in the design. */
const buttonSize = ({ h }: Layer): Attributes => (h < 34 ? { size: "small" } : h >= 42 ? { size: "large" } : {});
const fieldSize = ({ node }: Layer): Attributes => (node.h < 48 ? { size: "small" } : {});

const VARIANTS = { filled: "contained", outlined: "outlined", plain: "text" } as const;

export function muiWidgets(styles: MuiStyles, imports: Imports): Library["widget"] {
  const placeSx = ({ layer, place }: WidgetView): Sx =>
    styles.place({ ...place, width: place.width === "fill" ? undefined : place.width, height: undefined }, layer.node);
  const icon = (ref: IconRef, attributes: Attributes = {}): Element => imports.icon(ref, attributes);
  const named = (name: string, ref: IconRef | undefined): Attributes => (ref ? { [name]: js(elementCode(icon(ref))) } : {});
  const isSame = (a: string, b: string): boolean => styles.color(a) === b;

  /** The color of a control: one of MUI's, or its own where MUI has no name for it. */
  function tint(
    { look, family, ink }: { look: "filled" | "outlined" | "plain"; family: Parameters<typeof muiFamily>[0] | null; ink: string },
    { layer: { node } }: WidgetView,
  ): { color: Attributes; sx: Sx } {
    const known = muiFamily(family ?? undefined);
    if (known) return { color: known === "primary" ? {} : { color: known }, sx: {} };
    if (look === "filled") {
      const fill = styles.color(node.fill);
      return { color: {}, sx: { bgcolor: fill, color: styles.color(ink), "&:hover": { bgcolor: fill, filter: "brightness(0.95)" } } };
    }
    const line = look === "outlined" && node.border ? { borderColor: styles.color(node.border.color) } : {};
    return { color: { color: "inherit" }, sx: { ...line, ...(isSame(ink, "text.primary") ? {} : { color: styles.color(ink) }) } };
  }

  const writers: Writers = {
    button(widget, view) {
      const { color, sx } = tint(widget, view);
      return imports.mui(
        "Button",
        {
          variant: VARIANTS[widget.look],
          ...color,
          ...buttonSize(view.layer),
          ...(view.place.width === "fill" ? { fullWidth: true } : {}),
          ...named("startIcon", widget.icon),
          ...named("endIcon", widget.endIcon),
          ...(widget.look === "filled" ? { disableElevation: true } : {}),
          ...targetAttributes(view.target),
          ...sxOf(placeSx(view), sx),
        },
        [widget.label],
      );
    },
    "icon-button"(widget, view) {
      const { color, sx } = tint(widget, view);
      const tag = widget.isFloating ? "Fab" : "IconButton";
      const line = widget.look === "outlined" ? { border: 1 } : {};
      const isPlainFill = widget.look === "filled" && !widget.isFloating && widget.family !== null;
      const fill = isPlainFill ? { bgcolor: styles.color(view.layer.node.fill), color: styles.color(widget.ink) } : {};
      const tone =
        widget.look === "plain" && Object.keys(color).length === 0 && widget.family === "primary"
          ? { color: "primary" }
          : widget.isFloating && widget.family === "primary"
            ? { color: "primary" }
            : isPlainFill
              ? {}
              : color;
      return imports.mui(tag, { "aria-label": widget.label, ...tone, ...targetAttributes(view.target), ...sxOf(placeSx(view), line, sx, fill) }, [
        icon(widget.icon),
      ]);
    },
    field(widget, view) {
      const { type, label, placeholder, value, help, mark } = widget;
      const isChoice = type === "select" || type === "autocomplete";
      const adornment = (position: "start" | "end", ref: IconRef | undefined, text?: string): Record<string, JsValue> => {
        if (!ref && !text) return {};
        const inside = imports.mui("InputAdornment", { position }, [ref ? icon(ref) : text!]);
        return { [`${position}Adornment`]: elementCode(inside) };
      };
      const input = { ...adornment("start", widget.icon), ...(isChoice ? {} : adornment("end", widget.endIcon, mark)) };
      const needsShrink = label !== undefined && value === undefined && (placeholder !== undefined || type === "date" || type === "file");
      const slotProps: Record<string, JsValue> = {
        ...(Object.keys(input).length > 0 ? { input } : {}),
        ...(needsShrink || (label && (type === "date" || type === "file")) ? { inputLabel: { shrink: true } } : {}),
        ...(label
          ? {}
          : isChoice && type === "select"
            ? { select: { SelectDisplayProps: { "aria-label": view.layer.node.name } } }
            : { htmlInput: { "aria-label": view.layer.node.name } }),
      };
      const attributes: Attributes = {
        ...(label ? { label } : {}),
        ...(type === "select"
          ? { select: true }
          : type === "textarea"
            ? { multiline: true, minRows: js(Math.max(2, Math.round((view.layer.node.h - 24) / 23))) }
            : ["text", "autocomplete"].includes(type)
              ? {}
              : { type }),
        ...(placeholder ? { placeholder } : {}),
        ...(type === "select" ? { defaultValue: value ?? "" } : value ? { defaultValue: value } : {}),
        ...(help ? { helperText: help } : {}),
        ...fieldSize(view.layer),
        ...(view.place.width === "fill" ? { fullWidth: true } : {}),
      };
      if (type === "autocomplete") return autocomplete(widget, view);
      return imports.mui(
        "TextField",
        { ...attributes, ...(Object.keys(slotProps).length > 0 ? { slotProps: js(slotProps) } : {}), ...sxOf(placeSx(view)) },
        type === "select" ? [imports.mui("MenuItem", { value: value ?? "" }, [value ?? placeholder ?? element("em", {}, ["None"])])] : [],
      );
    },
    choice({ type, label, isOn }, view) {
      const tag = { checkbox: "Checkbox", radio: "Radio", switch: "Switch" }[type];
      const name = label ? {} : { slotProps: js({ input: { "aria-label": view.layer.node.name } }) };
      const control = (attributes: Attributes): Element => imports.mui(tag, { ...(isOn ? { defaultChecked: true } : {}), ...name, ...attributes });
      if (!label) return control(sxOf(placeSx(view)));
      return imports.mui("FormControlLabel", { control: js(elementCode(control({}))), label, ...sxOf(placeSx(view)) });
    },
    slider: ({ value }, view) => imports.mui("Slider", { defaultValue: js(value), "aria-label": view.layer.node.name, ...sxOf(placeSx(view)) }),
    rating: ({ value, most }, view) =>
      imports.mui("Rating", { defaultValue: js(value), ...(most === 5 ? {} : { max: js(most) }), "aria-label": view.layer.node.name, ...sxOf(placeSx(view)) }),
    link: ({ label }, view) => imports.mui("Link", { ...(view.target ? targetAttributes(view.target) : { href: "#" }), ...sxOf(placeSx(view)) }, [label]),
    chip(widget, view) {
      const known = muiFamily(widget.family ?? undefined);
      const { node } = view.layer;
      const own: Sx = known
        ? {}
        : widget.look === "filled"
          ? { bgcolor: styles.color(node.fill), color: styles.color(widget.ink) }
          : { ...(node.border ? { borderColor: styles.color(node.border.color) } : {}), color: styles.color(widget.ink) };
      return imports.mui("Chip", {
        label: widget.label,
        ...(widget.look === "outlined" ? { variant: "outlined" } : {}),
        ...(known ? { color: known } : {}),
        ...(view.layer.h < 30 ? { size: "small" } : {}),
        ...named("icon", widget.icon),
        ...(view.target ? { component: "a", ...targetAttributes(view.target), clickable: true } : {}),
        ...sxOf(placeSx(view), own),
      });
    },
    badge(widget, view) {
      const known = muiFamily(widget.family ?? undefined);
      const own: Sx = known ? {} : { "& .MuiBadge-badge": { bgcolor: styles.color(view.layer.node.fill), color: styles.color(widget.ink) } };
      return imports.mui("Badge", { badgeContent: widget.label, ...(known ? { color: known } : {}), ...sxOf(placeSx(view), own) });
    },
    avatar(widget, view) {
      const { w, h, node } = view.layer;
      const text = node.children.find(({ type }) => type === "text" || type === "icon");
      return imports.mui(
        "Avatar",
        {
          ...(widget.image ? { src: imagePath(widget.image), alt: node.name } : {}),
          ...sxOf(placeSx(view), {
            ...(w === 40 && h === 40 ? {} : { width: length(w), height: length(h) }),
            ...(node.fill === "none" ? {} : { bgcolor: styles.color(node.fill) }),
            ...(text ? { color: styles.color(text.textColor) } : {}),
          }),
        },
        widget.label ? [widget.label] : widget.icon ? [icon(widget.icon)] : [],
      );
    },
    key: ({ label }, view) =>
      imports.mui(
        "Box",
        { component: "kbd", ...sxOf({ px: 1, py: 0.5, borderRadius: "6px", border: 1, borderColor: "divider", fontFamily: "inherit" }, placeSx(view)) },
        [label],
      ),
    tabs: ({ items, active }, view) =>
      imports.mui(
        "Tabs",
        { value: js(active), "aria-label": view.layer.node.name, ...sxOf(placeSx(view)) },
        items.map((item) => imports.mui("Tab", { label: item.text, ...named("icon", item.icon), ...linkAttributes(item) })),
      ),
    "bottom-nav": ({ items, active }, view) =>
      imports.mui(
        "BottomNavigation",
        { showLabels: true, value: js(active), ...sxOf(placeSx(view)) },
        items.map((item) => imports.mui("BottomNavigationAction", { label: item.text, ...named("icon", item.icon), ...linkAttributes(item) })),
      ),
    options({ items, active }, view) {
      const common = { "aria-label": view.layer.node.name, ...sxOf(placeSx(view)) };
      if (active === null)
        return imports.mui(
          "ButtonGroup",
          { variant: "outlined", ...common },
          items.map(({ text }) => imports.mui("Button", {}, [text])),
        );
      return imports.mui(
        "ToggleButtonGroup",
        { exclusive: true, value: js(active), size: "small", ...common },
        items.map(({ text }, index) => imports.mui("ToggleButton", at(index), [text])),
      );
    },
    breadcrumbs: ({ items }, view) =>
      imports.mui(
        "Breadcrumbs",
        sxOf(placeSx(view)),
        items.map((item, index) =>
          index < items.length - 1
            ? imports.mui("Link", { href: item.link ? hrefOf(item.link) : "#", color: "inherit", underline: "hover" }, [item.text])
            : imports.mui("Typography", sxOf({ color: "text.primary" }), [item.text]),
        ),
      ),
    pagination: ({ count, page }, view) =>
      imports.mui("Pagination", { count: js(count), ...(page === 1 ? {} : { defaultPage: js(page) }), color: "primary", ...sxOf(placeSx(view)) }),
    stepper: ({ items, active }, view) =>
      imports.mui(
        "Stepper",
        { activeStep: js(active), alternativeLabel: true, ...sxOf(placeSx(view)) },
        items.map(({ text }) => imports.mui("Step", {}, [imports.mui("StepLabel", {}, [text])])),
      ),
    menu: ({ items }, view) =>
      imports.mui("Paper", { variant: "outlined", ...sxOf(placeSx(view)) }, [
        imports.mui(
          "MenuList",
          {},
          items.map((item) =>
            imports.mui(
              "MenuItem",
              linkAttributes(item),
              item.icon ? [imports.mui("ListItemIcon", {}, [icon(item.icon)]), imports.mui("ListItemText", {}, [item.text])] : [item.text],
            ),
          ),
        ),
      ]),
    list: ({ items }, view) =>
      imports.mui(
        "List",
        sxOf(placeSx(view), boxSx(styles, view.layer)),
        items.map((item, index) => {
          const inside = [...(item.icon ? [imports.mui("ListItemIcon", {}, [icon(item.icon)])] : []), imports.mui("ListItemText", { primary: item.text })];
          const divider: Attributes = index < items.length - 1 ? { divider: true } : {};
          return item.link
            ? imports.mui("ListItem", { disablePadding: true, ...divider }, [imports.mui("ListItemButton", linkAttributes(item), inside)])
            : imports.mui("ListItem", divider, inside);
        }),
      ),
    table: ({ head, rows }, view) =>
      imports.mui("TableContainer", { component: code("Paper"), variant: "outlined", ...sxOf(placeSx(view)) }, [
        imports.mui("Table", { "aria-label": view.layer.node.name }, [
          imports.mui("TableHead", {}, [
            imports.mui(
              "TableRow",
              {},
              head.map((cell) => imports.mui("TableCell", {}, [cell])),
            ),
          ]),
          imports.mui(
            "TableBody",
            {},
            rows.map((cells) =>
              imports.mui(
                "TableRow",
                {},
                cells.map((cell) => imports.mui("TableCell", {}, [cell])),
              ),
            ),
          ),
        ]),
      ]),
    accordion: ({ items }, view) =>
      imports.mui(
        "Box",
        sxOf(placeSx(view)),
        items.map(({ title, content, isOpen }) =>
          imports.mui("Accordion", { variant: "outlined", ...(isOpen ? { defaultExpanded: true } : {}) }, [
            imports.mui("AccordionSummary", named("expandIcon", { set: "ic", name: "baseline-expand-more" }), [title]),
            imports.mui("AccordionDetails", {}, textContent(content, "br")),
          ]),
        ),
      ),
    stat: ({ title, value, note }, view) =>
      imports.mui("Card", { variant: "outlined", ...sxOf({ p: 2 }, placeSx(view)) }, [
        imports.mui("Typography", { variant: "body2", ...sxOf({ color: "text.secondary" }) }, [title]),
        imports.mui("Typography", { variant: "h4", component: "p" }, [value]),
        ...(note ? [imports.mui("Typography", { variant: "body2" }, [note])] : []),
      ]),
    timeline: ({ items }, view) =>
      imports.mui(
        "Stepper",
        { orientation: "vertical", activeStep: js(items.length), ...sxOf(placeSx(view)) },
        items.map(({ text }) => imports.mui("Step", {}, [imports.mui("StepLabel", {}, [text])])),
      ),
    chat: ({ text }, view) =>
      imports.mui("Box", sxOf({ px: 2, py: 1.5, borderRadius: "16px", bgcolor: styles.color(view.layer.node.fill) }, placeSx(view)), textContent(text, "br")),
    alert: ({ severity, title, text, icon: glyph }, view) =>
      imports.mui("Alert", { severity, ...named("icon", glyph), ...sxOf(placeSx(view)) }, [
        ...(title ? [imports.mui("AlertTitle", {}, [title]), element("span", {}, textContent(text, "br"))] : textContent(text, "br")),
      ]),
    snackbar: ({ text, action }, view) =>
      imports.mui("Snackbar", {
        open: true,
        message: text,
        ...(action ? { action: js(elementCode(imports.mui("Button", { color: "inherit", size: "small", ...targetAttributes(view.target) }, [action]))) } : {}),
      }),
    progress: ({ value }, view) =>
      imports.mui("LinearProgress", { variant: "determinate", value: js(value), "aria-label": view.layer.node.name, ...sxOf(placeSx(view)) }),
    "progress-ring": ({ value, label }, view) => {
      const ring = (attributes: Attributes): Element =>
        imports.mui("CircularProgress", {
          variant: "determinate",
          value: js(value),
          "aria-label": view.layer.node.name,
          ...(view.layer.w === 40 ? {} : { size: js(Math.round(view.layer.w)) }),
          ...attributes,
        });
      if (!label) return ring(sxOf(placeSx(view)));
      return imports.mui("Box", sxOf({ position: "relative", display: "inline-flex" }, placeSx(view)), [
        ring({}),
        imports.mui("Typography", { variant: "caption", ...sxOf({ position: "absolute", inset: 0, display: "grid", placeItems: "center" }) }, [label]),
      ]);
    },
    spinner: (_widget, view) =>
      imports.mui("CircularProgress", {
        "aria-label": view.layer.node.name,
        ...(view.layer.w === 40 ? {} : { size: js(Math.round(view.layer.w)) }),
        ...sxOf(placeSx(view)),
      }),
    skeleton: ({ isRound }, view) =>
      imports.mui("Skeleton", {
        variant: isRound ? "circular" : "rounded",
        height: js(Math.round(view.layer.h)),
        ...(isRound ? { width: js(Math.round(view.layer.w)) } : {}),
        ...sxOf(isRound ? styles.place({ ...view.place, width: undefined, height: undefined }) : placeSx(view)),
      }),
    divider({ isVertical }, view) {
      const color = view.layer.node.border?.color ?? view.layer.node.fill;
      const line: Sx = color === "none" || isSame(color, "divider") ? {} : { borderColor: styles.color(color) };
      return imports.mui("Divider", { ...(isVertical ? { orientation: "vertical", flexItem: true } : {}), ...sxOf(placeSx(view), line) });
    },
  };

  /** Shows its value as the only option, which the app replaces with its own. */
  function autocomplete({ label, placeholder, value }: WidgetOf<"field">, view: WidgetView): Element {
    const field = `(params) => ${elementCode(imports.mui("TextField", { ...(label ? { label } : { "aria-label": view.layer.node.name }), ...(placeholder ? { placeholder } : {}) })).text.replace(/^<TextField/, "<TextField {...params}")}`;
    return imports.mui("Autocomplete", {
      options: js(value ? [value] : []),
      ...(value ? { defaultValue: value } : {}),
      ...fieldSize(view.layer),
      renderInput: code(field),
      ...(view.place.width === "fill" ? { fullWidth: true } : {}),
      ...sxOf(placeSx(view)),
    });
  }

  return (widget, view) => (writers[widget.kind] as (widget: Widget, view: WidgetView) => Element)(widget, view);
}

const boxSx = (styles: MuiStyles, layer: Layer): Sx => styles.paint({ ...layer, children: [] });

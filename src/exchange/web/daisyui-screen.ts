// A screen as HTML with daisyUI components and Tailwind CSS classes.

import type { DesignDoc, DesignNode } from "../../core/design/model.ts";
import { classes, type DaisyClasses, daisyClasses, imagePath } from "./daisyui-classes.ts";
import { iconElement } from "./daisyui-icon.ts";
import { daisyWidgets } from "./daisyui-widgets.ts";
import { type Colors, colorsOf, type DesignTheme } from "./design-theme.ts";
import { type Content, type Element, element, htmlText, textContent } from "./markup.ts";
import { addressOf, type BoxView, type Library, type TextView, writeScreen } from "./screen-writer.ts";
import { styleFor } from "./text-styles.ts";

function runsOf({ node }: TextView, styles: DaisyClasses): Content[] {
  return node.runs!.flatMap(({ text, bold, color, link }): Content[] => {
    const content = textContent(text, "br");
    const name = classes(color && styles.color("text", color), bold && "font-bold");
    if (link) return [element("a", { href: addressOf(link), class: classes("link", name) }, content)];
    return name ? [element(color ? "span" : "strong", color ? { class: name } : {}, content)] : content;
  });
}

function daisyLibrary(theme: DesignTheme, colors: Colors): Library {
  const styles = daisyClasses(theme, colors);

  const box = (view: BoxView, children: Element[]): Element => {
    const { layer, isRoot, place, arranged, ink, link } = view;
    const own = isRoot && layer ? { ...place, maxWidth: Math.round(layer.w), minHeight: Math.round(layer.h) } : place;
    const painted = isRoot && layer ? { ...layer, node: { ...layer.node, radius: 0, border: null, shadow: undefined } } : layer;
    const placed = styles.place(own, layer?.node);
    const paint = painted ? styles.paint(painted) : [];
    const color = ink === undefined ? "" : styles.color("text", ink);
    const opening = link?.isLink ? { href: link.href } : link ? { onclick: `location.assign('${link.href}')` } : {};
    const pointer = link && !link.isLink && "cursor-pointer";
    const tag = link?.isLink ? "a" : isRoot ? "main" : layer?.component === "footer" ? "footer" : layer?.component === "drawer" ? "nav" : "div";
    if (!isRoot && layer?.component === "card" && layer.node.border && arranged.flow.dir !== "layers") {
      const { pad, gap } = arranged.flow;
      const inner = styles.flow({ ...arranged, flow: { ...arranged.flow, pad: { top: 0, right: 0, bottom: 0, left: 0 }, gap: 0 } });
      const body = classes(
        "card-body",
        inner.filter((name) => name !== "flex" && name !== "flex-col"),
        arranged.flow.dir === "row" && "flex-row",
        `gap-${gap / 4}`,
        paddingOr(styles.padding(pad)),
      );
      return element(tag, { ...opening, class: classes("card", placed, paint, color, pointer) }, [element("div", { class: body }, children)]);
    }
    const isBar = !isRoot && layer?.component === "app-bar";
    return element(
      tag,
      {
        ...opening,
        class:
          classes(
            isBar && "navbar",
            isRoot && "mx-auto w-full",
            styles.flow(isRoot ? { ...arranged, minHeight: undefined } : arranged),
            placed,
            paint,
            color,
            pointer,
          ) || undefined,
      },
      children,
    );
  };

  return {
    ink: theme.colors.find(({ role }) => role === "text")?.value ?? (theme.mode === "dark" ? "#FFFFFF" : "#1A1C22"),
    box,
    dialog(view, { title, body, actions }) {
      const { gap } = view.arranged.flow;
      return element("dialog", { class: "modal modal-open", open: true }, [
        element(
          "div",
          {
            class: classes("modal-box flex flex-col", gap > 0 && `gap-${gap / 4}`, styles.width(view.layer!.w), styles.paint({ ...view.layer!, children: [] })),
          },
          [
            ...(title === null ? [] : [element("h3", { class: "text-lg font-bold" }, [title])]),
            ...body,
            ...(actions.length === 0 ? [] : [element("div", { class: "modal-action" }, actions)]),
          ],
        ),
      ]);
    },
    text(view) {
      const { node, place, ink, href, isMultiline } = view;
      const align = isMultiline && node.align !== "left" && `text-${node.align}`;
      const name = classes(href && "link link-hover", styles.text(node, ink), align, styles.place(place, node));
      const role = styleFor(theme.textStyles, node);
      const content = node.runs?.length ? runsOf(view, styles) : textContent(node.text, "br");
      return element(href ? "a" : /^h\d$/.test(role) ? role : isMultiline ? "p" : "span", { ...(href ? { href } : {}), class: name }, content);
    },
    icon({ layer: { node, w }, place, target }) {
      if (!node.icon) return element("div", { class: classes(styles.size(w, w), styles.place(place, node)) });
      const name = classes(styles.color("text", node.textColor), styles.place(place, node));
      return target && "href" in target
        ? element("a", { href: target.href, "aria-label": node.name, class: name }, [iconElement(node.icon, Math.round(w))])
        : iconElement(node.icon, Math.round(w), name);
    },
    image({ layer, place, target }) {
      const { node, w, h } = layer;
      const isWide = place.width === "fill" || place.grows;
      const size = isWide ? `w-full h-${Math.round(h) / 4}` : styles.size(w, h);
      const placed = styles.place({ ...place, width: undefined, height: undefined }, node);
      const paint = styles.paint({ ...layer, node: { ...node, image: undefined } });
      if (!node.image) return element("div", { role: "img", "aria-label": node.name, class: classes(size, placed, paint) });
      const image = element("img", { src: imagePath(node.image), alt: node.name, class: classes(size, styles.fit(node), placed, paint) });
      return target && "href" in target ? element("a", { href: target.href }, [image]) : image;
    },
    widget: daisyWidgets(styles),
  };
}

const paddingOr = (names: string[]): string => classes(names) || "p-0";

/** The screens one after another. */
export function daisyScreens(doc: DesignDoc, theme: DesignTheme, nodes: DesignNode[]): string {
  const library = daisyLibrary(theme, colorsOf(doc, theme));
  const comment = (text: string): string => `<!-- ${text.replace(/\s+/g, " ").replace(/-{2,}/g, "-").replace(/-$/, "")} -->`;
  const screens = nodes.map((node) => {
    const { root } = writeScreen(doc, theme, node, library);
    return nodes.length > 1 ? `${comment(node.name)}\n${htmlText(root)}` : htmlText(root);
  });
  const text = screens.join("\n\n");
  const about = [
    comment(`Made from the design "${doc.name}". Its colors and text styles come from the daisyUI theme of the same design.`),
    ...(text.includes("<iconify-icon") ? [comment("Icons need the web component of Iconify: npm install iconify-icon")] : []),
  ];
  return `${about.join("\n")}\n${text}\n`;
}

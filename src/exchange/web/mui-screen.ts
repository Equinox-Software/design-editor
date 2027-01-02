// A screen as a React component with MUI.

import type { DesignDoc, DesignNode } from "../../core/design/model.ts";
import { muiNameOf } from "../../core/icons/mui-icons.ts";
import { type Colors, colorsOf, type DesignTheme } from "./design-theme.ts";
import { code, type Content, type Element, element, js, jsxText, textContent } from "./markup.ts";
import { Imports, sxOf } from "./mui-elements.ts";
import { imagePath, length, type MuiStyles, muiStyles, type Sx } from "./mui-style.ts";
import { muiRadius } from "./mui-theme.ts";
import { muiWidgets } from "./mui-widgets.ts";
import { pascalCase, uniqueName } from "./names.ts";
import { addressOf, type BoxView, type Library, type TextView, writeScreen } from "./screen-writer.ts";
import { styleFor } from "./text-styles.ts";
import { commentText } from "./theme-text.ts";

const UNSTYLED_LINK = { color: "inherit", textDecoration: "none" };

function runsOf(imports: Imports, { node }: TextView, styles: MuiStyles): Content[] {
  return node.runs!.flatMap(({ text, bold, color, link, fontFamily }): Content[] => {
    const content = textContent(text, "br");
    const sx: Sx = { ...(color ? { color: styles.color(color) } : {}), ...(bold ? { fontWeight: 700 } : {}), ...(fontFamily ? { fontFamily } : {}) };
    if (link) return [imports.mui("Link", { href: addressOf(link), ...sxOf(sx) }, content)];
    if (color || fontFamily) return [imports.mui("Box", { component: "span", ...sxOf(sx) }, content)];
    return bold ? [element("strong", {}, content)] : content;
  });
}

function muiLibrary(theme: DesignTheme, colors: Colors, imports: Imports): Library {
  const styles = muiStyles(theme, colors);

  const boxAttributes = ({ layer, isRoot, place, arranged, ink, link }: BoxView): Element["attributes"] => {
    const own = isRoot && layer ? { ...place, maxWidth: Math.round(layer.w), minHeight: Math.round(layer.h) } : place;
    const placeSx = styles.place(own, layer?.node);
    const flowSx = arranged.parts.length > 0 ? styles.flow(arranged) : {};
    const paint = layer ? styles.paint(isRoot ? { ...layer, node: { ...layer.node, radius: 0, border: null, shadow: undefined } } : layer) : {};
    const linkSx = link ? (link.isLink ? UNSTYLED_LINK : { cursor: "pointer" }) : {};
    const linkAttributes = !link
      ? {}
      : link.isLink
        ? { component: "a", href: link.href }
        : { onClick: code(`() => location.assign(${JSON.stringify(link.href)})`) };
    const inkSx = ink === undefined ? {} : { color: styles.color(ink) };
    return { ...linkAttributes, ...sxOf(isRoot ? { width: "100%", mx: "auto" } : {}, flowSx, placeSx, linkSx, paint, inkSx) };
  };

  /** The color of a card when MUI gives it to every card already. */
  const surface = theme.colors.some(({ role }) => role === "surface") || theme.mode === "dark" ? "background.paper" : "#FFFFFF";

  const text = (view: TextView): Element => {
    const { node, place, ink, href, isMultiline } = view;
    const role = styleFor(theme.textStyles, node);
    const content = node.runs?.length ? runsOf(imports, view, styles) : textContent(node.text, "br");
    const sx: Sx = {
      ...styles.place(place, node),
      ...(colors.value(node.textColor) === colors.value(ink) ? {} : { color: styles.color(node.textColor) }),
      ...(isMultiline && node.align !== "left" ? { textAlign: node.align } : {}),
      ...styles.text(node, role),
    };
    const variant = role === "body1" ? {} : { variant: role };
    return href
      ? imports.mui("Link", { href, ...(role === "body1" ? { variant: role } : variant), ...sxOf(sx) }, content)
      : imports.mui("Typography", { ...variant, ...sxOf(sx) }, content);
  };

  const box = (view: BoxView, children: Element[]): Element => {
    const { layer, arranged, isRoot } = view;
    const attributes = boxAttributes(view);
    const isFlex = arranged.parts.length > 0 && arranged.flow.dir !== "layers" && !arranged.flow.column;
    const direction = isFlex && arranged.flow.dir === "row" ? { direction: "row" } : {};
    if (!isRoot && layer?.component === "card" && layer.node.border) {
      const { sx, ...rest } = attributes;
      const own = typeof sx === "object" && !Array.isArray(sx.js) ? (sx.js as Sx) : {};
      const radius =
        `${layer.node.radius}px` === own.borderRadius && layer.node.radius === (theme.radius.box ?? muiRadius(theme)) ? { borderRadius: undefined } : {};
      const flex = isFlex ? { display: "flex", ...(arranged.flow.dir === "column" ? { flexDirection: "column" } : {}) } : {};
      const isPlain = layer.node.border.width === 1 && styles.color(layer.node.border.color) === "divider";
      return imports.mui(
        "Card",
        {
          variant: "outlined",
          ...rest,
          ...sxOf(
            flex,
            own,
            radius,
            layer.node.border.width === 1 ? { border: undefined } : {},
            isPlain ? { borderColor: undefined } : {},
            own.bgcolor === surface ? { bgcolor: undefined } : {},
          ),
        },
        children,
      );
    }
    if (!isRoot && layer?.component === "app-bar") {
      const { sx, ...rest } = attributes;
      const own = typeof sx === "object" ? (sx.js as Sx) : {};
      const { bgcolor, color, gap, ...bar } = own;
      const isPrimary = bgcolor === "primary.main";
      return imports.mui(
        "AppBar",
        {
          position: view.place.at ? "absolute" : "static",
          elevation: js(0),
          ...rest,
          ...sxOf(isPrimary ? {} : { bgcolor }, color === undefined ? {} : { color }, placeOnly(bar)),
        },
        [imports.mui("Toolbar", sxOf(gap === undefined ? {} : { gap }), children)],
      );
    }
    const component = isRoot ? "main" : layer?.component === "footer" ? "footer" : layer?.component === "drawer" ? "nav" : undefined;
    return imports.mui(isFlex ? "Stack" : "Box", { ...(component ? { component } : {}), ...direction, ...attributes }, children);
  };

  return {
    ink: theme.colors.find(({ role }) => role === "text")?.value ?? (theme.mode === "dark" ? "#FFFFFF" : "#1A1C22"),
    box,
    dialog(view, { title, body, actions }) {
      const { gap, bgcolor, color, borderRadius } = (boxAttributes(view).sx as { js: Sx } | undefined)?.js ?? {};
      const paper: Sx = { bgcolor: bgcolor === "background.paper" ? undefined : bgcolor, color, borderRadius, width: length(view.layer!.w) };
      return imports.mui("Dialog", { open: true, slotProps: js({ paper: { sx: paper } }) }, [
        ...(title === null ? [] : [imports.mui("DialogTitle", {}, [title])]),
        ...(body.length === 0 ? [] : [imports.mui("DialogContent", body.length > 1 ? sxOf({ display: "flex", flexDirection: "column", gap }) : {}, body)]),
        ...(actions.length === 0 ? [] : [imports.mui("DialogActions", {}, actions)]),
      ]);
    },
    text,
    icon({ layer: { node, w }, place, target }) {
      const sx: Sx = {
        ...styles.place(place, node),
        color: styles.color(node.textColor),
        ...(w === 24 ? {} : { fontSize: length(w) }),
        ...(node.opacity < 1 ? { opacity: node.opacity } : {}),
      };
      const isMui = node.icon !== undefined && muiNameOf(node.icon) !== null;
      if (!node.icon) return imports.mui("Box", sxOf(styles.place({ ...place, width: w, height: w }, node)));
      const icon = isMui
        ? imports.icon(node.icon, sxOf(sx))
        : imports.mui("Box", { component: "span", ...sxOf({ display: "inline-flex" }, { ...sx, fontSize: undefined }) }, [
            imports.icon(node.icon, {}, Math.round(w)),
          ]);
      return target && "href" in target ? imports.mui("Link", { href: target.href, "aria-label": node.name }, [icon]) : icon;
    },
    image({ layer, place, target }) {
      const { node } = layer;
      const { backgroundImage: _image, backgroundSize: _size, backgroundPosition: _position, bgcolor, ...paint } = styles.paint(layer);
      const size = { width: place.width === "fill" || place.grows ? "100%" : length(layer.w), height: length(layer.h) };
      if (!node.image)
        return imports.mui("Box", {
          role: "img",
          "aria-label": node.name,
          ...sxOf(size, styles.place({ ...place, width: undefined, height: undefined }, node), { bgcolor }, paint),
        });
      const sx = sxOf(
        { display: "block" },
        size,
        styles.place({ ...place, width: undefined, height: undefined }, node),
        { objectFit: node.imageFit ?? "cover" },
        paint,
      );
      const image = imports.mui("Box", { component: "img", src: imagePath(node.image), alt: node.name, ...sx });
      return target && "href" in target ? imports.mui("Link", { href: target.href }, [image]) : image;
    },
    widget: muiWidgets(styles, imports),
  };
}

const PLACES = ["position", "top", "left", "flex", "minWidth", "alignSelf", "mt", "ml"];
const placeOnly = (sx: Sx): Sx => Object.fromEntries(Object.entries(sx).filter(([name]) => PLACES.includes(name)));

/** Names a component must not have, because its code needs them. */
const RESERVED = ["React", "JSX", "Record", "String", "Number"];

/** One component for each of the layers, in one module. */
export function muiScreens(doc: DesignDoc, theme: DesignTheme, nodes: DesignNode[]): string {
  const imports = new Imports();
  const library = muiLibrary(theme, colorsOf(doc, theme), imports);
  const written = nodes.map((node) => ({ node, ...writeScreen(doc, theme, node, library) }));
  const taken = new Set([...RESERVED, ...imports.names()]);
  const components = written.map(({ node, root, handlers }) => {
    const words = pascalCase(node.name) || "Screen";
    const wanted = /^\d/.test(words) ? `Screen${words}` : words;
    const name = uniqueName(taken.has(wanted) ? `${wanted}View` : wanted, taken);
    const props = handlers.length > 0 ? `interface ${name}Props {\n${handlers.map((handler) => `  ${handler}?: () => void;`).join("\n")}\n}\n\n` : "";
    const single = `{ ${handlers.join(", ")} }: ${name}Props`;
    const parameters =
      handlers.length === 0 ? "" : single.length + name.length < 75 ? single : `{\n${handlers.map((handler) => `  ${handler},`).join("\n")}\n}: ${name}Props`;
    return `${props}export function ${name}(${parameters}) {\n  return (\n    ${jsxText(root, "    ")}\n  );\n}`;
  });
  const about = `// Made from the design "${commentText(doc.name)}". Its colors and text styles come from the MUI theme of the same design.`;
  return `${[about, imports.lines().join("\n"), ...components].join("\n\n")}\n`;
}

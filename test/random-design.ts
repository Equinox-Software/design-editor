import { createDoc, createNode, DEVICES, RESIZE_X, RESIZE_Y, type DesignDoc, type DesignNode, type NodeType } from "../src/core/design/model.ts";

/** Numbers that are the same for a seed on every computer (mulberry32). */
export class Random {
  constructor(private state: number) {}

  next(): number {
    this.state = (this.state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(this.state ^ (this.state >>> 15), 1 | this.state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  }

  int(from: number, to: number): number {
    return from + Math.floor(this.next() * (to - from + 1));
  }

  /** With up to two decimals, as dragging leaves them. */
  size(from: number, to: number): number {
    return this.chance(0.7) ? this.int(from, to) : Math.round((from + this.next() * (to - from)) * 100) / 100;
  }

  chance(share: number): boolean {
    return this.next() < share;
  }

  pick<T>(values: readonly T[]): T {
    return values[Math.floor(this.next() * values.length)];
  }
}

const TEXTS = [
  "Save",
  'Say "hi"',
  "Two\nlines",
  "C:\\temp\\n",
  "Größe €",
  "🚲 Tour",
  "{ open",
  "} close",
  "# no comment",
  "  spaced  ",
  "a\tb",
  "text 1 2",
  "''",
  "0",
];
const COLORS = ["#112233", "#AABBCC", "@ink", "@paper", "#33445566"];
const PICTURE = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Z0i8AAAAASUVORK5CYII=";

/** What a layer can have besides its box. Each entry sets one thing to a value that differs from the default. */
const FEATURES: Record<string, (random: Random) => Partial<DesignNode>> = {
  fill: (r) => ({ fill: r.pick(COLORS) }),
  radius: (r) => ({ radius: r.size(13, 40) }),
  opacity: (r) => ({ opacity: r.pick([0, 0.25, 0.5]) }),
  border: (r) => ({ border: { color: r.pick(COLORS), width: r.size(1, 6) } }),
  shadow: (r) => ({ shadow: { x: r.int(-4, 4), y: r.int(-4, 8), blur: r.int(0, 30), spread: r.int(-3, 3), color: "#00000033" } }),
  hidden: () => ({ visible: false }),
  locked: () => ({ locked: true }),
  resize: (r) => ({ resize: { x: r.pick(RESIZE_X), y: r.pick(RESIZE_Y) } }),
  sizing: (r) => ({ sizing: { x: r.pick(["fill", "hug"]), ...(r.chance(0.5) ? { y: r.pick(["fill", "hug"] as const) } : {}) } }),
  limits: (r) => ({ minW: r.int(1, 40), maxW: r.int(200, 500), minH: r.int(1, 20), maxH: r.int(200, 500) }),
  hideOn: (r) => ({ hideOn: [r.pick(DEVICES)] }),
  type: (r) => ({ fontSize: r.int(17, 40), fontWeight: r.pick([300, 600, 700]), textColor: r.pick(COLORS), align: r.pick(["center", "right"]) }),
  font: (r) => ({ fontFamily: r.pick(["Inter", 'My "Font"']), lineHeight: r.pick([1, 1.55]), letterSpacing: r.pick([-0.5, 2]) }),
  textKey: () => ({ textKey: "home.title" }),
  runs: () => ({
    runs: [
      { text: "A ", bold: true },
      { text: 'b "c"', color: "@ink", link: "https://example.com/" },
    ],
    text: 'A b "c"',
  }),
  image: () => ({ image: "photo", imageFit: "cover", imageFocus: { x: 0.25, y: 0.75 }, imageCrop: { x: 0.1, y: 0.2, w: 0.5, h: 0.6 } }),
  icon: () => ({ icon: { set: "mdi", name: "home" } }),
  link: (r) => ({ link: { screen: r.pick(TEXTS), state: "error", when: r.pick(TEXTS), or: [{ screen: "Home" }, { screen: "Cart", when: "it is late" }] } }),
  notes: (r) => ({ task: r.pick(TEXTS), tracks: ["SHOP-12", "R-1"] }),
  origin: () => ({ source: "src/Home.tsx", selector: '#a > .b[data-x="1"]', liveUrl: "http://localhost:3000/?a=1#b" }),
  component: () => ({ component: "button" }),
  slot: () => ({ slot: "actions" }),
  form: () => ({
    jsonforms: { type: "Control", scope: "#/properties/a", options: { multi: true, own: { deep: [1, null, "x"] } } },
    formSchema: { type: "object" },
  }),
};

const STACK = (r: Random): DesignNode["stack"] => ({
  dir: r.pick(["row", "column"]),
  gap: r.size(0, 24),
  pad: r.size(0, 24),
  ...(r.chance(0.4) ? { align: r.pick(["center", "end", "stretch"] as const) } : {}),
  ...(r.chance(0.4) ? { justify: r.pick(["center", "end", "between"] as const) } : {}),
  ...(r.chance(0.3) ? { padTop: r.int(0, 30), padLeft: r.int(0, 30) } : {}),
});

export function randomLayer(random: Random, depth = 0): DesignNode {
  const type: NodeType = depth === 0 ? "frame" : random.pick(["frame", "frame", "rect", "ellipse", "text", "icon", "image"]);
  const layer = createNode(type, {
    name: random.pick(TEXTS),
    x: random.size(-300, 300),
    y: random.size(-300, 300),
    w: random.size(1, 400),
    h: random.size(1, 400),
  });
  if (type === "text") layer.text = random.pick(TEXTS);
  for (const feature of Object.values(FEATURES)) if (random.chance(0.12)) Object.assign(layer, feature(random));
  if (type === "frame") {
    if (random.chance(0.6)) {
      layer.stack = STACK(random);
      if (layer.stack?.dir === "row" && random.chance(0.3)) layer.stack.wrap = true;
    }
    if (random.chance(0.2)) layer.clip = false;
    if (depth === 0 && random.chance(0.5)) layer.screen = { id: random.pick(["Home", "Cart"]), state: random.pick(["error", "empty"]), start: true };
    if (depth < 4) for (let count = random.int(0, 4); count > 0; count--) layer.children.push(randomLayer(random, depth + 1));
  }
  return layer;
}

/** A design with every kind of content the format can hold, put together by a seed. */
export function randomDesign(seed: number): DesignDoc {
  const random = new Random(seed);
  const design = createDoc(random.pick(TEXTS));
  design.tokens = { ink: "#101820", paper: "@ink" };
  if (random.chance(0.3)) design.requirements = [{ id: "R-1", title: random.pick(TEXTS), group: "Cart", details: "Two\nlines" }];
  if (random.chance(0.3))
    design.i18n = { language: "en", texts: { de: { "home.title": random.pick(TEXTS), other: "Übrig" }, fr: { "home.title": random.pick(TEXTS) } } };
  for (let count = random.int(1, 3); count > 0; count--) design.root.push(randomLayer(random));
  design.images = { photo: PICTURE };
  return design;
}

import { describe, expect, test } from "bun:test";
import { createDoc, createNode } from "../src/model.ts";
import {
  findScreenFrame,
  flowSummary,
  flowToJson,
  flowToMermaid,
  layoutFlow,
  readFlow,
  screenIdOf,
  screenOfNode,
  screenStateOf,
} from "../src/flow.ts";

function screen(name: string, extra: Parameters<typeof createNode>[1] = {}, children: ReturnType<typeof createNode>[] = []) {
  return createNode("frame", { name, ...extra, children });
}

function layer(name: string, link: { screen: string; state?: string }) {
  return createNode("rect", { name, link });
}

function appDoc() {
  const doc = createDoc("App");
  const login = screen("Login", { screen: { start: true } }, [
    screen("Sign in button", {}, []),
    layer("Submit", { screen: "Home" }),
    layer("Fail", { screen: "Login", state: "error" }),
  ]);
  const error = screen("Login error", { screen: { id: "Login", state: "error" } });
  const home = screen("Home", {}, [layer("Open detail", { screen: "Detail" })]);
  const detail = screen("Detail");
  doc.root.push(login, error, home, detail);
  return doc;
}

describe("screen metadata", () => {
  test("defaults to the frame name and the default state", () => {
    const frame = screen("Login");
    expect(screenIdOf(frame)).toBe("Login");
    expect(screenStateOf(frame)).toBe("default");
  });

  test("uses explicit ids and states, trimmed, falling back when empty", () => {
    const frame = screen("Login error", { screen: { id: " Login ", state: " error " } });
    expect(screenIdOf(frame)).toBe("Login");
    expect(screenStateOf(frame)).toBe("error");
    const empty = screen("Raw", { screen: { id: "  ", state: "" } });
    expect(screenIdOf(empty)).toBe("Raw");
    expect(screenStateOf(empty)).toBe("default");
  });
});

describe("readFlow", () => {
  test("groups root frames into screens with their states", () => {
    const report = readFlow(appDoc());
    expect(report.screens.map((entry) => entry.id)).toEqual(["Login", "Home", "Detail"]);
    const login = report.screens[0];
    expect(login.states.map((state) => state.name)).toEqual(["default", "error"]);
    expect(login.states[1].frameIds).toHaveLength(1);
    expect(login.start).toBe(true);
    expect(report.start).toBe("Login");
  });

  test("collects links as edges with their source screen, state and path", () => {
    const doc = appDoc();
    const report = readFlow(doc);
    const submit = doc.root[0].children.find((child) => child.name === "Submit")!;
    const edge = report.edges.find((entry) => entry.nodeId === submit.id)!;
    expect(edge).toMatchObject({ from: "Login", to: "Home", fromState: "default", nodeName: "Submit" });
    expect(edge.path).toEqual(["Login", "Submit"]);
    expect(edge.toState).toBeUndefined();

    expect(report.screens[1].incoming.map((entry) => entry.from)).toEqual(["Login"]);
    expect(report.screens[0].outgoing.map((entry) => entry.nodeName)).toEqual(["Submit", "Fail"]);
    expect(report.edges.find((entry) => entry.nodeName === "Fail")?.toState).toBe("error");
    expect(report.screens[1].outgoing[0].to).toBe("Detail");
  });

  test("reports dangling links as errors and unknown states as warnings", () => {
    const doc = createDoc();
    doc.root.push(
      screen("Start", { screen: { start: true } }, [
        layer("Lost", { screen: "Nowhere" }),
        layer("Bad state", { screen: "Start", state: "nope" }),
      ]),
    );
    const report = readFlow(doc);
    const errors = report.issues.filter((issue) => issue.severity === "error");
    const warnings = report.issues.filter((issue) => issue.severity === "warning");
    expect(errors.map((issue) => issue.message).join("\n")).toContain('screen "Nowhere", which does not exist');
    expect(warnings.map((issue) => issue.message).join("\n")).toContain('state "nope"');
  });

  test("reports missing and duplicated starts", () => {
    const doc = createDoc();
    doc.root.push(screen("A"), screen("B"));
    expect(readFlow(doc).issues.map((issue) => issue.message).join("\n")).toContain("No start screen");

    doc.root[0].screen = { start: true };
    doc.root[1].screen = { start: true };
    const issues = readFlow(doc).issues.map((issue) => issue.message).join("\n");
    expect(issues).toContain("2 screens are marked as the start");
  });

  test("reports screens unreachable from the start", () => {
    const doc = createDoc();
    doc.root.push(screen("Start", { screen: { start: true } }), screen("Reached"), screen("Island"));
    doc.root[0].children.push(layer("Go", { screen: "Reached" }));
    const report = readFlow(doc);
    const messages = report.issues.map((issue) => issue.message);
    expect(messages.some((message) => message.includes('"Reached"') )).toBe(false);
    expect(messages.join("\n")).toContain('Screen "Island" is unreachable');
  });

  test("warns about links on layers outside any screen", () => {
    const doc = createDoc();
    doc.root.push(screen("A"), layer("Loose", { screen: "A" }));
    const report = readFlow(doc);
    expect(report.edges).toHaveLength(0);
    expect(report.issues.map((issue) => issue.message).join("\n")).toContain("outside any screen frame");
  });

  test("a self link is an edge like any other", () => {
    const doc = createDoc();
    doc.root.push(screen("Login", { screen: { start: true } }, [layer("Retry", { screen: "Login", state: "error" })]));
    doc.root.push(screen("Login error", { screen: { id: "Login", state: "error" } }));
    const report = readFlow(doc);
    expect(report.edges[0]).toMatchObject({ from: "Login", to: "Login", toState: "error" });
    expect(report.issues).toHaveLength(0);
  });

  test("counts screens, states, edges and issues", () => {
    expect(flowSummary(readFlow(appDoc()))).toEqual({ screens: 3, states: 4, edges: 3, issues: 0 });
  });
});

describe("navigation helpers", () => {
  test("findScreenFrame picks the state frame, else the first of the screen", () => {
    const doc = appDoc();
    expect(findScreenFrame(doc, "Login", "error")?.name).toBe("Login error");
    expect(findScreenFrame(doc, "Login")?.name).toBe("Login");
    expect(findScreenFrame(doc, "Home", "error")?.name).toBe("Home");
    expect(findScreenFrame(doc, "Missing")).toBeNull();
  });

  test("screenOfNode walks up to the root frame", () => {
    const doc = appDoc();
    expect(screenOfNode(doc, doc.root[0].children[1].id)).toBe("Login");
    expect(screenOfNode(doc, doc.root[0].id)).toBe("Login");
    doc.root.push(layer("Loose", { screen: "Login" }));
    expect(screenOfNode(doc, doc.root[4].id)).toBeNull();
  });
});

describe("exports", () => {
  test("mermaid has a node per screen and a labelled edge per link", () => {
    const mermaid = flowToMermaid(readFlow(appDoc()));
    expect(mermaid.split("\n")[0]).toBe("flowchart LR");
    expect(mermaid).toContain('s0["▶ Login<br/>default · error"]');
    expect(mermaid).toContain('s0 -->|"Submit"| s1');
    expect(mermaid).toContain('s0 -->|"Fail → error"| s0');
    expect(mermaid).toContain('s1 -->|"Open detail"| s2');
  });

  test("json carries the start, screens, states and links", () => {
    const json = flowToJson(readFlow(appDoc()));
    expect(json.start).toBe("Login");
    expect(json.screens.map((entry) => entry.id)).toEqual(["Login", "Home", "Detail"]);
    expect(json.screens[0].states.map((state) => state.name)).toEqual(["default", "error"]);
    expect(json.links.map((link) => `${link.from}->${link.to}${link.state ? `:${link.state}` : ""}`)).toEqual([
      "Login->Home",
      "Login->Login:error",
      "Home->Detail",
    ]);
  });
});

describe("layoutFlow", () => {
  test("puts connected screens on successive levels and keeps unreachable ones after", () => {
    const doc = appDoc();
    doc.root.push(screen("Island"));
    const graph = layoutFlow(readFlow(doc));
    const byId = new Map(graph.nodes.map((box) => [box.screen.id, box]));
    expect(byId.get("Login")?.level).toBe(0);
    expect(byId.get("Home")?.level).toBe(1);
    expect(byId.get("Island")?.level).toBe(3);
    expect(graph.width).toBeGreaterThan(0);
    expect(graph.height).toBeGreaterThan(0);
  });

  test("edges are cubic paths between node boxes, self links loop", () => {
    const graph = layoutFlow(readFlow(appDoc()));
    const normal = graph.edges.find((edge) => edge.edge.nodeName === "Submit")!;
    expect(normal.self).toBe(false);
    expect(normal.d.startsWith("M ")).toBe(true);
    expect(normal.d).toContain(" C ");
    const self = graph.edges.find((edge) => edge.edge.nodeName === "Fail")!;
    expect(self.self).toBe(true);
  });

  test("is deterministic", () => {
    const report = readFlow(appDoc());
    expect(layoutFlow(report)).toEqual(layoutFlow(report));
  });
});

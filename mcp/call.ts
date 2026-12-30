// Runs a tool.

import { designChecks, formatChecks } from "../src/core/checks/checks.ts";
import { addNode, createComponent, deleteNode, exportI18n, setToken, updateNode } from "../src/core/editing/edit.ts";
import { serializeDesign } from "../src/core/format/serialize.ts";
import { findNode } from "../src/core/design/model.ts";
import { base64Png, renderScreenPng } from "../src/exchange/raster/raster.ts";
import { expandHome } from "../workspace/paths.ts";
import { loadIcons } from "../workspace/icons.ts";
import { boolArg, numberArg } from "./args.ts";
import { describeNode, finishTask, formatTree, listTasks, round } from "./describe.ts";
import { assignPathIds, change, describeEditor, describeProjects, loadDesign } from "./design-source.ts";
import { exportFlow, exportMockImage, flowOverview, linkLayer, setScreen } from "./flow.ts";
import { checkForm, exportForm, importForm } from "./forms.ts";
import { linkRequirement, listRequirements, writeRequirements } from "./requirements.ts";
import { checkDesign, fitDocument, placeNode, stackFrame } from "./layout.ts";

export interface ToolOutput {
  text: string;
  image?: { data: string; mimeType: string };
}

export async function callWithContent(name: string, args: Record<string, unknown>): Promise<ToolOutput> {
  if (name === "render_png") {
    const doc = await loadDesign(args);
    await loadIcons(doc);
    const result = renderScreenPng(doc, {
      screen: args.screen === undefined || args.screen === "" ? undefined : String(args.screen),
      state: args.state === undefined || args.state === "" ? undefined : String(args.state),
      scale: numberArg(args.scale, 1),
      titles: boolArg(args.titles, false),
      padding: numberArg(args.padding, 0),
      gap: numberArg(args.gap, undefined),
      background: args.background === undefined ? undefined : String(args.background),
    });
    const out = typeof args.out === "string" && args.out.trim() ? expandHome(args.out.trim()) : null;
    if (out) await Bun.write(out, result.png);
    const target = [args.screen ? `screen "${String(args.screen)}"` : "all screens", args.state ? `state "${String(args.state)}"` : ""]
      .filter(Boolean)
      .join(" · ");
    const text = `rendered ${target} · ${result.width}×${result.height} px · ${result.frameCount} frame(s)${out ? ` · ${out}` : ""}`;
    return { text, image: { data: base64Png(result.png), mimeType: "image/png" } };
  }
  return { text: await call(name, args) };
}

export async function call(name: string, args: Record<string, unknown>): Promise<string> {
  switch (name) {
    case "editor_context":
      return describeEditor();
    case "design_list":
      return describeProjects();
    case "layout_compute":
      return formatTree(await loadDesign(args), args.node ? String(args.node) : undefined);
    case "layout_node":
      return describeNode(await loadDesign(args), String(args.id ?? ""));
    case "layout_check":
      return checkDesign(await loadDesign(args));
    case "layout_place":
      return change(args, (doc) =>
        placeNode(doc, {
          id: String(args.id ?? ""),
          x: args.x === undefined ? undefined : Number(args.x),
          y: args.y === undefined ? undefined : Number(args.y),
          width: args.width === undefined ? undefined : Number(args.width),
          height: args.height === undefined ? undefined : Number(args.height),
        }),
      );
    case "layout_stack":
      return change(args, (doc) =>
        stackFrame(doc, {
          id: String(args.id ?? ""),
          direction: String(args.direction ?? ""),
          gap: args.gap === undefined ? undefined : Number(args.gap),
          pad: args.pad === undefined ? undefined : Number(args.pad),
        }),
      );
    case "layout_fit":
      return fitDocument(await loadDesign(args), Number(args.width), Number(args.height));
    case "form_import":
      return importForm(args.uiSchema, args.dataSchema, args.name === undefined ? undefined : String(args.name));
    case "form_export":
      return exportForm(await loadDesign(args));
    case "form_check":
      return checkForm(args.uiSchema, args.dataSchema);
    case "flow_overview":
      return flowOverview(await loadDesign(args));
    case "flow_link":
      return change(args, (doc) =>
        linkLayer(doc, {
          id: String(args.id ?? ""),
          screen: String(args.screen ?? ""),
          state: args.state === undefined ? undefined : String(args.state),
          when: args.when === undefined ? undefined : String(args.when),
          add: args.add === true || args.add === "true",
        }),
      );
    case "flow_screen":
      return change(args, (doc) =>
        setScreen(doc, {
          id: String(args.id ?? ""),
          screen: args.screen === undefined ? undefined : String(args.screen),
          state: args.state === undefined ? undefined : String(args.state),
          start: args.start === undefined ? undefined : args.start === true || args.start === "true",
        }),
      );
    case "flow_export":
      return exportFlow(await loadDesign(args), String(args.format ?? "mermaid"));
    case "mock_export": {
      const doc = await loadDesign(args);
      await loadIcons(doc);
      return exportMockImage(doc, {
        screen: args.screen === undefined ? undefined : String(args.screen),
        state: args.state === undefined ? undefined : String(args.state),
        titles: args.titles === undefined ? undefined : args.titles === true || args.titles === "true",
      });
    }
    case "node_add":
      return change(args, (doc) => {
        const { node, parentId } = addNode(doc, args);
        const parentName = parentId ? (findNode(doc.root, parentId)?.name ?? parentId) : null;
        assignPathIds(doc);
        const where = parentName ? `inside ${parentName}` : "on the canvas";
        return [
          `Added ${node.type} "${node.name}" #${node.id} ${where} at ${round(node.x)}, ${round(node.y)} ${round(node.w)}×${round(node.h)}`,
          "",
          serializeDesign(doc),
        ].join("\n");
      });
    case "node_update":
      return change(args, (doc) => {
        const id = String(args.id ?? "");
        if (!id) throw new Error("id is required");
        const { node, changed } = updateNode(doc, id, args);
        return [
          changed.length > 0 ? `Updated "${node.name}" #${node.id}: ${changed.join(", ")}` : `"${node.name}" #${node.id} is unchanged`,
          "",
          serializeDesign(doc),
        ].join("\n");
      });
    case "node_delete":
      return change(args, (doc) => {
        const id = String(args.id ?? "");
        if (!id) throw new Error("id is required");
        const { node, layers } = deleteNode(doc, id);
        return [`Deleted ${node.type} "${node.name}" #${id}${layers > 1 ? ` (${layers} layers)` : ""}`, "", serializeDesign(doc)].join("\n");
      });
    case "token_set":
      return change(args, (doc) => {
        const result = setToken(doc, args.name, args.value, boolArg(args.remove, false));
        const message =
          result.value === null
            ? result.removed
              ? `Removed token ${result.name}`
              : `Token ${result.name} was not set`
            : `Token ${result.name} = ${result.value}`;
        return [message, "", serializeDesign(doc)].join("\n");
      });
    case "component_create":
      return change(args, (doc) => {
        const { node, name } = createComponent(doc, args);
        assignPathIds(doc);
        return [`Made "${node.name}" #${node.id} the component "${name}"`, "", serializeDesign(doc)].join("\n");
      });
    case "checks_run": {
      const doc = await loadDesign(args);
      const findings = designChecks(doc);
      return formatChecks(findings, { json: String(args.format ?? "text") === "json", ids: true });
    }
    case "i18n_export":
      return exportI18n(await loadDesign(args), String(args.format ?? "json"), args.language === undefined ? undefined : String(args.language));
    case "requirements_list":
      return listRequirements(await loadDesign(args), {
        path: args.path === undefined ? undefined : String(args.path),
        show: args.show === undefined ? undefined : String(args.show),
        search: args.search === undefined ? undefined : String(args.search),
      });
    case "requirement_link":
      return change(args, (doc) => {
        const message = linkRequirement(doc, { id: String(args.id ?? ""), ref: String(args.ref ?? "").trim(), isRemoved: boolArg(args.remove) });
        return [message, "", serializeDesign(doc)].join("\n");
      });
    case "requirement_add":
      return change(args, (doc) => [writeRequirements(doc, String(args.text ?? ""), String(args.group ?? "")), "", serializeDesign(doc)].join("\n"));
    case "agent_tasks":
      return listTasks(await loadDesign(args), args.path === undefined ? undefined : String(args.path));
    case "agent_task_done":
      return change(args, (doc) => finishTask(doc, String(args.id ?? "")));
    default:
      throw new Error(`unknown tool ${name}`);
  }
}

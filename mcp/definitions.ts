// The tools as an agent sees them: names, descriptions and inputs.

const DESIGN_INPUT = {
  design: {
    type: "string",
    description:
      "The .slate design source to work on. Pass this or `path`. Node ids are index paths in the tree (0, 0.1, 0.1.2) and stay stable while the structure does.",
  },
  path: { type: "string", description: "Path to a .slate file instead of inline `design`." },
};

const EDIT_INPUT = {
  ...DESIGN_INPUT,
  save: { type: "boolean", description: "With `path`: write the change to the file and only get a short confirmation back. An open editor shows it at once." },
};

export const TOOLS = [
  {
    name: "editor_context",
    description:
      'What the person has open in the Slate editor right now: the design file, the layers they selected and the ones they tagged as @1, @2, … Start here when they say "this screen", "the selected button" or "@2".',
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "design_list",
    description: "Every design project on this machine with the paths of its .slate files, the codebase it belongs to and how many tasks are open.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "layout_compute",
    description:
      "List all layers of a .slate design as a tree, each with its name, type, node id and resolved world-space rectangle (x, y, width, height). Use it to find the id of a layer by its name. Use this before writing markup or CSS to get exact positions instead of guessing, and after edits to see where things ended up. Stack layouts (row/column) are resolved for you.",
    inputSchema: {
      type: "object",
      properties: {
        ...DESIGN_INPUT,
        node: { type: "string", description: "Only this node id and its subtree." },
      },
    },
  },
  {
    name: "layout_node",
    description:
      "Inspect one node by id: type, name, local position and size, resolved world rectangle, stack settings, text properties and its direct children. Use after layout_compute narrowed something down.",
    inputSchema: {
      type: "object",
      properties: {
        ...DESIGN_INPUT,
        id: { type: "string", description: "Node id (from layout_compute)." },
      },
      required: ["id"],
    },
  },
  {
    name: "layout_check",
    description:
      "Lint the layout: children that overflow their frame (frames clip, so they get cut off), unknown @token references, empty sizes, and sibling overlaps (reported as warnings - they are often intentional layering). Use after placing or stacking things.",
    inputSchema: { type: "object", properties: { ...DESIGN_INPUT } },
  },
  {
    name: "layout_place",
    description:
      "Move or resize one node and get the updated design back. Coordinates are in the parent's space (x/y) and go through the same clamping as the editor (width/height at least 1). Use it to fix what layout_check reported.",
    inputSchema: {
      type: "object",
      properties: {
        ...EDIT_INPUT,
        id: { type: "string", description: "Node id to change." },
        x: { type: "number" },
        y: { type: "number" },
        width: { type: "number" },
        height: { type: "number" },
      },
      required: ["id"],
    },
  },
  {
    name: "layout_stack",
    description:
      "Turn a frame's children into a row or column stack (or back to free layout) and get the updated design back. Gap and padding default to the frame's current stack, else 12 and 16. Use it to make a frame lay out its content automatically.",
    inputSchema: {
      type: "object",
      properties: {
        ...EDIT_INPUT,
        id: { type: "string", description: "Frame id." },
        direction: { type: "string", enum: ["row", "column", "none"], description: "Stack direction, or none to unstack." },
        gap: { type: "number", minimum: 0 },
        pad: { type: "number", minimum: 0 },
      },
      required: ["id", "direction"],
    },
  },
  {
    name: "layout_fit",
    description:
      "Fit the whole design into a viewport of a given size (like a phone or a browser window) and report the zoom and pan a viewer would get, plus the world rectangle shown. Use it to judge whether a design reads at a target screen size.",
    inputSchema: {
      type: "object",
      properties: {
        ...DESIGN_INPUT,
        width: { type: "number", description: "Viewport width in px." },
        height: { type: "number", description: "Viewport height in px." },
      },
      required: ["width", "height"],
    },
  },
  {
    name: "form_import",
    description:
      "Turn a JSONForms ui schema (plus an optional data schema) into a .slate design: layouts become stack frames, controls become MUI-flavoured previews. Returns the design source and any issues. Use it to start a JSONForms design or to convert an existing ui schema - especially for MUI search forms. A server-driven module (a Categorization with the option variant navigation) becomes one linked screen per page.",
    inputSchema: {
      type: "object",
      properties: {
        uiSchema: {
          type: "object",
          description: "The JSONForms ui schema (one element or an array), or a whole { formatVersion, schema, uischema } module, as JSON or a JSON string.",
        },
        dataSchema: { type: "object", description: "Optional JSON schema of the form data - drives control inference and scope checks." },
        name: { type: "string", description: "Design name (default JSONForms)." },
      },
      required: ["uiSchema"],
    },
  },
  {
    name: "form_export",
    description:
      "Export the JSONForms ui schema from a .slate design and check it against the design's data schema. Bound layers become elements in tree order; unbound decoration is skipped. A server-driven module comes back whole, as { formatVersion, schema, uischema }. Use it to hand a design back to a React JSONForms app.",
    inputSchema: { type: "object", properties: { ...DESIGN_INPUT } },
  },
  {
    name: "form_check",
    description:
      "Check a JSONForms ui schema against an optional data schema: unknown scopes, controls without a scope, duplicate bindings, required properties without a control, empty layouts, bad Categorization children and rule conditions that do not resolve. For server-driven modules also routes without a page, columns and placeholders without a field, and resources without a link.",
    inputSchema: {
      type: "object",
      properties: {
        uiSchema: { type: "object", description: "The ui schema, as JSON or a JSON string." },
        dataSchema: { type: "object", description: "Optional data schema for scope checks." },
      },
      required: ["uiSchema"],
    },
  },
  {
    name: "flow_overview",
    description:
      "Read the app flow of a .slate design: every screen (a root frame) with its states, the links between screens, which screen is the start, and issues (dangling links, unknown target states, unreachable screens, missing start). Use it to understand an app's screens before changing navigation.",
    inputSchema: { type: "object", properties: { ...DESIGN_INPUT } },
  },
  {
    name: "flow_link",
    description:
      "Point a layer at a screen (and optionally one of its states) - the navigation a button triggers - and get the updated design back. The target must be an existing screen id from flow_overview. When the result depends on something, give every outcome its condition: the first call with `when`, the others with `when` and `add`.",
    inputSchema: {
      type: "object",
      properties: {
        ...EDIT_INPUT,
        id: { type: "string", description: "Node id of the layer carrying the link." },
        screen: { type: "string", description: "Target screen id." },
        state: { type: "string", description: "Optional target state." },
        when: { type: "string", description: 'Condition it leads there under, e.g. "the password is wrong".' },
        add: { type: "boolean", description: "Keep the outcomes the layer has and add this one." },
      },
      required: ["id", "screen"],
    },
  },
  {
    name: "flow_screen",
    description:
      'Set the screen id, state or start flag of a root frame and get the updated design back. Frames sharing a screen id are states of the same screen; an empty screen or state resets to the frame name and "default". Setting start clears the flag on other screens.',
    inputSchema: {
      type: "object",
      properties: {
        ...EDIT_INPUT,
        id: { type: "string", description: "Root frame node id." },
        screen: { type: "string", description: "Screen id (empty resets to the frame name)." },
        state: { type: "string", description: 'State name (empty or "default" resets it).' },
        start: { type: "boolean", description: "Mark as the app's start screen (or unmark)." },
      },
      required: ["id"],
    },
  },
  {
    name: "flow_export",
    description:
      "Export the app flow as a Mermaid flowchart (screens, states and labelled links), as JSON (screens, states, links with the layers that trigger them) or as a BPMN 2.0 process. Use it to drop the flow into docs, a PR description or a router skeleton.",
    inputSchema: {
      type: "object",
      properties: {
        ...DESIGN_INPUT,
        format: { type: "string", enum: ["mermaid", "json", "bpmn"], description: "Output format (default mermaid)." },
      },
    },
  },
  {
    name: "mock_export",
    description:
      "Export screens as an SVG image: every state of a screen is drawn next to each other with a title per state, or pass `state` for one. Returns SVG text you can save as .svg or rasterize to PNG. Use it to show a mock in docs or a PR, or to check how the states look side by side.",
    inputSchema: {
      type: "object",
      properties: {
        ...DESIGN_INPUT,
        screen: { type: "string", description: "Screen id (from flow_overview); every screen when omitted." },
        state: { type: "string", description: "Only this state of the screen." },
        titles: { type: "boolean", description: "Caption each frame (default true)." },
      },
    },
  },
  {
    name: "node_add",
    description:
      "Add a layer to the design and return the updated design: frame, rect, ellipse, text, icon or image, or a ready-made component id (button, input, card, dialog, ...). Put it inside a frame with `parent` or on the root canvas; x/y are in the parent space and default to 0, 0. Use layout_compute afterwards to see the resolved rectangles.",
    inputSchema: {
      type: "object",
      properties: {
        ...EDIT_INPUT,
        type: { type: "string", description: "frame, rect, ellipse, text, icon, image, or a component id such as button, input, card or dialog." },
        parent: { type: "string", description: "Parent node id; omit to add on the root canvas." },
        index: { type: "integer", description: "Position among the parent's children (default append)." },
        name: { type: "string" },
        x: { type: "number" },
        y: { type: "number" },
        width: { type: "number" },
        height: { type: "number" },
        fill: { type: "string", description: "Hex color, @token or none." },
        radius: { type: "number" },
        opacity: { type: "number", minimum: 0, maximum: 1 },
        visible: { type: "boolean" },
        text: { type: "string" },
        textColor: { type: "string" },
        fontSize: { type: "number" },
        fontWeight: { type: "number" },
        align: { type: "string", enum: ["left", "center", "right"] },
        border: { type: "object", description: "{ color, width } or null.", properties: { color: { type: "string" }, width: { type: "number" } } },
        shadow: { type: "object", description: "{ x, y, blur, spread, color }." },
        icon: { type: "string", description: 'Icon name or reference, e.g. "mui Home filled" or "mdi:home".' },
        component: { type: "string", description: "Component type override for this layer." },
        stack: { type: "object", description: "{ dir: row|column, gap, pad, wrap? }." },
        link: {
          type: "object",
          description: "{ screen, state?, when?, or?: [{ screen, state?, when? }] } navigation target; `when` is the condition, `or` the other outcomes.",
        },
        image: { type: "string", description: "Name of an embedded picture (image-data) to show." },
      },
      required: ["type"],
    },
  },
  {
    name: "node_update",
    description:
      "Change properties of one layer by id (name, position, size, fill, text, opacity, visibility, border, shadow, stack, link, icon, component or parent/index) and return the updated design. Pass fields at the top level or inside `patch`.",
    inputSchema: {
      type: "object",
      properties: {
        ...EDIT_INPUT,
        id: { type: "string", description: "Node id to update." },
        patch: { type: "object", description: "Fields to change; same keys as the top-level properties." },
        name: { type: "string" },
        x: { type: "number" },
        y: { type: "number" },
        width: { type: "number" },
        height: { type: "number" },
        fill: { type: "string" },
        background: { type: "string" },
        color: { type: "string" },
        radius: { type: "number" },
        opacity: { type: "number", minimum: 0, maximum: 1 },
        visible: { type: "boolean" },
        text: { type: "string" },
        textColor: { type: "string" },
        fontSize: { type: "number" },
        fontWeight: { type: "number" },
        align: { type: "string", enum: ["left", "center", "right"] },
        border: { type: "object", description: "{ color, width } or null." },
        shadow: { type: "object", description: "{ x, y, blur, spread, color } or null." },
        stack: { type: "object", description: "{ dir: row|column, gap, pad, wrap? } or null." },
        link: { type: "object", description: "{ screen, state?, when?, or?: [{ screen, state?, when? }] } or null. Replaces all outcomes." },
        icon: { type: "string", description: 'Icon reference, e.g. "mui Home filled" or "mdi:home".' },
        component: { type: "string" },
        parent: { type: "string", description: "Move into this parent node id (empty moves to the canvas root)." },
        index: { type: "integer", description: "Move to this child index." },
      },
      required: ["id"],
    },
  },
  {
    name: "node_delete",
    description: "Delete a layer by id, including its whole subtree, and return the updated design.",
    inputSchema: {
      type: "object",
      properties: {
        ...EDIT_INPUT,
        id: { type: "string", description: "Node id to delete." },
      },
      required: ["id"],
    },
  },
  {
    name: "token_set",
    description:
      "Set, change or remove (value null or remove true) a color token on the document and return the updated design. Layers can reference it as @name.",
    inputSchema: {
      type: "object",
      properties: {
        ...EDIT_INPUT,
        name: { type: "string", description: "Token name without the @ prefix." },
        value: { type: "string", description: "Color value such as #1976d2, or null to remove the token." },
        remove: { type: "boolean", description: "Remove the token instead of setting it." },
      },
      required: ["name"],
    },
  },
  {
    name: "component_create",
    description:
      "Make a layer a reusable component master and return the updated design. Pass the layer `id` (and optional `name`), or a layer spec with `type`/`parent` to create and mark it in one step. Copies can then reference the component by name.",
    inputSchema: {
      type: "object",
      properties: {
        ...EDIT_INPUT,
        id: { type: "string", description: "Existing layer to turn into a component." },
        name: { type: "string", description: "Component name (defaults to the layer name, made unique)." },
        parent: { type: "string", description: "For a new spec: parent frame id." },
        type: { type: "string", description: "For a new spec: layer type or component id." },
        width: { type: "number" },
        height: { type: "number" },
        x: { type: "number" },
        y: { type: "number" },
        fill: { type: "string" },
        text: { type: "string" },
        spec: { type: "object", description: "Optional node_add spec for creating the layer first." },
      },
    },
  },
  {
    name: "checks_run",
    description:
      "Run the editor's design checks on the design (contrast, cut-off text, small targets, viewport layouts, missing tokens, flow and library issues) and report errors and warnings. Return text or a JSON array.",
    inputSchema: {
      type: "object",
      properties: {
        ...DESIGN_INPUT,
        format: { type: "string", enum: ["text", "json"], description: "Report format (default text)." },
      },
    },
  },
  {
    name: "render_png",
    description:
      "Render a screen, a state or the whole design to a PNG image (returned as MCP image content and optionally saved with `out`). Uses the same mock sheet layout as mock_export; defaults to no title and no padding.",
    inputSchema: {
      type: "object",
      properties: {
        ...DESIGN_INPUT,
        screen: { type: "string", description: "Screen id; every screen when omitted." },
        state: { type: "string", description: "Only this state of the screen." },
        scale: { type: "number", description: "Integer scale 1-4 (default 1)." },
        titles: { type: "boolean", description: "Caption each frame (default false)." },
        padding: { type: "number", description: "Outer padding in px (default 0)." },
        gap: { type: "number", description: "Gap between frames in px." },
        background: { type: "string", description: "Canvas background color." },
        out: { type: "string", description: "Optional file path to write the PNG to as well." },
      },
    },
  },
  {
    name: "i18n_export",
    description:
      "Export the texts of the design in one language, by message key, as messages.json for React or messages.properties for Java/Tabris. Returns the file content.",
    inputSchema: {
      type: "object",
      properties: {
        ...DESIGN_INPUT,
        format: { type: "string", enum: ["json", "properties"], description: "Output format (default json)." },
        language: { type: "string", description: "Language such as de; the one the design is written in when left out." },
      },
    },
  },
  {
    name: "requirements_list",
    description:
      "What the design has to do and which layers cover it: requirements written in the design, and the epics, stories and pages its project tracks in Jira and Confluence. Pass the design as `path`: with inline `design` only what is written in it is known.",
    inputSchema: {
      type: "object",
      properties: {
        ...DESIGN_INPUT,
        show: { type: "string", enum: ["all", "open", "designed"], description: "Only those no layer covers yet (open), or only the others (default all)." },
        search: { type: "string", description: "Only those with all of these words in the key or title." },
      },
    },
  },
  {
    name: "requirement_link",
    description:
      "Say that a layer covers a requirement, a Jira issue or a Confluence page. Link the smallest layer that does the job, or the frame when the whole screen does.",
    inputSchema: {
      type: "object",
      properties: {
        ...EDIT_INPUT,
        id: { type: "string", description: "Node id of the layer, or its name when only one layer is called that." },
        ref: { type: "string", description: "R-1 of the design, a Jira key such as SHOP-12, page:<id>#<number>, or a link to an issue or page." },
        remove: { type: "boolean", description: "Take the link away instead." },
      },
      required: ["id", "ref"],
    },
  },
  {
    name: "requirement_add",
    description:
      "Write requirements into the design, one per line. Use it for what is in no Jira issue; link existing issues with requirement_link instead of copying them.",
    inputSchema: {
      type: "object",
      properties: {
        ...EDIT_INPUT,
        text: { type: "string", description: "One requirement per line. A Markdown heading names the group of the lines below it." },
        group: { type: "string", description: "Group for lines without a heading." },
      },
      required: ["text"],
    },
  },
  {
    name: "agent_tasks",
    description:
      "List the tasks a person left on layers in the design editor: what to do, and for each layer its node id, path, screen, size, the code it was drawn from and its .slate source. Start here when asked to work on the tasks of a design.",
    inputSchema: { type: "object", properties: { ...DESIGN_INPUT } },
  },
  {
    name: "agent_task_done",
    description: "Remove the task from a layer once it is done and get the updated design back.",
    inputSchema: {
      type: "object",
      properties: { ...EDIT_INPUT, id: { type: "string", description: "Node id from agent_tasks." } },
      required: ["id"],
    },
  },
];

export const INSTRUCTIONS = `Slate designs are text files (.slate) that hold screens of an app. Use editor_context to see what the person is looking at and agent_tasks for the work they left on layers. requirements_list tells what the design has to do and what is not designed yet; when you design something for a Jira issue, link the layer to its key with requirement_link. Change designs with \`path\` and \`save: true\`, check them with layout_check, and call agent_task_done for every finished task.`;

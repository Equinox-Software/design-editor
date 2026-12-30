// What a tool for agents is.

export type Args = Record<string, unknown>;

export interface ToolOutput {
  text: string;
  image?: { data: string; mimeType: string };
}

export interface InputSchema {
  type: "object";
  properties: Record<string, object | undefined>;
  required?: string[];
}

/** Its name, description and input are all an agent sees of it. */
export interface Tool {
  name: string;
  description: string;
  inputSchema: InputSchema;
  run(args: Args): Promise<string | ToolOutput>;
}

export const DESIGN_INPUT = {
  design: {
    type: "string",
    description:
      "The .slate design source to work on. Pass this or `path`. Node ids are index paths in the tree (0, 0.1, 0.1.2) and stay stable while the structure does.",
  },
  path: { type: "string", description: "Path to a .slate file instead of inline `design`." },
};

export const EDIT_INPUT = {
  ...DESIGN_INPUT,
  save: { type: "boolean", description: "With `path`: write the change to the file and only get a short confirmation back. An open editor shows it at once." },
};

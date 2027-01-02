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
  /** Tells an agent how to ask for less when the answer is too long. */
  shorter?: string;
  /** Its answer is the content of a file, which nobody can use in part. */
  isWhole?: boolean;
  run(args: Args): Promise<string | ToolOutput>;
}

export const DESIGN_INPUT = {
  design: {
    type: "string",
    description: "The .slate source, or pass `path`.",
  },
  path: { type: "string", description: "Path of a .slate file." },
};

export const EDIT_INPUT = {
  ...DESIGN_INPUT,
  save: { type: "boolean", description: "With `path`: write the change to the file." },
};

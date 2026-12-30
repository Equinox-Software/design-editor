// Tells an agent what is wrong with its arguments, instead of ignoring a name it made up.

export interface InputSchema {
  properties: Record<string, object | undefined>;
  required?: string[];
}

export function problemWith(args: Record<string, unknown>, { properties, required = [] }: InputSchema): string | null {
  const names = Object.keys(properties);
  const unknown = Object.keys(args).filter((name) => !names.includes(name));
  if (unknown.length > 0) return `there is no argument ${unknown.map((name) => `"${name}"`).join(", ")}; this tool takes ${names.join(", ") || "none"}`;
  const missing = required.filter((name) => args[name] === undefined || args[name] === "");
  if (missing.length > 0) return `missing ${missing.map((name) => `"${name}"`).join(", ")}`;
  for (const [name, value] of Object.entries(args)) {
    const { enum: allowed } = (properties[name] ?? {}) as { enum?: unknown[] };
    if (allowed && value !== undefined && !allowed.includes(value)) return `"${name}" is ${JSON.stringify(value)}, but must be one of ${allowed.join(", ")}`;
  }
  return null;
}

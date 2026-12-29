// Data schemas: finding what a scope points at and naming it.

type JsonSchema = Record<string, unknown>;

export function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

// ------------------------------------------------------------ schema access

function pointer(root: unknown, path: string): unknown {
  let current: unknown = root;
  for (const raw of path.split("/").slice(1)) {
    const key = raw.replace(/~1/g, "/").replace(/~0/g, "~");
    if (Array.isArray(current)) current = current[Number(key)];
    else if (isObject(current)) current = current[key];
    else return undefined;
  }
  return current;
}

/** Follows local `$ref`s (#/$defs/...), guarding against cycles. */
export function resolveRef(root: unknown, schema: unknown, seen = new Set<string>()): JsonSchema | undefined {
  let current = schema;
  while (isObject(current) && typeof current.$ref === "string" && current.$ref.startsWith("#")) {
    const ref = current.$ref;
    if (seen.has(ref)) return undefined;
    seen.add(ref);
    current = pointer(root, ref.slice(1));
  }
  return isObject(current) ? current : undefined;
}

export interface ScopeInfo {
  schema?: JsonSchema;
  /** Object schema that declares the scoped property (for `required`). */
  parent?: JsonSchema;
  /** Last pointer segment, e.g. "city" or "items". */
  key?: string;
}

/** Resolves a JSONForms scope ("#/properties/city") against a data schema. */
export function scopeInfo(dataSchema: unknown, scope: string | undefined): ScopeInfo {
  if (!scope || !scope.startsWith("#")) return {};
  const segments = scope
    .slice(1)
    .split("/")
    .filter((segment) => segment !== "")
    .map((segment) => segment.replace(/~1/g, "/").replace(/~0/g, "~"));
  let current = resolveRef(dataSchema, dataSchema);
  let parent: JsonSchema | undefined;
  let key: string | undefined;

  for (let index = 0; index < segments.length; index += 1) {
    if (!current) return {};
    const segment = segments[index];
    if (segment === "properties") {
      const name = segments[index + 1];
      if (name === undefined) {
        parent = current;
        key = segment;
        current = undefined;
        break;
      }
      parent = current;
      key = name;
      const properties = isObject(current.properties) ? current.properties : undefined;
      current = resolveRef(dataSchema, properties?.[name]);
      index += 1;
    } else if (segment === "items") {
      parent = current;
      key = "items";
      current = resolveRef(dataSchema, current.items);
    } else {
      parent = current;
      key = segment;
      current = resolveRef(dataSchema, current[segment]);
    }
  }
  return { schema: current, parent, key };
}

export function resolveScope(dataSchema: unknown, scope: string | undefined): JsonSchema | undefined {
  return scopeInfo(dataSchema, scope).schema;
}

/** Every property scope in a data schema, for scope pickers. */
export function propertyScopes(schema: unknown, prefix = "#", seen = new Set<unknown>(), root: unknown = schema): string[] {
  const resolved = resolveRef(root, schema);
  if (!resolved || seen.has(resolved)) return [];
  // A copy per branch: the same $ref may appear in several places and must
  // still list its scopes under each of them (only a cycle stops the walk).
  const nextSeen = new Set(seen).add(resolved);
  const out: string[] = [];
  if (isObject(resolved.properties)) {
    for (const [name, child] of Object.entries(resolved.properties)) {
      const scope = `${prefix}/properties/${name}`;
      out.push(scope, ...propertyScopes(child, scope, nextSeen, root));
    }
  }
  if (resolved.items !== undefined) out.push(`${prefix}/items`, ...propertyScopes(resolved.items, `${prefix}/items`, nextSeen, root));
  return out;
}

export function choicesOf(schema: JsonSchema | undefined): string[] {
  if (!schema) return [];
  if (Array.isArray(schema.enum)) return schema.enum.map((value) => String(value));
  const variants = Array.isArray(schema.oneOf) ? schema.oneOf : Array.isArray(schema.anyOf) ? schema.anyOf : [];
  return variants
    .map((variant) => {
      if (!isObject(variant)) return String(variant);
      if (typeof variant.title === "string") return variant.title;
      if (variant.const !== undefined) return String(variant.const);
      if (Array.isArray(variant.enum)) return String(variant.enum[0]);
      return "";
    })
    .filter((choice) => choice !== "");
}

/** "onlyOpen" -> "Only open", for controls without a title or label. */
export function humanize(key: string): string {
  const words = key
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim()
    .toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function scopeTail(scope: string | undefined): string {
  if (!scope) return "";
  const segments = scope.split("/").filter(Boolean);
  const last = segments[segments.length - 1] ?? "";
  return humanize(last);
}

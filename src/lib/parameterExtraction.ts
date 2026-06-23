import {
  InitialConfig,
  ParameterLevel,
  ParameterRow,
  ParameterSource,
  ParameterType
} from "../types";

const preferenceKey = "jmeter-generator-parameter-preferences";

interface ParameterPreference {
  type: ParameterType;
  level: ParameterLevel;
  cliEnabled: boolean;
}

export function buildFullUrl(config: InitialConfig): URL {
  const trimmed = config.targetUrl.trim();
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `${config.protocol}://${trimmed}`;
  return new URL(withProtocol);
}

export function sanitizeParameterName(path: string): string {
  return path
    .replace(/\[(\d+)\]/g, "_$1")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .replace(/^(\d)/, "p_$1")
    || "parameter";
}

export function inferType(value: unknown, explicitFormat?: "json" | "xml" | "text"): ParameterType {
  if (explicitFormat === "xml") return "xml";
  if (explicitFormat === "json" && typeof value === "object" && value !== null) return "json";
  if (typeof value === "number") return "number";
  if (typeof value === "boolean") return "boolean";
  const text = String(value ?? "");
  if (/^-?\d+(\.\d+)?$/.test(text)) return "number";
  if (/^(true|false)$/i.test(text)) return "boolean";
  if (/^\d{4}-\d{2}-\d{2}(T|\s)?/.test(text)) return "date";
  return "string";
}

export function suggestLevel(path: string, value: unknown, source: ParameterSource): ParameterLevel {
  const lowerPath = path.toLowerCase();
  const text = String(value ?? "");

  if (source === "auth") return "environment";
  if (source === "header" && /(authorization|token|api[_-]?key|secret|cookie)/.test(lowerPath)) {
    return "environment";
  }
  if (source === "query" && /(token|api[_-]?key|secret|tenant|clientid|client_id|host)/.test(lowerPath)) {
    return "environment";
  }
  if (/(token|secret|api[_-]?key|authorization|password)/.test(lowerPath)) return "environment";
  if (/^[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(text)) {
    return "dynamic";
  }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(text)) return "dynamic";
  if (/^\d{10,}$/.test(text)) return "csv";
  if (/^[0-3]$/.test(text) || text === "") return "fixed";
  if (source === "body") return "command";
  return "command";
}

export function readPreferences(): Record<string, ParameterPreference> {
  if (typeof localStorage === "undefined") return {};
  try {
    return JSON.parse(localStorage.getItem(preferenceKey) || "{}") as Record<string, ParameterPreference>;
  } catch {
    return {};
  }
}

export function savePreferences(parameters: ParameterRow[]): void {
  if (typeof localStorage === "undefined") return;
  const existing = readPreferences();
  const next = { ...existing };
  for (const parameter of parameters) {
    const pathParts = parameter.path.split(".");
    const lastPart = pathParts[pathParts.length - 1]?.replace(/\[\d+\]/g, "") || parameter.name;
    next[parameter.path] = {
      type: parameter.type,
      level: parameter.level,
      cliEnabled: parameter.cliEnabled
    };
    next[lastPart] = {
      type: parameter.type,
      level: parameter.level,
      cliEnabled: parameter.cliEnabled
    };
  }
  localStorage.setItem(preferenceKey, JSON.stringify(next));
}

function preferenceFor(path: string, preferences: Record<string, ParameterPreference>): ParameterPreference | undefined {
  const pathParts = path.split(".");
  const lastPart = pathParts[pathParts.length - 1]?.replace(/\[\d+\]/g, "");
  return preferences[path] || (lastPart ? preferences[lastPart] : undefined);
}

function makeParameter(path: string, source: ParameterSource, value: unknown, preferences: Record<string, ParameterPreference>): ParameterRow {
  const preferred = preferenceFor(path, preferences);
  const level = preferred?.level ?? suggestLevel(path, value, source);
  return {
    id: cryptoId(),
    name: sanitizeParameterName(path),
    path,
    source,
    value: value == null ? "" : String(value),
    type: preferred?.type ?? inferType(value),
    level,
    cliEnabled: preferred?.cliEnabled ?? ["environment", "command", "enum"].includes(level),
    range: {},
    dynamicFunction: level === "dynamic" ? inferDynamicFunction(path, value) : undefined
  };
}

function inferDynamicFunction(path: string, value: unknown) {
  const text = String(value ?? "");
  if (/uuid|id$/i.test(path) && /^[a-f0-9-]{20,}$/i.test(text)) return "uuid" as const;
  if (/date|time/i.test(path)) return "time" as const;
  return "random" as const;
}

export function extractParameters(config: InitialConfig): ParameterRow[] {
  const preferences = readPreferences();
  const rows: ParameterRow[] = [];
  const seen = new Map<string, number>();

  const push = (path: string, source: ParameterSource, value: unknown) => {
    const row = makeParameter(path, source, value, preferences);
    const count = seen.get(row.name) ?? 0;
    seen.set(row.name, count + 1);
    if (count > 0) row.name = `${row.name}_${count + 1}`;
    rows.push(row);
  };

  try {
    const url = buildFullUrl(config);
    url.searchParams.forEach((value, key) => push(`query.${key}`, "query", value));
  } catch {
    // Validation handles malformed URLs in the UI.
  }

  config.headers
    .filter((header) => header.key.trim())
    .forEach((header) => push(`headers.${header.key.trim()}`, "header", header.value));

  if (config.auth.enabled) {
    push("auth.username", "auth", config.auth.username);
    push("auth.password", "auth", config.auth.password);
  }

  const payload = config.payload.trim();
  if (!payload) return rows;

  if (config.payloadFormat === "json") {
    try {
      const parsed = JSON.parse(payload);
      collectJsonLeaves(parsed, "body", push);
      return rows;
    } catch {
      push("body.raw", "body", payload);
      return rows;
    }
  }

  if (config.payloadFormat === "xml") {
    const xmlLeaves = extractXmlLeaves(payload);
    if (xmlLeaves.length > 0) {
      xmlLeaves.forEach((leaf) => push(`body.${leaf.path}`, "body", leaf.value));
    } else {
      push("body.raw", "body", payload);
    }
    return rows;
  }

  push("body.raw", "body", payload);
  return rows;
}

function collectJsonLeaves(value: unknown, path: string, push: (path: string, source: ParameterSource, value: unknown) => void): void {
  if (Array.isArray(value)) {
    if (value.length === 0) {
      push(path, "body", "[]");
      return;
    }
    value.forEach((item, index) => collectJsonLeaves(item, `${path}[${index}]`, push));
    return;
  }
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>);
    if (entries.length === 0) {
      push(path, "body", "{}");
      return;
    }
    entries.forEach(([key, child]) => collectJsonLeaves(child, `${path}.${key}`, push));
    return;
  }
  push(path, "body", value);
}

export function extractXmlLeaves(xml: string): Array<{ path: string; value: string }> {
  if (typeof DOMParser !== "undefined") {
    const doc = new DOMParser().parseFromString(xml, "application/xml");
    if (doc.querySelector("parsererror")) return fallbackXmlLeaves(xml);
    const leaves: Array<{ path: string; value: string }> = [];
    const visit = (element: Element, path: string) => {
      const children = Array.from(element.children);
      if (children.length === 0) {
        leaves.push({ path, value: element.textContent ?? "" });
        return;
      }
      children.forEach((child) => visit(child, `${path}.${child.tagName}`));
    };
    if (doc.documentElement) visit(doc.documentElement, doc.documentElement.tagName);
    return leaves;
  }
  return fallbackXmlLeaves(xml);
}

function fallbackXmlLeaves(xml: string): Array<{ path: string; value: string }> {
  const leaves: Array<{ path: string; value: string }> = [];
  const leafRegex = /<([A-Za-z_][\w:.-]*)\b[^>]*>([^<]*)<\/\1>/g;
  let match: RegExpExecArray | null;
  while ((match = leafRegex.exec(xml)) !== null) {
    leaves.push({ path: match[1], value: match[2].trim() });
  }
  return leaves;
}

export function cryptoId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return Math.random().toString(36).slice(2, 10);
}

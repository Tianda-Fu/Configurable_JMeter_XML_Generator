import { describe, expect, it } from "vitest";
import { extractParameters, sanitizeParameterName, suggestLevel } from "./parameterExtraction";
import { InitialConfig } from "../types";

const baseConfig: InitialConfig = {
  protocol: "https",
  targetUrl: "api.example.com/orders?api_key=secret&tenant=west",
  method: "POST",
  headers: [{ id: "1", key: "Authorization", value: "Bearer token" }],
  payloadFormat: "json",
  payload: JSON.stringify({
    orderId: "12345",
    amount: 12.5,
    transactionTime: "2026-06-23T10:00:00Z",
    items: [{ id: "sku-1" }]
  }),
  auth: { enabled: true, username: "demo", password: "pass" }
};

describe("parameter extraction", () => {
  it("extracts URL, header, auth, and JSON leaf parameters", () => {
    const rows = extractParameters(baseConfig);
    expect(rows.map((row) => row.path)).toContain("query.api_key");
    expect(rows.map((row) => row.path)).toContain("headers.Authorization");
    expect(rows.map((row) => row.path)).toContain("auth.password");
    expect(rows.map((row) => row.path)).toContain("body.items[0].id");
    expect(rows.find((row) => row.path === "body.amount")?.type).toBe("number");
  });

  it("suggests environment and dynamic levels from source and value patterns", () => {
    expect(suggestLevel("headers.Authorization", "Bearer abc", "header")).toBe("environment");
    expect(suggestLevel("body.transactionTime", "2026-06-23T10:00:00Z", "body")).toBe("dynamic");
  });

  it("sanitizes parameter names for JMeter variables", () => {
    expect(sanitizeParameterName("body.items[0].id")).toBe("body_items_0_id");
    expect(sanitizeParameterName("query.123")).toBe("query_123");
  });
});

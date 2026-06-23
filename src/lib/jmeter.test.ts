import { describe, expect, it } from "vitest";
import { buildCommand, generateJmx, jmeterExpression, renderPayload } from "./jmeter";
import { GeneratorState } from "../types";
import { extractParameters } from "./parameterExtraction";

function sampleState(): GeneratorState {
  const config = {
    protocol: "https" as const,
    targetUrl: "api.example.com/orders?tenant=west",
    method: "POST" as const,
    headers: [{ id: "1", key: "Content-Type", value: "application/json" }],
    payloadFormat: "json" as const,
    payload: JSON.stringify({ orderId: "abc", amount: 10 }),
    auth: { enabled: true, username: "user", password: "secret" }
  };
  const parameters = extractParameters(config).map((parameter) =>
    parameter.path === "body.amount"
      ? { ...parameter, level: "csv" as const, cliEnabled: false }
      : parameter
  );
  return {
    config,
    parameters,
    csvFileName: "orders.csv",
    testSettings: [
      { key: "threads", label: "Threads", value: "10", parameterized: true },
      { key: "rampUp", label: "Ramp-up", value: "30", parameterized: true },
      { key: "loops", label: "Loops", value: "1", parameterized: false },
      { key: "startupDelay", label: "Startup delay", value: "0", parameterized: false },
      { key: "duration", label: "Duration", value: "", parameterized: false }
    ],
    assertions: [
      {
        id: "a1",
        type: "responseCode",
        enabled: true,
        name: "Status is 200",
        fieldA: "200",
        fieldB: "",
        matchType: "equals"
      }
    ]
  };
}

describe("jmeter generation", () => {
  it("builds command-line JMeter properties", () => {
    const command = buildCommand(sampleState());
    expect(command).toContain("-Jthreads=10");
    expect(command).toContain("-JrampUp=30");
    expect(command).toContain("-Jquery_tenant=west");
  });

  it("renders expressions for CSV and command parameters", () => {
    const state = sampleState();
    const csvParameter = state.parameters.find((parameter) => parameter.path === "body.amount")!;
    const commandParameter = state.parameters.find((parameter) => parameter.path === "query.tenant")!;
    expect(jmeterExpression(csvParameter)).toBe("${body_amount}");
    expect(jmeterExpression(commandParameter)).toBe("${__P(query_tenant,west)}");
  });

  it("generates a complete JMeter plan with request, auth, CSV, and assertion nodes", () => {
    const xml = generateJmx(sampleState());
    expect(xml).toContain("<jmeterTestPlan");
    expect(xml).toContain("<ThreadGroup");
    expect(xml).toContain("<HTTPSamplerProxy");
    expect(xml).toContain("<AuthManager");
    expect(xml).toContain("<CSVDataSet");
    expect(xml).toContain("<ResponseAssertion");
  });

  it("renders payload replacements", () => {
    const state = sampleState();
    const body = renderPayload(state.config, state.parameters);
    expect(body).toContain("${body_amount}");
    expect(body).toContain("${__P(body_orderId,abc)}");
  });
});

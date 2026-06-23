export type Protocol = "http" | "https";
export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
export type PayloadFormat = "json" | "xml" | "text";
export type ParameterType = "string" | "number" | "boolean" | "date" | "json" | "xml";
export type ParameterLevel = "fixed" | "environment" | "command" | "csv" | "dynamic" | "enum";
export type DynamicFunction = "time" | "random" | "uuid";
export type ParameterSource = "query" | "header" | "auth" | "body" | "test";

export interface HeaderRow {
  id: string;
  key: string;
  value: string;
}

export interface AuthConfig {
  enabled: boolean;
  username: string;
  password: string;
}

export interface InitialConfig {
  protocol: Protocol;
  targetUrl: string;
  method: HttpMethod;
  headers: HeaderRow[];
  payloadFormat: PayloadFormat;
  payload: string;
  auth: AuthConfig;
}

export interface ParameterRange {
  min?: string;
  max?: string;
  enumValues?: string;
}

export interface ParameterRow {
  id: string;
  name: string;
  path: string;
  source: ParameterSource;
  value: string;
  type: ParameterType;
  level: ParameterLevel;
  cliEnabled: boolean;
  range: ParameterRange;
  dynamicFunction?: DynamicFunction;
}

export interface TestSetting {
  key: "threads" | "rampUp" | "loops" | "startupDelay" | "duration";
  label: string;
  value: string;
  parameterized: boolean;
}

export type AssertionType = "responseCode" | "responseText" | "jsonPath" | "xpath" | "responseTime";

export interface AssertionRow {
  id: string;
  type: AssertionType;
  enabled: boolean;
  name: string;
  fieldA: string;
  fieldB: string;
  matchType: "equals" | "contains" | "matches" | "notContains";
}

export interface GeneratorState {
  config: InitialConfig;
  parameters: ParameterRow[];
  testSettings: TestSetting[];
  assertions: AssertionRow[];
  csvFileName: string;
}

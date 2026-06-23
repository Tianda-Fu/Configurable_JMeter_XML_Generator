import { ChangeEvent, DragEvent, useMemo, useState } from "react";
import {
  AssertionRow,
  AssertionType,
  GeneratorState,
  HeaderRow,
  InitialConfig,
  ParameterLevel,
  ParameterRow,
  ParameterType,
  TestSetting
} from "./types";
import { cryptoId, extractParameters, savePreferences } from "./lib/parameterExtraction";
import { buildCommand, generateJmx } from "./lib/jmeter";

const methods = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;
const parameterTypes: ParameterType[] = ["string", "number", "boolean", "date", "json", "xml"];
const parameterLevels: Array<{ value: ParameterLevel; label: string }> = [
  { value: "fixed", label: "Fixed Value" },
  { value: "environment", label: "Environment Variable" },
  { value: "command", label: "Command-line Parameter" },
  { value: "csv", label: "CSV Data Parameter" },
  { value: "dynamic", label: "Dynamic Function Parameter" },
  { value: "enum", label: "Enum Parameter" }
];
const assertionTypes: Array<{ value: AssertionType; label: string }> = [
  { value: "responseCode", label: "Response Code" },
  { value: "responseText", label: "Response Text" },
  { value: "jsonPath", label: "JSON Path" },
  { value: "xpath", label: "XPath" },
  { value: "responseTime", label: "Response Time" }
];

const defaultConfig: InitialConfig = {
  protocol: "https",
  targetUrl: "",
  method: "POST",
  headers: [
    { id: cryptoId(), key: "Content-Type", value: "application/json" }
  ],
  payloadFormat: "json",
  payload: '{\n  "orderId": "ORD-1001",\n  "amount": 25.5,\n  "transactionTime": "2026-06-23T10:00:00Z"\n}',
  auth: { enabled: false, username: "", password: "" }
};

const defaultTestSettings: TestSetting[] = [
  { key: "threads", label: "Threads", value: "10", parameterized: true },
  { key: "rampUp", label: "Ramp-up seconds", value: "30", parameterized: true },
  { key: "loops", label: "Loop count", value: "1", parameterized: false },
  { key: "startupDelay", label: "Startup delay", value: "0", parameterized: false },
  { key: "duration", label: "Duration seconds", value: "", parameterized: false }
];

const stepLabels = ["Initial Setup", "Parameters", "Test & Assertions", "Generate"];

export default function App() {
  const [step, setStep] = useState(0);
  const [config, setConfig] = useState<InitialConfig>(defaultConfig);
  const [parameters, setParameters] = useState<ParameterRow[]>([]);
  const [testSettings, setTestSettings] = useState<TestSetting[]>(defaultTestSettings);
  const [assertions, setAssertions] = useState<AssertionRow[]>([newAssertion("responseCode")]);
  const [csvFileName, setCsvFileName] = useState("data.csv");
  const [errors, setErrors] = useState<string[]>([]);
  const [draggedAssertionId, setDraggedAssertionId] = useState<string | null>(null);
  const [commandOverride, setCommandOverride] = useState("");
  const state: GeneratorState = { config, parameters, testSettings, assertions, csvFileName };
  const generatedXml = useMemo(() => {
    try {
      return step === 3 ? generateJmx(state) : "";
    } catch {
      return "";
    }
  }, [step, config, parameters, testSettings, assertions, csvFileName]);
  const generatedCommand = useMemo(() => buildCommand(state), [config, parameters, testSettings, assertions, csvFileName]);

  function validateInitialSetup() {
    const nextErrors: string[] = [];
    if (!config.targetUrl.trim()) {
      nextErrors.push("Target API URL is required.");
    } else {
      try {
        const raw = config.targetUrl.trim();
        const withProtocol = /^https?:\/\//i.test(raw) ? raw : `${config.protocol}://${raw}`;
        const url = new URL(withProtocol);
        if (!url.hostname) nextErrors.push("Target API URL must include a host.");
      } catch {
        nextErrors.push("Target API URL is not valid.");
      }
    }
    config.headers.forEach((header, index) => {
      if (!header.key.trim() && header.value.trim()) nextErrors.push(`Header ${index + 1} has a value but no key.`);
    });
    if (config.auth.enabled && (!config.auth.username.trim() || !config.auth.password)) {
      nextErrors.push("Basic Auth requires both username and password.");
    }
    setErrors(nextErrors);
    return nextErrors.length === 0;
  }

  function confirmInitialSetup() {
    if (!validateInitialSetup()) return;
    setParameters(extractParameters(config));
    setStep(1);
  }

  function goToGenerate() {
    savePreferences(parameters);
    setCommandOverride(generatedCommand);
    setStep(3);
  }

  function downloadJmx() {
    const blob = new Blob([generatedXml], { type: "application/xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "generated-plan.jmx";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  function exportConfig() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "jmeter-generator-config.json";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  function importConfig(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    file.text().then((text) => {
      try {
        const imported = JSON.parse(text) as GeneratorState;
        setConfig(imported.config);
        setParameters(imported.parameters || []);
        setTestSettings(imported.testSettings || defaultTestSettings);
        setAssertions(imported.assertions || []);
        setCsvFileName(imported.csvFileName || "data.csv");
        setErrors(["Configuration imported. Review credentials before sharing this browser session."]);
      } catch {
        setErrors(["The selected file is not a valid generator configuration."]);
      }
    });
  }

  return (
    <main className="app-shell">
      <aside className="sidebar" aria-label="Workflow steps">
        <div>
          <p className="eyebrow">Static JMeter Builder</p>
          <h1>JMeter XML Generator</h1>
        </div>
        <nav className="steps">
          {stepLabels.map((label, index) => (
            <button
              className={index === step ? "step active" : index < step ? "step done" : "step"}
              key={label}
              onClick={() => index <= step && setStep(index)}
              disabled={index > step}
            >
              <span>{index + 1}</span>
              {label}
            </button>
          ))}
        </nav>
      </aside>

      <section className="workspace">
        {errors.length > 0 && (
          <div className={errors.length === 1 && errors[0].startsWith("Configuration imported") ? "notice" : "error-list"}>
            {errors.map((error) => <p key={error}>{error}</p>)}
          </div>
        )}

        {step === 0 && (
          <section className="panel">
            <div className="panel-heading">
              <div>
                <p className="eyebrow">Step 1</p>
                <h2>Initial Setup</h2>
              </div>
              <button className="primary" onClick={confirmInitialSetup}>Confirm</button>
            </div>

            <div className="grid two">
              <label>
                Protocol
                <select value={config.protocol} onChange={(event) => setConfig({ ...config, protocol: event.target.value as InitialConfig["protocol"] })}>
                  <option value="https">HTTPS</option>
                  <option value="http">HTTP</option>
                </select>
              </label>
              <label>
                Method
                <select value={config.method} onChange={(event) => setConfig({ ...config, method: event.target.value as InitialConfig["method"] })}>
                  {methods.map((method) => <option key={method}>{method}</option>)}
                </select>
              </label>
            </div>

            <label>
              Target API URL
              <input
                placeholder="api.example.com/v1/orders?tenant=west"
                value={config.targetUrl}
                onChange={(event) => setConfig({ ...config, targetUrl: event.target.value })}
              />
            </label>

            <div className="section-title">
              <h3>Headers</h3>
              <button className="secondary" onClick={() => setConfig({ ...config, headers: [...config.headers, { id: cryptoId(), key: "", value: "" }] })}>Add Header</button>
            </div>
            <div className="rows">
              {config.headers.map((header) => (
                <div className="row header-row" key={header.id}>
                  <input
                    aria-label="Header key"
                    placeholder="Header name"
                    value={header.key}
                    onChange={(event) => updateHeader(header.id, { key: event.target.value })}
                  />
                  <input
                    aria-label="Header value"
                    placeholder="Header value"
                    value={header.value}
                    onChange={(event) => updateHeader(header.id, { value: event.target.value })}
                  />
                  <button className="icon-button" title="Remove header" onClick={() => setConfig({ ...config, headers: config.headers.filter((item) => item.id !== header.id) })}>×</button>
                </div>
              ))}
            </div>

            <div className="grid two">
              <label>
                Payload format
                <select value={config.payloadFormat} onChange={(event) => setConfig({ ...config, payloadFormat: event.target.value as InitialConfig["payloadFormat"] })}>
                  <option value="json">JSON</option>
                  <option value="xml">XML</option>
                  <option value="text">Text</option>
                </select>
              </label>
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={config.auth.enabled}
                  onChange={(event) => setConfig({ ...config, auth: { ...config.auth, enabled: event.target.checked } })}
                />
                Enable Basic Auth
              </label>
            </div>

            <CodeEditor
              value={config.payload}
              format={config.payloadFormat}
              onChange={(payload) => setConfig({ ...config, payload })}
            />

            {config.auth.enabled && (
              <div className="grid two">
                <label>
                  Username
                  <input value={config.auth.username} onChange={(event) => setConfig({ ...config, auth: { ...config.auth, username: event.target.value } })} />
                </label>
                <label>
                  Password
                  <input type="password" value={config.auth.password} onChange={(event) => setConfig({ ...config, auth: { ...config.auth, password: event.target.value } })} />
                </label>
              </div>
            )}
          </section>
        )}

        {step === 1 && (
          <section className="panel">
            <div className="panel-heading">
              <div>
                <p className="eyebrow">Step 2</p>
                <h2>Parameter Configuration</h2>
              </div>
              <div className="actions">
                <button className="secondary" onClick={() => setParameters(extractParameters(config))}>Re-extract</button>
                <button className="primary" onClick={() => setStep(2)}>Continue</button>
              </div>
            </div>

            <Summary config={config} />

            <div className="section-title">
              <h3>Parameters</h3>
              <div className="actions">
                <select onChange={(event) => event.target.value && batchSetLevel(event.target.value as ParameterLevel)} defaultValue="">
                  <option value="" disabled>Batch level</option>
                  {parameterLevels.map((level) => <option key={level.value} value={level.value}>{level.label}</option>)}
                </select>
                <button className="secondary" onClick={addManualParameter}>Add Parameter</button>
              </div>
            </div>

            <ParameterTable parameters={parameters} setParameters={setParameters} />
          </section>
        )}

        {step === 2 && (
          <section className="panel">
            <div className="panel-heading">
              <div>
                <p className="eyebrow">Step 3</p>
                <h2>Test Settings & Assertions</h2>
              </div>
              <button className="primary" onClick={goToGenerate}>Generate XML</button>
            </div>

            <div className="section-title">
              <h3>Thread Group Settings</h3>
            </div>
            <div className="settings-grid">
              {testSettings.map((setting) => (
                <div className="setting" key={setting.key}>
                  <label>
                    {setting.label}
                    <input value={setting.value} onChange={(event) => updateSetting(setting.key, { value: event.target.value })} />
                  </label>
                  <label className="checkbox-row">
                    <input
                      type="checkbox"
                      checked={setting.parameterized}
                      onChange={(event) => updateSetting(setting.key, { parameterized: event.target.checked })}
                    />
                    Parameterize
                  </label>
                </div>
              ))}
            </div>

            {parameters.some((parameter) => parameter.level === "csv") && (
              <label>
                CSV file name
                <input value={csvFileName} onChange={(event) => setCsvFileName(event.target.value)} />
              </label>
            )}

            <div className="section-title">
              <h3>Assertions</h3>
              <button className="secondary" onClick={() => setAssertions([...assertions, newAssertion("responseCode")])}>Add Assertion</button>
            </div>
            <div className="assertion-list">
              {assertions.map((assertion) => (
                <AssertionCard
                  key={assertion.id}
                  assertion={assertion}
                  onChange={(patch) => setAssertions(assertions.map((item) => item.id === assertion.id ? { ...item, ...patch } : item))}
                  onDelete={() => setAssertions(assertions.filter((item) => item.id !== assertion.id))}
                  onDragStart={(event) => {
                    setDraggedAssertionId(assertion.id);
                    event.dataTransfer.effectAllowed = "move";
                  }}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => {
                    event.preventDefault();
                    if (!draggedAssertionId || draggedAssertionId === assertion.id) return;
                    reorderAssertion(draggedAssertionId, assertion.id);
                    setDraggedAssertionId(null);
                  }}
                />
              ))}
            </div>
          </section>
        )}

        {step === 3 && (
          <section className="panel">
            <div className="panel-heading">
              <div>
                <p className="eyebrow">Step 4</p>
                <h2>Generated Output</h2>
              </div>
              <div className="actions">
                <button className="secondary" onClick={exportConfig}>Export Config</button>
                <label className="file-button">
                  Import Config
                  <input type="file" accept="application/json" onChange={importConfig} />
                </label>
                <button className="primary" onClick={downloadJmx}>Download JMX</button>
              </div>
            </div>

            <div className="warning">
              Exported configuration files may contain plaintext Basic Auth credentials. Store them carefully.
            </div>

            <label>
              Editable JMeter command
              <textarea className="command-box" value={commandOverride || generatedCommand} onChange={(event) => setCommandOverride(event.target.value)} />
            </label>
            <div className="actions">
              <button className="secondary" onClick={() => navigator.clipboard?.writeText(commandOverride || generatedCommand)}>Copy Command</button>
              <button className="secondary" onClick={() => setCommandOverride(generatedCommand)}>Reset Command</button>
            </div>

            <div className="usage">
              <h3>Usage Steps</h3>
              <ol>
                <li>Install Apache JMeter 5.x and make sure the `jmeter` command is available in your terminal.</li>
                <li>Download `generated-plan.jmx` from this page.</li>
                <li>If CSV parameters are enabled, create the CSV file with the generated column names.</li>
                <li>Run the command above from the folder that contains the JMX and CSV files.</li>
                <li>Open the generated `report` folder to review the HTML test report.</li>
              </ol>
            </div>

            <label>
              XML Preview
              <textarea className="xml-preview" readOnly value={generatedXml} />
            </label>
          </section>
        )}
      </section>
    </main>
  );

  function updateHeader(id: string, patch: Partial<HeaderRow>) {
    setConfig({
      ...config,
      headers: config.headers.map((header) => header.id === id ? { ...header, ...patch } : header)
    });
  }

  function batchSetLevel(level: ParameterLevel) {
    setParameters(parameters.map((parameter) => ({
      ...parameter,
      level,
      cliEnabled: ["environment", "command", "enum"].includes(level)
    })));
  }

  function addManualParameter() {
    setParameters([
      ...parameters,
      {
        id: cryptoId(),
        name: `manual_param_${parameters.length + 1}`,
        path: `manual.${parameters.length + 1}`,
        source: "body",
        value: "",
        type: "string",
        level: "command",
        cliEnabled: true,
        range: {}
      }
    ]);
  }

  function updateSetting(key: TestSetting["key"], patch: Partial<TestSetting>) {
    setTestSettings(testSettings.map((setting) => setting.key === key ? { ...setting, ...patch } : setting));
  }

  function reorderAssertion(fromId: string, toId: string) {
    const fromIndex = assertions.findIndex((assertion) => assertion.id === fromId);
    const toIndex = assertions.findIndex((assertion) => assertion.id === toId);
    if (fromIndex < 0 || toIndex < 0) return;
    const next = [...assertions];
    const [moved] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, moved);
    setAssertions(next);
  }
}

function Summary({ config }: { config: InitialConfig }) {
  return (
    <div className="summary">
      <div>
        <span>Endpoint</span>
        <strong>{/^https?:\/\//i.test(config.targetUrl) ? config.targetUrl : `${config.protocol}://${config.targetUrl}`}</strong>
      </div>
      <div>
        <span>Method</span>
        <strong>{config.method}</strong>
      </div>
      <div>
        <span>Payload</span>
        <strong>{config.payloadFormat.toUpperCase()}</strong>
      </div>
      <div>
        <span>Auth</span>
        <strong>{config.auth.enabled ? "Basic Auth" : "None"}</strong>
      </div>
    </div>
  );
}

function ParameterTable({ parameters, setParameters }: {
  parameters: ParameterRow[];
  setParameters: (parameters: ParameterRow[]) => void;
}) {
  function update(id: string, patch: Partial<ParameterRow>) {
    setParameters(parameters.map((parameter) => parameter.id === id ? { ...parameter, ...patch } : parameter));
  }

  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Name</th>
            <th>Value</th>
            <th>Type</th>
            <th>Level</th>
            <th>Range / Enum</th>
            <th>CLI</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {parameters.map((parameter) => (
            <tr key={parameter.id}>
              <td>
                <strong>{parameter.name}</strong>
                <small>{parameter.path}</small>
              </td>
              <td><input value={parameter.value} onChange={(event) => update(parameter.id, { value: event.target.value })} /></td>
              <td>
                <select value={parameter.type} onChange={(event) => update(parameter.id, { type: event.target.value as ParameterType })}>
                  {parameterTypes.map((type) => <option key={type}>{type}</option>)}
                </select>
              </td>
              <td>
                <select value={parameter.level} onChange={(event) => {
                  const level = event.target.value as ParameterLevel;
                  update(parameter.id, {
                    level,
                    cliEnabled: ["environment", "command", "enum"].includes(level),
                    dynamicFunction: level === "dynamic" ? parameter.dynamicFunction || "random" : parameter.dynamicFunction
                  });
                }}>
                  {parameterLevels.map((level) => <option key={level.value} value={level.value}>{level.label}</option>)}
                </select>
                {parameter.level === "dynamic" && (
                  <select value={parameter.dynamicFunction || "random"} onChange={(event) => update(parameter.id, { dynamicFunction: event.target.value as ParameterRow["dynamicFunction"] })}>
                    <option value="time">Current time</option>
                    <option value="random">Random number</option>
                    <option value="uuid">UUID</option>
                  </select>
                )}
              </td>
              <td>
                <input
                  placeholder={parameter.level === "enum" ? "new,paid,cancelled" : "min=1 max=100"}
                  value={parameter.range.enumValues || parameter.range.min || parameter.range.max || ""}
                  onChange={(event) => update(parameter.id, { range: parameter.level === "enum" ? { enumValues: event.target.value } : { min: event.target.value } })}
                />
              </td>
              <td>
                <input type="checkbox" checked={parameter.cliEnabled} onChange={(event) => update(parameter.id, { cliEnabled: event.target.checked })} />
              </td>
              <td>
                <button className="icon-button" title="Delete parameter" onClick={() => setParameters(parameters.filter((item) => item.id !== parameter.id))}>×</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {parameters.length === 0 && <p className="empty">No parameters were extracted. Add one manually or go back and provide a URL, headers, auth, or payload.</p>}
    </div>
  );
}

function AssertionCard({
  assertion,
  onChange,
  onDelete,
  onDragStart,
  onDragOver,
  onDrop
}: {
  assertion: AssertionRow;
  onChange: (patch: Partial<AssertionRow>) => void;
  onDelete: () => void;
  onDragStart: (event: DragEvent<HTMLDivElement>) => void;
  onDragOver: (event: DragEvent<HTMLDivElement>) => void;
  onDrop: (event: DragEvent<HTMLDivElement>) => void;
}) {
  return (
    <div className="assertion-card" draggable onDragStart={onDragStart} onDragOver={onDragOver} onDrop={onDrop}>
      <div className="drag-handle" title="Drag to reorder">↕</div>
      <div className="assertion-fields">
        <div className="grid three">
          <label>
            Type
            <select value={assertion.type} onChange={(event) => onChange({ ...defaultAssertionFields(event.target.value as AssertionType), type: event.target.value as AssertionType })}>
              {assertionTypes.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}
            </select>
          </label>
          <label>
            Name
            <input value={assertion.name} onChange={(event) => onChange({ name: event.target.value })} />
          </label>
          <label className="checkbox-row">
            <input type="checkbox" checked={assertion.enabled} onChange={(event) => onChange({ enabled: event.target.checked })} />
            Enabled
          </label>
        </div>
        <AssertionSpecificFields assertion={assertion} onChange={onChange} />
      </div>
      <button className="icon-button" title="Delete assertion" onClick={onDelete}>×</button>
    </div>
  );
}

function AssertionSpecificFields({ assertion, onChange }: { assertion: AssertionRow; onChange: (patch: Partial<AssertionRow>) => void }) {
  if (assertion.type === "responseCode") {
    return <label>Expected status code<input value={assertion.fieldA} onChange={(event) => onChange({ fieldA: event.target.value })} /></label>;
  }
  if (assertion.type === "jsonPath") {
    return (
      <div className="grid three">
        <label>JSON Path<input value={assertion.fieldA} onChange={(event) => onChange({ fieldA: event.target.value })} /></label>
        <label>Expected value<input value={assertion.fieldB} onChange={(event) => onChange({ fieldB: event.target.value })} /></label>
        <label>Match<select value={assertion.matchType} onChange={(event) => onChange({ matchType: event.target.value as AssertionRow["matchType"] })}><option value="equals">Equals</option><option value="matches">Matches regex</option></select></label>
      </div>
    );
  }
  if (assertion.type === "xpath") {
    return <label>XPath expression<input value={assertion.fieldA} onChange={(event) => onChange({ fieldA: event.target.value })} /></label>;
  }
  if (assertion.type === "responseTime") {
    return <label>Maximum response time (ms)<input value={assertion.fieldA} onChange={(event) => onChange({ fieldA: event.target.value })} /></label>;
  }
  return (
    <div className="grid two">
      <label>Text or pattern<input value={assertion.fieldA} onChange={(event) => onChange({ fieldA: event.target.value })} /></label>
      <label>Match<select value={assertion.matchType} onChange={(event) => onChange({ matchType: event.target.value as AssertionRow["matchType"] })}><option value="contains">Contains</option><option value="matches">Matches regex</option><option value="notContains">Does not contain</option></select></label>
    </div>
  );
}

function CodeEditor({ value, format, onChange }: { value: string; format: string; onChange: (value: string) => void }) {
  return (
    <div className="code-editor">
      <label>
        Request Payload
        <textarea value={value} onChange={(event) => onChange(event.target.value)} spellCheck={false} />
      </label>
      <div className="syntax-preview" aria-label="Syntax highlighted preview">
        <span className="preview-title">Syntax preview</span>
        <pre>{highlight(value, format)}</pre>
      </div>
    </div>
  );
}

function highlight(value: string, format: string) {
  const escaped = value || "";
  if (format === "json") {
    return escaped.split(/("(?:\\.|[^"\\])*"|true|false|null|-?\d+(?:\.\d+)?)/g).map((part, index) => {
      if (/^"/.test(part)) return <span className="token string" key={index}>{part}</span>;
      if (/^(true|false|null)$/.test(part)) return <span className="token bool" key={index}>{part}</span>;
      if (/^-?\d/.test(part)) return <span className="token number" key={index}>{part}</span>;
      return part;
    });
  }
  if (format === "xml") {
    return escaped.split(/(<\/?[\w:.-]+(?:\s+[^>]*)?>)/g).map((part, index) => /^</.test(part) ? <span className="token tag" key={index}>{part}</span> : part);
  }
  return escaped;
}

function newAssertion(type: AssertionType): AssertionRow {
  return {
    id: cryptoId(),
    type,
    enabled: true,
    name: assertionTypes.find((item) => item.value === type)?.label || "Assertion",
    ...defaultAssertionFields(type)
  };
}

function defaultAssertionFields(type: AssertionType) {
  if (type === "responseCode") return { fieldA: "200", fieldB: "", matchType: "equals" as const };
  if (type === "jsonPath") return { fieldA: "$.status", fieldB: "success", matchType: "equals" as const };
  if (type === "xpath") return { fieldA: "//*[local-name()='status']", fieldB: "", matchType: "equals" as const };
  if (type === "responseTime") return { fieldA: "1000", fieldB: "", matchType: "equals" as const };
  return { fieldA: "success", fieldB: "", matchType: "contains" as const };
}

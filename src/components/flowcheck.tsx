import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { clsx } from "clsx";
import { extractSheet, runReasoning } from "@/flowcheck/gemini";
import {
  EMPTY_GRAPH,
  findingsFor,
  issuesFor,
  nodeById,
  placeLabels,
  shutdownAction,
  spliceInline,
  withEdgeFlow,
  withLimit,
  withTag,
} from "@/flowcheck/model";
import type { Flow, FluidGraph, ReasoningResult } from "@/flowcheck/model";

const KEY = "flowcheck.geminiKey";

type Selection = { kind: "node" | "edge"; id: string } | null;
type Picture = { url: string; name: string; file: File };

function cx(...parts: Array<string | false | null | undefined>) {
  return clsx(parts);
}

export function FlowCheck({ config }: { config: { model: string; hasKey: boolean } }) {
  const [graph, setGraph] = useState<FluidGraph>(() => structuredClone(EMPTY_GRAPH));
  const [apiKey, setApiKey] = useState("");
  const [keySaved, setKeySaved] = useState(false);
  const [selected, setSelected] = useState<Selection>(null);
  const [locked, setLocked] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);
  const [jsonOpen, setJsonOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [reasoning, setReasoning] = useState<ReasoningResult | null>(null);
  const [sheetImage, setSheetImage] = useState<Picture | null>(null);
  const [legendImage, setLegendImage] = useState<Picture | null>(null);
  const [placing, setPlacing] = useState(false);
  const [trace, setTrace] = useState<string[]>([]);
  const [dragging, setDragging] = useState(false);
  const imageRef = useRef<HTMLInputElement>(null);
  const legendRef = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);
  const sheetHold = useRef<Picture | null>(null);
  const legendHold = useRef<Picture | null>(null);
  const run = useServerFn(runReasoning);
  const extract = useServerFn(extractSheet);
  const ready = graph.nodes.length > 0;
  const findings = ready ? findingsFor(graph) : { aborts: [], hardware: [] };
  const issues = ready ? issuesFor(graph) : [];
  const canRead = Boolean(sheetImage && legendImage && (apiKey.trim() || config.hasKey));

  useEffect(() => {
    const stored = localStorage.getItem(KEY) ?? "";
    if (stored) {
      setApiKey(stored);
      setKeySaved(true);
    }
    return () => {
      if (sheetHold.current) URL.revokeObjectURL(sheetHold.current.url);
      if (legendHold.current) URL.revokeObjectURL(legendHold.current.url);
    };
  }, []);

  function keepPicture(kind: "sheet" | "legend", file: File) {
    if (!file.type.startsWith("image/")) {
      setNotice("That file is not an image.");
      return;
    }
    const next = { url: URL.createObjectURL(file), name: file.name, file };
    const hold = kind === "sheet" ? sheetHold : legendHold;
    if (hold.current) URL.revokeObjectURL(hold.current.url);
    hold.current = next;
    if (kind === "sheet") setSheetImage(next);
    else setLegendImage(next);
    setNotice(null);
  }

  function saveKey() {
    const next = apiKey.trim();
    if (!next) {
      localStorage.removeItem(KEY);
      setKeySaved(false);
      setNotice("Enter a Gemini API key.");
      return;
    }
    localStorage.setItem(KEY, next);
    setApiKey(next);
    setKeySaved(true);
    setNotice(null);
  }

  async function onRead() {
    if (!sheetImage || !legendImage) return;
    if (!apiKey.trim() && !config.hasKey) {
      setNotice("Enter a Gemini API key first.");
      return;
    }
    setPlacing(true);
    setNotice(null);
    setReasoning(null);
    setTrace(["Reading the P&ID and the legend.", "Asking Gemini for every component, fitting, and line."]);
    try {
      const [sheet, legend] = await Promise.all([readImage(sheetImage.file), readImage(legendImage.file)]);
      const result = await extract({
        data: {
          apiKey,
          sheet: { mimeType: sheetImage.file.type || "image/png", data: sheet },
          legend: { mimeType: legendImage.file.type || "image/png", data: legend },
        },
      });
      if (result.ok) {
        setGraph(result.graph);
        setSelected(null);
        setLocked(false);
        setTrace([
          "Reading the P&ID and the legend.",
          "Asking Gemini for every component, fitting, and line.",
          `Placed ${result.graph.nodes.length} labels.`,
        ]);
      } else {
        setTrace([]);
        setNotice(result.error);
      }
    } catch (error) {
      setTrace([]);
      setNotice(error instanceof Error ? error.message : "Could not read the drawings.");
    } finally {
      setPlacing(false);
    }
  }

  function edit(next: FluidGraph) {
    setGraph(next);
    setSelected((current) => {
      if (!current) return current;
      const exists =
        current.kind === "node"
          ? next.nodes.some((node) => node.id === current.id)
          : next.edges.some((edge) => edge.id === current.id);
      return exists ? current : null;
    });
  }

  async function onReason() {
    setPending(true);
    setNotice(null);
    setTrace(["Searching the standards for every component on the line."]);
    try {
      const result = await run({ data: { graph, apiKey } });
      setReasoning(result);
      if (result.ok) {
        setTrace([
          "Searching the standards for every component on the line.",
          "Checked the returned notes against the graph.",
        ]);
      } else setTrace([]);
    } catch (error) {
      setTrace([]);
      setReasoning({
        ok: false,
        model: config.model,
        error: error instanceof Error ? error.message : "Reasoning failed.",
      });
    } finally {
      setPending(false);
    }
  }

  async function onCopy() {
    const lines = [
      graph.title || "FlowCheck",
      "",
      "Comparisons",
      ...(findings.aborts.length ? findings.aborts.map((card) => card.expression) : ["None"]),
      "",
      findings.aborts.length ? `Action: ${shutdownAction()}` : "",
      "",
      "Recommendations",
      ...(reasoning && reasoning.ok && reasoning.notes.length
        ? reasoning.notes.map((note) => `${note.text}\n${note.why}\n${note.source} ${note.section}\n${note.evidence}`)
        : ["None"]),
    ];
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setNotice("Could not copy the card.");
    }
  }

  async function onCopyJson() {
    try {
      await navigator.clipboard.writeText(graphJson);
      setCopiedJson(true);
      window.setTimeout(() => setCopiedJson(false), 1500);
    } catch {
      setNotice("Could not copy the graph.");
    }
  }

  const graphJson = JSON.stringify(graph, null, 2);
  const selectedNode = selected?.kind === "node" ? nodeById(graph, selected.id) : undefined;
  const selectedEdge = selected?.kind === "edge" ? graph.edges.find((edge) => edge.id === selected.id) : undefined;

  return (
    <div className="flex min-h-dvh flex-col bg-paper text-ink">
      <header className="border-b border-line bg-sheet">
        <div className="px-4 py-3">
          <h1 className="text-xl font-medium leading-none">FlowCheck</h1>
        </div>
        <form
          className="flex flex-wrap items-end gap-3 border-t border-line px-4 py-3"
          onSubmit={(event) => {
            event.preventDefault();
            saveKey();
          }}
        >
          <label className="min-w-64 flex-1 text-sm" htmlFor="api-key">
            1. API key
            <input
              id="api-key"
              type="password"
              autoComplete="off"
              spellCheck={false}
              value={apiKey}
              placeholder="Gemini API key"
              className="mt-1 h-11 w-full border border-line bg-sheet px-3 font-mono text-sm"
              onChange={(event) => {
                setApiKey(event.target.value);
                setKeySaved(false);
              }}
            />
          </label>
          <button type="submit" className="h-11 bg-ink px-4 text-sm text-sheet">
            Save key
          </button>
          {keySaved ? <p className="pb-2 text-sm text-muted">Saved in this browser.</p> : null}
          {config.hasKey && !apiKey.trim() ? <p className="pb-2 text-sm text-muted">A server key is already set.</p> : null}
        </form>
        <input
          ref={imageRef}
          type="file"
          accept="image/*"
          className="sr-only"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) keepPicture("sheet", file);
          }}
        />
        <input
          ref={legendRef}
          type="file"
          accept="image/*"
          className="sr-only"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) keepPicture("legend", file);
          }}
        />
        {notice ? <p className="px-4 pb-3 text-sm text-abort">{notice}</p> : null}
      </header>

      <div className="workbench-split">
        <section className="compare grid min-w-0 gap-3 bg-paper p-3 sm:p-4">
          <div className="flex min-w-0 flex-col gap-3">
            <div
              className={cx("flex min-h-64 flex-col border bg-sheet", dragging ? "border-ink" : "border-line")}
              onDragEnter={(event) => {
                event.preventDefault();
                dragDepth.current += 1;
                setDragging(true);
              }}
              onDragOver={(event) => event.preventDefault()}
              onDragLeave={() => {
                dragDepth.current -= 1;
                if (dragDepth.current <= 0) {
                  dragDepth.current = 0;
                  setDragging(false);
                }
              }}
              onDrop={(event) => {
                event.preventDefault();
                dragDepth.current = 0;
                setDragging(false);
                const file = event.dataTransfer.files[0];
                if (file) keepPicture("sheet", file);
              }}
            >
              <h2 className="border-b border-line px-3 py-2 text-sm">2. P&ID</h2>
              {sheetImage ? (
                <img src={sheetImage.url} alt={sheetImage.name} className="sheet-photo w-full object-contain" />
              ) : (
                <div className="flex flex-1 flex-col items-start justify-center px-6 py-12">
                  <button type="button" className="h-11 border border-ink px-3 text-sm" onClick={() => imageRef.current?.click()}>
                    Open P&ID
                  </button>
                </div>
              )}
            </div>
            <div className="flex flex-col border border-line bg-sheet">
              <h2 className="border-b border-line px-3 py-2 text-sm">3. Legend</h2>
              {legendImage ? (
                <img src={legendImage.url} alt={legendImage.name} className="max-h-40 w-full object-contain" />
              ) : (
                <div className="px-3 py-4">
                  <button type="button" className="h-11 border border-ink px-3 text-sm" onClick={() => legendRef.current?.click()}>
                    Open legend
                  </button>
                </div>
              )}
            </div>
            <button
              type="button"
              className="h-11 bg-ink px-4 text-sm text-sheet disabled:opacity-50"
              disabled={!canRead || placing}
              onClick={() => void onRead()}
            >
              {placing ? "Reading" : "4. Read the drawings"}
            </button>
          </div>

          {ready || placing ? (
          <div className="flex min-h-72 min-w-0 flex-col border border-line bg-sheet">
            <div className="flex items-center justify-between gap-3 border-b border-line px-3 py-2">
              <h2 className="text-sm">Labels</h2>
              {ready ? (
                <button
                  type="button"
                  className={cx("h-11 px-3 text-sm", locked ? "border border-ink" : "text-muted")}
                  onClick={() => setLocked((value) => !value)}
                >
                  {locked ? "Unlock" : "Lock sheet"}
                </button>
              ) : null}
            </div>
            {placing ? (
              <Trace lines={trace} />
            ) : (
              <>
                {trace.length > 0 ? <Trace lines={trace} /> : null}
                <LabelTree
                graph={graph}
                selectedId={selected?.kind === "node" ? selected.id : null}
                onSelect={(id) => setSelected({ kind: "node", id })}
                />
              </>
            )}
          </div>
          ) : null}
        </section>

        <aside className="min-w-0 border-t border-line bg-sheet lg:border-t-0 lg:border-l">
          {selectedNode ? (
            <section className="border-b border-line px-4 py-4">
              <h2 className="text-sm text-muted">Selected</h2>
              <label className="mt-3 block text-sm" htmlFor="tag-field">
                Tag
                <input
                  id="tag-field"
                  value={selectedNode.tag ?? ""}
                  disabled={locked}
                  spellCheck={false}
                  autoComplete="off"
                  className="mt-1 h-11 w-full border border-line bg-sheet px-3 font-mono text-sm"
                  onChange={(event) => edit(withTag(graph, selectedNode.id, event.target.value))}
                />
              </label>
              <p className="mt-2 text-sm text-muted">{selectedNode.type.replaceAll("_", " ")}</p>
              {selectedNode.type === "actuated_valve" ? (
                <button
                  type="button"
                  disabled={locked}
                  className="mt-3 h-11 border border-ink px-3 text-sm disabled:opacity-50"
                  onClick={() => edit(withLimit(graph, selectedNode.id, !selectedNode.hasLimitSwitch))}
                >
                  {selectedNode.hasLimitSwitch ? "Limit switch fitted" : "No limit switch"}
                </button>
              ) : null}
            </section>
          ) : null}

          {selectedEdge ? (
            <section className="border-b border-line px-4 py-4">
              <h2 className="text-sm text-muted">Selected line</h2>
              <div className="mt-3 grid gap-2">
                <FlowChoices
                  graph={graph}
                  edgeId={selectedEdge.id}
                  flow={selectedEdge.flow}
                  locked={locked || selectedEdge.relation !== "process"}
                  onChange={(flow) => edit(withEdgeFlow(graph, selectedEdge.id, flow))}
                />
              </div>
            </section>
          ) : null}

          {ready && !selected ? (
            <div className="px-4 pt-4">
              <label className="block text-sm text-muted" htmlFor="node-pick">
                Correct a node
                <select
                  id="node-pick"
                  className="mt-1 h-11 w-full border border-line bg-sheet px-2 font-mono text-sm text-ink"
                  value=""
                  onChange={(event) => {
                    if (event.target.value) setSelected({ kind: "node", id: event.target.value });
                  }}
                >
                  <option value="">Choose a node</option>
                  {graph.nodes.map((node) => (
                    <option key={node.id} value={node.id}>
                      {node.tag?.trim() || node.id}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          ) : null}
          {selected ? (
            <div className="flex justify-end px-4 pt-3">
              <button type="button" className="h-11 px-2 text-sm text-muted" onClick={() => setSelected(null)}>
                Close
              </button>
            </div>
          ) : null}

          {ready ? (
          <section>
            <h2 className="px-4 pt-4 pb-2 text-sm">From this sheet</h2>
            {issues.length === 0 && findings.aborts.length === 0 && findings.hardware.length === 0 ? (
              <p className="border-t border-line px-4 py-3 text-sm text-muted">Nothing to flag on the graph.</p>
            ) : (
              <ul>
                {issues.map((issue) => (
                  <li key={issue.id} className="border-t border-line">
                    <div className="flex items-start gap-3 px-4 py-3">
                      <button
                        type="button"
                        className="min-h-11 min-w-0 flex-1 text-left"
                        onClick={() =>
                          setSelected(
                            issue.nodeId
                              ? { kind: "node", id: issue.nodeId }
                              : issue.edgeId
                                ? { kind: "edge", id: issue.edgeId }
                                : null,
                          )
                        }
                      >
                        <span className="block text-sm">{issue.title}</span>
                        <span className="mt-1 block text-sm text-pretty text-muted">{issue.detail}</span>
                      </button>
                      {issue.fix === "splice" && issue.nodeId ? (
                        <button
                          type="button"
                          disabled={locked}
                          className="h-11 shrink-0 border border-ink px-3 text-sm disabled:opacity-50"
                          onClick={() => edit(spliceInline(graph, issue.nodeId!))}
                        >
                          Move to tap
                        </button>
                      ) : null}
                    </div>
                  </li>
                ))}
                {findings.aborts.map((card) => (
                  <li key={card.id} className="border-t border-line px-4 py-3">
                    <p className="font-mono text-lg text-abort">{card.expression}</p>
                    <p className="mt-1 text-sm text-pretty text-muted">{card.detail}</p>
                  </li>
                ))}
                {findings.hardware.map((card) => (
                  <li key={card.id} className="border-t border-line px-4 py-3">
                    <p className="text-sm text-pretty">{card.text}</p>
                    {card.enables ? <p className="mt-2 font-mono text-sm">{card.enables}</p> : null}
                  </li>
                ))}
              </ul>
            )}
            {findings.aborts.length > 0 ? (
              <p className="px-4 py-3 text-sm text-muted">Action on any trip: {shutdownAction()}</p>
            ) : null}
          </section>
          ) : (
            <p className="px-4 py-6 text-sm text-muted">Upload the P&ID and the legend, save a key, then read the drawings.</p>
          )}

          {ready ? (
          <section className="border-t border-line px-4 py-4">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-sm">5. Recommendations</h2>
              <button type="button" className="h-11 px-2 text-sm text-muted" onClick={() => void onCopy()}>
                {copied ? "Copied" : "Copy"}
              </button>
            </div>
            <button
              type="button"
              className="mt-3 h-11 bg-ink px-4 text-sm text-sheet disabled:opacity-50"
              disabled={(!apiKey.trim() && !config.hasKey) || pending}
              onClick={() => void onReason()}
            >
              {pending ? "Searching standards" : "Check standards"}
            </button>
            {pending || trace.some((line) => line.startsWith("Searching")) ? <Trace lines={trace} /> : null}
            {reasoning && !reasoning.ok ? <p className="mt-3 text-sm text-pretty text-abort">{reasoning.error}</p> : null}
            {reasoning && reasoning.ok ? (
              <div className="mt-3 border-t border-line">
                {reasoning.notes.length === 0 ? <p className="py-3 text-sm text-muted">No cited finding.</p> : null}
                {reasoning.notes.map((note) => (
                  <article key={`${note.citation}:${note.text}`} className="border-b border-line py-3">
                    <p className={note.kind === "abort" ? "font-mono text-sm text-abort" : "text-sm text-pretty"}>{note.text}</p>
                    {note.why ? <p className="mt-2 text-sm text-pretty">{note.why}</p> : null}
                    <p className="mt-2 text-sm text-pretty text-muted">{excerpt(note.evidence)}</p>
                    <a href={note.url} target="_blank" rel="noreferrer" className="mt-2 inline-block text-sm underline underline-offset-2">
                      {note.source} {note.section}
                    </a>
                  </article>
                ))}
              </div>
            ) : null}
          </section>
          ) : null}
          {ready ? (
            <section className="border-t border-line px-4 py-4">
              <button type="button" className="h-11 border border-ink px-3 text-sm" onClick={() => setJsonOpen((open) => !open)}>
                {jsonOpen ? "Hide graph JSON" : "Graph JSON"}
              </button>
              {jsonOpen ? (
                <div className="mt-3">
                  <button type="button" className="h-11 px-2 text-sm text-muted" onClick={() => void onCopyJson()}>
                    {copiedJson ? "Copied" : "Copy"}
                  </button>
                  <pre className="mt-2 max-h-80 overflow-auto border border-line bg-paper p-3 font-mono text-xs text-ink">{graphJson}</pre>
                </div>
              ) : null}
            </section>
          ) : null}
        </aside>
      </div>
    </div>
  );
}

function excerpt(text: string) {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= 420) return clean;
  return `${clean.slice(0, 420).trim()}…`;
}

function Trace({ lines }: { lines: string[] }) {
  if (lines.length === 0) return null;
  return (
    <ul className="px-4 py-3">
      {lines.map((line) => (
        <li key={line} className="text-xs leading-5 text-muted">
          {line}
        </li>
      ))}
    </ul>
  );
}

function elbow(ax: number, ay: number, bx: number, by: number) {
  const midX = (ax + bx) / 2;
  return `M ${ax} ${ay} H ${midX} V ${by} H ${bx}`;
}

export function LabelTree({
  graph,
  selectedId,
  onSelect,
}: {
  graph: FluidGraph;
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const placed = placeLabels(graph.nodes);
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const item of placed) {
    minX = Math.min(minX, item.x - item.width / 2);
    maxX = Math.max(maxX, item.x + item.width / 2);
    minY = Math.min(minY, item.y - item.height / 2);
    maxY = Math.max(maxY, item.y + item.height / 2);
  }
  if (!Number.isFinite(minX)) {
    minX = 0;
    minY = 0;
    maxX = 100;
    maxY = 100;
  }
  const pad = 24;
  const viewBox = `${minX - pad} ${minY - pad} ${Math.max(1, maxX - minX + pad * 2)} ${Math.max(1, maxY - minY + pad * 2)}`;
  const byId = new Map(placed.map((item) => [item.id, item]));

  return (
    <div className="tree-block overflow-hidden">
      <svg
        viewBox={viewBox}
        preserveAspectRatio="xMidYMid meet"
        className="h-full w-full text-ink"
        role="img"
        aria-label={`${graph.title || "Sheet"} labels`}
      >
        {graph.edges.map((edge) => {
          const a = byId.get(edge.a);
          const b = byId.get(edge.b);
          if (!a || !b) return null;
          return (
            <path
              key={edge.id}
              d={elbow(a.x, a.y, b.x, b.y)}
              className="fill-none stroke-ink"
              strokeWidth={1.5}
              strokeDasharray={edge.relation === "instrument_tap" ? "5 4" : undefined}
            />
          );
        })}
        {placed.map((item) => {
          const selected = item.id === selectedId;
          const x = item.x - item.width / 2;
          const y = item.y - item.height / 2;
          return (
            <g
              key={item.id}
              role="button"
              tabIndex={0}
              aria-label={item.label}
              onClick={() => onSelect(item.id)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onSelect(item.id);
                }
              }}
            >
              <rect
                x={x}
                y={y}
                width={item.width}
                height={item.height}
                rx={2}
                className={selected ? "fill-paper stroke-ink" : "fill-sheet stroke-line"}
                strokeWidth={1}
              />
              <text
                x={item.x}
                y={item.y + 1}
                textAnchor="middle"
                dominantBaseline="middle"
                fontFamily="IBM Plex Mono"
                fontSize={15}
                className="fill-ink"
              >
                {item.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function readImage(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? "");
      const comma = result.indexOf(",");
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(reader.error ?? new Error("Could not read the image."));
    reader.readAsDataURL(file);
  });
}

function FlowChoices({
  graph,
  edgeId,
  flow,
  locked,
  onChange,
}: {
  graph: FluidGraph;
  edgeId: string;
  flow: Flow;
  locked: boolean;
  onChange: (flow: Flow) => void;
}) {
  const edge = graph.edges.find((item) => item.id === edgeId);
  if (!edge) return null;
  const a = nodeById(graph, edge.a);
  const b = nodeById(graph, edge.b);
  const aLabel = a ? (a.tag ?? a.id) : edge.a;
  const bLabel = b ? (b.tag ?? b.id) : edge.b;
  const choices: Array<{ flow: Flow; label: string }> = [
    { flow: "a_to_b", label: `${aLabel} → ${bLabel}` },
    { flow: "b_to_a", label: `${bLabel} → ${aLabel}` },
    { flow: "unknown", label: "Unknown" },
  ];
  return (
    <>
      {choices.map((choice) => (
        <button
          key={choice.flow}
          type="button"
          disabled={locked}
          className={cx(
            "h-11 border px-3 text-left font-mono text-sm disabled:opacity-50",
            flow === choice.flow ? "border-ink bg-ink text-sheet" : "border-line bg-sheet text-ink",
          )}
          onClick={() => onChange(choice.flow)}
        >
          {choice.label}
        </button>
      ))}
    </>
  );
}

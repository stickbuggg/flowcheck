export type Ink = "ox" | "fuel" | "press";

export type NodeType =
  | "tank"
  | "pump"
  | "orifice"
  | "check_valve"
  | "relief_valve"
  | "burst_disk"
  | "regulator"
  | "solenoid_valve"
  | "actuated_valve"
  | "manual_valve"
  | "flex_hose"
  | "pressure_transducer"
  | "temperature_transducer"
  | "tee"
  | "cross"
  | "vent"
  | "injector"
  | "header"
  | "unknown";

export type FailState = "NC" | "NO" | "none";
export type NodeKind = "process" | "instrument" | "junction" | "boundary";
export type Flow = "a_to_b" | "b_to_a" | "unknown" | "either";
export type EdgeRelation = "process" | "instrument_tap" | "signal";

export type FluidNode = {
  id: string;
  tag: string | null;
  type: NodeType;
  failState: FailState;
  kind: NodeKind;
  hasLimitSwitch: boolean;
  inLine: boolean;
  synthetic: boolean;
  fluid: string | null;
  x: number;
  y: number;
};

export type FluidEdge = {
  id: string;
  a: string;
  b: string;
  relation: EdgeRelation;
  fluid: string | null;
  flow: Flow;
};

export type Fluid = { id: string; label: string; ink: Ink };

export type FluidGraph = {
  id: string;
  title: string;
  sheet: string;
  rev: string;
  fluids: Fluid[];
  nodes: FluidNode[];
  edges: FluidEdge[];
};

export type AbortCard = {
  id: string;
  expression: string;
  detail: string;
};

export type HardwareCard = {
  id: string;
  text: string;
  enables: string | null;
};

export type Findings = {
  aborts: AbortCard[];
  hardware: HardwareCard[];
};

export type Issue = {
  id: string;
  title: string;
  detail: string;
  nodeId?: string;
  edgeId?: string;
  fix: "splice" | "none";
};

export type CitedNote = {
  kind: "abort" | "hardware";
  text: string;
  why: string;
  citation: string;
  source: string;
  section: string;
  url: string;
  evidence: string;
};

export type RequirementSearch = {
  lineId: string | null;
  components: string[];
  fluids: string[];
  query: string;
  ids: string[];
};

export type ReasoningResult =
  | {
      ok: true;
      model: string;
      aborts: string[];
      hardware: string[];
      dropped: string[];
      notes: CitedNote[];
      searches: RequirementSearch[];
    }
  | { ok: false; model: string; error: string };

export const TYPE_LABEL: Record<NodeType, string> = {
  tank: "tank",
  pump: "pump",
  orifice: "orifice",
  check_valve: "check valve",
  relief_valve: "relief valve",
  burst_disk: "burst disk",
  regulator: "regulator",
  solenoid_valve: "solenoid valve",
  actuated_valve: "actuated valve",
  manual_valve: "manual valve",
  flex_hose: "flex hose",
  pressure_transducer: "pressure transducer",
  temperature_transducer: "temperature transducer",
  tee: "tee",
  cross: "cross",
  vent: "vent",
  injector: "injector",
  header: "header",
  unknown: "unknown symbol",
};

const TWO_PORT = new Set<NodeType>([
  "pump",
  "orifice",
  "check_valve",
  "regulator",
  "solenoid_valve",
  "actuated_valve",
  "manual_valve",
  "flex_hose",
]);

const NODE_TYPES = new Set<string>(Object.keys(TYPE_LABEL));
const KINDS = new Set<NodeKind>(["process", "instrument", "junction", "boundary"]);
const FLOWS = new Set<Flow>(["a_to_b", "b_to_a", "unknown", "either"]);
const RELATIONS = new Set<string>(["process", "instrument_tap", "signal"]);
const FAIL = new Set<FailState>(["NC", "NO", "none"]);
const INKS = new Set<Ink>(["ox", "fuel", "press"]);

export function displayTag(node: FluidNode) {
  const tag = node.tag?.trim();
  return tag ? tag : node.id;
}

export function nodeById(graph: FluidGraph, id: string) {
  return graph.nodes.find((node) => node.id === id);
}

export function inkFor(graph: FluidGraph, fluid: string | null): Ink | null {
  if (!fluid) return null;
  return graph.fluids.find((item) => item.id === fluid)?.ink ?? null;
}

export function endpointLabel(graph: FluidGraph, edge: FluidEdge) {
  const a = nodeById(graph, edge.a);
  const b = nodeById(graph, edge.b);
  return `${a ? displayTag(a) : edge.a} → ${b ? displayTag(b) : edge.b}`;
}

export function ptTagOn(graph: FluidGraph, nodeId: string) {
  const node = nodeById(graph, nodeId);
  if (!node) return null;
  if (node.type === "pressure_transducer") return displayTag(node);
  for (const edge of graph.edges) {
    if (edge.relation !== "instrument_tap") continue;
    const other = edge.a === nodeId ? edge.b : edge.b === nodeId ? edge.a : null;
    if (!other) continue;
    const peer = nodeById(graph, other);
    if (peer?.type === "pressure_transducer") return displayTag(peer);
  }
  return null;
}

export function ttOn(graph: FluidGraph, nodeId: string) {
  for (const edge of graph.edges) {
    if (edge.relation !== "instrument_tap") continue;
    const other = edge.a === nodeId ? edge.b : edge.b === nodeId ? edge.a : null;
    if (!other) continue;
    const peer = nodeById(graph, other);
    if (peer?.type === "temperature_transducer") return displayTag(peer);
  }
  return null;
}

export function throughSides(
  graph: FluidGraph,
  id: string,
):
  | { ok: true; up: string; down: string }
  | { ok: false; reason: "degree" | "unknown" | "conflict" } {
  const edges = graph.edges.filter(
    (edge) => edge.relation === "process" && (edge.a === id || edge.b === id),
  );
  if (edges.length !== 2) return { ok: false, reason: "degree" };
  if (edges.some((edge) => edge.flow !== "a_to_b" && edge.flow !== "b_to_a")) {
    return { ok: false, reason: "unknown" };
  }
  let up: string | null = null;
  let down: string | null = null;
  for (const edge of edges) {
    const other = edge.a === id ? edge.b : edge.a;
    const leaves =
      (edge.a === id && edge.flow === "a_to_b") || (edge.b === id && edge.flow === "b_to_a");
    if (leaves) down = other;
    else up = other;
  }
  if (!up || !down) return { ok: false, reason: "conflict" };
  return { ok: true, up, down };
}

export function nearestPt(
  graph: FluidGraph,
  startId: string,
  direction: "upstream" | "downstream",
) {
  const seen = new Set<string>();
  const queue = [startId];
  while (queue.length > 0 && seen.size < 12) {
    const id = queue.shift();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const hit = ptTagOn(graph, id);
    if (hit) return hit;
    for (const edge of graph.edges) {
      if (edge.relation !== "process") continue;
      if (edge.flow !== "a_to_b" && edge.flow !== "b_to_a") continue;
      const forward = edge.flow === "a_to_b" ? edge.b : edge.a;
      const back = edge.flow === "a_to_b" ? edge.a : edge.b;
      if (direction === "downstream" && back === id) queue.push(forward);
      if (direction === "upstream" && forward === id) queue.push(back);
    }
  }
  return null;
}

export function sensorLines(graph: FluidGraph) {
  const lines: string[] = [];
  for (const node of graph.nodes) {
    if (node.type === "pressure_transducer" || node.type === "temperature_transducer") {
      lines.push(displayTag(node));
    }
    if (node.type === "actuated_valve" && node.hasLimitSwitch && node.tag?.trim()) {
      lines.push(`${node.tag.trim()}-LSW`, `${node.tag.trim()}-CMD`);
    }
  }
  return lines;
}

export function graphForPrompt(graph: FluidGraph) {
  return {
    title: graph.title,
    sheet: graph.sheet,
    fluids: graph.fluids,
    nodes: graph.nodes.map(({ x: _x, y: _y, ...node }) => node),
    edges: graph.edges,
  };
}

export function withTag(graph: FluidGraph, nodeId: string, tag: string): FluidGraph {
  const next = structuredClone(graph);
  const node = next.nodes.find((item) => item.id === nodeId);
  if (!node) return next;
  const cleaned = tag.trim();
  node.tag = cleaned ? cleaned : null;
  if (node.kind === "process") node.synthetic = !cleaned;
  return next;
}

export function withEdgeFlow(graph: FluidGraph, edgeId: string, flow: Flow): FluidGraph {
  const next = structuredClone(graph);
  const edge = next.edges.find((item) => item.id === edgeId);
  if (edge && edge.relation === "process") edge.flow = flow;
  return next;
}

export function withLimit(graph: FluidGraph, nodeId: string, fitted: boolean): FluidGraph {
  const next = structuredClone(graph);
  const node = next.nodes.find((item) => item.id === nodeId);
  if (node && node.type === "actuated_valve") node.hasLimitSwitch = fitted;
  return next;
}

export function spliceInline(graph: FluidGraph, ptId: string): FluidGraph {
  const next = structuredClone(graph);
  const pt = next.nodes.find((item) => item.id === ptId);
  if (!pt || pt.type !== "pressure_transducer") return next;
  const touching = next.edges.filter(
    (edge) => edge.relation === "process" && (edge.a === ptId || edge.b === ptId),
  );
  if (touching.length !== 2) return next;
  const [first, second] = touching;
  if (!first || !second) return next;
  const n1 = first.a === ptId ? first.b : first.a;
  const n2 = second.a === ptId ? second.b : second.a;
  const into = (edge: FluidEdge) => {
    if (edge.flow !== "a_to_b" && edge.flow !== "b_to_a") return null;
    const downstream = edge.flow === "a_to_b" ? edge.b : edge.a;
    return downstream === ptId;
  };
  const i1 = into(first);
  const i2 = into(second);
  let upstream = n1;
  let downstream = n2;
  let flow: Flow = "unknown";
  if (i1 === true && i2 === false) {
    upstream = n1;
    downstream = n2;
    flow = "a_to_b";
  } else if (i1 === false && i2 === true) {
    upstream = n2;
    downstream = n1;
    flow = "a_to_b";
  } else {
    const left = nodeById(next, n1);
    const right = nodeById(next, n2);
    if (left && right && right.x < left.x) {
      upstream = n2;
      downstream = n1;
    }
  }
  next.edges = next.edges.filter((edge) => edge.id !== first.id && edge.id !== second.id);
  next.edges.push({
    id: `e-${upstream}-${downstream}`,
    a: upstream,
    b: downstream,
    relation: "process",
    fluid: first.fluid ?? second.fluid,
    flow,
  });
  next.edges.push({
    id: `tap-${ptId}`,
    a: downstream,
    b: ptId,
    relation: "instrument_tap",
    fluid: pt.fluid,
    flow: "either",
  });
  const host = nodeById(next, downstream);
  if (host) {
    pt.x = host.x;
    pt.y = host.y - 210;
  }
  pt.inLine = false;
  pt.kind = "instrument";
  return next;
}

function processCount(graph: FluidGraph, id: string) {
  return graph.edges.filter(
    (edge) => edge.relation === "process" && (edge.a === id || edge.b === id),
  ).length;
}

export function issuesFor(graph: FluidGraph) {
  const issues = [];
  for (const edge of graph.edges) {
    if (edge.relation !== "process") continue;
    if (edge.flow === "a_to_b" || edge.flow === "b_to_a") continue;
    issues.push({
      id: `flow:${edge.id}`,
      title: "Direction unset",
      detail: endpointLabel(graph, edge),
      edgeId: edge.id,
      fix: "none" as const,
    });
  }
  for (const node of graph.nodes) {
    if (node.type === "pressure_transducer" && node.inLine) {
      issues.push({
        id: `inline:${node.id}`,
        title: "Transducer is in the pipe",
        detail: `${displayTag(node)} should be a tap, not a series element.`,
        nodeId: node.id,
        fix: "splice" as const,
      });
    }
    if (node.kind === "process" && (node.synthetic || !node.tag?.trim())) {
      issues.push({
        id: `tag:${node.id}`,
        title: "No tag",
        detail: `${TYPE_LABEL[node.type]} has no tag.`,
        nodeId: node.id,
        fix: "none" as const,
      });
    }
    if (TWO_PORT.has(node.type) && processCount(graph, node.id) !== 2) {
      issues.push({
        id: `ports:${node.id}`,
        title: "Port count",
        detail: `${displayTag(node)} has ${processCount(graph, node.id)} process lines, expected 2.`,
        nodeId: node.id,
        fix: "none" as const,
      });
    }
    if (
      node.type === "pressure_transducer" &&
      !graph.edges.some((edge) => edge.a === node.id || edge.b === node.id)
    ) {
      issues.push({
        id: `loose:${node.id}`,
        title: "Transducer is not tied in",
        detail: `${displayTag(node)} does not touch a line.`,
        nodeId: node.id,
        fix: "none" as const,
      });
    }
    if (
      (node.type === "relief_valve" || node.type === "burst_disk" || node.type === "vent") &&
      !graph.edges.some((edge) => edge.a === node.id || edge.b === node.id)
    ) {
      issues.push({
        id: `loose:${node.id}`,
        title: "Relief is not tied in",
        detail: `${displayTag(node)} does not touch the section it is supposed to protect.`,
        nodeId: node.id,
        fix: "none" as const,
      });
    }
    if (
      (node.type === "solenoid_valve" || node.type === "actuated_valve") &&
      node.failState === "none"
    ) {
      issues.push({
        id: `fail:${node.id}`,
        title: "Fail position unset",
        detail: `${displayTag(node)} does not say whether it fails open or closed.`,
        nodeId: node.id,
        fix: "none" as const,
      });
    }
  }
  return issues.sort((a, b) => a.id.localeCompare(b.id));
}

function asRecord(value: unknown) {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

export function parseGraph(input: unknown): { ok: true; graph: FluidGraph } | { ok: false; error: string } {
  const root = asRecord(input);
  if (!root) return { ok: false, error: "JSON should be an object." };
  if (typeof root.title !== "string" || typeof root.id !== "string") {
    return { ok: false, error: "Need an id and a title." };
  }
  if (!Array.isArray(root.nodes) || !Array.isArray(root.edges) || !Array.isArray(root.fluids)) {
    return { ok: false, error: "Need fluids, nodes, and edges arrays." };
  }
  const fluids = [];
  for (const item of root.fluids) {
    const fluid = asRecord(item);
    if (!fluid || typeof fluid.id !== "string" || typeof fluid.label !== "string") {
      return { ok: false, error: "A fluid is missing an id or label." };
    }
    if (typeof fluid.ink !== "string" || !INKS.has(fluid.ink as Ink)) {
      return { ok: false, error: `Fluid ${fluid.id} has an unknown ink.` };
    }
    fluids.push({ id: fluid.id, label: fluid.label, ink: fluid.ink as Ink });
  }
  const nodes: FluidNode[] = [];
  for (const [index, item] of root.nodes.entries()) {
    const node = asRecord(item);
    if (!node || typeof node.id !== "string") return { ok: false, error: `Node ${index + 1} has no id.` };
    if (typeof node.type !== "string" || !NODE_TYPES.has(node.type)) {
      return { ok: false, error: `${node.id} has an unknown type.` };
    }
    if (typeof node.x !== "number" || typeof node.y !== "number") {
      return { ok: false, error: `${node.id} needs numeric x and y.` };
    }
    const kind = typeof node.kind === "string" && KINDS.has(node.kind as NodeKind) ? (node.kind as NodeKind) : null;
    if (!kind) return { ok: false, error: `${node.id} has an unknown kind.` };
    const failState =
      typeof node.failState === "string" && FAIL.has(node.failState as FailState)
        ? (node.failState as FailState)
        : "none";
    nodes.push({
      id: node.id,
      tag: typeof node.tag === "string" ? node.tag : null,
      type: node.type as NodeType,
      failState,
      kind,
      hasLimitSwitch: node.hasLimitSwitch === true,
      inLine: node.inLine === true,
      synthetic: node.synthetic === true,
      fluid: typeof node.fluid === "string" ? node.fluid : null,
      x: node.x,
      y: node.y,
    });
  }
  const ids = new Set(nodes.map((node) => node.id));
  const edges: FluidEdge[] = [];
  for (const [index, item] of root.edges.entries()) {
    const edge = asRecord(item);
    if (!edge || typeof edge.id !== "string") return { ok: false, error: `Edge ${index + 1} has no id.` };
    if (typeof edge.a !== "string" || typeof edge.b !== "string" || !ids.has(edge.a) || !ids.has(edge.b)) {
      return { ok: false, error: `${edge.id} points at a missing node.` };
    }
    if (typeof edge.relation !== "string" || !RELATIONS.has(edge.relation)) {
      return { ok: false, error: `${edge.id} has an unknown relation.` };
    }
    if (typeof edge.flow !== "string" || !FLOWS.has(edge.flow as Flow)) {
      return { ok: false, error: `${edge.id} has an unknown flow.` };
    }
    edges.push({
      id: edge.id,
      a: edge.a,
      b: edge.b,
      relation: edge.relation as FluidEdge["relation"],
      fluid: typeof edge.fluid === "string" ? edge.fluid : null,
      flow: edge.flow as Flow,
    });
  }
  return {
    ok: true,
    graph: {
      id: root.id,
      title: root.title,
      sheet: typeof root.sheet === "string" ? root.sheet : root.id,
      rev: typeof root.rev === "string" ? root.rev : "A",
      fluids,
      nodes,
      edges,
    },
  };
}

const SHUTDOWN = "Shutdown and safe the stand.";

const CRYOGENS = new Set([
  "lox",
  "ln2",
  "lh2",
  "lch4",
  "lng",
  "lo2",
  "liquid oxygen",
  "liquid nitrogen",
  "liquid hydrogen",
  "liquid methane",
  "liquid natural gas",
]);

function isCryogen(fluid: string | null) {
  return fluid ? CRYOGENS.has(fluid.trim().toLowerCase()) : false;
}

function rank(expression: string) {
  if (expression.includes("!=")) return 3;
  if (expression.includes("MEOP") || expression.includes("REG_SET")) return 2;
  return 1;
}

export function shutdownAction() {
  return SHUTDOWN;
}

export function findingsFor(graph: FluidGraph): Findings {
  const aborts: AbortCard[] = [];
  const hardware: HardwareCard[] = [];
  const seen = new Set<string>();

  const pushAbort = (card: AbortCard) => {
    if (seen.has(card.expression)) return;
    seen.add(card.expression);
    aborts.push(card);
  };

  for (const tank of graph.nodes) {
    if (tank.type !== "tank") continue;
    const tag = displayTag(tank);
    const pt = ptTagOn(graph, tank.id);
    if (!pt) {
      hardware.push({
        id: `tank-pt:${tank.id}`,
        text: `Add a pressure transducer on ${tag}.`,
        enables: "PT > MEOP",
      });
    } else {
      pushAbort({
        id: `meop:${tank.id}`,
        expression: `${pt} > MEOP`,
        detail: `Above maximum expected operating pressure on ${tag}.`,
      });
    }
    if ((tank.fluid === "nitrous" || tank.fluid === "oxygen" || isCryogen(tank.fluid)) && !ttOn(graph, tank.id)) {
      hardware.push({
        id: `tt:${tank.id}`,
        text: `Add a temperature sensor on ${tag}. A pressure comparison alone drifts with ${tank.fluid} temperature.`,
        enables: null,
      });
    }
  }

  for (const node of graph.nodes) {
    if (node.type !== "check_valve" && node.type !== "regulator") continue;
    const tag = displayTag(node);
    const sides = throughSides(graph, node.id);
    if (!sides.ok) continue;
    const up = nearestPt(graph, sides.up, "upstream");
    const down = nearestPt(graph, sides.down, "downstream");
    if (up && down) {
      pushAbort({
        id: `rev:${node.id}`,
        expression: `${down} > ${up}`,
        detail:
          node.type === "check_valve"
            ? `Downstream pressure above upstream pressure across ${tag}.`
            : `Outlet pressure above inlet pressure across ${tag}.`,
      });
    } else if (up && !down) {
      hardware.push({
        id: `miss-down:${node.id}`,
        text: `Add a pressure transducer downstream of ${tag}.`,
        enables: `PT-downstream > ${up}`,
      });
    } else if (down && !up) {
      hardware.push({
        id: `miss-up:${node.id}`,
        text: `Add a pressure transducer upstream of ${tag}.`,
        enables: `${down} > PT-upstream`,
      });
    } else {
      hardware.push({
        id: `miss-both:${node.id}`,
        text: `Add pressure transducers on both sides of ${tag}.`,
        enables: "PT-downstream > PT-upstream",
      });
    }
    if (node.type === "regulator") {
      if (down) {
        pushAbort({
          id: `reg:${node.id}`,
          expression: `${down} > REG_SET`,
          detail: `Outlet of ${tag} above its set pressure.`,
        });
      } else {
        hardware.push({
          id: `reg-miss:${node.id}`,
          text: `Add a pressure transducer on the outlet of ${tag}.`,
          enables: "PT-outlet > REG_SET",
        });
      }
    }
  }

  for (const node of graph.nodes) {
    if (node.type !== "actuated_valve") continue;
    const tag = displayTag(node);
    if (!node.hasLimitSwitch || !node.tag?.trim()) {
      hardware.push({
        id: `limit-miss:${node.id}`,
        text: `Add a limit switch on ${tag}.`,
        enables: node.tag?.trim() ? `${node.tag.trim()}-LSW != ${node.tag.trim()}-CMD` : "LSW != CMD",
      });
    } else {
      pushAbort({
        id: `limit:${node.id}`,
        expression: `${node.tag.trim()}-LSW != ${node.tag.trim()}-CMD`,
        detail: "Limit switch does not match the command.",
      });
    }
  }

  aborts.sort((a, b) => rank(a.expression) - rank(b.expression) || a.expression.localeCompare(b.expression));
  return { aborts, hardware };
}

const y = 390;

function tank(partial: Pick<FluidNode, "id" | "tag" | "fluid" | "x"> & { y?: number }): FluidNode {
  return {
    type: "tank",
    failState: "none",
    kind: "boundary",
    hasLimitSwitch: false,
    inLine: false,
    synthetic: false,
    y,
    ...partial,
  };
}

function pt(partial: Pick<FluidNode, "id" | "tag" | "fluid" | "x" | "y"> & { inLine?: boolean }): FluidNode {
  return {
    type: "pressure_transducer",
    failState: "none",
    kind: "instrument",
    hasLimitSwitch: false,
    inLine: partial.inLine ?? false,
    synthetic: false,
    ...partial,
  };
}

function valve(
  partial: Pick<FluidNode, "id" | "tag" | "type" | "fluid" | "x" | "failState"> & {
    synthetic?: boolean;
    hasLimitSwitch?: boolean;
  },
): FluidNode {
  return {
    kind: "process",
    hasLimitSwitch: partial.hasLimitSwitch ?? false,
    inLine: false,
    synthetic: partial.synthetic ?? false,
    y,
    ...partial,
  };
}

function line(
  id: string,
  a: string,
  b: string,
  fluid: string,
  flow: FluidEdge["flow"],
  relation: FluidEdge["relation"] = "process",
): FluidEdge {
  return { id, a, b, relation, fluid, flow };
}

export const nitrousRun: FluidGraph = {
  id: "nitrous-run",
  title: "Nitrous run line",
  sheet: "P-1300",
  rev: "A",
  fluids: [{ id: "nitrous", label: "Nitrous", ink: "ox" }],
  nodes: [
    tank({ id: "TK-1301", tag: "TK-1301", fluid: "nitrous", x: 150 }),
    pt({ id: "NPT-1301", tag: "NPT-1301", fluid: "nitrous", x: 150, y: 150 }),
    valve({ id: "PV-1301", tag: "PV-1301", type: "solenoid_valve", failState: "NC", fluid: "nitrous", x: 390 }),
    valve({ id: "CV-1301", tag: "CV-1301", type: "check_valve", failState: "none", fluid: "nitrous", x: 600 }),
    pt({ id: "NPT-1302", tag: "NPT-1302", fluid: "nitrous", x: 790, y, inLine: true }),
    valve({
      id: "MV-1301",
      tag: "MV-1301",
      type: "actuated_valve",
      failState: "none",
      fluid: "nitrous",
      x: 960,
      hasLimitSwitch: false,
    }),
    {
      id: "INJ-1301",
      tag: "INJ-1301",
      type: "injector",
      failState: "none",
      kind: "boundary",
      hasLimitSwitch: false,
      inLine: false,
      synthetic: false,
      fluid: "nitrous",
      x: 1120,
      y,
    },
  ],
  edges: [
    line("n-tk-pv", "TK-1301", "PV-1301", "nitrous", "a_to_b"),
    line("n-tk-pt", "TK-1301", "NPT-1301", "nitrous", "either", "instrument_tap"),
    line("n-pv-cv", "PV-1301", "CV-1301", "nitrous", "a_to_b"),
    line("n-cv-pt", "CV-1301", "NPT-1302", "nitrous", "unknown"),
    line("n-pt-mv", "NPT-1302", "MV-1301", "nitrous", "unknown"),
    line("n-mv-inj", "MV-1301", "INJ-1301", "nitrous", "a_to_b"),
  ],
};

export const ethanolFeed: FluidGraph = {
  id: "ethanol-feed",
  title: "Ethanol feed",
  sheet: "P-2100",
  rev: "A",
  fluids: [{ id: "ethanol", label: "Ethanol", ink: "fuel" }],
  nodes: [
    tank({ id: "FT-2101", tag: "FT-2101", fluid: "ethanol", x: 160 }),
    pt({ id: "FPT-2101", tag: "FPT-2101", fluid: "ethanol", x: 160, y: 150 }),
    valve({
      id: "UNLAB-valve-001",
      tag: null,
      type: "solenoid_valve",
      failState: "NC",
      fluid: "ethanol",
      x: 420,
      synthetic: true,
    }),
    valve({ id: "CV-2101", tag: "CV-2101", type: "check_valve", failState: "none", fluid: "ethanol", x: 660 }),
    valve({
      id: "MV-2101",
      tag: "MV-2101",
      type: "actuated_valve",
      failState: "none",
      fluid: "ethanol",
      x: 900,
      hasLimitSwitch: false,
    }),
    {
      id: "INJ-2101",
      tag: "INJ-2101",
      type: "injector",
      failState: "none",
      kind: "boundary",
      hasLimitSwitch: false,
      inLine: false,
      synthetic: false,
      fluid: "ethanol",
      x: 1100,
      y,
    },
  ],
  edges: [
    line("e-tk-v", "FT-2101", "UNLAB-valve-001", "ethanol", "a_to_b"),
    line("e-tk-pt", "FT-2101", "FPT-2101", "ethanol", "either", "instrument_tap"),
    line("e-v-cv", "UNLAB-valve-001", "CV-2101", "ethanol", "a_to_b"),
    line("e-cv-mv", "CV-2101", "MV-2101", "ethanol", "a_to_b"),
    line("e-mv-inj", "MV-2101", "INJ-2101", "ethanol", "a_to_b"),
  ],
};

export const gn2Reg: FluidGraph = {
  id: "gn2-reg",
  title: "GN2 regulator",
  sheet: "P-2200",
  rev: "A",
  fluids: [{ id: "nitrogen", label: "Nitrogen", ink: "press" }],
  nodes: [
    tank({ id: "TK-2201", tag: "TK-2201", fluid: "nitrogen", x: 150 }),
    pt({ id: "NPT-2201", tag: "NPT-2201", fluid: "nitrogen", x: 150, y: 150 }),
    valve({ id: "REG-2201", tag: "REG-2201", type: "regulator", failState: "none", fluid: "nitrogen", x: 430 }),
    {
      id: "TEE-2201",
      tag: null,
      type: "tee",
      failState: "none",
      kind: "junction",
      hasLimitSwitch: false,
      inLine: false,
      synthetic: true,
      fluid: "nitrogen",
      x: 680,
      y,
    },
    pt({ id: "NPT-2202", tag: "NPT-2202", fluid: "nitrogen", x: 680, y: 160 }),
    valve({ id: "SV-2201", tag: "SV-2201", type: "solenoid_valve", failState: "NC", fluid: "nitrogen", x: 900 }),
    {
      id: "HDR-2201",
      tag: "HDR-2201",
      type: "header",
      failState: "none",
      kind: "boundary",
      hasLimitSwitch: false,
      inLine: false,
      synthetic: false,
      fluid: "nitrogen",
      x: 1100,
      y,
    },
  ],
  edges: [
    line("g-tk-reg", "TK-2201", "REG-2201", "nitrogen", "a_to_b"),
    line("g-tk-pt", "TK-2201", "NPT-2201", "nitrogen", "either", "instrument_tap"),
    line("g-reg-tee", "REG-2201", "TEE-2201", "nitrogen", "a_to_b"),
    line("g-tee-pt", "TEE-2201", "NPT-2202", "nitrogen", "either", "instrument_tap"),
    line("g-tee-sv", "TEE-2201", "SV-2201", "nitrogen", "a_to_b"),
    line("g-sv-hdr", "SV-2201", "HDR-2201", "nitrogen", "a_to_b"),
  ],
};

export const EMPTY_GRAPH: FluidGraph = {
  id: "empty",
  title: "",
  sheet: "",
  rev: "A",
  fluids: [],
  nodes: [],
  edges: [],
};

export const FIXTURES = [nitrousRun, ethanolFeed, gn2Reg];

function sheetCoord(value: unknown) {
  const number = typeof value === "number" ? value : typeof value === "string" ? Number(value) : Number.NaN;
  if (!Number.isFinite(number)) return 0;
  return Math.min(100, Math.max(0, number)) * 10;
}

export type PlacedLabel = {
  id: string;
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
};

/** Keep sheet order, but give every label its own box so none are stacked or clipped. */
export function placeLabels(
  nodes: { id: string; tag: string | null; x: number; y: number }[],
  budget = 720,
): PlacedLabel[] {
  const height = 36;
  const gap = 14;
  const items = nodes.map((node) => {
    const label = node.tag?.trim() || node.id;
    return {
      id: node.id,
      label,
      width: Math.max(76, Math.ceil(label.length * 8.4 + 22)),
      height,
      x: node.x,
      y: node.y,
    };
  });
  if (items.length === 0) return [];
  const sorted = [...items].sort((a, b) => a.y - b.y || a.x - b.x || a.id.localeCompare(b.id));
  const low = Math.min(...items.map((item) => item.y));
  const high = Math.max(...items.map((item) => item.y));
  const rowGap = Math.max(48, (high - low) * 0.06);
  const rows: PlacedLabel[][] = [];
  for (const item of sorted) {
    const row = rows[rows.length - 1];
    const head = row?.[0];
    if (!row || !head || item.y - head.y > rowGap) rows.push([item]);
    else row.push(item);
  }
  let top = 0;
  for (const row of rows) {
    row.sort((a, b) => a.x - b.x || a.id.localeCompare(b.id));
    let left = 0;
    let band = top;
    for (const item of row) {
      if (left > 0 && left + item.width > budget) {
        band += height + gap;
        left = 0;
      }
      item.x = left + item.width / 2;
      item.y = band + height / 2;
      left += item.width + gap;
    }
    top = band + height + gap * 2;
  }
  return items;
}

export function explainGeminiError(raw: string) {
  const text = raw.replace(/\s+/g, " ").trim();
  if (/API_KEY_INVALID|API key not valid|invalid api key|permission denied/i.test(text)) {
    return "Gemini rejected the API key. Check it and try again.";
  }
  if (/quota|RESOURCE_EXHAUSTED|rate.?limit|429|exceeded your|billing|too many requests/i.test(text)) {
    return "The Gemini key is rate limited or out of quota. This step stopped. Wait, or use another key.";
  }
  if (/503|UNAVAILABLE/i.test(text)) return "Gemini is unavailable right now. This step stopped. Try again in a moment.";
  if (!text) return "Gemini did not answer. This step stopped.";
  return text.length > 240 ? `${text.slice(0, 240).trim()}…` : text;
}

function kindFor(type: NodeType): NodeKind {
  if (type === "tank" || type === "injector" || type === "header" || type === "vent") return "boundary";
  if (type === "tee" || type === "cross") return "junction";
  if (type === "pressure_transducer" || type === "temperature_transducer") return "instrument";
  return "process";
}

/** Turn one model read into a graph. Drops dangling endpoints and turns a lone transducer line into a tap. */
export function acceptExtract(input: unknown): { ok: true; graph: FluidGraph } | { ok: false; error: string } {
  const root = asRecord(input);
  if (!root || !Array.isArray(root.nodes)) return { ok: false, error: "The sheet read had no components." };
  const nodes: FluidNode[] = [];
  const seen = new Set<string>();
  for (const item of root.nodes) {
    const node = asRecord(item);
    if (!node || typeof node.id !== "string") continue;
    const id = node.id.trim();
    if (!id || seen.has(id)) continue;
    const type = typeof node.type === "string" && NODE_TYPES.has(node.type) ? (node.type as NodeType) : "unknown";
    const tag = typeof node.tag === "string" && node.tag.trim() ? node.tag.trim() : null;
    const kind =
      typeof node.kind === "string" && KINDS.has(node.kind as NodeKind) ? (node.kind as NodeKind) : kindFor(type);
    seen.add(id);
    nodes.push({
      id,
      tag,
      type,
      kind,
      failState: node.failState === "NC" || node.failState === "NO" ? node.failState : "none",
      hasLimitSwitch: node.hasLimitSwitch === true,
      inLine: false,
      synthetic: !tag && (kind === "process" || kind === "junction"),
      fluid: typeof node.fluid === "string" && node.fluid.trim() ? node.fluid.trim() : null,
      x: sheetCoord(node.x),
      y: sheetCoord(node.y),
    });
  }
  if (nodes.length === 0) return { ok: false, error: "The sheet read had no components." };
  const ids = new Set(nodes.map((node) => node.id));
  const edges: FluidEdge[] = [];
  const rawEdges = Array.isArray(root.edges) ? root.edges : [];
  for (const item of rawEdges) {
    const edge = asRecord(item);
    if (!edge || typeof edge.a !== "string" || typeof edge.b !== "string") continue;
    if (!ids.has(edge.a) || !ids.has(edge.b) || edge.a === edge.b) continue;
    const relation =
      typeof edge.relation === "string" && RELATIONS.has(edge.relation)
        ? (edge.relation as FluidEdge["relation"])
        : "process";
    const flow = typeof edge.flow === "string" && FLOWS.has(edge.flow as Flow) ? (edge.flow as Flow) : "unknown";
    edges.push({
      id: `e${edges.length + 1}`,
      a: edge.a,
      b: edge.b,
      relation,
      fluid: typeof edge.fluid === "string" ? edge.fluid : null,
      flow: relation === "instrument_tap" ? "either" : flow,
    });
  }
  for (const node of nodes) {
    if (node.type !== "pressure_transducer" && node.type !== "temperature_transducer") continue;
    const touching = edges.filter(
      (edge) => edge.relation === "process" && (edge.a === node.id || edge.b === node.id),
    );
    if (touching.length === 1 && touching[0]) {
      touching[0].relation = "instrument_tap";
      touching[0].flow = "either";
      node.kind = "instrument";
      node.inLine = false;
    } else if (touching.length >= 2) {
      node.inLine = true;
      node.kind = "instrument";
    }
  }
  const title = typeof root.title === "string" && root.title.trim() ? root.title.trim() : "Uploaded sheet";
  return {
    ok: true,
    graph: { id: "upload", title, sheet: "upload", rev: "A", fluids: [], nodes, edges },
  };
}

const COMPARISON =
  /^([A-Z][A-Z0-9]*(?:-[A-Z0-9]+)* > (?:MEOP|REG_SET|[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)*)|[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)*-LSW != [A-Z][A-Z0-9]*(?:-[A-Z0-9]+)*-CMD)$/;

const BANNED = /\b\d+(?:\.\d+)?\s*(?:psi|bar|mpa|kpa)\b|gpd|gumbel|percentile|peak-over|redraw|attitude|thrust vector/i;

export function keepComparisons(lines: string[], sensors: string[]) {
  const allowed = new Set(sensors);
  const aborts: string[] = [];
  const dropped: string[] = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (!COMPARISON.test(line)) {
      dropped.push(line);
      continue;
    }
    const tags = line.split(/ > | != /);
    const known = tags.every((tag) => tag === "MEOP" || tag === "REG_SET" || allowed.has(tag));
    if (!known || aborts.includes(line)) dropped.push(line);
    else aborts.push(line);
  }
  return { aborts, dropped };
}

export function keepHardware(lines: string[]) {
  const hardware: string[] = [];
  const dropped: string[] = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (COMPARISON.test(line) || BANNED.test(line)) dropped.push(line);
    else hardware.push(line);
  }
  return { hardware, dropped };
}

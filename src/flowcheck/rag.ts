import { displayTag, keepComparisons, keepHardware } from "./model.ts";
import type { CitedNote, FluidGraph } from "./model.ts";

export type Passage = {
  id: string;
  source: string;
  section: string;
  url: string;
  text: string;
};

export type ProcessLine = {
  id: string;
  label: string;
  nodeIds: string[];
  components: string[];
  fluids: string[];
};

export function cosine(left: number[], right: number[]) {
  let dot = 0;
  let leftNorm = 0;
  let rightNorm = 0;
  const length = Math.min(left.length, right.length);
  for (let index = 0; index < length; index += 1) {
    const a = left[index] ?? 0;
    const b = right[index] ?? 0;
    dot += a * b;
    leftNorm += a * a;
    rightNorm += b * b;
  }
  if (leftNorm === 0 || rightNorm === 0) return 0;
  return dot / Math.sqrt(leftNorm * rightNorm);
}

export function normalizeType(value: string) {
  return value.trim().toLowerCase().replace(/[\s-]+/g, "_");
}

export function searchQuery(input: { components: string[]; fluids: string[]; query?: string }) {
  const components = [...new Set(input.components.map(normalizeType).filter(Boolean))];
  const fluids = [...new Set(input.fluids.map((fluid) => fluid.trim().toLowerCase()).filter(Boolean))];
  const parts = [`Components: ${components.join(", ")}.`];
  if (fluids.length > 0) parts.push(`Fluids: ${fluids.join(", ")}.`);
  const query = input.query?.trim();
  if (query) parts.push(query);
  return parts.join(" ");
}

export function lineProfile(nodes: { type: string; fluid: string | null }[]) {
  return {
    components: [...new Set(nodes.map((node) => node.type))],
    fluids: [...new Set(nodes.map((node) => node.fluid).filter((fluid): fluid is string => Boolean(fluid)))],
  };
}

export function linesOn(graph: FluidGraph): ProcessLine[] {
  const adjacent = new Map<string, Set<string>>();
  for (const node of graph.nodes) adjacent.set(node.id, new Set());
  for (const edge of graph.edges) {
    if (edge.relation === "signal") continue;
    adjacent.get(edge.a)?.add(edge.b);
    adjacent.get(edge.b)?.add(edge.a);
  }
  const seen = new Set<string>();
  const lines: ProcessLine[] = [];
  for (const start of graph.nodes) {
    if (seen.has(start.id)) continue;
    const nodeIds: string[] = [];
    const queue = [start.id];
    seen.add(start.id);
    while (queue.length > 0) {
      const id = queue.shift();
      if (!id) continue;
      nodeIds.push(id);
      for (const next of adjacent.get(id) ?? []) {
        if (seen.has(next)) continue;
        seen.add(next);
        queue.push(next);
      }
    }
    const nodes = nodeIds.flatMap((id) => {
      const node = graph.nodes.find((item) => item.id === id);
      return node ? [node] : [];
    });
    const profile = lineProfile(nodes);
    const ends = nodes.filter(
      (node) => node.type === "tank" || node.type === "injector" || node.type === "header" || node.type === "vent",
    );
    const named = (ends.length > 0 ? ends : nodes.slice(0, 1)).map((node) => displayTag(node));
    lines.push({
      id: `line-${lines.length + 1}`,
      label: named.join(" – ") || `line ${lines.length + 1}`,
      nodeIds,
      components: profile.components,
      fluids: profile.fluids,
    });
  }
  return lines;
}

/** A partial type list is widened to every type on the line it overlaps. */
export function componentsForSearch(
  requested: { components: string[]; fluids: string[] },
  lines: ProcessLine[],
) {
  const components = requested.components.map(normalizeType).filter(Boolean);
  const fluids = requested.fluids.map((fluid) => fluid.trim().toLowerCase()).filter(Boolean);
  let best: ProcessLine | null = null;
  let bestScore = 0;
  for (const line of lines) {
    const have = new Set(line.components);
    const overlap = components.filter((type) => have.has(type)).length;
    if (overlap > bestScore) {
      best = line;
      bestScore = overlap;
    }
  }
  if (!best) {
    return { components: [...new Set(components)], fluids: [...new Set(fluids)], lineId: null as string | null };
  }
  return {
    components: [...new Set([...best.components, ...components])],
    fluids: [...new Set([...best.fluids, ...fluids])],
    lineId: best.id,
  };
}

export function keepCited(
  notes: { kind: string; text: string; why?: string; citation: string }[],
  retrieved: Passage[],
  sensors: string[],
) {
  const byId = new Map(retrieved.map((item) => [item.id, item]));
  const aborts: string[] = [];
  const hardware: string[] = [];
  const dropped: string[] = [];
  const kept: CitedNote[] = [];
  for (const note of notes) {
    const item = byId.get(note.citation.trim());
    if (!item) {
      dropped.push(note.text.trim() || note.citation);
      continue;
    }
    const why = note.why?.trim() ?? "";
    if (note.kind === "abort") {
      const filtered = keepComparisons([note.text], sensors);
      const expression = filtered.aborts[0];
      if (!expression) dropped.push(note.text.trim());
      else if (!aborts.includes(expression)) {
        aborts.push(expression);
        kept.push({
          kind: "abort",
          text: expression,
          why,
          citation: item.id,
          source: item.source,
          section: item.section,
          url: item.url,
          evidence: item.text,
        });
      }
      continue;
    }
    if (note.kind === "hardware") {
      const filtered = keepHardware([note.text]);
      const sentence = filtered.hardware[0];
      if (!sentence) dropped.push(note.text.trim());
      else {
        hardware.push(sentence);
        kept.push({
          kind: "hardware",
          text: sentence,
          why,
          citation: item.id,
          source: item.source,
          section: item.section,
          url: item.url,
          evidence: item.text,
        });
      }
      continue;
    }
    dropped.push(note.text.trim() || note.citation);
  }
  return { aborts, hardware, dropped, notes: kept };
}

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  acceptExtract,
  ethanolFeed,
  explainGeminiError,
  findingsFor,
  gn2Reg,
  issuesFor,
  keepComparisons,
  nitrousRun,
  placeLabels,
  spliceInline,
  withEdgeFlow,
  withLimit,
  withTag,
} from "./model.ts";
import type { FailState, FluidEdge, FluidGraph, FluidNode, NodeType } from "./model.ts";
import { componentsForSearch, cosine, keepCited, linesOn, searchQuery } from "./rag.ts";
import { chunkBody, loadChunks } from "./chunk.ts";

describe("abort comparisons", () => {
  it("arms tank MEOP and withholds reverse flow until direction is set", () => {
    const findings = findingsFor(nitrousRun);
    assert.ok(findings.aborts.some((card) => card.expression === "NPT-1301 > MEOP"));
    assert.equal(
      findings.aborts.some((card) => card.expression === "NPT-1302 > MEOP"),
      false,
    );
    assert.equal(
      findings.hardware.some((card) => card.enables === "PT-downstream > NPT-1301"),
      false,
    );
    assert.ok(findings.hardware.some((card) => card.id.startsWith("tt:")));
    assert.ok(findings.hardware.some((card) => card.enables === "MV-1301-LSW != MV-1301-CMD"));
  });

  it("arms NPT-1302 > NPT-1301 once both unknown edges have a direction", () => {
    let graph = withEdgeFlow(nitrousRun, "n-cv-pt", "a_to_b");
    graph = withEdgeFlow(graph, "n-pt-mv", "a_to_b");
    const findings = findingsFor(graph);
    assert.ok(findings.aborts.some((card) => card.expression === "NPT-1302 > NPT-1301"));
    assert.ok(issuesFor(graph).some((issue) => issue.id === "inline:NPT-1302"));
  });

  it("moves an in-line transducer onto a tap", () => {
    const graph = spliceInline(nitrousRun, "NPT-1302");
    assert.equal(
      issuesFor(graph).some((issue) => issue.fix === "splice"),
      false,
    );
    assert.ok(graph.edges.some((edge) => edge.id === "tap-NPT-1302"));
    assert.equal(
      graph.nodes.find((node) => node.id === "NPT-1302")?.inLine,
      false,
    );
  });

  it("asks for the missing downstream transducer on the ethanol feed", () => {
    const findings = findingsFor(ethanolFeed);
    assert.ok(findings.aborts.some((card) => card.expression === "FPT-2101 > MEOP"));
    const gap = findings.hardware.find((card) => card.id === "miss-down:CV-2101");
    assert.equal(gap?.enables, "PT-downstream > FPT-2101");
    assert.ok(issuesFor(ethanolFeed).some((issue) => issue.id === "tag:UNLAB-valve-001"));
    assert.equal(
      issuesFor(withTag(ethanolFeed, "UNLAB-valve-001", "FV-2101")).some((issue) => issue.id.startsWith("tag:")),
      false,
    );
  });

  it("arms both regulator comparisons on the nitrogen sheet", () => {
    const expressions = findingsFor(gn2Reg).aborts.map((card) => card.expression);
    assert.ok(expressions.includes("NPT-2202 > NPT-2201"));
    assert.ok(expressions.includes("NPT-2202 > REG_SET"));
    assert.ok(expressions.includes("NPT-2201 > MEOP"));
    assert.equal(findingsFor(gn2Reg).hardware.length, 0);
    assert.equal(issuesFor(gn2Reg).length, 0);
  });

  it("replaces the limit-switch recommendation once the switch is fitted", () => {
    const graph = withLimit(ethanolFeed, "MV-2101", true);
    const findings = findingsFor(graph);
    assert.ok(findings.aborts.some((card) => card.expression === "MV-2101-LSW != MV-2101-CMD"));
    assert.equal(
      findings.hardware.some((card) => card.id === "limit-miss:MV-2101"),
      false,
    );
  });
});

describe("extraction cleanup", () => {
  it("drops dangling endpoints and turns a single transducer line into a tap", () => {
    const result = acceptExtract({
      title: "Sheet",
      nodes: [
        { id: "TK", tag: "TK-1", type: "tank", x: 10, y: 50 },
        { id: "PT", tag: "PT-1", type: "pressure_transducer", x: 12, y: 20 },
        { id: "TEE", tag: null, type: "tee", x: 40, y: 50 },
      ],
      edges: [
        { a: "TK", b: "PT", relation: "process", flow: "a_to_b" },
        { a: "TK", b: "MISSING", relation: "process", flow: "a_to_b" },
        { a: "TEE", b: "GHOST", relation: "process", flow: "unknown" },
      ],
    });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.graph.edges.length, 1);
    assert.equal(result.graph.edges[0]?.relation, "instrument_tap");
    assert.equal(result.graph.nodes.find((node) => node.id === "PT")?.x, 120);
    assert.equal(result.graph.nodes.find((node) => node.id === "TEE")?.synthetic, true);
  });

  it("rejects statistics and sensors that are not on the sheet", () => {
    const kept = keepComparisons(
      ["NPT-1301 > MEOP", "NPT-1301 > 485 psi", "IMU > MEOP", "NPT-1301 > NPT-1302"],
      ["NPT-1301", "NPT-1302"],
    );
    assert.deepEqual(kept.aborts, ["NPT-1301 > MEOP", "NPT-1301 > NPT-1302"]);
    assert.equal(kept.dropped.length, 2);
  });

  it("keeps the extract and reason prompts in one file", () => {
    const prompt = readFileSync(new URL("../../prompts/flowcheck.md", import.meta.url), "utf8");
    assert.match(prompt, /^# extract/m);
    assert.match(prompt, /^# agent/m);
    assert.match(prompt, /search_requirements/);
    assert.match(prompt, /burst_disk/);
  });
});

function part(
  id: string,
  type: NodeType,
  fluid: string | null = null,
  failState: FailState = "none",
): FluidNode {
  return {
    id,
    tag: id,
    type,
    failState,
    kind: type === "tank" || type === "injector" ? "boundary" : type === "tee" ? "junction" : "process",
    hasLimitSwitch: false,
    inLine: false,
    synthetic: false,
    fluid,
    x: 0,
    y: 0,
  };
}

function link(a: string, b: string, flow: FluidEdge["flow"] = "a_to_b", relation: FluidEdge["relation"] = "process"): FluidEdge {
  return { id: `${a}:${b}:${relation}`, a, b, relation, fluid: null, flow };
}

function sheet(nodes: FluidNode[], edges: FluidEdge[]): FluidGraph {
  return { id: "case", title: "case", sheet: "case", rev: "A", fluids: [], nodes, edges };
}

describe("standards retrieval", () => {
  it("searches a line with every component type on it", () => {
    const lines = linesOn(nitrousRun);
    assert.equal(lines.length, 1);
    const types = [...new Set(nitrousRun.nodes.map((node) => node.type))].sort();
    assert.deepEqual([...lines[0].components].sort(), types);
    const widened = componentsForSearch({ components: ["check valve"], fluids: [] }, lines);
    assert.equal(widened.lineId, "line-1");
    assert.deepEqual([...widened.components].sort(), types);
    assert.ok(widened.fluids.includes("nitrous"));
    const query = searchQuery(widened);
    for (const type of types) assert.match(query, new RegExp(type));
  });

  it("chunks the standards in the repo and keeps the trapped-commodity clause", () => {
    const sample = chunkBody(
      "4.10.1 Relief devices shall protect the vessel.\n\n" +
        "Pressure ".repeat(120) +
        "\n\n4.10.3.2 Downstream of a regulator shall have a relief path so the outlet cannot exceed MAWP.",
    );
    assert.ok(sample.length >= 2);
    assert.ok(sample.some((piece) => piece.includes("4.10.1")));
    const chunks = loadChunks();
    assert.ok(chunks.length > 8);
    assert.ok(chunks.some((chunk) => /trapped in any part of the system/i.test(chunk.text)));
    assert.equal(new Set(chunks.map((chunk) => chunk.id)).size, chunks.length);
  });

  it("drops a note whose citation was not retrieved", () => {
    const retrieved = loadChunks().filter((chunk) => /rupture disks alone/i.test(chunk.text));
    assert.ok(retrieved[0]);
    const kept = keepCited(
      [
        {
          kind: "hardware",
          text: "Add a relief valve on TK-1. A burst disk alone does not protect the vessel.",
          why: "A disk alone does not reseat, so the vessel stays unprotected after it bursts.",
          citation: retrieved[0].id,
        },
        { kind: "hardware", text: "Invented requirement.", why: "", citation: "not-a-real-id" },
        { kind: "abort", text: "NPT-1 > 500 psi", why: "", citation: retrieved[0].id },
        { kind: "abort", text: "NPT-1 > MEOP", why: "", citation: retrieved[0].id },
      ],
      retrieved,
      ["NPT-1"],
    );
    assert.deepEqual(kept.aborts, ["NPT-1 > MEOP"]);
    assert.equal(kept.hardware.length, 1);
    assert.equal(kept.notes[0]?.citation, retrieved[0].id);
    assert.match(kept.notes[0]?.evidence ?? "", /rupture disks alone/i);
    assert.equal(kept.dropped.length, 2);
  });

  it("asks for a temperature sensor on a cryogen tank", () => {
    const graph = sheet(
      [part("TK", "tank", "ln2"), part("PT", "pressure_transducer", "ln2")],
      [link("TK", "PT", "either", "instrument_tap")],
    );
    const findings = findingsFor(graph);
    assert.ok(findings.hardware.some((card) => card.id === "tt:TK"));
    assert.ok(findings.aborts.some((card) => card.expression === "PT > MEOP"));
  });

  it("scores identical embeddings above orthogonal ones", () => {
    assert.ok(cosine([1, 0], [1, 0]) > cosine([1, 0], [0, 1]));
  });

  it("places every label without stacking them", () => {
    const placed = placeLabels([
      { id: "a", tag: "NPT-1301", x: 0, y: 0 },
      { id: "b", tag: "PV-1301", x: 0, y: 0 },
      { id: "c", tag: "CV-1301", x: 0, y: 0 },
      { id: "d", tag: "TK-1301", x: 400, y: 200 },
    ]);
    assert.equal(placed.length, 4);
    for (let i = 0; i < placed.length; i += 1) {
      for (let j = i + 1; j < placed.length; j += 1) {
        const a = placed[i];
        const b = placed[j];
        if (!a || !b) continue;
        const clear =
          Math.abs(a.x - b.x) >= (a.width + b.width) / 2 || Math.abs(a.y - b.y) >= (a.height + b.height) / 2;
        assert.equal(clear, true);
      }
    }
  });

  it("stops on a quota error with a readable message", () => {
    const message = explainGeminiError('429 RESOURCE_EXHAUSTED: Quota exceeded for quota metric');
    assert.match(message, /rate limited or out of quota/);
    assert.doesNotMatch(message, /RESOURCE_EXHAUSTED/);
  });
});


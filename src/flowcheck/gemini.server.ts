import { FunctionCallingConfigMode, GoogleGenAI } from "@google/genai";
import type { GenerateContentResponse } from "@google/genai";
import promptFile from "../../prompts/flowcheck.md?raw";
import modelFile from "../../config/gemini-model.txt?raw";
import { env } from "@/lib/env.server";
import { acceptExtract, displayTag, explainGeminiError, graphForPrompt, sensorLines } from "./model.ts";
import type { FluidGraph, RequirementSearch } from "./model.ts";
import { componentsForSearch, keepCited, linesOn } from "./rag.ts";
import { searchChunks } from "./embed.server.ts";

export const GEMINI_MODEL = modelFile.trim();

function section(name: string) {
  const match = promptFile.match(new RegExp(`^# ${name}\\n([\\s\\S]*?)(?=^# |$)`, "m"));
  return (match?.[1] ?? "").trim();
}

const extractPrompt = section("extract");
const agentPrompt = section("agent");

const SEARCH_TOOL = {
  name: "search_requirements",
  description:
    "Search the standards corpus for one process line. Pass every component type present on that line, every fluid on that line, and an optional query.",
  parametersJsonSchema: {
    type: "object",
    additionalProperties: false,
    required: ["components", "fluids"],
    properties: {
      components: {
        type: "array",
        items: { type: "string" },
        description: "Every component type on the line being considered.",
      },
      fluids: { type: "array", items: { type: "string" }, description: "Every fluid on that line." },
      query: { type: "string", description: "Optional words such as relief, trapped, vent, or isolation." },
    },
  },
};

async function generateJson(apiKey: string, contents: unknown, jsonSchema: Record<string, unknown>) {
  return callModel(apiKey, contents, { responseMimeType: "application/json", responseJsonSchema: jsonSchema });
}

async function generateTools(apiKey: string, contents: unknown, forceSearch: boolean) {
  return callModel(apiKey, contents, {
    tools: [{ functionDeclarations: [SEARCH_TOOL] }],
    ...(forceSearch
      ? {
          toolConfig: {
            functionCallingConfig: {
              mode: FunctionCallingConfigMode.ANY,
              allowedFunctionNames: ["search_requirements"],
            },
          },
        }
      : {}),
  });
}

async function callModel(apiKey: string, contents: unknown, config: Record<string, unknown>) {
  const key = apiKey.trim() || env("GEMINI_API_KEY");
  if (!key) return { ok: false as const, error: "Enter a Gemini API key." };
  const ai = new GoogleGenAI({ apiKey: key });
  let last = "Gemini did not answer. This step stopped.";
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: contents as never,
        config,
      });
      return { ok: true as const, response };
    } catch (error) {
      const raw = error instanceof Error ? error.message : String(error);
      last = explainGeminiError(raw);
      const transient = /503|UNAVAILABLE/i.test(raw) && !/quota|RESOURCE_EXHAUSTED|429/i.test(raw);
      if (attempt === 0 && transient) {
        await new Promise((resolve) => setTimeout(resolve, 1200));
        continue;
      }
      return { ok: false as const, error: last };
    }
  }
  return { ok: false as const, error: last };
}

const EXTRACT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["title", "nodes", "edges"],
  properties: {
    title: { type: "string" },
    nodes: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id", "type", "x", "y"],
        properties: {
          id: { type: "string" },
          tag: { type: "string" },
          type: { type: "string" },
          kind: { type: "string" },
          fluid: { type: "string" },
          failState: { type: "string" },
          hasLimitSwitch: { type: "boolean" },
          x: { type: "number" },
          y: { type: "number" },
        },
      },
    },
    edges: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["a", "b"],
        properties: {
          a: { type: "string" },
          b: { type: "string" },
          relation: { type: "string" },
          flow: { type: "string" },
        },
      },
    },
  },
};

const AGENT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["notes"],
  properties: {
    notes: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["kind", "text", "citation"],
        properties: {
          kind: { type: "string" },
          text: { type: "string" },
          citation: { type: "string" },
          why: { type: "string" },
        },
      },
    },
  },
};

export async function extractGraph(input: {
  apiKey: string;
  sheet: { mimeType: string; data: string };
  legend: { mimeType: string; data: string };
}) {
  const result = await generateJson(
    input.apiKey,
    [
      { text: "P&ID" },
      { inlineData: { mimeType: input.sheet.mimeType || "image/png", data: input.sheet.data } },
      { text: "Legend" },
      { inlineData: { mimeType: input.legend.mimeType || "image/png", data: input.legend.data } },
      { text: extractPrompt },
    ],
    EXTRACT_SCHEMA,
  );
  if (!result.ok) return result;
  try {
    return acceptExtract(JSON.parse(result.response.text ?? ""));
  } catch {
    return { ok: false as const, error: "The sheet read was not JSON." };
  }
}

function lineBlock(graph: FluidGraph) {
  return linesOn(graph)
    .map((line) => {
      const nodes = line.nodeIds
        .flatMap((id) => {
          const node = graph.nodes.find((item) => item.id === id);
          return node ? [node] : [];
        })
        .map((node) => {
          const fail = node.failState === "none" ? "" : ` fail-${node.failState}`;
          return `${displayTag(node)} ${node.type}${node.fluid ? ` ${node.fluid}` : ""}${fail}`;
        })
        .join(", ");
      return [
        `Line ${line.id} (${line.label})`,
        `components: ${line.components.join(", ")}`,
        `fluids: ${line.fluids.join(", ") || "(none)"}`,
        `nodes: ${nodes}`,
      ].join("\n");
    })
    .join("\n\n");
}

function stringList(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

function modelContent(response: GenerateContentResponse) {
  const content = response.candidates?.[0]?.content;
  if (content?.parts?.length) return content;
  return {
    role: "model",
    parts: (response.functionCalls ?? []).map((call) => ({ functionCall: call })),
  };
}

export async function reasonGraph(graph: FluidGraph, apiKey: string) {
  if (!agentPrompt) return { ok: false as const, model: GEMINI_MODEL, error: "The agent prompt is missing." };
  const key = apiKey.trim() || env("GEMINI_API_KEY");
  if (!key) return { ok: false as const, model: GEMINI_MODEL, error: "GEMINI_API_KEY is not set." };
  const lines = linesOn(graph);
  const prompt = agentPrompt
    .replaceAll("{{lines}}", lineBlock(graph) || "(no lines)")
    .replaceAll("{{graph_json}}", JSON.stringify(graphForPrompt(graph)))
    .replaceAll("{{sensor_list}}", sensorLines(graph).join("\n") || "(none)");
  const contents: unknown[] = [{ role: "user", parts: [{ text: prompt }] }];
  const retrieved = new Map<string, Awaited<ReturnType<typeof searchChunks>>[number]>();
  const searches: RequirementSearch[] = [];
  const covered = new Set<string>();

  for (let turn = 0; turn < 4 && searches.length < 3; turn += 1) {
    const step = await generateTools(apiKey, contents, covered.size < lines.length);
    if (!step.ok) return { ok: false as const, model: GEMINI_MODEL, error: step.error };
    const calls = step.response.functionCalls ?? [];
    if (calls.length === 0) break;
    contents.push(modelContent(step.response));
    const parts: unknown[] = [];
    for (const call of calls) {
      if (searches.length >= 3) {
        parts.push({
          functionResponse: {
            id: call.id,
            name: call.name ?? "search_requirements",
            response: { error: "Search limit reached. Return the notes JSON." },
          },
        });
        continue;
      }
      const args = call.args ?? {};
      const expanded = componentsForSearch(
        { components: stringList(args.components), fluids: stringList(args.fluids) },
        lines,
      );
      const query = typeof args.query === "string" ? args.query : "";
      let hits: Awaited<ReturnType<typeof searchChunks>>;
      try {
        hits = await searchChunks(key, {
          components: expanded.components,
          fluids: expanded.fluids,
          query,
        });
      } catch (error) {
        return {
          ok: false as const,
          model: GEMINI_MODEL,
          error: error instanceof Error ? error.message : "Could not search the standards.",
        };
      }
      for (const hit of hits) retrieved.set(hit.id, hit);
      if (expanded.lineId) covered.add(expanded.lineId);
      const record = {
        lineId: expanded.lineId,
        components: expanded.components,
        fluids: expanded.fluids,
        query,
        ids: hits.map((hit) => hit.id),
      };
      searches.push(record);
      parts.push({
        functionResponse: {
          id: call.id,
          name: "search_requirements",
          response: {
            line: expanded.lineId,
            components: expanded.components,
            fluids: expanded.fluids,
            note: "Searched with every component type on the matching line.",
            unsearchedLines: lines.filter((line) => !covered.has(line.id)).map((line) => line.id),
            requirements: hits.map((hit) => ({
              id: hit.id,
              source: hit.source,
              section: hit.section,
              text: hit.text,
            })),
          },
        },
      });
    }
    contents.push({ role: "user", parts });
  }

  for (const line of lines) {
    if (covered.has(line.id) || searches.length >= 3) continue;
    let hits: Awaited<ReturnType<typeof searchChunks>>;
    try {
      hits = await searchChunks(key, {
        components: line.components,
        fluids: line.fluids,
      });
    } catch (error) {
      return {
        ok: false as const,
        model: GEMINI_MODEL,
        error: error instanceof Error ? error.message : "Could not search the standards.",
      };
    }
    for (const hit of hits) retrieved.set(hit.id, hit);
    covered.add(line.id);
    searches.push({
      lineId: line.id,
      components: line.components,
      fluids: line.fluids,
      query: "",
      ids: hits.map((hit) => hit.id),
    });
    contents.push({
      role: "user",
      parts: [
        {
          text: `Backend search for ${line.id} with components ${line.components.join(", ")}.\n${hits
            .map((hit) => `${hit.id}: ${hit.text}`)
            .join("\n")}`,
        },
      ],
    });
  }

  const ids = [...retrieved.keys()];
  contents.push({
    role: "user",
    parts: [
      {
        text: `Stop searching. Return the notes JSON now. Cite only these ids: ${ids.join(", ") || "(none)"}.`,
      },
    ],
  });
  const final = await generateJson(apiKey, contents, AGENT_SCHEMA);
  if (!final.ok) return { ok: false as const, model: GEMINI_MODEL, error: final.error };
  try {
    const value = JSON.parse(final.response.text ?? "") as { notes?: unknown };
    const incoming = Array.isArray(value.notes) ? value.notes : [];
    const notes = incoming.flatMap((item) => {
      if (!item || typeof item !== "object") return [];
      const note = item as { kind?: unknown; text?: unknown; citation?: unknown; why?: unknown };
      if (typeof note.kind !== "string" || typeof note.text !== "string" || typeof note.citation !== "string") {
        return [];
      }
      return [{ kind: note.kind, text: note.text, citation: note.citation, why: typeof note.why === "string" ? note.why : "" }];
    });
    const kept = keepCited(notes, [...retrieved.values()], sensorLines(graph));
    return {
      ok: true as const,
      model: GEMINI_MODEL,
      aborts: kept.aborts,
      hardware: kept.hardware,
      dropped: kept.dropped,
      notes: kept.notes,
      searches,
    };
  } catch {
    return { ok: false as const, model: GEMINI_MODEL, error: "The reasoning pass was not JSON." };
  }
}

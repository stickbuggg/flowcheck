import { createServerFn } from "@tanstack/react-start";
import type { FluidGraph } from "./model.ts";

export const getConfig = createServerFn({ method: "GET" }).handler(async () => {
  const { GEMINI_MODEL } = await import("./gemini.server.ts");
  const { env } = await import("@/lib/env.server");
  return { model: GEMINI_MODEL, hasKey: Boolean(env("GEMINI_API_KEY")) };
});

export const extractSheet = createServerFn({ method: "POST" })
  .validator((data: { apiKey?: string; sheet?: { mimeType?: string; data?: string }; legend?: { mimeType?: string; data?: string } }) => {
    if (!data?.sheet?.data || !data.legend?.data) throw new Error("Upload the P&ID and the legend.");
    return {
      apiKey: typeof data.apiKey === "string" ? data.apiKey : "",
      sheet: { mimeType: data.sheet.mimeType || "image/png", data: data.sheet.data },
      legend: { mimeType: data.legend.mimeType || "image/png", data: data.legend.data },
    };
  })
  .handler(async ({ data }) => {
    const { extractGraph } = await import("./gemini.server.ts");
    return extractGraph(data);
  });

function hasGraph(data: unknown): data is { graph: FluidGraph } {
  if (!data || typeof data !== "object") return false;
  const graph = (data as { graph?: FluidGraph }).graph;
  return Boolean(graph && Array.isArray(graph.nodes) && Array.isArray(graph.edges));
}

export const runReasoning = createServerFn({ method: "POST" })
  .validator((data: { graph: FluidGraph; apiKey?: string }) => {
    if (!hasGraph(data)) throw new Error("Missing graph");
    return { graph: data.graph, apiKey: typeof data.apiKey === "string" ? data.apiKey : "" };
  })
  .handler(async ({ data }) => {
    const { reasonGraph } = await import("./gemini.server.ts");
    return reasonGraph(data.graph, data.apiKey);
  });

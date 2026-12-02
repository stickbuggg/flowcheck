import { GoogleGenAI } from "@google/genai";
import embedModelFile from "../../config/gemini-embed.txt?raw";
import { loadChunks } from "./chunk.ts";
import type { Chunk } from "./chunk.ts";
import { searchQuery, cosine } from "./rag.ts";
import { explainGeminiError } from "./model.ts";

const EMBED_MODEL = embedModelFile.trim();
const DIM = 768;

type Indexed = { chunk: Chunk; vector: number[] };

const cache = new Map<string, Indexed[]>();

async function embed(apiKey: string, texts: string[], taskType: string) {
  const ai = new GoogleGenAI({ apiKey });
  const vectors: number[][] = [];
  for (let index = 0; index < texts.length; index += 16) {
    const batch = texts.slice(index, index + 16);
    const response = await ai.models.embedContent({
      model: EMBED_MODEL,
      contents: batch,
      config: { taskType, outputDimensionality: DIM },
    });
    const rows = response.embeddings ?? [];
    if (rows.length !== batch.length) throw new Error("The embedding response did not match the batch.");
    for (const row of rows) {
      if (!row.values?.length) throw new Error("An embedding came back empty.");
      vectors.push(row.values);
    }
  }
  return vectors;
}

export async function searchChunks(
  apiKey: string,
  input: { components: string[]; fluids: string[]; query?: string },
  limit = 6,
) {
  let indexed = cache.get(apiKey);
  if (!indexed) {
    const chunks = loadChunks();
    let vectors: number[][];
    try {
      vectors = await embed(
        apiKey,
        chunks.map((chunk) => `${chunk.source} ${chunk.section}\n${chunk.text}`),
        "RETRIEVAL_DOCUMENT",
      );
    } catch (error) {
      throw new Error(explainGeminiError(error instanceof Error ? error.message : String(error)));
    }
    indexed = chunks.map((chunk, index) => ({ chunk, vector: vectors[index] ?? [] }));
    cache.set(apiKey, indexed);
  }
  let queryVector: number[] | undefined;
  try {
    [queryVector] = await embed(apiKey, [searchQuery(input)], "RETRIEVAL_QUERY");
  } catch (error) {
    throw new Error(explainGeminiError(error instanceof Error ? error.message : String(error)));
  }
  return indexed
    .map((row) => ({ ...row.chunk, score: cosine(queryVector ?? [], row.vector) }))
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
    .slice(0, limit);
}

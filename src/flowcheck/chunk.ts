import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export type Chunk = {
  id: string;
  source: string;
  section: string;
  url: string;
  text: string;
};

const MAX = 900;

export function chunkBody(text: string, max = MAX) {
  const cleaned = text.replace(/Select Status/g, " ").replace(/\r/g, "");
  const blocks = cleaned
    .split(/\n{2,}/)
    .map((block) => block.replace(/\s+/g, " ").trim())
    .filter((block) => block.length > 40);
  const pieces: string[] = [];
  let buffer = "";
  const push = (value: string) => {
    const trimmed = value.trim();
    if (trimmed.length > 40) pieces.push(trimmed);
  };
  for (const block of blocks) {
    if (block.length > max) {
      if (buffer) push(buffer);
      buffer = "";
      let sentence = "";
      for (const part of block.split(/(?<=[.])\s+/)) {
        if (sentence && sentence.length + part.length + 1 > max) {
          push(sentence);
          sentence = part;
        } else sentence = sentence ? `${sentence} ${part}` : part;
      }
      if (sentence) push(sentence);
      continue;
    }
    if (buffer && buffer.length + block.length + 1 > max) {
      push(buffer);
      buffer = block;
    } else buffer = buffer ? `${buffer} ${block}` : block;
  }
  if (buffer) push(buffer);
  return pieces;
}

function sectionOf(text: string) {
  const match = text.match(/\b(\d+(?:\.\d+){2,})\b/);
  return match?.[1] ?? "excerpt";
}

export function loadChunks(): Chunk[] {
  const dir = fileURLToPath(new URL("../../corpus/sources/", import.meta.url));
  const chunks: Chunk[] = [];
  for (const name of readdirSync(dir).filter((file) => file.endsWith(".txt")).sort()) {
    const raw = readFileSync(`${dir}/${name}`, "utf8");
    const source = raw.match(/^SOURCE (.+)$/m)?.[1]?.trim() ?? name;
    const url = raw.match(/^URL (\S+)$/m)?.[1]?.trim() ?? "";
    const body = raw.replace(/^SOURCE .+\n/m, "").replace(/^URL .+\n/m, "");
    const slug = name.replace(/\.txt$/, "");
    chunkBody(body).forEach((text, index) => {
      chunks.push({ id: `${slug}-${index + 1}`, source, section: sectionOf(text), url, text });
    });
  }
  return chunks;
}

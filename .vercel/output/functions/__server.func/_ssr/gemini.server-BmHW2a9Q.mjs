import { env } from "./env.server-DRkkE6Ij.mjs";
import { i as graphForPrompt, n as acceptExtract, o as keepComparisons, s as keepHardware, u as sensorLines } from "./model-BOYQUihW.mjs";
import { t as GoogleGenAI } from "../_libs/@google/genai.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/gemini.server-BmHW2a9Q.js
var GEMINI_MODEL = "gemini-3.5-flash-lite\n".trim();
function section(name) {
	return ("# extract\n\nThe image is one P&ID sheet for a ground hotfire stand. Read it once and return JSON only.\n\n{\"title\":\"short name\",\"nodes\":[{\"id\":\"TK-1\",\"tag\":\"TK-1\",\"type\":\"tank\",\"kind\":\"boundary\",\"fluid\":\"nitrous\",\"x\":12,\"y\":48}],\"edges\":[{\"a\":\"TK-1\",\"b\":\"PV-1\",\"relation\":\"process\",\"flow\":\"a_to_b\"}]}\n\ntype is one of tank, pump, orifice, check_valve, relief_valve, regulator, solenoid_valve, actuated_valve, manual_valve, flex_hose, pressure_transducer, temperature_transducer, tee, cross, vent, injector, header, unknown.\n\nkind is process, instrument, junction, or boundary. flow is a_to_b, b_to_a, or unknown. relation is process or instrument_tap.\n\nx and y are percents of this image, origin at the top left, in the orientation the drawing already has.\n\nA tee or a cross is a node, even with no tag. tag is null when the drawing has no tag. A line that only crosses another line is not a node. Every edge endpoint is the id of a node you included. A transducer on a tap uses instrument_tap. Use a process edge for a transducer only when it is drawn in the pipe. Do not add sensors, valves, or flight instruments that are not drawn. Do not return abort text.\n\n# reason\n\nYou check a ground hotfire fluid graph. Return JSON only.\n\n{\"aborts\":[\"TAG > MEOP\"],\"hardware\":[\"Add a pressure transducer on TK-1.\"]}\n\nAn abort is only one of these forms, using tags from the sensor list: TAG > MEOP, TAG > REG_SET, TAG_A > TAG_B, TAG-LSW != TAG-CMD.\n\nNo numbers, units, statistics, or flight sensors. Do not redraw the sheet. Hardware is one written sentence. If nothing applies, use an empty array.\n\nGraph:\n\n{{graph_json}}\n\nSensors:\n\n{{sensor_list}}\n".match(new RegExp(`^# ${name}\\n([\\s\\S]*?)(?=^# |$)`, "m"))?.[1] ?? "").trim();
}
var extractPrompt = section("extract");
var reasonPrompt = section("reason");
async function generate(contents, jsonSchema) {
	const key = env("GEMINI_API_KEY");
	if (!key) return {
		ok: false,
		error: "GEMINI_API_KEY is not set."
	};
	const ai = new GoogleGenAI({ apiKey: key });
	let last = "Gemini did not return";
	for (let attempt = 0; attempt < 3; attempt += 1) try {
		return {
			ok: true,
			text: (await ai.models.generateContent({
				model: "gemini-3.5-flash-lite",
				contents,
				config: {
					responseMimeType: "application/json",
					responseJsonSchema: jsonSchema
				}
			})).text ?? ""
		};
	} catch (error) {
		last = error instanceof Error ? error.message : String(error);
		if (attempt < 2 && /429|503|RESOURCE_EXHAUSTED|UNAVAILABLE/.test(last)) {
			await new Promise((resolve) => setTimeout(resolve, 1500 * (attempt + 1)));
			continue;
		}
		return {
			ok: false,
			error: last
		};
	}
	return {
		ok: false,
		error: last
	};
}
var EXTRACT_SCHEMA = {
	type: "object",
	additionalProperties: false,
	required: [
		"title",
		"nodes",
		"edges"
	],
	properties: {
		title: { type: "string" },
		nodes: {
			type: "array",
			items: {
				type: "object",
				additionalProperties: false,
				required: [
					"id",
					"type",
					"x",
					"y"
				],
				properties: {
					id: { type: "string" },
					tag: { type: "string" },
					type: { type: "string" },
					kind: { type: "string" },
					fluid: { type: "string" },
					failState: { type: "string" },
					hasLimitSwitch: { type: "boolean" },
					x: { type: "number" },
					y: { type: "number" }
				}
			}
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
					flow: { type: "string" }
				}
			}
		}
	}
};
var REASON_SCHEMA = {
	type: "object",
	additionalProperties: false,
	required: ["aborts", "hardware"],
	properties: {
		aborts: {
			type: "array",
			items: { type: "string" }
		},
		hardware: {
			type: "array",
			items: { type: "string" }
		}
	}
};
async function extractGraph(input) {
	const result = await generate([{ inlineData: {
		mimeType: input.mimeType || "image/png",
		data: input.data
	} }, { text: extractPrompt }], EXTRACT_SCHEMA);
	if (!result.ok) return result;
	try {
		return acceptExtract(JSON.parse(result.text));
	} catch {
		return {
			ok: false,
			error: "The sheet read was not JSON."
		};
	}
}
async function reasonGraph(graph) {
	const result = await generate(reasonPrompt.replaceAll("{{graph_json}}", JSON.stringify(graphForPrompt(graph))).replaceAll("{{sensor_list}}", sensorLines(graph).join("\n") || "(none)"), REASON_SCHEMA);
	if (!result.ok) return {
		ok: false,
		model: GEMINI_MODEL,
		error: result.error
	};
	try {
		const value = JSON.parse(result.text);
		const abortsIn = Array.isArray(value.aborts) ? value.aborts.map(String) : [];
		const hardwareIn = Array.isArray(value.hardware) ? value.hardware.map(String) : [];
		const comparisons = keepComparisons(abortsIn, sensorLines(graph));
		const hardware = keepHardware(hardwareIn);
		return {
			ok: true,
			model: GEMINI_MODEL,
			aborts: comparisons.aborts,
			hardware: hardware.hardware,
			dropped: [...comparisons.dropped, ...hardware.dropped]
		};
	} catch {
		return {
			ok: false,
			model: GEMINI_MODEL,
			error: "The reasoning pass was not JSON."
		};
	}
}
//#endregion
export { GEMINI_MODEL, extractGraph, reasonGraph };

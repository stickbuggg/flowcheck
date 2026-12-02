import { n as TSS_SERVER_FUNCTION, t as createServerFn } from "./ssr.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/gemini-CUn5UxYC.js
var createServerRpc = (serverFnMeta, splitImportFn) => {
	const url = "/_serverFn/" + serverFnMeta.id;
	return Object.assign(splitImportFn, {
		url,
		serverFnMeta,
		[TSS_SERVER_FUNCTION]: true
	});
};
var getConfig_createServerFn_handler = createServerRpc({
	id: "b21a05c5f5c3ac44f74f9d97c087f7ac008035dc42939d704c45da768410862b",
	name: "getConfig",
	filename: "src/flowcheck/gemini.ts"
}, (opts) => getConfig.__executeServer(opts));
var getConfig = createServerFn({ method: "GET" }).handler(getConfig_createServerFn_handler, async () => {
	const { GEMINI_MODEL } = await import("./gemini.server-BmHW2a9Q.mjs");
	const { env } = await import("./env.server-DRkkE6Ij.mjs");
	return {
		model: GEMINI_MODEL,
		hasKey: Boolean(env("GEMINI_API_KEY"))
	};
});
var extractSheet_createServerFn_handler = createServerRpc({
	id: "0ee5fd4d51ae3c16cbdfbb8cd5aa2d91487f8927760697039bc4aa4828a4b85e",
	name: "extractSheet",
	filename: "src/flowcheck/gemini.ts"
}, (opts) => extractSheet.__executeServer(opts));
var extractSheet = createServerFn({ method: "POST" }).validator((data) => {
	if (!data || typeof data.data !== "string" || data.data.length === 0) throw new Error("Missing sheet image");
	return {
		mimeType: typeof data.mimeType === "string" ? data.mimeType : "image/png",
		data: data.data
	};
}).handler(extractSheet_createServerFn_handler, async ({ data }) => {
	const { extractGraph } = await import("./gemini.server-BmHW2a9Q.mjs");
	return extractGraph(data);
});
function hasGraph(data) {
	if (!data || typeof data !== "object") return false;
	const graph = data.graph;
	return Boolean(graph && Array.isArray(graph.nodes) && Array.isArray(graph.edges));
}
var runReasoning_createServerFn_handler = createServerRpc({
	id: "20b1c91e6ebf74f7bc160ce9365269af840aa7758b3b7b1681b234933488cb54",
	name: "runReasoning",
	filename: "src/flowcheck/gemini.ts"
}, (opts) => runReasoning.__executeServer(opts));
var runReasoning = createServerFn({ method: "POST" }).validator((data) => {
	if (!hasGraph(data)) throw new Error("Missing graph");
	return data;
}).handler(runReasoning_createServerFn_handler, async ({ data }) => {
	const { reasonGraph } = await import("./gemini.server-BmHW2a9Q.mjs");
	return reasonGraph(data.graph);
});
//#endregion
export { extractSheet_createServerFn_handler, getConfig_createServerFn_handler, runReasoning_createServerFn_handler };

import { o as __toESM } from "../_runtime.mjs";
import { U as isRedirect, b as require_jsx_runtime, q as require_react, y as useRouter } from "../_libs/@tanstack/react-router+[...].mjs";
import { a as issuesFor, c as nodeById, d as shutdownAction, f as spliceInline, h as withTag, l as parseGraph, m as withLimit, p as withEdgeFlow, r as findingsFor, t as FIXTURES } from "./model-BOYQUihW.mjs";
import { i as runReasoning, n as Route, r as extractSheet } from "./router-B8pNINFM.mjs";
import { t as clsx } from "../_libs/clsx.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/routes-DPswWygv.js
var import_react = /* @__PURE__ */ __toESM(require_react());
var import_jsx_runtime = require_jsx_runtime();
function useServerFn(serverFn) {
	const router = useRouter();
	return import_react.useCallback(async (...args) => {
		try {
			const res = await serverFn(...args);
			if (isRedirect(res)) throw res;
			return res;
		} catch (err) {
			if (isRedirect(err)) {
				err.options._fromLocation = router.stores.location.get();
				return router.navigate(router.resolveRedirect(err).options);
			}
			throw err;
		}
	}, [router, serverFn]);
}
function cx(...parts) {
	return clsx(parts);
}
function FlowCheck({ config }) {
	const [graph, setGraph] = (0, import_react.useState)(() => structuredClone(FIXTURES[0]));
	const [selected, setSelected] = (0, import_react.useState)(null);
	const [locked, setLocked] = (0, import_react.useState)(false);
	const [notice, setNotice] = (0, import_react.useState)(null);
	const [copied, setCopied] = (0, import_react.useState)(false);
	const [copiedJson, setCopiedJson] = (0, import_react.useState)(false);
	const [pending, setPending] = (0, import_react.useState)(false);
	const [reasoning, setReasoning] = (0, import_react.useState)(null);
	const [sheetImage, setSheetImage] = (0, import_react.useState)(null);
	const [placing, setPlacing] = (0, import_react.useState)(false);
	const [dragging, setDragging] = (0, import_react.useState)(false);
	const fileRef = (0, import_react.useRef)(null);
	const imageRef = (0, import_react.useRef)(null);
	const dragDepth = (0, import_react.useRef)(0);
	const imageUrl = (0, import_react.useRef)(null);
	const placeToken = (0, import_react.useRef)(0);
	const run = useServerFn(runReasoning);
	const extract = useServerFn(extractSheet);
	const findings = findingsFor(graph);
	const issues = issuesFor(graph);
	const graphJson = JSON.stringify(graph, null, 2);
	(0, import_react.useEffect)(() => {
		return () => {
			if (imageUrl.current) URL.revokeObjectURL(imageUrl.current);
		};
	}, []);
	function useImage(file) {
		if (!file.type.startsWith("image/")) {
			setNotice("That file is not an image.");
			return;
		}
		if (imageUrl.current) URL.revokeObjectURL(imageUrl.current);
		const url = URL.createObjectURL(file);
		imageUrl.current = url;
		setSheetImage({
			url,
			name: file.name
		});
		setNotice(null);
		setReasoning(null);
		setSelected(null);
		const token = placeToken.current + 1;
		placeToken.current = token;
		if (!config.hasKey) {
			setNotice("Set GEMINI_API_KEY to read a sheet.");
			return;
		}
		setPlacing(true);
		readImage(file).then((data) => extract({ data: {
			mimeType: file.type || "image/png",
			data
		} })).then((result) => {
			if (token !== placeToken.current) return;
			if (result.ok) setGraph(result.graph);
			else setNotice(result.error);
		}).catch((error) => {
			if (token !== placeToken.current) return;
			setNotice(error instanceof Error ? error.message : "Could not read the sheet.");
		}).finally(() => {
			if (token === placeToken.current) setPlacing(false);
		});
	}
	function load(next) {
		setGraph(structuredClone(next));
		setSelected(null);
		setLocked(false);
		setNotice(null);
		setReasoning(null);
	}
	function edit(next) {
		setGraph(next);
		setSelected((current) => {
			if (!current) return current;
			return (current.kind === "node" ? next.nodes.some((node) => node.id === current.id) : next.edges.some((edge) => edge.id === current.id)) ? current : null;
		});
	}
	async function onReason() {
		setPending(true);
		setNotice(null);
		try {
			setReasoning(await run({ data: { graph } }));
		} catch (error) {
			setReasoning({
				ok: false,
				model: config.model,
				error: error instanceof Error ? error.message : "Reasoning failed."
			});
		} finally {
			setPending(false);
		}
	}
	async function onCopy() {
		const lines = [
			graph.title,
			"",
			"Abort conditions",
			...findings.aborts.length ? findings.aborts.map((card) => card.expression) : ["None"],
			"",
			findings.aborts.length ? `Action: ${shutdownAction()}` : "",
			"",
			"Hardware to add",
			...findings.hardware.length ? findings.hardware.map((card) => card.enables ? `${card.text} Comparison: ${card.enables}` : card.text) : ["None"]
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
	const selectedNode = selected?.kind === "node" ? nodeById(graph, selected.id) : void 0;
	const selectedEdge = selected?.kind === "edge" ? graph.edges.find((edge) => edge.id === selected.id) : void 0;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "flex min-h-dvh flex-col bg-paper text-ink",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", {
				className: "border-b border-line bg-sheet",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex flex-wrap items-end gap-x-6 gap-y-3 px-4 py-3",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "mr-auto",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", {
									className: "text-xl font-medium leading-none",
									children: "FlowCheck"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "mt-2 h-0.5 w-8 bg-abort" }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "mt-2 text-sm text-muted",
									children: "Sheet against graph"
								})
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "flex flex-wrap gap-2",
							role: "tablist",
							"aria-label": "Sheets",
							children: FIXTURES.map((sheet) => {
								const pressed = sheet.id === graph.id;
								return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									role: "tab",
									"aria-pressed": pressed,
									className: cx("h-11 px-3 text-sm", pressed ? "bg-ink text-sheet" : "border border-line bg-sheet text-ink"),
									onClick: () => load(sheet),
									children: sheet.title
								}, sheet.id);
							})
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							className: "h-11 border border-line bg-sheet px-3 text-sm",
							onClick: () => imageRef.current?.click(),
							children: "Open P&ID"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							className: "h-11 border border-line bg-sheet px-3 text-sm",
							onClick: () => fileRef.current?.click(),
							children: "Open JSON"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							ref: imageRef,
							type: "file",
							accept: "image/*",
							className: "sr-only",
							onChange: (event) => {
								const file = event.target.files?.[0];
								event.target.value = "";
								if (file) useImage(file);
							}
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							ref: fileRef,
							type: "file",
							accept: "application/json,.json",
							className: "sr-only",
							onChange: (event) => {
								const file = event.target.files?.[0];
								event.target.value = "";
								if (!file) return;
								file.text().then((text) => {
									try {
										const parsed = parseGraph(JSON.parse(text));
										if (!parsed.ok) {
											setNotice(parsed.error);
											return;
										}
										load(parsed.graph);
									} catch {
										setNotice("That file is not JSON.");
									}
								});
							}
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							className: cx("h-11 px-4 text-sm", locked ? "border border-ink bg-sheet" : "bg-ink text-sheet"),
							onClick: () => setLocked((value) => !value),
							children: locked ? "Unlock" : "Lock sheet"
						})
					]
				}), notice ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "px-4 pb-3 text-sm text-abort",
					children: notice
				}) : null]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "workbench-split",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
					className: "compare grid min-w-0 gap-3 bg-paper p-3 sm:p-4",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: cx("flex min-h-72 flex-col border bg-sheet", dragging ? "border-ink" : "border-line"),
						onDragEnter: (event) => {
							event.preventDefault();
							dragDepth.current += 1;
							setDragging(true);
						},
						onDragOver: (event) => event.preventDefault(),
						onDragLeave: () => {
							dragDepth.current -= 1;
							if (dragDepth.current <= 0) {
								dragDepth.current = 0;
								setDragging(false);
							}
						},
						onDrop: (event) => {
							event.preventDefault();
							dragDepth.current = 0;
							setDragging(false);
							const file = event.dataTransfer.files[0];
							if (file) useImage(file);
						},
						children: [sheetImage ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
							src: sheetImage.url,
							alt: sheetImage.name,
							className: "sheet-photo w-full object-contain"
						}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex flex-1 flex-col items-start justify-center px-6 py-16",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "text-sm",
									children: "No sheet loaded."
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "mt-2 max-w-sm text-sm text-pretty text-muted",
									children: "Open the P&ID screenshot. The program does not redraw it."
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									className: "mt-4 h-11 border border-ink px-3 text-sm",
									onClick: () => imageRef.current?.click(),
									children: "Open P&ID"
								})
							]
						}), sheetImage ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center justify-between gap-3 border-t border-line px-3 py-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "min-w-0 truncate font-mono text-sm text-muted",
								children: sheetImage.name
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								className: "h-11 shrink-0 px-2 text-sm text-muted",
								onClick: () => {
									if (imageUrl.current) URL.revokeObjectURL(imageUrl.current);
									imageUrl.current = null;
									setSheetImage(null);
								},
								children: "Remove"
							})]
						}) : null]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex min-h-72 min-w-0 flex-col border border-line bg-sheet",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center justify-between gap-3 border-b border-line px-3 py-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
								className: "text-sm",
								children: "Labels"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								className: "h-11 px-2 text-sm text-muted",
								onClick: () => void onCopyJson(),
								children: copiedJson ? "Copied" : "Copy JSON"
							})]
						}), placing ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "px-4 py-16 text-sm text-muted",
							children: "Reading the sheet."
						}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LabelTree, {
							graph,
							selectedId: selected?.kind === "node" ? selected.id : null,
							onSelect: (id) => setSelected({
								kind: "node",
								id
							})
						})]
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("aside", {
					className: "min-w-0 border-t border-line bg-sheet lg:border-t-0 lg:border-l",
					children: [
						selectedNode ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
							className: "border-b border-line px-4 py-4",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
									className: "text-sm text-muted",
									children: "Selected"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
									className: "mt-3 block text-sm",
									htmlFor: "tag-field",
									children: ["Tag", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										id: "tag-field",
										value: selectedNode.tag ?? "",
										disabled: locked,
										spellCheck: false,
										autoComplete: "off",
										className: "mt-1 h-11 w-full border border-line bg-sheet px-3 font-mono text-sm",
										onChange: (event) => edit(withTag(graph, selectedNode.id, event.target.value))
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "mt-2 text-sm text-muted",
									children: selectedNode.type.replaceAll("_", " ")
								}),
								selectedNode.type === "actuated_valve" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									disabled: locked,
									className: "mt-3 h-11 border border-ink px-3 text-sm disabled:opacity-50",
									onClick: () => edit(withLimit(graph, selectedNode.id, !selectedNode.hasLimitSwitch)),
									children: selectedNode.hasLimitSwitch ? "Limit switch fitted" : "No limit switch"
								}) : null
							]
						}) : null,
						selectedEdge ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
							className: "border-b border-line px-4 py-4",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
								className: "text-sm text-muted",
								children: "Selected line"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "mt-3 grid gap-2",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(FlowChoices, {
									graph,
									edgeId: selectedEdge.id,
									flow: selectedEdge.flow,
									locked: locked || selectedEdge.relation !== "process",
									onChange: (flow) => edit(withEdgeFlow(graph, selectedEdge.id, flow))
								})
							})]
						}) : null,
						!selected ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "px-4 pt-4",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
								className: "block text-sm text-muted",
								htmlFor: "node-pick",
								children: ["Correct a node", /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
									id: "node-pick",
									className: "mt-1 h-11 w-full border border-line bg-sheet px-2 font-mono text-sm text-ink",
									value: "",
									onChange: (event) => {
										if (event.target.value) setSelected({
											kind: "node",
											id: event.target.value
										});
									},
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: "",
										children: "Choose a node"
									}), graph.nodes.map((node) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: node.id,
										children: node.tag?.trim() || node.id
									}, node.id))]
								})]
							})
						}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "flex justify-end px-4 pt-3",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								className: "h-11 px-2 text-sm text-muted",
								onClick: () => setSelected(null),
								children: "Close"
							})
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
							className: "px-4 pt-4 pb-2 text-sm",
							children: "On the sheet"
						}), issues.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "border-t border-line px-4 py-3 text-sm text-muted",
							children: "Sheet topology is clean."
						}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", { children: issues.map((issue) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("li", {
							className: "border-t border-line",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-start gap-3 px-4 py-3",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									className: "min-h-11 min-w-0 flex-1 text-left",
									onClick: () => setSelected(issue.nodeId ? {
										kind: "node",
										id: issue.nodeId
									} : issue.edgeId ? {
										kind: "edge",
										id: issue.edgeId
									} : null),
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "block text-sm",
										children: issue.title
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "mt-1 block text-sm text-pretty text-muted",
										children: issue.detail
									})]
								}), issue.fix === "splice" && issue.nodeId ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									disabled: locked,
									className: "h-11 shrink-0 border border-ink px-3 text-sm disabled:opacity-50",
									onClick: () => edit(spliceInline(graph, issue.nodeId)),
									children: "Move to tap"
								}) : null]
							})
						}, issue.id)) })] }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
							className: "border-t border-line",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-baseline justify-between gap-3 px-4 pt-4 pb-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
									className: "text-sm",
									children: "Abort conditions"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									className: "h-11 px-2 text-sm text-muted",
									onClick: () => void onCopy(),
									children: copied ? "Copied" : "Copy card"
								})]
							}), findings.aborts.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "border-t border-line px-4 py-3 text-sm text-muted",
								children: "No comparison is armed yet."
							}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
								className: "px-4 pb-2 text-sm text-muted",
								children: ["Action on any trip: ", shutdownAction()]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", { children: findings.aborts.map((card) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", {
								className: "border-t border-line px-4 py-3",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "font-mono text-lg text-abort sm:text-xl",
									children: card.expression
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "mt-1 text-sm text-pretty text-muted",
									children: card.detail
								})]
							}, card.id)) })] })]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
							className: "border-t border-line",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
								className: "px-4 pt-4 pb-2 text-sm",
								children: "Hardware to add"
							}), findings.hardware.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "border-t border-line px-4 py-3 text-sm text-muted",
								children: "Nothing to add on this sheet."
							}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", { children: findings.hardware.map((card) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", {
								className: "border-t border-line px-4 py-3",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "text-sm text-pretty",
									children: card.text
								}), card.enables ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
									className: "mt-2 font-mono text-sm text-ink",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "font-sans text-muted",
										children: "Comparison "
									}), card.enables]
								}) : null]
							}, card.id)) })]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
							className: "border-t border-line px-4 py-4",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
									className: "text-sm",
									children: "Reasoning"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "mt-1 font-mono text-sm text-muted",
									children: config.model
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									className: "mt-3 h-11 bg-ink px-4 text-sm text-sheet disabled:opacity-50",
									disabled: !config.hasKey || pending,
									onClick: () => void onReason(),
									children: pending ? "Running" : "Run Gemini"
								}),
								!config.hasKey ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "mt-2 text-sm text-muted",
									children: "Set GEMINI_API_KEY to run this pass."
								}) : null,
								reasoning && !reasoning.ok ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "mt-3 text-sm text-pretty text-abort",
									children: reasoning.error
								}) : null,
								reasoning && reasoning.ok ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("ul", {
									className: "mt-3 border-t border-line",
									children: [
										reasoning.aborts.map((line) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("li", {
											className: "border-b border-line py-2 font-mono text-sm text-abort",
											children: line
										}, line)),
										reasoning.hardware.map((line) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("li", {
											className: "border-b border-line py-2 text-sm text-pretty",
											children: line
										}, line)),
										reasoning.dropped.map((line) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("li", {
											className: "border-b border-line py-2 text-sm text-muted",
											children: line
										}, line))
									]
								}) : null
							]
						})
					]
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("footer", {
				className: "border-t border-line bg-paper px-4 py-3 text-sm text-muted",
				children: "Draft for a person to sign. Not a permit to fire."
			})
		]
	});
}
function labelOf(tag, id) {
	return tag?.trim() || id;
}
function elbow(ax, ay, bx, by) {
	return `M ${ax} ${ay} H ${(ax + bx) / 2} V ${by} H ${bx}`;
}
function LabelTree({ graph, selectedId, onSelect }) {
	const placed = graph.nodes.map((node) => {
		const label = labelOf(node.tag, node.id);
		return {
			node,
			label,
			width: Math.max(56, label.length * 8.4 + 16)
		};
	});
	let minX = Infinity;
	let minY = Infinity;
	let maxX = -Infinity;
	let maxY = -Infinity;
	for (const item of placed) {
		minX = Math.min(minX, item.node.x - item.width / 2);
		maxX = Math.max(maxX, item.node.x + item.width / 2);
		minY = Math.min(minY, item.node.y - 18);
		maxY = Math.max(maxY, item.node.y + 18);
	}
	if (!Number.isFinite(minX)) {
		minX = 0;
		minY = 0;
		maxX = 100;
		maxY = 100;
	}
	const pad = 28;
	const viewBox = `${minX - pad} ${minY - pad} ${maxX - minX + 56} ${maxY - minY + 56}`;
	const byId = new Map(placed.map((item) => [item.node.id, item]));
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: "tree-block overflow-auto",
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", {
			viewBox,
			className: "h-auto w-full text-ink",
			role: "img",
			"aria-label": `${graph.title} labels`,
			children: [graph.edges.map((edge) => {
				const a = byId.get(edge.a);
				const b = byId.get(edge.b);
				if (!a || !b) return null;
				return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
					d: elbow(a.node.x, a.node.y, b.node.x, b.node.y),
					className: "fill-none stroke-ink",
					strokeWidth: 1.25,
					strokeDasharray: edge.relation === "instrument_tap" ? "5 4" : void 0
				}, edge.id);
			}), placed.map((item) => {
				const selected = item.node.id === selectedId;
				const x = item.node.x - item.width / 2;
				return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("g", {
					role: "button",
					tabIndex: 0,
					"aria-label": item.label,
					onClick: () => onSelect(item.node.id),
					onKeyDown: (event) => {
						if (event.key === "Enter" || event.key === " ") {
							event.preventDefault();
							onSelect(item.node.id);
						}
					},
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", {
						x,
						y: item.node.y - 16,
						width: item.width,
						height: 32,
						className: selected ? "fill-paper stroke-ink" : "fill-sheet",
						strokeWidth: selected ? 1.25 : 0
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("text", {
						x: item.node.x,
						y: item.node.y + 1,
						textAnchor: "middle",
						dominantBaseline: "middle",
						fontFamily: "IBM Plex Mono",
						fontSize: 14,
						className: item.node.tag?.trim() ? "fill-ink" : "fill-muted",
						children: item.label
					})]
				}, item.node.id);
			})]
		})
	});
}
function readImage(file) {
	return new Promise((resolve, reject) => {
		const reader = new FileReader();
		reader.onload = () => {
			const result = String(reader.result ?? "");
			const comma = result.indexOf(",");
			resolve(comma >= 0 ? result.slice(comma + 1) : result);
		};
		reader.onerror = () => reject(reader.error ?? /* @__PURE__ */ new Error("Could not read the image."));
		reader.readAsDataURL(file);
	});
}
function FlowChoices({ graph, edgeId, flow, locked, onChange }) {
	const edge = graph.edges.find((item) => item.id === edgeId);
	if (!edge) return null;
	const a = nodeById(graph, edge.a);
	const b = nodeById(graph, edge.b);
	const aLabel = a ? a.tag ?? a.id : edge.a;
	const bLabel = b ? b.tag ?? b.id : edge.b;
	const choices = [
		{
			flow: "a_to_b",
			label: `${aLabel} → ${bLabel}`
		},
		{
			flow: "b_to_a",
			label: `${bLabel} → ${aLabel}`
		},
		{
			flow: "unknown",
			label: "Unknown"
		}
	];
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_jsx_runtime.Fragment, { children: choices.map((choice) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
		type: "button",
		disabled: locked,
		className: cx("h-11 border px-3 text-left font-mono text-sm disabled:opacity-50", flow === choice.flow ? "border-ink bg-ink text-sheet" : "border-line bg-sheet text-ink"),
		onClick: () => onChange(choice.flow),
		children: choice.label
	}, choice.flow)) });
}
function Home() {
	const config = Route.useLoaderData();
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(FlowCheck, { config });
}
//#endregion
export { Home as component };

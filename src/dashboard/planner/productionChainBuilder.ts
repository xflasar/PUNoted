import {
	EXPERT_BONUS,
	STORAGE_BUILDING_CAPACITIES,
	WORKER_NEEDS,
} from "../../components/basemanager/constants";

export interface ChainRecipeInputOutput {
	ticker: string;
	amount: number;
}

export interface ChainRecipeDef {
	id: string;
	buildingTicker?: string;
	building?: string;
	madeIn?: string;
	duration?: number;
	inputs?: ChainRecipeInputOutput[];
	outputs?: ChainRecipeInputOutput[];
}

export interface ChainBuildingDef {
	ticker: string;
	name?: string;
	category?: string;
	area?: number;
	workers?: Record<string, number>;
}

export interface ChainBundleItem {
	ticker: string;
	qty: number;
}

export interface ChainBundlePreset {
	id: string;
	name: string;
	defaultQty: number;
	items: ChainBundleItem[];
}

/** Exact WCB ship bundle from benten.space reference link + handy presets. */
export const CHAIN_BUNDLE_PRESETS: ChainBundlePreset[] = [
	{
		id: "bundle_wcb",
		name: "WCB Ship",
		defaultQty: 4,
		items: [
			{ ticker: "FFC", qty: 1 },
			{ ticker: "FSE", qty: 1 },
			{ ticker: "LFE", qty: 1 },
			{ ticker: "MFE", qty: 2 },
			{ ticker: "SFE", qty: 1 },
			{ ticker: "LHP", qty: 68 },
			{ ticker: "SSC", qty: 78 },
			{ ticker: "BR1", qty: 1 },
			{ ticker: "MSL", qty: 1 },
			{ ticker: "LFL", qty: 1 },
			{ ticker: "QCR", qty: 1 },
			{ ticker: "WCB", qty: 1 },
			{ ticker: "CQS", qty: 1 },
		],
	},
	{
		id: "bundle_ff",
		name: "FF Fuel Chain",
		defaultQty: 2000,
		items: [{ ticker: "FF", qty: 1 }],
	},
	{
		id: "bundle_ff_sf",
		name: "FF + SF Fuel",
		defaultQty: 1000,
		items: [
			{ ticker: "FF", qty: 1 },
			{ ticker: "SF", qty: 1 },
		],
	},
	{
		id: "bundle_rat",
		name: "RAT Basic",
		defaultQty: 500,
		items: [{ ticker: "RAT", qty: 1 }],
	},
];

export const EXPERTISE_COLORS: Record<string, string> = {
	Agriculture: "#22c55e",
	Chemistry: "#e11d48",
	Construction: "#3b82f6",
	Electronics: "#9333ea",
	"Food Industries": "#fb923c",
	"Fuel Refining": "#eab308",
	Manufacturing: "#f87171",
	Metallurgy: "#64748b",
	"Resource Extraction": "#b45309",
	Bundle: "#7c6a6a",
	Market: "#38bdf8",
};

const BUILDING_EXPERTISE_MAP: Record<string, string> = {
	FRM: "Agriculture",
	ORC: "Agriculture",
	HYF: "Agriculture",
	WPL: "Agriculture",
	CHP: "Chemistry",
	LAB: "Chemistry",
	POL: "Chemistry",
	PHF: "Chemistry",
	INC: "Chemistry",
	CLR: "Chemistry",
	BMP: "Construction",
	PP1: "Construction",
	PP2: "Construction",
	PP3: "Construction",
	PP4: "Construction",
	PPF: "Construction",
	UPF: "Construction",
	WEL: "Construction",
	ELP: "Electronics",
	ECA: "Electronics",
	APF: "Electronics",
	AAF: "Electronics",
	ASM: "Electronics",
	SE: "Electronics",
	SL: "Electronics",
	SD: "Electronics",
	EEP: "Electronics",
	FP: "Food Industries",
	FS: "Food Industries",
	REF: "Fuel Refining",
	TNP: "Manufacturing",
	CLF: "Manufacturing",
	SCA: "Manufacturing",
	MCA: "Manufacturing",
	HWP: "Manufacturing",
	EDM: "Manufacturing",
	IVP: "Manufacturing",
	FER: "Manufacturing",
	AML: "Manufacturing",
	DRS: "Manufacturing",
	SKF: "Manufacturing",
	GF: "Manufacturing",
	SPF: "Manufacturing",
	SPP: "Manufacturing",
	SME: "Metallurgy",
	EXT: "Resource Extraction",
	RIG: "Resource Extraction",
	COL: "Resource Extraction",
};

export function inferExpertise(
	buildingTicker: string,
	category?: string,
): string {
	const t = (buildingTicker || "").toUpperCase();
	if (BUILDING_EXPERTISE_MAP[t]) return BUILDING_EXPERTISE_MAP[t];
	const c = (category || "").toLowerCase();
	if (c.includes("agri")) return "Agriculture";
	if (c.includes("chem")) return "Chemistry";
	if (c.includes("const")) return "Construction";
	if (c.includes("elect")) return "Electronics";
	if (c.includes("food")) return "Food Industries";
	if (c.includes("fuel")) return "Fuel Refining";
	if (c.includes("metal")) return "Metallurgy";
	if (c.includes("extract") || c.includes("resource"))
		return "Resource Extraction";
	if (c.includes("manu")) return "Manufacturing";
	return t ? "Manufacturing" : "Resource Extraction";
}

export interface ChainNodeSummary {
	ticker: string;
	depth: number;
	totalQtyPerDay: number;
	unitPrice: number;
	dailyValue: number;
	buildingTicker: string;
	recipeId: string | null;
	availableRecipeIds: string[];
	estBuildings: number;
	expertise: string;
	color: string;
	isBundleRoot: boolean;
	isRaw: boolean;
	buyFromCx: boolean;
	empireNetPerDay: number;
	coverageStatus: "covered" | "partial" | "missing";
}

export interface ChainSankeyNode {
	id: string;
	ticker: string;
	label: string;
	depth: number;
	qtyPerDay: number;
	dailyValue: number;
	expertise: string;
	color: string;
	x: number;
	y: number;
	width: number;
	height: number;
	isRaw: boolean;
	buyFromCx: boolean;
	estBuildings: number;
	buildingTicker: string;
	coverageStatus: "covered" | "partial" | "missing";
}

export interface ChainSankeyLink {
	id: string;
	sourceId: string;
	targetId: string;
	sourceTicker: string;
	targetTicker: string;
	qtyPerDay: number;
	dailyValue: number;
	color: string;
	thickness: number;
	y0: number;
	y1: number;
	y0Top: number;
	y0Bot: number;
	y1Top: number;
	y1Bot: number;
}

export interface BuiltProductionChain {
	bundleLabel: string;
	nodes: ChainNodeSummary[];
	rawTotals: Array<{ ticker: string; qtyPerDay: number; dailyCost: number }>;
	/** Unfiltered direct input tickers from the full recipe graph (unaffected by Hide Raw / Hide Covered / Min %). */
	directInputsByTicker: Record<string, string[]>;
	sankeyNodes: ChainSankeyNode[];
	sankeyLinks: ChainSankeyLink[];
	bounds: { width: number; height: number };
	totals: {
		uniqueMaterials: number;
		rawMaterialCount: number;
		totalEstBuildings: number;
		totalCxBuyCostPerDay: number;
		missingMaterialCount: number;
	};
}

export interface BuildProductionChainOptions {
	label: string;
	targets: ChainBundleItem[];
	scaleQty: number;
	maxDepth: number;
	recipes: ChainRecipeDef[];
	buildings: ChainBuildingDef[];
	getPrice: (ticker: string) => number;
	/** Current empire net delta per ticker (+surplus / -deficit) for coverage check. */
	empireNetByTicker?: Record<string, number>;
	/** Per-ticker selected recipe ID override. */
	selectedRecipeByTicker?: Record<string, string>;
	/** Tickers explicitly marked "Buy CX" (stops recursive backward expansion). */
	buyCxTickers?: Set<string>;
	/** Optional display filter: hide leaf raw nodes in Sankey. */
	hideRawInSankey?: boolean;
	/** Optional display filter: hide nodes already covered by empire surplus. */
	hideCovered?: boolean;
	/** Optional display filter: hide Sankey nodes below % of total chain value. */
	thresholdPct?: number;
	/** Combined PrUn efficiency multiplier (WF * CoGC * Experts). Defaults to 1.0 (baseline). */
	efficiencyMultiplier?: number;
}

const RAW_FALLBACK_SET = new Set([
	"H2O",
	"O",
	"N",
	"H",
	"HE",
	"HE3",
	"AR",
	"NE",
	"F",
	"AMM",
	"BTS",
	"HEX",
	"LES",
]);

/** Real PrUn 100%-concentration base yields per cycle for backend synthetic `ext-*` recipes (which emit amount=1). */
const SYNTHETIC_EXT_CYCLE_YIELD: Record<
	string,
	{ durSec: number; yieldPerCycle: number }
> = {
	EXT: { durSec: 43200, yieldPerCycle: 35 }, // 70/day @ 100%
	RIG: { durSec: 17280, yieldPerCycle: 14 }, // 70/day @ 100%
	COL: { durSec: 21600, yieldPerCycle: 15 }, // 60/day @ 100%
};

function getRecipeBuilding(recipe?: ChainRecipeDef | null): string {
	return String(
		recipe?.madeIn || recipe?.buildingTicker || recipe?.building || "",
	)
		.trim()
		.toUpperCase();
}

function getEffectivePerBuildingPerDay(
	recipe: ChainRecipeDef,
	ticker: string,
	bTicker: string,
): number {
	const outEntry = (recipe.outputs || []).find(
		(o) => o.ticker.toUpperCase() === ticker,
	);
	let outAmt = Math.max(0.0001, Number(outEntry?.amount) || 1);
	let durSec = Math.max(1, Number(recipe.duration) || 3600);

	// Backend materials_service.py emits synthetic `ext-<TICKER>` recipes with amount=1.0 instead of real PrUn base yields.
	if (
		String(recipe.id || "").startsWith("ext-") &&
		outAmt <= 1.01 &&
		SYNTHETIC_EXT_CYCLE_YIELD[bTicker]
	) {
		durSec = SYNTHETIC_EXT_CYCLE_YIELD[bTicker].durSec;
		outAmt = SYNTHETIC_EXT_CYCLE_YIELD[bTicker].yieldPerCycle;
	}
	return (86400 / durSec) * outAmt;
}

/**
 * Pure backward recipe tree & Sankey builder.
 * Walks targets -> inputs -> inputs of inputs until raw/leaf or Buy CX or maxDepth (cycle-safe!).
 */
export function buildProductionChain(
	opts: BuildProductionChainOptions,
): BuiltProductionChain {
	const {
		label,
		targets,
		scaleQty,
		maxDepth,
		recipes,
		buildings,
		getPrice,
		empireNetByTicker = {},
		selectedRecipeByTicker = {},
		buyCxTickers = new Set<string>(),
		hideRawInSankey = false,
		hideCovered = false,
		thresholdPct = 0,
		efficiencyMultiplier = 1,
	} = opts;

	const safeScale = Math.max(0.01, Number(scaleQty) || 1);
	const safeMaxDepth = Math.max(
		1,
		Math.min(14, Math.round(Number(maxDepth) || 12)),
	);
	const safeEff = Math.max(
		0.1,
		Number.isFinite(Number(efficiencyMultiplier))
			? Number(efficiencyMultiplier)
			: 1,
	);
	const safePrice = (ticker: string): number => {
		const p = Number(getPrice(ticker));
		return Number.isFinite(p) && p > 0 ? p : 0;
	};

	const buildingByTicker = new Map<string, ChainBuildingDef>();
	for (const b of buildings) {
		if (b?.ticker) buildingByTicker.set(b.ticker.toUpperCase(), b);
	}

	// Pre-index recipes by output ticker (ignore empty or malformed entries, deduplicate identical formulas)
	const recipesByOutput = new Map<string, ChainRecipeDef[]>();
	const recipeSigByOutput = new Map<string, Set<string>>();
	const recipeById = new Map<string, ChainRecipeDef>();
	const makeRecipeSig = (r: ChainRecipeDef) => {
		const bldg = getRecipeBuilding(r);
		const ins = (r.inputs || [])
			.map(
				(i) =>
					`${String(i?.ticker || "")
						.trim()
						.toUpperCase()}:${Number(i?.amount) || 0}`,
			)
			.sort()
			.join(",");
		const outs = (r.outputs || [])
			.map(
				(o) =>
					`${String(o?.ticker || "")
						.trim()
						.toUpperCase()}:${Number(o?.amount) || 0}`,
			)
			.sort()
			.join(",");
		return `${bldg}|${ins}->${outs}`;
	};
	for (const r of recipes) {
		if (!r?.id || !Array.isArray(r.outputs) || r.outputs.length === 0) continue;
		recipeById.set(r.id, r);
		const sig = makeRecipeSig(r);
		for (const out of r.outputs) {
			const tkr = String(out?.ticker || "")
				.trim()
				.toUpperCase();
			if (!tkr || (Number(out.amount) || 0) <= 0) continue;
			const list = recipesByOutput.get(tkr) || [];
			const seenSigs = recipeSigByOutput.get(tkr) || new Set<string>();
			const isSelectedOverride = selectedRecipeByTicker[tkr] === r.id;
			if (
				!list.some((x) => x.id === r.id) &&
				(!seenSigs.has(sig) || isSelectedOverride)
			) {
				list.push(r);
				seenSigs.add(sig);
			}
			recipesByOutput.set(tkr, list);
			recipeSigByOutput.set(tkr, seenSigs);
		}
	}

	const pickRecipe = (ticker: string): ChainRecipeDef | null => {
		const list = recipesByOutput.get(ticker) || [];
		if (list.length === 0) return null;
		const overrideId = selectedRecipeByTicker[ticker];
		if (overrideId && recipeById.has(overrideId)) {
			const hit = list.find((r) => r.id === overrideId);
			if (hit) return hit;
		}
		// Prefer synthetic extraction for core raw gases/water unless user explicitly overrode the recipe
		const preferRawExt = RAW_FALLBACK_SET.has(ticker);
		const sorted = list.slice().sort((a, b) => {
			if (preferRawExt) {
				const aRaw = String(a.id).startsWith("ext-") ? 0 : 1;
				const bRaw = String(b.id).startsWith("ext-") ? 0 : 1;
				if (aRaw !== bRaw) return aRaw - bRaw;
			}
			const aExt = String(a.id).startsWith("PLANET-EXT-") ? 1 : 0;
			const bExt = String(b.id).startsWith("PLANET-EXT-") ? 1 : 0;
			if (aExt !== bExt) return aExt - bExt;
			return (a.inputs?.length || 0) - (b.inputs?.length || 0);
		});
		return sorted[0];
	};

	const isMultiBundle = targets.length > 1;
	const rootId = "BUNDLE_ROOT";

	const qtyByTicker = new Map<string, number>();
	const depthByTicker = new Map<string, number>();
	const linkMap = new Map<
		string,
		{ source: string; target: string; qty: number }
	>();

	const addLink = (source: string, target: string, qty: number) => {
		if (qty <= 0.0001) return;
		const key = `${source}->${target}`;
		const cur = linkMap.get(key);
		if (cur) cur.qty += qty;
		else linkMap.set(key, { source, target, qty });
	};

	// Fast breadth propagation (O(V + E * depth), cycle-safe, avoids exponential DFS blowup on deep DAGs)
	let pending = new Map<string, number>();
	for (const item of targets) {
		const tkr = String(item?.ticker || "")
			.trim()
			.toUpperCase();
		const q = (Number(item?.qty) || 0) * safeScale;
		if (!tkr || q <= 0.0001) continue;
		const startDepth = isMultiBundle ? 1 : 0;
		if (isMultiBundle) {
			addLink(rootId, tkr, q);
		}
		qtyByTicker.set(tkr, (qtyByTicker.get(tkr) || 0) + q);
		const prevDepth = depthByTicker.get(tkr);
		if (prevDepth === undefined || startDepth > prevDepth) {
			depthByTicker.set(tkr, Math.min(safeMaxDepth, startDepth));
		}
		pending.set(tkr, (pending.get(tkr) || 0) + q);
	}

	const startRound = isMultiBundle ? 1 : 0;
	for (
		let depth = startRound;
		depth < safeMaxDepth && pending.size > 0;
		depth++
	) {
		const nextPending = new Map<string, number>();
		for (const [ticker, qtyNeeded] of pending.entries()) {
			if (qtyNeeded <= 0.0001 || buyCxTickers.has(ticker)) continue;
			const recipe = pickRecipe(ticker);
			if (!recipe || !recipe.inputs || recipe.inputs.length === 0) continue;

			const outEntry = (recipe.outputs || []).find(
				(o) => o.ticker.toUpperCase() === ticker,
			);
			const outAmt = Math.max(0.0001, Number(outEntry?.amount) || 1);
			const batchesNeeded = qtyNeeded / outAmt;

			for (const inp of recipe.inputs) {
				const inpTkr = String(inp?.ticker || "")
					.trim()
					.toUpperCase();
				const inpAmt = Number(inp?.amount) || 0;
				if (!inpTkr || inpAmt <= 0 || inpTkr === ticker) continue;
				const childQty = inpAmt * batchesNeeded;
				if (childQty <= 0.0001) continue;

				addLink(ticker, inpTkr, childQty);
				qtyByTicker.set(inpTkr, (qtyByTicker.get(inpTkr) || 0) + childQty);
				const prevDepth = depthByTicker.get(inpTkr);
				const nextDepth = Math.min(safeMaxDepth, depth + 1);
				if (prevDepth === undefined || nextDepth > prevDepth) {
					depthByTicker.set(inpTkr, nextDepth);
				}
				nextPending.set(inpTkr, (nextPending.get(inpTkr) || 0) + childQty);
			}
		}
		pending = nextPending;
	}

	// Build summary nodes
	const nodes: ChainNodeSummary[] = [];
	if (isMultiBundle) {
		const totalBundleVal = targets.reduce(
			(s, it) =>
				s +
				(Number(it.qty) || 0) * safeScale * safePrice(it.ticker.toUpperCase()),
			0,
		);
		nodes.push({
			ticker: rootId,
			depth: 0,
			totalQtyPerDay: safeScale,
			unitPrice: safeScale > 0 ? totalBundleVal / safeScale : 0,
			dailyValue: totalBundleVal,
			buildingTicker: "",
			recipeId: null,
			availableRecipeIds: [],
			estBuildings: 0,
			expertise: "Bundle",
			color: EXPERTISE_COLORS.Bundle,
			isBundleRoot: true,
			isRaw: false,
			buyFromCx: false,
			empireNetPerDay: 0,
			coverageStatus: "covered",
		});
	}

	for (const [ticker, qtyPerDay] of qtyByTicker.entries()) {
		const depth = depthByTicker.get(ticker) ?? 1;
		const avail = recipesByOutput.get(ticker) || [];
		const recipe = pickRecipe(ticker);
		const isRaw =
			!recipe ||
			!recipe.inputs ||
			recipe.inputs.length === 0 ||
			(RAW_FALLBACK_SET.has(ticker) && !recipe.inputs?.length);
		const bTicker = getRecipeBuilding(recipe);
		const bInfo = bTicker ? buildingByTicker.get(bTicker) : undefined;
		const expertise = buyCxTickers.has(ticker)
			? "Market"
			: inferExpertise(bTicker, bInfo?.category);
		const color = EXPERTISE_COLORS[expertise] || "#64748b";

		let estBuildings = 0;
		if (recipe && !buyCxTickers.has(ticker)) {
			const perBldgDay =
				getEffectivePerBuildingPerDay(recipe, ticker, bTicker) * safeEff;
			if (perBldgDay > 0) estBuildings = qtyPerDay / perBldgDay;
		}

		const price = safePrice(ticker);
		const empireNet = Number(empireNetByTicker[ticker] ?? 0);
		const coverageStatus: "covered" | "partial" | "missing" =
			empireNet >= qtyPerDay - 0.05
				? "covered"
				: empireNet > 0.05
					? "partial"
					: "missing";

		nodes.push({
			ticker,
			depth,
			totalQtyPerDay: qtyPerDay,
			unitPrice: price,
			dailyValue: qtyPerDay * price,
			buildingTicker: bTicker,
			recipeId: recipe?.id || null,
			availableRecipeIds: avail.map((r) => r.id),
			estBuildings,
			expertise,
			color,
			isBundleRoot: false,
			isRaw,
			buyFromCx: buyCxTickers.has(ticker),
			empireNetPerDay: empireNet,
			coverageStatus,
		});
	}

	nodes.sort(
		(a, b) =>
			a.depth - b.depth ||
			b.dailyValue - a.dailyValue ||
			b.totalQtyPerDay - a.totalQtyPerDay,
	);

	// Raw / leaf totals (including nodes marked Buy CX)
	const rawTotals = nodes
		.filter(
			(n) =>
				!n.isBundleRoot && (n.isRaw || n.buyFromCx || n.depth >= safeMaxDepth),
		)
		.map((n) => ({
			ticker: n.ticker,
			qtyPerDay: n.totalQtyPerDay,
			dailyCost: n.dailyValue,
		}))
		.sort((a, b) => b.dailyCost - a.dailyCost || b.qtyPerDay - a.qtyPerDay);

	// Build clean Sankey layout (left = target/bundle -> right = raw materials)
	const rootVal = Math.max(
		1,
		nodes.filter((n) => n.depth === 0).reduce((s, n) => s + n.dailyValue, 0),
	);
	const minValueCutoff =
		Math.max(0, Number(thresholdPct) || 0) > 0
			? (Math.max(0, Number(thresholdPct)) / 100) * rootVal
			: 0;

	const visibleNodes = nodes.filter((n) => {
		if (n.isBundleRoot || n.depth <= (isMultiBundle ? 1 : 0)) return true;
		if (hideRawInSankey && n.isRaw) return false;
		if (hideCovered && n.coverageStatus === "covered") return false;
		if (minValueCutoff > 0 && n.dailyValue < minValueCutoff) return false;
		return true;
	});
	const visibleSet = new Set(visibleNodes.map((n) => n.ticker));

	const activeLinks = Array.from(linkMap.values()).filter(
		(l) => visibleSet.has(l.source) && visibleSet.has(l.target),
	);

	// Topological column placement (like d3-sankey):
	// Guarantees every non-cycle edge flows strictly left -> right so inputs (e.g. ALO, H2O)
	// never pile into the same column as their consumers (e.g. AL), eliminating the right-edge wall.
	const layoutColByNode = new Map<string, number>();
	for (const n of visibleNodes) {
		layoutColByNode.set(n.ticker, n.isBundleRoot ? 0 : Math.min(1, n.depth));
	}
	const inDeg = new Map<string, number>();
	const topoOut = new Map<string, string[]>();
	for (const n of visibleNodes) {
		inDeg.set(n.ticker, 0);
		topoOut.set(n.ticker, []);
	}
	for (const l of activeLinks) {
		if (l.source === l.target) continue;
		topoOut.get(l.source)?.push(l.target);
		inDeg.set(l.target, (inDeg.get(l.target) || 0) + 1);
	}
	const queue: string[] = [];
	for (const n of visibleNodes) {
		if ((inDeg.get(n.ticker) || 0) === 0) queue.push(n.ticker);
	}
	let processed = 0;
	while (queue.length > 0 && processed < visibleNodes.length + 10) {
		const cur = queue.shift()!;
		processed++;
		const curCol = layoutColByNode.get(cur) || 0;
		for (const nxt of topoOut.get(cur) || []) {
			const prev = layoutColByNode.get(nxt) || 0;
			if (curCol + 1 > prev) layoutColByNode.set(nxt, curCol + 1);
			const nextDeg = (inDeg.get(nxt) || 1) - 1;
			inDeg.set(nxt, nextDeg);
			if (nextDeg === 0) queue.push(nxt);
		}
	}

	// Keep any remaining cyclic nodes at their propagated depth without collapsing all leaves together
	const cols = new Map<number, ChainNodeSummary[]>();
	for (const n of visibleNodes) {
		const isCyclic = (inDeg.get(n.ticker) || 0) > 0;
		const col = isCyclic ? n.depth : (layoutColByNode.get(n.ticker) ?? n.depth);
		const list = cols.get(col) || [];
		list.push(n);
		cols.set(col, list);
	}
	const sortedDepths = Array.from(cols.keys()).sort((a, b) => a - b);

	const linkWeight = (qty: number, targetTicker: string): number => {
		const val = qty * safePrice(targetTicker);
		return Math.max(1, val > 0 ? val : qty);
	};

	// Adjacency for barycenter ordering & link anchor math
	const outLinksByNode = new Map<
		string,
		Array<{ source: string; target: string; qty: number; w: number }>
	>();
	const inLinksByNode = new Map<
		string,
		Array<{ source: string; target: string; qty: number; w: number }>
	>();
	const outTotalWeight = new Map<string, number>();
	const inTotalWeight = new Map<string, number>();

	for (const l of activeLinks) {
		const w = linkWeight(l.qty, l.target);
		const entry = { ...l, w };
		const ol = outLinksByNode.get(l.source) || [];
		ol.push(entry);
		outLinksByNode.set(l.source, ol);
		const il = inLinksByNode.get(l.target) || [];
		il.push(entry);
		inLinksByNode.set(l.target, il);
		outTotalWeight.set(l.source, (outTotalWeight.get(l.source) || 0) + w);
		inTotalWeight.set(l.target, (inTotalWeight.get(l.target) || 0) + w);
	}

	const NODE_W = 11;
	const PAD_X = 28;
	const PAD_Y = 28;
	const COL_STEP =
		sortedDepths.length > 9
			? 116
			: Math.max(126, Math.min(162, 1040 / Math.max(1, sortedDepths.length)));
	const maxColCount = Math.max(
		...Array.from(cols.values()).map((c) => c.length),
		1,
	);
	const INNER_H = Math.max(380, Math.min(600, maxColCount * 19));
	const NODE_GAP = 6;

	// Global max column weight so smaller end columns stay proportional instead of inflating tiny raw items
	const colTotals = sortedDepths.map((d) =>
		(cols.get(d) || []).reduce(
			(s, n) => s + Math.max(1, n.dailyValue || n.totalQtyPerDay),
			0,
		),
	);
	const maxColWeight = Math.max(1, ...colTotals);
	const pxPerWeight = (INNER_H * 0.62) / maxColWeight;

	const sankeyNodeMap = new Map<string, ChainSankeyNode>();
	const colOrder: ChainSankeyNode[][] = [];

	sortedDepths.forEach((d, colIdx) => {
		const list = cols.get(d)!;
		list.sort(
			(a, b) =>
				b.dailyValue - a.dailyValue || b.totalQtyPerDay - a.totalQtyPerDay,
		);
		const rawHeights = list.map((n) =>
			Math.max(5, Math.max(1, n.dailyValue || n.totalQtyPerDay) * pxPerWeight),
		);
		const totalRawH =
			rawHeights.reduce((s, h) => s + h, 0) +
			NODE_GAP * Math.max(0, list.length - 1);
		const fitScale = totalRawH > INNER_H ? INNER_H / Math.max(1, totalRawH) : 1;
		const scaledTotalH = totalRawH * fitScale;
		let curY = PAD_Y + Math.max(0, (INNER_H - scaledTotalH) / 2);
		const curX = PAD_X + colIdx * COL_STEP;

		const colNodes: ChainSankeyNode[] = [];
		list.forEach((n, idx) => {
			const h = Math.max(3.5, rawHeights[idx] * fitScale);
			const sn: ChainSankeyNode = {
				id: n.ticker,
				ticker: n.ticker,
				label: n.isBundleRoot ? label : n.ticker,
				depth: n.depth,
				qtyPerDay: n.totalQtyPerDay,
				dailyValue: n.dailyValue,
				expertise: n.expertise,
				color: n.color,
				x: curX,
				y: curY,
				width: NODE_W,
				height: h,
				isRaw: n.isRaw,
				buyFromCx: n.buyFromCx,
				estBuildings: n.estBuildings,
				buildingTicker: n.buildingTicker,
				coverageStatus: n.coverageStatus,
			};
			sankeyNodeMap.set(n.ticker, sn);
			colNodes.push(sn);
			curY += h + NODE_GAP * fitScale;
		});
		colOrder.push(colNodes);
	});

	// Iterative barycenter sorting & collision relaxation (dramatically cuts crossing spaghetti like d3-sankey)
	const resolveColumnCollisions = (
		colNodes: ChainSankeyNode[],
		gap: number,
	) => {
		if (colNodes.length === 0) return;
		const safeGap = Math.max(0, gap);
		colNodes.sort((a, b) => a.y - b.y);
		let y = PAD_Y;
		for (const node of colNodes) {
			if (node.y < y) node.y = y;
			y = node.y + node.height + safeGap;
		}
		const maxBottom = PAD_Y + INNER_H;
		const overflow = y - safeGap - maxBottom;
		if (overflow > 0) {
			let pullY = maxBottom;
			for (let i = colNodes.length - 1; i >= 0; i--) {
				const node = colNodes[i];
				if (node.y + node.height > pullY) {
					node.y = pullY - node.height;
				}
				pullY = node.y - safeGap;
			}
		}
		// Compress gently upward if pushed slightly above PAD_Y
		let minY = PAD_Y;
		for (const node of colNodes) {
			if (node.y < minY) node.y = minY;
			minY = node.y + node.height + safeGap;
		}
	};

	const relaxColumn = (
		colNodes: ChainSankeyNode[],
		dir: "forward" | "backward",
		alpha: number,
	) => {
		const clampedAlpha = Math.max(0, Math.min(1, alpha));
		const totalNodeH = colNodes.reduce((s, n) => s + n.height, 0);
		const gap =
			colNodes.length > 1
				? Math.max(
						2.5,
						Math.min(
							NODE_GAP,
							(INNER_H - totalNodeH) / Math.max(1, colNodes.length - 1),
						),
					)
				: NODE_GAP;
		for (const node of colNodes) {
			const neighbors =
				dir === "forward"
					? inLinksByNode.get(node.id)
					: outLinksByNode.get(node.id);
			if (!neighbors || neighbors.length === 0) continue;
			let wSum = 0;
			let ySum = 0;
			for (const e of neighbors) {
				const other = sankeyNodeMap.get(
					dir === "forward" ? e.source : e.target,
				);
				if (!other) continue;
				const cy = other.y + other.height / 2;
				ySum += cy * e.w;
				wSum += e.w;
			}
			if (wSum > 0) {
				const targetY = ySum / wSum - node.height / 2;
				node.y = node.y + (targetY - node.y) * clampedAlpha;
			}
		}
		resolveColumnCollisions(colNodes, gap);
	};

	for (let iter = 0; iter < 16; iter++) {
		const alpha = Math.max(0.25, 0.85 - iter * 0.035);
		// Forward pass: align inputs near their consumers
		for (let c = 1; c < colOrder.length; c++) {
			relaxColumn(colOrder[c], "forward", alpha);
		}
		// Backward pass: align consumers near their inputs
		for (let c = colOrder.length - 2; c >= 0; c--) {
			relaxColumn(colOrder[c], "backward", alpha);
		}
	}

	// Re-center sparse columns vertically around their connected nodes
	for (const colNodes of colOrder) {
		if (colNodes.length === 0) continue;
		colNodes.sort((a, b) => a.y - b.y);
		const totalNodeH = colNodes.reduce((s, n) => s + n.height, 0);
		const gap =
			colNodes.length > 1
				? Math.max(
						2.5,
						Math.min(
							NODE_GAP,
							(INNER_H - totalNodeH) / Math.max(1, colNodes.length - 1),
						),
					)
				: NODE_GAP;
		resolveColumnCollisions(colNodes, gap);
	}

	// Assign exact non-braiding ribbon band slots:
	// Outgoing ribbons sorted by destination center Y; incoming ribbons sorted by source center Y.
	const outSlot = new Map<string, { top: number; bot: number }>();
	const inSlot = new Map<string, { top: number; bot: number }>();

	for (const [srcId, links] of outLinksByNode.entries()) {
		const src = sankeyNodeMap.get(srcId);
		if (!src) continue;
		const totalW = Math.max(1, outTotalWeight.get(srcId) || 1);
		links.sort((a, b) => {
			const da = sankeyNodeMap.get(a.target);
			const db = sankeyNodeMap.get(b.target);
			return (
				(da?.y ?? 0) +
				(da?.height ?? 0) / 2 -
				((db?.y ?? 0) + (db?.height ?? 0) / 2)
			);
		});
		let cursor = src.y;
		for (const l of links) {
			const h = (l.w / totalW) * src.height;
			outSlot.set(`${l.source}->${l.target}`, { top: cursor, bot: cursor + h });
			cursor += h;
		}
	}

	for (const [dstId, links] of inLinksByNode.entries()) {
		const dst = sankeyNodeMap.get(dstId);
		if (!dst) continue;
		const totalW = Math.max(1, inTotalWeight.get(dstId) || 1);
		links.sort((a, b) => {
			const sa = sankeyNodeMap.get(a.source);
			const sb = sankeyNodeMap.get(b.source);
			return (
				(sa?.y ?? 0) +
				(sa?.height ?? 0) / 2 -
				((sb?.y ?? 0) + (sb?.height ?? 0) / 2)
			);
		});
		let cursor = dst.y;
		for (const l of links) {
			const h = (l.w / totalW) * dst.height;
			inSlot.set(`${l.source}->${l.target}`, { top: cursor, bot: cursor + h });
			cursor += h;
		}
	}

	const sankeyLinks: ChainSankeyLink[] = activeLinks
		.flatMap((l) => {
			const src = sankeyNodeMap.get(l.source);
			const dst = sankeyNodeMap.get(l.target);
			if (!src || !dst) return [];
			const id = `${l.source}->${l.target}`;
			const os = outSlot.get(id);
			const is = inSlot.get(id);
			if (!os || !is) return [];
			const dailyValue = l.qty * safePrice(l.target);
			const hOut = Math.max(0.8, os.bot - os.top);
			const hIn = Math.max(0.8, is.bot - is.top);
			const thickness = Math.max(0.8, Math.min(hOut, hIn));

			return [
				{
					id,
					sourceId: l.source,
					targetId: l.target,
					sourceTicker: l.source,
					targetTicker: l.target,
					qtyPerDay: l.qty,
					dailyValue,
					color: src.color,
					thickness,
					y0: (os.top + os.bot) / 2,
					y1: (is.top + is.bot) / 2,
					y0Top: os.top,
					y0Bot: Math.max(os.top + 0.8, os.bot),
					y1Top: is.top,
					y1Bot: Math.max(is.top + 0.8, is.bot),
				},
			];
		})
		.sort((a, b) => b.thickness - a.thickness);

	const maxX = Math.max(
		820,
		...Array.from(sankeyNodeMap.values()).map((n) => n.x + n.width + 125),
	);
	const maxY = Math.max(
		520,
		...Array.from(sankeyNodeMap.values()).map((n) => n.y + n.height + PAD_Y),
	);

	const directInputsByTicker: Record<string, string[]> = {};
	for (const l of linkMap.values()) {
		if (l.source === rootId) continue;
		const list = directInputsByTicker[l.source] || [];
		if (!list.includes(l.target)) list.push(l.target);
		directInputsByTicker[l.source] = list;
	}

	return {
		bundleLabel: label,
		nodes,
		rawTotals,
		directInputsByTicker,
		sankeyNodes: Array.from(sankeyNodeMap.values()),
		sankeyLinks,
		bounds: { width: maxX, height: maxY },
		totals: {
			uniqueMaterials: nodes.filter((n) => !n.isBundleRoot).length,
			rawMaterialCount: rawTotals.length,
			totalEstBuildings: nodes.reduce(
				(s, n) => s + (n.isBundleRoot ? 0 : n.estBuildings),
				0,
			),
			totalCxBuyCostPerDay: rawTotals.reduce((s, r) => s + r.dailyCost, 0),
			missingMaterialCount: nodes.filter(
				(n) => !n.isBundleRoot && n.coverageStatus === "missing",
			).length,
		},
	};
}

export interface GuideItemEntry {
	ticker: string;
	qtyPerDay: number;
	bldgs: number;
	depth?: number;
	inputs?: string[];
	isTarget?: boolean;
	recipeId?: string;
}

export interface MergedGuideGroup {
	building: string;
	expertise: string;
	color: string;
	totalBldgs: number;
	maxDepth?: number;
	items: GuideItemEntry[];
	requiredResources?: string[];
}

export function isExtractionGroup(
	group: Pick<MergedGuideGroup, "building" | "expertise">,
): boolean {
	const expLower = (group.expertise || "").toLowerCase().trim();
	return (
		expLower.includes("extract") ||
		["EXT", "RIG", "COL", "EXTRACT"].includes(group.building.toUpperCase())
	);
}

export interface GuideSnapshotLike {
	groups: MergedGuideGroup[];
	buyList: Array<{ ticker: string; qtyPerDay: number; dailyCost: number }>;
}

/** Combine multiple Production Chains attached to one sector into unified building & CX lists. */
export function mergeSectorBuildGuides(
	guides: GuideSnapshotLike[],
): GuideSnapshotLike {
	const groupMap = new Map<
		string,
		{
			building: string;
			expertise: string;
			color: string;
			totalBldgs: number;
			maxDepth: number;
			itemMap: Map<string, GuideItemEntry>;
		}
	>();
	const buyMap = new Map<
		string,
		{ ticker: string; qtyPerDay: number; dailyCost: number }
	>();

	for (const g of guides) {
		for (const grp of g.groups || []) {
			let acc = groupMap.get(grp.building);
			if (!acc) {
				acc = {
					building: grp.building,
					expertise: grp.expertise,
					color: grp.color,
					totalBldgs: 0,
					maxDepth: 0,
					itemMap: new Map(),
				};
				groupMap.set(grp.building, acc);
			}
			acc.totalBldgs += Number(grp.totalBldgs) || 0;
			acc.maxDepth = Math.max(acc.maxDepth, Number(grp.maxDepth) || 0);
			for (const it of grp.items || []) {
				const prev = acc.itemMap.get(it.ticker);
				const mergedInputs = Array.from(
					new Set([...(prev?.inputs || []), ...(it.inputs || [])]),
				);
				const itemDepth = Math.max(
					Number(prev?.depth) || 0,
					Number(it.depth) || 0,
				);
				if (prev) {
					prev.qtyPerDay += Number(it.qtyPerDay) || 0;
					prev.bldgs += Number(it.bldgs) || 0;
					if (itemDepth > 0) prev.depth = itemDepth;
					if (mergedInputs.length > 0) prev.inputs = mergedInputs;
					if (it.isTarget) prev.isTarget = true;
					if (!prev.recipeId && it.recipeId) prev.recipeId = it.recipeId;
				} else {
					acc.itemMap.set(it.ticker, {
						ticker: it.ticker,
						qtyPerDay: Number(it.qtyPerDay) || 0,
						bldgs: Number(it.bldgs) || 0,
						depth: it.depth ?? grp.maxDepth,
						inputs: mergedInputs,
						isTarget: Boolean(it.isTarget),
						recipeId: it.recipeId,
					});
				}
			}
		}
		for (const b of g.buyList || []) {
			const prev = buyMap.get(b.ticker);
			if (prev) {
				prev.qtyPerDay += Number(b.qtyPerDay) || 0;
				prev.dailyCost += Number(b.dailyCost) || 0;
			} else {
				buyMap.set(b.ticker, {
					ticker: b.ticker,
					qtyPerDay: Number(b.qtyPerDay) || 0,
					dailyCost: Number(b.dailyCost) || 0,
				});
			}
		}
	}

	// Sort bottom-up: Raw Extraction FIRST -> deepest intermediates -> final outputs LAST
	const groups: MergedGuideGroup[] = Array.from(groupMap.values())
		.map((acc) => ({
			building: acc.building,
			expertise: acc.expertise,
			color: acc.color,
			totalBldgs: acc.totalBldgs,
			maxDepth: acc.maxDepth,
			items: Array.from(acc.itemMap.values()).sort((a, b) => b.bldgs - a.bldgs),
		}))
		.sort((a, b) => {
			const aExt = isExtractionGroup(a) ? 0 : 1;
			const bExt = isExtractionGroup(b) ? 0 : 1;
			if (aExt !== bExt) return aExt - bExt;
			const depthDiff = (b.maxDepth || 0) - (a.maxDepth || 0);
			if (depthDiff !== 0) return depthDiff;
			return b.totalBldgs - a.totalBldgs;
		});

	const buyList = Array.from(buyMap.values()).sort(
		(a, b) => b.dailyCost - a.dailyCost,
	);
	return { groups, buyList };
}

export interface PlanetCandidateLike {
	naturalid: string;
	systemid?: string | null;
	name?: string | null;
	temperature?: number | null;
	gravity?: number | null;
	pressure?: number | null;
	surface?: boolean | null;
	cogc?: string | null;
	resources?: Array<{ ticker: string; factor?: number | null }>;
}

/** Rank planets for a building group by CoGC match, raw resource factor, jump distance & buildability (never auto-selects). */
export function recommendPlanetsForGroup<T extends PlanetCandidateLike>(
	planets: T[],
	group: Pick<MergedGuideGroup, "building" | "expertise" | "items"> & {
		requiredResources?: string[];
	},
	occupiedNaturalIds: Set<string>,
	limit = 3,
	options?: {
		includeOccupied?: boolean;
		distancesBySystem?: Map<string, { jumps: number; parsecs?: number }>;
		maxJumps?: number;
		allowNoCogcFallback?: boolean;
	},
): Array<{
	planet: T;
	score: number;
	reason: string;
	isOccupied: boolean;
	jumps?: number;
}> {
	if (!Array.isArray(planets) || planets.length === 0) return [];
	const includeOccupied = Boolean(options?.includeOccupied);
	const distancesBySystem = options?.distancesBySystem;
	const maxJumps =
		Number(options?.maxJumps) > 0 ? Number(options?.maxJumps) : 0;
	const allowNoCogcFallback = Boolean(options?.allowNoCogcFallback);
	const expLower = (group.expertise || "").toLowerCase().trim();
	const isExtraction = isExtractionGroup(group);
	const explicitRequired = (group.requiredResources || [])
		.map((t) => String(t).toUpperCase())
		.filter(Boolean);
	const strictAllResources = explicitRequired.length > 0;
	const requiredRes = Array.from(
		new Set(
			explicitRequired.length > 0
				? explicitRequired
				: isExtraction
					? group.items.map((i) => i.ticker.toUpperCase())
					: [],
		),
	);
	const targetTickers = new Set(requiredRes);
	const hasRequiredResources = targetTickers.size > 0;

	const scored: Array<{
		planet: T;
		score: number;
		reason: string;
		isOccupied: boolean;
		jumps?: number;
	}> = [];
	for (const p of planets) {
		if (!p?.naturalid) continue;
		const isOccupied = occupiedNaturalIds.has(p.naturalid.toUpperCase());
		if (isOccupied && !includeOccupied) continue;

		const distInfo =
			p.systemid && distancesBySystem
				? distancesBySystem.get(p.systemid)
				: undefined;
		const jumps =
			distInfo != null && Number.isFinite(distInfo.jumps)
				? distInfo.jumps
				: undefined;
		if (maxJumps > 0 && jumps != null && jumps > maxJumps) continue;
		if (
			maxJumps > 0 &&
			distancesBySystem &&
			distancesBySystem.size > 0 &&
			jumps == null
		)
			continue;

		// Strip PrUn DB prefix "ADVERTISING_" (matches planetutils.normalizeCogcProgram 1:1!)
		const cogcNorm = String(p.cogc || "")
			.replace(/^ADVERTISING_/i, "")
			.replace(/_/g, " ")
			.trim()
			.toLowerCase();
		const cogcMatch = cogcNorm !== "" && cogcNorm === expLower;

		let score = 0;
		const reasonParts: string[] = [];

		if (hasRequiredResources) {
			let resScore = 0;
			let matchedCount = 0;
			const matchedLabels: Array<{ label: string; factor: number }> = [];
			for (const r of p.resources || []) {
				const tkr = String(r?.ticker || "").toUpperCase();
				const f = Number(r?.factor) || 0;
				if (targetTickers.has(tkr) && f > 0) {
					matchedCount++;
					resScore += f * 100;
					matchedLabels.push({
						label: `${tkr} ${Math.round(f * 100)}%`,
						factor: f,
					});
				}
			}
			if (matchedCount === 0) continue;
			// Consolidated bases (explicit requiredResources) REQUIRE planets carrying ALL required extraction resources!
			if (
				strictAllResources &&
				targetTickers.size > 1 &&
				matchedCount < targetTickers.size
			)
				continue;
			if (targetTickers.size > 1 && matchedCount === targetTickers.size)
				score += 60;
			score += resScore;
			matchedLabels.sort((a, b) => b.factor - a.factor);
			reasonParts.push(
				matchedLabels
					.slice(0, 2)
					.map((m) => m.label)
					.join(" · "),
			);
			if (cogcMatch) {
				score += 25;
				reasonParts.push("CoGC");
			} else if (!isExtraction && targetTickers.size > 0) {
				reasonParts.push("No CoGC");
			}
		} else {
			if (cogcMatch) {
				score += 100;
				reasonParts.push("CoGC");
			} else if (allowNoCogcFallback) {
				reasonParts.push("No CoGC");
			} else {
				continue; // Non-extraction prefers planets with matching CoGC (+25%)
			}
		}

		// Jump-distance scoring (closer to Home/CX wins over distant marginal yield!)
		if (jumps != null) {
			if (jumps === 0) score += 45;
			else if (jumps <= 3) score += 35 - jumps * 2;
			else if (jumps <= 6) score += 26 - (jumps - 3) * 3;
			else if (jumps <= 10) score += 16 - (jumps - 6) * 2.5;
			else score -= (jumps - 10) * 3;
		}

		// Easy-build environment bonus (avoids extra INS/TSH/MGC/BL/SEA/HSE CapEx)
		let envScore = 0;
		if (p.surface !== false) envScore += 10;
		if (p.temperature != null && p.temperature >= -25 && p.temperature <= 75)
			envScore += 8;
		if (p.gravity != null && p.gravity >= 0.25 && p.gravity <= 2.5)
			envScore += 8;
		if (p.pressure != null && p.pressure >= 0.25 && p.pressure <= 2.0)
			envScore += 8;
		score += envScore;
		if (!hasRequiredResources && cogcMatch && envScore >= 30)
			reasonParts.push("Clean Env");
		if (jumps != null) reasonParts.push(`${jumps}j`);

		scored.push({
			planet: p,
			score,
			reason: reasonParts.join(" · "),
			isOccupied,
			jumps,
		});
	}

	scored.sort(
		(a, b) => b.score - a.score || (a.jumps ?? 999) - (b.jumps ?? 999),
	);
	return limit > 0 ? scored.slice(0, limit) : scored;
}

export interface DepthLayerItem extends GuideItemEntry {
	building: string;
	expertise: string;
	color: string;
	depth: number;
	deeperInputs: string[];
	role: "extract" | "intermediate" | "final";
}

export interface DepthLayer {
	depth: number;
	label: string;
	items: DepthLayerItem[];
	totalBldgs: number;
}

/**
 * Compute exact role of every material in a chain/sector guide:
 * - "extract": leaf resource / extraction building with no inputs
 * - "final": explicit target output OR not used as an input by any other material in the chain
 * - "intermediate": everything in the middle between extraction and final outputs
 */
export function getConsumedTickerSet(groups: MergedGuideGroup[]): Set<string> {
	const consumed = new Set<string>();
	for (const g of groups) {
		for (const it of g.items || []) {
			for (const inp of it.inputs || []) {
				const clean = String(inp || "")
					.trim()
					.toUpperCase();
				if (clean && clean !== it.ticker.toUpperCase()) consumed.add(clean);
			}
		}
	}
	return consumed;
}

/**
 * True bottom-up topological build layers (same DAG math as our Sankey graph, flipped right -> left):
 * - Layer 0 (Step 1): Extraction / Raw materials with NO in-chain recipe inputs
 * - Layer k (Step k+1): Materials whose ALL in-chain inputs are ready in layers 0..k-1
 *   i.e., height[x] = 1 + max(height[inp] for inp in in-chain inputs of x)
 * - Skip-layer dependencies (e.g. a final item needing both Layer 2 and Layer 6 inputs)
 *   naturally land right after their deepest prerequisite!
 */
export function buildReverseDepthLayers(
	groups: MergedGuideGroup[],
): DepthLayer[] {
	const consumed = getConsumedTickerSet(groups);
	const flat: DepthLayerItem[] = [];
	const byTicker = new Map<string, DepthLayerItem>();

	for (const g of groups) {
		const grpIsExt = isExtractionGroup(g);
		for (const it of g.items || []) {
			const tkr = String(it.ticker || "")
				.trim()
				.toUpperCase();
			if (!tkr) continue;
			const deeperInputs = Array.from(
				new Set(
					(it.inputs || [])
						.map((inp) =>
							String(inp || "")
								.trim()
								.toUpperCase(),
						)
						.filter((inp) => inp && inp !== tkr),
				),
			);
			const isExtract = grpIsExt;
			const isFinal =
				!isExtract && (Boolean(it.isTarget) || !consumed.has(tkr));
			const role: "extract" | "intermediate" | "final" = isExtract
				? "extract"
				: isFinal
					? "final"
					: "intermediate";
			const entry: DepthLayerItem = {
				...it,
				ticker: tkr,
				building: g.building,
				expertise: g.expertise,
				color: g.color,
				depth: 0,
				deeperInputs,
				role,
			};
			flat.push(entry);
			byTicker.set(tkr, entry);
		}
	}

	// Cycle-safe memoized bottom-up height (0 = extraction / no in-chain inputs)
	const heightCache = new Map<string, number>();
	const visiting = new Set<string>();
	const computeHeight = (tkr: string): number => {
		if (heightCache.has(tkr)) return heightCache.get(tkr)!;
		const item = byTicker.get(tkr);
		if (!item || item.role === "extract") {
			heightCache.set(tkr, 0);
			return 0;
		}
		if (visiting.has(tkr)) return 1; // Break rare cycles safely
		visiting.add(tkr);
		let maxInpH = -1;
		for (const inp of item.deeperInputs) {
			if (!byTicker.has(inp)) continue; // Ignore Buy-CX / external inputs not in this build plan
			const h = computeHeight(inp);
			if (h > maxInpH) maxInpH = h;
		}
		visiting.delete(tkr);
		const height = maxInpH >= 0 ? maxInpH + 1 : 1;
		heightCache.set(tkr, height);
		return height;
	};

	const byLayer = new Map<number, DepthLayerItem[]>();
	for (const item of flat) {
		const h = computeHeight(item.ticker);
		item.depth = h;
		const list = byLayer.get(h) || [];
		list.push(item);
		byLayer.set(h, list);
	}

	const sortedHeights = Array.from(byLayer.keys()).sort((a, b) => a - b);
	return sortedHeights.map((h, idx) => {
		const items = (byLayer.get(h) || []).sort((a, b) => b.bldgs - a.bldgs);
		const hasFinals = items.some((i) => i.role === "final");
		const allFinals = items.every((i) => i.role === "final");
		const label =
			h === 0
				? `Step ${idx + 1} · Layer 0 (Extraction / Raw)`
				: allFinals
					? `Step ${idx + 1} · Layer ${h} (Final Outputs)`
					: hasFinals
						? `Step ${idx + 1} · Layer ${h} (Includes Final Outputs)`
						: `Step ${idx + 1} · Layer ${h}`;
		return {
			depth: h,
			label,
			items,
			totalBldgs: items.reduce((s, i) => s + (Number(i.bldgs) || 0), 0),
		};
	});
}

/**
 * Transitively find guide materials that are no longer needed because every downstream consumer
 * is externally sourced (CX / Contract) or itself unused.
 * - Final nodes (zero consumers inside the guide, or explicit `role === "final"`) stay roots.
 * - Traversal stops at externally sourced nodes, so their exclusive upstream inputs become unused.
 * - Shared inputs stay active as long as at least one active producing consumer needs them.
 * - Cycle-safe via BFS visited set.
 */
export function computeUnusedGuideTickers(
	layers: DepthLayer[],
	externalTickers: Iterable<string>,
): Set<string> {
	const itemByTicker = new Map<string, DepthLayerItem>();
	const outCount = new Map<string, number>();

	for (const layer of layers) {
		for (const it of layer.items || []) {
			const tkr = String(it.ticker || "")
				.trim()
				.toUpperCase();
			if (!tkr) continue;
			itemByTicker.set(tkr, it);
			if (!outCount.has(tkr)) outCount.set(tkr, 0);
		}
	}

	for (const it of itemByTicker.values()) {
		for (const inpRaw of it.deeperInputs || []) {
			const inp = String(inpRaw || "")
				.trim()
				.toUpperCase();
			if (inp && itemByTicker.has(inp)) {
				outCount.set(inp, (outCount.get(inp) || 0) + 1);
			}
		}
	}

	const externalSet = new Set<string>();
	for (const t of externalTickers) {
		const u = String(t || "")
			.trim()
			.toUpperCase();
		if (u) externalSet.add(u);
	}

	const needed = new Set<string>();
	const queue: string[] = [];
	for (const [tkr, it] of itemByTicker.entries()) {
		if ((outCount.get(tkr) || 0) === 0 || it.role === "final") {
			needed.add(tkr);
			queue.push(tkr);
		}
	}

	while (queue.length > 0) {
		const cur = queue.shift()!;
		if (externalSet.has(cur)) continue;
		const item = itemByTicker.get(cur);
		if (!item) continue;
		for (const inpRaw of item.deeperInputs || []) {
			const inp = String(inpRaw || "")
				.trim()
				.toUpperCase();
			if (inp && itemByTicker.has(inp) && !needed.has(inp)) {
				needed.add(inp);
				queue.push(inp);
			}
		}
	}

	const unused = new Set<string>();
	for (const tkr of itemByTicker.keys()) {
		if (!needed.has(tkr)) unused.add(tkr);
	}
	return unused;
}

/** Extract production platforms from both saved `plan_data.baseData.platforms` and legacy `plan_data.platforms`. */
export function extractPlanPlatforms(planData: any): any[] {
	if (!planData || typeof planData !== "object") return [];
	if (Array.isArray(planData.baseData?.platforms))
		return planData.baseData.platforms;
	if (Array.isArray(planData.platforms)) return planData.platforms;
	return [];
}

export interface SectorPlannedSummary {
	byBuilding: Record<string, number>;
	/** Keyed by `"BLDG:TICKER"`, e.g. `"SME:TI": 8`. */
	byBuildingTicker: Record<string, number>;
	outputTickers: string[];
}

/**
 * Summarize already-planned buildings and output tickers across a list of plans,
 * accounting for `planMultiplier` and splitting multi-recipe platforms evenly (matching `helpers.ts`).
 */
export function summarizeSectorPlanned(
	plans: Array<{ plan_data?: any }>,
	recipes: ChainRecipeDef[],
): SectorPlannedSummary {
	const recipeById = new Map<string, ChainRecipeDef>();
	for (const r of recipes) {
		if (r?.id) recipeById.set(r.id, r);
	}
	const byBuilding: Record<string, number> = {};
	const byBuildingTicker: Record<string, number> = {};
	const outputSet = new Set<string>();

	for (const p of plans || []) {
		const pd = p?.plan_data || {};
		const mult = Math.max(1, Math.round(Number(pd.planMultiplier) || 1));
		const platforms = extractPlanPlatforms(pd);
		for (const pl of platforms) {
			const bt = String(pl?.buildingTicker || "")
				.trim()
				.toUpperCase();
			if (!bt) continue;
			const amt = (Number(pl?.amount) || 1) * mult;
			byBuilding[bt] = (byBuilding[bt] || 0) + amt;

			const recList: any[] = Array.isArray(pl?.activeRecipes)
				? pl.activeRecipes
				: Array.isArray(pl?.recipes)
					? pl.recipes
					: [];
			const resolvedIds = recList
				.map((rc) => (typeof rc === "string" ? rc : rc?.recipeId || rc?.id))
				.filter((id): id is string => typeof id === "string" && id.length > 0);
			if (resolvedIds.length === 0) continue;

			const share = amt / resolvedIds.length;
			for (const rid of resolvedIds) {
				const rec = recipeById.get(rid);
				const outTickers: string[] = [];
				if (rec?.outputs?.length) {
					for (const out of rec.outputs) {
						const outTkr = String(out?.ticker || "")
							.trim()
							.toUpperCase();
						if (outTkr) outTickers.push(outTkr);
					}
				} else if (rid.toLowerCase().startsWith("ext-")) {
					outTickers.push(rid.slice(4).trim().toUpperCase());
				} else if (rid.startsWith("PLANET-EXT-")) {
					outTickers.push(
						rid.split("-").slice(3).join("-").trim().toUpperCase(),
					);
				}
				for (const outTkr of outTickers) {
					if (!outTkr) continue;
					outputSet.add(outTkr);
					const key = `${bt}:${outTkr}`;
					byBuildingTicker[key] = (byBuildingTicker[key] || 0) + share;
				}
			}
		}
	}

	return {
		byBuilding,
		byBuildingTicker,
		outputTickers: Array.from(outputSet),
	};
}

export type WorkerTierName =
	| "Pioneer"
	| "Settler"
	| "Technician"
	| "Engineer"
	| "Scientist";

const WORKER_TIER_HAB: Record<WorkerTierName, string> = {
	Pioneer: "HB1",
	Settler: "HB2",
	Technician: "HB3",
	Engineer: "HB4",
	Scientist: "HB5",
};

const WORKER_TIERS: WorkerTierName[] = [
	"Pioneer",
	"Settler",
	"Technician",
	"Engineer",
	"Scientist",
];

export interface PreloadedPlanEntry {
	id: string;
	buildingTicker: string;
	amount: number;
	activeRecipes: string[];
}

export interface PreloadedInputCheck {
	onBase: string[];
	planned: string[];
	cx: string[];
	missing: string[];
}

export interface PreloadedMixSuggestion {
	ticker: string;
	building: string;
	expertise: string;
	amount: number;
	addedArea: number;
	reason: string;
	readyInputs: string[];
	cxInputs: string[];
	missingInputs: string[];
}

export interface BlockedMixSuggestion {
	ticker: string;
	building: string;
	amount: number;
	missingInputs: string[];
}

export interface StorageSizingReport {
	/** Target ship round-trip buffer in days (clamped 1..7, default 5 = 2.5d each way). */
	bufferDays: number;
	exportWeightPerDay: number;
	exportVolumePerDay: number;
	importWeightPerDay: number;
	importVolumePerDay: number;
	neededWeight: number;
	neededVolume: number;
	totalWeightCap: number;
	totalVolumeCap: number;
	/** How many full days of exports fit inside total storage (CM + storage buildings). */
	daysOfExportCover: number | null;
	buildingTicker: string | null;
	amount: number;
}

export interface PreloadedPlanPayload {
	platforms: PreloadedPlanEntry[];
	infrastructure: PreloadedPlanEntry[];
	experts: Record<string, number>;
	activeNeeds: Record<string, Record<string, boolean>>;
	permitLevel: 1 | 2 | 3;
	totalArea: number;
	workerDemand: Record<WorkerTierName, number>;
	mixedSuggestions: PreloadedMixSuggestion[];
	blockedMixSuggestions: BlockedMixSuggestion[];
	primaryInputCheck: PreloadedInputCheck;
	alreadyPlannedSkipped: number;
	cappedForBase: boolean;
	skippedOverflowCount: number;
	platformSummary: Array<{
		ticker: string;
		building: string;
		amount: number;
		recipeId: string | null;
	}>;
	storageReport?: StorageSizingReport;
	permitOptimizationNote?: string;
	surplusFill?: {
		ticker: string;
		building: string;
		addedAmount: number;
		addedArea: number;
	} | null;
}

export interface BuildPreloadedPlanOptions {
	primaryGroup: MergedGuideGroup;
	candidateMixGroups?: MergedGuideGroup[];
	selectedPlanet?: PlanetCandidateLike | null;
	buildings: ChainBuildingDef[];
	recipes: ChainRecipeDef[];
	expertLevel?: number;
	includeMixSuggestions?: boolean;
	/** Require all direct inputs of a mix-in item to be on-base, already planned, or in buyCxTickers (defaults to true). */
	requireReadyMixInputs?: boolean;
	/** Already-planned building counts keyed by `"BLDG:TICKER"` in the sector (subtracted from guide targets when subtractPlanned is true). */
	plannedByBuildingTicker?: Record<string, number>;
	/** Whether to subtract already-planned counts in the sector (defaults to true). */
	subtractPlanned?: boolean;
	/** Output tickers already produced by existing sector/empire plans. */
	plannedOutputTickers?: string[];
	/** Tickers marked Buy-from-CX in the guide's buyList. */
	buyCxTickers?: string[];
	/** Whether to evaluate a +1 permit upgrade (1p->2p or 2p->3p) when a synergistic mix-in beats a separate base. */
	allowPermitUpgradeForMix?: boolean;
	/** Adapt mix-in scoring strictly to `selectedPlanet`'s actual resources & CoGC, filling spare permit area. */
	planetAwareMix?: boolean;
	/** Optional legacy already-built counts per building ticker in the sector. */
	builtCounts?: Record<string, number>;
	/** Optional material weight (t) & volume (m³) lookup for real loop-based storage sizing. */
	getMatProps?: (ticker: string) => { weight: number; volume: number };
	/** Round-trip ship loop buffer in days (clamped 1..7, defaults to 5 = 2.5d each way). */
	storageLoopDays?: number;
	/** Target >=90% permit utilization by trimming down a permit tier first, then topping up remaining >10% space with primary surplus for CX/Contract (defaults to false; UI CreatePlanDialog enables it by default). */
	fillSurplusToPermit?: boolean;
}

export interface PlannedSectorBaseEntry {
	ticker: string;
	building: string;
	expertise: string;
	amount: number;
	qtyPerDay: number;
	recipeId: string | null;
	inputs: string[];
	isPrimary: boolean;
	mixReason?: string;
}

export interface CxLiquidityEntry {
	/** Average daily traded volume on CX (units/day), if reported. */
	dailyTraded?: number;
	/** Fairly-priced ask supply resting on CX (units, overpriced ceiling orders excluded). */
	askSupply?: number;
	/** Units ignored because their ask price exceeded 2.5× reference price. */
	filteredAskAmt?: number;
	/** Unit ask price on CX. */
	price?: number;
}

export type CxSupportStatus = "supported" | "tight" | "unsupported" | "unknown";

export interface CxSupportCheck {
	status: CxSupportStatus;
	qtyPerDay: number;
	dailyTraded?: number;
	askSupply?: number;
	filteredAskAmt?: number;
	dailyCost?: number;
	/** True when real volume/depth is low enough that a Contract or internal base is safer. */
	recommendStableSource?: boolean;
	reason: string;
}

/**
 * Honest CX market-support check: never reports `"supported"` when traded/supply telemetry is missing,
 * so auto-CX fallback never dumps thin/illiquid materials onto an empty market.
 */
export function evaluateCxMarketSupport(
	ticker: string,
	qtyPerDay: number,
	cxLiquidity?: Record<string, CxLiquidityEntry>,
): CxSupportCheck {
	const qty = Math.max(0, Number(qtyPerDay) || 0);
	const entry = cxLiquidity?.[ticker.toUpperCase()];
	const dailyTraded =
		typeof entry?.dailyTraded === "number" &&
		Number.isFinite(entry.dailyTraded) &&
		entry.dailyTraded >= 0
			? entry.dailyTraded
			: undefined;
	const askSupply =
		typeof entry?.askSupply === "number" &&
		Number.isFinite(entry.askSupply) &&
		entry.askSupply >= 0
			? entry.askSupply
			: undefined;
	const filteredAskAmt =
		typeof entry?.filteredAskAmt === "number" &&
		Number.isFinite(entry.filteredAskAmt) &&
		entry.filteredAskAmt > 0
			? entry.filteredAskAmt
			: undefined;
	const dailyCost =
		entry?.price != null && entry.price > 0 ? entry.price * qty : undefined;
	const ignNote = filteredAskAmt
		? ` · ign. ${Math.round(filteredAskAmt)} high-px`
		: "";

	if (qty <= 0) {
		return {
			status: "unknown",
			qtyPerDay: qty,
			dailyTraded,
			askSupply,
			filteredAskAmt,
			dailyCost,
			reason: "no daily demand data",
		};
	}
	if (dailyTraded == null && askSupply == null) {
		return {
			status: "unknown",
			qtyPerDay: qty,
			filteredAskAmt,
			dailyCost,
			recommendStableSource: true,
			reason: "CX volume unknown — won't auto-buy",
		};
	}
	// Comfortable headroom: order <= 33% of daily traded OR >= 7 days of fairly-priced ask stock
	if (
		(dailyTraded != null && dailyTraded >= qty * 3) ||
		(askSupply != null && askSupply >= qty * 7)
	) {
		const parts: string[] = [];
		if (dailyTraded != null) parts.push(`${Math.round(dailyTraded)}/d traded`);
		if (askSupply != null) parts.push(`${Math.round(askSupply)} ask supply`);
		return {
			status: "supported",
			qtyPerDay: qty,
			dailyTraded,
			askSupply,
			filteredAskAmt,
			dailyCost,
			recommendStableSource: false,
			reason: `CX OK (${parts.join(" · ")}${ignNote})`,
		};
	}
	// Possible but tight: order <= 100% of daily traded OR >= 2 days of fairly-priced ask stock
	if (
		(dailyTraded != null && dailyTraded >= qty) ||
		(askSupply != null && askSupply >= qty * 2)
	) {
		const parts: string[] = [];
		if (dailyTraded != null) parts.push(`${Math.round(dailyTraded)}/d traded`);
		if (askSupply != null) parts.push(`${Math.round(askSupply)} ask supply`);
		const thin =
			(dailyTraded == null || dailyTraded < qty * 1.5) &&
			(askSupply == null || askSupply < qty * 3);
		return {
			status: "tight",
			qtyPerDay: qty,
			dailyTraded,
			askSupply,
			filteredAskAmt,
			dailyCost,
			recommendStableSource: thin,
			reason: `CX tight (${parts.join(" · ")}${ignNote})`,
		};
	}
	const parts: string[] = [];
	if (dailyTraded != null)
		parts.push(`only ${Math.round(dailyTraded)}/d traded`);
	if (askSupply != null) parts.push(`only ${Math.round(askSupply)} ask`);
	return {
		status: "unsupported",
		qtyPerDay: qty,
		dailyTraded,
		askSupply,
		filteredAskAmt,
		dailyCost,
		recommendStableSource: true,
		reason: `Low CX vol — get stable source (${parts.join(" · ")}${ignNote})`,
	};
}

export interface AutoCxMovedItem {
	ticker: string;
	building: string;
	amount: number;
	oldArea: number;
	oldTierCap: number;
	oldUtilPct: number;
	cxCheck: CxSupportCheck;
}

export type PermitStrategy = "prefer_1p" | "balanced" | "consolidate_3p";

export interface PlannedSectorBase {
	id: string;
	primaryBuilding: string;
	primaryExpertise: string;
	color: string;
	layerDepth: number;
	isExtraction: boolean;
	/** Identical copies needed (e.g. 3 for three full 3p dedicated bases of the same item). */
	baseCount: number;
	permitLevel: 1 | 2 | 3;
	totalArea: number;
	tierCap: number;
	areaPerPermit: number;
	spareInTier: number;
	utilizationPct: number;
	mainQuotaFilled: boolean;
	isMixed: boolean;
	permitUpgraded: boolean;
	permitUpgradeReason?: string;
	/** Tradeoff note comparing 1p split (500/permit) vs multi-permit stacking (375/p or 333/p). */
	permitTradeoffNote?: string;
	/** True when utilization % is below minPermitUtilPct (e.g. 300/500 = 60% < 65%). */
	lowUtilization: boolean;
	lowUtilCxCheck?: CxSupportCheck;
	entries: PlannedSectorBaseEntry[];
	inputCheck: PreloadedInputCheck;
	group: MergedGuideGroup;
	payload: PreloadedPlanPayload;
}

export interface SectorBasePlanResult {
	bases: PlannedSectorBase[];
	autoCxItems: AutoCxMovedItem[];
	summary: {
		totalBases: number;
		totalPermits: number;
		totalArea: number;
		mixedBases: number;
		permitUpgrades: number;
		lowUtilBases: number;
		autoCxCount: number;
		remainingItems: number;
		alreadyPlannedItems: number;
	};
}

function normalizeWorkerTier(raw: string): WorkerTierName | null {
	const norm = raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase();
	return (WORKER_TIERS as string[]).includes(norm)
		? (norm as WorkerTierName)
		: null;
}

function resolveRecipeIdForGuideItem(
	item: GuideItemEntry,
	buildingTicker: string,
	recipes: ChainRecipeDef[],
	recipeById: Map<string, ChainRecipeDef>,
): string | null {
	if (item.recipeId && recipeById.has(item.recipeId)) {
		return item.recipeId;
	}
	const tkr = String(item.ticker || "")
		.trim()
		.toUpperCase();
	const bldg = buildingTicker.trim().toUpperCase();
	const matches = recipes.filter(
		(r) =>
			Array.isArray(r?.outputs) &&
			r.outputs.some(
				(o) =>
					String(o?.ticker || "")
						.trim()
						.toUpperCase() === tkr,
			),
	);
	if (matches.length === 0) return null;
	const sameBldg = matches.filter((r) => getRecipeBuilding(r) === bldg);
	const pool = sameBldg.length > 0 ? sameBldg : matches;
	// Prefer extraction synthetic recipe for raw resources, otherwise fewest inputs
	const sorted = [...pool].sort((a, b) => {
		const aExt = String(a.id || "").startsWith("ext-") ? 0 : 1;
		const bExt = String(b.id || "").startsWith("ext-") ? 0 : 1;
		if (RAW_FALLBACK_SET.has(tkr) && aExt !== bExt) return aExt - bExt;
		return (a.inputs?.length || 0) - (b.inputs?.length || 0);
	});
	return sorted[0]?.id || null;
}

const CM_BASE_STORAGE = { weight: 1500, volume: 1500 };

function chooseStorageBuilding(
	extraW: number,
	extraV: number,
): { ticker: string | null; amount: number } {
	if (extraW <= 0 && extraV <= 0) return { ticker: null, amount: 0 };
	const sta = STORAGE_BUILDING_CAPACITIES.STA || { weight: 2500, volume: 2500 };
	const sto = STORAGE_BUILDING_CAPACITIES.STO || { weight: 5000, volume: 5000 };
	const stw = STORAGE_BUILDING_CAPACITIES.STW || { weight: 7500, volume: 2500 };
	const stv = STORAGE_BUILDING_CAPACITIES.STV || { weight: 2500, volume: 7500 };
	const ste = STORAGE_BUILDING_CAPACITIES.STE || {
		weight: 10000,
		volume: 10000,
	};

	if (extraW <= sta.weight && extraV <= sta.volume)
		return { ticker: "STA", amount: 1 };
	if (extraW <= sto.weight && extraV <= sto.volume)
		return { ticker: "STO", amount: 1 };
	if (extraW <= stw.weight && extraV <= stw.volume)
		return { ticker: "STW", amount: 1 };
	if (extraW <= stv.weight && extraV <= stv.volume)
		return { ticker: "STV", amount: 1 };
	if (extraW <= ste.weight && extraV <= ste.volume)
		return { ticker: "STE", amount: 1 };
	const count = Math.min(
		3,
		Math.ceil(Math.max(extraW / sto.weight, extraV / sto.volume)),
	);
	return { ticker: "STO", amount: Math.max(1, count) };
}

function computeFootprint(
	platformCounts: Array<{ buildingTicker: string; amount: number }>,
	bldgByTicker: Map<string, ChainBuildingDef>,
	storageOverride?: { ticker: string | null; amount: number },
): {
	totalArea: number;
	nonStoArea: number;
	workerDemand: Record<WorkerTierName, number>;
	infrastructure: PreloadedPlanEntry[];
	permitLevel: 1 | 2 | 3;
} {
	let platArea = 25; // Core Module (CM)
	const workerDemand: Record<WorkerTierName, number> = {
		Pioneer: 0,
		Settler: 0,
		Technician: 0,
		Engineer: 0,
		Scientist: 0,
	};

	for (const p of platformCounts) {
		const b = bldgByTicker.get(p.buildingTicker.toUpperCase());
		const amt = Math.max(0, Math.round(p.amount));
		if (amt <= 0) continue;
		platArea += (Number(b?.area) || 20) * amt;
		if (b?.workers) {
			for (const [rawTier, count] of Object.entries(b.workers)) {
				const tier = normalizeWorkerTier(rawTier);
				if (tier) workerDemand[tier] += (Number(count) || 0) * amt;
			}
		}
	}

	const infrastructure: PreloadedPlanEntry[] = [];
	let habArea = 0;
	for (const tier of WORKER_TIERS) {
		const demand = workerDemand[tier];
		if (demand <= 0) continue;
		const hbTicker = WORKER_TIER_HAB[tier];
		const hbCount = Math.ceil(demand / 100);
		const hbInfo = bldgByTicker.get(hbTicker);
		habArea += (Number(hbInfo?.area) || 50) * hbCount;
		infrastructure.push({
			id: `pre-${hbTicker}`,
			buildingTicker: hbTicker,
			amount: hbCount,
			activeRecipes: [],
		});
	}

	const nonStoArea = platArea + habArea;
	let stoTicker: string | null = "STO";
	let stoCount = 1;
	if (storageOverride) {
		stoTicker = storageOverride.ticker;
		stoCount = storageOverride.amount;
	}
	let stoAreaTotal = 0;
	if (stoTicker && stoCount > 0) {
		const unitArea = Number(bldgByTicker.get(stoTicker)?.area) || 12;
		stoAreaTotal = unitArea * stoCount;
		infrastructure.push({
			id: `pre-${stoTicker}`,
			buildingTicker: stoTicker,
			amount: stoCount,
			activeRecipes: [],
		});
	}

	const totalArea = nonStoArea + stoAreaTotal;
	const permitLevel: 1 | 2 | 3 =
		totalArea <= 500 ? 1 : totalArea <= 750 ? 2 : 3;
	return { totalArea, nonStoArea, workerDemand, infrastructure, permitLevel };
}

function resolveDirectInputs(
	item: GuideItemEntry,
	recipeId: string | null,
	recipeById: Map<string, ChainRecipeDef>,
	isExt: boolean,
): string[] {
	if (isExt) return [];
	const fromItem = (item.inputs || [])
		.map((x) =>
			String(x || "")
				.trim()
				.toUpperCase(),
		)
		.filter(Boolean);
	if (fromItem.length > 0) return Array.from(new Set(fromItem));
	if (recipeId) {
		const rec = recipeById.get(recipeId);
		if (Array.isArray(rec?.inputs)) {
			return Array.from(
				new Set(
					rec.inputs
						.map((inp) =>
							String(inp?.ticker || "")
								.trim()
								.toUpperCase(),
						)
						.filter(Boolean),
				),
			);
		}
	}
	return [];
}

function classifyInputs(
	inputs: string[],
	onBaseTickers: Set<string>,
	plannedTickers: Set<string>,
	buyCxSet: Set<string>,
): PreloadedInputCheck {
	const onBase: string[] = [];
	const planned: string[] = [];
	const cx: string[] = [];
	const missing: string[] = [];
	for (const raw of inputs) {
		const inp = raw.toUpperCase();
		if (onBaseTickers.has(inp)) onBase.push(inp);
		else if (plannedTickers.has(inp)) planned.push(inp);
		else if (buyCxSet.has(inp)) cx.push(inp);
		else missing.push(inp);
	}
	return { onBase, planned, cx, missing };
}

/**
 * Build a complete, ready-to-produce `BasePlan` preload payload from a Sector Build Guide group.
 * - Subtracts already-planned counts per `(building, ticker)` in the sector (optional).
 * - Creates one platform entry per (building, item) so recipe queues stay exact (no 50/50 split distortion).
 * - Calculates exact HB1..HB5 + STO infrastructure for worker demand.
 * - Enables 100% workforce needs (essentials + luxuries) for every demanded tier.
 * - Sets matching expertise levels (defaults to Lv 5).
 * - Optionally mixes compatible small/synergistic remaining items from the same guide strictly inside the
 *   current permit tier (1p >> 2p >> 3p), and checks direct input readiness (`on-base` / `planned` / `CX`).
 */
export function buildPreloadedPlanPayload(
	opts: BuildPreloadedPlanOptions,
): PreloadedPlanPayload {
	const {
		primaryGroup,
		candidateMixGroups = [],
		selectedPlanet = null,
		buildings,
		recipes,
		expertLevel = 5,
		includeMixSuggestions = true,
		requireReadyMixInputs = true,
		allowPermitUpgradeForMix = false,
		planetAwareMix = false,
		plannedByBuildingTicker = {},
		subtractPlanned = true,
		plannedOutputTickers = [],
		buyCxTickers = [],
		getMatProps,
		storageLoopDays = 5,
		fillSurplusToPermit = false,
	} = opts;

	const clampedExp = Math.max(0, Math.min(5, Math.round(expertLevel)));
	const bldgByTicker = new Map<string, ChainBuildingDef>();
	for (const b of buildings) {
		const bt = String(b?.ticker || "")
			.trim()
			.toUpperCase();
		if (bt) bldgByTicker.set(bt, b);
	}
	const recipeById = new Map<string, ChainRecipeDef>();
	for (const r of recipes) {
		if (r?.id) recipeById.set(r.id, r);
	}
	const plannedTickerSet = new Set(
		plannedOutputTickers
			.map((t) =>
				String(t || "")
					.trim()
					.toUpperCase(),
			)
			.filter(Boolean),
	);
	const buyCxSet = new Set(
		buyCxTickers
			.map((t) =>
				String(t || "")
					.trim()
					.toUpperCase(),
			)
			.filter(Boolean),
	);

	const getRemainingBldgs = (
		bldg: string,
		ticker: string,
		neededRaw: number,
	): { remaining: number; skipped: number } => {
		const need = Math.max(1, Math.ceil(Number(neededRaw) || 1));
		if (!subtractPlanned) return { remaining: need, skipped: 0 };
		const planned = Math.floor(
			Number(
				plannedByBuildingTicker[
					`${bldg.toUpperCase()}:${ticker.toUpperCase()}`
				],
			) || 0,
		);
		if (planned <= 0) return { remaining: need, skipped: 0 };
		const rem = Math.max(0, need - planned);
		return { remaining: rem, skipped: Math.min(need, planned) };
	};

	const planetResTickers = new Set(
		(selectedPlanet?.resources || [])
			.filter((r) => (Number(r?.factor) || 0) > 0)
			.map((r) =>
				String(r.ticker || "")
					.trim()
					.toUpperCase(),
			),
	);
	const planetFactorMap = new Map<string, number>();
	for (const r of selectedPlanet?.resources || []) {
		const f = Number(r?.factor) || 0;
		if (f > 0)
			planetFactorMap.set(
				String(r.ticker || "")
					.trim()
					.toUpperCase(),
				f,
			);
	}
	const planetCogcNorm = String(selectedPlanet?.cogc || "")
		.replace(/^ADVERTISING_/i, "")
		.replace(/_/g, " ")
		.trim()
		.toLowerCase();
	const expMult = 1 + (EXPERT_BONUS[clampedExp] || 0);
	const EXT_BASE_DAILY: Record<string, number> = { EXT: 70, RIG: 70, COL: 60 };
	const computePlanetAdjustedBldgs = (
		it: GuideItemEntry,
		bldgTicker: string,
		expertise: string,
	): number | null => {
		if (!planetAwareMix || !selectedPlanet || !EXT_BASE_DAILY[bldgTicker])
			return null;
		const qty = Number(it.qtyPerDay) || 0;
		const factor =
			planetFactorMap.get(
				String(it.ticker || "")
					.trim()
					.toUpperCase(),
			) || 0;
		if (qty <= 0 || factor <= 0) return null;
		const cogcMult =
			planetCogcNorm && planetCogcNorm === expertise.toLowerCase().trim()
				? 1.25
				: 1.0;
		const dailyPerBldg =
			EXT_BASE_DAILY[bldgTicker] * factor * cogcMult * expMult;
		return Math.max(1, Math.ceil(qty / Math.max(0.1, dailyPerBldg)));
	};
	const primaryBldg = String(primaryGroup.building || "")
		.trim()
		.toUpperCase();
	const primaryIsExt = isExtractionGroup(primaryGroup);

	// 1. Pack remaining primary group items up to 3 permits (1,000 area max per base)
	const selectedEntries: Array<{
		ticker: string;
		buildingTicker: string;
		expertise: string;
		amount: number;
		recipeId: string | null;
		inputs: string[];
	}> = [];
	let cappedForBase = false;
	let skippedOverflowCount = 0;
	let alreadyPlannedSkipped = 0;

	const sortedPrimaryItems = [...(primaryGroup.items || [])].sort(
		(a, b) => b.bldgs - a.bldgs,
	);
	for (const it of sortedPrimaryItems) {
		const tkr = String(it.ticker || "")
			.trim()
			.toUpperCase();
		if (!tkr) continue;
		// For extraction bases on a chosen planet, skip resources not present on this planet when multiple items exist
		if (
			primaryIsExt &&
			selectedPlanet &&
			sortedPrimaryItems.length > 1 &&
			planetResTickers.size > 0 &&
			!planetResTickers.has(tkr)
		) {
			continue;
		}
		const realPlanetAmt = computePlanetAdjustedBldgs(
			it,
			primaryBldg,
			primaryGroup.expertise,
		);
		const effectiveNeed = realPlanetAmt ?? it.bldgs;
		const { remaining: targetAmt, skipped } = getRemainingBldgs(
			primaryBldg,
			tkr,
			effectiveNeed,
		);
		alreadyPlannedSkipped += skipped;
		if (targetAmt <= 0) continue;

		const recipeId = resolveRecipeIdForGuideItem(
			it,
			primaryBldg,
			recipes,
			recipeById,
		);
		const inputs = resolveDirectInputs(it, recipeId, recipeById, primaryIsExt);
		const candidateCounts = selectedEntries.map((e) => ({
			buildingTicker: e.buildingTicker,
			amount: e.amount,
		}));

		const fullFp = computeFootprint(
			[...candidateCounts, { buildingTicker: primaryBldg, amount: targetAmt }],
			bldgByTicker,
		);
		if (fullFp.totalArea <= 1000) {
			selectedEntries.push({
				ticker: tkr,
				buildingTicker: primaryBldg,
				expertise: primaryGroup.expertise,
				amount: targetAmt,
				recipeId,
				inputs,
			});
		} else {
			// Binary search max integer count that fits cleanly inside 1,000 area (3 permits)
			let lo = 0;
			let hi = targetAmt - 1;
			while (lo < hi) {
				const mid = Math.ceil((lo + hi) / 2);
				const fp = computeFootprint(
					[...candidateCounts, { buildingTicker: primaryBldg, amount: mid }],
					bldgByTicker,
				);
				if (fp.totalArea <= 1000) lo = mid;
				else hi = mid - 1;
			}
			// Always keep at least 1 building if nothing else fits yet
			const fitAmt = lo > 0 ? lo : selectedEntries.length === 0 ? 1 : 0;
			if (fitAmt > 0) {
				selectedEntries.push({
					ticker: tkr,
					buildingTicker: primaryBldg,
					expertise: primaryGroup.expertise,
					amount: fitAmt,
					recipeId,
					inputs,
				});
			}
			if (fitAmt < targetAmt) {
				cappedForBase = true;
				skippedOverflowCount += targetAmt - fitAmt;
			}
		}
	}

	const primaryEntryCount = selectedEntries.length;
	const primaryFp = computeFootprint(
		selectedEntries.map((e) => ({
			buildingTicker: e.buildingTicker,
			amount: e.amount,
		})),
		bldgByTicker,
	);
	const tierCap =
		primaryFp.permitLevel === 1
			? 500
			: primaryFp.permitLevel === 2
				? 750
				: 1000;
	const spareInPrimaryTier = Math.max(0, tierCap - primaryFp.totalArea);
	const MIN_WORTHWHILE_SPARE_AREA = 35;

	// 2. Smart mix-in suggestions: ONLY after the main material quota is 100% filled!
	//    Either fit in worthwhile remaining space OR upgrade +1 permit (1p->2p / 2p->3p) if a synergistic
	//    candidate's FULL remaining quota beats building a separate base (saves CM + STO + hab rounding).
	const mixedSuggestions: PreloadedMixSuggestion[] = [];
	const blockedMixSuggestions: BlockedMixSuggestion[] = [];
	const canMixSameTier = spareInPrimaryTier >= MIN_WORTHWHILE_SPARE_AREA;
	const canUpgradeTier = allowPermitUpgradeForMix && primaryFp.permitLevel < 3;
	if (
		includeMixSuggestions &&
		selectedEntries.length > 0 &&
		!cappedForBase &&
		(canMixSameTier || canUpgradeTier) &&
		candidateMixGroups.length > 0
	) {
		const alreadyTickers = new Set(selectedEntries.map((e) => e.ticker));
		const primaryInputs = new Set(selectedEntries.flatMap((e) => e.inputs));
		const primaryOutputs = new Set(selectedEntries.map((e) => e.ticker));

		interface MixCandidate {
			group: MergedGuideGroup;
			item: GuideItemEntry;
			ticker: string;
			amount: number;
			recipeId: string | null;
			inputs: string[];
			score: number;
			isSynergistic: boolean;
			reason: string;
		}
		const candidates: MixCandidate[] = [];

		const maxMixAmt = planetAwareMix ? 8 : 4;
		const maxMixCount = planetAwareMix ? 6 : 4;

		for (const g of candidateMixGroups) {
			const gBldg = String(g.building || "")
				.trim()
				.toUpperCase();
			if (!gBldg) continue;
			const gIsExt = isExtractionGroup(g);
			const matchesPlanetCogc =
				Boolean(planetAwareMix && planetCogcNorm) &&
				g.expertise.toLowerCase().trim() === planetCogcNorm;
			for (const it of g.items || []) {
				const tkr = String(it.ticker || "")
					.trim()
					.toUpperCase();
				if (!tkr || alreadyTickers.has(tkr)) continue;
				// Avoid suggesting extraction items the chosen planet doesn't have
				if (gIsExt && selectedPlanet && !planetResTickers.has(tkr)) continue;
				// Respect already-planned counts & use real planet-adjusted yield for extraction mix-ins!
				const realMixAmt = computePlanetAdjustedBldgs(it, gBldg, g.expertise);
				const { remaining: amt } = getRemainingBldgs(
					gBldg,
					tkr,
					realMixAmt ?? it.bldgs,
				);
				if (amt <= 0 || amt > maxMixAmt) continue;

				const recipeId = resolveRecipeIdForGuideItem(
					it,
					gBldg,
					recipes,
					recipeById,
				);
				const itInputs = resolveDirectInputs(it, recipeId, recipeById, gIsExt);
				const feedsPrimary = primaryInputs.has(tkr);
				const consumesPrimary = itInputs.some((inp) => primaryOutputs.has(inp));
				const sameExp =
					g.expertise.toLowerCase() === primaryGroup.expertise.toLowerCase();
				const onPlanetFactor = gIsExt ? planetFactorMap.get(tkr) || 0 : 0;
				const isSynergistic =
					feedsPrimary ||
					consumesPrimary ||
					sameExp ||
					matchesPlanetCogc ||
					onPlanetFactor > 0;

				// Only mix synergistic items (or small fillers in same tier — never upgrade permit for unrelated filler)
				if (!isSynergistic && (!canMixSameTier || (!planetAwareMix && amt > 2)))
					continue;

				let score = 0;
				const reasons: string[] = [];
				if (feedsPrimary) {
					score += 40;
					reasons.push("feeds primary");
				}
				if (consumesPrimary) {
					score += 35;
					reasons.push("uses primary output");
				}
				if (matchesPlanetCogc) {
					score += 30;
					reasons.push("planet CoGC");
				} else if (sameExp) {
					score += 25;
					reasons.push("same expertise");
				}
				if (onPlanetFactor > 0) {
					score += Math.round(onPlanetFactor * 30);
					reasons.push(`on planet ${Math.round(onPlanetFactor * 100)}%`);
				}
				if (amt <= 2) {
					score += 10;
					if (reasons.length === 0) reasons.push("small filler");
				} else if (planetAwareMix && reasons.length === 0) {
					reasons.push("fills spare area");
				}
				candidates.push({
					group: g,
					item: it,
					ticker: tkr,
					amount: amt,
					recipeId,
					inputs: itInputs,
					score,
					isSynergistic,
					reason: reasons.join(" · "),
				});
			}
		}

		candidates.sort((a, b) => b.score - a.score || a.amount - b.amount);
		let currentArea = primaryFp.totalArea;
		let activePermitCap = tierCap;
		let activePermitLevel = primaryFp.permitLevel;
		const onBaseTickers = new Set(selectedEntries.map((e) => e.ticker));

		for (const c of candidates) {
			if (mixedSuggestions.length >= maxMixCount) break;
			const gBldg = c.group.building.toUpperCase();
			const trialCounts = [
				...selectedEntries.map((e) => ({
					buildingTicker: e.buildingTicker,
					amount: e.amount,
				})),
				{ buildingTicker: gBldg, amount: c.amount },
			];
			const trialFp = computeFootprint(trialCounts, bldgByTicker);
			const fitsSameTier = trialFp.totalArea <= activePermitCap;
			let upgradedNow = false;

			if (!fitsSameTier) {
				// Evaluate +1 permit upgrade ONLY when candidate is synergistic and beats a separate 1p base!
				if (
					!allowPermitUpgradeForMix ||
					!c.isSynergistic ||
					activePermitLevel >= 3
				)
					continue;
				const nextPermit = (activePermitLevel + 1) as 2 | 3;
				const nextCap = nextPermit === 2 ? 750 : 1000;
				if (trialFp.totalArea > nextCap) continue;
				const soloFp = computeFootprint(
					[{ buildingTicker: gBldg, amount: c.amount }],
					bldgByTicker,
				);
				const savesArea = trialFp.totalArea < currentArea + soloFp.totalArea;
				if (soloFp.permitLevel > 1 || !savesArea) continue;
				upgradedNow = true;
				activePermitCap = nextCap;
				activePermitLevel = nextPermit;
			}

			const inpCheck = classifyInputs(
				c.inputs,
				onBaseTickers,
				plannedTickerSet,
				buyCxSet,
			);
			if (requireReadyMixInputs && inpCheck.missing.length > 0) {
				if (blockedMixSuggestions.length < 5) {
					blockedMixSuggestions.push({
						ticker: c.ticker,
						building: gBldg,
						amount: c.amount,
						missingInputs: inpCheck.missing,
					});
				}
				continue;
			}

			const addedArea = Math.max(0, trialFp.totalArea - currentArea);
			selectedEntries.push({
				ticker: c.ticker,
				buildingTicker: gBldg,
				expertise: c.group.expertise,
				amount: c.amount,
				recipeId: c.recipeId,
				inputs: c.inputs,
			});
			alreadyTickers.add(c.ticker);
			onBaseTickers.add(c.ticker);
			currentArea = trialFp.totalArea;

			const inputTag =
				c.inputs.length === 0
					? "no inputs"
					: inpCheck.missing.length > 0
						? `missing: ${inpCheck.missing.join(", ")}`
						: inpCheck.cx.length > 0
							? `inputs ready (CX: ${inpCheck.cx.join(", ")})`
							: "all inputs ready";
			const permitTag = upgradedNow
				? `upgraded ${primaryFp.permitLevel}p→${activePermitLevel}p (saves 1 base)`
				: `stays in ${activePermitLevel}p`;
			mixedSuggestions.push({
				ticker: c.ticker,
				building: gBldg,
				expertise: c.group.expertise,
				amount: c.amount,
				addedArea,
				reason: `${c.reason} · ${inputTag} · ${permitTag}`,
				readyInputs: [...inpCheck.onBase, ...inpCheck.planned],
				cxInputs: inpCheck.cx,
				missingInputs: inpCheck.missing,
			});
		}
	}

	const finalOnBase = new Set(selectedEntries.map((e) => e.ticker));
	const primaryOnlyInputs = Array.from(
		new Set(
			selectedEntries
				.filter((e) => e.buildingTicker === primaryBldg)
				.flatMap((e) => e.inputs),
		),
	);
	const primaryInputCheck = classifyInputs(
		primaryOnlyInputs,
		finalOnBase,
		plannedTickerSet,
		buyCxSet,
	);

	// Compute real ship-loop storage sizing (round-trip capped at 7 days, default 5d = 2.5d each way)
	const bufferDays = Math.min(7, Math.max(1, Number(storageLoopDays) || 5));
	const capForPermit = (p: 1 | 2 | 3) => (p === 1 ? 500 : p === 2 ? 750 : 1000);
	const formatSto = (s?: { ticker: string | null; amount: number }) =>
		s && s.ticker && s.amount > 0 ? `${s.amount}× ${s.ticker}` : "CM only";

	const computeStorageReportFor = (
		entries: typeof selectedEntries,
		forcedStorage?: { ticker: string | null; amount: number },
	): {
		override: { ticker: string | null; amount: number };
		report: StorageSizingReport;
	} | null => {
		if (!getMatProps) return null;
		const matIO = new Map<string, number>();
		const addIO = (tkr: string, delta: number) => {
			const u = String(tkr || "")
				.trim()
				.toUpperCase();
			if (!u || !Number.isFinite(delta) || delta === 0) return;
			matIO.set(u, (matIO.get(u) || 0) + delta);
		};
		for (const e of entries) {
			const bldg = e.buildingTicker.toUpperCase();
			const amt = Math.max(0, Number(e.amount) || 0);
			if (amt <= 0) continue;
			const isExtBldg = Boolean(EXT_BASE_DAILY[bldg]);
			const bCogc =
				planetCogcNorm && e.expertise.toLowerCase().trim() === planetCogcNorm
					? 1.25
					: 1.0;
			if (isExtBldg) {
				const factor = planetFactorMap.get(e.ticker) || 0.35;
				addIO(e.ticker, EXT_BASE_DAILY[bldg] * factor * bCogc * expMult * amt);
				continue;
			}
			const rec = e.recipeId ? recipeById.get(e.recipeId) : null;
			if (!rec) continue;
			const cyclesPerDay =
				(86400 / Math.max(1, Number(rec.duration) || 3600)) *
				bCogc *
				expMult *
				amt;
			for (const o of rec.outputs || [])
				addIO(o.ticker, (Number(o.amount) || 0) * cyclesPerDay);
			for (const inp of rec.inputs || [])
				addIO(inp.ticker, -(Number(inp.amount) || 0) * cyclesPerDay);
		}
		let exportWeightPerDay = 0;
		let exportVolumePerDay = 0;
		let importWeightPerDay = 0;
		let importVolumePerDay = 0;
		for (const [tkr, net] of matIO.entries()) {
			const props = getMatProps(tkr);
			const w = Math.max(0, Number(props?.weight) || 0);
			const v = Math.max(0, Number(props?.volume) || 0);
			if (net > 0) {
				exportWeightPerDay += net * w;
				exportVolumePerDay += net * v;
			} else if (net < 0) {
				importWeightPerDay += Math.abs(net) * w;
				importVolumePerDay += Math.abs(net) * v;
			}
		}
		const neededWeight = (exportWeightPerDay + importWeightPerDay) * bufferDays;
		const neededVolume = (exportVolumePerDay + importVolumePerDay) * bufferDays;
		const extraW = Math.max(0, neededWeight - CM_BASE_STORAGE.weight);
		const extraV = Math.max(0, neededVolume - CM_BASE_STORAGE.volume);
		const override = forcedStorage ?? chooseStorageBuilding(extraW, extraV);
		const cap = override.ticker
			? STORAGE_BUILDING_CAPACITIES[override.ticker] || {
					weight: 5000,
					volume: 5000,
				}
			: { weight: 0, volume: 0 };
		const totalWeightCap =
			CM_BASE_STORAGE.weight + cap.weight * override.amount;
		const totalVolumeCap =
			CM_BASE_STORAGE.volume + cap.volume * override.amount;
		const wDays =
			exportWeightPerDay > 0 ? totalWeightCap / exportWeightPerDay : Infinity;
		const vDays =
			exportVolumePerDay > 0 ? totalVolumeCap / exportVolumePerDay : Infinity;
		const minDays = Math.min(wDays, vDays);
		return {
			override,
			report: {
				bufferDays,
				exportWeightPerDay,
				exportVolumePerDay,
				importWeightPerDay,
				importVolumePerDay,
				neededWeight,
				neededVolume,
				totalWeightCap,
				totalVolumeCap,
				daysOfExportCover: Number.isFinite(minDays)
					? Math.round(minDays * 10) / 10
					: null,
				buildingTicker: override.ticker,
				amount: override.amount,
			},
		};
	};

	const initialSto = computeStorageReportFor(selectedEntries);
	let storageReport: StorageSizingReport | undefined = initialSto?.report;
	let storageOverride: { ticker: string | null; amount: number } | undefined =
		initialSto?.override;

	let finalFp = computeFootprint(
		selectedEntries.map((e) => ({
			buildingTicker: e.buildingTicker,
			amount: e.amount,
		})),
		bldgByTicker,
		storageOverride,
	);

	// 2b. Permit Fit Optimizer (target >= 90% utilization, max 10% leeway):
	// First try fitting down into fewer permits (storage trim -> trailing optional mix-in trim).
	// If still < 90%, optionally top up the remaining space with primary surplus for CX / Contract.
	const optNotes: string[] = [];
	let surplusFill: {
		ticker: string;
		building: string;
		addedAmount: number;
		addedArea: number;
	} | null = null;
	const TARGET_UTIL = 0.9;
	const STORAGE_DOWNGRADE_CANDIDATES: Array<{
		ticker: string | null;
		amount: number;
	}> = [
		{ ticker: "STE", amount: 1 },
		{ ticker: "STO", amount: 2 },
		{ ticker: "STW", amount: 1 },
		{ ticker: "STV", amount: 1 },
		{ ticker: "STO", amount: 1 },
		{ ticker: "STA", amount: 1 },
		{ ticker: null, amount: 0 },
	];

	const pickBestFittingStorage = (
		entries: typeof selectedEntries,
		maxCap: number,
	): {
		override: { ticker: string | null; amount: number };
		report?: StorageSizingReport;
		fp: ReturnType<typeof computeFootprint>;
	} | null => {
		const counts = entries.map((e) => ({
			buildingTicker: e.buildingTicker,
			amount: e.amount,
		}));
		let best: {
			override: { ticker: string | null; amount: number };
			report?: StorageSizingReport;
			fp: ReturnType<typeof computeFootprint>;
			rankDays: number;
			rankCap: number;
		} | null = null;
		for (const cand of STORAGE_DOWNGRADE_CANDIDATES) {
			const fp = computeFootprint(counts, bldgByTicker, cand);
			if (fp.totalArea > maxCap) continue;
			const stoInfo = computeStorageReportFor(entries, cand);
			if (stoInfo) {
				const days = stoInfo.report.daysOfExportCover;
				if (days != null && days < 1.0) continue; // preserve >= 1d export reserve
				const rankDays = days ?? 999;
				const rankCap =
					stoInfo.report.totalWeightCap + stoInfo.report.totalVolumeCap;
				if (
					!best ||
					rankDays > best.rankDays ||
					(rankDays === best.rankDays && rankCap > best.rankCap)
				) {
					best = {
						override: cand,
						report: stoInfo.report,
						fp,
						rankDays,
						rankCap,
					};
				}
			} else {
				const cap = cand.ticker
					? STORAGE_BUILDING_CAPACITIES[cand.ticker] || { weight: 0, volume: 0 }
					: { weight: 0, volume: 0 };
				const rankCap = (cap.weight + cap.volume) * cand.amount;
				if (!best || rankCap > best.rankCap) {
					best = { override: cand, fp, rankDays: 0, rankCap };
				}
			}
		}
		return best
			? { override: best.override, report: best.report, fp: best.fp }
			: null;
	};

	const initCap = capForPermit(finalFp.permitLevel);
	if (
		selectedEntries.length > 0 &&
		finalFp.permitLevel > 1 &&
		finalFp.totalArea / initCap < TARGET_UTIL
	) {
		const prevPermit = (finalFp.permitLevel - 1) as 1 | 2;
		const prevCap = capForPermit(prevPermit);
		const oldArea = finalFp.totalArea;
		const oldPermit = finalFp.permitLevel;
		const oldStoLabel = formatSto(storageOverride);

		// Step 1a: Trim storage only (keeps every primary + mixed building!)
		const fitStoOnly = pickBestFittingStorage(selectedEntries, prevCap);
		if (fitStoOnly) {
			storageOverride = fitStoOnly.override;
			if (fitStoOnly.report) storageReport = fitStoOnly.report;
			finalFp = fitStoOnly.fp;
			const pct = Math.round((finalFp.totalArea / prevCap) * 100);
			optNotes.push(
				`Trimmed storage ${oldStoLabel} → ${formatSto(storageOverride)} to fit ${prevPermit}p (${finalFp.totalArea}/${prevCap} = ${pct}%, saved 1 permit vs ${oldArea}/${initCap} in ${oldPermit}p)`,
			);
		} else if (selectedEntries.length > primaryEntryCount) {
			// Step 1b: Drop trailing optional mix-in(s) (never primary quota) if that saves a permit with higher utilization
			const trialEntries = [...selectedEntries];
			const removedTickers: string[] = [];
			while (trialEntries.length > primaryEntryCount) {
				const popped = trialEntries.pop()!;
				removedTickers.push(popped.ticker);
				const fit = pickBestFittingStorage(trialEntries, prevCap);
				if (fit) {
					const newUtil = fit.fp.totalArea / prevCap;
					const oldUtil = oldArea / initCap;
					if (newUtil >= 0.85 || newUtil > oldUtil) {
						selectedEntries.length = 0;
						selectedEntries.push(...trialEntries);
						const droppedSet = new Set(removedTickers);
						for (let i = mixedSuggestions.length - 1; i >= 0; i--) {
							if (droppedSet.has(mixedSuggestions[i].ticker))
								mixedSuggestions.splice(i, 1);
						}
						storageOverride = fit.override;
						if (fit.report) storageReport = fit.report;
						finalFp = fit.fp;
						const pct = Math.round(newUtil * 100);
						optNotes.push(
							`Dropped optional mix (${removedTickers.join(", ")}) to fit ${prevPermit}p (${finalFp.totalArea}/${prevCap} = ${pct}%, saved 1 permit)`,
						);
					}
					break;
				}
			}
		}
	}

	// Step 2: Top up >10% free area inside the current permit tier with primary surplus (for CX / Contract sell)
	const activeCap = capForPermit(finalFp.permitLevel);
	if (
		fillSurplusToPermit &&
		selectedEntries.length > 0 &&
		finalFp.totalArea / activeCap < TARGET_UTIL
	) {
		const primaryEntry = selectedEntries[0];
		const beforeArea = finalFp.totalArea;
		let addedAmount = 0;
		for (let step = 0; step < 40; step++) {
			const trialEntries = selectedEntries.map((e, idx) =>
				idx === 0 ? { ...e, amount: e.amount + 1 } : e,
			);
			const trialSto = computeStorageReportFor(trialEntries);
			let nextSto = trialSto?.override ?? storageOverride;
			let nextReport = trialSto?.report ?? storageReport;
			let trialFp = computeFootprint(
				trialEntries.map((e) => ({
					buildingTicker: e.buildingTicker,
					amount: e.amount,
				})),
				bldgByTicker,
				nextSto,
			);
			if (trialFp.totalArea > activeCap && storageOverride) {
				// Re-try with current storage if it still keeps >= 1d export cover
				const keepSto = computeStorageReportFor(trialEntries, storageOverride);
				const keepFp = computeFootprint(
					trialEntries.map((e) => ({
						buildingTicker: e.buildingTicker,
						amount: e.amount,
					})),
					bldgByTicker,
					storageOverride,
				);
				if (
					keepFp.totalArea <= activeCap &&
					(!keepSto ||
						keepSto.report.daysOfExportCover == null ||
						keepSto.report.daysOfExportCover >= 1.0)
				) {
					nextSto = storageOverride;
					nextReport = keepSto?.report ?? storageReport;
					trialFp = keepFp;
				}
			}
			if (trialFp.totalArea > activeCap) break;
			selectedEntries[0] = {
				...primaryEntry,
				amount: primaryEntry.amount + addedAmount + 1,
			};
			storageOverride = nextSto;
			storageReport = nextReport;
			finalFp = trialFp;
			addedAmount++;
			if (finalFp.totalArea / activeCap >= 0.96) break;
		}
		if (addedAmount > 0) {
			const addedArea = Math.max(0, finalFp.totalArea - beforeArea);
			surplusFill = {
				ticker: primaryEntry.ticker,
				building: primaryEntry.buildingTicker,
				addedAmount,
				addedArea,
			};
			const pct = Math.round((finalFp.totalArea / activeCap) * 100);
			optNotes.push(
				`Filled +${addedAmount}× ${primaryEntry.buildingTicker} (${primaryEntry.ticker}) surplus for CX/Contract → ${finalFp.totalArea}/${activeCap} (${pct}%)`,
			);
		}
	}
	const permitOptimizationNote =
		optNotes.length > 0 ? optNotes.join(" · ") : undefined;

	// 3. Build exact per-(building, item) platform entries with activeRecipes: string[]
	const platforms: PreloadedPlanEntry[] = selectedEntries.map((e, idx) => ({
		id: `pre-${e.buildingTicker}-${e.ticker}-${idx}`,
		buildingTicker: e.buildingTicker,
		amount: e.amount,
		activeRecipes: e.recipeId ? [e.recipeId] : [],
	}));

	// 4. Enable 100% workforce needs (essentials + luxuries) for every demanded tier
	const activeNeeds: Record<string, Record<string, boolean>> = {};
	for (const tier of WORKER_TIERS) {
		if (finalFp.workerDemand[tier] <= 0) continue;
		const def = WORKER_NEEDS[tier];
		if (!def) continue;
		const tierNeeds: Record<string, boolean> = {};
		for (const mat of def.essentials) tierNeeds[mat] = true;
		for (const mat of def.luxuries) tierNeeds[mat] = true;
		activeNeeds[tier] = tierNeeds;
	}

	// 5. Assign expertise levels for primary + any mixed categories
	const experts: Record<string, number> = {};
	if (selectedEntries.length > 0 && primaryGroup.expertise) {
		experts[primaryGroup.expertise] = clampedExp;
	}
	for (const e of selectedEntries) {
		if (e.expertise && experts[e.expertise] == null) {
			experts[e.expertise] = clampedExp;
		}
	}

	return {
		platforms,
		infrastructure: finalFp.infrastructure,
		experts,
		activeNeeds,
		permitLevel: finalFp.permitLevel,
		totalArea: finalFp.totalArea,
		workerDemand: finalFp.workerDemand,
		mixedSuggestions,
		blockedMixSuggestions,
		primaryInputCheck,
		alreadyPlannedSkipped,
		cappedForBase,
		skippedOverflowCount,
		storageReport,
		permitOptimizationNote,
		surplusFill,
		platformSummary: selectedEntries.map((e) => ({
			ticker: e.ticker,
			building: e.buildingTicker,
			amount: e.amount,
			recipeId: e.recipeId,
		})),
	};
}

/**
 * Quota-first whole-sector base allocator (always deterministic — safe to recompute live on every plan edit).
 * 1. Subtracts live already-planned counts per `(building, ticker)` in the sector.
 * 2. Places EVERY remaining item's main quota FIRST (full 3p chunks for large items; 1p/2p/3p remainder bases).
 * 3. Only AFTER main quotas are filled, consolidates small unmixed items onto bases with spare space
 *    OR performs a +1 permit upgrade (1p→2p or 2p→3p) when a synergistic consolidation eliminates a separate base.
 * 4. Computes exact input readiness (`on-base` / `planned` / `CX` / `missing`) and full preload payloads.
 */
export function planSectorBases(opts: {
	groups: MergedGuideGroup[];
	buyCxTickers?: string[];
	plannedByBuildingTicker?: Record<string, number>;
	plannedOutputTickers?: string[];
	buildings: ChainBuildingDef[];
	recipes: ChainRecipeDef[];
	expertLevel?: number;
	/** Warn when a base's permit area utilization falls below this % (default 65%). */
	minPermitUtilPct?: number;
	/** What to do with low-utilization bases: warn only, or move to CX when market supports it. */
	lowUtilAction?: "warn" | "auto_cx";
	/** Smart Min-Permit Mode: aggressively consolidate bases + safe CX swaps to minimize permits. */
	smartMinPermit?: boolean;
	/** Permit stacking strategy: prefer 1p (500/p), balanced (fewer permits wins), or consolidate up to 3p (fewer planets). */
	permitStrategy?: PermitStrategy;
	/** Optional live CX liquidity telemetry keyed by ticker (uppercase). */
	cxLiquidityByTicker?: Record<string, CxLiquidityEntry>;
	/** Optional planets + jump distances so low-util extraction bases can merge onto real multi-resource planets within range! */
	planets?: PlanetCandidateLike[];
	distancesBySystem?: Map<string, { jumps: number; parsecs?: number }>;
	maxJumps?: number;
}): SectorBasePlanResult {
	const {
		groups,
		buyCxTickers = [],
		plannedByBuildingTicker = {},
		plannedOutputTickers = [],
		buildings,
		recipes,
		expertLevel = 5,
		minPermitUtilPct = 65,
		lowUtilAction = "warn",
		smartMinPermit = false,
		permitStrategy = "balanced",
		cxLiquidityByTicker = {},
		planets = [],
		distancesBySystem,
		maxJumps = 0,
	} = opts;

	const clampedMinUtil = Math.max(
		20,
		Math.min(95, Number(minPermitUtilPct) || 65),
	);
	const effectiveAutoCx = smartMinPermit || lowUtilAction === "auto_cx";

	const clampedExp = Math.max(0, Math.min(5, Math.round(expertLevel)));
	const bldgByTicker = new Map<string, ChainBuildingDef>();
	for (const b of buildings) {
		const bt = String(b?.ticker || "")
			.trim()
			.toUpperCase();
		if (bt) bldgByTicker.set(bt, b);
	}
	const recipeById = new Map<string, ChainRecipeDef>();
	for (const r of recipes) {
		if (r?.id) recipeById.set(r.id, r);
	}
	const buyCxSet = new Set(
		buyCxTickers
			.map((t) =>
				String(t || "")
					.trim()
					.toUpperCase(),
			)
			.filter(Boolean),
	);
	const basePlannedTickers = new Set(
		plannedOutputTickers
			.map((t) =>
				String(t || "")
					.trim()
					.toUpperCase(),
			)
			.filter(Boolean),
	);

	const layers = buildReverseDepthLayers(groups);
	const depthByTicker = new Map<string, number>();
	for (const l of layers) {
		for (const it of l.items)
			depthByTicker.set(it.ticker.toUpperCase(), l.depth);
	}

	interface MutableBase {
		id: string;
		primaryBuilding: string;
		primaryExpertise: string;
		color: string;
		layerDepth: number;
		isExtraction: boolean;
		baseCount: number;
		isFullChunk: boolean;
		permitUpgraded: boolean;
		permitUpgradeReason?: string;
		entries: PlannedSectorBaseEntry[];
	}

	const working: MutableBase[] = [];
	let remainingItems = 0;
	let alreadyPlannedItems = 0;
	let baseSeq = 0;

	const maxFitForCap = (
		bldg: string,
		maxCap: number,
		maxAmt: number,
	): number => {
		if (maxAmt <= 0) return 0;
		const full = computeFootprint(
			[{ buildingTicker: bldg, amount: maxAmt }],
			bldgByTicker,
		);
		if (full.totalArea <= maxCap) return maxAmt;
		let lo = 0;
		let hi = maxAmt - 1;
		while (lo < hi) {
			const mid = Math.ceil((lo + hi) / 2);
			const fp = computeFootprint(
				[{ buildingTicker: bldg, amount: mid }],
				bldgByTicker,
			);
			if (fp.totalArea <= maxCap) lo = mid;
			else hi = mid - 1;
		}
		return lo;
	};

	// Step 1 & 2: Collect remaining quotas bottom-up & allocate every main material quota FIRST!
	const flatRemaining: Array<{
		group: MergedGuideGroup;
		item: GuideItemEntry;
		ticker: string;
		building: string;
		remaining: number;
		qtyPerDay: number;
		depth: number;
		isExt: boolean;
		recipeId: string | null;
		inputs: string[];
	}> = [];

	for (const g of groups) {
		const gBldg = String(g.building || "")
			.trim()
			.toUpperCase();
		const isExt = isExtractionGroup(g);
		for (const it of g.items || []) {
			const tkr = String(it.ticker || "")
				.trim()
				.toUpperCase();
			if (!tkr) continue;
			const need = Math.max(1, Math.ceil(Number(it.bldgs) || 1));
			const have = Math.floor(
				Number(plannedByBuildingTicker[`${gBldg}:${tkr}`]) || 0,
			);
			const rem = Math.max(0, need - have);
			if (rem <= 0) {
				alreadyPlannedItems++;
				continue;
			}
			remainingItems++;
			const ratio = need > 0 ? rem / need : 1;
			const qtyPerDay = Math.max(0, (Number(it.qtyPerDay) || 0) * ratio);
			const recipeId = resolveRecipeIdForGuideItem(
				it,
				gBldg,
				recipes,
				recipeById,
			);
			const inputs = resolveDirectInputs(it, recipeId, recipeById, isExt);
			flatRemaining.push({
				group: g,
				item: it,
				ticker: tkr,
				building: gBldg,
				remaining: rem,
				qtyPerDay,
				depth: depthByTicker.get(tkr) ?? (isExt ? 0 : 1),
				isExt,
				recipeId,
				inputs,
			});
		}
	}

	// Bottom-up (Layer 0 first), biggest quotas first inside each layer
	flatRemaining.sort((a, b) => a.depth - b.depth || b.remaining - a.remaining);

	for (const item of flatRemaining) {
		const maxPer1p = Math.max(
			1,
			maxFitForCap(item.building, 500, item.remaining),
		);
		const maxPer3p = Math.max(
			1,
			maxFitForCap(item.building, 1000, item.remaining),
		);
		const remPermit = (remAmt: number) =>
			remAmt <= 0
				? 0
				: computeFootprint(
						[{ buildingTicker: item.building, amount: remAmt }],
						bldgByTicker,
					).permitLevel;

		const permitsWith1p = Math.ceil(item.remaining / maxPer1p);
		const full3pCount =
			item.remaining > maxPer3p ? Math.floor(item.remaining / maxPer3p) : 0;
		const rem3p = item.remaining - full3pCount * maxPer3p;
		const permitsWith3p = full3pCount * 3 + remPermit(rem3p);

		// Extra permits (+2/+3) only give 250 area (50% of a new 1p base).
		// Extraction stays stacked up to 3p on rich deposits; non-extraction compares 1p vs 3p!
		const use1pChunks =
			!item.isExt &&
			!smartMinPermit &&
			item.remaining > maxPer1p &&
			(permitStrategy === "prefer_1p" ||
				(permitStrategy === "balanced" && permitsWith1p < permitsWith3p));

		const chunkMax = use1pChunks ? maxPer1p : maxPer3p;
		const fullChunks =
			item.remaining > chunkMax ? Math.floor(item.remaining / chunkMax) : 0;
		const remainder = item.remaining - fullChunks * chunkMax;

		if (fullChunks > 0) {
			working.push({
				id: `sb-${++baseSeq}`,
				primaryBuilding: item.building,
				primaryExpertise: item.group.expertise,
				color: item.group.color,
				layerDepth: item.depth,
				isExtraction: item.isExt,
				baseCount: fullChunks,
				isFullChunk: true,
				permitUpgraded: false,
				entries: [
					{
						ticker: item.ticker,
						building: item.building,
						expertise: item.group.expertise,
						amount: chunkMax,
						qtyPerDay:
							item.qtyPerDay * (chunkMax / Math.max(1, item.remaining)),
						recipeId: item.recipeId,
						inputs: item.inputs,
						isPrimary: true,
					},
				],
			});
		}

		if (remainder > 0) {
			working.push({
				id: `sb-${++baseSeq}`,
				primaryBuilding: item.building,
				primaryExpertise: item.group.expertise,
				color: item.group.color,
				layerDepth: item.depth,
				isExtraction: item.isExt,
				baseCount: 1,
				isFullChunk: false,
				permitUpgraded: false,
				entries: [
					{
						ticker: item.ticker,
						building: item.building,
						expertise: item.group.expertise,
						amount: remainder,
						qtyPerDay:
							item.qtyPerDay * (remainder / Math.max(1, item.remaining)),
						recipeId: item.recipeId,
						inputs: item.inputs,
						isPrimary: true,
					},
				],
			});
		}
	}

	// Step 3: Consolidate small single-item remainder bases onto compatible bases ONLY AFTER all quotas are placed!
	// Prefer same-tier spare fit first; then evaluate +1 permit upgrade (1p->2p or 2p->3p) if synergistic & beats separate base.
	const allSectorOutputs = new Set<string>([
		...basePlannedTickers,
		...flatRemaining.map((x) => x.ticker),
	]);
	const absorbedIds = new Set<string>();

	const baseFootprint = (b: MutableBase) =>
		computeFootprint(
			b.entries.map((e) => ({ buildingTicker: e.building, amount: e.amount })),
			bldgByTicker,
		);

	const findMultiResPlanet = (
		resTickers: string[],
	): PlanetCandidateLike | null => {
		if (resTickers.length === 0 || planets.length === 0) return null;
		const wanted = resTickers.map((t) => t.toUpperCase());
		let bestPlanet: PlanetCandidateLike | null = null;
		let bestScore = -Infinity;
		for (const p of planets) {
			let jumps: number | undefined;
			if (distancesBySystem && distancesBySystem.size > 0) {
				const d = p.systemid ? distancesBySystem.get(p.systemid) : undefined;
				if (maxJumps > 0 && (!d || d.jumps > maxJumps)) continue;
				jumps = d?.jumps;
			}
			const factorMap = new Map<string, number>();
			for (const r of p.resources || []) {
				const f = Number(r?.factor) || 0;
				if (f > 0) factorMap.set(String(r.ticker).toUpperCase(), f);
			}
			if (!wanted.every((w) => factorMap.has(w))) continue;
			let score = wanted.reduce((s, w) => s + (factorMap.get(w) || 0) * 100, 0);
			if (jumps != null) score -= jumps * 4;
			if (score > bestScore) {
				bestScore = score;
				bestPlanet = p;
			}
		}
		return bestPlanet;
	};

	const extractionTickersInBase = (b: MutableBase): string[] => {
		const out: string[] = [];
		for (const e of b.entries) {
			if (
				["EXT", "RIG", "COL", "EXTRACT"].includes(e.building.toUpperCase()) ||
				e.expertise.toLowerCase().includes("extract")
			) {
				out.push(e.ticker.toUpperCase());
			}
		}
		return Array.from(new Set(out));
	};

	// Helper to try merging ALL entries of `cand` into `host` with exact footprint, input & multi-resource checks
	const evaluateMerge = (
		host: MutableBase,
		cand: MutableBase,
		mode: "synergy_same_tier" | "fill_same_tier" | "permit_upgrade",
	): {
		trialFp: ReturnType<typeof computeFootprint>;
		score: number;
		mixReason: string;
		upgradeReason?: string;
	} | null => {
		if (
			host.id === cand.id ||
			absorbedIds.has(host.id) ||
			absorbedIds.has(cand.id)
		)
			return null;
		if (host.isFullChunk || cand.isFullChunk) return null;

		const hostFp = baseFootprint(host);
		const candFp = baseFootprint(cand);
		if (candFp.permitLevel > 1) return null;

		// Extraction check: if combined base needs extracted resources, verify a real planet within maxJumps has ALL of them!
		const combinedRes = Array.from(
			new Set([
				...extractionTickersInBase(host),
				...extractionTickersInBase(cand),
			]),
		);
		let multiResPlanet: PlanetCandidateLike | null = null;
		if (combinedRes.length > 0) {
			multiResPlanet = findMultiResPlanet(combinedRes);
			if (!multiResPlanet) return null;
		}

		const hostCap =
			hostFp.permitLevel === 1 ? 500 : hostFp.permitLevel === 2 ? 750 : 1000;
		const trialFp = computeFootprint(
			[...host.entries, ...cand.entries].map((e) => ({
				buildingTicker: e.building,
				amount: e.amount,
			})),
			bldgByTicker,
		);
		const fitsSameTier = trialFp.totalArea <= hostCap;

		const hostOutputs = new Set(host.entries.map((e) => e.ticker));
		const hostInputs = new Set(host.entries.flatMap((e) => e.inputs));
		const candOutputs = new Set(cand.entries.map((e) => e.ticker));
		const candInputs = Array.from(
			new Set(cand.entries.flatMap((e) => e.inputs)),
		);

		const feedsHost = Array.from(candOutputs).some((t) => hostInputs.has(t));
		const consumesHost = candInputs.some((i) => hostOutputs.has(i));
		const sameExp = cand.entries.every(
			(e) => e.expertise.toLowerCase() === host.primaryExpertise.toLowerCase(),
		);
		const isSynergistic = feedsHost || consumesHost || sameExp;

		// Verify candidate's direct inputs are covered (on-host, planned/in-sector, or CX buyList)
		const inpCheck = classifyInputs(
			candInputs,
			hostOutputs,
			allSectorOutputs,
			buyCxSet,
		);
		if (inpCheck.missing.length > 0) return null;

		const utilRatio = trialFp.totalArea / hostCap;
		const reasons: string[] = [];
		if (feedsHost) reasons.push("feeds base");
		if (consumesHost) reasons.push("uses base output");
		if (sameExp) reasons.push("same expertise");
		else reasons.push("mixed CoGC");
		if (multiResPlanet) reasons.push(`on ${multiResPlanet.naturalid}`);

		if (mode === "synergy_same_tier") {
			if (!fitsSameTier || !isSynergistic) return null;
			const score =
				(feedsHost ? 50 : 0) +
				(consumesHost ? 45 : 0) +
				(sameExp ? 35 : 0) +
				(multiResPlanet ? 20 : 0) +
				Math.round(utilRatio * 45);
			reasons.push(
				`fits ${hostFp.permitLevel}p (${Math.round(utilRatio * 100)}%)`,
			);
			return { trialFp, score, mixReason: reasons.join(" · ") };
		}

		if (mode === "fill_same_tier") {
			if (!fitsSameTier) return null;
			const addedArea = trialFp.totalArea - hostFp.totalArea;
			if (addedArea < 25) return null;
			// Prefer combinations that pack tightly toward 500/750/1000 area (eliminates half-empty 1p bases!)
			const score =
				Math.round(utilRatio * 100) +
				(isSynergistic ? 25 : 0) +
				(multiResPlanet ? 10 : 0);
			reasons.push(
				`fills ${hostFp.permitLevel}p (${Math.round(utilRatio * 100)}%)`,
			);
			return { trialFp, score, mixReason: reasons.join(" · ") };
		}

		// mode === "permit_upgrade"
		if (fitsSameTier) return null;
		if (!smartMinPermit && permitStrategy === "prefer_1p") return null;
		if ((!smartMinPermit && !isSynergistic) || hostFp.permitLevel >= 3)
			return null;
		const nextPermit = (hostFp.permitLevel + 1) as 2 | 3;
		const nextCap = nextPermit === 2 ? 750 : 1000;
		if (trialFp.totalArea > nextCap) return null;
		const savedArea = hostFp.totalArea + candFp.totalArea - trialFp.totalArea;
		if (savedArea <= 0) return null;

		const nextUtil = trialFp.totalArea / nextCap;
		const score =
			(feedsHost ? 50 : 0) +
			(consumesHost ? 45 : 0) +
			(sameExp ? 35 : 0) +
			Math.round(nextUtil * 40) +
			(smartMinPermit ? 20 : 0);
		const summaryLabel = cand.entries
			.map((e) => `${e.amount}× ${e.building} (${e.ticker})`)
			.join(", ");
		reasons.push(
			`+${hostFp.permitLevel}p→${nextPermit}p (${Math.round(nextUtil * 100)}%)`,
		);
		return {
			trialFp,
			score,
			mixReason: reasons.join(" · "),
			upgradeReason: `Upgraded ${hostFp.permitLevel}p→${nextPermit}p: merges ${summaryLabel}, eliminates 1 base (saves ${savedArea} area)`,
		};
	};

	const applyMerge = (
		host: MutableBase,
		cand: MutableBase,
		mixReason: string,
		upgradeReason?: string,
	) => {
		for (const e of cand.entries) {
			host.entries.push({
				...e,
				isPrimary: false,
				mixReason,
			});
		}
		if (upgradeReason) {
			host.permitUpgraded = true;
			host.permitUpgradeReason = host.permitUpgradeReason
				? `${host.permitUpgradeReason}; ${upgradeReason}`
				: upgradeReason;
		}
		absorbedIds.add(cand.id);
	};

	const runHostBfdPass = (
		mode: "synergy_same_tier" | "fill_same_tier" | "permit_upgrade",
	) => {
		// Sort hosts LARGEST area first so big anchors fill right up toward 500/750/1000 instead of scattering into tiny bins!
		const hostOrder = working
			.filter((b) => !b.isFullChunk && !absorbedIds.has(b.id))
			.sort((a, b) => baseFootprint(b).totalArea - baseFootprint(a).totalArea);

		for (const host of hostOrder) {
			if (absorbedIds.has(host.id)) continue;
			// Keep packing candidates into this host until no more fit tightly
			while (true) {
				let bestCand: MutableBase | null = null;
				let bestScore = -1;
				let bestMixReason = "";
				let bestUpgradeReason: string | undefined;

				for (const cand of working) {
					if (
						cand.id === host.id ||
						absorbedIds.has(cand.id) ||
						cand.isFullChunk
					)
						continue;
					const hostArea = baseFootprint(host).totalArea;
					const candArea = baseFootprint(cand).totalArea;
					// Always fold the smaller base into the larger host (prevents tiny hosts swallowing big ones)
					if (candArea > hostArea) continue;

					const res = evaluateMerge(host, cand, mode);
					if (res && res.score > bestScore) {
						bestScore = res.score;
						bestCand = cand;
						bestMixReason = res.mixReason;
						bestUpgradeReason = res.upgradeReason;
					}
				}

				if (!bestCand) break;
				applyMerge(host, bestCand, bestMixReason, bestUpgradeReason);
			}
		}
	};

	// Phase A: Pair synergistic / same-expertise bases FIRST inside same permit tier (closest to 100% fill wins!)
	runHostBfdPass("synergy_same_tier");
	// Phase B: Best-Fit-Decreasing fill pass — pack remaining low-utilization bases tightly into available 500/750/1000 space!
	runHostBfdPass("fill_same_tier");
	// Phase C: Only after all same-tier fits are exhausted, evaluate +1p permit upgrades that strictly eliminate a base!
	runHostBfdPass("permit_upgrade");

	const finalWorking = working.filter((b) => !absorbedIds.has(b.id));

	// Step 3b: Flag low-utilization bases and (if auto_cx or Smart Min-Permit ON) remove safe ones to CX!
	// Only remove a low-util base if CX market telemetry PROVES it can support the daily quantity ("supported").
	const autoCxItems: AutoCxMovedItem[] = [];
	const effectiveBuyCx = new Set<string>(buyCxSet);
	const survivingWorking: MutableBase[] = [];
	for (const b of finalWorking) {
		const fp = baseFootprint(b);
		const tierCap =
			fp.permitLevel === 1 ? 500 : fp.permitLevel === 2 ? 750 : 1000;
		const utilPct = Math.min(100, Math.round((fp.totalArea / tierCap) * 100));
		const isLowUtil = !b.isFullChunk && utilPct < clampedMinUtil;
		if (isLowUtil && effectiveAutoCx && b.entries.length === 1) {
			const e = b.entries[0];
			const cxCheck = evaluateCxMarketSupport(
				e.ticker,
				e.qtyPerDay,
				cxLiquidityByTicker,
			);
			if (cxCheck.status === "supported") {
				autoCxItems.push({
					ticker: e.ticker,
					building: e.building,
					amount: e.amount,
					oldArea: fp.totalArea,
					oldTierCap: tierCap,
					oldUtilPct: utilPct,
					cxCheck,
				});
				effectiveBuyCx.add(e.ticker);
				continue;
			}
		}
		survivingWorking.push(b);
	}

	// Step 4: Finalize metrics, exact input readiness, and ready-to-create payloads
	const bases: PlannedSectorBase[] = survivingWorking.map((b) => {
		const fp = baseFootprint(b);
		const tierCap =
			fp.permitLevel === 1 ? 500 : fp.permitLevel === 2 ? 750 : 1000;
		const utilizationPct = Math.min(
			100,
			Math.round((fp.totalArea / tierCap) * 100),
		);
		const lowUtilization = !b.isFullChunk && utilizationPct < clampedMinUtil;
		const lowUtilCxCheck =
			lowUtilization && b.entries.length === 1
				? evaluateCxMarketSupport(
						b.entries[0].ticker,
						b.entries[0].qtyPerDay,
						cxLiquidityByTicker,
					)
				: undefined;
		const onBaseSet = new Set(b.entries.map((e) => e.ticker));
		const allInputs = Array.from(new Set(b.entries.flatMap((e) => e.inputs)));
		const inputCheck = classifyInputs(
			allInputs,
			onBaseSet,
			basePlannedTickers,
			effectiveBuyCx,
		);

		const activeNeeds: Record<string, Record<string, boolean>> = {};
		for (const tier of WORKER_TIERS) {
			if (fp.workerDemand[tier] <= 0) continue;
			const def = WORKER_NEEDS[tier];
			if (!def) continue;
			const tierNeeds: Record<string, boolean> = {};
			for (const mat of def.essentials) tierNeeds[mat] = true;
			for (const mat of def.luxuries) tierNeeds[mat] = true;
			activeNeeds[tier] = tierNeeds;
		}
		const experts: Record<string, number> = {};
		for (const e of b.entries) {
			if (e.expertise) experts[e.expertise] = clampedExp;
		}
		const platforms: PreloadedPlanEntry[] = b.entries.map((e, idx) => ({
			id: `${b.id}-${e.building}-${e.ticker}-${idx}`,
			buildingTicker: e.building,
			amount: e.amount,
			activeRecipes: e.recipeId ? [e.recipeId] : [],
		}));

		const extResForBase = extractionTickersInBase(b);
		const group: MergedGuideGroup = {
			building: b.primaryBuilding,
			expertise: b.primaryExpertise,
			color: b.color,
			totalBldgs: b.entries.reduce((s, e) => s + e.amount, 0),
			maxDepth: b.layerDepth,
			requiredResources: extResForBase.length > 0 ? extResForBase : undefined,
			items: b.entries.map((e) => ({
				ticker: e.ticker,
				qtyPerDay: 0,
				bldgs: e.amount,
				depth: b.layerDepth,
				inputs: e.inputs,
				recipeId: e.recipeId || undefined,
			})),
		};

		const mixedEntries = b.entries.filter((e) => !e.isPrimary);
		const payload: PreloadedPlanPayload = {
			platforms,
			infrastructure: fp.infrastructure,
			experts,
			activeNeeds,
			permitLevel: fp.permitLevel,
			totalArea: fp.totalArea,
			workerDemand: fp.workerDemand,
			mixedSuggestions: mixedEntries.map((e) => ({
				ticker: e.ticker,
				building: e.building,
				expertise: e.expertise,
				amount: e.amount,
				addedArea: 0,
				reason: e.mixReason || "consolidated",
				readyInputs: [...inputCheck.onBase, ...inputCheck.planned],
				cxInputs: inputCheck.cx,
				missingInputs: inputCheck.missing,
			})),
			blockedMixSuggestions: [],
			primaryInputCheck: inputCheck,
			alreadyPlannedSkipped: 0,
			cappedForBase: false,
			skippedOverflowCount: 0,
			platformSummary: b.entries.map((e) => ({
				ticker: e.ticker,
				building: e.building,
				amount: e.amount,
				recipeId: e.recipeId,
			})),
		};

		return {
			id: b.id,
			primaryBuilding: b.primaryBuilding,
			primaryExpertise: b.primaryExpertise,
			color: b.color,
			layerDepth: b.layerDepth,
			isExtraction: b.isExtraction,
			baseCount: b.baseCount,
			permitLevel: fp.permitLevel,
			totalArea: fp.totalArea,
			tierCap,
			areaPerPermit: Math.round(tierCap / fp.permitLevel),
			spareInTier: Math.max(0, tierCap - fp.totalArea),
			utilizationPct,
			mainQuotaFilled: true,
			isMixed: mixedEntries.length > 0,
			permitUpgraded: b.permitUpgraded,
			permitUpgradeReason: b.permitUpgradeReason,
			permitTradeoffNote:
				fp.permitLevel > 1
					? b.isExtraction
						? `${fp.permitLevel}p on deposit (${Math.round(tierCap / fp.permitLevel)} area/p)${maxJumps > 0 ? ` — lower-yield 1p within ${maxJumps}j may beat stacking` : " — high-factor deposits are scarce"}`
						: `Alt: ${fp.permitLevel}× 1p bases = ${fp.permitLevel * 500} cap (+${fp.permitLevel * 500 - tierCap} area for same ${fp.permitLevel}p; more planets & shipping)`
					: undefined,
			lowUtilization,
			lowUtilCxCheck,
			entries: b.entries,
			inputCheck,
			group,
			payload,
		};
	});

	bases.sort(
		(a, b) =>
			a.layerDepth - b.layerDepth ||
			b.permitLevel - a.permitLevel ||
			b.totalArea - a.totalArea,
	);

	return {
		bases,
		autoCxItems,
		summary: {
			totalBases: bases.reduce((s, b) => s + b.baseCount, 0),
			totalPermits: bases.reduce((s, b) => s + b.permitLevel * b.baseCount, 0),
			totalArea: bases.reduce((s, b) => s + b.totalArea * b.baseCount, 0),
			mixedBases: bases.filter((b) => b.isMixed).length,
			permitUpgrades: bases.filter((b) => b.permitUpgraded).length,
			lowUtilBases: bases.filter((b) => b.lowUtilization).length,
			autoCxCount: autoCxItems.length,
			remainingItems,
			alreadyPlannedItems,
		},
	};
}

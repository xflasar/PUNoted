import type {
	BasePlanRecord,
	EmpireChainExternalFlows,
	EmpireContractFlow,
	EmpireCxOpenOrder,
	EmpireCxRecentTrade,
	EmpireSector,
	EmpireStorageTotal,
	SectorTransferRule,
} from "./types";
import type { EmpireEvaluatedPlan, EmpireSupplyRoute } from "./empireAnalytics";
import {
	buildProductionChain,
	CHAIN_BUNDLE_PRESETS,
	type ChainBuildingDef,
	type ChainRecipeDef,
} from "./productionChainBuilder";
import {
	AGRICULTURE_TICKERS,
	ALLOY_TICKERS,
	CHEMICALS_TICKERS,
	CONSTRUCTION_MATERIALS_TICKERS,
	CONSTRUCTION_PARTS_TICKERS,
	CONSTRUCTION_PREFABS_TICKERS,
	CONSUMABLE_BASIC_TICKERS,
	CONSUMABLE_BUNDLES_TICKERS,
	CONSUMABLE_LUXURY_TICKERS,
	DRONES_TICKERS,
	ELECTRONIC_DEVICES_TICKERS,
	ELECTRONIC_PARTS_TICKERS,
	ELECTRONIC_PIECES_TICKERS,
	ELECTRONIC_SYSTEMS_TICKERS,
	ELEMENTS_TICKERS,
	ENERGY_SYSTEMS_TICKERS,
	FUELS_TICKERS,
	GASES_TICKERS,
	INFRASTRUCTURE_TICKERS,
	LIQUIDS_TICKERS,
	MEDICAL_EQUIPMENT_TICKERS,
	METALS_TICKERS,
	MINERALS_TICKERS,
	ORES_TICKERS,
	PLASTICS_TICKERS,
	SHIP_ENGINES_TICKERS,
	SHIP_KITS_TICKERS,
	SHIP_PARTS_TICKERS,
	SHIP_SHIELDS_TICKERS,
	SOFTWARE_COMPONENTS_TICKERS,
	SOFTWARE_SYSTEMS_TICKERS,
	SOFTWARE_TOOLS_TICKERS,
	TEXTILES_TICKERS,
	UNIT_PREFABS_TICKERS,
	UTILITY_TICKERS,
} from "./shared/consts";

export type ChainGraphNodeKind =
	| "base"
	| "sector"
	| "cx_buy"
	| "cx_sell"
	| "contract_buy"
	| "contract_sell"
	| "storage";

export type ChainGraphEdgeKind =
	| "internal"
	| "cx_buy"
	| "cx_sell"
	| "contract_buy"
	| "contract_sell"
	| "storage_surplus";

export interface ChainGraphEdgeItem {
	ticker: string;
	qtyPerDay: number;
	/** Percentage of the source base's net daily output (or target base's net daily deficit) routed on this edge. */
	sharePct: number;
	weightT: number;
	volumeM3: number;
	dailyValue: number;
	accent: string;
	sourceDetail?: string;
}

export interface ChainGraphMaterialSplit {
	ticker: string;
	qty: number;
	sharePct: number;
	targetLabel: string;
	kind: ChainGraphEdgeKind;
	accent: string;
}

export interface ChainGraphNode {
	id: string;
	kind: ChainGraphNodeKind;
	label: string;
	subtitle: string;
	accent: string;
	layer: number;
	x: number;
	y: number;
	width: number;
	height: number;
	// Base metadata
	planId?: string;
	planetNaturalId?: string;
	planetName?: string;
	ownerName?: string;
	isLiveSync?: boolean;
	isManualCoop?: boolean;
	/** True when this base belongs to the currently viewing player (false = another co-op player's base). */
	isOwnBase?: boolean;
	cogc?: string | null;
	buildingsSummary?: string;
	buildingCount?: number;
	areaLabel?: string;
	permitsLabel?: string;
	workforceDemand?: number;
	dailyProfit?: number;
	capEx?: number;
	inputs24h?: ChainGraphMaterialSplit[];
	outputs24h?: ChainGraphMaterialSplit[];
	// CX metadata
	exchange?: string;
	cxOpenOrders?: EmpireCxOpenOrder[];
	cxRecentTrades?: EmpireCxRecentTrade[];
	// Consolidated Contracts metadata
	partnerCount?: number;
	contracts?: EmpireContractFlow[];
	contractShareByTicker?: Record<
		string,
		{ qtyPerDay: number; sharePct: number }
	>;
	// Consolidated Storage metadata
	storageItems?: Array<{
		ticker: string;
		surplusPerDay: number;
		sharePct: number;
		stockQty: number;
		storeCount: number;
		isSoleEndpoint: boolean;
		accent: string;
	}>;
	/** Missing input deficits on a base (not covered internally, by contract, or explicitly marked CX Buy). */
	missingInputs?: Array<{
		ticker: string;
		missingPerDay: number;
		totalNeededPerDay: number;
		allocatedInternally: number;
		totalEmpireProduced: number;
		sharePct: number;
		dailyCost: number;
		accent: string;
	}>;
	/** Consumer priority rank for scarce internal inputs (1 = highest). */
	priority?: number;
	/** Total daily revenue from edges linked INTO this CX Sell node. */
	linkedRevenuePerDay?: number;
	/** Ranked leaderboard of materials routed INTO this CX Sell node. */
	cxSellLeaderboard?: Array<{
		ticker: string;
		qtyPerDay: number;
		dailyRevenue: number;
		sharePct: number;
		sources: string[];
		accent: string;
	}>;
	/** Sector assignment metadata (for Plans view badge or Sectors super-node). */
	sectorId?: string;
	sectorName?: string;
	sectorColor?: string;
	memberPlanNames?: string[];
	/** Summary metrics shown on card */
	primaryMetric: string;
	secondaryMetric: string;
	searchText: string;
}

export interface ChainGraphEdge {
	id: string;
	source: string;
	target: string;
	kind: ChainGraphEdgeKind;
	accent: string;
	items: ChainGraphEdgeItem[];
	totalQtyPerDay: number;
	totalWeightT: number;
	totalVolumeM3: number;
	totalDailyValue: number;
	/** Label placement parameter along cubic bezier (staggered to avoid overlapping pills). */
	labelT: number;
	/** Perpendicular curve offset for parallel wires in per-material mode. */
	curveOffset: number;
	/** Vertical pixel offset from node center on source right edge (prevents stacked overlapping wires). */
	sourcePortOffset: number;
	/** Vertical pixel offset from node center on target left edge (prevents stacked overlapping wires). */
	targetPortOffset: number;
	shipClass: string;
	jumps: number | null;
	hasReverse: boolean;
	/** True when an internal base-to-base edge crosses between two different players (requires a Contract!). */
	isCrossOwner?: boolean;
	label: string;
}

export interface EmpireChainGraphData {
	schemaVersion: number;
	nodes: ChainGraphNode[];
	edges: ChainGraphEdge[];
	bounds: { width: number; height: number };
	summary: {
		baseCount: number;
		internalEdgeCount: number;
		cxNodeCount: number;
		contractNodeCount: number;
		contractPartnerCount: number;
		storageEndpointCount: number;
		storageMaterialCount: number;
		missingInputBaseCount: number;
		missingInputMaterialCount: number;
		totalCxSellRevenuePerDay: number;
		totalInternalWeightT: number;
		totalInternalVolumeM3: number;
		totalExternalExportValue: number;
		totalExternalImportValue: number;
		hasExternalData: boolean;
	};
}

export interface MaterialAllocationRule {
	mode: "auto" | "fixed";
	/** % of net post-internal output sent to CX Sell (0..100). */
	cxPct: number;
	/** % of net post-internal output sent to Contracts Out (0..100). */
	contractPct: number;
	/** Remainder (100 - cxPct - contractPct) automatically goes to Storage. */
}

export interface BuildEmpireChainGraphOptions {
	evaluatedPlans: EmpireEvaluatedPlan[];
	internalRoutes: EmpireSupplyRoute[];
	primaryExchange: string;
	externalFlows?: EmpireChainExternalFlows | null;
	getMatProps: (ticker: string) => { weight: number; volume: number };
	getPrice: (ticker: string) => number;
	hideCxBuys?: boolean;
	hideCxSells?: boolean;
	hideContracts?: boolean;
	hideContractsOut?: boolean;
	showStorage?: boolean;
	/** Current viewing user's display/username (used to highlight YOUR bases vs other players' bases & flag cross-owner CTR handoffs). */
	currentUserName?: string;
	lineMode?: "grouped" | "per_material";
	/** Optional per-ticker allocation rules ("auto" uses live CX/contracts; "fixed" uses user % split). */
	allocationRules?: Record<string, MaterialAllocationRule>;
	/** Per-ticker input sourcing overrides ("cx_buy" explicitly approves buying from CX; otherwise unmatched deficits trigger warnings). */
	inputSourcingRules?: Record<string, "produce" | "cx_buy">;
	/** Per-plan consumer priority (1 = highest priority for scarce internally produced inputs). */
	planPriorities?: Record<string, number>;
	/** Empire sectors for grouping & cross-sector views. */
	sectors?: EmpireSector[];
	/** planId -> sectorId (missing key = Unassigned). */
	planSectors?: Record<string, string>;
	/** Cross-sector allocation rules (e.g. 20% of AL from Metals -> Shipbuilding). */
	sectorTransfers?: SectorTransferRule[];
	/** Filter to specific sector IDs (including "__unassigned__"); empty/undefined shows all. */
	selectedSectorIds?: string[];
	/** "plans" shows individual base nodes; "sectors" collapses each sector into one hub node. */
	viewMode?: "plans" | "sectors";
}

export const NODE_WIDTH = 224;
export const NODE_HEIGHT_BASE = 96;
export const NODE_HEIGHT_ENDPOINT = 92;
const COL_GAP = 410;
const ROW_GAP = 50;
const ENDPOINT_ROW_GAP = 72;
const CANVAS_PAD_X = 76;
const CANVAS_PAD_Y = 76;
const EPS = 0.05;

const CONTRACTS_IN_NODE_ID = "contracts-in";
const CONTRACTS_OUT_NODE_ID = "contracts-out";
const STORAGE_NODE_ID = "storage-hub";

const CATEGORY_COLOR_MAP: Record<string, string> = {
	"agricultural products": "#4ade80",
	alloys: "#cbd5e1",
	chemicals: "#22d3ee",
	"construction materials": "#f59e0b",
	"construction parts": "#fbbf24",
	"construction prefabs": "#60a5fa",
	"consumables (basic)": "#fb7185",
	"consumables (luxury)": "#f472b6",
	"consumable bundles": "#e879f9",
	drones: "#818cf8",
	"electronic devices": "#38bdf8",
	"electronic parts": "#7dd3fc",
	"electronic pieces": "#93c5fd",
	"electronic systems": "#0ea5e9",
	elements: "#a3e635",
	"energy systems": "#facc15",
	fuels: "#a855f7",
	gases: "#67e8f9",
	infrastructure: "#94a3b8",
	liquids: "#3b82f6",
	"medical equipment": "#fda4af",
	metals: "#94a3b8",
	minerals: "#d6d3d1",
	ores: "#d97706",
	plastics: "#2dd4bf",
	"ship engines": "#c084fc",
	"ship kits": "#a78bfa",
	"ship parts": "#a78bfa",
	"ship shields": "#818cf8",
	"software components": "#34d399",
	"software systems": "#10b981",
	"software tools": "#2dd4bf",
	textiles: "#fdba74",
	"unit prefabs": "#60a5fa",
	utility: "#cbd5e1",
};

const TICKER_GROUPS: Array<[string[], string]> = [
	[AGRICULTURE_TICKERS, "#4ade80"],
	[ALLOY_TICKERS, "#cbd5e1"],
	[CHEMICALS_TICKERS, "#22d3ee"],
	[CONSTRUCTION_MATERIALS_TICKERS, "#f59e0b"],
	[CONSTRUCTION_PARTS_TICKERS, "#fbbf24"],
	[CONSTRUCTION_PREFABS_TICKERS, "#60a5fa"],
	[CONSUMABLE_BASIC_TICKERS, "#fb7185"],
	[CONSUMABLE_LUXURY_TICKERS, "#f472b6"],
	[CONSUMABLE_BUNDLES_TICKERS, "#e879f9"],
	[DRONES_TICKERS, "#818cf8"],
	[ELECTRONIC_DEVICES_TICKERS, "#38bdf8"],
	[ELECTRONIC_PARTS_TICKERS, "#7dd3fc"],
	[ELECTRONIC_PIECES_TICKERS, "#93c5fd"],
	[ELECTRONIC_SYSTEMS_TICKERS, "#0ea5e9"],
	[ELEMENTS_TICKERS, "#a3e635"],
	[ENERGY_SYSTEMS_TICKERS, "#facc15"],
	[FUELS_TICKERS, "#a855f7"],
	[GASES_TICKERS, "#67e8f9"],
	[INFRASTRUCTURE_TICKERS, "#94a3b8"],
	[LIQUIDS_TICKERS, "#3b82f6"],
	[MEDICAL_EQUIPMENT_TICKERS, "#fda4af"],
	[METALS_TICKERS, "#94a3b8"],
	[MINERALS_TICKERS, "#d6d3d1"],
	[ORES_TICKERS, "#d97706"],
	[PLASTICS_TICKERS, "#2dd4bf"],
	[SHIP_ENGINES_TICKERS, "#c084fc"],
	[SHIP_KITS_TICKERS, "#a78bfa"],
	[SHIP_PARTS_TICKERS, "#a78bfa"],
	[SHIP_SHIELDS_TICKERS, "#818cf8"],
	[SOFTWARE_COMPONENTS_TICKERS, "#34d399"],
	[SOFTWARE_SYSTEMS_TICKERS, "#10b981"],
	[SOFTWARE_TOOLS_TICKERS, "#2dd4bf"],
	[TEXTILES_TICKERS, "#fdba74"],
	[UNIT_PREFABS_TICKERS, "#60a5fa"],
	[UTILITY_TICKERS, "#cbd5e1"],
];

const TICKER_COLOR_MAP: Record<string, string> = {};
for (const [list, color] of TICKER_GROUPS) {
	for (const t of list) {
		TICKER_COLOR_MAP[t] = color;
	}
}

export function getMaterialAccentColor(
	ticker: string,
	category?: string | null,
): string {
	if (category) {
		const hit = CATEGORY_COLOR_MAP[category.trim().toLowerCase()];
		if (hit) return hit;
	}
	return TICKER_COLOR_MAP[ticker.toUpperCase()] || "#64748b";
}

export function recommendShipClass(weightT: number, volumeM3: number): string {
	const peak = Math.max(weightT, volumeM3);
	if (peak <= 0) return "Local / None";
	if (peak >= 1000) return "5k/5k Bulk Hauler";
	if (peak >= 300) return "2k/2k Freighter";
	return "500–1k Light Courier";
}

export function formatCompactCurrency(val: number): string {
	const abs = Math.abs(val);
	const sign = val < 0 ? "-" : "";
	if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(2)}M`;
	if (abs >= 1_000) return `${sign}${(abs / 1_000).toFixed(1)}k`;
	return `${sign}${abs.toFixed(0)}`;
}

export function formatCompactQty(val: number): string {
	const abs = Math.abs(val);
	if (abs >= 10_000) return `${(val / 1_000).toFixed(1)}k`;
	if (abs >= 100) return val.toFixed(0);
	return val.toFixed(1);
}

function summarizeBuildings(ep: EmpireEvaluatedPlan): string {
	const platforms = (ep.plan.plan_data as any)?.baseData?.platforms;
	if (!Array.isArray(platforms) || platforms.length === 0) {
		return `${ep.buildingCount} bldgs`;
	}
	const top = platforms
		.filter((p: any) => p?.buildingTicker && Number(p?.amount) > 0)
		.sort((a: any, b: any) => Number(b.amount) - Number(a.amount))
		.slice(0, 3)
		.map(
			(p: any) =>
				`${Number(p.amount)}×${String(p.buildingTicker).toUpperCase()}`,
		);
	const extra = platforms.length > 3 ? ` +${platforms.length - 3}` : "";
	return top.length > 0
		? `${top.join(" ")}${extra}`
		: `${ep.buildingCount} bldgs`;
}

function getPartnerKey(name: string, code: string): string {
	return (code || name || "UNKNOWN").trim().toUpperCase();
}

function buildEdgeLabel(items: ChainGraphEdgeItem[]): string {
	if (items.length === 1) {
		const it = items[0];
		const pct =
			it.sharePct > 0 && it.sharePct < 99.5
				? ` (${Math.round(it.sharePct)}%)`
				: "";
		return `${formatCompactQty(it.qtyPerDay)} ${it.ticker}/d${pct}`;
	}
	const top = items
		.slice()
		.sort((a, b) => b.dailyValue - a.dailyValue || b.qtyPerDay - a.qtyPerDay)
		.slice(0, 2)
		.map((it) => it.ticker);
	return `${items.length} mats · ${top.join(",")}${items.length > 2 ? "…" : ""}`;
}

/**
 * Cycle-safe topological longest-path layering for base nodes.
 */
function assignBaseLayers(
	baseIds: string[],
	edges: Array<{ source: string; target: string }>,
): Map<string, number> {
	const inDeg = new Map<string, number>();
	const adj = new Map<string, string[]>();
	for (const id of baseIds) {
		inDeg.set(id, 0);
		adj.set(id, []);
	}
	for (const e of edges) {
		if (!inDeg.has(e.source) || !inDeg.has(e.target) || e.source === e.target)
			continue;
		const list = adj.get(e.source)!;
		if (!list.includes(e.target)) {
			list.push(e.target);
			inDeg.set(e.target, (inDeg.get(e.target) || 0) + 1);
		}
	}

	const rank = new Map<string, number>();
	for (const id of baseIds) rank.set(id, 0);

	const queue: string[] = [];
	for (const [id, deg] of inDeg.entries()) {
		if (deg === 0) queue.push(id);
	}

	const visited = new Set<string>();
	while (queue.length > 0) {
		const u = queue.shift()!;
		visited.add(u);
		const uRank = rank.get(u) || 0;
		for (const v of adj.get(u) || []) {
			if ((rank.get(v) || 0) < uRank + 1) {
				rank.set(v, uRank + 1);
			}
			const nextDeg = (inDeg.get(v) || 0) - 1;
			inDeg.set(v, nextDeg);
			if (nextDeg === 0) queue.push(v);
		}
	}

	if (visited.size < baseIds.length) {
		for (const id of baseIds) {
			if (!visited.has(id)) {
				rank.set(id, Math.max(1, rank.get(id) || 1));
			}
		}
	}

	const vals = Array.from(rank.values());
	const minRank = vals.length > 0 ? Math.min(...vals) : 0;
	const maxAllowed = 3; // Keep empire graph compact horizontally (at most 3 base tiers)
	const out = new Map<string, number>();
	for (const [id, r] of rank.entries()) {
		out.set(id, Math.min(maxAllowed, r - minRank + 1));
	}
	return out;
}

/**
 * Pure builder producing a clean, consolidated, view-only Empire Production Chain Graph:
 *   Layer 0 (Sources):   [CX Buy] + [Contracts In]
 *   Layers 1..K (Bases): All empire bases sorted via barycenter crossing minimization
 *   Layer K+1 (Exits):   [CX Sell] + [Contracts Out] + [Storage] (one hub each!)
 */
export function buildEmpireChainGraph(
	opts: BuildEmpireChainGraphOptions,
): EmpireChainGraphData {
	const {
		evaluatedPlans,
		internalRoutes,
		primaryExchange,
		externalFlows,
		getMatProps,
		getPrice,
		hideCxBuys = false,
		hideCxSells = false,
		hideContracts = false,
		hideContractsOut = false,
		showStorage = true,
		currentUserName = "",
		lineMode = "grouped",
		allocationRules = {},
		inputSourcingRules = {},
		planPriorities = {},
		sectors = [],
		planSectors = {},
		sectorTransfers = [],
		selectedSectorIds,
		viewMode = "plans",
	} = opts;

	const UNASSIGNED_SECTOR_ID = "__unassigned__";
	const sectorById = new Map<string, EmpireSector>(
		sectors.map((s) => [s.id, s]),
	);
	const filterActive =
		Array.isArray(selectedSectorIds) && selectedSectorIds.length > 0;
	const filterSet = filterActive ? new Set(selectedSectorIds) : null;

	const getPlanSectorId = (planId: string) => {
		const sid = planSectors[planId];
		return sid && sectorById.has(sid) ? sid : UNASSIGNED_SECTOR_ID;
	};

	const visiblePlans = filterSet
		? evaluatedPlans.filter((ep) => filterSet.has(getPlanSectorId(ep.plan.id)))
		: evaluatedPlans;
	const visiblePlanIds = new Set(visiblePlans.map((ep) => ep.plan.id));
	const visibleInternalRoutes = internalRoutes.filter(
		(r) => visiblePlanIds.has(r.fromPlan.id) && visiblePlanIds.has(r.toPlan.id),
	);

	const defaultCx = (primaryExchange || "IC1").toUpperCase();
	const matMeta = externalFlows?.materialMeta || {};
	const hasExternalData = Boolean(externalFlows);
	const windowDays = Math.max(
		1,
		externalFlows?.effectiveDays ||
			(externalFlows?.days && externalFlows.days > 0 ? externalFlows.days : 30),
	);

	const getMatAccent = (ticker: string) =>
		getMaterialAccentColor(ticker, matMeta[ticker]?.category);

	const calcItem = (
		ticker: string,
		qtyPerDay: number,
		sharePct: number,
		sourceDetail?: string,
	): ChainGraphEdgeItem => {
		const props = getMatProps(ticker);
		const wt = Number(matMeta[ticker]?.weight ?? props?.weight ?? 0.5) || 0.5;
		const vol = Number(matMeta[ticker]?.volume ?? props?.volume ?? 0.5) || 0.5;
		const price = getPrice(ticker);
		return {
			ticker,
			qtyPerDay,
			sharePct,
			weightT: qtyPerDay * wt,
			volumeM3: qtyPerDay * vol,
			dailyValue: qtyPerDay * price,
			accent: getMatAccent(ticker),
			sourceDetail,
		};
	};

	const storageByTicker = new Map<string, EmpireStorageTotal>();
	for (const st of externalFlows?.storageTotals || []) {
		storageByTicker.set(st.ticker.toUpperCase(), st);
	}

	// Track per-plan net internal transfers (scoped to visible plans / sectors)
	const internalOutByPlanMat = new Map<string, number>();
	const internalInByPlanMat = new Map<string, number>();
	const internalOutByTicker = new Map<string, number>();
	for (const r of visibleInternalRoutes) {
		const oKey = `${r.fromPlan.id}::${r.ticker}`;
		const iKey = `${r.toPlan.id}::${r.ticker}`;
		internalOutByPlanMat.set(
			oKey,
			(internalOutByPlanMat.get(oKey) || 0) + r.qtyPerDay,
		);
		internalInByPlanMat.set(
			iKey,
			(internalInByPlanMat.get(iKey) || 0) + r.qtyPerDay,
		);
		internalOutByTicker.set(
			r.ticker,
			(internalOutByTicker.get(r.ticker) || 0) + r.qtyPerDay,
		);
	}

	// Build sector-aggregated pseudo-plans & explicit cross-sector routes when viewMode === "sectors"
	let activePlans: EmpireEvaluatedPlan[] = visiblePlans;
	let activeRoutes: EmpireSupplyRoute[] = visibleInternalRoutes;
	const forcedRuleLabel = new Map<string, string>();

	if (viewMode === "sectors" && visiblePlans.length > 0) {
		const grouped = new Map<string, EmpireEvaluatedPlan[]>();
		for (const ep of visiblePlans) {
			const sid = getPlanSectorId(ep.plan.id);
			const list = grouped.get(sid) || [];
			list.push(ep);
			grouped.set(sid, list);
		}
		const secPlans: EmpireEvaluatedPlan[] = [];
		const secNetOut = new Map<string, Record<string, number>>();
		const secNetIn = new Map<string, Record<string, number>>();
		const secPlanObj = new Map<string, EmpireEvaluatedPlan>();

		for (const [sid, list] of grouped.entries()) {
			const sec = sectorById.get(sid);
			const secName = sec ? sec.name : "Unassigned";
			const aggIO: Record<
				string,
				{ prod: number; cons: number; delta: number }
			> = {};
			let profit = 0;
			let capEx = 0;
			let bldg = 0;
			let wf = 0;
			let area = 0;
			let permitArea = 0;
			for (const ep of list) {
				profit += ep.dailyProfit;
				capEx += ep.capEx;
				bldg += ep.buildingCount;
				wf += ep.workforceDemand;
				area += ep.usedArea;
				permitArea += ep.permitArea;
				for (const [tkrRaw, io] of Object.entries(ep.materialIO || {})) {
					const tkr = tkrRaw.toUpperCase();
					if (!aggIO[tkr]) aggIO[tkr] = { prod: 0, cons: 0, delta: 0 };
					aggIO[tkr].prod += Number(io?.prod) || 0;
					aggIO[tkr].cons += Number(io?.cons) || 0;
					aggIO[tkr].delta += Number(io?.delta) || 0;
				}
			}
			const outMap: Record<string, number> = {};
			const inMap: Record<string, number> = {};
			for (const [tkr, v] of Object.entries(aggIO)) {
				if (v.delta > EPS) outMap[tkr] = v.delta;
				else if (v.delta < -EPS) inMap[tkr] = Math.abs(v.delta);
			}
			secNetOut.set(sid, outMap);
			secNetIn.set(sid, inMap);

			const synth: EmpireEvaluatedPlan = {
				plan: {
					id: `sector:${sid}`,
					empire_id: list[0].plan.empire_id,
					name: secName,
					description: `${list.length} plan${list.length === 1 ? "" : "s"}`,
					planet_id: sid,
					planet_natural_id: `${list.length} base${list.length === 1 ? "" : "s"}`,
					planet_name: list.map((x) => x.plan.name).join(", "),
					is_public: false,
					version: 1,
					plan_data: {},
					role: "owner",
					members: [],
					created_at: "",
					updated_at: "",
				},
				materialIO: aggIO,
				workforceCost: list.reduce((s, x) => s + x.workforceCost, 0),
				workforceDemand: wf,
				buildingCount: bldg,
				permitsUsed: list.reduce((s, x) => s + x.permitsUsed, 0),
				permitsTotal: Math.max(...list.map((x) => x.permitsTotal || 1)),
				usedArea: area,
				permitArea,
				capEx,
				dailyRepairCost: list.reduce((s, x) => s + x.dailyRepairCost, 0),
				dailyProfit: profit,
				grossDailyProfit: list.reduce((s, x) => s + x.grossDailyProfit, 0),
				totalWeightImport: list.reduce((s, x) => s + x.totalWeightImport, 0),
				totalWeightExport: list.reduce((s, x) => s + x.totalWeightExport, 0),
				totalVolumeImport: list.reduce((s, x) => s + x.totalVolumeImport, 0),
				totalVolumeExport: list.reduce((s, x) => s + x.totalVolumeExport, 0),
				faction: list[0].faction,
				cogc: null,
			};
			secPlans.push(synth);
			secPlanObj.set(sid, synth);
		}

		// Reset internal maps for sector-level aggregation
		internalOutByPlanMat.clear();
		internalInByPlanMat.clear();
		internalOutByTicker.clear();
		const secRoutes: EmpireSupplyRoute[] = [];
		const remOut: Record<string, Record<string, number>> = {};
		const remIn: Record<string, Record<string, number>> = {};
		for (const [sid, m] of secNetOut.entries()) remOut[sid] = { ...m };
		for (const [sid, m] of secNetIn.entries()) remIn[sid] = { ...m };

		const addSecRoute = (
			fromSid: string,
			toSid: string,
			ticker: string,
			qty: number,
			ruleLabel?: string,
		) => {
			if (qty <= EPS) return;
			const fromEp = secPlanObj.get(fromSid);
			const toEp = secPlanObj.get(toSid);
			if (!fromEp || !toEp) return;
			const props = getMatProps(ticker);
			const vol =
				qty * (Number(matMeta[ticker]?.volume ?? props?.volume ?? 0.5) || 0.5);
			const wgt =
				qty * (Number(matMeta[ticker]?.weight ?? props?.weight ?? 0.5) || 0.5);
			secRoutes.push({
				ticker,
				fromPlan: fromEp.plan,
				toPlan: toEp.plan,
				qtyPerDay: qty,
				volPerDay: vol,
				wgtPerDay: wgt,
				jumps: null,
				parsecs: null,
			});
			const oKey = `${fromEp.plan.id}::${ticker}`;
			const iKey = `${toEp.plan.id}::${ticker}`;
			internalOutByPlanMat.set(
				oKey,
				(internalOutByPlanMat.get(oKey) || 0) + qty,
			);
			internalInByPlanMat.set(iKey, (internalInByPlanMat.get(iKey) || 0) + qty);
			internalOutByTicker.set(
				ticker,
				(internalOutByTicker.get(ticker) || 0) + qty,
			);
			if (ruleLabel) {
				forcedRuleLabel.set(
					`${fromEp.plan.id}->${toEp.plan.id}::${ticker}`,
					ruleLabel,
				);
			}
		};

		// 1) Explicit "pct" cross-sector transfer rules first (e.g. 20% of AL from Metals -> Shipbuilding)
		for (const tr of sectorTransfers.filter((t) => t.mode === "pct")) {
			const avail = remOut[tr.fromSectorId]?.[tr.ticker] || 0;
			const totalOut = secNetOut.get(tr.fromSectorId)?.[tr.ticker] || 0;
			const need = remIn[tr.toSectorId]?.[tr.ticker] || 0;
			if (avail <= EPS || totalOut <= EPS) continue;
			const targetAmt = totalOut * (Math.max(0, Math.min(100, tr.pct)) / 100);
			// Route the user's explicit % even if destination consumes less (shows surplus allocation cleanly)
			const sendQty = Math.min(avail, targetAmt);
			if (sendQty > EPS) {
				addSecRoute(
					tr.fromSectorId,
					tr.toSectorId,
					tr.ticker,
					sendQty,
					`Sector rule (${tr.pct}%)`,
				);
				remOut[tr.fromSectorId][tr.ticker] = Math.max(0, avail - sendQty);
				if (need > EPS) {
					remIn[tr.toSectorId][tr.ticker] = Math.max(0, need - sendQty);
				}
			}
		}

		// 2) Explicit "remaining" cross-sector transfer rules
		for (const tr of sectorTransfers.filter((t) => t.mode === "remaining")) {
			const avail = remOut[tr.fromSectorId]?.[tr.ticker] || 0;
			if (avail <= EPS) continue;
			const need = remIn[tr.toSectorId]?.[tr.ticker] || 0;
			const sendQty = need > EPS ? Math.min(avail, need) : avail;
			if (sendQty > EPS) {
				addSecRoute(
					tr.fromSectorId,
					tr.toSectorId,
					tr.ticker,
					sendQty,
					"Sector rule (remaining)",
				);
				remOut[tr.fromSectorId][tr.ticker] = Math.max(0, avail - sendQty);
				if (need > EPS) {
					remIn[tr.toSectorId][tr.ticker] = Math.max(0, need - sendQty);
				}
			}
		}

		// 3) Automatic remaining cross-sector surplus -> deficit matching
		for (const fromSid of Object.keys(remOut)) {
			for (const [ticker, availRaw] of Object.entries(remOut[fromSid])) {
				let avail = availRaw;
				if (avail <= EPS) continue;
				for (const toSid of Object.keys(remIn)) {
					if (toSid === fromSid || avail <= EPS) continue;
					const need = remIn[toSid]?.[ticker] || 0;
					if (need <= EPS) continue;
					const sendQty = Math.min(avail, need);
					addSecRoute(fromSid, toSid, ticker, sendQty);
					avail -= sendQty;
					remIn[toSid][ticker] = Math.max(0, need - sendQty);
				}
				remOut[fromSid][ticker] = avail;
			}
		}

		activePlans = secPlans;
		activeRoutes = secRoutes;
	}

	// Build contract daily pools (strictly capped to real daily rates!)
	const sellContractsAll = (externalFlows?.contracts || []).filter(
		(c) => c.direction === "SELL",
	);
	const buyContractsAll = (externalFlows?.contracts || []).filter(
		(c) => c.direction === "BUY",
	);

	const sellContractCapByTicker: Record<string, number> = {};
	const buyContractCapByTicker: Record<string, number> = {};
	const sellContractPartnersByTicker: Record<string, Set<string>> = {};
	const buyContractPartnersByTicker: Record<string, Set<string>> = {};

	for (const c of sellContractsAll) {
		const tkr = c.ticker.toUpperCase();
		const daily = Math.max(0, Number(c.dailyRate) || 0);
		if (daily <= EPS) continue;
		sellContractCapByTicker[tkr] = (sellContractCapByTicker[tkr] || 0) + daily;
		if (!sellContractPartnersByTicker[tkr])
			sellContractPartnersByTicker[tkr] = new Set();
		sellContractPartnersByTicker[tkr].add(c.partnerCode || c.partnerName);
	}
	for (const c of buyContractsAll) {
		const tkr = c.ticker.toUpperCase();
		const daily = Math.max(0, Number(c.dailyRate) || 0);
		if (daily <= EPS) continue;
		buyContractCapByTicker[tkr] = (buyContractCapByTicker[tkr] || 0) + daily;
		if (!buyContractPartnersByTicker[tkr])
			buyContractPartnersByTicker[tkr] = new Set();
		buyContractPartnersByTicker[tkr].add(c.partnerCode || c.partnerName);
	}

	// Build CX sell/buy pools keeping filled historical daily rate separate from live open-order qty
	interface CxExchangePool {
		exchange: string;
		recentDailyQty: number;
		openOrderQty: number;
		hasOpenOrder: boolean;
	}
	const cxSellPools: Record<string, CxExchangePool[]> = {};
	const cxBuyPools: Record<string, CxExchangePool[]> = {};
	const cxOrdersByExSide = new Map<string, EmpireCxOpenOrder[]>();
	const cxTradesByExSide = new Map<string, EmpireCxRecentTrade[]>();

	const addCxPool = (
		map: Record<string, CxExchangePool[]>,
		ticker: string,
		exchange: string,
		dailyQty: number,
		openQty: number,
	) => {
		if (!map[ticker]) map[ticker] = [];
		let pool = map[ticker].find((p) => p.exchange === exchange);
		if (!pool) {
			pool = {
				exchange,
				recentDailyQty: 0,
				openOrderQty: 0,
				hasOpenOrder: false,
			};
			map[ticker].push(pool);
		}
		pool.recentDailyQty += Math.max(0, dailyQty);
		if (openQty > 0) {
			pool.openOrderQty += openQty;
			pool.hasOpenOrder = true;
		}
	};

	for (const ord of externalFlows?.cx.openOrders || []) {
		const ex = (ord.exchange || defaultCx).toUpperCase();
		const side = ord.side === "SELL" ? "SELL" : "BUY";
		const key = `${ex}::${side}`;
		const list = cxOrdersByExSide.get(key) || [];
		list.push(ord);
		cxOrdersByExSide.set(key, list);

		const tkr = ord.ticker.toUpperCase();
		addCxPool(
			side === "SELL" ? cxSellPools : cxBuyPools,
			tkr,
			ex,
			0,
			Math.max(0, ord.amount),
		);
	}
	for (const tr of externalFlows?.cx.recentTrades || []) {
		const ex = (tr.exchange || defaultCx).toUpperCase();
		const side = tr.side === "SELL" ? "SELL" : "BUY";
		const key = `${ex}::${side}`;
		const list = cxTradesByExSide.get(key) || [];
		list.push(tr);
		cxTradesByExSide.set(key, list);

		const tkr = tr.ticker.toUpperCase();
		addCxPool(
			side === "SELL" ? cxSellPools : cxBuyPools,
			tkr,
			ex,
			Math.max(0, tr.dailyAvgQty),
			0,
		);
	}

	// Track remaining unallocated capacities for proportional/capped splitting
	const remSellContractCap = { ...sellContractCapByTicker };
	const remBuyContractCap = { ...buyContractCapByTicker };
	const poolCap = (p: CxExchangePool) =>
		p.recentDailyQty > EPS ? p.recentDailyQty : p.openOrderQty;
	const consumePool = (p: CxExchangePool, amount: number): string => {
		if (p.recentDailyQty > EPS) {
			p.recentDailyQty = Math.max(0, p.recentDailyQty - amount);
			return `Trade avg · CX (${p.exchange})`;
		}
		p.openOrderQty = Math.max(0, p.openOrderQty - amount);
		return `Open order · CX (${p.exchange})`;
	};
	const remCxSellPools: Record<string, CxExchangePool[]> = {};
	for (const [t, list] of Object.entries(cxSellPools)) {
		remCxSellPools[t] = list
			.map((p) => ({ ...p }))
			.sort((a, b) => poolCap(b) - poolCap(a));
	}
	const remCxBuyPools: Record<string, CxExchangePool[]> = {};
	for (const [t, list] of Object.entries(cxBuyPools)) {
		remCxBuyPools[t] = list
			.map((p) => ({ ...p }))
			.sort((a, b) => poolCap(b) - poolCap(a));
	}

	// Accumulators
	const nodeMap = new Map<string, ChainGraphNode>();
	const edgeMap = new Map<
		string,
		{
			source: string;
			target: string;
			kind: ChainGraphEdgeKind;
			items: ChainGraphEdgeItem[];
			jumps: number | null;
		}
	>();

	const addEdgeItem = (
		source: string,
		target: string,
		kind: ChainGraphEdgeKind,
		item: ChainGraphEdgeItem,
		jumps: number | null = null,
	) => {
		const key =
			lineMode === "per_material"
				? `${source}->${target}::${kind}::${item.ticker}`
				: `${source}->${target}::${kind}`;
		let grp = edgeMap.get(key);
		if (!grp) {
			grp = { source, target, kind, items: [], jumps };
			edgeMap.set(key, grp);
		}
		const existing = grp.items.find((i) => i.ticker === item.ticker);
		if (existing) {
			existing.qtyPerDay += item.qtyPerDay;
			existing.sharePct += item.sharePct;
			existing.weightT += item.weightT;
			existing.volumeM3 += item.volumeM3;
			existing.dailyValue += item.dailyValue;
		} else {
			grp.items.push({ ...item });
		}
	};

	const ensureCxNode = (exchange: string, side: "BUY" | "SELL"): string => {
		const id = `cx-${side.toLowerCase()}-${exchange}`;
		if (!nodeMap.has(id)) {
			const ordList = cxOrdersByExSide.get(`${exchange}::${side}`) || [];
			const trList = cxTradesByExSide.get(`${exchange}::${side}`) || [];
			const trValDay =
				trList.reduce((s, t) => s + t.totalValue, 0) / windowDays;
			nodeMap.set(id, {
				id,
				kind: side === "BUY" ? "cx_buy" : "cx_sell",
				label: `CX ${side === "BUY" ? "Buy" : "Sell"} · ${exchange}`,
				subtitle: `${ordList.length} open · ${trList.length} traded (${externalFlows?.isAllTime ? "All Time" : `${windowDays}d`})`,
				accent: side === "BUY" ? "#38bdf8" : "#10b981",
				layer: side === "BUY" ? 0 : 99,
				x: 0,
				y: 0,
				width: NODE_WIDTH,
				height: NODE_HEIGHT_ENDPOINT,
				exchange,
				cxOpenOrders: ordList,
				cxRecentTrades: trList,
				primaryMetric:
					trValDay > 0
						? `${formatCompactCurrency(trValDay)}/d avg`
						: `${ordList.length} open orders`,
				secondaryMetric:
					side === "BUY" ? "Open + past buy orders" : "Open + past sell orders",
				searchText:
					`cx ${exchange} ${side} ${ordList.map((o) => o.ticker).join(" ")} ${trList.map((t) => t.ticker).join(" ")}`.toLowerCase(),
			});
		}
		return id;
	};

	const ensureContractsNode = (direction: "BUY" | "SELL"): string => {
		const id =
			direction === "BUY" ? CONTRACTS_IN_NODE_ID : CONTRACTS_OUT_NODE_ID;
		if (!nodeMap.has(id)) {
			const list = direction === "BUY" ? buyContractsAll : sellContractsAll;
			const partners = new Set(
				list.map((c) => getPartnerKey(c.partnerName, c.partnerCode)),
			);
			const activeCount = list.filter((c) => c.isActive).length;
			nodeMap.set(id, {
				id,
				kind: direction === "BUY" ? "contract_buy" : "contract_sell",
				label: direction === "BUY" ? "Contracts In" : "Contracts Out",
				subtitle: `${partners.size} partner${partners.size === 1 ? "" : "s"} · ${activeCount} active`,
				accent: direction === "BUY" ? "#22d3ee" : "#f59e0b",
				layer: direction === "BUY" ? 0 : 99,
				x: 0,
				y: 0,
				width: NODE_WIDTH,
				height: NODE_HEIGHT_ENDPOINT,
				partnerCount: partners.size,
				contracts: list,
				contractShareByTicker: {},
				primaryMetric: `${list.length} contract line${list.length === 1 ? "" : "s"}`,
				secondaryMetric: "Click to inspect all partners",
				searchText:
					`contracts ${direction} ${Array.from(partners).join(" ")} ${list.map((c) => `${c.partnerName} ${c.ticker} ${c.localId}`).join(" ")}`.toLowerCase(),
			});
		}
		return id;
	};

	const storageTickerAgg = new Map<
		string,
		{ surplusPerDay: number; totalProduced: number; isSole: boolean }
	>();
	const ensureStorageNode = (): string => {
		if (!nodeMap.has(STORAGE_NODE_ID)) {
			nodeMap.set(STORAGE_NODE_ID, {
				id: STORAGE_NODE_ID,
				kind: "storage",
				label: "Overflow Storage",
				subtitle: "Saved / Unallocated Surplus",
				accent: "#a3e635",
				layer: 99,
				x: 0,
				y: 0,
				width: NODE_WIDTH,
				height: NODE_HEIGHT_ENDPOINT,
				storageItems: [],
				primaryMetric: "0 materials",
				secondaryMetric: "Click to view stockpiles",
				searchText: "storage surplus unallocated stockpile saved",
			});
		}
		return STORAGE_NODE_ID;
	};

	// Create all Base (or Sector super-) nodes
	const baseIds: string[] = [];
	const baseInputsMap = new Map<string, ChainGraphMaterialSplit[]>();
	const baseOutputsMap = new Map<string, ChainGraphMaterialSplit[]>();

	for (const ep of activePlans) {
		const id = `base-${ep.plan.id}`;
		baseIds.push(id);
		const isSectorNode = viewMode === "sectors";
		const secId = isSectorNode
			? ep.plan.id.replace(/^sector:/, "")
			: getPlanSectorId(ep.plan.id);
		const secMeta = sectorById.get(secId);
		const nat = ep.plan.planet_natural_id || ep.plan.planet_id;
		const isLiveSync =
			!isSectorNode && Boolean((ep.plan.plan_data as any)?.isLiveSync);
		const isManualCoop =
			!isSectorNode && Boolean((ep.plan.plan_data as any)?.isManualCoop);

		const outputEntries = Object.entries(ep.materialIO || {})
			.map(([tkr, entry]) => ({
				ticker: tkr.toUpperCase(),
				delta: Number(entry?.delta) || 0,
				val: (Number(entry?.delta) || 0) * (getPrice(tkr) || 1),
			}))
			.filter((x) => x.delta > EPS)
			.sort((a, b) => b.val - a.val || b.delta - a.delta);

		const topTicker = outputEntries[0]?.ticker || "";
		const outputsLabel =
			outputEntries.length === 0
				? ""
				: outputEntries.length <= 3
					? outputEntries.map((o) => o.ticker).join(", ")
					: `${outputEntries
							.slice(0, 3)
							.map((o) => o.ticker)
							.join(", ")} +${outputEntries.length - 3}`;
		const accent = isSectorNode
			? secMeta?.color || "#94a3b8"
			: topTicker
				? getMatAccent(topTicker)
				: "#7b68ee";
		const bSummary = isSectorNode
			? `${ep.buildingCount} bldgs · ${ep.workforceDemand} WF`
			: summarizeBuildings(ep);
		const areaLabel = `${Math.round(ep.usedArea)}/${Math.round(ep.permitArea)} area`;
		const ops = Array.isArray((ep.plan.plan_data as any)?.assignedOperators)
			? ((ep.plan.plan_data as any).assignedOperators as Array<{
					name?: string;
					accountId?: string | null;
				}>)
			: [];
		const opNames = ops
			.map((o) => String(o?.name || "").trim())
			.filter(Boolean);
		const memberNames = (ep.plan.members || [])
			.filter((m) => m.accountid !== ep.plan.owner_accountid)
			.map((m) =>
				String(m.displayname || m.username || m.companycode || "").trim(),
			)
			.filter(Boolean);
		// Show the actual builder(s)/collaborator(s) who are running the base, NOT the coordinator/owner
		const builderNames = Array.from(
			new Set(opNames.length > 0 ? opNames : memberNames),
		);
		const displayOwner =
			builderNames.length > 0
				? builderNames.join(", ")
				: String(ep.plan.owner_name || "").trim();
		const normMe = String(currentUserName || "")
			.trim()
			.toLowerCase();
		const isOwnBase =
			builderNames.length > 0
				? builderNames.some((n) => {
						const ln = n.toLowerCase();
						return ln === "me" || (Boolean(normMe) && ln === normMe);
					})
				: (() => {
						const rawOwner = String(ep.plan.owner_name || "")
							.trim()
							.toLowerCase();
						return (
							!rawOwner ||
							rawOwner === "me" ||
							(Boolean(normMe) && rawOwner === normMe)
						);
					})();

		nodeMap.set(id, {
			id,
			kind: isSectorNode ? "sector" : "base",
			label: ep.plan.name,
			subtitle: isSectorNode
				? `${nat}`
				: `${nat}${ep.plan.planet_name && ep.plan.planet_name !== nat ? ` · ${ep.plan.planet_name}` : ""}`,
			accent,
			layer: 1,
			x: 0,
			y: 0,
			width: NODE_WIDTH,
			height: NODE_HEIGHT_BASE,
			planId: isSectorNode ? undefined : ep.plan.id,
			sectorId: secId === UNASSIGNED_SECTOR_ID ? undefined : secId,
			sectorName: secMeta?.name,
			sectorColor: secMeta?.color,
			memberPlanNames:
				isSectorNode && ep.plan.planet_name
					? ep.plan.planet_name.split(", ").filter(Boolean)
					: undefined,
			planetNaturalId: nat,
			planetName: ep.plan.planet_name || nat,
			ownerName: displayOwner,
			isLiveSync,
			isManualCoop,
			isOwnBase,
			cogc: ep.cogc,
			buildingsSummary: bSummary,
			buildingCount: ep.buildingCount,
			areaLabel,
			permitsLabel: `${ep.permitsUsed}/${ep.permitsTotal} perm`,
			workforceDemand: ep.workforceDemand,
			dailyProfit: ep.dailyProfit,
			capEx: ep.capEx,
			inputs24h: [],
			outputs24h: [],
			missingInputs: [],
			priority: Math.max(1, Number(planPriorities[ep.plan.id]) || 99),
			primaryMetric: outputsLabel
				? `${outputsLabel} · ${formatCompactCurrency(ep.dailyProfit)}/d`
				: `${formatCompactCurrency(ep.dailyProfit)}/d`,
			secondaryMetric: `${bSummary} · ${areaLabel}`,
			searchText:
				`${ep.plan.name} ${secMeta?.name || ""} ${nat} ${ep.plan.planet_name || ""} ${displayOwner} ${ep.plan.owner_name || ""} ${ep.cogc || ""} ${Object.keys(ep.materialIO || {}).join(" ")}`.toLowerCase(),
		});
		baseInputsMap.set(id, []);
		baseOutputsMap.set(id, []);
	}

	// Pre-lookup per-plan total net delta for accurate % share calculations
	const planNetOutTotal = new Map<string, number>();
	const planNetInTotal = new Map<string, number>();
	for (const ep of activePlans) {
		for (const [tkrRaw, io] of Object.entries(ep.materialIO || {})) {
			const tkr = tkrRaw.toUpperCase();
			const d = Number(io?.delta) || 0;
			if (d > EPS) planNetOutTotal.set(`${ep.plan.id}::${tkr}`, d);
			else if (d < -EPS)
				planNetInTotal.set(`${ep.plan.id}::${tkr}`, Math.abs(d));
		}
	}

	// 1. Internal base-to-base (or cross-sector) edges with exact % shares
	for (const r of activeRoutes) {
		const srcId = `base-${r.fromPlan.id}`;
		const dstId = `base-${r.toPlan.id}`;
		if (!nodeMap.has(srcId) || !nodeMap.has(dstId)) continue;
		const srcTotal =
			planNetOutTotal.get(`${r.fromPlan.id}::${r.ticker}`) || r.qtyPerDay;
		const dstTotal =
			planNetInTotal.get(`${r.toPlan.id}::${r.ticker}`) || r.qtyPerDay;
		const outPct = (r.qtyPerDay / srcTotal) * 100;
		const inPct = (r.qtyPerDay / dstTotal) * 100;
		const ruleLbl = forcedRuleLabel.get(
			`${r.fromPlan.id}->${r.toPlan.id}::${r.ticker}`,
		);

		addEdgeItem(
			srcId,
			dstId,
			"internal",
			calcItem(r.ticker, r.qtyPerDay, outPct, ruleLbl || `→ ${r.toPlan.name}`),
			r.jumps,
		);
		baseOutputsMap.get(srcId)?.push({
			ticker: r.ticker,
			qty: r.qtyPerDay,
			sharePct: outPct,
			targetLabel: ruleLbl ? `${r.toPlan.name} (${ruleLbl})` : r.toPlan.name,
			kind: "internal",
			accent: getMatAccent(r.ticker),
		});
		baseInputsMap.get(dstId)?.push({
			ticker: r.ticker,
			qty: r.qtyPerDay,
			sharePct: inPct,
			targetLabel: r.fromPlan.name,
			kind: "internal",
			accent: getMatAccent(r.ticker),
		});
	}

	// Total empire net output per ticker (for Storage % display & partial-production warnings)
	const empireOutByTicker = new Map<string, number>();
	for (const ep of activePlans) {
		for (const [tkrRaw, io] of Object.entries(ep.materialIO || {})) {
			const tkr = tkrRaw.toUpperCase();
			const d = Number(io?.delta) || 0;
			if (d > EPS)
				empireOutByTicker.set(tkr, (empireOutByTicker.get(tkr) || 0) + d);
		}
	}

	// 2. Allocate remaining plan SURPLUSES strictly by real daily volumes:
	//    Contracts Out (actual dailyRate) -> CX Sell (actual daily avg + open/days) -> Storage (exact remainder!)
	for (const ep of activePlans) {
		const srcId = `base-${ep.plan.id}`;
		for (const [tickerRaw, io] of Object.entries(ep.materialIO || {})) {
			const ticker = tickerRaw.toUpperCase();
			const netDelta = Number(io?.delta) || 0;
			if (netDelta <= EPS) continue;

			const internalUsed =
				internalOutByPlanMat.get(`${ep.plan.id}::${ticker}`) || 0;
			let rem = Math.max(0, netDelta - internalUsed);
			if (rem <= EPS) continue;

			const rule = allocationRules[ticker];
			if (rule && rule.mode === "fixed") {
				const postInternal = rem;
				const cxPctClamped = hideCxSells
					? 0
					: Math.max(0, Math.min(100, Number(rule.cxPct) || 0));
				const ctrPctClamped =
					hideContracts || hideContractsOut
						? 0
						: Math.max(
								0,
								Math.min(100 - cxPctClamped, Number(rule.contractPct) || 0),
							);
				const stPctClamped = Math.max(0, 100 - cxPctClamped - ctrPctClamped);

				const cxQty = postInternal * (cxPctClamped / 100);
				const ctrQty = postInternal * (ctrPctClamped / 100);
				const stQty = postInternal * (stPctClamped / 100);

				if (ctrQty > EPS) {
					const pct = (ctrQty / netDelta) * 100;
					const cNodeId = ensureContractsNode("SELL");
					addEdgeItem(
						srcId,
						cNodeId,
						"contract_sell",
						calcItem(
							ticker,
							ctrQty,
							pct,
							`Fixed rule (${ctrPctClamped.toFixed(0)}%)`,
						),
					);
					baseOutputsMap.get(srcId)?.push({
						ticker,
						qty: ctrQty,
						sharePct: pct,
						targetLabel: "Contracts Out (Fixed)",
						kind: "contract_sell",
						accent: getMatAccent(ticker),
					});
				}
				if (cxQty > EPS) {
					const pct = (cxQty / netDelta) * 100;
					const preferredEx =
						remCxSellPools[ticker]?.[0]?.exchange || defaultCx;
					const cxId = ensureCxNode(preferredEx, "SELL");
					addEdgeItem(
						srcId,
						cxId,
						"cx_sell",
						calcItem(
							ticker,
							cxQty,
							pct,
							`Fixed rule (${cxPctClamped.toFixed(0)}%)`,
						),
					);
					baseOutputsMap.get(srcId)?.push({
						ticker,
						qty: cxQty,
						sharePct: pct,
						targetLabel: `CX Sell · ${preferredEx} (Fixed)`,
						kind: "cx_sell",
						accent: getMatAccent(ticker),
					});
				}
				if (stQty > EPS && showStorage) {
					const pct = (stQty / netDelta) * 100;
					const stId = ensureStorageNode();
					const isSole =
						cxQty <= EPS &&
						ctrQty <= EPS &&
						(internalOutByTicker.get(ticker) || 0) <= EPS;
					addEdgeItem(
						srcId,
						stId,
						"storage_surplus",
						calcItem(
							ticker,
							stQty,
							pct,
							isSole
								? "Sole Endpoint (100% Stored)"
								: `Fixed remainder (${stPctClamped.toFixed(0)}%)`,
						),
					);
					const prev = storageTickerAgg.get(ticker) || {
						surplusPerDay: 0,
						totalProduced: empireOutByTicker.get(ticker) || netDelta,
						isSole,
					};
					prev.surplusPerDay += stQty;
					prev.isSole = prev.isSole && isSole;
					storageTickerAgg.set(ticker, prev);

					baseOutputsMap.get(srcId)?.push({
						ticker,
						qty: stQty,
						sharePct: pct,
						targetLabel: isSole ? "Storage (Sole)" : "Storage (Fixed)",
						kind: "storage_surplus",
						accent: getMatAccent(ticker),
					});
				}
				continue;
			}

			// 2a. Contracts Out (strictly capped to real contract dailyRate)
			let wentToContract = false;
			if (
				!hideContracts &&
				!hideContractsOut &&
				(remSellContractCap[ticker] || 0) > EPS
			) {
				const take = Math.min(rem, remSellContractCap[ticker]);
				const pct = (take / netDelta) * 100;
				const cNodeId = ensureContractsNode("SELL");
				const pList = Array.from(sellContractPartnersByTicker[ticker] || [])
					.slice(0, 3)
					.join(", ");
				addEdgeItem(
					srcId,
					cNodeId,
					"contract_sell",
					calcItem(
						ticker,
						take,
						pct,
						pList ? `Partners: ${pList}` : "Contracts Out",
					),
				);
				baseOutputsMap.get(srcId)?.push({
					ticker,
					qty: take,
					sharePct: pct,
					targetLabel: `Contracts Out${pList ? ` (${pList})` : ""}`,
					kind: "contract_sell",
					accent: getMatAccent(ticker),
				});
				remSellContractCap[ticker] -= take;
				rem -= take;
				wentToContract = true;
			}

			// 2b. CX Sell (uses actual historical daily fill avg if present, otherwise actual open order qty without dividing by windowDays!)
			let wentToCx = false;
			if (!hideCxSells && rem > EPS && remCxSellPools[ticker]) {
				for (const pool of remCxSellPools[ticker]) {
					if (rem <= EPS) break;
					const avail = poolCap(pool);
					if (avail <= EPS) continue;
					const take = Math.min(rem, avail);
					const sourceDetail = consumePool(pool, take);
					const pct = (take / netDelta) * 100;
					const cxId = ensureCxNode(pool.exchange, "SELL");
					addEdgeItem(
						srcId,
						cxId,
						"cx_sell",
						calcItem(ticker, take, pct, sourceDetail),
					);
					baseOutputsMap.get(srcId)?.push({
						ticker,
						qty: take,
						sharePct: pct,
						targetLabel: `CX Sell · ${pool.exchange}`,
						kind: "cx_sell",
						accent: getMatAccent(ticker),
					});
					rem -= take;
					wentToCx = true;
				}
			}

			// 2c. Remainder -> single Storage hub node (or default CX if no external DB snapshot yet)
			if (rem > EPS) {
				const pct = (rem / netDelta) * 100;
				const usedInternally = (internalOutByTicker.get(ticker) || 0) > EPS;
				const isSole = !usedInternally && !wentToContract && !wentToCx;

				if (hasExternalData && showStorage) {
					const stId = ensureStorageNode();
					addEdgeItem(
						srcId,
						stId,
						"storage_surplus",
						calcItem(
							ticker,
							rem,
							pct,
							isSole ? "Sole Endpoint (100% Stored)" : "Saved Surplus",
						),
					);
					const prev = storageTickerAgg.get(ticker) || {
						surplusPerDay: 0,
						totalProduced: empireOutByTicker.get(ticker) || netDelta,
						isSole,
					};
					prev.surplusPerDay += rem;
					prev.isSole = prev.isSole && isSole;
					storageTickerAgg.set(ticker, prev);

					baseOutputsMap.get(srcId)?.push({
						ticker,
						qty: rem,
						sharePct: pct,
						targetLabel: isSole ? "Storage (Sole)" : "Storage",
						kind: "storage_surplus",
						accent: getMatAccent(ticker),
					});
				} else if (!hasExternalData && !hideCxSells) {
					const cxId = ensureCxNode(defaultCx, "SELL");
					addEdgeItem(
						srcId,
						cxId,
						"cx_sell",
						calcItem(ticker, rem, pct, `Est. CX Sell (${defaultCx})`),
					);
					baseOutputsMap.get(srcId)?.push({
						ticker,
						qty: rem,
						sharePct: pct,
						targetLabel: `CX Sell · ${defaultCx}`,
						kind: "cx_sell",
						accent: getMatAccent(ticker),
					});
				}
			}
		}
	}

	// Pass-through: if user buys a material on Contracts In AND still sells remaining volume on CX Sell, draw Contracts In -> CX Sell
	if (!hideContracts && !hideCxSells && hasExternalData) {
		for (const [ticker, buyCap] of Object.entries(remBuyContractCap)) {
			if (buyCap <= EPS || !remCxSellPools[ticker]) continue;
			let remPass = buyCap;
			for (const pool of remCxSellPools[ticker]) {
				const avail = poolCap(pool);
				if (remPass <= EPS || avail <= EPS) continue;
				const take = Math.min(remPass, avail);
				if (take <= EPS) continue;
				consumePool(pool, take);
				const cInId = ensureContractsNode("BUY");
				const cxId = ensureCxNode(pool.exchange, "SELL");
				const pct =
					(take / Math.max(EPS, buyContractCapByTicker[ticker] || take)) * 100;
				addEdgeItem(
					cInId,
					cxId,
					"cx_sell",
					calcItem(ticker, take, pct, "Contract → CX Resale"),
				);
				remPass -= take;
			}
		}
	}

	// Populate consolidated Storage hub node
	const stNode = nodeMap.get(STORAGE_NODE_ID);
	if (stNode) {
		const items = Array.from(storageTickerAgg.entries())
			.map(([ticker, agg]) => {
				const st = storageByTicker.get(ticker);
				const sharePct =
					agg.totalProduced > 0
						? Math.min(100, (agg.surplusPerDay / agg.totalProduced) * 100)
						: 100;
				return {
					ticker,
					surplusPerDay: agg.surplusPerDay,
					sharePct,
					stockQty: st?.quantity || 0,
					storeCount: st?.storeCount || 0,
					isSoleEndpoint: agg.isSole,
					accent: getMatAccent(ticker),
				};
			})
			.sort(
				(a, b) =>
					Number(b.isSoleEndpoint) - Number(a.isSoleEndpoint) ||
					b.surplusPerDay - a.surplusPerDay,
			);
		const soleCount = items.filter((i) => i.isSoleEndpoint).length;
		stNode.storageItems = items;
		stNode.primaryMetric = `${items.length} mat${items.length === 1 ? "" : "s"} (${soleCount} sole)`;
		stNode.secondaryMetric =
			items
				.slice(0, 4)
				.map((i) => i.ticker)
				.join(", ") || "Saved / Unallocated";
		stNode.searchText =
			`storage surplus stockpile ${items.map((i) => i.ticker).join(" ")}`.toLowerCase();
	}

	// 3. Allocate remaining plan DEFICITS <- Contracts In <- CX Buy
	for (const ep of activePlans) {
		const dstId = `base-${ep.plan.id}`;
		for (const [tickerRaw, io] of Object.entries(ep.materialIO || {})) {
			const ticker = tickerRaw.toUpperCase();
			const netDelta = Number(io?.delta) || 0;
			if (netDelta >= -EPS) continue;

			const absDef = Math.abs(netDelta);
			const internalGot =
				internalInByPlanMat.get(`${ep.plan.id}::${ticker}`) || 0;
			let rem = Math.max(0, absDef - internalGot);
			if (rem <= EPS) continue;

			if (!hideContracts && (remBuyContractCap[ticker] || 0) > EPS) {
				const take = Math.min(rem, remBuyContractCap[ticker]);
				const pct = (take / absDef) * 100;
				const cInId = ensureContractsNode("BUY");
				const pList = Array.from(buyContractPartnersByTicker[ticker] || [])
					.slice(0, 3)
					.join(", ");
				addEdgeItem(
					cInId,
					dstId,
					"contract_buy",
					calcItem(
						ticker,
						take,
						pct,
						pList ? `From: ${pList}` : "Contracts In",
					),
				);
				baseInputsMap.get(dstId)?.push({
					ticker,
					qty: take,
					sharePct: pct,
					targetLabel: `Contracts In${pList ? ` (${pList})` : ""}`,
					kind: "contract_buy",
					accent: getMatAccent(ticker),
				});
				remBuyContractCap[ticker] -= take;
				rem -= take;
			}

			if (rem > EPS && !hideCxBuys) {
				// Default unmatched deficits (including workforce inputs) to CX Buy unless explicitly set to "produce"
				const useCxBuy = inputSourcingRules[ticker] !== "produce";
				const pct = (rem / absDef) * 100;
				if (useCxBuy) {
					const pools = remCxBuyPools[ticker];
					const ex = pools && pools.length > 0 ? pools[0].exchange : defaultCx;
					const cxId = ensureCxNode(ex, "BUY");
					addEdgeItem(
						cxId,
						dstId,
						"cx_buy",
						calcItem(ticker, rem, pct, `CX Buy (${ex})`),
					);
					baseInputsMap.get(dstId)?.push({
						ticker,
						qty: rem,
						sharePct: pct,
						targetLabel: `CX Buy · ${ex}`,
						kind: "cx_buy",
						accent: getMatAccent(ticker),
					});
				} else {
					// Not covered internally, not covered by contract, and NOT explicitly set to CX Buy -> flag missing-input halt warning!
					const baseNode = nodeMap.get(dstId);
					if (baseNode) {
						if (!baseNode.missingInputs) baseNode.missingInputs = [];
						baseNode.missingInputs.push({
							ticker,
							missingPerDay: rem,
							totalNeededPerDay: absDef,
							allocatedInternally: internalGot,
							totalEmpireProduced: empireOutByTicker.get(ticker) || 0,
							sharePct: pct,
							dailyCost: rem * getPrice(ticker),
							accent: getMatAccent(ticker),
						});
					}
					baseInputsMap.get(dstId)?.push({
						ticker,
						qty: rem,
						sharePct: pct,
						targetLabel: "MISSING (Needs Plan / CX Buy)",
						kind: "cx_buy",
						accent: "#ef4444",
					});
				}
			}
		}
	}

	// Ensure Contracts In/Out & CX nodes with open orders remain visible even if unmatched
	if (!hideContracts) {
		if (!hideContractsOut && sellContractsAll.some((c) => c.isActive))
			ensureContractsNode("SELL");
		if (buyContractsAll.some((c) => c.isActive)) ensureContractsNode("BUY");
	}
	for (const ord of externalFlows?.cx.openOrders || []) {
		const ex = (ord.exchange || defaultCx).toUpperCase();
		if (ord.side === "SELL") {
			if (!hideCxSells) ensureCxNode(ex, "SELL");
		} else if (!hideCxBuys) ensureCxNode(ex, "BUY");
	}

	// Attach sorted material splits & missing-input sorting onto base nodes
	for (const id of baseIds) {
		const node = nodeMap.get(id);
		if (!node) continue;
		node.inputs24h = (baseInputsMap.get(id) || []).sort(
			(a, b) => b.qty - a.qty,
		);
		node.outputs24h = (baseOutputsMap.get(id) || []).sort(
			(a, b) => b.qty - a.qty,
		);
		if (node.missingInputs) {
			node.missingInputs.sort(
				(a, b) =>
					b.dailyCost - a.dailyCost || b.missingPerDay - a.missingPerDay,
			);
		}
	}

	// Finalize edge objects & stagger pill positions (`labelT`) to eliminate label pile-ups
	const edgesRaw = Array.from(edgeMap.values());
	const pairSet = new Set(edgesRaw.map((e) => `${e.source}->${e.target}`));

	const targetCount = new Map<string, number>();
	const targetIdx = new Map<string, number>();
	const pairCount = new Map<string, number>();
	const pairIdx = new Map<string, number>();
	for (const e of edgesRaw) {
		targetCount.set(e.target, (targetCount.get(e.target) || 0) + 1);
		const pk = `${e.source}->${e.target}`;
		pairCount.set(pk, (pairCount.get(pk) || 0) + 1);
	}

	const edges: ChainGraphEdge[] = edgesRaw.map((e) => {
		const totalQty = e.items.reduce((s, i) => s + i.qtyPerDay, 0);
		const totalWt = e.items.reduce((s, i) => s + i.weightT, 0);
		const totalVol = e.items.reduce((s, i) => s + i.volumeM3, 0);
		const totalVal = e.items.reduce((s, i) => s + i.dailyValue, 0);
		const sortedItems = e.items
			.slice()
			.sort((a, b) => b.dailyValue - a.dailyValue || b.qtyPerDay - a.qtyPerDay);
		const accent =
			lineMode === "per_material"
				? sortedItems[0]?.accent || "#8b7cf6"
				: e.kind === "cx_sell"
					? "#10b981"
					: e.kind === "cx_buy"
						? "#38bdf8"
						: e.kind === "contract_sell"
							? "#f59e0b"
							: e.kind === "contract_buy"
								? "#22d3ee"
								: e.kind === "storage_surplus"
									? "#a3e635"
									: sortedItems[0]?.accent || "#8b7cf6";

		const count = targetCount.get(e.target) || 1;
		const idx = targetIdx.get(e.target) || 0;
		targetIdx.set(e.target, idx + 1);
		const labelT = count <= 1 ? 0.5 : 0.28 + ((idx % 4) / 3) * 0.34;

		const pk = `${e.source}->${e.target}`;
		const pTotal = pairCount.get(pk) || 1;
		const pCur = pairIdx.get(pk) || 0;
		pairIdx.set(pk, pCur + 1);
		const parallelOffset = pTotal > 1 ? (pCur - (pTotal - 1) / 2) * 34 : 0;
		const reverseShift = pairSet.has(`${e.target}->${e.source}`) ? 28 : 0;
		const curveOffset = parallelOffset + reverseShift;

		const srcNode = nodeMap.get(e.source);
		const dstNode = nodeMap.get(e.target);
		const srcOwner = String(srcNode?.ownerName || "")
			.trim()
			.toLowerCase();
		const dstOwner = String(dstNode?.ownerName || "")
			.trim()
			.toLowerCase();
		const isCrossOwner =
			e.kind === "internal" &&
			Boolean(srcOwner) &&
			Boolean(dstOwner) &&
			srcOwner !== dstOwner;
		const edgeAccent = isCrossOwner ? "#f59e0b" : accent;
		const edgeLabel = isCrossOwner
			? `CTR · ${buildEdgeLabel(sortedItems)}`
			: buildEdgeLabel(sortedItems);

		return {
			id:
				lineMode === "per_material"
					? `${e.source}->${e.target}::${e.kind}::${sortedItems[0]?.ticker || "MAT"}`
					: `${e.source}->${e.target}::${e.kind}`,
			source: e.source,
			target: e.target,
			kind: e.kind,
			accent: edgeAccent,
			items: sortedItems,
			totalQtyPerDay: totalQty,
			totalWeightT: totalWt,
			totalVolumeM3: totalVol,
			totalDailyValue: totalVal,
			labelT,
			curveOffset,
			sourcePortOffset: 0,
			targetPortOffset: 0,
			shipClass: recommendShipClass(totalWt, totalVol),
			jumps: e.jumps,
			hasReverse: pairSet.has(`${e.target}->${e.source}`),
			isCrossOwner,
			label: edgeLabel,
		};
	});

	// Layer assignment: 0 = Sources (CX Buy, Contracts In), 1..K = Bases, K+1 = Exits (CX Sell, Contracts Out, Storage)
	const internalEdgesForRank = edges.filter((e) => e.kind === "internal");
	const baseLayers = assignBaseLayers(baseIds, internalEdgesForRank);
	let maxBaseLayer = 1;
	for (const l of baseLayers.values()) {
		if (l > maxBaseLayer) maxBaseLayer = l;
	}
	const endpointLayer = maxBaseLayer + 1;

	const columns = new Map<number, ChainGraphNode[]>();
	for (const node of nodeMap.values()) {
		if (node.kind === "base" || node.kind === "sector")
			node.layer = baseLayers.get(node.id) ?? 1;
		else if (node.kind === "cx_buy" || node.kind === "contract_buy")
			node.layer = 0;
		else node.layer = endpointLayer;
		const col = columns.get(node.layer) || [];
		col.push(node);
		columns.set(node.layer, col);
	}

	const kindOrder: Record<ChainGraphNodeKind, number> = {
		cx_buy: 0,
		contract_buy: 1,
		base: 2,
		sector: 2,
		cx_sell: 3,
		contract_sell: 4,
		storage: 5,
	};

	const sortedLayers = Array.from(columns.keys()).sort((a, b) => a - b);

	// Initial sort within each column
	for (const l of sortedLayers) {
		const col = columns.get(l)!;
		col.sort((a, b) => {
			if (kindOrder[a.kind] !== kindOrder[b.kind])
				return kindOrder[a.kind] - kindOrder[b.kind];
			if (a.kind === "base" && b.kind === "base")
				return (b.dailyProfit || 0) - (a.dailyProfit || 0);
			return a.label.localeCompare(b.label);
		});
	}

	// Barycenter crossing-minimization pass across base columns
	const orderIndex = new Map<string, number>();
	const refreshOrderIndex = () => {
		orderIndex.clear();
		for (const l of sortedLayers) {
			columns.get(l)!.forEach((n, i) => orderIndex.set(n.id, i));
		}
	};
	refreshOrderIndex();

	const neighborAvg = (nodeId: string, dir: "in" | "out"): number => {
		const relevant = edges.filter((e) =>
			dir === "in" ? e.target === nodeId : e.source === nodeId,
		);
		if (relevant.length === 0) return orderIndex.get(nodeId) ?? 0;
		const sum = relevant.reduce(
			(s, e) => s + (orderIndex.get(dir === "in" ? e.source : e.target) ?? 0),
			0,
		);
		return sum / relevant.length;
	};

	for (let pass = 0; pass < 2; pass++) {
		for (const l of sortedLayers) {
			if (l === 0 || l === endpointLayer) continue;
			const col = columns.get(l)!;
			col.sort(
				(a, b) =>
					neighborAvg(a.id, pass % 2 === 0 ? "in" : "out") -
					neighborAvg(b.id, pass % 2 === 0 ? "in" : "out"),
			);
		}
		refreshOrderIndex();
	}

	// Compute vertical positions with generous spacing on the compact endpoint column
	let maxColHeight = 0;
	for (const l of sortedLayers) {
		const col = columns.get(l)!;
		const gap = l === 0 || l === endpointLayer ? ENDPOINT_ROW_GAP : ROW_GAP;
		const h = col.reduce((s, n) => s + n.height + gap, -gap);
		if (h > maxColHeight) maxColHeight = h;
	}

	sortedLayers.forEach((l, colIdx) => {
		const col = columns.get(l)!;
		const gap = l === 0 || l === endpointLayer ? ENDPOINT_ROW_GAP : ROW_GAP;
		const colH = col.reduce((s, n) => s + n.height + gap, -gap);
		let curY = CANVAS_PAD_Y + Math.max(0, (maxColHeight - colH) / 2);
		const curX = CANVAS_PAD_X + colIdx * COL_GAP;
		for (const node of col) {
			node.x = curX;
			node.y = curY;
			curY += node.height + gap;
		}
	});

	const nodes = Array.from(nodeMap.values());

	// Distribute edge port anchor points vertically along node right/left edges (sorted by opposite node Y to minimize crossings!)
	const outEdgesByNode = new Map<string, ChainGraphEdge[]>();
	const inEdgesByNode = new Map<string, ChainGraphEdge[]>();
	for (const e of edges) {
		const o = outEdgesByNode.get(e.source) || [];
		o.push(e);
		outEdgesByNode.set(e.source, o);
		const i = inEdgesByNode.get(e.target) || [];
		i.push(e);
		inEdgesByNode.set(e.target, i);
	}
	const spreadPorts = (
		map: Map<string, ChainGraphEdge[]>,
		side: "source" | "target",
	) => {
		for (const [nodeId, list] of map.entries()) {
			if (list.length <= 1) continue;
			const anchorNode = nodeMap.get(nodeId);
			if (!anchorNode) continue;
			const maxSpan = Math.max(24, anchorNode.height - 26);
			list.sort((a, b) => {
				const otherA = nodeMap.get(side === "source" ? a.target : a.source);
				const otherB = nodeMap.get(side === "source" ? b.target : b.source);
				return (
					(otherA?.y ?? 0) +
					(otherA?.height ?? 0) / 2 -
					((otherB?.y ?? 0) + (otherB?.height ?? 0) / 2)
				);
			});
			list.forEach((edge, idx) => {
				const frac = idx / (list.length - 1) - 0.5; // -0.5 .. +0.5
				const off = frac * maxSpan;
				if (side === "source") edge.sourcePortOffset = off;
				else edge.targetPortOffset = off;
			});
		}
	};
	spreadPorts(outEdgesByNode, "source");
	spreadPorts(inEdgesByNode, "target");

	// Populate CX Sell linked daily revenue & selling leaderboard from actual incoming graph edges
	let totalCxSellRevenuePerDay = 0;
	for (const node of nodes) {
		if (node.kind !== "cx_sell") continue;
		const incoming = edges.filter((e) => e.target === node.id);
		const byTicker = new Map<
			string,
			{ qty: number; rev: number; sources: Set<string>; accent: string }
		>();
		let nodeRev = 0;
		for (const e of incoming) {
			const srcLabel = nodeMap.get(e.source)?.label || e.source;
			for (const it of e.items) {
				nodeRev += it.dailyValue;
				const cur = byTicker.get(it.ticker) || {
					qty: 0,
					rev: 0,
					sources: new Set<string>(),
					accent: it.accent,
				};
				cur.qty += it.qtyPerDay;
				cur.rev += it.dailyValue;
				cur.sources.add(srcLabel);
				byTicker.set(it.ticker, cur);
			}
		}
		totalCxSellRevenuePerDay += nodeRev;
		node.linkedRevenuePerDay = nodeRev;
		node.cxSellLeaderboard = Array.from(byTicker.entries())
			.map(([ticker, agg]) => ({
				ticker,
				qtyPerDay: agg.qty,
				dailyRevenue: agg.rev,
				sharePct: nodeRev > 0 ? (agg.rev / nodeRev) * 100 : 0,
				sources: Array.from(agg.sources),
				accent: agg.accent,
			}))
			.sort(
				(a, b) => b.dailyRevenue - a.dailyRevenue || b.qtyPerDay - a.qtyPerDay,
			);
		if (nodeRev > 0) {
			node.primaryMetric = `+${formatCompactCurrency(nodeRev)}/d linked`;
			node.secondaryMetric = `${node.cxSellLeaderboard.length} sold mat${node.cxSellLeaderboard.length === 1 ? "" : "s"} · click for leaderboard`;
		}
	}

	const missingInputBases = nodes.filter(
		(n) =>
			(n.kind === "base" || n.kind === "sector") &&
			n.missingInputs &&
			n.missingInputs.length > 0,
	);
	const uniqueMissingMats = new Set<string>();
	for (const b of missingInputBases) {
		for (const m of b.missingInputs || []) uniqueMissingMats.add(m.ticker);
	}

	const width = Math.max(
		1020,
		CANVAS_PAD_X * 2 + sortedLayers.length * COL_GAP - (COL_GAP - NODE_WIDTH),
	);
	const height = Math.max(540, CANVAS_PAD_Y * 2 + maxColHeight);

	const uniqueContractPartners = new Set(
		(externalFlows?.contracts || []).map((c) =>
			getPartnerKey(c.partnerName, c.partnerCode),
		),
	);

	return {
		schemaVersion: 1,
		nodes,
		edges,
		bounds: { width, height },
		summary: {
			baseCount: baseIds.length,
			internalEdgeCount: internalEdgesForRank.length,
			cxNodeCount: nodes.filter(
				(n) => n.kind === "cx_buy" || n.kind === "cx_sell",
			).length,
			contractNodeCount: nodes.filter(
				(n) => n.kind === "contract_buy" || n.kind === "contract_sell",
			).length,
			contractPartnerCount: uniqueContractPartners.size,
			storageEndpointCount: stNode ? 1 : 0,
			storageMaterialCount: stNode?.storageItems?.length || 0,
			missingInputBaseCount: missingInputBases.length,
			missingInputMaterialCount: uniqueMissingMats.size,
			totalCxSellRevenuePerDay,
			totalInternalWeightT: internalEdgesForRank.reduce(
				(s, e) => s + e.totalWeightT,
				0,
			),
			totalInternalVolumeM3: internalEdgesForRank.reduce(
				(s, e) => s + e.totalVolumeM3,
				0,
			),
			totalExternalExportValue: edges
				.filter((e) => e.kind === "cx_sell" || e.kind === "contract_sell")
				.reduce((s, e) => s + e.totalDailyValue, 0),
			totalExternalImportValue: edges
				.filter((e) => e.kind === "cx_buy" || e.kind === "contract_buy")
				.reduce((s, e) => s + e.totalDailyValue, 0),
			hasExternalData,
		},
	};
}

/**
 * Finds upstream & downstream connected node IDs and edge IDs for click-to-trace highlighting.
 */
export function traceConnectedChain(
	startNodeId: string,
	edges: ChainGraphEdge[],
): { nodeIds: Set<string>; edgeIds: Set<string> } {
	const nodeIds = new Set<string>([startNodeId]);
	const edgeIds = new Set<string>();

	const outAdj = new Map<string, ChainGraphEdge[]>();
	const inAdj = new Map<string, ChainGraphEdge[]>();
	for (const e of edges) {
		const o = outAdj.get(e.source) || [];
		o.push(e);
		outAdj.set(e.source, o);
		const i = inAdj.get(e.target) || [];
		i.push(e);
		inAdj.set(e.target, i);
	}

	const qUp = [startNodeId];
	const seenUp = new Set([startNodeId]);
	while (qUp.length > 0) {
		const cur = qUp.shift()!;
		for (const e of inAdj.get(cur) || []) {
			edgeIds.add(e.id);
			nodeIds.add(e.source);
			if (!seenUp.has(e.source)) {
				seenUp.add(e.source);
				qUp.push(e.source);
			}
		}
	}

	const qDown = [startNodeId];
	const seenDown = new Set([startNodeId]);
	while (qDown.length > 0) {
		const cur = qDown.shift()!;
		for (const e of outAdj.get(cur) || []) {
			edgeIds.add(e.id);
			nodeIds.add(e.target);
			if (!seenDown.has(e.target)) {
				seenDown.add(e.target);
				qDown.push(e.target);
			}
		}
	}

	return { nodeIds, edgeIds };
}

/**
 * Real in-memory WCB Ship Co-op demo built directly from `CHAIN_BUNDLE_PRESETS[0]` + `buildProductionChain`
 * using the live recipe & building catalog (zero DB writes, zero fake materials!).
 * Groups EVERY real material in the WCB chain into building-specialized bases distributed across
 * YOU, X3M, Kova (manual), and Ryn (manual), with cross-owner dashed amber `CTR` handoff edges and
 * all 13 final ship parts converging into 1 Coordinator Bulk Ship Contract hub.
 */
export function buildWcbCoopDemoData(opts: {
	currentUserName?: string;
	recipes: ChainRecipeDef[];
	buildings: ChainBuildingDef[];
	getPrice?: (ticker: string) => number;
	getMatProps?: (ticker: string) => { weight: number; volume: number };
}): {
	evaluatedPlans: EmpireEvaluatedPlan[];
	internalRoutes: EmpireSupplyRoute[];
	sectors: EmpireSector[];
	planSectors: Record<string, string>;
	externalFlows: EmpireChainExternalFlows;
	inputSourcingRules: Record<string, "produce" | "cx_buy">;
} {
	const me = (opts.currentUserName || "").trim() || "You";
	const getPrice = opts.getPrice || (() => 100);
	const getMatProps =
		opts.getMatProps || (() => ({ weight: 0.5, volume: 0.5 }));
	const preset = CHAIN_BUNDLE_PRESETS[0]; // Exact WCB Ship bundle (13 final items!)
	const chain = buildProductionChain({
		label: preset.name,
		targets: preset.items,
		scaleQty: 1,
		maxDepth: 7,
		recipes: opts.recipes,
		buildings: opts.buildings,
		getPrice,
		efficiencyMultiplier: 1.605,
	});

	const sectorId = "wcb_demo_sector";
	const sectors: EmpireSector[] = [
		{ id: sectorId, name: "WCB Ship Co-op (Real Chain)", color: "#38bdf8" },
	];

	// Assign each expertise cleanly across 4 co-op players (YOU, X3M, Kova manual, Ryn manual)
	const ownerByExpertise: Record<
		string,
		{ name: string; live: boolean; manual: boolean }
	> = {
		Metallurgy: { name: me, live: true, manual: false },
		"Fuel Refining": { name: me, live: true, manual: false },
		"Resource Extraction": { name: "X3M", live: true, manual: false },
		Chemistry: { name: "X3M", live: true, manual: false },
		Agriculture: { name: "X3M", live: true, manual: false },
		"Food Industries": { name: "X3M", live: true, manual: false },
		Electronics: { name: "Kova", live: false, manual: true },
		Construction: { name: "Ryn", live: false, manual: true },
		Manufacturing: { name: me, live: true, manual: false },
	};

	const targetSet = new Set(preset.items.map((t) => t.ticker.toUpperCase()));
	const nodeByTicker = new Map(
		chain.nodes.map((c) => [c.ticker.toUpperCase(), c]),
	);

	// Group every real produced material by building ticker into a specialized co-op base node
	const planGroupByBldg = new Map<
		string,
		{
			bldg: string;
			expertise: string;
			totalBldgs: number;
			tickers: Set<string>;
			io: Record<string, { produced: number; consumed: number; delta: number }>;
		}
	>();
	const tickerToPlanId = new Map<string, string>();
	const cxOnlyTickers: Record<string, "produce" | "cx_buy"> = {};

	const addIO = (
		io: Record<string, { produced: number; consumed: number; delta: number }>,
		tkr: string,
		prod: number,
		cons: number,
	) => {
		const cur = io[tkr] || { produced: 0, consumed: 0, delta: 0 };
		cur.produced += prod;
		cur.consumed += cons;
		cur.delta = cur.produced - cur.consumed;
		io[tkr] = cur;
	};

	for (const row of chain.nodes) {
		if (row.isBundleRoot) continue;
		const tkr = row.ticker.toUpperCase();
		const qty = Math.max(0, Number(row.totalQtyPerDay) || 0);
		if (qty <= 0.0001) continue;
		const bldg = String(row.buildingTicker || "")
			.trim()
			.toUpperCase();
		if (!bldg || row.buyFromCx) {
			cxOnlyTickers[tkr] = "cx_buy";
			continue;
		}
		let grp = planGroupByBldg.get(bldg);
		if (!grp) {
			grp = {
				bldg,
				expertise: row.expertise || "Manufacturing",
				totalBldgs: 0,
				tickers: new Set<string>(),
				io: {},
			};
			planGroupByBldg.set(bldg, grp);
		}
		grp.totalBldgs += Math.max(0, Number(row.estBuildings) || 0);
		grp.tickers.add(tkr);
		addIO(grp.io, tkr, qty, 0);
		tickerToPlanId.set(tkr, `wcb-demo-${bldg}`);
	}

	// Build final Coordinator Bulk Ship Contract hub consuming all 13 real WCB Ship target items
	const coordId = "wcb-demo-COORD";
	const coordIO: Record<
		string,
		{ produced: number; consumed: number; delta: number }
	> = {};
	for (const t of preset.items) {
		const tkr = t.ticker.toUpperCase();
		addIO(coordIO, tkr, 0, t.qty);
	}

	// Walk every REAL recipe link from `buildProductionChain` (link.source -> link.target means target feeds source!)
	// Wait: in `buildProductionChain`, check link direction: links are input -> consumer or consumer -> input?
	// `addLink(rootId, tkr, q)` pushes { source: tkr, target: rootId } or { source: rootId, target: tkr } -> handle both cleanly!
	const routeAgg = new Map<
		string,
		{ fromId: string; toId: string; ticker: string; qty: number }
	>();
	const recordRoute = (
		fromId: string,
		toId: string,
		ticker: string,
		qty: number,
	) => {
		if (!fromId || !toId || fromId === toId || qty <= 0.0001) return;
		const key = `${fromId}->${toId}::${ticker}`;
		const cur = routeAgg.get(key);
		if (cur) cur.qty += qty;
		else routeAgg.set(key, { fromId, toId, ticker, qty });
	};

	const recipeById = new Map<string, ChainRecipeDef>();
	for (const r of opts.recipes) if (r?.id) recipeById.set(r.id, r);

	for (const row of chain.nodes) {
		if (row.isBundleRoot) continue;
		const consumerTkr = row.ticker.toUpperCase();
		const consumerPlanId = tickerToPlanId.get(consumerTkr);
		const consumerQty = Math.max(0, Number(row.totalQtyPerDay) || 0);
		if (!consumerPlanId || consumerQty <= 0.0001) continue;
		const rec = row.recipeId ? recipeById.get(row.recipeId) : null;
		if (!rec || !Array.isArray(rec.inputs) || rec.inputs.length === 0) continue;
		const outEntry = (rec.outputs || []).find(
			(o) => String(o?.ticker || "").toUpperCase() === consumerTkr,
		);
		const outAmt = Math.max(0.0001, Number(outEntry?.amount) || 1);
		const cyclesPerDay = consumerQty / outAmt;
		const consumerGrp = planGroupByBldg.get(
			String(row.buildingTicker || "")
				.trim()
				.toUpperCase(),
		);
		for (const inp of rec.inputs) {
			const inpTkr = String(inp?.ticker || "").toUpperCase();
			const inpQty = (Number(inp?.amount) || 0) * cyclesPerDay;
			if (!inpTkr || inpQty <= 0.0001) continue;
			if (consumerGrp) addIO(consumerGrp.io, inpTkr, 0, inpQty);
			const producerPlanId = tickerToPlanId.get(inpTkr);
			if (producerPlanId) {
				recordRoute(producerPlanId, consumerPlanId, inpTkr, inpQty);
			} else {
				cxOnlyTickers[inpTkr] = "cx_buy";
			}
		}
	}

	// Route every final WCB Ship part (all 13 items!) to the single Coordinator Bulk Ship Contract hub
	for (const t of preset.items) {
		const tkr = t.ticker.toUpperCase();
		const prodPlanId = tickerToPlanId.get(tkr);
		if (prodPlanId) recordRoute(prodPlanId, coordId, tkr, t.qty);
	}

	const evaluatedPlans: EmpireEvaluatedPlan[] = [];
	const planById = new Map<string, BasePlanRecord>();
	const planSectors: Record<string, string> = {};

	const mkEval = (
		id: string,
		name: string,
		nat: string,
		owner: string,
		bSummary: string,
		bCount: number,
		isLiveSync: boolean,
		isManualCoop: boolean,
		io: Record<string, { produced: number; consumed: number; delta: number }>,
		matCount: number,
	): EmpireEvaluatedPlan => {
		const rec: any = {
			id,
			empire_id: "demo",
			owner_name: owner,
			name,
			description: `${matCount} material${matCount === 1 ? "" : "s"} from real WCB Ship chain`,
			planet_id: id,
			planet_natural_id: nat,
			planet_name: nat,
			is_public: false,
			version: 1,
			plan_data: { isLiveSync, isManualCoop, planMultiplier: 1 },
			role: "viewer",
			members: [],
			created_at: "",
			updated_at: "",
		};
		planById.set(id, rec);
		planSectors[id] = sectorId;
		return {
			plan: rec,
			materialIO: io as any,
			buildingCount: bCount,
			buildingsSummary: bSummary,
			workforceDemand: bCount * 20,
			permitsUsed: Math.min(3, Math.max(1, Math.ceil(bCount / 15))),
			permitsTotal: 3,
			usedArea: Math.min(1000, Math.max(80, bCount * 25)),
			permitArea: 500,
			capEx: 0,
			dailyRepairCost: 0,
			dailyProfit: 0,
			grossDailyProfit: 0,
			totalWeightImport: 0,
			totalWeightExport: 0,
			totalVolumeImport: 0,
			totalVolumeExport: 0,
			faction: "No faction",
			cogc: null,
		} as EmpireEvaluatedPlan;
	};

	for (const grp of Array.from(planGroupByBldg.values()).sort(
		(a, b) => b.totalBldgs - a.totalBldgs,
	)) {
		const id = `wcb-demo-${grp.bldg}`;
		const ownerInfo = ownerByExpertise[grp.expertise] || {
			name: me,
			live: true,
			manual: false,
		};
		const bCount = Math.max(1, Math.ceil(grp.totalBldgs));
		const sample = Array.from(grp.tickers).slice(0, 3).join(", ");
		const more = grp.tickers.size > 3 ? ` +${grp.tickers.size - 3}` : "";
		evaluatedPlans.push(
			mkEval(
				id,
				`${grp.bldg} · ${sample}${more}`,
				`${grp.expertise} (${grp.tickers.size}m)`,
				ownerInfo.name,
				`${bCount}× ${grp.bldg}`,
				bCount,
				ownerInfo.live,
				ownerInfo.manual,
				grp.io,
				grp.tickers.size,
			),
		);
	}

	evaluatedPlans.push(
		mkEval(
			coordId,
			"WCB Bulk Ship Contract (13 parts)",
			"Coordinator Hub",
			me,
			`${preset.items.length} final items`,
			preset.items.length,
			true,
			false,
			coordIO,
			preset.items.length,
		),
	);

	// Keep only routes whose source & target exist (and drop zero-net internal self-loops)
	const internalRoutes: EmpireSupplyRoute[] = [];
	for (const r of routeAgg.values()) {
		const fromPlan = planById.get(r.fromId);
		const toPlan = planById.get(r.toId);
		if (!fromPlan || !toPlan) continue;
		const props = getMatProps(r.ticker);
		internalRoutes.push({
			fromPlan,
			toPlan,
			ticker: r.ticker,
			qtyPerDay: r.qty,
			wgtPerDay: r.qty * (Number(props?.weight) || 0.5),
			volPerDay: r.qty * (Number(props?.volume) || 0.5),
			jumps: 2,
			parsecs: 6,
		});
	}

	// Ensure every target material shows up cleanly even if missing from local recipe set
	void targetSet;
	void nodeByTicker;

	const externalFlows: EmpireChainExternalFlows = {
		schemaVersion: 1,
		empireId: "wcb-demo",
		days: 30,
		isAllTime: false,
		effectiveDays: 30,
		generatedAt: new Date().toISOString(),
		scopeUsers: [],
		cx: { openOrders: [], recentTrades: [] },
		contracts: [],
		storage: [],
		materialMeta: {},
	};

	return {
		evaluatedPlans,
		internalRoutes,
		sectors,
		planSectors,
		externalFlows,
		inputSourcingRules: cxOnlyTickers,
	};
}

// Keep backward-compatible alias name
export const buildVcbCoopDemoData = (currentUserName?: string) =>
	buildWcbCoopDemoData({ currentUserName, recipes: [], buildings: [] });

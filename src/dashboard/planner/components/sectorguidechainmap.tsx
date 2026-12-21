import React, {
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import {
	Box,
	Button,
	Chip,
	Dialog,
	DialogActions,
	DialogContent,
	DialogTitle,
	Paper,
	TextField,
	ToggleButton,
	ToggleButtonGroup,
	Tooltip,
	Typography,
} from "@mui/material";
import {
	Add as AddIcon,
	Close as CloseIcon,
	Public as PublicIcon,
} from "@mui/icons-material";
import {
	computeUnusedGuideTickers,
	evaluateCxMarketSupport,
	type ChainRecipeDef,
	type CxLiquidityEntry,
	type CxSupportCheck,
	type DepthLayer,
	type DepthLayerItem,
} from "../productionChainBuilder";
import type { GuideCoopAssignment } from "../types";
import { searchPlannerUsersApi, type UserSearchResult } from "../api";

export interface GuidePlanRef {
	id: string;
	name: string;
	planetNaturalId?: string | null;
	amount: number;
	building: string;
	inSector: boolean;
	ownerName?: string;
	isLiveSync?: boolean;
	isShared?: boolean;
	isManualCoop?: boolean;
}

export interface GuideFitPlanRef {
	planId: string;
	planName: string;
	permitsNeeded: number;
	freeInTier: number;
	relation: string;
}

export type GuideSourcingMode = "produce" | "cx" | "contract";

export interface GuideMaterialSourcing {
	mode: GuideSourcingMode;
	partners: string[];
	shortfallMode?: "none" | "cx" | "contract";
	shortfallPartner?: string;
}

export interface ExtAssumedInfo {
	factor: number;
	dailyPerBldg: number;
	baseDaily: number;
	effPct: number;
	source: "planned" | "p90" | "default";
}

export interface AvailableLivePlanRef {
	id: string;
	name: string;
	ownerName: string;
	planetNaturalId?: string | null;
	isLiveSync?: boolean;
	inSector?: boolean;
	buildingCounts: Record<string, number>;
	outputTickers: string[];
}

export interface SectorPlanFitRef {
	id: string;
	name: string;
	planetNaturalId?: string | null;
	usedArea: number;
	tierCap: number;
	utilPct: number;
	permitLevel: number;
	state: "underfit" | "optimal" | "overfit";
}

export interface SectorGuideChainMapProps {
	layers: DepthLayer[];
	/** Keyed by `"BLDG:TICKER"` -> planned building count in sector. */
	plannedByBuildingTicker: Record<string, number>;
	/** Actual daily production per ticker summed across the sector's linked/assigned plans. */
	actualDailyByTicker?: Record<string, number>;
	/** Maximum daily production per ticker at 100% WF satisfaction across the sector's plans. */
	maxLiveDailyByTicker?: Record<string, number>;
	/** Tickers marked Buy-from-CX in the guide's buyList. */
	buyCxTickers: string[];
	/** Per-ticker sourcing overrides (`produce` | `cx` | `contract` with multiple partners). */
	sourcingByTicker?: Record<string, GuideMaterialSourcing>;
	onSetSourcing?: (ticker: string, next: GuideMaterialSourcing) => void;
	/** Optional full recipe catalog + per-ticker recipe overrides (e.g. switch SIO from AML -> EXT!). */
	recipes?: ChainRecipeDef[];
	selectedRecipeByTicker?: Record<string, string>;
	onSetRecipe?: (ticker: string, recipeId: string | null) => void;
	/** Realistic extraction assumptions (planned planet factor or P90 galaxy deposit) keyed by uppercase ticker. */
	extAssumedInfoByTicker?: Record<string, ExtAssumedInfo>;
	/** Live CX market liquidity telemetry keyed by uppercase ticker (used to check CX Buy items). */
	cxLiquidityByTicker?: Record<string, CxLiquidityEntry>;
	/** Co-op player assignments (both LIVE-linked PUNoted plans and MANUAL name/code entries). */
	coopAssignments?: GuideCoopAssignment[];
	onAddCoopAssignment?: (a: GuideCoopAssignment) => void;
	onUpdateCoopAssignment?: (
		id: string,
		patch: Partial<GuideCoopAssignment>,
	) => void;
	onDeleteCoopAssignment?: (id: string) => void;
	/** Opens the full Create Plan Builder preloaded for a non-registered manual co-op player. */
	onCreateManualPlan?: (item: DepthLayerItem) => void;
	currentUserId?: string;
	currentUserName?: string;
	sectorMembers?: Array<{
		accountid: string;
		displayname?: string;
		username?: string;
		companycode?: string;
	}>;
	onRespondSlot?: (
		slotId: string,
		action: "accept" | "reject",
		planId?: string,
		planName?: string,
		amount?: number,
	) => void;
	availableLivePlans?: AvailableLivePlanRef[];
	sectorPlanFitSummary?: SectorPlanFitRef[];
	onOpenChainBuilder?: () => void;
	/** Fill available parent height cleanly (for fullscreen mode). */
	fullHeight?: boolean;
	/** Plans producing each ticker (keyed by uppercase ticker). */
	plansByTicker: Record<string, GuidePlanRef[]>;
	/** Function returning existing plans that can absorb this item to save permits. */
	findFitPlans: (item: DepthLayerItem, neededArea: number) => GuideFitPlanRef[];
	/** Building area map for estimating remaining area. */
	bldgAreaMap: Map<string, number>;
	canEdit: boolean;
	onFindPlanets: (item: DepthLayerItem) => void;
	onCreatePlan: (item: DepthLayerItem) => void;
	onOpenPlan: (planId: string) => void;
}

type NodeStatus = "done" | "partial" | "missing" | "cx" | "contract" | "unused";
type StatusFilter =
	| "all"
	| "missing"
	| "partial"
	| "done"
	| "cx"
	| "contract"
	| "unused";

const NODE_W = 210;
const NODE_H = 64;
const COL_GAP = 88;
const ROW_GAP = 14;
const PAD_X = 32;
const PAD_Y = 42;

const STATUS_STYLE: Record<
	NodeStatus,
	{
		border: string;
		bg: string;
		badgeBg: string;
		badgeColor: string;
		label: string;
	}
> = {
	done: {
		border: "#22c55e",
		bg: "rgba(22,163,74,0.14)",
		badgeBg: "rgba(34,197,94,0.22)",
		badgeColor: "#86efac",
		label: "PLANNED",
	},
	partial: {
		border: "#f59e0b",
		bg: "rgba(245,158,11,0.12)",
		badgeBg: "rgba(245,158,11,0.24)",
		badgeColor: "#fcd34d",
		label: "PARTIAL",
	},
	missing: {
		border: "rgba(248,113,113,0.65)",
		bg: "rgba(15,23,42,0.88)",
		badgeBg: "rgba(239,68,68,0.22)",
		badgeColor: "#fca5a5",
		label: "MISSING",
	},
	cx: {
		border: "#38bdf8",
		bg: "rgba(14,165,233,0.1)",
		badgeBg: "rgba(56,189,248,0.2)",
		badgeColor: "#7dd3fc",
		label: "CX BUY",
	},
	contract: {
		border: "#a78bfa",
		bg: "rgba(139,92,246,0.12)",
		badgeBg: "rgba(167,139,250,0.24)",
		badgeColor: "#ddd6fe",
		label: "CONTRACT",
	},
	unused: {
		border: "rgba(100,116,139,0.45)",
		bg: "rgba(15,23,42,0.42)",
		badgeBg: "rgba(100,116,139,0.2)",
		badgeColor: "#94a3b8",
		label: "UNUSED",
	},
};

export const SectorGuideChainMap: React.FC<SectorGuideChainMapProps> = ({
	layers,
	plannedByBuildingTicker,
	actualDailyByTicker = {},
	maxLiveDailyByTicker = {},
	buyCxTickers = [],
	sourcingByTicker = {},
	onSetSourcing,
	recipes = [],
	selectedRecipeByTicker = {},
	onSetRecipe,
	extAssumedInfoByTicker = {},
	cxLiquidityByTicker = {},
	coopAssignments = [],
	onAddCoopAssignment,
	onUpdateCoopAssignment,
	onDeleteCoopAssignment,
	onCreateManualPlan,
	currentUserId,
	currentUserName,
	sectorMembers = [],
	onRespondSlot,
	availableLivePlans = [],
	sectorPlanFitSummary = [],
	onOpenChainBuilder,
	fullHeight = false,
	plansByTicker = {},
	findFitPlans = () => [],
	bldgAreaMap = new Map(),
	canEdit,
	onFindPlanets,
	onCreatePlan,
	onOpenPlan,
}) => {
	const [selectedTicker, setSelectedTicker] = useState<string | null>(null);
	const [hoveredTicker, setHoveredTicker] = useState<string | null>(null);
	const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
	const [search, setSearch] = useState<string>("");
	const [partnerDraft, setPartnerDraft] = useState<string>("");
	const [playerFilter, setPlayerFilter] = useState<string>("all"); // "all" | "unassigned" | lowercase playerCode
	const [coopModal, setCoopModal] = useState<"live" | "slot" | null>(null);
	const [acceptingSlot, setAcceptingSlot] = useState<{
		id: string;
		ticker: string;
		building: string;
		amount: number;
	} | null>(null);
	const [slotQuery, setSlotQuery] = useState("");
	const [slotResults, setSlotResults] = useState<UserSearchResult[]>([]);
	const [slotTargetUser, setSlotTargetUser] = useState<{
		accountid: string;
		name: string;
		code: string;
	} | null>(null);
	const [slotAmount, setSlotAmount] = useState<number>(1);
	useEffect(() => {
		if (coopModal !== "slot" || slotQuery.trim().length < 2) {
			setSlotResults([]);
			return;
		}
		let cancelled = false;
		const timer = setTimeout(() => {
			searchPlannerUsersApi(slotQuery)
				.then((rows) => {
					if (!cancelled) setSlotResults(rows);
				})
				.catch(() => {
					if (!cancelled) setSlotResults([]);
				});
		}, 200);
		return () => {
			cancelled = true;
			clearTimeout(timer);
		};
	}, [coopModal, slotQuery]);
	const [camera, setCamera] = useState({ x: 0, y: 0, zoom: 1 });
	const [isPanning, setIsPanning] = useState(false);
	const [canvasEl, setCanvasEl] = useState<HTMLDivElement | null>(null);
	const svgRef = useRef<SVGSVGElement | null>(null);
	const cameraRef = useRef(camera);
	cameraRef.current = camera;
	const dragRef = useRef<{
		startX: number;
		startY: number;
		origX: number;
		origY: number;
		moved: boolean;
	} | null>(null);

	const buyCxSet = useMemo(
		() => new Set(buyCxTickers.map((t) => t.toUpperCase())),
		[buyCxTickers],
	);

	// Structural layout independent of planned/CX/contract status so node positions stay stable across status updates
	const layout = useMemo(() => {
		const itemByTicker = new Map<string, DepthLayerItem>();
		const outAdj = new Map<string, string[]>(); // item -> its inputs (left)
		const inAdj = new Map<string, string[]>(); // input -> items that use it (right)

		for (const layer of layers) {
			for (const it of layer.items) {
				itemByTicker.set(it.ticker.toUpperCase(), it);
			}
		}

		const links: Array<{ id: string; from: string; to: string }> = [];
		for (const it of itemByTicker.values()) {
			const dst = it.ticker.toUpperCase();
			for (const inpRaw of it.deeperInputs || []) {
				const src = inpRaw.toUpperCase();
				if (!itemByTicker.has(src) || src === dst) continue;
				links.push({ id: `${src}->${dst}`, from: src, to: dst });
				const outs = outAdj.get(dst) || [];
				if (!outs.includes(src)) outs.push(src);
				outAdj.set(dst, outs);
				const ins = inAdj.get(src) || [];
				if (!ins.includes(dst)) ins.push(dst);
				inAdj.set(src, ins);
			}
		}

		// Right-aligned topological column placement (final outputs rightmost, prerequisites placed left of their earliest consumer)
		const distCache = new Map<string, number>();
		const visiting = new Set<string>();
		const getDistFromRight = (tkr: string): number => {
			if (distCache.has(tkr)) return distCache.get(tkr)!;
			if (visiting.has(tkr)) return 0;
			visiting.add(tkr);
			const consumers = inAdj.get(tkr) || [];
			let maxC = -1;
			for (const c of consumers) {
				const d = getDistFromRight(c);
				if (d > maxC) maxC = d;
			}
			visiting.delete(tkr);
			const dist = maxC >= 0 ? maxC + 1 : 0;
			distCache.set(tkr, dist);
			return dist;
		};

		let maxDist = 0;
		for (const tkr of itemByTicker.keys()) {
			const d = getDistFromRight(tkr);
			if (d > maxDist) maxDist = d;
		}

		const numCols = maxDist + 1;
		const cols: string[][] = Array.from({ length: numCols }, () => []);
		for (const tkr of itemByTicker.keys()) {
			const colIdx = maxDist - (distCache.get(tkr) || 0);
			cols[colIdx].push(tkr);
		}
		// Stable alphabetical/building initial ordering inside every column
		for (const col of cols) {
			col.sort((a, b) => {
				const ia = itemByTicker.get(a)!;
				const ib = itemByTicker.get(b)!;
				if (ib.bldgs !== ia.bldgs) return ib.bldgs - ia.bldgs;
				return a.localeCompare(b);
			});
		}

		// Barycenter crossing reduction (4 forward+backward sweeps) to align connected nodes horizontally
		const orderIndex = new Map<string, number>();
		const refreshIndex = () => {
			for (const col of cols) {
				col.forEach((t, i) => orderIndex.set(t, i));
			}
		};
		refreshIndex();

		for (let sweep = 0; sweep < 4; sweep++) {
			// Forward sweep (left -> right): align each node with average index of its inputs
			for (let c = 1; c < numCols; c++) {
				const weights = new Map<string, number>();
				cols[c].forEach((t, i) => {
					const inputs = outAdj.get(t) || [];
					if (inputs.length === 0) {
						weights.set(t, i);
					} else {
						const avg =
							inputs.reduce((s, inp) => s + (orderIndex.get(inp) ?? i), 0) /
							inputs.length;
						weights.set(t, avg);
					}
				});
				cols[c].sort(
					(a, b) =>
						(weights.get(a) ?? 0) - (weights.get(b) ?? 0) || a.localeCompare(b),
				);
				cols[c].forEach((t, i) => orderIndex.set(t, i));
			}
			// Backward sweep (right -> left): align each node with average index of its consumers
			for (let c = numCols - 2; c >= 0; c--) {
				const weights = new Map<string, number>();
				cols[c].forEach((t, i) => {
					const consumers = inAdj.get(t) || [];
					if (consumers.length === 0) {
						weights.set(t, i);
					} else {
						const avg =
							consumers.reduce((s, dst) => s + (orderIndex.get(dst) ?? i), 0) /
							consumers.length;
						weights.set(t, avg);
					}
				});
				cols[c].sort(
					(a, b) =>
						(weights.get(a) ?? 0) - (weights.get(b) ?? 0) || a.localeCompare(b),
				);
				cols[c].forEach((t, i) => orderIndex.set(t, i));
			}
		}

		// Vertically center EVERY column around the graph's middle axis (just like benten.space — zero bottom cliff!)
		const maxColLen = Math.max(1, ...cols.map((c) => c.length));
		const contentH = maxColLen * NODE_H + Math.max(0, maxColLen - 1) * ROW_GAP;
		const totalH = Math.max(460, PAD_Y * 2 + contentH);
		const centerY = PAD_Y + contentH / 2;

		const posByTicker = new Map<string, { x: number; y: number }>();
		const colMeta: Array<{
			x: number;
			label: string;
			count: number;
			depth: number;
		}> = [];
		cols.forEach((col, colIdx) => {
			if (col.length === 0) return;
			const x = PAD_X + colIdx * (NODE_W + COL_GAP);
			const colH = col.length * NODE_H + Math.max(0, col.length - 1) * ROW_GAP;
			const startY = centerY - colH / 2;
			colMeta.push({
				x,
				depth: colIdx,
				count: col.length,
				label:
					colIdx === 0
						? "Basic / Raw"
						: colIdx === numCols - 1
							? "Final Outputs"
							: `Step ${colIdx + 1}`,
			});
			col.forEach((tkr, rowIdx) => {
				posByTicker.set(tkr, { x, y: startY + rowIdx * (NODE_H + ROW_GAP) });
			});
		});

		const totalW = Math.max(
			760,
			PAD_X * 2 + numCols * NODE_W + Math.max(0, numCols - 1) * COL_GAP,
		);
		return {
			itemByTicker,
			outAdj,
			inAdj,
			links,
			posByTicker,
			colMeta,
			bounds: { width: totalW, height: totalH },
		};
	}, [layers]);

	// Map live plans by id so LIVE co-op assignments always reflect real building counts
	const livePlanById = useMemo(() => {
		const map = new Map<string, AvailableLivePlanRef>();
		for (const p of availableLivePlans) map.set(p.id, p);
		return map;
	}, [availableLivePlans]);

	const resolvedCoopByTicker = useMemo(() => {
		const map = new Map<
			string,
			Array<
				GuideCoopAssignment & {
					resolvedAmount: number;
					alreadyInSectorPlan: boolean;
					planetNaturalId?: string | null;
					isLiveSync?: boolean;
				}
			>
		>();
		for (const a of coopAssignments) {
			const tkr = a.ticker.toUpperCase();
			const linked =
				a.mode === "live" && a.planId ? livePlanById.get(a.planId) : undefined;
			const targetBldg = a.building.toUpperCase();
			let resolvedAmount = Math.max(0, Math.floor(Number(a.amount) || 0));
			let resolvedBldg = targetBldg;
			if (linked) {
				const exactCnt = Math.floor(
					Number(linked.buildingCounts[targetBldg]) || 0,
				);
				if (exactCnt > 0) {
					resolvedAmount = exactCnt;
				} else if (["EXT", "RIG", "COL"].includes(targetBldg)) {
					// Match any extraction building (e.g. guide node says EXT while live base runs RIG or COL)
					for (const alt of ["RIG", "COL", "EXT"]) {
						const altCnt = Math.floor(Number(linked.buildingCounts[alt]) || 0);
						if (altCnt > 0) {
							resolvedAmount = altCnt;
							resolvedBldg = alt;
							break;
						}
					}
				}
			}
			const entry = {
				...a,
				building: resolvedBldg,
				resolvedAmount,
				alreadyInSectorPlan: Boolean(linked?.inSector),
				planetNaturalId: linked?.planetNaturalId,
				isLiveSync: linked?.isLiveSync,
			};
			const arr = map.get(tkr);
			if (arr) arr.push(entry);
			else map.set(tkr, [entry]);
		}
		return map;
	}, [coopAssignments, livePlanById]);

	const PLAYER_COLORS = [
		"#38bdf8",
		"#a78bfa",
		"#34d399",
		"#fbbf24",
		"#fb7185",
		"#2dd4bf",
	];
	const coopPlayers = useMemo(() => {
		const m = new Map<
			string,
			{
				code: string;
				name: string;
				mode: "live" | "manual" | "slot";
				color: string;
				count: number;
				bldgs: number;
				tickers: Set<string>;
			}
		>();
		for (const list of resolvedCoopByTicker.values()) {
			for (const a of list) {
				const key = a.playerCode.toLowerCase();
				let p = m.get(key);
				if (!p) {
					p = {
						code: a.playerCode,
						name: a.playerName,
						mode: a.mode,
						color: PLAYER_COLORS[m.size % PLAYER_COLORS.length],
						count: 0,
						bldgs: 0,
						tickers: new Set<string>(),
					};
					m.set(key, p);
				}
				if (a.mode === "live") p.mode = "live";
				p.count += 1;
				p.bldgs += a.resolvedAmount;
				p.tickers.add(a.ticker.toUpperCase());
			}
		}
		return Array.from(m.values());
	}, [resolvedCoopByTicker]);

	const playerColorByCode = useMemo(() => {
		const m = new Map<string, string>();
		for (const p of coopPlayers) m.set(p.code.toLowerCase(), p.color);
		return m;
	}, [coopPlayers]);

	// Status overlay: computes colors, badges, and progress without changing node positions
	const statusState = useMemo(() => {
		const statusByTicker = new Map<string, NodeStatus>();
		const haveByTicker = new Map<string, number>();
		const needByTicker = new Map<string, number>();
		const cxCheckByTicker = new Map<string, CxSupportCheck>();
		const counts = {
			all: 0,
			done: 0,
			partial: 0,
			missing: 0,
			cx: 0,
			contract: 0,
			unused: 0,
		};

		const externalTickers: string[] = [];
		for (const tkr of layout.itemByTicker.keys()) {
			const overrideMode = sourcingByTicker[tkr]?.mode;
			if (
				overrideMode === "cx" ||
				overrideMode === "contract" ||
				(overrideMode !== "produce" && buyCxSet.has(tkr))
			) {
				externalTickers.push(tkr);
			}
		}
		const unusedSet = computeUnusedGuideTickers(layers, externalTickers);

		const cxList: Array<{
			ticker: string;
			qtyPerDay: number;
			check: CxSupportCheck;
		}> = [];
		const contractList: Array<{
			ticker: string;
			qtyPerDay: number;
			partners: string[];
		}> = [];
		let totalCxDailyCost = 0;

		for (const [tkr, it] of layout.itemByTicker.entries()) {
			const bKey = it.building.toUpperCase();
			let baseHave = Math.floor(
				Number(plannedByBuildingTicker[`${bKey}:${tkr}`]) || 0,
			);
			if (["EXT", "RIG", "COL", "EXTRACT"].includes(bKey)) {
				// Live extraction plans may use COL (gas) or RIG (liquid) even when the guide node says EXT
				baseHave =
					Math.floor(Number(plannedByBuildingTicker[`EXT:${tkr}`]) || 0) +
					Math.floor(Number(plannedByBuildingTicker[`RIG:${tkr}`]) || 0) +
					Math.floor(Number(plannedByBuildingTicker[`COL:${tkr}`]) || 0);
			}
			// Live plans linked via coopAssignments are already counted in summarizeSectorPlanned(secPlans),
			// so only add legacy manual (plan-less) entries here to avoid double-counting (e.g. 22 + 29 = 50 REF!).
			const coopExtra = (resolvedCoopByTicker.get(tkr) || [])
				.filter((a) => a.mode === "manual" && !a.planId)
				.reduce((s, a) => s + a.resolvedAmount, 0);
			const have = baseHave + coopExtra;
			const need = Math.max(1, Math.ceil(it.bldgs));
			haveByTicker.set(tkr, have);
			needByTicker.set(tkr, need);
			const overrideMode = sourcingByTicker[tkr]?.mode;
			const status: NodeStatus = unusedSet.has(tkr)
				? "unused"
				: overrideMode === "contract"
					? "contract"
					: overrideMode === "cx"
						? "cx"
						: have >= need
							? "done"
							: have > 0
								? "partial"
								: buyCxSet.has(tkr)
									? "cx"
									: "missing";
			statusByTicker.set(tkr, status);
			counts.all++;
			counts[status]++;
			if (status === "cx") {
				const check = evaluateCxMarketSupport(
					tkr,
					it.qtyPerDay,
					cxLiquidityByTicker,
				);
				cxCheckByTicker.set(tkr, check);
				cxList.push({ ticker: tkr, qtyPerDay: it.qtyPerDay, check });
				if (check.dailyCost) totalCxDailyCost += check.dailyCost;
			} else if (status === "contract") {
				contractList.push({
					ticker: tkr,
					qtyPerDay: it.qtyPerDay,
					partners: sourcingByTicker[tkr]?.partners || [],
				});
			}
		}
		const rank: Record<string, number> = {
			unsupported: 0,
			tight: 1,
			unknown: 2,
			supported: 3,
		};
		cxList.sort(
			(a, b) =>
				(rank[a.check.status] ?? 4) - (rank[b.check.status] ?? 4) ||
				b.qtyPerDay - a.qtyPerDay,
		);
		contractList.sort(
			(a, b) =>
				Number(a.partners.length > 0) - Number(b.partners.length > 0) ||
				b.qtyPerDay - a.qtyPerDay,
		);
		return {
			statusByTicker,
			haveByTicker,
			needByTicker,
			cxCheckByTicker,
			cxList,
			contractList,
			totalCxDailyCost,
			counts,
		};
	}, [
		layers,
		layout.itemByTicker,
		plannedByBuildingTicker,
		resolvedCoopByTicker,
		buyCxSet,
		sourcingByTicker,
		cxLiquidityByTicker,
	]);

	const fmtNum = (n?: number): string => {
		if (n == null || !Number.isFinite(n)) return "—";
		if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
		if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
		return `${Math.round(n)}`;
	};
	const fmtCost = (n?: number): string =>
		n != null && Number.isFinite(n) && n > 0 ? `$${fmtNum(n)}/d` : "—";
	const cxBadge = (
		st: CxSupportCheck["status"],
	): { label: string; color: string; bg: string } =>
		st === "supported"
			? { label: "OK", color: "#86efac", bg: "rgba(34,197,94,0.2)" }
			: st === "tight"
				? { label: "TIGHT", color: "#fcd34d", bg: "rgba(245,158,11,0.22)" }
				: st === "unsupported"
					? { label: "LOW", color: "#fca5a5", bg: "rgba(239,68,68,0.24)" }
					: { label: "?", color: "#94a3b8", bg: "rgba(100,116,139,0.22)" };

	const graph = { ...layout, ...statusState };

	// Fit canvas nicely whenever layers change
	const fitView = useCallback(() => {
		if (!canvasEl) {
			setCamera({ x: 0, y: 0, zoom: 1 });
			return;
		}
		const rect = canvasEl.getBoundingClientRect();
		const cw = Math.max(300, rect.width);
		const ch = Math.max(260, rect.height);
		const zx = cw / graph.bounds.width;
		const zy = ch / graph.bounds.height;
		const zoom = Math.max(0.32, Math.min(1.05, Math.min(zx, zy) * 0.94));
		setCamera({
			x: Math.max(0, (cw - graph.bounds.width * zoom) / 2),
			y: 8,
			zoom,
		});
	}, [canvasEl, graph.bounds.width, graph.bounds.height]);

	useEffect(() => {
		fitView();
	}, [fitView]);

	// Attach non-passive wheel zoom via callback-ref state (required inside MUI Dialog portals)
	useEffect(() => {
		if (!canvasEl) return;
		const onWheel = (e: WheelEvent) => {
			e.preventDefault();
			e.stopPropagation();
			const rect = canvasEl.getBoundingClientRect();
			const mx = e.clientX - rect.left;
			const my = e.clientY - rect.top;
			const cur = cameraRef.current;
			const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
			const nextZoom = Math.max(0.25, Math.min(2.2, cur.zoom * factor));
			const worldX = (mx - cur.x) / cur.zoom;
			const worldY = (my - cur.y) / cur.zoom;
			setCamera({
				x: mx - worldX * nextZoom,
				y: my - worldY * nextZoom,
				zoom: nextZoom,
			});
		};
		canvasEl.addEventListener("wheel", onWheel, { passive: false });
		return () => canvasEl.removeEventListener("wheel", onWheel);
	}, [canvasEl]);

	const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
		if (e.button !== 0) return;
		dragRef.current = {
			startX: e.clientX,
			startY: e.clientY,
			origX: cameraRef.current.x,
			origY: cameraRef.current.y,
			moved: false,
		};
		setIsPanning(true);
		try {
			svgRef.current?.setPointerCapture(e.pointerId);
		} catch {}
	};

	const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
		const drag = dragRef.current;
		if (!drag) return;
		const dx = e.clientX - drag.startX;
		const dy = e.clientY - drag.startY;
		if (Math.abs(dx) > 3 || Math.abs(dy) > 3) drag.moved = true;
		setCamera((prev) => ({ ...prev, x: drag.origX + dx, y: drag.origY + dy }));
	};

	const handlePointerUp = () => {
		if (dragRef.current && !dragRef.current.moved) {
			// Clean click on empty canvas clears pin
			setSelectedTicker(null);
		}
		dragRef.current = null;
		setIsPanning(false);
	};

	const focusTicker = hoveredTicker || selectedTicker;
	const connectedSet = useMemo(() => {
		if (!focusTicker) return null;
		const set = new Set<string>([focusTicker]);
		for (const inp of graph.outAdj.get(focusTicker) || []) set.add(inp);
		for (const out of graph.inAdj.get(focusTicker) || []) set.add(out);
		return set;
	}, [focusTicker, graph.outAdj, graph.inAdj]);

	const q = search.trim().toUpperCase();
	const matchesFilter = (tkr: string): boolean => {
		const status = graph.statusByTicker.get(tkr) || "missing";
		if (statusFilter !== "all" && status !== statusFilter) return false;
		if (playerFilter !== "all") {
			const assigned = resolvedCoopByTicker.get(tkr) || [];
			if (playerFilter === "unassigned") {
				const hasPlan = (plansByTicker[tkr] || []).some((p) => p.inSector);
				if (assigned.length > 0 || hasPlan) return false;
			} else if (
				!assigned.some((a) => a.playerCode.toLowerCase() === playerFilter)
			) {
				return false;
			}
		}
		if (q) {
			const it = graph.itemByTicker.get(tkr);
			if (
				!tkr.includes(q) &&
				!String(it?.building || "")
					.toUpperCase()
					.includes(q)
			)
				return false;
		}
		return true;
	};

	const selectedItem = selectedTicker
		? graph.itemByTicker.get(selectedTicker) || null
		: null;
	const selectedStatus = selectedTicker
		? graph.statusByTicker.get(selectedTicker) || "missing"
		: "missing";
	const selectedHave = selectedTicker
		? graph.haveByTicker.get(selectedTicker) || 0
		: 0;
	const selectedNeed = selectedTicker
		? graph.needByTicker.get(selectedTicker) || 1
		: 1;
	const selectedRemaining = Math.max(0, selectedNeed - selectedHave);
	const selectedArea = selectedItem
		? Math.max(
				bldgAreaMap.get(selectedItem.building.toUpperCase()) || 20,
				selectedRemaining *
					(bldgAreaMap.get(selectedItem.building.toUpperCase()) || 20),
			)
		: 0;
	const selectedPlans = selectedTicker
		? plansByTicker[selectedTicker] || []
		: [];
	const selectedFitPlans =
		selectedItem && selectedRemaining > 0
			? findFitPlans(selectedItem, selectedArea)
			: [];
	const selectedRecipes = useMemo(() => {
		if (!selectedItem || recipes.length === 0) return [];
		const tkr = selectedItem.ticker.toUpperCase();
		const seenIds = new Set<string>();
		const seenSigs = new Set<string>();
		const unique: ChainRecipeDef[] = [];
		for (const r of recipes) {
			if (!Array.isArray(r.outputs)) continue;
			if (!r.outputs.some((o) => String(o?.ticker || "").toUpperCase() === tkr))
				continue;
			const rid = String(r.id || "");
			if (rid && seenIds.has(rid)) continue;
			const bldg = String(
				r.madeIn || r.buildingTicker || r.building || "",
			).toUpperCase();
			const inSig = (r.inputs || [])
				.map((i) => `${String(i.ticker || "").toUpperCase()}:${i.amount}`)
				.sort()
				.join(",");
			const outSig = (r.outputs || [])
				.map((o) => `${String(o.ticker || "").toUpperCase()}:${o.amount}`)
				.sort()
				.join(",");
			const sig = `${bldg}|${inSig}=>${outSig}`;
			if (seenSigs.has(sig)) continue;
			if (rid) seenIds.add(rid);
			seenSigs.add(sig);
			unique.push(r);
		}
		return unique.sort((a, b) => {
			const aExt = String(a.id || "")
				.toLowerCase()
				.startsWith("ext-")
				? 0
				: 1;
			const bExt = String(b.id || "")
				.toLowerCase()
				.startsWith("ext-")
				? 0
				: 1;
			if (aExt !== bExt) return aExt - bExt;
			return (a.inputs?.length || 0) - (b.inputs?.length || 0);
		});
	}, [selectedItem, recipes]);

	return (
		<Box
			sx={{
				display: "flex",
				flexDirection: "column",
				gap: 0.6,
				height: fullHeight ? "100%" : "62vh",
				flex: fullHeight ? 1 : undefined,
				minHeight: fullHeight ? 0 : 420,
			}}
		>
			{/* Compact Filter & Zoom Bar */}
			<Box
				sx={{
					display: "flex",
					flexWrap: "wrap",
					alignItems: "center",
					justifyContent: "space-between",
					gap: 0.75,
				}}
			>
				<Box
					sx={{
						display: "flex",
						flexWrap: "wrap",
						alignItems: "center",
						gap: 0.5,
					}}
				>
					<TextField
						size="small"
						placeholder="Filter ticker or building…"
						value={search}
						onChange={(e) => setSearch(e.target.value)}
						sx={{
							width: 155,
							"& .MuiInputBase-input": { py: 0.3, fontSize: "0.80rem" },
						}}
					/>
					{(
						[
							{
								key: "all",
								label: `All (${graph.counts.all})`,
								color: "default",
							},
							{
								key: "missing",
								label: `Missing (${graph.counts.missing})`,
								color: "error",
							},
							{
								key: "partial",
								label: `Partial (${graph.counts.partial})`,
								color: "warning",
							},
							{
								key: "done",
								label: `Planned (${graph.counts.done})`,
								color: "success",
							},
							...(graph.counts.cx > 0
								? [
										{
											key: "cx",
											label: `CX (${graph.counts.cx})`,
											color: "info",
										},
									]
								: []),
							...(graph.counts.contract > 0
								? [
										{
											key: "contract",
											label: `Contract (${graph.counts.contract})`,
											color: "secondary",
										},
									]
								: []),
							...(graph.counts.unused > 0
								? [
										{
											key: "unused",
											label: `Unused (${graph.counts.unused})`,
											color: "default",
										},
									]
								: []),
						] as Array<{ key: StatusFilter; label: string; color: any }>
					).map((f) => (
						<Chip
							key={f.key}
							size="small"
							color={f.color}
							variant={statusFilter === f.key ? "filled" : "outlined"}
							label={f.label}
							onClick={() => setStatusFilter(f.key)}
							sx={{
								height: 21,
								fontSize: "0.75rem",
								fontWeight: 700,
								cursor: "pointer",
							}}
						/>
					))}
					{coopPlayers.length > 0 && (
						<>
							<Box
								sx={{
									width: 1,
									height: 19,
									bgcolor: "rgba(148,163,184,0.28)",
									mx: 0.25,
								}}
							/>
							{coopPlayers.map((p) => {
								const active = playerFilter === p.code.toLowerCase();
								return (
									<Chip
										key={p.code}
										size="small"
										variant={active ? "filled" : "outlined"}
										onClick={() =>
											setPlayerFilter(active ? "all" : p.code.toLowerCase())
										}
										label={`${p.mode === "live" ? "●" : "○"} ${p.name} (${p.tickers.size})`}
										sx={{
											height: 21,
											fontSize: "0.68rem",
											fontWeight: 700,
											cursor: "pointer",
											borderColor: p.color,
											color: active ? "#070912" : p.color,
											bgcolor: active ? p.color : "transparent",
										}}
									/>
								);
							})}
						</>
					)}
				</Box>
				<Box sx={{ display: "flex", alignItems: "center", gap: 0.4 }}>
					<Button
						size="small"
						variant="outlined"
						onClick={fitView}
						sx={{
							py: 0.1,
							px: 0.7,
							minWidth: 0,
							fontSize: "0.75rem",
							fontWeight: 700,
						}}
					>
						Fit
					</Button>
					<Button
						size="small"
						variant="outlined"
						onClick={() =>
							setCamera((c) => ({ ...c, zoom: Math.max(0.25, c.zoom / 1.2) }))
						}
						sx={{
							py: 0.1,
							px: 0.65,
							minWidth: 0,
							fontSize: "0.80rem",
							fontWeight: 700,
						}}
					>
						−
					</Button>
					<Typography
						variant="caption"
						color="text.secondary"
						sx={{
							minWidth: 38,
							textAlign: "center",
							fontSize: "0.75rem",
							fontWeight: 700,
						}}
					>
						{Math.round(camera.zoom * 100)}%
					</Typography>
					<Button
						size="small"
						variant="outlined"
						onClick={() =>
							setCamera((c) => ({ ...c, zoom: Math.min(2.2, c.zoom * 1.2) }))
						}
						sx={{
							py: 0.1,
							px: 0.65,
							minWidth: 0,
							fontSize: "0.80rem",
							fontWeight: 700,
						}}
					>
						+
					</Button>
				</Box>
			</Box>

			{/* Main Graph + Inspector Split */}
			<Box sx={{ display: "flex", gap: 1, flex: 1, minHeight: 0 }}>
				{/* Interactive Node Canvas */}
				<Box
					ref={setCanvasEl}
					sx={{
						flex: 1,
						minWidth: 0,
						position: "relative",
						overflow: "hidden",
						borderRadius: 1.5,
						border: "1px solid rgba(148,163,184,0.2)",
						bgcolor: "#070912",
						backgroundImage:
							"radial-gradient(rgba(148,163,184,0.1) 1px, transparent 1px)",
						backgroundSize: "20px 20px",
						cursor: isPanning ? "grabbing" : "grab",
						userSelect: "none",
					}}
				>
					<svg
						ref={svgRef}
						width="100%"
						height="100%"
						onPointerDown={handlePointerDown}
						onPointerMove={handlePointerMove}
						onPointerUp={handlePointerUp}
						onPointerLeave={handlePointerUp}
						style={{ display: "block", touchAction: "none" }}
					>
						<g
							transform={`translate(${camera.x}, ${camera.y}) scale(${camera.zoom})`}
						>
							{/* Column headers */}
							{graph.colMeta.map((col) => (
								<g key={col.depth}>
									<text
										x={col.x + NODE_W / 2}
										y={20}
										textAnchor="middle"
										fill="#94a3b8"
										fontSize={11}
										fontWeight={800}
										style={{ letterSpacing: 0.4 }}
									>
										{col.label} ({col.count})
									</text>
									<line
										x1={col.x + NODE_W / 2}
										y1={28}
										x2={col.x + NODE_W / 2}
										y2={graph.bounds.height - 10}
										stroke="rgba(148,163,184,0.06)"
										strokeDasharray="4 4"
									/>
								</g>
							))}

							{/* Dependency edges (input -> consumer) */}
							{graph.links.map((l) => {
								const p1 = graph.posByTicker.get(l.from);
								const p2 = graph.posByTicker.get(l.to);
								if (!p1 || !p2) return null;
								const x1 = p1.x + NODE_W;
								const y1 = p1.y + NODE_H / 2;
								const x2 = p2.x;
								const y2 = p2.y + NODE_H / 2;
								const dx = Math.max(28, (x2 - x1) * 0.45);
								const active =
									focusTicker &&
									(l.from === focusTicker || l.to === focusTicker);
								const filtered = matchesFilter(l.from) || matchesFilter(l.to);
								const fromStatus = graph.statusByTicker.get(l.from);
								const toStatus = graph.statusByTicker.get(l.to);
								const edgeDisabled =
									fromStatus === "unused" ||
									toStatus === "unused" ||
									toStatus === "cx" ||
									toStatus === "contract";
								const stroke = active
									? l.from === focusTicker
										? "#38bdf8"
										: "#a78bfa"
									: edgeDisabled
										? "rgba(100,116,139,0.22)"
										: graph.itemByTicker.get(l.from)?.color ||
											"rgba(148,163,184,0.32)";
								const opacity = focusTicker
									? active
										? 0.96
										: 0.05
									: filtered
										? edgeDisabled
											? 0.14
											: 0.34
										: 0.05;
								return (
									<path
										key={l.id}
										d={`M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`}
										fill="none"
										stroke={stroke}
										strokeWidth={active ? 2.6 : 1.7}
										opacity={opacity}
									/>
								);
							})}

							{/* Material Nodes */}
							{Array.from(graph.itemByTicker.entries()).map(([tkr, it]) => {
								const pos = graph.posByTicker.get(tkr);
								if (!pos) return null;
								const status = graph.statusByTicker.get(tkr) || "missing";
								const st = STATUS_STYLE[status];
								const have = graph.haveByTicker.get(tkr) || 0;
								const need = graph.needByTicker.get(tkr) || 1;
								const pct = Math.min(1, have / need);
								const isSelected = selectedTicker === tkr;
								const isDimmed =
									(connectedSet ? !connectedSet.has(tkr) : false) ||
									(!focusTicker && !matchesFilter(tkr));

								return (
									<g
										key={tkr}
										transform={`translate(${pos.x}, ${pos.y})`}
										opacity={isDimmed ? 0.14 : status === "unused" ? 0.45 : 1}
										style={{ cursor: "pointer" }}
										onMouseEnter={() => setHoveredTicker(tkr)}
										onMouseLeave={() => setHoveredTicker(null)}
										onPointerDown={(e) => e.stopPropagation()}
										onClick={(e) => {
											e.stopPropagation();
											setSelectedTicker((prev) => (prev === tkr ? null : tkr));
										}}
									>
										<rect
											width={NODE_W}
											height={NODE_H}
											rx={8}
											fill={st.bg}
											stroke={isSelected ? "#ffffff" : st.border}
											strokeWidth={isSelected ? 2.4 : 1.3}
											strokeDasharray={
												status === "cx" ||
												status === "contract" ||
												status === "unused"
													? "4 3"
													: undefined
											}
										/>
										{/* Left expertise accent bar */}
										<rect
											x={0}
											y={0}
											width={4}
											height={NODE_H}
											rx={2}
											fill={it.color}
										/>

										{/* Top row: Ticker + status pill */}
										<text
											x={11}
											y={19}
											fill="#f8fafc"
											fontSize={12.5}
											fontWeight={800}
										>
											{tkr}
										</text>
										<rect
											x={NODE_W - 74}
											y={6}
											width={66}
											height={18}
											rx={4}
											fill={st.badgeBg}
										/>
										<text
											x={NODE_W - 41}
											y={18.5}
											textAnchor="middle"
											fill={st.badgeColor}
											fontSize={10}
											fontWeight={800}
										>
											{st.label}
										</text>

										{/* Middle row: building + planned/needed (or CX check / contract partners) */}
										<text
											x={11}
											y={36}
											fill={
												status === "cx"
													? cxBadge(
															graph.cxCheckByTicker.get(tkr)?.status ||
																"unknown",
														).color
													: status === "contract" &&
														  (sourcingByTicker[tkr]?.partners.length || 0) ===
																0
														? "#fcd34d"
														: "#cbd5e1"
											}
											fontSize={10}
											fontWeight={700}
										>
											{status === "contract"
												? (sourcingByTicker[tkr]?.partners.length || 0) > 0
													? `${sourcingByTicker[tkr].partners[0]}${sourcingByTicker[tkr].partners.length > 1 ? ` +${sourcingByTicker[tkr].partners.length - 1}` : ""}`
													: "No partner"
												: status === "cx"
													? (() => {
															const chk = graph.cxCheckByTicker.get(tkr);
															const b = cxBadge(chk?.status || "unknown");
															if (chk?.dailyCost)
																return `${b.label} · $${fmtNum(chk.dailyCost)}/d`;
															if (chk?.dailyTraded != null)
																return `${b.label} · ${fmtNum(chk.dailyTraded)}/d`;
															return `CX · ${b.label}`;
														})()
													: `${it.building} · ${have}/${need}×`}
										</text>
										{(() => {
											const plannedD = Math.ceil(it.qtyPerDay);
											const actualD = Math.round(
												Number(actualDailyByTicker[tkr]) || 0,
											);
											const maxLiveD = Math.round(
												Number(maxLiveDailyByTicker[tkr]) || actualD,
											);
											const hasActual =
												actualD > 0 &&
												status !== "cx" &&
												status !== "contract" &&
												status !== "unused";
											const showMax = hasActual && maxLiveD > actualD * 1.04;
											return (
												<text
													x={NODE_W - 8}
													y={36}
													textAnchor="end"
													fill={
														hasActual
															? actualD >= plannedD
																? "#86efac"
																: showMax && maxLiveD >= plannedD
																	? "#7dd3fc"
																	: "#fcd34d"
															: "#94a3b8"
													}
													fontSize={showMax ? 9.5 : hasActual ? 10 : 10}
													fontWeight={hasActual ? 700 : 500}
												>
													{hasActual
														? showMax
															? `${fmtNum(actualD)}/${fmtNum(maxLiveD)}/${fmtNum(plannedD)}`
															: `${fmtNum(actualD)}/${fmtNum(plannedD)}`
														: `${plannedD}/d`}
												</text>
											);
										})()}

										{/* Bottom progress bar */}
										{(() => {
											const barW =
												NODE_W -
												((resolvedCoopByTicker.get(tkr)?.length || 0) > 0
													? 19 +
														Math.min(4, resolvedCoopByTicker.get(tkr)!.length) *
															9
													: 19);
											const haveW = pct > 0 ? Math.max(4, barW * pct) : 0;
											const sfMode = sourcingByTicker[tkr]?.shortfallMode;
											const hasSfFill =
												pct > 0 &&
												pct < 1 &&
												(sfMode === "cx" || sfMode === "contract");
											const sfW = hasSfFill ? Math.max(0, barW - haveW) : 0;
											return (
												<>
													<rect
														x={11}
														y={44}
														width={barW}
														height={5}
														rx={2.5}
														fill="rgba(255,255,255,0.08)"
													/>
													{haveW > 0 && (
														<rect
															x={11}
															y={44}
															width={haveW}
															height={5}
															rx={2.5}
															fill={status === "done" ? "#22c55e" : "#f59e0b"}
														/>
													)}
													{sfW > 0 && (
														<rect
															x={11 + haveW}
															y={44}
															width={sfW}
															height={5}
															rx={2.5}
															fill={sfMode === "cx" ? "#38bdf8" : "#f59e0b"}
														/>
													)}
												</>
											);
										})()}
										{/* Co-op owner dots: solid = LIVE PUNoted plan, hollow ring = MANUAL name/code */}
										{(resolvedCoopByTicker.get(tkr) || [])
											.slice(0, 4)
											.map((a, di) => {
												const col =
													playerColorByCode.get(a.playerCode.toLowerCase()) ||
													"#38bdf8";
												const cx = NODE_W - 11 - di * 9;
												return (
													<circle
														key={a.id}
														cx={cx}
														cy={46.5}
														r={3.2}
														fill={a.mode === "live" ? col : "#0d1120"}
														stroke={col}
														strokeWidth={1.5}
													>
														<title>{`${a.playerName} (${a.mode === "live" ? "LIVE" : "MANUAL"}${a.mod ? " mod" : ""}): ${a.resolvedAmount}× ${a.building}`}</title>
													</circle>
												);
											})}
									</g>
								);
							})}
						</g>
					</svg>

					{/* Bottom hint */}
					<Box
						sx={{
							position: "absolute",
							left: 10,
							bottom: 8,
							px: 0.9,
							py: 0.35,
							borderRadius: 1,
							bgcolor: "rgba(7,9,18,0.82)",
							border: "1px solid rgba(148,163,184,0.16)",
							pointerEvents: "none",
						}}
					>
						<Typography
							variant="caption"
							color="text.secondary"
							sx={{ fontSize: "0.75rem" }}
						>
							Scroll to zoom · Drag to pan · Hover to trace links ·{" "}
							<strong>Click any node</strong> to see plans, missing quota &amp;
							mix options
						</Typography>
					</Box>
				</Box>

				{/* Right Inspector Panel */}
				<Paper
					variant="outlined"
					sx={{
						width: 328,
						flexShrink: 0,
						display: "flex",
						flexDirection: "column",
						bgcolor: "rgba(13,17,32,0.96)",
						borderColor: "rgba(148,163,184,0.22)",
						overflow: "hidden",
					}}
				>
					{!selectedItem ? (
						<Box
							sx={{
								p: 1.15,
								display: "flex",
								flexDirection: "column",
								gap: 1,
								height: "100%",
								overflowY: "auto",
							}}
						>
							{coopPlayers.length === 0 &&
							sectorPlanFitSummary.length === 0 &&
							graph.cxList.length === 0 &&
							graph.contractList.length === 0 ? (
								<Box sx={{ m: "auto", textAlign: "center", px: 1 }}>
									<Typography
										variant="subtitle2"
										fontWeight={800}
										color="text.primary"
										sx={{ mb: 0.4 }}
									>
										Click a node
									</Typography>
									<Typography
										variant="caption"
										color="text.secondary"
										sx={{ fontSize: "0.75rem" }}
									>
										L0 → Final · recipes, CX/CTR, Fit, Co-op
									</Typography>
								</Box>
							) : (
								<>
									{/* CO-OP Players Summary */}
									{coopPlayers.length > 0 && (
										<Box
											sx={{
												display: "flex",
												flexDirection: "column",
												gap: 0.4,
											}}
										>
											<Box
												sx={{
													display: "flex",
													alignItems: "center",
													justifyContent: "space-between",
												}}
											>
												<Typography
													variant="caption"
													fontWeight={800}
													sx={{
														fontSize: "0.75rem",
														color: "#ddd6fe",
														letterSpacing: 0.4,
													}}
												>
													CO-OP PLAYERS ({coopPlayers.length})
												</Typography>
												{playerFilter !== "all" && (
													<Button
														size="small"
														onClick={() => setPlayerFilter("all")}
														sx={{
															py: 0,
															px: 0.4,
															minWidth: 0,
															fontSize: "0.68rem",
															textTransform: "none",
														}}
													>
														All
													</Button>
												)}
											</Box>
											{coopPlayers.map((p) => {
												const active = playerFilter === p.code.toLowerCase();
												return (
													<Paper
														key={p.code}
														variant="outlined"
														onClick={() =>
															setPlayerFilter(
																active ? "all" : p.code.toLowerCase(),
															)
														}
														sx={{
															display: "grid",
															gridTemplateColumns: "1fr 44px 36px 32px",
															alignItems: "center",
															gap: 0.35,
															px: 0.55,
															py: 0.32,
															cursor: "pointer",
															bgcolor: active
																? "rgba(139,92,246,0.16)"
																: "rgba(15,23,42,0.6)",
															borderColor: active
																? p.color
																: "rgba(148,163,184,0.16)",
														}}
													>
														<Typography
															variant="caption"
															fontWeight={800}
															noWrap
															sx={{ fontSize: "0.75rem", color: p.color }}
														>
															{p.mode === "live" ? "●" : "○"} {p.name}
														</Typography>
														<Typography
															variant="caption"
															sx={{
																fontSize: "0.68rem",
																fontWeight: 800,
																color:
																	p.mode === "live" ? "#86efac" : "#fcd34d",
																textAlign: "center",
															}}
														>
															{p.mode === "live" ? "LIVE" : "MAN"}
														</Typography>
														<Typography
															variant="caption"
															sx={{
																fontSize: "0.68rem",
																color: "#cbd5e1",
																textAlign: "right",
																fontVariantNumeric: "tabular-nums",
															}}
														>
															{p.bldgs}×
														</Typography>
														<Typography
															variant="caption"
															sx={{
																fontSize: "0.68rem",
																color: "#94a3b8",
																textAlign: "right",
																fontVariantNumeric: "tabular-nums",
															}}
														>
															{p.tickers.size}m
														</Typography>
													</Paper>
												);
											})}
										</Box>
									)}

									{/* Fit Helper (better to overfit than underfit!) */}
									{sectorPlanFitSummary.length > 0 && (
										<Box
											sx={{
												display: "flex",
												flexDirection: "column",
												gap: 0.4,
											}}
										>
											<Box
												sx={{
													display: "flex",
													alignItems: "center",
													justifyContent: "space-between",
												}}
											>
												<Typography
													variant="caption"
													fontWeight={800}
													sx={{
														fontSize: "0.75rem",
														color: "#fcd34d",
														letterSpacing: 0.4,
													}}
												>
													FIT HELPER ({sectorPlanFitSummary.length})
												</Typography>
												<Typography
													variant="caption"
													sx={{ fontSize: "0.68rem", color: "text.secondary" }}
												>
													target 85–100%
												</Typography>
											</Box>
											{sectorPlanFitSummary.map((fp) => {
												const col =
													fp.state === "overfit"
														? "#fca5a5"
														: fp.state === "underfit"
															? "#fcd34d"
															: "#86efac";
												const tag =
													fp.state === "overfit"
														? "OVER"
														: fp.state === "underfit"
															? "LOW"
															: "FIT";
												return (
													<Paper
														key={fp.id}
														variant="outlined"
														onClick={() => onOpenPlan(fp.id)}
														sx={{
															px: 0.55,
															py: 0.35,
															cursor: "pointer",
															bgcolor: "rgba(15,23,42,0.6)",
															borderColor:
																fp.state === "overfit"
																	? "rgba(239,68,68,0.4)"
																	: fp.state === "underfit"
																		? "rgba(245,158,11,0.3)"
																		: "rgba(34,197,94,0.28)",
															"&:hover": { borderColor: col },
														}}
													>
														<Box
															sx={{
																display: "flex",
																alignItems: "center",
																justifyContent: "space-between",
																gap: 0.4,
															}}
														>
															<Typography
																variant="caption"
																fontWeight={700}
																noWrap
																sx={{ fontSize: "0.75rem", color: "#e2e8f0" }}
															>
																{fp.name}
															</Typography>
															<Typography
																variant="caption"
																fontWeight={800}
																sx={{
																	fontSize: "0.68rem",
																	color: col,
																	flexShrink: 0,
																}}
															>
																{fp.utilPct}% {tag}
															</Typography>
														</Box>
														<Box
															sx={{
																display: "flex",
																alignItems: "center",
																gap: 0.5,
																mt: 0.2,
															}}
														>
															<Box
																sx={{
																	flex: 1,
																	height: 3.5,
																	borderRadius: 2,
																	bgcolor: "rgba(255,255,255,0.08)",
																	overflow: "hidden",
																}}
															>
																<Box
																	sx={{
																		width: `${Math.min(100, fp.utilPct)}%`,
																		height: "100%",
																		bgcolor: col,
																	}}
																/>
															</Box>
															<Typography
																variant="caption"
																sx={{
																	fontSize: "0.62rem",
																	color: "#94a3b8",
																	fontVariantNumeric: "tabular-nums",
																}}
															>
																{fp.usedArea}/{fp.tierCap} · {fp.permitLevel}p
															</Typography>
														</Box>
													</Paper>
												);
											})}
										</Box>
									)}

									{/* CX BUY Supply Check (numbers only) */}
									{graph.cxList.length > 0 && (
										<Box
											sx={{
												display: "flex",
												flexDirection: "column",
												gap: 0.45,
											}}
										>
											<Box
												sx={{
													display: "flex",
													alignItems: "center",
													justifyContent: "space-between",
												}}
											>
												<Typography
													variant="caption"
													fontWeight={800}
													sx={{
														fontSize: "0.75rem",
														color: "#7dd3fc",
														letterSpacing: 0.4,
													}}
												>
													CX BUY ({graph.cxList.length})
												</Typography>
												{graph.totalCxDailyCost > 0 && (
													<Chip
														size="small"
														color="info"
														variant="outlined"
														label={fmtCost(graph.totalCxDailyCost)}
														sx={{
															height: 17,
															fontSize: "0.68rem",
															fontWeight: 800,
														}}
													/>
												)}
											</Box>
											<Box
												sx={{
													display: "grid",
													gridTemplateColumns: "46px 1fr 44px 44px 42px",
													gap: 0.35,
													px: 0.5,
													opacity: 0.6,
												}}
											>
												<Typography
													variant="caption"
													sx={{ fontSize: "0.62rem", fontWeight: 700 }}
												>
													MAT
												</Typography>
												<Typography
													variant="caption"
													sx={{
														fontSize: "0.62rem",
														fontWeight: 700,
														textAlign: "right",
													}}
												>
													NEED
												</Typography>
												<Typography
													variant="caption"
													sx={{
														fontSize: "0.62rem",
														fontWeight: 700,
														textAlign: "right",
													}}
												>
													ASK
												</Typography>
												<Typography
													variant="caption"
													sx={{
														fontSize: "0.62rem",
														fontWeight: 700,
														textAlign: "right",
													}}
												>
													VOL/d
												</Typography>
												<Typography
													variant="caption"
													sx={{
														fontSize: "0.62rem",
														fontWeight: 700,
														textAlign: "center",
													}}
												>
													CHK
												</Typography>
											</Box>
											{graph.cxList.map((row) => {
												const b = cxBadge(row.check.status);
												const warnStable = Boolean(
													row.check.recommendStableSource,
												);
												return (
													<Tooltip
														key={row.ticker}
														title={`${row.check.reason}${warnStable ? " — safer to use Contract or Produce" : ""}`}
														placement="left"
													>
														<Paper
															variant="outlined"
															onClick={() => setSelectedTicker(row.ticker)}
															sx={{
																display: "flex",
																flexDirection: "column",
																gap: 0.15,
																px: 0.55,
																py: 0.35,
																cursor: "pointer",
																bgcolor: "rgba(15,23,42,0.6)",
																borderColor:
																	row.check.status === "unsupported"
																		? "rgba(239,68,68,0.45)"
																		: warnStable
																			? "rgba(245,158,11,0.38)"
																			: "rgba(148,163,184,0.16)",
																"&:hover": { borderColor: "#38bdf8" },
															}}
														>
															<Box
																sx={{
																	display: "grid",
																	gridTemplateColumns:
																		"46px 1fr 44px 44px 42px",
																	alignItems: "center",
																	gap: 0.35,
																}}
															>
																<Typography
																	variant="caption"
																	fontWeight={800}
																	sx={{ fontSize: "0.75rem", color: "#f8fafc" }}
																>
																	{row.ticker}
																</Typography>
																<Typography
																	variant="caption"
																	sx={{
																		fontSize: "0.75rem",
																		color: "#cbd5e1",
																		textAlign: "right",
																		fontVariantNumeric: "tabular-nums",
																	}}
																>
																	{fmtNum(row.qtyPerDay)}/d
																</Typography>
																<Typography
																	variant="caption"
																	sx={{
																		fontSize: "0.75rem",
																		color: "#94a3b8",
																		textAlign: "right",
																		fontVariantNumeric: "tabular-nums",
																	}}
																>
																	{fmtNum(row.check.askSupply)}
																</Typography>
																<Typography
																	variant="caption"
																	sx={{
																		fontSize: "0.75rem",
																		color: "#94a3b8",
																		textAlign: "right",
																		fontVariantNumeric: "tabular-nums",
																	}}
																>
																	{fmtNum(row.check.dailyTraded)}
																</Typography>
																<Box
																	sx={{
																		textAlign: "center",
																		borderRadius: 0.7,
																		py: 0.1,
																		bgcolor: b.bg,
																		color: b.color,
																		fontSize: "0.68rem",
																		fontWeight: 800,
																	}}
																>
																	{b.label}
																</Box>
															</Box>
															{(warnStable ||
																(row.check.filteredAskAmt || 0) > 0) && (
																<Box
																	sx={{
																		display: "flex",
																		alignItems: "center",
																		justifyContent: "space-between",
																		gap: 0.5,
																	}}
																>
																	<Typography
																		variant="caption"
																		sx={{
																			fontSize: "0.62rem",
																			fontWeight: 700,
																			color: warnStable ? "#fca5a5" : "#94a3b8",
																		}}
																	>
																		{warnStable ? "→ Contract / Produce" : ""}
																	</Typography>
																	{(row.check.filteredAskAmt || 0) > 0 && (
																		<Typography
																			variant="caption"
																			sx={{
																				fontSize: "0.62rem",
																				color: "#94a3b8",
																			}}
																		>
																			ign. {fmtNum(row.check.filteredAskAmt)}{" "}
																			high-px
																		</Typography>
																	)}
																</Box>
															)}
														</Paper>
													</Tooltip>
												);
											})}
										</Box>
									)}

									{/* CONTRACT Checklist (numbers + partners) */}
									{graph.contractList.length > 0 && (
										<Box
											sx={{
												display: "flex",
												flexDirection: "column",
												gap: 0.45,
												mt: graph.cxList.length > 0 ? 0.5 : 0,
											}}
										>
											<Box
												sx={{
													display: "flex",
													alignItems: "center",
													justifyContent: "space-between",
												}}
											>
												<Typography
													variant="caption"
													fontWeight={800}
													sx={{
														fontSize: "0.75rem",
														color: "#ddd6fe",
														letterSpacing: 0.4,
													}}
												>
													CONTRACT ({graph.contractList.length})
												</Typography>
												<Chip
													size="small"
													color={
														graph.contractList.some(
															(r) => r.partners.length === 0,
														)
															? "warning"
															: "secondary"
													}
													variant="outlined"
													label={`${graph.contractList.filter((r) => r.partners.length > 0).length}/${graph.contractList.length} set`}
													sx={{
														height: 17,
														fontSize: "0.68rem",
														fontWeight: 800,
													}}
												/>
											</Box>
											{graph.contractList.map((row) => (
												<Paper
													key={row.ticker}
													variant="outlined"
													onClick={() => setSelectedTicker(row.ticker)}
													sx={{
														display: "grid",
														gridTemplateColumns: "46px 56px 1fr",
														alignItems: "center",
														gap: 0.4,
														px: 0.55,
														py: 0.35,
														cursor: "pointer",
														bgcolor: "rgba(15,23,42,0.6)",
														borderColor:
															row.partners.length === 0
																? "rgba(245,158,11,0.45)"
																: "rgba(167,139,250,0.3)",
														"&:hover": { borderColor: "#a78bfa" },
													}}
												>
													<Typography
														variant="caption"
														fontWeight={800}
														sx={{ fontSize: "0.75rem", color: "#f8fafc" }}
													>
														{row.ticker}
													</Typography>
													<Typography
														variant="caption"
														sx={{
															fontSize: "0.75rem",
															color: "#cbd5e1",
															textAlign: "right",
															fontVariantNumeric: "tabular-nums",
														}}
													>
														{fmtNum(row.qtyPerDay)}/d
													</Typography>
													<Typography
														variant="caption"
														noWrap
														sx={{
															fontSize: "0.68rem",
															textAlign: "right",
															fontWeight: 700,
															color:
																row.partners.length === 0
																	? "#fcd34d"
																	: "#ddd6fe",
														}}
													>
														{row.partners.length === 0
															? "NO PARTNER"
															: row.partners.join(", ")}
													</Typography>
												</Paper>
											))}
										</Box>
									)}
								</>
							)}
						</Box>
					) : (
						<>
							<Box
								sx={{
									p: 1.2,
									borderBottom: "1px solid rgba(148,163,184,0.16)",
									display: "flex",
									alignItems: "center",
									justifyContent: "space-between",
									gap: 0.5,
								}}
							>
								<Box sx={{ minWidth: 0 }}>
									<Box sx={{ display: "flex", alignItems: "center", gap: 0.6 }}>
										<Typography
											variant="subtitle2"
											fontWeight={800}
											sx={{ color: "#f8fafc" }}
										>
											{selectedItem.ticker}
										</Typography>
										<Chip
											size="small"
											label={STATUS_STYLE[selectedStatus].label}
											sx={{
												height: 18,
												fontSize: "0.68rem",
												fontWeight: 800,
												bgcolor: STATUS_STYLE[selectedStatus].badgeBg,
												color: STATUS_STYLE[selectedStatus].badgeColor,
											}}
										/>
									</Box>
									<Typography
										variant="caption"
										color="text.secondary"
										sx={{ fontSize: "0.75rem" }}
									>
										{selectedItem.building} · {selectedItem.expertise} · Layer{" "}
										{selectedItem.depth}
									</Typography>
								</Box>
								<Button
									size="small"
									onClick={() => setSelectedTicker(null)}
									sx={{ minWidth: 0, p: 0.35 }}
								>
									<CloseIcon sx={{ fontSize: 16 }} />
								</Button>
							</Box>

							<Box
								sx={{
									p: 1.2,
									flex: 1,
									overflowY: "auto",
									display: "flex",
									flexDirection: "column",
									gap: 1.15,
								}}
							>
								{selectedStatus === "unused" && (
									<Paper
										variant="outlined"
										sx={{
											p: 0.7,
											bgcolor: "rgba(100,116,139,0.12)",
											borderColor: "rgba(148,163,184,0.28)",
										}}
									>
										<Typography
											variant="caption"
											sx={{
												fontSize: "0.75rem",
												color: "#cbd5e1",
												display: "block",
												lineHeight: 1.38,
											}}
										>
											<strong>Auto-disabled (not needed):</strong> Every
											consumer of {selectedItem.ticker} is set to{" "}
											<strong>CX</strong>, <strong>Contract</strong>, or is
											unused. It is automatically excluded from{" "}
											<em>Base Plan (Auto)</em> and re-enables if a consumer
											switches back to <strong>Produce</strong>.
										</Typography>
									</Paper>
								)}
								{/* 3-State Sourcing Selector: Produce | CX | Contract (multi-partner) */}
								{onSetSourcing &&
									(() => {
										const curTkr = selectedItem.ticker.toUpperCase();
										const curSourcing = sourcingByTicker[curTkr] || {
											mode: "produce" as GuideSourcingMode,
											partners: [],
										};
										const addPartner = () => {
											const name = partnerDraft.trim();
											if (!name) return;
											if (
												curSourcing.partners.some(
													(p) => p.toLowerCase() === name.toLowerCase(),
												)
											) {
												setPartnerDraft("");
												return;
											}
											onSetSourcing(curTkr, {
												mode: "contract",
												partners: [...curSourcing.partners, name],
											});
											setPartnerDraft("");
										};
										return (
											<Paper
												variant="outlined"
												sx={{
													p: 0.75,
													bgcolor: "rgba(15,23,42,0.55)",
													borderColor: "rgba(148,163,184,0.22)",
												}}
											>
												<Typography
													variant="caption"
													fontWeight={800}
													color="text.secondary"
													sx={{
														display: "block",
														mb: 0.45,
														fontSize: "0.68rem",
														letterSpacing: 0.4,
													}}
												>
													SOURCING
												</Typography>
												<ToggleButtonGroup
													size="small"
													fullWidth
													exclusive
													disabled={!canEdit}
													value={curSourcing.mode}
													onChange={(_, val: GuideSourcingMode | null) => {
														if (!val) return;
														onSetSourcing(curTkr, {
															mode: val,
															partners:
																val === "contract" ? curSourcing.partners : [],
														});
													}}
													sx={{
														"& .MuiToggleButton-root": {
															py: 0.25,
															fontSize: "0.75rem",
															fontWeight: 700,
															textTransform: "none",
														},
													}}
												>
													<ToggleButton value="produce">Produce</ToggleButton>
													<ToggleButton value="cx" color="info">
														CX
													</ToggleButton>
													<ToggleButton value="contract" color="secondary">
														Contract
													</ToggleButton>
												</ToggleButtonGroup>

												{curSourcing.mode === "contract" && (
													<Box
														sx={{
															mt: 0.65,
															display: "flex",
															flexDirection: "column",
															gap: 0.5,
														}}
													>
														<Box sx={{ display: "flex", gap: 0.45 }}>
															<TextField
																size="small"
																fullWidth
																disabled={!canEdit}
																placeholder="From who (e.g. X3M, Corp)…"
																value={partnerDraft}
																onChange={(e) =>
																	setPartnerDraft(e.target.value)
																}
																onKeyDown={(e) => {
																	if (e.key === "Enter") {
																		e.preventDefault();
																		addPartner();
																	}
																}}
																sx={{
																	"& .MuiInputBase-input": {
																		py: 0.35,
																		fontSize: "0.75rem",
																	},
																}}
															/>
															<Button
																size="small"
																variant="outlined"
																color="secondary"
																disabled={!canEdit || !partnerDraft.trim()}
																onClick={addPartner}
																sx={{
																	minWidth: 0,
																	px: 0.8,
																	py: 0.2,
																	fontSize: "0.75rem",
																	fontWeight: 700,
																	textTransform: "none",
																}}
															>
																Add
															</Button>
														</Box>
														{curSourcing.partners.length === 0 ? (
															<Typography
																variant="caption"
																color="text.disabled"
																sx={{ fontSize: "0.68rem" }}
															>
																Add one or more contract suppliers above.
															</Typography>
														) : (
															<Box
																sx={{
																	display: "flex",
																	flexWrap: "wrap",
																	gap: 0.4,
																}}
															>
																{curSourcing.partners.map((partner) => (
																	<Chip
																		key={partner}
																		size="small"
																		color="secondary"
																		variant="outlined"
																		label={partner}
																		onDelete={
																			canEdit
																				? () =>
																						onSetSourcing(curTkr, {
																							mode: "contract",
																							partners:
																								curSourcing.partners.filter(
																									(p) => p !== partner,
																								),
																						})
																				: undefined
																		}
																		sx={{
																			height: 20,
																			fontSize: "0.68rem",
																			fontWeight: 700,
																		}}
																	/>
																))}
															</Box>
														)}
													</Box>
												)}
											</Paper>
										);
									})()}

								{/* Recipe Picker (e.g. switch SIO from AML -> EXT Extraction!) */}
								{onSetRecipe &&
									selectedRecipes.length > 1 &&
									(() => {
										const curTkr = selectedItem.ticker.toUpperCase();
										const curRecipeId =
											selectedRecipeByTicker[curTkr] ||
											selectedItem.recipeId ||
											"";
										const fmtRecipe = (r: ChainRecipeDef): string => {
											const inTxt = (r.inputs || [])
												.map((i) => `${i.amount} ${i.ticker}`)
												.join(" + ");
											const outTxt = (r.outputs || [])
												.map((o) => `${o.amount} ${o.ticker}`)
												.join(" + ");
											return inTxt
												? `${inTxt} → ${outTxt}`
												: `Extract → ${outTxt}`;
										};
										return (
											<Paper
												variant="outlined"
												sx={{
													p: 0.75,
													bgcolor: "rgba(15,23,42,0.55)",
													borderColor: "rgba(148,163,184,0.22)",
												}}
											>
												<Box
													sx={{
														display: "flex",
														alignItems: "center",
														justifyContent: "space-between",
														mb: 0.4,
													}}
												>
													<Typography
														variant="caption"
														fontWeight={800}
														color="text.secondary"
														sx={{ fontSize: "0.68rem", letterSpacing: 0.4 }}
													>
														RECIPE ({selectedRecipes.length})
													</Typography>
													{selectedRecipeByTicker[curTkr] && (
														<Button
															size="small"
															onClick={() => onSetRecipe(curTkr, null)}
															sx={{
																py: 0,
																px: 0.45,
																minWidth: 0,
																fontSize: "0.68rem",
																textTransform: "none",
															}}
														>
															Reset
														</Button>
													)}
												</Box>
												<Box
													sx={{
														display: "flex",
														flexDirection: "column",
														gap: 0.35,
													}}
												>
													{selectedRecipes.map((r) => {
														const bldg = String(
															r.madeIn || r.buildingTicker || r.building || "",
														).toUpperCase();
														const isActive =
															r.id === curRecipeId ||
															(!curRecipeId &&
																bldg === selectedItem.building.toUpperCase() &&
																(r.inputs?.length || 0) ===
																	(selectedItem.deeperInputs?.length || 0));
														const isExtRec =
															String(r.id || "")
																.toLowerCase()
																.startsWith("ext-") ||
															["EXT", "RIG", "COL"].includes(bldg);
														return (
															<Paper
																key={r.id}
																variant="outlined"
																onClick={() => {
																	if (canEdit) onSetRecipe(curTkr, r.id);
																}}
																sx={{
																	p: 0.5,
																	cursor: canEdit ? "pointer" : "default",
																	bgcolor: isActive
																		? "rgba(56,189,248,0.14)"
																		: "rgba(7,9,18,0.5)",
																	borderColor: isActive
																		? "#38bdf8"
																		: "rgba(148,163,184,0.18)",
																	"&:hover": canEdit
																		? { borderColor: "#7dd3fc" }
																		: undefined,
																}}
															>
																<Box
																	sx={{
																		display: "flex",
																		alignItems: "center",
																		justifyContent: "space-between",
																		gap: 0.5,
																	}}
																>
																	<Typography
																		variant="caption"
																		fontWeight={800}
																		sx={{
																			fontSize: "0.75rem",
																			color: isExtRec ? "#fdba74" : "#e2e8f0",
																		}}
																	>
																		{bldg || "RAW"}{" "}
																		{isExtRec ? "· Extraction" : ""}
																	</Typography>
																	{isActive && (
																		<Chip
																			size="small"
																			color="info"
																			label="ACTIVE"
																			sx={{
																				height: 19,
																				fontSize: "0.62rem",
																				fontWeight: 800,
																			}}
																		/>
																	)}
																</Box>
																<Typography
																	variant="caption"
																	color="text.secondary"
																	sx={{
																		fontSize: "0.68rem",
																		display: "block",
																		lineHeight: 1.25,
																	}}
																>
																	{fmtRecipe(r)}
																</Typography>
															</Paper>
														);
													})}
												</Box>
											</Paper>
										);
									})()}

								{/* Quota KPIs — numbers-first for CX / Contract / Produce */}
								{selectedStatus === "cx" ? (
									(() => {
										const chk = graph.cxCheckByTicker.get(
											selectedItem.ticker.toUpperCase(),
										);
										const b = cxBadge(chk?.status || "unknown");
										return (
											<Box
												sx={{
													display: "flex",
													flexDirection: "column",
													gap: 0.45,
												}}
											>
												<Box
													sx={{
														display: "grid",
														gridTemplateColumns: "1fr 1fr 1fr 1fr",
														gap: 0.45,
													}}
												>
													<Paper
														variant="outlined"
														sx={{
															p: 0.55,
															bgcolor: "rgba(15,23,42,0.6)",
															textAlign: "center",
														}}
													>
														<Typography
															variant="caption"
															color="text.secondary"
															sx={{ fontSize: "0.62rem", display: "block" }}
														>
															NEED
														</Typography>
														<Typography
															variant="caption"
															fontWeight={800}
															sx={{ fontSize: "0.80rem" }}
														>
															{fmtNum(selectedItem.qtyPerDay)}/d
														</Typography>
													</Paper>
													<Paper
														variant="outlined"
														sx={{
															p: 0.55,
															bgcolor: "rgba(15,23,42,0.6)",
															textAlign: "center",
														}}
													>
														<Typography
															variant="caption"
															color="text.secondary"
															sx={{ fontSize: "0.62rem", display: "block" }}
														>
															ASK
														</Typography>
														<Typography
															variant="caption"
															fontWeight={800}
															sx={{ fontSize: "0.80rem" }}
														>
															{fmtNum(chk?.askSupply)}
														</Typography>
													</Paper>
													<Paper
														variant="outlined"
														sx={{
															p: 0.55,
															bgcolor: "rgba(15,23,42,0.6)",
															textAlign: "center",
														}}
													>
														<Typography
															variant="caption"
															color="text.secondary"
															sx={{ fontSize: "0.62rem", display: "block" }}
														>
															VOL/d
														</Typography>
														<Typography
															variant="caption"
															fontWeight={800}
															sx={{ fontSize: "0.80rem", color: b.color }}
														>
															{fmtNum(chk?.dailyTraded)}
														</Typography>
													</Paper>
													<Paper
														variant="outlined"
														sx={{
															p: 0.55,
															bgcolor: b.bg,
															borderColor: b.color,
															textAlign: "center",
														}}
													>
														<Typography
															variant="caption"
															sx={{
																fontSize: "0.62rem",
																display: "block",
																color: b.color,
															}}
														>
															{b.label}
														</Typography>
														<Typography
															variant="caption"
															fontWeight={800}
															sx={{ fontSize: "0.75rem", color: b.color }}
														>
															{fmtCost(chk?.dailyCost)}
														</Typography>
													</Paper>
												</Box>
												{(chk?.recommendStableSource ||
													(chk?.filteredAskAmt || 0) > 0) && (
													<Box
														sx={{
															display: "flex",
															alignItems: "center",
															justifyContent: "space-between",
															gap: 0.5,
															px: 0.65,
															py: 0.35,
															borderRadius: 1,
															bgcolor: chk?.recommendStableSource
																? "rgba(239,68,68,0.12)"
																: "rgba(100,116,139,0.12)",
															border: "1px solid",
															borderColor: chk?.recommendStableSource
																? "rgba(239,68,68,0.35)"
																: "rgba(148,163,184,0.22)",
														}}
													>
														<Typography
															variant="caption"
															fontWeight={800}
															sx={{
																fontSize: "0.68rem",
																color: chk?.recommendStableSource
																	? "#fca5a5"
																	: "#cbd5e1",
															}}
														>
															{chk?.recommendStableSource
																? "Low vol → Contract / Produce"
																: "Price-filtered orders"}
														</Typography>
														{(chk?.filteredAskAmt || 0) > 0 && (
															<Typography
																variant="caption"
																sx={{ fontSize: "0.68rem", color: "#94a3b8" }}
															>
																ign. {fmtNum(chk?.filteredAskAmt)}
															</Typography>
														)}
													</Box>
												)}
											</Box>
										);
									})()
								) : selectedStatus === "contract" ? (
									<Box
										sx={{
											display: "grid",
											gridTemplateColumns: "1fr 1fr",
											gap: 0.6,
										}}
									>
										<Paper
											variant="outlined"
											sx={{ p: 0.65, bgcolor: "rgba(15,23,42,0.6)" }}
										>
											<Typography
												variant="caption"
												color="text.secondary"
												sx={{ fontSize: "0.68rem", display: "block" }}
											>
												NEED
											</Typography>
											<Typography
												variant="caption"
												fontWeight={800}
												sx={{ fontSize: "0.78rem" }}
											>
												{fmtNum(selectedItem.qtyPerDay)}/d
											</Typography>
										</Paper>
										<Paper
											variant="outlined"
											sx={{ p: 0.65, bgcolor: "rgba(15,23,42,0.6)" }}
										>
											<Typography
												variant="caption"
												color="text.secondary"
												sx={{ fontSize: "0.68rem", display: "block" }}
											>
												PARTNERS
											</Typography>
											<Typography
												variant="caption"
												fontWeight={800}
												sx={{
													fontSize: "0.78rem",
													color:
														(sourcingByTicker[selectedItem.ticker.toUpperCase()]
															?.partners.length || 0) > 0
															? "#ddd6fe"
															: "#fcd34d",
												}}
											>
												{sourcingByTicker[selectedItem.ticker.toUpperCase()]
													?.partners.length || 0}
											</Typography>
										</Paper>
									</Box>
								) : (
									<Box
										sx={{
											display: "grid",
											gridTemplateColumns: "1fr 1fr",
											gap: 0.6,
										}}
									>
										<Paper
											variant="outlined"
											sx={{ p: 0.65, bgcolor: "rgba(15,23,42,0.6)" }}
										>
											<Typography
												variant="caption"
												color="text.secondary"
												sx={{ fontSize: "0.68rem", display: "block" }}
											>
												PLANNED / NEEDED
											</Typography>
											<Typography
												variant="caption"
												fontWeight={800}
												sx={{ fontSize: "0.78rem" }}
											>
												{selectedHave} / {selectedNeed}× {selectedItem.building}
											</Typography>
										</Paper>
										<Paper
											variant="outlined"
											sx={{ p: 0.65, bgcolor: "rgba(15,23,42,0.6)" }}
										>
											<Typography
												variant="caption"
												color="text.secondary"
												sx={{ fontSize: "0.68rem", display: "block" }}
											>
												MISSING
											</Typography>
											<Typography
												variant="caption"
												fontWeight={800}
												sx={{
													fontSize: "0.78rem",
													color: selectedRemaining > 0 ? "#fca5a5" : "#86efac",
												}}
											>
												{selectedRemaining > 0
													? `${selectedRemaining}× (~${selectedArea} area)`
													: "Covered!"}
											</Typography>
										</Paper>
									</Box>
								)}
								{(() => {
									if (
										selectedStatus === "cx" ||
										selectedStatus === "contract" ||
										selectedStatus === "unused"
									)
										return null;
									const info =
										extAssumedInfoByTicker[selectedItem.ticker.toUpperCase()];
									if (!info) return null;
									const srcLabel =
										info.source === "planned"
											? "planned planet factor"
											: info.source === "p90"
												? "P90 galaxy deposit"
												: "35% fallback deposit";
									return (
										<Paper
											variant="outlined"
											sx={{
												px: 0.7,
												py: 0.5,
												bgcolor: "rgba(245,158,11,0.08)",
												borderColor: "rgba(245,158,11,0.28)",
											}}
										>
											<Typography
												variant="caption"
												sx={{
													fontSize: "0.68rem",
													color: "#fde68a",
													display: "block",
													lineHeight: 1.35,
												}}
											>
												<strong>{selectedItem.building} math:</strong>{" "}
												{info.baseDaily}/d × {info.effPct}% eff ×{" "}
												<strong>{(info.factor * 100).toFixed(1)}%</strong> (
												{srcLabel}) ={" "}
												<strong>{info.dailyPerBldg.toFixed(1)}/d ea</strong>
												<br />
												{Math.ceil(selectedItem.qtyPerDay)}/d ÷{" "}
												{info.dailyPerBldg.toFixed(1)} ={" "}
												{(selectedItem.qtyPerDay / info.dailyPerBldg).toFixed(
													2,
												)}{" "}
												→{" "}
												<strong>
													{selectedNeed}× {selectedItem.building}
												</strong>
											</Typography>
										</Paper>
									);
								})()}

								{/* Unified Plans & Users Covering This Material (click any plan to open editor/viewer!) */}
								{(() => {
									const curTkr = selectedItem.ticker.toUpperCase();
									const coopList = resolvedCoopByTicker.get(curTkr) || [];
									type UnifiedRow = {
										key: string;
										planId?: string;
										coopId?: string;
										title: string;
										ownerName: string;
										subtitle: string;
										amount: number;
										building: string;
										badge:
											| "LIVE"
											| "LINKED"
											| "MANUAL"
											| "PLAN"
											| "PENDING"
											| "REJECTED";
										accent: string;
										mod?: boolean;
										inSector?: boolean;
										isLegacyManual?: boolean;
										isSlot?: boolean;
										slotStatus?: "pending" | "accepted" | "rejected";
										targetAccountId?: string;
									};
									const seenPlanIds = new Set<string>();
									const rows: UnifiedRow[] = [];
									const unallocatedRows: UnifiedRow[] = [];
									for (const a of coopList) {
										if (a.planId) seenPlanIds.add(a.planId);
										const isLive = a.mode === "live";
										const isSlot = a.mode === "slot";
										const slotStatus = a.status || "pending";
										rows.push({
											key: `coop-${a.id}`,
											planId: a.planId,
											coopId: a.id,
											title:
												a.note ||
												(isSlot
													? `${a.playerName} · Slot (${a.amount}× ${a.building})`
													: `${a.playerName} · ${curTkr}`),
											ownerName: a.playerName,
											subtitle: isSlot
												? slotStatus === "rejected"
													? "Invite rejected · reassign or switch sourcing"
													: a.targetAccountId === currentUserId
														? "Invited you — accept & link your live plan"
														: "Waiting for player to accept & link live"
												: isLive
													? `${a.planetNaturalId || "—"}`
													: `${a.planId ? "Editable plan" : a.note || "No plan yet"}`,
											amount: a.resolvedAmount,
											building: a.building,
											badge: isSlot
												? slotStatus === "rejected"
													? "REJECTED"
													: "PENDING"
												: isLive
													? a.isLiveSync
														? "LIVE"
														: "LINKED"
													: "MANUAL",
											accent: isSlot
												? slotStatus === "rejected"
													? "#f87171"
													: "#38bdf8"
												: playerColorByCode.get(a.playerCode.toLowerCase()) ||
													(isLive ? "#4ade80" : "#fbbf24"),
											mod: a.mod,
											inSector: a.alreadyInSectorPlan,
											isLegacyManual: a.mode === "manual" && !a.planId,
											isSlot,
											slotStatus,
											targetAccountId: a.targetAccountId,
										});
									}
									for (const pl of selectedPlans) {
										if (seenPlanIds.has(pl.id)) continue;
										seenPlanIds.add(pl.id);
										const row: UnifiedRow = {
											key: `plan-${pl.id}-${pl.building}`,
											planId: pl.id,
											title: pl.name,
											ownerName: pl.ownerName || "Me",
											subtitle: `${pl.planetNaturalId || "—"} · ${pl.inSector ? "in sector" : pl.isShared ? "shared · unallocated" : "unallocated"}`,
											amount: pl.amount,
											building: pl.building,
											badge: pl.isManualCoop
												? "MANUAL"
												: pl.isLiveSync
													? "LIVE"
													: pl.isShared
														? "LINKED"
														: "PLAN",
											accent: pl.isManualCoop
												? "#fbbf24"
												: pl.isLiveSync
													? "#4ade80"
													: pl.isShared
														? "#38bdf8"
														: "#86efac",
											inSector: pl.inSector,
										};
										if (pl.inSector) {
											rows.push(row);
										} else {
											const myNorm = (currentUserName || "")
												.trim()
												.toLowerCase();
											const isMine =
												!pl.isShared &&
												(!myNorm ||
													(pl.ownerName || "").trim().toLowerCase() ===
														myNorm ||
													!pl.ownerName);
											if (isMine) {
												unallocatedRows.push(row);
											}
										}
									}
									return (
										<Box>
											<Box
												sx={{
													display: "flex",
													alignItems: "center",
													justifyContent: "space-between",
													gap: 0.4,
													mb: 0.45,
												}}
											>
												<Box
													sx={{
														display: "flex",
														alignItems: "center",
														gap: 0.5,
														minWidth: 0,
													}}
												>
													<Typography
														variant="caption"
														fontWeight={800}
														color="text.secondary"
														sx={{ fontSize: "0.75rem", letterSpacing: 0.4 }}
													>
														PLANS &amp; USERS ({rows.length})
													</Typography>
													{selectedStatus !== "cx" &&
														selectedStatus !== "contract" &&
														selectedStatus !== "unused" &&
														(() => {
															const sfMode =
																sourcingByTicker[curTkr]?.shortfallMode ||
																"none";
															const coveredBySf =
																selectedRemaining > 0 &&
																(sfMode === "cx" || sfMode === "contract");
															return (
																<Chip
																	size="small"
																	color={
																		coveredBySf
																			? sfMode === "cx"
																				? "info"
																				: "warning"
																			: selectedRemaining > 0
																				? "error"
																				: "success"
																	}
																	variant="outlined"
																	label={
																		coveredBySf
																			? `COVERED (+${selectedRemaining} ${sfMode === "cx" ? "CX" : "CTR"})`
																			: selectedRemaining > 0
																				? `SHORT ${selectedRemaining}×`
																				: "COVERED"
																	}
																	sx={{
																		height: 19,
																		fontSize: "0.62rem",
																		fontWeight: 800,
																	}}
																/>
															);
														})()}
												</Box>
												{canEdit &&
													(onAddCoopAssignment || onCreateManualPlan) && (
														<Box
															sx={{ display: "flex", gap: 0.35, flexShrink: 0 }}
														>
															{onAddCoopAssignment && (
																<Button
																	size="small"
																	variant="outlined"
																	color="success"
																	onClick={() => setCoopModal("live")}
																	sx={{
																		py: 0,
																		px: 0.45,
																		minWidth: 0,
																		fontSize: "0.68rem",
																		fontWeight: 800,
																		textTransform: "none",
																	}}
																>
																	● Link Live
																</Button>
															)}
															{onAddCoopAssignment && (
																<Button
																	size="small"
																	variant="outlined"
																	color="info"
																	onClick={() => {
																		setSlotTargetUser(null);
																		setSlotQuery("");
																		setSlotAmount(
																			Math.max(1, selectedRemaining || 1),
																		);
																		setCoopModal("slot");
																	}}
																	sx={{
																		py: 0,
																		px: 0.45,
																		minWidth: 0,
																		fontSize: "0.68rem",
																		fontWeight: 800,
																		textTransform: "none",
																	}}
																>
																	+ Slot
																</Button>
															)}
															{onCreateManualPlan && (
																<Button
																	size="small"
																	variant="outlined"
																	color="warning"
																	onClick={() =>
																		onCreateManualPlan(selectedItem)
																	}
																	sx={{
																		py: 0,
																		px: 0.45,
																		minWidth: 0,
																		fontSize: "0.68rem",
																		fontWeight: 800,
																		textTransform: "none",
																	}}
																>
																	+ Manual Plan
																</Button>
															)}
														</Box>
													)}
											</Box>
											{rows.length === 0 ? (
												<Typography
													variant="caption"
													color="text.disabled"
													sx={{ fontSize: "0.75rem" }}
												>
													No plan covers {selectedItem.ticker} yet — click a
													planet, create a plan, link a live plan, or switch to
													CX/Contract.
												</Typography>
											) : (
												<Box
													sx={{
														display: "flex",
														flexDirection: "column",
														gap: 0.4,
													}}
												>
													{rows.map((r) => {
														const bColor =
															r.badge === "LIVE"
																? "success"
																: r.badge === "MANUAL"
																	? "warning"
																	: r.badge === "PENDING"
																		? "info"
																		: r.badge === "REJECTED"
																			? "error"
																			: r.badge === "LINKED"
																				? "info"
																				: "default";
														return (
															<Paper
																key={r.key}
																variant="outlined"
																onClick={() => {
																	if (r.planId) onOpenPlan(r.planId);
																}}
																sx={{
																	p: 0.55,
																	cursor: r.planId ? "pointer" : "default",
																	display: "flex",
																	alignItems: "center",
																	justifyContent: "space-between",
																	gap: 0.45,
																	bgcolor:
																		r.badge === "MANUAL"
																			? "rgba(245,158,11,0.08)"
																			: "rgba(22,163,74,0.08)",
																	borderColor:
																		r.badge === "MANUAL"
																			? "rgba(245,158,11,0.3)"
																			: "rgba(34,197,94,0.3)",
																	"&:hover": r.planId
																		? { borderColor: r.accent }
																		: undefined,
																}}
															>
																<Box sx={{ minWidth: 0 }}>
																	<Box
																		sx={{
																			display: "flex",
																			alignItems: "center",
																			gap: 0.4,
																		}}
																	>
																		<Typography
																			variant="caption"
																			fontWeight={800}
																			noWrap
																			sx={{
																				fontSize: "0.75rem",
																				color: r.accent,
																			}}
																		>
																			{r.badge === "MANUAL" ? "○" : "●"}{" "}
																			{r.ownerName}
																		</Typography>
																		<Chip
																			size="small"
																			color={bColor}
																			label={r.badge}
																			sx={{
																				height: 19,
																				fontSize: "0.62rem",
																				fontWeight: 800,
																			}}
																		/>
																		{r.mod && (
																			<Chip
																				size="small"
																				variant="outlined"
																				label="mod"
																				sx={{ height: 19, fontSize: "0.62rem" }}
																			/>
																		)}
																	</Box>
																	<Typography
																		variant="caption"
																		noWrap
																		sx={{
																			display: "block",
																			fontSize: "0.75rem",
																			color: "#e2e8f0",
																			fontWeight: 700,
																		}}
																	>
																		{r.title}
																	</Typography>
																	<Typography
																		variant="caption"
																		color="text.secondary"
																		noWrap
																		sx={{
																			display: "block",
																			fontSize: "0.68rem",
																		}}
																	>
																		{r.subtitle}
																		{r.planId ? " · click to open" : ""}
																	</Typography>
																</Box>
																<Box
																	sx={{
																		display: "flex",
																		alignItems: "center",
																		gap: 0.25,
																		flexShrink: 0,
																	}}
																	onClick={(e) => e.stopPropagation()}
																>
																	{r.isSlot &&
																	r.slotStatus === "pending" &&
																	r.targetAccountId === currentUserId &&
																	r.coopId &&
																	onRespondSlot ? (
																		<Box sx={{ display: "flex", gap: 0.3 }}>
																			<Button
																				size="small"
																				variant="contained"
																				color="success"
																				onClick={() =>
																					setAcceptingSlot({
																						id: r.coopId!,
																						ticker: curTkr,
																						building: r.building,
																						amount: r.amount,
																					})
																				}
																				sx={{
																					minWidth: 0,
																					py: 0.1,
																					px: 0.45,
																					fontSize: "0.62rem",
																					fontWeight: 800,
																					textTransform: "none",
																				}}
																			>
																				Accept &amp; Link
																			</Button>
																			<Button
																				size="small"
																				variant="outlined"
																				color="error"
																				onClick={() =>
																					onRespondSlot(r.coopId!, "reject")
																				}
																				sx={{
																					minWidth: 0,
																					py: 0.1,
																					px: 0.45,
																					fontSize: "0.62rem",
																					fontWeight: 800,
																					textTransform: "none",
																				}}
																			>
																				Reject
																			</Button>
																		</Box>
																	) : r.isSlot &&
																	  r.slotStatus === "pending" &&
																	  canEdit &&
																	  onCreateManualPlan ? (
																		<Button
																			size="small"
																			variant="outlined"
																			color="warning"
																			onClick={() =>
																				onCreateManualPlan(selectedItem)
																			}
																			sx={{
																				minWidth: 0,
																				py: 0.1,
																				px: 0.45,
																				fontSize: "0.62rem",
																				fontWeight: 800,
																				textTransform: "none",
																			}}
																		>
																			+ Create Plan
																		</Button>
																	) : r.isLegacyManual &&
																	  r.coopId &&
																	  canEdit &&
																	  onUpdateCoopAssignment ? (
																		<>
																			<Button
																				size="small"
																				onClick={() =>
																					onUpdateCoopAssignment(r.coopId!, {
																						amount: Math.max(1, r.amount - 1),
																					})
																				}
																				sx={{
																					minWidth: 0,
																					width: 17,
																					height: 17,
																					p: 0,
																					fontSize: "0.80rem",
																				}}
																			>
																				−
																			</Button>
																			<Typography
																				variant="caption"
																				fontWeight={800}
																				sx={{
																					fontSize: "0.75rem",
																					minWidth: 20,
																					textAlign: "center",
																				}}
																			>
																				{r.amount}×
																			</Typography>
																			<Button
																				size="small"
																				onClick={() =>
																					onUpdateCoopAssignment(r.coopId!, {
																						amount: r.amount + 1,
																					})
																				}
																				sx={{
																					minWidth: 0,
																					width: 17,
																					height: 17,
																					p: 0,
																					fontSize: "0.80rem",
																				}}
																			>
																				+
																			</Button>
																		</>
																	) : (
																		<Chip
																			size="small"
																			color={
																				r.badge === "MANUAL"
																					? "warning"
																					: "success"
																			}
																			label={`${r.amount}× ${r.building}`}
																			sx={{
																				height: 18,
																				fontSize: "0.68rem",
																				fontWeight: 800,
																			}}
																		/>
																	)}
																	{r.coopId &&
																		canEdit &&
																		onDeleteCoopAssignment && (
																			<Button
																				size="small"
																				color="error"
																				onClick={() =>
																					onDeleteCoopAssignment(r.coopId!)
																				}
																				sx={{ minWidth: 0, p: 0.15 }}
																			>
																				<CloseIcon sx={{ fontSize: 13 }} />
																			</Button>
																		)}
																</Box>
															</Paper>
														);
													})}
												</Box>
											)}
											{canEdit &&
												onSetSourcing &&
												selectedStatus !== "cx" &&
												selectedStatus !== "contract" &&
												selectedStatus !== "unused" &&
												selectedHave > 0 &&
												selectedRemaining > 0 &&
												(() => {
													const sfMode =
														sourcingByTicker[curTkr]?.shortfallMode || "none";
													const sfPartner =
														sourcingByTicker[curTkr]?.shortfallPartner || "";
													const sfDaily =
														selectedNeed > 0
															? Math.round(
																	((selectedItem.daily || 0) *
																		selectedRemaining) /
																		selectedNeed,
																)
															: 0;
													return (
														<Paper
															variant="outlined"
															sx={{
																mt: 0.65,
																p: 0.6,
																bgcolor: "rgba(15,23,42,0.55)",
																borderColor:
																	sfMode === "cx"
																		? "rgba(56,189,248,0.45)"
																		: sfMode === "contract"
																			? "rgba(245,158,11,0.45)"
																			: "rgba(148,163,184,0.22)",
															}}
														>
															<Box
																sx={{
																	display: "flex",
																	alignItems: "center",
																	justifyContent: "space-between",
																	mb: 0.4,
																}}
															>
																<Typography
																	variant="caption"
																	fontWeight={800}
																	sx={{
																		fontSize: "0.68rem",
																		color: "#cbd5e1",
																		letterSpacing: 0.35,
																	}}
																>
																	FILL SHORTFALL ({selectedRemaining}×
																	{sfDaily > 0 ? ` · ~${sfDaily}/d` : ""})
																</Typography>
															</Box>
															<Box sx={{ display: "flex", gap: 0.35 }}>
																{(["none", "cx", "contract"] as const).map(
																	(m) => (
																		<Button
																			key={m}
																			size="small"
																			variant={
																				sfMode === m ? "contained" : "outlined"
																			}
																			color={
																				m === "cx"
																					? "info"
																					: m === "contract"
																						? "warning"
																						: "inherit"
																			}
																			onClick={() =>
																				onSetSourcing(selectedItem.ticker, {
																					mode:
																						sourcingByTicker[curTkr]?.mode ||
																						"produce",
																					partners:
																						sourcingByTicker[curTkr]
																							?.partners || [],
																					shortfallMode: m,
																					shortfallPartner: sfPartner,
																				})
																			}
																			sx={{
																				flex: 1,
																				py: 0.15,
																				px: 0.4,
																				minWidth: 0,
																				fontSize: "0.68rem",
																				fontWeight: 800,
																				textTransform: "none",
																			}}
																		>
																			{m === "none"
																				? "None"
																				: m === "cx"
																					? "CX Buy"
																					: "Contract"}
																		</Button>
																	),
																)}
															</Box>
															{sfMode === "contract" && (
																<TextField
																	size="small"
																	fullWidth
																	placeholder="Partner name/code for shortfall…"
																	value={sfPartner}
																	onChange={(e) =>
																		onSetSourcing(selectedItem.ticker, {
																			mode:
																				sourcingByTicker[curTkr]?.mode ||
																				"produce",
																			partners:
																				sourcingByTicker[curTkr]?.partners ||
																				[],
																			shortfallMode: "contract",
																			shortfallPartner: e.target.value,
																		})
																	}
																	sx={{
																		mt: 0.45,
																		"& .MuiInputBase-input": {
																			py: 0.3,
																			px: 0.65,
																			fontSize: "0.75rem",
																		},
																	}}
																/>
															)}
														</Paper>
													);
												})()}
											{unallocatedRows.length > 0 && (
												<Box
													sx={{
														mt: 0.75,
														pt: 0.5,
														borderTop: "1px dashed rgba(148,163,184,0.2)",
													}}
												>
													<Typography
														variant="caption"
														fontWeight={800}
														color="text.secondary"
														sx={{
															fontSize: "0.68rem",
															letterSpacing: 0.4,
															display: "block",
															mb: 0.35,
														}}
													>
														UNALLOCATED LIVE ({unallocatedRows.length})
													</Typography>
													<Box
														sx={{
															display: "flex",
															flexDirection: "column",
															gap: 0.3,
														}}
													>
														{unallocatedRows.map((r) => {
															const committed = coopAssignments
																.filter(
																	(a) =>
																		a.mode === "live" &&
																		a.planId &&
																		a.planId === r.planId &&
																		a.ticker.toUpperCase() === curTkr,
																)
																.reduce(
																	(sum, a) => sum + (Number(a.amount) || 0),
																	0,
																);
															const freeAmt = Math.max(0, r.amount - committed);
															return (
																<Paper
																	key={r.key}
																	variant="outlined"
																	onClick={() => {
																		if (r.planId) onOpenPlan(r.planId);
																	}}
																	sx={{
																		p: 0.45,
																		cursor: r.planId ? "pointer" : "default",
																		display: "flex",
																		alignItems: "center",
																		justifyContent: "space-between",
																		gap: 0.4,
																		bgcolor: "rgba(15,23,42,0.45)",
																		borderColor: "rgba(148,163,184,0.22)",
																		borderStyle: "dashed",
																		"&:hover": r.planId
																			? { borderColor: r.accent }
																			: undefined,
																	}}
																>
																	<Box sx={{ minWidth: 0 }}>
																		<Typography
																			variant="caption"
																			noWrap
																			sx={{
																				display: "block",
																				fontSize: "0.68rem",
																				color: "#cbd5e1",
																				fontWeight: 700,
																			}}
																		>
																			{r.ownerName} · {r.title}
																		</Typography>
																		<Typography
																			variant="caption"
																			color="text.secondary"
																			noWrap
																			sx={{
																				display: "block",
																				fontSize: "0.62rem",
																			}}
																		>
																			{r.subtitle}
																			{committed > 0
																				? ` · ${freeAmt}/${r.amount} free`
																				: ""}
																			{r.planId ? " · click to open" : ""}
																		</Typography>
																	</Box>
																	<Box
																		sx={{
																			display: "flex",
																			alignItems: "center",
																			gap: 0.3,
																			flexShrink: 0,
																		}}
																		onClick={(e) => e.stopPropagation()}
																	>
																		<Chip
																			size="small"
																			variant="outlined"
																			label={
																				committed > 0
																					? `${freeAmt}/${r.amount}× free`
																					: `${r.amount}× ${r.building}`
																			}
																			sx={{
																				height: 19,
																				fontSize: "0.62rem",
																				fontWeight: 700,
																			}}
																		/>
																		{canEdit &&
																			onAddCoopAssignment &&
																			r.planId &&
																			freeAmt > 0 && (
																				<Button
																					size="small"
																					variant="contained"
																					color="success"
																					onClick={() =>
																						onAddCoopAssignment({
																							ticker: curTkr,
																							building: r.building,
																							amount: freeAmt,
																							mode: "live",
																							playerName: r.ownerName,
																							playerCode: r.ownerName,
																							planId: r.planId,
																							note: r.title,
																						})
																					}
																					sx={{
																						minWidth: 0,
																						py: 0,
																						px: 0.5,
																						height: 17,
																						fontSize: "0.62rem",
																						fontWeight: 800,
																						textTransform: "none",
																					}}
																				>
																					+ Assign
																					{committed > 0 ? ` ${freeAmt}` : ""}
																				</Button>
																			)}
																	</Box>
																</Paper>
															);
														})}
													</Box>
												</Box>
											)}
										</Box>
									);
								})()}

								{/* Mix Into Existing Plan Suggestions */}
								{selectedFitPlans.length > 0 && (
									<Box>
										<Typography
											variant="caption"
											fontWeight={800}
											color="text.secondary"
											sx={{
												display: "block",
												mb: 0.4,
												fontSize: "0.75rem",
												letterSpacing: 0.4,
											}}
										>
											MIX INTO EXISTING BASE (SAVE PERMITS)
										</Typography>
										<Box
											sx={{
												display: "flex",
												flexDirection: "column",
												gap: 0.4,
											}}
										>
											{selectedFitPlans.map((fp) => (
												<Tooltip
													key={fp.planId}
													title={`${fp.relation} — adding ~${selectedArea} area keeps this base at ${fp.permitsNeeded}p (${fp.freeInTier} free)`}
												>
													<Paper
														variant="outlined"
														onClick={() => onOpenPlan(fp.planId)}
														sx={{
															p: 0.55,
															cursor: "pointer",
															bgcolor: "rgba(56,189,248,0.08)",
															borderColor: "rgba(56,189,248,0.3)",
															"&:hover": { borderColor: "#38bdf8" },
														}}
													>
														<Typography
															variant="caption"
															fontWeight={800}
															sx={{
																display: "block",
																fontSize: "0.75rem",
																color: "#7dd3fc",
															}}
														>
															{fp.planName} · {fp.permitsNeeded}p (
															{fp.freeInTier} free)
														</Typography>
														<Typography
															variant="caption"
															color="text.secondary"
															sx={{ fontSize: "0.68rem" }}
														>
															{fp.relation}
														</Typography>
													</Paper>
												</Tooltip>
											))}
										</Box>
									</Box>
								)}

								{/* Direct Inputs (click to jump) */}
								{(graph.outAdj.get(selectedItem.ticker.toUpperCase()) || [])
									.length > 0 && (
									<Box>
										<Typography
											variant="caption"
											fontWeight={800}
											color="text.secondary"
											sx={{
												display: "block",
												mb: 0.4,
												fontSize: "0.75rem",
												letterSpacing: 0.4,
											}}
										>
											NEEDS INPUTS (CLICK TO JUMP)
										</Typography>
										<Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.45 }}>
											{(
												graph.outAdj.get(selectedItem.ticker.toUpperCase()) ||
												[]
											).map((inp) => {
												const ist = graph.statusByTicker.get(inp) || "missing";
												return (
													<Chip
														key={inp}
														size="small"
														color={
															ist === "done"
																? "success"
																: ist === "partial"
																	? "warning"
																	: ist === "cx"
																		? "info"
																		: ist === "contract"
																			? "secondary"
																			: ist === "unused"
																				? "default"
																				: "error"
														}
														variant="outlined"
														label={`${inp} · ${STATUS_STYLE[ist].label}`}
														onClick={() => setSelectedTicker(inp)}
														sx={{
															height: 20,
															fontSize: "0.68rem",
															fontWeight: 700,
															cursor: "pointer",
														}}
													/>
												);
											})}
										</Box>
									</Box>
								)}

								{/* Downstream Used By (click to jump) */}
								{(graph.inAdj.get(selectedItem.ticker.toUpperCase()) || [])
									.length > 0 && (
									<Box>
										<Typography
											variant="caption"
											fontWeight={800}
											color="text.secondary"
											sx={{
												display: "block",
												mb: 0.4,
												fontSize: "0.75rem",
												letterSpacing: 0.4,
											}}
										>
											USED BY (GOOD CO-LOCATION TARGETS)
										</Typography>
										<Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.45 }}>
											{(
												graph.inAdj.get(selectedItem.ticker.toUpperCase()) || []
											).map((dst) => {
												const dstItem = graph.itemByTicker.get(dst);
												const dstStatus =
													graph.statusByTicker.get(dst) || "missing";
												return (
													<Chip
														key={dst}
														size="small"
														color={
															dstStatus === "cx"
																? "info"
																: dstStatus === "contract"
																	? "secondary"
																	: "default"
														}
														variant="outlined"
														label={`${dst} (${dstItem?.building || ""})${dstStatus === "cx" || dstStatus === "contract" || dstStatus === "unused" ? ` · ${STATUS_STYLE[dstStatus].label}` : ""}`}
														onClick={() => setSelectedTicker(dst)}
														sx={{
															height: 20,
															fontSize: "0.68rem",
															fontWeight: 700,
															cursor: "pointer",
														}}
													/>
												);
											})}
										</Box>
									</Box>
								)}
							</Box>

							{canEdit && (
								<Box
									sx={{
										p: 1,
										borderTop: "1px solid rgba(148,163,184,0.16)",
										display: "flex",
										flexDirection: "column",
										gap: 0.55,
									}}
								>
									<Button
										size="small"
										variant="contained"
										color="success"
										fullWidth
										startIcon={<PublicIcon fontSize="small" />}
										onClick={() => onFindPlanets(selectedItem)}
										sx={{
											textTransform: "none",
											fontWeight: 800,
											fontSize: "0.80rem",
										}}
									>
										Find Planets (+ Adapted Mix)
									</Button>
									<Button
										size="small"
										variant="outlined"
										fullWidth
										startIcon={<AddIcon fontSize="small" />}
										onClick={() => onCreatePlan(selectedItem)}
										sx={{
											textTransform: "none",
											fontWeight: 700,
											fontSize: "0.80rem",
										}}
									>
										Create Plan for {selectedItem.ticker}
									</Button>
								</Box>
							)}
						</>
					)}
				</Paper>
			</Box>

			{/* Link Live PUNoted Plan Modal */}
			<Dialog
				open={coopModal === "live" && Boolean(selectedItem)}
				onClose={() => setCoopModal(null)}
				maxWidth="xs"
				fullWidth
			>
				<DialogTitle
					sx={{ py: 1, px: 2, fontSize: "0.92rem", fontWeight: 800 }}
				>
					Link Live Plan → {selectedItem?.ticker}
				</DialogTitle>
				<DialogContent
					sx={{
						px: 2,
						py: 1,
						display: "flex",
						flexDirection: "column",
						gap: 0.6,
					}}
				>
					{!selectedItem ? (
						<Typography variant="caption" color="text.secondary">
							Select a material first.
						</Typography>
					) : (
						(() => {
							const myNorm = (currentUserName || "").trim().toLowerCase();
							const myOwnLives = availableLivePlans.filter(
								(p) =>
									!myNorm ||
									(p.ownerName || "").trim().toLowerCase() === myNorm,
							);
							if (myOwnLives.length === 0) {
								return (
									<Typography variant="caption" color="text.secondary">
										No owned live plans found. Use <strong>+ Slot</strong> to
										invite another player to link their live plan.
									</Typography>
								);
							}
							return myOwnLives
								.filter(
									(p) =>
										(p.buildingCounts[selectedItem.building.toUpperCase()] ||
											0) > 0 ||
										p.outputTickers.includes(selectedItem.ticker.toUpperCase()),
								)
								.concat(
									myOwnLives.filter(
										(p) =>
											(p.buildingCounts[selectedItem.building.toUpperCase()] ||
												0) === 0 &&
											!p.outputTickers.includes(
												selectedItem.ticker.toUpperCase(),
											),
									),
								)
								.slice(0, 20)
								.map((p) => {
									const matchAmt =
										p.buildingCounts[selectedItem.building.toUpperCase()] || 0;
									return (
										<Paper
											key={p.id}
											variant="outlined"
											onClick={() => {
												if (!onAddCoopAssignment || !selectedItem) return;
												onAddCoopAssignment({
													id: `coop_live_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
													ticker: selectedItem.ticker.toUpperCase(),
													building: selectedItem.building.toUpperCase(),
													playerName: p.ownerName || "Member",
													playerCode: (p.ownerName || "MBR")
														.toUpperCase()
														.slice(0, 6),
													mode: "live",
													planId: p.id,
													amount: matchAmt || 1,
													note: p.name,
												});
												setCoopModal(null);
											}}
											sx={{
												p: 0.7,
												cursor: "pointer",
												display: "flex",
												alignItems: "center",
												justifyContent: "space-between",
												gap: 1,
												"&:hover": { borderColor: "#22c55e" },
											}}
										>
											<Box sx={{ minWidth: 0 }}>
												<Typography
													variant="caption"
													fontWeight={800}
													noWrap
													sx={{ display: "block" }}
												>
													● {p.name}
												</Typography>
												<Typography
													variant="caption"
													color="text.secondary"
													sx={{ fontSize: "0.75rem" }}
												>
													{p.ownerName || "Member"}{" "}
													{p.planetNaturalId ? `· ${p.planetNaturalId}` : ""}{" "}
													{p.isLiveSync ? "· LIVE" : ""}
												</Typography>
											</Box>
											<Chip
												size="small"
												color={matchAmt > 0 ? "success" : "default"}
												label={
													matchAmt > 0
														? `${matchAmt}× ${selectedItem.building}`
														: "Link"
												}
												sx={{
													height: 20,
													fontSize: "0.68rem",
													fontWeight: 800,
												}}
											/>
										</Paper>
									);
								});
						})()
					)}
				</DialogContent>
				<DialogActions sx={{ px: 2, py: 0.75 }}>
					<Button size="small" onClick={() => setCoopModal(null)}>
						Cancel
					</Button>
				</DialogActions>
			</Dialog>

			{/* Assign Slot Invite Dialog (owner invites a user to link their own live plan) */}
			<Dialog
				open={coopModal === "slot" && Boolean(selectedItem)}
				onClose={() => setCoopModal(null)}
				maxWidth="xs"
				fullWidth
			>
				<DialogTitle sx={{ py: 1.1, fontSize: "0.86rem", fontWeight: 800 }}>
					Assign Slot → {selectedItem?.ticker} ({selectedItem?.building})
				</DialogTitle>
				<DialogContent
					sx={{
						display: "flex",
						flexDirection: "column",
						gap: 0.85,
						pt: "8px !important",
					}}
				>
					{sectorMembers.length > 0 && (
						<Box>
							<Typography
								variant="caption"
								color="text.secondary"
								sx={{
									fontSize: "0.68rem",
									fontWeight: 700,
									display: "block",
									mb: 0.35,
								}}
							>
								SECTOR MEMBERS
							</Typography>
							<Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.4 }}>
								{sectorMembers.map((m) => {
									const nm =
										m.displayname || m.username || m.companycode || "Member";
									const selected = slotTargetUser?.accountid === m.accountid;
									return (
										<Chip
											key={m.accountid}
											size="small"
											label={nm}
											color={selected ? "info" : "default"}
											variant={selected ? "filled" : "outlined"}
											onClick={() =>
												setSlotTargetUser({
													accountid: m.accountid,
													name: nm,
													code: (m.companycode || nm).toUpperCase().slice(0, 6),
												})
											}
											sx={{
												fontSize: "0.75rem",
												fontWeight: 700,
												cursor: "pointer",
											}}
										/>
									);
								})}
							</Box>
						</Box>
					)}
					<TextField
						size="small"
						label="Search registered user"
						placeholder="Type username or company code…"
						value={slotQuery}
						onChange={(e) => setSlotQuery(e.target.value)}
					/>
					{slotResults.length > 0 && (
						<Box
							sx={{
								display: "flex",
								flexDirection: "column",
								gap: 0.35,
								maxHeight: 150,
								overflowY: "auto",
							}}
						>
							{slotResults.map((u) => {
								const nm =
									u.displayname || u.username || u.companycode || "User";
								const selected = slotTargetUser?.accountid === u.accountid;
								return (
									<Paper
										key={u.accountid}
										variant="outlined"
										onClick={() =>
											setSlotTargetUser({
												accountid: u.accountid,
												name: nm,
												code: (u.companycode || nm).toUpperCase().slice(0, 6),
											})
										}
										sx={{
											p: 0.5,
											cursor: "pointer",
											borderColor: selected ? "#38bdf8" : undefined,
											bgcolor: selected ? "rgba(56,189,248,0.12)" : undefined,
										}}
									>
										<Typography
											variant="caption"
											fontWeight={700}
											sx={{ fontSize: "0.75rem" }}
										>
											{nm} {u.companycode ? `(${u.companycode})` : ""}
										</Typography>
									</Paper>
								);
							})}
						</Box>
					)}
					<TextField
						size="small"
						type="number"
						label={`Target ${selectedItem?.building || "bldg"} count`}
						value={slotAmount}
						onChange={(e) =>
							setSlotAmount(Math.max(1, Number(e.target.value) || 1))
						}
					/>
					{slotTargetUser && (
						<Typography
							variant="caption"
							color="info.main"
							sx={{ fontSize: "0.75rem", fontWeight: 700 }}
						>
							Pending invite will be sent to {slotTargetUser.name} — only they
							can accept &amp; link their live plan.
						</Typography>
					)}
				</DialogContent>
				<DialogActions sx={{ px: 2, py: 0.75 }}>
					<Button size="small" onClick={() => setCoopModal(null)}>
						Cancel
					</Button>
					<Button
						size="small"
						variant="contained"
						color="info"
						disabled={!slotTargetUser || !onAddCoopAssignment || !selectedItem}
						onClick={() => {
							if (!slotTargetUser || !onAddCoopAssignment || !selectedItem)
								return;
							onAddCoopAssignment({
								id: `coop_slot_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
								ticker: selectedItem.ticker.toUpperCase(),
								building: selectedItem.building.toUpperCase(),
								playerName: slotTargetUser.name,
								playerCode: slotTargetUser.code,
								targetAccountId: slotTargetUser.accountid,
								mode: "slot",
								status: "pending",
								amount: slotAmount,
								note: `Slot for ${slotTargetUser.name} (${slotAmount}× ${selectedItem.building})`,
							});
							setCoopModal(null);
						}}
					>
						Send Slot Invite
					</Button>
				</DialogActions>
			</Dialog>

			{/* Accept Slot & Link Own Live Plan Dialog (only shown to invited owner!) */}
			<Dialog
				open={Boolean(acceptingSlot)}
				onClose={() => setAcceptingSlot(null)}
				maxWidth="xs"
				fullWidth
			>
				<DialogTitle sx={{ py: 1.1, fontSize: "0.86rem", fontWeight: 800 }}>
					Accept Slot &amp; Link Your Live Plan ({acceptingSlot?.ticker})
				</DialogTitle>
				<DialogContent
					sx={{
						display: "flex",
						flexDirection: "column",
						gap: 0.55,
						pt: "8px !important",
					}}
				>
					{acceptingSlot &&
						(() => {
							const myNorm = (currentUserName || "").trim().toLowerCase();
							const myLives = availableLivePlans.filter(
								(p) =>
									Boolean(p.isLiveSync) &&
									(!myNorm ||
										(p.ownerName || "").trim().toLowerCase() === myNorm),
							);
							if (myLives.length === 0) {
								return (
									<Typography variant="caption" color="text.secondary">
										No live-synced plans found on your account. Sync your PrUn
										sites first.
									</Typography>
								);
							}
							return myLives.map((p) => {
								const bKey = acceptingSlot.building.toUpperCase();
								let matchAmt = p.buildingCounts[bKey] || 0;
								if (matchAmt === 0 && ["EXT", "RIG", "COL"].includes(bKey)) {
									for (const alt of ["RIG", "COL", "EXT"]) {
										if ((p.buildingCounts[alt] || 0) > 0) {
											matchAmt = p.buildingCounts[alt];
											break;
										}
									}
								}
								return (
									<Paper
										key={p.id}
										variant="outlined"
										onClick={() => {
											onRespondSlot?.(
												acceptingSlot.id,
												"accept",
												p.id,
												p.name,
												matchAmt || acceptingSlot.amount,
											);
											setAcceptingSlot(null);
										}}
										sx={{
											p: 0.7,
											cursor: "pointer",
											display: "flex",
											alignItems: "center",
											justifyContent: "space-between",
											gap: 1,
											"&:hover": { borderColor: "#22c55e" },
										}}
									>
										<Box sx={{ minWidth: 0 }}>
											<Typography
												variant="caption"
												fontWeight={800}
												noWrap
												sx={{ display: "block" }}
											>
												● {p.name}
											</Typography>
											<Typography
												variant="caption"
												color="text.secondary"
												sx={{ fontSize: "0.75rem" }}
											>
												{p.planetNaturalId || "—"} · LIVE
											</Typography>
										</Box>
										<Chip
											size="small"
											color={matchAmt > 0 ? "success" : "default"}
											label={
												matchAmt > 0
													? `${matchAmt}× ${acceptingSlot.building}`
													: "Link"
											}
											sx={{ height: 20, fontSize: "0.68rem", fontWeight: 800 }}
										/>
									</Paper>
								);
							});
						})()}
				</DialogContent>
				<DialogActions sx={{ px: 2, py: 0.75 }}>
					<Button size="small" onClick={() => setAcceptingSlot(null)}>
						Cancel
					</Button>
				</DialogActions>
			</Dialog>
		</Box>
	);
};

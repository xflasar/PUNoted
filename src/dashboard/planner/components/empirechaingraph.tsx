import React, {
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { useNavigate } from "react-router-dom";
import {
	Accordion,
	AccordionDetails,
	AccordionSummary,
	Alert,
	Box,
	Button,
	Chip,
	CircularProgress,
	Divider,
	FormControlLabel,
	IconButton,
	InputAdornment,
	LinearProgress,
	MenuItem,
	Paper,
	Select,
	Stack,
	Switch,
	TextField,
	ToggleButton,
	ToggleButtonGroup,
	Tooltip,
	Typography,
} from "@mui/material";
import SearchIcon from "@mui/icons-material/Search";
import FitScreenIcon from "@mui/icons-material/FitScreen";
import AutoFixHighIcon from "@mui/icons-material/AutoFixHigh";
import ZoomInIcon from "@mui/icons-material/ZoomIn";
import ZoomOutIcon from "@mui/icons-material/ZoomOut";
import RefreshIcon from "@mui/icons-material/Refresh";
import CloseIcon from "@mui/icons-material/Close";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import MaterialBadge from "../../../cosm/components/materialbadge";
import { fetchEmpireChainExternalFlowsApi } from "../api";
import type {
	EmpireEvaluatedPlan,
	EmpireSupplyRoute,
} from "../empireAnalytics";
import {
	buildEmpireChainGraph,
	buildWcbCoopDemoData,
	formatCompactCurrency,
	formatCompactQty,
	traceConnectedChain,
	type ChainGraphEdge,
	type ChainGraphNode,
	type ChainGraphNodeKind,
	type MaterialAllocationRule,
} from "../empireChainGraph";
import type {
	ChainBuildingDef,
	ChainRecipeDef,
} from "../productionChainBuilder";
import type {
	EmpireChainExternalFlows,
	EmpireContractFlow,
	EmpireSector,
	SectorTransferRule,
} from "../types";
import type { StorageState } from "../../storage/types";

export interface EmpireChainGraphProps {
	empireId: string | null;
	empireName: string;
	primaryExchange: string;
	currentUserName?: string;
	canIncludeMembers: boolean;
	hasEmpireMembers: boolean;
	evaluatedPlans: EmpireEvaluatedPlan[];
	internalRoutes: EmpireSupplyRoute[];
	getMatProps: (ticker: string) => { weight: number; volume: number };
	getPrice: (ticker: string) => number;
	recipes?: ChainRecipeDef[];
	buildings?: ChainBuildingDef[];
	inputSourcingRules?: Record<string, "produce" | "cx_buy">;
	onSetInputSourcing?: (ticker: string, mode: "produce" | "cx_buy") => void;
	onClearAllInputRules?: () => void;
	allocationRules?: Record<string, MaterialAllocationRule>;
	onUpdateAllocationRule?: (
		ticker: string,
		next: MaterialAllocationRule | null,
	) => void;
	onClearAllAllocationRules?: () => void;
	planPriorities?: Record<string, number>;
	onSetPlanPriority?: (planId: string, priority: number) => void;
	sectors?: EmpireSector[];
	planSectors?: Record<string, string>;
	sectorTransfers?: SectorTransferRule[];
	onAssignPlanSector?: (planId: string, sectorId: string | null) => void;
	onAddSectorTransfer?: (rule: Omit<SectorTransferRule, "id">) => void;
	onDeleteSectorTransfer?: (transferId: string) => void;
	savingSettings?: boolean;
	skipExternalFlows?: boolean;
	storageState?: StorageState | null;
	collabCursors?: Array<{
		userId: string;
		displayName: string;
		x: number;
		y: number;
	}>;
	onWorldCursorMove?: (worldX: number, worldY: number) => void;
	remoteNodeMove?: {
		nodeId: string;
		x: number;
		y: number;
		nonce: number;
	} | null;
	onNodeMove?: (nodeId: string, x: number, y: number) => void;
	/** DB-persisted node positions loaded from the focused sector. */
	initialNodePositions?: Record<string, { x: number; y: number }>;
	/** Persists dragged node positions back to DB (owner/admin only). */
	onSaveNodePositions?: (
		positions: Record<string, { x: number; y: number }>,
	) => void;
}

const NODE_KIND_META: Record<
	ChainGraphNodeKind,
	{ badge: string; color: string }
> = {
	base: { badge: "BASE", color: "#8b7cf6" },
	sector: { badge: "SECTOR", color: "#38bdf8" },
	cx_buy: { badge: "CX BUY", color: "#38bdf8" },
	cx_sell: { badge: "CX SELL", color: "#10b981" },
	contract_buy: { badge: "CTR IN", color: "#22d3ee" },
	contract_sell: { badge: "CTR OUT", color: "#f59e0b" },
	storage: { badge: "OVERFLOW", color: "#a3e635" },
};

const MIN_ZOOM = 0.3;
const MAX_ZOOM = 2.0;
const DRAG_THRESHOLD_PX = 4;

function truncate(text: string | undefined | null, maxLen: number): string {
	const s = text || "";
	return s.length > maxLen ? `${s.slice(0, maxLen - 1)}…` : s;
}

function cubicPoint(
	t: number,
	p0x: number,
	p0y: number,
	p1x: number,
	p1y: number,
	p2x: number,
	p2y: number,
	p3x: number,
	p3y: number,
): { x: number; y: number } {
	const mt = 1 - t;
	const a = mt * mt * mt;
	const b = 3 * mt * mt * t;
	const c = 3 * mt * t * t;
	const d = t * t * t;
	return {
		x: a * p0x + b * p1x + c * p2x + d * p3x,
		y: a * p0y + b * p1y + c * p2y + d * p3y,
	};
}

export const EmpireChainGraph: React.FC<EmpireChainGraphProps> = ({
	empireId,
	empireName,
	primaryExchange,
	currentUserName = "",
	canIncludeMembers,
	hasEmpireMembers,
	evaluatedPlans,
	internalRoutes,
	getMatProps,
	getPrice,
	recipes = [],
	buildings = [],
	inputSourcingRules: controlledInputRules,
	onSetInputSourcing: controlledSetInputSourcing,
	onClearAllInputRules: controlledClearAllInputRules,
	allocationRules: controlledAllocRules,
	onUpdateAllocationRule: controlledUpdateAllocRule,
	onClearAllAllocationRules: controlledClearAllAllocRules,
	planPriorities: controlledPlanPriorities,
	onSetPlanPriority: controlledSetPlanPriority,
	sectors = [],
	planSectors = {},
	sectorTransfers = [],
	onAssignPlanSector,
	onAddSectorTransfer,
	onDeleteSectorTransfer,
	savingSettings = false,
	skipExternalFlows = false,
	storageState = null,
	collabCursors = [],
	onWorldCursorMove,
	remoteNodeMove = null,
	onNodeMove,
	initialNodePositions,
	onSaveNodePositions,
}) => {
	const containerRef = useRef<HTMLDivElement | null>(null);
	const lastGraphCursorSentRef = useRef<number>(0);
	const lastNodeMoveSentRef = useRef<number>(0);
	const navigate = useNavigate();

	// Data state from backend (read-only)
	const [days, setDays] = useState<number>(30);
	const [includeMembers, setIncludeMembers] = useState<boolean>(false);
	const [externalFlows, setExternalFlows] =
		useState<EmpireChainExternalFlows | null>(null);
	const [loading, setLoading] = useState<boolean>(false);
	const [error, setError] = useState<string | null>(null);

	// Filter toggles
	const [search, setSearch] = useState<string>("");
	const [hideCxBuys, setHideCxBuys] = useState<boolean>(false);
	const [hideCxSells, setHideCxSells] = useState<boolean>(false);
	const [hideContracts, setHideContracts] = useState<boolean>(false);
	const [hideContractsOut, setHideContractsOut] = useState<boolean>(false);
	const [showStorage, setShowStorage] = useState<boolean>(true);
	const [vcbDemoMode, setVcbDemoMode] = useState<boolean>(false);
	const [showAllLabels, setShowAllLabels] = useState<boolean>(false);
	const [showFreight, setShowFreight] = useState<boolean>(true);
	const [lineMode, setLineMode] = useState<"grouped" | "per_material">(
		"grouped",
	);
	const [viewMode, setViewMode] = useState<"plans" | "sectors">("plans");
	const [selectedSectorIds, setSelectedSectorIds] = useState<string[]>([]);
	const [showSectorLinksBar, setShowSectorLinksBar] = useState<boolean>(false);
	const [linkFromSec, setLinkFromSec] = useState<string>("");
	const [linkToSec, setLinkToSec] = useState<string>("");
	const [linkTicker, setLinkTicker] = useState<string>("");
	const [linkMode, setLinkMode] = useState<"pct" | "remaining">("pct");
	const [linkPct, setLinkPct] = useState<number>(20);
	const [showRulesBar, setShowRulesBar] = useState<boolean>(false);
	const [showMissingBar, setShowMissingBar] = useState<boolean>(false);

	// Per-empire pre-selected material allocation rules (DB-backed via BasePlanner, local fallback if standalone)
	const allocStorageKey = empireId
		? `punoted_chain_alloc_v1:${empireId}`
		: null;
	const [localAllocationRules, setLocalAllocationRules] = useState<
		Record<string, MaterialAllocationRule>
	>({});
	const allocationRules = controlledAllocRules ?? localAllocationRules;
	const planPriorities = controlledPlanPriorities ?? {};

	// Per-empire explicit input sourcing rules ("cx_buy" approves CX buying; otherwise unmatched deficits trigger warnings!)
	const inputStorageKey = empireId
		? `punoted_chain_inputs_v1:${empireId}`
		: null;
	const [localInputSourcingRules, setLocalInputSourcingRules] = useState<
		Record<string, "produce" | "cx_buy">
	>({});

	useEffect(() => {
		if (controlledInputRules !== undefined) return;
		if (!inputStorageKey) {
			setLocalInputSourcingRules({});
			return;
		}
		try {
			const raw = localStorage.getItem(inputStorageKey);
			setLocalInputSourcingRules(raw ? JSON.parse(raw) : {});
		} catch {
			setLocalInputSourcingRules({});
		}
	}, [inputStorageKey, controlledInputRules]);

	const inputSourcingRules = controlledInputRules ?? localInputSourcingRules;

	const setInputSourcing = useCallback(
		(ticker: string, mode: "produce" | "cx_buy") => {
			if (controlledSetInputSourcing) {
				controlledSetInputSourcing(ticker, mode);
				return;
			}
			setLocalInputSourcingRules((prev) => {
				const copy = { ...prev };
				if (mode === "produce") {
					delete copy[ticker];
				} else {
					copy[ticker] = "cx_buy";
				}
				if (inputStorageKey) {
					try {
						localStorage.setItem(inputStorageKey, JSON.stringify(copy));
					} catch {
						// ignore storage errors
					}
				}
				return copy;
			});
		},
		[inputStorageKey, controlledSetInputSourcing],
	);

	const clearAllInputRules = useCallback(() => {
		if (controlledClearAllInputRules) {
			controlledClearAllInputRules();
			return;
		}
		setLocalInputSourcingRules({});
		if (inputStorageKey) {
			try {
				localStorage.removeItem(inputStorageKey);
			} catch {
				// ignore storage errors
			}
		}
	}, [inputStorageKey, controlledClearAllInputRules]);

	const cxBuyRuleCount = useMemo(
		() =>
			Object.values(inputSourcingRules).filter((v) => v === "cx_buy").length,
		[inputSourcingRules],
	);

	useEffect(() => {
		if (controlledAllocRules !== undefined) return;
		if (!allocStorageKey) {
			setLocalAllocationRules({});
			return;
		}
		try {
			const raw = localStorage.getItem(allocStorageKey);
			setLocalAllocationRules(raw ? JSON.parse(raw) : {});
		} catch {
			setLocalAllocationRules({});
		}
	}, [allocStorageKey, controlledAllocRules]);

	const updateAllocationRule = useCallback(
		(ticker: string, next: MaterialAllocationRule | null) => {
			if (controlledUpdateAllocRule) {
				controlledUpdateAllocRule(ticker, next);
				return;
			}
			setLocalAllocationRules((prev) => {
				const copy = { ...prev };
				if (!next || next.mode === "auto") {
					delete copy[ticker];
				} else {
					const cxPct = Math.max(
						0,
						Math.min(100, Math.round(Number(next.cxPct) || 0)),
					);
					const contractPct = Math.max(
						0,
						Math.min(100 - cxPct, Math.round(Number(next.contractPct) || 0)),
					);
					copy[ticker] = { mode: "fixed", cxPct, contractPct };
				}
				if (allocStorageKey) {
					try {
						localStorage.setItem(allocStorageKey, JSON.stringify(copy));
					} catch {
						// ignore storage errors
					}
				}
				return copy;
			});
		},
		[allocStorageKey, controlledUpdateAllocRule],
	);

	const clearAllAllocationRules = useCallback(() => {
		if (controlledClearAllAllocRules) {
			controlledClearAllAllocRules();
			return;
		}
		setLocalAllocationRules({});
		if (allocStorageKey) {
			try {
				localStorage.removeItem(allocStorageKey);
			} catch {
				// ignore storage errors
			}
		}
	}, [allocStorageKey, controlledClearAllAllocRules]);

	const fixedRuleCount = useMemo(
		() =>
			Object.values(allocationRules).filter((r) => r.mode === "fixed").length,
		[allocationRules],
	);

	// Local view-only layout & camera state (future WebSocket sync attaches here)
	const nodePosStorageKey = `punoted_chain_node_pos_v1:${empireId || "default"}:${(selectedSectorIds || []).slice().sort().join(",") || "all"}`;
	const hasDbPositions = Boolean(
		initialNodePositions && Object.keys(initialNodePositions).length > 0,
	);
	const [nodeOverrides, setNodeOverrides] = useState<
		Record<string, { x: number; y: number }>
	>(() => {
		if (hasDbPositions && initialNodePositions)
			return { ...initialNodePositions };
		try {
			const raw = localStorage.getItem(nodePosStorageKey);
			if (!raw) return {};
			const parsed = JSON.parse(raw);
			return parsed && typeof parsed === "object" ? parsed : {};
		} catch {
			return {};
		}
	});
	const dbPosSig = useMemo(
		() => (initialNodePositions ? JSON.stringify(initialNodePositions) : ""),
		[initialNodePositions],
	);
	useEffect(() => {
		if (hasDbPositions && initialNodePositions) {
			setNodeOverrides({ ...initialNodePositions });
			return;
		}
		try {
			const raw = localStorage.getItem(nodePosStorageKey);
			if (!raw) {
				setNodeOverrides({});
				return;
			}
			const parsed = JSON.parse(raw);
			setNodeOverrides(parsed && typeof parsed === "object" ? parsed : {});
		} catch {
			setNodeOverrides({});
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [nodePosStorageKey, dbPosSig]);
	const lastSavedPosSigRef = useRef<string>(dbPosSig);
	useEffect(() => {
		try {
			if (Object.keys(nodeOverrides).length === 0) {
				localStorage.removeItem(nodePosStorageKey);
			} else {
				localStorage.setItem(nodePosStorageKey, JSON.stringify(nodeOverrides));
			}
		} catch {
			// ignore quota errors
		}
		if (!onSaveNodePositions) return;
		const nextSig = JSON.stringify(nodeOverrides);
		if (nextSig === lastSavedPosSigRef.current || nextSig === "{}") return;
		const timer = window.setTimeout(() => {
			lastSavedPosSigRef.current = nextSig;
			onSaveNodePositions(nodeOverrides);
		}, 700);
		return () => window.clearTimeout(timer);
	}, [nodePosStorageKey, nodeOverrides, onSaveNodePositions]);
	const [view, setView] = useState<{ x: number; y: number; k: number }>({
		x: 24,
		y: 24,
		k: 0.85,
	});
	const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
	const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
	const [isPanning, setIsPanning] = useState<boolean>(false);

	// rAF throttle ref for butter-smooth panning / dragging even while tracing
	const rafRef = useRef<number | null>(null);
	const pendingDragRef = useRef<{
		mode: "pan" | "node";
		nodeId?: string;
		x: number;
		y: number;
	} | null>(null);

	// Drag interaction tracking so panning/dragging never triggers accidental deselect
	const dragRef = useRef<{
		mode: "pan" | "node";
		nodeId?: string;
		startClientX: number;
		startClientY: number;
		originX: number;
		originY: number;
		didDrag: boolean;
	} | null>(null);

	const loadExternalFlows = useCallback(async () => {
		if (!empireId || skipExternalFlows) {
			const sectorPlannedContracts = (sectors || []).flatMap((sec) =>
				(sec.plannedContracts || []).map((pc, idx) => ({
					id: `${sec.id}-${pc.id || idx}`,
					ticker: (pc.ticker || "").toUpperCase(),
					direction: pc.direction === "out" ? "out" : "in",
					partnerName: pc.partner || "Planned Partner",
					partnerCode: pc.partner || "",
					quantity: Number(pc.qtyPerDay || 0),
					dailyRate: Number(pc.qtyPerDay || 0),
					pricePerUnit: Number(pc.pricePerUnit || 0),
					currency: pc.currency || "ICA",
					status: "PLANNED",
					isPlanned: true,
				})),
			);
			setExternalFlows(
				sectorPlannedContracts.length > 0
					? ({
							cx: { openOrders: [], recentTrades: [] },
							contracts: sectorPlannedContracts,
							storage: [],
						} as any)
					: null,
			);
			setError(null);
			setLoading(false);
			return;
		}
		setLoading(true);
		setError(null);
		try {
			const data = await fetchEmpireChainExternalFlowsApi(empireId, {
				days,
				includeMembers: canIncludeMembers && includeMembers,
			});
			setExternalFlows(data);
		} catch (err: any) {
			setError(
				err?.message || "Failed to load CX & contract flows from backend.",
			);
		} finally {
			setLoading(false);
		}
	}, [empireId, skipExternalFlows, days, canIncludeMembers, includeMembers]);

	useEffect(() => {
		loadExternalFlows();
	}, [loadExternalFlows]);

	const vcbDemo = useMemo(
		() =>
			vcbDemoMode
				? buildWcbCoopDemoData({
						currentUserName,
						recipes,
						buildings,
						getPrice,
						getMatProps,
					})
				: null,
		[vcbDemoMode, currentUserName, recipes, buildings, getPrice, getMatProps],
	);

	const graph = useMemo(() => {
		const isSingleSectorFocus =
			skipExternalFlows ||
			(Array.isArray(selectedSectorIds) &&
				selectedSectorIds.length === 1 &&
				selectedSectorIds[0] !== "__unassigned__");
		const plannedContractsList = isSingleSectorFocus
			? (sectors || [])
					.filter((s) =>
						skipExternalFlows || !selectedSectorIds?.length
							? true
							: selectedSectorIds.includes(s.id),
					)
					.flatMap((sec) =>
						(sec.plannedContracts || []).map((pc, idx) => ({
							id: `${sec.id}-${pc.id || idx}`,
							ticker: (pc.ticker || "").toUpperCase(),
							direction: pc.direction === "out" ? "out" : "in",
							partnerName: pc.partner || "Planned Partner",
							partnerCode: pc.partner || "",
							quantity: Number(pc.qtyPerDay || 0),
							dailyRate: Number(pc.qtyPerDay || 0),
							pricePerUnit: Number(pc.pricePerUnit || 0),
							currency: pc.currency || "ICA",
							status: "PLANNED",
							isPlanned: true,
						})),
					)
			: [];
		const effectiveExternalFlows = vcbDemo
			? vcbDemo.externalFlows
			: isSingleSectorFocus
				? plannedContractsList.length > 0
					? ({
							cx: { openOrders: [], recentTrades: [] },
							contracts: plannedContractsList,
							storage: [],
						} as any)
					: null
				: externalFlows;

		const focusedSectors = (sectors || []).filter((s) =>
			skipExternalFlows || !selectedSectorIds?.length
				? true
				: selectedSectorIds.includes(s.id),
		);
		const effectivePlanSectors = { ...(planSectors || {}) };
		for (const sec of focusedSectors) {
			for (const a of (sec as any).coopAssignments || []) {
				if (a?.planId && !effectivePlanSectors[a.planId]) {
					effectivePlanSectors[a.planId] = sec.id;
				}
			}
		}

		const built = buildEmpireChainGraph({
			evaluatedPlans: vcbDemo ? vcbDemo.evaluatedPlans : evaluatedPlans,
			internalRoutes: vcbDemo ? vcbDemo.internalRoutes : internalRoutes,
			primaryExchange,
			externalFlows: effectiveExternalFlows,
			getMatProps,
			getPrice,
			hideCxBuys,
			hideCxSells: vcbDemo ? true : hideCxSells,
			hideContracts,
			hideContractsOut: vcbDemo ? true : hideContractsOut,
			showStorage: vcbDemo ? false : showStorage,
			currentUserName,
			lineMode,
			allocationRules: vcbDemo ? {} : allocationRules,
			inputSourcingRules: vcbDemo
				? vcbDemo.inputSourcingRules
				: inputSourcingRules,
			planPriorities: vcbDemo ? {} : planPriorities,
			sectors: vcbDemo ? vcbDemo.sectors : sectors,
			planSectors: vcbDemo ? vcbDemo.planSectors : effectivePlanSectors,
			sectorTransfers: vcbDemo ? [] : sectorTransfers,
			selectedSectorIds: vcbDemo ? undefined : selectedSectorIds,
			viewMode: vcbDemo ? "plans" : viewMode,
		});

		// Always show the 4 sector hub nodes (CX Buy, Contracts In, CX Sell, Contracts Out) when a sector is focused,
		// matching owner and secondary accounts identically even when a sector has 0 plans yet.
		if (!vcbDemo && isSingleSectorFocus) {
			const existingIds = new Set(built.nodes.map((n) => n.id));
			const ensureHub = (
				id: string,
				kind: ChainGraphNodeKind,
				label: string,
				subtitle: string,
				primaryMetric: string,
				secondaryMetric: string,
				accent: string,
				x: number,
				y: number,
				hidden: boolean,
			) => {
				if (hidden || existingIds.has(id)) return;
				built.nodes.push({
					id,
					kind,
					label,
					subtitle,
					primaryMetric,
					secondaryMetric,
					accent,
					x,
					y,
					width: 220,
					height: 92,
					dailyValue: 0,
					layer: x < 300 ? 0 : 2,
				});
			};
			const cxMats = new Map<string, "full" | "partial">();
			const ctrInMats = new Map<string, "full" | "partial">();
			for (const sec of focusedSectors) {
				const src = ((sec as any).sourcing || {}) as Record<string, any>;
				for (const [tkr, rule] of Object.entries(src)) {
					if (rule?.mode === "cx") cxMats.set(tkr, "full");
					else if (rule?.shortfallMode === "cx") cxMats.set(tkr, "partial");
					if (rule?.mode === "contract") ctrInMats.set(tkr, "full");
					else if (rule?.shortfallMode === "contract")
						ctrInMats.set(tkr, "partial");
				}
			}
			const cxList = Array.from(cxMats.keys());
			const ctrList = Array.from(ctrInMats.keys());
			const cxMatEntries = Array.from(cxMats.entries()).map(
				([ticker, mode]) => ({ ticker, mode }),
			);
			const ctrMatEntries = Array.from(ctrInMats.entries()).map(
				([ticker, mode]) => ({ ticker, mode }),
			);

			ensureHub(
				`cx-buy-${(primaryExchange || "IC1").toUpperCase()}`,
				"cx_buy",
				`CX Buy · ${(primaryExchange || "IC1").toUpperCase()}`,
				cxList.length > 0
					? `${cxList.length} mat${cxList.length === 1 ? "" : "s"} · sector-scoped`
					: "Sector-scoped CX buys",
				cxList.length > 0
					? cxList.slice(0, 5).join(", ") +
							(cxList.length > 5 ? ` +${cxList.length - 5}` : "")
					: "0 materials",
				cxList.length > 0 ? "From Chain Guide sourcing" : "No CX materials set",
				"#38bdf8",
				80,
				120,
				hideCxBuys,
			);
			const cxBuyNode = built.nodes.find((n) => n.kind === "cx_buy");
			if (cxBuyNode) {
				(cxBuyNode as any).sectorGuideMats = cxMatEntries;
			}
			ensureHub(
				"contracts-in",
				"contract_buy",
				"Contracts In",
				ctrList.length > 0
					? `${ctrList.length} mat${ctrList.length === 1 ? "" : "s"} · sector-scoped`
					: "Sector-scoped contracts",
				ctrList.length > 0
					? ctrList.slice(0, 5).join(", ") +
							(ctrList.length > 5 ? ` +${ctrList.length - 5}` : "")
					: "0 materials",
				ctrList.length > 0
					? "From Chain Guide sourcing"
					: "No contract materials set",
				"#22d3ee",
				80,
				260,
				hideContracts,
			);
			const ctrInNode = built.nodes.find((n) => n.kind === "contract_buy");
			if (ctrInNode) {
				(ctrInNode as any).sectorGuideMats = ctrMatEntries;
			}
			ensureHub(
				`cx-sell-${(primaryExchange || "IC1").toUpperCase()}`,
				"cx_sell",
				`CX Sell · ${(primaryExchange || "IC1").toUpperCase()}`,
				"0 open · sector-scoped",
				"0/d",
				"No orders yet",
				"#34d399",
				680,
				120,
				hideCxSells,
			);
			ensureHub(
				"contracts-out",
				"contract_sell",
				"Contracts Out",
				"0 partners · sector-scoped",
				"0 contract lines",
				"Sector planned contracts",
				"#f59e0b",
				680,
				260,
				hideContractsOut,
			);
		}

		// Guarantee clean Left (Inputs) -> Center (Bases/Sectors) -> Right (Outputs) columns with ZERO overlap:
		//   Left:  CX Buy, Contracts In
		//   Right: CX Sell, Contracts Out, Overflow Storage
		const middleNodes = built.nodes.filter(
			(n) => n.kind === "base" || n.kind === "sector",
		);
		const leftNodes = built.nodes
			.filter((n) => n.kind === "cx_buy" || n.kind === "contract_buy")
			.sort(
				(a, b) =>
					(a.kind === "cx_buy" ? -1 : 1) - (b.kind === "cx_buy" ? -1 : 1),
			);
		const rightOrder: Record<string, number> = {
			cx_sell: 0,
			contract_sell: 1,
			storage: 2,
		};
		const rightNodes = built.nodes
			.filter(
				(n) =>
					n.kind === "cx_sell" ||
					n.kind === "contract_sell" ||
					n.kind === "storage",
			)
			.sort((a, b) => (rightOrder[a.kind] ?? 9) - (rightOrder[b.kind] ?? 9));

		const HUB_GAP_X = 96;
		const HUB_GAP_Y = 28;
		const minMidX =
			middleNodes.length > 0 ? Math.min(...middleNodes.map((n) => n.x)) : 380;
		const maxMidRight =
			middleNodes.length > 0
				? Math.max(...middleNodes.map((n) => n.x + (n.width || 220)))
				: 600;
		const minMidY =
			middleNodes.length > 0 ? Math.min(...middleNodes.map((n) => n.y)) : 120;
		const maxMidBottom =
			middleNodes.length > 0
				? Math.max(...middleNodes.map((n) => n.y + (n.height || 92)))
				: 420;
		const midCenterY = (minMidY + maxMidBottom) / 2;

		const leftW =
			leftNodes.length > 0
				? Math.max(...leftNodes.map((n) => n.width || 220))
				: 220;
		const leftX = minMidX - leftW - HUB_GAP_X;
		const leftTotalH =
			leftNodes.reduce((s, n) => s + (n.height || 92), 0) +
			Math.max(0, leftNodes.length - 1) * HUB_GAP_Y;
		let curLY = midCenterY - leftTotalH / 2;
		for (const ln of leftNodes) {
			ln.x = leftX;
			ln.y = Math.round(curLY);
			curLY += (ln.height || 92) + HUB_GAP_Y;
		}

		const rightX = maxMidRight + HUB_GAP_X;
		const rightTotalH =
			rightNodes.reduce((s, n) => s + (n.height || 92), 0) +
			Math.max(0, rightNodes.length - 1) * HUB_GAP_Y;
		let curRY = midCenterY - rightTotalH / 2;
		for (const rn of rightNodes) {
			rn.x = rightX;
			rn.y = Math.round(curRY);
			curRY += (rn.height || 92) + HUB_GAP_Y;
		}

		return built;
	}, [
		vcbDemo,
		evaluatedPlans,
		internalRoutes,
		primaryExchange,
		externalFlows,
		getMatProps,
		getPrice,
		hideCxBuys,
		hideCxSells,
		hideContracts,
		hideContractsOut,
		showStorage,
		currentUserName,
		lineMode,
		allocationRules,
		inputSourcingRules,
		planPriorities,
		sectors,
		planSectors,
		sectorTransfers,
		selectedSectorIds,
		viewMode,
	]);

	const missingChecklist = useMemo(() => {
		const map = new Map<
			string,
			{
				ticker: string;
				totalDeficit: number;
				dailyCost: number;
				bases: string[];
			}
		>();
		for (const n of graph.nodes) {
			if (n.kind !== "base" || !n.missingInputs) continue;
			for (const mi of n.missingInputs) {
				const cur = map.get(mi.ticker) || {
					ticker: mi.ticker,
					totalDeficit: 0,
					dailyCost: 0,
					bases: [],
				};
				cur.totalDeficit += mi.missingPerDay;
				cur.dailyCost += mi.dailyCost;
				if (!cur.bases.includes(n.label)) cur.bases.push(n.label);
				map.set(mi.ticker, cur);
			}
		}
		return Array.from(map.values()).sort(
			(a, b) => b.dailyCost - a.dailyCost || b.totalDeficit - a.totalDeficit,
		);
	}, [graph.nodes]);

	const positionedNodes = useMemo<ChainGraphNode[]>(() => {
		const nodes = graph.nodes.map((n) => {
			const ov = nodeOverrides[n.id];
			return ov ? { ...n, x: ov.x, y: ov.y } : { ...n };
		});

		const activeSectors = vcbDemo ? vcbDemo.sectors : sectors;
		if (viewMode === "plans" && activeSectors.length > 0) {
			const padX = 18;
			const padTop = 32;
			const padBottom = 16;
			const gap = 24;

			const boxes: Array<{
				id: string;
				x: number;
				y: number;
				maxX: number;
				maxY: number;
			}> = [];
			const bySector = new Map<string, ChainGraphNode[]>();
			for (const n of nodes) {
				if (n.kind !== "base" || !n.sectorId) continue;
				if (!activeSectors.some((s) => s.id === n.sectorId)) continue;
				const list = bySector.get(n.sectorId) || [];
				list.push(n);
				bySector.set(n.sectorId, list);
			}
			for (const [id, list] of bySector.entries()) {
				boxes.push({
					id,
					x: Math.min(...list.map((n) => n.x)) - padX,
					y: Math.min(...list.map((n) => n.y)) - padTop,
					maxX: Math.max(...list.map((n) => n.x + n.width)) + padX,
					maxY: Math.max(...list.map((n) => n.y + n.height)) + padBottom,
				});
			}

			// Ensure no node outside a sector overlaps inside that sector's bounding box
			for (const n of nodes) {
				for (let pass = 0; pass < 3; pass++) {
					let moved = false;
					for (const b of boxes) {
						if (n.kind === "base" && n.sectorId === b.id) continue;
						const nx1 = n.x;
						const ny1 = n.y;
						const nx2 = n.x + n.width;
						const ny2 = n.y + n.height;
						if (
							nx2 > b.x - gap &&
							nx1 < b.maxX + gap &&
							ny2 > b.y - gap &&
							ny1 < b.maxY + gap
						) {
							const pushLeft = nx2 - (b.x - gap);
							const pushRight = b.maxX + gap - nx1;
							const pushUp = ny2 - (b.y - gap);
							const pushDown = b.maxY + gap - ny1;
							const minPush = Math.min(pushLeft, pushRight, pushUp, pushDown);
							if (minPush === pushLeft) n.x -= pushLeft;
							else if (minPush === pushRight) n.x += pushRight;
							else if (minPush === pushUp) n.y -= pushUp;
							else n.y += pushDown;
							moved = true;
						}
					}
					if (!moved) break;
				}
			}
		}

		return nodes;
	}, [graph.nodes, nodeOverrides, viewMode, vcbDemo, sectors]);

	const nodeById = useMemo(
		() => new Map(positionedNodes.map((n) => [n.id, n])),
		[positionedNodes],
	);

	// Live bounding boxes around member bases in Plans view (hugs nodes smoothly as they're dragged)
	const sectorBoundaries = useMemo(() => {
		const activeSectors = vcbDemo ? vcbDemo.sectors : sectors;
		if (viewMode !== "plans" || activeSectors.length === 0) return [];
		const groups = new Map<
			string,
			{ name: string; color: string; nodes: ChainGraphNode[] }
		>();
		for (const n of positionedNodes) {
			if (n.kind !== "base" || !n.sectorId) continue;
			const sec = activeSectors.find((s) => s.id === n.sectorId);
			if (!sec) continue;
			const g = groups.get(sec.id) || {
				name: sec.name,
				color: sec.color,
				nodes: [],
			};
			g.nodes.push(n);
			groups.set(sec.id, g);
		}
		const padX = 18;
		const padTop = 32;
		const padBottom = 16;
		return Array.from(groups.entries()).map(([id, g]) => {
			const minX = Math.min(...g.nodes.map((n) => n.x)) - padX;
			const minY = Math.min(...g.nodes.map((n) => n.y)) - padTop;
			const maxX = Math.max(...g.nodes.map((n) => n.x + n.width)) + padX;
			const maxY = Math.max(...g.nodes.map((n) => n.y + n.height)) + padBottom;
			return {
				id,
				name: g.name,
				color: g.color,
				count: g.nodes.length,
				x: minX,
				y: minY,
				width: maxX - minX,
				height: maxY - minY,
			};
		});
	}, [viewMode, vcbDemo, sectors, positionedNodes]);

	const edgeById = useMemo(
		() => new Map(graph.edges.map((e) => [e.id, e])),
		[graph.edges],
	);

	const fitView = useCallback(() => {
		const el = containerRef.current;
		if (!el || graph.bounds.width <= 0 || graph.bounds.height <= 0) return;
		const rect = el.getBoundingClientRect();
		const cw = Math.max(320, rect.width);
		const ch = Math.max(300, rect.height);
		const scaleX = (cw - 36) / graph.bounds.width;
		const scaleY = (ch - 36) / graph.bounds.height;
		const k = Math.max(MIN_ZOOM, Math.min(1.0, Math.min(scaleX, scaleY)));
		const x = (cw - graph.bounds.width * k) / 2;
		const y = (ch - graph.bounds.height * k) / 2;
		setView({ x, y, k });
	}, [graph.bounds.width, graph.bounds.height]);

	useEffect(() => {
		const id = window.setTimeout(() => fitView(), 60);
		return () => window.clearTimeout(id);
	}, [empireId, graph.summary.baseCount, fitView]);

	const handleResetLayout = () => {
		setNodeOverrides({});
		window.setTimeout(() => fitView(), 20);
	};

	const queryLower = search.trim().toLowerCase();
	const searchMatches = useMemo(() => {
		if (!queryLower) return null;
		const hits = new Set<string>();
		for (const n of positionedNodes) {
			if (n.searchText.includes(queryLower)) hits.add(n.id);
		}
		return hits;
	}, [positionedNodes, queryLower]);

	const traced = useMemo(() => {
		if (selectedNodeId && nodeById.has(selectedNodeId)) {
			return traceConnectedChain(selectedNodeId, graph.edges);
		}
		if (selectedEdgeId && edgeById.has(selectedEdgeId)) {
			const edge = edgeById.get(selectedEdgeId)!;
			return {
				nodeIds: new Set([edge.source, edge.target]),
				edgeIds: new Set([edge.id]),
			};
		}
		return null;
	}, [selectedNodeId, selectedEdgeId, nodeById, edgeById, graph.edges]);

	const selectedNode = selectedNodeId
		? nodeById.get(selectedNodeId) || null
		: null;
	const selectedEdge = selectedEdgeId
		? edgeById.get(selectedEdgeId) || null
		: null;

	const maxEdgeWeight = useMemo(
		() =>
			Math.max(
				1,
				...graph.edges.map((e) => Math.max(e.totalWeightT, e.totalVolumeM3)),
			),
		[graph.edges],
	);

	// Order edges so selected / traced edges paint on top without hover-triggered re-sorting
	const orderedEdges = useMemo(() => {
		return graph.edges.slice().sort((a, b) => {
			const scoreA =
				(selectedEdgeId === a.id ? 2 : 0) + (traced?.edgeIds.has(a.id) ? 1 : 0);
			const scoreB =
				(selectedEdgeId === b.id ? 2 : 0) + (traced?.edgeIds.has(b.id) ? 1 : 0);
			return scoreA - scoreB;
		});
	}, [graph.edges, selectedEdgeId, traced]);

	// Pointer handlers (clean select / reselect / deselect vs drag)
	const handleCanvasPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
		if (e.button !== 0) return;
		dragRef.current = {
			mode: "pan",
			startClientX: e.clientX,
			startClientY: e.clientY,
			originX: view.x,
			originY: view.y,
			didDrag: false,
		};
		e.currentTarget.setPointerCapture(e.pointerId);
	};

	const handleNodePointerDown = (
		e: React.PointerEvent<SVGGElement>,
		node: ChainGraphNode,
	) => {
		e.stopPropagation();
		if (e.button !== 0) return;
		dragRef.current = {
			mode: "node",
			nodeId: node.id,
			startClientX: e.clientX,
			startClientY: e.clientY,
			originX: node.x,
			originY: node.y,
			didDrag: false,
		};
		(
			e.currentTarget.ownerSVGElement as SVGSVGElement | null
		)?.setPointerCapture(e.pointerId);
	};

	const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
		if (onWorldCursorMove) {
			const now = Date.now();
			if (now - lastGraphCursorSentRef.current >= 65) {
				const rect = e.currentTarget.getBoundingClientRect();
				if (rect.width > 0 && rect.height > 0) {
					lastGraphCursorSentRef.current = now;
					const worldX = (e.clientX - rect.left - view.x) / view.k;
					const worldY = (e.clientY - rect.top - view.y) / view.k;
					onWorldCursorMove(Math.round(worldX), Math.round(worldY));
				}
			}
		}
		const drag = dragRef.current;
		if (!drag) return;
		const dx = e.clientX - drag.startClientX;
		const dy = e.clientY - drag.startClientY;
		if (!drag.didDrag && Math.hypot(dx, dy) >= DRAG_THRESHOLD_PX) {
			drag.didDrag = true;
			if (drag.mode === "pan") setIsPanning(true);
		}
		if (!drag.didDrag) return;
		pendingDragRef.current =
			drag.mode === "pan"
				? { mode: "pan", x: drag.originX + dx, y: drag.originY + dy }
				: {
						mode: "node",
						nodeId: drag.nodeId,
						x: drag.originX + dx / view.k,
						y: drag.originY + dy / view.k,
					};
		if (rafRef.current === null) {
			rafRef.current = window.requestAnimationFrame(() => {
				rafRef.current = null;
				const next = pendingDragRef.current;
				pendingDragRef.current = null;
				if (!next) return;
				if (next.mode === "pan") {
					setView((prev) => ({ ...prev, x: next.x, y: next.y }));
				} else if (next.nodeId) {
					const id = next.nodeId;
					setNodeOverrides((prev) => ({
						...prev,
						[id]: { x: next.x, y: next.y },
					}));
					if (onNodeMove) {
						const now = Date.now();
						if (now - lastNodeMoveSentRef.current >= 50) {
							lastNodeMoveSentRef.current = now;
							onNodeMove(id, Math.round(next.x), Math.round(next.y));
						}
					}
				}
			});
		}
	};

	useEffect(() => {
		if (!remoteNodeMove) return;
		setNodeOverrides((prev) => ({
			...prev,
			[remoteNodeMove.nodeId]: { x: remoteNodeMove.x, y: remoteNodeMove.y },
		}));
	}, [remoteNodeMove]);

	const handlePointerUp = () => {
		if (rafRef.current !== null) {
			window.cancelAnimationFrame(rafRef.current);
			rafRef.current = null;
		}
		const pending = pendingDragRef.current;
		pendingDragRef.current = null;
		if (pending) {
			if (pending.mode === "pan") {
				setView((prev) => ({ ...prev, x: pending.x, y: pending.y }));
			} else if (pending.nodeId) {
				const id = pending.nodeId;
				setNodeOverrides((prev) => ({
					...prev,
					[id]: { x: pending.x, y: pending.y },
				}));
			}
		}
		const drag = dragRef.current;
		if (!drag) {
			setIsPanning(false);
			return;
		}
		if (drag.didDrag && drag.mode === "node" && drag.nodeId && onNodeMove) {
			const pos = nodeOverrides[drag.nodeId];
			if (pos) onNodeMove(drag.nodeId, Math.round(pos.x), Math.round(pos.y));
		}
		dragRef.current = null;
		setIsPanning(false);
		if (!drag) return;
		if (!drag.didDrag) {
			if (drag.mode === "pan") {
				// True click on empty canvas -> deselect
				setSelectedNodeId(null);
				setSelectedEdgeId(null);
			} else if (drag.mode === "node" && drag.nodeId) {
				// True click on node -> select & keep selected (or switch to newly clicked node)
				setSelectedNodeId(drag.nodeId);
				setSelectedEdgeId(null);
			}
		}
	};

	const handleWheel = (e: React.WheelEvent<SVGSVGElement>) => {
		e.preventDefault();
		const el = containerRef.current;
		if (!el) return;
		const rect = el.getBoundingClientRect();
		const mx = e.clientX - rect.left;
		const my = e.clientY - rect.top;
		const factor = e.deltaY < 0 ? 1.12 : 0.89;
		setView((prev) => {
			const nextK = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, prev.k * factor));
			const ratio = nextK / prev.k;
			return {
				k: nextK,
				x: mx - (mx - prev.x) * ratio,
				y: my - (my - prev.y) * ratio,
			};
		});
	};

	const adjustZoom = (mult: number) => {
		const el = containerRef.current;
		const rect = el?.getBoundingClientRect();
		const mx = rect ? rect.width / 2 : 400;
		const my = rect ? rect.height / 2 : 260;
		setView((prev) => {
			const nextK = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, prev.k * mult));
			const ratio = nextK / prev.k;
			return {
				k: nextK,
				x: mx - (mx - prev.x) * ratio,
				y: my - (my - prev.y) * ratio,
			};
		});
	};

	const selectedNodeInbound = useMemo(
		() =>
			selectedNode
				? graph.edges.filter((e) => e.target === selectedNode.id)
				: [],
		[selectedNode, graph.edges],
	);
	const selectedNodeOutbound = useMemo(
		() =>
			selectedNode
				? graph.edges.filter((e) => e.source === selectedNode.id)
				: [],
		[selectedNode, graph.edges],
	);

	return (
		<Box
			sx={{
				display: "flex",
				flexDirection: "column",
				gap: 1,
				flex: 1,
				minHeight: 540,
				minWidth: 0,
			}}
		>
			{/* Controls Toolbar */}
			<Paper
				variant="outlined"
				sx={{
					p: 0.85,
					bgcolor: "rgba(14, 14, 30, 0.82)",
					display: "flex",
					flexWrap: "wrap",
					alignItems: "center",
					justifyContent: "space-between",
					gap: 0.85,
				}}
			>
				<Stack
					direction="row"
					spacing={0.75}
					flexWrap="wrap"
					useFlexGap
					sx={{
						width: "100%",
						alignItems: "center",
						justifyContent: "space-evenly",
					}}
				>
					<TextField
						size="small"
						placeholder="Search base, mat, partner…"
						value={search}
						onChange={(e) => setSearch(e.target.value)}
						InputProps={{
							startAdornment: (
								<InputAdornment position="start">
									<SearchIcon
										fontSize="small"
										sx={{ color: "text.secondary" }}
									/>
								</InputAdornment>
							),
						}}
						sx={{
							width: 210,
							"& .MuiInputBase-input": { py: 0.55, fontSize: "0.78rem" },
						}}
					/>

					{!skipExternalFlows && (
						<Select
							size="small"
							value={days}
							onChange={(e) => setDays(Number(e.target.value))}
							sx={{ fontSize: "0.76rem", "& .MuiSelect-select": { py: 0.5 } }}
						>
							<MenuItem value={30}>30 days</MenuItem>
							<MenuItem value={90}>3 months (90d)</MenuItem>
							<MenuItem value={180}>6 months (180d)</MenuItem>
							<MenuItem value={365}>1 year (365d)</MenuItem>
							<MenuItem value={0}>All time</MenuItem>
						</Select>
					)}

					<ToggleButtonGroup
						size="small"
						exclusive
						value={lineMode}
						onChange={(_, v) => {
							if (v) setLineMode(v);
						}}
					>
						<ToggleButton
							value="grouped"
							sx={{ px: 0.9, py: 0.35, fontSize: "0.80rem", fontWeight: 700 }}
						>
							Grouped
						</ToggleButton>
						<ToggleButton
							value="per_material"
							sx={{
								px: 0.9,
								py: 0.3,
								fontSize: "0.72rem",
								fontWeight: 700,
								whiteSpace: "nowrap",
							}}
						>
							Per Mat
						</ToggleButton>
					</ToggleButtonGroup>

					{sectors.length > 0 && (
						<ToggleButtonGroup
							size="small"
							exclusive
							value={viewMode}
							onChange={(_, v) => {
								if (v) {
									setViewMode(v);
									setNodeOverrides({});
								}
							}}
						>
							<ToggleButton
								value="plans"
								sx={{
									px: 0.9,
									py: 0.3,
									fontSize: "0.72rem",
									fontWeight: 700,
									whiteSpace: "nowrap",
								}}
							>
								Plans
							</ToggleButton>
							<ToggleButton
								value="sectors"
								sx={{
									px: 0.9,
									py: 0.3,
									fontSize: "0.72rem",
									fontWeight: 700,
									whiteSpace: "nowrap",
								}}
							>
								Sectors
							</ToggleButton>
						</ToggleButtonGroup>
					)}

					<Divider
						orientation="vertical"
						flexItem
						sx={{ mx: 0.25, my: 0.4, borderColor: "rgba(148,163,184,0.22)" }}
					/>

					{(
						[
							{
								label: "CX In",
								active: !hideCxBuys,
								color: "#38bdf8",
								toggle: () => setHideCxBuys((v) => !v),
							},
							{
								label: "CX Out",
								active: !hideCxSells,
								color: "#10b981",
								toggle: () => setHideCxSells((v) => !v),
							},
							{
								label: "CTR In",
								active: !hideContracts,
								color: "#22d3ee",
								toggle: () => setHideContracts((v) => !v),
							},
							{
								label: "CTR Out",
								active: !hideContractsOut,
								color: "#f59e0b",
								toggle: () => setHideContractsOut((v) => !v),
							},
							{
								label: "Overflow",
								active: showStorage,
								color: "#a3e635",
								toggle: () => setShowStorage((v) => !v),
							},
							{
								label: "Labels",
								active: showAllLabels,
								color: "#c4b5fd",
								toggle: () => setShowAllLabels((v) => !v),
							},
							{
								label: "Freight",
								active: showFreight,
								color: "#cbd5e1",
								toggle: () => setShowFreight((v) => !v),
							},
						] as const
					).map((item) => (
						<Chip
							key={item.label}
							size="small"
							label={item.label}
							onClick={item.toggle}
							variant={item.active ? "filled" : "outlined"}
							sx={{
								height: 24,
								fontSize: "0.68rem",
								fontWeight: 700,
								cursor: "pointer",
								whiteSpace: "nowrap",
								borderColor: item.active
									? item.color
									: "rgba(148,163,184,0.28)",
								bgcolor: item.active ? `${item.color}26` : "transparent",
								color: item.active ? item.color : "text.disabled",
								"&:hover": { bgcolor: `${item.color}33` },
							}}
						/>
					))}
					{canIncludeMembers && hasEmpireMembers && (
						<FormControlLabel
							control={
								<Switch
									size="small"
									checked={includeMembers}
									onChange={(e) => setIncludeMembers(e.target.checked)}
								/>
							}
							label={
								<Typography variant="caption" fontWeight={600}>
									Coop
								</Typography>
							}
							sx={{ m: 0 }}
						/>
					)}
				</Stack>

				{savingSettings && (
					<Chip
						size="small"
						label="Saving…"
						color="warning"
						variant="outlined"
						sx={{ height: 22, fontSize: "0.72rem", fontWeight: 700 }}
					/>
				)}
			</Paper>

			{error && (
				<Alert
					severity="warning"
					sx={{ py: 0.25, fontSize: "0.78rem" }}
					onClose={() => setError(null)}
				>
					{error} — showing plan-only graph flows until backend responds.
				</Alert>
			)}

			{/* Summary KPI Strip */}
			{!skipExternalFlows && sectors.length > 0 && (
				<Stack
					direction="row"
					spacing={0.6}
					flexWrap="wrap"
					useFlexGap
					alignItems="center"
				>
					<Typography
						variant="caption"
						color="text.secondary"
						fontWeight={700}
						sx={{ fontSize: "0.75rem" }}
					>
						Sectors:
					</Typography>
					<Chip
						size="small"
						label="All"
						variant={selectedSectorIds.length === 0 ? "filled" : "outlined"}
						color={selectedSectorIds.length === 0 ? "primary" : "default"}
						onClick={() => setSelectedSectorIds([])}
						sx={{
							height: 21,
							fontSize: "0.75rem",
							fontWeight: 700,
							cursor: "pointer",
						}}
					/>
					{sectors.map((sec) => {
						const active = selectedSectorIds.includes(sec.id);
						return (
							<Chip
								key={sec.id}
								size="small"
								label={sec.name}
								onClick={() =>
									setSelectedSectorIds((prev) =>
										prev.includes(sec.id)
											? prev.filter((id) => id !== sec.id)
											: [...prev, sec.id],
									)
								}
								sx={{
									height: 21,
									fontSize: "0.75rem",
									fontWeight: 700,
									cursor: "pointer",
									bgcolor: active ? `${sec.color}33` : "transparent",
									border: `1px solid ${active ? sec.color : "rgba(148,163,184,0.28)"}`,
									color: active ? sec.color : "#cbd5e1",
								}}
							/>
						);
					})}
					<Chip
						size="small"
						label="Unassigned"
						onClick={() =>
							setSelectedSectorIds((prev) =>
								prev.includes("__unassigned__")
									? prev.filter((id) => id !== "__unassigned__")
									: [...prev, "__unassigned__"],
							)
						}
						variant={
							selectedSectorIds.includes("__unassigned__")
								? "filled"
								: "outlined"
						}
						sx={{
							height: 21,
							fontSize: "0.75rem",
							fontWeight: 700,
							cursor: "pointer",
						}}
					/>
					{sectors.length >= 2 && onAddSectorTransfer && (
						<Chip
							size="small"
							label={`Sector Links (${sectorTransfers.length})`}
							onClick={() => setShowSectorLinksBar((v) => !v)}
							sx={{
								height: 21,
								fontSize: "0.75rem",
								fontWeight: 700,
								cursor: "pointer",
								ml: "auto",
								bgcolor: "rgba(56, 189, 248, 0.16)",
								color: "#7dd3fc",
							}}
						/>
					)}
				</Stack>
			)}

			{showSectorLinksBar && sectors.length >= 2 && onAddSectorTransfer && (
				<Paper
					variant="outlined"
					sx={{
						p: 0.8,
						bgcolor: "rgba(56, 189, 248, 0.06)",
						borderColor: "rgba(56, 189, 248, 0.3)",
						display: "flex",
						flexDirection: "column",
						gap: 0.65,
					}}
				>
					<Stack direction="row" flexWrap="wrap" gap={0.6} alignItems="center">
						<Typography
							variant="caption"
							fontWeight={800}
							sx={{ color: "#7dd3fc" }}
						>
							Reroute Between Sectors:
						</Typography>
						<Select
							size="small"
							displayEmpty
							value={linkFromSec}
							onChange={(e) => setLinkFromSec(String(e.target.value))}
							sx={{
								fontSize: "0.80rem",
								minWidth: 110,
								"& .MuiSelect-select": { py: 0.35 },
							}}
						>
							<MenuItem value="">From sector…</MenuItem>
							{sectors.map((s) => (
								<MenuItem key={s.id} value={s.id}>
									{s.name}
								</MenuItem>
							))}
						</Select>
						<TextField
							size="small"
							placeholder="Ticker (e.g. AL)"
							value={linkTicker}
							onChange={(e) => setLinkTicker(e.target.value.toUpperCase())}
							sx={{
								width: 105,
								"& .MuiInputBase-input": {
									py: 0.35,
									px: 0.65,
									fontSize: "0.80rem",
								},
							}}
						/>
						<Select
							size="small"
							value={linkMode}
							onChange={(e) =>
								setLinkMode(e.target.value as "pct" | "remaining")
							}
							sx={{ fontSize: "0.80rem", "& .MuiSelect-select": { py: 0.35 } }}
						>
							<MenuItem value="pct">% of output</MenuItem>
							<MenuItem value="remaining">Remaining</MenuItem>
						</Select>
						{linkMode === "pct" && (
							<TextField
								size="small"
								type="number"
								label="%"
								value={linkPct}
								onChange={(e) =>
									setLinkPct(
										Math.max(0, Math.min(100, Number(e.target.value) || 0)),
									)
								}
								inputProps={{ min: 0, max: 100 }}
								sx={{
									width: 64,
									"& .MuiInputBase-input": {
										py: 0.35,
										px: 0.6,
										fontSize: "0.80rem",
									},
								}}
							/>
						)}
						<Typography variant="caption" color="text.secondary">
							→
						</Typography>
						<Select
							size="small"
							displayEmpty
							value={linkToSec}
							onChange={(e) => setLinkToSec(String(e.target.value))}
							sx={{
								fontSize: "0.80rem",
								minWidth: 110,
								"& .MuiSelect-select": { py: 0.35 },
							}}
						>
							<MenuItem value="">To sector…</MenuItem>
							{sectors.map((s) => (
								<MenuItem key={s.id} value={s.id}>
									{s.name}
								</MenuItem>
							))}
						</Select>
						<Button
							size="small"
							variant="contained"
							disabled={
								!linkFromSec ||
								!linkToSec ||
								linkFromSec === linkToSec ||
								!linkTicker.trim()
							}
							onClick={() => {
								onAddSectorTransfer({
									fromSectorId: linkFromSec,
									toSectorId: linkToSec,
									ticker: linkTicker.trim().toUpperCase(),
									mode: linkMode,
									pct: linkPct,
								});
								setLinkTicker("");
								setViewMode("sectors");
							}}
							sx={{ py: 0.25, px: 0.9, fontSize: "0.75rem", fontWeight: 700 }}
						>
							+ Add Link
						</Button>
					</Stack>
					{sectorTransfers.length > 0 && (
						<Stack direction="row" flexWrap="wrap" gap={0.5}>
							{sectorTransfers.map((tr) => {
								const fName =
									sectors.find((s) => s.id === tr.fromSectorId)?.name ||
									tr.fromSectorId;
								const tName =
									sectors.find((s) => s.id === tr.toSectorId)?.name ||
									tr.toSectorId;
								return (
									<Chip
										key={tr.id}
										size="small"
										label={`${fName} → ${tName}: ${tr.ticker} (${tr.mode === "remaining" ? "remaining" : `${tr.pct}%`})`}
										onDelete={() => onDeleteSectorTransfer?.(tr.id)}
										sx={{ fontSize: "0.75rem", fontWeight: 700 }}
									/>
								);
							})}
						</Stack>
					)}
				</Paper>
			)}

			<Stack
				direction="row"
				spacing={0.75}
				flexWrap="wrap"
				useFlexGap
				alignItems="center"
			>
				<Chip
					size="small"
					label={`${graph.summary.baseCount} Bases`}
					sx={{ fontWeight: 700, fontSize: "0.80rem" }}
				/>
				<Chip
					size="small"
					label={`${graph.summary.internalEdgeCount} Internal Links`}
					sx={{
						fontWeight: 700,
						fontSize: "0.80rem",
						bgcolor: "rgba(139, 124, 246, 0.16)",
						color: "#c4b5fd",
					}}
				/>
				<Chip
					size="small"
					label={`${graph.summary.cxNodeCount} CX`}
					sx={{
						fontWeight: 700,
						fontSize: "0.80rem",
						bgcolor: "rgba(16, 185, 129, 0.14)",
						color: "#6ee7b7",
					}}
				/>
				<Chip
					size="small"
					label={`${graph.summary.contractPartnerCount} Contract Partners`}
					sx={{
						fontWeight: 700,
						fontSize: "0.80rem",
						bgcolor: "rgba(245, 158, 11, 0.15)",
						color: "#fcd34d",
					}}
				/>
				<Chip
					size="small"
					label={`${graph.summary.storageMaterialCount} Stored Mats`}
					sx={{
						fontWeight: 700,
						fontSize: "0.80rem",
						bgcolor: "rgba(163, 230, 53, 0.14)",
						color: "#bef264",
					}}
				/>
				{graph.summary.totalCxSellRevenuePerDay > 0 && (
					<Chip
						size="small"
						label={`CX Sell: +$${formatCompactCurrency(graph.summary.totalCxSellRevenuePerDay)}/d`}
						sx={{
							fontWeight: 700,
							fontSize: "0.80rem",
							bgcolor: "rgba(16, 185, 129, 0.18)",
							color: "#6ee7b7",
						}}
					/>
				)}
				{graph.summary.missingInputMaterialCount > 0 ? (
					<Chip
						size="small"
						label={`⚠ ${graph.summary.missingInputMaterialCount} Missing Input${graph.summary.missingInputMaterialCount === 1 ? "" : "s"} (${graph.summary.missingInputBaseCount} base${graph.summary.missingInputBaseCount === 1 ? "" : "s"})`}
						onClick={() => setShowMissingBar((v) => !v)}
						sx={{
							fontWeight: 800,
							fontSize: "0.80rem",
							cursor: "pointer",
							bgcolor: "rgba(239, 68, 68, 0.2)",
							color: "#fca5a5",
							border: "1px solid rgba(239, 68, 68, 0.45)",
						}}
					/>
				) : (
					<Chip
						size="small"
						label="✓ 0 Missing Inputs"
						sx={{
							fontWeight: 700,
							fontSize: "0.80rem",
							bgcolor: "rgba(16, 185, 129, 0.14)",
							color: "#6ee7b7",
						}}
					/>
				)}
				{cxBuyRuleCount > 0 && (
					<Chip
						size="small"
						label={`${cxBuyRuleCount} CX Buy`}
						onClick={() => setShowMissingBar((v) => !v)}
						sx={{
							fontWeight: 700,
							fontSize: "0.80rem",
							cursor: "pointer",
							bgcolor: "rgba(56, 189, 248, 0.16)",
							color: "#7dd3fc",
						}}
					/>
				)}
				{fixedRuleCount > 0 && (
					<Chip
						size="small"
						label={`${fixedRuleCount} Fixed Split${fixedRuleCount === 1 ? "" : "s"}`}
						onClick={() => setShowRulesBar((v) => !v)}
						sx={{
							fontWeight: 700,
							fontSize: "0.80rem",
							cursor: "pointer",
							bgcolor: "rgba(250, 204, 21, 0.16)",
							color: "#fde047",
						}}
					/>
				)}
				<Typography
					variant="caption"
					color="text.secondary"
					sx={{ ml: "auto", fontVariantNumeric: "tabular-nums" }}
				>
					Internal freight:{" "}
					<strong>{graph.summary.totalInternalWeightT.toFixed(1)} t/d</strong> ·{" "}
					<strong>{graph.summary.totalInternalVolumeM3.toFixed(1)} m³/d</strong>
					{externalFlows && (
						<>
							{" "}
							· DB (
							{externalFlows.isAllTime
								? `all time, ${externalFlows.effectiveDays || 30}d span`
								: `${days}d`}
							): {externalFlows.cx.openOrders.length} open,{" "}
							{externalFlows.cx.recentTrades.length} traded,{" "}
							{externalFlows.contracts.length} contract lines
						</>
					)}
				</Typography>
			</Stack>

			{/* Main Graph Canvas + Inspector Drawer */}
			{showMissingBar &&
				(missingChecklist.length > 0 || cxBuyRuleCount > 0) && (
					<Paper
						variant="outlined"
						sx={{
							p: 0.75,
							bgcolor: "rgba(239, 68, 68, 0.06)",
							borderColor: "rgba(239, 68, 68, 0.35)",
							display: "flex",
							flexDirection: "column",
							gap: 0.6,
						}}
					>
						{missingChecklist.length > 0 && (
							<Stack
								direction="row"
								flexWrap="wrap"
								gap={0.6}
								alignItems="center"
							>
								<Typography
									variant="caption"
									fontWeight={800}
									sx={{ color: "#fca5a5" }}
								>
									Missing Inputs (build plan or mark CX Buy):
								</Typography>
								{missingChecklist.map((item) => (
									<Chip
										key={item.ticker}
										size="small"
										label={`${item.ticker}: -${formatCompactQty(item.totalDeficit)}/d · $${formatCompactCurrency(item.dailyCost)}/d · Buy CX`}
										onClick={() => setInputSourcing(item.ticker, "cx_buy")}
										sx={{
											fontSize: "0.80rem",
											fontWeight: 700,
											cursor: "pointer",
											bgcolor: "rgba(239, 68, 68, 0.16)",
											color: "#fecaca",
											"&:hover": { bgcolor: "rgba(56, 189, 248, 0.25)" },
										}}
									/>
								))}
							</Stack>
						)}
						{cxBuyRuleCount > 0 && (
							<Stack
								direction="row"
								flexWrap="wrap"
								gap={0.6}
								alignItems="center"
							>
								<Typography
									variant="caption"
									fontWeight={800}
									sx={{ color: "#7dd3fc" }}
								>
									Approved CX Buys:
								</Typography>
								{Object.entries(inputSourcingRules)
									.filter(([, m]) => m === "cx_buy")
									.map(([ticker]) => (
										<Chip
											key={ticker}
											size="small"
											label={`${ticker} (CX Buy)`}
											onDelete={() => setInputSourcing(ticker, "produce")}
											sx={{ fontSize: "0.80rem", fontWeight: 700 }}
										/>
									))}
								<Button
									size="small"
									color="inherit"
									onClick={clearAllInputRules}
									sx={{ ml: "auto", fontSize: "0.75rem", py: 0.1 }}
								>
									Clear CX Buys
								</Button>
							</Stack>
						)}
					</Paper>
				)}

			{showRulesBar && fixedRuleCount > 0 && (
				<Paper
					variant="outlined"
					sx={{
						p: 0.75,
						bgcolor: "rgba(250, 204, 21, 0.06)",
						borderColor: "rgba(250, 204, 21, 0.3)",
						display: "flex",
						flexWrap: "wrap",
						alignItems: "center",
						gap: 0.75,
					}}
				>
					<Typography variant="caption" fontWeight={800} color="warning.main">
						Fixed Splits:
					</Typography>
					{Object.entries(allocationRules)
						.filter(([, r]) => r.mode === "fixed")
						.map(([ticker, r]) => {
							const st = Math.max(0, 100 - r.cxPct - r.contractPct);
							return (
								<Chip
									key={ticker}
									size="small"
									label={`${ticker}: CX ${r.cxPct}% · Ctr ${r.contractPct}% · Sto ${st}%`}
									onDelete={() => updateAllocationRule(ticker, null)}
									sx={{ fontSize: "0.80rem", fontWeight: 700 }}
								/>
							);
						})}
					<Button
						size="small"
						color="inherit"
						onClick={clearAllAllocationRules}
						sx={{ ml: "auto", fontSize: "0.75rem", py: 0.1 }}
					>
						Reset All
					</Button>
				</Paper>
			)}

			<Box
				sx={{
					flex: 1,
					minHeight: 460,
					display: "grid",
					gridTemplateColumns:
						selectedNode || selectedEdge
							? { xs: "1fr", lg: "minmax(0, 1fr) 360px" }
							: "1fr",
					gap: 1,
				}}
			>
				<Box
					ref={containerRef}
					sx={{
						position: "relative",
						border: "1px solid rgba(123, 104, 238, 0.28)",
						borderRadius: 1.5,
						bgcolor: "#090b14",
						overflow: "hidden",
						minHeight: 460,
					}}
				>
					<svg
						width="100%"
						height="100%"
						style={{
							display: "block",
							minHeight: 460,
							cursor: isPanning ? "grabbing" : "grab",
							userSelect: "none",
							touchAction: "none",
						}}
						onPointerDown={handleCanvasPointerDown}
						onPointerMove={handlePointerMove}
						onPointerUp={handlePointerUp}
						onPointerCancel={handlePointerUp}
						onWheel={handleWheel}
					>
						<defs>
							<style>{`
								.ecg-edge:hover { opacity: 1 !important; }
								.ecg-edge:hover path.ecg-stroke { stroke: #facc15 !important; }
								.ecg-edge .ecg-hover-pill { opacity: 0; pointer-events: none; }
								.ecg-edge:hover .ecg-hover-pill { opacity: 1; }
							`}</style>
							<pattern
								id="empire-chain-grid"
								width="28"
								height="28"
								patternUnits="userSpaceOnUse"
							>
								<circle
									cx="1.5"
									cy="1.5"
									r="1"
									fill="rgba(148, 163, 184, 0.14)"
								/>
							</pattern>
							<marker
								id="ecg-arrow"
								viewBox="0 0 10 10"
								refX="8.5"
								refY="5"
								markerWidth="6"
								markerHeight="6"
								orient="auto-start-reverse"
							>
								<path d="M 0 1 L 10 5 L 0 9 z" fill="#94a3b8" />
							</marker>
							<marker
								id="ecg-arrow-active"
								viewBox="0 0 10 10"
								refX="8.5"
								refY="5"
								markerWidth="7"
								markerHeight="7"
								orient="auto-start-reverse"
							>
								<path d="M 0 1 L 10 5 L 0 9 z" fill="#facc15" />
							</marker>
						</defs>

						<rect width="100%" height="100%" fill="url(#empire-chain-grid)" />

						<g transform={`translate(${view.x}, ${view.y}) scale(${view.k})`}>
							{/* Sector Boundaries (rendered behind edges & nodes in Plans view) */}
							{sectorBoundaries.map((sb) => (
								<g key={`sb-${sb.id}`}>
									<rect
										pointerEvents="none"
										x={sb.x}
										y={sb.y}
										width={sb.width}
										height={sb.height}
										rx={14}
										fill={`${sb.color}0d`}
										stroke={sb.color}
										strokeOpacity={0.55}
										strokeWidth={1.5}
										strokeDasharray="6 4"
									/>
									<g
										style={{ cursor: "grab" }}
										onPointerDown={(e) => {
											if (e.button !== 0) return;
											e.stopPropagation();
											const startX = e.clientX;
											const startY = e.clientY;
											const zoom = view.k || 1;
											const memberStarts = positionedNodes
												.filter(
													(n) => n.kind === "base" && n.sectorId === sb.id,
												)
												.map((n) => ({ id: n.id, x: n.x, y: n.y }));
											if (memberStarts.length === 0) return;
											const onMove = (ev: PointerEvent) => {
												const dx = (ev.clientX - startX) / zoom;
												const dy = (ev.clientY - startY) / zoom;
												setNodeOverrides((prev) => {
													const next = { ...prev };
													for (const ms of memberStarts) {
														next[ms.id] = {
															x: Math.round(ms.x + dx),
															y: Math.round(ms.y + dy),
														};
													}
													return next;
												});
											};
											const onUp = () => {
												window.removeEventListener("pointermove", onMove);
												window.removeEventListener("pointerup", onUp);
											};
											window.addEventListener("pointermove", onMove);
											window.addEventListener("pointerup", onUp);
										}}
									>
										<rect
											x={sb.x + 10}
											y={sb.y + 7}
											width={Math.min(
												sb.width - 20,
												Math.max(78, (sb.name.length + 5) * 7.2),
											)}
											height={18}
											rx={5}
											fill={`${sb.color}29`}
										/>
										<circle
											cx={sb.x + 20}
											cy={sb.y + 16}
											r={3.5}
											fill={sb.color}
										/>
										<text
											x={sb.x + 28}
											y={sb.y + 19.5}
											fill={sb.color}
											fontSize="9.5"
											fontWeight="800"
											letterSpacing="0.4"
										>
											{truncate(sb.name.toUpperCase(), 20)} ({sb.count})
										</text>
									</g>
								</g>
							))}

							{/* Edges (sorted so active/hovered edges draw on top) */}
							{orderedEdges.map((edge) => {
								const from = nodeById.get(edge.source);
								const to = nodeById.get(edge.target);
								if (!from || !to) return null;

								const isSelected = selectedEdgeId === edge.id;
								const isInTrace = traced ? traced.edgeIds.has(edge.id) : false;
								const isSearchHit = searchMatches
									? searchMatches.has(edge.source) ||
										searchMatches.has(edge.target)
									: true;
								const dimmed =
									(traced && !isInTrace) ||
									(!traced && searchMatches && !isSearchHit);

								const startX = from.x + from.width;
								const startY =
									from.y + from.height / 2 + (edge.sourcePortOffset || 0);
								const endX = to.x;
								const endY =
									to.y + to.height / 2 + (edge.targetPortOffset || 0);

								const dx = endX - startX;
								const curveBend = Math.max(72, Math.abs(dx) * 0.45);
								const shift = edge.curveOffset || 0;

								const c1x = dx >= 0 ? startX + curveBend : startX + 90;
								const c1y = startY + shift;
								const c2x = dx >= 0 ? endX - curveBend : endX - 90;
								const c2y = endY + shift;

								const mid = cubicPoint(
									edge.labelT,
									startX,
									startY,
									c1x,
									c1y,
									c2x,
									c2y,
									endX,
									endY,
								);

								const loadRatio =
									Math.max(edge.totalWeightT, edge.totalVolumeM3) /
									maxEdgeWeight;
								const baseStroke = 1.5 + Math.min(3.2, loadRatio * 3.2);
								const active = isSelected || isInTrace;
								const strokeColor = active ? "#facc15" : edge.accent;

								// Show pills statically for active/traced/internal or All Labels; pure CSS shows pill on hover with zero re-renders!
								const alwaysShowPill =
									showAllLabels ||
									active ||
									(!traced && edge.kind === "internal");
								const pillW = showFreight ? 136 : 114;
								const pillH = showFreight ? 28 : 18;
								const freightText = `${edge.totalWeightT.toFixed(0)}t · ${edge.totalVolumeM3.toFixed(0)}m³`;

								return (
									<g
										key={edge.id}
										className="ecg-edge"
										opacity={
											dimmed
												? 0.11
												: active
													? 1
													: edge.kind === "internal"
														? 0.85
														: 0.48
										}
										style={{ cursor: "pointer" }}
										onPointerDown={(ev) => {
											ev.stopPropagation();
										}}
										onClick={(ev) => {
											ev.stopPropagation();
											setSelectedEdgeId(edge.id);
											setSelectedNodeId(null);
										}}
									>
										<path
											className="ecg-stroke"
											d={`M ${startX} ${startY} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${endX} ${endY}`}
											fill="none"
											stroke={strokeColor}
											strokeWidth={active ? baseStroke + 1.1 : baseStroke}
											strokeDasharray={
												edge.isCrossOwner
													? "6 3"
													: edge.kind === "storage_surplus"
														? "5 4"
														: edge.kind === "contract_buy" ||
															  edge.kind === "contract_sell"
															? "7 3"
															: undefined
											}
											markerEnd={
												active ? "url(#ecg-arrow-active)" : "url(#ecg-arrow)"
											}
										/>
										<path
											d={`M ${startX} ${startY} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${endX} ${endY}`}
											fill="none"
											stroke="transparent"
											strokeWidth={14}
										/>
										<g
											className={alwaysShowPill ? undefined : "ecg-hover-pill"}
										>
											<rect
												x={mid.x - pillW / 2}
												y={mid.y - pillH / 2}
												width={pillW}
												height={pillH}
												rx={6}
												fill="#0f1224"
												stroke={active ? "#facc15" : edge.accent}
												strokeOpacity={active ? 0.95 : 0.6}
												strokeWidth={active ? 1.3 : 1}
											/>
											<text
												x={mid.x}
												y={showFreight ? mid.y - 2.5 : mid.y + 3.5}
												textAnchor="middle"
												fill="#f1f5f9"
												fontSize="9.5"
												fontWeight="700"
											>
												{truncate(edge.label, 21)}
											</text>
											{showFreight && (
												<text
													x={mid.x}
													y={mid.y + 9}
													textAnchor="middle"
													fill="#94a3b8"
													fontSize="8.5"
													fontWeight="600"
												>
													{freightText}
												</text>
											)}
										</g>
									</g>
								);
							})}

							{/* Nodes */}
							{positionedNodes.map((node) => {
								const meta = NODE_KIND_META[node.kind];
								const isSelected = selectedNodeId === node.id;
								const isInTrace = traced ? traced.nodeIds.has(node.id) : false;
								const isSearchHit = searchMatches
									? searchMatches.has(node.id)
									: true;
								const dimmed =
									(traced && !isInTrace) ||
									(!traced && searchMatches && !isSearchHit);

								const bgFill =
									node.kind === "base"
										? "#13162b"
										: node.kind === "storage"
											? "#141f16"
											: node.kind === "cx_sell"
												? "#0f201e"
												: node.kind === "cx_buy"
													? "#0f1c2b"
													: "#211912";

								const hasMissing =
									(node.kind === "base" || node.kind === "sector") &&
									Boolean(node.missingInputs && node.missingInputs.length > 0);
								return (
									<g
										key={node.id}
										transform={`translate(${node.x}, ${node.y})`}
										opacity={dimmed ? 0.18 : 1}
										style={{ cursor: "grab" }}
										onPointerDown={(ev) => handleNodePointerDown(ev, node)}
									>
										<rect
											width={node.width}
											height={node.height}
											rx={10}
											fill={bgFill}
											stroke={
												isSelected
													? "#facc15"
													: hasMissing
														? "#f87171"
														: isInTrace
															? "#fde047"
															: node.kind === "base" && node.isOwnBase === false
																? "#f59e0b"
																: node.kind === "base" &&
																	  node.isOwnBase &&
																	  node.ownerName
																	? "#22c55e"
																	: node.accent
											}
											strokeOpacity={
												isSelected
													? 1
													: hasMissing
														? 0.8
														: isInTrace
															? 0.9
															: node.kind === "base" && node.ownerName
																? 0.85
																: 0.55
											}
											strokeWidth={
												isSelected
													? 2.5
													: hasMissing
														? 1.7
														: node.kind === "base" && node.isOwnBase
															? 1.9
															: 1.3
											}
											strokeDasharray={node.isManualCoop ? "5 3" : undefined}
										/>
										<rect
											x={0}
											y={10}
											width={5}
											height={node.height - 20}
											rx={2.5}
											fill={node.accent}
										/>
										<rect
											x={12}
											y={9}
											width={
												node.kind === "contract_buy" ||
												node.kind === "contract_sell"
													? 56
													: 54
											}
											height={16}
											rx={4}
											fill={`${meta.color}28`}
										/>
										<text
											x={16}
											y={20}
											fill={meta.color}
											fontSize="8.5"
											fontWeight="800"
											letterSpacing="0.4"
										>
											{node.kind === "base" && node.ownerName
												? truncate(
														node.isOwnBase
															? "YOU"
															: node.ownerName.toUpperCase(),
														7,
													)
												: meta.badge}
										</text>
										{hasMissing && (
											<>
												<rect
													x={node.width - (node.isLiveSync ? 82 : 48)}
													y={9}
													width={36}
													height={16}
													rx={4}
													fill="rgba(239,68,68,0.26)"
												/>
												<text
													x={node.width - (node.isLiveSync ? 64 : 30)}
													y={20}
													textAnchor="middle"
													fill="#fca5a5"
													fontSize="8"
													fontWeight="800"
												>
													⚠ {node.missingInputs!.length}
												</text>
											</>
										)}
										{node.kind === "base" &&
											node.isLiveSync &&
											!node.isManualCoop && (
												<>
													<rect
														x={node.width - 42}
														y={9}
														width={32}
														height={16}
														rx={4}
														fill="rgba(16,185,129,0.2)"
													/>
													<text
														x={node.width - 26}
														y={20}
														textAnchor="middle"
														fill="#6ee7b7"
														fontSize="8"
														fontWeight="800"
													>
														LIVE
													</text>
												</>
											)}
										{node.kind === "base" && node.isManualCoop && (
											<>
												<rect
													x={node.width - 54}
													y={9}
													width={44}
													height={16}
													rx={4}
													fill="rgba(245,158,11,0.22)"
												/>
												<text
													x={node.width - 32}
													y={20}
													textAnchor="middle"
													fill="#fcd34d"
													fontSize="7.5"
													fontWeight="800"
												>
													MANUAL
												</text>
											</>
										)}
										{node.kind === "base" &&
											!node.isLiveSync &&
											!node.isManualCoop &&
											node.cogc &&
											node.cogc !== "NONE" && (
												<text
													x={node.width - 10}
													y={20}
													textAnchor="end"
													fill="#cbd5e1"
													fontSize="8"
													fontWeight="700"
												>
													{truncate(node.cogc, 10)}
												</text>
											)}
										<text
											x={12}
											y={42}
											fill="#f8fafc"
											fontSize="13"
											fontWeight="800"
										>
											{truncate(node.label, 24)}
										</text>
										<text
											x={12}
											y={56}
											fill="#94a3b8"
											fontSize="9.5"
											fontWeight="600"
										>
											{truncate(node.subtitle, 29)}
										</text>
										<text
											x={12}
											y={73}
											fill={node.accent}
											fontSize="10.2"
											fontWeight="700"
										>
											{truncate(node.primaryMetric, 29)}
										</text>
										<text
											x={12}
											y={86}
											fill="#cbd5e1"
											fontSize="8.8"
											fontWeight="600"
										>
											{truncate(node.secondaryMetric, 32)}
										</text>
									</g>
								);
							})}

							{/* Live WebSocket Collaborator Cursors (in graph world-space: 1:1 across ANY zoom/pan/resolution!) */}
							{collabCursors.map((c) => {
								const palette = [
									"#38bdf8",
									"#a78bfa",
									"#34d399",
									"#fbbf24",
									"#f472b6",
									"#fb7185",
								];
								let h = 0;
								for (let i = 0; i < c.userId.length; i++)
									h = (h * 31 + c.userId.charCodeAt(i)) >>> 0;
								const col = palette[h % palette.length];
								const inv = 1 / Math.max(0.35, view.k);
								return (
									<g
										key={`wc-${c.userId}`}
										transform={`translate(${c.x}, ${c.y}) scale(${inv})`}
										pointerEvents="none"
									>
										<path
											d="M0 0 L5.5 13 L7.5 7.5 L13 5.5 Z"
											fill={col}
											stroke="#0b0e14"
											strokeWidth="1.2"
										/>
										<rect
											x="11"
											y="10"
											width={Math.max(36, c.displayName.length * 6.5 + 10)}
											height="16"
											rx="4"
											fill={col}
										/>
										<text
											x="16"
											y="21"
											fill="#0b0e14"
											fontSize="10"
											fontWeight="800"
										>
											{c.displayName}
										</text>
									</g>
								);
							})}
						</g>
					</svg>

					{/* Bottom Legend Overlay */}
					<Stack
						direction="row"
						spacing={1.2}
						flexWrap="wrap"
						useFlexGap
						sx={{
							position: "absolute",
							left: 10,
							bottom: 10,
							px: 1,
							py: 0.5,
							borderRadius: 1,
							bgcolor: "rgba(9, 11, 20, 0.9)",
							border: "1px solid rgba(148, 163, 184, 0.2)",
							pointerEvents: "none",
						}}
					>
						{(
							[
								["Base", "#8b7cf6"],
								["CX Buy", "#38bdf8"],
								["CX Sell", "#10b981"],
								["Contracts In", "#22d3ee"],
								["Contracts Out", "#f59e0b"],
								["Storage", "#a3e635"],
							] as const
						).map(([lbl, col]) => (
							<Stack
								key={lbl}
								direction="row"
								spacing={0.5}
								alignItems="center"
							>
								<Box
									sx={{
										width: 9,
										height: 9,
										borderRadius: "2px",
										bgcolor: col,
									}}
								/>
								<Typography
									variant="caption"
									sx={{ fontSize: "0.75rem", color: "#cbd5e1" }}
								>
									{lbl}
								</Typography>
							</Stack>
						))}
					</Stack>
				</Box>

				{/* Right Inspector Drawer */}
				{(selectedNode || selectedEdge) && (
					<Paper
						variant="outlined"
						sx={{
							p: 1.25,
							bgcolor: "rgba(13, 15, 29, 0.96)",
							borderColor: "rgba(250, 204, 21, 0.4)",
							maxHeight: 620,
							overflowY: "auto",
							display: "flex",
							flexDirection: "column",
							gap: 1,
						}}
					>
						<Stack
							direction="row"
							justifyContent="space-between"
							alignItems="flex-start"
							gap={1}
						>
							<Box sx={{ minWidth: 0 }}>
								<Typography variant="subtitle2" fontWeight={800} noWrap>
									{selectedNode ? selectedNode.label : "Route Breakdown"}
								</Typography>
								<Typography
									variant="caption"
									color="text.secondary"
									display="block"
								>
									{selectedNode
										? selectedNode.subtitle
										: `${nodeById.get(selectedEdge!.source)?.label || ""} → ${nodeById.get(selectedEdge!.target)?.label || ""}`}
								</Typography>
							</Box>
							<IconButton
								size="small"
								onClick={() => {
									setSelectedNodeId(null);
									setSelectedEdgeId(null);
								}}
							>
								<CloseIcon fontSize="small" />
							</IconButton>
						</Stack>

						<Divider />

						{selectedEdge && <EdgeInspector edge={selectedEdge} />}
						{selectedNode && (
							<NodeInspector
								node={selectedNode}
								inbound={selectedNodeInbound}
								outbound={selectedNodeOutbound}
								nodeById={nodeById}
								onSelectNode={(id) => {
									setSelectedNodeId(id);
									setSelectedEdgeId(null);
								}}
								onOpenContractsPage={() => navigate("/dashboard/contracts")}
								allocationRules={allocationRules}
								onUpdateAllocationRule={updateAllocationRule}
								inputSourcingRules={inputSourcingRules}
								onSetInputSourcing={setInputSourcing}
								onSetPlanPriority={controlledSetPlanPriority}
								sectors={sectors}
								onAssignPlanSector={onAssignPlanSector}
								storageState={storageState}
								evaluatedPlans={evaluatedPlans}
							/>
						)}
					</Paper>
				)}
			</Box>

			<Typography variant="caption" color="text.secondary">
				<strong>{empireName}</strong> · Click any node to keep it selected &
				trace its flows · Click empty canvas to deselect · Hover lines to reveal
				exact qty &amp; % splits · Drag nodes freely (view-only).
			</Typography>
		</Box>
	);
};

const EdgeInspector: React.FC<{ edge: ChainGraphEdge }> = ({ edge }) => (
	<Stack spacing={1}>
		<Stack direction="row" spacing={0.6} flexWrap="wrap" useFlexGap>
			<Chip
				size="small"
				label={edge.kind.replace("_", " ").toUpperCase()}
				sx={{ fontSize: "0.80rem", fontWeight: 700 }}
			/>
			<Chip
				size="small"
				variant="outlined"
				label={edge.shipClass}
				sx={{ fontSize: "0.80rem" }}
			/>
			{edge.jumps !== null && (
				<Chip
					size="small"
					variant="outlined"
					label={`${edge.jumps} jumps`}
					sx={{ fontSize: "0.80rem" }}
				/>
			)}
		</Stack>
		<Typography variant="caption" sx={{ fontVariantNumeric: "tabular-nums" }}>
			Total: <strong>{edge.totalWeightT.toFixed(1)} t/d</strong> ·{" "}
			<strong>{edge.totalVolumeM3.toFixed(1)} m³/d</strong> · Est.{" "}
			<strong>{formatCompactCurrency(edge.totalDailyValue)}/d</strong>
		</Typography>
		<Divider />
		<Stack spacing={0.6}>
			{edge.items.map((it) => (
				<Box
					key={it.ticker}
					sx={{
						p: 0.65,
						borderRadius: 1,
						bgcolor: "rgba(255,255,255,0.03)",
						borderLeft: `3px solid ${it.accent}`,
					}}
				>
					<Stack
						direction="row"
						justifyContent="space-between"
						alignItems="center"
					>
						<MaterialBadge ticker={it.ticker} />
						<Typography
							variant="caption"
							fontWeight={700}
							sx={{ fontVariantNumeric: "tabular-nums" }}
						>
							{formatCompactQty(it.qtyPerDay)}/d{" "}
							<Box component="span" sx={{ color: "warning.main" }}>
								({it.sharePct.toFixed(0)}%)
							</Box>
						</Typography>
					</Stack>
					<Typography
						variant="caption"
						color="text.secondary"
						sx={{ fontSize: "0.80rem" }}
					>
						{it.weightT.toFixed(1)} t · {it.volumeM3.toFixed(1)} m³ ·{" "}
						{formatCompactCurrency(it.dailyValue)}/d
						{it.sourceDetail ? ` · ${it.sourceDetail}` : ""}
					</Typography>
				</Box>
			))}
		</Stack>
	</Stack>
);

const ContractsHubInspector: React.FC<{
	contracts: EmpireContractFlow[];
	onOpenContractsPage: () => void;
}> = ({ contracts, onOpenContractsPage }) => {
	const [partnerQuery, setPartnerQuery] = useState("");
	const q = partnerQuery.trim().toLowerCase();

	const grouped = useMemo(() => {
		const map = new Map<
			string,
			{
				partnerName: string;
				partnerCode: string;
				items: EmpireContractFlow[];
				totalDaily: number;
			}
		>();
		for (const c of contracts) {
			if (
				q &&
				!`${c.partnerName} ${c.partnerCode} ${c.ticker} ${c.localId}`
					.toLowerCase()
					.includes(q)
			) {
				continue;
			}
			const key = (c.partnerCode || c.partnerName || "UNKNOWN").toUpperCase();
			let grp = map.get(key);
			if (!grp) {
				grp = {
					partnerName: c.partnerName,
					partnerCode: c.partnerCode,
					items: [],
					totalDaily: 0,
				};
				map.set(key, grp);
			}
			grp.items.push(c);
			grp.totalDaily += Math.max(0, c.dailyRate);
		}
		return Array.from(map.values()).sort(
			(a, b) => b.items.length - a.items.length || b.totalDaily - a.totalDaily,
		);
	}, [contracts, q]);

	return (
		<Stack spacing={0.85}>
			<Stack direction="row" spacing={0.75} alignItems="center">
				<TextField
					size="small"
					fullWidth
					placeholder="Filter partner, ticker, ID…"
					value={partnerQuery}
					onChange={(e) => setPartnerQuery(e.target.value)}
					sx={{ "& .MuiInputBase-input": { py: 0.45, fontSize: "0.76rem" } }}
				/>
				<Tooltip title="Open full Contracts page">
					<Button
						size="small"
						variant="outlined"
						onClick={onOpenContractsPage}
						endIcon={<OpenInNewIcon sx={{ fontSize: "0.85rem !important" }} />}
						sx={{ whiteSpace: "nowrap", fontSize: "0.80rem", py: 0.4 }}
					>
						Details
					</Button>
				</Tooltip>
			</Stack>

			{grouped.length === 0 ? (
				<Typography variant="caption" color="text.secondary">
					No matching contracts in this window.
				</Typography>
			) : (
				<Box sx={{ display: "flex", flexDirection: "column", gap: 0.4 }}>
					{grouped.map((g) => (
						<Accordion
							key={`${g.partnerCode}-${g.partnerName}`}
							disableGutters
							elevation={0}
							sx={{
								bgcolor: "rgba(255,255,255,0.03)",
								border: "1px solid rgba(255,255,255,0.08)",
								borderRadius: "6px !important",
								"&:before": { display: "none" },
							}}
						>
							<AccordionSummary
								expandIcon={<ExpandMoreIcon fontSize="small" />}
								sx={{ minHeight: 34, px: 1 }}
							>
								<Stack
									direction="row"
									justifyContent="space-between"
									alignItems="center"
									sx={{ width: "100%", pr: 0.5 }}
								>
									<Typography variant="caption" fontWeight={800} noWrap>
										{g.partnerCode ? `${g.partnerCode} · ` : ""}
										{g.partnerName}
									</Typography>
									<Typography
										variant="caption"
										color="warning.main"
										sx={{ fontSize: "0.80rem", whiteSpace: "nowrap" }}
									>
										{g.items.length} · ~{formatCompactQty(g.totalDaily)}/d
									</Typography>
								</Stack>
							</AccordionSummary>
							<AccordionDetails sx={{ px: 1, pt: 0, pb: 0.75 }}>
								<Stack spacing={0.55}>
									{g.items.map((c, idx) => {
										const pctDone =
											c.amount > 0
												? Math.min(100, (c.pickedUpAmount / c.amount) * 100)
												: 0;
										return (
											<Box
												key={`${c.contractId}-${c.ticker}-${idx}`}
												sx={{
													p: 0.55,
													borderRadius: 0.75,
													bgcolor: "rgba(0,0,0,0.28)",
												}}
											>
												<Stack
													direction="row"
													justifyContent="space-between"
													alignItems="center"
												>
													<MaterialBadge ticker={c.ticker} />
													<Chip
														size="small"
														label={c.status}
														sx={{ height: 17, fontSize: "0.68rem" }}
													/>
												</Stack>
												<Typography
													variant="caption"
													display="block"
													sx={{ mt: 0.25, fontVariantNumeric: "tabular-nums" }}
												>
													{c.amount.toLocaleString()} total ·{" "}
													{c.remainingAmount.toLocaleString()} rem · ~
													{formatCompactQty(c.dailyRate)}/d
												</Typography>
												<LinearProgress
													variant="determinate"
													value={pctDone}
													sx={{
														height: 4,
														borderRadius: 2,
														my: 0.35,
														bgcolor: "rgba(255,255,255,0.08)",
													}}
												/>
												<Typography
													variant="caption"
													color="text.secondary"
													sx={{ fontSize: "0.75rem" }}
												>
													{c.localId || c.contractId.slice(0, 8)}
													{c.unitPrice !== null
														? ` · ${c.unitPrice.toFixed(1)} ${c.currency}/u`
														: ""}
													{c.dueDate ? ` · Due ${c.dueDate.slice(0, 10)}` : ""}
												</Typography>
											</Box>
										);
									})}
								</Stack>
							</AccordionDetails>
						</Accordion>
					))}
				</Box>
			)}
		</Stack>
	);
};

const NodeInspector: React.FC<{
	node: ChainGraphNode;
	inbound: ChainGraphEdge[];
	outbound: ChainGraphEdge[];
	nodeById: Map<string, ChainGraphNode>;
	onSelectNode: (id: string) => void;
	onOpenContractsPage: () => void;
	allocationRules: Record<string, MaterialAllocationRule>;
	onUpdateAllocationRule: (
		ticker: string,
		next: MaterialAllocationRule | null,
	) => void;
	inputSourcingRules: Record<string, "produce" | "cx_buy">;
	onSetInputSourcing: (ticker: string, mode: "produce" | "cx_buy") => void;
	onSetPlanPriority?: (planId: string, priority: number) => void;
	sectors: EmpireSector[];
	onAssignPlanSector?: (planId: string, sectorId: string | null) => void;
	storageState?: StorageState | null;
	evaluatedPlans?: EmpireEvaluatedPlan[];
}> = ({
	node,
	inbound,
	outbound,
	nodeById,
	onSelectNode,
	onOpenContractsPage,
	allocationRules,
	onUpdateAllocationRule,
	inputSourcingRules,
	onSetInputSourcing,
	onSetPlanPriority,
	sectors,
	onAssignPlanSector,
	storageState,
	evaluatedPlans = [],
}) => {
	const meta = NODE_KIND_META[node.kind];

	// Group base output splits by ticker so user sees exact % distribution (e.g. 20% CX / 30% Contracts / 50% Storage)
	const outputSplitsByTicker = useMemo(() => {
		const map = new Map<string, NonNullable<ChainGraphNode["outputs24h"]>>();
		for (const item of node.outputs24h || []) {
			const list = map.get(item.ticker) || [];
			list.push(item);
			map.set(item.ticker, list);
		}
		return Array.from(map.entries());
	}, [node.outputs24h]);

	const liveWfInfo = useMemo(() => {
		if (node.kind !== "base" || !node.isLiveSync || !node.planId) return null;
		const ep = evaluatedPlans.find((x) => x.plan.id === node.planId);
		if (!ep) return null;
		const satMap = ((ep.plan.plan_data as any)?.workforceSatisfaction ||
			{}) as Record<string, number>;
		const activeVals = Object.values(satMap)
			.map((v) => Number(v) || 0)
			.filter((v) => v > 0);
		const allVals = Object.values(satMap).map((v) => Number(v) || 0);
		if (allVals.length === 0) return null;
		const wfRatio = activeVals.length > 0 ? Math.min(...activeVals) : 0;
		const wfPct = Math.round(wfRatio * 100);
		// Estimate 100%-WF potential output from current live output (PrUn WF efficiency spans ~0.79 at 0% to 1.0 at 100%)
		const estCurWfMult = 0.79 + 0.21 * Math.max(0, Math.min(1, wfRatio));
		const potScale = wfRatio < 0.99 ? 1 / estCurWfMult : 1;
		const plannedByTicker: Record<string, number> = {};
		const sec = node.sectorId
			? sectors.find((s) => s.id === node.sectorId)
			: sectors[0];
		for (const g of ((sec as any)?.guides || []) as any[]) {
			for (const grp of g.groups || []) {
				for (const it of grp.items || []) {
					const tkr = String(it.ticker || "").toUpperCase();
					if (tkr)
						plannedByTicker[tkr] =
							(plannedByTicker[tkr] || 0) + (Number(it.qtyPerDay) || 0);
				}
			}
		}
		const outputs = Object.entries(ep.materialIO || {})
			.map(([ticker, io]) => ({
				ticker: ticker.toUpperCase(),
				live: Number((io as any)?.prod) || 0,
				potential: (Number((io as any)?.prod) || 0) * potScale,
				planned: plannedByTicker[ticker.toUpperCase()] || 0,
			}))
			.filter((x) => x.live > 0);
		return { wfPct, isLow: wfPct < 90, outputs };
	}, [
		node.kind,
		node.isLiveSync,
		node.planId,
		node.sectorId,
		evaluatedPlans,
		sectors,
	]);

	return (
		<Stack spacing={1.1}>
			<Stack direction="row" spacing={0.6} flexWrap="wrap" useFlexGap>
				<Chip
					size="small"
					label={meta.badge}
					sx={{
						fontSize: "0.80rem",
						fontWeight: 800,
						bgcolor: `${meta.color}26`,
						color: meta.color,
					}}
				/>
				{node.isLiveSync && (
					<Chip
						size="small"
						label="LIVE SYNC"
						color="success"
						sx={{ fontSize: "0.75rem", fontWeight: 700 }}
					/>
				)}
				{liveWfInfo && (
					<Chip
						size="small"
						color={
							liveWfInfo.isLow
								? liveWfInfo.wfPct < 30
									? "error"
									: "warning"
								: "success"
						}
						variant={liveWfInfo.isLow ? "filled" : "outlined"}
						label={`WF ${liveWfInfo.wfPct}%${liveWfInfo.isLow ? " · LOW" : ""}`}
						sx={{ fontSize: "0.75rem", fontWeight: 800 }}
					/>
				)}
				{node.ownerName && (
					<Chip
						size="small"
						variant="outlined"
						label={node.ownerName}
						sx={{ fontSize: "0.75rem" }}
					/>
				)}
			</Stack>

			{liveWfInfo && liveWfInfo.outputs.length > 0 && (
				<Box
					sx={{
						p: 0.65,
						borderRadius: 1,
						bgcolor: liveWfInfo.isLow
							? "rgba(239,68,68,0.08)"
							: "rgba(34,197,94,0.06)",
						border: `1px solid ${liveWfInfo.isLow ? "rgba(239,68,68,0.32)" : "rgba(34,197,94,0.25)"}`,
					}}
				>
					<Typography
						variant="caption"
						fontWeight={800}
						sx={{
							fontSize: "0.68rem",
							letterSpacing: 0.4,
							color: liveWfInfo.isLow ? "#fca5a5" : "#86efac",
							display: "block",
							mb: 0.35,
						}}
					>
						{liveWfInfo.isLow ? `⚠ LOW WF SAT (${liveWfInfo.wfPct}%) — ` : ""}
						LIVE vs 100% WF vs PLANNED
					</Typography>
					<Box
						sx={{
							display: "grid",
							gridTemplateColumns: "1.1fr 1fr 1fr 1fr",
							gap: 0.25,
							fontSize: "0.68rem",
							color: "#94a3b8",
							fontWeight: 700,
							mb: 0.2,
						}}
					>
						<span>MAT</span>
						<span style={{ textAlign: "right" }}>LIVE</span>
						<span style={{ textAlign: "right" }}>100% WF</span>
						<span style={{ textAlign: "right" }}>PLAN</span>
					</Box>
					{liveWfInfo.outputs.map((o) => (
						<Box
							key={o.ticker}
							sx={{
								display: "grid",
								gridTemplateColumns: "1.1fr 1fr 1fr 1fr",
								gap: 0.25,
								alignItems: "center",
								py: 0.15,
								fontSize: "0.75rem",
								fontVariantNumeric: "tabular-nums",
							}}
						>
							<Typography
								variant="caption"
								fontWeight={800}
								sx={{ fontSize: "0.75rem", color: "#f8fafc" }}
							>
								{o.ticker}
							</Typography>
							<Typography
								variant="caption"
								fontWeight={700}
								sx={{
									textAlign: "right",
									fontSize: "0.68rem",
									color: liveWfInfo.isLow ? "#fcd34d" : "#86efac",
								}}
							>
								{formatCompactQty(o.live)}
							</Typography>
							<Typography
								variant="caption"
								fontWeight={700}
								sx={{
									textAlign: "right",
									fontSize: "0.68rem",
									color: "#7dd3fc",
								}}
							>
								{formatCompactQty(o.potential)}
							</Typography>
							<Typography
								variant="caption"
								fontWeight={700}
								sx={{
									textAlign: "right",
									fontSize: "0.68rem",
									color: o.planned > 0 ? "#cbd5e1" : "text.disabled",
								}}
							>
								{o.planned > 0 ? formatCompactQty(o.planned) : "—"}
							</Typography>
						</Box>
					))}
				</Box>
			)}

			{(node.kind === "base" || node.kind === "sector") && (
				<Stack spacing={0.8}>
					<Box
						sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 0.6 }}
					>
						<MetricMini
							label="Daily Profit"
							value={formatCompactCurrency(node.dailyProfit || 0)}
						/>
						<MetricMini
							label="CapEx"
							value={formatCompactCurrency(node.capEx || 0)}
						/>
						<MetricMini
							label="Area / Permits"
							value={`${node.areaLabel || ""} (${node.permitsLabel || ""})`}
						/>
						<MetricMini
							label="Workforce"
							value={String(node.workforceDemand || 0)}
						/>
					</Box>
					{node.kind === "base" &&
						node.isLiveSync &&
						storageState?.units &&
						(() => {
							const nat = String(node.subtitle || "")
								.trim()
								.toUpperCase()
								.split(/\s|·/)[0];
							const units = Object.values(storageState.units).filter((u) => {
								const loc = String(u.storagelocation || "")
									.trim()
									.toUpperCase();
								const nm = String(u.name || "")
									.trim()
									.toUpperCase();
								const pid = String(u.storageplanetid || "").trim();
								return (
									(nat &&
										(loc === nat || loc.includes(nat) || nm.includes(nat))) ||
									(node.planId && pid === node.planId)
								);
							});
							const siteUnits = units.filter(
								(u) => String(u.type || "").toUpperCase() === "STORE",
							);
							const whUnits = units.filter((u) =>
								String(u.type || "")
									.toUpperCase()
									.includes("WAREHOUSE"),
							);
							const renderUnit = (u: any, label: string, color: string) => {
								const topItems = [...(u.items || [])]
									.filter((i: any) => Number(i.quantity) > 0)
									.sort(
										(a: any, b: any) =>
											(Number(b.quantity) || 0) - (Number(a.quantity) || 0),
									)
									.slice(0, 6);
								return (
									<Box
										key={u.storageid}
										sx={{
											p: 0.55,
											borderRadius: 0.75,
											bgcolor: "rgba(15,23,42,0.6)",
											border: "1px solid rgba(148,163,184,0.18)",
										}}
									>
										<Stack
											direction="row"
											sx={{
												alignItems: "center",
												justifyContent: "space-between",
												mb: 0.25,
											}}
										>
											<Typography
												variant="caption"
												fontWeight={800}
												sx={{ fontSize: "0.75rem", color }}
											>
												{label}
											</Typography>
											<Typography
												variant="caption"
												color="text.secondary"
												sx={{
													fontSize: "0.68rem",
													fontVariantNumeric: "tabular-nums",
												}}
											>
												{Math.round(Number(u.weightload) || 0)}/
												{Math.round(Number(u.weightcapacity) || 0)}t ·{" "}
												{Math.round(Number(u.volumeload) || 0)}/
												{Math.round(Number(u.volumecapacity) || 0)}m³
											</Typography>
										</Stack>
										{topItems.length > 0 ? (
											<Stack
												direction="row"
												spacing={0.35}
												flexWrap="wrap"
												useFlexGap
											>
												{topItems.map((it: any) => (
													<Chip
														key={it.name}
														size="small"
														variant="outlined"
														label={`${it.name} ${formatCompactQty(Number(it.quantity) || 0)}`}
														sx={{
															height: 19,
															fontSize: "0.62rem",
															fontWeight: 700,
														}}
													/>
												))}
											</Stack>
										) : (
											<Typography
												variant="caption"
												color="text.disabled"
												sx={{ fontSize: "0.68rem" }}
											>
												Empty
											</Typography>
										)}
									</Box>
								);
							};
							if (siteUnits.length === 0 && whUnits.length === 0) return null;
							return (
								<Stack spacing={0.45}>
									<Typography
										variant="caption"
										fontWeight={800}
										color="text.secondary"
										sx={{ fontSize: "0.68rem", letterSpacing: 0.4 }}
									>
										LIVE STORAGE ({siteUnits.length} Site · {whUnits.length} WH)
									</Typography>
									{siteUnits.map((u) =>
										renderUnit(u, "SITE STORAGE", "#4ade80"),
									)}
									{whUnits.map((u) => renderUnit(u, "WAREHOUSE", "#38bdf8"))}
								</Stack>
							);
						})()}
					{node.kind === "sector" &&
						node.memberPlanNames &&
						node.memberPlanNames.length > 0 && (
							<Box
								sx={{
									p: 0.6,
									borderRadius: 0.75,
									bgcolor: "rgba(56,189,248,0.08)",
								}}
							>
								<Typography
									variant="caption"
									fontWeight={800}
									sx={{ color: "#7dd3fc", display: "block", mb: 0.25 }}
								>
									Plans in Sector ({node.memberPlanNames.length})
								</Typography>
								<Typography
									variant="caption"
									color="text.secondary"
									sx={{ fontSize: "0.75rem", display: "block" }}
								>
									{node.memberPlanNames.join(" · ")}
								</Typography>
							</Box>
						)}
					{node.kind === "base" &&
						node.planId &&
						sectors.length > 0 &&
						onAssignPlanSector && (
							<Stack
								direction="row"
								alignItems="center"
								justifyContent="space-between"
								sx={{
									px: 0.75,
									py: 0.45,
									borderRadius: 1,
									bgcolor: "rgba(255,255,255,0.03)",
									border: "1px solid rgba(255,255,255,0.06)",
								}}
							>
								<Typography
									variant="caption"
									color="text.secondary"
									sx={{ fontSize: "0.80rem", fontWeight: 600 }}
								>
									Sector
								</Typography>
								<Select
									size="small"
									displayEmpty
									value={node.sectorId || ""}
									onChange={(e) =>
										onAssignPlanSector(
											node.planId!,
											(e.target.value as string) || null,
										)
									}
									sx={{
										fontSize: "0.80rem",
										minWidth: 120,
										"& .MuiSelect-select": { py: 0.25 },
									}}
								>
									<MenuItem value="">No sector</MenuItem>
									{sectors.map((s) => (
										<MenuItem key={s.id} value={s.id}>
											{s.name}
										</MenuItem>
									))}
								</Select>
							</Stack>
						)}
					{node.buildingsSummary && (
						<Typography
							variant="caption"
							color="text.secondary"
							display="block"
						>
							Buildings: <strong>{node.buildingsSummary}</strong>
							{node.cogc && node.cogc !== "NONE" ? ` · COGC: ${node.cogc}` : ""}
						</Typography>
					)}

					{node.planId && onSetPlanPriority && (
						<Stack
							direction="row"
							alignItems="center"
							justifyContent="space-between"
							sx={{
								px: 0.75,
								py: 0.5,
								borderRadius: 1,
								bgcolor: "rgba(255,255,255,0.03)",
								border: "1px solid rgba(255,255,255,0.06)",
							}}
						>
							<Tooltip title="Lower number gets scarce internally produced inputs first (e.g. RAT, LST, SIO). Saved to DB.">
								<Typography
									variant="caption"
									color="text.secondary"
									sx={{ fontSize: "0.80rem", fontWeight: 600 }}
								>
									Input Priority (1 = highest)
								</Typography>
							</Tooltip>
							<TextField
								size="small"
								type="number"
								value={node.priority ?? 99}
								onChange={(e) =>
									onSetPlanPriority(node.planId!, Number(e.target.value))
								}
								inputProps={{ min: 1, max: 999 }}
								sx={{
									width: 68,
									"& .MuiInputBase-input": {
										py: 0.25,
										px: 0.6,
										fontSize: "0.80rem",
										textAlign: "center",
										fontWeight: 700,
									},
								}}
							/>
						</Stack>
					)}

					{node.missingInputs && node.missingInputs.length > 0 && (
						<Box
							sx={{
								p: 0.75,
								borderRadius: 1,
								bgcolor: "rgba(239, 68, 68, 0.08)",
								border: "1px solid rgba(239, 68, 68, 0.32)",
							}}
						>
							<Typography
								variant="caption"
								fontWeight={800}
								sx={{ color: "#fca5a5", display: "block", mb: 0.55 }}
							>
								⚠ Missing Inputs ({node.missingInputs.length})
							</Typography>
							<Stack spacing={0.55}>
								{node.missingInputs.map((mi) => (
									<Box
										key={mi.ticker}
										sx={{
											display: "flex",
											alignItems: "center",
											justifyContent: "space-between",
											gap: 1,
											p: 0.5,
											borderRadius: 0.75,
											bgcolor: "rgba(0,0,0,0.22)",
										}}
									>
										<Box
											sx={{
												minWidth: 0,
												display: "flex",
												flexDirection: "column",
												gap: 0.2,
											}}
										>
											<Stack direction="row" spacing={0.6} alignItems="center">
												<MaterialBadge ticker={mi.ticker} />
												<Typography
													variant="caption"
													fontWeight={700}
													sx={{
														fontSize: "0.80rem",
														fontVariantNumeric: "tabular-nums",
													}}
												>
													-{formatCompactQty(mi.missingPerDay)}/d
												</Typography>
											</Stack>
											<Typography
												variant="caption"
												color="text.secondary"
												sx={{ fontSize: "0.75rem", display: "block" }}
											>
												{mi.totalEmpireProduced > 0.05
													? `Empire produces ${formatCompactQty(mi.totalEmpireProduced)}/d · got ${formatCompactQty(mi.allocatedInternally)}/${formatCompactQty(mi.totalNeededPerDay)}`
													: `No empire prod yet · $${formatCompactCurrency(mi.dailyCost)}/d`}
											</Typography>
										</Box>
										<Button
											size="small"
											variant="outlined"
											color="info"
											onClick={() => onSetInputSourcing(mi.ticker, "cx_buy")}
											sx={{
												flexShrink: 0,
												minWidth: 0,
												height: 24,
												py: 0,
												px: 0.9,
												fontSize: "0.75rem",
												fontWeight: 700,
												whiteSpace: "nowrap",
											}}
										>
											Buy CX
										</Button>
									</Box>
								))}
							</Stack>
						</Box>
					)}

					{(node.inputs24h || []).some(
						(inp) => inputSourcingRules[inp.ticker] === "cx_buy",
					) && (
						<Box
							sx={{
								p: 0.55,
								borderRadius: 0.75,
								bgcolor: "rgba(56, 189, 248, 0.08)",
							}}
						>
							<Typography
								variant="caption"
								fontWeight={800}
								sx={{ color: "#7dd3fc", display: "block", mb: 0.3 }}
							>
								Inputs Set to CX Buy
							</Typography>
							<Stack direction="row" flexWrap="wrap" gap={0.4}>
								{Array.from(
									new Set(
										(node.inputs24h || [])
											.filter(
												(inp) => inputSourcingRules[inp.ticker] === "cx_buy",
											)
											.map((inp) => inp.ticker),
									),
								).map((tkr) => (
									<Chip
										key={tkr}
										size="small"
										label={`${tkr} · CX Buy`}
										onDelete={() => onSetInputSourcing(tkr, "produce")}
										sx={{ height: 20, fontSize: "0.75rem", fontWeight: 700 }}
									/>
								))}
							</Stack>
						</Box>
					)}

					{outputSplitsByTicker.length > 0 && (
						<>
							<Divider />
							<Typography variant="caption" fontWeight={800}>
								Output Routing (% &amp; /d)
							</Typography>
							<Stack spacing={0.55}>
								{outputSplitsByTicker.map(([ticker, splits]) => {
									const rule = allocationRules[ticker];
									const isFixed = rule?.mode === "fixed";
									const cxPct = isFixed ? rule.cxPct : 0;
									const ctrPct = isFixed ? rule.contractPct : 0;
									const stoPct = Math.max(0, 100 - cxPct - ctrPct);

									return (
										<Box
											key={ticker}
											sx={{
												p: 0.6,
												borderRadius: 0.75,
												bgcolor: "rgba(255,255,255,0.03)",
											}}
										>
											<Stack
												direction="row"
												justifyContent="space-between"
												alignItems="center"
												gap={0.5}
											>
												<MaterialBadge ticker={ticker} />
												<ToggleButtonGroup
													size="small"
													exclusive
													value={isFixed ? "fixed" : "auto"}
													onChange={(_, v) => {
														if (!v) return;
														if (v === "auto") {
															onUpdateAllocationRule(ticker, null);
														} else {
															onUpdateAllocationRule(ticker, {
																mode: "fixed",
																cxPct: rule?.cxPct ?? 15,
																contractPct: rule?.contractPct ?? 0,
															});
														}
													}}
													sx={{
														height: 20,
														"& .MuiToggleButton-root": {
															py: 0,
															px: 0.65,
															fontSize: "0.75rem",
															fontWeight: 700,
														},
													}}
												>
													<ToggleButton value="auto">Auto</ToggleButton>
													<ToggleButton value="fixed">Fixed</ToggleButton>
												</ToggleButtonGroup>
											</Stack>

											{isFixed && (
												<Stack
													direction="row"
													spacing={0.5}
													alignItems="center"
													sx={{ mt: 0.55 }}
												>
													<TextField
														size="small"
														type="number"
														label="CX %"
														value={cxPct}
														onChange={(e) =>
															onUpdateAllocationRule(ticker, {
																mode: "fixed",
																cxPct: Number(e.target.value),
																contractPct: ctrPct,
															})
														}
														inputProps={{ min: 0, max: 100 }}
														sx={{
															width: 68,
															"& .MuiInputBase-input": {
																py: 0.3,
																px: 0.6,
																fontSize: "0.80rem",
															},
															"& .MuiInputLabel-root": { fontSize: "0.75rem" },
														}}
													/>
													<TextField
														size="small"
														type="number"
														label="Ctr %"
														value={ctrPct}
														onChange={(e) =>
															onUpdateAllocationRule(ticker, {
																mode: "fixed",
																cxPct,
																contractPct: Number(e.target.value),
															})
														}
														inputProps={{
															min: 0,
															max: Math.max(0, 100 - cxPct),
														}}
														sx={{
															width: 68,
															"& .MuiInputBase-input": {
																py: 0.3,
																px: 0.6,
																fontSize: "0.80rem",
															},
															"& .MuiInputLabel-root": { fontSize: "0.75rem" },
														}}
													/>
													<Chip
														size="small"
														label={`Sto ${stoPct}%`}
														sx={{
															height: 22,
															fontSize: "0.75rem",
															fontWeight: 700,
															bgcolor: "rgba(163, 230, 53, 0.14)",
															color: "#bef264",
															ml: "auto",
														}}
													/>
												</Stack>
											)}

											<Stack spacing={0.35} sx={{ mt: 0.45 }}>
												{splits.map((sp, i) => (
													<Stack
														key={`${ticker}-${i}`}
														direction="row"
														justifyContent="space-between"
														alignItems="center"
														gap={1}
													>
														<Typography
															variant="caption"
															color="text.secondary"
															noWrap
															sx={{ fontSize: "0.80rem", minWidth: 0 }}
														>
															→ {sp.targetLabel}
														</Typography>
														<Typography
															variant="caption"
															fontWeight={700}
															sx={{
																fontSize: "0.80rem",
																fontVariantNumeric: "tabular-nums",
																whiteSpace: "nowrap",
																flexShrink: 0,
															}}
														>
															{formatCompactQty(sp.qty)}/d{" "}
															<Box
																component="span"
																sx={{ color: "warning.main" }}
															>
																({sp.sharePct.toFixed(0)}%)
															</Box>
														</Typography>
													</Stack>
												))}
											</Stack>
										</Box>
									);
								})}
							</Stack>
						</>
					)}
				</Stack>
			)}

			{(node.kind === "cx_buy" || node.kind === "cx_sell") && (
				<Stack spacing={0.75}>
					{node.kind === "cx_sell" && (
						<Box
							sx={{
								p: 0.7,
								borderRadius: 1,
								bgcolor: "rgba(16, 185, 129, 0.09)",
								border: "1px solid rgba(16, 185, 129, 0.32)",
							}}
						>
							<Stack
								direction="row"
								justifyContent="space-between"
								alignItems="center"
							>
								<Typography
									variant="caption"
									fontWeight={800}
									sx={{ color: "#6ee7b7" }}
								>
									Linked Selling Leaderboard
								</Typography>
								<Typography
									variant="caption"
									fontWeight={800}
									sx={{ color: "#34d399", fontVariantNumeric: "tabular-nums" }}
								>
									+${formatCompactCurrency(node.linkedRevenuePerDay || 0)}/d
								</Typography>
							</Stack>
							{node.cxSellLeaderboard && node.cxSellLeaderboard.length > 0 ? (
								<Stack spacing={0.5} sx={{ mt: 0.6 }}>
									{node.cxSellLeaderboard.map((row, idx) => (
										<Box key={row.ticker}>
											<Stack
												direction="row"
												justifyContent="space-between"
												alignItems="center"
											>
												<Stack
													direction="row"
													spacing={0.5}
													alignItems="center"
													sx={{ minWidth: 0 }}
												>
													<Typography
														variant="caption"
														color="text.secondary"
														fontWeight={800}
														sx={{ fontSize: "0.75rem", width: 18 }}
													>
														#{idx + 1}
													</Typography>
													<MaterialBadge ticker={row.ticker} />
													<Typography
														variant="caption"
														color="text.secondary"
														sx={{
															fontSize: "0.75rem",
															fontVariantNumeric: "tabular-nums",
														}}
													>
														{formatCompactQty(row.qtyPerDay)}/d
													</Typography>
												</Stack>
												<Typography
													variant="caption"
													fontWeight={800}
													sx={{
														fontSize: "0.80rem",
														color: "#6ee7b7",
														fontVariantNumeric: "tabular-nums",
													}}
												>
													+${formatCompactCurrency(row.dailyRevenue)}/d{" "}
													<Box
														component="span"
														sx={{ color: "text.secondary" }}
													>
														({row.sharePct.toFixed(0)}%)
													</Box>
												</Typography>
											</Stack>
											<LinearProgress
												variant="determinate"
												value={Math.min(100, row.sharePct)}
												sx={{
													height: 4,
													borderRadius: 2,
													mt: 0.25,
													bgcolor: "rgba(255,255,255,0.08)",
													"& .MuiLinearProgress-bar": { bgcolor: row.accent },
												}}
											/>
											<Typography
												variant="caption"
												color="text.secondary"
												sx={{ fontSize: "0.75rem" }}
											>
												From: {row.sources.join(", ")}
											</Typography>
										</Box>
									))}
								</Stack>
							) : (
								<Typography
									variant="caption"
									color="text.secondary"
									display="block"
									sx={{ mt: 0.4 }}
								>
									No sales currently routed to {node.exchange}.
								</Typography>
							)}
						</Box>
					)}

					{Array.isArray((node as any).sectorGuideMats) ? (
						<>
							<Divider />
							<Typography variant="caption" fontWeight={800}>
								{node.kind === "cx_buy"
									? "CX Buy Materials"
									: "Contract Materials"}{" "}
								({(node as any).sectorGuideMats.length})
							</Typography>
							{(node as any).sectorGuideMats.length > 0 ? (
								<Stack spacing={0.45}>
									{(node as any).sectorGuideMats.map(
										(m: { ticker: string; mode: "full" | "partial" }) => (
											<Box
												key={m.ticker}
												sx={{
													p: 0.5,
													borderRadius: 0.75,
													bgcolor: "rgba(255,255,255,0.04)",
													display: "flex",
													alignItems: "center",
													justifyContent: "space-between",
												}}
											>
												<MaterialBadge ticker={m.ticker} />
												<Chip
													size="small"
													color={m.mode === "partial" ? "info" : "primary"}
													variant="outlined"
													label={m.mode === "partial" ? "PARTIAL" : "FULL"}
													sx={{
														height: 19,
														fontSize: "0.62rem",
														fontWeight: 800,
													}}
												/>
											</Box>
										),
									)}
								</Stack>
							) : (
								<Typography variant="caption" color="text.secondary">
									No materials marked for{" "}
									{node.kind === "cx_buy" ? "CX Buy" : "Contract"} in Chain
									Guide yet.
								</Typography>
							)}
						</>
					) : (
						<>
							<Divider />
							<Typography variant="caption" fontWeight={800}>
								Current Open {node.kind === "cx_buy" ? "Buy" : "Sell"} Orders (
								{node.cxOpenOrders?.length || 0})
							</Typography>
							{node.cxOpenOrders && node.cxOpenOrders.length > 0 ? (
								node.cxOpenOrders.slice(0, 15).map((o) => (
									<Box
										key={o.orderId}
										sx={{
											p: 0.55,
											borderRadius: 0.75,
											bgcolor: "rgba(255,255,255,0.03)",
										}}
									>
										<Stack
											direction="row"
											justifyContent="space-between"
											alignItems="center"
										>
											<MaterialBadge ticker={o.ticker} />
											<Typography
												variant="caption"
												fontWeight={700}
												sx={{ fontVariantNumeric: "tabular-nums" }}
											>
												{o.amount.toLocaleString()} /{" "}
												{o.initialAmount.toLocaleString()}
											</Typography>
										</Stack>
										<Typography
											variant="caption"
											color="text.secondary"
											sx={{ fontSize: "0.80rem" }}
										>
											Limit {o.limitAmount.toLocaleString()} {o.currency} ·{" "}
											{o.status}
										</Typography>
									</Box>
								))
							) : (
								<Typography variant="caption" color="text.secondary">
									No open orders on {node.exchange}.
								</Typography>
							)}

							<Divider />
							<Typography variant="caption" fontWeight={800}>
								Past Filled Trades ({node.cxRecentTrades?.length || 0})
							</Typography>
							{node.cxRecentTrades && node.cxRecentTrades.length > 0 ? (
								node.cxRecentTrades.slice(0, 15).map((t, i) => (
									<Box
										key={`${t.ticker}-${t.currency}-${i}`}
										sx={{
											p: 0.55,
											borderRadius: 0.75,
											bgcolor: "rgba(255,255,255,0.03)",
										}}
									>
										<Stack
											direction="row"
											justifyContent="space-between"
											alignItems="center"
										>
											<MaterialBadge ticker={t.ticker} />
											<Typography
												variant="caption"
												fontWeight={700}
												sx={{ fontVariantNumeric: "tabular-nums" }}
											>
												{formatCompactQty(t.dailyAvgQty)}/d
											</Typography>
										</Stack>
										<Typography
											variant="caption"
											color="text.secondary"
											sx={{ fontSize: "0.80rem" }}
										>
											Avg {t.avgPrice.toLocaleString()} {t.currency} · Total{" "}
											{formatCompactCurrency(t.totalValue)} ({t.tradeCount}{" "}
											fills)
										</Typography>
									</Box>
								))
							) : (
								<Typography variant="caption" color="text.secondary">
									No filled trades in this window.
								</Typography>
							)}
						</>
					)}
				</Stack>
			)}

			{(node.kind === "contract_buy" || node.kind === "contract_sell") && (
				<ContractsHubInspector
					contracts={node.contracts || []}
					onOpenContractsPage={onOpenContractsPage}
				/>
			)}

			{node.kind === "storage" && (
				<Stack spacing={0.6}>
					<Typography variant="caption" fontWeight={800}>
						Saved / Unallocated Materials ({node.storageItems?.length || 0})
					</Typography>
					{(node.storageItems || []).map((st) => (
						<Box
							key={st.ticker}
							sx={{
								p: 0.6,
								borderRadius: 0.75,
								bgcolor: "rgba(163, 230, 53, 0.06)",
								borderLeft: `3px solid ${st.accent}`,
							}}
						>
							<Stack
								direction="row"
								justifyContent="space-between"
								alignItems="center"
							>
								<MaterialBadge ticker={st.ticker} />
								<Typography
									variant="caption"
									fontWeight={700}
									sx={{ fontVariantNumeric: "tabular-nums" }}
								>
									+{formatCompactQty(st.surplusPerDay)}/d{" "}
									<Box component="span" sx={{ color: "warning.main" }}>
										({st.sharePct.toFixed(0)}%)
									</Box>
								</Typography>
							</Stack>
							<Typography
								variant="caption"
								color="text.secondary"
								sx={{ fontSize: "0.80rem" }}
							>
								{st.isSoleEndpoint
									? "Sole endpoint (100% stored) · "
									: "Remainder stored · "}
								Stock: {st.stockQty.toLocaleString()} ({st.storeCount} store
								{st.storeCount === 1 ? "" : "s"})
							</Typography>
						</Box>
					))}
				</Stack>
			)}

			{inbound.length > 0 && (
				<>
					<Divider />
					<Typography variant="caption" fontWeight={800}>
						Inbound ({inbound.length})
					</Typography>
					<Stack spacing={0.45}>
						{inbound.map((e) => (
							<Box
								key={e.id}
								onClick={() => onSelectNode(e.source)}
								sx={{
									p: 0.5,
									borderRadius: 0.75,
									bgcolor: "rgba(255,255,255,0.03)",
									cursor: "pointer",
									"&:hover": { bgcolor: "rgba(255,255,255,0.07)" },
								}}
							>
								<Typography
									variant="caption"
									fontWeight={700}
									display="block"
									sx={{ lineHeight: 1.25 }}
								>
									← {nodeById.get(e.source)?.label || e.source}
								</Typography>
								<Typography
									variant="caption"
									color="text.secondary"
									display="block"
									sx={{ fontSize: "0.75rem", lineHeight: 1.25, mt: 0.2 }}
								>
									{e.label} · {e.totalWeightT.toFixed(1)}t /{" "}
									{e.totalVolumeM3.toFixed(1)}m³ ({e.shipClass})
								</Typography>
							</Box>
						))}
					</Stack>
				</>
			)}

			{outbound.length > 0 && (
				<>
					<Divider />
					<Typography variant="caption" fontWeight={800}>
						Outbound ({outbound.length})
					</Typography>
					<Stack spacing={0.45}>
						{outbound.map((e) => (
							<Box
								key={e.id}
								onClick={() => onSelectNode(e.target)}
								sx={{
									p: 0.5,
									borderRadius: 0.75,
									bgcolor: "rgba(255,255,255,0.03)",
									cursor: "pointer",
									"&:hover": { bgcolor: "rgba(255,255,255,0.07)" },
								}}
							>
								<Typography
									variant="caption"
									fontWeight={700}
									display="block"
									sx={{ lineHeight: 1.25 }}
								>
									→ {nodeById.get(e.target)?.label || e.target}
								</Typography>
								<Typography
									variant="caption"
									color="text.secondary"
									display="block"
									sx={{ fontSize: "0.75rem", lineHeight: 1.25, mt: 0.2 }}
								>
									{e.label} · {e.totalWeightT.toFixed(1)}t /{" "}
									{e.totalVolumeM3.toFixed(1)}m³ ({e.shipClass})
								</Typography>
							</Box>
						))}
					</Stack>
				</>
			)}
		</Stack>
	);
};

const MetricMini: React.FC<{ label: string; value: string }> = ({
	label,
	value,
}) => (
	<Box
		sx={{
			p: 0.7,
			borderRadius: 1,
			bgcolor: "rgba(255,255,255,0.035)",
			border: "1px solid rgba(255,255,255,0.06)",
			display: "flex",
			flexDirection: "column",
			gap: 0.25,
		}}
	>
		<Typography
			variant="caption"
			color="text.secondary"
			sx={{ fontSize: "0.75rem", lineHeight: 1.1, display: "block" }}
		>
			{label}
		</Typography>
		<Typography
			variant="caption"
			fontWeight={800}
			sx={{
				fontSize: "0.8rem",
				lineHeight: 1.2,
				fontVariantNumeric: "tabular-nums",
				display: "block",
			}}
		>
			{value}
		</Typography>
	</Box>
);

import React, {
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import {
	useLocation,
	useNavigate,
	useParams,
	useSearchParams,
} from "react-router-dom";
import {
	Alert,
	Box,
	Button,
	Card,
	CardContent,
	Chip,
	CircularProgress,
	Dialog,
	DialogActions,
	DialogContent,
	DialogTitle,
	Divider,
	FormControl,
	FormControlLabel,
	Grid,
	IconButton,
	InputLabel,
	MenuItem,
	Paper,
	Select,
	Snackbar,
	Stack,
	Switch,
	Tab,
	Table,
	TableBody,
	TableCell,
	TableContainer,
	TableHead,
	TableRow,
	Tabs,
	TextField,
	ToggleButton,
	ToggleButtonGroup,
	Tooltip,
	Typography,
} from "@mui/material";
import {
	Add as AddIcon,
	Architecture as ArchitectureIcon,
	ChevronLeft as ChevronLeftIcon,
	ChevronRight as ChevronRightIcon,
	Delete as DeleteIcon,
	Edit as EditIcon,
	Group as GroupIcon,
	InfoOutlined as InfoOutlinedIcon,
	OpenInNew as OpenInNewIcon,
	Public as PublicIcon,
	RocketLaunch as RocketLaunchIcon,
	Settings as SettingsIcon,
	Share as ShareIcon,
	SwapHoriz as SwapHorizIcon,
	TrendingDown as TrendingDownIcon,
	TrendingUp as TrendingUpIcon,
	Visibility as VisibilityIcon,
	VisibilityOff as VisibilityOffIcon,
} from "@mui/icons-material";
import { useGlobalData } from "../../context/globaldatacontext";
import { useGlobalWs } from "../websocket/useglobaluserws";
import { useStaticData } from "./shared/usestaticdata";
import { BaseManager } from "../../components/basemanager/basemanager";
import { useBaseManagerData } from "../../components/basemanager/api";
import {
	FACTIONS,
	FALLBACK_BUILDINGS,
	FALLBACK_NEEDS,
	FALLBACK_PRICES,
	FALLBACK_RECIPES,
} from "../../components/basemanager/constants";
import {
	calculateBaseMetrics,
	formatCurrency,
} from "../../components/basemanager/helpers";
import type { NodeAssignedUser } from "./shared/types";
import {
	createEmpireApi,
	createPlanApi,
	deleteEmpireApi,
	deletePlanApi,
	fetchPlanApi,
	fetchPlannerPlanetsCatalog,
	fetchPublicPlanApi,
	savePlanApi,
	syncLiveSitesApi,
	updateEmpireChainSettingsApi,
	respondSectorInviteApi,
	respondSectorSlotApi,
	upsertPlanMemberApi,
} from "./api";
import {
	buildLiveSiteBaseline,
	buildPlanetExtractionRecipes,
	buildPlanMetricsSummary,
	buildSystemGraph,
	computeDistancesFromOrigin,
	getPlanetEnvironmentTags,
	normalizeCogcProgram,
	normalizeCxCode,
	normalizeFactionName,
} from "./planetutils";
import { usePlannerCollab } from "./hooks/useplannercollab";
import { EmpireFormDialog } from "./components/empiremodals";
import { ImportExportDialog } from "./components/importexportdialog";
import {
	CreatePlanDialog,
	type PlanPreloadGuide,
} from "./components/createplandialog";
import { SectorMembersDialog } from "./components/sectormembersdialog";
import { ShareAccessDialog } from "./components/shareaccessdialog";
import { VersionHistoryDialog } from "./components/versionhistorydialog";
import { PlanetExplorer } from "./components/planetexplorer";
import { EmpireProductionTab } from "./components/empireproductiontab";
import { EmpireSupplyTab } from "./components/empiresupplytab";
import { EmpireChainGraph } from "./components/empirechaingraph";
import {
	ChainBuilderDialog,
	type SectorBuildGuide,
} from "./components/chainbuilderdialog";
import {
	SectorGuideChainMap,
	type AvailableLivePlanRef,
	type GuideMaterialSourcing,
	type GuidePlanRef,
	type SectorPlanFitRef,
} from "./components/sectorguidechainmap";
import {
	buildPreloadedPlanPayload,
	buildProductionChain,
	buildReverseDepthLayers,
	computeUnusedGuideTickers,
	EXPERTISE_COLORS,
	extractPlanPlatforms,
	getConsumedTickerSet,
	inferExpertise,
	isExtractionGroup,
	mergeSectorBuildGuides,
	planSectorBases,
	recommendPlanetsForGroup,
	summarizeSectorPlanned,
	type CxLiquidityEntry,
	type MergedGuideGroup,
	type PermitStrategy,
	type PreloadedPlanPayload,
} from "./productionChainBuilder";
import { EXPERT_BONUS } from "../../components/basemanager/constants";
import { EmpireMarketTab } from "./components/empiremarkettab";
import { EmpireHqPricingTab } from "./components/empirehqpricingtab";
import {
	EMPIRE_TOUR_STORAGE_KEY,
	EmpirePlannerTour,
} from "./components/empireplannertour";
import {
	computeEmpireMarketAnalysis,
	computeEmpireProductionAnalysis,
	computeEmpireSupplyAnalysis,
	computeWorkforceDailyCost,
	type EmpireEvaluatedPlan,
} from "./empireAnalytics";
import type {
	BasePlanRecord,
	EmpireRecord,
	EmpireSector,
	GuideCoopAssignment,
	PlanDataPayload,
	PlannerPlanet,
	PlannerPlanetsCatalog,
	SectorTransferRule,
} from "./types";

let cachedPlanetsCatalog: PlannerPlanetsCatalog | null = null;

import { WORKER_NEEDS } from "../../components/basemanager/constants";
import type { StorageState } from "../storage/types";

function resolveAutoActiveNeeds(
	plan: BasePlanRecord,
	storageState?: StorageState | null,
): Record<string, Record<string, boolean>> {
	const pd = plan.plan_data || {};
	const baseNeeds: Record<string, Record<string, boolean>> = {};
	for (const [lvl, map] of Object.entries(pd.activeNeeds || {})) {
		baseNeeds[lvl] = { ...(map || {}) };
	}
	if (!Boolean((pd as any)?.isLiveSync)) return baseNeeds;

	const satMap = pd.workforceSatisfaction || {};
	const luxStockFromPlan = pd.liveStorageLuxuries || {};
	const siteId = String((pd as any)?.siteId || "").trim();
	const planetId = String(plan.planet_id || "").trim();
	const stockTickers = new Set<string>();

	for (const [tkr, qty] of Object.entries(luxStockFromPlan)) {
		if (Number(qty) > 0) stockTickers.add(tkr.toUpperCase());
	}
	if (storageState?.units) {
		for (const u of Object.values(storageState.units)) {
			if (
				(siteId && (u.addressableid === siteId || u.storageid === siteId)) ||
				(planetId && String(u.storageplanetid || "").trim() === planetId)
			) {
				for (const item of u.items || []) {
					if (Number(item.quantity) > 0 && item.name) {
						stockTickers.add(String(item.name).trim().toUpperCase());
					}
				}
			}
		}
	}

	for (const [tier, def] of Object.entries(WORKER_NEEDS)) {
		const sat = Number(satMap[tier] ?? 0);
		for (const lux of def.luxuries) {
			if (sat >= 0.99 || stockTickers.has(lux.toUpperCase())) {
				if (!baseNeeds[tier]) baseNeeds[tier] = {};
				baseNeeds[tier][lux] = true;
			}
		}
	}
	return baseNeeds;
}

function mapPlanToAssignedUser(
	plan: BasePlanRecord,
	fallbackDisplayName: string,
	fallbackUserId: string,
	overrideActiveNeeds?: Record<string, Record<string, boolean>>,
): NodeAssignedUser {
	const pd = plan.plan_data || {};
	const baseData: any = pd.baseData || {
		permitLevel: 1,
		platforms: [],
		infrastructure: [],
	};
	return {
		userId: plan.owner_accountid || fallbackUserId,
		displayName: plan.owner_name || fallbackDisplayName || "Planner",
		baseData: {
			status: "manual",
			permitLevel: baseData.permitLevel ?? 1,
			platforms: Array.isArray(baseData.platforms) ? baseData.platforms : [],
			infrastructure: Array.isArray(baseData.infrastructure)
				? baseData.infrastructure
				: [],
			orderQueue: Array.isArray(baseData.orderQueue) ? baseData.orderQueue : [],
			storage: Array.isArray(baseData.storage) ? baseData.storage : [],
		} as any,
		activeNeeds: overrideActiveNeeds ?? pd.activeNeeds ?? {},
		experts: pd.experts || {},
		planetFactor: pd.planetFactor ?? 100,
		activeCogc: pd.activeCogc
			? normalizeCogcProgram(pd.activeCogc) || null
			: null,
		faction: normalizeFactionName(pd.faction),
		usedPermits: pd.usedPermits ?? 1,
		totalPermits: pd.totalPermits ?? 1,
		planDefaultPricing:
			pd.planDefaultPricing || plan.empire_cx_settings || "market",
		globalMatPrices: pd.globalMatPrices || {},
		ioDisplayMode: pd.ioDisplayMode || "profit",
	};
}

let isAutoSyncRunning = false;

export const BasePlanner: React.FC = () => {
	const { planId } = useParams<{ planId?: string }>();
	const [searchParams] = useSearchParams();
	const location = useLocation();
	const navigate = useNavigate();

	const isPublicRoute = !location.pathname.startsWith("/dashboard/");
	const isShareParamTrue = searchParams.get("share") === "true";

	const {
		plannerBootstrap,
		isPlannerLoading,
		refreshPlannerBootstrap,
		userSites,
		productionData,
		corpPrices: globalCorpPrices,
		customPrices,
		saveCustomPricesBatch,
		getMatProps,
		storageState,
		userMetadata,
		marketData,
	} = useGlobalData();
	const { staticData } = useStaticData();

	const currentUserId = localStorage.getItem("currentUserId");
	const currentDisplayName =
		userMetadata.displayName || userMetadata.username || "Player";

	// Catalog for planet telemetry, icons & distances
	const [planetsCatalog, setPlanetsCatalog] =
		useState<PlannerPlanetsCatalog | null>(cachedPlanetsCatalog);

	const [selectedEmpireId, setSelectedEmpireId] = useState<string>("");
	const autoSyncedRef = useRef(false);

	useEffect(() => {
		if (cachedPlanetsCatalog || isPublicRoute) return;
		fetchPlannerPlanetsCatalog()
			.then((cat) => {
				cachedPlanetsCatalog = cat;
				setPlanetsCatalog(cat);
			})
			.catch((err) => console.warn("Failed to load planets catalog:", err));
	}, [isPublicRoute]);

	const planetById = useMemo(() => {
		const map = new Map<string, PlannerPlanet>();
		if (planetsCatalog) {
			for (const p of planetsCatalog.planets) {
				map.set(p.planetid, p);
				map.set(p.naturalid, p);
				map.set(p.naturalid.toUpperCase(), p);
			}
		}
		return map;
	}, [planetsCatalog]);

	useEffect(() => {
		if (
			isPublicRoute ||
			isPlannerLoading ||
			!plannerBootstrap ||
			!planetsCatalog ||
			autoSyncedRef.current ||
			isAutoSyncRunning ||
			!userSites ||
			userSites.length === 0
		) {
			return;
		}
		autoSyncedRef.current = true;
		isAutoSyncRunning = true;

		(async () => {
			try {
				let targetEmpireId =
					selectedEmpireId || plannerBootstrap.empires?.[0]?.id || "";
				if (!targetEmpireId) {
					const createdEmp = await createEmpireApi({
						name: "My Empire",
						primary_station: "IC1",
						cx_settings: "market",
					});
					targetEmpireId = createdEmp.id;
					setSelectedEmpireId(targetEmpireId);
				}

				const syncRes = await syncLiveSitesApi(targetEmpireId);
				if (
					syncRes.synced > 0 ||
					syncRes.deleted > 0 ||
					!plannerBootstrap.empires?.length
				) {
					await refreshPlannerBootstrap();
					if (planId) {
						await loadPlan();
					}
				}
			} catch (err: any) {
				console.error("Auto-sync live bases failed:", err);
				setToast({
					severity: "error",
					message: `Auto-sync failed: ${err?.message || "Unknown error"}`,
				});
			} finally {
				isAutoSyncRunning = false;
			}
		})();
	}, [
		isPublicRoute,
		isPlannerLoading,
		plannerBootstrap,
		planetsCatalog,
		planetById,
		userSites,
		productionData,
		selectedEmpireId,
		refreshPlannerBootstrap,
	]);

	// --- Overview UI state ---
	const [liveNeedsMode, setLiveNeedsMode] = useState<"auto" | "manual">(() => {
		try {
			return localStorage.getItem("punoted_live_needs_mode_v1") === "manual"
				? "manual"
				: "auto";
		} catch {
			return "auto";
		}
	});
	const handleChangeLiveNeedsMode = useCallback((mode: "auto" | "manual") => {
		setLiveNeedsMode(mode);
		try {
			localStorage.setItem("punoted_live_needs_mode_v1", mode);
		} catch {
			// ignore storage errors
		}
	}, []);
	const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
	const [kpiFinancialMode, setKpiFinancialMode] = useState<"bases" | "mats">(
		"mats",
	);
	const [planTab, setPlanTab] = useState<
		| "production"
		| "supply"
		| "chainGraph"
		| "market"
		| "others"
		| "explorer"
		| "hq"
	>(() => {
		const t = searchParams.get("tab");
		return t === "explorer" || t === "hq" ? t : "production";
	});
	useEffect(() => {
		const t = searchParams.get("tab");
		if (t === "explorer" || t === "hq") {
			setPlanTab(t);
		} else {
			setPlanTab((prev) =>
				prev === "explorer" || prev === "hq" ? "production" : prev,
			);
		}
	}, [searchParams]);
	const [empireFactionInput, setEmpireFactionInput] = useState("No faction");
	const [empireUsedPermitsInput, setEmpireUsedPermitsInput] = useState(1);
	const [empireTotalPermitsInput, setEmpireTotalPermitsInput] = useState(1);
	const [applyingEmpireBonus, setApplyingEmpireBonus] = useState(false);
	const [empireSettingsOpen, setEmpireSettingsOpen] = useState(false);
	const [tourOpen, setTourOpen] = useState(false);
	const [operatorModalPlan, setOperatorModalPlan] =
		useState<BasePlanRecord | null>(null);
	const [operatorMultiplier, setOperatorMultiplier] = useState(1);
	const [operatorList, setOperatorList] = useState<
		Array<{ name: string; accountId?: string | null }>
	>([]);
	const [manualOperatorName, setManualOperatorName] = useState("");
	const [savingOperators, setSavingOperators] = useState(false);
	const [excludedPlanIds, setExcludedPlanIds] = useState<
		Record<string, boolean>
	>(() => {
		try {
			const raw = localStorage.getItem("punoted_excluded_empire_plans_v1");
			return raw ? JSON.parse(raw) : {};
		} catch {
			return {};
		}
	});

	const togglePlanIncluded = useCallback((planIdToToggle: string) => {
		setExcludedPlanIds((prev) => {
			const next = { ...prev };
			if (next[planIdToToggle]) delete next[planIdToToggle];
			else next[planIdToToggle] = true;
			try {
				localStorage.setItem(
					"punoted_excluded_empire_plans_v1",
					JSON.stringify(next),
				);
			} catch {
				// ignore storage quota errors
			}
			return next;
		});
	}, []);

	useEffect(() => {
		if (isPublicRoute || planId || isPlannerLoading) return;
		if (!localStorage.getItem(EMPIRE_TOUR_STORAGE_KEY)) {
			setTourOpen(true);
		}
	}, [isPublicRoute, planId, isPlannerLoading]);
	const [showAllEmpiresOthers, setShowAllEmpiresOthers] = useState(true);
	const [empireModalOpen, setEmpireModalOpen] = useState(false);
	const [editingEmpire, setEditingEmpire] = useState<EmpireRecord | null>(null);
	const [createPlanOpen, setCreatePlanOpen] = useState(false);
	const [preselectedPlanet, setPreselectedPlanet] =
		useState<PlannerPlanet | null>(null);
	const [shareModal, setShareModal] = useState<{
		open: boolean;
		mode: "empire" | "plan";
		target: EmpireRecord | BasePlanRecord | null;
	}>({ open: false, mode: "plan", target: null });
	const [sectorSettingsId, setSectorSettingsId] = useState<string | null>(null);
	const [expandedPlanIds, setExpandedPlanIds] = useState<
		Record<string, boolean>
	>({});

	// --- Active Plan Builder state ---
	const [activePlan, setActivePlan] = useState<BasePlanRecord | null>(null);

	// Shared empire-level chain settings saved to DB (works for BOTH editable and Live plans!)
	const activeEmpireIdForInputs =
		activePlan?.empire_id || selectedEmpireId || null;
	const activeEmpireObj = (plannerBootstrap?.empires || []).find(
		(e) => e.id === activeEmpireIdForInputs,
	);
	const canEditEmpireChainSettings =
		activeEmpireObj?.role === "owner" || activeEmpireObj?.role === "editor";

	const [inputSourcingRules, setInputSourcingRules] = useState<
		Record<string, "produce" | "cx_buy">
	>({});
	const [allocationRules, setAllocationRules] = useState<
		Record<
			string,
			{ mode: "auto" | "fixed"; cxPct: number; contractPct: number }
		>
	>({});
	const [planPriorities, setPlanPriorities] = useState<Record<string, number>>(
		{},
	);
	const [sectors, setSectors] = useState<EmpireSector[]>([]);
	const [planSectors, setPlanSectors] = useState<Record<string, string>>({});
	const [sectorTransfers, setSectorTransfers] = useState<SectorTransferRule[]>(
		[],
	);
	const [newSectorOpen, setNewSectorOpen] = useState(false);
	const [newSectorName, setNewSectorName] = useState("");
	const [newSectorColor, setNewSectorColor] = useState("#38bdf8");
	const [chainBuilderOpen, setChainBuilderOpen] = useState(false);
	const [chainBuilderTargetSectorId, setChainBuilderTargetSectorId] = useState<
		string | null
	>(null);
	const [deletePlanTarget, setDeletePlanTarget] =
		useState<BasePlanRecord | null>(null);
	const [deletingPlan, setDeletingPlan] = useState(false);
	const [pendingPlanSectorId, setPendingPlanSectorId] = useState<string | null>(
		null,
	);
	const [pendingPlanPreload, setPendingPlanPreload] =
		useState<PlanPreloadGuide | null>(null);
	const [sectorGuideId, setSectorGuideId] = useState<string | null>(null);
	const [shareSectorId, setShareSectorId] = useState<string | null>(null);
	// null = All Empire, "__live__" = Live sector, "__unassigned__" = Unassigned, else specific sector.id
	const [sectorFocusId, setSectorFocusId] = useState<string | null>(null);
	// When viewing a sector shared from another player's empire: "{empire_id}:{sector_id}"
	const [sharedSectorFocusKey, setSharedSectorFocusKey] = useState<
		string | null
	>(null);
	const [sectorGraphCursors, setSectorGraphCursors] = useState<
		Record<
			string,
			{
				userId: string;
				displayName: string;
				empireId: string;
				sectorId: string;
				x: number;
				y: number;
				updatedAt: number;
			}
		>
	>({});
	const [remoteGraphNodeMove, setRemoteGraphNodeMove] = useState<{
		nodeId: string;
		x: number;
		y: number;
		nonce: number;
	} | null>(null);
	const [guideViewMode, setGuideViewMode] = useState<
		"map" | "bases" | "layers" | "buildings"
	>("map");
	const [guideMinPermitUtilPct, setGuideMinPermitUtilPct] = useState<number>(
		() => {
			try {
				const v = Number(localStorage.getItem("punoted_guide_min_util_pct"));
				return Number.isFinite(v) && v >= 20 && v <= 95 ? v : 65;
			} catch {
				return 65;
			}
		},
	);
	const [guideLowUtilAction, setGuideLowUtilAction] = useState<
		"warn" | "auto_cx"
	>(() => {
		try {
			return localStorage.getItem("punoted_guide_low_util_action") === "auto_cx"
				? "auto_cx"
				: "warn";
		} catch {
			return "warn";
		}
	});
	const [guideSmartMinPermit, setGuideSmartMinPermit] = useState<boolean>(
		() => {
			try {
				return (
					localStorage.getItem("punoted_guide_smart_min_permit") === "true"
				);
			} catch {
				return false;
			}
		},
	);
	const [guidePermitStrategy, setGuidePermitStrategy] =
		useState<PermitStrategy>(() => {
			try {
				const v = localStorage.getItem("punoted_guide_permit_strategy");
				return v === "prefer_1p" || v === "consolidate_3p" ? v : "balanced";
			} catch {
				return "balanced";
			}
		});
	const [guideMaxJumps, setGuideMaxJumps] = useState<number>(() => {
		try {
			const v = Number(localStorage.getItem("punoted_guide_max_jumps"));
			return Number.isFinite(v) && v >= 0 && v <= 50 ? v : 10;
		} catch {
			return 10;
		}
	});
	const [guideSourcingBySector, setGuideSourcingBySector] = useState<
		Record<string, Record<string, GuideMaterialSourcing>>
	>(() => {
		try {
			const raw = localStorage.getItem("punoted_guide_sourcing_v1");
			const parsed = raw ? JSON.parse(raw) : {};
			return parsed && typeof parsed === "object" ? parsed : {};
		} catch {
			return {};
		}
	});
	const [guideRecipeOverridesBySector, setGuideRecipeOverridesBySector] =
		useState<Record<string, Record<string, string>>>(() => {
			try {
				const raw = localStorage.getItem("punoted_guide_recipe_overrides_v1");
				const parsed = raw ? JSON.parse(raw) : {};
				return parsed && typeof parsed === "object" ? parsed : {};
			} catch {
				return {};
			}
		});
	const [guideCoopBySector, setGuideCoopBySector] = useState<
		Record<string, GuideCoopAssignment[]>
	>(() => {
		try {
			const raw = localStorage.getItem("punoted_guide_coop_v1");
			const parsed = raw ? JSON.parse(raw) : {};
			return parsed && typeof parsed === "object" ? parsed : {};
		} catch {
			return {};
		}
	});
	const [rankedPlanetModal, setRankedPlanetModal] = useState<{
		sectorId: string;
		group: MergedGuideGroup;
		allGuideGroups: MergedGuideGroup[];
		expertLevel: number;
		plannedByBuildingTicker: Record<string, number>;
		plannedOutputTickers: string[];
		buyCxTickers: string[];
		fixedPayload?: PreloadedPlanPayload;
		permitUpgradeReason?: string;
	} | null>(null);
	const [rankedPlanetSearch, setRankedPlanetSearch] = useState<string>("");
	const [rankedPlanetShowOccupied, setRankedPlanetShowOccupied] =
		useState<boolean>(false);
	const [sectorGuides, setSectorGuides] = useState<
		Record<string, SectorBuildGuide[]>
	>(() => {
		try {
			const raw = localStorage.getItem("punoted_sector_guides");
			if (!raw) return {};
			const parsed = JSON.parse(raw);
			if (!parsed || typeof parsed !== "object") return {};
			// Backward-compatible migration: wrap legacy single guide object into an array
			const migrated: Record<string, SectorBuildGuide[]> = {};
			for (const [sid, val] of Object.entries(parsed)) {
				if (Array.isArray(val)) migrated[sid] = val as SectorBuildGuide[];
				else if (val && typeof val === "object")
					migrated[sid] = [val as SectorBuildGuide];
			}
			return migrated;
		} catch {
			return {};
		}
	});
	const [draggingPlanId, setDraggingPlanId] = useState<string | null>(null);
	const [dragOverSectorId, setDragOverSectorId] = useState<string | null>(null);
	const [chainSettingsSaving, setChainSettingsSaving] = useState(false);
	const chainSaveTimerRef = useRef<number | null>(null);
	const pendingChainPatchRef = useRef<{
		inputSourcingRules?: Record<string, "produce" | "cx_buy">;
		allocationRules?: Record<
			string,
			{ mode: "auto" | "fixed"; cxPct: number; contractPct: number }
		>;
		planPriorities?: Record<string, number>;
		sectors?: EmpireSector[];
		planSectors?: Record<string, string>;
		sectorTransfers?: SectorTransferRule[];
	}>({});
	const hydratedEmpireRef = useRef<string | null>(null);
	const sendSourcingPatchRef = useRef<
		((rules: Record<string, "produce" | "cx_buy">) => void) | null
	>(null);
	const sendSectorUpdateRef = useRef<
		| ((empireId: string, sectorId: string, patch: Record<string, any>) => void)
		| null
	>(null);

	// Hydrate chain settings directly from DB (empire.chain_settings OR shared plan's sourcing rules!)
	useEffect(() => {
		if (!activeEmpireIdForInputs || !activeEmpireObj) {
			hydratedEmpireRef.current = null;
			// For shared plans/sectors from another player's empire, still mirror their CX/PLAN sourcing rules!
			if (activePlan?.shared_input_sourcing_rules) {
				setInputSourcingRules(activePlan.shared_input_sourcing_rules);
			} else if (activePlan) {
				const sharedMatch = (plannerBootstrap?.shared_sectors || []).find(
					(ss) => ss.planIds.includes(activePlan.id),
				);
				setInputSourcingRules(sharedMatch?.inputSourcingRules || {});
			} else {
				setInputSourcingRules({});
			}
			setAllocationRules({});
			setPlanPriorities({});
			setSectors([]);
			setPlanSectors({});
			setSectorTransfers([]);
			return;
		}
		if (hydratedEmpireRef.current === activeEmpireIdForInputs) return;
		hydratedEmpireRef.current = activeEmpireIdForInputs;
		const cs = activeEmpireObj.chain_settings;
		setInputSourcingRules(cs?.inputSourcingRules || {});
		setAllocationRules(cs?.allocationRules || {});
		setPlanPriorities(cs?.planPriorities || {});
		const dbSectors = cs?.sectors || [];
		setSectors(dbSectors);
		// Hydrate sector Build Guides, sourcing (CX/Contract/Produce), and recipe overrides from DB
		setSectorGuides((prev) => {
			const next = { ...prev };
			let changed = false;
			for (const sec of dbSectors) {
				if (Array.isArray(sec.guides) && sec.guides.length > 0) {
					next[sec.id] = sec.guides;
					changed = true;
				}
			}
			for (const ss of plannerBootstrap?.shared_sectors || []) {
				if (Array.isArray(ss.sector?.guides) && ss.sector.guides.length > 0) {
					next[ss.sector.id] = ss.sector.guides;
					changed = true;
				}
			}
			return changed ? next : prev;
		});
		setGuideSourcingBySector((prev) => {
			const next = { ...prev };
			let changed = false;
			for (const sec of dbSectors) {
				if (
					sec.sourcing &&
					typeof sec.sourcing === "object" &&
					Object.keys(sec.sourcing).length > 0
				) {
					next[sec.id] = sec.sourcing as any;
					changed = true;
				}
			}
			for (const ss of plannerBootstrap?.shared_sectors || []) {
				if (
					ss.sector?.sourcing &&
					typeof ss.sector.sourcing === "object" &&
					Object.keys(ss.sector.sourcing).length > 0
				) {
					next[ss.sector.id] = ss.sector.sourcing as any;
					changed = true;
				}
			}
			return changed ? next : prev;
		});
		setGuideRecipeOverridesBySector((prev) => {
			const next = { ...prev };
			let changed = false;
			for (const sec of dbSectors) {
				if (
					sec.recipeOverrides &&
					typeof sec.recipeOverrides === "object" &&
					Object.keys(sec.recipeOverrides).length > 0
				) {
					next[sec.id] = sec.recipeOverrides;
					changed = true;
				}
			}
			for (const ss of plannerBootstrap?.shared_sectors || []) {
				if (
					ss.sector?.recipeOverrides &&
					typeof ss.sector.recipeOverrides === "object" &&
					Object.keys(ss.sector.recipeOverrides).length > 0
				) {
					next[ss.sector.id] = ss.sector.recipeOverrides;
					changed = true;
				}
			}
			return changed ? next : prev;
		});
		setPlanSectors(cs?.planSectors || {});
		setSectorTransfers(cs?.sectorTransfers || []);
	}, [
		activeEmpireIdForInputs,
		activeEmpireObj,
		activePlan,
		plannerBootstrap?.shared_sectors,
	]);

	// Keep Chain Guide & sector state synced live whenever WebSocket PLANNER_REFRESH updates bootstrap
	useEffect(() => {
		const ownSectors = activeEmpireObj?.chain_settings?.sectors || [];
		const sharedSectors = (plannerBootstrap?.shared_sectors || [])
			.map((ss) => ss.sector)
			.filter(Boolean);
		const allSecs = [...ownSectors, ...sharedSectors];
		if (allSecs.length === 0) return;

		if (ownSectors.length > 0) {
			setSectors((prev) => {
				const prevSig = JSON.stringify(prev);
				const nextSig = JSON.stringify(ownSectors);
				return prevSig === nextSig ? prev : ownSectors;
			});
		}
		setSectorGuides((prev) => {
			let changed = false;
			const next = { ...prev };
			for (const sec of allSecs) {
				if (
					Array.isArray(sec.guides) &&
					JSON.stringify(next[sec.id]) !== JSON.stringify(sec.guides)
				) {
					next[sec.id] = sec.guides;
					changed = true;
				}
			}
			return changed ? next : prev;
		});
		setGuideSourcingBySector((prev) => {
			let changed = false;
			const next = { ...prev };
			for (const sec of allSecs) {
				if (
					sec.sourcing &&
					typeof sec.sourcing === "object" &&
					JSON.stringify(next[sec.id]) !== JSON.stringify(sec.sourcing)
				) {
					next[sec.id] = sec.sourcing as any;
					changed = true;
				}
			}
			return changed ? next : prev;
		});
		setGuideRecipeOverridesBySector((prev) => {
			let changed = false;
			const next = { ...prev };
			for (const sec of allSecs) {
				if (
					sec.recipeOverrides &&
					typeof sec.recipeOverrides === "object" &&
					JSON.stringify(next[sec.id]) !== JSON.stringify(sec.recipeOverrides)
				) {
					next[sec.id] = sec.recipeOverrides;
					changed = true;
				}
			}
			return changed ? next : prev;
		});
		setGuideCoopBySector((prev) => {
			let changed = false;
			const next = { ...prev };
			for (const sec of allSecs) {
				const ca = (sec as any).coopAssignments;
				if (
					Array.isArray(ca) &&
					JSON.stringify(next[sec.id]) !== JSON.stringify(ca)
				) {
					next[sec.id] = ca;
					changed = true;
				}
			}
			return changed ? next : prev;
		});
	}, [
		activeEmpireObj?.chain_settings?.sectors,
		plannerBootstrap?.shared_sectors,
	]);

	const persistChainSettings = useCallback(
		(patch: {
			inputSourcingRules?: Record<string, "produce" | "cx_buy">;
			allocationRules?: Record<
				string,
				{ mode: "auto" | "fixed"; cxPct: number; contractPct: number }
			>;
			planPriorities?: Record<string, number>;
			sectors?: EmpireSector[];
			planSectors?: Record<string, string>;
			sectorTransfers?: SectorTransferRule[];
		}) => {
			if (!activeEmpireIdForInputs || !canEditEmpireChainSettings) return;
			pendingChainPatchRef.current = {
				...pendingChainPatchRef.current,
				...patch,
			};
			if (chainSaveTimerRef.current !== null) {
				window.clearTimeout(chainSaveTimerRef.current);
			}
			const eid = activeEmpireIdForInputs;
			setChainSettingsSaving(true);
			chainSaveTimerRef.current = window.setTimeout(async () => {
				chainSaveTimerRef.current = null;
				const mergedPatch = pendingChainPatchRef.current;
				pendingChainPatchRef.current = {};
				try {
					const saved = await updateEmpireChainSettingsApi(eid, mergedPatch);
					if (mergedPatch.sectors && Array.isArray(saved?.sectors)) {
						setSectors(saved.sectors);
						if (saved.planSectors) setPlanSectors(saved.planSectors);
						setGuideCoopBySector((prev) => {
							const next = { ...prev };
							for (const s of saved.sectors) {
								next[s.id] = Array.isArray((s as any).coopAssignments)
									? (s as any).coopAssignments
									: [];
							}
							return next;
						});
					}
					// Notify collaborators subscribed to any sector in this empire in real time
					for (const sec of sectors) {
						sendSectorUpdateRef.current?.(eid, sec.id, {
							...(mergedPatch.inputSourcingRules
								? { inputSourcingRules: mergedPatch.inputSourcingRules }
								: {}),
							refresh: true,
						});
					}
				} catch (err: any) {
					setToast({
						severity: "error",
						message: err?.message || "Failed to save chain settings to DB",
					});
				} finally {
					setChainSettingsSaving(false);
				}
			}, 300);
		},
		[activeEmpireIdForInputs, canEditEmpireChainSettings],
	);

	const handleSetInputSourcing = useCallback(
		(ticker: string, mode: "produce" | "cx_buy") => {
			setInputSourcingRules((prev) => {
				const copy = { ...prev };
				if (mode === "produce") delete copy[ticker];
				else copy[ticker] = "cx_buy";
				persistChainSettings({ inputSourcingRules: copy });
				sendSourcingPatchRef.current?.(copy);
				return copy;
			});
		},
		[persistChainSettings],
	);

	const handleClearAllInputRules = useCallback(() => {
		setInputSourcingRules({});
		persistChainSettings({ inputSourcingRules: {} });
		sendSourcingPatchRef.current?.({});
	}, [persistChainSettings]);

	const handleUpdateAllocationRule = useCallback(
		(
			ticker: string,
			next: {
				mode: "auto" | "fixed";
				cxPct: number;
				contractPct: number;
			} | null,
		) => {
			setAllocationRules((prev) => {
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
				persistChainSettings({ allocationRules: copy });
				return copy;
			});
		},
		[persistChainSettings],
	);

	const handleClearAllAllocationRules = useCallback(() => {
		setAllocationRules({});
		persistChainSettings({ allocationRules: {} });
	}, [persistChainSettings]);

	const handleSetPlanPriority = useCallback(
		(targetPlanId: string, priority: number) => {
			const clean = Math.max(
				1,
				Math.min(999, Math.round(Number(priority) || 99)),
			);
			setPlanPriorities((prev) => {
				const copy = { ...prev, [targetPlanId]: clean };
				persistChainSettings({ planPriorities: copy });
				return copy;
			});
		},
		[persistChainSettings],
	);

	const getSectorRole = useCallback(
		(sec: EmpireSector): "owner" | "admin" | "viewer" | null => {
			if (!currentUserId)
				return activeEmpireObj?.role === "owner" ? "owner" : null;
			const secOwner =
				sec.ownerAccountId || activeEmpireObj?.owner_accountid || null;
			if (secOwner && secOwner === currentUserId) return "owner";
			if (activeEmpireObj?.role === "owner") return "owner";
			const found = (sec.members || []).find(
				(m) => m.accountid === currentUserId,
			);
			if (found) return found.role === "admin" ? "admin" : "viewer";
			return null;
		},
		[currentUserId, activeEmpireObj?.owner_accountid, activeEmpireObj?.role],
	);

	const handleCreateSector = useCallback(
		(name: string, color: string): string | null => {
			const cleanName = name.trim().slice(0, 48);
			if (!cleanName) return null;
			const newSec: EmpireSector = {
				id: `sec-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
				name: cleanName,
				color: color || "#38bdf8",
				ownerAccountId:
					currentUserId || activeEmpireObj?.owner_accountid || null,
				ownerName: currentDisplayName,
				members: [],
				viewerEnabledPlanIds: [],
			};
			setSectors((prev) => {
				const next = [...prev, newSec];
				persistChainSettings({ sectors: next });
				return next;
			});
			return newSec.id;
		},
		[
			persistChainSettings,
			currentUserId,
			currentDisplayName,
			activeEmpireObj?.owner_accountid,
		],
	);

	const handleUpdateSector = useCallback(
		(updated: EmpireSector) => {
			setSectors((prev) => {
				const next = prev.map((s) => (s.id === updated.id ? updated : s));
				persistChainSettings({ sectors: next });
				return next;
			});
			setToast({
				severity: "success",
				message: `Saved sector "${updated.name}" settings.`,
			});
		},
		[persistChainSettings],
	);

	const handleDeleteSector = useCallback(
		(sectorId: string) => {
			const target = sectors.find((s) => s.id === sectorId);
			if (target && getSectorRole(target) !== "owner") {
				setToast({
					severity: "error",
					message: "Only the sector owner can delete this sector.",
				});
				return;
			}
			const nextSectors = sectors.filter((s) => s.id !== sectorId);
			const nextPlanSectors: Record<string, string> = {};
			for (const [pid, sid] of Object.entries(planSectors)) {
				if (sid !== sectorId) nextPlanSectors[pid] = sid;
			}
			const nextTransfers = sectorTransfers.filter(
				(t) => t.fromSectorId !== sectorId && t.toSectorId !== sectorId,
			);
			setSectors(nextSectors);
			setPlanSectors(nextPlanSectors);
			setSectorTransfers(nextTransfers);
			setSectorGuides((prev) => {
				if (!prev[sectorId]) return prev;
				const next = { ...prev };
				delete next[sectorId];
				try {
					localStorage.setItem("punoted_sector_guides", JSON.stringify(next));
				} catch {
					// Ignore storage errors
				}
				return next;
			});
			if (sectorGuideId === sectorId) setSectorGuideId(null);
			persistChainSettings({
				sectors: nextSectors,
				planSectors: nextPlanSectors,
				sectorTransfers: nextTransfers,
			});
		},
		[sectors, planSectors, sectorTransfers, persistChainSettings],
	);

	const handleAssignPlanSector = useCallback(
		(targetPlanId: string, sectorId: string | null) => {
			setPlanSectors((prev) => {
				const copy = { ...prev };
				if (!sectorId) delete copy[targetPlanId];
				else copy[targetPlanId] = sectorId;
				persistChainSettings({ planSectors: copy });
				return copy;
			});
		},
		[persistChainSettings],
	);

	const handleAddSectorTransfer = useCallback(
		(rule: Omit<SectorTransferRule, "id">) => {
			const tkr = rule.ticker.trim().toUpperCase();
			if (
				!tkr ||
				!rule.fromSectorId ||
				!rule.toSectorId ||
				rule.fromSectorId === rule.toSectorId
			) {
				return;
			}
			const newRule: SectorTransferRule = {
				id: `st-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
				fromSectorId: rule.fromSectorId,
				toSectorId: rule.toSectorId,
				ticker: tkr,
				mode: rule.mode === "remaining" ? "remaining" : "pct",
				pct: Math.max(0, Math.min(100, Math.round(Number(rule.pct) || 0))),
			};
			setSectorTransfers((prev) => {
				const next = [...prev, newRule];
				persistChainSettings({ sectorTransfers: next });
				return next;
			});
		},
		[persistChainSettings],
	);

	const handleDeleteSectorTransfer = useCallback(
		(transferId: string) => {
			setSectorTransfers((prev) => {
				const next = prev.filter((t) => t.id !== transferId);
				persistChainSettings({ sectorTransfers: next });
				return next;
			});
		},
		[persistChainSettings],
	);

	const toggleSectorPlansIncluded = useCallback(
		(targetPlanIds: string[], include: boolean) => {
			setExcludedPlanIds((prev) => {
				const next = { ...prev };
				for (const pid of targetPlanIds) {
					if (include) delete next[pid];
					else next[pid] = true;
				}
				try {
					localStorage.setItem(
						"punoted_excluded_empire_plans_v1",
						JSON.stringify(next),
					);
				} catch {
					// ignore
				}
				return next;
			});
		},
		[],
	);
	const [planLoading, setPlanLoading] = useState(false);
	const [planError, setPlanError] = useState<string | null>(null);
	const [isDirty, setIsDirty] = useState(false);
	const [isSaving, setIsSaving] = useState(false);
	const [historyOpen, setHistoryOpen] = useState(false);
	const [importExportOpen, setImportExportOpen] = useState(false);
	const [diffCopyPlanId, setDiffCopyPlanId] = useState<string>("");
	const [diffCopyPlanFull, setDiffCopyPlanFull] =
		useState<BasePlanRecord | null>(null);
	const [diffHistoryVersion, setDiffHistoryVersion] = useState<{
		id: string;
		version: number;
		label: string | null;
		plan_data: Partial<PlanDataPayload>;
	} | null>(null);

	useEffect(() => {
		if (!diffCopyPlanId) {
			setDiffCopyPlanFull(null);
			return;
		}
		let cancelled = false;
		fetchPlanApi(diffCopyPlanId)
			.then((res) => {
				if (!cancelled) setDiffCopyPlanFull(res);
			})
			.catch(() => {
				if (!cancelled) setDiffCopyPlanFull(null);
			});
		return () => {
			cancelled = true;
		};
	}, [diffCopyPlanId]);

	useEffect(() => {
		setDiffCopyPlanId("");
		setDiffCopyPlanFull(null);
		setDiffHistoryVersion(null);
	}, [planId]);
	const [conflictAlert, setConflictAlert] = useState<{
		pendingPayload: PlanDataPayload;
		mode: "autosave" | "save" | "checkpoint";
		label?: string;
	} | null>(null);
	const [toast, setToast] = useState<{
		severity: "success" | "info" | "warning" | "error";
		message: string;
	} | null>(null);
	const [remotePatch, setRemotePatch] = useState<{
		payload: Partial<PlanDataPayload>;
		nonce: number;
	} | null>(null);
	const patchNonceRef = useRef(0);
	const [localResetNonce, setLocalResetNonce] = useState(0);
	const [pendingLocalDraft, setPendingLocalDraft] = useState<{
		version: number;
		updatedAt: number;
		payload: PlanDataPayload;
	} | null>(null);

	// Ensure selectedEmpireId initializes cleanly
	const empires = plannerBootstrap?.empires || [];

	useEffect(() => {
		if (empires.length === 0) {
			setSelectedEmpireId("");
			return;
		}
		if (!selectedEmpireId || !empires.some((e) => e.id === selectedEmpireId)) {
			setSelectedEmpireId(empires[0].id);
		}
	}, [empires, selectedEmpireId]);

	const selectedEmpire = useMemo(
		() => empires.find((e) => e.id === selectedEmpireId) || null,
		[empires, selectedEmpireId],
	);

	// Load specific plan when planId param changes
	const loadPlan = useCallback(async () => {
		if (!planId) {
			setActivePlan(null);
			setPlanError(null);
			setIsDirty(false);
			setPendingLocalDraft(null);
			return;
		}
		setPlanLoading(true);
		setPlanError(null);
		try {
			const fetched = isPublicRoute
				? await fetchPublicPlanApi(planId)
				: await fetchPlanApi(planId);
			setActivePlan(fetched);
			setIsDirty(false);
			setConflictAlert(null);
			setLocalResetNonce((n) => n + 1);

			if (!isPublicRoute && !isShareParamTrue) {
				try {
					const rawDraft = localStorage.getItem(
						`punoted_planner_draft_${planId}`,
					);
					if (rawDraft) {
						const parsed = JSON.parse(rawDraft);
						if (parsed?.payload && parsed.version === fetched.version) {
							setPendingLocalDraft(parsed);
						} else {
							localStorage.removeItem(`punoted_planner_draft_${planId}`);
							setPendingLocalDraft(null);
						}
					} else {
						setPendingLocalDraft(null);
					}
				} catch {
					setPendingLocalDraft(null);
				}
			} else {
				setPendingLocalDraft(null);
			}
		} catch (err: any) {
			setActivePlan(null);
			setPlanError(
				err?.message ||
					(isPublicRoute
						? "This base plan is not publicly shared or does not exist."
						: "Failed to load base plan."),
			);
		} finally {
			setPlanLoading(false);
		}
	}, [planId, isPublicRoute, isShareParamTrue]);

	useEffect(() => {
		loadPlan();
	}, [loadPlan]);

	// Permissions for active plan
	const canEditActivePlan = Boolean(
		!isPublicRoute &&
		!isShareParamTrue &&
		activePlan &&
		(activePlan.role === "owner" || activePlan.role === "editor"),
	);

	// Warn user before closing tab with unsaved changes
	useEffect(() => {
		if (!isDirty || !canEditActivePlan) return;
		const handleBeforeUnload = (e: BeforeUnloadEvent) => {
			e.preventDefault();
			e.returnValue = "";
		};
		window.addEventListener("beforeunload", handleBeforeUnload);
		return () => window.removeEventListener("beforeunload", handleBeforeUnload);
	}, [isDirty, canEditActivePlan]);

	const assignedUser = useMemo(() => {
		if (!activePlan) return null;
		const resolvedNeeds =
			liveNeedsMode === "auto"
				? resolveAutoActiveNeeds(activePlan, storageState)
				: activePlan.plan_data?.activeNeeds || {};
		return mapPlanToAssignedUser(
			activePlan,
			currentDisplayName,
			currentUserId || "public-viewer",
			resolvedNeeds,
		);
		// Recompute when plan ID, version, reset nonce, or live needs mode changes
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [
		activePlan?.id,
		activePlan?.version,
		localResetNonce,
		liveNeedsMode,
		storageState,
	]);

	// Real-time WebSocket collaboration
	const {
		onlineUsers,
		cursors,
		sendCursor,
		sendStatePatch,
		sendSourcingPatch,
	} = usePlannerCollab({
		planId: activePlan?.id || null,
		enabled: Boolean(!isPublicRoute && activePlan?.id),
		canEdit: canEditActivePlan,
		currentUserId,
		onRemoteStatePatch: useCallback((state) => {
			patchNonceRef.current += 1;
			setRemotePatch({ payload: state, nonce: patchNonceRef.current });
			setIsDirty(true);
		}, []),
		onRemoteSourcingPatch: useCallback((rules) => {
			setInputSourcingRules(rules || {});
		}, []),
		onRemoteSaved: useCallback(
			({ version, updatedAt, savedBy, saveMode }) => {
				setActivePlan((prev) =>
					prev
						? {
								...prev,
								version,
								updated_at: updatedAt,
								last_saved_by: savedBy,
							}
						: prev,
				);
				setIsDirty(false);
				setPendingLocalDraft(null);
				if (planId) {
					try {
						localStorage.removeItem(`punoted_planner_draft_${planId}`);
					} catch {}
				}
				setToast({
					severity: "info",
					message:
						saveMode === "autosave"
							? `Auto-saved v${version} by collaborator`
							: `Saved v${version} by ${savedBy}`,
				});
			},
			[planId],
		),
		onRemoteRestored: useCallback(
			({ version, plan_data, restoredBy }) => {
				patchNonceRef.current += 1;
				setActivePlan((prev) =>
					prev ? { ...prev, version, plan_data } : prev,
				);
				setRemotePatch({ payload: plan_data, nonce: patchNonceRef.current });
				setIsDirty(false);
				setPendingLocalDraft(null);
				if (planId) {
					try {
						localStorage.removeItem(`punoted_planner_draft_${planId}`);
					} catch {}
				}
				setToast({
					severity: "warning",
					message: `Restored to v${version} by ${restoredBy}`,
				});
			},
			[planId],
		),
	});

	sendSourcingPatchRef.current = sendSourcingPatch;

	// Live Sector WebSocket rooms (mirrors sourcing rules, authorized plan updates & graph cursors)
	const handleSectorWsMessage = useCallback(
		(msg: any) => {
			if (msg?.type === "PLANNER_REFRESH") {
				refreshPlannerBootstrap();
				return;
			}
			if (msg?.type === "PLANNER_SECTOR_CURSOR") {
				if (msg.userId && msg.userId !== currentUserId) {
					setSectorGraphCursors((prev) => ({
						...prev,
						[msg.userId]: {
							userId: msg.userId,
							displayName: msg.displayName || "Player",
							empireId: String(msg.empireId || ""),
							sectorId: String(msg.sectorId || ""),
							x: Number(msg.x) || 0,
							y: Number(msg.y) || 0,
							updatedAt: Date.now(),
						},
					}));
				}
				return;
			}
			if (msg?.type !== "PLANNER_SECTOR_UPDATE") return;
			if (msg.userId && msg.userId === currentUserId) return;
			if (msg.patch?.inputSourcingRules) {
				setInputSourcingRules(msg.patch.inputSourcingRules);
			}
			if (msg.patch?.nodePos?.nodeId) {
				setRemoteGraphNodeMove({
					nodeId: String(msg.patch.nodePos.nodeId),
					x: Number(msg.patch.nodePos.x) || 0,
					y: Number(msg.patch.nodePos.y) || 0,
					nonce: Date.now(),
				});
			}
			if (msg.patch?.refresh) {
				refreshPlannerBootstrap();
			}
		},
		[currentUserId, refreshPlannerBootstrap],
	);
	useEffect(() => {
		const id = window.setInterval(() => {
			const cutoff = Date.now() - 4000;
			setSectorGraphCursors((prev) => {
				let changed = false;
				const next: typeof prev = {};
				for (const [k, v] of Object.entries(prev)) {
					if (v.updatedAt >= cutoff) next[k] = v;
					else changed = true;
				}
				return changed ? next : prev;
			});
		}, 2000);
		return () => window.clearInterval(id);
	}, []);
	const { send: sendSectorWs, status: sectorWsStatus } = useGlobalWs(
		undefined,
		handleSectorWsMessage,
	);
	sendSectorUpdateRef.current = (empireId, sectorId, patch) => {
		if (sectorWsStatus !== "connected") return;
		sendSectorWs({
			action: "PLANNER_SECTOR_UPDATE",
			empireId,
			sectorId,
			patch,
		});
	};
	useEffect(() => {
		if (isPublicRoute || sectorWsStatus !== "connected") return;
		const targets: Array<{ empireId: string; sectorId: string }> = [];
		if (selectedEmpireId) {
			for (const s of sectors) {
				targets.push({ empireId: selectedEmpireId, sectorId: s.id });
			}
		}
		for (const ss of plannerBootstrap?.shared_sectors || []) {
			targets.push({ empireId: ss.empire_id, sectorId: ss.sector.id });
		}
		for (const t of targets) {
			sendSectorWs({
				action: "PLANNER_SECTOR_JOIN",
				empireId: t.empireId,
				sectorId: t.sectorId,
			});
		}
		return () => {
			for (const t of targets) {
				sendSectorWs({
					action: "PLANNER_SECTOR_LEAVE",
					empireId: t.empireId,
					sectorId: t.sectorId,
				});
			}
		};
	}, [
		isPublicRoute,
		sectorWsStatus,
		selectedEmpireId,
		sectors,
		plannerBootstrap?.shared_sectors,
		sendSectorWs,
	]);

	const handleLocalStateChange = useCallback(
		(payload: PlanDataPayload) => {
			if (!canEditActivePlan || !activePlan) return;
			setIsDirty(true);
			setPendingLocalDraft(null);
			try {
				localStorage.setItem(
					`punoted_planner_draft_${activePlan.id}`,
					JSON.stringify({
						version: activePlan.version,
						updatedAt: Date.now(),
						payload,
					}),
				);
			} catch {
				// ignore quota error
			}
			sendStatePatch(payload);
		},
		[canEditActivePlan, activePlan, sendStatePatch],
	);

	const handleSavePlanData = useCallback(
		async (
			payload: PlanDataPayload,
			mode: "autosave" | "save" | "checkpoint",
			label?: string,
			forceOverwrite = false,
		) => {
			if (!activePlan || !canEditActivePlan) return;
			setIsSaving(true);
			try {
				const updated = await savePlanApi(activePlan.id, {
					plan_data: payload,
					expected_version: forceOverwrite ? undefined : activePlan.version,
					save_mode: mode,
					label,
				});
				setActivePlan({
					...updated,
					plan_data: updated.plan_data ?? payload,
				});
				setIsDirty(false);
				setConflictAlert(null);
				setPendingLocalDraft(null);
				try {
					localStorage.removeItem(`punoted_planner_draft_${activePlan.id}`);
				} catch {}
				refreshPlannerBootstrap();
				if (mode !== "autosave") {
					setToast({
						severity: "success",
						message:
							mode === "checkpoint"
								? `Checkpoint saved (v${updated.version})`
								: `Plan saved (v${updated.version})`,
					});
				}
			} catch (err: any) {
				if (err?.status === 409) {
					setConflictAlert({ pendingPayload: payload, mode, label });
				} else {
					setToast({
						severity: "error",
						message: err?.message || "Failed to save plan",
					});
				}
			} finally {
				setIsSaving(false);
			}
		},
		[activePlan, canEditActivePlan, refreshPlannerBootstrap],
	);

	// --- Overview Pricing & Engine aggregation helpers ---
	const overviewCx = normalizeCxCode(selectedEmpire?.primary_station);
	const { data: overviewPricesData } = useBaseManagerData(overviewCx);

	const activeBuildings = useMemo(
		() =>
			staticData?.buildings?.length ? staticData.buildings : FALLBACK_BUILDINGS,
		[staticData],
	);

	const activeRecipes = useMemo(() => {
		if (!staticData?.materials?.length) return FALLBACK_RECIPES;
		const seenIds = new Set<string>();
		const extCoveredTickers = new Set<string>();
		const list: any[] = [];
		staticData.materials.forEach((mat: any) => {
			mat.inputRecipes?.forEach((r: any) => {
				const rid = String(r.processid || r.id || "");
				if (!rid || seenIds.has(rid)) return;
				seenIds.add(rid);
				const durSecs = r.durationmillis ? r.durationmillis / 1000 : 3600;
				const actualOutputs =
					r.outputs?.length > 0
						? r.outputs
						: [{ ticker: mat.ticker, amount: 1 }];
				const madeIn = String(r.madeIn || "").toUpperCase();
				if (madeIn === "EXT" || madeIn === "RIG" || madeIn === "COL") {
					for (const o of actualOutputs) {
						if (o?.ticker)
							extCoveredTickers.add(String(o.ticker).toUpperCase());
					}
				}
				list.push({
					id: rid,
					name: r.name || `${mat.ticker} Recipe`,
					madeIn: r.madeIn || "",
					duration: durSecs,
					inputs: (r.inputs || []).map((i: any) => ({
						ticker: i.ticker,
						amount: Number(i.amount) || 0,
					})),
					outputs: actualOutputs.map((o: any) => ({
						ticker: o.ticker,
						amount: Number(o.amount) || 0,
					})),
				});
			});
		});
		// Ensure every extractable resource (including dual-source ones like SIO that also have AML)
		// has an ext-{TICKER} option even if the backend omitted it when other recipes existed.
		const resourceTypeByTicker = new Map<string, string>();
		for (const p of planetsCatalog?.planets || []) {
			for (const res of p?.resources || []) {
				const tkr = String(res?.ticker || "").toUpperCase();
				if (tkr && !resourceTypeByTicker.has(tkr)) {
					resourceTypeByTicker.set(
						tkr,
						String(res?.type || "MINERAL").toUpperCase(),
					);
				}
			}
		}
		const matNameByTicker = new Map<string, string>();
		for (const mat of staticData.materials) {
			const tkr = String(mat?.ticker || "").toUpperCase();
			if (!tkr) continue;
			matNameByTicker.set(tkr, mat?.name || tkr);
			if (mat?.resource && !resourceTypeByTicker.has(tkr)) {
				resourceTypeByTicker.set(tkr, "MINERAL");
			}
		}
		for (const [tkr, rType] of resourceTypeByTicker.entries()) {
			if (extCoveredTickers.has(tkr)) continue;
			const synthId = `ext-${tkr}`;
			if (seenIds.has(synthId)) continue;
			seenIds.add(synthId);
			const madeIn =
				rType === "GASEOUS" ? "COL" : rType === "LIQUID" ? "RIG" : "EXT";
			const durSecs =
				madeIn === "COL" ? 21600 : madeIn === "RIG" ? 17280 : 43200;
			list.push({
				id: synthId,
				name: `Extract ${matNameByTicker.get(tkr) || tkr}`,
				madeIn,
				duration: durSecs,
				inputs: [],
				outputs: [{ ticker: tkr, amount: 1 }],
			});
		}
		return list.length > 0 ? list : FALLBACK_RECIPES;
	}, [staticData, planetsCatalog]);

	const activeRecipeById = useMemo(() => {
		const map = new Map<string, any>();
		for (const r of activeRecipes) {
			if (r?.id) map.set(r.id, r);
		}
		return map;
	}, [activeRecipes]);

	const activeRecipesByOutput = useMemo(() => {
		const map = new Map<string, any[]>();
		for (const r of activeRecipes) {
			for (const o of r?.outputs || []) {
				const tkr = String(o?.ticker || "").toUpperCase();
				if (!tkr) continue;
				const arr = map.get(tkr);
				if (arr) arr.push(r);
				else map.set(tkr, [r]);
			}
		}
		return map;
	}, [activeRecipes]);

	const overviewPrices = useMemo(() => {
		const pricesRecord: Record<string, { market: number; corp: number }> = {
			...FALLBACK_PRICES,
		};
		overviewPricesData?.cxPrices?.forEach((p) => {
			if (!pricesRecord[p.ticker]) {
				pricesRecord[p.ticker] = { market: p.price, corp: p.price };
			} else if (p.price > 0) {
				pricesRecord[p.ticker].market = p.price;
			}
		});
		overviewPricesData?.corpPrices?.forEach((p) => {
			if (!pricesRecord[p.ticker]) {
				pricesRecord[p.ticker] = { market: p.price, corp: p.price };
			} else if (p.price > 0) {
				pricesRecord[p.ticker].corp = p.price;
			}
		});
		if (globalCorpPrices) {
			Object.entries(globalCorpPrices).forEach(([ticker, price]) => {
				const num = Number(price);
				if (num > 0 && !isNaN(num)) {
					if (!pricesRecord[ticker]) {
						pricesRecord[ticker] = { market: num, corp: num };
					} else {
						pricesRecord[ticker].corp = num;
					}
				}
			});
		}
		return pricesRecord;
	}, [overviewPricesData, globalCorpPrices]);

	const cxLiquidityByTicker = useMemo(() => {
		const out: Record<string, CxLiquidityEntry> = {};
		const cxUpper = String(overviewCx || "IC1").toUpperCase();
		const toPos = (v: any): number | undefined => {
			const n = Number(v);
			return Number.isFinite(n) && n > 0 ? n : undefined;
		};
		const toNonNeg = (v: any): number | undefined => {
			if (v == null || v === "") return undefined;
			const n = Number(v);
			return Number.isFinite(n) && n >= 0 ? n : undefined;
		};
		for (const [rawKey, row] of Object.entries(marketData || {})) {
			if (!row || typeof row !== "object") continue;
			const r = row as Record<string, any>;
			const tkrRaw = String(r.Ticker || r.ticker || rawKey)
				.toUpperCase()
				.split(".")[0];
			if (!tkrRaw) continue;
			// Real pivoted keys from backend cx_service.py: "{CX}-AskDepth" (price-filtered!), "{CX}-Traded", "{CX}-AskAvail", "{CX}-AskPrice", "{CX}-7dAvg", "{CX}-30dAvg", "{CX}-Average", "MMSell"
			const mmSell = toPos(r.MMSell ?? r.mm_sell);
			const refPrice = toPos(
				r[`${cxUpper}-7dAvg`] ??
					r[`${cxUpper}-30dAvg`] ??
					r[`${cxUpper}-Average`] ??
					r.priceaverage,
			);
			const topAskPrice = toPos(r[`${cxUpper}-AskPrice`] ?? r.askprice);
			const rawAskDepth = toNonNeg(r[`${cxUpper}-AskDepth`]);
			const rawTopAskAmt = toNonNeg(
				r[`${cxUpper}-AskAvail`] ??
					r[`${cxUpper}-AskAmt`] ??
					r.askamount ??
					r.ask_amount ??
					r.supply,
			);
			let filteredAskAmt = toNonNeg(r[`${cxUpper}-FilteredAskAmt`]);
			// Frontend safety net if backend hasn't restarted yet: ignore absurdly overpriced top asks (>2.5x ref price)
			let askAvail = rawAskDepth;
			if (askAvail == null && rawTopAskAmt != null) {
				if (
					refPrice != null &&
					topAskPrice != null &&
					topAskPrice > refPrice * 2.5
				) {
					askAvail = 0;
					filteredAskAmt = (filteredAskAmt || 0) + rawTopAskAmt;
				} else {
					askAvail = rawTopAskAmt;
				}
			}
			const dailyTraded = toNonNeg(
				r[`${cxUpper}-Traded`] ??
					r.traded_7d_avg ??
					r.avg_traded ??
					r.daily_traded ??
					r.traded ??
					r.volume_7d_avg,
			);
			const price =
				refPrice != null && topAskPrice != null && topAskPrice > refPrice * 2.5
					? refPrice
					: toPos(
							topAskPrice ?? refPrice ?? r.askprice_7d_avg ?? r.price ?? mmSell,
						);
			// If Market Maker sells this material (MMSell > 0), CX supply is effectively unlimited!
			const effectiveSupply = mmSell != null ? 999999 : askAvail;
			if (dailyTraded != null || effectiveSupply != null || price != null) {
				out[tkrRaw] = {
					dailyTraded,
					askSupply: effectiveSupply,
					filteredAskAmt:
						filteredAskAmt && filteredAskAmt > 0 ? filteredAskAmt : undefined,
					price,
				};
			}
		}
		for (const [tkr, p] of Object.entries(overviewPrices || {})) {
			const up = tkr.toUpperCase();
			const price = toPos(p?.market);
			if (price == null) continue;
			if (!out[up]) out[up] = { price };
			else if (out[up].price == null) out[up].price = price;
		}
		return out;
	}, [marketData, overviewCx, overviewPrices]);

	const systemGraph = useMemo(() => {
		if (!planetsCatalog) return null;
		return buildSystemGraph(planetsCatalog.systems, planetsCatalog.connections);
	}, [planetsCatalog]);

	const originSystemId =
		selectedEmpire?.home_system_id || plannerBootstrap?.hq?.system_id || null;

	const distancesBySystem = useMemo(() => {
		if (!systemGraph || !originSystemId) return new Map();
		return computeDistancesFromOrigin(systemGraph, originSystemId);
	}, [systemGraph, originSystemId]);

	const myPlans = useMemo(() => {
		const all = plannerBootstrap?.my_plans || [];
		if (!selectedEmpireId) return all;
		return all.filter((p) => p.empire_id === selectedEmpireId);
	}, [plannerBootstrap, selectedEmpireId]);

	const othersPlans = useMemo(() => {
		const all = plannerBootstrap?.others_plans || [];
		if (showAllEmpiresOthers || !selectedEmpireId) return all;
		return all.filter((p) => p.empire_id === selectedEmpireId);
	}, [plannerBootstrap, selectedEmpireId, showAllEmpiresOthers]);

	// All plans belonging to the currently selected empire (own + shared empire plans)
	// so invited collaborators see every sector and plan in that empire in the sidebar.
	const empirePlans = useMemo(() => {
		if (!selectedEmpireId) return myPlans;
		const seen = new Set<string>();
		const out: BasePlanRecord[] = [];
		for (const p of [
			...(plannerBootstrap?.my_plans || []),
			...(plannerBootstrap?.others_plans || []),
		]) {
			if (p.empire_id !== selectedEmpireId || seen.has(p.id)) continue;
			seen.add(p.id);
			out.push(p);
		}
		return out;
	}, [plannerBootstrap, selectedEmpireId, myPlans]);

	const livePlanCount = useMemo(
		() =>
			myPlans.filter((p) => Boolean((p.plan_data as any)?.isLiveSync)).length,
		[myPlans],
	);

	const activePlansForAnalytics = useMemo(() => {
		if (sharedSectorFocusKey) {
			const shared = (plannerBootstrap?.shared_sectors || []).find(
				(ss) => `${ss.empire_id}:${ss.sector.id}` === sharedSectorFocusKey,
			);
			if (!shared) return [];
			const allowed = new Set(shared.planIds || []);
			for (const a of ((shared.sector as any)?.coopAssignments ||
				[]) as any[]) {
				if (a?.mode === "live" && a?.planId) allowed.add(a.planId);
			}
			const allKnown = [
				...(plannerBootstrap?.my_plans || []),
				...(plannerBootstrap?.others_plans || []),
			];
			return allKnown.filter(
				(p) => allowed.has(p.id) && !excludedPlanIds[p.id],
			);
		}
		const validSecIds = new Set(sectors.map((s) => s.id));
		if (!sectorFocusId) {
			// Default overview: count ONLY live-synced plans (focus a sector to inspect its planned totals)
			return empirePlans.filter(
				(p) =>
					Boolean((p.plan_data as any)?.isLiveSync) && !excludedPlanIds[p.id],
			);
		}
		if (sectorFocusId === "__live__") {
			return empirePlans.filter(
				(p) =>
					Boolean((p.plan_data as any)?.isLiveSync) && !excludedPlanIds[p.id],
			);
		}
		if (sectorFocusId === "__unassigned__") {
			return empirePlans.filter(
				(p) =>
					!Boolean((p.plan_data as any)?.isLiveSync) &&
					(!planSectors[p.id] || !validSecIds.has(planSectors[p.id])) &&
					!excludedPlanIds[p.id],
			);
		}
		// Specific sector: include plans assigned to this sector + any LIVE plan linked into it via guideCoopBySector (even from othersPlans!)
		const linkedLiveIds = new Set<string>();
		for (const a of guideCoopBySector[sectorFocusId] || []) {
			if (a.mode === "live" && a.planId) linkedLiveIds.add(a.planId);
		}
		const focusedSecObj = sectors.find((s) => s.id === sectorFocusId);
		for (const a of ((focusedSecObj as any)?.coopAssignments || []) as any[]) {
			if (a?.mode === "live" && a?.planId) linkedLiveIds.add(a.planId);
		}
		const seen = new Set<string>();
		const out: BasePlanRecord[] = [];
		for (const p of [...myPlans, ...othersPlans]) {
			if (seen.has(p.id)) continue;
			if (excludedPlanIds[p.id]) continue;
			const inSector = planSectors[p.id] === sectorFocusId;
			const isLinked = linkedLiveIds.has(p.id);
			if (inSector || isLinked) {
				seen.add(p.id);
				out.push(p);
			}
		}
		return out;
	}, [
		sharedSectorFocusKey,
		plannerBootstrap?.shared_sectors,
		plannerBootstrap?.my_plans,
		plannerBootstrap?.others_plans,
		empirePlans,
		myPlans,
		othersPlans,
		excludedPlanIds,
		sectorFocusId,
		sectors,
		planSectors,
		guideCoopBySector,
	]);

	// Compute aggregated Empire KPIs & Net Material Flow
	const empireAnalytics = useMemo(() => {
		const plansForAnalytics = activePlansForAnalytics;
		let totalProfit = 0;
		let totalCapEx = 0;
		let totalBuildings = 0;
		let totalWorkers = 0;
		const netMaterialIO: Record<
			string,
			{ prod: number; cons: number; net: number }
		> = {};
		const evaluatedPlans: EmpireEvaluatedPlan[] = [];
		const planMetricsMap = new Map<
			string,
			{ dailyProfit: number; capEx: number }
		>();

		for (const plan of plansForAnalytics) {
			const pd = plan.plan_data || {};
			const defaultPricing =
				pd.planDefaultPricing || plan.empire_cx_settings || "market";
			const globalMatPrices = pd.globalMatPrices || {};
			const getPrice = (ticker: string) => {
				const mode = globalMatPrices[ticker] || defaultPricing;
				const rec = overviewPrices[ticker];
				if (!rec) return 0;
				return mode === "corp" ? rec.corp : rec.market;
			};

			const activeData = {
				permitLevel: (pd.baseData as any)?.permitLevel ?? 1,
				platforms: (pd.baseData as any)?.platforms || [],
				infrastructure: (pd.baseData as any)?.infrastructure || [],
			};

			const planetMeta =
				planetById.get(plan.planet_id) ||
				(plan.planet_natural_id
					? planetById.get(plan.planet_natural_id)
					: undefined);
			const planRecipes = planetMeta?.resources?.length
				? [
						...buildPlanetExtractionRecipes(planetMeta.resources),
						...activeRecipes,
					]
				: activeRecipes;

			const normFaction = normalizeFactionName(pd.faction);
			const normCogc = pd.activeCogc
				? normalizeCogcProgram(pd.activeCogc) || null
				: null;

			const resolvedNeeds =
				liveNeedsMode === "auto"
					? resolveAutoActiveNeeds(plan, storageState)
					: pd.activeNeeds || {};

			const metrics = calculateBaseMetrics({
				activeData,
				activeBuildings,
				activeRecipes: planRecipes,
				activeNeeds: resolvedNeeds,
				experts: pd.experts || {},
				activeCogc: normCogc,
				planetFactor: pd.planetFactor ?? 100,
				getPrice,
				faction: normFaction,
				usedPermits: pd.usedPermits ?? 1,
				totalPermits: pd.totalPermits ?? 1,
				planetTelemetry: planetMeta || null,
				getMatProps,
			});

			const mult = Math.max(1, Math.round(Number(pd.planMultiplier) || 1));
			const scaledMaterialIO: Record<
				string,
				{ prod: number; cons: number; delta: number }
			> = {};
			Object.entries(metrics.materialIO || {}).forEach(
				([ticker, val]: [string, any]) => {
					const prod = (Number(val?.prod) || 0) * mult;
					const cons = (Number(val?.cons) || 0) * mult;
					const delta = prod - cons;
					scaledMaterialIO[ticker] = { prod, cons, delta };
					if (!netMaterialIO[ticker]) {
						netMaterialIO[ticker] = { prod: 0, cons: 0, net: 0 };
					}
					netMaterialIO[ticker].prod += prod;
					netMaterialIO[ticker].cons += cons;
					netMaterialIO[ticker].net += delta;
				},
			);

			const wfCost =
				computeWorkforceDailyCost(metrics.workforce, resolvedNeeds, getPrice) *
				mult;
			const quick = buildPlanMetricsSummary(plan);
			let wfDemand = 0;
			Object.values(metrics.workforce || {}).forEach((w: any) => {
				wfDemand += w.demand || 0;
			});
			wfDemand *= mult;

			const scaledProfit = (metrics.totalDailyProfit || 0) * mult;
			const scaledCapEx = (metrics.totalCapEx || 0) * mult;

			totalProfit += scaledProfit;
			totalCapEx += scaledCapEx;
			totalBuildings += quick.buildingCount * mult;
			totalWorkers += wfDemand;

			evaluatedPlans.push({
				plan,
				planet: planetMeta,
				materialIO: scaledMaterialIO,
				workforceCost: wfCost,
				workforceDemand: wfDemand,
				buildingCount: quick.buildingCount * mult,
				permitsUsed: pd.usedPermits ?? quick.permitsUsed,
				permitsTotal: pd.totalPermits ?? quick.permitsTotal,
				usedArea: (metrics.usedArea || 0) * mult,
				permitArea: (metrics.permitArea || 500) * mult,
				capEx: scaledCapEx,
				dailyRepairCost: (metrics.dailyRepairCost || 0) * mult,
				dailyProfit: scaledProfit,
				grossDailyProfit: (metrics.grossDailyProfit || 0) * mult,
				totalWeightImport: (metrics.totalWeightImport || 0) * mult,
				totalWeightExport: (metrics.totalWeightExport || 0) * mult,
				totalVolumeImport: (metrics.totalVolumeImport || 0) * mult,
				totalVolumeExport: (metrics.totalVolumeExport || 0) * mult,
				faction: normFaction,
				cogc: normCogc,
			});

			planMetricsMap.set(plan.id, {
				dailyProfit: scaledProfit,
				capEx: scaledCapEx,
			});
		}

		// Also compute quick dailyProfit for Others Plans
		for (const plan of plannerBootstrap?.others_plans || []) {
			if (planMetricsMap.has(plan.id)) continue;
			const pd = plan.plan_data || {};
			const defaultPricing =
				pd.planDefaultPricing || plan.empire_cx_settings || "market";
			const globalMatPrices = pd.globalMatPrices || {};
			const getPrice = (ticker: string) => {
				const mode = globalMatPrices[ticker] || defaultPricing;
				const rec = overviewPrices[ticker];
				if (!rec) return 0;
				return mode === "corp" ? rec.corp : rec.market;
			};
			const activeData = {
				permitLevel: (pd.baseData as any)?.permitLevel ?? 1,
				platforms: (pd.baseData as any)?.platforms || [],
				infrastructure: (pd.baseData as any)?.infrastructure || [],
			};
			const planetMeta =
				planetById.get(plan.planet_id) ||
				(plan.planet_natural_id
					? planetById.get(plan.planet_natural_id)
					: undefined);
			const planRecipes = planetMeta?.resources?.length
				? [
						...buildPlanetExtractionRecipes(planetMeta.resources),
						...activeRecipes,
					]
				: activeRecipes;

			const resolvedNeeds =
				liveNeedsMode === "auto"
					? resolveAutoActiveNeeds(plan, storageState)
					: pd.activeNeeds || {};

			const metrics = calculateBaseMetrics({
				activeData,
				activeBuildings,
				activeRecipes: planRecipes,
				activeNeeds: resolvedNeeds,
				experts: pd.experts || {},
				activeCogc: pd.activeCogc
					? normalizeCogcProgram(pd.activeCogc) || null
					: null,
				planetFactor: pd.planetFactor ?? 100,
				getPrice,
				faction: normalizeFactionName(pd.faction),
				usedPermits: pd.usedPermits ?? 1,
				totalPermits: pd.totalPermits ?? 1,
				planetTelemetry: planetMeta || null,
				getMatProps,
			});
			planMetricsMap.set(plan.id, {
				dailyProfit: metrics.totalDailyProfit || 0,
				capEx: metrics.totalCapEx || 0,
			});
		}

		const netIOList = Object.entries(netMaterialIO)
			.map(([ticker, v]) => ({ ticker, ...v }))
			.sort((a, b) => Math.abs(b.net) - Math.abs(a.net));

		return {
			totalProfit,
			totalCapEx,
			totalBuildings,
			totalWorkers,
			netIOList,
			planMetricsMap,
			evaluatedPlans,
		};
	}, [
		activePlansForAnalytics,
		plannerBootstrap?.others_plans,
		activeBuildings,
		activeRecipes,
		overviewPrices,
		planetById,
		getMatProps,
		liveNeedsMode,
		storageState,
	]);

	const empireGetPrice = useCallback(
		(ticker: string) => {
			const mode = selectedEmpire?.cx_settings || "market";
			return overviewPrices[ticker]?.[mode] || 0;
		},
		[selectedEmpire, overviewPrices],
	);

	const empireProductionAnalysis = useMemo(
		() =>
			computeEmpireProductionAnalysis(
				empireAnalytics.evaluatedPlans,
				empireGetPrice,
				getMatProps,
			),
		[empireAnalytics.evaluatedPlans, empireGetPrice, getMatProps],
	);

	const empireSupplyAnalysis = useMemo(
		() =>
			computeEmpireSupplyAnalysis(
				empireAnalytics.evaluatedPlans,
				planetById,
				systemGraph,
				getMatProps,
				empireGetPrice,
				storageState,
				planPriorities,
			),
		[
			empireAnalytics.evaluatedPlans,
			planetById,
			systemGraph,
			getMatProps,
			empireGetPrice,
			storageState,
			planPriorities,
		],
	);

	// Auto-prune orphaned ticker settings when materials disappear from all plans in the empire
	useEffect(() => {
		if (
			planId ||
			!activeEmpireIdForInputs ||
			hydratedEmpireRef.current !== activeEmpireIdForInputs ||
			empireAnalytics.evaluatedPlans.length === 0 ||
			!canEditEmpireChainSettings
		) {
			return;
		}
		const activeInputs = new Set<string>();
		const activeOutputs = new Set<string>();
		for (const ep of empireAnalytics.evaluatedPlans) {
			for (const [tkr, io] of Object.entries(ep.materialIO || {})) {
				const d = Number(io?.delta) || 0;
				if (d < -0.05) activeInputs.add(tkr.toUpperCase());
				if (d > 0.05) activeOutputs.add(tkr.toUpperCase());
			}
		}
		let prunedInputs: Record<string, "produce" | "cx_buy"> | null = null;
		for (const tkr of Object.keys(inputSourcingRules)) {
			if (!activeInputs.has(tkr.toUpperCase())) {
				if (!prunedInputs) prunedInputs = { ...inputSourcingRules };
				delete prunedInputs[tkr];
			}
		}
		let prunedAlloc: Record<
			string,
			{ mode: "auto" | "fixed"; cxPct: number; contractPct: number }
		> | null = null;
		for (const tkr of Object.keys(allocationRules)) {
			if (!activeOutputs.has(tkr.toUpperCase())) {
				if (!prunedAlloc) prunedAlloc = { ...allocationRules };
				delete prunedAlloc[tkr];
			}
		}
		if (prunedInputs || prunedAlloc) {
			if (prunedInputs) setInputSourcingRules(prunedInputs);
			if (prunedAlloc) setAllocationRules(prunedAlloc);
			persistChainSettings({
				...(prunedInputs ? { inputSourcingRules: prunedInputs } : {}),
				...(prunedAlloc ? { allocationRules: prunedAlloc } : {}),
			});
		}
	}, [
		planId,
		activeEmpireIdForInputs,
		empireAnalytics.evaluatedPlans,
		canEditEmpireChainSettings,
		inputSourcingRules,
		allocationRules,
		persistChainSettings,
	]);

	// Per-ticker coverage map for the currently opened plan
	const activePlanEmpireCoverage = useMemo(() => {
		if (!activePlan) return undefined;
		const out: Record<
			string,
			(typeof empireSupplyAnalysis.coverageByPlanTicker)[string]
		> = {};
		const prefix = `${activePlan.id}::`;
		for (const [k, v] of Object.entries(
			empireSupplyAnalysis.coverageByPlanTicker || {},
		)) {
			if (k.startsWith(prefix)) {
				out[k.slice(prefix.length)] = v;
			}
		}
		return out;
	}, [activePlan, empireSupplyAnalysis.coverageByPlanTicker]);

	const empireMarketAnalysis = useMemo(
		() =>
			computeEmpireMarketAnalysis(
				empireAnalytics.evaluatedPlans,
				empireGetPrice,
			),
		[empireAnalytics.evaluatedPlans, empireGetPrice],
	);

	// Sync Empire Faction / Permits overview controls from prevailing plans or HQ fallback
	useEffect(() => {
		const hq = plannerBootstrap?.hq;
		const factionCounts = new Map<string, number>();
		let sampleUsed: number | null = null;
		let sampleTotal: number | null = null;

		for (const ep of empireAnalytics.evaluatedPlans) {
			const f = ep.faction || "No faction";
			factionCounts.set(f, (factionCounts.get(f) || 0) + 1);
			if (sampleUsed === null && ep.permitsUsed) sampleUsed = ep.permitsUsed;
			if (sampleTotal === null && ep.permitsTotal)
				sampleTotal = ep.permitsTotal;
		}

		let topFaction = normalizeFactionName(hq?.faction);
		let topCount = 0;
		for (const [f, cnt] of factionCounts.entries()) {
			if (cnt > topCount) {
				topFaction = f;
				topCount = cnt;
			}
		}
		setEmpireFactionInput(
			FACTIONS.includes(topFaction) ? topFaction : "No faction",
		);
		setEmpireUsedPermitsInput(
			Math.max(1, sampleUsed ?? Number(hq?.used_permits) ?? 1),
		);
		setEmpireTotalPermitsInput(
			Math.max(1, sampleTotal ?? Number(hq?.total_permits) ?? 1),
		);
	}, [selectedEmpireId, empireAnalytics.evaluatedPlans, plannerBootstrap?.hq]);

	const extP90FactorByTicker = useMemo(() => {
		const buckets = new Map<string, number[]>();
		for (const p of planetsCatalog?.planets || []) {
			for (const res of p?.resources || []) {
				const tkr = String(res?.ticker || "").toUpperCase();
				const f = Number(res?.factor) || 0;
				if (!tkr || f <= 0) continue;
				const arr = buckets.get(tkr);
				if (arr) arr.push(f);
				else buckets.set(tkr, [f]);
			}
		}
		const map = new Map<string, number>();
		for (const [tkr, arr] of buckets.entries()) {
			arr.sort((a, b) => a - b);
			// P90 represents a realistic strong deposit (avoids 100% fantasy & freak outliers)
			const idx = Math.min(arr.length - 1, Math.floor(arr.length * 0.9));
			const p90 = Math.max(0.1, Math.min(0.95, arr[idx]));
			map.set(tkr, p90);
		}
		return map;
	}, [planetsCatalog]);

	// Memoized Sector Build Guide computation (returns null immediately when dialog is closed)
	const guideSecForTab = useMemo(() => {
		const sharedMatch = sharedSectorFocusKey
			? (plannerBootstrap?.shared_sectors || []).find(
					(ss) => `${ss.empire_id}:${ss.sector.id}` === sharedSectorFocusKey,
				)
			: null;
		if (sharedMatch) return sharedMatch.sector;
		if (
			sectorFocusId &&
			sectorFocusId !== "__live__" &&
			sectorFocusId !== "__unassigned__"
		) {
			return sectors.find((s) => s.id === sectorFocusId) || null;
		}
		return (
			sectors.find(
				(s) =>
					(sectorGuides[s.id]?.length || 0) > 0 || (s.guides?.length || 0) > 0,
			) ||
			sectors[0] ||
			null
		);
	}, [
		sharedSectorFocusKey,
		plannerBootstrap?.shared_sectors,
		sectorFocusId,
		sectors,
		sectorGuides,
	]);

	const hasSelectedSectorForGuide = Boolean(
		sharedSectorFocusKey ||
		(sectorFocusId &&
			sectorFocusId !== "__live__" &&
			sectorFocusId !== "__unassigned__"),
	);

	useEffect(() => {
		if (planTab === "chainGuide" && !hasSelectedSectorForGuide) {
			setPlanTab("production");
			return;
		}
		if (
			planTab === "chainGuide" &&
			guideSecForTab &&
			sectorGuideId !== guideSecForTab.id
		) {
			setSectorGuideId(guideSecForTab.id);
		}
	}, [planTab, hasSelectedSectorForGuide, guideSecForTab, sectorGuideId]);

	const guideContext = useMemo(() => {
		const guideSec = sectorGuideId
			? sectors.find((s) => s.id === sectorGuideId) ||
				(plannerBootstrap?.shared_sectors || []).find(
					(ss) => ss.sector.id === sectorGuideId,
				)?.sector ||
				null
			: null;
		const guideList = sectorGuideId
			? sectorGuides[sectorGuideId] ||
				(Array.isArray(guideSec?.guides) ? guideSec.guides : [])
			: [];
		if (!guideSec || guideList.length === 0) return null;

		const rawMerged = mergeSectorBuildGuides(guideList);
		// Backfill missing direct inputs using O(1) activeRecipesByOutput index
		const enrichedGroups = rawMerged.groups.map((g) => {
			if (isExtractionGroup(g)) return g;
			const gBldg = g.building.toUpperCase();
			return {
				...g,
				items: g.items.map((it) => {
					if (Array.isArray(it.inputs) && it.inputs.length > 0) return it;
					const tkr = it.ticker.toUpperCase();
					const matches = activeRecipesByOutput.get(tkr) || [];
					const best =
						matches.find(
							(ar: any) => String(ar?.madeIn || "").toUpperCase() === gBldg,
						) ||
						[...matches].sort(
							(a: any, b: any) =>
								(a.inputs?.length || 0) - (b.inputs?.length || 0),
						)[0];
					const backfilled = Array.isArray(best?.inputs)
						? best.inputs
								.map((inp: any) => String(inp?.ticker || "").toUpperCase())
								.filter(Boolean)
						: [];
					return backfilled.length > 0 ? { ...it, inputs: backfilled } : it;
				}),
			};
		});
		const guideExpertLevel = guideList.reduce(
			(mx, cg) =>
				Math.max(mx, typeof cg.expertLevel === "number" ? cg.expertLevel : 5),
			0,
		);
		const sectorRecipeOverrides =
			guideRecipeOverridesBySector[guideSec.id] || {};
		const linkedGuideLiveIds = new Set<string>();
		for (const a of ((guideSec as any).coopAssignments || []) as any[]) {
			if (a?.mode === "live" && a?.planId) linkedGuideLiveIds.add(a.planId);
		}
		for (const a of guideCoopBySector[guideSec.id] || []) {
			if (a.mode === "live" && a.planId) linkedGuideLiveIds.add(a.planId);
		}
		const seenSecPlanIds = new Set<string>();
		const secPlans = [...myPlans, ...othersPlans].filter((p) => {
			if (seenSecPlanIds.has(p.id)) return false;
			if (planSectors[p.id] !== guideSec.id && !linkedGuideLiveIds.has(p.id))
				return false;
			seenSecPlanIds.add(p.id);
			return true;
		});
		// Build weighted-average actual planet factor for resources already extracted in this sector's plans
		const plannedExtFactorAccum = new Map<
			string,
			{ wSum: number; amtSum: number }
		>();
		for (const p of secPlans) {
			const natId = String(p.planet_natural_id || "").toUpperCase();
			const planetMeta = natId ? planetById.get(natId) : undefined;
			if (!planetMeta?.resources?.length) continue;
			const pFactorMap = new Map<string, number>();
			for (const r of planetMeta.resources) {
				const rt = String(r?.ticker || "").toUpperCase();
				const rf = Number(r?.factor) || 0;
				if (rt && rf > 0) pFactorMap.set(rt, rf);
			}
			const mult = Math.max(
				1,
				Math.round(Number((p as any)?.plan_data?.planMultiplier) || 1),
			);
			for (const pl of extractPlanPlatforms((p as any)?.plan_data)) {
				const bt = String(pl?.buildingTicker || "").toUpperCase();
				if (bt !== "EXT" && bt !== "RIG" && bt !== "COL") continue;
				const amt = (Number(pl?.amount) || 1) * mult;
				const recList = Array.isArray(pl?.activeRecipes)
					? pl.activeRecipes
					: Array.isArray(pl?.recipes)
						? pl.recipes
						: [];
				for (const rc of recList) {
					const rid = typeof rc === "string" ? rc : rc?.recipeId || rc?.id;
					if (typeof rid !== "string") continue;
					let outTkr = "";
					if (rid.toLowerCase().startsWith("ext-"))
						outTkr = rid.slice(4).toUpperCase();
					else if (rid.startsWith("PLANET-EXT-"))
						outTkr = rid.split("-").slice(3).join("-").toUpperCase();
					else {
						const foundRec = activeRecipeById.get(rid);
						if (foundRec?.outputs?.[0]?.ticker)
							outTkr = String(foundRec.outputs[0].ticker).toUpperCase();
					}
					const pf = outTkr ? pFactorMap.get(outTkr) : undefined;
					if (outTkr && pf && pf > 0) {
						const cur = plannedExtFactorAccum.get(outTkr) || {
							wSum: 0,
							amtSum: 0,
						};
						cur.wSum += pf * amt;
						cur.amtSum += amt;
						plannedExtFactorAccum.set(outTkr, cur);
					}
				}
			}
		}
		const effMultForGuide =
			1.25 *
			(1 + (EXPERT_BONUS[Math.max(0, Math.min(5, guideExpertLevel))] || 0));
		const extBaseDailyMap: Record<string, number> = {
			EXT: 70,
			RIG: 70,
			COL: 60,
		};
		const extAssumedInfoByTicker: Record<
			string,
			{
				factor: number;
				dailyPerBldg: number;
				baseDaily: number;
				effPct: number;
				source: "planned" | "p90" | "default";
			}
		> = {};

		// Apply per-ticker recipe overrides (e.g. switch SIO from AML -> EXT Extraction!)
		// AND scale EXT/RIG/COL building counts by realistic planet factor (planned base factor, or P90 galaxy deposit)
		const overrideAppliedGroups: MergedGuideGroup[] = (() => {
			const outMap = new Map<string, MergedGuideGroup>();
			for (const g of enrichedGroups) {
				for (const it of g.items) {
					const tkr = it.ticker.toUpperCase();
					const overrideId = sectorRecipeOverrides[tkr];
					const ovRec = overrideId ? activeRecipeById.get(overrideId) : null;
					let targetBldg = g.building;
					let targetExp = g.expertise;
					let targetColor = g.color;
					let nextItem = { ...it };
					if (ovRec) {
						const newBldg = String(
							(ovRec as any).madeIn ||
								(ovRec as any).buildingTicker ||
								(ovRec as any).building ||
								g.building,
						).toUpperCase();
						targetBldg = newBldg;
						targetExp = inferExpertise(newBldg);
						targetColor = EXPERTISE_COLORS[targetExp] || "#64748b";
						const newInputs = Array.isArray((ovRec as any).inputs)
							? (ovRec as any).inputs
									.map((inp: any) => String(inp?.ticker || "").toUpperCase())
									.filter(Boolean)
							: [];
						const outEntry = ((ovRec as any).outputs || []).find(
							(o: any) => String(o?.ticker || "").toUpperCase() === tkr,
						);
						const isSynthExt =
							String(ovRec.id || "")
								.toLowerCase()
								.startsWith("ext-") && Boolean(extBaseDailyMap[newBldg]);
						if (!isSynthExt) {
							const dailyPerBldg =
								(86400 / Math.max(1, Number((ovRec as any).duration) || 3600)) *
								Math.max(0.0001, Number(outEntry?.amount) || 1) *
								effMultForGuide;
							const newBldgs =
								it.qtyPerDay > 0
									? Math.max(0.01, it.qtyPerDay / Math.max(0.01, dailyPerBldg))
									: it.bldgs;
							nextItem = {
								...it,
								recipeId: ovRec.id,
								inputs: newInputs,
								bldgs: newBldgs,
							};
						} else {
							nextItem = { ...it, recipeId: ovRec.id, inputs: newInputs };
						}
					}
					const normBldg = targetBldg.toUpperCase();
					if (extBaseDailyMap[normBldg] && nextItem.qtyPerDay > 0) {
						const plannedAcc = plannedExtFactorAccum.get(tkr);
						const p90 = extP90FactorByTicker.get(tkr);
						const factor =
							plannedAcc && plannedAcc.amtSum > 0
								? plannedAcc.wSum / plannedAcc.amtSum
								: (p90 ?? 0.35);
						const source: "planned" | "p90" | "default" =
							plannedAcc && plannedAcc.amtSum > 0
								? "planned"
								: p90 != null
									? "p90"
									: "default";
						const baseDaily = extBaseDailyMap[normBldg];
						const dailyPerBldg = Math.max(
							0.01,
							baseDaily * factor * effMultForGuide,
						);
						extAssumedInfoByTicker[tkr] = {
							factor,
							dailyPerBldg,
							baseDaily,
							effPct: Math.round(effMultForGuide * 1000) / 10,
							source,
						};
						nextItem = {
							...nextItem,
							bldgs: Math.max(0.01, nextItem.qtyPerDay / dailyPerBldg),
						};
					}
					let acc = outMap.get(targetBldg);
					if (!acc) {
						acc = {
							building: targetBldg,
							expertise: targetExp,
							color: targetColor,
							totalBldgs: 0,
							maxDepth: 0,
							items: [],
						};
						outMap.set(targetBldg, acc);
					}
					acc.items.push(nextItem);
					acc.totalBldgs += Number(nextItem.bldgs) || 0;
					acc.maxDepth = Math.max(
						acc.maxDepth || 0,
						Number(nextItem.depth) || 0,
					);
				}
			}
			return Array.from(outMap.values()).sort((a, b) => {
				const aExt = isExtractionGroup(a) ? 0 : 1;
				const bExt = isExtractionGroup(b) ? 0 : 1;
				if (aExt !== bExt) return aExt - bExt;
				return b.totalBldgs - a.totalBldgs;
			});
		})();
		const merged = { ...rawMerged, groups: overrideAppliedGroups };
		const sectorSourcing = guideSourcingBySector[guideSec.id] || {};
		const overriddenCxTickers = Object.entries(sectorSourcing)
			.filter(([, v]) => v.mode === "cx")
			.map(([t]) => t);
		const overriddenContractTickers = Object.entries(sectorSourcing)
			.filter(([, v]) => v.mode === "contract")
			.map(([t]) => t);
		const externalSourcedSet = new Set([
			...overriddenCxTickers,
			...overriddenContractTickers,
		]);
		const layers = buildReverseDepthLayers(merged.groups);
		const guideBuyCxTickers = Array.from(
			new Set([
				...merged.buyList
					.map((b) => String(b.ticker || "").toUpperCase())
					.filter(Boolean),
				...overriddenCxTickers,
			]),
		);
		const unusedTickers = computeUnusedGuideTickers(layers, [
			...guideBuyCxTickers,
			...overriddenContractTickers,
		]);
		const effectiveGuideGroups = merged.groups
			.map((g) => ({
				...g,
				items: g.items.filter((it) => {
					const t = it.ticker.toUpperCase();
					return !externalSourcedSet.has(t) && !unusedTickers.has(t);
				}),
			}))
			.filter((g) => g.items.length > 0);
		const sectorPlanned = summarizeSectorPlanned(secPlans, activeRecipes);
		const empirePlanned = summarizeSectorPlanned(myPlans, activeRecipes);
		const builtCounts = sectorPlanned.byBuilding;
		const effectivePlannedOutputTickers = Array.from(
			new Set([...empirePlanned.outputTickers, ...overriddenContractTickers]),
		);
		const bldgAreaMap = new Map<string, number>();
		for (const b of activeBuildings) {
			const bt = String((b as any)?.ticker || "").toUpperCase();
			if (bt) bldgAreaMap.set(bt, Number((b as any)?.area) || 20);
		}
		const occupiedSet = new Set<string>();
		for (const s of userSites || []) {
			const nat = String(
				(s as any)?.planet_natural_id || (s as any)?.PlanetIdentifier || "",
			).toUpperCase();
			if (nat) occupiedSet.add(nat);
		}
		for (const p of myPlans) {
			const nat = String(p.planet_natural_id || "").toUpperCase();
			if (nat) occupiedSet.add(nat);
		}
		const doneGroups = merged.groups.filter(
			(g) => (builtCounts[g.building] || 0) >= Math.ceil(g.totalBldgs),
		).length;
		const consumedTickers = getConsumedTickerSet(merged.groups);
		const hasDepthData = layers.some((l) => l.depth > 0);

		const permitsForArea = (totalArea: number): number =>
			totalArea <= 500 ? 1 : totalArea <= 750 ? 2 : totalArea <= 1000 ? 3 : 4;
		const planSynergyIndex = myPlans.map((p) => {
			const pd = (p as any)?.plan_data || {};
			const platforms = extractPlanPlatforms(pd);
			let usedArea = 25;
			const producedTickers = new Set<string>();
			for (const pl of platforms) {
				const bt = String(pl?.buildingTicker || "").toUpperCase();
				const amt = Number(pl?.amount) || 1;
				usedArea += (bldgAreaMap.get(bt) || 20) * amt;
				const recList = Array.isArray(pl?.activeRecipes)
					? pl.activeRecipes
					: Array.isArray(pl?.recipes)
						? pl.recipes
						: [];
				for (const rc of recList) {
					const rid = typeof rc === "string" ? rc : rc?.recipeId || rc?.id;
					const foundRec = rid ? activeRecipeById.get(rid) : null;
					for (const out of foundRec?.outputs || []) {
						if (out?.ticker)
							producedTickers.add(String(out.ticker).toUpperCase());
					}
				}
			}
			return {
				plan: p,
				inSector: planSectors[p.id] === guideSec.id,
				usedArea,
				spareArea: Math.max(0, 1000 - usedArea),
				producedTickers,
			};
		});
		const findFitPlans = (inputs: string[], neededArea: number) =>
			planSynergyIndex
				.map((ps) => {
					const totalArea = ps.usedArea + neededArea;
					const permitsNeeded = permitsForArea(totalArea);
					const cap =
						permitsNeeded === 1 ? 500 : permitsNeeded === 2 ? 750 : 1000;
					return {
						...ps,
						permitsNeeded,
						freeInTier: Math.max(0, cap - ps.usedArea),
					};
				})
				.filter(
					(ps) =>
						ps.permitsNeeded <= 3 &&
						ps.spareArea >= neededArea &&
						inputs.some((t) => ps.producedTickers.has(t.toUpperCase())),
				)
				.sort(
					(a, b) =>
						a.permitsNeeded - b.permitsNeeded ||
						Number(b.inSector) - Number(a.inSector) ||
						b.freeInTier - a.freeInTier,
				)
				.slice(0, 2);

		const plansByTicker: Record<string, GuidePlanRef[]> = {};
		const myPlanIdSet = new Set(myPlans.map((p) => p.id));
		const allEmpirePlansForIndex = [
			...planSynergyIndex,
			...othersPlans
				.filter((p) => !myPlanIdSet.has(p.id))
				.map((p) => ({
					plan: p,
					inSector: planSectors[p.id] === guideSec.id,
					usedArea: 0,
					spareArea: 0,
					producedTickers: new Set<string>(),
				})),
		];
		for (const ps of allEmpirePlansForIndex) {
			const mult = Math.max(
				1,
				Math.round(Number((ps.plan as any)?.plan_data?.planMultiplier) || 1),
			);
			const plats = extractPlanPlatforms((ps.plan as any)?.plan_data);
			const isShared = !myPlanIdSet.has(ps.plan.id);
			const isLiveSync = Boolean((ps.plan as any)?.plan_data?.isLiveSync);
			const isManualCoop = Boolean((ps.plan as any)?.plan_data?.isManualCoop);
			const ops = (ps.plan as any)?.plan_data?.assignedOperators;
			const opName =
				Array.isArray(ops) && ops.length > 0 ? String(ops[0]?.name || "") : "";
			const ownerName =
				opName || ps.plan.owner_name || (isShared ? "Member" : "Me");
			for (const pl of plats) {
				const bt = String(pl?.buildingTicker || "")
					.trim()
					.toUpperCase();
				const amt = (Number(pl?.amount) || 1) * mult;
				const recList = Array.isArray(pl?.activeRecipes)
					? pl.activeRecipes
					: Array.isArray(pl?.recipes)
						? pl.recipes
						: [];
				for (const rc of recList) {
					const rid = typeof rc === "string" ? rc : rc?.recipeId || rc?.id;
					const foundRec = rid ? activeRecipeById.get(rid) : null;
					const rawOutTickers: string[] = [];
					if (Array.isArray(foundRec?.outputs)) {
						for (const o of foundRec.outputs) {
							if (o?.ticker) rawOutTickers.push(String(o.ticker).toUpperCase());
						}
					} else if (
						typeof rid === "string" &&
						rid.toLowerCase().startsWith("ext-")
					) {
						rawOutTickers.push(rid.slice(4).toUpperCase());
					} else if (typeof rid === "string" && rid.startsWith("PLANET-EXT-")) {
						rawOutTickers.push(rid.split("-").slice(3).join("-").toUpperCase());
					}
					for (const outTkr of rawOutTickers) {
						if (!plansByTicker[outTkr]) plansByTicker[outTkr] = [];
						plansByTicker[outTkr].push({
							id: ps.plan.id,
							name: ps.plan.name,
							planetNaturalId: ps.plan.planet_natural_id,
							amount: amt,
							building: bt,
							inSector: ps.inSector,
							ownerName,
							isLiveSync,
							isShared,
							isManualCoop,
						});
					}
				}
			}
		}

		const availableLivePlans: AvailableLivePlanRef[] = [
			...myPlans,
			...othersPlans,
		].map((p) => {
			const mult = Math.max(
				1,
				Math.round(Number((p as any)?.plan_data?.planMultiplier) || 1),
			);
			const buildingCounts: Record<string, number> = {};
			const outputSet = new Set<string>();
			for (const pl of extractPlanPlatforms((p as any)?.plan_data)) {
				const bt = String(pl?.buildingTicker || "")
					.trim()
					.toUpperCase();
				const amt = (Number(pl?.amount) || 1) * mult;
				if (bt) buildingCounts[bt] = (buildingCounts[bt] || 0) + amt;
				const recList = Array.isArray(pl?.activeRecipes)
					? pl.activeRecipes
					: Array.isArray(pl?.recipes)
						? pl.recipes
						: [];
				for (const rc of recList) {
					const rid = typeof rc === "string" ? rc : rc?.recipeId || rc?.id;
					const foundRec = rid ? activeRecipeById.get(rid) : null;
					if (Array.isArray(foundRec?.outputs)) {
						for (const o of foundRec.outputs) {
							if (o?.ticker) outputSet.add(String(o.ticker).toUpperCase());
						}
					} else if (
						typeof rid === "string" &&
						rid.toLowerCase().startsWith("ext-")
					) {
						outputSet.add(rid.slice(4).toUpperCase());
					} else if (typeof rid === "string" && rid.startsWith("PLANET-EXT-")) {
						outputSet.add(rid.split("-").slice(3).join("-").toUpperCase());
					}
				}
			}
			return {
				id: p.id,
				name: p.name,
				ownerName: p.owner_name || "Me",
				planetNaturalId: p.planet_natural_id,
				isLiveSync: Boolean((p as any)?.plan_data?.isLiveSync),
				inSector: planSectors[p.id] === guideSec.id,
				buildingCounts,
				outputTickers: Array.from(outputSet),
			};
		});

		const sectorPlanFitSummary: SectorPlanFitRef[] = planSynergyIndex
			.filter((ps) => ps.inSector)
			.map((ps) => {
				const pLvl = permitsForArea(ps.usedArea);
				const cappedLvl = Math.min(3, pLvl);
				const tierCap = cappedLvl === 1 ? 500 : cappedLvl === 2 ? 750 : 1000;
				const utilPct = Math.round((ps.usedArea / tierCap) * 100);
				const state: SectorPlanFitRef["state"] =
					ps.usedArea > 1000
						? "overfit"
						: utilPct < 70
							? "underfit"
							: "optimal";
				return {
					id: ps.plan.id,
					name: ps.plan.name,
					planetNaturalId: ps.plan.planet_natural_id,
					usedArea: Math.round(ps.usedArea),
					tierCap,
					utilPct,
					permitLevel: cappedLvl,
					state,
				};
			})
			.sort((a, b) =>
				a.state === "overfit"
					? -1
					: b.state === "overfit"
						? 1
						: a.utilPct - b.utilPct,
			);

		const actualDailyByTicker: Record<string, number> = {};
		const maxLiveDailyByTicker: Record<string, number> = {};
		const secPlanIdSet = new Set(secPlans.map((p) => p.id));
		for (const ep of empireAnalytics.evaluatedPlans) {
			if (!secPlanIdSet.has(ep.plan.id)) continue;
			const pd = (ep.plan.plan_data || {}) as any;
			const isLive = Boolean(pd.isLiveSync);
			let potScale = 1;
			if (
				isLive &&
				pd.workforceSatisfaction &&
				typeof pd.workforceSatisfaction === "object"
			) {
				const vals = Object.values(pd.workforceSatisfaction).map(
					(v) => Number(v) || 0,
				);
				const activeVals = vals.filter((v) => v > 0);
				const wfRatio =
					activeVals.length > 0
						? Math.min(...activeVals)
						: vals.length > 0
							? 0
							: 1;
				if (wfRatio < 0.99) {
					potScale = 1 / (0.79 + 0.21 * Math.max(0, Math.min(1, wfRatio)));
				}
			}
			for (const [tkr, io] of Object.entries(ep.materialIO || {})) {
				const prod = Number((io as any)?.prod) || 0;
				if (prod > 0) {
					const k = tkr.toUpperCase();
					actualDailyByTicker[k] = (actualDailyByTicker[k] || 0) + prod;
					maxLiveDailyByTicker[k] =
						(maxLiveDailyByTicker[k] || 0) + prod * potScale;
				}
			}
		}

		return {
			guideSec,
			guideList,
			guideExpertLevel,
			sectorRecipeOverrides,
			sectorSourcing,
			merged,
			effectiveGuideGroups,
			sectorPlanned,
			actualDailyByTicker,
			maxLiveDailyByTicker,
			builtCounts,
			guideBuyCxTickers,
			effectivePlannedOutputTickers,
			bldgAreaMap,
			occupiedSet,
			doneGroups,
			layers,
			consumedTickers,
			hasDepthData,
			findFitPlans,
			plansByTicker,
			extAssumedInfoByTicker,
			availableLivePlans,
			sectorPlanFitSummary,
		};
	}, [
		sectorGuideId,
		sectors,
		sectorGuides,
		activeRecipes,
		activeRecipeById,
		activeRecipesByOutput,
		activeBuildings,
		guideRecipeOverridesBySector,
		guideSourcingBySector,
		myPlans,
		othersPlans,
		planSectors,
		userSites,
		extP90FactorByTicker,
		planetById,
	]);

	// Include MANUAL co-op player assignments inside Empire Chain Graph (skip any already backed by a real plan!)
	const empireGraphWithCoop = useMemo(() => {
		const existingPlanIds = new Set(
			empireAnalytics.evaluatedPlans.map((ep) => ep.plan.id),
		);
		const extraPlans: EmpireEvaluatedPlan[] = [];
		const extraPlanSectors: Record<string, string> = { ...planSectors };
		for (const [secId, list] of Object.entries(guideCoopBySector)) {
			if (!sectors.some((s) => s.id === secId)) continue;
			if (sectorFocusId && sectorFocusId !== secId) continue;
			for (const a of list || []) {
				if (a.mode !== "manual") continue;
				if (a.planId && existingPlanIds.has(a.planId)) continue;
				const synId = `manual_coop_${a.id}`;
				const tkr = a.ticker.toUpperCase();
				const qty = Number(a.qtyPerDay) || 0;
				extraPlanSectors[synId] = secId;
				extraPlans.push({
					plan: {
						id: synId,
						empire_id: selectedEmpireId || "",
						owner_name: a.playerName,
						name: `${a.playerName} · ${tkr}${a.mod ? " (mod)" : ""}`,
						description: a.note || "Manual co-op assignment",
						planet_id: synId,
						planet_natural_id: a.playerCode,
						planet_name: a.playerName,
						is_public: false,
						version: 1,
						plan_data: {
							isManualCoop: true,
							planMultiplier: 1,
						} as any,
						role: "viewer",
						members: [],
						created_at: "",
						updated_at: "",
					},
					dailyProfit: 0,
					dailyRevenue: 0,
					dailyInputCost: 0,
					dailyRepairCost: 0,
					capEx: 0,
					buildingCount: a.amount,
					buildingsSummary: `${a.amount}× ${a.building}`,
					workforceDemand: 0,
					usedArea: 0,
					permitsUsed: 1,
					permitsTotal: 1,
					faction: "",
					cogc: null,
					materialIO:
						qty > 0 ? { [tkr]: { prod: qty, cons: 0, delta: qty } } : {},
				});
			}
		}
		return {
			evaluatedPlans: [...empireAnalytics.evaluatedPlans, ...extraPlans],
			planSectors: extraPlanSectors,
		};
	}, [
		empireAnalytics.evaluatedPlans,
		guideCoopBySector,
		planSectors,
		sectors,
		selectedEmpireId,
		sectorFocusId,
	]);

	// Lazily compute the BFD base allocator ONLY when the "Base Plan (Auto)" tab is active
	const sectorBasePlan = useMemo(() => {
		if (!guideContext || guideViewMode !== "bases") return null;
		return planSectorBases({
			groups: guideContext.effectiveGuideGroups,
			buyCxTickers: guideContext.guideBuyCxTickers,
			plannedByBuildingTicker: guideContext.sectorPlanned.byBuildingTicker,
			plannedOutputTickers: guideContext.effectivePlannedOutputTickers,
			buildings: activeBuildings,
			recipes: activeRecipes,
			expertLevel: guideContext.guideExpertLevel,
			minPermitUtilPct: guideMinPermitUtilPct,
			lowUtilAction: guideLowUtilAction,
			smartMinPermit: guideSmartMinPermit,
			permitStrategy: guidePermitStrategy,
			cxLiquidityByTicker,
			planets: planetsCatalog?.planets || [],
			distancesBySystem,
			maxJumps: guideMaxJumps,
		});
	}, [
		guideContext,
		guideViewMode,
		activeBuildings,
		activeRecipes,
		guideMinPermitUtilPct,
		guideLowUtilAction,
		guideSmartMinPermit,
		guidePermitStrategy,
		cxLiquidityByTicker,
		planetsCatalog,
		distancesBySystem,
		guideMaxJumps,
	]);

	// --- VIEW 1: SPECIFIC PLAN BUILDER ---
	if (planId) {
		if (planLoading) {
			return (
				<Box
					sx={{
						display: "flex",
						alignItems: "center",
						justifyContent: "center",
						height: "70vh",
						gap: 2,
					}}
				>
					<CircularProgress />
					<Typography color="text.secondary">Loading Base Plan...</Typography>
				</Box>
			);
		}

		if (planError || !activePlan) {
			return (
				<Box sx={{ p: 4, maxWidth: 640, mx: "auto" }}>
					<Alert severity="error" sx={{ mb: 2 }}>
						{planError || "Base plan could not be loaded."}
					</Alert>
					<Button
						variant="contained"
						onClick={() =>
							navigate(isPublicRoute ? "/" : "/dashboard/base-planner")
						}
					>
						{isPublicRoute ? "Go Home" : "Back to Base Planner"}
					</Button>
				</Box>
			);
		}

		const planetMeta =
			planetById.get(activePlan.planet_id) ||
			(activePlan.planet_natural_id
				? planetById.get(activePlan.planet_natural_id)
				: undefined);
		const planetEnvTags = planetMeta
			? getPlanetEnvironmentTags(planetMeta)
			: [];
		const liveBaselineData = buildLiveSiteBaseline(
			activePlan.planet_id,
			activePlan.planet_natural_id,
			userSites,
			productionData,
		);
		const planetDisplayName =
			activePlan.planet_name &&
			activePlan.planet_name !== activePlan.planet_natural_id
				? `${activePlan.planet_natural_id} (${activePlan.planet_name})`
				: activePlan.planet_natural_id || activePlan.planet_id;
		const isLiveSyncPlan = Boolean((activePlan.plan_data as any)?.isLiveSync);
		const allKnownPlans = [
			...(plannerBootstrap?.my_plans || []),
			...(plannerBootstrap?.others_plans || []),
		];
		const comparablePlansForPlanet = allKnownPlans.filter(
			(p) =>
				p.id !== activePlan.id &&
				(p.planet_id === activePlan.planet_id ||
					(activePlan.planet_natural_id &&
						p.planet_natural_id === activePlan.planet_natural_id)),
		);
		const copyPlansForPlanet = comparablePlansForPlanet;
		const getPlanSectorLabel = (pid: string): string => {
			const ownSid = planSectors[pid];
			if (ownSid) {
				const ownSec = sectors.find((s) => s.id === ownSid);
				if (ownSec) return ownSec.name;
			}
			for (const sec of sectors) {
				const inCoop = ((sec as any)?.coopAssignments || []).some(
					(a: any) => String(a?.planId || "") === pid,
				);
				if (inCoop) return sec.name;
			}
			for (const emp of plannerBootstrap?.empires || []) {
				const cs = (emp.chain_settings || {}) as any;
				const psid = cs?.planSectors?.[pid];
				if (psid) {
					const found = (cs.sectors || []).find((s: any) => s.id === psid);
					if (found) return found.name;
				}
				for (const sec of cs.sectors || []) {
					if (
						(sec?.coopAssignments || []).some(
							(a: any) => String(a?.planId || "") === pid,
						)
					) {
						return sec.name;
					}
				}
			}
			for (const ss of plannerBootstrap?.shared_sectors || []) {
				const inIds = (ss.planIds || []).includes(pid);
				const inCoop = ((ss.sector as any)?.coopAssignments || []).some(
					(a: any) => String(a?.planId || "") === pid,
				);
				if (inIds || inCoop) return ss.sector.name;
			}
			return "";
		};
		const formatDiffOptionLabel = (cp: BasePlanRecord): string => {
			const prefix = (cp.plan_data as any)?.isLiveSync ? "[Live] " : "";
			const owner = cp.owner_name || "Me";
			const secLabel = getPlanSectorLabel(cp.id);
			return `${prefix}${cp.name} — ${owner}${secLabel ? ` · ${secLabel}` : ""}`;
		};
		const diffCopyPlan =
			copyPlansForPlanet.find((p) => p.id === diffCopyPlanId) || null;
		const rawDiffPlanData = (
			diffHistoryVersion
				? diffHistoryVersion.plan_data
				: diffCopyPlanFull?.id === diffCopyPlanId
					? diffCopyPlanFull.plan_data
					: diffCopyPlan?.plan_data
		) as any;
		const diffComparisonData = rawDiffPlanData
			? {
					...(rawDiffPlanData.baseData || rawDiffPlanData),
					activeCogc: rawDiffPlanData.activeCogc ?? null,
					experts: rawDiffPlanData.experts ?? {},
					activeNeeds: rawDiffPlanData.activeNeeds ?? {},
					planDefaultPricing: rawDiffPlanData.planDefaultPricing,
				}
			: null;

		const handleCopyToOwnPlans = async () => {
			try {
				const ownEmpire = (plannerBootstrap?.empires || []).find(
					(e) => e.role === "owner" || e.role === "editor",
				);
				if (!ownEmpire) {
					setToast({
						severity: "error",
						message: "Create your own empire first to copy this plan.",
					});
					return;
				}
				const basePayload = activePlan.plan_data || ({} as any);
				const created = await createPlanApi({
					empire_id: ownEmpire.id,
					name: `${activePlan.name} (Copy)`,
					planet_id: activePlan.planet_id,
					planet_natural_id:
						activePlan.planet_natural_id || activePlan.planet_id,
					planet_name:
						activePlan.planet_name ||
						activePlan.planet_natural_id ||
						activePlan.planet_id,
					description: activePlan.description || null,
					plan_data: {
						...basePayload,
						isLiveSync: false,
						sourcePlanId: activePlan.id,
						assignedOperators: [],
					},
				});
				await refreshPlannerBootstrap();
				setToast({
					severity: "success",
					message: `Copied "${activePlan.name}" to your plans.`,
				});
				navigate(`/dashboard/base-planner/${created.id}?share=false`);
			} catch (err: any) {
				setToast({
					severity: "error",
					message: err?.message || "Failed to copy plan",
				});
			}
		};

		const handleCreateEditableCopy = async () => {
			try {
				const baseName = activePlan.name.replace(/\s*\(Live\)$/i, "");
				const basePayload = activePlan.plan_data || ({} as any);
				const created = await createPlanApi({
					empire_id: activePlan.empire_id,
					name: `${baseName} (Copy)`,
					planet_id: activePlan.planet_id,
					planet_natural_id:
						activePlan.planet_natural_id || activePlan.planet_id,
					planet_name:
						activePlan.planet_name ||
						activePlan.planet_natural_id ||
						activePlan.planet_id,
					plan_data: {
						...basePayload,
						baseData: liveBaselineData || basePayload.baseData || basePayload,
						isLiveSync: false,
						sourcePlanId: activePlan.id,
					},
				});
				await refreshPlannerBootstrap();
				navigate(`/dashboard/base-planner/${created.id}?share=false`);
				setToast({
					severity: "success",
					message: `Created editable copy "${created.name}"`,
				});
			} catch (err: any) {
				setToast({
					severity: "error",
					message: err?.message || "Failed to create copy",
				});
			}
		};

		return (
			<Box
				sx={{
					display: "flex",
					flexDirection: "column",
					height: { xs: "auto", sm: "100vh" },
					minHeight: "100vh",
					overflowY: { xs: "auto", sm: "hidden" },
				}}
			>
				{isPublicRoute && (
					<Alert
						severity="info"
						sx={{ borderRadius: 0, py: 0.5 }}
						action={
							<Button
								size="small"
								color="inherit"
								onClick={() => navigate("/dashboard/base-planner")}
							>
								Open Dashboard
							</Button>
						}
					>
						Public Read-Only Base Plan Preview — Sign in with editor permissions
						to collaborate.
					</Alert>
				)}

				{!isPublicRoute && isShareParamTrue && activePlan.role !== "viewer" && (
					<Alert
						severity="info"
						sx={{ borderRadius: 0, py: 0.5 }}
						action={
							<Button
								size="small"
								color="inherit"
								onClick={() =>
									navigate(
										`/dashboard/base-planner/${activePlan.id}?share=false`,
									)
								}
							>
								Switch to Edit Mode
							</Button>
						}
					>
						Viewing in share preview mode (`share=true`). Switch to edit mode to
						make changes.
					</Alert>
				)}

				{pendingLocalDraft && canEditActivePlan && (
					<Box
						sx={{
							display: "flex",
							alignItems: "center",
							justifyContent: "space-between",
							gap: 1,
							px: 1.5,
							py: 0.35,
							bgcolor: "rgba(0, 229, 255, 0.08)",
							borderBottom: "1px solid rgba(0, 229, 255, 0.25)",
							flexShrink: 0,
						}}
					>
						<Typography
							variant="caption"
							sx={{ fontSize: "0.80rem", color: "info.light" }}
							noWrap
						>
							Unsaved local draft (
							{new Date(pendingLocalDraft.updatedAt).toLocaleTimeString([], {
								hour: "2-digit",
								minute: "2-digit",
							})}
							)
						</Typography>
						<Stack direction="row" spacing={0.75} flexShrink={0}>
							<Button
								size="small"
								color="inherit"
								sx={{ height: 21, minWidth: 0, px: 0.85, fontSize: "0.75rem" }}
								onClick={() => {
									try {
										localStorage.removeItem(
											`punoted_planner_draft_${activePlan.id}`,
										);
									} catch {}
									setPendingLocalDraft(null);
								}}
							>
								Discard
							</Button>
							<Button
								size="small"
								color="primary"
								variant="contained"
								sx={{ height: 21, minWidth: 0, px: 1, fontSize: "0.75rem" }}
								onClick={() => {
									patchNonceRef.current += 1;
									setRemotePatch({
										payload: pendingLocalDraft.payload,
										nonce: patchNonceRef.current,
									});
									setIsDirty(true);
									setPendingLocalDraft(null);
								}}
							>
								Restore
							</Button>
						</Stack>
					</Box>
				)}

				{conflictAlert && (
					<Alert
						severity="warning"
						sx={{ borderRadius: 0 }}
						action={
							<Stack direction="row" spacing={1}>
								<Button size="small" color="inherit" onClick={loadPlan}>
									Reload Latest
								</Button>
								<Button
									size="small"
									color="error"
									variant="contained"
									onClick={() =>
										handleSavePlanData(
											conflictAlert.pendingPayload,
											conflictAlert.mode,
											conflictAlert.label,
											true,
										)
									}
								>
									Overwrite Server
								</Button>
							</Stack>
						}
					>
						Another collaborator saved a newer version of this plan while you
						were editing.
					</Alert>
				)}

				{isLiveSyncPlan && !isPublicRoute && (
					<Box
						sx={{
							px: 1.5,
							py: 0.4,
							bgcolor: "rgba(123, 104, 238, 0.12)",
							borderBottom: "1px solid rgba(123, 104, 238, 0.25)",
							display: "flex",
							alignItems: "center",
							justifyContent: "space-between",
							flexWrap: "wrap",
							gap: 1,
						}}
					>
						<Stack direction="row" spacing={1} alignItems="center">
							<Chip
								size="small"
								color="info"
								label="LIVE SYNC (READ-ONLY)"
								sx={{ height: 20, fontSize: "0.75rem", fontWeight: 800 }}
							/>
							<Button
								size="small"
								variant="contained"
								onClick={handleCreateEditableCopy}
								sx={{ py: 0.15, px: 1, fontSize: "0.80rem", fontWeight: 700 }}
							>
								Create Editable Copy
							</Button>
						</Stack>
						<Stack direction="row" spacing={0.75} alignItems="center">
							<Typography
								variant="caption"
								color="text.secondary"
								sx={{ fontSize: "0.80rem", fontWeight: 700 }}
							>
								WF Needs:
							</Typography>
							<ToggleButtonGroup
								size="small"
								exclusive
								value={liveNeedsMode}
								onChange={(_, v) => {
									if (v) handleChangeLiveNeedsMode(v);
								}}
								sx={{
									height: 24,
									"& .MuiToggleButton-root": {
										py: 0,
										px: 0.9,
										fontSize: "0.75rem",
										fontWeight: 700,
									},
								}}
							>
								<ToggleButton value="auto">Auto</ToggleButton>
								<ToggleButton value="manual">Manual</ToggleButton>
							</ToggleButtonGroup>
							<Typography
								variant="caption"
								color="text.secondary"
								sx={{ fontSize: "0.80rem", fontWeight: 700, ml: 0.5 }}
							>
								Diff with Copy:
							</Typography>
							<Select
								size="small"
								displayEmpty
								value={diffHistoryVersion ? "" : diffCopyPlanId}
								onChange={(e) => {
									setDiffHistoryVersion(null);
									setDiffCopyPlanId(String(e.target.value));
								}}
								sx={{
									height: 24,
									fontSize: "0.80rem",
									minWidth: 160,
									"& .MuiSelect-select": { py: 0.2, px: 1 },
								}}
							>
								<MenuItem value="" sx={{ fontSize: "0.80rem" }}>
									None (Live Only)
								</MenuItem>
								{copyPlansForPlanet.map((cp) => (
									<MenuItem
										key={cp.id}
										value={cp.id}
										sx={{ fontSize: "0.80rem" }}
									>
										{formatDiffOptionLabel(cp)}
									</MenuItem>
								))}
							</Select>
						</Stack>
					</Box>
				)}

				{!isLiveSyncPlan &&
					!isPublicRoute &&
					(diffHistoryVersion ||
						copyPlansForPlanet.length > 0 ||
						!canEditActivePlan) && (
						<Box
							sx={{
								px: 1.5,
								py: 0.35,
								bgcolor: diffHistoryVersion
									? "rgba(56, 189, 248, 0.12)"
									: "rgba(148, 163, 184, 0.08)",
								borderBottom: "1px solid rgba(148, 163, 184, 0.2)",
								display: "flex",
								alignItems: "center",
								justifyContent: "space-between",
								flexWrap: "wrap",
								gap: 1,
							}}
						>
							<Stack direction="row" spacing={0.75} alignItems="center">
								{!canEditActivePlan && (
									<>
										<Chip
											size="small"
											color="warning"
											variant="outlined"
											label="VIEW ONLY"
											sx={{ height: 20, fontSize: "0.75rem", fontWeight: 800 }}
										/>
										<Button
											size="small"
											variant="contained"
											onClick={handleCopyToOwnPlans}
											sx={{
												py: 0.1,
												px: 0.9,
												fontSize: "0.80rem",
												fontWeight: 700,
												textTransform: "none",
											}}
										>
											Copy to My Plans
										</Button>
									</>
								)}
								{diffHistoryVersion && (
									<>
										<Chip
											size="small"
											color="info"
											label={`Comparing vs v${diffHistoryVersion.version}${diffHistoryVersion.label ? ` · ${diffHistoryVersion.label}` : ""}`}
											sx={{ height: 20, fontSize: "0.75rem", fontWeight: 700 }}
										/>
										<Button
											size="small"
											onClick={() => setDiffHistoryVersion(null)}
											sx={{
												py: 0,
												px: 0.75,
												fontSize: "0.75rem",
												textTransform: "none",
											}}
										>
											Clear Diff
										</Button>
									</>
								)}
							</Stack>
							{copyPlansForPlanet.length > 0 && (
								<Stack direction="row" spacing={0.75} alignItems="center">
									<Typography
										variant="caption"
										color="text.secondary"
										sx={{ fontSize: "0.80rem", fontWeight: 700 }}
									>
										Diff with Live / Plan:
									</Typography>
									<Select
										size="small"
										displayEmpty
										value={diffHistoryVersion ? "" : diffCopyPlanId}
										onChange={(e) => {
											setDiffHistoryVersion(null);
											setDiffCopyPlanId(String(e.target.value));
										}}
										sx={{
											height: 24,
											fontSize: "0.80rem",
											minWidth: 165,
											"& .MuiSelect-select": { py: 0.2, px: 1 },
										}}
									>
										<MenuItem value="" sx={{ fontSize: "0.80rem" }}>
											None
										</MenuItem>
										{copyPlansForPlanet.map((cp) => (
											<MenuItem
												key={cp.id}
												value={cp.id}
												sx={{ fontSize: "0.80rem" }}
											>
												{formatDiffOptionLabel(cp)}
											</MenuItem>
										))}
									</Select>
								</Stack>
							)}
						</Box>
					)}

				<Box sx={{ flex: 1, minHeight: 0 }}>
					{assignedUser && (
						<BaseManager
							user={assignedUser}
							onUpdateUser={() => {}}
							currentUserId={currentUserId}
							isGroupOwner={activePlan.role === "owner"}
							inputSourcingRules={inputSourcingRules}
							onSetInputSourcing={handleSetInputSourcing}
							empireInputCoverage={activePlanEmpireCoverage}
							planetName={planetDisplayName}
							staticData={staticData}
							standalone={true}
							planName={activePlan.name}
							planDescription={activePlan.description || undefined}
							cx={normalizeCxCode(activePlan.empire_primary_station)}
							readOnly={!canEditActivePlan || isLiveSyncPlan}
							diffComparisonData={diffComparisonData}
							effectiveRole={activePlan.role}
							planetEnvTags={planetEnvTags}
							planetResources={planetMeta?.resources}
							planetTelemetry={planetMeta || null}
							planVersion={activePlan.version}
							planKey={`${activePlan.id}:${localResetNonce}:${liveNeedsMode}`}
							liveBaselineData={liveBaselineData}
							lastSavedAt={activePlan.updated_at}
							isDirty={isDirty}
							isSaving={isSaving}
							onSavePlanData={
								canEditActivePlan ? handleSavePlanData : undefined
							}
							onOpenHistory={
								!isPublicRoute ? () => setHistoryOpen(true) : undefined
							}
							onOpenShare={
								!isPublicRoute && activePlan.role === "owner"
									? () =>
											setShareModal({
												open: true,
												mode: "plan",
												target: activePlan,
											})
									: undefined
							}
							onOpenImportExport={
								!isPublicRoute ? () => setImportExportOpen(true) : undefined
							}
							onStateChange={handleLocalStateChange}
							remotePatch={remotePatch}
							collabUsers={onlineUsers}
							collabCursors={cursors}
							onCursorMove={!isPublicRoute ? sendCursor : undefined}
							onClose={() =>
								navigate(isPublicRoute ? "/" : "/dashboard/base-planner")
							}
						/>
					)}
				</Box>

				{!isPublicRoute && (
					<>
						<VersionHistoryDialog
							open={historyOpen}
							onClose={() => setHistoryOpen(false)}
							planId={activePlan.id}
							currentVersion={activePlan.version}
							canEdit={canEditActivePlan}
							onCompare={(ver) => {
								setDiffCopyPlanId("");
								setDiffHistoryVersion(ver);
								setToast({
									severity: "info",
									message: `Comparing current plan against v${ver.version}${ver.label ? ` (${ver.label})` : ""}.`,
								});
							}}
							onRestored={(restored) => {
								setActivePlan(restored);
								patchNonceRef.current += 1;
								setRemotePatch({
									payload: restored.plan_data || {},
									nonce: patchNonceRef.current,
								});
								setIsDirty(false);
								setPendingLocalDraft(null);
								try {
									localStorage.removeItem(
										`punoted_planner_draft_${activePlan.id}`,
									);
								} catch {}
								refreshPlannerBootstrap();
								setToast({
									severity: "success",
									message: `Restored plan to v${restored.version}`,
								});
							}}
						/>
						<ShareAccessDialog
							open={shareModal.open}
							onClose={() =>
								setShareModal((prev) => ({ ...prev, open: false }))
							}
							mode={shareModal.mode}
							target={shareModal.target}
							onUpdated={async () => {
								await refreshPlannerBootstrap();
								if (
									activePlan &&
									shareModal.mode === "plan" &&
									shareModal.target?.id === activePlan.id
								) {
									try {
										const fresh = await fetchPlanApi(activePlan.id);
										setActivePlan(fresh);
										setShareModal((prev) =>
											prev.mode === "plan" && prev.target?.id === fresh.id
												? { ...prev, target: fresh }
												: prev,
										);
									} catch {
										loadPlan();
									}
								} else {
									loadPlan();
								}
							}}
						/>
						<ImportExportDialog
							open={importExportOpen}
							onClose={() => setImportExportOpen(false)}
							empires={empires}
							selectedEmpireId={activePlan.empire_id}
							myPlans={plannerBootstrap?.my_plans || []}
							activePlan={activePlan}
							planetById={planetById}
							staticData={staticData}
							hq={plannerBootstrap?.hq || null}
							onCreateEmpire={createEmpireApi}
							onCreatePlan={createPlanApi}
							onCompleteRefresh={async (importedEmpireId) => {
								await refreshPlannerBootstrap();
								if (importedEmpireId) setSelectedEmpireId(importedEmpireId);
							}}
						/>
					</>
				)}

				<Snackbar
					open={Boolean(toast)}
					autoHideDuration={3500}
					onClose={() => setToast(null)}
					anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
				>
					{toast ? (
						<Alert
							severity={toast.severity}
							variant="filled"
							onClose={() => setToast(null)}
						>
							{toast.message}
						</Alert>
					) : undefined}
				</Snackbar>
			</Box>
		);
	}

	// --- VIEW 2: EMPIRE & BASE PLANS OVERVIEW ---
	const handleDeleteEmpire = async (empire: EmpireRecord) => {
		if (
			!window.confirm(
				`Delete Empire "${empire.name}" and all base plans inside it? This cannot be undone.`,
			)
		) {
			return;
		}
		try {
			await deleteEmpireApi(empire.id);
			await refreshPlannerBootstrap();
			setToast({ severity: "success", message: "Empire deleted." });
		} catch (err: any) {
			setToast({
				severity: "error",
				message: err?.message || "Failed to delete empire",
			});
		}
	};

	const handleDeletePlan = (plan: BasePlanRecord) => {
		if ((plan.plan_data as any)?.isLiveSync) {
			setToast({
				severity: "warning",
				message: "Live Sync plans cannot be deleted.",
			});
			return;
		}
		setDeletePlanTarget(plan);
	};

	const confirmDeletePlan = async () => {
		if (!deletePlanTarget) return;
		const plan = deletePlanTarget;
		setDeletingPlan(true);
		try {
			await deletePlanApi(plan.id);
			if (planSectors[plan.id]) {
				const next = { ...planSectors };
				delete next[plan.id];
				setPlanSectors(next);
				persistChainSettings({ planSectors: next });
			}
			setDeletePlanTarget(null);
			await refreshPlannerBootstrap();
			setToast({ severity: "success", message: `Deleted "${plan.name}".` });
		} catch (err: any) {
			setToast({
				severity: "error",
				message: err?.message || "Failed to delete plan",
			});
		} finally {
			setDeletingPlan(false);
		}
	};

	const handleApplyEmpireBonusesToPlans = async () => {
		if (!selectedEmpire || myPlans.length === 0) return;
		const used = Math.max(1, Number(empireUsedPermitsInput) || 1);
		const total = Math.max(used, Number(empireTotalPermitsInput) || 1);
		const editablePlans = myPlans.filter(
			(p) => p.role !== "viewer" && !(p.plan_data as any)?.isLiveSync,
		);
		const skippedLive = myPlans.filter(
			(p) => (p.plan_data as any)?.isLiveSync,
		).length;

		if (editablePlans.length === 0) {
			setToast({
				severity: "info",
				message:
					skippedLive > 0
						? "All plans in this empire are Live Sync (auto-synced from Game HQ)."
						: "No editable plans found in this empire.",
			});
			return;
		}

		setApplyingEmpireBonus(true);
		try {
			await Promise.all(
				editablePlans.map((plan) =>
					savePlanApi(plan.id, {
						plan_data: {
							...(plan.plan_data || {}),
							faction: empireFactionInput,
							usedPermits: used,
							totalPermits: total,
						},
						expected_version: plan.version,
						save_mode: "autosave",
						label: "Applied empire faction & permits",
					}),
				),
			);
			await refreshPlannerBootstrap();
			setToast({
				severity: "success",
				message:
					skippedLive > 0
						? `Updated ${editablePlans.length} plan(s) (${skippedLive} Live Sync plan(s) keep Game HQ defaults).`
						: `Applied ${empireFactionInput} (${used}/${total} permits) to ${editablePlans.length} plan(s).`,
			});
		} catch (err: any) {
			setToast({
				severity: "error",
				message: err?.message || "Failed to apply faction & permits to plans",
			});
		} finally {
			setApplyingEmpireBonus(false);
		}
	};

	const renderPlansTable = (
		plansList: BasePlanRecord[],
		showOwner: boolean,
	) => {
		if (plansList.length === 0) {
			return (
				<Paper
					variant="outlined"
					sx={{ p: 4, textAlign: "center", bgcolor: "rgba(14, 14, 30, 0.72)" }}
				>
					<Typography color="text.secondary" sx={{ mb: 1.5 }}>
						{showOwner
							? "No base plans shared with you yet."
							: selectedEmpire
								? `No base plans in "${selectedEmpire.name}" yet.`
								: "Create an Empire first to start planning bases."}
					</Typography>
					{!showOwner && selectedEmpire && selectedEmpire.role !== "viewer" && (
						<Button
							variant="contained"
							startIcon={<AddIcon />}
							onClick={() => setCreatePlanOpen(true)}
						>
							Create First Base Plan
						</Button>
					)}
				</Paper>
			);
		}

		return (
			<TableContainer
				component={Paper}
				variant="outlined"
				sx={{ bgcolor: "rgba(14, 14, 30, 0.72)", overflowX: "auto" }}
			>
				<Table size="small">
					<TableHead>
						<TableRow>
							<TableCell sx={{ fontWeight: 800 }}>Plan</TableCell>
							<TableCell sx={{ fontWeight: 800 }}>Planet</TableCell>
							<TableCell sx={{ fontWeight: 800 }}>COGC</TableCell>
							<TableCell align="right" sx={{ fontWeight: 800 }}>
								Buildings / Permits
							</TableCell>
							<TableCell align="right" sx={{ fontWeight: 800 }}>
								Daily Net
							</TableCell>
							{showOwner && (
								<TableCell sx={{ fontWeight: 800 }}>Owner / Role</TableCell>
							)}
							<TableCell align="right" sx={{ fontWeight: 800 }}>
								Actions
							</TableCell>
						</TableRow>
					</TableHead>
					<TableBody>
						{plansList.map((plan) => {
							const pMeta =
								planetById.get(plan.planet_id) ||
								(plan.planet_natural_id
									? planetById.get(plan.planet_natural_id)
									: undefined);
							const envTags = pMeta ? getPlanetEnvironmentTags(pMeta) : [];
							const dist = pMeta ? distancesBySystem.get(pMeta.systemid) : null;
							const quick = buildPlanMetricsSummary(plan);
							const evalMetrics = empireAnalytics.planMetricsMap.get(plan.id);
							const cogcLabel = plan.plan_data?.activeCogc
								? normalizeCogcProgram(plan.plan_data.activeCogc) || null
								: null;
							const profit = evalMetrics?.dailyProfit || 0;

							return (
								<TableRow key={plan.id} hover>
									<TableCell sx={{ minWidth: 160 }}>
										<Stack
											direction="row"
											spacing={0.75}
											alignItems="center"
											flexWrap="wrap"
											useFlexGap
										>
											<Typography
												variant="body2"
												fontWeight={700}
												sx={{
													cursor: "pointer",
													"&:hover": { color: "primary.light" },
												}}
												onClick={() =>
													navigate(
														`/dashboard/base-planner/${plan.id}?share=false`,
													)
												}
											>
												{plan.name}
											</Typography>
											<Chip
												size="small"
												label={`v${plan.version}`}
												variant="outlined"
												sx={{
													height: 18,
													fontSize: "0.75rem",
													fontVariantNumeric: "tabular-nums",
												}}
											/>
											{plan.is_public && (
												<Tooltip title="Public Read-Only Link Enabled">
													<Chip
														size="small"
														color="success"
														icon={<PublicIcon sx={{ fontSize: 12 }} />}
														label="Public"
														sx={{ height: 18, fontSize: "0.75rem" }}
													/>
												</Tooltip>
											)}
										</Stack>
										{plan.description && (
											<Typography
												variant="caption"
												color="text.secondary"
												display="block"
												noWrap
												sx={{ maxWidth: 260 }}
											>
												{plan.description}
											</Typography>
										)}
									</TableCell>

									<TableCell sx={{ minWidth: 150 }}>
										<Stack spacing={0.4}>
											<Stack
												direction="row"
												spacing={0.6}
												alignItems="center"
												flexWrap="wrap"
												useFlexGap
											>
												<Typography
													variant="body2"
													fontWeight={600}
													sx={{ whiteSpace: "nowrap" }}
												>
													{plan.planet_natural_id || plan.planet_id}
													{plan.planet_name &&
													plan.planet_name !== plan.planet_natural_id
														? ` · ${plan.planet_name}`
														: ""}
												</Typography>
												{dist && (
													<Chip
														size="small"
														variant="outlined"
														icon={<RocketLaunchIcon sx={{ fontSize: 11 }} />}
														label={dist.jumps === 0 ? "0j" : `${dist.jumps}j`}
														sx={{
															height: 18,
															fontSize: "0.75rem",
															fontVariantNumeric: "tabular-nums",
														}}
													/>
												)}
											</Stack>
											{envTags.length > 0 && (
												<Stack
													direction="row"
													spacing={0.4}
													flexWrap="wrap"
													useFlexGap
												>
													{envTags.slice(0, 3).map((t) => (
														<Chip
															key={t.key}
															size="small"
															color={t.severity}
															variant="outlined"
															label={t.label}
															sx={{ height: 17, fontSize: "0.75rem" }}
														/>
													))}
												</Stack>
											)}
										</Stack>
									</TableCell>

									<TableCell>
										{cogcLabel ? (
											<Chip
												size="small"
												color="secondary"
												variant="outlined"
												label={cogcLabel}
												sx={{ height: 20, fontSize: "0.80rem" }}
											/>
										) : (
											<Typography variant="caption" color="text.disabled">
												—
											</Typography>
										)}
									</TableCell>

									<TableCell
										align="right"
										sx={{
											fontVariantNumeric: "tabular-nums",
											whiteSpace: "nowrap",
										}}
									>
										<Typography
											variant="body2"
											sx={{ fontVariantNumeric: "tabular-nums" }}
										>
											{quick.buildingCount} bld · {quick.permitsUsed}/
											{quick.permitsTotal}
										</Typography>
									</TableCell>

									<TableCell
										align="right"
										sx={{
											fontVariantNumeric: "tabular-nums",
											whiteSpace: "nowrap",
										}}
									>
										<Typography
											variant="body2"
											fontWeight={800}
											color={profit >= 0 ? "success.main" : "error.main"}
											sx={{ fontVariantNumeric: "tabular-nums" }}
										>
											{profit >= 0 ? "+" : "-"}$
											{formatCurrency(Math.abs(profit))}/d
										</Typography>
									</TableCell>

									{showOwner && (
										<TableCell>
											<Stack direction="row" spacing={0.5} alignItems="center">
												<Typography variant="caption" noWrap>
													{plan.owner_name || "Unknown"}
												</Typography>
												<Chip
													size="small"
													label={plan.role}
													color={
														plan.role === "editor" ? "secondary" : "default"
													}
													sx={{ height: 18, fontSize: "0.75rem" }}
												/>
											</Stack>
										</TableCell>
									)}

									<TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
										<Stack
											direction="row"
											spacing={0.4}
											justifyContent="flex-end"
											alignItems="center"
										>
											<Button
												size="small"
												variant="contained"
												startIcon={<OpenInNewIcon sx={{ fontSize: 13 }} />}
												sx={{ py: 0.25, px: 1, fontSize: "0.80rem" }}
												onClick={() =>
													navigate(
														`/dashboard/base-planner/${plan.id}?share=false`,
													)
												}
											>
												Open
											</Button>
											{plan.role === "owner" && (
												<>
													<Tooltip title="Share & Manage Collaborators">
														<IconButton
															size="small"
															onClick={() =>
																setShareModal({
																	open: true,
																	mode: "plan",
																	target: plan,
																})
															}
														>
															<ShareIcon fontSize="small" />
														</IconButton>
													</Tooltip>
													<Tooltip title="Delete Plan">
														<IconButton
															size="small"
															color="error"
															onClick={() => handleDeletePlan(plan)}
														>
															<DeleteIcon fontSize="small" />
														</IconButton>
													</Tooltip>
												</>
											)}
										</Stack>
									</TableCell>
								</TableRow>
							);
						})}
					</TableBody>
				</Table>
			</TableContainer>
		);
	};

	return (
		<Box
			sx={{
				p: { xs: 1, md: 1.5 },
				width: "100%",
				maxWidth: "100%",
				boxSizing: "border-box",
				display: "grid",
				gridTemplateColumns: {
					xs: "minmax(0, 1fr)",
					md: sidebarCollapsed ? "minmax(0, 1fr)" : "280px minmax(0, 1fr)",
				},
				gap: 1.5,
				alignItems: "start",
				overflowX: "hidden",
			}}
		>
			{/* LEFT SIDEBAR: COLLAPSIBLE EMPIRE & PLANS NAVIGATION */}
			{!sidebarCollapsed && (
				<Paper
					variant="outlined"
					sx={{
						p: 1,
						display: "flex",
						flexDirection: "column",
						gap: 0.85,
						position: { md: "sticky" },
						top: { md: 10 },
						minHeight: { md: "calc(100vh - 28px)" },
						maxHeight: { md: "calc(100vh - 28px)" },
						bgcolor: "rgba(14, 14, 30, 0.72)",
						minWidth: 0,
						overflow: "hidden",
					}}
				>
					{false ? (
						<Box
							sx={{
								display: "flex",
								flexDirection: "row",
								alignItems: "center",
								gap: 0.75,
							}}
						>
							<Tooltip title="Expand Empire Sidebar">
								<IconButton
									size="small"
									onClick={() => setSidebarCollapsed(false)}
									sx={{ p: 0.5 }}
								>
									<ChevronRightIcon fontSize="small" />
								</IconButton>
							</Tooltip>
							<Typography
								variant="caption"
								fontWeight={800}
								color="text.secondary"
								sx={{
									display: { xs: "block", md: "none" },
									letterSpacing: 0.6,
								}}
							>
								{selectedEmpire
									? `${selectedEmpire.name} (${myPlans.length})`
									: "EMPIRES"}
							</Typography>
							<Chip
								size="small"
								label={myPlans.length}
								color="primary"
								variant="outlined"
								sx={{
									height: 20,
									fontSize: "0.80rem",
									fontVariantNumeric: "tabular-nums",
								}}
							/>
						</Box>
					) : (
						<>
							<Box
								data-tour-id="tour-empire-box"
								sx={{ display: "flex", flexDirection: "column", gap: 0.7 }}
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
										color="text.secondary"
										sx={{ letterSpacing: 0.8 }}
									>
										EMPIRE
									</Typography>
									<Box
										sx={{ display: "flex", alignItems: "center", gap: 0.25 }}
									>
										<Tooltip title="Empire Planner Guide">
											<IconButton
												size="small"
												onClick={() => setTourOpen(true)}
												sx={{ p: 0.35 }}
											>
												<InfoOutlinedIcon sx={{ fontSize: 15 }} />
											</IconButton>
										</Tooltip>
										<Tooltip title="New Empire">
											<IconButton
												size="small"
												color="primary"
												onClick={() => {
													setEditingEmpire(null);
													setEmpireModalOpen(true);
												}}
												sx={{ p: 0.35 }}
											>
												<AddIcon sx={{ fontSize: 16 }} />
											</IconButton>
										</Tooltip>
										<Tooltip title="Collapse Sidebar">
											<IconButton
												size="small"
												onClick={() => setSidebarCollapsed(true)}
												sx={{ p: 0.35 }}
											>
												<ChevronLeftIcon sx={{ fontSize: 16 }} />
											</IconButton>
										</Tooltip>
									</Box>
								</Box>

								{empires.length > 0 && (
									<FormControl size="small" fullWidth>
										<Select
											value={selectedEmpireId}
											onChange={(e) =>
												setSelectedEmpireId(String(e.target.value))
											}
											sx={{ fontSize: "0.78rem", fontWeight: 700 }}
										>
											{empires.map((emp) => (
												<MenuItem
													key={emp.id}
													value={emp.id}
													sx={{ fontSize: "0.78rem" }}
												>
													{emp.name} ({emp.role})
												</MenuItem>
											))}
										</Select>
									</FormControl>
								)}
							</Box>

							{selectedEmpire && (
								<Box
									sx={{
										display: "flex",
										alignItems: "center",
										justifyContent: "space-between",
										flexWrap: "wrap",
										gap: 0.5,
									}}
								>
									<Box sx={{ display: "flex", gap: 0.4, flexWrap: "wrap" }}>
										<Chip
											size="small"
											label={selectedEmpire.primary_station}
											color="primary"
											sx={{ height: 18, fontSize: "0.75rem" }}
										/>
										<Chip
											size="small"
											label={selectedEmpire.cx_settings.toUpperCase()}
											variant="outlined"
											sx={{ height: 18, fontSize: "0.75rem" }}
										/>
									</Box>
									{selectedEmpire.role === "owner" && (
										<Box
											data-tour-id="tour-empire-actions"
											sx={{ display: "flex", gap: 0.25 }}
										>
											<Tooltip title="Empire Bonuses & Permits">
												<IconButton
													size="small"
													onClick={() => setEmpireSettingsOpen(true)}
													sx={{ p: 0.3 }}
												>
													<SettingsIcon sx={{ fontSize: 14 }} />
												</IconButton>
											</Tooltip>
											<Tooltip title="Edit Empire">
												<IconButton
													size="small"
													onClick={() => {
														setEditingEmpire(selectedEmpire);
														setEmpireModalOpen(true);
													}}
													sx={{ p: 0.3 }}
												>
													<EditIcon sx={{ fontSize: 14 }} />
												</IconButton>
											</Tooltip>
											<Tooltip title="Share Empire">
												<IconButton
													size="small"
													onClick={() =>
														setShareModal({
															open: true,
															mode: "empire",
															target: selectedEmpire,
														})
													}
													sx={{ p: 0.3 }}
												>
													<ShareIcon sx={{ fontSize: 14 }} />
												</IconButton>
											</Tooltip>
											<Tooltip title="Delete Empire">
												<IconButton
													size="small"
													color="error"
													onClick={() => handleDeleteEmpire(selectedEmpire)}
													sx={{ p: 0.3 }}
												>
													<DeleteIcon sx={{ fontSize: 14 }} />
												</IconButton>
											</Tooltip>
										</Box>
									)}
								</Box>
							)}

							<Divider />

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
									color="text.secondary"
									sx={{ letterSpacing: 0.8 }}
								>
									PLANS ({myPlans.length})
								</Typography>
								<Stack direction="row" spacing={0.25} alignItems="center">
									<Tooltip title="Assisted Production Chain Builder">
										<Button
											size="small"
											variant="text"
											onClick={() => {
												setChainBuilderTargetSectorId(null);
												setChainBuilderOpen(true);
											}}
											sx={{
												py: 0.1,
												px: 0.45,
												minWidth: 0,
												fontSize: "0.75rem",
												fontWeight: 700,
												textTransform: "none",
												color: "#38bdf8",
											}}
										>
											+ Chain
										</Button>
									</Tooltip>
									{selectedEmpire && selectedEmpire.role !== "viewer" && (
										<Button
											size="small"
											variant="text"
											onClick={() => setNewSectorOpen((v) => !v)}
											sx={{
												py: 0.1,
												px: 0.45,
												minWidth: 0,
												fontSize: "0.75rem",
												fontWeight: 700,
												textTransform: "none",
											}}
										>
											+ Sector
										</Button>
									)}
									{selectedEmpire && selectedEmpire.role !== "viewer" && (
										<Tooltip title="New Base Plan">
											<IconButton
												size="small"
												color="primary"
												onClick={() => {
													setPreselectedPlanet(null);
													setCreatePlanOpen(true);
												}}
												sx={{ p: 0.35 }}
											>
												<AddIcon sx={{ fontSize: 16 }} />
											</IconButton>
										</Tooltip>
									)}
								</Stack>
							</Box>

							{newSectorOpen && (
								<Box
									sx={{
										p: 0.65,
										borderRadius: 1,
										bgcolor: "rgba(255,255,255,0.04)",
										border: "1px solid rgba(123,104,238,0.28)",
										display: "flex",
										flexDirection: "column",
										gap: 0.5,
									}}
								>
									<TextField
										size="small"
										placeholder="Sector name (e.g. Metals)"
										value={newSectorName}
										onChange={(e) => setNewSectorName(e.target.value)}
										onKeyDown={(e) => {
											if (e.key === "Enter" && newSectorName.trim()) {
												handleCreateSector(newSectorName, newSectorColor);
												setNewSectorName("");
												setNewSectorOpen(false);
											}
										}}
										sx={{
											"& .MuiInputBase-input": {
												py: 0.35,
												px: 0.65,
												fontSize: "0.80rem",
											},
										}}
									/>
									<Stack
										direction="row"
										justifyContent="space-between"
										alignItems="center"
									>
										<Stack direction="row" spacing={0.4}>
											{[
												"#38bdf8",
												"#f59e0b",
												"#10b981",
												"#a855f7",
												"#fb7185",
												"#a3e635",
											].map((col) => (
												<Box
													key={col}
													onClick={() => setNewSectorColor(col)}
													sx={{
														width: 14,
														height: 19,
														borderRadius: "50%",
														bgcolor: col,
														cursor: "pointer",
														outline:
															newSectorColor === col
																? "2px solid #fff"
																: "none",
														outlineOffset: 1,
													}}
												/>
											))}
										</Stack>
										<Button
											size="small"
											variant="contained"
											disabled={!newSectorName.trim()}
											onClick={() => {
												handleCreateSector(newSectorName, newSectorColor);
												setNewSectorName("");
												setNewSectorOpen(false);
											}}
											sx={{
												py: 0.15,
												px: 0.75,
												fontSize: "0.75rem",
												minWidth: 0,
											}}
										>
											Add
										</Button>
									</Stack>
								</Box>
							)}

							<Stack
								data-tour-id="tour-plans-list"
								spacing={0.5}
								sx={{ flex: 1, minHeight: 0, overflowY: "auto", pr: 0.25 }}
							>
								{empirePlans.length === 0 ? (
									<Typography
										variant="caption"
										color="text.secondary"
										sx={{ py: 1 }}
									>
										No plans yet.
									</Typography>
								) : (
									(() => {
										const renderPlanRow = (plan: BasePlanRecord) => {
											const evalM = empireAnalytics.planMetricsMap.get(plan.id);
											const profit = evalM?.dailyProfit ?? 0;
											const isExcluded = Boolean(excludedPlanIds[plan.id]);
											const members = plan.members || [];
											const variantCopies = empirePlans.filter(
												(p) =>
													p.id !== plan.id &&
													(p.plan_data as any)?.sourcePlanId === plan.id,
											);
											const subCount = members.length + variantCopies.length;
											const isExpanded = Boolean(expandedPlanIds[plan.id]);
											const currentSecId = planSectors[plan.id] || "";
											return (
												<Box key={plan.id}>
													<Box
														draggable={
															sectors.length > 0 && canEditEmpireChainSettings
														}
														onDragStart={(e) => {
															if (
																sectors.length === 0 ||
																!canEditEmpireChainSettings
															)
																return;
															setDraggingPlanId(plan.id);
															e.dataTransfer.setData("text/plain", plan.id);
															e.dataTransfer.effectAllowed = "move";
														}}
														onDragEnd={() => {
															setDraggingPlanId(null);
															setDragOverSectorId(null);
														}}
														onClick={() =>
															navigate(
																`/dashboard/base-planner/${plan.id}?share=false`,
															)
														}
														sx={{
															px: 0.65,
															py: 0.45,
															borderRadius: 0.85,
															cursor:
																sectors.length > 0 && canEditEmpireChainSettings
																	? "grab"
																	: "pointer",
															opacity:
																draggingPlanId === plan.id
																	? 0.35
																	: isExcluded
																		? 0.45
																		: 1,
															border: "1px solid rgba(123, 104, 238, 0.14)",
															bgcolor: "rgba(255,255,255,0.02)",
															"&:hover": {
																bgcolor: "rgba(123, 104, 238, 0.14)",
																borderColor: "primary.main",
															},
														}}
													>
														<Box
															sx={{
																display: "flex",
																justifyContent: "space-between",
																alignItems: "center",
																gap: 0.4,
															}}
														>
															{subCount > 0 && (
																<IconButton
																	size="small"
																	onClick={(e) => {
																		e.stopPropagation();
																		setExpandedPlanIds((prev) => ({
																			...prev,
																			[plan.id]: !prev[plan.id],
																		}));
																	}}
																	sx={{
																		p: 0.1,
																		color: "text.secondary",
																		fontSize: "0.75rem",
																		width: 16,
																		height: 19,
																	}}
																>
																	{isExpanded ? "▾" : "▸"}
																</IconButton>
															)}
															<Typography
																variant="caption"
																fontWeight={700}
																noWrap
																sx={{
																	fontSize: "0.80rem",
																	flex: 1,
																	minWidth: 0,
																}}
															>
																{plan.name}
															</Typography>
															<Typography
																variant="caption"
																fontWeight={700}
																sx={{
																	fontSize: "0.75rem",
																	fontVariantNumeric: "tabular-nums",
																	color: isExcluded
																		? "text.disabled"
																		: profit >= 0
																			? "success.main"
																			: "error.main",
																	flexShrink: 0,
																}}
															>
																{isExcluded
																	? "Off"
																	: `${profit >= 0 ? "+" : "-"}$${Math.abs(profit) >= 1000 ? `${(Math.abs(profit) / 1000).toFixed(1)}K` : Math.round(Math.abs(profit))}`}
															</Typography>
															{!(plan.plan_data as any)?.isLiveSync &&
																plan.role === "owner" && (
																	<Tooltip
																		title={`Plan collaborators (${members.length})`}
																	>
																		<IconButton
																			size="small"
																			onClick={(e) => {
																				e.stopPropagation();
																				setShareModal({
																					open: true,
																					mode: "plan",
																					target: plan,
																				});
																			}}
																			sx={{
																				p: 0.2,
																				color:
																					members.length > 0
																						? "primary.light"
																						: "text.secondary",
																			}}
																		>
																			<GroupIcon sx={{ fontSize: 13 }} />
																		</IconButton>
																	</Tooltip>
																)}
															<Tooltip
																title={
																	isExcluded
																		? "Include in Empire totals"
																		: "Exclude from Empire totals"
																}
															>
																<IconButton
																	size="small"
																	onClick={(e) => {
																		e.stopPropagation();
																		togglePlanIncluded(plan.id);
																	}}
																	sx={{
																		p: 0.2,
																		color: isExcluded
																			? "text.disabled"
																			: "text.secondary",
																	}}
																>
																	{isExcluded ? (
																		<VisibilityOffIcon sx={{ fontSize: 13 }} />
																	) : (
																		<VisibilityIcon sx={{ fontSize: 13 }} />
																	)}
																</IconButton>
															</Tooltip>
															{!(plan.plan_data as any)?.isLiveSync &&
																plan.role === "owner" && (
																	<Tooltip title="Delete plan">
																		<IconButton
																			size="small"
																			onClick={(e) => {
																				e.stopPropagation();
																				handleDeletePlan(plan);
																			}}
																			sx={{
																				p: 0.2,
																				color: "text.disabled",
																				"&:hover": { color: "error.main" },
																			}}
																		>
																			<DeleteIcon sx={{ fontSize: 13 }} />
																		</IconButton>
																	</Tooltip>
																)}
														</Box>
														<Box
															sx={{
																display: "flex",
																alignItems: "center",
																justifyContent: "space-between",
																gap: 0.4,
																mt: 0.2,
															}}
														>
															<Typography
																variant="caption"
																color="text.secondary"
																noWrap
																sx={{ fontSize: "0.68rem", lineHeight: 1.1 }}
															>
																{plan.planet_natural_id || plan.planet_id}
															</Typography>
															{sectors.length > 0 &&
																canEditEmpireChainSettings &&
																(() => {
																	const linkedSec = !currentSecId
																		? sectors.find((s) =>
																				(
																					((s as any).coopAssignments ||
																						[]) as any[]
																				).some(
																					(a) =>
																						a?.mode === "live" &&
																						a?.planId === plan.id,
																				),
																			)
																		: undefined;
																	return (
																		<select
																			value={
																				currentSecId || linkedSec?.id || ""
																			}
																			onClick={(e) => e.stopPropagation()}
																			onChange={(e) => {
																				e.stopPropagation();
																				handleAssignPlanSector(
																					plan.id,
																					e.target.value || null,
																				);
																			}}
																			style={{
																				background: "rgba(15,18,36,0.9)",
																				color: "#cbd5e1",
																				border:
																					"1px solid rgba(148,163,184,0.22)",
																				borderRadius: 4,
																				fontSize: "0.68rem",
																				padding: "0px 2px",
																				maxWidth: 88,
																				cursor: "pointer",
																			}}
																		>
																			<option value="">No sector</option>
																			{sectors.map((s) => (
																				<option key={s.id} value={s.id}>
																					{s.name}
																				</option>
																			))}
																		</select>
																	);
																})()}
														</Box>
													</Box>
													{isExpanded && subCount > 0 && (
														<Stack
															spacing={0.25}
															sx={{
																pl: 1.5,
																pt: 0.25,
																borderLeft: "1px solid rgba(148,163,184,0.22)",
																ml: 0.75,
															}}
														>
															{members.map((m) => (
																<Box
																	key={`sub-m-${plan.id}-${m.accountid}`}
																	onClick={() =>
																		navigate(
																			`/dashboard/base-planner/${plan.id}?share=false`,
																		)
																	}
																	sx={{
																		display: "flex",
																		alignItems: "center",
																		justifyContent: "space-between",
																		px: 0.5,
																		py: 0.22,
																		borderRadius: 0.6,
																		cursor: "pointer",
																		bgcolor: "rgba(255,255,255,0.02)",
																		"&:hover": {
																			bgcolor: "rgba(123,104,238,0.12)",
																		},
																	}}
																>
																	<Typography
																		variant="caption"
																		noWrap
																		sx={{
																			fontSize: "0.75rem",
																			color: "#cbd5e1",
																			fontWeight: 600,
																		}}
																	>
																		{m.displayname ||
																			m.username ||
																			m.companycode ||
																			"Collaborator"}
																	</Typography>
																	<Typography
																		variant="caption"
																		sx={{
																			fontSize: "0.68rem",
																			color: "text.disabled",
																			fontWeight: 700,
																		}}
																	>
																		{m.role} · same plan
																	</Typography>
																</Box>
															))}
															{variantCopies.map((vc) => (
																<Box
																	key={`sub-v-${vc.id}`}
																	onClick={() =>
																		navigate(
																			`/dashboard/base-planner/${vc.id}?share=false`,
																		)
																	}
																	sx={{
																		display: "flex",
																		alignItems: "center",
																		justifyContent: "space-between",
																		px: 0.5,
																		py: 0.22,
																		borderRadius: 0.6,
																		cursor: "pointer",
																		bgcolor: "rgba(56,189,248,0.06)",
																		"&:hover": {
																			bgcolor: "rgba(56,189,248,0.14)",
																		},
																	}}
																>
																	<Typography
																		variant="caption"
																		noWrap
																		sx={{
																			fontSize: "0.75rem",
																			color: "#7dd3fc",
																			fontWeight: 600,
																		}}
																	>
																		{vc.name}
																	</Typography>
																	<Typography
																		variant="caption"
																		sx={{
																			fontSize: "0.68rem",
																			color: "#38bdf8",
																			fontWeight: 700,
																		}}
																	>
																		variant
																	</Typography>
																</Box>
															))}
														</Stack>
													)}
												</Box>
											);
										};

										if (sectors.length === 0) {
											return empirePlans.map(renderPlanRow);
										}

										const validSecIds = new Set(sectors.map((s) => s.id));
										const livePlans = empirePlans.filter(
											(p) =>
												Boolean((p.plan_data as any)?.isLiveSync) &&
												(!planSectors[p.id] ||
													!validSecIds.has(planSectors[p.id])),
										);
										const unassignedPlans = empirePlans.filter(
											(p) =>
												!Boolean((p.plan_data as any)?.isLiveSync) &&
												(!planSectors[p.id] ||
													!validSecIds.has(planSectors[p.id])),
										);

										return (
											<>
												{sectors.map((sec) => {
													const secRole = getSectorRole(sec);
													const canManageSec =
														secRole === "owner" ||
														secRole === "admin" ||
														canEditEmpireChainSettings;
													const canDeleteSec = secRole === "owner";
													const linkedIdsForSec = new Set<string>();
													for (const a of ((sec as any).coopAssignments ||
														[]) as any[]) {
														if (a?.mode === "live" && a?.planId)
															linkedIdsForSec.add(a.planId);
													}
													for (const a of guideCoopBySector[sec.id] || []) {
														if (a.mode === "live" && a.planId)
															linkedIdsForSec.add(a.planId);
													}
													const seenSecPids = new Set<string>();
													const secPlans = [
														...empirePlans,
														...othersPlans,
													].filter((p) => {
														if (seenSecPids.has(p.id)) return false;
														const isInSec = planSectors[p.id] === sec.id;
														const isLinkedLive = linkedIdsForSec.has(p.id);
														if (!isInSec && !isLinkedLive) return false;
														if (!isLinkedLive) {
															if (
																secRole === "owner" ||
																secRole === "admin" ||
																activeEmpireObj?.role === "owner"
															) {
																// allowed
															} else if (p.role === "owner") {
																// allowed
															} else if (
																(sec.viewerEnabledPlanIds || []).includes(p.id)
															) {
																// allowed
															} else if (
																!(p.members || []).some(
																	(m) => m.accountid === currentUserId,
																)
															) {
																return false;
															}
														}
														seenSecPids.add(p.id);
														return true;
													});
													const isFocused = sectorFocusId === sec.id;
													const isDimmedByFocus =
														Boolean(sectorFocusId) && !isFocused;
													const linkedLiveCount = 0;
													const allExcluded =
														secPlans.length > 0 &&
														secPlans.every((p) => excludedPlanIds[p.id]);
													const isDropTarget = dragOverSectorId === sec.id;
													return (
														<Box
															key={sec.id}
															onDragOver={(e) => {
																if (!canEditEmpireChainSettings) return;
																e.preventDefault();
																e.dataTransfer.dropEffect = "move";
																if (dragOverSectorId !== sec.id)
																	setDragOverSectorId(sec.id);
															}}
															onDragLeave={(e) => {
																if (
																	!e.currentTarget.contains(
																		e.relatedTarget as Node | null,
																	)
																) {
																	setDragOverSectorId((prev) =>
																		prev === sec.id ? null : prev,
																	);
																}
															}}
															onDrop={(e) => {
																e.preventDefault();
																const pid =
																	e.dataTransfer.getData("text/plain") ||
																	draggingPlanId;
																setDragOverSectorId(null);
																setDraggingPlanId(null);
																if (pid && canEditEmpireChainSettings) {
																	handleAssignPlanSector(pid, sec.id);
																}
															}}
															sx={{
																mb: 0.6,
																p: 0.35,
																borderRadius: 1,
																opacity: isDimmedByFocus ? 0.35 : 1,
																transition: "opacity 120ms ease",
																border: isDropTarget
																	? `1.5px dashed ${sec.color}`
																	: isFocused
																		? `1.5px solid ${sec.color}`
																		: "1px solid transparent",
																bgcolor: isDropTarget
																	? `${sec.color}18`
																	: isFocused
																		? `${sec.color}12`
																		: "transparent",
															}}
														>
															<Stack
																spacing={0.25}
																sx={{ px: 0.35, py: 0.25, mb: 0.25 }}
															>
																<Tooltip
																	title={
																		isFocused
																			? "Showing only this sector (click to show All Empire)"
																			: `Focus only "${sec.name}"`
																	}
																>
																	<Stack
																		direction="row"
																		spacing={0.5}
																		onClick={() => {
																			setSharedSectorFocusKey(null);
																			setSectorFocusId(
																				isFocused ? null : sec.id,
																			);
																		}}
																		sx={{
																			minWidth: 0,
																			width: "100%",
																			cursor: "pointer",
																			alignItems: "center",
																			justifyContent: "center",
																		}}
																	>
																		<Box
																			sx={{
																				width: 8,
																				height: 8,
																				borderRadius: "50%",
																				bgcolor: sec.color,
																				flexShrink: 0,
																			}}
																		/>
																		<Typography
																			variant="caption"
																			fontWeight={800}
																			noWrap
																			sx={{
																				fontSize: "0.75rem",
																				lineHeight: 1.2,
																				color: sec.color,
																			}}
																		>
																			{sec.name} ({secPlans.length}
																			{linkedLiveCount > 0
																				? `+${linkedLiveCount}`
																				: ""}
																			)
																		</Typography>
																	</Stack>
																</Tooltip>
																<Stack
																	direction="row"
																	spacing={0.15}
																	sx={{
																		width: "100%",
																		alignItems: "center",
																		justifyContent: "space-evenly",
																	}}
																>
																	{canManageSec && (
																		<Tooltip
																			title={`Public share settings for "${sec.name}"`}
																		>
																			<IconButton
																				size="small"
																				onClick={() => setShareSectorId(sec.id)}
																				sx={{
																					p: 0.15,
																					color: sec.publicShareToken
																						? "#4ade80"
																						: "text.secondary",
																				}}
																			>
																				<ShareIcon sx={{ fontSize: 13 }} />
																			</IconButton>
																		</Tooltip>
																	)}
																	{canManageSec && (
																		<Tooltip
																			title={`Add production chain guide to "${sec.name}"`}
																		>
																			<IconButton
																				size="small"
																				onClick={() => {
																					setChainBuilderTargetSectorId(sec.id);
																					setChainBuilderOpen(true);
																				}}
																				sx={{ p: 0.15, color: "#38bdf8" }}
																			>
																				<ArchitectureIcon
																					sx={{ fontSize: 12 }}
																				/>
																			</IconButton>
																		</Tooltip>
																	)}
																	{canManageSec && (
																		<Tooltip
																			title={`New base plan in "${sec.name}"`}
																		>
																			<IconButton
																				size="small"
																				color="primary"
																				onClick={() => {
																					setPendingPlanSectorId(sec.id);
																					setPreselectedPlanet(null);
																					setCreatePlanOpen(true);
																				}}
																				sx={{ p: 0.15 }}
																			>
																				<AddIcon sx={{ fontSize: 13 }} />
																			</IconButton>
																		</Tooltip>
																	)}
																	<Tooltip
																		title={`Sector settings & collaborators (${(sec.members || []).length}${secRole ? ` · ${secRole}` : ""})`}
																	>
																		<IconButton
																			size="small"
																			onClick={() =>
																				setSectorSettingsId(sec.id)
																			}
																			sx={{
																				p: 0.15,
																				color:
																					(sec.members || []).length > 0
																						? "#a78bfa"
																						: "text.secondary",
																			}}
																		>
																			<GroupIcon sx={{ fontSize: 12 }} />
																		</IconButton>
																	</Tooltip>
																	{secPlans.length > 0 && (
																		<Tooltip
																			title={
																				allExcluded
																					? "Show whole sector"
																					: "Hide whole sector"
																			}
																		>
																			<IconButton
																				size="small"
																				onClick={() =>
																					toggleSectorPlansIncluded(
																						secPlans.map((p) => p.id),
																						allExcluded,
																					)
																				}
																				sx={{
																					p: 0.15,
																					color: allExcluded
																						? "text.disabled"
																						: "text.secondary",
																				}}
																			>
																				{allExcluded ? (
																					<VisibilityOffIcon
																						sx={{ fontSize: 12 }}
																					/>
																				) : (
																					<VisibilityIcon
																						sx={{ fontSize: 12 }}
																					/>
																				)}
																			</IconButton>
																		</Tooltip>
																	)}
																	{canDeleteSec && (
																		<Tooltip title="Delete sector (owner only — plans return to Unassigned)">
																			<IconButton
																				size="small"
																				onClick={() =>
																					handleDeleteSector(sec.id)
																				}
																				sx={{
																					p: 0.15,
																					color: "text.disabled",
																					"&:hover": { color: "error.main" },
																				}}
																			>
																				<DeleteIcon sx={{ fontSize: 12 }} />
																			</IconButton>
																		</Tooltip>
																	)}
																</Stack>
															</Stack>
															<Stack spacing={0.4}>
																{secPlans.length === 0 ? (
																	<Typography
																		variant="caption"
																		color="text.disabled"
																		sx={{ px: 0.5, fontSize: "0.68rem" }}
																	>
																		Drop a plan here or click + to add one
																	</Typography>
																) : (
																	(() => {
																		const bldgSig = (pl: BasePlanRecord) => {
																			const plats = ((pl.plan_data as any)
																				?.baseData?.platforms || []) as any[];
																			return plats
																				.map(
																					(x) =>
																						`${String(x?.buildingTicker || x?.ticker || "").toUpperCase()}:${Number(x?.amount || 0)}`,
																				)
																				.sort()
																				.join("|");
																		};
																		const fmtD = (v: number) => {
																			const sign = v >= 0 ? "+" : "-";
																			const a = Math.abs(v);
																			if (a >= 1_000_000)
																				return `${sign}$${(a / 1_000_000).toFixed(2)}M/d`;
																			if (a >= 1_000)
																				return `${sign}$${(a / 1_000).toFixed(1)}K/d`;
																			return `${sign}$${Math.round(a)}/d`;
																		};
																		const userLabelFor = (
																			pl: BasePlanRecord,
																		) => {
																			const ops = (
																				((pl.plan_data as any)
																					?.assignedOperators || []) as any[]
																			)
																				.map((o) =>
																					String(o?.name || "").trim(),
																				)
																				.filter(Boolean);
																			if (ops.length > 0) return ops.join(", ");
																			const mems = (pl.members || [])
																				.filter(
																					(m) =>
																						m.accountid !== pl.owner_accountid,
																				)
																				.map((m) =>
																					String(
																						m.displayname ||
																							m.username ||
																							m.companycode ||
																							"",
																					).trim(),
																				)
																				.filter(Boolean);
																			if (mems.length > 0)
																				return mems.join(", ");
																			return pl.owner_name || "Owner";
																		};
																		const grouped = new Map<
																			string,
																			BasePlanRecord[]
																		>();
																		for (const p of secPlans) {
																			const k = (
																				p.planet_natural_id ||
																				p.name ||
																				p.id
																			).toUpperCase();
																			const arr = grouped.get(k) || [];
																			arr.push(p);
																			grouped.set(k, arr);
																		}
																		return Array.from(grouped.entries()).map(
																			([planetKey, plansOnPlanet]) => {
																				const sigs = plansOnPlanet.map(bldgSig);
																				const allSame =
																					plansOnPlanet.length > 1 &&
																					sigs.every((s) => s === sigs[0]);
																				const planetProfit =
																					plansOnPlanet.reduce(
																						(sum, p) =>
																							sum +
																							(empireAnalytics.planMetricsMap.get(
																								p.id,
																							)?.dailyProfit ?? 0),
																						0,
																					);
																				return (
																					<Box
																						key={planetKey}
																						sx={{
																							px: 0.55,
																							py: 0.4,
																							borderRadius: 0.85,
																							border:
																								"1px solid rgba(148,163,184,0.16)",
																							bgcolor: "rgba(15,23,42,0.5)",
																						}}
																					>
																						{/* Planet header row */}
																						<Stack
																							direction="row"
																							spacing={0.4}
																							sx={{
																								alignItems: "center",
																								justifyContent: "space-between",
																								mb: 0.25,
																							}}
																						>
																							<Stack
																								direction="row"
																								spacing={0.35}
																								sx={{
																									alignItems: "center",
																									minWidth: 0,
																								}}
																							>
																								<Typography
																									variant="caption"
																									fontWeight={800}
																									noWrap
																									sx={{
																										fontSize: "0.80rem",
																										color: "#f8fafc",
																									}}
																								>
																									{planetKey}
																								</Typography>
																								<Typography
																									variant="caption"
																									color="text.secondary"
																									sx={{
																										fontSize: "0.68rem",
																										flexShrink: 0,
																									}}
																								>
																									({plansOnPlanet.length})
																								</Typography>
																							</Stack>
																							<Typography
																								variant="caption"
																								fontWeight={800}
																								sx={{
																									fontSize: "0.68rem",
																									color:
																										planetProfit >= 0
																											? "#4ade80"
																											: "#f87171",
																									fontVariantNumeric:
																										"tabular-nums",
																									flexShrink: 0,
																								}}
																							>
																								{fmtD(planetProfit)}
																							</Typography>
																						</Stack>
																						{/* Per-user sub-rows */}
																						<Stack
																							spacing={0.22}
																							sx={{
																								pl: 0.65,
																								borderLeft:
																									"1.5px solid rgba(148,163,184,0.22)",
																							}}
																						>
																							{plansOnPlanet.map((pl) => {
																								const profit =
																									empireAnalytics.planMetricsMap.get(
																										pl.id,
																									)?.dailyProfit ?? 0;
																								const isLive = Boolean(
																									(pl.plan_data as any)
																										?.isLiveSync,
																								);
																								const isExcluded = Boolean(
																									excludedPlanIds[pl.id],
																								);
																								const uName = userLabelFor(pl);
																								return (
																									<Stack
																										key={pl.id}
																										direction="row"
																										spacing={0.3}
																										onClick={() =>
																											navigate(
																												`/dashboard/base-planner/${pl.id}?share=false`,
																											)
																										}
																										sx={{
																											alignItems: "center",
																											justifyContent:
																												"space-between",
																											px: 0.35,
																											py: 0.2,
																											borderRadius: 0.5,
																											cursor: "pointer",
																											opacity: isExcluded
																												? 0.45
																												: 1,
																											"&:hover": {
																												bgcolor:
																													"rgba(167,139,250,0.14)",
																											},
																										}}
																									>
																										<Stack
																											direction="row"
																											spacing={0.3}
																											sx={{
																												alignItems: "center",
																												minWidth: 0,
																											}}
																										>
																											<Typography
																												variant="caption"
																												fontWeight={700}
																												noWrap
																												sx={{
																													fontSize: "0.75rem",
																													color: "#cbd5e1",
																												}}
																											>
																												{uName}
																											</Typography>
																											{isLive && (
																												<Chip
																													size="small"
																													color="success"
																													label="LIVE"
																													sx={{
																														height: 18,
																														fontSize: "0.62rem",
																														fontWeight: 800,
																														"& .MuiChip-label":
																															{ px: 0.55 },
																													}}
																												/>
																											)}
																											{plansOnPlanet.length >
																												1 && (
																												<Chip
																													size="small"
																													variant="outlined"
																													color={
																														allSame
																															? "info"
																															: "warning"
																													}
																													label={
																														allSame
																															? "SAME"
																															: "DIFF"
																													}
																													sx={{
																														height: 18,
																														fontSize: "0.62rem",
																														fontWeight: 800,
																														"& .MuiChip-label":
																															{ px: 0.55 },
																													}}
																												/>
																											)}
																										</Stack>
																										<Stack
																											direction="row"
																											spacing={0.2}
																											sx={{
																												alignItems: "center",
																												flexShrink: 0,
																											}}
																										>
																											<Typography
																												variant="caption"
																												fontWeight={700}
																												sx={{
																													fontSize: "0.68rem",
																													color:
																														profit >= 0
																															? "#86efac"
																															: "#fca5a5",
																													fontVariantNumeric:
																														"tabular-nums",
																												}}
																											>
																												{fmtD(profit)}
																											</Typography>
																											<IconButton
																												size="small"
																												onClick={(e) => {
																													e.stopPropagation();
																													togglePlanIncluded(
																														pl.id,
																													);
																												}}
																												sx={{
																													p: 0.1,
																													color: isExcluded
																														? "text.disabled"
																														: "text.secondary",
																												}}
																											>
																												{isExcluded ? (
																													<VisibilityOffIcon
																														sx={{
																															fontSize: 11,
																														}}
																													/>
																												) : (
																													<VisibilityIcon
																														sx={{
																															fontSize: 11,
																														}}
																													/>
																												)}
																											</IconButton>
																										</Stack>
																									</Stack>
																								);
																							})}
																						</Stack>
																					</Box>
																				);
																			},
																		);
																	})()
																)}
															</Stack>
														</Box>
													);
												})}
												{livePlans.length > 0 && (
													<Box
														sx={{
															mb: 0.6,
															p: 0.35,
															borderRadius: 1,
															opacity:
																sectorFocusId && sectorFocusId !== "__live__"
																	? 0.35
																	: 1,
															transition: "opacity 120ms ease",
															border:
																sectorFocusId === "__live__"
																	? "1.5px solid #22c55e"
																	: "1px solid rgba(34,197,94,0.22)",
															bgcolor:
																sectorFocusId === "__live__"
																	? "rgba(34,197,94,0.12)"
																	: "rgba(34,197,94,0.04)",
														}}
													>
														<Tooltip
															title={
																sectorFocusId === "__live__"
																	? "Showing only Live sector (click to show All Empire)"
																	: "Focus only Live sector"
															}
														>
															<Stack
																direction="row"
																spacing={0.5}
																alignItems="center"
																onClick={() =>
																	setSectorFocusId(
																		sectorFocusId === "__live__"
																			? null
																			: "__live__",
																	)
																}
																sx={{
																	px: 0.35,
																	py: 0.2,
																	mb: 0.25,
																	cursor: "pointer",
																}}
															>
																<Box
																	sx={{
																		width: 8,
																		height: 8,
																		borderRadius: "50%",
																		bgcolor: "#22c55e",
																		flexShrink: 0,
																	}}
																/>
																<Typography
																	variant="caption"
																	fontWeight={800}
																	noWrap
																	sx={{ fontSize: "0.75rem", color: "#4ade80" }}
																>
																	Live ({livePlans.length})
																</Typography>
															</Stack>
														</Tooltip>
														<Stack spacing={0.4}>
															{livePlans.map(renderPlanRow)}
														</Stack>
													</Box>
												)}
												{(unassignedPlans.length > 0 ||
													draggingPlanId !== null) && (
													<Box
														onDragOver={(e) => {
															if (!canEditEmpireChainSettings) return;
															e.preventDefault();
															e.dataTransfer.dropEffect = "move";
															if (dragOverSectorId !== "__unassigned__")
																setDragOverSectorId("__unassigned__");
														}}
														onDragLeave={(e) => {
															if (
																!e.currentTarget.contains(
																	e.relatedTarget as Node | null,
																)
															) {
																setDragOverSectorId((prev) =>
																	prev === "__unassigned__" ? null : prev,
																);
															}
														}}
														onDrop={(e) => {
															e.preventDefault();
															const pid =
																e.dataTransfer.getData("text/plain") ||
																draggingPlanId;
															setDragOverSectorId(null);
															setDraggingPlanId(null);
															if (pid && canEditEmpireChainSettings) {
																handleAssignPlanSector(pid, null);
															}
														}}
														sx={{
															mt: 0.25,
															p: 0.35,
															borderRadius: 1,
															border:
																dragOverSectorId === "__unassigned__"
																	? "1.5px dashed #94a3b8"
																	: "1px solid transparent",
															bgcolor:
																dragOverSectorId === "__unassigned__"
																	? "rgba(148,163,184,0.12)"
																	: "transparent",
														}}
													>
														<Typography
															variant="caption"
															fontWeight={800}
															color="text.secondary"
															sx={{
																px: 0.35,
																fontSize: "0.75rem",
																display: "block",
																mb: 0.25,
															}}
														>
															Unassigned ({unassignedPlans.length})
														</Typography>
														{unassignedPlans.length === 0 ? (
															<Typography
																variant="caption"
																color="text.disabled"
																sx={{ px: 0.5, fontSize: "0.68rem" }}
															>
																Drop here to remove from sector
															</Typography>
														) : (
															<Stack spacing={0.4}>
																{unassignedPlans.map(renderPlanRow)}
															</Stack>
														)}
													</Box>
												)}
											</>
										);
									})()
								)}
								{(plannerBootstrap?.shared_sectors || []).length > 0 && (
									<Box
										sx={{
											mt: 1,
											pt: 0.75,
											borderTop: "1px solid rgba(148,163,184,0.18)",
										}}
									>
										<Typography
											variant="caption"
											fontWeight={800}
											sx={{
												px: 0.35,
												fontSize: "0.68rem",
												letterSpacing: 0.5,
												color: "#a78bfa",
												display: "block",
												mb: 0.4,
											}}
										>
											SHARED SECTORS (
											{(plannerBootstrap?.shared_sectors || []).length})
										</Typography>
										{(plannerBootstrap?.shared_sectors || []).map((ss) => {
											const allKnown = [
												...(plannerBootstrap?.my_plans || []),
												...(plannerBootstrap?.others_plans || []),
											];
											const allowedSet = new Set(ss.planIds || []);
											for (const a of ((ss.sector as any)?.coopAssignments ||
												[]) as any[]) {
												if (a?.mode === "live" && a?.planId)
													allowedSet.add(a.planId);
											}
											const secPlans = allKnown.filter((p) =>
												allowedSet.has(p.id),
											);
											return (
												<Box
													key={`${ss.empire_id}:${ss.sector.id}`}
													sx={{
														mb: 0.6,
														p: 0.35,
														borderRadius: 1,
														opacity:
															(sharedSectorFocusKey &&
																sharedSectorFocusKey !==
																	`${ss.empire_id}:${ss.sector.id}`) ||
															Boolean(sectorFocusId)
																? 0.35
																: 1,
														transition: "opacity 120ms ease",
														border:
															sharedSectorFocusKey ===
															`${ss.empire_id}:${ss.sector.id}`
																? `1.5px solid ${ss.sector.color}`
																: `1px solid ${ss.sector.color}44`,
														bgcolor:
															sharedSectorFocusKey ===
															`${ss.empire_id}:${ss.sector.id}`
																? `${ss.sector.color}18`
																: `${ss.sector.color}0d`,
													}}
												>
													<Stack
														direction="row"
														alignItems="center"
														justifyContent="space-between"
														sx={{ px: 0.3, py: 0.15, mb: 0.25 }}
													>
														<Tooltip title="Click to open this shared sector in Chain Graph">
															<Stack
																direction="row"
																spacing={0.5}
																alignItems="center"
																onClick={() => {
																	const myMem = (ss.sector.members || []).find(
																		(m) => m.accountid === currentUserId,
																	);
																	if (myMem?.status === "pending") return;
																	const key = `${ss.empire_id}:${ss.sector.id}`;
																	setSharedSectorFocusKey((prev) =>
																		prev === key ? null : key,
																	);
																	setSectorFocusId(null);
																	setPlanTab("chainGraph");
																}}
																sx={{ minWidth: 0, cursor: "pointer" }}
															>
																<Box
																	sx={{
																		width: 7,
																		height: 7,
																		borderRadius: "50%",
																		bgcolor: ss.sector.color,
																		flexShrink: 0,
																	}}
																/>
																<Typography
																	variant="caption"
																	fontWeight={800}
																	noWrap
																	sx={{
																		fontSize: "0.75rem",
																		color: ss.sector.color,
																	}}
																>
																	{ss.sector.name} ({secPlans.length}
																	{(() => {
																		const visibleIds = new Set(
																			secPlans.map((p) => p.id),
																		);
																		const lockedCount = (
																			ss.lockedPlans || []
																		).filter(
																			(lp) =>
																				!visibleIds.has(
																					String(lp.id || "").replace(
																						/^locked:/,
																						"",
																					),
																				),
																		).length;
																		return lockedCount > 0
																			? `+${lockedCount}🔒`
																			: "";
																	})()}
																	)
																</Typography>
															</Stack>
														</Tooltip>
														<Stack
															direction="row"
															spacing={0.25}
															alignItems="center"
														>
															{(() => {
																const myMem = (ss.sector.members || []).find(
																	(m) => m.accountid === currentUserId,
																);
																const isPendingInvite =
																	myMem?.status === "pending";
																return (
																	<Chip
																		size="small"
																		color={isPendingInvite ? "info" : "default"}
																		label={
																			isPendingInvite
																				? "INVITE"
																				: ss.role.toUpperCase()
																		}
																		sx={{
																			height: 18,
																			fontSize: "0.62rem",
																			fontWeight: 800,
																			"& .MuiChip-label": { px: 0.55 },
																		}}
																	/>
																);
															})()}
															<Tooltip
																title={`Sector settings & collaborators (${ss.role})`}
															>
																<IconButton
																	size="small"
																	onClick={() =>
																		setSectorSettingsId(ss.sector.id)
																	}
																	sx={{ p: 0.15, color: "#a78bfa" }}
																>
																	<GroupIcon sx={{ fontSize: 12 }} />
																</IconButton>
															</Tooltip>
														</Stack>
													</Stack>
													{(() => {
														const myMem = (ss.sector.members || []).find(
															(m) => m.accountid === currentUserId,
														);
														if (myMem?.status === "pending") {
															return (
																<Stack
																	direction="row"
																	spacing={0.4}
																	sx={{
																		px: 0.35,
																		py: 0.3,
																		alignItems: "center",
																		justifyContent: "space-between",
																	}}
																>
																	<Typography
																		variant="caption"
																		color="info.light"
																		sx={{
																			fontSize: "0.68rem",
																			fontWeight: 700,
																		}}
																	>
																		Accept sector invite?
																	</Typography>
																	<Stack direction="row" spacing={0.3}>
																		<Button
																			size="small"
																			variant="contained"
																			color="success"
																			onClick={() => {
																				void respondSectorInviteApi(
																					ss.empire_id,
																					ss.sector.id,
																					"accept",
																				)
																					.then(() => refreshPlannerBootstrap())
																					.catch(() => {});
																			}}
																			sx={{
																				minWidth: 0,
																				py: 0.1,
																				px: 0.5,
																				fontSize: "0.62rem",
																				fontWeight: 800,
																				textTransform: "none",
																			}}
																		>
																			Accept
																		</Button>
																		<Button
																			size="small"
																			variant="outlined"
																			color="error"
																			onClick={() => {
																				void respondSectorInviteApi(
																					ss.empire_id,
																					ss.sector.id,
																					"reject",
																				)
																					.then(() => refreshPlannerBootstrap())
																					.catch(() => {});
																			}}
																			sx={{
																				minWidth: 0,
																				py: 0.1,
																				px: 0.5,
																				fontSize: "0.62rem",
																				fontWeight: 800,
																				textTransform: "none",
																			}}
																		>
																			Reject
																		</Button>
																	</Stack>
																</Stack>
															);
														}
														const mySlots = (
															((ss.sector as any)?.coopAssignments ||
																[]) as any[]
														).filter(
															(c) =>
																c?.mode === "slot" &&
																c?.status === "pending" &&
																c?.targetAccountId === currentUserId,
														);
														return (
															<Stack spacing={0.35}>
																{secPlans.length === 0 &&
																(ss.lockedPlans?.length || 0) === 0 &&
																mySlots.length === 0 ? (
																	<Typography
																		variant="caption"
																		color="text.disabled"
																		sx={{ px: 0.5, fontSize: "0.68rem" }}
																	>
																		No plans visible to you in this sector.
																	</Typography>
																) : (
																	<>
																		{(() => {
																			const bldgSig = (pl: BasePlanRecord) => {
																				const plats = ((pl.plan_data as any)
																					?.baseData?.platforms || []) as any[];
																				return plats
																					.map(
																						(x) =>
																							`${String(x?.buildingTicker || x?.ticker || "").toUpperCase()}:${Number(x?.amount || 0)}`,
																					)
																					.sort()
																					.join("|");
																			};
																			const sigById = new Map(
																				secPlans.map((p) => [p.id, bldgSig(p)]),
																			);
																			const byPlanet = new Map<
																				string,
																				BasePlanRecord[]
																			>();
																			for (const p of secPlans) {
																				const key = (
																					p.planet_natural_id || p.id
																				).toUpperCase();
																				const arr = byPlanet.get(key) || [];
																				arr.push(p);
																				byPlanet.set(key, arr);
																			}
																			return secPlans.map((sp) => {
																				const pKey = (
																					sp.planet_natural_id || sp.id
																				).toUpperCase();
																				const peers = byPlanet.get(pKey) || [];
																				const isLive = Boolean(
																					(sp.plan_data as any)?.isLiveSync,
																				);
																				const mySig = sigById.get(sp.id) || "";
																				const diffState =
																					peers.length > 1
																						? peers.every(
																								(peer) =>
																									(sigById.get(peer.id) ||
																										"") === mySig,
																							)
																							? "same"
																							: "diff"
																						: null;
																				return (
																					<Box
																						key={sp.id}
																						onClick={() =>
																							navigate(
																								`/dashboard/base-planner/${sp.id}?share=false`,
																							)
																						}
																						sx={{
																							px: 0.6,
																							py: 0.4,
																							borderRadius: 0.75,
																							cursor: "pointer",
																							border:
																								"1px solid rgba(148,163,184,0.16)",
																							bgcolor: "rgba(255,255,255,0.02)",
																							"&:hover": {
																								bgcolor:
																									"rgba(167,139,250,0.14)",
																								borderColor: ss.sector.color,
																							},
																						}}
																					>
																						<Stack
																							direction="row"
																							spacing={0.4}
																							sx={{
																								alignItems: "center",
																								justifyContent: "space-between",
																							}}
																						>
																							<Typography
																								variant="caption"
																								fontWeight={700}
																								noWrap
																								sx={{
																									fontSize: "0.80rem",
																									minWidth: 0,
																								}}
																							>
																								{sp.name}
																							</Typography>
																							<Stack
																								direction="row"
																								spacing={0.25}
																								sx={{
																									flexShrink: 0,
																									alignItems: "center",
																								}}
																							>
																								{isLive && (
																									<Chip
																										size="small"
																										color="success"
																										label="LIVE"
																										sx={{
																											height: 18,
																											fontSize: "0.62rem",
																											fontWeight: 800,
																											"& .MuiChip-label": {
																												px: 0.55,
																											},
																										}}
																									/>
																								)}
																								{diffState && (
																									<Chip
																										size="small"
																										variant="outlined"
																										color={
																											diffState === "same"
																												? "info"
																												: "warning"
																										}
																										label={diffState.toUpperCase()}
																										sx={{
																											height: 19,
																											fontSize: "0.62rem",
																											fontWeight: 800,
																											"& .MuiChip-label": {
																												px: 0.35,
																											},
																										}}
																									/>
																								)}
																							</Stack>
																						</Stack>
																						<Typography
																							variant="caption"
																							color="text.secondary"
																							noWrap
																							sx={{
																								fontSize: "0.68rem",
																								display: "block",
																							}}
																						>
																							{sp.owner_name || "Owner"} ·{" "}
																							{sp.planet_natural_id || ""} ·{" "}
																							{sp.role}
																						</Typography>
																					</Box>
																				);
																			});
																		})()}
																		{(ss.lockedPlans || [])
																			.filter(
																				(lp) =>
																					!secPlans.some(
																						(p) =>
																							p.id ===
																							String(lp.id || "").replace(
																								/^locked:/,
																								"",
																							),
																					),
																			)
																			.map((lp) => (
																				<Box
																					key={`locked-${lp.id}`}
																					sx={{
																						px: 0.6,
																						py: 0.35,
																						borderRadius: 0.75,
																						opacity: 0.55,
																						border:
																							"1px dashed rgba(148,163,184,0.22)",
																						bgcolor: "rgba(15,23,42,0.35)",
																						cursor: "not-allowed",
																					}}
																				>
																					<Typography
																						variant="caption"
																						fontWeight={700}
																						noWrap
																						sx={{
																							fontSize: "0.75rem",
																							display: "block",
																							color: "text.secondary",
																						}}
																					>
																						🔒 {lp.name}
																					</Typography>
																					<Typography
																						variant="caption"
																						color="text.disabled"
																						noWrap
																						sx={{
																							fontSize: "0.68rem",
																							display: "block",
																						}}
																					>
																						{lp.builder_name}{" "}
																						{lp.planet_natural_id
																							? `· ${lp.planet_natural_id}`
																							: ""}{" "}
																						· no access
																					</Typography>
																				</Box>
																			))}
																		{mySlots.map((sl) => (
																			<Box
																				key={`slot-${sl.id}`}
																				onClick={() => {
																					const key = `${ss.empire_id}:${ss.sector.id}`;
																					setSharedSectorFocusKey(key);
																					setSectorFocusId(null);
																					setPlanTab("chainGuide");
																				}}
																				sx={{
																					px: 0.6,
																					py: 0.35,
																					borderRadius: 0.75,
																					cursor: "pointer",
																					border:
																						"1px dashed rgba(56,189,248,0.45)",
																					bgcolor: "rgba(56,189,248,0.08)",
																					"&:hover": { borderColor: "#38bdf8" },
																				}}
																			>
																				<Stack
																					direction="row"
																					spacing={0.35}
																					sx={{
																						alignItems: "center",
																						justifyContent: "space-between",
																					}}
																				>
																					<Typography
																						variant="caption"
																						fontWeight={800}
																						noWrap
																						sx={{
																							fontSize: "0.75rem",
																							color: "#7dd3fc",
																						}}
																					>
																						Slot: {sl.ticker} ({sl.amount}×{" "}
																						{sl.building})
																					</Typography>
																					<Chip
																						size="small"
																						color="info"
																						label="LINK"
																						sx={{
																							height: 19,
																							fontSize: "0.62rem",
																							fontWeight: 800,
																							"& .MuiChip-label": { px: 0.35 },
																						}}
																					/>
																				</Stack>
																				<Typography
																					variant="caption"
																					color="text.secondary"
																					noWrap
																					sx={{
																						fontSize: "0.68rem",
																						display: "block",
																					}}
																				>
																					Click to open Chain Guide &amp; link
																					live
																				</Typography>
																			</Box>
																		))}
																	</>
																)}
															</Stack>
														);
													})()}
												</Box>
											);
										})}
									</Box>
								)}
								{(() => {
									const shownInEmpireIds = new Set([
										...empirePlans.map((p) => p.id),
										...sectors.flatMap((s) =>
											(((s as any).coopAssignments || []) as any[])
												.filter((a) => a?.mode === "live" && a?.planId)
												.map((a) => a.planId),
										),
									]);
									const shownInSharedSectorIds = new Set(
										(plannerBootstrap?.shared_sectors || []).flatMap((ss) => [
											...(ss.planIds || []),
											...(((ss.sector as any)?.coopAssignments || []) as any[])
												.filter((a) => a?.mode === "live" && a?.planId)
												.map((a) => a.planId),
										]),
									);
									const standaloneSharedPlans = (
										plannerBootstrap?.others_plans || []
									).filter(
										(p) =>
											!shownInEmpireIds.has(p.id) &&
											!shownInSharedSectorIds.has(p.id),
									);
									if (standaloneSharedPlans.length === 0) return null;
									return (
										<Box
											sx={{
												mt: 1,
												pt: 0.75,
												borderTop: "1px solid rgba(148,163,184,0.18)",
											}}
										>
											<Typography
												variant="caption"
												fontWeight={800}
												sx={{
													px: 0.35,
													fontSize: "0.68rem",
													letterSpacing: 0.5,
													color: "#38bdf8",
													display: "block",
													mb: 0.4,
												}}
											>
												SHARED PLANS ({standaloneSharedPlans.length})
											</Typography>
											<Stack spacing={0.35}>
												{standaloneSharedPlans.map((sp) => (
													<Box
														key={sp.id}
														onClick={() =>
															navigate(
																`/dashboard/base-planner/${sp.id}?share=false`,
															)
														}
														sx={{
															px: 0.6,
															py: 0.4,
															borderRadius: 0.75,
															cursor: "pointer",
															border: "1px solid rgba(56,189,248,0.22)",
															bgcolor: "rgba(56,189,248,0.06)",
															"&:hover": {
																bgcolor: "rgba(56,189,248,0.14)",
																borderColor: "#38bdf8",
															},
														}}
													>
														<Box
															sx={{
																display: "flex",
																justifyContent: "space-between",
																alignItems: "center",
																gap: 0.4,
															}}
														>
															<Typography
																variant="caption"
																fontWeight={700}
																noWrap
																sx={{
																	fontSize: "0.80rem",
																	flex: 1,
																	minWidth: 0,
																}}
															>
																{sp.name}
															</Typography>
															<Chip
																size="small"
																label={sp.role.toUpperCase()}
																sx={{
																	height: 19,
																	fontSize: "0.62rem",
																	fontWeight: 800,
																	"& .MuiChip-label": { px: 0.4 },
																}}
															/>
														</Box>
														<Typography
															variant="caption"
															color="text.secondary"
															noWrap
															sx={{ fontSize: "0.68rem", display: "block" }}
														>
															{sp.planet_natural_id || ""}
															{sp.owner_name ? ` · by ${sp.owner_name}` : ""}
														</Typography>
													</Box>
												))}
											</Stack>
										</Box>
									);
								})()}
							</Stack>
							<Divider />
							<Stack data-tour-id="tour-new-plan-btn" spacing={0.6}>
								{selectedEmpire && selectedEmpire.role !== "viewer" && (
									<Button
										size="small"
										variant="contained"
										fullWidth
										startIcon={<AddIcon sx={{ fontSize: 15 }} />}
										onClick={() => {
											setPreselectedPlanet(null);
											setCreatePlanOpen(true);
										}}
										sx={{ fontSize: "0.80rem", fontWeight: 700, py: 0.45 }}
									>
										New Base Plan
									</Button>
								)}
								<Button
									size="small"
									variant="outlined"
									fullWidth
									startIcon={<SwapHorizIcon sx={{ fontSize: 15 }} />}
									onClick={() => setImportExportOpen(true)}
									sx={{ fontSize: "0.80rem", fontWeight: 700, py: 0.45 }}
								>
									Import / Export
								</Button>
							</Stack>
						</>
					)}
				</Paper>
			)}

			{/* RIGHT MAIN CONTENT */}
			<Box
				sx={{
					minWidth: 0,
					height: { md: "calc(100vh - 28px)" },
					display: "flex",
					flexDirection: "column",
				}}
			>
				{isPlannerLoading && !plannerBootstrap ? (
					<Box sx={{ display: "flex", justifyContent: "center", py: 8 }}>
						<CircularProgress />
					</Box>
				) : (
					<>
						{!selectedEmpire && (
							<Paper
								variant="outlined"
								sx={{
									p: 4,
									mb: 2,
									textAlign: "center",
									bgcolor: "rgba(14, 14, 30, 0.72)",
								}}
							>
								<Typography variant="h6" fontWeight={700} gutterBottom>
									Welcome to the Empire & Base Planner
								</Typography>
								<Typography
									variant="body2"
									color="text.secondary"
									sx={{ mb: 2, maxWidth: 520, mx: "auto" }}
								>
									Create an Empire to group your planetary base plans, track net
									Empire material flows, configure a Home Base for jump
									distances, and invite collaborators.
								</Typography>
								<Button
									variant="contained"
									startIcon={<AddIcon />}
									onClick={() => {
										setEditingEmpire(null);
										setEmpireModalOpen(true);
									}}
								>
									Create Your First Empire
								</Button>
							</Paper>
						)}

						{/* Aggregated Empire KPIs */}
						{selectedEmpire && myPlans.length > 0 && (
							<Box
								sx={{
									display: "flex",
									alignItems: "stretch",
									gap: 1.25,
									mb: 1.5,
									flexShrink: 0,
								}}
							>
								{sidebarCollapsed && (
									<Tooltip title="Expand Empire Sidebar">
										<Paper
											variant="outlined"
											onClick={() => setSidebarCollapsed(false)}
											sx={{
												px: 0.65,
												display: "flex",
												flexDirection: "column",
												alignItems: "center",
												justifyContent: "center",
												gap: 0.35,
												cursor: "pointer",
												bgcolor: "rgba(14, 14, 30, 0.72)",
												flexShrink: 0,
												"&:hover": {
													bgcolor: "rgba(123,104,238,0.16)",
													borderColor: "primary.main",
												},
											}}
										>
											<ChevronRightIcon fontSize="small" />
											<Typography
												variant="caption"
												fontWeight={800}
												sx={{
													fontSize: "0.68rem",
													letterSpacing: 0.4,
													color: "text.secondary",
													textTransform: "uppercase",
													lineHeight: 1,
												}}
											>
												Plans
											</Typography>
										</Paper>
									</Tooltip>
								)}
								<Grid
									data-tour-id="tour-kpi-cards"
									container
									spacing={1.25}
									sx={{ flex: 1, minWidth: 0 }}
								>
									{(() => {
										const evals = empireAnalytics.evaluatedPlans || [];
										const totalGross = evals.reduce(
											(s, e) => s + (Number(e.grossDailyProfit) || 0),
											0,
										);
										const totalRepair = evals.reduce(
											(s, e) => s + (Number(e.dailyRepairCost) || 0),
											0,
										);
										const totalExpense = evals.reduce(
											(s, e) => s + (Number((e as any).workforceCost) || 0),
											0,
										);
										const matVals = (empireAnalytics.netIOList || [])
											.map((m) => ({
												ticker: m.ticker,
												val: (Number(m.net) || 0) * empireGetPrice(m.ticker),
											}))
											.filter((m) => Math.abs(m.val) > 1);
										const netSupply = matVals
											.filter((m) => m.val < 0)
											.reduce((s, m) => s + m.val, 0);
										const totalUsedArea = evals.reduce(
											(s, e) => s + (Number(e.usedArea) || 0),
											0,
										);
										const totalPermitArea = evals.reduce(
											(s, e) => s + (Number(e.permitArea) || 0),
											0,
										);
										const roiDays =
											empireAnalytics.totalProfit > 0
												? empireAnalytics.totalCapEx /
													empireAnalytics.totalProfit
												: 0;
										const areaPct =
											totalPermitArea > 0
												? Math.round((totalUsedArea / totalPermitArea) * 100)
												: 0;
										const PROFIT_COLOR = "#22c55e";
										const EXPENSE_COLOR = "#ef4444";
										type Seg = {
											key: string;
											label: string;
											value: number;
											color: string;
										};
										const segments: Seg[] = (() => {
											if (kpiFinancialMode === "mats") {
												const pos = matVals
													.filter((m) => m.val > 0)
													.sort((a, b) => b.val - a.val);
												const neg = matVals
													.filter((m) => m.val < 0)
													.sort((a, b) => a.val - b.val);
												return [
													...pos.map((m) => ({
														key: `p-${m.ticker}`,
														label: m.ticker,
														value: m.val,
														color: PROFIT_COLOR,
													})),
													...neg.map((m) => ({
														key: `n-${m.ticker}`,
														label: `${m.ticker} (Supply)`,
														value: m.val,
														color: EXPENSE_COLOR,
													})),
												];
											}
											const pos = [...evals]
												.filter((e) => (Number(e.grossDailyProfit) || 0) > 0)
												.sort(
													(a, b) =>
														(Number(b.grossDailyProfit) || 0) -
														(Number(a.grossDailyProfit) || 0),
												)
												.map((e) => ({
													key: `bp-${e.plan.id}`,
													label: e.plan.name,
													value: Number(e.grossDailyProfit) || 0,
													color: PROFIT_COLOR,
												}));
											const expSegs = [...evals]
												.filter(
													(e) => (Number((e as any).workforceCost) || 0) > 0,
												)
												.sort(
													(a, b) =>
														(Number((b as any).workforceCost) || 0) -
														(Number((a as any).workforceCost) || 0),
												)
												.map((e) => ({
													key: `be-${e.plan.id}`,
													label: `${e.plan.name} (WF)`,
													value: -(Number((e as any).workforceCost) || 0),
													color: EXPENSE_COLOR,
												}));
											const repSegs = [...evals]
												.filter((e) => (Number(e.dailyRepairCost) || 0) > 0)
												.sort(
													(a, b) =>
														(Number(b.dailyRepairCost) || 0) -
														(Number(a.dailyRepairCost) || 0),
												)
												.map((e) => ({
													key: `br-${e.plan.id}`,
													label: `${e.plan.name} (Repair)`,
													value: -(Number(e.dailyRepairCost) || 0),
													color: EXPENSE_COLOR,
												}));
											return [...pos, ...expSegs, ...repSegs];
										})();
										const segTotal = Math.max(
											1,
											segments.reduce((s, x) => s + Math.abs(x.value), 0),
										);
										return (
											<>
												<Grid size={{ xs: 12, md: 4 }}>
													<Card
														variant="outlined"
														sx={{ bgcolor: "rgba(14, 14, 30, 0.72)" }}
													>
														<CardContent
															sx={{
																py: 0.9,
																px: 1.5,
																"&:last-child": { pb: 0.9 },
															}}
														>
															<Stack
																direction="row"
																sx={{
																	alignItems: "center",
																	justifyContent: "space-between",
																}}
															>
																<Typography
																	variant="caption"
																	color="text.secondary"
																	sx={{
																		fontSize: "0.74rem",
																		fontWeight: 700,
																		textTransform: "uppercase",
																	}}
																>
																	Daily Financial
																</Typography>
																<Stack direction="row" spacing={0.25}>
																	{(["mats", "bases"] as const).map((m) => (
																		<Chip
																			key={m}
																			size="small"
																			label={m === "mats" ? "Mats" : "Bases"}
																			onClick={() => setKpiFinancialMode(m)}
																			variant={
																				kpiFinancialMode === m
																					? "filled"
																					: "outlined"
																			}
																			color={
																				kpiFinancialMode === m
																					? "primary"
																					: "default"
																			}
																			sx={{
																				height: 18,
																				fontSize: "0.6rem",
																				fontWeight: 800,
																				cursor: "pointer",
																				"& .MuiChip-label": { px: 0.55 },
																			}}
																		/>
																	))}
																</Stack>
															</Stack>
															<Typography
																variant="h6"
																fontWeight={800}
																sx={{
																	fontVariantNumeric: "tabular-nums",
																	lineHeight: 1.25,
																}}
																color={
																	empireAnalytics.totalProfit >= 0
																		? "success.main"
																		: "error.main"
																}
															>
																{empireAnalytics.totalProfit >= 0 ? "+" : "-"}$
																{formatCurrency(
																	Math.abs(empireAnalytics.totalProfit),
																)}
																/d
															</Typography>
															{/* Interactive per-item segmented bar (each base or material is its own hoverable segment) */}
															<Box
																sx={{
																	display: "flex",
																	height: 9,
																	borderRadius: 1,
																	overflow: "hidden",
																	bgcolor: "rgba(255,255,255,0.06)",
																	my: 0.45,
																	gap: "1px",
																}}
															>
																{segments.map((seg) => (
																	<Tooltip
																		key={seg.key}
																		arrow
																		title={`${seg.label}: ${seg.value >= 0 ? "+" : "-"}$${formatCurrency(Math.abs(seg.value))}/d`}
																	>
																		<Box
																			sx={{
																				width: `${Math.max(1.5, (Math.abs(seg.value) / segTotal) * 100)}%`,
																				bgcolor: seg.color,
																				cursor: "pointer",
																				transition: "filter 120ms",
																				"&:hover": {
																					filter: "brightness(1.3)",
																				},
																			}}
																		/>
																	</Tooltip>
																))}
															</Box>
															<Stack
																direction="row"
																spacing={0.75}
																flexWrap="wrap"
																useFlexGap
															>
																<Typography
																	variant="caption"
																	color="success.light"
																	sx={{
																		fontSize: "0.66rem",
																		fontVariantNumeric: "tabular-nums",
																	}}
																>
																	Gross ${formatCurrency(totalGross)}
																</Typography>
																<Typography
																	variant="caption"
																	color="error.light"
																	sx={{
																		fontSize: "0.66rem",
																		fontVariantNumeric: "tabular-nums",
																	}}
																>
																	Exp -${formatCurrency(totalExpense)}
																</Typography>
																<Typography
																	variant="caption"
																	color="warning.light"
																	sx={{
																		fontSize: "0.66rem",
																		fontVariantNumeric: "tabular-nums",
																	}}
																>
																	Rep -${formatCurrency(totalRepair)}
																</Typography>
																<Typography
																	variant="caption"
																	color={
																		netSupply >= 0
																			? "info.light"
																			: "error.light"
																	}
																	sx={{
																		fontSize: "0.66rem",
																		fontVariantNumeric: "tabular-nums",
																	}}
																>
																	{netSupply >= 0
																		? `Supply +$${formatCurrency(netSupply)}`
																		: `Cons -$${formatCurrency(Math.abs(netSupply))}`}
																</Typography>
															</Stack>
														</CardContent>
													</Card>
												</Grid>
												<Grid size={{ xs: 12, md: 4 }}>
													<Card
														variant="outlined"
														sx={{ bgcolor: "rgba(14, 14, 30, 0.72)" }}
													>
														<CardContent
															sx={{
																py: 0.9,
																px: 1.5,
																"&:last-child": { pb: 0.9 },
															}}
														>
															<Typography
																variant="caption"
																color="text.secondary"
																sx={{
																	fontSize: "0.74rem",
																	fontWeight: 700,
																	textTransform: "uppercase",
																}}
															>
																Total CapEx
															</Typography>
															<Typography
																variant="h6"
																fontWeight={800}
																sx={{
																	fontVariantNumeric: "tabular-nums",
																	lineHeight: 1.25,
																}}
															>
																${formatCurrency(empireAnalytics.totalCapEx)}
															</Typography>
															<Typography
																variant="caption"
																color="text.secondary"
																sx={{
																	fontSize: "0.68rem",
																	fontVariantNumeric: "tabular-nums",
																}}
															>
																{roiDays > 0
																	? `Payback ${roiDays.toFixed(1)}d`
																	: "No positive ROI"}{" "}
																· {evals.length} base
																{evals.length === 1 ? "" : "s"}
															</Typography>
														</CardContent>
													</Card>
												</Grid>
												<Grid size={{ xs: 12, md: 4 }}>
													<Card
														variant="outlined"
														sx={{ bgcolor: "rgba(14, 14, 30, 0.72)" }}
													>
														<CardContent
															sx={{
																py: 0.9,
																px: 1.5,
																"&:last-child": { pb: 0.9 },
															}}
														>
															<Typography
																variant="caption"
																color="text.secondary"
																sx={{
																	fontSize: "0.74rem",
																	fontWeight: 700,
																	textTransform: "uppercase",
																}}
															>
																Buildings / Workforce
															</Typography>
															<Typography
																variant="h6"
																fontWeight={800}
																sx={{
																	fontVariantNumeric: "tabular-nums",
																	lineHeight: 1.25,
																}}
															>
																{empireAnalytics.totalBuildings} /{" "}
																{empireAnalytics.totalWorkers.toLocaleString()}
															</Typography>
															<Typography
																variant="caption"
																color="text.secondary"
																sx={{
																	fontSize: "0.68rem",
																	fontVariantNumeric: "tabular-nums",
																}}
															>
																Area{" "}
																{Math.round(totalUsedArea).toLocaleString()} /{" "}
																{Math.round(totalPermitArea).toLocaleString()} (
																{areaPct}%)
															</Typography>
														</CardContent>
													</Card>
												</Grid>
											</>
										);
									})()}
								</Grid>
							</Box>
						)}

						<Divider sx={{ mb: 0.75 }} />

						{/* Sector Focus Strip — only shown when sidebar is collapsed so it doesn't duplicate the sidebar */}
						{sidebarCollapsed && (sectors.length > 0 || livePlanCount > 0) && (
							<Box
								sx={{
									display: "flex",
									flexWrap: "wrap",
									alignItems: "center",
									gap: 0.5,
									mb: 0.75,
									flexShrink: 0,
								}}
							>
								<Typography
									variant="caption"
									fontWeight={800}
									color="text.secondary"
									sx={{ fontSize: "0.75rem", mr: 0.25 }}
								>
									SECTOR:
								</Typography>
								<Chip
									size="small"
									label={`All Empire (${myPlans.length})`}
									color={!sectorFocusId ? "primary" : "default"}
									variant={!sectorFocusId ? "filled" : "outlined"}
									onClick={() => setSectorFocusId(null)}
									sx={{
										height: 21,
										fontSize: "0.75rem",
										fontWeight: 700,
										cursor: "pointer",
									}}
								/>
								{livePlanCount > 0 && (
									<Chip
										size="small"
										label={`● Live (${livePlanCount})`}
										color={sectorFocusId === "__live__" ? "success" : "default"}
										variant={
											sectorFocusId === "__live__" ? "filled" : "outlined"
										}
										onClick={() =>
											setSectorFocusId(
												sectorFocusId === "__live__" ? null : "__live__",
											)
										}
										sx={{
											height: 21,
											fontSize: "0.75rem",
											fontWeight: 700,
											cursor: "pointer",
											borderColor: "rgba(34,197,94,0.45)",
											color:
												sectorFocusId === "__live__" ? "#07110b" : "#4ade80",
										}}
									/>
								)}
								{sectors.map((sec) => {
									const isFocused = sectorFocusId === sec.id;
									const ownCnt = myPlans.filter(
										(p) => planSectors[p.id] === sec.id,
									).length;
									const linkedSet = new Set<string>();
									for (const a of ((sec as any).coopAssignments ||
										[]) as any[]) {
										if (
											a?.mode === "live" &&
											a?.planId &&
											!myPlans.some(
												(mp) =>
													mp.id === a.planId && planSectors[mp.id] === sec.id,
											)
										) {
											linkedSet.add(a.planId);
										}
									}
									for (const a of guideCoopBySector[sec.id] || []) {
										if (
											a.mode === "live" &&
											a.planId &&
											!myPlans.some(
												(mp) =>
													mp.id === a.planId && planSectors[mp.id] === sec.id,
											)
										) {
											linkedSet.add(a.planId);
										}
									}
									const linkedCnt = linkedSet.size;
									return (
										<Chip
											key={sec.id}
											size="small"
											label={`${sec.name} (${ownCnt}${linkedCnt > 0 ? `+${linkedCnt}` : ""})`}
											variant={isFocused ? "filled" : "outlined"}
											onClick={() =>
												setSectorFocusId(isFocused ? null : sec.id)
											}
											sx={{
												height: 21,
												fontSize: "0.75rem",
												fontWeight: 700,
												cursor: "pointer",
												borderColor: sec.color,
												color: isFocused ? "#070912" : sec.color,
												bgcolor: isFocused ? sec.color : "transparent",
											}}
										/>
									);
								})}
								{(() => {
									const validSecIds = new Set(sectors.map((s) => s.id));
									const unCnt = myPlans.filter(
										(p) =>
											!Boolean((p.plan_data as any)?.isLiveSync) &&
											(!planSectors[p.id] ||
												!validSecIds.has(planSectors[p.id])),
									).length;
									if (unCnt === 0) return null;
									return (
										<Chip
											size="small"
											label={`Unassigned (${unCnt})`}
											color={
												sectorFocusId === "__unassigned__"
													? "default"
													: "default"
											}
											variant={
												sectorFocusId === "__unassigned__"
													? "filled"
													: "outlined"
											}
											onClick={() =>
												setSectorFocusId(
													sectorFocusId === "__unassigned__"
														? null
														: "__unassigned__",
												)
											}
											sx={{
												height: 21,
												fontSize: "0.75rem",
												fontWeight: 700,
												cursor: "pointer",
											}}
										/>
									);
								})()}
							</Box>
						)}

						{/* Empire Navigation Tabs */}
						<Stack
							data-tour-id="tour-tabs"
							direction={{ xs: "column", sm: "row" }}
							justifyContent="space-between"
							alignItems={{ xs: "flex-start", sm: "center" }}
							sx={{ mb: 1, minWidth: 0, flexShrink: 0 }}
						>
							<Tabs
								value={planTab}
								onChange={(_, v) => setPlanTab(v)}
								centered
								sx={{
									flex: 1,
									minHeight: 32,
									maxWidth: "100%",
									"& .MuiTabs-flexContainer": { justifyContent: "center" },
									"& .MuiTab-root": {
										minHeight: 32,
										py: 0.4,
										px: 1.25,
										fontSize: "0.78rem",
										fontWeight: 700,
									},
								}}
							>
								<Tab
									value="production"
									label={`Material Summary (${empireProductionAnalysis.materials.length})`}
								/>
								<Tab value="chainGraph" label="Chain Graph" />
								{hasSelectedSectorForGuide && (
									<Tab value="chainGuide" label="Chain Guide" />
								)}
								<Tab value="market" label="Market Analysis" />
								<Tab value="others" label={`Shared (${othersPlans.length})`} />
							</Tabs>

							{planTab === "others" && selectedEmpireId && (
								<FormControlLabel
									control={
										<Switch
											size="small"
											checked={showAllEmpiresOthers}
											onChange={(e) =>
												setShowAllEmpiresOthers(e.target.checked)
											}
										/>
									}
									label="Show shared plans from all empires"
								/>
							)}
						</Stack>

						<Box
							sx={{
								flex: 1,
								minHeight: 0,
								display: "flex",
								flexDirection: "column",
								overflowY:
									planTab === "production" || planTab === "chainGraph"
										? "hidden"
										: "auto",
							}}
						>
							{planTab === "production" && (
								<EmpireProductionTab
									analysis={empireProductionAnalysis}
									dailyRepairCost={(
										empireAnalytics.evaluatedPlans || []
									).reduce((s, e) => s + (Number(e.dailyRepairCost) || 0), 0)}
									getCategory={(tkr) => {
										const m = (staticData?.materials || []).find(
											(x: any) => (x.ticker || x.Ticker) === tkr,
										);
										return (
											m?.category ||
											m?.category_name ||
											m?.CategoryName ||
											"other"
										);
									}}
								/>
							)}
							{planTab === "supply" && (
								<EmpireSupplyTab
									empireName={selectedEmpire?.name || "Empire"}
									cxCode={overviewCx}
									analysis={empireSupplyAnalysis}
									onOpenChainGraph={() => setPlanTab("chainGraph")}
								/>
							)}
							{planTab === "chainGraph" &&
								(() => {
									const focusedShared = sharedSectorFocusKey
										? (plannerBootstrap?.shared_sectors || []).find(
												(ss) =>
													`${ss.empire_id}:${ss.sector.id}` ===
													sharedSectorFocusKey,
											) || null
										: null;
									const activeGraphEmpireId = focusedShared
										? focusedShared.empire_id
										: selectedEmpire?.id || null;
									const activeGraphSectorIds = focusedShared
										? [focusedShared.sector.id]
										: sectorFocusId &&
											  sectorFocusId !== "__live__" &&
											  sectorFocusId !== "__unassigned__"
											? [sectorFocusId]
											: sectors.map((s) => s.id);
									const activeGraphCursors = Object.values(
										sectorGraphCursors,
									).filter(
										(c) =>
											c.empireId === activeGraphEmpireId &&
											(activeGraphSectorIds.length === 0 ||
												activeGraphSectorIds.includes(c.sectorId)),
									);
									const sendNodeMove =
										!isPublicRoute &&
										sectorWsStatus === "connected" &&
										activeGraphEmpireId &&
										activeGraphSectorIds.length > 0
											? (nodeId: string, x: number, y: number) => {
													for (const sid of activeGraphSectorIds) {
														sendSectorWs({
															action: "PLANNER_SECTOR_UPDATE",
															empireId: activeGraphEmpireId,
															sectorId: sid,
															patch: { nodePos: { nodeId, x, y } },
														});
													}
												}
											: undefined;

									const sendWorldCursor =
										!isPublicRoute &&
										sectorWsStatus === "connected" &&
										activeGraphEmpireId &&
										activeGraphSectorIds.length > 0
											? (wx: number, wy: number) => {
													for (const sid of activeGraphSectorIds) {
														sendSectorWs({
															action: "PLANNER_SECTOR_CURSOR",
															empireId: activeGraphEmpireId,
															sectorId: sid,
															x: wx,
															y: wy,
														});
													}
												}
											: undefined;

									if (focusedShared) {
										const allKnown = [
											...(plannerBootstrap?.my_plans || []),
											...(plannerBootstrap?.others_plans || []),
										];
										const allowedSet = new Set(focusedShared.planIds || []);
										for (const a of ((focusedShared.sector as any)
											?.coopAssignments || []) as any[]) {
											if (a?.mode === "live" && a?.planId)
												allowedSet.add(a.planId);
										}
										const sharedRealPlans = allKnown.filter((p) =>
											allowedSet.has(p.id),
										);
										const sharedRealEvals = sharedRealPlans.map((plan) => {
											const existing = empireGraphWithCoop.evaluatedPlans.find(
												(ep) => ep.plan.id === plan.id,
											);
											if (existing) return existing;
											const pd = (plan.plan_data || {}) as any;
											const defaultPricing =
												pd.planDefaultPricing ||
												plan.empire_cx_settings ||
												"market";
											const getPrice = (tkr: string) => {
												const mode =
													pd.globalMatPrices?.[tkr] || defaultPricing;
												return (
													overviewPrices[mode]?.[tkr] ||
													overviewPrices.market?.[tkr] ||
													FALLBACK_PRICES[tkr] ||
													0
												);
											};
											const planetMeta =
												planetById.get(plan.planet_id) ||
												(plan.planet_natural_id
													? planetById.get(plan.planet_natural_id.toUpperCase())
													: undefined);
											const planRecipes = planetMeta?.resources?.length
												? [
														...buildPlanetExtractionRecipes(
															planetMeta.resources,
														),
														...activeRecipes,
													]
												: activeRecipes;
											const activeData = pd.baseData || {
												permitLevel: 1,
												platforms: [],
												infrastructure: [],
											};
											const normFaction = normalizeFactionName(
												pd.faction || "No faction",
											);
											const normCogc = pd.activeCogc
												? normalizeCogcProgram(pd.activeCogc) || null
												: null;
											const resolvedNeeds =
												liveNeedsMode === "auto"
													? resolveAutoActiveNeeds(plan, storageState)
													: pd.activeNeeds || {};
											const metrics = calculateBaseMetrics({
												activeData,
												activeBuildings,
												activeRecipes: planRecipes,
												activeNeeds: resolvedNeeds,
												experts: pd.experts || {},
												activeCogc: normCogc,
												planetFactor: pd.planetFactor ?? 100,
												getPrice,
												faction: normFaction,
												usedPermits: pd.usedPermits ?? 1,
												totalPermits: pd.totalPermits ?? 1,
												planetTelemetry: planetMeta || null,
												getMatProps,
											});
											const mult = Math.max(
												1,
												Math.round(Number(pd.planMultiplier) || 1),
											);
											const scaledMaterialIO: Record<
												string,
												{ prod: number; cons: number; delta: number }
											> = {};
											Object.entries(metrics.materialIO || {}).forEach(
												([ticker, val]: [string, any]) => {
													const prod = (Number(val?.prod) || 0) * mult;
													const cons = (Number(val?.cons) || 0) * mult;
													scaledMaterialIO[ticker] = {
														prod,
														cons,
														delta: prod - cons,
													};
												},
											);
											const quick = buildPlanMetricsSummary(plan);
											let wfDemand = 0;
											Object.values(metrics.workforce || {}).forEach(
												(w: any) => {
													wfDemand += w.demand || 0;
												},
											);
											return {
												plan,
												planet: planetMeta,
												materialIO: scaledMaterialIO,
												workforceCost:
													computeWorkforceDailyCost(
														metrics.workforce,
														resolvedNeeds,
														getPrice,
													) * mult,
												workforceDemand: wfDemand * mult,
												buildingCount: quick.buildingCount * mult,
												permitsUsed: pd.usedPermits ?? quick.permitsUsed,
												permitsTotal: pd.totalPermits ?? quick.permitsTotal,
												usedArea: (metrics.usedArea || 0) * mult,
												permitArea: (metrics.permitArea || 500) * mult,
												capEx: (metrics.totalCapEx || 0) * mult,
												dailyRepairCost: (metrics.dailyRepairCost || 0) * mult,
												dailyProfit: (metrics.totalDailyProfit || 0) * mult,
												grossDailyProfit:
													(metrics.grossDailyProfit || 0) * mult,
												totalWeightImport:
													(metrics.totalWeightImport || 0) * mult,
												totalWeightExport:
													(metrics.totalWeightExport || 0) * mult,
												totalVolumeImport:
													(metrics.totalVolumeImport || 0) * mult,
												totalVolumeExport:
													(metrics.totalVolumeExport || 0) * mult,
												faction: normFaction,
												cogc: normCogc,
											};
										});
										const sharedSupply = computeEmpireSupplyAnalysis(
											sharedRealEvals as any,
											planetById,
											systemGraph,
											getMatProps,
											empireGetPrice,
										);
										// Read-only stub nodes for teammate plans the viewer cannot open (name, owner, and multiplier only)
										const realPlanIdSet = new Set(
											sharedRealPlans.map((p) => p.id),
										);
										const lockedStubEvals = (focusedShared.lockedPlans || [])
											.filter(
												(st) =>
													!realPlanIdSet.has(
														String(st.id || "").replace(/^locked:/, ""),
													),
											)
											.map((st) => ({
												plan: {
													id: st.id,
													empire_id: focusedShared.empire_id,
													owner_name: st.builder_name,
													name: `🔒 ${st.name}`,
													description: "Locked teammate plan (read-only)",
													planet_id: st.id,
													planet_natural_id: st.planet_natural_id || "",
													planet_name: st.planet_natural_id || "",
													is_public: false,
													version: 1,
													plan_data: {
														planMultiplier: st.planMultiplier,
														isLockedStub: true,
														assignedOperators: [
															{ name: st.builder_name, accountId: null },
														],
													},
													role: "viewer" as const,
													members: [],
													created_at: "",
													updated_at: "",
												},
												materialIO: {},
												buildingCount: 0,
												buildingsSummary: `🔒 ${st.planMultiplier > 1 ? `${st.planMultiplier}× · ` : ""}${st.builder_name}`,
												workforceDemand: 0,
												permitsUsed: 1,
												permitsTotal: 3,
												usedArea: 0,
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
											}));
										const sharedPlanSectorsMap: Record<string, string> = {};
										for (const ep of [...sharedRealEvals, ...lockedStubEvals]) {
											sharedPlanSectorsMap[ep.plan.id] =
												focusedShared.sector.id;
										}
										return (
											<EmpireChainGraph
												empireId={focusedShared.empire_id}
												empireName={`${focusedShared.sector.name} (Shared · ${focusedShared.role.toUpperCase()})`}
												primaryExchange={overviewCx}
												currentUserName={
													userMetadata?.displayname ||
													userMetadata?.username ||
													""
												}
												canIncludeMembers={false}
												hasEmpireMembers={false}
												evaluatedPlans={
													[...sharedRealEvals, ...lockedStubEvals] as any
												}
												internalRoutes={sharedSupply.routes}
												getMatProps={getMatProps}
												getPrice={empireGetPrice}
												recipes={activeRecipes}
												buildings={activeBuildings}
												inputSourcingRules={
													focusedShared.inputSourcingRules || inputSourcingRules
												}
												sectors={[focusedShared.sector]}
												planSectors={sharedPlanSectorsMap}
												sectorTransfers={[]}
												savingSettings={false}
												skipExternalFlows={true}
												storageState={storageState}
												collabCursors={activeGraphCursors}
												onWorldCursorMove={sendWorldCursor}
												remoteNodeMove={remoteGraphNodeMove}
												onNodeMove={sendNodeMove}
											/>
										);
									}

									return (
										<EmpireChainGraph
											empireId={selectedEmpire?.id || null}
											empireName={selectedEmpire?.name || "Empire"}
											primaryExchange={overviewCx}
											currentUserName={
												userMetadata?.displayname ||
												userMetadata?.username ||
												""
											}
											canIncludeMembers={
												selectedEmpire?.role === "owner" ||
												selectedEmpire?.role === "editor"
											}
											hasEmpireMembers={Boolean(
												selectedEmpire?.members &&
												selectedEmpire.members.length > 0,
											)}
											evaluatedPlans={empireGraphWithCoop.evaluatedPlans}
											internalRoutes={empireSupplyAnalysis.routes}
											getMatProps={getMatProps}
											getPrice={empireGetPrice}
											recipes={activeRecipes}
											buildings={activeBuildings}
											inputSourcingRules={inputSourcingRules}
											onSetInputSourcing={handleSetInputSourcing}
											onClearAllInputRules={handleClearAllInputRules}
											allocationRules={allocationRules}
											onUpdateAllocationRule={handleUpdateAllocationRule}
											onClearAllAllocationRules={handleClearAllAllocationRules}
											planPriorities={planPriorities}
											onSetPlanPriority={handleSetPlanPriority}
											sectors={sectors}
											planSectors={empireGraphWithCoop.planSectors}
											sectorTransfers={sectorTransfers}
											onAssignPlanSector={handleAssignPlanSector}
											onAddSectorTransfer={handleAddSectorTransfer}
											onDeleteSectorTransfer={handleDeleteSectorTransfer}
											savingSettings={chainSettingsSaving}
											skipExternalFlows={Boolean(sectorFocusId)}
											initialNodePositions={
												sectorFocusId &&
												sectorFocusId !== "__live__" &&
												sectorFocusId !== "__unassigned__"
													? sectors.find((s) => s.id === sectorFocusId)
															?.nodePositions
													: undefined
											}
											onSaveNodePositions={
												sectorFocusId &&
												sectorFocusId !== "__live__" &&
												sectorFocusId !== "__unassigned__" &&
												canEditEmpireChainSettings
													? (positions) => {
															const nextSectors = sectors.map((s) =>
																s.id === sectorFocusId
																	? { ...s, nodePositions: positions }
																	: s,
															);
															void persistChainSettings({
																sectors: nextSectors,
															});
														}
													: undefined
											}
											storageState={storageState}
											collabCursors={activeGraphCursors}
											onWorldCursorMove={sendWorldCursor}
											remoteNodeMove={remoteGraphNodeMove}
											onNodeMove={sendNodeMove}
										/>
									);
								})()}
							{planTab === "chainGuide" &&
								(() => {
									const sharedMatch = sharedSectorFocusKey
										? (plannerBootstrap?.shared_sectors || []).find(
												(ss) =>
													`${ss.empire_id}:${ss.sector.id}` ===
													sharedSectorFocusKey,
											)
										: null;
									const inlineSec = sharedMatch
										? sharedMatch.sector
										: (sectorFocusId &&
											sectorFocusId !== "__live__" &&
											sectorFocusId !== "__unassigned__"
												? sectors.find((s) => s.id === sectorFocusId)
												: sectors.find(
														(s) =>
															(sectorGuides[s.id]?.length || 0) > 0 ||
															(s.guides?.length || 0) > 0,
													) || sectors[0]) || null;
									const inlineGuides = inlineSec
										? sectorGuides[inlineSec.id] ||
											(Array.isArray(inlineSec.guides) ? inlineSec.guides : [])
										: [];
									if (!inlineSec || inlineGuides.length === 0) {
										return (
											<Card
												variant="outlined"
												sx={{
													bgcolor: "rgba(14, 14, 30, 0.72)",
													p: 3,
													textAlign: "center",
												}}
											>
												<Typography
													variant="subtitle1"
													fontWeight={700}
													sx={{ mb: 0.75 }}
												>
													No Chain Guide attached
													{inlineSec ? ` to "${inlineSec.name}"` : ""}
												</Typography>
												<Typography
													variant="body2"
													color="text.secondary"
													sx={{ mb: 2 }}
												>
													Attach a production chain to see the interactive
													recipe DAG, sourcing switches, and plan coverage right
													inside this tab.
												</Typography>
												{!sharedMatch && (
													<Button
														variant="contained"
														size="small"
														onClick={() => {
															setChainBuilderTargetSectorId(
																inlineSec?.id || null,
															);
															setChainBuilderOpen(true);
														}}
													>
														+ Add Production Chain
													</Button>
												)}
											</Card>
										);
									}
									const inlineActive =
										sectorGuideId === inlineSec.id && guideContext;
									return (
										<Box
											sx={{
												display: "flex",
												flexDirection: "column",
												height: "calc(100vh - 230px)",
												minHeight: 540,
												borderRadius: 1.5,
												overflow: "hidden",
												border: "1px solid rgba(123,104,238,0.22)",
												bgcolor: "#0b0e1a",
											}}
										>
											<Stack
												direction="row"
												sx={{
													px: 1.25,
													py: 0.6,
													alignItems: "center",
													justifyContent: "space-between",
													borderBottom: "1px solid rgba(148,163,184,0.16)",
													bgcolor: "rgba(16,16,32,0.85)",
												}}
											>
												<Stack
													direction="row"
													spacing={0.75}
													sx={{ alignItems: "center" }}
												>
													<Box
														sx={{
															width: 8,
															height: 8,
															borderRadius: "50%",
															bgcolor: inlineSec.color,
														}}
													/>
													<Typography
														variant="caption"
														fontWeight={800}
														sx={{ color: inlineSec.color, fontSize: "0.75rem" }}
													>
														{inlineSec.name} — Chain Guide
													</Typography>
													<Chip
														size="small"
														label={`${inlineGuides.length} chain${inlineGuides.length === 1 ? "" : "s"}`}
														sx={{
															height: 18,
															fontSize: "0.75rem",
															fontWeight: 700,
														}}
													/>
												</Stack>
												{inlineGuides.length > 0 &&
													(() => {
														const canScale = sharedMatch
															? sharedMatch.role === "owner" ||
																sharedMatch.role === "admin"
															: getSectorRole(inlineSec) === "owner" ||
																getSectorRole(inlineSec) === "admin" ||
																canEditEmpireChainSettings;
														const primaryGuide = inlineGuides[0];
														const effMultGuide = Math.max(
															0.1,
															(Number(primaryGuide.efficiencyPct) || 100) / 100,
														);
														const targetItems: Array<{
															ticker: string;
															qtyPerDay: number;
															building: string;
															bldgs: number;
															dailyPerBldg: number;
														}> = [];
														for (const grp of primaryGuide.groups || []) {
															for (const it of grp.items || []) {
																if (it.isTarget) {
																	const tkr = it.ticker.toUpperCase();
																	const recId =
																		guideContext?.sectorRecipeOverrides?.[
																			tkr
																		] || it.recipeId;
																	const rec = recId
																		? activeRecipes.find((r) => r.id === recId)
																		: undefined;
																	const outE = rec?.outputs?.find(
																		(o) =>
																			String(o.ticker || "").toUpperCase() ===
																			tkr,
																	);
																	const dPerB = rec
																		? (86400 /
																				Math.max(
																					1,
																					Number((rec as any).duration) || 3600,
																				)) *
																			Math.max(
																				0.0001,
																				Number(outE?.amount) || 1,
																			) *
																			effMultGuide
																		: Math.max(
																				0.01,
																				(Number(it.qtyPerDay) || 1) /
																					Math.max(0.01, Number(it.bldgs) || 1),
																			);
																	const qty = Math.max(
																		1,
																		Math.round(Number(it.qtyPerDay) || 1),
																	);
																	const wholeBldgs = Math.max(
																		1,
																		Math.ceil(qty / Math.max(0.01, dPerB)),
																	);
																	targetItems.push({
																		ticker: tkr,
																		qtyPerDay: qty,
																		building: String(
																			grp.building || "BLDG",
																		).toUpperCase(),
																		bldgs: wholeBldgs,
																		dailyPerBldg: dPerB,
																	});
																}
															}
														}
														if (targetItems.length === 0) {
															targetItems.push({
																ticker:
																	primaryGuide.chainLabel
																		.split("+")[0]
																		.trim()
																		.toUpperCase() || "OUT",
																qtyPerDay: Math.max(
																	1,
																	Math.round(
																		Number(primaryGuide.scaleQty) || 1,
																	),
																),
																building: "BLDG",
																bldgs: 1,
																dailyPerBldg: Math.max(
																	1,
																	Math.round(
																		Number(primaryGuide.scaleQty) || 1,
																	),
																),
															});
														}
														const applyTargetQty = (
															targetTicker: string,
															nextQtyRaw: number,
														) => {
															const rawQty = Math.max(
																1,
																Math.round(nextQtyRaw) || 1,
															);
															const cur = targetItems.find(
																(t) => t.ticker === targetTicker,
															);
															if (!cur) return;
															// Snap to whole-building exact output (e.g. 22,000 SF -> 21× REF = 22,470 SF/d) so output is never truncated!
															const wholeBldgs = Math.max(
																1,
																Math.ceil(
																	rawQty / Math.max(0.01, cur.dailyPerBldg),
																),
															);
															const nextQty = Math.max(
																1,
																Math.round(wholeBldgs * cur.dailyPerBldg),
															);
															if (cur.qtyPerDay === nextQty) return;
															const nextTargets = targetItems.map((t) => ({
																ticker: t.ticker,
																qty:
																	t.ticker === targetTicker
																		? nextQty
																		: t.qtyPerDay,
															}));
															const savedRecs: Record<string, string> = {
																...(guideContext?.sectorRecipeOverrides || {}),
															};
															for (const grp of primaryGuide.groups || []) {
																for (const it of grp.items || []) {
																	if (
																		it.recipeId &&
																		!savedRecs[it.ticker.toUpperCase()]
																	) {
																		savedRecs[it.ticker.toUpperCase()] =
																			it.recipeId;
																	}
																}
															}
															const rebuilt = buildProductionChain({
																label: primaryGuide.chainLabel,
																targets: nextTargets,
																scaleQty: 1,
																maxDepth: 12,
																thresholdPct: 0,
																recipes: activeRecipes,
																buildings: activeBuildings,
																getPrice: empireGetPrice,
																empireNetByTicker: {},
																buyCxSet: new Set(
																	(primaryGuide.buyList || []).map((b) =>
																		b.ticker.toUpperCase(),
																	),
																),
																selectedRecipeByTicker: savedRecs,
																efficiencyMultiplier: Math.max(
																	0.1,
																	(Number(primaryGuide.efficiencyPct) || 100) /
																		100,
																),
															});
															const targetSet = new Set(
																nextTargets.map((t) => t.ticker.toUpperCase()),
															);
															const grpMap = new Map<
																string,
																(typeof primaryGuide.groups)[number]
															>();
															for (const n of rebuilt.nodes) {
																if (n.isBundleRoot || n.buyFromCx) continue;
																const bKey = n.buildingTicker || "EXTRACT";
																const g = grpMap.get(bKey) || {
																	building: bKey,
																	expertise: n.expertise,
																	color: n.color,
																	totalBldgs: 0,
																	maxDepth: 0,
																	items: [],
																};
																g.totalBldgs += n.estBuildings;
																g.maxDepth = Math.max(
																	g.maxDepth || 0,
																	n.depth || 0,
																);
																g.items.push({
																	ticker: n.ticker,
																	qtyPerDay: n.totalQtyPerDay,
																	bldgs: n.estBuildings,
																	depth: n.depth,
																	inputs:
																		rebuilt.directInputsByTicker[n.ticker] ||
																		[],
																	isTarget: targetSet.has(
																		n.ticker.toUpperCase(),
																	),
																	recipeId: n.recipeId || undefined,
																});
																grpMap.set(bKey, g);
															}
															const nextGuides = inlineGuides.map((g, gi) =>
																gi !== 0
																	? g
																	: {
																			...g,
																			scaleQty: nextTargets.reduce(
																				(sum, t) => sum + t.qty,
																				0,
																			),
																			groups: Array.from(grpMap.values()),
																			buyList: rebuilt.nodes
																				.filter(
																					(n) => !n.isBundleRoot && n.buyFromCx,
																				)
																				.map((n) => ({
																					ticker: n.ticker,
																					qtyPerDay: n.totalQtyPerDay,
																					dailyCost: n.dailyValue,
																				})),
																		},
															);
															setSectorGuides((prev) => ({
																...prev,
																[inlineSec.id]: nextGuides,
															}));
															if (sharedMatch) {
																const managed = (
																	plannerBootstrap?.shared_sectors || []
																)
																	.filter(
																		(x) =>
																			x.empire_id === sharedMatch.empire_id &&
																			(x.role === "owner" ||
																				x.role === "admin"),
																	)
																	.map((x) =>
																		x.sector.id === inlineSec.id
																			? { ...x.sector, guides: nextGuides }
																			: x.sector,
																	);
																void updateEmpireChainSettingsApi(
																	sharedMatch.empire_id,
																	{ sectors: managed },
																)
																	.then(() => {
																		sendSectorWs({
																			action: "PLANNER_SECTOR_UPDATE",
																			empireId: sharedMatch.empire_id,
																			sectorId: inlineSec.id,
																			patch: { refresh: true },
																		});
																		return refreshPlannerBootstrap();
																	})
																	.catch(() => {});
															} else {
																setSectors((secs) => {
																	const nextSecs = secs.map((s) =>
																		s.id === inlineSec.id
																			? { ...s, guides: nextGuides }
																			: s,
																	);
																	persistChainSettings({ sectors: nextSecs });
																	if (selectedEmpire?.id) {
																		sendSectorWs({
																			action: "PLANNER_SECTOR_UPDATE",
																			empireId: selectedEmpire.id,
																			sectorId: inlineSec.id,
																			patch: { refresh: true },
																		});
																	}
																	return nextSecs;
																});
															}
														};
														return (
															<Stack
																direction="row"
																spacing={0.75}
																sx={{ alignItems: "center", flexWrap: "wrap" }}
															>
																{targetItems.map((ti) => (
																	<Stack
																		key={ti.ticker}
																		direction="row"
																		spacing={0.35}
																		sx={{ alignItems: "center" }}
																	>
																		<Typography
																			variant="caption"
																			sx={{
																				fontSize: "0.75rem",
																				fontWeight: 800,
																				color: "#7dd3fc",
																			}}
																		>
																			{ti.ticker}:
																		</Typography>
																		<input
																			key={`${inlineSec.id}-${ti.ticker}-${ti.qtyPerDay}`}
																			type="number"
																			min={1}
																			step={100}
																			defaultValue={ti.qtyPerDay}
																			disabled={!canScale}
																			onBlur={(e) =>
																				applyTargetQty(
																					ti.ticker,
																					Number(e.target.value),
																				)
																			}
																			onKeyDown={(e) => {
																				if (e.key === "Enter") {
																					applyTargetQty(
																						ti.ticker,
																						Number(
																							(e.target as HTMLInputElement)
																								.value,
																						),
																					);
																					(e.target as HTMLInputElement).blur();
																				}
																			}}
																			style={{
																				width: 68,
																				background: "rgba(15,23,42,0.8)",
																				color: "#f8fafc",
																				border:
																					"1px solid rgba(56,189,248,0.35)",
																				borderRadius: 4,
																				fontSize: "0.75rem",
																				fontWeight: 800,
																				padding: "2px 5px",
																				textAlign: "right",
																			}}
																		/>
																		<Typography
																			variant="caption"
																			color="text.secondary"
																			sx={{ fontSize: "0.68rem" }}
																		>
																			/d
																		</Typography>
																		<Tooltip
																			title={`Whole-building output from ${ti.bldgs}× ${ti.building} (${Math.round(ti.dailyPerBldg).toLocaleString()}/d ea at ${Math.round(effMultGuide * 100)}%)`}
																		>
																			<Chip
																				size="small"
																				color="success"
																				variant="outlined"
																				label={`${ti.bldgs}× ${ti.building}`}
																				sx={{
																					height: 21,
																					fontSize: "0.62rem",
																					fontWeight: 800,
																					"& .MuiChip-label": { px: 0.65 },
																				}}
																			/>
																		</Tooltip>
																	</Stack>
																))}
															</Stack>
														);
													})()}
											</Stack>
											<Box sx={{ flex: 1, minHeight: 0, overflow: "hidden" }}>
												{guideContext ? (
													(() => {
														const canEditGuideSec = sharedMatch
															? sharedMatch.role === "owner" ||
																sharedMatch.role === "admin"
															: getSectorRole(inlineSec) === "owner" ||
																getSectorRole(inlineSec) === "admin" ||
																canEditEmpireChainSettings;
														return (
															<SectorGuideChainMap
																layers={guideContext.layers}
																plannedByBuildingTicker={
																	guideContext.sectorPlanned.byBuildingTicker
																}
																actualDailyByTicker={
																	guideContext.actualDailyByTicker
																}
																maxLiveDailyByTicker={
																	guideContext.maxLiveDailyByTicker
																}
																buyCxTickers={guideContext.guideBuyCxTickers}
																sourcingByTicker={guideContext.sectorSourcing}
																onSetSourcing={
																	canEditGuideSec
																		? (ticker, next) => {
																				const tkr = ticker.toUpperCase();
																				setGuideSourcingBySector((prev) => {
																					const curSec = {
																						...(prev[inlineSec.id] || {}),
																					};
																					const hasShortfall =
																						next.shortfallMode === "cx" ||
																						next.shortfallMode === "contract";
																					if (
																						next.mode === "produce" &&
																						!hasShortfall
																					) {
																						delete curSec[tkr];
																					} else {
																						curSec[tkr] = {
																							mode: next.mode,
																							partners: next.partners,
																							...(hasShortfall
																								? {
																										shortfallMode:
																											next.shortfallMode,
																										shortfallPartner:
																											next.shortfallPartner ||
																											"",
																									}
																								: {}),
																						};
																					}
																					const updated = {
																						...prev,
																						[inlineSec.id]: curSec,
																					};
																					try {
																						localStorage.setItem(
																							"punoted_guide_sourcing_v1",
																							JSON.stringify(updated),
																						);
																					} catch {}
																					if (sharedMatch) {
																						const managed = (
																							plannerBootstrap?.shared_sectors ||
																							[]
																						)
																							.filter(
																								(x) =>
																									x.empire_id ===
																										sharedMatch.empire_id &&
																									(x.role === "owner" ||
																										x.role === "admin"),
																							)
																							.map((x) =>
																								x.sector.id === inlineSec.id
																									? {
																											...x.sector,
																											sourcing: curSec,
																										}
																									: x.sector,
																							);
																						updateEmpireChainSettingsApi(
																							sharedMatch.empire_id,
																							{ sectors: managed },
																						)
																							.then(() =>
																								refreshPlannerBootstrap(),
																							)
																							.catch(() => {});
																					} else {
																						setSectors((secs) => {
																							const nextSecs = secs.map((s) =>
																								s.id === inlineSec.id
																									? { ...s, sourcing: curSec }
																									: s,
																							);
																							persistChainSettings({
																								sectors: nextSecs,
																							});
																							return nextSecs;
																						});
																					}
																					return updated;
																				});
																			}
																		: undefined
																}
																recipes={activeRecipes}
																selectedRecipeByTicker={
																	guideContext.sectorRecipeOverrides
																}
																onSetRecipe={
																	canEditGuideSec
																		? (ticker, recipeId) => {
																				const tkr = ticker.toUpperCase();
																				setGuideRecipeOverridesBySector(
																					(prev) => {
																						const cur = {
																							...(prev[inlineSec.id] || {}),
																						};
																						if (!recipeId) delete cur[tkr];
																						else cur[tkr] = recipeId;
																						const updated = {
																							...prev,
																							[inlineSec.id]: cur,
																						};
																						try {
																							localStorage.setItem(
																								"punoted_guide_recipe_overrides_v1",
																								JSON.stringify(updated),
																							);
																						} catch {}
																						// Rebuild the primary guide from its current final-output targets using the newly chosen recipe
																						let nextGuidesForSec = inlineGuides;
																						if (inlineGuides.length > 0) {
																							const pg = inlineGuides[0];
																							const tItems: Array<{
																								ticker: string;
																								qty: number;
																							}> = [];
																							for (const grp of pg.groups ||
																								[]) {
																								for (const it of grp.items ||
																									[]) {
																									if (it.isTarget) {
																										tItems.push({
																											ticker:
																												it.ticker.toUpperCase(),
																											qty: Math.max(
																												1,
																												Math.round(
																													Number(
																														it.qtyPerDay,
																													) || 1,
																												),
																											),
																										});
																									}
																								}
																							}
																							if (tItems.length > 0) {
																								const mergedRecs: Record<
																									string,
																									string
																								> = {};
																								for (const grp of pg.groups ||
																									[]) {
																									for (const it of grp.items ||
																										[]) {
																										if (it.recipeId)
																											mergedRecs[
																												it.ticker.toUpperCase()
																											] = it.recipeId;
																									}
																								}
																								Object.assign(mergedRecs, cur);
																								if (!recipeId)
																									delete mergedRecs[tkr];
																								const rebuilt =
																									buildProductionChain({
																										label: pg.chainLabel,
																										targets: tItems,
																										scaleQty: 1,
																										maxDepth: 12,
																										thresholdPct: 0,
																										recipes: activeRecipes,
																										buildings: activeBuildings,
																										getPrice: empireGetPrice,
																										empireNetByTicker: {},
																										buyCxSet: new Set(
																											(pg.buyList || []).map(
																												(b) =>
																													b.ticker.toUpperCase(),
																											),
																										),
																										selectedRecipeByTicker:
																											mergedRecs,
																										efficiencyMultiplier:
																											Math.max(
																												0.1,
																												(Number(
																													pg.efficiencyPct,
																												) || 100) / 100,
																											),
																									});
																								const targetSet = new Set(
																									tItems.map((t) => t.ticker),
																								);
																								const grpMap = new Map<
																									string,
																									(typeof pg.groups)[number]
																								>();
																								for (const n of rebuilt.nodes) {
																									if (
																										n.isBundleRoot ||
																										n.buyFromCx
																									)
																										continue;
																									const bKey =
																										n.buildingTicker ||
																										"EXTRACT";
																									const g = grpMap.get(
																										bKey,
																									) || {
																										building: bKey,
																										expertise: n.expertise,
																										color: n.color,
																										totalBldgs: 0,
																										maxDepth: 0,
																										items: [],
																									};
																									g.totalBldgs +=
																										n.estBuildings;
																									g.maxDepth = Math.max(
																										g.maxDepth || 0,
																										n.depth || 0,
																									);
																									g.items.push({
																										ticker: n.ticker,
																										qtyPerDay: n.totalQtyPerDay,
																										bldgs: n.estBuildings,
																										depth: n.depth,
																										inputs:
																											rebuilt
																												.directInputsByTicker[
																												n.ticker
																											] || [],
																										isTarget: targetSet.has(
																											n.ticker.toUpperCase(),
																										),
																										recipeId:
																											n.recipeId || undefined,
																									});
																									grpMap.set(bKey, g);
																								}
																								nextGuidesForSec =
																									inlineGuides.map((g, gi) =>
																										gi !== 0
																											? g
																											: {
																													...g,
																													groups: Array.from(
																														grpMap.values(),
																													),
																													buyList: rebuilt.nodes
																														.filter(
																															(n) =>
																																!n.isBundleRoot &&
																																n.buyFromCx,
																														)
																														.map((n) => ({
																															ticker: n.ticker,
																															qtyPerDay:
																																n.totalQtyPerDay,
																															dailyCost:
																																n.dailyValue,
																														})),
																												},
																									);
																								setSectorGuides((gp) => ({
																									...gp,
																									[inlineSec.id]:
																										nextGuidesForSec,
																								}));
																							}
																						}
																						if (sharedMatch) {
																							const managed = (
																								plannerBootstrap?.shared_sectors ||
																								[]
																							)
																								.filter(
																									(x) =>
																										x.empire_id ===
																											sharedMatch.empire_id &&
																										(x.role === "owner" ||
																											x.role === "admin"),
																								)
																								.map((x) =>
																									x.sector.id === inlineSec.id
																										? {
																												...x.sector,
																												recipeOverrides: cur,
																												guides:
																													nextGuidesForSec,
																											}
																										: x.sector,
																								);
																							updateEmpireChainSettingsApi(
																								sharedMatch.empire_id,
																								{ sectors: managed },
																							)
																								.then(() =>
																									refreshPlannerBootstrap(),
																								)
																								.catch(() => {});
																						} else {
																							setSectors((secs) => {
																								const nextSecs = secs.map((s) =>
																									s.id === inlineSec.id
																										? {
																												...s,
																												recipeOverrides: cur,
																												guides:
																													nextGuidesForSec,
																											}
																										: s,
																								);
																								persistChainSettings({
																									sectors: nextSecs,
																								});
																								return nextSecs;
																							});
																						}
																						return updated;
																					},
																				);
																			}
																		: undefined
																}
																extAssumedInfoByTicker={
																	guideContext.extAssumedInfoByTicker
																}
																cxLiquidityByTicker={cxLiquidityByTicker}
																availableLivePlans={
																	guideContext.availableLivePlans
																}
																sectorPlanFitSummary={
																	guideContext.sectorPlanFitSummary
																}
																plansByTicker={guideContext.plansByTicker}
																bldgAreaMap={guideContext.bldgAreaMap}
																canEdit={canEditGuideSec}
																fullHeight
																findFitPlans={(item, neededArea) =>
																	guideContext
																		.findFitPlans(item.deeperInputs, neededArea)
																		.map((fp) => ({
																			planId: fp.plan.id,
																			planName: fp.plan.name,
																			permitsNeeded: fp.permitsNeeded,
																			freeInTier: fp.freeInTier,
																			relation: `Already produces input (${item.deeperInputs.slice(0, 3).join(", ")})`,
																		}))
																}
																onCreatePlan={
																	canEditGuideSec
																		? (item) => {
																				setPendingPlanSectorId(inlineSec.id);
																				setPendingPlanPreload({
																					group: {
																						building: item.building,
																						expertise: item.expertise,
																						color: item.color,
																						totalBldgs: item.bldgs,
																						maxDepth: item.depth,
																						items: [item],
																					},
																					allGuideGroups:
																						guideContext.effectiveGuideGroups,
																					expertLevel:
																						guideContext.guideExpertLevel,
																					plannedByBuildingTicker:
																						guideContext.sectorPlanned
																							.byBuildingTicker,
																					plannedOutputTickers:
																						guideContext.effectivePlannedOutputTickers,
																					buyCxTickers:
																						guideContext.guideBuyCxTickers,
																				});
																				setCreatePlanOpen(true);
																			}
																		: undefined
																}
																coopAssignments={
																	((inlineSec as any).coopAssignments ||
																		[]) as any
																}
																currentUserId={currentUserId || undefined}
																currentUserName={
																	userMetadata?.displayname ||
																	userMetadata?.username ||
																	""
																}
																sectorMembers={(inlineSec.members || []) as any}
																onRespondSlot={(
																	slotId,
																	action,
																	planId,
																	planName,
																	amount,
																) => {
																	const targetEid = sharedMatch
																		? sharedMatch.empire_id
																		: selectedEmpire?.id;
																	if (!targetEid) return;
																	void respondSectorSlotApi(
																		targetEid,
																		inlineSec.id,
																		slotId,
																		action,
																		planId,
																		planName,
																		amount,
																	)
																		.then(() => refreshPlannerBootstrap())
																		.catch((err) => {
																			setToast({
																				severity: "error",
																				message:
																					err?.message ||
																					"Failed to respond to slot invite",
																			});
																		});
																}}
																onAddCoopAssignment={
																	canEditGuideSec
																		? (a: any) => {
																				const prev = ((inlineSec as any)
																					.coopAssignments || []) as any[];
																				const entry = {
																					...a,
																					id:
																						a.id ||
																						`coop-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
																				};
																				const nextList = [...prev, entry];
																				// Auto-invite user to sector as viewer (pending) if assigning a slot to someone not yet in the sector
																				const withAutoInvite = (
																					secObj: any,
																				) => {
																					const curMembers = Array.isArray(
																						secObj.members,
																					)
																						? [...secObj.members]
																						: [];
																					if (
																						a.mode === "slot" &&
																						a.targetAccountId &&
																						!curMembers.some(
																							(m: any) =>
																								m.accountid ===
																								a.targetAccountId,
																						)
																					) {
																						curMembers.push({
																							accountid: a.targetAccountId,
																							role: "viewer",
																							status: "pending",
																							displayname: a.playerName,
																							companycode: a.playerCode,
																						});
																					}
																					return {
																						...secObj,
																						coopAssignments: nextList,
																						members: curMembers,
																					};
																				};
																				if (sharedMatch) {
																					const managed = (
																						plannerBootstrap?.shared_sectors ||
																						[]
																					)
																						.filter(
																							(x) =>
																								x.empire_id ===
																									sharedMatch.empire_id &&
																								(x.role === "owner" ||
																									x.role === "admin"),
																						)
																						.map((x) =>
																							x.sector.id === inlineSec.id
																								? withAutoInvite(x.sector)
																								: x.sector,
																						);
																					void updateEmpireChainSettingsApi(
																						sharedMatch.empire_id,
																						{ sectors: managed },
																					)
																						.then(() =>
																							refreshPlannerBootstrap(),
																						)
																						.catch(() => {});
																				} else {
																					setSectors((all) => {
																						const updated = all.map((s) =>
																							s.id === inlineSec.id
																								? withAutoInvite(s)
																								: s,
																						);
																						if (selectedEmpire?.id) {
																							void updateEmpireChainSettingsApi(
																								selectedEmpire.id,
																								{ sectors: updated },
																							).catch(() => {});
																						}
																						return updated;
																					});
																				}
																			}
																		: undefined
																}
																onDeleteCoopAssignment={
																	canEditGuideSec
																		? (id: string) => {
																				const prev = ((inlineSec as any)
																					.coopAssignments || []) as any[];
																				const removed = prev.find(
																					(x) => x.id === id,
																				);
																				const nextList = prev.filter(
																					(x) => x.id !== id,
																				);
																				const removedPlanId = removed?.planId
																					? String(removed.planId)
																					: "";
																				const stillReferenced =
																					Boolean(removedPlanId) &&
																					nextList.some(
																						(x) =>
																							String(x?.planId || "") ===
																							removedPlanId,
																					);
																				const nextPlanSectors = {
																					...planSectors,
																				};
																				let planSectorsChanged = false;
																				if (
																					removedPlanId &&
																					!stillReferenced &&
																					nextPlanSectors[removedPlanId] ===
																						inlineSec.id
																				) {
																					delete nextPlanSectors[removedPlanId];
																					planSectorsChanged = true;
																				}
																				if (sharedMatch) {
																					const managed = (
																						plannerBootstrap?.shared_sectors ||
																						[]
																					)
																						.filter(
																							(x) =>
																								x.empire_id ===
																									sharedMatch.empire_id &&
																								(x.role === "owner" ||
																									x.role === "admin"),
																						)
																						.map((x) =>
																							x.sector.id === inlineSec.id
																								? {
																										...x.sector,
																										coopAssignments: nextList,
																									}
																								: x.sector,
																						);
																					void updateEmpireChainSettingsApi(
																						sharedMatch.empire_id,
																						{ sectors: managed },
																					)
																						.then(() =>
																							refreshPlannerBootstrap(),
																						)
																						.catch(() => {});
																				} else {
																					if (planSectorsChanged) {
																						setPlanSectors(nextPlanSectors);
																					}
																					setSectors((all) => {
																						const updated = all.map((s) =>
																							s.id === inlineSec.id
																								? ({
																										...s,
																										coopAssignments: nextList,
																									} as any)
																								: s,
																						);
																						if (selectedEmpire?.id) {
																							const patch: Record<string, any> =
																								{ sectors: updated };
																							if (planSectorsChanged) {
																								patch.planSectors =
																									nextPlanSectors;
																							}
																							void updateEmpireChainSettingsApi(
																								selectedEmpire.id,
																								patch,
																							).catch(() => {});
																						}
																						return updated;
																					});
																				}
																			}
																		: undefined
																}
																onOpenPlan={(pid) => {
																	setSectorGuideId(null);
																	navigate(
																		`/dashboard/base-planner/${pid}?share=false`,
																	);
																}}
															/>
														);
													})()
												) : (
													<Box sx={{ p: 3, textAlign: "center" }}>
														<CircularProgress size={22} />
													</Box>
												)}
											</Box>
										</Box>
									);
								})()}
							{planTab === "market" && (
								<EmpireMarketTab
									cxCode={overviewCx}
									pricingMode={selectedEmpire?.cx_settings || "market"}
									analysis={empireMarketAnalysis}
								/>
							)}
							{planTab === "others" && renderPlansTable(othersPlans, true)}
							{planTab === "explorer" && (
								<PlanetExplorer
									planetsCatalog={planetsCatalog}
									originSystemId={originSystemId}
									originLabel={
										selectedEmpire?.home_planet_natural_id
											? `Empire Home (${selectedEmpire.home_planet_natural_id})`
											: plannerBootstrap?.hq?.planet_natural_id
												? `Game HQ (${plannerBootstrap.hq.planet_natural_id})`
												: "None"
									}
									prices={overviewPrices}
									defaultPricing={selectedEmpire?.cx_settings || "market"}
									onCreatePlanOnPlanet={(planet) => {
										if (!selectedEmpire) {
											setToast({
												severity: "info",
												message: "Create an Empire first to plan bases.",
											});
											setEditingEmpire(null);
											setEmpireModalOpen(true);
											return;
										}
										setPreselectedPlanet(planet);
										setCreatePlanOpen(true);
									}}
								/>
							)}
							{planTab === "hq" && (
								<EmpireHqPricingTab
									cxCode={overviewCx}
									getMatProps={getMatProps}
									getPrice={empireGetPrice}
									customPrices={customPrices}
									onSaveCustomPrices={saveCustomPricesBatch}
								/>
							)}
						</Box>
					</>
				)}

				<ChainBuilderDialog
					open={chainBuilderOpen}
					onClose={() => {
						setChainBuilderOpen(false);
						setChainBuilderTargetSectorId(null);
					}}
					recipes={activeRecipes}
					buildings={activeBuildings}
					getPrice={empireGetPrice}
					cxCode={overviewCx}
					empireNetByTicker={Object.fromEntries(
						empireAnalytics.netIOList.map((row) => [row.ticker, row.net]),
					)}
					canCreateSector={Boolean(
						selectedEmpire && canEditEmpireChainSettings,
					)}
					existingSectors={sectors.map((s) => ({ id: s.id, name: s.name }))}
					targetSectorId={chainBuilderTargetSectorId}
					onCreateSector={(name, color, guide) => {
						const newId = handleCreateSector(name, color);
						if (newId && guide) {
							setSectorGuides((prev) => {
								const next = { ...prev, [newId]: [guide] };
								try {
									localStorage.setItem(
										"punoted_sector_guides",
										JSON.stringify(next),
									);
								} catch {
									// Ignore storage errors
								}
								return next;
							});
							setSectors((prev) => {
								const next = prev.map((s) =>
									s.id === newId ? { ...s, guides: [guide] } : s,
								);
								persistChainSettings({ sectors: next });
								return next;
							});
							setSectorGuideId(newId);
						}
						setToast({
							severity: "success",
							message: `Created sector "${name}" — follow the Build Guide to add base plans.`,
						});
					}}
					onAddToSector={(sectorId, guide) => {
						setSectorGuides((prev) => {
							const list = [...(prev[sectorId] || []), guide];
							const next = { ...prev, [sectorId]: list };
							try {
								localStorage.setItem(
									"punoted_sector_guides",
									JSON.stringify(next),
								);
							} catch {
								// Ignore storage errors
							}
							setSectors((secs) => {
								const updated = secs.map((s) =>
									s.id === sectorId ? { ...s, guides: list } : s,
								);
								persistChainSettings({ sectors: updated });
								return updated;
							});
							return next;
						});
						setSectorGuideId(sectorId);
						const secName =
							sectors.find((s) => s.id === sectorId)?.name || "sector";
						setToast({
							severity: "success",
							message: `Added "${guide.chainLabel}" chain to "${secName}".`,
						});
					}}
				/>

				{/* Multi-Chain Sector Build Guide Dialog (merges all chains + recommends best planets!) */}
				{(() => {
					if (!guideContext) return null;
					const {
						guideSec,
						guideList,
						guideExpertLevel,
						sectorRecipeOverrides,
						sectorSourcing,
						merged,
						effectiveGuideGroups,
						sectorPlanned,
						builtCounts,
						guideBuyCxTickers,
						effectivePlannedOutputTickers,
						bldgAreaMap,
						occupiedSet,
						doneGroups,
						layers,
						consumedTickers,
						hasDepthData,
						findFitPlans,
						plansByTicker,
						extAssumedInfoByTicker,
						availableLivePlans,
						sectorPlanFitSummary,
					} = guideContext;
					const sectorCoopAssignments = guideCoopBySector[guideSec.id] || [];
					const saveSectorCoop = (next: GuideCoopAssignment[]) => {
						setGuideCoopBySector((prev) => {
							const updated = { ...prev, [guideSec.id]: next };
							try {
								localStorage.setItem(
									"punoted_guide_coop_v1",
									JSON.stringify(updated),
								);
							} catch {}
							return updated;
						});
					};
					const setGuideTickerRecipe = (
						ticker: string,
						recipeId: string | null,
					) => {
						const tkr = ticker.toUpperCase();
						setGuideRecipeOverridesBySector((prev) => {
							const cur = { ...(prev[guideSec.id] || {}) };
							if (!recipeId) delete cur[tkr];
							else cur[tkr] = recipeId;
							const updated = { ...prev, [guideSec.id]: cur };
							try {
								localStorage.setItem(
									"punoted_guide_recipe_overrides_v1",
									JSON.stringify(updated),
								);
							} catch {}
							setSectors((secs) => {
								const nextSecs = secs.map((s) =>
									s.id === guideSec.id ? { ...s, recipeOverrides: cur } : s,
								);
								persistChainSettings({ sectors: nextSecs });
								return nextSecs;
							});
							return updated;
						});
					};
					const setGuideTickerSourcing = (
						ticker: string,
						next: GuideMaterialSourcing,
					) => {
						const tkr = ticker.toUpperCase();
						setGuideSourcingBySector((prev) => {
							const curSec = { ...(prev[guideSec.id] || {}) };
							if (next.mode === "produce") delete curSec[tkr];
							else curSec[tkr] = { mode: next.mode, partners: next.partners };
							const updated = { ...prev, [guideSec.id]: curSec };
							try {
								localStorage.setItem(
									"punoted_guide_sourcing_v1",
									JSON.stringify(updated),
								);
							} catch {}
							setSectors((secs) => {
								const nextSecs = secs.map((s) =>
									s.id === guideSec.id ? { ...s, sourcing: curSec } : s,
								);
								persistChainSettings({ sectors: nextSecs });
								return nextSecs;
							});
							return updated;
						});
					};
					const permitHint = (building: string, count: number): string => {
						const area =
							Math.ceil(count) *
							(bldgAreaMap.get(building.toUpperCase()) || 20);
						if (area <= 500) return `~${area} area · 1 permit`;
						if (area <= 750) return `~${area} area · 2 permits`;
						if (area <= 1000) return `~${area} area · 3 permits`;
						return `~${area} area · ${Math.ceil(area / 1000)} bases (×3p)`;
					};
					const removeGuideAt = (idx: number) => {
						setSectorGuides((prev) => {
							const list = (prev[guideSec.id] || []).filter(
								(_, i) => i !== idx,
							);
							const next = { ...prev };
							if (list.length > 0) next[guideSec.id] = list;
							else delete next[guideSec.id];
							try {
								localStorage.setItem(
									"punoted_sector_guides",
									JSON.stringify(next),
								);
							} catch {
								// Ignore storage errors
							}
							if (list.length === 0) setSectorGuideId(null);
							return next;
						});
					};
					const isMapFullscreen = guideViewMode === "map";
					return (
						<Dialog
							open={false}
							onClose={() => setSectorGuideId(null)}
							fullScreen={false}
							maxWidth="xl"
							fullWidth
							PaperProps={{
								sx: {
									bgcolor: "#0b0e1a",
									backgroundImage: "none",
									height: isMapFullscreen ? "85vh" : undefined,
									maxHeight: isMapFullscreen ? "100vh" : "90vh",
									display: "flex",
									flexDirection: "column",
								},
							}}
						>
							<DialogTitle
								sx={{
									py: isMapFullscreen ? 0.55 : 1,
									px: 1.5,
									display: "flex",
									flexWrap: "wrap",
									alignItems: "center",
									justifyContent: "space-between",
									gap: 0.75,
									minHeight: isMapFullscreen ? 42 : undefined,
								}}
							>
								<Box
									sx={{
										display: "flex",
										flexWrap: "wrap",
										alignItems: "center",
										gap: 0.65,
									}}
								>
									<Box
										sx={{
											width: 9,
											height: 9,
											borderRadius: "50%",
											bgcolor: guideSec.color,
										}}
									/>
									<Typography
										variant="subtitle2"
										fontWeight={800}
										sx={{ fontSize: isMapFullscreen ? "0.86rem" : "0.95rem" }}
									>
										{guideSec.name}
									</Typography>
									<Chip
										size="small"
										color={
											doneGroups === merged.groups.length &&
											merged.groups.length > 0
												? "success"
												: "primary"
										}
										variant="outlined"
										label={`${doneGroups}/${merged.groups.length} built`}
										sx={{ height: 19, fontSize: "0.68rem", fontWeight: 700 }}
									/>
									{guideList.map((cg, idx) => (
										<Chip
											key={`${cg.chainLabel}-${idx}`}
											size="small"
											color="secondary"
											variant="outlined"
											label={`${cg.chainLabel} · ${cg.scaleQty}/d`}
											onDelete={() => removeGuideAt(idx)}
											sx={{
												height: 19,
												flexShrink: 0,
												fontSize: "0.68rem",
												fontWeight: 700,
											}}
										/>
									))}
								</Box>
								<Box
									sx={{
										display: "flex",
										flexWrap: "wrap",
										alignItems: "center",
										gap: 0.6,
									}}
								>
									<ToggleButtonGroup
										size="small"
										exclusive
										value={guideViewMode}
										onChange={(_, v) => {
											if (v) setGuideViewMode(v);
										}}
									>
										<ToggleButton
											value="map"
											sx={{
												py: 0.12,
												px: 0.65,
												fontSize: "0.68rem",
												fontWeight: 700,
											}}
										>
											Chain Map
										</ToggleButton>
										<ToggleButton
											value="layers"
											sx={{
												py: 0.12,
												px: 0.65,
												fontSize: "0.68rem",
												fontWeight: 700,
											}}
										>
											By Layer
										</ToggleButton>
										<ToggleButton
											value="bases"
											sx={{
												py: 0.12,
												px: 0.65,
												fontSize: "0.68rem",
												fontWeight: 700,
											}}
										>
											Base Plan (Auto)
										</ToggleButton>
										<ToggleButton
											value="buildings"
											sx={{
												py: 0.12,
												px: 0.65,
												fontSize: "0.68rem",
												fontWeight: 700,
											}}
										>
											By Building
										</ToggleButton>
									</ToggleButtonGroup>
									<Button
										size="small"
										variant="outlined"
										onClick={() => {
											setSectorGuideId(null);
											setChainBuilderTargetSectorId(guideSec.id);
											setChainBuilderOpen(true);
										}}
										sx={{
											py: 0.1,
											px: 0.65,
											fontSize: "0.68rem",
											fontWeight: 700,
											textTransform: "none",
										}}
									>
										+ Chain
									</Button>
									{canEditEmpireChainSettings && (
										<Button
											size="small"
											variant="contained"
											startIcon={<AddIcon sx={{ fontSize: 13 }} />}
											onClick={() => {
												setPendingPlanSectorId(guideSec.id);
												setPendingPlanPreload(null);
												setPreselectedPlanet(null);
												setSectorGuideId(null);
												setCreatePlanOpen(true);
											}}
											sx={{
												py: 0.12,
												px: 0.7,
												fontSize: "0.68rem",
												fontWeight: 700,
												textTransform: "none",
											}}
										>
											Add Plan
										</Button>
									)}
									<Button
										size="small"
										onClick={() => setSectorGuideId(null)}
										sx={{ py: 0.1, px: 0.6, minWidth: 0, fontSize: "0.75rem" }}
									>
										Close
									</Button>
								</Box>
							</DialogTitle>
							<Divider />
							<DialogContent
								sx={{
									p: isMapFullscreen ? 0.75 : 1.5,
									display: "flex",
									flexDirection: "column",
									gap: isMapFullscreen ? 0.5 : 1.1,
									flex: 1,
									minHeight: 0,
									overflowX: "hidden",
									overflowY: isMapFullscreen ? "hidden" : "auto",
								}}
							>
								{!isMapFullscreen && (
									<Paper
										variant="outlined"
										sx={{
											p: 0.9,
											bgcolor: "rgba(56,189,248,0.07)",
											borderColor: "rgba(56,189,248,0.24)",
										}}
									>
										<Typography
											variant="caption"
											color="text.secondary"
											sx={{ display: "block", lineHeight: 1.45 }}
										>
											<strong style={{ color: "#7dd3fc" }}>
												Reverse Depth Pipeline:
											</strong>{" "}
											Build line-by-line from the deepest raw layer up to final
											products. <strong>1 permit (500 area)</strong> is
											prioritized over <strong>2p (750)</strong> and{" "}
											<strong>3p (1,000)</strong> since each extra permit only
											gives +250 area (50%). Existing bases with spare space
											show <strong>Fits on Base</strong> ranked by fewest
											permits.
											{!hasDepthData && (
												<>
													{" "}
													<strong style={{ color: "#fbbf24" }}>
														(Tip: remove this older snapshot and re-add from
														Chain Builder to populate full D# layer &amp;
														co-location links.)
													</strong>
												</>
											)}
										</Typography>
									</Paper>
								)}

								{guideViewMode === "map" ? (
									<SectorGuideChainMap
										layers={layers}
										plannedByBuildingTicker={sectorPlanned.byBuildingTicker}
										buyCxTickers={guideBuyCxTickers}
										sourcingByTicker={sectorSourcing}
										onSetSourcing={setGuideTickerSourcing}
										recipes={activeRecipes}
										selectedRecipeByTicker={sectorRecipeOverrides}
										onSetRecipe={setGuideTickerRecipe}
										extAssumedInfoByTicker={extAssumedInfoByTicker}
										cxLiquidityByTicker={cxLiquidityByTicker}
										coopAssignments={sectorCoopAssignments}
										onAddCoopAssignment={(a) =>
											saveSectorCoop([...sectorCoopAssignments, a])
										}
										onUpdateCoopAssignment={(id, patch) =>
											saveSectorCoop(
												sectorCoopAssignments.map((x) =>
													x.id === id ? { ...x, ...patch } : x,
												),
											)
										}
										onDeleteCoopAssignment={(id) =>
											saveSectorCoop(
												sectorCoopAssignments.filter((x) => x.id !== id),
											)
										}
										onCreateManualPlan={(item) => {
											setPendingPlanSectorId(guideSec.id);
											setPendingPlanPreload({
												group: {
													building: item.building,
													expertise: item.expertise,
													color: item.color,
													totalBldgs: item.bldgs,
													maxDepth: item.depth,
													items: [item],
												},
												allGuideGroups: effectiveGuideGroups,
												expertLevel: guideExpertLevel,
												plannedByBuildingTicker: sectorPlanned.byBuildingTicker,
												plannedOutputTickers: effectivePlannedOutputTickers,
												buyCxTickers: guideBuyCxTickers,
												label: `Manual Co-op · ${item.ticker}`,
												manualPlayerMode: true,
											});
											setCreatePlanOpen(true);
										}}
										availableLivePlans={availableLivePlans}
										sectorPlanFitSummary={sectorPlanFitSummary}
										onOpenChainBuilder={() => {
											setChainBuilderTargetSectorId(guideSec.id);
											setChainBuilderOpen(true);
										}}
										fullHeight
										plansByTicker={plansByTicker}
										bldgAreaMap={bldgAreaMap}
										canEdit={canEditEmpireChainSettings}
										findFitPlans={(item, neededArea) =>
											findFitPlans(item.deeperInputs, neededArea).map((fp) => ({
												planId: fp.plan.id,
												planName: fp.plan.name,
												permitsNeeded: fp.permitsNeeded,
												freeInTier: fp.freeInTier,
												relation: `Already produces input (${item.deeperInputs.slice(0, 3).join(", ")})`,
											}))
										}
										onFindPlanets={(item) => {
											setRankedPlanetSearch("");
											setRankedPlanetShowOccupied(false);
											setRankedPlanetModal({
												sectorId: guideSec.id,
												group: {
													building: item.building,
													expertise: item.expertise,
													color: item.color,
													totalBldgs: item.bldgs,
													maxDepth: item.depth,
													items: [item],
												},
												allGuideGroups: effectiveGuideGroups,
												expertLevel: guideExpertLevel,
												plannedByBuildingTicker: sectorPlanned.byBuildingTicker,
												plannedOutputTickers: effectivePlannedOutputTickers,
												buyCxTickers: guideBuyCxTickers,
											});
										}}
										onCreatePlan={(item) => {
											setPendingPlanSectorId(guideSec.id);
											setPendingPlanPreload({
												group: {
													building: item.building,
													expertise: item.expertise,
													color: item.color,
													totalBldgs: item.bldgs,
													maxDepth: item.depth,
													items: [item],
												},
												allGuideGroups: effectiveGuideGroups,
												expertLevel: guideExpertLevel,
												label: `${item.ticker} (${item.building})`,
												plannedByBuildingTicker: sectorPlanned.byBuildingTicker,
												plannedOutputTickers: effectivePlannedOutputTickers,
												buyCxTickers: guideBuyCxTickers,
											});
											setPreselectedPlanet(null);
											setSectorGuideId(null);
											setCreatePlanOpen(true);
										}}
										onOpenPlan={(pid) => {
											setSectorGuideId(null);
											navigate(`/dashboard/base-planner/${pid}?share=false`);
										}}
									/>
								) : guideViewMode === "bases" ? (
									<Box
										sx={{ display: "flex", flexDirection: "column", gap: 0.75 }}
									>
										{/* Permit Efficiency & Smart Min-Permit Controls */}
										<Paper
											variant="outlined"
											sx={{
												p: 0.8,
												bgcolor: "rgba(15,23,42,0.5)",
												borderColor: "rgba(148,163,184,0.22)",
											}}
										>
											<Box
												sx={{
													display: "flex",
													flexWrap: "wrap",
													alignItems: "center",
													justifyContent: "space-between",
													gap: 1,
												}}
											>
												<Box
													sx={{
														display: "flex",
														flexWrap: "wrap",
														alignItems: "center",
														gap: 1,
													}}
												>
													<TextField
														size="small"
														type="number"
														label="Min Util %"
														value={guideMinPermitUtilPct}
														onChange={(e) => {
															const v = Math.max(
																20,
																Math.min(
																	95,
																	Math.round(Number(e.target.value) || 65),
																),
															);
															setGuideMinPermitUtilPct(v);
															try {
																localStorage.setItem(
																	"punoted_guide_min_util_pct",
																	String(v),
																);
															} catch {}
														}}
														inputProps={{ min: 20, max: 95, step: 5 }}
														sx={{
															width: 92,
															"& .MuiInputBase-input": {
																py: 0.45,
																fontSize: "0.80rem",
															},
														}}
													/>
													<Select
														size="small"
														value={
															guideSmartMinPermit
																? "auto_cx"
																: guideLowUtilAction
														}
														disabled={guideSmartMinPermit}
														onChange={(e) => {
															const v =
																e.target.value === "auto_cx"
																	? "auto_cx"
																	: "warn";
															setGuideLowUtilAction(v);
															try {
																localStorage.setItem(
																	"punoted_guide_low_util_action",
																	v,
																);
															} catch {}
														}}
														sx={{
															height: 30,
															fontSize: "0.80rem",
															fontWeight: 700,
															minWidth: 165,
														}}
													>
														<MenuItem value="warn" sx={{ fontSize: "0.80rem" }}>
															Low Util: Warn only
														</MenuItem>
														<MenuItem
															value="auto_cx"
															sx={{ fontSize: "0.80rem" }}
														>
															Low Util: Auto CX (if safe)
														</MenuItem>
													</Select>
													<Select
														size="small"
														value={guidePermitStrategy}
														onChange={(e) => {
															const v = e.target.value as PermitStrategy;
															setGuidePermitStrategy(v);
															try {
																localStorage.setItem(
																	"punoted_guide_permit_strategy",
																	v,
																);
															} catch {}
														}}
														sx={{
															height: 30,
															fontSize: "0.80rem",
															fontWeight: 700,
															minWidth: 180,
														}}
													>
														<MenuItem
															value="prefer_1p"
															sx={{ fontSize: "0.80rem" }}
														>
															Permits: Prefer 1p (500/p)
														</MenuItem>
														<MenuItem
															value="balanced"
															sx={{ fontSize: "0.80rem" }}
														>
															Permits: Balanced (fewer wins)
														</MenuItem>
														<MenuItem
															value="consolidate_3p"
															sx={{ fontSize: "0.80rem" }}
														>
															Permits: Stack 2p/3p (fewer bases)
														</MenuItem>
													</Select>
													<TextField
														size="small"
														type="number"
														label="Max Jumps"
														value={guideMaxJumps}
														onChange={(e) => {
															const v = Math.max(
																0,
																Math.min(
																	50,
																	Math.round(Number(e.target.value) || 0),
																),
															);
															setGuideMaxJumps(v);
															try {
																localStorage.setItem(
																	"punoted_guide_max_jumps",
																	String(v),
																);
															} catch {}
														}}
														inputProps={{ min: 0, max: 50 }}
														helperText={guideMaxJumps === 0 ? "Any" : undefined}
														sx={{
															width: 88,
															"& .MuiInputBase-input": {
																py: 0.45,
																fontSize: "0.80rem",
															},
														}}
													/>
												</Box>
												<Tooltip title="Aggressively consolidates small bases (same-tier & +1p upgrades that save a base) and moves low-utilization bases to CX when market volume safely supports it.">
													<FormControlLabel
														sx={{ m: 0 }}
														control={
															<Switch
																size="small"
																color="warning"
																checked={guideSmartMinPermit}
																onChange={(e) => {
																	const next = e.target.checked;
																	setGuideSmartMinPermit(next);
																	try {
																		localStorage.setItem(
																			"punoted_guide_smart_min_permit",
																			String(next),
																		);
																	} catch {}
																}}
															/>
														}
														label={
															<Typography
																variant="caption"
																fontWeight={800}
																sx={{
																	fontSize: "0.80rem",
																	color: guideSmartMinPermit
																		? "#fbbf24"
																		: "text.secondary",
																}}
															>
																Smart Min-Permit
															</Typography>
														}
													/>
												</Tooltip>
											</Box>
										</Paper>

										{sectorBasePlan && (
											<>
												<Box
													sx={{
														display: "flex",
														flexWrap: "wrap",
														alignItems: "center",
														gap: 0.55,
													}}
												>
													<Chip
														size="small"
														color="primary"
														variant="outlined"
														label={`${sectorBasePlan.summary.totalBases} base${sectorBasePlan.summary.totalBases === 1 ? "" : "s"}`}
														sx={{
															height: 20,
															fontSize: "0.75rem",
															fontWeight: 700,
														}}
													/>
													<Chip
														size="small"
														variant="outlined"
														label={`${sectorBasePlan.summary.totalPermits} total permit${sectorBasePlan.summary.totalPermits === 1 ? "" : "s"}`}
														sx={{
															height: 20,
															fontSize: "0.75rem",
															fontWeight: 700,
														}}
													/>
													<Chip
														size="small"
														color="info"
														variant="outlined"
														label={`${sectorBasePlan.summary.mixedBases} mixed`}
														sx={{
															height: 20,
															fontSize: "0.75rem",
															fontWeight: 700,
														}}
													/>
													{sectorBasePlan.summary.permitUpgrades > 0 && (
														<Chip
															size="small"
															color="warning"
															variant="outlined"
															label={`${sectorBasePlan.summary.permitUpgrades} +1p upgrade${sectorBasePlan.summary.permitUpgrades === 1 ? "" : "s"}`}
															sx={{
																height: 20,
																fontSize: "0.75rem",
																fontWeight: 700,
															}}
														/>
													)}
													{sectorBasePlan.summary.lowUtilBases > 0 && (
														<Chip
															size="small"
															color="warning"
															label={`${sectorBasePlan.summary.lowUtilBases} low util (<${guideMinPermitUtilPct}%)`}
															sx={{
																height: 20,
																fontSize: "0.75rem",
																fontWeight: 800,
															}}
														/>
													)}
													{sectorBasePlan.summary.autoCxCount > 0 && (
														<Chip
															size="small"
															color="info"
															label={`${sectorBasePlan.summary.autoCxCount} moved → CX`}
															sx={{
																height: 20,
																fontSize: "0.75rem",
																fontWeight: 800,
															}}
														/>
													)}
													<Chip
														size="small"
														color="success"
														variant="outlined"
														label={`${sectorBasePlan.summary.alreadyPlannedItems} already planned`}
														sx={{
															height: 20,
															fontSize: "0.75rem",
															fontWeight: 700,
														}}
													/>
												</Box>

												{sectorBasePlan.bases.length === 0 ? (
													<Alert severity="success" sx={{ py: 0.5 }}>
														All guide quotas are already planned across your
														sector!
													</Alert>
												) : (
													sectorBasePlan.bases.map((sb, idx) => (
														<Paper
															key={sb.id}
															variant="outlined"
															sx={{
																p: 0.85,
																bgcolor: "rgba(15,23,42,0.55)",
																borderColor: sb.isMixed
																	? "rgba(56,189,248,0.35)"
																	: "rgba(148,163,184,0.2)",
																borderLeft: `3px solid ${sb.color}`,
																display: "flex",
																flexDirection: "column",
																gap: 0.5,
															}}
														>
															<Box
																sx={{
																	display: "flex",
																	flexWrap: "wrap",
																	alignItems: "center",
																	justifyContent: "space-between",
																	gap: 0.6,
																}}
															>
																<Box
																	sx={{
																		display: "flex",
																		flexWrap: "wrap",
																		alignItems: "center",
																		gap: 0.55,
																	}}
																>
																	<Typography
																		variant="caption"
																		fontWeight={800}
																		sx={{
																			color: "#e2e8f0",
																			fontSize: "0.80rem",
																		}}
																	>
																		Base #{idx + 1} · {sb.primaryBuilding}
																	</Typography>
																	{sb.baseCount > 1 && (
																		<Chip
																			size="small"
																			color="secondary"
																			label={`×${sb.baseCount} identical`}
																			sx={{
																				height: 18,
																				fontSize: "0.68rem",
																				fontWeight: 800,
																			}}
																		/>
																	)}
																	<Chip
																		size="small"
																		label={`L${sb.layerDepth}`}
																		sx={{
																			height: 18,
																			fontSize: "0.68rem",
																			fontWeight: 700,
																			bgcolor: "rgba(148,163,184,0.18)",
																		}}
																	/>
																	<Chip
																		size="small"
																		color={
																			sb.permitLevel === 1
																				? "success"
																				: sb.permitLevel === 2
																					? "warning"
																					: "default"
																		}
																		variant="outlined"
																		label={`${sb.permitLevel}p · ${sb.totalArea}/${sb.tierCap} (${sb.utilizationPct}%)`}
																		sx={{
																			height: 18,
																			fontSize: "0.68rem",
																			fontWeight: 700,
																		}}
																	/>
																	{sb.isMixed && (
																		<Chip
																			size="small"
																			color="info"
																			label="MIXED"
																			sx={{
																				height: 18,
																				fontSize: "0.68rem",
																				fontWeight: 800,
																			}}
																		/>
																	)}
																	{sb.permitUpgraded && (
																		<Tooltip
																			title={
																				sb.permitUpgradeReason ||
																				"Permit upgraded to consolidate a synergistic base"
																			}
																		>
																			<Chip
																				size="small"
																				color="warning"
																				label="+1p CONSOLIDATED"
																				sx={{
																					height: 18,
																					fontSize: "0.68rem",
																					fontWeight: 800,
																				}}
																			/>
																		</Tooltip>
																	)}
																	{sb.lowUtilization && (
																		<Tooltip
																			title={
																				sb.lowUtilCxCheck?.reason ||
																				`Permit utilization ${sb.utilizationPct}% is below ${guideMinPermitUtilPct}%`
																			}
																		>
																			<Chip
																				size="small"
																				color="warning"
																				variant="outlined"
																				label={`LOW UTIL (${sb.utilizationPct}%)`}
																				sx={{
																					height: 18,
																					fontSize: "0.68rem",
																					fontWeight: 800,
																				}}
																			/>
																		</Tooltip>
																	)}
																</Box>
																{canEditEmpireChainSettings && (
																	<Box
																		sx={{
																			display: "flex",
																			alignItems: "center",
																			gap: 0.5,
																		}}
																	>
																		<Button
																			size="small"
																			variant="outlined"
																			color="success"
																			onClick={() => {
																				// Search planets for the PRIMARY material only (never lock into a rare 3-resource combo!)
																				// Ranked Planets will calculate real yield + adapt the best mix (e.g. FEO -> +FE) for each planet!
																				const primaryEntry =
																					sb.entries.find((e) => e.isPrimary) ||
																					sb.entries[0];
																				const primaryOnlyGroup: MergedGuideGroup =
																					primaryEntry
																						? {
																								building: primaryEntry.building,
																								expertise:
																									primaryEntry.expertise,
																								color: sb.color,
																								totalBldgs: primaryEntry.amount,
																								maxDepth: sb.layerDepth,
																								items: [
																									{
																										ticker: primaryEntry.ticker,
																										qtyPerDay:
																											primaryEntry.qtyPerDay,
																										bldgs: primaryEntry.amount,
																										depth: sb.layerDepth,
																										inputs: primaryEntry.inputs,
																										recipeId:
																											primaryEntry.recipeId ||
																											undefined,
																									},
																								],
																							}
																						: sb.group;
																				setRankedPlanetSearch("");
																				setRankedPlanetShowOccupied(false);
																				setRankedPlanetModal({
																					sectorId: guideSec.id,
																					group: primaryOnlyGroup,
																					allGuideGroups: effectiveGuideGroups,
																					expertLevel: guideExpertLevel,
																					plannedByBuildingTicker:
																						sectorPlanned.byBuildingTicker,
																					plannedOutputTickers:
																						effectivePlannedOutputTickers,
																					buyCxTickers: guideBuyCxTickers,
																				});
																			}}
																			sx={{
																				py: 0.1,
																				px: 0.65,
																				fontSize: "0.68rem",
																				fontWeight: 700,
																				textTransform: "none",
																			}}
																		>
																			Planets
																		</Button>
																		<Button
																			size="small"
																			variant="contained"
																			startIcon={
																				<AddIcon sx={{ fontSize: 13 }} />
																			}
																			onClick={() => {
																				setPendingPlanSectorId(guideSec.id);
																				setPendingPlanPreload({
																					group: sb.group,
																					allGuideGroups: effectiveGuideGroups,
																					expertLevel: guideExpertLevel,
																					label: `Base #${idx + 1} · ${sb.primaryBuilding}${sb.isMixed ? " (Mixed)" : ""}`,
																					plannedByBuildingTicker:
																						sectorPlanned.byBuildingTicker,
																					plannedOutputTickers:
																						effectivePlannedOutputTickers,
																					buyCxTickers: guideBuyCxTickers,
																					fixedPayload: sb.payload,
																					permitUpgradeReason:
																						sb.permitUpgradeReason,
																				});
																				setPreselectedPlanet(null);
																				setSectorGuideId(null);
																				setCreatePlanOpen(true);
																			}}
																			sx={{
																				py: 0.1,
																				px: 0.65,
																				fontSize: "0.68rem",
																				fontWeight: 700,
																				textTransform: "none",
																			}}
																		>
																			Create Base
																		</Button>
																	</Box>
																)}
															</Box>

															<Box
																sx={{
																	display: "flex",
																	flexWrap: "wrap",
																	gap: 0.45,
																}}
															>
																{sb.entries.map((e, eIdx) => (
																	<Tooltip
																		key={`${e.building}-${e.ticker}-${eIdx}`}
																		title={
																			e.isPrimary
																				? "Primary quota (filled first)"
																				: `Mixed in: ${e.mixReason || "consolidated"}`
																		}
																	>
																		<Chip
																			size="small"
																			color={e.isPrimary ? "primary" : "info"}
																			variant={
																				e.isPrimary ? "outlined" : "filled"
																			}
																			label={`${e.amount}× ${e.building} → ${e.ticker}${e.isPrimary ? "" : " (mix)"}`}
																			sx={{
																				height: 20,
																				fontSize: "0.75rem",
																				fontWeight: 700,
																			}}
																		/>
																	</Tooltip>
																))}
															</Box>

															{sb.permitUpgradeReason && (
																<Typography
																	variant="caption"
																	sx={{ fontSize: "0.75rem", color: "#fbbf24" }}
																>
																	{sb.permitUpgradeReason}
																</Typography>
															)}

															{sb.permitTradeoffNote && (
																<Typography
																	variant="caption"
																	color="text.secondary"
																	sx={{ fontSize: "0.68rem" }}
																>
																	{sb.permitTradeoffNote}
																</Typography>
															)}

															{sb.lowUtilization && sb.lowUtilCxCheck && (
																<Typography
																	variant="caption"
																	sx={{
																		fontSize: "0.75rem",
																		color:
																			sb.lowUtilCxCheck.status === "supported"
																				? "#7dd3fc"
																				: "#fbbf24",
																	}}
																>
																	Low permit usage ({sb.totalArea}/{sb.tierCap}{" "}
																	= {sb.utilizationPct}% &lt;{" "}
																	{guideMinPermitUtilPct}%):{" "}
																	{sb.lowUtilCxCheck.reason}
																</Typography>
															)}

															{(sb.inputCheck.onBase.length > 0 ||
																sb.inputCheck.planned.length > 0 ||
																sb.inputCheck.cx.length > 0 ||
																sb.inputCheck.missing.length > 0) && (
																<Box
																	sx={{
																		display: "flex",
																		flexWrap: "wrap",
																		alignItems: "center",
																		gap: 0.4,
																	}}
																>
																	<Typography
																		variant="caption"
																		color="text.secondary"
																		sx={{
																			fontSize: "0.68rem",
																			fontWeight: 700,
																		}}
																	>
																		Inputs:
																	</Typography>
																	{sb.inputCheck.onBase.map((t) => (
																		<Chip
																			key={`ob-${t}`}
																			size="small"
																			color="success"
																			variant="outlined"
																			label={`${t} (on-base)`}
																			sx={{
																				height: 17,
																				fontSize: "0.68rem",
																				fontWeight: 600,
																			}}
																		/>
																	))}
																	{sb.inputCheck.planned.map((t) => (
																		<Chip
																			key={`pl-${t}`}
																			size="small"
																			color="success"
																			variant="outlined"
																			label={`${t} (planned)`}
																			sx={{
																				height: 17,
																				fontSize: "0.68rem",
																				fontWeight: 600,
																			}}
																		/>
																	))}
																	{sb.inputCheck.cx.map((t) => (
																		<Chip
																			key={`cx-${t}`}
																			size="small"
																			color="info"
																			variant="outlined"
																			label={`${t} (CX)`}
																			sx={{
																				height: 17,
																				fontSize: "0.68rem",
																				fontWeight: 600,
																			}}
																		/>
																	))}
																	{sb.inputCheck.missing.map((t) => (
																		<Chip
																			key={`ms-${t}`}
																			size="small"
																			color="warning"
																			variant="outlined"
																			label={`${t} (unplanned)`}
																			sx={{
																				height: 17,
																				fontSize: "0.68rem",
																				fontWeight: 700,
																			}}
																		/>
																	))}
																</Box>
															)}
														</Paper>
													))
												)}

												{sectorBasePlan.autoCxItems.length > 0 && (
													<Paper
														variant="outlined"
														sx={{
															p: 0.85,
															bgcolor: "rgba(56,189,248,0.06)",
															borderColor: "rgba(56,189,248,0.3)",
														}}
													>
														<Typography
															variant="caption"
															fontWeight={800}
															sx={{
																color: "#7dd3fc",
																display: "block",
																mb: 0.5,
															}}
														>
															Moved to CX — Saved{" "}
															{sectorBasePlan.autoCxItems.length} Low-Util Base
															{sectorBasePlan.autoCxItems.length === 1
																? ""
																: "s"}
														</Typography>
														<Box
															sx={{
																display: "flex",
																flexDirection: "column",
																gap: 0.35,
															}}
														>
															{sectorBasePlan.autoCxItems.map((cx) => (
																<Typography
																	key={`${cx.building}-${cx.ticker}`}
																	variant="caption"
																	color="text.secondary"
																	sx={{ fontSize: "0.75rem" }}
																>
																	<strong style={{ color: "#e2e8f0" }}>
																		{cx.ticker}
																	</strong>{" "}
																	(was {cx.amount}× {cx.building}, {cx.oldArea}/
																	{cx.oldTierCap} = {cx.oldUtilPct}%) →{" "}
																	<strong>{cx.cxCheck.reason}</strong>
																	{cx.cxCheck.dailyCost != null
																		? ` · ~$${Math.round(cx.cxCheck.dailyCost).toLocaleString()}/d`
																		: ""}
																</Typography>
															))}
														</Box>
													</Paper>
												)}
											</>
										)}
									</Box>
								) : guideViewMode === "layers" ? (
									<Box
										sx={{ display: "flex", flexDirection: "column", gap: 0.85 }}
									>
										{layers.map((layer) => (
											<Paper
												key={layer.depth}
												variant="outlined"
												sx={{
													p: 0.9,
													bgcolor: "rgba(15,23,42,0.5)",
													borderColor: "rgba(148,163,184,0.2)",
												}}
											>
												<Box
													sx={{
														display: "flex",
														flexWrap: "wrap",
														alignItems: "center",
														justifyContent: "space-between",
														gap: 0.5,
														mb: 0.6,
													}}
												>
													<Typography
														variant="caption"
														fontWeight={800}
														sx={{ color: "#a5b4fc", fontSize: "0.80rem" }}
													>
														{layer.label}
													</Typography>
													<Typography
														variant="caption"
														color="text.secondary"
														sx={{ fontSize: "0.75rem" }}
													>
														{layer.items.length} material
														{layer.items.length > 1 ? "s" : ""} · ~
														{Math.ceil(layer.totalBldgs)} bldgs
													</Typography>
												</Box>
												<Box
													sx={{
														display: "flex",
														flexDirection: "column",
														gap: 0.5,
													}}
												>
													{layer.items.map((it) => {
														const itemKey = `${it.building.toUpperCase()}:${it.ticker.toUpperCase()}`;
														const itemHave = Math.floor(
															sectorPlanned.byBuildingTicker[itemKey] || 0,
														);
														const itemNeed = Math.max(1, Math.ceil(it.bldgs));
														const itemDone = itemHave >= itemNeed;
														const itemArea =
															Math.max(0, itemNeed - itemHave) *
															(bldgAreaMap.get(it.building.toUpperCase()) ||
																20);
														const fitPlans = findFitPlans(
															it.deeperInputs,
															Math.max(
																bldgAreaMap.get(it.building.toUpperCase()) ||
																	20,
																itemArea,
															),
														);
														return (
															<Box
																key={`${it.building}-${it.ticker}`}
																sx={{
																	p: 0.65,
																	borderRadius: 1,
																	bgcolor: itemDone
																		? "rgba(22,163,74,0.08)"
																		: "rgba(9,11,20,0.6)",
																	borderLeft: `3px solid ${itemDone ? "#22c55e" : it.color}`,
																	display: "flex",
																	flexWrap: "wrap",
																	alignItems: "center",
																	justifyContent: "space-between",
																	gap: 0.6,
																}}
															>
																<Box
																	sx={{
																		display: "flex",
																		flexWrap: "wrap",
																		alignItems: "center",
																		gap: 0.6,
																		minWidth: 0,
																	}}
																>
																	<Typography
																		variant="caption"
																		fontWeight={800}
																		sx={{ fontSize: "0.80rem" }}
																	>
																		{it.ticker}
																	</Typography>
																	<Chip
																		size="small"
																		label={`${itemHave}/${itemNeed}× ${it.building}`}
																		sx={{
																			height: 19,
																			fontSize: "0.68rem",
																			fontWeight: 700,
																			bgcolor: `${it.color}26`,
																			color: it.color,
																		}}
																	/>
																	{itemDone ? (
																		<Chip
																			size="small"
																			color="success"
																			label="PLANNED"
																			sx={{
																				height: 18,
																				fontSize: "0.68rem",
																				fontWeight: 800,
																			}}
																		/>
																	) : (
																		<Typography
																			variant="caption"
																			color="text.secondary"
																			sx={{ fontSize: "0.75rem" }}
																		>
																			{Math.ceil(it.qtyPerDay)}/d ·{" "}
																			{itemNeed - itemHave} left (~{itemArea}{" "}
																			area)
																		</Typography>
																	)}
																	{it.deeperInputs.length > 0 && (
																		<Tooltip
																			title={`Uses deeper-layer input(s): ${it.deeperInputs.join(", ")} — producing together saves transport & permits!`}
																		>
																			<Chip
																				size="small"
																				variant="outlined"
																				label={`Co-locate w/ ${it.deeperInputs.slice(0, 3).join(", ")}${it.deeperInputs.length > 3 ? "…" : ""}`}
																				sx={{
																					height: 19,
																					fontSize: "0.68rem",
																					fontWeight: 700,
																					color: "#c4b5fd",
																					borderColor: "rgba(196,181,253,0.4)",
																				}}
																			/>
																		</Tooltip>
																	)}
																	{fitPlans.map((fp) => (
																		<Tooltip
																			key={fp.plan.id}
																			title={`Adding ~${itemArea} area leaves this base at ${fp.permitsNeeded} permit${fp.permitsNeeded > 1 ? "s" : ""} (${fp.permitsNeeded === 1 ? "500" : fp.permitsNeeded === 2 ? "750 (+250)" : "1,000 (+250)"} max)`}
																		>
																			<Chip
																				size="small"
																				color={
																					fp.permitsNeeded === 1
																						? "success"
																						: fp.permitsNeeded === 2
																							? "warning"
																							: "default"
																				}
																				variant="outlined"
																				label={`Fits ${fp.plan.name} · ${fp.permitsNeeded}p (${fp.freeInTier} free)`}
																				onClick={() => {
																					setSectorGuideId(null);
																					navigate(
																						`/dashboard/base-planner/${fp.plan.id}?share=false`,
																					);
																				}}
																				sx={{
																					height: 19,
																					fontSize: "0.68rem",
																					fontWeight: 700,
																					cursor: "pointer",
																				}}
																			/>
																		</Tooltip>
																	))}
																</Box>
																{canEditEmpireChainSettings && (
																	<Button
																		size="small"
																		variant="outlined"
																		color="success"
																		onClick={() => {
																			setRankedPlanetSearch("");
																			setRankedPlanetShowOccupied(false);
																			setRankedPlanetModal({
																				sectorId: guideSec.id,
																				group: {
																					building: it.building,
																					expertise: it.expertise,
																					color: it.color,
																					totalBldgs: it.bldgs,
																					maxDepth: it.depth,
																					items: [it],
																				},
																				allGuideGroups: effectiveGuideGroups,
																				expertLevel: guideExpertLevel,
																				plannedByBuildingTicker:
																					sectorPlanned.byBuildingTicker,
																				plannedOutputTickers:
																					effectivePlannedOutputTickers,
																				buyCxTickers: guideBuyCxTickers,
																			});
																		}}
																		sx={{
																			py: 0.1,
																			px: 0.65,
																			fontSize: "0.68rem",
																			fontWeight: 700,
																			textTransform: "none",
																			flexShrink: 0,
																		}}
																	>
																		Planets
																	</Button>
																)}
															</Box>
														);
													})}
												</Box>
											</Paper>
										))}
									</Box>
								) : (
									<Box
										sx={{ display: "flex", flexDirection: "column", gap: 0.75 }}
									>
										{merged.groups.map((g) => {
											const have = builtCounts[g.building] || 0;
											const need = Math.max(1, Math.ceil(g.totalBldgs));
											const done = have >= need;
											const allRanked = !done
												? recommendPlanetsForGroup(
														planetsCatalog?.planets || [],
														g,
														occupiedSet,
														0,
													)
												: [];
											const isExt = isExtractionGroup(g);
											const hasTrueFinal =
												!isExt &&
												g.items.some(
													(it) =>
														it.isTarget ||
														(it.inputs?.length &&
															!consumedTickers.has(it.ticker.toUpperCase())),
												);
											const stageLabel = isExt
												? "EXTRACT"
												: hasTrueFinal
													? "FINAL"
													: (g.maxDepth || 0) > 0
														? `MID · D${g.maxDepth}`
														: "INTERMEDIATE";
											return (
												<Box
													key={g.building}
													sx={{
														p: 0.9,
														borderRadius: 1,
														bgcolor: "rgba(15,23,42,0.55)",
														border: "1px solid rgba(148,163,184,0.16)",
														borderLeft: `3px solid ${g.color}`,
													}}
												>
													<Box
														sx={{
															display: "flex",
															flexWrap: "wrap",
															alignItems: "center",
															justifyContent: "space-between",
															gap: 0.75,
															mb: 0.5,
														}}
													>
														<Box
															sx={{
																display: "flex",
																flexWrap: "wrap",
																alignItems: "center",
																gap: 0.65,
															}}
														>
															<Chip
																size="small"
																label={stageLabel}
																sx={{
																	height: 17,
																	fontSize: "0.68rem",
																	fontWeight: 800,
																	bgcolor: isExt
																		? "rgba(180,83,9,0.28)"
																		: "rgba(148,163,184,0.18)",
																	color: isExt ? "#fdba74" : "#e2e8f0",
																}}
															/>
															<Typography
																variant="caption"
																fontWeight={800}
																sx={{ color: g.color }}
															>
																{g.building}
															</Typography>
															<Typography
																variant="caption"
																color="text.secondary"
															>
																{g.expertise} · {have}/{need} built (
																{permitHint(
																	g.building,
																	Math.max(0, need - have),
																)}
																)
															</Typography>
															{done ? (
																<Chip
																	size="small"
																	color="success"
																	label="DONE"
																	sx={{
																		height: 17,
																		fontSize: "0.68rem",
																		fontWeight: 800,
																	}}
																/>
															) : (
																<Chip
																	size="small"
																	color="error"
																	variant="outlined"
																	label={`${need - have} missing`}
																	sx={{
																		height: 17,
																		fontSize: "0.68rem",
																		fontWeight: 800,
																	}}
																/>
															)}
															{!done && g.totalBldgs <= 3 && (
																<Chip
																	size="small"
																	color="warning"
																	variant="outlined"
																	label="Mixable"
																	sx={{
																		height: 17,
																		fontSize: "0.68rem",
																		fontWeight: 800,
																	}}
																/>
															)}
														</Box>
														{canEditEmpireChainSettings && (
															<Box
																sx={{
																	display: "flex",
																	alignItems: "center",
																	gap: 0.5,
																}}
															>
																{!done && (
																	<Button
																		size="small"
																		variant="outlined"
																		color="success"
																		onClick={() => {
																			setRankedPlanetSearch("");
																			setRankedPlanetShowOccupied(false);
																			setRankedPlanetModal({
																				sectorId: guideSec.id,
																				group: g,
																				allGuideGroups: effectiveGuideGroups,
																				expertLevel: guideExpertLevel,
																				plannedByBuildingTicker:
																					sectorPlanned.byBuildingTicker,
																				plannedOutputTickers:
																					effectivePlannedOutputTickers,
																				buyCxTickers: guideBuyCxTickers,
																			});
																		}}
																		sx={{
																			py: 0.15,
																			px: 0.7,
																			fontSize: "0.75rem",
																			fontWeight: 700,
																			textTransform: "none",
																		}}
																	>
																		Ranked Planets ({allRanked.length})
																	</Button>
																)}
																<Button
																	size="small"
																	variant="outlined"
																	startIcon={<AddIcon sx={{ fontSize: 13 }} />}
																	onClick={() => {
																		setPendingPlanSectorId(guideSec.id);
																		setPendingPlanPreload({
																			group: g,
																			allGuideGroups: effectiveGuideGroups,
																			expertLevel: guideExpertLevel,
																			label: `${g.building} (${g.expertise})`,
																			plannedByBuildingTicker:
																				sectorPlanned.byBuildingTicker,
																			plannedOutputTickers:
																				effectivePlannedOutputTickers,
																			buyCxTickers: guideBuyCxTickers,
																		});
																		setPreselectedPlanet(null);
																		setSectorGuideId(null);
																		setCreatePlanOpen(true);
																	}}
																	sx={{
																		py: 0.15,
																		px: 0.7,
																		fontSize: "0.75rem",
																		fontWeight: 700,
																		textTransform: "none",
																	}}
																>
																	Add Plan
																</Button>
															</Box>
														)}
													</Box>
													<Box
														sx={{
															display: "flex",
															flexWrap: "wrap",
															gap: 0.5,
															width: "100%",
															minWidth: 0,
														}}
													>
														{g.items.map((it) => {
															const ih = Math.floor(
																sectorPlanned.byBuildingTicker[
																	`${g.building.toUpperCase()}:${it.ticker.toUpperCase()}`
																] || 0,
															);
															const ineed = Math.max(1, Math.ceil(it.bldgs));
															const idone = ih >= ineed;
															return (
																<Chip
																	key={it.ticker}
																	size="small"
																	color={idone ? "success" : "default"}
																	variant="outlined"
																	label={
																		ih > 0
																			? `${it.ticker} · ${ih}/${ineed}×`
																			: `${it.ticker} · ${it.bldgs.toFixed(1)}×`
																	}
																	sx={{
																		height: 22,
																		flexShrink: 0,
																		fontSize: "0.75rem",
																		fontWeight: 700,
																		"& .MuiChip-label": {
																			whiteSpace: "nowrap",
																		},
																	}}
																/>
															);
														})}
													</Box>
												</Box>
											);
										})}
									</Box>
								)}

								{merged.buyList.length > 0 && !isMapFullscreen && (
									<Paper
										variant="outlined"
										sx={{
											p: 0.9,
											bgcolor: "rgba(15,23,42,0.45)",
											borderColor: "rgba(56,189,248,0.28)",
										}}
									>
										<Typography
											variant="caption"
											fontWeight={800}
											color="info.light"
											sx={{ display: "block", mb: 0.5 }}
										>
											Buy from CX ({merged.buyList.length} combined)
										</Typography>
										<Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.5 }}>
											{merged.buyList.map((b) => (
												<Chip
													key={b.ticker}
													size="small"
													color="info"
													variant="outlined"
													label={`${b.ticker} · ${Math.ceil(b.qtyPerDay)}/d`}
													sx={{
														height: 22,
														flexShrink: 0,
														fontSize: "0.75rem",
														fontWeight: 700,
													}}
												/>
											))}
										</Box>
									</Paper>
								)}
							</DialogContent>
							{!isMapFullscreen && (
								<DialogActions sx={{ px: 2, py: 1 }}>
									{canEditEmpireChainSettings && (
										<Button
											size="small"
											variant="contained"
											startIcon={<AddIcon fontSize="small" />}
											onClick={() => {
												setPendingPlanSectorId(guideSec.id);
												setPendingPlanPreload(null);
												setPreselectedPlanet(null);
												setSectorGuideId(null);
												setCreatePlanOpen(true);
											}}
										>
											+ Add Base Plan to "{guideSec.name}"
										</Button>
									)}
								</DialogActions>
							)}
						</Dialog>
					);
				})()}

				{/* Full Ranked Planet Picker Dialog (never auto-selects; supports stacking copies on occupied planets!) */}
				{(() => {
					if (!rankedPlanetModal) return null;
					const {
						sectorId,
						group,
						allGuideGroups,
						expertLevel,
						plannedByBuildingTicker,
						plannedOutputTickers,
						buyCxTickers,
						fixedPayload,
						permitUpgradeReason,
					} = rankedPlanetModal;
					const occupiedSet = new Set<string>();
					for (const s of userSites || []) {
						const nat = String(
							(s as any)?.planet_natural_id ||
								(s as any)?.PlanetIdentifier ||
								"",
						).toUpperCase();
						if (nat) occupiedSet.add(nat);
					}
					for (const p of myPlans) {
						const nat = String(p.planet_natural_id || "").toUpperCase();
						if (nat) occupiedSet.add(nat);
					}
					const q = rankedPlanetSearch.trim().toUpperCase();
					const candidateMixGroups = allGuideGroups;
					const rawRanked = recommendPlanetsForGroup(
						planetsCatalog?.planets || [],
						group,
						occupiedSet,
						0,
						{
							includeOccupied: rankedPlanetShowOccupied,
							distancesBySystem,
							maxJumps: guideMaxJumps,
							allowNoCogcFallback:
								group.items.length > 1 || isExtractionGroup(group),
						},
					).filter((r) => {
						if (!q) return true;
						return (
							r.planet.naturalid.toUpperCase().includes(q) ||
							String(r.planet.name || "")
								.toUpperCase()
								.includes(q) ||
							r.reason.toUpperCase().includes(q)
						);
					});
					// Adapt the mix live to each recommended planet's REAL resources & CoGC!
					const ranked = rawRanked
						.slice(0, 40)
						.map((r) => {
							const adaptedPayload =
								fixedPayload ||
								buildPreloadedPlanPayload({
									primaryGroup: group,
									candidateMixGroups,
									selectedPlanet: r.planet,
									buildings: activeBuildings,
									recipes: activeRecipes,
									expertLevel,
									includeMixSuggestions: true,
									requireReadyMixInputs: true,
									planetAwareMix: true,
									plannedByBuildingTicker,
									subtractPlanned: true,
									plannedOutputTickers,
									buyCxTickers,
								});
							const tierCap =
								adaptedPayload.permitLevel === 1
									? 500
									: adaptedPayload.permitLevel === 2
										? 750
										: 1000;
							const utilPct = Math.min(
								100,
								Math.round((adaptedPayload.totalArea / tierCap) * 100),
							);
							const mixBonus = fixedPayload
								? 0
								: Math.round(utilPct * 0.25) +
									adaptedPayload.mixedSuggestions.length * 8;
							return {
								...r,
								adaptedPayload,
								tierCap,
								utilPct,
								score: r.score + mixBonus,
							};
						})
						.sort(
							(a, b) =>
								b.score - a.score || (a.jumps ?? 999) - (b.jumps ?? 999),
						);
					return (
						<Dialog
							open
							onClose={() => setRankedPlanetModal(null)}
							maxWidth="md"
							fullWidth
							PaperProps={{
								sx: {
									bgcolor: "#0d1020",
									backgroundImage: "none",
									maxHeight: "86vh",
								},
							}}
						>
							<DialogTitle
								sx={{
									py: 1.1,
									px: 2,
									display: "flex",
									alignItems: "center",
									justifyContent: "space-between",
									gap: 1,
								}}
							>
								<Box
									sx={{
										display: "flex",
										flexWrap: "wrap",
										alignItems: "center",
										gap: 0.75,
									}}
								>
									<Typography variant="subtitle1" fontWeight={800}>
										Ranked Planets — {group.building} ({group.expertise})
									</Typography>
									<Chip
										size="small"
										label={
											rawRanked.length > ranked.length
												? `top ${ranked.length} of ${rawRanked.length}`
												: `${ranked.length} matching`
										}
										sx={{ height: 20, fontSize: "0.75rem", fontWeight: 700 }}
									/>
								</Box>
								<Button size="small" onClick={() => setRankedPlanetModal(null)}>
									Close
								</Button>
							</DialogTitle>
							<Divider />
							<DialogContent
								sx={{
									p: 1.5,
									display: "flex",
									flexDirection: "column",
									gap: 1,
									overflowX: "hidden",
								}}
							>
								<Box
									sx={{
										display: "flex",
										flexWrap: "wrap",
										alignItems: "center",
										justifyContent: "space-between",
										gap: 1,
									}}
								>
									<TextField
										size="small"
										placeholder="Search planet ID, name, or resource…"
										value={rankedPlanetSearch}
										onChange={(e) => setRankedPlanetSearch(e.target.value)}
										sx={{ width: { xs: "100%", sm: 240 } }}
									/>
									<TextField
										size="small"
										type="number"
										label="Max Jumps"
										value={guideMaxJumps}
										onChange={(e) => {
											const v = Math.max(
												0,
												Math.min(50, Math.round(Number(e.target.value) || 0)),
											);
											setGuideMaxJumps(v);
											try {
												localStorage.setItem(
													"punoted_guide_max_jumps",
													String(v),
												);
											} catch {}
										}}
										inputProps={{ min: 0, max: 50 }}
										sx={{ width: 92 }}
									/>
									<FormControlLabel
										control={
											<Switch
												size="small"
												checked={rankedPlanetShowOccupied}
												onChange={(e) =>
													setRankedPlanetShowOccupied(e.target.checked)
												}
											/>
										}
										label={
											<Typography variant="caption" fontWeight={600}>
												Include occupied (stack group copies)
											</Typography>
										}
										sx={{ m: 0 }}
									/>
								</Box>
								<TableContainer
									sx={{
										maxHeight: 420,
										border: "1px solid rgba(255,255,255,0.08)",
										borderRadius: 1,
									}}
								>
									<Table
										size="small"
										stickyHeader
										sx={{ width: "100%", tableLayout: "fixed" }}
									>
										<TableHead>
											<TableRow>
												<TableCell
													sx={{ width: 48, fontWeight: 800, px: 0.75 }}
												>
													#
												</TableCell>
												<TableCell sx={{ fontWeight: 800, px: 0.75 }}>
													Planet
												</TableCell>
												<TableCell
													sx={{ width: 145, fontWeight: 800, px: 0.75 }}
												>
													Match
												</TableCell>
												<TableCell
													sx={{ width: 220, fontWeight: 800, px: 0.75 }}
												>
													Adapted Mix
												</TableCell>
												<TableCell
													align="right"
													sx={{ width: 62, fontWeight: 800, px: 0.75 }}
												>
													Score
												</TableCell>
												<TableCell
													align="center"
													sx={{ width: 84, fontWeight: 800, px: 0.5 }}
												>
													Action
												</TableCell>
											</TableRow>
										</TableHead>
										<TableBody>
											{ranked.slice(0, 150).map((r, idx) => (
												<TableRow key={r.planet.planetid} hover>
													<TableCell
														sx={{
															fontSize: "0.80rem",
															fontWeight: 700,
															px: 0.75,
														}}
													>
														#{idx + 1}
													</TableCell>
													<TableCell
														sx={{ px: 0.75, overflowWrap: "anywhere" }}
													>
														<Typography variant="caption" fontWeight={800}>
															{r.planet.naturalid}
															{r.planet.name &&
															r.planet.name !== r.planet.naturalid
																? ` (${r.planet.name})`
																: ""}
														</Typography>
														{r.isOccupied && (
															<Chip
																size="small"
																label="Occupied"
																color="warning"
																variant="outlined"
																sx={{
																	height: 19,
																	ml: 0.5,
																	fontSize: "0.68rem",
																	fontWeight: 700,
																}}
															/>
														)}
													</TableCell>
													<TableCell
														sx={{
															px: 0.75,
															fontSize: "0.80rem",
															color: "#86efac",
															fontWeight: 700,
															overflowWrap: "anywhere",
														}}
													>
														{r.reason}
													</TableCell>
													<TableCell
														sx={{ px: 0.75, overflowWrap: "anywhere" }}
													>
														{r.adaptedPayload.mixedSuggestions.length > 0 ? (
															<Box
																sx={{
																	display: "flex",
																	flexDirection: "column",
																	gap: 0.2,
																}}
															>
																<Typography
																	variant="caption"
																	sx={{
																		fontSize: "0.75rem",
																		color: "#7dd3fc",
																		fontWeight: 700,
																		lineHeight: 1.25,
																	}}
																>
																	{r.adaptedPayload.mixedSuggestions
																		.map(
																			(m) =>
																				`+${m.amount}× ${m.building} (${m.ticker})`,
																		)
																		.join(", ")}
																</Typography>
																<Typography
																	variant="caption"
																	color="text.secondary"
																	sx={{ fontSize: "0.68rem" }}
																>
																	{r.adaptedPayload.permitLevel}p ·{" "}
																	{r.adaptedPayload.totalArea}/{r.tierCap} (
																	{r.utilPct}%)
																</Typography>
															</Box>
														) : (
															<Typography
																variant="caption"
																color="text.secondary"
																sx={{ fontSize: "0.75rem" }}
															>
																Primary only · {r.adaptedPayload.permitLevel}p (
																{r.adaptedPayload.totalArea}/{r.tierCap} ·{" "}
																{r.utilPct}%)
															</Typography>
														)}
													</TableCell>
													<TableCell
														align="right"
														sx={{
															px: 0.75,
															fontSize: "0.80rem",
															fontWeight: 700,
															fontVariantNumeric: "tabular-nums",
														}}
													>
														{Math.round(r.score)}
													</TableCell>
													<TableCell align="center" sx={{ px: 0.5 }}>
														<Button
															size="small"
															variant="outlined"
															onClick={() => {
																setPendingPlanSectorId(sectorId);
																setPendingPlanPreload({
																	group,
																	allGuideGroups,
																	expertLevel,
																	label: `${group.building} (${group.expertise})${r.adaptedPayload.mixedSuggestions.length > 0 ? " + Adapted Mix" : ""}`,
																	plannedByBuildingTicker,
																	plannedOutputTickers,
																	buyCxTickers,
																	fixedPayload: r.adaptedPayload,
																	permitUpgradeReason,
																});
																setPreselectedPlanet(r.planet);
																setRankedPlanetModal(null);
																setSectorGuideId(null);
																setCreatePlanOpen(true);
															}}
															sx={{
																py: 0.15,
																px: 0.7,
																fontSize: "0.75rem",
																fontWeight: 700,
																textTransform: "none",
															}}
														>
															Select
														</Button>
													</TableCell>
												</TableRow>
											))}
										</TableBody>
									</Table>
								</TableContainer>
							</DialogContent>
						</Dialog>
					);
				})()}

				<EmpirePlannerTour
					open={tourOpen}
					onClose={(markDone) => {
						if (markDone) {
							localStorage.setItem(EMPIRE_TOUR_STORAGE_KEY, "done");
						}
						setTourOpen(false);
					}}
				/>

				{/* Modals */}
				<Dialog
					open={Boolean(operatorModalPlan)}
					onClose={() => setOperatorModalPlan(null)}
					maxWidth="xs"
					fullWidth
				>
					<DialogTitle sx={{ fontWeight: 800, pb: 1 }}>
						Plan Multiplier & Operators
					</DialogTitle>
					<DialogContent dividers>
						<Stack spacing={2} sx={{ pt: 0.5 }}>
							<Typography variant="caption" color="text.secondary">
								Scale <strong>{operatorModalPlan?.name}</strong> by how many
								people/bases run this exact setup, and optionally assign
								registered or manual operator names.
							</Typography>
							<TextField
								size="small"
								type="number"
								label="Base Count / Multiplier (×)"
								fullWidth
								value={operatorMultiplier}
								onChange={(e) =>
									setOperatorMultiplier(
										Math.max(
											1,
											Math.min(100, Math.round(Number(e.target.value) || 1)),
										),
									)
								}
								inputProps={{ min: 1, max: 100 }}
							/>
							{selectedEmpire && selectedEmpire.members.length > 0 && (
								<Box>
									<Typography
										variant="caption"
										color="text.secondary"
										display="block"
										sx={{ mb: 0.5 }}
									>
										Add from Empire Registry:
									</Typography>
									<Stack
										direction="row"
										spacing={0.5}
										flexWrap="wrap"
										useFlexGap
									>
										{selectedEmpire.members.map((m) => {
											const label =
												m.displayname ||
												m.username ||
												m.companycode ||
												m.accountid;
											const already = operatorList.some(
												(o) => o.accountId === m.accountid,
											);
											return (
												<Chip
													key={m.accountid}
													size="small"
													variant={already ? "filled" : "outlined"}
													color={already ? "primary" : "default"}
													label={label}
													onClick={() => {
														if (!already) {
															setOperatorList((prev) => [
																...prev,
																{ name: label, accountId: m.accountid },
															]);
														}
													}}
													sx={{
														height: 22,
														fontSize: "0.80rem",
														cursor: "pointer",
													}}
												/>
											);
										})}
									</Stack>
								</Box>
							)}
							<Stack direction="row" spacing={0.75}>
								<TextField
									size="small"
									fullWidth
									label="Add Manual Name (unregistered)"
									value={manualOperatorName}
									onChange={(e) => setManualOperatorName(e.target.value)}
									onKeyDown={(e) => {
										if (e.key === "Enter" && manualOperatorName.trim()) {
											e.preventDefault();
											setOperatorList((prev) => [
												...prev,
												{ name: manualOperatorName.trim(), accountId: null },
											]);
											setManualOperatorName("");
										}
									}}
								/>
								<Button
									size="small"
									variant="outlined"
									disabled={!manualOperatorName.trim()}
									onClick={() => {
										if (!manualOperatorName.trim()) return;
										setOperatorList((prev) => [
											...prev,
											{ name: manualOperatorName.trim(), accountId: null },
										]);
										setManualOperatorName("");
									}}
								>
									Add
								</Button>
							</Stack>
							{operatorList.length > 0 && (
								<Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
									{operatorList.map((op, idx) => (
										<Chip
											key={`${op.name}-${idx}`}
											size="small"
											color={op.accountId ? "primary" : "default"}
											variant="outlined"
											label={op.name}
											onDelete={() =>
												setOperatorList((prev) =>
													prev.filter((_, i) => i !== idx),
												)
											}
											sx={{ height: 22, fontSize: "0.80rem" }}
										/>
									))}
								</Stack>
							)}
						</Stack>
					</DialogContent>
					<DialogActions
						sx={{ justifyContent: "space-between", flexWrap: "wrap", gap: 1 }}
					>
						<Button
							size="small"
							variant="outlined"
							color="secondary"
							disabled={
								savingOperators || !operatorModalPlan || !selectedEmpireId
							}
							onClick={async () => {
								if (!operatorModalPlan || !selectedEmpireId) return;
								setSavingOperators(true);
								try {
									const cloneData = {
										...(operatorModalPlan.plan_data || {}),
										planMultiplier: 1,
										assignedOperators: [],
										isLiveSync: false,
										sourcePlanId: operatorModalPlan.id,
									};
									const created = await createPlanApi({
										empire_id: selectedEmpireId,
										name: `${operatorModalPlan.name} (Copy)`,
										planet_id: operatorModalPlan.planet_id,
										planet_natural_id:
											operatorModalPlan.planet_natural_id ||
											operatorModalPlan.planet_id,
										planet_name:
											operatorModalPlan.planet_name ||
											operatorModalPlan.planet_natural_id ||
											operatorModalPlan.planet_id,
										plan_data: cloneData,
									});
									const srcSecId = planSectors[operatorModalPlan.id];
									if (srcSecId && created?.id && canEditEmpireChainSettings) {
										handleAssignPlanSector(created.id, srcSecId);
									}
									await refreshPlannerBootstrap();
									setOperatorModalPlan(null);
									setToast({
										severity: "success",
										message: `Cloned "${operatorModalPlan.name}" — edit freely as a variant.`,
									});
									navigate(`/dashboard/base-planner/${created.id}?share=false`);
								} catch (err: any) {
									setToast({
										severity: "error",
										message: err?.message || "Failed to clone plan",
									});
								} finally {
									setSavingOperators(false);
								}
							}}
						>
							Clone & Tweak Copy
						</Button>
						<Box sx={{ display: "flex", gap: 1 }}>
							<Button
								size="small"
								onClick={() => setOperatorModalPlan(null)}
								disabled={savingOperators}
							>
								Cancel
							</Button>
							<Button
								size="small"
								variant="contained"
								disabled={savingOperators || !operatorModalPlan}
								onClick={async () => {
									if (!operatorModalPlan) return;
									setSavingOperators(true);
									try {
										await savePlanApi(operatorModalPlan.id, {
											plan_data: {
												...(operatorModalPlan.plan_data || {}),
												planMultiplier: operatorMultiplier,
												assignedOperators: operatorList,
											},
											expected_version: operatorModalPlan.version,
											save_mode: "autosave",
											label: "Updated plan multiplier & operators",
										});
										// Grant plan-level editor access only (never auto-promote to full-empire member!)
										if (operatorModalPlan.role === "owner") {
											for (const op of operatorList) {
												if (!op.accountId) continue;
												try {
													await upsertPlanMemberApi(operatorModalPlan.id, {
														accountid: op.accountId,
														role: "editor",
													});
												} catch {
													// Ignore if already a member or owner
												}
											}
										}
										await refreshPlannerBootstrap();
										setOperatorModalPlan(null);
										setToast({
											severity: "success",
											message: "Updated plan multiplier & operators.",
										});
									} catch (err: any) {
										setToast({
											severity: "error",
											message: err?.message || "Failed to save",
										});
									} finally {
										setSavingOperators(false);
									}
								}}
							>
								{savingOperators ? "Saving..." : "Save"}
							</Button>
						</Box>
					</DialogActions>
				</Dialog>

				<Dialog
					open={empireSettingsOpen}
					onClose={() => setEmpireSettingsOpen(false)}
					maxWidth="xs"
					fullWidth
				>
					<DialogTitle sx={{ fontWeight: 800, pb: 1 }}>
						Empire Bonuses & Permits
					</DialogTitle>
					<DialogContent dividers>
						<Stack spacing={2} sx={{ pt: 0.5 }}>
							<FormControl size="small" fullWidth>
								<InputLabel>Faction Bonus</InputLabel>
								<Select
									label="Faction Bonus"
									value={empireFactionInput}
									onChange={(e) =>
										setEmpireFactionInput(String(e.target.value))
									}
								>
									{FACTIONS.map((f) => (
										<MenuItem key={f} value={f}>
											{f}
										</MenuItem>
									))}
								</Select>
							</FormControl>
							<Stack direction="row" spacing={1.5}>
								<TextField
									size="small"
									type="number"
									label="Used Permits"
									fullWidth
									value={empireUsedPermitsInput}
									onChange={(e) =>
										setEmpireUsedPermitsInput(
											Math.max(1, Number(e.target.value) || 1),
										)
									}
									inputProps={{ min: 1 }}
								/>
								<TextField
									size="small"
									type="number"
									label="Total Permits"
									fullWidth
									value={empireTotalPermitsInput}
									onChange={(e) =>
										setEmpireTotalPermitsInput(
											Math.max(1, Number(e.target.value) || 1),
										)
									}
									inputProps={{ min: 1 }}
								/>
							</Stack>
						</Stack>
					</DialogContent>
					<DialogActions>
						<Button size="small" onClick={() => setEmpireSettingsOpen(false)}>
							Close
						</Button>
						<Button
							size="small"
							variant="contained"
							disabled={applyingEmpireBonus || myPlans.length === 0}
							onClick={async () => {
								await handleApplyEmpireBonusesToPlans();
								setEmpireSettingsOpen(false);
							}}
						>
							{applyingEmpireBonus ? "Applying..." : "Apply to all plans"}
						</Button>
					</DialogActions>
				</Dialog>

				<EmpireFormDialog
					open={empireModalOpen}
					onClose={() => setEmpireModalOpen(false)}
					editingEmpire={editingEmpire}
					planetsCatalog={planetsCatalog}
					hq={plannerBootstrap?.hq || null}
					onSaved={async (saved) => {
						await refreshPlannerBootstrap();
						setSelectedEmpireId(saved.id);
						setToast({
							severity: "success",
							message: `Empire "${saved.name}" saved.`,
						});
					}}
				/>

				<CreatePlanDialog
					open={createPlanOpen}
					onClose={() => {
						setCreatePlanOpen(false);
						setPreselectedPlanet(null);
						setPendingPlanSectorId(null);
						setPendingPlanPreload(null);
					}}
					empire={selectedEmpire}
					hq={plannerBootstrap?.hq || null}
					planetsCatalog={planetsCatalog}
					userSites={userSites}
					occupiedNaturalIds={guideContext?.occupiedSet}
					maxJumps={guideMaxJumps}
					initialPlanet={preselectedPlanet}
					sectorName={
						pendingPlanSectorId
							? sectors.find((s) => s.id === pendingPlanSectorId)?.name || null
							: null
					}
					preloadGuide={pendingPlanPreload}
					buildings={activeBuildings}
					recipes={activeRecipes}
					getMatProps={getMatProps}
					onCreated={async (created, shareWarning, linkedSectorMember) => {
						const targetSector = pendingPlanSectorId;
						setPendingPlanSectorId(null);
						setPendingPlanPreload(null);
						if (targetSector && created?.id) {
							const targetSecObj = sectors.find((s) => s.id === targetSector);
							const secRole = targetSecObj ? getSectorRole(targetSecObj) : null;
							const canAssign =
								canEditEmpireChainSettings ||
								secRole === "owner" ||
								secRole === "admin";
							const nextPlanSectors = canAssign
								? { ...planSectors, [created.id]: targetSector }
								: planSectors;
							let nextSectors = sectors;
							if (linkedSectorMember && targetSecObj && canAssign) {
								const curMembers = targetSecObj.members || [];
								const existsIdx = curMembers.findIndex(
									(m) => m.accountid === linkedSectorMember.accountid,
								);
								const updatedMembers =
									existsIdx >= 0
										? curMembers.map((m, idx) =>
												idx === existsIdx ? linkedSectorMember : m,
											)
										: [...curMembers, linkedSectorMember];
								nextSectors = sectors.map((s) =>
									s.id === targetSector ? { ...s, members: updatedMembers } : s,
								);
								setSectors(nextSectors);
							}
							if (canAssign) {
								setPlanSectors(nextPlanSectors);
								persistChainSettings({
									planSectors: nextPlanSectors,
									...(nextSectors !== sectors ? { sectors: nextSectors } : {}),
								});
							}
						}
						if (shareWarning) {
							setToast({ severity: "warning", message: shareWarning });
						}
						await refreshPlannerBootstrap();
						navigate(`/dashboard/base-planner/${created.id}?share=false`);
					}}
				/>

				{(() => {
					const ownSec = sectorSettingsId
						? sectors.find((s) => s.id === sectorSettingsId) || null
						: null;
					const sharedSec =
						!ownSec && sectorSettingsId
							? (plannerBootstrap?.shared_sectors || []).find(
									(ss) => ss.sector.id === sectorSettingsId,
								) || null
							: null;
					const allKnownPlans = [
						...(plannerBootstrap?.my_plans || []),
						...(plannerBootstrap?.others_plans || []),
					];
					const dlgSector = ownSec || sharedSec?.sector || null;
					const dlgPlans = ownSec
						? empirePlans.filter((p) => planSectors[p.id] === ownSec.id)
						: sharedSec
							? allKnownPlans.filter((p) => sharedSec.planIds.includes(p.id))
							: [];
					const dlgRole = ownSec
						? getSectorRole(ownSec)
						: sharedSec?.role || null;
					return (
						<SectorMembersDialog
							open={Boolean(sectorSettingsId && dlgSector)}
							onClose={() => setSectorSettingsId(null)}
							sector={dlgSector}
							sectorPlans={dlgPlans}
							currentUserRole={dlgRole}
							empireOwnerId={
								ownSec
									? activeEmpireObj?.owner_accountid || null
									: dlgSector?.ownerAccountId || null
							}
							empireOwnerName={
								ownSec
									? activeEmpireObj?.owner_name || null
									: dlgSector?.ownerName || null
							}
							onSave={async (updated) => {
								if (ownSec) {
									handleUpdateSector(updated);
								} else if (sharedSec) {
									try {
										const managed = (plannerBootstrap?.shared_sectors || [])
											.filter(
												(x) =>
													x.empire_id === sharedSec.empire_id &&
													(x.role === "owner" || x.role === "admin"),
											)
											.map((x) =>
												x.sector.id === updated.id ? updated : x.sector,
											);
										await updateEmpireChainSettingsApi(sharedSec.empire_id, {
											sectors: managed,
										});
										await refreshPlannerBootstrap();
										setToast({
											severity: "success",
											message: `Saved sector "${updated.name}" settings.`,
										});
									} catch (err: any) {
										setToast({
											severity: "error",
											message: err?.message || "Failed to update shared sector",
										});
									}
								}
							}}
							onDeleteSector={
								ownSec
									? handleDeleteSector
									: sharedSec && sharedSec.role === "owner"
										? async (sid) => {
												try {
													const remaining = (
														plannerBootstrap?.shared_sectors || []
													)
														.filter(
															(x) =>
																x.empire_id === sharedSec.empire_id &&
																x.sector.id !== sid &&
																(x.role === "owner" || x.role === "admin"),
														)
														.map((x) => x.sector);
													await updateEmpireChainSettingsApi(
														sharedSec.empire_id,
														{ sectors: remaining },
													);
													await refreshPlannerBootstrap();
													setToast({
														severity: "success",
														message: `Deleted sector "${sharedSec.sector.name}".`,
													});
												} catch (err: any) {
													setToast({
														severity: "error",
														message:
															err?.message || "Failed to delete shared sector",
													});
												}
											}
										: undefined
							}
						/>
					);
				})()}

				{(() => {
					const shareSec = shareSectorId
						? sectors.find((s) => s.id === shareSectorId) || null
						: null;
					const shareUrl = shareSec?.publicShareToken
						? `${window.location.origin}/share/sector/${shareSec.publicShareToken}`
						: "";
					const updateShareSec = (patch: Partial<EmpireSector>) => {
						if (!shareSec) return;
						const nextSectors = sectors.map((s) =>
							s.id === shareSec.id ? { ...s, ...patch } : s,
						);
						void persistChainSettings({ sectors: nextSectors });
					};
					return (
						<Dialog
							open={Boolean(shareSec)}
							onClose={() => setShareSectorId(null)}
							maxWidth="xs"
							fullWidth
							PaperProps={{
								sx: {
									bgcolor: "#0d1020",
									backgroundImage: "none",
									border: "1px solid rgba(139,124,246,0.35)",
								},
							}}
						>
							<DialogTitle sx={{ fontWeight: 800, pb: 1 }}>
								Share Sector — {shareSec?.name}
							</DialogTitle>
							<DialogContent
								dividers
								sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}
							>
								<Typography variant="body2" color="text.secondary">
									Anyone with this link can view this sector read-only (no login
									required).
								</Typography>
								<FormControlLabel
									control={
										<Switch
											checked={Boolean(shareSec?.publicShareToken)}
											onChange={(e) => {
												if (e.target.checked) {
													const tok =
														typeof crypto !== "undefined" && crypto.randomUUID
															? crypto
																	.randomUUID()
																	.replace(/-/g, "")
																	.slice(0, 20)
															: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
													updateShareSec({
														publicShareToken: tok,
														publicShareAnonymize:
															shareSec?.publicShareAnonymize ?? true,
														publicShareHideLive:
															shareSec?.publicShareHideLive ?? true,
													});
												} else {
													updateShareSec({ publicShareToken: undefined });
												}
											}}
										/>
									}
									label="Enable public view-only link"
								/>
								{shareSec?.publicShareToken && (
									<>
										<FormControlLabel
											control={
												<Switch
													checked={Boolean(shareSec.publicShareAnonymize)}
													onChange={(e) =>
														updateShareSec({
															publicShareAnonymize: e.target.checked,
														})
													}
												/>
											}
											label="Anonymize player names (Player 1, Player 2…)"
										/>
										<FormControlLabel
											control={
												<Switch
													checked={Boolean(shareSec.publicShareHideLive)}
													onChange={(e) =>
														updateShareSec({
															publicShareHideLive: e.target.checked,
														})
													}
												/>
											}
											label="Hide live telemetry (WF%, missing inputs, LIVE)"
										/>
										<TextField
											size="small"
											fullWidth
											label="Share Link"
											value={shareUrl}
											slotProps={{ input: { readOnly: true } }}
										/>
										<Stack direction="row" spacing={1}>
											<Button
												size="small"
												variant="contained"
												fullWidth
												onClick={() => {
													void navigator.clipboard?.writeText(shareUrl);
													setToast({
														severity: "success",
														message: "Share link copied!",
													});
												}}
											>
												Copy Link
											</Button>
											<Button
												size="small"
												variant="outlined"
												onClick={() =>
													window.open(shareUrl, "_blank", "noopener,noreferrer")
												}
											>
												Open
											</Button>
										</Stack>
									</>
								)}
							</DialogContent>
							<DialogActions>
								<Button size="small" onClick={() => setShareSectorId(null)}>
									Close
								</Button>
							</DialogActions>
						</Dialog>
					);
				})()}

				<ShareAccessDialog
					open={shareModal.open}
					onClose={() => setShareModal((prev) => ({ ...prev, open: false }))}
					mode={shareModal.mode}
					target={shareModal.target}
					onUpdated={() => refreshPlannerBootstrap()}
				/>

				<ImportExportDialog
					open={importExportOpen}
					onClose={() => setImportExportOpen(false)}
					empires={empires}
					selectedEmpireId={selectedEmpireId}
					myPlans={plannerBootstrap?.my_plans || []}
					planetById={planetById}
					staticData={staticData}
					hq={plannerBootstrap?.hq || null}
					onCreateEmpire={createEmpireApi}
					onCreatePlan={createPlanApi}
					onCompleteRefresh={async (importedEmpireId) => {
						await refreshPlannerBootstrap();
						if (importedEmpireId) setSelectedEmpireId(importedEmpireId);
					}}
				/>

				<Dialog
					open={Boolean(deletePlanTarget)}
					onClose={() => {
						if (!deletingPlan) setDeletePlanTarget(null);
					}}
					maxWidth="xs"
					fullWidth
					PaperProps={{
						sx: {
							bgcolor: "#0d1020",
							backgroundImage: "none",
							border: "1px solid rgba(239,68,68,0.35)",
						},
					}}
				>
					<DialogTitle sx={{ fontWeight: 800, pb: 1, color: "#fca5a5" }}>
						Delete Base Plan
					</DialogTitle>
					<DialogContent dividers>
						<Typography variant="body2" color="text.secondary">
							Are you sure you want to delete{" "}
							<strong style={{ color: "#f8fafc" }}>
								{deletePlanTarget?.name}
							</strong>
							{deletePlanTarget?.planet_natural_id
								? ` (${deletePlanTarget.planet_natural_id})`
								: ""}
							? This removes it from your empire and sector guide permanently.
						</Typography>
					</DialogContent>
					<DialogActions sx={{ px: 2, py: 1 }}>
						<Button
							size="small"
							onClick={() => setDeletePlanTarget(null)}
							disabled={deletingPlan}
						>
							Cancel
						</Button>
						<Button
							size="small"
							color="error"
							variant="contained"
							onClick={confirmDeletePlan}
							disabled={deletingPlan}
							startIcon={<DeleteIcon fontSize="small" />}
						>
							{deletingPlan ? "Deleting..." : "Delete Plan"}
						</Button>
					</DialogActions>
				</Dialog>

				<Snackbar
					open={Boolean(toast)}
					autoHideDuration={3500}
					onClose={() => setToast(null)}
					anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
				>
					{toast ? (
						<Alert
							severity={toast.severity}
							variant="filled"
							onClose={() => setToast(null)}
						>
							{toast.message}
						</Alert>
					) : undefined}
				</Snackbar>
			</Box>
		</Box>
	);
};

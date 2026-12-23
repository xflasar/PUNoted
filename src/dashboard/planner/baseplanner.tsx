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
import { PricingPresetsManager } from "./components/pricingpresetsmanager";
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
import {
	mapPlanToAssignedUser,
	resolveAutoActiveNeeds,
	type OperatorEntry,
	type RankedPlanetModalState,
} from "./planHelpers";
import { PlansTable } from "./components/planstable";
import { RankedPlanetPickerDialog } from "./components/planetpickerdialog";
import {
	EmpireBonusesDialog,
	OperatorModal,
} from "./components/operatormodals";
import {
	DeletePlanConfirmDialog,
	ShareSectorDialog,
} from "./components/sharesectordialog";
import { ActivePlanView } from "./components/activeplanview";
import { PlannerSidebar } from "./components/plannersidebar";
import { EmpireKpiBar } from "./components/empirekpibar";
import { InlineChainGuideTab } from "./components/inlinechainguidetab";
import { SectorGuideDialog } from "./components/sectorguidedialog";
import {
	resolveChannelSplit,
	resolveEffectivePrice,
	resolvePlanMaterialRule,
} from "./materialPricing";
import type {
	BasePlanRecord,
	EmpireRecord,
	EmpireSector,
	GuideCoopAssignment,
	MaterialPricingRule,
	PlanDataPayload,
	PlannerPlanet,
	PlannerPlanetsCatalog,
	PricingPreset,
	SectorTransferRule,
} from "./types";

let cachedPlanetsCatalog: PlannerPlanetsCatalog | null = null;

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
	const [operatorList, setOperatorList] = useState<OperatorEntry[]>([]);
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
	const [materialPricingRules, setMaterialPricingRules] = useState<
		Record<string, MaterialPricingRule>
	>({});
	const [pricingPresets, setPricingPresets] = useState<PricingPreset[]>([]);
	const [activePricingPresetId, setActivePricingPresetId] = useState<
		string | null
	>(null);
	const [hqLayout, setHqLayout] = useState<{
		hqCollapsed: boolean;
		presetsCollapsed: boolean;
		focused: "hq" | "presets" | null;
	}>(() => {
		try {
			const raw = localStorage.getItem("punoted_hq_pricing_layout_v1");
			if (raw) {
				const parsed = JSON.parse(raw);
				return {
					hqCollapsed: Boolean(parsed.hqCollapsed),
					presetsCollapsed: Boolean(parsed.presetsCollapsed),
					focused:
						parsed.focused === "hq" || parsed.focused === "presets"
							? parsed.focused
							: null,
				};
			}
		} catch {}
		return { hqCollapsed: false, presetsCollapsed: false, focused: null };
	});
	const updateHqLayout = useCallback(
		(
			patch: Partial<{
				hqCollapsed: boolean;
				presetsCollapsed: boolean;
				focused: "hq" | "presets" | null;
			}>,
		) => {
			setHqLayout((prev) => {
				const next = { ...prev, ...patch };
				try {
					localStorage.setItem(
						"punoted_hq_pricing_layout_v1",
						JSON.stringify(next),
					);
				} catch {}
				return next;
			});
		},
		[],
	);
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
	const [rankedPlanetModal, setRankedPlanetModal] =
		useState<RankedPlanetModalState | null>(null);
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
		materialPricingRules?: Record<string, MaterialPricingRule>;
		pricingPresets?: PricingPreset[];
		activePricingPresetId?: string | null;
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
			setMaterialPricingRules({});
			setPricingPresets([]);
			setActivePricingPresetId(null);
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
		setMaterialPricingRules(cs?.materialPricingRules || {});
		setPricingPresets(cs?.pricingPresets || []);
		setActivePricingPresetId(cs?.activePricingPresetId || null);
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

	const handleUpdateMaterialPricingRule = useCallback(
		(ticker: string, rule: MaterialPricingRule | null) => {
			const tkr = String(ticker || "")
				.trim()
				.toUpperCase();
			if (!tkr) return;
			setMaterialPricingRules((prev) => {
				const next = { ...prev };
				if (!rule || rule.mode === "default") delete next[tkr];
				else next[tkr] = rule;
				void persistChainSettings({ materialPricingRules: next });
				return next;
			});
		},
		[persistChainSettings],
	);

	const handleSavePricingPresets = useCallback(
		(nextPresets: PricingPreset[], nextActiveId: string | null) => {
			setPricingPresets(nextPresets);
			setActivePricingPresetId(nextActiveId);
			void persistChainSettings({
				pricingPresets: nextPresets,
				activePricingPresetId: nextActiveId,
			});
		},
		[persistChainSettings],
	);

	const empireGetPrice = useCallback(
		(ticker: string) => {
			const mode = selectedEmpire?.cx_settings || "market";
			const entry = overviewPrices[ticker];
			const rule = resolvePlanMaterialRule({
				ticker,
				empireActivePresetId: activePricingPresetId,
				empireMaterialRules: materialPricingRules,
				presets: pricingPresets,
			});
			return resolveEffectivePrice({
				ticker,
				defaultTier: mode,
				marketPrice: entry?.market,
				corpPrice: entry?.corp,
				rule,
			});
		},
		[
			selectedEmpire,
			overviewPrices,
			materialPricingRules,
			pricingPresets,
			activePricingPresetId,
		],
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

	const empireChannelSummary = useMemo(() => {
		const defaultTier = selectedEmpire?.cx_settings || "market";
		const sales = {
			cxValue: 0,
			cxVolume: 0,
			corpValue: 0,
			corpVolume: 0,
			contractValue: 0,
			contractVolume: 0,
		};
		const purchases = {
			cxValue: 0,
			cxVolume: 0,
			corpValue: 0,
			corpVolume: 0,
			contractValue: 0,
			contractVolume: 0,
		};
		for (const item of empireMarketAnalysis.topProfitDrivers || []) {
			const entry = overviewPrices[item.ticker];
			const split = resolveChannelSplit({
				ticker: item.ticker,
				volume: Math.max(0, item.netDelta),
				defaultTier,
				marketPrice: entry?.market,
				corpPrice: entry?.corp,
				rule: materialPricingRules[item.ticker] || null,
			});
			sales.cxValue += split.cx.value;
			sales.cxVolume += split.cx.volume;
			sales.corpValue += split.corp.value;
			sales.corpVolume += split.corp.volume;
			sales.contractValue += split.contract.value;
			sales.contractVolume += split.contract.volume;
		}
		for (const item of empireMarketAnalysis.topCostDrivers || []) {
			const entry = overviewPrices[item.ticker];
			const split = resolveChannelSplit({
				ticker: item.ticker,
				volume: Math.abs(item.netDelta),
				defaultTier,
				marketPrice: entry?.market,
				corpPrice: entry?.corp,
				rule: materialPricingRules[item.ticker] || null,
			});
			purchases.cxValue += split.cx.value;
			purchases.cxVolume += split.cx.volume;
			purchases.corpValue += split.corp.value;
			purchases.corpVolume += split.corp.volume;
			purchases.contractValue += split.contract.value;
			purchases.contractVolume += split.contract.volume;
		}
		const customRuleCount = Object.values(materialPricingRules).filter(
			(r) => r && r.mode !== "default",
		).length;
		return { sales, purchases, customRuleCount };
	}, [
		empireMarketAnalysis.topProfitDrivers,
		empireMarketAnalysis.topCostDrivers,
		overviewPrices,
		materialPricingRules,
		selectedEmpire,
	]);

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
			<ActivePlanView
				activePlan={activePlan}
				setActivePlan={setActivePlan}
				activePlanEmpireCoverage={activePlanEmpireCoverage}
				assignedUser={assignedUser}
				canEditActivePlan={canEditActivePlan}
				conflictAlert={conflictAlert}
				copyPlansForPlanet={copyPlansForPlanet}
				currentUserId={currentUserId}
				cursors={cursors}
				diffComparisonData={diffComparisonData}
				diffCopyPlanId={diffCopyPlanId}
				setDiffCopyPlanId={setDiffCopyPlanId}
				diffHistoryVersion={diffHistoryVersion}
				setDiffHistoryVersion={setDiffHistoryVersion}
				empireList={empires}
				formatDiffOptionLabel={formatDiffOptionLabel}
				handleChangeLiveNeedsMode={handleChangeLiveNeedsMode}
				handleCopyToOwnPlans={handleCopyToOwnPlans}
				handleCreateEditableCopy={handleCreateEditableCopy}
				handleLocalStateChange={handleLocalStateChange}
				handleSavePlanData={handleSavePlanData}
				handleSetInputSourcing={handleSetInputSourcing}
				historyOpen={historyOpen}
				setHistoryOpen={setHistoryOpen}
				importExportOpen={importExportOpen}
				setImportExportOpen={setImportExportOpen}
				inputSourcingRules={inputSourcingRules}
				isDirty={isDirty}
				setIsDirty={setIsDirty}
				isLiveSyncPlan={isLiveSyncPlan}
				isPublicRoute={isPublicRoute}
				isSaving={isSaving}
				isShareParamTrue={isShareParamTrue}
				liveBaselineData={liveBaselineData}
				materialPricingRules={materialPricingRules}
				onUpdateMaterialPricingRule={
					canEditEmpireChainSettings
						? handleUpdateMaterialPricingRule
						: undefined
				}
				materialPricingRules={materialPricingRules}
				onUpdateMaterialPricingRule={
					canEditEmpireChainSettings
						? handleUpdateMaterialPricingRule
						: undefined
				}
				liveNeedsMode={liveNeedsMode}
				loadPlan={loadPlan}
				localResetNonce={localResetNonce}
				navigate={navigate}
				onlineUsers={onlineUsers}
				patchNonceRef={patchNonceRef}
				pendingLocalDraft={pendingLocalDraft}
				setPendingLocalDraft={setPendingLocalDraft}
				planetById={planetById}
				planetDisplayName={planetDisplayName}
				planetEnvTags={planetEnvTags}
				planetMeta={planetMeta}
				plannerBootstrap={plannerBootstrap}
				refreshPlannerBootstrap={refreshPlannerBootstrap}
				remotePatch={remotePatch}
				setRemotePatch={setRemotePatch}
				setSelectedEmpireId={setSelectedEmpireId}
				sendCursor={sendCursor}
				shareModal={shareModal}
				setShareModal={setShareModal}
				staticData={staticData}
				toast={toast}
				setToast={setToast}
			/>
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
	) => (
		<PlansTable
			plansList={plansList}
			showOwner={showOwner}
			selectedEmpire={selectedEmpire}
			planetById={planetById}
			distancesBySystem={distancesBySystem}
			planMetricsMap={empireAnalytics.planMetricsMap}
			onOpenPlan={(id) => navigate(`/dashboard/base-planner/${id}?share=false`)}
			onCreatePlan={() => setCreatePlanOpen(true)}
			onSharePlan={(plan) =>
				setShareModal({ open: true, mode: "plan", target: plan })
			}
			onDeletePlan={handleDeletePlan}
		/>
	);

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
			<PlannerSidebar
				sidebarCollapsed={sidebarCollapsed}
				setSidebarCollapsed={setSidebarCollapsed}
				empireList={empires}
				selectedEmpire={selectedEmpire}
				selectedEmpireId={selectedEmpireId}
				setSelectedEmpireId={setSelectedEmpireId}
				activeEmpireObj={activeEmpireObj}
				currentUserId={currentUserId}
				plannerBootstrap={plannerBootstrap}
				refreshPlannerBootstrap={refreshPlannerBootstrap}
				myPlans={myPlans}
				othersPlans={othersPlans}
				empirePlans={empirePlans}
				empireAnalytics={empireAnalytics}
				excludedPlanIds={excludedPlanIds}
				expandedPlanIds={expandedPlanIds}
				setExpandedPlanIds={setExpandedPlanIds}
				togglePlanIncluded={togglePlanIncluded}
				toggleSectorPlansIncluded={toggleSectorPlansIncluded}
				sectors={sectors}
				planSectors={planSectors}
				guideCoopBySector={guideCoopBySector}
				sectorFocusId={sectorFocusId}
				setSectorFocusId={setSectorFocusId}
				sharedSectorFocusKey={sharedSectorFocusKey}
				setSharedSectorFocusKey={setSharedSectorFocusKey}
				canEditEmpireChainSettings={canEditEmpireChainSettings}
				getSectorRole={getSectorRole}
				handleAssignPlanSector={handleAssignPlanSector}
				handleCreateSector={handleCreateSector}
				handleDeleteSector={handleDeleteSector}
				handleDeleteEmpire={handleDeleteEmpire}
				handleDeletePlan={handleDeletePlan}
				draggingPlanId={draggingPlanId}
				setDraggingPlanId={setDraggingPlanId}
				dragOverSectorId={dragOverSectorId}
				setDragOverSectorId={setDragOverSectorId}
				newSectorOpen={newSectorOpen}
				setNewSectorOpen={setNewSectorOpen}
				newSectorName={newSectorName}
				setNewSectorName={setNewSectorName}
				newSectorColor={newSectorColor}
				setNewSectorColor={setNewSectorColor}
				setChainBuilderTargetSectorId={setChainBuilderTargetSectorId}
				setChainBuilderOpen={setChainBuilderOpen}
				setSectorSettingsId={setSectorSettingsId}
				setShareSectorId={setShareSectorId}
				setEditingEmpire={setEditingEmpire}
				setEmpireModalOpen={setEmpireModalOpen}
				setEmpireSettingsOpen={setEmpireSettingsOpen}
				setShareModal={setShareModal}
				setTourOpen={setTourOpen}
				setPreselectedPlanet={setPreselectedPlanet}
				setPendingPlanSectorId={setPendingPlanSectorId}
				setCreatePlanOpen={setCreatePlanOpen}
				setImportExportOpen={setImportExportOpen}
				setPlanTab={setPlanTab}
				navigate={navigate}
			/>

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

						<EmpireKpiBar
							selectedEmpire={selectedEmpire}
							myPlans={myPlans}
							sidebarCollapsed={sidebarCollapsed}
							setSidebarCollapsed={setSidebarCollapsed}
							empireAnalytics={empireAnalytics}
							empireGetPrice={empireGetPrice}
							kpiFinancialMode={kpiFinancialMode}
							setKpiFinancialMode={setKpiFinancialMode}
							sectors={sectors}
							planSectors={planSectors}
							guideCoopBySector={guideCoopBySector}
							sectorFocusId={sectorFocusId}
							setSectorFocusId={setSectorFocusId}
							livePlanCount={livePlanCount}
						/>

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
							<InlineChainGuideTab
								planTab={planTab}
								sharedSectorFocusKey={sharedSectorFocusKey}
								plannerBootstrap={plannerBootstrap}
								sectorFocusId={sectorFocusId}
								sectors={sectors}
								setSectors={setSectors}
								setPlanSectors={setPlanSectors}
								selectedEmpire={selectedEmpire}
								getSectorRole={getSectorRole}
								canEditEmpireChainSettings={canEditEmpireChainSettings}
								currentUserId={currentUserId}
								userMetadata={userMetadata}
								sectorGuides={sectorGuides}
								setSectorGuides={setSectorGuides}
								setChainBuilderTargetSectorId={setChainBuilderTargetSectorId}
								setChainBuilderOpen={setChainBuilderOpen}
								sectorGuideId={sectorGuideId}
								setSectorGuideId={setSectorGuideId}
								guideContext={guideContext}
								planSectors={planSectors}
								cxLiquidityByTicker={cxLiquidityByTicker}
								sendSectorWs={sendSectorWs}
								persistChainSettings={persistChainSettings}
								refreshPlannerBootstrap={refreshPlannerBootstrap}
								setToast={setToast}
								setGuideSourcingBySector={setGuideSourcingBySector}
								setGuideRecipeOverridesBySector={
									setGuideRecipeOverridesBySector
								}
								activeBuildings={activeBuildings}
								activeRecipes={activeRecipes}
								empireGetPrice={empireGetPrice}
								setPendingPlanSectorId={setPendingPlanSectorId}
								setPendingPlanPreload={setPendingPlanPreload}
								setCreatePlanOpen={setCreatePlanOpen}
								navigate={navigate}
							/>
							{planTab === "market" && (
								<EmpireMarketTab
									cxCode={overviewCx}
									pricingMode={selectedEmpire?.cx_settings || "market"}
									analysis={empireMarketAnalysis}
									channelSummary={empireChannelSummary}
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
								<Box
									sx={{
										display: "flex",
										flexDirection: "column",
										gap: 1.25,
										flex: 1,
										minHeight: 0,
										overflow: "hidden",
									}}
								>
									{hqLayout.focused !== "presets" && (
										<EmpireHqPricingTab
											cxCode={overviewCx}
											getMatProps={getMatProps}
											getPrice={empireGetPrice}
											activePrices={overviewPrices}
											customPrices={customPrices}
											onSaveCustomPrices={saveCustomPricesBatch}
											collapsed={
												hqLayout.focused === "hq" ? false : hqLayout.hqCollapsed
											}
											onToggleCollapse={() =>
												updateHqLayout({
													hqCollapsed: !hqLayout.hqCollapsed,
													focused: null,
												})
											}
											focused={hqLayout.focused === "hq"}
											onToggleFocus={() =>
												updateHqLayout({
													focused: hqLayout.focused === "hq" ? null : "hq",
												})
											}
										/>
									)}

									{hqLayout.focused !== "hq" && (
										<PricingPresetsManager
											presets={pricingPresets}
											activePresetId={activePricingPresetId}
											onSavePresets={handleSavePricingPresets}
											canEdit={canEditEmpireChainSettings}
											availableMaterials={Array.from(
												new Set([
													...Object.keys(overviewPrices || {}),
													...empireProductionAnalysis.materials.map(
														(m) => m.ticker,
													),
												]),
											).sort()}
											activePrices={overviewPrices}
											empires={empires.map((e) => ({
												id: e.id,
												label: e.name,
												sublabel: e.role,
											}))}
											sectors={sectors.map((s) => ({
												id: s.id,
												label: s.name,
											}))}
											plans={empirePlans.map((p) => ({
												id: p.id,
												label: p.name,
												sublabel: p.planet_natural_id || undefined,
											}))}
											selectedEmpireId={selectedEmpireId}
											onToggleEmpirePreset={(empId, presetId) => {
												if (empId === selectedEmpireId) {
													handleSavePricingPresets(pricingPresets, presetId);
												}
											}}
											collapsed={
												hqLayout.focused === "presets"
													? false
													: hqLayout.presetsCollapsed
											}
											onToggleCollapse={() =>
												updateHqLayout({
													presetsCollapsed: !hqLayout.presetsCollapsed,
													focused: null,
												})
											}
											focused={hqLayout.focused === "presets"}
											onToggleFocus={() =>
												updateHqLayout({
													focused:
														hqLayout.focused === "presets" ? null : "presets",
												})
											}
										/>
									)}
								</Box>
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

				<SectorGuideDialog
					guideContext={guideContext}
					setSectors={setSectors}
					setSectorGuideId={setSectorGuideId}
					setSectorGuides={setSectorGuides}
					setGuideSourcingBySector={setGuideSourcingBySector}
					setGuideRecipeOverridesBySector={setGuideRecipeOverridesBySector}
					guideCoopBySector={guideCoopBySector}
					setGuideCoopBySector={setGuideCoopBySector}
					cxLiquidityByTicker={cxLiquidityByTicker}
					guideViewMode={guideViewMode}
					setGuideViewMode={setGuideViewMode}
					guideMinPermitUtilPct={guideMinPermitUtilPct}
					setGuideMinPermitUtilPct={setGuideMinPermitUtilPct}
					guideLowUtilAction={guideLowUtilAction}
					setGuideLowUtilAction={setGuideLowUtilAction}
					guideSmartMinPermit={guideSmartMinPermit}
					setGuideSmartMinPermit={setGuideSmartMinPermit}
					guidePermitStrategy={guidePermitStrategy}
					setGuidePermitStrategy={setGuidePermitStrategy}
					guideMaxJumps={guideMaxJumps}
					setGuideMaxJumps={setGuideMaxJumps}
					activeRecipes={activeRecipes}
					planetsCatalog={planetsCatalog}
					sectorBasePlan={sectorBasePlan}
					canEditEmpireChainSettings={canEditEmpireChainSettings}
					persistChainSettings={persistChainSettings}
					setChainBuilderTargetSectorId={setChainBuilderTargetSectorId}
					setChainBuilderOpen={setChainBuilderOpen}
					setPendingPlanSectorId={setPendingPlanSectorId}
					setPendingPlanPreload={setPendingPlanPreload}
					setPreselectedPlanet={setPreselectedPlanet}
					setCreatePlanOpen={setCreatePlanOpen}
					setRankedPlanetModal={setRankedPlanetModal}
					setRankedPlanetSearch={setRankedPlanetSearch}
					setRankedPlanetShowOccupied={setRankedPlanetShowOccupied}
					navigate={navigate}
				/>

				<RankedPlanetPickerDialog
					modal={rankedPlanetModal}
					userSites={userSites}
					myPlans={myPlans}
					planets={planetsCatalog?.planets || []}
					distancesBySystem={distancesBySystem}
					activeBuildings={activeBuildings}
					activeRecipes={activeRecipes}
					search={rankedPlanetSearch}
					onSearchChange={setRankedPlanetSearch}
					showOccupied={rankedPlanetShowOccupied}
					onShowOccupiedChange={setRankedPlanetShowOccupied}
					maxJumps={guideMaxJumps}
					onMaxJumpsChange={(v) => {
						setGuideMaxJumps(v);
						try {
							localStorage.setItem("punoted_guide_max_jumps", String(v));
						} catch {}
					}}
					onClose={() => setRankedPlanetModal(null)}
					onSelectPlanet={(planet, adaptedPayload) => {
						if (!rankedPlanetModal) return;
						setPendingPlanSectorId(rankedPlanetModal.sectorId);
						setPendingPlanPreload({
							group: rankedPlanetModal.group,
							allGuideGroups: rankedPlanetModal.allGuideGroups,
							expertLevel: rankedPlanetModal.expertLevel,
							label: `${rankedPlanetModal.group.building} (${rankedPlanetModal.group.expertise})${adaptedPayload.mixedSuggestions.length > 0 ? " + Adapted Mix" : ""}`,
							plannedByBuildingTicker:
								rankedPlanetModal.plannedByBuildingTicker,
							plannedOutputTickers: rankedPlanetModal.plannedOutputTickers,
							buyCxTickers: rankedPlanetModal.buyCxTickers,
							fixedPayload: adaptedPayload,
							permitUpgradeReason: rankedPlanetModal.permitUpgradeReason,
						});
						setPreselectedPlanet(planet);
						setRankedPlanetModal(null);
						setSectorGuideId(null);
						setCreatePlanOpen(true);
					}}
				/>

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
				<OperatorModal
					plan={operatorModalPlan}
					selectedEmpire={selectedEmpire}
					selectedEmpireId={selectedEmpireId}
					multiplier={operatorMultiplier}
					onMultiplierChange={setOperatorMultiplier}
					operatorList={operatorList}
					onOperatorListChange={setOperatorList}
					manualOperatorName={manualOperatorName}
					onManualOperatorNameChange={setManualOperatorName}
					saving={savingOperators}
					onClose={() => setOperatorModalPlan(null)}
					onClone={async () => {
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
					onSave={async () => {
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
				/>

				<EmpireBonusesDialog
					open={empireSettingsOpen}
					faction={empireFactionInput}
					onFactionChange={setEmpireFactionInput}
					usedPermits={empireUsedPermitsInput}
					onUsedPermitsChange={setEmpireUsedPermitsInput}
					totalPermits={empireTotalPermitsInput}
					onTotalPermitsChange={setEmpireTotalPermitsInput}
					applying={applyingEmpireBonus}
					disableApply={myPlans.length === 0}
					onClose={() => setEmpireSettingsOpen(false)}
					onApply={async () => {
						await handleApplyEmpireBonusesToPlans();
						setEmpireSettingsOpen(false);
					}}
				/>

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

				<ShareSectorDialog
					shareSector={
						shareSectorId
							? sectors.find((s) => s.id === shareSectorId) || null
							: null
					}
					onClose={() => setShareSectorId(null)}
					onUpdateSector={(secId, patch) => {
						const nextSectors = sectors.map((s) =>
							s.id === secId ? { ...s, ...patch } : s,
						);
						void persistChainSettings({ sectors: nextSectors });
					}}
					onCopied={() =>
						setToast({
							severity: "success",
							message: "Share link copied!",
						})
					}
				/>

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

				<DeletePlanConfirmDialog
					target={deletePlanTarget}
					deleting={deletingPlan}
					onClose={() => setDeletePlanTarget(null)}
					onConfirm={confirmDeletePlan}
				/>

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

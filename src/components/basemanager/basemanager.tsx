import React, {
	useState,
	useEffect,
	useMemo,
	useCallback,
	useRef,
} from "react";
import { createPortal } from "react-dom";
import {
	Box,
	Typography,
	Button,
	alpha,
	Chip,
	Stack,
	Tooltip,
	Dialog,
	DialogTitle,
	DialogContent,
	DialogActions,
	TextField,
	CircularProgress,
	IconButton,
} from "@mui/material";
import {
	ArrowBack as ArrowBackIcon,
	Build as BuildIcon,
	History as HistoryIcon,
	Share as ShareIcon,
	Settings as SettingsIcon,
	SwapHoriz as SwapHorizIcon,
	BookmarkAdd as BookmarkAddIcon,
	Save as SaveIcon,
} from "@mui/icons-material";
import { v4 as uuidv4 } from "uuid";

import {
	FALLBACK_BUILDINGS,
	FALLBACK_PRICES,
	FALLBACK_NEEDS,
	FALLBACK_RECIPES,
} from "./constants";
import type { BaseManagerProps } from "./types";
import type { PlanDataPayload } from "../../dashboard/planner/types";
import {
	buildPlanetExtractionRecipes,
	normalizeCxCode,
	normalizeFactionName,
} from "../../dashboard/planner/planetutils";
import { useGlobalData } from "../../context/globaldatacontext";
import { formatDuration, calculateBaseMetrics } from "./helpers";
import { useBaseManagerData } from "./api";
import { TopMetricsGrid } from "./topmetricsgrid";
import { ProductionGrid } from "./productiongrid";
import { SettingsDialog, AddRecipeDialog } from "./dialogs";
import { resolveEffectivePrice } from "../../dashboard/planner/materialPricing";

const CURSOR_COLORS = [
	"#4caf50",
	"#ff9800",
	"#e91e63",
	"#00bcd4",
	"#9c27b0",
	"#ff5722",
];

function getCollabColor(userId: string): string {
	let hash = 0;
	for (let i = 0; i < userId.length; i++) {
		hash = (hash * 31 + userId.charCodeAt(i)) | 0;
	}
	return CURSOR_COLORS[Math.abs(hash) % CURSOR_COLORS.length];
}

/**
 * BaseManager Component
 *
 * Orchestrates planning and managing a player's base on a planet.
 * Supports modal editing inside Cooperation nodes as well as standalone collaborative Base Planner mode.
 */
export const BaseManager: React.FC<BaseManagerProps> = ({
	user,
	onUpdateUser,
	currentUserId,
	isGroupOwner,
	planetName = "Unknown Planet",
	staticData,
	standalone = false,
	planName,
	planDescription,
	onClose,
	cx = "IC1",
	readOnly = false,
	effectiveRole,
	planetEnvTags = [],
	planetResources,
	planetTelemetry = null,
	planVersion,
	planKey,
	liveBaselineData = null,
	materialPricingRules = {},
	onUpdateMaterialPricingRule,
	lastSavedAt,
	isDirty = false,
	isSaving = false,
	onSavePlanData,
	onOpenHistory,
	onOpenShare,
	onOpenImportExport,
	onStateChange,
	remotePatch = null,
	collabUsers = [],
	collabCursors = [],
	onCursorMove,
	diffComparisonData = null,
	inputSourcingRules,
	onSetInputSourcing,
	empireInputCoverage,
}) => {
	// Determines if the user has initialized a base on this planet yet
	const isUninitialized = user.baseData.status === "uninitialized";

	// UI State: Controls whether the planner view is visible
	const [isPlannerOpen, setIsPlannerOpen] = useState(standalone);
	// Ref to the DOM element where the planner portal will be injected
	const [modalRoot, setModalRoot] = useState<HTMLElement | null>(null);
	const containerRef = useRef<HTMLDivElement | null>(null);
	const isApplyingRemoteRef = useRef(false);
	const lastEmittedJsonRef = useRef<string | null>(null);

	const [checkpointOpen, setCheckpointOpen] = useState(false);
	const [checkpointLabel, setCheckpointLabel] = useState("");

	const getInitialData = () => user.baseData;

	// State for the "draft" base data, allowing edits without immediately saving
	const [draftBaseData, setDraftBaseData] = useState(getInitialData());

	// The current data being used to calculate metrics.
	// If the planner is open, we use the draft; otherwise, we use the saved user data.
	const activeData = isPlannerOpen ? draftBaseData : getInitialData();

	const normalizedCx = useMemo(() => normalizeCxCode(cx), [cx]);
	const { data: baseManagerData } = useBaseManagerData(normalizedCx);
	const {
		corpPrices: globalCorpPrices,
		getMatProps,
		marketData,
	} = useGlobalData();

	// User Preferences and Settings State
	const [activeNeeds, setActiveNeeds] = useState<
		Record<string, Record<string, boolean>>
	>(user.activeNeeds || {});
	const [experts, setExperts] = useState<Record<string, number>>(
		user.experts || {},
	);
	const [planetFactor, setPlanetFactor] = useState<number>(
		user.planetFactor !== undefined ? user.planetFactor : 100,
	);
	const [activeCogc, setActiveCogc] = useState<string | null>(
		user.activeCogc || null,
	);
	const [activeFaction, setActiveFaction] = useState<string>(
		user.faction || "No faction",
	);
	const [usedPermits, setUsedPermits] = useState<number>(user.usedPermits || 1);
	const [totalPermits, setTotalPermits] = useState<number>(
		user.totalPermits || 1,
	);

	// Pricing and Economy State
	const [planDefaultPricing, setPlanDefaultPricing] = useState<
		"market" | "corp"
	>(user.planDefaultPricing || "market");
	const [globalMatPrices, setGlobalMatPrices] = useState<
		Record<string, "market" | "corp">
	>(user.globalMatPrices || {});
	const [ioDisplayMode, setIoDisplayMode] = useState<"profit" | "importExport">(
		user.ioDisplayMode || "profit",
	);

	// Dialog Visibility State
	const [isSettingsOpen, setIsSettingsOpen] = useState(false);
	const [autoHabEnabled, setAutoHabEnabled] = useState(false);
	const [autoHabStrategy, setAutoHabStrategy] = useState<"area" | "cost">(
		"area",
	);

	// Temporary state for adding recipes to a specific platform (holds platform ID)
	const [isAddingRecipe, setIsAddingRecipe] = useState<string | null>(null);
	const [selectedRecipe, setSelectedRecipe] = useState("");

	// Determines if we are manually editing or syncing from an actual game state
	const [syncMode, setSyncMode] = useState<"manual" | "sync">(
		activeData?.status === "actual" ? "sync" : "manual",
	);

	// --- Derived Data (Memoized for performance) ---

	// Fallback to static data or constants if the static data is missing
	const activeBuildings = useMemo(() => {
		const list = staticData?.buildings?.length
			? staticData.buildings
			: FALLBACK_BUILDINGS;
		if (!planetResources) return list;
		const types = new Set(
			planetResources.map((r) => String(r.type || "").toUpperCase()),
		);
		return list.filter((b: any) => {
			if (b.ticker === "COL") return types.has("GASEOUS");
			if (b.ticker === "EXT") return types.has("MINERAL");
			if (b.ticker === "RIG") return types.has("LIQUID");
			return true;
		});
	}, [staticData, planetResources]);
	const activePrices = useMemo(() => {
		const pricesRecord: Record<string, { market: number; corp: number }> = {
			...FALLBACK_PRICES,
		};
		if (baseManagerData) {
			baseManagerData.cxPrices?.forEach((p) => {
				if (!pricesRecord[p.ticker])
					pricesRecord[p.ticker] = { market: p.price, corp: p.price };
				else
					pricesRecord[p.ticker].market =
						p.price > 0 && !isNaN(p.price)
							? p.price
							: pricesRecord[p.ticker].market;
			});
			baseManagerData.corpPrices?.forEach((p) => {
				if (!pricesRecord[p.ticker]) {
					pricesRecord[p.ticker] = { market: p.price, corp: p.price };
				} else if (p.price > 0 && !isNaN(p.price)) {
					pricesRecord[p.ticker].corp = p.price;
				}
			});
		}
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
		if (marketData) {
			const cxKey = (cx || "IC1").toUpperCase();
			Object.entries(marketData).forEach(([ticker, entry]: [string, any]) => {
				const cxNode = entry?.[cxKey] || entry?.[cx] || entry;
				const mPrice = Number(
					entry?.[`${cxKey}-AskPrice`] ??
						entry?.[`${cxKey}-Average`] ??
						entry?.[`${cxKey}-7dAvg`] ??
						entry?.[`${cxKey}-BidPrice`] ??
						cxNode?.price ??
						cxNode?.Price ??
						cxNode?.ask ??
						cxNode?.Ask ??
						cxNode?.priceAverage ??
						cxNode?.PriceAverage ??
						0,
				);
				if (mPrice > 0 && !isNaN(mPrice)) {
					if (!pricesRecord[ticker]) {
						pricesRecord[ticker] = { market: mPrice, corp: mPrice };
					} else {
						pricesRecord[ticker].market = mPrice;
					}
				}
			});
		}
		return pricesRecord;
	}, [baseManagerData, globalCorpPrices, marketData, cx]);
	const activeWorkerNeeds = useMemo(
		() => (staticData?.needs ? staticData.needs : FALLBACK_NEEDS),
		[staticData],
	);

	/**
	 * Parses static data materials to extract and format all available recipes.
	 * This flattened list makes it easier to filter and display recipes.
	 */
	const activeRecipes = useMemo(() => {
		if (staticData?.materials?.length) {
			const ext: any[] = [];
			staticData.materials.forEach((m) => {
				m.inputRecipes?.forEach((r: any, idx: number) => {
					const madeInUpper = String(r.madeIn || "")
						.trim()
						.toUpperCase();
					// When planet telemetry is attached, restrict extraction recipes strictly to this planet's actual resources
					if (
						planetResources &&
						(madeInUpper === "COL" ||
							madeInUpper === "EXT" ||
							madeInUpper === "RIG")
					) {
						return;
					}
					const durSecs = r.durationmillis ? r.durationmillis / 1000 : 0;
					const actualOutputs =
						r.outputs?.length > 0
							? r.outputs
							: [{ ticker: m.ticker, amount: 1 }];

					ext.push({
						id: r.processid || r.id || `${m.ticker}-${madeInUpper}-${idx}`,
						name: `${r.inputs?.length ? r.inputs.map((i: any) => `${i.amount}${i.ticker}`).join(" + ") : "Ext"} ➔ ${actualOutputs.map((i: any) => `${i.amount}${i.ticker}`).join(" + ")} | ${formatDuration(durSecs)}`,
						duration: durSecs,
						madeIn: r.madeIn,
						ticker: m.ticker,
						inputs: r.inputs || [],
						outputs: actualOutputs,
						inStr: r.inputs?.length
							? r.inputs.map((i: any) => `${i.amount}${i.ticker}`).join(" + ")
							: "Ext",
						outStr: actualOutputs
							.map((i: any) => `${i.amount}${i.ticker}`)
							.join(" + "),
					});
				});
			});
			if (planetResources && planetResources.length > 0) {
				return [
					...buildPlanetExtractionRecipes(planetResources, formatDuration),
					...ext,
				];
			}
			if (ext.length > 0) return ext;
		}
		return FALLBACK_RECIPES;
	}, [staticData, planetResources]);

	/**
	 * Calculates the price of a given material ticker based on user settings
	 * (e.g., market price vs corp price).
	 * Wrapped in useCallback to prevent unnecessary recalculations in child components.
	 */
	const getPrice = useCallback(
		(ticker: string) =>
			resolveEffectivePrice({
				ticker,
				defaultTier: planDefaultPricing,
				marketPrice: activePrices[ticker]?.market,
				corpPrice: activePrices[ticker]?.corp,
				rule: materialPricingRules[ticker] || null,
				legacyOverrideTier: globalMatPrices[ticker] || planDefaultPricing,
			}),
		[activePrices, globalMatPrices, planDefaultPricing, materialPricingRules],
	);

	/**
	 * Calculates the total cost of constructing a building by summing the costs
	 * of all its required materials.
	 */
	const getBuildingCost = useCallback(
		(ticker: string) => {
			const b = activeBuildings.find((mb) => mb.ticker === ticker);
			return b?.buildReq
				? b.buildReq.reduce(
						(acc: number, req: any) =>
							acc + Number(req.amount) * getPrice(req.ticker),
						0,
					)
				: 0;
		},
		[activeBuildings, getPrice],
	);

	/**
	 * Central metric calculation for the base.
	 * Includes profits, material inputs/outputs, platform efficiencies, and worker needs.
	 */
	const comparisonMetrics = useMemo(() => {
		if (!diffComparisonData) return null;
		return calculateBaseMetrics({
			activeData: {
				status: diffComparisonData.status || "manual",
				permitLevel: diffComparisonData.permitLevel || 1,
				platforms: diffComparisonData.platforms || [],
				infrastructure: diffComparisonData.infrastructure || [],
				storage: diffComparisonData.storage || [],
			},
			activeBuildings,
			activeRecipes,
			activeWorkerNeeds,
			activeNeeds: diffComparisonData.activeNeeds || activeNeeds,
			experts: diffComparisonData.experts || experts,
			activeCogc:
				diffComparisonData.activeCogc !== undefined
					? diffComparisonData.activeCogc
					: activeCogc,
			planetFactor,
			getPrice,
			faction: activeFaction,
			usedPermits,
			totalPermits,
			planetTelemetry,
			getMatProps,
		});
	}, [
		diffComparisonData,
		activeBuildings,
		activeRecipes,
		activeWorkerNeeds,
		activeNeeds,
		experts,
		activeCogc,
		planetFactor,
		getPrice,
		activeFaction,
		usedPermits,
		totalPermits,
		planetTelemetry,
		getMatProps,
	]);

	const metrics = useMemo(
		() =>
			calculateBaseMetrics({
				activeData,
				activeBuildings,
				activeRecipes,
				activeWorkerNeeds,
				activeNeeds,
				experts,
				activeCogc,
				planetFactor,
				getPrice,
				faction: activeFaction,
				usedPermits,
				totalPermits,
				planetTelemetry,
				getMatProps,
			}),
		[
			activeData,
			activeBuildings,
			activeRecipes,
			activeWorkerNeeds,
			activeNeeds,
			experts,
			activeCogc,
			planetFactor,
			getPrice,
			activeFaction,
			usedPermits,
			totalPermits,
			planetTelemetry,
			getMatProps,
		],
	);

	/**
	 * Filters recipes to only show those that can be produced in the currently
	 * selected platform when adding a new recipe.
	 */
	const availableRecipesForPlatform = useMemo(() => {
		if (!isAddingRecipe) return [];
		const platform = activeData.platforms.find(
			(p: any) => p.id === isAddingRecipe,
		);
		if (!platform) return [];

		const effData = metrics.platformEfficiencies[isAddingRecipe] || {
			total: 100,
		};
		const speedEff = effData.total || 100;

		return activeRecipes
			.filter(
				(r) =>
					String(r.madeIn || "")
						.trim()
						.toUpperCase() ===
					String(platform.buildingTicker || "")
						.trim()
						.toUpperCase(),
			)
			.map((r) => ({
				...r,
				// Adjust duration based on platform efficiency
				modifiedDuration: r.duration / Math.max(0.0001, speedEff / 100),
			}));
	}, [
		isAddingRecipe,
		activeData.platforms,
		activeRecipes,
		metrics.platformEfficiencies,
	]);

	// Initialize planner portal root and reset draft only when opening modal or changing planKey
	const lastPlanKeyRef = useRef<string | undefined>(undefined);
	useEffect(() => {
		if (isPlannerOpen && !standalone)
			setModalRoot(document.getElementById("node-modal-root"));
		if (!isPlannerOpen) return;
		if (
			standalone &&
			planKey !== undefined &&
			lastPlanKeyRef.current === planKey
		) {
			return;
		}
		lastPlanKeyRef.current = planKey;
		isApplyingRemoteRef.current = true;
		setDraftBaseData(user.baseData);
		setActiveNeeds(user.activeNeeds || {});
		setExperts(user.experts || {});
		setPlanetFactor(user.planetFactor !== undefined ? user.planetFactor : 100);
		setActiveCogc(user.activeCogc || null);
		setActiveFaction(normalizeFactionName(user.faction));
		setUsedPermits(user.usedPermits || 1);
		setTotalPermits(user.totalPermits || 1);
		setPlanDefaultPricing(user.planDefaultPricing || "market");
		setGlobalMatPrices(user.globalMatPrices || {});
		setIoDisplayMode(user.ioDisplayMode || "profit");
		setSyncMode(user.baseData?.status === "actual" ? "sync" : "manual");
		lastEmittedJsonRef.current = null;
		queueMicrotask(() => {
			isApplyingRemoteRef.current = false;
		});
	}, [isPlannerOpen, standalone, planKey, user]);

	const buildCurrentPayload = useCallback(
		(overrideBaseData?: any): PlanDataPayload => ({
			baseData: overrideBaseData ?? draftBaseData,
			activeNeeds,
			experts,
			planetFactor,
			activeCogc,
			faction: activeFaction,
			usedPermits,
			totalPermits,
			planDefaultPricing,
			globalMatPrices,
			ioDisplayMode,
		}),
		[
			draftBaseData,
			activeNeeds,
			experts,
			planetFactor,
			activeCogc,
			activeFaction,
			usedPermits,
			totalPermits,
			planDefaultPricing,
			globalMatPrices,
			ioDisplayMode,
		],
	);

	// Apply incoming WebSocket remote patches without triggering an echo
	useEffect(() => {
		if (!remotePatch?.payload) return;
		const p = remotePatch.payload;
		isApplyingRemoteRef.current = true;
		if (p.baseData !== undefined) setDraftBaseData(p.baseData as any);
		if (p.activeNeeds !== undefined) setActiveNeeds(p.activeNeeds);
		if (p.experts !== undefined) setExperts(p.experts);
		if (p.planetFactor !== undefined) setPlanetFactor(p.planetFactor);
		if (p.activeCogc !== undefined) setActiveCogc(p.activeCogc);
		if (p.faction !== undefined) setActiveFaction(p.faction);
		if (p.usedPermits !== undefined) setUsedPermits(p.usedPermits);
		if (p.totalPermits !== undefined) setTotalPermits(p.totalPermits);
		if (p.planDefaultPricing !== undefined)
			setPlanDefaultPricing(p.planDefaultPricing);
		if (p.globalMatPrices !== undefined) setGlobalMatPrices(p.globalMatPrices);
		if (p.ioDisplayMode !== undefined) setIoDisplayMode(p.ioDisplayMode);
		lastEmittedJsonRef.current = JSON.stringify({
			baseData: p.baseData ?? draftBaseData,
			activeNeeds: p.activeNeeds ?? activeNeeds,
			experts: p.experts ?? experts,
			planetFactor: p.planetFactor ?? planetFactor,
			activeCogc: p.activeCogc ?? activeCogc,
			faction: p.faction ?? activeFaction,
			usedPermits: p.usedPermits ?? usedPermits,
			totalPermits: p.totalPermits ?? totalPermits,
			planDefaultPricing: p.planDefaultPricing ?? planDefaultPricing,
			globalMatPrices: p.globalMatPrices ?? globalMatPrices,
			ioDisplayMode: p.ioDisplayMode ?? ioDisplayMode,
		});
		queueMicrotask(() => {
			isApplyingRemoteRef.current = false;
		});
	}, [remotePatch]);

	const onStateChangeRef = useRef(onStateChange);
	onStateChangeRef.current = onStateChange;

	// Propagate local edits to parent for real-time WS sync + dirty tracking
	useEffect(() => {
		if (readOnly || isApplyingRemoteRef.current || !onStateChangeRef.current)
			return;
		const payload = buildCurrentPayload();
		const serialized = JSON.stringify(payload);
		if (lastEmittedJsonRef.current === null) {
			lastEmittedJsonRef.current = serialized;
			return;
		}
		if (serialized === lastEmittedJsonRef.current) return;
		lastEmittedJsonRef.current = serialized;
		onStateChangeRef.current(payload);
	}, [buildCurrentPayload, readOnly]);

	// 5-minute periodic auto-save when in standalone planner mode & dirty
	const onSavePlanDataRef = useRef(onSavePlanData);
	onSavePlanDataRef.current = onSavePlanData;
	const latestPayloadRef = useRef<PlanDataPayload | null>(null);
	latestPayloadRef.current = buildCurrentPayload();

	useEffect(() => {
		if (!standalone || readOnly || !onSavePlanDataRef.current || !isDirty)
			return;
		const timer = setInterval(
			() => {
				if (
					!isSaving &&
					latestPayloadRef.current &&
					onSavePlanDataRef.current
				) {
					onSavePlanDataRef.current(latestPayloadRef.current, "autosave");
				}
			},
			5 * 60 * 1000,
		);
		return () => clearInterval(timer);
	}, [standalone, readOnly, isDirty, isSaving]);

	// --- Handlers ---

	const handleAutoManageHabitation = useCallback(
		(strategy: "area" | "cost") => {
			if (readOnly) return;
			const normWorker = (raw: string) =>
				raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase();
			const infraBuildings = activeBuildings.filter(
				(b: any) => b.type === "infrastructure" && b.supply,
			);
			const byWorker: Record<string, Array<{ b: any; supplyAmt: number }>> = {};
			infraBuildings.forEach((b: any) => {
				Object.entries(b.supply || {}).forEach(([worker, amt]) => {
					const w = normWorker(String(worker));
					if (!byWorker[w]) byWorker[w] = [];
					byWorker[w].push({ b, supplyAmt: Number(amt) || 0 });
				});
			});

			const desiredByTicker: Record<string, number> = {};
			Object.entries(metrics.workforce || {}).forEach(([worker, d]: any) => {
				const demand = Number(d?.demand || 0);
				if (demand <= 0) return;
				const options = byWorker[worker] || [];
				if (options.length === 0) return;
				const pick = [...options].sort((x, y) => {
					const xAreaPer = Number(x.b.area || 0) / Math.max(1, x.supplyAmt);
					const yAreaPer = Number(y.b.area || 0) / Math.max(1, y.supplyAmt);
					const xCostPer =
						getBuildingCost(x.b.ticker) / Math.max(1, x.supplyAmt);
					const yCostPer =
						getBuildingCost(y.b.ticker) / Math.max(1, y.supplyAmt);
					return strategy === "cost"
						? xCostPer - yCostPer
						: xAreaPer - yAreaPer;
				})[0];
				const needed = Math.ceil(demand / Math.max(1, pick.supplyAmt));
				desiredByTicker[pick.b.ticker] = Math.max(
					desiredByTicker[pick.b.ticker] || 0,
					needed,
				);
			});

			const allHabTickers = new Set(
				infraBuildings.map((b: any) => String(b.ticker)),
			);

			setDraftBaseData((prev: any) => {
				const infra = [...(prev.infrastructure || [])];
				const existingMap: Record<string, number> = {};
				infra.forEach((x: any) => {
					if (allHabTickers.has(x.buildingTicker)) {
						existingMap[x.buildingTicker] = Number(x.amount) || 0;
					}
				});

				const allRelevantTickers = new Set([
					...Object.keys(existingMap),
					...Object.keys(desiredByTicker),
				]);
				const noChange = Array.from(allRelevantTickers).every(
					(t) => (existingMap[t] || 0) === (desiredByTicker[t] || 0),
				);
				if (noChange) return prev;

				// Keep non-hab infrastructure (e.g. STO, STA) and replace hab buildings cleanly
				const preserved = infra.filter(
					(x: any) => !allHabTickers.has(x.buildingTicker),
				);
				const updatedHabs = Object.entries(desiredByTicker)
					.filter(([, amount]) => amount > 0)
					.map(([buildingTicker, amount]) => ({
						id: uuidv4(),
						buildingTicker,
						amount,
					}));
				return { ...prev, infrastructure: [...preserved, ...updatedHabs] };
			});
		},
		[readOnly, activeBuildings, metrics.workforce, getBuildingCost],
	);

	useEffect(() => {
		if (!autoHabEnabled) return;
		handleAutoManageHabitation(autoHabStrategy);
	}, [
		autoHabEnabled,
		autoHabStrategy,
		handleAutoManageHabitation,
		// re-run when workforce demand changes due to platform edits
		JSON.stringify(
			Object.fromEntries(
				Object.entries(metrics.workforce || {}).map(([k, v]: any) => [
					k,
					v?.demand || 0,
				]),
			),
		),
	]);

	/**
	 * Helper function to update the draft base state with new platforms, infra, or permits.
	 */
	const saveEdits = (
		platforms: any[],
		infra: any[],
		permitLevel: 1 | 2 | 3,
	) => {
		if (readOnly) return;
		setDraftBaseData((p: any) => ({
			...p,
			platforms,
			infrastructure: infra,
			permitLevel,
		}));
	};

	/**
	 * Persists the drafted plan to backend (standalone) or user profile (modal).
	 */
	const handleSavePlan = async () => {
		if (readOnly) {
			if (!standalone) setIsPlannerOpen(false);
			onClose?.();
			return;
		}

		if (onSavePlanData) {
			await onSavePlanData(buildCurrentPayload(), "save");
			return;
		}

		onUpdateUser({
			...user,
			baseData: draftBaseData,
			activeNeeds,
			experts,
			planetFactor,
			activeCogc,
			faction: activeFaction,
			usedPermits,
			totalPermits,
			planDefaultPricing,
			globalMatPrices,
			ioDisplayMode,
		});
		if (!standalone) setIsPlannerOpen(false);
		onClose?.();
	};

	const handleConfirmCheckpoint = async () => {
		if (!onSavePlanData || readOnly) return;
		await onSavePlanData(
			buildCurrentPayload(),
			"checkpoint",
			checkpointLabel.trim() || undefined,
		);
		setCheckpointLabel("");
		setCheckpointOpen(false);
	};

	// Resolution-, font-, zoom-, and scroll-independent DOM anchor helpers for 1:1 WebSocket cursors
	const getCollabChildren = (parent: Element): Element[] => {
		const out: Element[] = [];
		for (let i = 0; i < parent.children.length; i++) {
			const child = parent.children[i];
			if (!child.hasAttribute("data-collab-cursor")) out.push(child);
		}
		return out;
	};

	const buildCursorAnchor = (
		target: EventTarget | null,
		clientX: number,
		clientY: number,
	): string | undefined => {
		const root = containerRef.current;
		if (!root || !(target instanceof Element)) return undefined;
		let el: Element | null = target;
		// Normalize SVG internals / inline spans up to a stable HTML element
		while (el && el !== root && !(el instanceof HTMLElement)) {
			el = el.parentElement;
		}
		if (!el || !root.contains(el)) return undefined;
		// Prefer nearest meaningful interactive/row container with non-trivial area
		const rect = el.getBoundingClientRect();
		if (rect.width <= 0 || rect.height <= 0) return undefined;

		const segments: string[] = [];
		let cur: Element | null = el;
		let prefix = "p:";
		while (cur && cur !== root) {
			const explicitId = cur.getAttribute("data-collab-id");
			if (explicitId) {
				prefix = `id:${explicitId}/`;
				break;
			}
			const parent = cur.parentElement;
			if (!parent) break;
			const siblings = getCollabChildren(parent);
			const idx = siblings.indexOf(cur);
			if (idx < 0) return undefined;
			segments.push(String(idx));
			cur = parent;
		}
		const rx = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
		const ry = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
		return `${prefix}${segments.reverse().join(".")}|${rx.toFixed(3)},${ry.toFixed(3)}`;
	};

	const resolveCursorPosition = (cursor: {
		x: number;
		y: number;
		section?: string;
	}): { left: string; top: string } => {
		const root = containerRef.current;
		if (!root || !cursor.section || !cursor.section.includes("|")) {
			return { left: `${cursor.x}%`, top: `${cursor.y}%` };
		}
		const [anchorPart, offsetPart] = cursor.section.split("|");
		const [rxRaw, ryRaw] = (offsetPart || "").split(",");
		const rx = Number(rxRaw);
		const ry = Number(ryRaw);
		if (!Number.isFinite(rx) || !Number.isFinite(ry)) {
			return { left: `${cursor.x}%`, top: `${cursor.y}%` };
		}
		let node: Element | null = root;
		let pathStr = "";
		if (anchorPart.startsWith("id:")) {
			const slashIdx = anchorPart.indexOf("/");
			const idVal =
				slashIdx >= 0 ? anchorPart.slice(3, slashIdx) : anchorPart.slice(3);
			pathStr = slashIdx >= 0 ? anchorPart.slice(slashIdx + 1) : "";
			node = root.querySelector(`[data-collab-id="${idVal}"]`);
		} else if (anchorPart.startsWith("p:")) {
			pathStr = anchorPart.slice(2);
		} else {
			return { left: `${cursor.x}%`, top: `${cursor.y}%` };
		}
		if (node && pathStr) {
			for (const seg of pathStr.split(".")) {
				if (!seg) continue;
				const idx = Number(seg);
				if (!Number.isInteger(idx) || idx < 0) {
					node = null;
					break;
				}
				const children = getCollabChildren(node);
				node = children[idx] || null;
				if (!node) break;
			}
		}
		if (!node) return { left: `${cursor.x}%`, top: `${cursor.y}%` };
		const rootRect = root.getBoundingClientRect();
		const elRect = node.getBoundingClientRect();
		if (
			rootRect.width <= 0 ||
			rootRect.height <= 0 ||
			elRect.width <= 0 ||
			elRect.height <= 0
		) {
			return { left: `${cursor.x}%`, top: `${cursor.y}%` };
		}
		const rawX = elRect.left - rootRect.left + rx * elRect.width;
		const rawY = elRect.top - rootRect.top + ry * elRect.height;
		const clampedX = Math.max(4, Math.min(rootRect.width - 12, rawX));
		const clampedY = Math.max(4, Math.min(rootRect.height - 12, rawY));
		return {
			left: `${Math.round(clampedX)}px`,
			top: `${Math.round(clampedY)}px`,
		};
	};

	const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
		if (!onCursorMove || !containerRef.current) return;
		const rect = containerRef.current.getBoundingClientRect();
		if (rect.width <= 0 || rect.height <= 0) return;
		const xPct = Math.max(
			0,
			Math.min(100, ((e.clientX - rect.left) / rect.width) * 100),
		);
		const yPct = Math.max(
			0,
			Math.min(100, ((e.clientY - rect.top) / rect.height) * 100),
		);
		const anchor = buildCursorAnchor(e.target, e.clientX, e.clientY);
		onCursorMove(xPct, yPct, anchor);
	};

	// --- Render Methods ---

	if (isUninitialized) {
		return (
			<Box
				sx={{
					mt: 1,
					p: 2,
					textAlign: "center",
					border: "1px dashed",
					borderColor: "divider",
					borderRadius: 1,
				}}
			>
				<Typography variant="subtitle2" color="warning.main" gutterBottom>
					Base Not Found on {planetName}
				</Typography>
				<Button
					variant="contained"
					color="primary"
					size="small"
					startIcon={<BuildIcon />}
					disabled={readOnly}
					onClick={() => {
						if (readOnly) return;
						// Initialize a default empty base for the user
						onUpdateUser({
							...user,
							baseData: {
								...user.baseData,
								status: "manual",
								platforms: [],
								infrastructure: [],
								orderQueue: [],
								permitLevel: 1,
							},
						});
						setIsPlannerOpen(true);
					}}
				>
					Create Manual Base
				</Button>
			</Box>
		);
	}

	// UI Definition for the Planner interface
	const PlannerUI = (
		<Box
			ref={containerRef}
			onMouseMove={handleMouseMove}
			sx={{
				position: standalone ? "relative" : "absolute",
				top: 0,
				left: 0,
				right: 0,
				bottom: 0,
				zIndex: standalone ? 1 : 1350,
				bgcolor: standalone ? "transparent" : "background.default",
				display: "flex",
				flexDirection: "column",
				overflow: { xs: "auto", sm: "hidden" },
				height: standalone ? "100%" : "auto",
				p: standalone ? 0.85 : 0,
				gap: 0.65,
			}}
		>
			{/* Live Collaborator Cursors Overlay */}
			{collabCursors
				.filter((c) => c.userId !== currentUserId)
				.map((c) => {
					const color = getCollabColor(c.userId);
					const pos = resolveCursorPosition(c);
					return (
						<Box
							key={c.userId}
							data-collab-cursor="1"
							sx={{
								position: "absolute",
								left: pos.left,
								top: pos.top,
								zIndex: 1400,
								pointerEvents: "none",
								transform: "translate(-2px, -2px)",
								transition: "left 65ms linear, top 65ms linear",
							}}
						>
							<svg width="16" height="16" viewBox="0 0 16 16" fill="none">
								<path
									d="M1 1L6.5 14L8.5 8.5L14 6.5L1 1Z"
									fill={color}
									stroke="#0b0e14"
									strokeWidth="1.2"
								/>
							</svg>
							<Box
								sx={{
									ml: 1.5,
									mt: -0.5,
									px: 0.8,
									py: 0.15,
									borderRadius: 1,
									bgcolor: color,
									color: "#fff",
									fontSize: "0.68rem",
									fontWeight: 700,
									whiteSpace: "nowrap",
									boxShadow: "0 2px 6px rgba(0,0,0,0.45)",
								}}
							>
								{c.displayName}
							</Box>
						</Box>
					);
				})}

			{/* Compact Glassmorphic Header */}
			<Box
				sx={{
					bgcolor: "rgba(16, 16, 32, 0.58)",
					backdropFilter: "blur(15px)",
					border: "1px solid rgba(123, 104, 238, 0.22)",
					borderRadius: "10px",
					px: 1,
					py: 0.45,
					display: "flex",
					flexWrap: "wrap",
					alignItems: "center",
					justifyContent: "space-between",
					gap: 0.75,
				}}
			>
				{/* Left: Back + Title + Badges */}
				<Stack
					direction="row"
					alignItems="center"
					spacing={1}
					flexWrap="wrap"
					useFlexGap
				>
					<Tooltip title={standalone ? "Back" : readOnly ? "Close" : "Cancel"}>
						<IconButton
							color="inherit"
							size="small"
							onClick={() => {
								if (!readOnly && !standalone) setDraftBaseData(user.baseData);
								if (!standalone) setIsPlannerOpen(false);
								onClose?.();
							}}
							sx={{
								border: "1px solid rgba(255,255,255,0.16)",
								borderRadius: "6px",
								p: 0.45,
							}}
						>
							<ArrowBackIcon sx={{ fontSize: 16 }} />
						</IconButton>
					</Tooltip>

					<Typography
						variant="subtitle2"
						color="text.primary"
						sx={{ fontWeight: 700, whiteSpace: "nowrap", fontSize: "0.95rem" }}
					>
						{planName
							? `${planetName} • ${planName}`
							: `${user.displayName} • ${planetName} Planner`}
					</Typography>

					{effectiveRole && (
						<Chip
							size="small"
							label={effectiveRole.toUpperCase()}
							color={
								effectiveRole === "owner"
									? "primary"
									: effectiveRole === "editor"
										? "secondary"
										: "default"
							}
							sx={{ height: 20, fontSize: "0.65rem", fontWeight: 700 }}
						/>
					)}
					{readOnly && (
						<Chip
							size="small"
							label="View Only"
							variant="outlined"
							color="warning"
							sx={{ height: 20, fontSize: "0.65rem" }}
						/>
					)}
					{planVersion !== undefined && (
						<Chip
							size="small"
							variant="outlined"
							label={`v${planVersion}`}
							sx={{ height: 20, fontSize: "0.65rem" }}
						/>
					)}
					{planetEnvTags.slice(0, 4).map((tag) => (
						<Tooltip key={tag.key} title={tag.detail}>
							<Chip
								size="small"
								color={tag.severity}
								variant="outlined"
								label={tag.label}
								sx={{ height: 20, fontSize: "0.65rem" }}
							/>
						</Tooltip>
					))}
					{planDescription && (
						<Typography variant="caption" color="text.secondary">
							— {planDescription}
						</Typography>
					)}
				</Stack>

				{/* Right: Collaborators + Save Status + Compact Actions */}
				<Stack
					direction="row"
					spacing={0.75}
					alignItems="center"
					flexWrap="wrap"
					useFlexGap
				>
					{collabUsers.slice(0, 4).map((cu) => (
						<Tooltip
							key={cu.userId}
							title={`${cu.displayName} (${cu.role}) online`}
						>
							<Chip
								size="small"
								label={cu.displayName.slice(0, 14)}
								sx={{
									height: 22,
									fontSize: "0.68rem",
									fontWeight: 600,
									bgcolor: alpha(getCollabColor(cu.userId), 0.18),
									border: `1px solid ${alpha(getCollabColor(cu.userId), 0.5)}`,
								}}
							/>
						</Tooltip>
					))}

					{standalone && (
						<Box sx={{ mr: 0.5, whiteSpace: "nowrap", flexShrink: 0 }}>
							{isSaving ? (
								<Chip
									size="small"
									icon={<CircularProgress size={11} />}
									label="Saving..."
									sx={{ height: 22, fontSize: "0.68rem" }}
								/>
							) : isDirty ? (
								<Chip
									size="small"
									color="warning"
									variant="outlined"
									label="Unsaved"
									sx={{ height: 22, fontSize: "0.68rem" }}
								/>
							) : lastSavedAt ? (
								<Typography
									variant="caption"
									color="text.secondary"
									sx={{ whiteSpace: "nowrap" }}
								>
									Saved{" "}
									{new Date(lastSavedAt).toLocaleTimeString([], {
										hour: "2-digit",
										minute: "2-digit",
									})}
								</Typography>
							) : null}
						</Box>
					)}

					{onOpenHistory && (
						<Tooltip title="Version History">
							<IconButton
								size="small"
								color="inherit"
								onClick={onOpenHistory}
								sx={{
									border: "1px solid rgba(255,255,255,0.16)",
									borderRadius: "6px",
									p: 0.45,
								}}
							>
								<HistoryIcon sx={{ fontSize: 16 }} />
							</IconButton>
						</Tooltip>
					)}

					{onOpenShare && (effectiveRole === "owner" || isGroupOwner) && (
						<Tooltip title="Share & Collaborators">
							<IconButton
								size="small"
								color="inherit"
								onClick={onOpenShare}
								sx={{
									border: "1px solid rgba(255,255,255,0.16)",
									borderRadius: "6px",
									p: 0.45,
								}}
							>
								<ShareIcon sx={{ fontSize: 16 }} />
							</IconButton>
						</Tooltip>
					)}

					{onOpenImportExport && (
						<Tooltip title="Import / Export (PRUNplanner & JSON)">
							<IconButton
								size="small"
								color="inherit"
								onClick={onOpenImportExport}
								sx={{
									border: "1px solid rgba(255,255,255,0.16)",
									borderRadius: "6px",
									p: 0.45,
								}}
							>
								<SwapHorizIcon sx={{ fontSize: 16 }} />
							</IconButton>
						</Tooltip>
					)}

					<Tooltip title="Base Plan Settings">
						<IconButton
							size="small"
							color="inherit"
							onClick={() => setIsSettingsOpen(true)}
							sx={{
								border: "1px solid rgba(255,255,255,0.16)",
								borderRadius: "6px",
								p: 0.45,
							}}
						>
							<SettingsIcon sx={{ fontSize: 16 }} />
						</IconButton>
					</Tooltip>

					{!readOnly && (
						<>
							{onSavePlanData && (
								<Tooltip title="Save Named Checkpoint">
									<IconButton
										size="small"
										color="primary"
										disabled={isSaving}
										onClick={() => setCheckpointOpen(true)}
										sx={{
											border: "1px solid rgba(123, 104, 238, 0.35)",
											borderRadius: "6px",
											p: 0.45,
										}}
									>
										<BookmarkAddIcon sx={{ fontSize: 16 }} />
									</IconButton>
								</Tooltip>
							)}
							<Tooltip title="Save Plan">
								<IconButton
									color="primary"
									onClick={handleSavePlan}
									size="small"
									disabled={isSaving}
									sx={{
										bgcolor: "primary.main",
										color: "#fff",
										borderRadius: "6px",
										p: 0.45,
										"&:hover": { bgcolor: "primary.dark" },
									}}
								>
									{isSaving ? (
										<CircularProgress size={16} color="inherit" />
									) : (
										<SaveIcon sx={{ fontSize: 16 }} />
									)}
								</IconButton>
							</Tooltip>
						</>
					)}
				</Stack>
			</Box>

			{/* Main Grid Content Area */}
			<Box
				sx={{
					p: standalone ? 0 : 1.25,
					flexGrow: 1,
					display: "flex",
					flexDirection: "column",
					gap: 0.65,
					overflow: { xs: "visible", sm: "hidden" },
					minHeight: 0,
				}}
			>
				{/* Top Metrics Section (Compact KPI Ribbon) */}
				<Box
					sx={{
						display: "flex",
						flexShrink: 0,
					}}
				>
					<TopMetricsGrid
						readOnly={readOnly}
						comparisonMetrics={comparisonMetrics}
						activeData={activeData}
						activeBuildings={activeBuildings}
						activeNeeds={activeNeeds}
						setActiveNeeds={(next) => setActiveNeeds(next as any)}
						getBuildingCost={getBuildingCost}
						activeCogc={activeCogc}
						setActiveCogc={(next) => setActiveCogc(next)}
						planetFactor={planetFactor}
						setPlanetFactor={(next) => {
							if (readOnly) return;
							setPlanetFactor(next);
						}}
						planetResources={planetResources}
						materialIO={metrics.materialIO}
						ioDisplayMode={ioDisplayMode}
						setIoDisplayMode={(next) => setIoDisplayMode(next)}
						totalDailyProfit={metrics.totalDailyProfit}
						totalVolumeImport={metrics.totalVolumeImport}
						totalVolumeExport={metrics.totalVolumeExport}
						getPrice={getPrice}
						getMatProps={getMatProps}
						handleAdjustPermit={(change: number) => {
							if (readOnly) return;
							saveEdits(
								activeData.platforms,
								activeData.infrastructure,
								Math.max(1, Math.min(3, activeData.permitLevel + change)) as
									| 1
									| 2
									| 3,
							);
						}}
						{...metrics}
					/>
				</Box>

				{/* Production and Platform Grid */}
				<Box
					sx={{
						display: "flex",
						flexGrow: 1,
						minHeight: 0,
					}}
				>
					<ProductionGrid
						readOnly={readOnly}
						comparisonMetrics={comparisonMetrics}
						marketData={marketData}
						activeData={activeData}
						comparisonData={
							diffComparisonData ??
							(syncMode === "sync" ? liveBaselineData : null)
						}
						activeBuildings={activeBuildings}
						activeRecipes={activeRecipes}
						getPrice={getPrice}
						getBuildingCost={getBuildingCost}
						onAddPlatform={(ticker: string, amount: number) => {
							if (readOnly) return;
							const p = [...activeData.platforms];
							const ex = p.find((x: any) => x.buildingTicker === ticker);
							if (ex) ex.amount += amount;
							else
								p.push({
									id: uuidv4(),
									buildingTicker: ticker,
									amount,
									activeRecipes: [],
								});
							saveEdits(p, activeData.infrastructure, activeData.permitLevel);
						}}
						setIsAddingRecipe={(id) => {
							if (readOnly) return;
							setIsAddingRecipe(id);
						}}
						setSelectedRecipe={(id) => {
							if (readOnly) return;
							setSelectedRecipe(id);
						}}
						buildMaterials={metrics.buildMaterials}
						totalCapEx={metrics.totalCapEx}
						handleAdjustPlatformAmount={(id: string, change: number) => {
							if (readOnly) return;
							const p = [...activeData.platforms];
							const ex = p.findIndex((x) => x.id === id);
							if (ex > -1) p[ex].amount = Math.max(1, p[ex].amount + change);
							saveEdits(p, activeData.infrastructure, activeData.permitLevel);
						}}
						handleRemovePlatform={(id: string) =>
							saveEdits(
								activeData.platforms.filter((p: any) => p.id !== id),
								activeData.infrastructure,
								activeData.permitLevel,
							)
						}
						handleAddSpecificRecipe={(id: string, rId: string) =>
							saveEdits(
								activeData.platforms.map((p: any) =>
									p.id === id
										? { ...p, activeRecipes: [...(p.activeRecipes || []), rId] }
										: p,
								),
								activeData.infrastructure,
								activeData.permitLevel,
							)
						}
						handleRemoveSpecificRecipe={(id: string, rId: string) => {
							if (readOnly) return;
							const p = activeData.platforms.find((x: any) => x.id === id);
							if (!p) return;
							const i = p.activeRecipes.indexOf(rId);
							if (i > -1) {
								const nQ = [...p.activeRecipes];
								nQ.splice(i, 1);
								saveEdits(
									activeData.platforms.map((x: any) =>
										x.id === id ? { ...x, activeRecipes: nQ } : x,
									),
									activeData.infrastructure,
									activeData.permitLevel,
								);
							}
						}}
						handleAdjustInfra={(t: string, change: number) => {
							if (readOnly) return;
							const i = [...activeData.infrastructure];
							const ex = i.findIndex((x) => x.buildingTicker === t);
							if (ex > -1) {
								i[ex].amount = Math.max(0, i[ex].amount + change);
								if (i[ex].amount === 0) i.splice(ex, 1); // Remove if amount goes to 0
							} else if (change > 0)
								i.push({ id: uuidv4(), buildingTicker: t, amount: change });
							saveEdits(activeData.platforms, i, activeData.permitLevel);
						}}
						autoHabEnabled={autoHabEnabled}
						autoHabStrategy={autoHabStrategy}
						onToggleAutoHab={(enabled) => {
							if (readOnly) return;
							setAutoHabEnabled(enabled);
							if (enabled) handleAutoManageHabitation(autoHabStrategy);
						}}
						onChangeAutoHabStrategy={(strategy) => {
							if (readOnly) return;
							setAutoHabStrategy(strategy);
							if (autoHabEnabled) handleAutoManageHabitation(strategy);
						}}
						onAutoManageHabitation={handleAutoManageHabitation}
						workforce={metrics.workforce}
						activeNeeds={activeNeeds}
						setActiveNeeds={(next) => setActiveNeeds(next as any)}
						materialIO={metrics.materialIO}
						ioDisplayMode={ioDisplayMode}
						setIoDisplayMode={(next) => setIoDisplayMode(next)}
						totalDailyProfit={metrics.totalDailyProfit}
						cxCode={normalizedCx}
						planName={planName || planetName}
						liveBaselineData={liveBaselineData}
						getMatProps={getMatProps}
						inputSourcingRules={inputSourcingRules}
						onSetInputSourcing={onSetInputSourcing}
						empireInputCoverage={empireInputCoverage}
						{...metrics}
					/>
				</Box>
			</Box>

			{/* Configuration Dialogs */}
			<SettingsDialog
				open={isSettingsOpen}
				onClose={() => setIsSettingsOpen(false)}
				readOnly={readOnly}
				syncMode={syncMode}
				setSyncMode={(next) => {
					if (readOnly) return;
					setSyncMode(next);
				}}
				setDraftBaseData={(next) => {
					if (readOnly) return;
					setDraftBaseData(next);
				}}
				planDefaultPricing={planDefaultPricing}
				setPlanDefaultPricing={(next) => setPlanDefaultPricing(next)}
				allUniqueMaterials={metrics.allUniqueMaterials}
				globalMatPrices={globalMatPrices}
				setGlobalMatPrices={(next) => setGlobalMatPrices(next as any)}
				materialPricingRules={materialPricingRules}
				onUpdateMaterialPricingRule={onUpdateMaterialPricingRule}
				activePrices={activePrices}
				activeFaction={activeFaction}
				setActiveFaction={(next) => {
					if (readOnly) return;
					setActiveFaction(next);
				}}
				usedPermits={usedPermits}
				setUsedPermits={(next) => {
					if (readOnly) return;
					setUsedPermits(next);
				}}
				totalPermits={totalPermits}
				setTotalPermits={(next) => {
					if (readOnly) return;
					setTotalPermits(next);
				}}
				experts={experts}
				setExperts={(next) => setExperts(next as any)}
				liveBaselineData={liveBaselineData}
				onPullLiveBaseline={() => {
					if (readOnly || !liveBaselineData) return;
					setDraftBaseData((prev: any) => ({
						...prev,
						status: "actual",
						permitLevel: liveBaselineData.permitLevel ?? prev.permitLevel ?? 1,
						platforms:
							liveBaselineData.platforms?.map((lp: any) => {
								const existing = (prev.platforms || []).find(
									(ep: any) => ep.buildingTicker === lp.buildingTicker,
								);
								return {
									...lp,
									id: existing?.id || uuidv4(),
									activeRecipes:
										existing?.activeRecipes || lp.activeRecipes || [],
								};
							}) || [],
						infrastructure:
							liveBaselineData.infrastructure?.map((li: any) => ({
								...li,
								id: uuidv4(),
							})) || [],
						storage: liveBaselineData.storage || prev.storage || [],
					}));
					if (liveBaselineData.usedPermits)
						setUsedPermits(liveBaselineData.usedPermits);
					if (liveBaselineData.totalPermits)
						setTotalPermits(liveBaselineData.totalPermits);
				}}
			/>
			<AddRecipeDialog
				open={!!isAddingRecipe}
				onClose={() => setIsAddingRecipe(null)}
				selected={selectedRecipe}
				setSelected={(next) => {
					if (readOnly) return;
					setSelectedRecipe(next);
				}}
				available={availableRecipesForPlatform}
				onAdd={(recipeIdOverride?: string) => {
					if (readOnly) return;
					const chosen = recipeIdOverride || selectedRecipe;
					if (!chosen) return;
					saveEdits(
						activeData.platforms.map((p: any) =>
							p.id === isAddingRecipe
								? {
										...p,
										activeRecipes: [...(p.activeRecipes || []), chosen],
									}
								: p,
						),
						activeData.infrastructure,
						activeData.permitLevel,
					);
					setIsAddingRecipe(null);
				}}
			/>
			<Dialog
				open={checkpointOpen}
				onClose={() => setCheckpointOpen(false)}
				fullWidth
				maxWidth="xs"
			>
				<DialogTitle>Save Named Checkpoint</DialogTitle>
				<DialogContent>
					<TextField
						autoFocus
						fullWidth
						label="Checkpoint Label (Optional)"
						placeholder="e.g. Pre-Expansion v2"
						value={checkpointLabel}
						onChange={(e) => setCheckpointLabel(e.target.value)}
						sx={{ mt: 1 }}
					/>
				</DialogContent>
				<DialogActions>
					<Button onClick={() => setCheckpointOpen(false)}>Cancel</Button>
					<Button
						variant="contained"
						onClick={handleConfirmCheckpoint}
						disabled={isSaving}
					>
						Save Checkpoint
					</Button>
				</DialogActions>
			</Dialog>
		</Box>
	);

	if (standalone) return PlannerUI;

	// In non-standalone mode, render a button to open the planner using a React Portal
	return (
		<>
			<Button
				variant="outlined"
				size="small"
				onClick={() => setIsPlannerOpen(true)}
				startIcon={<BuildIcon />}
				sx={{ mt: 1, width: "100%" }}
			>
				Open Site Planner
			</Button>
			{isPlannerOpen && modalRoot ? createPortal(PlannerUI, modalRoot) : null}
		</>
	);
};

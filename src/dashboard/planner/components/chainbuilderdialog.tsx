import React, { useEffect, useMemo, useRef, useState } from "react";
import {
	Autocomplete,
	Box,
	Button,
	Chip,
	Dialog,
	DialogActions,
	DialogContent,
	DialogTitle,
	Divider,
	FormControlLabel,
	IconButton,
	MenuItem,
	Paper,
	Select,
	Slider,
	Stack,
	Switch,
	Table,
	TableBody,
	TableCell,
	TableContainer,
	TableHead,
	TableRow,
	TextField,
	ToggleButton,
	ToggleButtonGroup,
	Tooltip,
	Typography,
} from "@mui/material";
import {
	AccountTree as AccountTreeIcon,
	Add as AddCircleOutlineIcon,
	Close as CloseIcon,
	ContentCopy as ContentCopyIcon,
} from "@mui/icons-material";
import MaterialBadge from "../../../cosm/components/materialbadge";
import { EXPERT_BONUS } from "../../../components/basemanager/constants";
import { generateSupplyXit } from "../../../utils/xitgenerator";
import { formatCompactCurrency, formatCompactQty } from "../empireChainGraph";
import {
	buildProductionChain,
	CHAIN_BUNDLE_PRESETS,
	EXPERTISE_COLORS,
	type ChainBuildingDef,
	type ChainBundleItem,
	type ChainNodeSummary,
	type ChainRecipeDef,
} from "../productionChainBuilder";

export interface SectorBuildGuide {
	chainLabel: string;
	scaleQty: number;
	efficiencyPct: number;
	expertLevel?: number;
	groups: Array<{
		building: string;
		expertise: string;
		color: string;
		totalBldgs: number;
		maxDepth?: number;
		items: Array<{
			ticker: string;
			qtyPerDay: number;
			bldgs: number;
			depth?: number;
			inputs?: string[];
			isTarget?: boolean;
			recipeId?: string;
		}>;
	}>;
	buyList: Array<{ ticker: string; qtyPerDay: number; dailyCost: number }>;
	createdAt: string;
}

export interface ChainBuilderDialogProps {
	open: boolean;
	onClose: () => void;
	recipes: ChainRecipeDef[];
	buildings: ChainBuildingDef[];
	getPrice: (ticker: string) => number;
	cxCode: string;
	empireNetByTicker: Record<string, number>;
	canCreateSector?: boolean;
	existingSectors?: Array<{ id: string; name: string }>;
	/** Optional sector pre-targeted when opening Chain Builder from inside a sector / guide. */
	targetSectorId?: string | null;
	onCreateSector?: (
		name: string,
		color: string,
		guide?: SectorBuildGuide,
	) => void;
	onAddToSector?: (sectorId: string, guide: SectorBuildGuide) => void;
}

interface SavedChainSetup {
	buyCxTickers: string[];
	selectedRecipeByTicker: Record<string, string>;
}

const STORAGE_PREFIX = "punoted_chain_setup:";
const CUSTOM_CHAINS_KEY = "punoted_custom_chains_v1";

interface CustomChainPreset {
	id: string;
	name: string;
	defaultQty: number;
	items: ChainBundleItem[];
}

function loadCustomChains(): CustomChainPreset[] {
	try {
		const raw = localStorage.getItem(CUSTOM_CHAINS_KEY);
		if (!raw) return [];
		const parsed = JSON.parse(raw);
		if (!Array.isArray(parsed)) return [];
		return parsed.filter((x): x is CustomChainPreset =>
			Boolean(
				x &&
				typeof x.id === "string" &&
				typeof x.name === "string" &&
				Array.isArray(x.items) &&
				x.items.length > 0,
			),
		);
	} catch {
		return [];
	}
}

function saveCustomChains(list: CustomChainPreset[]) {
	try {
		localStorage.setItem(CUSTOM_CHAINS_KEY, JSON.stringify(list));
	} catch {
		// Ignore quota errors
	}
}

function loadSavedSetup(label: string): SavedChainSetup {
	try {
		const raw = localStorage.getItem(`${STORAGE_PREFIX}${label}`);
		if (!raw) return { buyCxTickers: [], selectedRecipeByTicker: {} };
		const parsed = JSON.parse(raw);
		return {
			buyCxTickers: Array.isArray(parsed?.buyCxTickers)
				? parsed.buyCxTickers.filter(
						(x: unknown): x is string => typeof x === "string",
					)
				: [],
			selectedRecipeByTicker:
				parsed?.selectedRecipeByTicker &&
				typeof parsed.selectedRecipeByTicker === "object"
					? parsed.selectedRecipeByTicker
					: {},
		};
	} catch {
		return { buyCxTickers: [], selectedRecipeByTicker: {} };
	}
}

function saveSetup(label: string, setup: SavedChainSetup) {
	try {
		localStorage.setItem(`${STORAGE_PREFIX}${label}`, JSON.stringify(setup));
	} catch {
		// Ignore quota / privacy mode errors
	}
}

function getRecipeBldg(recipe?: ChainRecipeDef | null): string {
	return String(
		recipe?.madeIn || recipe?.buildingTicker || recipe?.building || "",
	)
		.trim()
		.toUpperCase();
}

function formatDurationShort(sec?: number): string {
	const s = Math.max(0, Number(sec) || 0);
	if (s <= 0) return "—";
	const hrs = Math.floor(s / 3600);
	const mins = Math.round((s % 3600) / 60);
	if (hrs >= 24) {
		const d = Math.floor(hrs / 24);
		const remH = hrs % 24;
		return remH > 0 ? `${d}d ${remH}h` : `${d}d`;
	}
	if (hrs > 0) return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
	return `${Math.max(1, mins)}m`;
}

function formatRecipeFormula(recipe: ChainRecipeDef): string {
	const ins = (recipe.inputs || [])
		.map((i) => `${i.amount} ${i.ticker}`)
		.join(" + ");
	const outs = (recipe.outputs || [])
		.map((o) => `${o.amount} ${o.ticker}`)
		.join(" + ");
	return ins ? `${ins} → ${outs}` : `Extract → ${outs}`;
}

function getDeficitQty(n: ChainNodeSummary): number {
	return Math.max(0, n.totalQtyPerDay - Math.max(0, n.empireNetPerDay));
}

function getDeficitBuildings(n: ChainNodeSummary): number {
	if (n.buyFromCx || n.totalQtyPerDay <= 0.0001 || n.estBuildings <= 0)
		return 0;
	const frac = getDeficitQty(n) / n.totalQtyPerDay;
	return n.estBuildings * frac;
}

type TableFilter = "all" | "missing" | "multi" | "cx" | "custom";

export const ChainBuilderDialog: React.FC<ChainBuilderDialogProps> = ({
	open,
	onClose,
	recipes,
	buildings,
	getPrice,
	cxCode,
	empireNetByTicker,
	canCreateSector = false,
	existingSectors = [],
	targetSectorId = null,
	onCreateSector,
	onAddToSector,
}) => {
	const initialLabel = "WCB Ship";
	const [chainLabel, setChainLabel] = useState<string>(initialLabel);
	const [targets, setTargets] = useState<ChainBundleItem[]>(
		CHAIN_BUNDLE_PRESETS[0].items,
	);
	const [scaleQty, setScaleQty] = useState<number>(
		CHAIN_BUNDLE_PRESETS[0].defaultQty,
	);
	const [customPresets, setCustomPresets] = useState<CustomChainPreset[]>(() =>
		loadCustomChains(),
	);
	const [addOutputPicker, setAddOutputPicker] = useState<string | null>(null);
	const [customSectorName, setCustomSectorName] = useState<string>("");
	const [maxDepth, setMaxDepth] = useState<number>(12);
	const [thresholdPct, setThresholdPct] = useState<number>(0);
	const [viewMode, setViewMode] = useState<"sankey" | "table" | "action">(
		"sankey",
	);
	const [hideRaw, setHideRaw] = useState<boolean>(false);
	const [hideCovered, setHideCovered] = useState<boolean>(false);
	const [buyCxTickers, setBuyCxTickers] = useState<string[]>(
		() => loadSavedSetup(initialLabel).buyCxTickers,
	);
	const [selectedRecipeByTicker, setSelectedRecipeByTicker] = useState<
		Record<string, string>
	>(() => loadSavedSetup(initialLabel).selectedRecipeByTicker);
	const [copiedMsg, setCopiedMsg] = useState<string | null>(null);
	const [hoveredTicker, setHoveredTicker] = useState<string | null>(null);
	const [selectedTicker, setSelectedTicker] = useState<string | null>(null);
	const [camera, setCamera] = useState<{ x: number; y: number; zoom: number }>({
		x: 0,
		y: 0,
		zoom: 1,
	});
	const [isPanning, setIsPanning] = useState<boolean>(false);
	const [tableSearch, setTableSearch] = useState<string>("");
	const [tableFilter, setTableFilter] = useState<TableFilter>("all");
	const [showCoveredAction, setShowCoveredAction] = useState<boolean>(false);
	const [nodeOffsets, setNodeOffsets] = useState<
		Record<string, { dx: number; dy: number }>
	>({});
	const [draggingNodeId, setDraggingNodeId] = useState<string | null>(null);
	const [wfFull, setWfFull] = useState<boolean>(true);
	const [cogcBonusOn, setCogcBonusOn] = useState<boolean>(true);
	const [expertLevel, setExpertLevel] = useState<number>(5);
	const [canvasEl, setCanvasEl] = useState<HTMLDivElement | null>(null);
	const svgRef = useRef<SVGSVGElement | null>(null);
	const cameraRef = useRef(camera);
	cameraRef.current = camera;

	// Exact 1:1 PrUn base efficiency multiplier (WF * CoGC * Experts) from basemanager/helpers.ts
	const efficiencyMultiplier = useMemo(() => {
		const wfMult = wfFull ? 1.0 : 0.7;
		const cogcMult = cogcBonusOn ? 1.25 : 1.0;
		const expMult =
			1 + (EXPERT_BONUS[Math.max(0, Math.min(5, expertLevel))] || 0);
		return wfMult * cogcMult * expMult;
	}, [wfFull, cogcBonusOn, expertLevel]);
	const effPctLabel = `${(efficiencyMultiplier * 100).toFixed(1)}%`;

	const dragRef = useRef<{
		mode: "node" | "pan";
		id: string;
		startSvgX: number;
		startSvgY: number;
		origX: number;
		origY: number;
		moved: boolean;
	} | null>(null);

	const toSvgPoint = (clientX: number, clientY: number) => {
		const svg = svgRef.current;
		if (!svg) return { x: clientX, y: clientY };
		const ctm = svg.getScreenCTM();
		if (!ctm) return { x: clientX, y: clientY };
		try {
			const pt = svg.createSVGPoint();
			pt.x = clientX;
			pt.y = clientY;
			const local = pt.matrixTransform(ctm.inverse());
			return { x: local.x, y: local.y };
		} catch {
			return { x: clientX, y: clientY };
		}
	};

	const resetCamera = () => setCamera({ x: 0, y: 0, zoom: 1 });

	const zoomByFactor = (
		factor: number,
		anchorSvg?: { x: number; y: number },
	) => {
		setCamera((prev) => {
			const nextZoom = Math.max(0.35, Math.min(3.5, prev.zoom * factor));
			if (nextZoom === prev.zoom) return prev;
			const ratio = nextZoom / prev.zoom;
			const ax = anchorSvg ? anchorSvg.x : chainBoundsRef.current.width / 2;
			const ay = anchorSvg ? anchorSvg.y : chainBoundsRef.current.height / 2;
			return {
				zoom: nextZoom,
				x: ax - (ax - prev.x) * ratio,
				y: ay - (ay - prev.y) * ratio,
			};
		});
	};

	const chainBoundsRef = useRef({ width: 900, height: 500 });

	// Attach native non-passive wheel listener via callback-ref state (`canvasEl`) so it ALWAYS binds
	// after MUI Dialog Portal finishes mounting the canvas DOM node!
	useEffect(() => {
		if (!canvasEl || viewMode !== "sankey" || !open) return;
		const onWheel = (e: WheelEvent) => {
			e.preventDefault();
			e.stopPropagation();
			const pt = toSvgPoint(e.clientX, e.clientY);
			const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
			zoomByFactor(factor, pt);
		};
		canvasEl.addEventListener("wheel", onWheel, { passive: false });
		return () => canvasEl.removeEventListener("wheel", onWheel);
	}, [canvasEl, viewMode, open]);

	const handleCanvasPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
		if (e.button !== 0) return;
		const pt = toSvgPoint(e.clientX, e.clientY);
		dragRef.current = {
			mode: "pan",
			id: "",
			startSvgX: pt.x,
			startSvgY: pt.y,
			origX: cameraRef.current.x,
			origY: cameraRef.current.y,
			moved: false,
		};
		setIsPanning(true);
		try {
			svgRef.current?.setPointerCapture(e.pointerId);
		} catch {
			// Ignore capture errors
		}
	};

	const handleNodePointerDown = (
		e: React.PointerEvent<SVGGElement>,
		nodeId: string,
	) => {
		if (e.button !== 0) return;
		e.stopPropagation();
		const pt = toSvgPoint(e.clientX, e.clientY);
		const cur = nodeOffsets[nodeId] || { dx: 0, dy: 0 };
		dragRef.current = {
			mode: "node",
			id: nodeId,
			startSvgX: pt.x,
			startSvgY: pt.y,
			origX: cur.dx,
			origY: cur.dy,
			moved: false,
		};
		setDraggingNodeId(nodeId);
		try {
			svgRef.current?.setPointerCapture(e.pointerId);
		} catch {
			// Ignore capture errors on unsupported devices
		}
	};

	const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
		const drag = dragRef.current;
		if (!drag) return;
		const pt = toSvgPoint(e.clientX, e.clientY);
		const dxSvg = pt.x - drag.startSvgX;
		const dySvg = pt.y - drag.startSvgY;
		if (!drag.moved && (Math.abs(dxSvg) > 3 || Math.abs(dySvg) > 3)) {
			drag.moved = true;
		}
		if (!drag.moved) return;

		if (drag.mode === "pan") {
			setCamera((prev) => ({
				...prev,
				x: drag.origX + dxSvg,
				y: drag.origY + dySvg,
			}));
		} else {
			const z = Math.max(0.1, cameraRef.current.zoom);
			setNodeOffsets((prev) => ({
				...prev,
				[drag.id]: { dx: drag.origX + dxSvg / z, dy: drag.origY + dySvg / z },
			}));
		}
	};

	const handleSvgPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
		const drag = dragRef.current;
		if (!drag) return;
		dragRef.current = null;
		setDraggingNodeId(null);
		setIsPanning(false);
		try {
			svgRef.current?.releasePointerCapture(e.pointerId);
		} catch {
			// Ignore release errors
		}
		if (!drag.moved) {
			if (drag.mode === "pan") {
				setSelectedTicker(null);
			} else if (drag.id !== "BUNDLE_ROOT") {
				setSelectedTicker(drag.id);
			}
		}
	};

	// Persist sourcing & recipe choices per chain label
	useEffect(() => {
		saveSetup(chainLabel, { buyCxTickers, selectedRecipeByTicker });
	}, [chainLabel, buyCxTickers, selectedRecipeByTicker]);

	const recipeById = useMemo(() => {
		const map = new Map<string, ChainRecipeDef>();
		for (const r of recipes) {
			if (r?.id) map.set(r.id, r);
		}
		return map;
	}, [recipes]);

	const allOutputTickers = useMemo(() => {
		const set = new Set<string>();
		for (const r of recipes) {
			for (const out of r.outputs || []) {
				const t = String(out?.ticker || "")
					.trim()
					.toUpperCase();
				if (t) set.add(t);
			}
		}
		return Array.from(set).sort();
	}, [recipes]);

	const selectorOptions = useMemo(() => {
		const savedOpts = customPresets.map((p) => ({
			kind: "preset" as const,
			group: "Saved Chains",
			id: p.id,
			label: p.name,
			meta: `${p.items.length} item${p.items.length === 1 ? "" : "s"}`,
		}));
		const presetOpts = CHAIN_BUNDLE_PRESETS.map((p) => ({
			kind: "preset" as const,
			group: "Preset Builds",
			id: p.id,
			label: p.name,
			meta:
				p.items.length > 1
					? `${p.items.length} items`
					: p.items[0]?.ticker || "",
		}));
		const matOpts = allOutputTickers.map((t) => ({
			kind: "material" as const,
			group: "Materials",
			id: t,
			label: t,
			meta: "",
		}));
		return [...savedOpts, ...presetOpts, ...matOpts];
	}, [allOutputTickers, customPresets]);

	const activeSelectorOption = useMemo(() => {
		const presetMatch = selectorOptions.find(
			(o) => o.kind === "preset" && o.label === chainLabel,
		);
		if (presetMatch) return presetMatch;
		return (
			selectorOptions.find(
				(o) => o.kind === "material" && o.label === chainLabel,
			) || null
		);
	}, [selectorOptions, chainLabel]);

	const buyCxSet = useMemo(() => new Set(buyCxTickers), [buyCxTickers]);

	const chain = useMemo(
		() =>
			buildProductionChain({
				label: chainLabel,
				targets,
				scaleQty,
				maxDepth,
				recipes,
				buildings,
				getPrice,
				empireNetByTicker,
				selectedRecipeByTicker,
				buyCxTickers: buyCxSet,
				hideRawInSankey: hideRaw,
				hideCovered,
				thresholdPct,
				efficiencyMultiplier,
			}),
		[
			chainLabel,
			targets,
			scaleQty,
			maxDepth,
			recipes,
			buildings,
			getPrice,
			empireNetByTicker,
			selectedRecipeByTicker,
			buyCxSet,
			hideRaw,
			hideCovered,
			thresholdPct,
			efficiencyMultiplier,
		],
	);

	const nodeByTicker = useMemo(
		() => new Map(chain.nodes.map((n) => [n.ticker, n])),
		[chain.nodes],
	);

	chainBoundsRef.current = chain.bounds;

	const sankeyNodeById = useMemo(
		() => new Map(chain.sankeyNodes.map((n) => [n.id, n])),
		[chain.sankeyNodes],
	);

	// Hover previews any node; when not hovering, pinned selectedTicker keeps its chain highlighted
	const activeTraceTicker =
		hoveredTicker ||
		(selectedTicker && sankeyNodeById.has(selectedTicker)
			? selectedTicker
			: null);

	const { inAdj, outAdj } = useMemo(() => {
		const inMap = new Map<string, string[]>();
		const outMap = new Map<string, string[]>();
		for (const l of chain.sankeyLinks) {
			const ol = outMap.get(l.sourceId) || [];
			ol.push(l.targetId);
			outMap.set(l.sourceId, ol);
			const il = inMap.get(l.targetId) || [];
			il.push(l.sourceId);
			inMap.set(l.targetId, il);
		}
		return { inAdj: inMap, outAdj: outMap };
	}, [chain.sankeyLinks]);

	const tracedChain = useMemo(() => {
		if (!activeTraceTicker) return null;
		const nodes = new Set<string>([activeTraceTicker]);
		const links = new Set<string>();
		const walk = (adj: Map<string, string[]>, dir: "up" | "down") => {
			const queue = [activeTraceTicker];
			const seen = new Set<string>([activeTraceTicker]);
			while (queue.length > 0) {
				const cur = queue.shift()!;
				for (const nxt of adj.get(cur) || []) {
					links.add(dir === "down" ? `${cur}->${nxt}` : `${nxt}->${cur}`);
					nodes.add(nxt);
					if (!seen.has(nxt)) {
						seen.add(nxt);
						queue.push(nxt);
					}
				}
			}
		};
		walk(outAdj, "down");
		walk(inAdj, "up");
		return { nodes, links };
	}, [activeTraceTicker, inAdj, outAdj]);

	const setNodeBuyCx = (ticker: string, buy: boolean) => {
		if (ticker === "BUNDLE_ROOT") return;
		setBuyCxTickers((prev) => {
			const has = prev.includes(ticker);
			if (buy && !has) return [...prev, ticker];
			if (!buy && has) return prev.filter((t) => t !== ticker);
			return prev;
		});
	};

	const toggleBuyCx = (ticker: string) => {
		if (ticker === "BUNDLE_ROOT") return;
		setBuyCxTickers((prev) =>
			prev.includes(ticker)
				? prev.filter((t) => t !== ticker)
				: [...prev, ticker],
		);
	};

	const handleSelectRecipe = (ticker: string, recipeId: string) => {
		setSelectedRecipeByTicker((prev) => ({ ...prev, [ticker]: recipeId }));
		// If they pick a recipe for a ticker marked Buy CX, switch it back to Make automatically
		if (buyCxSet.has(ticker)) {
			setNodeBuyCx(ticker, false);
		}
	};

	const applyPreset = (presetId: string) => {
		const preset =
			customPresets.find((p) => p.id === presetId) ||
			CHAIN_BUNDLE_PRESETS.find((p) => p.id === presetId);
		if (!preset) return;
		const saved = loadSavedSetup(preset.name);
		setChainLabel(preset.name);
		setTargets(preset.items.map((x) => ({ ...x })));
		setScaleQty(preset.defaultQty);
		setBuyCxTickers(saved.buyCxTickers);
		setSelectedRecipeByTicker(saved.selectedRecipeByTicker);
		setSelectedTicker(null);
		setNodeOffsets({});
		resetCamera();
	};

	const handleAddOutputTicker = (ticker: string | null) => {
		if (!ticker) return;
		const clean = ticker.trim().toUpperCase();
		if (!clean || targets.some((t) => t.ticker.toUpperCase() === clean)) {
			setAddOutputPicker(null);
			return;
		}
		const nextTargets = [...targets, { ticker: clean, qty: 1 }];
		setTargets(nextTargets);
		const isBuiltIn = CHAIN_BUNDLE_PRESETS.some((p) => p.name === chainLabel);
		if (isBuiltIn || targets.length === 1) {
			setChainLabel(nextTargets.map((t) => t.ticker).join(" + "));
		}
		setAddOutputPicker(null);
	};

	const handleRemoveOutputTicker = (ticker: string) => {
		if (targets.length <= 1) return;
		const nextTargets = targets.filter((t) => t.ticker !== ticker);
		setTargets(nextTargets);
		setChainLabel(nextTargets.map((t) => t.ticker).join(" + "));
	};

	const handleUpdateOutputQty = (ticker: string, qty: number) => {
		const safeQty = Math.max(0.1, Number(qty) || 1);
		setTargets((prev) =>
			prev.map((t) => (t.ticker === ticker ? { ...t, qty: safeQty } : t)),
		);
	};

	const handleSaveCustomPreset = () => {
		const name = chainLabel.trim() || targets.map((t) => t.ticker).join(" + ");
		if (!name || targets.length === 0) return;
		const existing = customPresets.find(
			(p) => p.name.toLowerCase() === name.toLowerCase(),
		);
		const entry: CustomChainPreset = {
			id: existing?.id || `custom_${Date.now()}`,
			name,
			defaultQty: scaleQty,
			items: targets.map((t) => ({ ...t })),
		};
		const next = existing
			? customPresets.map((p) => (p.id === existing.id ? entry : p))
			: [entry, ...customPresets];
		setCustomPresets(next);
		saveCustomChains(next);
		setChainLabel(name);
		setCopiedMsg(`Saved "${name}"`);
		setTimeout(() => setCopiedMsg(null), 2000);
	};

	const handleDeleteCustomPreset = (id: string) => {
		const next = customPresets.filter((p) => p.id !== id);
		setCustomPresets(next);
		saveCustomChains(next);
	};

	const handleSelectSingleMaterial = (ticker: string | null) => {
		if (!ticker) return;
		const clean = ticker.trim().toUpperCase();
		const saved = loadSavedSetup(clean);
		setChainLabel(clean);
		setTargets([{ ticker: clean, qty: 1 }]);
		setScaleQty(100);
		setBuyCxTickers(saved.buyCxTickers);
		setSelectedRecipeByTicker(saved.selectedRecipeByTicker);
		setSelectedTicker(null);
		setNodeOffsets({});
		resetCamera();
	};

	const copyXit = (
		materials: Record<string, number>,
		suffix: string,
		count: number,
	) => {
		const xit = generateSupplyXit({
			siteName: `${chainLabel} (${scaleQty}/d) ${suffix}`,
			materials,
			exchange: cxCode,
		});
		navigator.clipboard.writeText(xit);
		setCopiedMsg(`Copied ${count} ${suffix.toLowerCase()} materials as XIT`);
		window.setTimeout(() => setCopiedMsg(null), 2600);
	};

	const handleCopyRawXit = () => {
		const materials: Record<string, number> = {};
		for (const r of chain.rawTotals) {
			materials[r.ticker] = Math.ceil(r.qtyPerDay);
		}
		copyXit(materials, "Raw/CX", chain.rawTotals.length);
	};

	const handleCopyMissingXit = () => {
		const materials: Record<string, number> = {};
		for (const r of chain.rawTotals) {
			const node = nodeByTicker.get(r.ticker);
			const deficit = node ? getDeficitQty(node) : r.qtyPerDay;
			if (deficit > 0.05) materials[r.ticker] = Math.ceil(deficit);
		}
		copyXit(materials, "Missing", Object.keys(materials).length);
	};

	const buildGuideSnapshot = (): SectorBuildGuide => {
		const targetSet = new Set(
			targets.map((t) =>
				String(t.ticker || "")
					.trim()
					.toUpperCase(),
			),
		);
		// Include EVERY non-root, non-CX node in the sector guide with its FULL demand (so materials
		// covered elsewhere in the empire, like H, are never silently dropped from the sector Chain Guide!)
		const fullGroups = new Map<
			string,
			{
				building: string;
				expertise: string;
				color: string;
				totalBldgs: number;
				maxDepth: number;
				items: SectorBuildGuide["groups"][number]["items"];
			}
		>();
		for (const n of chain.nodes) {
			if (n.isBundleRoot || n.buyFromCx) continue;
			const bKey = n.buildingTicker || "EXTRACT";
			const g = fullGroups.get(bKey) || {
				building: bKey,
				expertise: n.expertise,
				color: n.color,
				totalBldgs: 0,
				maxDepth: 0,
				items: [],
			};
			g.totalBldgs += n.estBuildings;
			g.maxDepth = Math.max(g.maxDepth, n.depth || 0);
			g.items.push({
				ticker: n.ticker,
				qtyPerDay: n.totalQtyPerDay,
				bldgs: n.estBuildings,
				depth: n.depth,
				inputs: chain.directInputsByTicker[n.ticker] || [],
				isTarget: targetSet.has(n.ticker.toUpperCase()),
				recipeId: n.recipeId || undefined,
			});
			fullGroups.set(bKey, g);
		}
		const isExt = (grp: { building: string; expertise: string }) =>
			grp.expertise.toLowerCase().includes("extract") ||
			["EXT", "RIG", "COL", "EXTRACT"].includes(grp.building.toUpperCase());
		const sortedGroups = Array.from(fullGroups.values()).sort((a, b) => {
			const ae = isExt(a) ? 0 : 1;
			const be = isExt(b) ? 0 : 1;
			if (ae !== be) return ae - be;
			if (b.maxDepth !== a.maxDepth) return b.maxDepth - a.maxDepth;
			return b.totalBldgs - a.totalBldgs;
		});
		return {
			chainLabel,
			scaleQty,
			efficiencyPct: Math.round(efficiencyMultiplier * 1000) / 10,
			expertLevel,
			groups: sortedGroups,
			buyList: actionPlan.buyList.map((n) => ({
				ticker: n.ticker,
				qtyPerDay: n.totalQtyPerDay,
				dailyCost: n.dailyValue,
			})),
			createdAt: new Date().toISOString(),
		};
	};

	const handleCreateSector = () => {
		if (!onCreateSector) return;
		const secName = customSectorName.trim() || `${chainLabel} Chain`;
		onCreateSector(secName, "#38bdf8", buildGuideSnapshot());
		setCustomSectorName("");
		onClose();
	};

	const handleAddToExistingSector = (sectorId: string) => {
		if (!onAddToSector || !sectorId) return;
		onAddToSector(sectorId, buildGuideSnapshot());
		onClose();
	};

	const hoveredNode = useMemo(
		() => (hoveredTicker ? nodeByTicker.get(hoveredTicker) || null : null),
		[hoveredTicker, nodeByTicker],
	);

	const selectedNode = useMemo(
		() => (selectedTicker ? nodeByTicker.get(selectedTicker) || null : null),
		[selectedTicker, nodeByTicker],
	);

	const activeExpertises = useMemo(() => {
		const set = new Set<string>();
		for (const n of chain.sankeyNodes) set.add(n.expertise);
		return Array.from(set).sort();
	}, [chain.sankeyNodes]);

	// Filtered rows for Checklist Table
	const tableRows = useMemo(() => {
		const q = tableSearch.trim().toUpperCase();
		return chain.nodes.filter((n) => {
			if (n.isBundleRoot) return false;
			if (
				q &&
				!n.ticker.includes(q) &&
				!n.buildingTicker.includes(q) &&
				!n.expertise.toUpperCase().includes(q)
			) {
				return false;
			}
			if (tableFilter === "missing" && n.coverageStatus === "covered")
				return false;
			if (tableFilter === "multi" && n.availableRecipeIds.length <= 1)
				return false;
			if (tableFilter === "cx" && !n.buyFromCx) return false;
			if (tableFilter === "custom" && !selectedRecipeByTicker[n.ticker])
				return false;
			return true;
		});
	}, [chain.nodes, tableSearch, tableFilter, selectedRecipeByTicker]);

	// Action Plan grouped by Building / Expertise (sorted bottom-up: Extraction -> deepest intermediates -> final outputs)
	const actionPlan = useMemo(() => {
		const buildGroups = new Map<
			string,
			{
				building: string;
				expertise: string;
				color: string;
				totalBldgs: number;
				maxDepth: number;
				items: ChainNodeSummary[];
			}
		>();
		const covered: ChainNodeSummary[] = [];
		const buyList: ChainNodeSummary[] = [];

		for (const n of chain.nodes) {
			if (n.isBundleRoot) continue;
			if (n.buyFromCx) {
				buyList.push(n);
				continue;
			}
			if (n.coverageStatus === "covered") {
				covered.push(n);
				continue;
			}
			const bKey = n.buildingTicker || "EXTRACT";
			const g = buildGroups.get(bKey) || {
				building: bKey,
				expertise: n.expertise,
				color: n.color,
				totalBldgs: 0,
				maxDepth: 0,
				items: [],
			};
			g.totalBldgs += getDeficitBuildings(n);
			g.maxDepth = Math.max(g.maxDepth, n.depth || 0);
			g.items.push(n);
			buildGroups.set(bKey, g);
		}

		const isExt = (grp: { building: string; expertise: string }) =>
			grp.expertise.toLowerCase().includes("extract") ||
			["EXT", "RIG", "COL", "EXTRACT"].includes(grp.building.toUpperCase());
		const sortedGroups = Array.from(buildGroups.values()).sort((a, b) => {
			const ae = isExt(a) ? 0 : 1;
			const be = isExt(b) ? 0 : 1;
			if (ae !== be) return ae - be;
			if (b.maxDepth !== a.maxDepth) return b.maxDepth - a.maxDepth;
			return b.totalBldgs - a.totalBldgs;
		});
		sortedGroups.forEach((g) =>
			g.items.sort((a, b) => getDeficitBuildings(b) - getDeficitBuildings(a)),
		);
		buyList.sort((a, b) => b.dailyValue - a.dailyValue);
		covered.sort((a, b) => b.dailyValue - a.dailyValue);
		const totalDeficitBldgs = sortedGroups.reduce(
			(s, g) => s + g.totalBldgs,
			0,
		);

		return { groups: sortedGroups, covered, buyList, totalDeficitBldgs };
	}, [chain.nodes]);

	const customRecipeCount = useMemo(
		() =>
			Object.keys(selectedRecipeByTicker).filter((t) => nodeByTicker.has(t))
				.length,
		[selectedRecipeByTicker, nodeByTicker],
	);

	const showInspector = Boolean(selectedNode && !selectedNode.isBundleRoot);

	return (
		<Dialog
			open={open}
			onClose={onClose}
			maxWidth="xl"
			fullWidth
			PaperProps={{
				sx: {
					bgcolor: "#0d1020",
					backgroundImage: "none",
					maxHeight: "94vh",
					height: "90vh",
				},
			}}
		>
			<DialogTitle
				sx={{
					py: 1,
					px: 2,
					display: "flex",
					alignItems: "center",
					justifyContent: "space-between",
					gap: 1,
					bgcolor: "rgba(15,23,42,0.5)",
				}}
			>
				<Box
					sx={{ display: "flex", alignItems: "center", gap: 1, minWidth: 0 }}
				>
					<Box
						sx={{
							display: "flex",
							alignItems: "center",
							justifyContent: "center",
							width: 28,
							height: 28,
							borderRadius: 1,
							bgcolor: "rgba(123,104,238,0.18)",
							border: "1px solid rgba(123,104,238,0.35)",
							flexShrink: 0,
						}}
					>
						<AccountTreeIcon color="primary" sx={{ fontSize: 17 }} />
					</Box>
					<Typography
						variant="subtitle1"
						fontWeight={800}
						sx={{ lineHeight: 1.2 }}
					>
						Assisted Production Chain Builder
					</Typography>
					<Chip
						size="small"
						label={chainLabel}
						color="primary"
						variant="outlined"
						sx={{
							height: 22,
							fontSize: "0.66rem",
							fontWeight: 700,
							flexShrink: 0,
						}}
					/>
				</Box>
				<IconButton size="small" onClick={onClose}>
					<CloseIcon fontSize="small" />
				</IconButton>
			</DialogTitle>

			<Divider />

			<DialogContent
				sx={{
					p: 1.5,
					display: "flex",
					flexDirection: "column",
					gap: 1,
					minHeight: 0,
					flex: 1,
					overflowX: "hidden",
				}}
			>
				{/* Reworked 2-row Top Toolbar Panel */}
				<Paper
					variant="outlined"
					sx={{
						p: 1,
						display: "flex",
						flexDirection: "column",
						gap: 0.9,
						bgcolor: "rgba(15,23,42,0.55)",
						borderColor: "rgba(148,163,184,0.18)",
						borderRadius: 1.5,
					}}
				>
					{/* Row 1: Grouped Target/Preset Selector + Numeric Params + View Switcher */}
					<Box
						sx={{
							display: "flex",
							flexWrap: "wrap",
							alignItems: "center",
							gap: 1,
							width: "100%",
							minWidth: 0,
						}}
					>
						<Autocomplete
							size="small"
							disableClearable
							options={selectorOptions}
							groupBy={(o) => o.group}
							getOptionLabel={(o) => o.label}
							isOptionEqualToValue={(a, b) =>
								a.kind === b.kind && a.id === b.id
							}
							value={activeSelectorOption || selectorOptions[0]}
							onChange={(_, opt) => {
								if (!opt) return;
								if (opt.kind === "preset") applyPreset(opt.id);
								else handleSelectSingleMaterial(opt.label);
							}}
							renderOption={(props, opt) => {
								const { key, ...rest } =
									props as React.HTMLAttributes<HTMLLIElement> & {
										key: string;
									};
								return (
									<li
										key={key}
										{...rest}
										style={{
											display: "flex",
											alignItems: "center",
											justifyContent: "space-between",
											gap: 8,
											padding: "5px 10px",
										}}
									>
										<span
											style={{
												display: "flex",
												alignItems: "center",
												gap: 8,
												fontWeight: opt.kind === "preset" ? 700 : 600,
												fontSize: "0.8rem",
											}}
										>
											{opt.label}
										</span>
										{opt.kind === "preset" ? (
											<Chip
												size="small"
												label={opt.meta || "PRESET"}
												color="primary"
												variant="outlined"
												sx={{
													height: 18,
													fontSize: "0.58rem",
													fontWeight: 700,
												}}
											/>
										) : null}
									</li>
								);
							}}
							renderInput={(params) => (
								<TextField
									{...params}
									label="Target / Preset"
									placeholder="Search preset or material…"
									InputLabelProps={{ shrink: true }}
								/>
							)}
							sx={{ width: { xs: "100%", sm: 245 }, flexShrink: 0 }}
						/>

						<TextField
							size="small"
							type="number"
							label="Units / Day"
							value={scaleQty}
							onChange={(e) =>
								setScaleQty(Math.max(0.1, Number(e.target.value) || 1))
							}
							inputProps={{ min: 0.1, step: 1 }}
							InputLabelProps={{ shrink: true }}
							sx={{ width: 92, flexShrink: 0 }}
						/>

						<Box
							sx={{
								display: "flex",
								alignItems: "center",
								gap: 1,
								minWidth: 168,
								px: 1,
								py: 0.35,
								borderRadius: 1,
								border: "1px solid rgba(148,163,184,0.22)",
								bgcolor: "rgba(9,11,20,0.4)",
								flexShrink: 0,
							}}
						>
							<Typography
								variant="caption"
								color="text.secondary"
								sx={{ fontWeight: 700, fontSize: "0.66rem", flexShrink: 0 }}
							>
								Depth
							</Typography>
							<Slider
								size="small"
								min={1}
								max={14}
								value={maxDepth}
								onChange={(_, v) => setMaxDepth(Number(v))}
								sx={{ py: 0.5 }}
							/>
							<Chip
								size="small"
								label={maxDepth}
								sx={{
									height: 18,
									minWidth: 26,
									fontSize: "0.64rem",
									fontWeight: 800,
									flexShrink: 0,
								}}
							/>
						</Box>

						<TextField
							size="small"
							type="number"
							label="Min %"
							value={thresholdPct}
							onChange={(e) =>
								setThresholdPct(
									Math.max(0, Math.min(25, Number(e.target.value) || 0)),
								)
							}
							inputProps={{ min: 0, max: 25, step: 0.5 }}
							InputLabelProps={{ shrink: true }}
							sx={{ width: 74, flexShrink: 0 }}
						/>

						<ToggleButtonGroup
							size="small"
							exclusive
							value={viewMode}
							onChange={(_, v) => {
								if (v) setViewMode(v);
							}}
							sx={{ ml: { lg: "auto" }, flexShrink: 0 }}
						>
							<ToggleButton
								value="sankey"
								sx={{
									px: 1.15,
									py: 0.45,
									fontSize: "0.69rem",
									fontWeight: 700,
								}}
							>
								Sankey Flow
							</ToggleButton>
							<ToggleButton
								value="table"
								sx={{
									px: 1.15,
									py: 0.45,
									fontSize: "0.69rem",
									fontWeight: 700,
								}}
							>
								Checklist Table
							</ToggleButton>
							<ToggleButton
								value="action"
								sx={{
									px: 1.15,
									py: 0.45,
									fontSize: "0.69rem",
									fontWeight: 700,
								}}
							>
								Action Plan
							</ToggleButton>
						</ToggleButtonGroup>
					</Box>

					{/* Row 1b: Custom Multi-Output Chain Builder (e.g. FF + SF together in 1 base) */}
					<Box
						sx={{
							display: "flex",
							flexWrap: "wrap",
							alignItems: "center",
							gap: 0.6,
							pt: 0.45,
							borderTop: "1px dashed rgba(148,163,184,0.16)",
						}}
					>
						<Typography
							variant="caption"
							fontWeight={800}
							color="text.secondary"
							sx={{ fontSize: "0.62rem", letterSpacing: 0.4, mr: 0.25 }}
						>
							CHAIN OUTPUTS:
						</Typography>
						{targets.map((t) => (
							<Box
								key={t.ticker}
								sx={{
									display: "inline-flex",
									alignItems: "center",
									gap: 0.35,
									px: 0.55,
									py: 0.15,
									borderRadius: 1,
									border: "1px solid rgba(56,189,248,0.32)",
									bgcolor: "rgba(15,23,42,0.7)",
								}}
							>
								<MaterialBadge ticker={t.ticker} />
								<Typography
									variant="caption"
									color="text.disabled"
									sx={{ fontSize: "0.62rem" }}
								>
									×
								</Typography>
								<input
									type="number"
									min={0.1}
									step={0.5}
									value={t.qty}
									onChange={(e) =>
										handleUpdateOutputQty(t.ticker, Number(e.target.value))
									}
									style={{
										width: 40,
										background: "transparent",
										color: "#f8fafc",
										border: "1px solid rgba(148,163,184,0.25)",
										borderRadius: 4,
										fontSize: "0.66rem",
										fontWeight: 700,
										padding: "1px 3px",
										textAlign: "right",
									}}
								/>
								{targets.length > 1 && (
									<IconButton
										size="small"
										onClick={() => handleRemoveOutputTicker(t.ticker)}
										sx={{
											p: 0.1,
											color: "text.disabled",
											"&:hover": { color: "error.main" },
										}}
									>
										<CloseIcon sx={{ fontSize: 12 }} />
									</IconButton>
								)}
							</Box>
						))}
						<Autocomplete
							size="small"
							options={allOutputTickers.filter(
								(t) => !targets.some((x) => x.ticker === t),
							)}
							value={addOutputPicker}
							onChange={(_, val) => handleAddOutputTicker(val)}
							renderInput={(params) => (
								<TextField
									{...params}
									placeholder="+ Add output…"
									sx={{
										"& .MuiInputBase-input": { py: 0.25, fontSize: "0.66rem" },
									}}
								/>
							)}
							sx={{ width: 122 }}
						/>
						<TextField
							size="small"
							placeholder="Chain name"
							value={chainLabel}
							onChange={(e) => setChainLabel(e.target.value)}
							sx={{
								width: 130,
								"& .MuiInputBase-input": {
									py: 0.28,
									px: 0.65,
									fontSize: "0.66rem",
									fontWeight: 700,
								},
							}}
						/>
						<Button
							size="small"
							variant="outlined"
							color="info"
							startIcon={<AddCircleOutlineIcon sx={{ fontSize: 13 }} />}
							onClick={handleSaveCustomPreset}
							sx={{
								py: 0.15,
								px: 0.8,
								fontSize: "0.64rem",
								fontWeight: 700,
								textTransform: "none",
							}}
						>
							Save Chain
						</Button>
						{(() => {
							const activeSaved = customPresets.find(
								(p) => p.name === chainLabel,
							);
							if (!activeSaved) return null;
							return (
								<Button
									size="small"
									variant="outlined"
									color="error"
									onClick={() => handleDeleteCustomPreset(activeSaved.id)}
									sx={{
										py: 0.15,
										px: 0.65,
										minWidth: 0,
										fontSize: "0.62rem",
										fontWeight: 700,
										textTransform: "none",
									}}
								>
									Delete
								</Button>
							);
						})()}
					</Box>

					<Divider sx={{ borderColor: "rgba(148,163,184,0.12)" }} />

					{/* Row 2: Uniform KPI Badges (left) + Display Filters & Zoom (right) */}
					<Box
						sx={{
							display: "flex",
							flexWrap: "wrap",
							alignItems: "center",
							justifyContent: "space-between",
							gap: 0.9,
							width: "100%",
							minWidth: 0,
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
							<Chip
								size="small"
								label={`${chain.totals.uniqueMaterials} Materials`}
								sx={{
									height: 22,
									flexShrink: 0,
									fontWeight: 700,
									fontSize: "0.66rem",
								}}
							/>
							<Chip
								size="small"
								label={`${chain.totals.rawMaterialCount} Leaf / CX`}
								sx={{
									height: 22,
									flexShrink: 0,
									fontWeight: 700,
									fontSize: "0.66rem",
									bgcolor: "rgba(180,83,9,0.22)",
									color: "#fdba74",
								}}
							/>
							<Tooltip
								title={`PrUn efficiency: ${effPctLabel} (WF ${wfFull ? "100%" : "70%"} × CoGC ${cogcBonusOn ? "+25%" : "0%"} × ${expertLevel} Experts +${((EXPERT_BONUS[expertLevel] || 0) * 100).toFixed(1)}%)`}
							>
								<Chip
									size="small"
									label={`~${actionPlan.totalDeficitBldgs.toFixed(1)} To Build / ${chain.totals.totalEstBuildings.toFixed(1)} Total`}
									sx={{
										height: 22,
										flexShrink: 0,
										fontWeight: 700,
										fontSize: "0.66rem",
										bgcolor: "rgba(56,189,248,0.16)",
										color: "#7dd3fc",
									}}
								/>
							</Tooltip>
							<Chip
								size="small"
								label={`Leaf Cost: $${formatCompactCurrency(chain.totals.totalCxBuyCostPerDay)}/d`}
								sx={{
									height: 22,
									flexShrink: 0,
									fontWeight: 700,
									fontSize: "0.66rem",
									bgcolor: "rgba(245,158,11,0.18)",
									color: "#fcd34d",
								}}
							/>
							{chain.totals.missingMaterialCount > 0 && (
								<Chip
									size="small"
									label={`${chain.totals.missingMaterialCount} Missing`}
									sx={{
										height: 22,
										flexShrink: 0,
										fontWeight: 700,
										fontSize: "0.66rem",
										bgcolor: "rgba(239,68,68,0.2)",
										color: "#fca5a5",
									}}
								/>
							)}
							{buyCxTickers.length > 0 && (
								<Chip
									size="small"
									label={`Clear ${buyCxTickers.length} Buy-CX`}
									onDelete={() => setBuyCxTickers([])}
									sx={{
										height: 22,
										flexShrink: 0,
										fontWeight: 700,
										fontSize: "0.66rem",
									}}
								/>
							)}
							{customRecipeCount > 0 && (
								<Chip
									size="small"
									color="secondary"
									variant="outlined"
									label={`Clear ${customRecipeCount} recipe override${customRecipeCount > 1 ? "s" : ""}`}
									onDelete={() => setSelectedRecipeByTicker({})}
									sx={{
										height: 22,
										flexShrink: 0,
										fontWeight: 700,
										fontSize: "0.66rem",
									}}
								/>
							)}
							{copiedMsg && (
								<Typography
									variant="caption"
									color="success.main"
									fontWeight={700}
								>
									{copiedMsg}
								</Typography>
							)}
						</Box>

						<Box
							sx={{
								display: "flex",
								flexWrap: "wrap",
								alignItems: "center",
								gap: 1,
								flexShrink: 0,
							}}
						>
							<Tooltip title="100% Workforce satisfaction (all essentials & luxuries supplied)">
								<Chip
									size="small"
									label="WF 100%"
									color={wfFull ? "success" : "default"}
									variant={wfFull ? "filled" : "outlined"}
									onClick={() => setWfFull((v) => !v)}
									sx={{
										height: 22,
										fontSize: "0.64rem",
										fontWeight: 700,
										cursor: "pointer",
									}}
								/>
							</Tooltip>
							<Tooltip title="Matching CoGC program (+25% bonus on dedicated base; skipped on mixed-category buildings)">
								<Chip
									size="small"
									label="CoGC +25%"
									color={cogcBonusOn ? "primary" : "default"}
									variant={cogcBonusOn ? "filled" : "outlined"}
									onClick={() => setCogcBonusOn((v) => !v)}
									sx={{
										height: 22,
										fontSize: "0.64rem",
										fontWeight: 700,
										cursor: "pointer",
									}}
								/>
							</Tooltip>
							<Tooltip title="Experts level per category (0–5)">
								<Select
									size="small"
									value={expertLevel}
									onChange={(e) => setExpertLevel(Number(e.target.value))}
									sx={{
										height: 22,
										fontSize: "0.64rem",
										fontWeight: 700,
										"& .MuiSelect-select": { py: 0, px: 0.75 },
									}}
								>
									{[0, 1, 2, 3, 4, 5].map((lvl) => (
										<MenuItem key={lvl} value={lvl} sx={{ fontSize: "0.7rem" }}>
											{lvl} Exp (+{((EXPERT_BONUS[lvl] || 0) * 100).toFixed(1)}
											%)
										</MenuItem>
									))}
								</Select>
							</Tooltip>
							<Chip
								size="small"
								variant="outlined"
								label={effPctLabel}
								sx={{
									height: 22,
									fontSize: "0.64rem",
									fontWeight: 800,
									color: "#a5b4fc",
									borderColor: "rgba(165,180,252,0.4)",
								}}
							/>
							<FormControlLabel
								control={
									<Switch
										size="small"
										checked={hideRaw}
										onChange={(e) => setHideRaw(e.target.checked)}
									/>
								}
								label={
									<Typography variant="caption" fontWeight={600}>
										Hide Raw
									</Typography>
								}
								sx={{ m: 0 }}
							/>
							<FormControlLabel
								control={
									<Switch
										size="small"
										checked={hideCovered}
										onChange={(e) => setHideCovered(e.target.checked)}
									/>
								}
								label={
									<Typography variant="caption" fontWeight={600}>
										Hide Covered
									</Typography>
								}
								sx={{ m: 0 }}
							/>
							{viewMode === "sankey" && (
								<Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
									{Object.keys(nodeOffsets).length > 0 && (
										<Chip
											size="small"
											variant="outlined"
											label="Reset Layout"
											onClick={() => setNodeOffsets({})}
											sx={{
												height: 22,
												fontSize: "0.64rem",
												fontWeight: 700,
												cursor: "pointer",
											}}
										/>
									)}
									<Button
										size="small"
										variant="outlined"
										onClick={() => zoomByFactor(1 / 1.2)}
										sx={{
											minWidth: 26,
											height: 22,
											p: 0,
											fontSize: "0.75rem",
											fontWeight: 800,
										}}
									>
										−
									</Button>
									<Typography
										variant="caption"
										sx={{
											minWidth: 38,
											textAlign: "center",
											fontWeight: 700,
											fontSize: "0.66rem",
											fontVariantNumeric: "tabular-nums",
										}}
									>
										{Math.round(camera.zoom * 100)}%
									</Typography>
									<Button
										size="small"
										variant="outlined"
										onClick={() => zoomByFactor(1.2)}
										sx={{
											minWidth: 26,
											height: 22,
											p: 0,
											fontSize: "0.75rem",
											fontWeight: 800,
										}}
									>
										+
									</Button>
									<Button
										size="small"
										variant="outlined"
										onClick={resetCamera}
										sx={{
											minWidth: 36,
											height: 22,
											px: 0.75,
											py: 0,
											fontSize: "0.64rem",
											fontWeight: 700,
										}}
									>
										Fit
									</Button>
								</Box>
							)}
						</Box>
					</Box>
				</Paper>

				{/* Main Workspace: Active View + Fixed-width Right Inspector Panel (wraps vertically on narrow screens) */}
				<Box
					sx={{
						flex: 1,
						minHeight: 0,
						minWidth: 0,
						display: "flex",
						flexDirection: { xs: "column", md: "row" },
						gap: 1.25,
						overflowX: "hidden",
					}}
				>
					{/* Left Main Area */}
					<Box
						sx={{
							flex: 1,
							minWidth: 0,
							minHeight: 0,
							display: "flex",
							flexDirection: "column",
							gap: 0.75,
						}}
					>
						{viewMode === "sankey" && (
							<>
								<Box
									ref={setCanvasEl}
									sx={{
										position: "relative",
										flex: 1,
										border: "1px solid rgba(123,104,238,0.24)",
										borderRadius: 1.5,
										bgcolor: "#090b14",
										overflow: "hidden",
										minHeight: 340,
									}}
								>
									<svg
										ref={svgRef}
										width="100%"
										height="100%"
										viewBox={`0 0 ${chain.bounds.width} ${chain.bounds.height}`}
										preserveAspectRatio="xMidYMid meet"
										style={{
											display: "block",
											userSelect: "none",
											touchAction: "none",
											cursor: draggingNodeId || isPanning ? "grabbing" : "grab",
										}}
										onPointerDown={handleCanvasPointerDown}
										onPointerMove={handleSvgPointerMove}
										onPointerUp={handleSvgPointerUp}
										onPointerCancel={handleSvgPointerUp}
										onMouseLeave={() => {
											if (!dragRef.current) setHoveredTicker(null);
										}}
									>
										<g
											transform={`translate(${camera.x}, ${camera.y}) scale(${camera.zoom})`}
										>
											{/* Filled tapered Sankey Ribbons (follow dragged nodes in real time!) */}
											{chain.sankeyLinks.map((lnk) => {
												const src = sankeyNodeById.get(lnk.sourceId);
												const dst = sankeyNodeById.get(lnk.targetId);
												if (!src || !dst) return null;
												const srcOff = nodeOffsets[lnk.sourceId] || {
													dx: 0,
													dy: 0,
												};
												const dstOff = nodeOffsets[lnk.targetId] || {
													dx: 0,
													dy: 0,
												};
												const x0 = src.x + src.width + srcOff.dx;
												const x1 = dst.x + dstOff.dx;
												const cx = (x0 + x1) / 2;
												const y0Top = lnk.y0Top + srcOff.dy;
												const y0Bot = lnk.y0Bot + srcOff.dy;
												const y1Top = lnk.y1Top + dstOff.dy;
												const y1Bot = lnk.y1Bot + dstOff.dy;
												const inTrace = tracedChain
													? tracedChain.links.has(lnk.id)
													: true;
												const isHighlighted = Boolean(tracedChain && inTrace);
												const d = `M ${x0} ${y0Top} C ${cx} ${y0Top}, ${cx} ${y1Top}, ${x1} ${y1Top} L ${x1} ${y1Bot} C ${cx} ${y1Bot}, ${cx} ${y0Bot}, ${x0} ${y0Bot} Z`;
												return (
													<path
														key={lnk.id}
														d={d}
														fill={isHighlighted ? lnk.color : "#94a3b8"}
														fillOpacity={
															isHighlighted ? 0.52 : tracedChain ? 0.035 : 0.2
														}
														style={{ pointerEvents: "none" }}
													/>
												);
											})}

											{/* Sankey Nodes (grabbable & movable; short click inspects) */}
											{chain.sankeyNodes.map((n) => {
												const off = nodeOffsets[n.id] || { dx: 0, dy: 0 };
												const inTrace = tracedChain
													? tracedChain.nodes.has(n.id)
													: true;
												const isSelected = selectedTicker === n.id;
												const isDragging = draggingNodeId === n.id;
												const isFocused =
													hoveredTicker === n.id || isSelected || isDragging;
												const hasCustomRecipe = Boolean(
													selectedRecipeByTicker[n.id],
												);
												const showDetail =
													isFocused || (n.height >= 12 && inTrace);
												return (
													<g
														key={n.id}
														transform={`translate(${n.x + off.dx}, ${n.y + off.dy})`}
														opacity={inTrace ? 1 : 0.16}
														style={{ cursor: isDragging ? "grabbing" : "grab" }}
														onMouseEnter={() => {
															if (!dragRef.current) setHoveredTicker(n.id);
														}}
														onPointerDown={(e) =>
															handleNodePointerDown(e, n.id)
														}
													>
														<rect
															width={n.width}
															height={n.height}
															rx={1.5}
															fill={n.color}
															stroke={
																isSelected
																	? "#ffffff"
																	: isFocused
																		? "#e2e8f0"
																		: n.buyFromCx
																			? "#38bdf8"
																			: hasCustomRecipe
																				? "#c084fc"
																				: n.coverageStatus === "covered"
																					? "#10b981"
																					: "#0b0d17"
															}
															strokeWidth={
																isSelected
																	? 2.2
																	: isFocused ||
																		  n.buyFromCx ||
																		  hasCustomRecipe ||
																		  n.coverageStatus === "covered"
																		? 1.5
																		: 0.6
															}
														/>
														<text
															x={n.width + 5}
															y={n.height / 2 + 3.2}
															fill="#f8fafc"
															fontSize={n.height >= 10 ? "9.5" : "8"}
															fontWeight="700"
															style={{
																paintOrder: "stroke",
																stroke: "#090b14",
																strokeWidth: 3,
																strokeLinejoin: "round",
																pointerEvents: "none",
															}}
														>
															{n.label}
															{n.buyFromCx ? (
																<tspan fill="#38bdf8" fontWeight="700">
																	{" "}
																	(CX)
																</tspan>
															) : showDetail && n.estBuildings >= 0.05 ? (
																<tspan
																	fill="#cbd5e1"
																	fontWeight="500"
																>{` ${n.estBuildings.toFixed(1)}×${n.buildingTicker}`}</tspan>
															) : null}
															{hasCustomRecipe ? (
																<tspan fill="#c084fc"> ★</tspan>
															) : null}
														</text>
													</g>
												);
											})}
										</g>
									</svg>
								</Box>

								{/* Fixed-height Hover Bar OUTSIDE scroll box — wraps cleanly with ZERO layout jump! */}
								<Box
									sx={{
										minHeight: 42,
										display: "flex",
										alignItems: "center",
										flexWrap: "wrap",
										columnGap: 1.2,
										rowGap: 0.25,
										px: 1.25,
										py: 0.5,
										borderRadius: 1,
										bgcolor: "rgba(15,23,42,0.75)",
										border: "1px solid rgba(148,163,184,0.22)",
										overflowX: "hidden",
									}}
								>
									{hoveredNode && !hoveredNode.isBundleRoot ? (
										<>
											<MaterialBadge ticker={hoveredNode.ticker} />
											<Typography variant="caption" fontWeight={700}>
												Need {formatCompactQty(hoveredNode.totalQtyPerDay)}/d ·
												${formatCompactCurrency(hoveredNode.dailyValue)}/d
											</Typography>
											<Typography variant="caption" color="text.secondary">
												{hoveredNode.expertise}
												{hoveredNode.buildingTicker
													? ` · ~${getDeficitBuildings(hoveredNode).toFixed(1)} to build (${hoveredNode.estBuildings.toFixed(1)} total × ${hoveredNode.buildingTicker})`
													: ""}
											</Typography>
											<Typography
												variant="caption"
												color="info.light"
												fontWeight={700}
												sx={{ ml: "auto" }}
											>
												Click to inspect & choose recipe
											</Typography>
										</>
									) : (
										<Typography variant="caption" color="text.secondary">
											Hover to trace full chain ·{" "}
											<strong>Click any node</strong> to inspect, pick its
											recipe, or toggle <strong>Make ↔ Buy CX</strong>.
										</Typography>
									)}
								</Box>

								{/* Expertise Legend */}
								<Box
									sx={{
										display: "flex",
										flexWrap: "wrap",
										alignItems: "center",
										columnGap: 1.2,
										rowGap: 0.4,
										width: "100%",
										minWidth: 0,
									}}
								>
									{activeExpertises.map((exp) => (
										<Stack
											key={exp}
											direction="row"
											spacing={0.5}
											alignItems="center"
										>
											<Box
												sx={{
													width: 9,
													height: 9,
													borderRadius: "2px",
													bgcolor: EXPERTISE_COLORS[exp] || "#64748b",
												}}
											/>
											<Typography
												variant="caption"
												color="text.secondary"
												sx={{ fontSize: "0.68rem" }}
											>
												{exp}
											</Typography>
										</Stack>
									))}
									<Typography
										variant="caption"
										sx={{ fontSize: "0.66rem", color: "#c084fc", ml: "auto" }}
									>
										★ = Custom recipe
									</Typography>
								</Box>
							</>
						)}

						{viewMode === "table" && (
							<>
								<Box
									sx={{
										display: "flex",
										flexWrap: "wrap",
										alignItems: "center",
										gap: 0.75,
										width: "100%",
										minWidth: 0,
									}}
								>
									<TextField
										size="small"
										placeholder="Filter ticker, building, expertise…"
										value={tableSearch}
										onChange={(e) => setTableSearch(e.target.value)}
										sx={{ width: 230 }}
									/>
									{(
										[
											["all", "All"],
											["missing", "Missing Only"],
											["multi", "Multi-Recipe"],
											["cx", "Buy CX"],
											["custom", `Custom (${customRecipeCount})`],
										] as Array<[TableFilter, string]>
									).map(([val, lbl]) => (
										<Chip
											key={val}
											size="small"
											label={lbl}
											color={tableFilter === val ? "primary" : "default"}
											variant={tableFilter === val ? "filled" : "outlined"}
											onClick={() => setTableFilter(val)}
											sx={{
												fontWeight: 700,
												fontSize: "0.66rem",
												cursor: "pointer",
											}}
										/>
									))}
								</Box>
								<TableContainer
									sx={{
										flex: 1,
										minHeight: 0,
										overflowX: "hidden",
										overflowY: "auto",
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
													sx={{ fontWeight: 800, width: 46, px: 0.75 }}
												>
													Tier
												</TableCell>
												<TableCell
													sx={{ fontWeight: 800, width: 72, px: 0.75 }}
												>
													Mat
												</TableCell>
												<TableCell sx={{ fontWeight: 800, px: 0.75 }}>
													Recipe Used
												</TableCell>
												<TableCell
													align="right"
													sx={{ fontWeight: 800, width: 68, px: 0.75 }}
												>
													Need/d
												</TableCell>
												<TableCell
													align="right"
													sx={{ fontWeight: 800, width: 74, px: 0.75 }}
												>
													Empire
												</TableCell>
												<TableCell
													align="right"
													sx={{ fontWeight: 800, width: 82, px: 0.75 }}
												>
													To Build
												</TableCell>
												<TableCell
													align="right"
													sx={{ fontWeight: 800, width: 70, px: 0.75 }}
												>
													Val/d
												</TableCell>
												<TableCell
													align="center"
													sx={{ fontWeight: 800, width: 74, px: 0.5 }}
												>
													Source
												</TableCell>
											</TableRow>
										</TableHead>
										<TableBody>
											{tableRows.map((n) => {
												const activeRecipe = n.recipeId
													? recipeById.get(n.recipeId)
													: null;
												const deficitB = getDeficitBuildings(n);
												return (
													<TableRow
														key={n.ticker}
														hover
														selected={selectedTicker === n.ticker}
														onClick={() => setSelectedTicker(n.ticker)}
														sx={{ cursor: "pointer" }}
													>
														<TableCell
															sx={{
																fontSize: "0.7rem",
																fontWeight: 700,
																px: 0.75,
															}}
														>
															D{n.depth}
														</TableCell>
														<TableCell sx={{ px: 0.75 }}>
															<MaterialBadge ticker={n.ticker} />
														</TableCell>
														<TableCell
															onClick={(e) => e.stopPropagation()}
															sx={{
																px: 0.75,
																overflowWrap: "anywhere",
																wordBreak: "break-word",
															}}
														>
															{n.availableRecipeIds.length > 1 &&
															!n.buyFromCx ? (
																<Select
																	size="small"
																	fullWidth
																	value={n.recipeId || ""}
																	onChange={(e) =>
																		handleSelectRecipe(
																			n.ticker,
																			String(e.target.value),
																		)
																	}
																	sx={{
																		fontSize: "0.68rem",
																		color: selectedRecipeByTicker[n.ticker]
																			? "#d8b4fe"
																			: undefined,
																		"& .MuiSelect-select": {
																			whiteSpace: "normal",
																			wordBreak: "break-word",
																			py: 0.4,
																			lineHeight: 1.25,
																		},
																	}}
																>
																	{n.availableRecipeIds.map((rid) => {
																		const r = recipeById.get(rid);
																		if (!r) return null;
																		return (
																			<MenuItem
																				key={rid}
																				value={rid}
																				sx={{
																					fontSize: "0.7rem",
																					whiteSpace: "normal",
																					maxWidth: 420,
																				}}
																			>
																				{getRecipeBldg(r)}:{" "}
																				{formatRecipeFormula(r)}
																			</MenuItem>
																		);
																	})}
																</Select>
															) : (
																<Typography
																	variant="caption"
																	color="text.secondary"
																	sx={{
																		display: "block",
																		fontSize: "0.68rem",
																		whiteSpace: "normal",
																		wordBreak: "break-word",
																		lineHeight: 1.25,
																	}}
																>
																	{n.buyFromCx
																		? "Purchased from CX"
																		: activeRecipe
																			? `${getRecipeBldg(activeRecipe)}: ${formatRecipeFormula(activeRecipe)}`
																			: "Raw / Leaf"}
																</Typography>
															)}
														</TableCell>
														<TableCell
															align="right"
															sx={{
																fontVariantNumeric: "tabular-nums",
																fontWeight: 700,
																fontSize: "0.71rem",
																px: 0.75,
																overflowWrap: "anywhere",
															}}
														>
															{formatCompactQty(n.totalQtyPerDay)}
														</TableCell>
														<TableCell
															align="right"
															sx={{
																fontVariantNumeric: "tabular-nums",
																fontSize: "0.71rem",
																px: 0.75,
																overflowWrap: "anywhere",
																color:
																	n.coverageStatus === "covered"
																		? "success.main"
																		: n.coverageStatus === "partial"
																			? "warning.main"
																			: "error.main",
															}}
														>
															{n.empireNetPerDay >= 0 ? "+" : ""}
															{formatCompactQty(n.empireNetPerDay)}
														</TableCell>
														<TableCell
															align="right"
															sx={{
																fontVariantNumeric: "tabular-nums",
																fontSize: "0.7rem",
																px: 0.75,
																wordBreak: "break-word",
																fontWeight: deficitB > 0 ? 700 : 400,
															}}
														>
															{n.buildingTicker && !n.buyFromCx
																? deficitB > 0.04
																	? `${deficitB.toFixed(1)}× ${n.buildingTicker}`
																	: "0 (ok)"
																: "—"}
														</TableCell>
														<TableCell
															align="right"
															sx={{
																fontVariantNumeric: "tabular-nums",
																fontSize: "0.71rem",
																px: 0.75,
																overflowWrap: "anywhere",
															}}
														>
															${formatCompactCurrency(n.dailyValue)}
														</TableCell>
														<TableCell
															align="center"
															onClick={(e) => e.stopPropagation()}
															sx={{ px: 0.5 }}
														>
															<Chip
																size="small"
																label={
																	n.buyFromCx
																		? "BUY CX"
																		: n.isRaw
																			? "RAW"
																			: "MAKE"
																}
																color={
																	n.buyFromCx
																		? "info"
																		: n.isRaw
																			? "warning"
																			: "success"
																}
																variant={n.buyFromCx ? "filled" : "outlined"}
																onClick={() => toggleBuyCx(n.ticker)}
																sx={{
																	height: 20,
																	fontSize: "0.61rem",
																	fontWeight: 800,
																	cursor: "pointer",
																}}
															/>
														</TableCell>
													</TableRow>
												);
											})}
										</TableBody>
									</Table>
								</TableContainer>
							</>
						)}

						{viewMode === "action" && (
							<Box
								sx={{
									flex: 1,
									minHeight: 0,
									overflowX: "hidden",
									overflowY: "auto",
									display: "flex",
									flexDirection: "column",
									gap: 1.25,
									pr: 0.5,
								}}
							>
								{/* 1. What Needs Building (grouped by building) */}
								<Paper
									variant="outlined"
									sx={{
										p: 1.25,
										bgcolor: "rgba(15,23,42,0.45)",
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
											mb: 1,
										}}
									>
										<Typography variant="subtitle2" fontWeight={800}>
											1. Needs Building ({actionPlan.groups.length} building
											types · ~{actionPlan.totalDeficitBldgs.toFixed(1)} bldgs @{" "}
											{effPctLabel})
										</Typography>
										<Typography variant="caption" color="text.secondary">
											Groups ≤ 3 bldgs can often be mixed into an existing base
											to save permits
										</Typography>
									</Box>
									{actionPlan.groups.length === 0 ? (
										<Typography
											variant="caption"
											color="success.main"
											fontWeight={700}
										>
											Everything is either covered by your empire or set to Buy
											CX!
										</Typography>
									) : (
										<Stack spacing={0.85}>
											{actionPlan.groups.map((g) => (
												<Box
													key={g.building}
													sx={{
														p: 0.85,
														borderRadius: 1,
														borderLeft: `3px solid ${g.color}`,
														bgcolor: "rgba(9,11,20,0.6)",
													}}
												>
													<Stack
														direction="row"
														alignItems="center"
														spacing={1}
														sx={{ mb: 0.5 }}
													>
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
															{g.expertise} · ~{Math.ceil(g.totalBldgs)} bldgs (
															{g.totalBldgs.toFixed(1)} exact)
														</Typography>
														{g.totalBldgs <= 3 && (
															<Tooltip title="Small footprint — consider mixing into an existing base (saves a 500-area permit; keeps WF 100% + experts, skips CoGC +25%)">
																<Chip
																	size="small"
																	variant="outlined"
																	label="Mixable"
																	color="warning"
																	sx={{
																		height: 17,
																		fontSize: "0.56rem",
																		fontWeight: 800,
																	}}
																/>
															</Tooltip>
														)}
													</Stack>
													<Box
														sx={{
															display: "flex",
															flexWrap: "wrap",
															gap: 0.6,
															width: "100%",
															minWidth: 0,
														}}
													>
														{g.items.map((n) => (
															<Chip
																key={n.ticker}
																size="small"
																onClick={() => setSelectedTicker(n.ticker)}
																label={`${n.ticker} · ${getDeficitBuildings(n).toFixed(1)}× (${formatCompactQty(getDeficitQty(n))}/d short)`}
																color={
																	selectedTicker === n.ticker
																		? "primary"
																		: "default"
																}
																variant={
																	selectedRecipeByTicker[n.ticker]
																		? "filled"
																		: "outlined"
																}
																sx={{
																	height: 24,
																	flexShrink: 0,
																	"& .MuiChip-label": { whiteSpace: "nowrap" },
																	fontSize: "0.66rem",
																	fontWeight: 700,
																	cursor: "pointer",
																	borderColor: selectedRecipeByTicker[n.ticker]
																		? "#c084fc"
																		: undefined,
																}}
															/>
														))}
													</Box>
												</Box>
											))}
										</Stack>
									)}
								</Paper>

								{/* 2. Marked Buy from CX */}
								<Paper
									variant="outlined"
									sx={{
										p: 1.25,
										bgcolor: "rgba(15,23,42,0.45)",
										borderColor: "rgba(56,189,248,0.28)",
									}}
								>
									<Box
										sx={{
											display: "flex",
											flexWrap: "wrap",
											alignItems: "center",
											justifyContent: "space-between",
											gap: 0.5,
											mb: 0.75,
										}}
									>
										<Typography
											variant="subtitle2"
											fontWeight={800}
											color="info.light"
										>
											2. Buy from CX ({actionPlan.buyList.length})
										</Typography>
										<Button
											size="small"
											variant="outlined"
											startIcon={<ContentCopyIcon fontSize="small" />}
											onClick={handleCopyMissingXit}
										>
											Copy Missing XIT
										</Button>
									</Box>
									{actionPlan.buyList.length === 0 ? (
										<Typography variant="caption" color="text.secondary">
											No materials marked Buy CX yet — click any node and pick
											&quot;Buy from CX&quot; to outsource it.
										</Typography>
									) : (
										<Box
											sx={{
												display: "flex",
												flexWrap: "wrap",
												gap: 0.6,
												width: "100%",
												minWidth: 0,
											}}
										>
											{actionPlan.buyList.map((n) => (
												<Chip
													key={n.ticker}
													size="small"
													color="info"
													variant="outlined"
													label={`${n.ticker} · ${formatCompactQty(n.totalQtyPerDay)}/d ($${formatCompactCurrency(n.dailyValue)}/d)`}
													onClick={() => setSelectedTicker(n.ticker)}
													onDelete={() => setNodeBuyCx(n.ticker, false)}
													sx={{
														height: 24,
														flexShrink: 0,
														"& .MuiChip-label": { whiteSpace: "nowrap" },
														fontSize: "0.66rem",
														fontWeight: 700,
													}}
												/>
											))}
										</Box>
									)}
								</Paper>

								{/* 3. Already Covered */}
								<Paper
									variant="outlined"
									sx={{
										p: 1.25,
										bgcolor: "rgba(15,23,42,0.35)",
										borderColor: "rgba(16,185,129,0.28)",
									}}
								>
									<Box
										sx={{
											display: "flex",
											flexWrap: "wrap",
											alignItems: "center",
											justifyContent: "space-between",
											gap: 0.5,
										}}
									>
										<Typography
											variant="subtitle2"
											fontWeight={800}
											color="success.main"
										>
											3. Already Covered by Empire ({actionPlan.covered.length})
										</Typography>
										{actionPlan.covered.length > 0 && (
											<Button
												size="small"
												onClick={() => setShowCoveredAction((v) => !v)}
												sx={{ fontSize: "0.66rem" }}
											>
												{showCoveredAction ? "Hide" : "Show"}
											</Button>
										)}
									</Box>
									{showCoveredAction && actionPlan.covered.length > 0 && (
										<Box
											sx={{
												display: "flex",
												flexWrap: "wrap",
												gap: 0.5,
												width: "100%",
												minWidth: 0,
												mt: 0.75,
											}}
										>
											{actionPlan.covered.map((n) => (
												<Chip
													key={n.ticker}
													size="small"
													color="success"
													variant="outlined"
													label={`${n.ticker} (+${formatCompactQty(n.empireNetPerDay)}/d)`}
													onClick={() => setSelectedTicker(n.ticker)}
													sx={{
														height: 24,
														flexShrink: 0,
														"& .MuiChip-label": { whiteSpace: "nowrap" },
														fontSize: "0.65rem",
														fontWeight: 700,
													}}
												/>
											))}
										</Box>
									)}
								</Paper>
							</Box>
						)}
					</Box>

					{/* Right Interactive Inspector Drawer (click any node/row/chip to inspect & choose recipe) */}
					{showInspector && selectedNode && (
						<Paper
							variant="outlined"
							sx={{
								width: { xs: "100%", md: 310 },
								maxWidth: "100%",
								flexShrink: 0,
								display: "flex",
								flexDirection: "column",
								bgcolor: "#11162b",
								borderColor: "rgba(123,104,238,0.35)",
								overflow: "hidden",
							}}
						>
							<Box
								sx={{
									display: "flex",
									alignItems: "center",
									justifyContent: "space-between",
									gap: 1,
									px: 1.25,
									py: 0.9,
									borderBottom: "1px solid rgba(255,255,255,0.08)",
								}}
							>
								<Box
									sx={{
										display: "flex",
										flexWrap: "wrap",
										alignItems: "center",
										gap: 0.75,
										minWidth: 0,
									}}
								>
									<MaterialBadge ticker={selectedNode.ticker} />
									<Chip
										size="small"
										label={`D${selectedNode.depth}`}
										sx={{ height: 18, fontSize: "0.62rem", fontWeight: 800 }}
									/>
									<Chip
										size="small"
										label={selectedNode.coverageStatus.toUpperCase()}
										color={
											selectedNode.coverageStatus === "covered"
												? "success"
												: selectedNode.coverageStatus === "partial"
													? "warning"
													: "error"
										}
										sx={{ height: 18, fontSize: "0.6rem", fontWeight: 800 }}
									/>
								</Box>
								<IconButton
									size="small"
									onClick={() => setSelectedTicker(null)}
								>
									<CloseIcon sx={{ fontSize: 16 }} />
								</IconButton>
							</Box>

							<Box
								sx={{
									flex: 1,
									overflowX: "hidden",
									overflowY: "auto",
									p: 1.25,
									display: "flex",
									flexDirection: "column",
									gap: 1.25,
								}}
							>
								{/* Stats Grid */}
								<Box
									sx={{
										display: "grid",
										gridTemplateColumns: "1fr 1fr",
										gap: 0.75,
									}}
								>
									{[
										[
											"Need / Day",
											formatCompactQty(selectedNode.totalQtyPerDay),
										],
										[
											"Empire Net / Day",
											`${selectedNode.empireNetPerDay >= 0 ? "+" : ""}${formatCompactQty(selectedNode.empireNetPerDay)}`,
										],
										[
											"Short / Day",
											formatCompactQty(getDeficitQty(selectedNode)),
										],
										[
											"Daily Value",
											`$${formatCompactCurrency(selectedNode.dailyValue)}`,
										],
										[
											"Total Bldgs",
											selectedNode.buildingTicker && !selectedNode.buyFromCx
												? `${selectedNode.estBuildings.toFixed(1)}× ${selectedNode.buildingTicker}`
												: "—",
										],
										[
											"To Build",
											selectedNode.buildingTicker && !selectedNode.buyFromCx
												? `${getDeficitBuildings(selectedNode).toFixed(1)}× ${selectedNode.buildingTicker}`
												: "—",
										],
									].map(([lbl, val]) => (
										<Box
											key={lbl}
											sx={{
												p: 0.65,
												borderRadius: 1,
												bgcolor: "rgba(9,11,20,0.65)",
												border: "1px solid rgba(255,255,255,0.06)",
											}}
										>
											<Typography
												variant="caption"
												color="text.secondary"
												sx={{ display: "block", fontSize: "0.62rem" }}
											>
												{lbl}
											</Typography>
											<Typography
												variant="caption"
												fontWeight={800}
												sx={{
													display: "block",
													fontSize: "0.75rem",
													fontVariantNumeric: "tabular-nums",
												}}
											>
												{val}
											</Typography>
										</Box>
									))}
								</Box>

								{/* Sourcing Toggle */}
								<Box>
									<Typography
										variant="caption"
										fontWeight={800}
										color="text.secondary"
										sx={{
											display: "block",
											mb: 0.5,
											fontSize: "0.64rem",
											letterSpacing: 0.5,
										}}
									>
										SOURCING
									</Typography>
									<ToggleButtonGroup
										size="small"
										fullWidth
										exclusive
										value={selectedNode.buyFromCx ? "cx" : "make"}
										onChange={(_, v) => {
											if (v === "cx") setNodeBuyCx(selectedNode.ticker, true);
											if (v === "make")
												setNodeBuyCx(selectedNode.ticker, false);
										}}
									>
										<ToggleButton
											value="make"
											sx={{ py: 0.4, fontSize: "0.68rem", fontWeight: 700 }}
										>
											{selectedNode.isRaw
												? "Extract / Make"
												: "Make Internally"}
										</ToggleButton>
										<ToggleButton
											value="cx"
											sx={{ py: 0.4, fontSize: "0.68rem", fontWeight: 700 }}
										>
											Buy from CX
										</ToggleButton>
									</ToggleButtonGroup>
								</Box>

								{/* Recipe Picker */}
								{selectedNode.availableRecipeIds.length > 0 && (
									<Box>
										<Box
											sx={{
												display: "flex",
												alignItems: "center",
												justifyContent: "space-between",
												gap: 1,
												mb: 0.5,
											}}
										>
											<Typography
												variant="caption"
												fontWeight={800}
												color="text.secondary"
												sx={{ fontSize: "0.64rem", letterSpacing: 0.5 }}
											>
												RECIPES ({selectedNode.availableRecipeIds.length})
											</Typography>
											{selectedRecipeByTicker[selectedNode.ticker] && (
												<Button
													size="small"
													sx={{ p: 0, minWidth: 0, fontSize: "0.62rem" }}
													onClick={() =>
														setSelectedRecipeByTicker((prev) => {
															const next = { ...prev };
															delete next[selectedNode.ticker];
															return next;
														})
													}
												>
													Reset
												</Button>
											)}
										</Box>
										<Stack spacing={0.6}>
											{selectedNode.availableRecipeIds.map((rid) => {
												const r = recipeById.get(rid);
												if (!r) return null;
												const isActive =
													selectedNode.recipeId === rid &&
													!selectedNode.buyFromCx;
												const bldg = getRecipeBldg(r);
												return (
													<Box
														key={rid}
														onClick={() =>
															handleSelectRecipe(selectedNode.ticker, rid)
														}
														sx={{
															p: 0.75,
															borderRadius: 1,
															cursor: "pointer",
															bgcolor: isActive
																? "rgba(123,104,238,0.18)"
																: "rgba(9,11,20,0.55)",
															border: isActive
																? "1px solid #a78bfa"
																: "1px solid rgba(255,255,255,0.08)",
															"&:hover": { borderColor: "#7dd3fc" },
														}}
													>
														<Box
															sx={{
																display: "flex",
																alignItems: "center",
																justifyContent: "space-between",
																gap: 1,
																mb: 0.25,
															}}
														>
															<Typography
																variant="caption"
																fontWeight={800}
																sx={{ fontSize: "0.7rem" }}
															>
																{bldg || "RAW"} ·{" "}
																{formatDurationShort(r.duration)}
															</Typography>
															{isActive && (
																<Chip
																	size="small"
																	label="ACTIVE"
																	color="primary"
																	sx={{
																		height: 16,
																		fontSize: "0.56rem",
																		fontWeight: 800,
																		flexShrink: 0,
																	}}
																/>
															)}
														</Box>
														<Typography
															variant="caption"
															color="text.secondary"
															sx={{
																display: "block",
																fontSize: "0.67rem",
																lineHeight: 1.35,
																whiteSpace: "normal",
																wordBreak: "break-word",
															}}
														>
															{formatRecipeFormula(r)}
														</Typography>
													</Box>
												);
											})}
										</Stack>
									</Box>
								)}

								{/* Connected Dependencies Quick-Jump */}
								{(outAdj.get(selectedNode.ticker)?.length || 0) > 0 && (
									<Box>
										<Typography
											variant="caption"
											fontWeight={800}
											color="text.secondary"
											sx={{
												display: "block",
												mb: 0.45,
												fontSize: "0.64rem",
												letterSpacing: 0.5,
											}}
										>
											REQUIRES (CLICK TO JUMP)
										</Typography>
										<Box
											sx={{
												display: "flex",
												flexWrap: "wrap",
												gap: 0.45,
												width: "100%",
												minWidth: 0,
											}}
										>
											{(outAdj.get(selectedNode.ticker) || []).map((t) => (
												<Chip
													key={t}
													size="small"
													label={t}
													onClick={() => setSelectedTicker(t)}
													sx={{
														height: 22,
														flexShrink: 0,
														fontSize: "0.64rem",
														fontWeight: 700,
														cursor: "pointer",
													}}
												/>
											))}
										</Box>
									</Box>
								)}

								{(inAdj
									.get(selectedNode.ticker)
									?.filter((t) => t !== "BUNDLE_ROOT").length || 0) > 0 && (
									<Box>
										<Typography
											variant="caption"
											fontWeight={800}
											color="text.secondary"
											sx={{
												display: "block",
												mb: 0.45,
												fontSize: "0.64rem",
												letterSpacing: 0.5,
											}}
										>
											USED BY
										</Typography>
										<Box
											sx={{
												display: "flex",
												flexWrap: "wrap",
												gap: 0.45,
												width: "100%",
												minWidth: 0,
											}}
										>
											{(inAdj.get(selectedNode.ticker) || [])
												.filter((t) => t !== "BUNDLE_ROOT")
												.map((t) => (
													<Chip
														key={t}
														size="small"
														variant="outlined"
														label={t}
														onClick={() => setSelectedTicker(t)}
														sx={{
															height: 22,
															flexShrink: 0,
															fontSize: "0.64rem",
															fontWeight: 700,
															cursor: "pointer",
														}}
													/>
												))}
										</Box>
									</Box>
								)}
							</Box>
						</Paper>
					)}
				</Box>
			</DialogContent>

			<Divider />

			<DialogActions
				sx={{
					px: 2,
					py: 0.9,
					justifyContent: "space-between",
					flexWrap: "wrap",
					gap: 1,
				}}
			>
				<Typography variant="caption" color="text.secondary">
					Recipe & Buy-CX choices are auto-saved per plan/preset in your
					browser.
				</Typography>
				<Stack direction="row" spacing={1}>
					<Button
						size="small"
						variant="outlined"
						startIcon={<ContentCopyIcon fontSize="small" />}
						disabled={chain.rawTotals.length === 0}
						onClick={handleCopyMissingXit}
					>
						Copy Missing XIT
					</Button>
					<Button
						size="small"
						variant="outlined"
						startIcon={<ContentCopyIcon fontSize="small" />}
						disabled={chain.rawTotals.length === 0}
						onClick={handleCopyRawXit}
					>
						Copy Raw XIT
					</Button>
					{canCreateSector &&
						onAddToSector &&
						existingSectors.length > 0 &&
						(() => {
							const targeted = targetSectorId
								? existingSectors.find((s) => s.id === targetSectorId) || null
								: null;
							return targeted ? (
								<Button
									size="small"
									variant="contained"
									color="info"
									startIcon={<AddCircleOutlineIcon fontSize="small" />}
									onClick={() => handleAddToExistingSector(targeted.id)}
								>
									Add "{chainLabel}" to "{targeted.name}"
								</Button>
							) : (
								<Select
									size="small"
									displayEmpty
									value=""
									renderValue={() => "+ Add to Sector…"}
									onChange={(e) => {
										const sid = String(e.target.value);
										if (sid) handleAddToExistingSector(sid);
									}}
									sx={{
										height: 30,
										minWidth: 165,
										fontSize: "0.74rem",
										fontWeight: 700,
										borderColor: "rgba(56,189,248,0.45)",
									}}
								>
									{existingSectors.map((sec) => (
										<MenuItem
											key={sec.id}
											value={sec.id}
											sx={{ fontSize: "0.74rem" }}
										>
											Add to "{sec.name}"
										</MenuItem>
									))}
								</Select>
							);
						})()}
					{canCreateSector && onCreateSector && (
						<Stack direction="row" spacing={0.75} sx={{ alignItems: "center" }}>
							<TextField
								size="small"
								placeholder={`${chainLabel} Chain`}
								label="Sector name"
								value={customSectorName}
								onChange={(e) => setCustomSectorName(e.target.value)}
								InputLabelProps={{ shrink: true }}
								sx={{
									width: 155,
									"& .MuiInputBase-input": {
										py: 0.45,
										px: 0.8,
										fontSize: "0.72rem",
									},
								}}
							/>
							<Button
								size="small"
								variant={targetSectorId ? "outlined" : "contained"}
								startIcon={<AddCircleOutlineIcon fontSize="small" />}
								onClick={handleCreateSector}
							>
								Create Sector "
								{customSectorName.trim() || `${chainLabel} Chain`}"
							</Button>
						</Stack>
					)}
				</Stack>
			</DialogActions>
		</Dialog>
	);
};

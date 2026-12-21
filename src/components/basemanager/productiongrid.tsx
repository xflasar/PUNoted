import React, { useMemo, useState } from "react";
import {
	Box,
	Typography,
	Button,
	Card,
	IconButton,
	Chip,
	alpha,
	Table,
	TableHead,
	TableRow,
	TableCell,
	TableBody,
	Tooltip,
	useTheme,
	useMediaQuery,
	Select,
	MenuItem,
	TextField,
	FormControl,
	Tabs,
	Tab,
	Switch,
	FormControlLabel,
	ToggleButtonGroup,
	ToggleButton,
} from "@mui/material";
import {
	Add as AddIcon,
	Remove as RemoveIcon,
	Delete as DeleteIcon,
	ExpandMore as ExpandMoreIcon,
	ExpandLess as ExpandLessIcon,
} from "@mui/icons-material";
import { formatCurrency, formatDuration } from "./helpers";
import { STORAGE_BUILDING_CAPACITIES, WORKER_NEEDS } from "./constants";
import { generateSupplyXit } from "../../utils/xitgenerator";
import MaterialBadge from "../../cosm/components/materialbadge";

function formatCategoryLabel(raw: string): string {
	return String(raw || "Other")
		.replace(/_/g, " ")
		.toLowerCase()
		.replace(/\b\w/g, (c) => c.toUpperCase());
}

function RecipeMaterialBadge({
	ticker,
	amount,
}: {
	ticker: string;
	amount: number;
}) {
	const formattedAmt = Number((Number(amount) || 0).toFixed(2));
	return (
		<MaterialBadge ticker={ticker}>
			<Box
				component="span"
				sx={{
					px: 0.55,
					fontSize: "0.7rem",
					fontVariantNumeric: "tabular-nums",
					whiteSpace: "nowrap",
				}}
			>
				{formattedAmt}× {ticker}
			</Box>
		</MaterialBadge>
	);
}

export interface ProductionGridProps {
	activeData: any;
	comparisonData?: any;
	activeBuildings: any[];
	activeRecipes: any[];
	platformBuildingQueues: Record<string, any[]>;
	platformEfficiencies: Record<string, any>;
	platformActiveRecipes: Record<string, any[]>;
	getBuildingCost: (ticker: string) => number;
	setSelectedRecipe: (id: string) => void;
	setIsAddingRecipe: (id: string | null) => void;
	handleAdjustPlatformAmount: (id: string, change: number) => void;
	handleRemovePlatform: (id: string) => void;
	handleRemoveSpecificRecipe: (id: string, recipeId: string) => void;
	handleAddSpecificRecipe: (id: string, recipeId: string) => void;
	onAddPlatform: (ticker: string, amount: number) => void;
	getPrice: (ticker: string) => number;
	buildMaterials: Record<string, number>;
	totalCapEx: number;
	handleAdjustInfra: (ticker: string, change: number) => void;
	autoHabEnabled?: boolean;
	autoHabStrategy?: "area" | "cost";
	onToggleAutoHab?: (enabled: boolean) => void;
	onChangeAutoHabStrategy?: (strategy: "area" | "cost") => void;
	onAutoManageHabitation?: (strategy: "area" | "cost") => void;
	workforce?: Record<string, any>;
	activeNeeds?: Record<string, Record<string, boolean>>;
	setActiveNeeds?: React.Dispatch<
		React.SetStateAction<Record<string, Record<string, boolean>>>
	>;
	materialIO?: Record<string, any>;
	ioDisplayMode?: "profit" | "importExport";
	setIoDisplayMode?: (mode: "profit" | "importExport") => void;
	totalDailyProfit?: number;
	cxCode?: string;
	planName?: string;
	liveBaselineData?: any;
	getMatProps?: (ticker: string) => { weight: number; volume: number };
	marketData?: Record<string, any>;
	readOnly?: boolean;
	comparisonMetrics?: any;
	storageMaxVolume?: number;
	storageMaxWeight?: number;
	inputSourcingRules?: Record<string, "produce" | "cx_buy">;
	onSetInputSourcing?: (ticker: string, mode: "produce" | "cx_buy") => void;
	empireInputCoverage?: Record<
		string,
		{
			needed: number;
			totalEmpireProduced: number;
			allocated: number;
			short: number;
			status: "full" | "partial" | "none";
		}
	>;
}

/**
 * Compact Workspace:
 * - Top full-width 5-tier Workforce Strip right below KPI
 * - Below (md+): Left = Production Lines + Habs/CapEx | Right = Always-visible Material I/O & Supply
 */
export const ProductionGrid: React.FC<ProductionGridProps> = ({
	activeData,
	comparisonData,
	activeBuildings,
	activeRecipes,
	platformBuildingQueues,
	platformEfficiencies,
	platformActiveRecipes,
	getBuildingCost,
	setSelectedRecipe,
	setIsAddingRecipe,
	handleAdjustPlatformAmount,
	handleRemovePlatform,
	handleRemoveSpecificRecipe,
	handleAddSpecificRecipe,
	onAddPlatform,
	getPrice,
	buildMaterials,
	totalCapEx,
	storageMaxVolume = 1500,
	storageMaxWeight = 1500,
	handleAdjustInfra,
	autoHabEnabled = false,
	autoHabStrategy = "area",
	onToggleAutoHab,
	onChangeAutoHabStrategy,
	onAutoManageHabitation,
	workforce = {},
	activeNeeds = {},
	setActiveNeeds,
	materialIO = {},
	ioDisplayMode = "profit",
	setIoDisplayMode,
	totalDailyProfit = 0,
	cxCode = "IC1",
	planName = "Base",
	liveBaselineData = null,
	getMatProps,
	marketData,
	readOnly = false,
	comparisonMetrics = null,
	inputSourcingRules,
	onSetInputSourcing,
	empireInputCoverage,
}) => {
	const theme = useTheme();
	const isCompactScreen = useMediaQuery(
		"(max-height: 860px), (max-width: 1280px)",
	);
	const [unifiedTab, setUnifiedTab] = useState<
		"io" | "supply" | "shipping" | "habs" | "capex"
	>("io");
	const [midTab, setMidTab] = useState<"habs" | "capex">("habs");
	const [ioTab, setIoTab] = useState<"io" | "supply" | "shipping">("io");
	const [shipVol, setShipVol] = useState<number>(1000);
	const [shipWgt, setShipWgt] = useState<number>(3000);
	const [fleetCounts, setFleetCounts] = useState<Record<string, number>>({});
	const [simDays, setSimDays] = useState<number>(1);
	const [supplyDays, setSupplyDays] = useState<number>(7);
	const [copiedTag, setCopiedTag] = useState<string | null>(null);
	const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

	const productionBuildings = useMemo(
		() => activeBuildings.filter((b: any) => b.type !== "infrastructure"),
		[activeBuildings],
	);
	const infraBuildings = useMemo(
		() => activeBuildings.filter((b: any) => b.type === "infrastructure"),
		[activeBuildings],
	);
	const sortedInfra = useMemo(
		() =>
			[...infraBuildings].sort((a, b) =>
				a.ticker === "STO"
					? 1
					: b.ticker === "STO"
						? -1
						: a.ticker.localeCompare(b.ticker),
			),
		[infraBuildings],
	);

	const categories = useMemo(
		() =>
			Array.from(
				new Set(productionBuildings.map((b: any) => b.category || "Other")),
			).sort(),
		[productionBuildings],
	);

	const [selectedCategory, setSelectedCategory] = useState<string>(
		categories[0] || "Other",
	);
	React.useEffect(() => {
		if (categories.length > 0 && !categories.includes(selectedCategory)) {
			setSelectedCategory(categories[0]);
		}
	}, [categories, selectedCategory]);

	const filteredBuildings = useMemo(
		() =>
			productionBuildings.filter(
				(b: any) => (b.category || "Other") === selectedCategory,
			),
		[productionBuildings, selectedCategory],
	);

	const [newTicker, setNewTicker] = useState("");
	const [newAmount, setNewAmount] = useState(1);

	const safeNewTicker = filteredBuildings.some(
		(b: any) => b.ticker === newTicker,
	)
		? newTicker
		: filteredBuildings[0]?.ticker || "";

	const allWorkers = [
		"Pioneer",
		"Settler",
		"Technician",
		"Engineer",
		"Scientist",
	];

	const materialIOList = useMemo(
		() =>
			Object.entries(materialIO || {})
				.map(([ticker, m]: any) => {
					const prod = Number(m?.prod) || 0;
					const cons = Number(m?.cons) || 0;
					const delta = Number(m?.delta) || 0;
					const price = getPrice(ticker);
					console.log(m);
					console.log(price);
					return {
						ticker,
						prod,
						cons,
						delta,
						price,
						profit: delta * price,
					};
				})
				.sort((a, b) => Math.abs(b.profit) - Math.abs(a.profit)),
		[materialIO, getPrice],
	);

	const storageStockMap = useMemo(() => {
		const map: Record<string, number> = {};
		const list: any[] =
			(liveBaselineData?.storage?.length
				? liveBaselineData.storage
				: activeData?.storage) || [];
		for (const item of list) {
			if (item?.ticker) {
				map[item.ticker] = (map[item.ticker] || 0) + (Number(item.amount) || 0);
			}
		}
		return map;
	}, [liveBaselineData, activeData?.storage]);

	const handleCopyXit = (
		tag: string,
		label: string,
		materials: Record<string, number>,
	) => {
		const clean: Record<string, number> = {};
		Object.entries(materials).forEach(([k, v]) => {
			const rounded = Math.ceil(Number(v) || 0);
			if (rounded > 0) clean[k] = rounded;
		});
		if (Object.keys(clean).length === 0) return;
		const payload = generateSupplyXit({
			siteName: label,
			materials: clean,
			exchange: cxCode,
		});
		navigator.clipboard.writeText(payload);
		setCopiedTag(tag);
		setTimeout(() => setCopiedTag(null), 2000);
	};

	const toggleNeed = (workerType: string, needTicker: string) => {
		if (!setActiveNeeds) return;
		setActiveNeeds((prev) => ({
			...prev,
			[workerType]: {
				...(prev[workerType] || {}),
				[needTicker]: !prev[workerType]?.[needTicker],
			},
		}));
	};

	const sectionHeaderSx = {
		py: 0.75,
		px: 1.35,
		borderBottom: "1px solid rgba(123, 104, 238, 0.18)",
		bgcolor: "rgba(123, 104, 238, 0.07)",
		display: "flex",
		justifyContent: "space-between",
		alignItems: "center",
		gap: 0.9,
		minHeight: 40,
	};

	return (
		<Box
			sx={{
				display: "flex",
				flexDirection: "column",
				gap: 0.75,
				flexGrow: 1,
				minHeight: 0,
				width: "100%",
			}}
		>
			{/* 1. COMPACT 5-TIER WORKFORCE HORIZONTAL BAR RIGHT UNDER KPI */}
			<Box
				sx={{
					display: "grid",
					gridTemplateColumns: {
						xs: "repeat(2, minmax(0, 1fr))",
						sm: "repeat(5, minmax(0, 1fr))",
					},
					gap: { xs: 0.7, md: 0.9 },
					flexShrink: 0,
				}}
			>
				{allWorkers.map((w) => {
					const data = workforce[w] || {
						demand: 0,
						supply: 0,
						efficiency: 100,
					};
					const needs = WORKER_NEEDS[w];
					const isShort = data.supply < data.demand;
					const compWf = comparisonMetrics?.workforce?.[w];
					const hasWfDiff =
						Boolean(compWf) &&
						(compWf.demand !== data.demand || compWf.supply !== data.supply);
					const isUnused = data.demand === 0 && data.supply === 0 && !hasWfDiff;
					return (
						<Card
							key={w}
							sx={{
								px: { xs: 0.95, md: 1.15 },
								py: { xs: 0.65, md: 0.75 },
								borderRadius: "10px",
								bgcolor: isUnused
									? "rgba(10, 10, 22, 0.35)"
									: "rgba(18, 18, 38, 0.65)",
								opacity: isUnused ? 0.4 : 1,
								transition: "opacity 0.15s ease, border-color 0.15s ease",
								display: "flex",
								flexDirection: "column",
								justifyContent: "space-between",
								gap: 0.45,
								border: "1px solid",
								borderColor: isUnused
									? "rgba(255, 255, 255, 0.04)"
									: hasWfDiff
										? "warning.main"
										: isShort
											? "error.main"
											: "rgba(255, 255, 255, 0.07)",
							}}
						>
							<Box
								sx={{
									display: "flex",
									alignItems: "center",
									justifyContent: "space-between",
									gap: 0.35,
								}}
							>
								<Typography
									sx={{
										fontWeight: 700,
										fontSize: "clamp(0.76rem, 0.82vw, 0.88rem)",
									}}
									noWrap
								>
									{w}
								</Typography>
								<Typography
									sx={{
										fontWeight: 800,
										fontSize: "clamp(0.74rem, 0.8vw, 0.86rem)",
										fontVariantNumeric: "tabular-nums",
										color: isUnused
											? "text.disabled"
											: data.efficiency >= 100
												? "success.main"
												: "warning.main",
									}}
								>
									{Math.round(data.efficiency)}%
								</Typography>
							</Box>
							<Box
								sx={{
									display: "flex",
									flexDirection: "column",
									gap: 0.35,
								}}
							>
								<Typography
									sx={{
										fontSize: "clamp(0.72rem, 0.78vw, 0.84rem)",
										fontVariantNumeric: "tabular-nums",
										color: isShort
											? "error.main"
											: isUnused
												? "text.disabled"
												: "text.primary",
										fontWeight: 800,
									}}
								>
									{data.demand}/{data.supply}
									{hasWfDiff && (
										<Box
											component="span"
											sx={{ color: "warning.main", ml: 0.4 }}
										>
											→ {compWf.demand}/{compWf.supply}
										</Box>
									)}
								</Typography>
								<Box
									sx={{
										display: "grid",
										gridTemplateColumns: "1fr 1fr",
										gap: 0.4,
										flex: 1,
									}}
								>
									{(needs?.luxuries || []).map((lux) => {
										const on = Boolean(activeNeeds?.[w]?.[lux]);
										const hasCompNeedDiff =
											Boolean(comparisonData?.activeNeeds) &&
											Boolean(comparisonData.activeNeeds?.[w]?.[lux]) !== on;
										const compOn = Boolean(
											comparisonData?.activeNeeds?.[w]?.[lux],
										);
										return (
											<Tooltip
												key={lux}
												title={
													hasCompNeedDiff
														? `Diff: ${compOn ? "ON" : "OFF"}`
														: ""
												}
												disableHoverListener={!hasCompNeedDiff}
											>
												<Button
													size="small"
													disabled={!setActiveNeeds || isUnused}
													onClick={() => toggleNeed(w, lux)}
													color={
														on
															? "success"
															: hasCompNeedDiff
																? "warning"
																: "inherit"
													}
													variant={on ? "contained" : "outlined"}
													sx={{
														width: "100%",
														minWidth: 0,
														height: { xs: 20, md: 22 },
														py: 0,
														px: 0.3,
														fontSize: "clamp(0.62rem, 0.68vw, 0.72rem)",
														fontWeight: 700,
														borderColor: hasCompNeedDiff
															? "warning.main"
															: on
																? "success.main"
																: "rgba(255,255,255,0.2)",
														boxShadow: hasCompNeedDiff
															? `0 0 0 1px ${theme.palette.warning.main}`
															: undefined,
													}}
												>
													{lux}
												</Button>
											</Tooltip>
										);
									})}
								</Box>
							</Box>
						</Card>
					);
				})}
			</Box>

			{/* 2. MAIN WORKSPACE: LEFT (Platforms) | RIGHT (I/O + Habs/CapEx) */}
			<Box
				sx={{
					display: "grid",
					gridTemplateColumns: {
						xs: "1fr",
						lg: "1.2fr 1fr",
						xl: "1.25fr 1fr",
					},
					gap: { xs: 0.9, md: 1 },
					flexGrow: 1,
					minHeight: 0,
					width: "100%",
				}}
			>
				{/* LEFT COLUMN: PRODUCTION LINES */}
				<Box
					sx={{
						display: "flex",
						flexDirection: "column",
						gap: 0.65,
						minWidth: 0,
						minHeight: { xs: "auto", lg: 0 },
					}}
				>
					{/* Production Lines Card */}
					<Card
						sx={{
							display: "flex",
							flexDirection: "column",
							flex: { xs: "0 1 auto", lg: 1.15 },
							maxHeight: { xs: "55vh", lg: "none" },
							minWidth: 0,
							minHeight: { xs: "auto", lg: 0 },
							overflow: "hidden",
						}}
					>
						<Box sx={{ ...sectionHeaderSx, flexWrap: "wrap" }}>
							<Typography
								variant="subtitle2"
								sx={{ fontWeight: 700, fontSize: "0.8rem" }}
							>
								Production Lines ({activeData.platforms?.length || 0})
							</Typography>
							{!readOnly && (
								<Box
									sx={{
										display: "flex",
										alignItems: "center",
										gap: 0.5,
										flexWrap: "wrap",
									}}
								>
									<FormControl size="small" sx={{ minWidth: 112 }}>
										<Select
											value={
												categories.includes(selectedCategory)
													? selectedCategory
													: ""
											}
											onChange={(e) =>
												setSelectedCategory(e.target.value as string)
											}
											sx={{ height: 26, fontSize: "0.7rem" }}
										>
											{categories.map((cat: string) => (
												<MenuItem
													key={cat}
													value={cat}
													sx={{ fontSize: "0.75rem" }}
												>
													{formatCategoryLabel(cat)}
												</MenuItem>
											))}
										</Select>
									</FormControl>
									<FormControl size="small" sx={{ minWidth: 96 }}>
										<Select
											value={safeNewTicker}
											onChange={(e) => setNewTicker(e.target.value)}
											sx={{ height: 30, fontSize: "0.8rem" }}
										>
											{filteredBuildings.map((b: any) => (
												<MenuItem
													key={b.ticker}
													value={b.ticker}
													sx={{ fontSize: "0.8rem" }}
												>
													{b.ticker} ({b.area}a)
												</MenuItem>
											))}
										</Select>
									</FormControl>
									<TextField
										type="number"
										size="small"
										value={newAmount}
										onChange={(e) =>
											setNewAmount(Math.max(1, parseInt(e.target.value) || 1))
										}
										slotProps={{
											htmlInput: {
												min: 1,
												style: {
													width: 38,
													padding: "4px 6px",
													textAlign: "center",
													fontSize: "0.8rem",
												},
											},
										}}
									/>
									<Button
										size="small"
										variant="contained"
										color="primary"
										disabled={!safeNewTicker}
										onClick={() => {
											if (!safeNewTicker) return;
											onAddPlatform(safeNewTicker, newAmount);
											setNewAmount(1);
										}}
										sx={{
											height: 30,
											px: 1.1,
											py: 0,
											minWidth: 0,
											fontSize: "0.82rem",
											fontWeight: 700,
											whiteSpace: "nowrap",
										}}
									>
										+ Add
									</Button>
								</Box>
							)}
						</Box>

						<Box
							sx={{
								p: 0.85,
								overflowY: "auto",
								display: "flex",
								flexDirection: "column",
								gap: 0.75,
								flex: 1,
							}}
						>
							{(!activeData.platforms || activeData.platforms.length === 0) && (
								<Box
									sx={{
										py: 3,
										textAlign: "center",
										border: "1px dashed rgba(123, 104, 238, 0.25)",
										borderRadius: "8px",
										bgcolor: "rgba(123, 104, 238, 0.03)",
									}}
								>
									<Typography variant="caption" color="text.secondary">
										No production buildings yet. Pick a category & building
										above and click <strong>+ Add</strong>.
									</Typography>
								</Box>
							)}

							{(activeData.platforms || []).map((p: any) => {
								const compPlatform = comparisonData
									? comparisonData.platforms?.find(
											(cp: any) => cp.buildingTicker === p.buildingTicker,
										) || null
									: null;
								const compPlatformAmount = comparisonData
									? compPlatform?.amount || 0
									: null;
								const compRecipeCounts: Record<string, number> | null =
									comparisonData
										? (compPlatform?.activeRecipes || []).reduce(
												(acc: Record<string, number>, id: string) => {
													acc[id] = (acc[id] || 0) + 1;
													return acc;
												},
												{},
											)
										: null;

								const compatibleRecipes = activeRecipes.filter(
									(r: any) =>
										String(r.madeIn || "")
											.trim()
											.toUpperCase() ===
										String(p.buildingTicker || "")
											.trim()
											.toUpperCase(),
								);

								const recipeCounts = (p.activeRecipes || []).reduce(
									(acc: any, id: string) => {
										acc[id] = (acc[id] || 0) + 1;
										return acc;
									},
									{},
								);

								const hasRecipeDiff =
									compRecipeCounts !== null &&
									(Object.keys(recipeCounts).some(
										(rid) =>
											(compRecipeCounts[rid] || 0) !== (recipeCounts[rid] || 0),
									) ||
										Object.keys(compRecipeCounts).some(
											(rid) =>
												(recipeCounts[rid] || 0) !==
												(compRecipeCounts[rid] || 0),
										));
								const hasPlatformDiff =
									(compPlatformAmount !== null &&
										compPlatformAmount !== p.amount) ||
									hasRecipeDiff;

								const effData = platformEfficiencies?.[p.id] || {
									total: 100,
									workforce: 100,
									expert: 0,
									faction: 0,
									cogc: 0,
									planet: 100,
								};
								const isCollapsed =
									collapsed[p.id] ?? (p.activeRecipes || []).length === 0;

								return (
									<Box
										key={p.id}
										sx={{
											border: "1px solid",
											borderColor: hasPlatformDiff
												? "warning.main"
												: "rgba(255, 255, 255, 0.06)",
											borderRadius: "10px",
											bgcolor: hasPlatformDiff
												? alpha(theme.palette.warning.main, 0.06)
												: "rgba(18, 18, 38, 0.58)",
											p: 1.1,
										}}
									>
										<Box
											sx={{
												display: "flex",
												justifyContent: "space-between",
												alignItems: "center",
												gap: 0.9,
												pb: isCollapsed ? 0 : 0.75,
												mb: isCollapsed ? 0 : 0.75,
												borderBottom: isCollapsed
													? "none"
													: "1px solid rgba(255,255,255,0.07)",
											}}
										>
											<Box
												sx={{
													display: "flex",
													alignItems: "center",
													gap: 0.75,
													minWidth: 0,
												}}
											>
												<IconButton
													size="small"
													onClick={() =>
														setCollapsed((prev) => ({
															...prev,
															[p.id]: !prev[p.id],
														}))
													}
													sx={{ p: 0.2 }}
												>
													{isCollapsed ? (
														<ExpandMoreIcon fontSize="small" />
													) : (
														<ExpandLessIcon fontSize="small" />
													)}
												</IconButton>

												{readOnly ? (
													<Chip
														size="small"
														label={
															compPlatformAmount !== null &&
															compPlatformAmount !== p.amount
																? `${p.amount}× → ${compPlatformAmount}×`
																: `${p.amount}×`
														}
														color={
															compPlatformAmount !== null &&
															compPlatformAmount !== p.amount
																? "warning"
																: "default"
														}
														variant="outlined"
														sx={{
															height: 20,
															fontWeight: 800,
															fontSize: "0.72rem",
														}}
													/>
												) : (
													<Box
														sx={{
															display: "flex",
															alignItems: "center",
															border: "1px solid rgba(123, 104, 238, 0.28)",
															borderRadius: "5px",
															bgcolor: "rgba(11, 11, 30, 0.7)",
														}}
													>
														<IconButton
															size="small"
															sx={{ p: 0.15 }}
															onClick={() =>
																handleAdjustPlatformAmount(p.id, -1)
															}
															disabled={p.amount <= 1}
														>
															<RemoveIcon sx={{ fontSize: 13 }} />
														</IconButton>
														<Box sx={{ px: 0.5, textAlign: "center" }}>
															<Typography
																sx={{
																	fontWeight: 800,
																	fontSize: "0.75rem",
																	color:
																		compPlatformAmount !== null &&
																		compPlatformAmount !== p.amount
																			? "warning.main"
																			: "inherit",
																}}
															>
																{p.amount}
															</Typography>
														</Box>
														<IconButton
															size="small"
															sx={{ p: 0.15 }}
															onClick={() =>
																handleAdjustPlatformAmount(p.id, 1)
															}
														>
															<AddIcon sx={{ fontSize: 13 }} />
														</IconButton>
													</Box>
												)}

												<Typography
													sx={{ fontWeight: 800, fontSize: "0.82rem" }}
												>
													{p.buildingTicker}
												</Typography>

												<Tooltip
													title={`WF: ${effData.workforce.toFixed(1)}% | Experts: +${effData.expert.toFixed(1)}% | Faction: +${effData.faction.toFixed(1)}% | COGC: ${effData.cogc > 1 ? "125%" : "100%"} | Planet: ${effData.planet.toFixed(0)}%`}
													arrow
												>
													<Chip
														size="small"
														label={`${effData.total.toFixed(1)}%`}
														color={effData.cogc > 1 ? "primary" : "info"}
														variant="outlined"
														sx={{
															height: 18,
															fontSize: "0.66rem",
															cursor: "help",
														}}
													/>
												</Tooltip>

												<Typography
													variant="caption"
													color="text.secondary"
													sx={{ fontSize: "0.7rem" }}
													noWrap
												>
													$
													{formatCurrency(
														getBuildingCost(p.buildingTicker) * p.amount,
													)}
												</Typography>
											</Box>

											{!readOnly && (
												<Box
													sx={{
														display: "flex",
														alignItems: "center",
														gap: 0.4,
													}}
												>
													<Button
														size="small"
														variant="outlined"
														color="primary"
														sx={{
															height: 22,
															px: 0.85,
															fontSize: "0.68rem",
															whiteSpace: "nowrap",
														}}
														onClick={() => {
															setSelectedRecipe(
																compatibleRecipes.length > 0
																	? compatibleRecipes[0].id
																	: "",
															);
															setIsAddingRecipe(p.id);
														}}
													>
														+ Recipe ({compatibleRecipes.length})
													</Button>
													<IconButton
														size="small"
														color="error"
														sx={{ p: 0.2 }}
														onClick={() => handleRemovePlatform(p.id)}
													>
														<DeleteIcon sx={{ fontSize: 15 }} />
													</IconButton>
												</Box>
											)}
										</Box>

										{!isCollapsed && (
											<Box
												sx={{
													display: "flex",
													flexDirection: "column",
													gap: 0.4,
												}}
											>
												{Object.entries(recipeCounts).length === 0 ? (
													<Box sx={{ px: 0.4 }}>
														{!readOnly &&
														compatibleRecipes.length > 0 &&
														compatibleRecipes.length <= 4 ? (
															<Box
																sx={{
																	display: "flex",
																	alignItems: "center",
																	gap: 0.4,
																	flexWrap: "wrap",
																}}
															>
																<Typography
																	variant="caption"
																	color="text.secondary"
																	sx={{ fontSize: "0.68rem" }}
																>
																	Quick:
																</Typography>
																{compatibleRecipes.map((r: any) => (
																	<Chip
																		key={r.id}
																		size="small"
																		color="primary"
																		variant="outlined"
																		label={`+ ${r.inStr} ➔ ${r.outStr}`}
																		onClick={() =>
																			handleAddSpecificRecipe(p.id, r.id)
																		}
																		sx={{
																			height: 20,
																			fontSize: "0.66rem",
																			cursor: "pointer",
																		}}
																	/>
																))}
															</Box>
														) : (
															<Typography
																variant="caption"
																color="text.secondary"
																sx={{
																	fontStyle: "italic",
																	fontSize: "0.68rem",
																}}
															>
																No recipes configured.
															</Typography>
														)}
													</Box>
												) : (
													Object.entries(recipeCounts).map(
														([recipeId, count]) => {
															const baseRInfo = activeRecipes.find(
																(r: any) => r.id === recipeId,
															);
															const pRInfo = (
																platformActiveRecipes?.[p.id] || []
															).find((r: any) => r.id === recipeId);
															const rInfo = baseRInfo || pRInfo;
															if (!rInfo) return null;

															const speed = Math.max(
																0.0001,
																(effData.total || 100) / 100,
															);
															const actualDur = pRInfo
																? Number(pRInfo.duration) || 3600
																: (Number(rInfo.duration) || 3600) / speed;
															let runProfit = 0;
															(rInfo.outputs || []).forEach(
																(o: any) =>
																	(runProfit +=
																		(Number(o.amount) || 0) *
																		getPrice(o.ticker)),
															);
															(rInfo.inputs || []).forEach(
																(i: any) =>
																	(runProfit -=
																		(Number(i.amount) || 0) *
																		getPrice(i.ticker)),
															);
															const totalQueueDurationActual = (
																p.activeRecipes || []
															).reduce((sum: number, rid: string) => {
																const pr = (
																	platformActiveRecipes?.[p.id] || []
																).find((r: any) => r.id === rid);
																if (pr) return sum + (Number(pr.duration) || 1);
																const ar = activeRecipes.find(
																	(r: any) => r.id === rid,
																);
																return (
																	sum + (Number(ar?.duration) || 3600) / speed
																);
															}, 0);
															const shareOfDay =
																totalQueueDurationActual > 0
																	? (86400 * p.amount * (Number(count) || 1)) /
																		totalQueueDurationActual
																	: 0;
															const dailyProfitEstimate =
																runProfit * shareOfDay;

															return (
																<Box
																	key={recipeId}
																	sx={{
																		display: "flex",
																		alignItems: "center",
																		justifyContent: "space-between",
																		px: 1.05,
																		py: 0.55,
																		border: "1px solid rgba(255,255,255,0.08)",
																		borderRadius: "7px",
																		bgcolor: "rgba(11, 11, 30, 0.58)",
																		gap: 0.9,
																	}}
																>
																	<Box
																		sx={{
																			display: "flex",
																			alignItems: "center",
																			gap: 0.75,
																			minWidth: 0,
																		}}
																	>
																		{readOnly ? (
																			<Typography
																				sx={{
																					fontWeight: 800,
																					fontSize: "0.7rem",
																					color:
																						compRecipeCounts !== null &&
																						(compRecipeCounts[recipeId] ||
																							0) !== (count as number)
																							? "warning.main"
																							: "primary.light",
																				}}
																			>
																				{compRecipeCounts !== null &&
																				(compRecipeCounts[recipeId] || 0) !==
																					(count as number)
																					? `${count as number}× → ${compRecipeCounts[recipeId] || 0}×`
																					: `${count as number}×`}
																			</Typography>
																		) : (
																			<Box
																				sx={{
																					display: "flex",
																					alignItems: "center",
																					border:
																						"1px solid rgba(123, 104, 238, 0.25)",
																					borderRadius: "4px",
																				}}
																			>
																				<IconButton
																					size="small"
																					sx={{ p: 0.05 }}
																					onClick={() =>
																						handleRemoveSpecificRecipe(
																							p.id,
																							recipeId,
																						)
																					}
																				>
																					<RemoveIcon sx={{ fontSize: 12 }} />
																				</IconButton>
																				<Typography
																					sx={{
																						minWidth: 16,
																						textAlign: "center",
																						fontWeight: 700,
																						fontSize: "0.7rem",
																					}}
																				>
																					{count as number}
																				</Typography>
																				<IconButton
																					size="small"
																					sx={{ p: 0.05 }}
																					onClick={() =>
																						handleAddSpecificRecipe(
																							p.id,
																							recipeId,
																						)
																					}
																				>
																					<AddIcon sx={{ fontSize: 12 }} />
																				</IconButton>
																			</Box>
																		)}
																		<Box
																			sx={{
																				display: "flex",
																				alignItems: "center",
																				gap: 0.4,
																				flexWrap: "wrap",
																				minWidth: 0,
																			}}
																		>
																			{(rInfo.inputs || []).length === 0 ? (
																				<Typography
																					variant="caption"
																					color="text.secondary"
																					sx={{
																						fontSize: "0.7rem",
																						fontWeight: 700,
																					}}
																				>
																					Ext
																				</Typography>
																			) : (
																				(rInfo.inputs || []).map((inp: any) => (
																					<RecipeMaterialBadge
																						key={inp.ticker}
																						ticker={inp.ticker}
																						amount={
																							(Number(inp.amount) || 0) *
																							Math.max(1, Number(count) || 1)
																						}
																					/>
																				))
																			)}
																			<Typography
																				variant="caption"
																				color="text.secondary"
																				sx={{ fontSize: "0.72rem", mx: 0.2 }}
																			>
																				➔
																			</Typography>
																			{(rInfo.outputs || []).map((out: any) => (
																				<RecipeMaterialBadge
																					key={out.ticker}
																					ticker={out.ticker}
																					amount={
																						(Number(out.amount) || 0) *
																						Math.max(1, Number(count) || 1)
																					}
																				/>
																			))}
																		</Box>
																	</Box>
																	<Box
																		sx={{
																			display: "flex",
																			alignItems: "center",
																			gap: 0.75,
																			flexShrink: 0,
																		}}
																	>
																		<Box
																			sx={{
																				display: "flex",
																				flexDirection: "column",
																				alignItems: "flex-end",
																				lineHeight: 1.15,
																			}}
																		>
																			<Typography
																				variant="caption"
																				color="text.secondary"
																				sx={{
																					fontSize: "0.78rem",
																					fontVariantNumeric: "tabular-nums",
																					lineHeight: 1.15,
																				}}
																			>
																				{formatDuration(
																					actualDur *
																						Math.max(1, Number(count) || 1),
																				)}
																			</Typography>
																			<Typography
																				variant="caption"
																				color="text.secondary"
																				sx={{
																					fontSize: "0.68rem",
																					opacity: 0.75,
																					fontVariantNumeric: "tabular-nums",
																					lineHeight: 1.15,
																				}}
																			>
																				{(totalQueueDurationActual > 0
																					? ((actualDur *
																							Math.max(1, Number(count) || 1)) /
																							totalQueueDurationActual) *
																						100
																					: 0
																				).toFixed(1)}
																				%
																			</Typography>
																		</Box>
																		<Typography
																			variant="caption"
																			color={
																				dailyProfitEstimate >= 0
																					? "success.main"
																					: "error.main"
																			}
																			sx={{
																				fontWeight: 700,
																				fontSize: "0.82rem",
																				fontVariantNumeric: "tabular-nums",
																				minWidth: 52,
																				textAlign: "right",
																			}}
																		>
																			{dailyProfitEstimate >= 0 ? "+" : "-"}$
																			{formatCurrency(
																				Math.abs(dailyProfitEstimate),
																			)}
																			{compRecipeCounts !== null &&
																				compPlatformAmount !== null &&
																				(() => {
																					const cCnt =
																						compRecipeCounts[recipeId] || 0;
																					const cQueue = Math.max(
																						1,
																						(compPlatform?.activeRecipes || [])
																							.length,
																					);
																					const cShare =
																						(86400 *
																							compPlatformAmount *
																							cCnt) /
																						Math.max(1, actualDur * cQueue);
																					const cProfit = runProfit * cShare;
																					if (
																						Math.round(cProfit) ===
																						Math.round(dailyProfitEstimate)
																					)
																						return null;
																					return (
																						<Box
																							component="span"
																							sx={{
																								color: "warning.main",
																								ml: 0.5,
																								fontSize: "0.74rem",
																							}}
																						>
																							→ {cProfit >= 0 ? "+" : "-"}$
																							{formatCurrency(
																								Math.abs(cProfit),
																							)}
																						</Box>
																					);
																				})()}
																		</Typography>
																	</Box>
																</Box>
															);
														},
													)
												)}
											</Box>
										)}
									</Box>
								);
							})}

							{/* Platforms present in comparison plan but missing from current plan */}
							{comparisonData &&
								(comparisonData.platforms || [])
									.filter(
										(cp: any) =>
											(Number(cp?.amount) || 0) > 0 &&
											!(activeData.platforms || []).some(
												(ap: any) => ap.buildingTicker === cp.buildingTicker,
											),
									)
									.map((cp: any) => (
										<Box
											key={`diff-add-${cp.buildingTicker}`}
											sx={{
												border: "1px dashed",
												borderColor: "warning.main",
												borderRadius: "8px",
												bgcolor: alpha(theme.palette.warning.main, 0.06),
												p: 0.75,
												display: "flex",
												alignItems: "center",
												justifyContent: "space-between",
												gap: 0.75,
											}}
										>
											<Box
												sx={{
													display: "flex",
													alignItems: "center",
													gap: 0.75,
												}}
											>
												<Chip
													size="small"
													color="warning"
													variant="outlined"
													label={`0× → ${cp.amount}×`}
													sx={{
														height: 20,
														fontWeight: 800,
														fontSize: "0.72rem",
													}}
												/>
												<Typography
													sx={{
														fontWeight: 800,
														fontSize: "0.85rem",
														color: "warning.main",
													}}
												>
													{cp.buildingTicker}
												</Typography>
											</Box>
											<Typography
												variant="caption"
												color="warning.main"
												sx={{ fontSize: "0.7rem", fontWeight: 600 }}
											>
												Added in compared plan (
												{(cp.activeRecipes || []).length} recipe
												{(cp.activeRecipes || []).length === 1 ? "" : "s"})
											</Typography>
										</Box>
									))}
						</Box>
					</Card>
				</Box>

				{/* RIGHT COLUMN: I/O & SUPPLY (TOP) + HABS & CAPEX (BOTTOM) */}
				<Box
					sx={{
						display: "flex",
						flexDirection: "column",
						gap: 1,
						minWidth: 0,
						minHeight: { xs: "auto", sm: 0 },
					}}
				>
					<Card
						sx={{
							display: "flex",
							flexDirection: "column",
							flex: 1,
							minWidth: 0,
							minHeight: { xs: "auto", sm: 0 },
							overflow: { xs: "visible", sm: "hidden" },
						}}
					>
						<Box sx={{ ...sectionHeaderSx, flexWrap: "wrap" }}>
							<Tabs
								value={isCompactScreen ? unifiedTab : ioTab}
								onChange={(_, v) =>
									isCompactScreen ? setUnifiedTab(v) : setIoTab(v)
								}
								variant="scrollable"
								scrollButtons="auto"
								sx={{
									minHeight: 26,
									"& .MuiTab-root": {
										minHeight: 26,
										fontSize: "0.72rem",
										fontWeight: 700,
										px: 0.9,
										py: 0.2,
									},
								}}
							>
								<Tab value="io" label="I/O (24h)" />
								<Tab value="supply" label="Supply" />
								<Tab value="shipping" label="Shipping" />
								{isCompactScreen && <Tab value="habs" label="Habs" />}
								{isCompactScreen && (
									<Tab
										value="capex"
										label={`CapEx ($${formatCurrency(totalCapEx)})`}
									/>
								)}
							</Tabs>
							{(isCompactScreen ? unifiedTab : ioTab) === "io" &&
							setIoDisplayMode ? (
								<FormControlLabel
									sx={{ m: 0 }}
									control={
										<Switch
											size="small"
											checked={ioDisplayMode === "importExport"}
											onChange={(e) =>
												setIoDisplayMode(
													e.target.checked ? "importExport" : "profit",
												)
											}
										/>
									}
									label={
										<Typography
											variant="caption"
											fontWeight={700}
											sx={{ fontSize: "0.68rem" }}
										>
											{ioDisplayMode === "profit" ? "Profit/d" : "Actions"}
										</Typography>
									}
								/>
							) : (isCompactScreen ? unifiedTab : ioTab) === "supply" ? (
								<Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
									<Typography
										variant="caption"
										color="text.secondary"
										sx={{ fontSize: "0.72rem", fontWeight: 600 }}
									>
										Days:
									</Typography>
									<TextField
										size="small"
										type="number"
										value={supplyDays}
										onChange={(e) =>
											setSupplyDays(
												Math.max(1, Math.min(365, Number(e.target.value) || 1)),
											)
										}
										slotProps={{
											htmlInput: {
												style: {
													width: 52,
													padding: "2px 6px",
													textAlign: "center",
													fontSize: "0.75rem",
												},
											},
										}}
									/>
								</Box>
							) : null}
						</Box>

						<Box sx={{ overflowY: "auto", p: 0.85, flex: 1 }}>
							{isCompactScreen &&
							(unifiedTab === "habs" || unifiedTab === "capex") ? (
								unifiedTab === "habs" ? (
									<Box
										sx={{
											display: "grid",
											gridTemplateColumns: {
												xs: "repeat(auto-fill, minmax(132px, 1fr))",
												md: "repeat(auto-fill, minmax(146px, 1fr))",
											},
											gap: 0.65,
											alignContent: "start",
										}}
									>
										{sortedInfra.map((infra: any) => {
											const currentCount =
												activeData.infrastructure.find(
													(i: any) => i.buildingTicker === infra.ticker,
												)?.amount || 0;
											const compCount = comparisonData
												? comparisonData.infrastructure?.find(
														(ci: any) => ci.buildingTicker === infra.ticker,
													)?.amount || 0
												: null;
											const benefits: string[] = [];
											if (infra.supply)
												Object.entries(infra.supply).forEach(([k, v]) =>
													benefits.push(`+${v as number} ${k.slice(0, 3)}`),
												);
											const sCap =
												STORAGE_BUILDING_CAPACITIES[
													String(infra.ticker || "").toUpperCase()
												];
											const sW =
												sCap?.weight ?? Number(infra.storageWeight) ?? 0;
											const sV =
												sCap?.volume ?? Number(infra.storageVolume) ?? 0;
											if (sW > 0 || sV > 0) {
												const fmtK = (n: number) =>
													n >= 1000 ? `${+(n / 1000).toFixed(1)}k` : String(n);
												benefits.push(
													sW === sV
														? `+${fmtK(sW)}t/m³`
														: `+${fmtK(sW)}t · ${fmtK(sV)}m³`,
												);
											}
											return (
												<Box
													key={infra.ticker}
													sx={{
														p: 0.7,
														px: 0.85,
														borderRadius: "8px",
														border: "1px solid",
														borderColor:
															compCount !== null && compCount !== currentCount
																? "warning.main"
																: currentCount > 0
																	? "primary.main"
																	: "rgba(123, 104, 238, 0.16)",
														bgcolor:
															compCount !== null && compCount !== currentCount
																? alpha(theme.palette.warning.main, 0.1)
																: currentCount > 0
																	? alpha(theme.palette.primary.main, 0.12)
																	: "rgba(16, 16, 32, 0.38)",
														display: "flex",
														flexDirection: "column",
														gap: 0.4,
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
															sx={{
																fontWeight: 800,
																fontSize: "clamp(0.8rem, 0.86vw, 0.9rem)",
															}}
														>
															{infra.ticker}
														</Typography>
														<Typography
															variant="caption"
															color="text.secondary"
															sx={{
																fontSize: "clamp(0.68rem, 0.74vw, 0.78rem)",
															}}
															noWrap
														>
															{benefits.join(" ")}
														</Typography>
													</Box>
													<Box
														sx={{
															display: "flex",
															alignItems: "center",
															justifyContent: "space-between",
															gap: 0.4,
														}}
													>
														<Typography
															sx={{
																fontWeight: 700,
																fontSize: "clamp(0.74rem, 0.8vw, 0.84rem)",
																fontVariantNumeric: "tabular-nums",
																color:
																	currentCount > 0
																		? "success.main"
																		: "text.secondary",
															}}
														>
															$
															{formatCurrency(
																getBuildingCost(infra.ticker) *
																	(currentCount > 0 ? currentCount : 1),
															)}
															{currentCount === 0 ? "/ea" : ""}
														</Typography>
														<Box
															sx={{
																display: "flex",
																alignItems: "center",
																border: "1px solid rgba(123, 104, 238, 0.25)",
																borderRadius: "5px",
																bgcolor: "rgba(11, 11, 30, 0.65)",
																opacity: readOnly ? 0.6 : 1,
															}}
														>
															<IconButton
																size="small"
																sx={{ p: 0.1 }}
																disabled={readOnly || currentCount <= 0}
																onClick={() =>
																	handleAdjustInfra(infra.ticker, -1)
																}
															>
																<RemoveIcon sx={{ fontSize: 12 }} />
															</IconButton>
															<Typography
																sx={{
																	minWidth: 18,
																	textAlign: "center",
																	fontWeight: 700,
																	fontSize: "0.75rem",
																	fontVariantNumeric: "tabular-nums",
																}}
															>
																{currentCount}
																{compCount !== null &&
																compCount !== currentCount
																	? `→${compCount}`
																	: ""}
															</Typography>
															<IconButton
																size="small"
																sx={{ p: 0.1 }}
																disabled={readOnly}
																onClick={() =>
																	handleAdjustInfra(infra.ticker, 1)
																}
															>
																<AddIcon sx={{ fontSize: 12 }} />
															</IconButton>
														</Box>
													</Box>
												</Box>
											);
										})}
									</Box>
								) : (
									(() => {
										const envTickers = new Set([
											"MCG",
											"AEF",
											"INS",
											"TSH",
											"SEA",
											"HSE",
											"MGC",
											"BL",
										]);
										let bldCost = 0;
										let envCost = 0;
										let totalVol = 0;
										let totalWgt = 0;
										const rows = Object.entries(buildMaterials || {})
											.map(([ticker, amt]) => {
												const qty = Number(amt) || 0;
												const unit = getPrice(ticker);
												const cost = qty * unit;
												const props = getMatProps
													? getMatProps(ticker)
													: { weight: 0.5, volume: 0.5 };
												const vol = qty * (props.volume || 0.5);
												const wgt = qty * (props.weight || 0.5);
												const isEnv = envTickers.has(ticker);
												if (isEnv) envCost += cost;
												else bldCost += cost;
												totalVol += vol;
												totalWgt += wgt;
												return { ticker, qty, unit, cost, vol, wgt, isEnv };
											})
											.sort((a, b) => b.cost - a.cost);
										return rows.length === 0 ? (
											<Typography
												variant="caption"
												color="text.secondary"
												sx={{ display: "block", py: 2, textAlign: "center" }}
											>
												Add buildings or infrastructure to calculate
												construction materials.
											</Typography>
										) : (
											<>
												<Box
													sx={{
														display: "flex",
														justifyContent: "space-between",
														alignItems: "center",
														flexWrap: "wrap",
														gap: 0.6,
														mb: 0.75,
														p: 0.65,
														borderRadius: "6px",
														bgcolor: "rgba(11, 11, 30, 0.5)",
														border: "1px solid rgba(123, 104, 238, 0.16)",
													}}
												>
													<Box
														sx={{
															display: "flex",
															gap: 0.65,
															flexWrap: "wrap",
															alignItems: "center",
														}}
													>
														<Tooltip title="Building & infrastructure construction materials">
															<Chip
																size="small"
																label={`Buildings: $${formatCurrency(bldCost)}`}
																sx={{
																	height: 22,
																	fontSize: "0.72rem",
																	fontWeight: 700,
																}}
															/>
														</Tooltip>
														<Tooltip title="Planetary environment & surface materials (MCG, AEF, INS, etc.)">
															<Chip
																size="small"
																color="info"
																variant="outlined"
																label={`Environment: $${formatCurrency(envCost)}`}
																sx={{
																	height: 22,
																	fontSize: "0.72rem",
																	fontWeight: 700,
																}}
															/>
														</Tooltip>
														<Typography
															variant="caption"
															color="text.secondary"
															sx={{
																fontSize: "0.74rem",
																fontVariantNumeric: "tabular-nums",
															}}
														>
															{totalVol.toFixed(1)}m³ · {totalWgt.toFixed(1)}t
														</Typography>
													</Box>
													<Button
														size="small"
														variant="outlined"
														color={
															copiedTag === "capex" ? "success" : "primary"
														}
														onClick={() =>
															handleCopyXit(
																"capex",
																`${planName} CapEx`,
																buildMaterials,
															)
														}
														sx={{
															height: 24,
															fontSize: "0.72rem",
															whiteSpace: "nowrap",
														}}
													>
														{copiedTag === "capex"
															? "Copied!"
															: "Export CapEx XIT"}
													</Button>
												</Box>
												<Table size="small" sx={{ "& th, & td": { px: 0.6 } }}>
													<TableHead>
														<TableRow>
															<TableCell
																sx={{
																	py: 0.45,
																	fontSize: "0.74rem",
																	fontWeight: 700,
																}}
															>
																Ticker
															</TableCell>
															<TableCell
																align="right"
																sx={{
																	py: 0.45,
																	fontSize: "0.74rem",
																	fontWeight: 700,
																}}
															>
																Qty
															</TableCell>
															<TableCell
																align="right"
																sx={{
																	py: 0.45,
																	fontSize: "0.74rem",
																	fontWeight: 700,
																}}
															>
																Vol
															</TableCell>
															<TableCell
																align="right"
																sx={{
																	py: 0.45,
																	fontSize: "0.74rem",
																	fontWeight: 700,
																}}
															>
																Total
															</TableCell>
														</TableRow>
													</TableHead>
													<TableBody>
														{rows.map((r) => (
															<TableRow key={r.ticker} hover>
																<TableCell
																	sx={{
																		py: 0.45,
																		fontWeight: 700,
																		fontSize: "0.78rem",
																	}}
																>
																	<Box
																		sx={{
																			display: "flex",
																			alignItems: "center",
																			gap: 0.4,
																		}}
																	>
																		<MaterialBadge ticker={r.ticker} />
																		{r.isEnv && (
																			<Tooltip title="Planetary environment material">
																				<Chip
																					size="small"
																					label="Env"
																					color="info"
																					variant="outlined"
																					sx={{
																						height: 16,
																						fontSize: "0.58rem",
																						"& .MuiChip-label": { px: 0.4 },
																					}}
																				/>
																			</Tooltip>
																		)}
																	</Box>
																</TableCell>
																<TableCell
																	align="right"
																	sx={{
																		py: 0.45,
																		fontSize: "0.78rem",
																		fontVariantNumeric: "tabular-nums",
																	}}
																>
																	{r.qty}
																</TableCell>
																<TableCell
																	align="right"
																	sx={{
																		py: 0.45,
																		fontSize: "0.74rem",
																		fontVariantNumeric: "tabular-nums",
																		color: "text.secondary",
																	}}
																>
																	{r.vol.toFixed(1)}m³
																</TableCell>
																<TableCell
																	align="right"
																	sx={{
																		py: 0.45,
																		fontWeight: 700,
																		fontSize: "0.78rem",
																		fontVariantNumeric: "tabular-nums",
																		color: "info.main",
																	}}
																>
																	${formatCurrency(r.cost)}
																</TableCell>
															</TableRow>
														))}
													</TableBody>
												</Table>
											</>
										);
									})()
								)
							) : materialIOList.length === 0 ? (
								<Typography
									variant="caption"
									color="text.secondary"
									sx={{ display: "block", py: 3, textAlign: "center" }}
								>
									No active production flows yet.
								</Typography>
							) : (isCompactScreen ? unifiedTab : ioTab) === "io" ? (
								<Table size="small" stickyHeader>
									<TableHead>
										<TableRow>
											<TableCell
												sx={{
													py: 0.6,
													px: 1,
													fontSize: "clamp(0.86rem, 0.92vw, 0.96rem)",
													fontWeight: 700,
													whiteSpace: "nowrap",
													bgcolor: "rgba(16, 16, 34, 0.95)",
												}}
											>
												Ticker
											</TableCell>
											<TableCell
												align="right"
												sx={{
													py: 0.55,
													px: 1,
													fontSize: "clamp(0.86rem, 0.92vw, 0.96rem)",
													fontWeight: 700,
													whiteSpace: "nowrap",
													bgcolor: "rgba(16, 16, 34, 0.95)",
												}}
											>
												P / C
											</TableCell>
											<TableCell
												align="right"
												sx={{
													py: 0.55,
													px: 1,
													fontSize: "clamp(0.86rem, 0.92vw, 0.96rem)",
													fontWeight: 700,
													whiteSpace: "nowrap",
													bgcolor: "rgba(16, 16, 34, 0.95)",
												}}
											>
												Net Δ
											</TableCell>
											<TableCell
												align="right"
												sx={{
													py: 0.55,
													px: 1,
													fontSize: "clamp(0.86rem, 0.92vw, 0.96rem)",
													fontWeight: 700,
													whiteSpace: "nowrap",
													bgcolor: "rgba(16, 16, 34, 0.95)",
												}}
											>
												{ioDisplayMode === "profit" ? "$/u · $/d" : "Action"}
											</TableCell>
										</TableRow>
									</TableHead>
									<TableBody>
										{materialIOList.map((row) => {
											const stored = storageStockMap[row.ticker] || 0;
											const burnDays =
												row.delta < -0.001 && stored > 0
													? stored / Math.abs(row.delta)
													: null;
											return (
												<TableRow key={row.ticker} hover>
													<TableCell
														sx={{
															py: 0.5,
															px: 1,
															fontWeight: 700,
															fontSize: "clamp(0.9rem, 0.96vw, 1rem)",
														}}
													>
														<Box
															sx={{
																display: "flex",
																alignItems: "center",
																gap: 0.45,
															}}
														>
															<Box
																sx={{
																	display: "inline-flex",
																	transform: "scale(0.9)",
																	transformOrigin: "left center",
																	mr: -0.5,
																}}
															>
																<MaterialBadge ticker={row.ticker} />
															</Box>
															{burnDays !== null && (
																<Tooltip
																	title={`Storage: ${stored} (~${burnDays.toFixed(1)}d)`}
																>
																	<Chip
																		size="small"
																		label={`${burnDays.toFixed(1)}d`}
																		color={
																			burnDays < 3
																				? "error"
																				: burnDays < 7
																					? "warning"
																					: "success"
																		}
																		variant="outlined"
																		sx={{
																			height: 18,
																			fontSize: "0.74rem",
																			"& .MuiChip-label": { px: 0.45 },
																		}}
																	/>
																</Tooltip>
															)}
															{row.delta < -0.001 &&
																onSetInputSourcing &&
																(() => {
																	const isCx =
																		inputSourcingRules?.[row.ticker] ===
																		"cx_buy";
																	const cov = empireInputCoverage?.[row.ticker];
																	return (
																		<>
																			<Tooltip
																				title={
																					isCx
																						? "Buying from CX (saved in DB · click to require internal plan)"
																						: "Must be produced internally (saved in DB · click to mark Buy CX)"
																				}
																			>
																				<Chip
																					size="small"
																					label={isCx ? "CX" : "PLAN"}
																					color={isCx ? "info" : "warning"}
																					variant={isCx ? "filled" : "outlined"}
																					onClick={() =>
																						onSetInputSourcing(
																							row.ticker,
																							isCx ? "produce" : "cx_buy",
																						)
																					}
																					sx={{
																						height: 18,
																						fontSize: "0.62rem",
																						fontWeight: 800,
																						cursor: "pointer",
																						"& .MuiChip-label": { px: 0.5 },
																					}}
																				/>
																			</Tooltip>
																			{!isCx && cov && (
																				<Tooltip
																					title={
																						cov.status === "full"
																							? `Fully covered by empire production (${cov.allocated.toFixed(0)}/${cov.needed.toFixed(0)}/d)`
																							: cov.status === "partial"
																								? `Empire produces ${cov.totalEmpireProduced.toFixed(0)}/d total — this base gets ${cov.allocated.toFixed(0)}/${cov.needed.toFixed(0)}/d by priority (${cov.short.toFixed(0)}/d short)`
																								: `No base in this empire produces ${row.ticker} yet`
																					}
																				>
																					<Chip
																						size="small"
																						label={
																							cov.status === "full"
																								? "FULL"
																								: cov.status === "partial"
																									? `${Math.round(cov.allocated)}/${Math.round(cov.needed)}`
																									: "NO PROD"
																						}
																						color={
																							cov.status === "full"
																								? "success"
																								: cov.status === "partial"
																									? "warning"
																									: "error"
																						}
																						variant="outlined"
																						sx={{
																							height: 18,
																							fontSize: "0.6rem",
																							fontWeight: 700,
																							"& .MuiChip-label": { px: 0.45 },
																						}}
																					/>
																				</Tooltip>
																			)}
																		</>
																	);
																})()}
														</Box>
													</TableCell>
													<TableCell
														align="right"
														sx={{
															py: 0.45,
															px: 1,
															fontVariantNumeric: "tabular-nums",
															whiteSpace: "nowrap",
														}}
													>
														<Box
															sx={{
																display: "flex",
																flexDirection: "column",
																alignItems: "flex-end",
																lineHeight: 1.2,
															}}
														>
															<Typography
																variant="caption"
																sx={{
																	fontSize: "0.8rem",
																	color: "success.main",
																	fontVariantNumeric: "tabular-nums",
																}}
															>
																+{(row.prod * simDays).toFixed(1)}
															</Typography>
															<Typography
																variant="caption"
																sx={{
																	fontSize: "0.8rem",
																	color: "text.secondary",
																	fontVariantNumeric: "tabular-nums",
																}}
															>
																-{(row.cons * simDays).toFixed(1)}
															</Typography>
														</Box>
													</TableCell>
													<TableCell
														align="right"
														sx={{
															py: 0.5,
															px: 1,
															fontWeight: 700,
															fontSize: "clamp(0.9rem, 0.96vw, 1rem)",
															fontVariantNumeric: "tabular-nums",
															whiteSpace: "nowrap",
															color:
																row.delta >= 0
																	? "success.main"
																	: "warning.main",
														}}
													>
														{row.delta >= 0 ? "+" : ""}
														{(row.delta * simDays).toFixed(2)}
														{comparisonMetrics?.materialIO?.[row.ticker] &&
															Math.abs(
																(comparisonMetrics.materialIO[row.ticker]
																	.delta || 0) - row.delta,
															) > 0.05 && (
																<Box
																	component="span"
																	sx={{
																		color: "warning.main",
																		ml: 0.5,
																		fontSize: "0.84rem",
																	}}
																>
																	→{" "}
																	{comparisonMetrics.materialIO[row.ticker]
																		.delta >= 0
																		? "+"
																		: ""}
																	{(
																		comparisonMetrics.materialIO[row.ticker]
																			.delta * simDays
																	).toFixed(1)}
																</Box>
															)}
													</TableCell>
													<TableCell
														align="right"
														sx={{ py: 0.45, px: 1, whiteSpace: "nowrap" }}
													>
														{ioDisplayMode === "profit" ? (
															<Box
																sx={{
																	display: "flex",
																	flexDirection: "column",
																	alignItems: "flex-end",
																	lineHeight: 1.2,
																}}
															>
																<Typography
																	variant="caption"
																	sx={{
																		fontSize: "0.78rem",
																		color: "text.secondary",
																		fontVariantNumeric: "tabular-nums",
																	}}
																>
																	${formatCurrency(row.price)}/u
																</Typography>
																<Typography
																	variant="caption"
																	sx={{
																		fontWeight: 700,
																		fontSize: "0.86rem",
																		fontVariantNumeric: "tabular-nums",
																		color:
																			row.profit >= 0
																				? "success.main"
																				: "error.main",
																	}}
																>
																	{row.profit >= 0 ? "+" : "-"}$
																	{formatCurrency(
																		Math.abs(row.profit * simDays),
																	)}
																</Typography>
															</Box>
														) : (
															<Chip
																size="small"
																label={row.delta >= 0 ? "EXPORT" : "IMPORT"}
																color={row.delta >= 0 ? "success" : "warning"}
																variant="outlined"
																sx={{ height: 20, fontSize: "0.74rem" }}
															/>
														)}
													</TableCell>
												</TableRow>
											);
										})}
									</TableBody>
								</Table>
							) : (isCompactScreen ? unifiedTab : ioTab) === "shipping" ? (
								(() => {
									let impVol = 0;
									let impWgt = 0;
									let expVol = 0;
									let expWgt = 0;
									materialIOList.forEach((r) => {
										const props = getMatProps
											? getMatProps(r.ticker)
											: { weight: 0.5, volume: 0.5 };
										const vol = Math.abs(r.delta) * (props.volume || 0.5);
										const wgt = Math.abs(r.delta) * (props.weight || 0.5);
										if (r.delta < -0.0001) {
											impVol += vol;
											impWgt += wgt;
										} else if (r.delta > 0.0001) {
											expVol += vol;
											expWgt += wgt;
										}
									});

									const stoImpDays =
										impVol > 0 || impWgt > 0
											? Math.min(
													impVol > 0 ? storageMaxVolume / impVol : Infinity,
													impWgt > 0 ? storageMaxWeight / impWgt : Infinity,
												)
											: Infinity;
									const stoExpDays =
										expVol > 0 || expWgt > 0
											? Math.min(
													expVol > 0 ? storageMaxVolume / expVol : Infinity,
													expWgt > 0 ? storageMaxWeight / expWgt : Infinity,
												)
											: Infinity;
									const storageMaxDays = Math.min(stoImpDays, stoExpDays);

									const maxDailyVol = Math.max(impVol, expVol);
									const maxDailyWgt = Math.max(impWgt, expWgt);
									const hasTraffic = maxDailyVol > 0 || maxDailyWgt > 0;

									let baseProfile = "Balanced base";
									let recLabel = "1k / 1k";
									if (!hasTraffic) {
										baseProfile = "Idle base";
										recLabel = "None";
									} else if (maxDailyWgt > maxDailyVol * 1.35) {
										baseProfile = "Weight-heavy base";
										recLabel =
											maxDailyWgt * 3 <= 500 && maxDailyVol * 3 <= 500
												? "500 / 500"
												: "1k / 3k";
									} else if (maxDailyVol > maxDailyWgt * 1.35) {
										baseProfile = "Volume-heavy base";
										recLabel =
											maxDailyVol * 3 <= 500 && maxDailyWgt * 3 <= 500
												? "500 / 500"
												: "3k / 1k";
									} else if (Math.max(maxDailyVol, maxDailyWgt) * 3 <= 500) {
										baseProfile = "Light base";
										recLabel = "500 / 500";
									} else if (Math.max(maxDailyVol, maxDailyWgt) * 2 <= 1000) {
										baseProfile = "Balanced base";
										recLabel = "1k / 1k";
									} else if (Math.max(maxDailyVol, maxDailyWgt) * 1.5 <= 2000) {
										baseProfile = "Balanced base";
										recLabel = "2k / 2k";
									} else {
										baseProfile = "High-volume base";
										recLabel = "5k / 5k";
									}

									const shipRows = [
										{ label: "500 / 500", v: 500, w: 500 },
										{ label: "1k / 1k", v: 1000, w: 1000 },
										{ label: "2k / 2k", v: 2000, w: 2000 },
										{ label: "1k / 3k", v: 1000, w: 3000 },
										{ label: "3k / 1k", v: 3000, w: 1000 },
										{ label: "5k / 5k", v: 5000, w: 5000 },
										{
											label: "Custom",
											v: Math.max(1, shipVol),
											w: Math.max(1, shipWgt),
											isCustom: true,
										},
									];

									let fleetVol = 0;
									let fleetWgt = 0;
									let fleetCountTotal = 0;
									shipRows.forEach((r) => {
										const cnt = fleetCounts[r.label] || 0;
										if (cnt > 0) {
											fleetVol += cnt * r.v;
											fleetWgt += cnt * r.w;
											fleetCountTotal += cnt;
										}
									});
									const fleetTripsDay =
										fleetCountTotal > 0
											? Math.max(
													Math.max(
														impVol / Math.max(1, fleetVol),
														impWgt / Math.max(1, fleetWgt),
													),
													Math.max(
														expVol / Math.max(1, fleetVol),
														expWgt / Math.max(1, fleetWgt),
													),
												)
											: 0;
									const fleetIntervalDays =
										fleetTripsDay > 0 ? 1 / fleetTripsDay : Infinity;
									const fleetStatus =
										fleetCountTotal === 0
											? null
											: !hasTraffic
												? { label: "Idle", color: "default" as const }
												: fleetIntervalDays < 1
													? { label: "Tight (<1d)", color: "warning" as const }
													: fleetIntervalDays > 7
														? {
																label: "Over-engineered (>7d)",
																color: "info" as const,
															}
														: { label: "Optimal", color: "success" as const };

									return (
										<Box
											sx={{
												display: "flex",
												flexDirection: "column",
												gap: 0.75,
											}}
										>
											<Box
												sx={{
													px: 1,
													py: 0.55,
													borderRadius: "8px",
													bgcolor: "rgba(41, 182, 246, 0.08)",
													border: "1px solid rgba(41, 182, 246, 0.2)",
													display: "flex",
													justifyContent: "space-between",
													alignItems: "center",
													flexWrap: "wrap",
													gap: 0.5,
												}}
											>
												<Typography
													sx={{
														fontSize: "0.76rem",
														fontWeight: 700,
														color: "info.main",
													}}
												>
													{baseProfile} · Recommended: {recLabel}
												</Typography>
												<Typography
													variant="caption"
													color="text.secondary"
													sx={{
														fontSize: "0.7rem",
														fontVariantNumeric: "tabular-nums",
													}}
												>
													Storage Cap:{" "}
													{storageMaxDays === Infinity
														? "∞"
														: `${storageMaxDays.toFixed(1)}d`}
												</Typography>
											</Box>

											<Table size="small">
												<TableHead>
													<TableRow>
														<TableCell
															sx={{
																py: 0.45,
																px: 0.65,
																fontSize: "0.78rem",
																fontWeight: 700,
															}}
														>
															Cargo (m³ / t)
														</TableCell>
														<TableCell
															align="right"
															sx={{
																py: 0.45,
																px: 0.65,
																fontSize: "0.78rem",
																fontWeight: 700,
															}}
														>
															Ship Interval
														</TableCell>
														<TableCell
															align="right"
															sx={{
																py: 0.45,
																px: 0.65,
																fontSize: "0.78rem",
																fontWeight: 700,
															}}
														>
															Trips/wk
														</TableCell>
														<TableCell
															align="right"
															sx={{
																py: 0.45,
																px: 0.65,
																fontSize: "0.78rem",
																fontWeight: 700,
															}}
														>
															Fleet
														</TableCell>
													</TableRow>
												</TableHead>
												<TableBody>
													{shipRows.map((row) => {
														const impTripsDay = Math.max(
															impVol / row.v,
															impWgt / row.w,
														);
														const expTripsDay = Math.max(
															expVol / row.v,
															expWgt / row.w,
														);
														const maxTripsDay = Math.max(
															impTripsDay,
															expTripsDay,
														);
														const shipMaxDays =
															maxTripsDay > 0 ? 1 / maxTripsDay : Infinity;
														const isRec =
															!row.isCustom && row.label === recLabel;
														const cnt = fleetCounts[row.label] || 0;
														return (
															<TableRow
																key={row.label}
																hover
																sx={{
																	bgcolor: isRec
																		? "rgba(76, 175, 80, 0.08)"
																		: undefined,
																}}
															>
																<TableCell
																	sx={{
																		py: 0.35,
																		px: 0.6,
																		fontSize: "0.75rem",
																		fontWeight: 700,
																	}}
																>
																	{row.isCustom ? (
																		<Box
																			sx={{
																				display: "flex",
																				alignItems: "center",
																				gap: 0.4,
																			}}
																		>
																			<input
																				type="number"
																				value={shipVol}
																				onChange={(e) =>
																					setShipVol(
																						Math.max(
																							1,
																							parseInt(e.target.value) || 1,
																						),
																					)
																				}
																				style={{
																					width: 48,
																					background: "rgba(11,11,30,0.7)",
																					border:
																						"1px solid rgba(255,255,255,0.16)",
																					borderRadius: 4,
																					color: "inherit",
																					padding: "2px 4px",
																					fontSize: "0.72rem",
																					textAlign: "right",
																				}}
																			/>
																			<Typography
																				variant="caption"
																				color="text.secondary"
																			>
																				/
																			</Typography>
																			<input
																				type="number"
																				value={shipWgt}
																				onChange={(e) =>
																					setShipWgt(
																						Math.max(
																							1,
																							parseInt(e.target.value) || 1,
																						),
																					)
																				}
																				style={{
																					width: 48,
																					background: "rgba(11,11,30,0.7)",
																					border:
																						"1px solid rgba(255,255,255,0.16)",
																					borderRadius: 4,
																					color: "inherit",
																					padding: "2px 4px",
																					fontSize: "0.72rem",
																					textAlign: "right",
																				}}
																			/>
																		</Box>
																	) : (
																		<Box
																			sx={{
																				display: "flex",
																				alignItems: "center",
																				gap: 0.5,
																			}}
																		>
																			<span>{row.label}</span>
																			{isRec && (
																				<Chip
																					size="small"
																					label="Best"
																					color="success"
																					sx={{
																						height: 16,
																						fontSize: "0.58rem",
																						fontWeight: 800,
																						"& .MuiChip-label": { px: 0.5 },
																					}}
																				/>
																			)}
																		</Box>
																	)}
																</TableCell>
																<TableCell
																	align="right"
																	sx={{
																		py: 0.35,
																		px: 0.6,
																		fontSize: "0.75rem",
																		fontWeight: 700,
																		fontVariantNumeric: "tabular-nums",
																		color: "info.main",
																	}}
																>
																	{shipMaxDays === Infinity
																		? "—"
																		: `Every ${shipMaxDays.toFixed(1)}d`}
																</TableCell>
																<TableCell
																	align="right"
																	sx={{
																		py: 0.35,
																		px: 0.6,
																		fontSize: "0.74rem",
																		fontVariantNumeric: "tabular-nums",
																	}}
																>
																	{maxTripsDay > 0
																		? (7 * maxTripsDay).toFixed(1)
																		: "0"}
																</TableCell>
																<TableCell
																	align="right"
																	sx={{ py: 0.35, px: 0.6 }}
																>
																	<Box
																		sx={{
																			display: "inline-flex",
																			alignItems: "center",
																			border:
																				"1px solid rgba(255,255,255,0.12)",
																			borderRadius: "4px",
																			bgcolor: "rgba(11,11,30,0.6)",
																		}}
																	>
																		<IconButton
																			size="small"
																			sx={{ p: 0.1 }}
																			disabled={cnt <= 0}
																			onClick={() =>
																				setFleetCounts((p) => ({
																					...p,
																					[row.label]: Math.max(
																						0,
																						(p[row.label] || 0) - 1,
																					),
																				}))
																			}
																		>
																			<RemoveIcon sx={{ fontSize: 11 }} />
																		</IconButton>
																		<Typography
																			sx={{
																				minWidth: 16,
																				textAlign: "center",
																				fontSize: "0.72rem",
																				fontWeight: 700,
																				fontVariantNumeric: "tabular-nums",
																			}}
																		>
																			{cnt}
																		</Typography>
																		<IconButton
																			size="small"
																			sx={{ p: 0.1 }}
																			onClick={() =>
																				setFleetCounts((p) => ({
																					...p,
																					[row.label]: (p[row.label] || 0) + 1,
																				}))
																			}
																		>
																			<AddIcon sx={{ fontSize: 11 }} />
																		</IconButton>
																	</Box>
																</TableCell>
															</TableRow>
														);
													})}
												</TableBody>
											</Table>

											{fleetCountTotal > 0 && (
												<Box
													sx={{
														px: 1,
														py: 0.6,
														borderRadius: "8px",
														bgcolor: "rgba(18, 18, 38, 0.6)",
														border: "1px solid rgba(255,255,255,0.08)",
														display: "flex",
														justifyContent: "space-between",
														alignItems: "center",
														flexWrap: "wrap",
														gap: 0.5,
													}}
												>
													<Typography
														variant="caption"
														sx={{
															fontSize: "0.74rem",
															fontVariantNumeric: "tabular-nums",
														}}
													>
														Fleet ({fleetCountTotal}×):{" "}
														<strong>
															{fleetVol}m³ / {fleetWgt}t
														</strong>{" "}
														·{" "}
														{fleetIntervalDays === Infinity
															? "Idle"
															: `Every ${fleetIntervalDays.toFixed(1)}d`}
													</Typography>
													{fleetStatus && (
														<Chip
															size="small"
															label={fleetStatus.label}
															color={fleetStatus.color}
															variant="outlined"
															sx={{
																height: 18,
																fontSize: "0.64rem",
																fontWeight: 700,
															}}
														/>
													)}
												</Box>
											)}
										</Box>
									);
								})()
							) : (
								<>
									<Box
										sx={{
											display: "flex",
											justifyContent: "flex-end",
											mb: 0.65,
										}}
									>
										<Button
											size="small"
											variant="outlined"
											color={copiedTag === "supply" ? "success" : "primary"}
											onClick={() => {
												const reqs: Record<string, number> = {};
												materialIOList.forEach((r) => {
													if (r.delta < -0.001) {
														reqs[r.ticker] = Math.ceil(
															Math.abs(r.delta) * supplyDays,
														);
													}
												});
												handleCopyXit(
													"supply",
													`${planName} ${supplyDays}d`,
													reqs,
												);
											}}
											sx={{ height: 22, fontSize: "0.68rem" }}
										>
											{copiedTag === "supply"
												? "Copied XIT!"
												: `Export ${supplyDays}d Imports XIT`}
										</Button>
									</Box>
									<Table size="small">
										<TableHead>
											<TableRow>
												<TableCell
													sx={{ py: 0.4, px: 0.6, fontSize: "0.68rem" }}
												>
													Mat ({supplyDays}d)
												</TableCell>
												<TableCell
													align="right"
													sx={{ py: 0.4, px: 0.6, fontSize: "0.68rem" }}
												>
													Need / Out
												</TableCell>
												<TableCell
													align="right"
													sx={{ py: 0.4, px: 0.6, fontSize: "0.68rem" }}
												>
													Est. Value
												</TableCell>
											</TableRow>
										</TableHead>
										<TableBody>
											{materialIOList.map((row) => {
												const totalAmt = row.delta * supplyDays;
												const totalVal = row.profit * supplyDays;
												return (
													<TableRow key={row.ticker} hover>
														<TableCell
															sx={{
																py: 0.35,
																px: 0.6,
																fontWeight: 700,
																fontSize: "0.73rem",
															}}
														>
															<Box
																sx={{
																	display: "inline-flex",
																	transform: "scale(0.75)",
																	transformOrigin: "left center",
																	mr: -1,
																}}
															>
																<MaterialBadge ticker={row.ticker} />
															</Box>
														</TableCell>
														<TableCell
															align="right"
															sx={{
																py: 0.35,
																px: 0.6,
																fontWeight: 700,
																fontSize: "0.72rem",
																color:
																	totalAmt >= 0
																		? "success.main"
																		: "warning.main",
															}}
														>
															{totalAmt >= 0 ? "+" : ""}
															{Math.round(totalAmt)}
														</TableCell>
														<TableCell
															align="right"
															sx={{
																py: 0.35,
																px: 0.6,
																fontWeight: 700,
																fontSize: "0.72rem",
																color:
																	totalVal >= 0 ? "success.main" : "error.main",
															}}
														>
															{totalVal >= 0 ? "+" : "-"}$
															{formatCurrency(Math.abs(totalVal))}
														</TableCell>
													</TableRow>
												);
											})}
										</TableBody>
									</Table>
								</>
							)}
							{ioTab === "io" &&
								(() => {
									const simRev = materialIOList.reduce(
										(acc, r) => acc + (r.profit > 0 ? r.profit * simDays : 0),
										0,
									);
									const simExp = materialIOList.reduce(
										(acc, r) =>
											acc + (r.profit < 0 ? Math.abs(r.profit) * simDays : 0),
										0,
									);
									const simNet = totalDailyProfit * simDays;
									return (
										<Box
											sx={{
												mt: 0.75,
												pt: 0.65,
												borderTop: "1px solid rgba(123, 104, 238, 0.16)",
												display: "flex",
												justifyContent: "space-between",
												alignItems: "center",
												flexWrap: "wrap",
												gap: 0.75,
											}}
										>
											<Box
												sx={{
													display: "flex",
													alignItems: "center",
													gap: 0.45,
												}}
											>
												<Typography
													variant="caption"
													color="text.secondary"
													sx={{ fontSize: "0.66rem", fontWeight: 700 }}
												>
													Sim:
												</Typography>
												<Box
													component="input"
													type="number"
													min={1}
													value={simDays}
													onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
														setSimDays(Math.max(1, Number(e.target.value) || 1))
													}
													sx={{
														width: 38,
														height: 20,
														px: 0.4,
														fontSize: "0.68rem",
														fontWeight: 700,
														textAlign: "center",
														color: "text.primary",
														bgcolor: "rgba(11, 11, 30, 0.75)",
														border: "1px solid rgba(123, 104, 238, 0.35)",
														borderRadius: "4px",
														outline: "none",
														"&:focus": { borderColor: "primary.main" },
													}}
												/>
												<Typography
													variant="caption"
													color="text.secondary"
													sx={{ fontSize: "0.66rem" }}
												>
													d
												</Typography>
											</Box>
											<Box
												sx={{
													display: "flex",
													alignItems: "center",
													gap: 0.75,
													flexWrap: "wrap",
												}}
											>
												<Typography
													variant="caption"
													sx={{
														fontSize: "0.7rem",
														color: "success.main",
														fontWeight: 700,
													}}
												>
													Rev ${formatCurrency(simRev)}
												</Typography>
												<Typography
													variant="caption"
													color="text.secondary"
													sx={{ fontSize: "0.68rem" }}
												>
													|
												</Typography>
												<Typography
													variant="caption"
													sx={{
														fontSize: "0.7rem",
														color: "error.main",
														fontWeight: 700,
													}}
												>
													Exp ${formatCurrency(simExp)}
												</Typography>
												<Typography
													variant="caption"
													color="text.secondary"
													sx={{ fontSize: "0.68rem" }}
												>
													|
												</Typography>
												<Typography
													variant="caption"
													sx={{
														fontSize: "0.72rem",
														fontWeight: 800,
														color: simNet >= 0 ? "success.main" : "error.main",
													}}
												>
													Net {simNet >= 0 ? "+" : "-"}$
													{formatCurrency(Math.abs(simNet))}
												</Typography>
											</Box>
										</Box>
									);
								})()}
						</Box>
					</Card>

					{/* BOTTOM RIGHT: HABS & CAPEX (hidden on compact screens since merged into top-right tabs) */}
					{!isCompactScreen && (
						<Card
							sx={{
								display: "flex",
								flexDirection: "column",
								flex: 0.9,
								minWidth: 0,
								minHeight: { xs: "auto", sm: 0 },
								overflow: { xs: "visible", sm: "hidden" },
							}}
						>
							<Box sx={{ ...sectionHeaderSx, flexWrap: "wrap" }}>
								<Tabs
									value={midTab}
									onChange={(_, v) => setMidTab(v)}
									sx={{
										minHeight: 26,
										"& .MuiTab-root": {
											minHeight: 26,
											fontSize: "0.72rem",
											fontWeight: 700,
											px: 1,
											py: 0.2,
										},
									}}
								>
									<Tab value="habs" label="Habs & Storage" />
									<Tab
										value="capex"
										label={`CapEx ($${formatCurrency(totalCapEx)})`}
									/>
								</Tabs>
								{midTab === "habs" && onAutoManageHabitation && (
									<Box
										sx={{
											display: "flex",
											gap: 0.5,
											alignItems: "center",
											opacity: readOnly ? 0.55 : 1,
										}}
									>
										<ToggleButtonGroup
											size="small"
											disabled={readOnly}
											value={autoHabStrategy}
											exclusive
											onChange={(_, v) =>
												!readOnly && v && onChangeAutoHabStrategy?.(v)
											}
											sx={{
												"& .MuiToggleButton-root": {
													py: 0.1,
													px: 0.6,
													fontSize: "0.64rem",
												},
											}}
										>
											<ToggleButton value="area">Min Area</ToggleButton>
											<ToggleButton value="cost">Min Cost</ToggleButton>
										</ToggleButtonGroup>
										<FormControlLabel
											sx={{ mr: 0, ml: 0.25 }}
											control={
												<Switch
													size="small"
													disabled={readOnly}
													checked={autoHabEnabled}
													onChange={(e) =>
														!readOnly && onToggleAutoHab?.(e.target.checked)
													}
												/>
											}
											label={
												<Typography
													variant="caption"
													color="text.secondary"
													sx={{ fontSize: "0.68rem" }}
												>
													Auto
												</Typography>
											}
										/>
									</Box>
								)}
							</Box>
							<Box sx={{ overflowY: "auto", p: 0.9, flex: 1 }}>
								{midTab === "habs" && (
									<Box
										sx={{
											display: "grid",
											gridTemplateColumns: {
												xs: "repeat(auto-fill, minmax(132px, 1fr))",
												md: "repeat(auto-fill, minmax(146px, 1fr))",
												xl: "repeat(auto-fill, minmax(158px, 1fr))",
											},
											gap: 0.65,
											alignContent: "start",
										}}
									>
										{sortedInfra.map((infra: any) => {
											const currentCount =
												activeData.infrastructure.find(
													(i: any) => i.buildingTicker === infra.ticker,
												)?.amount || 0;
											const compCount = comparisonData
												? comparisonData.infrastructure?.find(
														(ci: any) => ci.buildingTicker === infra.ticker,
													)?.amount || 0
												: null;

											const benefits: string[] = [];
											if (infra.supply)
												Object.entries(infra.supply).forEach(([k, v]) =>
													benefits.push(`+${v as number} ${k.slice(0, 3)}`),
												);
											const sCap =
												STORAGE_BUILDING_CAPACITIES[
													String(infra.ticker || "").toUpperCase()
												];
											const sW =
												sCap?.weight ?? Number(infra.storageWeight) ?? 0;
											const sV =
												sCap?.volume ?? Number(infra.storageVolume) ?? 0;
											if (sW > 0 || sV > 0) {
												const fmtK = (n: number) =>
													n >= 1000 ? `${+(n / 1000).toFixed(1)}k` : String(n);
												benefits.push(
													sW === sV
														? `+${fmtK(sW)}t/m³`
														: `+${fmtK(sW)}t · ${fmtK(sV)}m³`,
												);
											}

											return (
												<Box
													key={infra.ticker}
													sx={{
														p: 0.7,
														px: 0.85,
														borderRadius: "8px",
														border: "1px solid",
														borderColor:
															compCount !== null && compCount !== currentCount
																? "warning.main"
																: currentCount > 0
																	? "primary.main"
																	: "rgba(123, 104, 238, 0.16)",
														bgcolor:
															compCount !== null && compCount !== currentCount
																? alpha(theme.palette.warning.main, 0.1)
																: currentCount > 0
																	? alpha(theme.palette.primary.main, 0.12)
																	: "rgba(16, 16, 32, 0.38)",
														display: "flex",
														flexDirection: "column",
														gap: 0.4,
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
															sx={{
																fontWeight: 800,
																fontSize: "clamp(0.92rem, 0.98vw, 1.02rem)",
																whiteSpace: "nowrap",
															}}
														>
															{infra.ticker}
														</Typography>
														<Typography
															variant="caption"
															color="text.secondary"
															sx={{ fontSize: "clamp(0.8rem, 0.86vw, 0.9rem)" }}
															noWrap
														>
															{benefits.join(" ")}
														</Typography>
													</Box>
													<Box
														sx={{
															display: "flex",
															alignItems: "center",
															justifyContent: "space-between",
															gap: 0.4,
														}}
													>
														<Typography
															sx={{
																fontWeight: 700,
																fontSize: "clamp(0.86rem, 0.92vw, 0.96rem)",
																fontVariantNumeric: "tabular-nums",
																whiteSpace: "nowrap",
																color:
																	currentCount > 0
																		? "success.main"
																		: "text.secondary",
															}}
														>
															$
															{formatCurrency(
																getBuildingCost(infra.ticker) *
																	(currentCount > 0 ? currentCount : 1),
															)}
															{currentCount === 0 ? "/ea" : ""}
														</Typography>
														<Box
															sx={{
																display: "flex",
																alignItems: "center",
																border: "1px solid rgba(123, 104, 238, 0.25)",
																borderRadius: "5px",
																bgcolor: "rgba(11, 11, 30, 0.65)",
																opacity: readOnly ? 0.6 : 1,
															}}
														>
															<IconButton
																size="small"
																sx={{ p: 0.1 }}
																disabled={readOnly || currentCount <= 0}
																onClick={() =>
																	handleAdjustInfra(infra.ticker, -1)
																}
															>
																<RemoveIcon sx={{ fontSize: 12 }} />
															</IconButton>
															<Typography
																sx={{
																	minWidth: 18,
																	textAlign: "center",
																	fontWeight: 700,
																	fontSize: "clamp(0.68rem, 0.74vw, 0.78rem)",
																	fontVariantNumeric: "tabular-nums",
																	color:
																		compCount !== null &&
																		compCount !== currentCount
																			? "warning.main"
																			: "inherit",
																}}
															>
																{currentCount}
																{compCount !== null &&
																compCount !== currentCount
																	? `→${compCount}`
																	: ""}
															</Typography>
															<IconButton
																size="small"
																sx={{ p: 0.1 }}
																disabled={readOnly}
																onClick={() =>
																	handleAdjustInfra(infra.ticker, 1)
																}
															>
																<AddIcon sx={{ fontSize: 12 }} />
															</IconButton>
														</Box>
													</Box>
												</Box>
											);
										})}
									</Box>
								)}
								{midTab === "capex" &&
									(() => {
										const envTickers = new Set([
											"MCG",
											"AEF",
											"INS",
											"TSH",
											"SEA",
											"HSE",
											"MGC",
											"BL",
										]);
										let bldCost = 0;
										let envCost = 0;
										let totalVol = 0;
										let totalWgt = 0;
										const rows = Object.entries(buildMaterials || {})
											.map(([ticker, amt]) => {
												const qty = Number(amt) || 0;
												const unit = getPrice(ticker);
												const cost = qty * unit;
												const props = getMatProps
													? getMatProps(ticker)
													: { weight: 0.5, volume: 0.5 };
												const vol = qty * (props.volume || 0.5);
												const wgt = qty * (props.weight || 0.5);
												const isEnv = envTickers.has(ticker);
												if (isEnv) envCost += cost;
												else bldCost += cost;
												totalVol += vol;
												totalWgt += wgt;
												return { ticker, qty, unit, cost, vol, wgt, isEnv };
											})
											.sort((a, b) => b.cost - a.cost);

										return rows.length === 0 ? (
											<Typography
												variant="caption"
												color="text.secondary"
												sx={{ display: "block", py: 2, textAlign: "center" }}
											>
												Add buildings or infrastructure to calculate
												construction materials.
											</Typography>
										) : (
											<>
												<Box
													sx={{
														display: "flex",
														justifyContent: "space-between",
														alignItems: "center",
														flexWrap: "wrap",
														gap: 0.6,
														mb: 0.75,
														p: 0.65,
														borderRadius: "6px",
														bgcolor: "rgba(11, 11, 30, 0.5)",
														border: "1px solid rgba(123, 104, 238, 0.16)",
													}}
												>
													<Box
														sx={{
															display: "flex",
															gap: 0.65,
															flexWrap: "wrap",
															alignItems: "center",
														}}
													>
														<Tooltip title="Building & infrastructure construction materials">
															<Chip
																size="small"
																label={`Buildings: $${formatCurrency(bldCost)}`}
																sx={{
																	height: 22,
																	fontSize: "0.72rem",
																	fontWeight: 700,
																}}
															/>
														</Tooltip>
														<Tooltip title="Planetary environment & surface materials (MCG, AEF, INS, etc.)">
															<Chip
																size="small"
																color="info"
																variant="outlined"
																label={`Environment: $${formatCurrency(envCost)}`}
																sx={{
																	height: 22,
																	fontSize: "0.72rem",
																	fontWeight: 700,
																}}
															/>
														</Tooltip>
														<Typography
															variant="caption"
															color="text.secondary"
															sx={{
																fontSize: "0.74rem",
																fontVariantNumeric: "tabular-nums",
															}}
														>
															{totalVol.toFixed(1)}m³ · {totalWgt.toFixed(1)}t
														</Typography>
													</Box>
													<Button
														size="small"
														variant="outlined"
														color={
															copiedTag === "capex" ? "success" : "primary"
														}
														onClick={() =>
															handleCopyXit(
																"capex",
																`${planName} CapEx`,
																buildMaterials,
															)
														}
														sx={{
															height: 24,
															fontSize: "0.72rem",
															whiteSpace: "nowrap",
														}}
													>
														{copiedTag === "capex"
															? "Copied!"
															: "Export CapEx XIT"}
													</Button>
												</Box>
												<Table size="small" sx={{ "& th, & td": { px: 0.6 } }}>
													<TableHead>
														<TableRow>
															<TableCell
																sx={{
																	py: 0.45,
																	fontSize: "0.74rem",
																	fontWeight: 700,
																}}
															>
																Mat
															</TableCell>
															<TableCell
																align="right"
																sx={{
																	py: 0.45,
																	fontSize: "0.74rem",
																	fontWeight: 700,
																}}
															>
																Qty
															</TableCell>
															<TableCell
																align="right"
																sx={{
																	py: 0.45,
																	fontSize: "0.74rem",
																	fontWeight: 700,
																}}
															>
																Vol
															</TableCell>
															<TableCell
																align="right"
																sx={{
																	py: 0.45,
																	fontSize: "0.74rem",
																	fontWeight: 700,
																}}
															>
																Total
															</TableCell>
														</TableRow>
													</TableHead>
													<TableBody>
														{rows.map((r) => (
															<TableRow key={r.ticker} hover>
																<TableCell
																	sx={{
																		py: 0.45,
																		fontWeight: 700,
																		fontSize: "0.78rem",
																	}}
																>
																	<Box
																		sx={{
																			display: "flex",
																			alignItems: "center",
																			gap: 0.4,
																		}}
																	>
																		<MaterialBadge ticker={r.ticker} />
																		{r.isEnv && (
																			<Tooltip title="Planetary environment material">
																				<Chip
																					size="small"
																					label="Env"
																					color="info"
																					variant="outlined"
																					sx={{
																						height: 16,
																						fontSize: "0.58rem",
																						"& .MuiChip-label": { px: 0.4 },
																					}}
																				/>
																			</Tooltip>
																		)}
																	</Box>
																</TableCell>
																<TableCell
																	align="right"
																	sx={{
																		py: 0.45,
																		fontSize: "0.78rem",
																		fontVariantNumeric: "tabular-nums",
																	}}
																>
																	{r.qty}
																</TableCell>
																<TableCell
																	align="right"
																	sx={{
																		py: 0.45,
																		fontSize: "0.74rem",
																		fontVariantNumeric: "tabular-nums",
																		color: "text.secondary",
																	}}
																>
																	{r.vol.toFixed(1)}m³
																</TableCell>
																<TableCell
																	align="right"
																	sx={{
																		py: 0.45,
																		fontWeight: 700,
																		fontSize: "0.78rem",
																		fontVariantNumeric: "tabular-nums",
																		color: "info.main",
																	}}
																>
																	${formatCurrency(r.cost)}
																</TableCell>
															</TableRow>
														))}
													</TableBody>
												</Table>
											</>
										);
									})()}
							</Box>
						</Card>
					)}
				</Box>
			</Box>
		</Box>
	);
};

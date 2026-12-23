import React, { useMemo, useState } from "react";
import {
	Box,
	Button,
	Card,
	Chip,
	Dialog,
	DialogActions,
	DialogContent,
	DialogTitle,
	Divider,
	IconButton,
	InputAdornment,
	TextField,
	ToggleButton,
	ToggleButtonGroup,
	Typography,
	useMediaQuery,
	useTheme,
} from "@mui/material";
import {
	ArrowForward as ArrowForwardIcon,
	Edit as EditIcon,
	Search as SearchIcon,
} from "@mui/icons-material";
import MaterialBadge from "../../cosm/components/materialbadge";
import {
	fillRemainingWeight,
	normalizeWeightsTo100,
	resolveSidePricing,
} from "../../dashboard/planner/materialPricing";
import type {
	MaterialPricingRule,
	PricingChannelSide,
	PricingMode,
} from "../../dashboard/planner/types";

export interface PricingTierCardGridProps {
	readOnly?: boolean;
	planDefaultPricing: "market" | "corp";
	setPlanDefaultPricing: (pricing: "market" | "corp") => void;
	allUniqueMaterials: string[];
	globalMatPrices: Record<string, "market" | "corp">;
	setGlobalMatPrices: React.Dispatch<
		React.SetStateAction<Record<string, "market" | "corp">>
	>;
	materialPricingRules: Record<string, MaterialPricingRule>;
	onUpdateMaterialPricingRule?: (
		ticker: string,
		rule: MaterialPricingRule | null,
	) => void;
	activePrices: Record<string, { market: number; corp: number }>;
}

type FilterMode = "all" | "weighted" | "fixed" | "default";

function formatUnitPrice(val: number): string {
	const n = Number(val) || 0;
	if (n >= 1000) {
		return `${Math.round(n).toLocaleString("en-US")}/u`;
	}
	return `${n.toFixed(n % 1 === 0 ? 0 : 1)}/u`;
}

export const PricingTierCardGrid: React.FC<PricingTierCardGridProps> = ({
	readOnly = false,
	planDefaultPricing,
	setPlanDefaultPricing,
	allUniqueMaterials,
	globalMatPrices,
	setGlobalMatPrices,
	materialPricingRules,
	onUpdateMaterialPricingRule,
	activePrices,
}) => {
	const canEditRules = Boolean(onUpdateMaterialPricingRule);
	const theme = useTheme();
	const isMobile = useMediaQuery(theme.breakpoints.down("sm"));

	const [search, setSearch] = useState("");
	const [filter, setFilter] = useState<FilterMode>("all");
	const [editingTicker, setEditingTicker] = useState<string | null>(null);

	const enriched = useMemo(() => {
		return allUniqueMaterials.map((ticker) => {
			const rule = materialPricingRules[ticker] || null;
			const prices = activePrices[ticker] || { market: 0, corp: 0 };
			const legacyTier = globalMatPrices[ticker] || planDefaultPricing;
			const buy = resolveSidePricing({
				ticker,
				side: "buy",
				defaultTier: planDefaultPricing,
				marketPrice: prices.market,
				corpPrice: prices.corp,
				rule,
				legacyOverrideTier: legacyTier,
			});
			const sell = resolveSidePricing({
				ticker,
				side: "sell",
				defaultTier: planDefaultPricing,
				marketPrice: prices.market,
				corpPrice: prices.corp,
				rule,
				legacyOverrideTier: legacyTier,
			});
			const cardMode: FilterMode =
				buy.mode === "fixed" || sell.mode === "fixed"
					? "fixed"
					: buy.mode === "weighted" || sell.mode === "weighted"
						? "weighted"
						: "default";
			return { ticker, rule, prices, legacyTier, buy, sell, cardMode };
		});
	}, [
		allUniqueMaterials,
		materialPricingRules,
		activePrices,
		globalMatPrices,
		planDefaultPricing,
	]);

	const counts = useMemo(() => {
		let weighted = 0;
		let fixed = 0;
		let def = 0;
		for (const item of enriched) {
			if (item.cardMode === "weighted") weighted++;
			else if (item.cardMode === "fixed") fixed++;
			else def++;
		}
		return {
			all: enriched.length,
			weighted,
			fixed,
			default: def,
			overrides: weighted + fixed,
		};
	}, [enriched]);

	const visibleItems = useMemo(() => {
		const q = search.trim().toLowerCase();
		return enriched.filter((item) => {
			if (filter !== "all" && item.cardMode !== filter) return false;
			if (q && !item.ticker.toLowerCase().includes(q)) return false;
			return true;
		});
	}, [enriched, filter, search]);

	const activeItem = useMemo(
		() => enriched.find((x) => x.ticker === editingTicker) || null,
		[enriched, editingTicker],
	);

	const updateSideConfig = (
		ticker: string,
		side: "buy" | "sell",
		nextSide: PricingChannelSide,
		nextMode: PricingMode,
	) => {
		if (!onUpdateMaterialPricingRule) return;
		const existing = materialPricingRules[ticker] || {
			mode: "default" as const,
		};
		const nextRule: MaterialPricingRule = {
			...existing,
			mode: nextMode,
			[side]: nextSide,
			...(side === "sell"
				? {
						cxPct: Number(nextSide.cx) || 0,
						corpPct: Number(nextSide.corp) || 0,
						contractPct: Number(nextSide.contract) || 0,
						fixedPrice: nextSide.fixedPrice ?? 0,
					}
				: {}),
		};
		onUpdateMaterialPricingRule(ticker, nextRule);
	};

	const renderSideRow = (
		label: "Buy" | "Sell",
		accent: string,
		data: ReturnType<typeof resolveSidePricing>,
	) => (
		<Box
			sx={{
				display: "flex",
				flexDirection: "column",
				gap: 0.35,
			}}
		>
			<Box
				sx={{
					display: "flex",
					alignItems: "center",
					justifyContent: "space-between",
					gap: 0.75,
					minWidth: 0,
				}}
			>
				<Box
					sx={{
						display: "flex",
						alignItems: "center",
						gap: 0.6,
						minWidth: 0,
						flex: 1,
					}}
				>
					<Typography
						variant="caption"
						sx={{
							fontSize: "0.68rem",
							fontWeight: 800,
							color: accent,
							width: 26,
							flexShrink: 0,
						}}
					>
						{label}
					</Typography>
					<Typography
						variant="caption"
						noWrap
						sx={{
							fontSize: "0.68rem",
							color: data.mode === "default" ? "text.secondary" : "#e2e8f0",
							whiteSpace: "nowrap",
							minWidth: 0,
						}}
					>
						{data.summary}
					</Typography>
				</Box>
				<Typography
					variant="caption"
					noWrap
					sx={{
						fontSize: "0.7rem",
						fontWeight: 700,
						color: "#38bdf8",
						fontVariantNumeric: "tabular-nums",
						flexShrink: 0,
					}}
				>
					{formatUnitPrice(data.effectivePrice)}
				</Typography>
			</Box>
			{data.mode === "weighted" && (
				<Box
					sx={{
						display: "flex",
						width: "100%",
						height: 3,
						borderRadius: 99,
						overflow: "hidden",
						bgcolor: "rgba(255,255,255,0.06)",
					}}
				>
					{data.cxPct > 0 && (
						<Box sx={{ width: `${data.cxPct}%`, bgcolor: "#38bdf8" }} />
					)}
					{data.corpPct > 0 && (
						<Box sx={{ width: `${data.corpPct}%`, bgcolor: "#a78bfa" }} />
					)}
					{data.contractPct > 0 && (
						<Box sx={{ width: `${data.contractPct}%`, bgcolor: "#fbbf24" }} />
					)}
				</Box>
			)}
		</Box>
	);

	const renderSideEditor = (side: "buy" | "sell") => {
		if (!activeItem) return null;
		const { ticker, rule, prices, legacyTier } = activeItem;
		const resolved = side === "buy" ? activeItem.buy : activeItem.sell;
		const sideCfg: PricingChannelSide = rule?.[side] || {
			cx: resolved.cxPct,
			corp: resolved.corpPct,
			contract: resolved.contractPct,
			fixedPrice: resolved.contractPrice,
		};
		const cxV = Number(sideCfg.cx) || 0;
		const corpV = Number(sideCfg.corp) || 0;
		const ctrV = Number(sideCfg.contract) || 0;
		const sumV = cxV + corpV + ctrV;
		const isValidSum = Math.abs(sumV - 100) <= 0.5;
		const activeMode: PricingMode =
			rule?.mode === "fixed"
				? "fixed"
				: rule?.mode === "weighted"
					? "weighted"
					: resolved.mode;

		return (
			<Box
				sx={{
					p: 1.5,
					borderRadius: "8px",
					border: "1px solid rgba(139, 124, 246, 0.28)",
					bgcolor: "rgba(11, 13, 28, 0.72)",
					display: "flex",
					flexDirection: "column",
					gap: 1.25,
				}}
			>
				<Box
					sx={{
						display: "flex",
						alignItems: "center",
						justifyContent: "space-between",
						flexWrap: "wrap",
						gap: 1,
					}}
				>
					<Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
						<Typography
							variant="subtitle2"
							fontWeight={800}
							sx={{ color: side === "buy" ? "#f87171" : "#4ade80" }}
						>
							{side === "buy" ? "Buy Pricing" : "Sell Pricing"}
						</Typography>
						<Typography
							variant="caption"
							sx={{
								color: "#38bdf8",
								fontWeight: 700,
								fontVariantNumeric: "tabular-nums",
							}}
						>
							{formatUnitPrice(resolved.effectivePrice)}
						</Typography>
					</Box>
					<ToggleButtonGroup
						size="small"
						exclusive
						disabled={!canEditRules}
						value={activeMode}
						onChange={(_, val: PricingMode | null) => {
							if (!val || !onUpdateMaterialPricingRule) return;
							if (val === "default") {
								const nextTier = legacyTier || planDefaultPricing;
								updateSideConfig(
									ticker,
									side,
									{
										cx: nextTier === "market" ? 100 : 0,
										corp: nextTier === "corp" ? 100 : 0,
										contract: 0,
										fixedPrice: sideCfg.fixedPrice ?? 0,
									},
									rule?.[side === "buy" ? "sell" : "buy"]
										? rule.mode
										: "default",
								);
							} else if (val === "fixed") {
								updateSideConfig(
									ticker,
									side,
									{
										cx: 0,
										corp: 0,
										contract: 100,
										fixedPrice: Number(
											(
												sideCfg.fixedPrice ||
												resolved.effectivePrice ||
												0
											).toFixed(2),
										),
									},
									"fixed",
								);
							} else {
								updateSideConfig(
									ticker,
									side,
									{
										cx: cxV || 50,
										corp: corpV || 50,
										contract: ctrV || 0,
										fixedPrice:
											sideCfg.fixedPrice ??
											Number((prices.market || 0).toFixed(2)),
									},
									"weighted",
								);
							}
						}}
						sx={{
							height: 26,
							"& .MuiToggleButton-root": {
								px: 1,
								fontSize: "0.7rem",
								fontWeight: 700,
								textTransform: "none",
							},
						}}
					>
						<ToggleButton value="default">Default</ToggleButton>
						<ToggleButton value="weighted">Split</ToggleButton>
						<ToggleButton value="fixed">Fixed</ToggleButton>
					</ToggleButtonGroup>
				</Box>

				{activeMode === "default" && (
					<Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
						<Typography variant="caption" color="text.secondary">
							Uses global tier:
						</Typography>
						<ToggleButtonGroup
							size="small"
							exclusive
							disabled={!canEditRules}
							value={legacyTier}
							onChange={(_, val) => {
								if (!val) return;
								setGlobalMatPrices((prev) => ({ ...prev, [ticker]: val }));
							}}
							sx={{
								height: 24,
								"& .MuiToggleButton-root": {
									px: 1.2,
									fontSize: "0.68rem",
									fontWeight: 700,
								},
							}}
						>
							<ToggleButton value="market">Market</ToggleButton>
							<ToggleButton value="corp">Corp</ToggleButton>
						</ToggleButtonGroup>
					</Box>
				)}

				{activeMode === "fixed" && (
					<TextField
						size="small"
						type="number"
						label="Fixed Unit Price"
						placeholder="0"
						disabled={!canEditRules}
						value={sideCfg.fixedPrice ? sideCfg.fixedPrice : ""}
						onChange={(e) =>
							updateSideConfig(
								ticker,
								side,
								{
									cx: 0,
									corp: 0,
									contract: 100,
									fixedPrice: Math.max(0, Number(e.target.value) || 0),
								},
								"fixed",
							)
						}
						sx={{ maxWidth: 190 }}
					/>
				)}

				{activeMode === "weighted" && (
					<Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
						<Box
							sx={{
								display: "grid",
								gridTemplateColumns: { xs: "1fr 1fr", sm: "1fr 1fr 1fr 1.2fr" },
								gap: 1,
							}}
						>
							<TextField
								size="small"
								type="number"
								label="CX %"
								placeholder="0"
								disabled={!canEditRules}
								value={cxV === 0 ? "" : cxV}
								onChange={(e) =>
									updateSideConfig(
										ticker,
										side,
										{
											...sideCfg,
											cx: Math.max(
												0,
												Math.min(100, Number(e.target.value) || 0),
											),
										},
										"weighted",
									)
								}
							/>
							<TextField
								size="small"
								type="number"
								label="CORP %"
								placeholder="0"
								disabled={!canEditRules}
								value={corpV === 0 ? "" : corpV}
								onChange={(e) =>
									updateSideConfig(
										ticker,
										side,
										{
											...sideCfg,
											corp: Math.max(
												0,
												Math.min(100, Number(e.target.value) || 0),
											),
										},
										"weighted",
									)
								}
							/>
							<TextField
								size="small"
								type="number"
								label="Contract %"
								placeholder="0"
								disabled={!canEditRules}
								value={ctrV === 0 ? "" : ctrV}
								onChange={(e) =>
									updateSideConfig(
										ticker,
										side,
										{
											...sideCfg,
											contract: Math.max(
												0,
												Math.min(100, Number(e.target.value) || 0),
											),
										},
										"weighted",
									)
								}
							/>
							<TextField
								size="small"
								type="number"
								label="Contract $/u"
								placeholder="0"
								disabled={!canEditRules}
								value={sideCfg.fixedPrice ? sideCfg.fixedPrice : ""}
								onChange={(e) =>
									updateSideConfig(
										ticker,
										side,
										{
											...sideCfg,
											fixedPrice: Math.max(0, Number(e.target.value) || 0),
										},
										"weighted",
									)
								}
							/>
						</Box>
						<Box
							sx={{
								display: "flex",
								alignItems: "center",
								justifyContent: "space-between",
								flexWrap: "wrap",
								gap: 0.75,
							}}
						>
							<Typography
								variant="caption"
								fontWeight={700}
								color={isValidSum ? "success.main" : "warning.main"}
							>
								Sum: {sumV.toFixed(1)}%{isValidSum ? "" : " (must equal 100%)"}
							</Typography>
							{!isValidSum && canEditRules && (
								<Box sx={{ display: "flex", gap: 0.5, flexWrap: "wrap" }}>
									{(["cx", "corp", "contract"] as const).map((target) => (
										<Button
											key={target}
											size="small"
											variant="outlined"
											onClick={() => {
												const filled = fillRemainingWeight(
													target,
													cxV,
													corpV,
													ctrV,
												);
												updateSideConfig(
													ticker,
													side,
													{
														...sideCfg,
														cx: filled.cxPct,
														corp: filled.corpPct,
														contract: filled.contractPct,
													},
													"weighted",
												);
											}}
											sx={{
												py: 0,
												px: 0.7,
												fontSize: "0.66rem",
												textTransform: "none",
											}}
										>
											Fill {target.toUpperCase()}
										</Button>
									))}
									<Button
										size="small"
										variant="contained"
										onClick={() => {
											const norm = normalizeWeightsTo100(cxV, corpV, ctrV);
											updateSideConfig(
												ticker,
												side,
												{
													...sideCfg,
													cx: norm.cxPct,
													corp: norm.corpPct,
													contract: norm.contractPct,
												},
												"weighted",
											);
										}}
										sx={{
											py: 0,
											px: 0.8,
											fontSize: "0.66rem",
											textTransform: "none",
										}}
									>
										Normalize
									</Button>
								</Box>
							)}
						</Box>
					</Box>
				)}
			</Box>
		);
	};

	return (
		<Card
			sx={{
				gridColumn: "1 / -1",
				p: 1.75,
				display: "flex",
				flexDirection: "column",
				gap: 1.25,
			}}
		>
			{/* Header & Controls */}
			<Box
				sx={{
					display: "flex",
					justifyContent: "space-between",
					alignItems: "center",
					flexWrap: "wrap",
					gap: 1,
				}}
			>
				<Box sx={{ display: "flex", alignItems: "baseline", gap: 1 }}>
					<Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
						Default Pricing Tier
					</Typography>
					<Typography variant="caption" color="text.secondary">
						{counts.overrides} override{counts.overrides === 1 ? "" : "s"} ·{" "}
						{counts.all} materials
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
					<TextField
						size="small"
						placeholder="Filter ticker…"
						value={search}
						onChange={(e) => setSearch(e.target.value)}
						slotProps={{
							input: {
								startAdornment: (
									<InputAdornment position="start">
										<SearchIcon
											sx={{ fontSize: 15, color: "text.secondary" }}
										/>
									</InputAdornment>
								),
							},
						}}
						sx={{ width: { xs: 128, sm: 160 } }}
					/>
					<ToggleButtonGroup
						size="small"
						value={planDefaultPricing}
						exclusive
						onChange={(_, val) => val && setPlanDefaultPricing(val)}
						sx={{
							height: 28,
							"& .MuiToggleButton-root": {
								px: isMobile ? 1 : 1.5,
								fontSize: "0.72rem",
								fontWeight: 700,
							},
						}}
					>
						<ToggleButton value="market">
							{isMobile ? "M" : "Market"}
						</ToggleButton>
						<ToggleButton value="corp">{isMobile ? "C" : "Corp"}</ToggleButton>
					</ToggleButtonGroup>
				</Box>
			</Box>

			{/* Filter Pills */}
			<Box sx={{ display: "flex", gap: 0.6, flexWrap: "wrap" }}>
				{(
					[
						["all", `All (${counts.all})`],
						["weighted", `Weighted (${counts.weighted})`],
						["fixed", `Fixed (${counts.fixed})`],
						["default", `Default (${counts.default})`],
					] as Array<[FilterMode, string]>
				).map(([key, label]) => (
					<Chip
						key={key}
						size="small"
						clickable
						label={label}
						color={filter === key ? "primary" : "default"}
						variant={filter === key ? "filled" : "outlined"}
						onClick={() => setFilter(key)}
						sx={{ height: 22, fontSize: "0.68rem", fontWeight: 700 }}
					/>
				))}
			</Box>

			<Divider sx={{ borderColor: "rgba(123, 104, 238, 0.14)" }} />

			{/* Responsive Compact Card Grid: 3 cols desktop / 2 cols tablet / 1 col mobile */}
			{visibleItems.length === 0 ? (
				<Typography
					variant="caption"
					color="text.secondary"
					sx={{ py: 2, textAlign: "center" }}
				>
					No materials match the current filter.
				</Typography>
			) : (
				<Box
					sx={{
						display: "grid",
						gridTemplateColumns: {
							xs: "1fr",
							sm: "repeat(2, minmax(0, 1fr))",
							lg: "repeat(3, minmax(0, 1fr))",
						},
						gap: 1,
					}}
				>
					{visibleItems.map((item) => {
						const modeLabel =
							item.cardMode === "fixed"
								? "Fixed"
								: item.cardMode === "weighted"
									? "Split"
									: "Default";
						const modeColor =
							item.cardMode === "fixed"
								? "#fbbf24"
								: item.cardMode === "weighted"
									? "#c4b5fd"
									: "#94a3b8";
						return (
							<Box
								key={item.ticker}
								onClick={() => setEditingTicker(item.ticker)}
								sx={{
									p: 1,
									borderRadius: "8px",
									border: "1px solid",
									borderColor:
										item.cardMode === "default"
											? "rgba(123, 104, 238, 0.18)"
											: "rgba(139, 124, 246, 0.48)",
									bgcolor: "rgba(11, 11, 30, 0.62)",
									display: "flex",
									flexDirection: "column",
									gap: 0.75,
									cursor: "pointer",
									transition: "border-color 0.15s, background-color 0.15s",
									"&:hover": {
										borderColor: "#8b7cf6",
										bgcolor: "rgba(20, 18, 46, 0.85)",
									},
								}}
							>
								{/* Top Row: Badge + Mode Pill + Edit Icon */}
								<Box
									sx={{
										display: "flex",
										alignItems: "center",
										justifyContent: "space-between",
										gap: 0.5,
									}}
								>
									<Box
										sx={{
											display: "inline-flex",
											alignItems: "center",
											transform: "scale(0.72)",
											transformOrigin: "left center",
											mr: -1.5,
										}}
									>
										<MaterialBadge ticker={item.ticker} />
									</Box>
									<Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
										<Chip
											size="small"
											label={modeLabel}
											sx={{
												height: 18,
												fontSize: "0.62rem",
												fontWeight: 800,
												color: modeColor,
												bgcolor: "rgba(255,255,255,0.06)",
											}}
										/>
										<IconButton size="small" sx={{ p: 0.25 }}>
											<EditIcon
												sx={{ fontSize: 13, color: "text.secondary" }}
											/>
										</IconButton>
									</Box>
								</Box>
								{/* Buy & Sell non-wrapping rows */}
								{renderSideRow("Buy", "#f87171", item.buy)}
								{renderSideRow("Sell", "#4ade80", item.sell)}
							</Box>
						);
					})}
				</Box>
			)}

			{/* Responsive Editor Modal / Bottom Sheet */}
			<Dialog
				open={Boolean(activeItem)}
				onClose={() => setEditingTicker(null)}
				fullWidth
				maxWidth="sm"
				PaperProps={{
					sx: {
						bgcolor: "#0d1020",
						backgroundImage: "none",
						border: "1px solid rgba(139,124,246,0.38)",
						...(isMobile ? { m: 1, alignSelf: "flex-end" } : {}),
					},
				}}
			>
				{activeItem && (
					<>
						<DialogTitle
							sx={{
								py: 1.25,
								px: 2,
								borderBottom: "1px solid rgba(139,124,246,0.2)",
								display: "flex",
								alignItems: "center",
								justifyContent: "space-between",
								gap: 1,
							}}
						>
							<Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
								<Box
									sx={{
										display: "inline-flex",
										transform: "scale(0.8)",
										transformOrigin: "left center",
										mr: -1,
									}}
								>
									<MaterialBadge ticker={activeItem.ticker} />
								</Box>
								<Typography variant="subtitle1" fontWeight={800}>
									{activeItem.ticker} Pricing
								</Typography>
							</Box>
							<Typography variant="caption" color="text.secondary">
								CX {formatUnitPrice(activeItem.prices.market)} · Corp{" "}
								{formatUnitPrice(activeItem.prices.corp)}
							</Typography>
						</DialogTitle>
						<DialogContent
							sx={{
								pt: "16px !important",
								pb: 1.5,
								px: 2,
								display: "flex",
								flexDirection: "column",
								gap: 1.25,
							}}
						>
							{renderSideEditor("buy")}
							{canEditRules && (
								<Box
									sx={{
										display: "flex",
										justifyContent: "center",
										gap: 1,
									}}
								>
									<Button
										size="small"
										variant="outlined"
										endIcon={<ArrowForwardIcon sx={{ fontSize: 13 }} />}
										onClick={() => {
											const b = activeItem.rule?.buy || {
												cx: activeItem.buy.cxPct,
												corp: activeItem.buy.corpPct,
												contract: activeItem.buy.contractPct,
												fixedPrice: activeItem.buy.contractPrice,
											};
											updateSideConfig(
												activeItem.ticker,
												"sell",
												{ ...b },
												activeItem.buy.mode,
											);
										}}
										sx={{ fontSize: "0.7rem", textTransform: "none" }}
									>
										Copy Buy → Sell
									</Button>
									<Button
										size="small"
										variant="outlined"
										endIcon={<ArrowForwardIcon sx={{ fontSize: 13 }} />}
										onClick={() => {
											const s = activeItem.rule?.sell || {
												cx: activeItem.sell.cxPct,
												corp: activeItem.sell.corpPct,
												contract: activeItem.sell.contractPct,
												fixedPrice: activeItem.sell.contractPrice,
											};
											updateSideConfig(
												activeItem.ticker,
												"buy",
												{ ...s },
												activeItem.sell.mode,
											);
										}}
										sx={{ fontSize: "0.7rem", textTransform: "none" }}
									>
										Copy Sell → Buy
									</Button>
								</Box>
							)}
							{renderSideEditor("sell")}
						</DialogContent>
						<DialogActions sx={{ px: 2, py: 1 }}>
							<Button
								size="small"
								variant="contained"
								onClick={() => setEditingTicker(null)}
							>
								Done
							</Button>
						</DialogActions>
					</>
				)}
			</Dialog>
		</Card>
	);
};

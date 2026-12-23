import React, { useMemo, useState } from "react";
import {
	Box,
	Card,
	Chip,
	Paper,
	Stack,
	Table,
	TableBody,
	TableCell,
	TableContainer,
	TableHead,
	TableRow,
	Tooltip,
	Typography,
} from "@mui/material";
import MaterialBadge from "../../../cosm/components/materialbadge";
import { formatCurrency } from "../../../components/basemanager/helpers";
import type { EmpireMarketAnalysis } from "../empireAnalytics";

export interface PricingChannelSummary {
	sales: {
		cxValue: number;
		cxVolume: number;
		corpValue: number;
		corpVolume: number;
		contractValue: number;
		contractVolume: number;
	};
	purchases: {
		cxValue: number;
		cxVolume: number;
		corpValue: number;
		corpVolume: number;
		contractValue: number;
		contractVolume: number;
	};
	customRuleCount: number;
}

export interface EmpireMarketTabProps {
	cxCode: string;
	pricingMode: "market" | "corp";
	analysis: EmpireMarketAnalysis;
	channelSummary?: PricingChannelSummary | null;
}

type SortKey = "profit" | "margin" | "roi";

const numSx = {
	fontVariantNumeric: "tabular-nums",
	whiteSpace: "nowrap",
} as const;

const CompactBadge: React.FC<{ ticker: string }> = ({ ticker }) => (
	<Box
		sx={{
			display: "inline-flex",
			alignItems: "center",
			transform: "scale(0.68)",
			transformOrigin: "left center",
			mr: -1.3,
		}}
	>
		<MaterialBadge ticker={ticker} />
	</Box>
);

export const EmpireMarketTab: React.FC<EmpireMarketTabProps> = ({
	cxCode,
	pricingMode,
	analysis,
	channelSummary = null,
}) => {
	const [sortKey, setSortKey] = useState<SortKey>("profit");
	const [sortAsc, setSortAsc] = useState(false);
	const [channelView, setChannelView] = useState<"sales" | "purchases">(
		"sales",
	);

	const totalEconomicTurnover =
		analysis.externalSalesRevenue + analysis.internalCoveredValue;
	const internalSynergyPct =
		totalEconomicTurnover > 0
			? (analysis.internalCoveredValue / totalEconomicTurnover) * 100
			: 0;

	const sortedPlans = useMemo(() => {
		const copy = [...analysis.planBreakdown];
		copy.sort((a, b) => {
			let av = 0;
			let bv = 0;
			if (sortKey === "profit") {
				av = a.dailyProfit;
				bv = b.dailyProfit;
			} else if (sortKey === "margin") {
				av = a.marginPct ?? -9999;
				bv = b.marginPct ?? -9999;
			} else {
				av = a.roiDays ?? 999999;
				bv = b.roiDays ?? 999999;
			}
			return sortAsc ? av - bv : bv - av;
		});
		return copy;
	}, [analysis.planBreakdown, sortKey, sortAsc]);

	const handleSort = (key: SortKey) => {
		if (sortKey === key) setSortAsc((p) => !p);
		else {
			setSortKey(key);
			setSortAsc(key === "roi");
		}
	};

	const sortArrow = (key: SortKey) =>
		sortKey === key ? (sortAsc ? " ↑" : " ↓") : "";

	const renderDriverList = (
		items: Array<{
			ticker: string;
			subtitle: string;
			value: number;
			valueLabel: string;
		}>,
		color: string,
		emptyText: string,
	) => {
		if (items.length === 0) {
			return (
				<Typography variant="caption" color="text.secondary">
					{emptyText}
				</Typography>
			);
		}
		const maxVal = Math.max(1, ...items.map((i) => Math.abs(i.value)));
		return (
			<Stack spacing={0.7}>
				{items.map((item) => {
					const pct = Math.max(3, (Math.abs(item.value) / maxVal) * 100);
					return (
						<Box
							key={item.ticker}
							sx={{ display: "flex", flexDirection: "column", gap: 0.25 }}
						>
							<Box
								sx={{
									display: "flex",
									alignItems: "center",
									justifyContent: "space-between",
									gap: 1,
								}}
							>
								<Stack
									direction="row"
									spacing={0.5}
									alignItems="center"
									sx={{ minWidth: 0 }}
								>
									<CompactBadge ticker={item.ticker} />
									<Typography
										variant="caption"
										color="text.secondary"
										noWrap
										sx={numSx}
									>
										{item.subtitle}
									</Typography>
								</Stack>
								<Typography
									variant="caption"
									fontWeight={700}
									sx={{ ...numSx, color }}
								>
									{item.valueLabel}
								</Typography>
							</Box>
							<Box
								sx={{
									width: "100%",
									height: 4,
									borderRadius: 99,
									bgcolor: "rgba(255,255,255,0.06)",
									overflow: "hidden",
								}}
							>
								<Box
									sx={{
										width: `${pct}%`,
										height: "100%",
										bgcolor: color,
										borderRadius: 99,
									}}
								/>
							</Box>
						</Box>
					);
				})}
			</Stack>
		);
	};

	return (
		<Box
			sx={{ display: "flex", flexDirection: "column", gap: 1.5, minWidth: 0 }}
		>
			{/* Pricing Basis Header */}
			<Paper
				variant="outlined"
				sx={{
					p: 1.25,
					bgcolor: "rgba(14, 14, 30, 0.72)",
					display: "flex",
					flexWrap: "wrap",
					alignItems: "center",
					justifyContent: "space-between",
					gap: 1,
				}}
			>
				<Stack
					direction="row"
					spacing={1}
					alignItems="center"
					flexWrap="wrap"
					useFlexGap
				>
					<Typography variant="subtitle2" fontWeight={800}>
						Market & Financial Summary
					</Typography>
					<Chip
						size="small"
						color="primary"
						label={`CX: ${cxCode}`}
						sx={{ height: 20, fontSize: "0.7rem" }}
					/>
					<Chip
						size="small"
						variant="outlined"
						label={`Default Pricing: ${pricingMode.toUpperCase()}`}
						sx={{ height: 20, fontSize: "0.7rem" }}
					/>
				</Stack>
				<Typography variant="caption" color="text.secondary" sx={numSx}>
					Sales − Purchases − Repairs = Net Profit / d
				</Typography>
			</Paper>

			{/* Pricing Channel Breakdown (CX / CORP / Contract) */}
			{channelSummary &&
				(() => {
					const active = channelSummary[channelView];
					const totalVal =
						active.cxValue + active.corpValue + active.contractValue;
					const rows = [
						{
							key: "cx",
							label: "CX (Live Market)",
							value: active.cxValue,
							volume: active.cxVolume,
							color: "#38bdf8",
						},
						{
							key: "corp",
							label: "CORP",
							value: active.corpValue,
							volume: active.corpVolume,
							color: "#a78bfa",
						},
						{
							key: "contract",
							label: "Contract / Fixed",
							value: active.contractValue,
							volume: active.contractVolume,
							color: "#fbbf24",
						},
					];
					return (
						<Paper
							variant="outlined"
							sx={{
								p: 1.25,
								bgcolor: "rgba(14, 14, 30, 0.72)",
								display: "flex",
								flexDirection: "column",
								gap: 0.9,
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
								<Stack direction="row" spacing={1} alignItems="center">
									<Typography
										variant="caption"
										fontWeight={800}
										sx={{ letterSpacing: 0.4, textTransform: "uppercase" }}
									>
										Pricing Channel Split ({channelView})
									</Typography>
									{channelSummary.customRuleCount > 0 && (
										<Chip
											size="small"
											label={`${channelSummary.customRuleCount} custom rule${channelSummary.customRuleCount === 1 ? "" : "s"}`}
											sx={{
												height: 18,
												fontSize: "0.66rem",
												fontWeight: 700,
												bgcolor: "rgba(139,124,246,0.2)",
												color: "#c4b5fd",
											}}
										/>
									)}
								</Stack>
								<Stack direction="row" spacing={0.5}>
									{(["sales", "purchases"] as const).map((mode) => (
										<Chip
											key={mode}
											size="small"
											clickable
											label={mode === "sales" ? "Sales" : "Purchases"}
											color={channelView === mode ? "primary" : "default"}
											variant={channelView === mode ? "filled" : "outlined"}
											onClick={() => setChannelView(mode)}
											sx={{ height: 22, fontSize: "0.68rem", fontWeight: 700 }}
										/>
									))}
								</Stack>
							</Box>
							<Box
								sx={{
									display: "flex",
									width: "100%",
									height: 10,
									borderRadius: 99,
									overflow: "hidden",
									bgcolor: "rgba(255,255,255,0.06)",
								}}
							>
								{totalVal > 0 &&
									rows.map((r) => {
										const pct = (r.value / totalVal) * 100;
										if (pct <= 0.1) return null;
										return (
											<Tooltip
												key={r.key}
												title={`${r.label}: ${formatCurrency(r.value)}/d (${pct.toFixed(1)}%)`}
											>
												<Box
													sx={{
														width: `${pct}%`,
														height: "100%",
														bgcolor: r.color,
													}}
												/>
											</Tooltip>
										);
									})}
							</Box>
							<Box
								sx={{
									display: "grid",
									gridTemplateColumns: {
										xs: "1fr",
										sm: "repeat(3, minmax(0, 1fr))",
									},
									gap: 1,
								}}
							>
								{rows.map((r) => {
									const pct = totalVal > 0 ? (r.value / totalVal) * 100 : 0;
									return (
										<Box
											key={r.key}
											sx={{
												px: 1,
												py: 0.6,
												borderRadius: 1,
												border: "1px solid rgba(255,255,255,0.08)",
												borderLeft: `3px solid ${r.color}`,
												bgcolor: "rgba(10,12,24,0.6)",
												display: "flex",
												justifyContent: "space-between",
												alignItems: "center",
												gap: 1,
											}}
										>
											<Box>
												<Typography
													variant="caption"
													fontWeight={700}
													display="block"
												>
													{r.label}
												</Typography>
												<Typography
													variant="caption"
													color="text.secondary"
													sx={numSx}
												>
													{r.volume.toFixed(1)} u/d
												</Typography>
											</Box>
											<Box sx={{ textAlign: "right" }}>
												<Typography
													variant="caption"
													fontWeight={800}
													display="block"
													sx={{ color: r.color, ...numSx }}
												>
													{pct.toFixed(1)}%
												</Typography>
												<Typography
													variant="caption"
													color="text.secondary"
													sx={numSx}
												>
													{formatCurrency(r.value)}/d
												</Typography>
											</Box>
										</Box>
									);
								})}
							</Box>
						</Paper>
					);
				})()}

			{/* Financial KPI Grid */}
			<Box
				sx={{
					display: "grid",
					gridTemplateColumns: {
						xs: "repeat(2, minmax(0, 1fr))",
						md: "repeat(5, minmax(0, 1fr))",
					},
					gap: 1,
				}}
			>
				<Card
					variant="outlined"
					sx={{ p: 1.25, bgcolor: "rgba(14, 14, 30, 0.72)", minWidth: 0 }}
				>
					<Typography
						variant="caption"
						color="text.secondary"
						sx={{ fontSize: "0.66rem", textTransform: "uppercase" }}
					>
						External Sales / d
					</Typography>
					<Typography
						variant="subtitle1"
						fontWeight={800}
						color="success.main"
						sx={numSx}
					>
						+{formatCurrency(analysis.externalSalesRevenue)}
					</Typography>
					<Typography variant="caption" color="text.secondary">
						Net surpluses sold
					</Typography>
				</Card>

				<Card
					variant="outlined"
					sx={{ p: 1.25, bgcolor: "rgba(14, 14, 30, 0.72)", minWidth: 0 }}
				>
					<Typography
						variant="caption"
						color="text.secondary"
						sx={{ fontSize: "0.66rem", textTransform: "uppercase" }}
					>
						External Purchases / d
					</Typography>
					<Typography
						variant="subtitle1"
						fontWeight={800}
						color="error.main"
						sx={numSx}
					>
						-{formatCurrency(analysis.externalPurchaseCost)}
					</Typography>
					<Typography variant="caption" color="text.secondary" sx={numSx}>
						Incl. {formatCurrency(analysis.totalWorkforceCost)} WF upkeep
					</Typography>
				</Card>

				<Card
					variant="outlined"
					sx={{ p: 1.25, bgcolor: "rgba(14, 14, 30, 0.72)", minWidth: 0 }}
				>
					<Typography
						variant="caption"
						color="text.secondary"
						sx={{ fontSize: "0.66rem", textTransform: "uppercase" }}
					>
						Internal Synergy / d
					</Typography>
					<Typography
						variant="subtitle1"
						fontWeight={800}
						color="info.main"
						sx={numSx}
					>
						{formatCurrency(analysis.internalCoveredValue)}
					</Typography>
					<Typography variant="caption" color="text.secondary" sx={numSx}>
						{internalSynergyPct.toFixed(0)}% self-supplied value
					</Typography>
				</Card>

				<Card
					variant="outlined"
					sx={{ p: 1.25, bgcolor: "rgba(14, 14, 30, 0.72)", minWidth: 0 }}
				>
					<Typography
						variant="caption"
						color="text.secondary"
						sx={{ fontSize: "0.66rem", textTransform: "uppercase" }}
					>
						Repairs (Degrad.) / d
					</Typography>
					<Typography
						variant="subtitle1"
						fontWeight={800}
						sx={{ ...numSx, color: "#c084fc" }}
					>
						-{formatCurrency(analysis.totalRepairCost)}
					</Typography>
					<Typography variant="caption" color="text.secondary" sx={numSx}>
						CapEx {formatCurrency(analysis.totalCapEx)} / 180d
					</Typography>
				</Card>

				<Card
					variant="outlined"
					sx={{ p: 1.25, bgcolor: "rgba(14, 14, 30, 0.72)", minWidth: 0 }}
				>
					<Typography
						variant="caption"
						color="text.secondary"
						sx={{ fontSize: "0.66rem", textTransform: "uppercase" }}
					>
						Net Profit / d
					</Typography>
					<Typography
						variant="subtitle1"
						fontWeight={800}
						color={
							analysis.totalDailyProfit >= 0 ? "success.main" : "error.main"
						}
						sx={numSx}
					>
						{analysis.totalDailyProfit >= 0 ? "+" : "-"}
						{formatCurrency(Math.abs(analysis.totalDailyProfit))}
					</Typography>
					<Typography variant="caption" color="text.secondary" sx={numSx}>
						{analysis.roiDays ? `${analysis.roiDays.toFixed(1)}d ROI` : "—"}
					</Typography>
				</Card>
			</Box>

			{/* 3 Driver Panels with Compact Badges & Share Bars */}
			<Box
				sx={{
					display: "grid",
					gridTemplateColumns: { xs: "1fr", lg: "repeat(3, minmax(0, 1fr))" },
					gap: 1.5,
					minWidth: 0,
				}}
			>
				<Card
					variant="outlined"
					sx={{ p: 1.5, bgcolor: "rgba(14, 14, 30, 0.72)", minWidth: 0 }}
				>
					<Typography variant="subtitle2" fontWeight={800} sx={{ mb: 1 }}>
						Top External Sales Drivers
					</Typography>
					{renderDriverList(
						analysis.topProfitDrivers.map((d) => ({
							ticker: d.ticker,
							subtitle: `+${d.netDelta.toFixed(1)}/d @ ${formatCurrency(d.unitPrice)}`,
							value: d.dailyValue,
							valueLabel: `+${formatCurrency(d.dailyValue)}/d`,
						})),
						"#4ade80",
						"No positive market sales yet.",
					)}
				</Card>

				<Card
					variant="outlined"
					sx={{ p: 1.5, bgcolor: "rgba(14, 14, 30, 0.72)", minWidth: 0 }}
				>
					<Typography variant="subtitle2" fontWeight={800} sx={{ mb: 1 }}>
						Largest External Purchase Costs
					</Typography>
					{renderDriverList(
						analysis.topCostDrivers.map((d) => ({
							ticker: d.ticker,
							subtitle: `${d.netDelta.toFixed(1)}/d @ ${formatCurrency(d.unitPrice)}`,
							value: Math.abs(d.dailyValue),
							valueLabel: `-${formatCurrency(Math.abs(d.dailyValue))}/d`,
						})),
						"#f87171",
						"No external purchases required.",
					)}
				</Card>

				<Card
					variant="outlined"
					sx={{ p: 1.5, bgcolor: "rgba(14, 14, 30, 0.72)", minWidth: 0 }}
				>
					<Typography variant="subtitle2" fontWeight={800} sx={{ mb: 1 }}>
						Top Internal Synergies
					</Typography>
					{renderDriverList(
						analysis.topInternalSynergies.map((d) => ({
							ticker: d.ticker,
							subtitle: `${Math.min(d.totalProd, d.totalCons).toFixed(1)}/d internal`,
							value: d.internalCoveredValue,
							valueLabel: `${formatCurrency(d.internalCoveredValue)}/d`,
						})),
						"#38bdf8",
						"No materials produced and consumed internally yet.",
					)}
				</Card>
			</Box>

			{/* Per-Plan Financial Breakdown (Vertical Cards) */}
			<Card
				variant="outlined"
				sx={{ p: 1.5, bgcolor: "rgba(14, 14, 30, 0.72)", minWidth: 0 }}
			>
				<Stack
					direction="row"
					spacing={1.5}
					alignItems="center"
					justifyContent="space-between"
					sx={{ mb: 1.25 }}
					flexWrap="wrap"
					useFlexGap
				>
					<Stack
						direction="row"
						spacing={1}
						alignItems="center"
						flexWrap="wrap"
					>
						<Typography variant="subtitle2" fontWeight={800}>
							Per-Plan Financial Breakdown
						</Typography>
						<Chip
							size="small"
							label={`Profit${sortArrow("profit")}`}
							onClick={() => handleSort("profit")}
							color={sortKey === "profit" ? "primary" : "default"}
							variant={sortKey === "profit" ? "filled" : "outlined"}
							sx={{
								height: 20,
								fontSize: "0.66rem",
								fontWeight: 700,
								cursor: "pointer",
							}}
						/>
						<Chip
							size="small"
							label={`Margin${sortArrow("margin")}`}
							onClick={() => handleSort("margin")}
							color={sortKey === "margin" ? "primary" : "default"}
							variant={sortKey === "margin" ? "filled" : "outlined"}
							sx={{
								height: 20,
								fontSize: "0.66rem",
								fontWeight: 700,
								cursor: "pointer",
							}}
						/>
						<Chip
							size="small"
							label={`ROI${sortArrow("roi")}`}
							onClick={() => handleSort("roi")}
							color={sortKey === "roi" ? "primary" : "default"}
							variant={sortKey === "roi" ? "filled" : "outlined"}
							sx={{
								height: 20,
								fontSize: "0.66rem",
								fontWeight: 700,
								cursor: "pointer",
							}}
						/>
					</Stack>
					<Stack direction="row" spacing={1.25} alignItems="center">
						<Stack direction="row" spacing={0.5} alignItems="center">
							<Box
								sx={{
									width: 8,
									height: 8,
									borderRadius: 0.5,
									bgcolor: "#3b82f6",
								}}
							/>
							<Typography variant="caption" color="text.secondary">
								Mat Cost
							</Typography>
						</Stack>
						<Stack direction="row" spacing={0.5} alignItems="center">
							<Box
								sx={{
									width: 8,
									height: 8,
									borderRadius: 0.5,
									bgcolor: "#f59e0b",
								}}
							/>
							<Typography variant="caption" color="text.secondary">
								WF Upkeep
							</Typography>
						</Stack>
						<Stack direction="row" spacing={0.5} alignItems="center">
							<Box
								sx={{
									width: 8,
									height: 8,
									borderRadius: 0.5,
									bgcolor: "#a855f7",
								}}
							/>
							<Typography variant="caption" color="text.secondary">
								Repair
							</Typography>
						</Stack>
						<Stack direction="row" spacing={0.5} alignItems="center">
							<Box
								sx={{
									width: 8,
									height: 8,
									borderRadius: 0.5,
									bgcolor: "#22c55e",
								}}
							/>
							<Typography variant="caption" color="text.secondary">
								Profit
							</Typography>
						</Stack>
					</Stack>
				</Stack>

				<Stack spacing={1}>
					{sortedPlans.map((p) => {
						const matCostOnly = Math.max(0, p.dailyCost - p.workforceCost);
						const profitPos = Math.max(0, p.dailyProfit);
						const barTotal = Math.max(
							1,
							matCostOnly + p.workforceCost + p.dailyRepairCost + profitPos,
						);
						const matPct = (matCostOnly / barTotal) * 100;
						const wfPct = (p.workforceCost / barTotal) * 100;
						const repPct = (p.dailyRepairCost / barTotal) * 100;
						const profPct = (profitPos / barTotal) * 100;

						return (
							<Paper
								key={p.planId}
								variant="outlined"
								sx={{
									px: 1.5,
									py: 1,
									bgcolor: "rgba(255,255,255,0.025)",
									display: "flex",
									flexDirection: "column",
									gap: 0.65,
									"&:hover": { bgcolor: "rgba(255,255,255,0.05)" },
								}}
							>
								<Box
									sx={{
										display: "flex",
										alignItems: "baseline",
										justifyContent: "space-between",
										gap: 1,
										flexWrap: "wrap",
									}}
								>
									<Box sx={{ minWidth: 0 }}>
										<Typography
											variant="body2"
											fontWeight={800}
											component="span"
										>
											{p.planName}
										</Typography>
										<Typography
											variant="caption"
											color="text.secondary"
											sx={{ ml: 1 }}
										>
											{p.planetLabel}
										</Typography>
									</Box>
									<Stack direction="row" spacing={1.5} alignItems="baseline">
										<Typography
											variant="body2"
											fontWeight={800}
											sx={{
												...numSx,
												color: p.dailyProfit >= 0 ? "#4ade80" : "#f87171",
											}}
										>
											{p.dailyProfit >= 0 ? "+" : "-"}
											{formatCurrency(Math.abs(p.dailyProfit))}/d
										</Typography>
										<Typography
											variant="caption"
											color="text.secondary"
											sx={numSx}
										>
											Margin{" "}
											{p.marginPct !== null
												? `${p.marginPct.toFixed(1)}%`
												: "—"}
										</Typography>
										<Typography
											variant="caption"
											color="text.secondary"
											sx={numSx}
										>
											Payback{" "}
											{p.roiDays !== null ? `${p.roiDays.toFixed(1)}d` : "—"}
										</Typography>
									</Stack>
								</Box>

								<Tooltip
									title={`Mat: ${matPct.toFixed(0)}% · WF: ${wfPct.toFixed(0)}% · Repair: ${repPct.toFixed(0)}% · Profit: ${profPct.toFixed(0)}%`}
								>
									<Box
										sx={{
											display: "flex",
											width: "100%",
											height: 8,
											borderRadius: 99,
											overflow: "hidden",
											bgcolor: "rgba(255,255,255,0.06)",
											gap: "1px",
										}}
									>
										{matCostOnly > 0 && (
											<Box sx={{ width: `${matPct}%`, bgcolor: "#3b82f6" }} />
										)}
										{p.workforceCost > 0 && (
											<Box sx={{ width: `${wfPct}%`, bgcolor: "#f59e0b" }} />
										)}
										{p.dailyRepairCost > 0 && (
											<Box sx={{ width: `${repPct}%`, bgcolor: "#a855f7" }} />
										)}
										{profitPos > 0 && (
											<Box sx={{ width: `${profPct}%`, bgcolor: "#22c55e" }} />
										)}
									</Box>
								</Tooltip>

								<Stack direction="row" spacing={2} flexWrap="wrap" useFlexGap>
									<Typography
										variant="caption"
										sx={{ ...numSx, color: "success.light" }}
									>
										Rev <b>{formatCurrency(p.grossRevenue)}</b>/d
									</Typography>
									<Typography
										variant="caption"
										sx={{ ...numSx, color: "#93c5fd" }}
									>
										Mat <b>-{formatCurrency(matCostOnly)}</b>/d
									</Typography>
									<Typography
										variant="caption"
										sx={{ ...numSx, color: "#fcd34d" }}
									>
										WF <b>-{formatCurrency(p.workforceCost)}</b>/d
									</Typography>
									<Typography
										variant="caption"
										sx={{ ...numSx, color: "#c084fc" }}
									>
										Repair <b>-{formatCurrency(p.dailyRepairCost)}</b>/d
									</Typography>
								</Stack>
							</Paper>
						);
					})}
				</Stack>
			</Card>
		</Box>
	);
};

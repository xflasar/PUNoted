import React from "react";
import {
	Box,
	Typography,
	Card,
	IconButton,
	FormControl,
	Select,
	MenuItem,
	useTheme,
	Tooltip,
	alpha,
} from "@mui/material";
import {
	Add as AddIcon,
	Remove as RemoveIcon,
	InfoOutlined as InfoOutlinedIcon,
} from "@mui/icons-material";
import { formatCurrency } from "./helpers";
import { EXPERT_CATEGORIES } from "./constants";

export interface TopMetricsGridProps {
	readOnly?: boolean;
	comparisonMetrics?: any;
	activeData: any;
	usedArea: number;
	permitArea: number;
	totalCapEx: number;
	storageMaxWeight: number;
	storageMaxVolume: number;
	workforce: Record<string, any>;
	activeNeeds: Record<string, Record<string, boolean>>;
	setActiveNeeds: React.Dispatch<
		React.SetStateAction<Record<string, Record<string, boolean>>>
	>;
	handleAdjustPermit: (change: number) => void;
	activeCogc: string | null;
	setActiveCogc: (cogc: string | null) => void;
	planetFactor: number;
	setPlanetFactor: (factor: number) => void;
	planetResources?: Array<{ ticker: string; factor?: number | null }>;
	materialIO: Record<string, any>;
	ioDisplayMode: "profit" | "importExport";
	setIoDisplayMode: (mode: "profit" | "importExport") => void;
	totalDailyProfit: number;
	dailyRepairCost?: number;
	totalVolumeImport?: number;
	totalVolumeExport?: number;
	getPrice: (ticker: string) => number;
	getMatProps?: (ticker: string) => { weight: number; volume: number };
}

/**
 * Slim single-line-per-KPI Ribbon (4x1 on md+, 2x2 on mobile).
 */
export const TopMetricsGrid: React.FC<TopMetricsGridProps> = ({
	readOnly = false,
	comparisonMetrics = null,
	activeData,
	usedArea,
	permitArea,
	totalCapEx,
	storageMaxWeight,
	storageMaxVolume,
	workforce,
	handleAdjustPermit,
	activeCogc,
	setActiveCogc,
	planetFactor,
	setPlanetFactor,
	planetResources = [],
	materialIO,
	totalDailyProfit,
	dailyRepairCost = 0,
	totalVolumeImport = 0,
	totalVolumeExport = 0,
	getPrice,
	getMatProps,
}) => {
	const theme = useTheme();

	const {
		dailyCost,
		dailyRevenue,
		supplyImportCost,
		impVol,
		impWgt,
		expVol,
		expWgt,
	} = React.useMemo(() => {
		let cost = 0;
		let rev = 0;
		let supCost = 0;
		let iVol = 0;
		let iWgt = 0;
		let eVol = 0;
		let eWgt = 0;
		Object.entries(materialIO || {}).forEach(([ticker, v]: any) => {
			const price = getPrice(ticker);
			cost += (Number(v?.cons) || 0) * price;
			rev += (Number(v?.prod) || 0) * price;
			const delta = Number(v?.delta) || 0;
			const props = getMatProps
				? getMatProps(ticker)
				: { weight: 0.5, volume: 0.5 };
			const vol = Math.abs(delta) * (props.volume || 0.5);
			const wgt = Math.abs(delta) * (props.weight || 0.5);
			if (delta < -0.0001) {
				supCost += Math.abs(delta) * price;
				iVol += vol;
				iWgt += wgt;
			} else if (delta > 0.0001) {
				eVol += vol;
				eWgt += wgt;
			}
		});
		return {
			dailyCost: cost,
			dailyRevenue: rev,
			supplyImportCost: supCost,
			impVol: iVol || totalVolumeImport,
			impWgt: iWgt,
			expVol: eVol || totalVolumeExport,
			expWgt: eWgt,
		};
	}, [materialIO, getPrice, getMatProps, totalVolumeImport, totalVolumeExport]);

	const compStats = React.useMemo(() => {
		if (!comparisonMetrics) return null;
		let cost = 0;
		let rev = 0;
		let supCost = 0;
		let iVol = 0;
		let iWgt = 0;
		let eVol = 0;
		let eWgt = 0;
		Object.entries(comparisonMetrics.materialIO || {}).forEach(
			([ticker, v]: any) => {
				const price = getPrice(ticker);
				cost += (Number(v?.cons) || 0) * price;
				rev += (Number(v?.prod) || 0) * price;
				const delta = Number(v?.delta) || 0;
				const props = getMatProps
					? getMatProps(ticker)
					: { weight: 0.5, volume: 0.5 };
				const vol = Math.abs(delta) * (props.volume || 0.5);
				const wgt = Math.abs(delta) * (props.weight || 0.5);
				if (delta < -0.0001) {
					supCost += Math.abs(delta) * price;
					iVol += vol;
					iWgt += wgt;
				} else if (delta > 0.0001) {
					eVol += vol;
					eWgt += wgt;
				}
			},
		);
		let wfDemand = 0;
		let wfSupply = 0;
		Object.values(comparisonMetrics.workforce || {}).forEach((w: any) => {
			wfDemand += Number(w?.demand) || 0;
			wfSupply += Number(w?.supply) || 0;
		});
		return { cost, rev, supCost, iVol, iWgt, eVol, eWgt, wfDemand, wfSupply };
	}, [comparisonMetrics, getPrice, getMatProps]);

	const profitPerArea = usedArea > 0 ? totalDailyProfit / usedArea : 0;
	const roiDays =
		totalCapEx > 0 && totalDailyProfit > 0
			? totalCapEx / totalDailyProfit
			: null;
	const areaPct = Math.min(100, (usedArea / Math.max(1, permitArea)) * 100);

	const wfTotals = React.useMemo(() => {
		let demand = 0;
		let supply = 0;
		Object.values(workforce || {}).forEach((w: any) => {
			demand += Number(w?.demand) || 0;
			supply += Number(w?.supply) || 0;
		});
		return { demand, supply };
	}, [workforce]);

	const cardSx = {
		px: { xs: 1.25, md: 1.65, xl: 1.85 },
		py: { xs: 0.95, md: 1.15 },
		borderRadius: "12px",
		border: "1px solid rgba(255, 255, 255, 0.06)",
		bgcolor: "rgba(18, 18, 38, 0.68)",
		backdropFilter: "blur(10px)",
		display: "flex",
		flexDirection: "column",
		justifyContent: "space-between",
		gap: 0.6,
		transition: "border-color 0.15s ease",
		"&:hover": {
			borderColor: "rgba(123, 104, 238, 0.24)",
		},
	} as const;

	const labelSx = {
		fontWeight: 700,
		fontSize: "clamp(0.68rem, 0.72vw, 0.78rem)",
		letterSpacing: 0.5,
		textTransform: "uppercase",
	} as const;

	const valueSx = {
		fontWeight: 800,
		fontSize: "clamp(1.05rem, 1.3vw, 1.32rem)",
		lineHeight: 1.15,
		fontVariantNumeric: "tabular-nums",
	} as const;

	const subSx = {
		fontSize: "clamp(0.7rem, 0.75vw, 0.8rem)",
		fontVariantNumeric: "tabular-nums",
	} as const;

	return (
		<Box
			sx={{
				display: "grid",
				gridTemplateColumns: {
					xs: "1fr",
					sm: "repeat(2, minmax(0, 1fr))",
					lg: "repeat(4, minmax(0, 1fr))",
				},
				gap: { xs: 0.9, md: 1.15 },
				width: "100%",
			}}
		>
			{/* 1. Area & Permits */}
			<Card sx={cardSx}>
				<Box
					sx={{
						display: "flex",
						justifyContent: "space-between",
						alignItems: "center",
						gap: 0.5,
					}}
				>
					<Typography variant="caption" color="text.secondary" sx={labelSx}>
						Area
					</Typography>
					<Box
						sx={{
							display: "flex",
							alignItems: "center",
							bgcolor: "rgba(123, 104, 238, 0.16)",
							border: "1px solid rgba(123, 104, 238, 0.25)",
							borderRadius: "6px",
							px: 0.35,
							py: 0.1,
							opacity: readOnly ? 0.55 : 1,
						}}
					>
						<IconButton
							size="small"
							onClick={() => handleAdjustPermit(-1)}
							disabled={readOnly || activeData.permitLevel <= 1}
							sx={{ p: 0.2 }}
						>
							<RemoveIcon sx={{ fontSize: 13 }} />
						</IconButton>
						<Typography
							sx={{
								px: 0.5,
								fontWeight: 700,
								fontSize: "0.75rem",
								fontVariantNumeric: "tabular-nums",
							}}
						>
							P{activeData.permitLevel}
						</Typography>
						<IconButton
							size="small"
							onClick={() => handleAdjustPermit(1)}
							disabled={readOnly || activeData.permitLevel >= 3}
							sx={{ p: 0.2 }}
						>
							<AddIcon sx={{ fontSize: 13 }} />
						</IconButton>
					</Box>
				</Box>
				<Typography
					sx={{
						...valueSx,
						color: usedArea > permitArea ? "error.main" : "text.primary",
					}}
				>
					{usedArea}{" "}
					<Box
						component="span"
						sx={{
							fontSize: "0.82rem",
							fontWeight: 600,
							color: "text.secondary",
						}}
					>
						/ {permitArea}
					</Box>
					{comparisonMetrics && comparisonMetrics.usedArea !== usedArea && (
						<Box
							component="span"
							sx={{
								fontSize: "0.8rem",
								fontWeight: 700,
								color: "warning.main",
								ml: 0.6,
							}}
						>
							→ {comparisonMetrics.usedArea}
						</Box>
					)}
				</Typography>
				<Box
					sx={{
						height: 5,
						borderRadius: 2,
						bgcolor: "rgba(255,255,255,0.08)",
						overflow: "hidden",
					}}
				>
					<Box
						sx={{
							height: "100%",
							width: `${areaPct}%`,
							bgcolor:
								usedArea > permitArea
									? "error.main"
									: theme.palette.primary.main,
							transition: "width 0.2s ease",
						}}
					/>
				</Box>
			</Card>

			{/* 2. Net Profit & ROI */}
			<Card sx={cardSx}>
				<Box
					sx={{
						display: "flex",
						justifyContent: "space-between",
						alignItems: "center",
						gap: 0.5,
					}}
				>
					<Typography variant="caption" color="text.secondary" sx={labelSx}>
						Daily Net
					</Typography>
					<Tooltip title="Payback days & profit per area">
						<Typography
							variant="caption"
							color="info.main"
							sx={{
								fontWeight: 700,
								fontSize: "0.74rem",
								whiteSpace: "nowrap",
								fontVariantNumeric: "tabular-nums",
								px: 0.7,
								py: 0.15,
								borderRadius: "5px",
								bgcolor: "rgba(41, 182, 246, 0.12)",
							}}
						>
							{roiDays
								? `${roiDays.toFixed(1)}d ROI`
								: `$${formatCurrency(profitPerArea)}/a`}
						</Typography>
					</Tooltip>
				</Box>
				<Typography
					sx={{
						...valueSx,
						color: totalDailyProfit >= 0 ? "success.main" : "error.main",
					}}
				>
					{totalDailyProfit >= 0 ? "+" : "-"}$
					{formatCurrency(Math.abs(totalDailyProfit))}
					{comparisonMetrics &&
						Math.round(comparisonMetrics.totalDailyProfit) !==
							Math.round(totalDailyProfit) && (
							<Box
								component="span"
								sx={{
									fontSize: "0.8rem",
									fontWeight: 700,
									color: "warning.main",
									ml: 0.6,
								}}
							>
								→ {comparisonMetrics.totalDailyProfit >= 0 ? "+" : "-"}$
								{formatCurrency(Math.abs(comparisonMetrics.totalDailyProfit))}
							</Box>
						)}
				</Typography>
				<Typography variant="caption" color="text.secondary" sx={subSx}>
					Rev ${formatCurrency(dailyRevenue)} · Cost $
					{formatCurrency(dailyCost)}
					{dailyRepairCost > 0
						? ` · Rep $${formatCurrency(dailyRepairCost)}`
						: ""}
					{compStats &&
						Math.round(compStats.rev - compStats.cost) !==
							Math.round(dailyRevenue - dailyCost) && (
							<Box
								component="span"
								sx={{ color: "warning.main", fontWeight: 700, ml: 0.5 }}
							>
								(→ Rev ${formatCurrency(compStats.rev)} · Cost $
								{formatCurrency(compStats.cost)})
							</Box>
						)}
				</Typography>
			</Card>

			{/* 3. CapEx (Left) & Freight Import/Export (Right) */}
			<Card sx={cardSx}>
				<Box
					sx={{
						display: "grid",
						gridTemplateColumns: "1fr 1px 1fr",
						gap: 1,
						alignItems: "center",
						height: "100%",
					}}
				>
					{/* Left: Buildings CapEx + Daily Supply (WF + Inputs) */}
					<Box
						sx={{
							display: "flex",
							flexDirection: "column",
							gap: 0.35,
							minWidth: 0,
						}}
					>
						<Typography variant="caption" color="text.secondary" sx={labelSx}>
							CapEx
						</Typography>
						<Typography color="info.main" sx={valueSx} noWrap>
							${formatCurrency(totalCapEx)}
							{comparisonMetrics &&
								Math.round(comparisonMetrics.totalCapEx) !==
									Math.round(totalCapEx) && (
									<Box
										component="span"
										sx={{
											fontSize: "0.76rem",
											fontWeight: 700,
											color: "warning.main",
											ml: 0.5,
										}}
									>
										→ ${formatCurrency(comparisonMetrics.totalCapEx)}
									</Box>
								)}
						</Typography>
						<Tooltip title="Daily import cost for production inputs & workforce needs">
							<Typography
								variant="caption"
								color="text.secondary"
								sx={{
									...subSx,
									display: "inline-flex",
									alignItems: "center",
									gap: 0.3,
									cursor: "help",
								}}
								noWrap
							>
								Supply: ${formatCurrency(supplyImportCost)}/d
								{compStats &&
									Math.round(compStats.supCost) !==
										Math.round(supplyImportCost) && (
										<Box
											component="span"
											sx={{ color: "warning.main", fontWeight: 700 }}
										>
											→ ${formatCurrency(compStats.supCost)}
										</Box>
									)}
								<InfoOutlinedIcon
									sx={{ fontSize: 11, opacity: 0.55, flexShrink: 0 }}
								/>
							</Typography>
						</Tooltip>
					</Box>

					<Box
						sx={{
							width: "1px",
							height: "80%",
							bgcolor: "rgba(255,255,255,0.08)",
						}}
					/>

					{/* Right: Storage Capacity + Import & Export (m³ & t) */}
					<Box
						sx={{
							display: "flex",
							flexDirection: "column",
							gap: 0.3,
							minWidth: 0,
							overflow: "hidden",
						}}
					>
						<Tooltip
							title={`Total base storage capacity: ${storageMaxVolume.toLocaleString()}m³ / ${storageMaxWeight.toLocaleString()}t`}
						>
							<Typography
								variant="caption"
								color="text.secondary"
								sx={{
									...labelSx,
									textTransform: "none",
									fontSize: "0.68rem",
									display: "inline-flex",
									alignItems: "center",
									gap: 0.3,
									cursor: "help",
								}}
								noWrap
							>
								Store{" "}
								{storageMaxVolume >= 10000
									? `${(storageMaxVolume / 1000).toFixed(1)}k`
									: storageMaxVolume.toLocaleString()}
								m³ /{" "}
								{storageMaxWeight >= 10000
									? `${(storageMaxWeight / 1000).toFixed(1)}k`
									: storageMaxWeight.toLocaleString()}
								t
								<InfoOutlinedIcon
									sx={{ fontSize: 11, opacity: 0.55, flexShrink: 0 }}
								/>
							</Typography>
						</Tooltip>
						<Tooltip title="Daily net imports (inputs + workforce needs)">
							<Typography
								variant="caption"
								sx={{
									...subSx,
									color: "warning.main",
									fontWeight: 700,
									display: "inline-flex",
									alignItems: "center",
									gap: 0.3,
									cursor: "help",
								}}
								noWrap
							>
								Imp {impVol.toFixed(0)}m³ · {impWgt.toFixed(0)}t
								{compStats &&
									Math.round(compStats.iVol) !== Math.round(impVol) && (
										<Box
											component="span"
											sx={{ color: "warning.light", fontWeight: 700 }}
										>
											→ {compStats.iVol.toFixed(0)}
										</Box>
									)}
								<InfoOutlinedIcon
									sx={{ fontSize: 11, opacity: 0.55, flexShrink: 0 }}
								/>
							</Typography>
						</Tooltip>
						<Tooltip title="Daily net exports (surplus production)">
							<Typography
								variant="caption"
								sx={{
									...subSx,
									color: "success.main",
									fontWeight: 700,
									display: "inline-flex",
									alignItems: "center",
									gap: 0.3,
									cursor: "help",
								}}
								noWrap
							>
								Exp {expVol.toFixed(0)}m³ · {expWgt.toFixed(0)}t
								{compStats &&
									Math.round(compStats.eVol) !== Math.round(expVol) && (
										<Box
											component="span"
											sx={{ color: "warning.main", fontWeight: 700 }}
										>
											→ {compStats.eVol.toFixed(0)}
										</Box>
									)}
								<InfoOutlinedIcon
									sx={{ fontSize: 11, opacity: 0.55, flexShrink: 0 }}
								/>
							</Typography>
						</Tooltip>
					</Box>
				</Box>
			</Card>

			{/* 4. COGC & Planet Factor */}
			<Card sx={{ ...cardSx, justifyContent: "center", gap: 0.75 }}>
				<Box
					sx={{
						display: "flex",
						justifyContent: "space-between",
						alignItems: "center",
						gap: 0.5,
					}}
				>
					<Typography variant="caption" color="text.secondary" sx={labelSx}>
						COGC & Planet Factor
					</Typography>
					<Typography
						variant="caption"
						color={activeCogc ? "primary.light" : "text.secondary"}
						sx={{ fontSize: "0.7rem", fontWeight: 700 }}
					>
						{activeCogc ? "+25% Bonus" : "No Bonus"}
					</Typography>
				</Box>
				<Box sx={{ display: "flex", gap: 0.65, alignItems: "center" }}>
					<FormControl size="small" sx={{ flex: 1, minWidth: 0 }}>
						<Select
							value={
								EXPERT_CATEGORIES.includes(activeCogc || "")
									? activeCogc || ""
									: ""
							}
							displayEmpty
							sx={{ height: 28, fontSize: "0.76rem" }}
							onChange={(e) => setActiveCogc(e.target.value || null)}
						>
							<MenuItem value="">
								<em>No COGC</em>
							</MenuItem>
							{EXPERT_CATEGORIES.map((cat) => (
								<MenuItem key={cat} value={cat} sx={{ fontSize: "0.78rem" }}>
									{cat}
								</MenuItem>
							))}
						</Select>
					</FormControl>
					<Tooltip
						title={
							readOnly
								? "Planet fertility / resource multiplier (locked in Live View)"
								: "Planet fertility / resource multiplier (%)"
						}
					>
						<Box
							sx={{
								display: "flex",
								alignItems: "center",
								border: "1px solid rgba(123, 104, 238, 0.3)",
								borderRadius: "6px",
								px: 0.6,
								height: 28,
								bgcolor: "rgba(16, 16, 32, 0.5)",
								opacity: readOnly ? 0.55 : 1,
							}}
						>
							<input
								type="number"
								disabled={readOnly}
								value={planetFactor}
								onChange={(e) =>
									setPlanetFactor(Math.max(0, parseFloat(e.target.value) || 0))
								}
								style={{
									width: 38,
									background: "transparent",
									border: "none",
									color: "inherit",
									outline: "none",
									textAlign: "right",
									fontWeight: 700,
									fontSize: "0.76rem",
								}}
							/>
							<Typography
								variant="caption"
								color="text.secondary"
								sx={{ ml: 0.2, fontSize: "0.68rem" }}
							>
								%
							</Typography>
						</Box>
					</Tooltip>
				</Box>
				{planetResources.length > 0 && (
					<Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.45, mt: -0.25 }}>
						{planetResources.slice(0, 6).map((res) => (
							<Box
								key={res.ticker}
								sx={{
									px: 0.55,
									py: 0.1,
									borderRadius: 0.75,
									fontSize: "0.62rem",
									fontWeight: 700,
									color: "#7dd3fc",
									bgcolor: "rgba(56,189,248,0.1)",
									border: "1px solid rgba(56,189,248,0.22)",
								}}
							>
								{res.ticker}
								{res.factor != null ? ` ${(res.factor * 100).toFixed(0)}%` : ""}
							</Box>
						))}
					</Box>
				)}
			</Card>
		</Box>
	);
};

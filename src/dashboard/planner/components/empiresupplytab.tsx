import React, { useState } from "react";
import {
	Alert,
	Box,
	Button,
	Card,
	Chip,
	Paper,
	Snackbar,
	Stack,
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
import { ContentCopy as ContentCopyIcon } from "@mui/icons-material";
import MaterialBadge from "../../../cosm/components/materialbadge";
import { formatCurrency } from "../../../components/basemanager/helpers";
import { generateSupplyXit } from "../../../utils/xitgenerator";
import type {
	EmpireExternalSupplyItem,
	EmpireSupplyAnalysis,
} from "../empireAnalytics";
import { EmpireSupplyGraph } from "./empiresupplygraph";

const PIE_COLORS = [
	"#8b7cf6",
	"#38bdf8",
	"#34d399",
	"#fbbf24",
	"#f87171",
	"#a78bfa",
	"#2dd4bf",
	"#fb923c",
	"#e879f9",
	"#60a5fa",
	"#4ade80",
	"#facc15",
	"#f472b6",
	"#22d3ee",
	"#c084fc",
	"#94a3b8",
];

function SupplyPieCard({
	title,
	items,
	supplyDays,
	isImport,
	hasStorageData,
}: {
	title: string;
	items: EmpireExternalSupplyItem[];
	supplyDays: number;
	isImport: boolean;
	hasStorageData: boolean;
}) {
	const [hoveredTicker, setHoveredTicker] = useState<string | null>(null);
	const totalValue = items.reduce((s, i) => s + i.dailyValue * supplyDays, 0);

	const slices = React.useMemo(() => {
		if (items.length === 0 || totalValue <= 0) return [];
		let acc = 0;
		return items.map((item, idx) => {
			const value = item.dailyValue * supplyDays;
			const pct = (value / totalValue) * 100;
			const startAngle = (acc / 100) * Math.PI * 2 - Math.PI / 2;
			acc += pct;
			const endAngle = (acc / 100) * Math.PI * 2 - Math.PI / 2;
			const color =
				idx < PIE_COLORS.length
					? PIE_COLORS[idx]
					: `hsl(${(idx * 137.5) % 360}, 70%, 62%)`;
			return {
				ticker: item.ticker,
				value,
				pct,
				color,
				item,
				startAngle,
				endAngle,
			};
		});
	}, [items, supplyDays, totalValue]);

	const R = 58;
	const r = 34;
	const C = 70;

	const describeArc = (start: number, end: number) => {
		const largeArc = end - start > Math.PI ? 1 : 0;
		const x1 = C + R * Math.cos(start);
		const y1 = C + R * Math.sin(start);
		const x2 = C + R * Math.cos(end);
		const y2 = C + R * Math.sin(end);
		const x3 = C + r * Math.cos(end);
		const y3 = C + r * Math.sin(end);
		const x4 = C + r * Math.cos(start);
		const y4 = C + r * Math.sin(start);
		return `M ${x1} ${y1} A ${R} ${R} 0 ${largeArc} 1 ${x2} ${y2} L ${x3} ${y3} A ${r} ${r} 0 ${largeArc} 0 ${x4} ${y4} Z`;
	};

	return (
		<Card
			variant="outlined"
			sx={{ p: 1.5, bgcolor: "rgba(14, 14, 30, 0.72)", minWidth: 0 }}
		>
			<Typography variant="subtitle2" fontWeight={800} sx={{ mb: 1 }}>
				{title}
			</Typography>
			{slices.length === 0 ? (
				<Typography variant="body2" color="text.secondary">
					{isImport
						? "No net Empire import deficits."
						: "No net Empire export surpluses."}
				</Typography>
			) : (
				<Box
					sx={{
						display: "flex",
						flexDirection: { xs: "column", sm: "row" },
						alignItems: { xs: "center", sm: "flex-start" },
						gap: 1.5,
					}}
				>
					<Box sx={{ flexShrink: 0 }}>
						<svg width={140} height={140} viewBox="0 0 140 140">
							{slices.map((s) => {
								const isFull = s.pct >= 99.9;
								const isHov = hoveredTicker === s.ticker;
								return isFull ? (
									<circle
										key={s.ticker}
										cx={C}
										cy={C}
										r={(R + r) / 2}
										fill="none"
										stroke={s.color}
										strokeWidth={R - r}
										style={{ cursor: "pointer" }}
										onMouseEnter={() => setHoveredTicker(s.ticker)}
										onMouseLeave={() => setHoveredTicker(null)}
									/>
								) : (
									<path
										key={s.ticker}
										d={describeArc(s.startAngle, s.endAngle)}
										fill={s.color}
										opacity={hoveredTicker && !isHov ? 0.45 : 1}
										stroke="#0e0e1e"
										strokeWidth={1.5}
										style={{
											cursor: "pointer",
											transition: "opacity 0.15s ease",
										}}
										onMouseEnter={() => setHoveredTicker(s.ticker)}
										onMouseLeave={() => setHoveredTicker(null)}
									/>
								);
							})}
							<text
								x={C}
								y={C - 3}
								textAnchor="middle"
								fill="#94a3b8"
								fontSize="9"
								fontWeight="700"
							>
								{supplyDays}d Total
							</text>
							<text
								x={C}
								y={C + 11}
								textAnchor="middle"
								fill={isImport ? "#f87171" : "#34d399"}
								fontSize="11.5"
								fontWeight="800"
							>
								{isImport ? "-" : "+"}${formatCurrency(totalValue)}
							</text>
						</svg>
					</Box>

					<Box
						sx={{
							flex: 1,
							minWidth: 0,
							width: "100%",
							maxHeight: 210,
							overflowY: "auto",
							pr: 0.5,
							display: "grid",
							gridTemplateColumns: "repeat(auto-fill, minmax(175px, 1fr))",
							gap: 0.5,
							alignContent: "start",
						}}
					>
						{slices.map((s) => {
							const qty = isImport
								? Math.ceil(s.item.dailyAmount * supplyDays)
								: Math.floor(s.item.dailyAmount * supplyDays);
							const isHov = hoveredTicker === s.ticker;
							return (
								<Box
									key={s.ticker}
									onMouseEnter={() => setHoveredTicker(s.ticker)}
									onMouseLeave={() => setHoveredTicker(null)}
									sx={{
										display: "flex",
										alignItems: "center",
										justifyContent: "space-between",
										gap: 0.5,
										px: 0.6,
										py: 0.3,
										borderRadius: 0.75,
										border: isHov
											? "1px solid rgba(255,255,255,0.22)"
											: "1px solid rgba(255,255,255,0.05)",
										bgcolor: isHov
											? "rgba(255,255,255,0.08)"
											: "rgba(255,255,255,0.015)",
										minWidth: 0,
									}}
								>
									<Stack
										direction="row"
										spacing={0.5}
										alignItems="center"
										sx={{ minWidth: 0 }}
									>
										<Box
											sx={{
												width: 8,
												height: 8,
												borderRadius: "50%",
												bgcolor: s.color,
												flexShrink: 0,
											}}
										/>
										<MaterialBadge ticker={s.ticker}>
											<Box
												component="span"
												sx={{
													px: 0.45,
													fontSize: "0.66rem",
													whiteSpace: "nowrap",
													...numSx,
												}}
											>
												{qty.toLocaleString()}× {s.ticker}
											</Box>
										</MaterialBadge>
										<Typography
											variant="caption"
											color="text.secondary"
											noWrap
											sx={{ fontSize: "0.64rem", ...numSx }}
										>
											{s.pct.toFixed(0)}%
										</Typography>
									</Stack>
									<Typography
										variant="caption"
										fontWeight={700}
										sx={{
											fontSize: "0.68rem",
											color: isImport ? "error.main" : "success.main",
											...numSx,
										}}
									>
										{isImport ? "-" : "+"}${formatCurrency(s.value)}
										{isImport && hasStorageData && s.item.daysRemaining !== null
											? ` · ${s.item.daysRemaining.toFixed(0)}d`
											: ""}
									</Typography>
								</Box>
							);
						})}
					</Box>
				</Box>
			)}
		</Card>
	);
}

export interface EmpireSupplyTabProps {
	empireName: string;
	cxCode: string;
	analysis: EmpireSupplyAnalysis;
	onOpenChainGraph?: () => void;
}

const numSx = {
	fontVariantNumeric: "tabular-nums",
	whiteSpace: "nowrap",
} as const;

export const EmpireSupplyTab: React.FC<EmpireSupplyTabProps> = ({
	empireName,
	cxCode,
	analysis,
	onOpenChainGraph,
}) => {
	const [supplyDays, setSupplyDays] = useState<number>(7);
	const [routesView, setRoutesView] = useState<"graph" | "table">("graph");
	const [toast, setToast] = useState<string | null>(null);

	const handleCopyDeficitsXit = () => {
		const materials: Record<string, number> = {};
		for (const imp of analysis.externalImports) {
			materials[imp.ticker] = Math.ceil(imp.dailyAmount * supplyDays);
		}
		const xit = generateSupplyXit({
			siteName: `${empireName} (${supplyDays}d)`,
			materials,
			exchange: cxCode,
		});
		navigator.clipboard.writeText(xit);
		setToast(`Copied ${supplyDays}d Empire import deficits XIT ACT JSON`);
	};

	const { hasStorageData, routes, externalImports, externalExports } = analysis;

	return (
		<Box
			sx={{ display: "flex", flexDirection: "column", gap: 1.5, minWidth: 0 }}
		>
			{/* XIT Supply Horizon Bar */}
			<Paper
				variant="outlined"
				sx={{
					p: 1.1,
					bgcolor: "rgba(14, 14, 30, 0.72)",
					display: "flex",
					flexWrap: "wrap",
					alignItems: "center",
					justifyContent: "flex-end",
					gap: 1,
				}}
			>
				<TextField
					size="small"
					type="number"
					label="Supply Days"
					value={supplyDays}
					onChange={(e) =>
						setSupplyDays(Math.max(1, Number(e.target.value) || 1))
					}
					inputProps={{ min: 1 }}
					sx={{ width: 105 }}
				/>
				<Button
					size="small"
					variant="contained"
					startIcon={<ContentCopyIcon fontSize="small" />}
					disabled={externalImports.length === 0}
					onClick={handleCopyDeficitsXit}
					sx={{ whiteSpace: "nowrap" }}
				>
					Export Imports XIT ({supplyDays}d)
				</Button>
			</Paper>

			{/* 1. Internal Transfer Routes */}
			<Card
				variant="outlined"
				sx={{ p: 1.5, bgcolor: "rgba(14, 14, 30, 0.72)", minWidth: 0 }}
			>
				<Stack
					direction="row"
					justifyContent="space-between"
					alignItems="center"
					flexWrap="wrap"
					gap={1}
					sx={{ mb: 1 }}
				>
					<Typography variant="subtitle2" fontWeight={800}>
						Internal Empire Transfer Routes ({routes.length})
					</Typography>
					<Stack direction="row" spacing={0.75} alignItems="center">
						{onOpenChainGraph && (
							<Button
								size="small"
								variant="outlined"
								onClick={onOpenChainGraph}
								sx={{
									py: 0.2,
									fontSize: "0.7rem",
									fontWeight: 700,
									whiteSpace: "nowrap",
								}}
							>
								Open Full Chain Graph →
							</Button>
						)}
						{routes.length > 0 && (
							<ToggleButtonGroup
								size="small"
								exclusive
								value={routesView}
								onChange={(_, val) => {
									if (val) setRoutesView(val);
								}}
							>
								<ToggleButton
									value="graph"
									sx={{
										px: 1.1,
										py: 0.25,
										fontSize: "0.7rem",
										fontWeight: 700,
									}}
								>
									Graph
								</ToggleButton>
								<ToggleButton
									value="table"
									sx={{
										px: 1.1,
										py: 0.25,
										fontSize: "0.7rem",
										fontWeight: 700,
									}}
								>
									Table
								</ToggleButton>
							</ToggleButtonGroup>
						)}
					</Stack>
				</Stack>
				{routes.length === 0 ? (
					<Typography variant="body2" color="text.secondary">
						No matching surplus → deficit material flows between bases in this
						Empire yet.
					</Typography>
				) : routesView === "graph" ? (
					<EmpireSupplyGraph routes={routes} />
				) : (
					<TableContainer sx={{ overflowX: "hidden" }}>
						<Table
							size="small"
							sx={{
								tableLayout: "fixed",
								width: "100%",
								"& td, & th": { px: 0.65, py: 0.5 },
							}}
						>
							<TableHead>
								<TableRow>
									<TableCell sx={{ fontWeight: 800, width: 64 }}>Mat</TableCell>
									<TableCell sx={{ fontWeight: 800 }}>From Base</TableCell>
									<TableCell sx={{ fontWeight: 800 }}>To Base</TableCell>
									<TableCell align="right" sx={{ fontWeight: 800, width: 68 }}>
										Qty/d
									</TableCell>
									<TableCell align="right" sx={{ fontWeight: 800, width: 92 }}>
										Freight/d
									</TableCell>
									<TableCell align="right" sx={{ fontWeight: 800, width: 76 }}>
										Dist
									</TableCell>
								</TableRow>
							</TableHead>
							<TableBody>
								{routes.map((r, i) => (
									<TableRow
										key={`${r.ticker}-${r.fromPlan.id}-${r.toPlan.id}-${i}`}
										hover
									>
										<TableCell>
											<MaterialBadge ticker={r.ticker} />
										</TableCell>
										<TableCell sx={{ overflow: "hidden" }}>
											<Typography variant="body2" fontWeight={600} noWrap>
												{r.fromPlan.name}
											</Typography>
											<Typography
												variant="caption"
												color="text.secondary"
												noWrap
												display="block"
											>
												{r.fromPlan.planet_natural_id || r.fromPlan.planet_id}
											</Typography>
										</TableCell>
										<TableCell sx={{ overflow: "hidden" }}>
											<Typography variant="body2" fontWeight={600} noWrap>
												{r.toPlan.name}
											</Typography>
											<Typography
												variant="caption"
												color="text.secondary"
												noWrap
												display="block"
											>
												{r.toPlan.planet_natural_id || r.toPlan.planet_id}
											</Typography>
										</TableCell>
										<TableCell align="right" sx={{ ...numSx, fontWeight: 700 }}>
											{r.qtyPerDay.toFixed(1)}
										</TableCell>
										<TableCell align="right" sx={numSx}>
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
													sx={{ fontSize: "0.7rem", ...numSx }}
												>
													{r.volPerDay.toFixed(1)} m³
												</Typography>
												<Typography
													variant="caption"
													color="text.secondary"
													sx={{ fontSize: "0.68rem", ...numSx }}
												>
													{r.wgtPerDay.toFixed(1)} t
												</Typography>
											</Box>
										</TableCell>
										<TableCell align="right" sx={numSx}>
											{r.jumps !== null ? `${r.jumps}j` : "—"}
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					</TableContainer>
				)}
			</Card>

			{/* 2. External Imports vs Exports (Pie Charts + Legends) */}
			<Box
				sx={{
					display: "grid",
					gridTemplateColumns: {
						xs: "1fr",
						lg: "minmax(0, 1fr) minmax(0, 1fr)",
					},
					gap: 1.5,
					minWidth: 0,
				}}
			>
				<SupplyPieCard
					title={`External Imports Needed (${supplyDays}d)`}
					items={externalImports}
					supplyDays={supplyDays}
					isImport={true}
					hasStorageData={hasStorageData}
				/>
				<SupplyPieCard
					title={`External Exports Available (${supplyDays}d)`}
					items={externalExports}
					supplyDays={supplyDays}
					isImport={false}
					hasStorageData={hasStorageData}
				/>
			</Box>

			<Snackbar
				open={Boolean(toast)}
				autoHideDuration={3000}
				onClose={() => setToast(null)}
				message={toast}
			/>
		</Box>
	);
};

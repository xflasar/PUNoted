import React, { useMemo, useState } from "react";
import {
	Box,
	Button,
	Chip,
	InputAdornment,
	Paper,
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
import { Search as SearchIcon } from "@mui/icons-material";
import MaterialBadge from "../../../cosm/components/materialbadge";
import { formatCurrency } from "../../../components/basemanager/helpers";
import type { EmpireProductionAnalysis } from "../empireAnalytics";

export interface EmpireProductionTabProps {
	analysis: EmpireProductionAnalysis;
	getCategory?: (ticker: string) => string;
	dailyRepairCost?: number;
}

type StatusFilter = "all" | "deficit" | "surplus" | "balanced";

const numSx = {
	fontVariantNumeric: "tabular-nums",
	whiteSpace: "nowrap",
} as const;

function hashHue(str: string): number {
	let h = 0;
	for (let i = 0; i < str.length; i++) {
		h = (h * 31 + str.charCodeAt(i)) >>> 0;
	}
	return h % 360;
}

function uniqueColor(key: string): string {
	const hue = hashHue(key);
	return `hsl(${hue}, 68%, 56%)`;
}

export const EmpireProductionTab: React.FC<EmpireProductionTabProps> = ({
	analysis,
	getCategory,
	dailyRepairCost = 0,
}) => {
	const [search, setSearch] = useState("");
	const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
	const [chartMetric, setChartMetric] = useState<"value" | "units">("value");
	const [pieGroup, setPieGroup] = useState<"material" | "category">("material");
	const [tableView, setTableView] = useState<"classic" | "grouped">("grouped");
	const [collapsedCats, setCollapsedCats] = useState<Record<string, boolean>>(
		{},
	);
	const [breakdownExpanded, setBreakdownExpanded] = useState<boolean>(() => {
		try {
			return localStorage.getItem("punoted_mat_breakdown_expanded") !== "0";
		} catch {
			return true;
		}
	});
	const toggleBreakdownExpanded = () => {
		setBreakdownExpanded((prev) => {
			const next = !prev;
			try {
				localStorage.setItem(
					"punoted_mat_breakdown_expanded",
					next ? "1" : "0",
				);
			} catch {}
			return next;
		});
	};

	const filteredMaterials = useMemo(() => {
		const q = search.trim().toLowerCase();
		return analysis.materials.filter((m) => {
			if (statusFilter !== "all" && m.status !== statusFilter) return false;
			if (!q) return true;
			if (m.ticker.toLowerCase().includes(q)) return true;
			return (
				m.producers.some(
					(p) =>
						p.planName.toLowerCase().includes(q) ||
						p.planetLabel.toLowerCase().includes(q),
				) ||
				m.consumers.some(
					(c) =>
						c.planName.toLowerCase().includes(q) ||
						c.planetLabel.toLowerCase().includes(q),
				)
			);
		});
	}, [analysis.materials, search, statusFilter]);

	const { totals } = analysis;

	const pieStats = useMemo(() => {
		const metricVal = (m: (typeof analysis.materials)[number]) =>
			chartMetric === "value" ? m.dailyNetValue : m.netDelta;

		type SliceItem = {
			key: string;
			label: string;
			value: number;
			color: string;
			clickable: boolean;
		};

		const surplusItems: SliceItem[] = [];
		const deficitItems: SliceItem[] = [];

		if (pieGroup === "material") {
			for (const m of analysis.materials) {
				const v = metricVal(m);
				if (v > 0.01) {
					surplusItems.push({
						key: m.ticker,
						label: m.ticker,
						value: v,
						color: uniqueColor(m.ticker),
						clickable: true,
					});
				} else if (v < -0.01) {
					deficitItems.push({
						key: m.ticker,
						label: m.ticker,
						value: Math.abs(v),
						color: uniqueColor(m.ticker),
						clickable: true,
					});
				}
			}
		} else {
			const surpMap = new Map<string, number>();
			const defMap = new Map<string, number>();
			for (const m of analysis.materials) {
				const v = metricVal(m);
				const cat = (getCategory ? getCategory(m.ticker) : "other") || "other";
				const catLabel = cat.charAt(0).toUpperCase() + cat.slice(1);
				if (v > 0.01) surpMap.set(catLabel, (surpMap.get(catLabel) || 0) + v);
				else if (v < -0.01)
					defMap.set(catLabel, (defMap.get(catLabel) || 0) + Math.abs(v));
			}
			for (const [k, v] of surpMap.entries()) {
				surplusItems.push({
					key: k,
					label: k,
					value: v,
					color: uniqueColor(`cat:${k}`),
					clickable: false,
				});
			}
			for (const [k, v] of defMap.entries()) {
				deficitItems.push({
					key: k,
					label: k,
					value: v,
					color: uniqueColor(`cat:${k}`),
					clickable: false,
				});
			}
		}

		if (chartMetric === "value" && dailyRepairCost > 0.01) {
			deficitItems.push({
				key: "__repair__",
				label: "Repair",
				value: dailyRepairCost,
				color: "#a855f7",
				clickable: false,
			});
		}

		surplusItems.sort((a, b) => b.value - a.value);
		deficitItems.sort((a, b) => b.value - a.value);
		const surplusTotal = surplusItems.reduce((s, it) => s + it.value, 0);
		const deficitTotal = deficitItems.reduce((s, it) => s + it.value, 0);
		return { surplusItems, deficitItems, surplusTotal, deficitTotal };
	}, [analysis.materials, chartMetric, pieGroup, getCategory, dailyRepairCost]);

	const renderPie = (
		items: Array<{
			key: string;
			label: string;
			value: number;
			color: string;
			clickable: boolean;
		}>,
		total: number,
		title: string,
		accent: string,
		sign: "+" | "-",
	) => {
		const size = 96;
		const cx = size / 2;
		const cy = size / 2;
		const r = 40;
		let startAngle = -Math.PI / 2;
		const slices =
			total > 0
				? items.map((it) => {
						const frac = it.value / total;
						const angle = frac * Math.PI * 2;
						const endAngle = startAngle + angle;
						const x1 = cx + r * Math.cos(startAngle);
						const y1 = cy + r * Math.sin(startAngle);
						const x2 = cx + r * Math.cos(endAngle);
						const y2 = cy + r * Math.sin(endAngle);
						const largeArc = angle > Math.PI ? 1 : 0;
						const d =
							items.length === 1
								? `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx - 0.01} ${cy - r} Z`
								: `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} Z`;
						startAngle = endAngle;
						return { ...it, pct: frac * 100, d };
					})
				: [];

		const totalLabel =
			chartMetric === "value"
				? `${sign}${formatCurrency(total)}/d`
				: `${sign}${total.toFixed(1)}/d`;

		return (
			<Box
				sx={{ display: "flex", alignItems: "center", gap: 1.5, minWidth: 0 }}
			>
				<svg
					width={size}
					height={size}
					viewBox={`0 0 ${size} ${size}`}
					style={{ flexShrink: 0 }}
				>
					{slices.length === 0 ? (
						<circle cx={cx} cy={cy} r={r} fill="rgba(255,255,255,0.06)" />
					) : (
						slices.map((sl) => {
							const isActive = sl.clickable && search.toUpperCase() === sl.key;
							return (
								<Tooltip
									key={sl.key}
									title={`${sl.label}: ${sign}${chartMetric === "value" ? formatCurrency(sl.value) : sl.value.toFixed(1)}/d (${sl.pct.toFixed(1)}%)${sl.clickable ? " — click to filter" : ""}`}
								>
									<path
										d={sl.d}
										fill={sl.color}
										stroke="rgba(14,14,30,0.9)"
										strokeWidth="1.2"
										opacity={sl.clickable && search && !isActive ? 0.35 : 0.94}
										style={{
											cursor: sl.clickable ? "pointer" : "default",
											transition: "opacity 0.12s",
										}}
										onClick={() => {
											if (sl.clickable) setSearch(isActive ? "" : sl.key);
										}}
									/>
								</Tooltip>
							);
						})
					)}
				</svg>

				<Box
					sx={{
						minWidth: 0,
						flex: 1,
						display: "flex",
						flexDirection: "column",
						gap: 0.45,
					}}
				>
					<Box
						sx={{
							display: "flex",
							alignItems: "baseline",
							gap: 1,
							flexWrap: "wrap",
						}}
					>
						<Typography
							sx={{
								fontSize: "0.72rem",
								fontWeight: 800,
								color: "text.secondary",
								letterSpacing: 0.4,
							}}
						>
							{title}
						</Typography>
						<Typography
							sx={{
								fontSize: "0.78rem",
								fontWeight: 800,
								color: accent,
								...numSx,
							}}
						>
							{totalLabel}
						</Typography>
					</Box>
					{slices.length === 0 ? (
						<Typography sx={{ fontSize: "0.7rem", color: "text.disabled" }}>
							None
						</Typography>
					) : (
						<Box
							sx={{
								display: "flex",
								flexWrap: "wrap",
								gap: 0.45,
								maxHeight: breakdownExpanded ? "none" : 160,
								overflowY: breakdownExpanded ? "visible" : "auto",
							}}
						>
							{slices.map((sl) => {
								const isActive =
									sl.clickable && search.toUpperCase() === sl.key;
								return sl.clickable ? (
									<Box
										key={sl.key}
										onClick={() => setSearch(isActive ? "" : sl.key)}
										sx={{
											display: "inline-flex",
											alignItems: "center",
											gap: 0.45,
											px: 0.4,
											py: 0.15,
											borderRadius: 1,
											borderLeft: `3px solid ${sl.color}`,
											bgcolor: isActive
												? "rgba(255,255,255,0.16)"
												: "rgba(255,255,255,0.05)",
											cursor: "pointer",
											transition: "background-color 0.12s",
											"&:hover": { bgcolor: "rgba(255,255,255,0.12)" },
										}}
									>
										<Box
											sx={{
												display: "inline-flex",
												alignItems: "center",
												transform: "scale(0.68)",
												transformOrigin: "left center",
												mr: -1.3,
											}}
										>
											<MaterialBadge ticker={sl.key} />
										</Box>
										<Typography
											sx={{
												fontSize: "0.66rem",
												fontWeight: 700,
												color: "#e2e8f0",
												...numSx,
											}}
										>
											{sl.pct.toFixed(0)}%
										</Typography>
									</Box>
								) : (
									<Chip
										key={sl.key}
										size="small"
										label={`${sl.label} ${sl.pct.toFixed(0)}%`}
										sx={{
											height: 19,
											fontSize: "0.66rem",
											fontWeight: 700,
											bgcolor: "rgba(255,255,255,0.06)",
											color: "#e2e8f0",
											borderLeft: `3px solid ${sl.color}`,
											"& .MuiChip-label": { px: 0.65 },
										}}
									/>
								);
							})}
						</Box>
					)}
				</Box>
			</Box>
		);
	};

	return (
		<Box
			sx={{
				flex: 1,
				minHeight: 0,
				display: "flex",
				flexDirection: "column",
				gap: 1,
				minWidth: 0,
				overflowY: "auto",
				pr: 0.25,
			}}
		>
			{/* Dual Pie Charts: Profit (Surplus) vs Expense (Deficit + Repair) */}
			{analysis.materials.length > 0 && (
				<Paper
					variant="outlined"
					sx={{
						px: 1.5,
						py: 1.1,
						bgcolor: "rgba(14, 14, 30, 0.72)",
						display: "flex",
						flexDirection: "column",
						gap: 0.85,
						flexShrink: 0,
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
						<Stack
							direction="row"
							spacing={1.25}
							alignItems="baseline"
							useFlexGap
							flexWrap="wrap"
						>
							<Typography
								sx={{
									fontSize: "0.72rem",
									fontWeight: 800,
									letterSpacing: 0.5,
									color: "text.secondary",
								}}
							>
								MATERIAL BREAKDOWN
							</Typography>
							<Typography sx={{ fontSize: "0.7rem", color: "#94a3b8" }}>
								{totals.surplusCount} surplus · {totals.deficitCount} deficit ·{" "}
								{totals.balancedCount} balanced
							</Typography>
						</Stack>
						<Stack direction="row" spacing={1} alignItems="center">
							<ToggleButtonGroup
								size="small"
								exclusive
								value={pieGroup}
								onChange={(_, val) => {
									if (val) setPieGroup(val);
								}}
							>
								<ToggleButton
									value="material"
									sx={{
										px: 0.85,
										py: 0.15,
										fontSize: "0.66rem",
										fontWeight: 700,
										textTransform: "none",
									}}
								>
									Materials
								</ToggleButton>
								<ToggleButton
									value="category"
									sx={{
										px: 0.85,
										py: 0.15,
										fontSize: "0.66rem",
										fontWeight: 700,
										textTransform: "none",
									}}
								>
									Categories
								</ToggleButton>
							</ToggleButtonGroup>
							<ToggleButtonGroup
								size="small"
								exclusive
								value={chartMetric}
								onChange={(_, val) => {
									if (val) setChartMetric(val);
								}}
							>
								<ToggleButton
									value="value"
									sx={{
										px: 0.85,
										py: 0.15,
										fontSize: "0.66rem",
										fontWeight: 700,
										textTransform: "none",
									}}
								>
									Money / day
								</ToggleButton>
								<ToggleButton
									value="units"
									sx={{
										px: 0.85,
										py: 0.15,
										fontSize: "0.66rem",
										fontWeight: 700,
										textTransform: "none",
									}}
								>
									Units / day
								</ToggleButton>
							</ToggleButtonGroup>
							<Button
								size="small"
								variant="outlined"
								onClick={toggleBreakdownExpanded}
								sx={{
									px: 0.85,
									py: 0.2,
									minWidth: 0,
									fontSize: "0.66rem",
									fontWeight: 700,
									textTransform: "none",
									lineHeight: 1.5,
									borderColor: breakdownExpanded
										? "primary.main"
										: "rgba(255,255,255,0.2)",
								}}
							>
								{breakdownExpanded ? "Compact" : "Show all"}
							</Button>
						</Stack>
					</Box>

					<Box
						sx={{
							display: "grid",
							gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" },
							gap: 2,
							alignItems: "center",
						}}
					>
						{renderPie(
							pieStats.surplusItems,
							pieStats.surplusTotal,
							"PROFIT (SURPLUS)",
							"#4ade80",
							"+",
						)}
						{renderPie(
							pieStats.deficitItems,
							pieStats.deficitTotal,
							"EXPENSE (DEFICIT)",
							"#f87171",
							"-",
						)}
					</Box>
				</Paper>
			)}
			{/* Filter Bar */}
			<Paper
				variant="outlined"
				sx={{
					p: 1,
					bgcolor: "rgba(14, 14, 30, 0.72)",
					display: "flex",
					flexWrap: "wrap",
					alignItems: "center",
					justifyContent: "space-between",
					gap: 1,
				}}
			>
				<TextField
					size="small"
					placeholder="Filter by ticker, plan, or planet..."
					value={search}
					onChange={(e) => setSearch(e.target.value)}
					sx={{ minWidth: { xs: "100%", sm: 220 }, flex: { sm: "0 1 260px" } }}
					slotProps={{
						input: {
							startAdornment: (
								<InputAdornment position="start">
									<SearchIcon fontSize="small" color="action" />
								</InputAdornment>
							),
						},
					}}
				/>

				<Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
					<ToggleButtonGroup
						size="small"
						exclusive
						value={tableView}
						onChange={(_, val) => {
							if (val) setTableView(val);
						}}
					>
						<ToggleButton
							value="classic"
							sx={{
								px: 0.9,
								py: 0.35,
								fontSize: "0.7rem",
								fontWeight: 700,
								textTransform: "none",
							}}
						>
							Classic
						</ToggleButton>
						<ToggleButton
							value="grouped"
							sx={{
								px: 0.9,
								py: 0.35,
								fontSize: "0.7rem",
								fontWeight: 700,
								textTransform: "none",
							}}
						>
							Grouped
						</ToggleButton>
					</ToggleButtonGroup>

					<ToggleButtonGroup
						size="small"
						exclusive
						value={statusFilter}
						onChange={(_, val) => {
							if (val) setStatusFilter(val);
						}}
						sx={{ flexWrap: "wrap" }}
					>
						<ToggleButton
							value="all"
							sx={{ px: 1.1, py: 0.35, fontSize: "0.72rem", fontWeight: 700 }}
						>
							All ({analysis.materials.length})
						</ToggleButton>
						<ToggleButton
							value="deficit"
							sx={{ px: 1.1, py: 0.35, fontSize: "0.72rem", fontWeight: 700 }}
						>
							Deficits ({totals.deficitCount})
						</ToggleButton>
						<ToggleButton
							value="surplus"
							sx={{ px: 1.1, py: 0.35, fontSize: "0.72rem", fontWeight: 700 }}
						>
							Surpluses ({totals.surplusCount})
						</ToggleButton>
						<ToggleButton
							value="balanced"
							sx={{ px: 1.1, py: 0.35, fontSize: "0.72rem", fontWeight: 700 }}
						>
							Balanced ({totals.balancedCount})
						</ToggleButton>
					</ToggleButtonGroup>
				</Stack>
			</Paper>

			{/* Empire Material I/O Breakdown Table (Zero Horizontal Scroll, 100% remaining height) */}
			<TableContainer
				data-tour-id="tour-material-table"
				component={Paper}
				variant="outlined"
				sx={{
					flex: "1 0 360px",
					minHeight: 360,
					bgcolor: "rgba(14, 14, 30, 0.72)",
					overflowY: "auto",
					overflowX: "hidden",
				}}
			>
				<Table
					size="small"
					stickyHeader
					sx={{
						tableLayout: "fixed",
						width: "100%",
						"& td, & th": { px: 0.65, py: 0.5 },
					}}
				>
					<TableHead>
						<TableRow>
							<TableCell
								sx={{ fontWeight: 900, whiteSpace: "nowrap", width: 82 }}
							>
								Ticker
							</TableCell>
							<TableCell
								align="right"
								sx={{
									fontWeight: 800,
									whiteSpace: "nowrap",
									width: tableView === "grouped" ? 96 : 88,
								}}
							>
								P / C
							</TableCell>
							<TableCell
								align="right"
								sx={{ fontWeight: 800, whiteSpace: "nowrap", width: 82 }}
							>
								Net Δ
							</TableCell>
							<TableCell sx={{ fontWeight: 800 }}>Sourcing</TableCell>
							<TableCell
								align="right"
								sx={{ fontWeight: 800, whiteSpace: "nowrap", width: 92 }}
							>
								Value / d
							</TableCell>
						</TableRow>
					</TableHead>
					<TableBody>
						{filteredMaterials.length === 0 ? (
							<TableRow>
								<TableCell colSpan={5} align="center" sx={{ py: 4 }}>
									<Typography variant="body2" color="text.secondary">
										No materials match the current filter.
									</Typography>
								</TableCell>
							</TableRow>
						) : (
							(() => {
								const orderedGroups: Array<{
									label: string;
									color: string;
									rows: typeof filteredMaterials;
									subtotal: number;
								}> = [];
								if (tableView === "grouped") {
									const gMap = new Map<
										string,
										{
											label: string;
											color: string;
											rows: typeof filteredMaterials;
											subtotal: number;
										}
									>();
									for (const row of filteredMaterials) {
										const rawCat =
											(getCategory ? getCategory(row.ticker) : "other") ||
											"other";
										const label =
											rawCat.charAt(0).toUpperCase() + rawCat.slice(1);
										let g = gMap.get(label);
										if (!g) {
											g = {
												label,
												color: uniqueColor(`cat:${label}`),
												rows: [],
												subtotal: 0,
											};
											gMap.set(label, g);
										}
										g.rows.push(row);
										g.subtotal += row.dailyNetValue || 0;
									}
									orderedGroups.push(
										...Array.from(gMap.values()).sort(
											(a, b) => Math.abs(b.subtotal) - Math.abs(a.subtotal),
										),
									);
								} else {
									orderedGroups.push({
										label: "",
										color: "",
										rows: filteredMaterials,
										subtotal: 0,
									});
								}

								return orderedGroups.map((group) => {
									const isCollapsed =
										tableView === "grouped" &&
										Boolean(collapsedCats[group.label]);
									return (
										<React.Fragment key={group.label || "__all__"}>
											{tableView === "grouped" && (
												<TableRow
													onClick={() =>
														setCollapsedCats((prev) => ({
															...prev,
															[group.label]: !prev[group.label],
														}))
													}
													sx={{
														cursor: "pointer",
														bgcolor: "rgba(255,255,255,0.04)",
														"&:hover": { bgcolor: "rgba(255,255,255,0.08)" },
													}}
												>
													<TableCell
														colSpan={4}
														sx={{
															borderLeft: `3px solid ${group.color}`,
															py: 0.45,
															fontWeight: 800,
															fontSize: "0.74rem",
															color: "#e2e8f0",
														}}
													>
														{isCollapsed ? "▸ " : "▾ "}
														{group.label}{" "}
														<Typography
															component="span"
															sx={{
																fontSize: "0.66rem",
																color: "text.secondary",
																fontWeight: 600,
																ml: 0.5,
															}}
														>
															({group.rows.length})
														</Typography>
													</TableCell>
													<TableCell
														align="right"
														sx={{
															...numSx,
															py: 0.45,
															fontWeight: 800,
															fontSize: "0.74rem",
															color:
																group.subtotal >= 0 ? "#4ade80" : "#f87171",
														}}
													>
														{group.subtotal >= 0 ? "+" : "-"}
														{formatCurrency(Math.abs(group.subtotal))}
													</TableCell>
												</TableRow>
											)}
											{!isCollapsed &&
												group.rows.map((row) => {
													const selfPct =
														row.totalCons > 0
															? Math.min(
																	100,
																	(row.totalProd / row.totalCons) * 100,
																)
															: 100;
													const buyPct = Math.max(0, 100 - selfPct);

													return (
														<TableRow key={row.ticker} hover>
															<TableCell
																sx={{
																	pl: tableView === "grouped" ? 2 : undefined,
																}}
															>
																<MaterialBadge ticker={row.ticker} />
															</TableCell>
															<TableCell align="right" sx={numSx}>
																<Box
																	sx={{
																		display: "flex",
																		flexDirection: "column",
																		alignItems: "flex-end",
																		gap: 0.15,
																	}}
																>
																	<Typography
																		variant="caption"
																		sx={{
																			fontSize: "0.72rem",
																			fontWeight: 600,
																			color:
																				row.totalProd > 0
																					? "success.light"
																					: "text.disabled",
																			lineHeight: 1.2,
																			...numSx,
																		}}
																	>
																		+{row.totalProd.toFixed(1)}
																	</Typography>
																	<Typography
																		variant="caption"
																		sx={{
																			fontSize: "0.72rem",
																			fontWeight: 600,
																			color:
																				row.totalCons > 0
																					? "error.light"
																					: "text.disabled",
																			lineHeight: 1.2,
																			...numSx,
																		}}
																	>
																		-{row.totalCons.toFixed(1)}
																	</Typography>
																	{tableView === "grouped" &&
																		row.totalCons > 0 && (
																			<Tooltip
																				title={`${selfPct.toFixed(0)}% covered by your bases, ${buyPct.toFixed(0)}% deficit`}
																			>
																				<Box
																					sx={{
																						display: "flex",
																						width: 64,
																						height: 4,
																						borderRadius: 99,
																						overflow: "hidden",
																						bgcolor: "rgba(255,255,255,0.08)",
																						mt: 0.15,
																					}}
																				>
																					<Box
																						sx={{
																							width: `${selfPct}%`,
																							bgcolor: "#22c55e",
																						}}
																					/>
																					<Box
																						sx={{
																							width: `${buyPct}%`,
																							bgcolor: "#ef4444",
																						}}
																					/>
																				</Box>
																			</Tooltip>
																		)}
																</Box>
															</TableCell>
															<TableCell
																align="right"
																sx={{
																	...numSx,
																	fontWeight: 800,
																	fontSize: "0.78rem",
																	color:
																		row.status === "surplus"
																			? "success.main"
																			: row.status === "deficit"
																				? "warning.main"
																				: "text.secondary",
																}}
															>
																{row.netDelta >= 0 ? "+" : ""}
																{row.netDelta.toFixed(2)}
															</TableCell>
															<TableCell
																sx={{
																	minWidth: 0,
																	whiteSpace: "normal",
																	overflow: "hidden",
																}}
															>
																<Stack
																	direction="row"
																	spacing={0.4}
																	useFlexGap
																	alignItems="center"
																	sx={{ width: "100%", flexWrap: "wrap" }}
																>
																	{(() => {
																		const byPlanet = new Map<
																			string,
																			{
																				planetCode: string;
																				net: number;
																				details: string[];
																			}
																		>();
																		for (const p of row.producers) {
																			const code = p.planetLabel.split(" ")[0];
																			const cur = byPlanet.get(code) || {
																				planetCode: code,
																				net: 0,
																				details: [],
																			};
																			cur.net += p.amount;
																			cur.details.push(
																				`${p.planName}: +${p.amount.toFixed(2)}/d`,
																			);
																			byPlanet.set(code, cur);
																		}
																		for (const c of row.consumers) {
																			const code = c.planetLabel.split(" ")[0];
																			const cur = byPlanet.get(code) || {
																				planetCode: code,
																				net: 0,
																				details: [],
																			};
																			cur.net -= c.amount;
																			cur.details.push(
																				`${c.planName}: -${c.amount.toFixed(2)}/d`,
																			);
																			byPlanet.set(code, cur);
																		}
																		return Array.from(byPlanet.values())
																			.sort(
																				(a, b) =>
																					Math.abs(b.net) - Math.abs(a.net),
																			)
																			.map((pl) => (
																				<Tooltip
																					key={pl.planetCode}
																					title={pl.details.join(" | ")}
																				>
																					<Chip
																						size="small"
																						variant="outlined"
																						color={
																							pl.net >= 0 ? "success" : "error"
																						}
																						label={`${pl.planetCode} ${pl.net >= 0 ? "+" : ""}${pl.net.toFixed(1)}`}
																						sx={{
																							height: 18,
																							fontSize: "0.62rem",
																							...numSx,
																						}}
																					/>
																				</Tooltip>
																			));
																	})()}
																</Stack>
															</TableCell>
															<TableCell
																align="right"
																sx={{
																	...numSx,
																	fontWeight: 700,
																	fontSize: "0.78rem",
																	color:
																		row.unitPrice <= 0
																			? "text.disabled"
																			: row.dailyNetValue >= 0
																				? "success.main"
																				: "error.main",
																}}
															>
																{row.unitPrice > 0
																	? `${row.dailyNetValue >= 0 ? "+" : "-"}$${formatCurrency(Math.abs(row.dailyNetValue))}`
																	: "—"}
															</TableCell>
														</TableRow>
													);
												})}
										</React.Fragment>
									);
								});
							})()
						)}
						{tableView === "grouped" && dailyRepairCost > 0.01 && (
							<TableRow sx={{ bgcolor: "rgba(168, 85, 247, 0.08)" }}>
								<TableCell
									sx={{
										borderLeft: "3px solid #a855f7",
										fontWeight: 800,
										color: "#c084fc",
										fontSize: "0.72rem",
									}}
								>
									REPAIR
								</TableCell>
								<TableCell
									align="right"
									sx={{ color: "text.disabled", fontSize: "0.7rem" }}
								>
									—
								</TableCell>
								<TableCell
									align="right"
									sx={{ color: "text.disabled", fontSize: "0.7rem" }}
								>
									—
								</TableCell>
								<TableCell sx={{ fontSize: "0.7rem", color: "#cbd5e1" }}>
									Daily building repair across active bases
								</TableCell>
								<TableCell
									align="right"
									sx={{
										...numSx,
										fontWeight: 800,
										fontSize: "0.78rem",
										color: "#c084fc",
									}}
								>
									-{formatCurrency(dailyRepairCost)}
								</TableCell>
							</TableRow>
						)}
					</TableBody>
				</Table>
			</TableContainer>
		</Box>
	);
};

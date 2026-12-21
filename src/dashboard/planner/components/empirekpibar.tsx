import React from "react";
import {
	Box,
	Card,
	CardContent,
	Chip,
	Divider,
	Grid,
	Paper,
	Stack,
	Tooltip,
	Typography,
} from "@mui/material";
import { ChevronRight as ChevronRightIcon } from "@mui/icons-material";
import { formatCurrency } from "../../../components/basemanager/helpers";
import type {
	BasePlanRecord,
	EmpireRecord,
	EmpireSector,
	GuideCoopAssignment,
} from "../types";

export interface EmpireKpiBarProps {
	selectedEmpire: EmpireRecord | null;
	myPlans: BasePlanRecord[];
	sidebarCollapsed: boolean;
	setSidebarCollapsed: (v: boolean) => void;
	empireAnalytics: any;
	empireGetPrice: (ticker: string) => number;
	kpiFinancialMode: "mats" | "bases";
	setKpiFinancialMode: (v: "mats" | "bases") => void;
	sectors: EmpireSector[];
	planSectors: Record<string, string>;
	guideCoopBySector: Record<string, GuideCoopAssignment[]>;
	sectorFocusId: string | null;
	setSectorFocusId: (v: string | null) => void;
	livePlanCount: number;
}

export const EmpireKpiBar: React.FC<EmpireKpiBarProps> = ({
	selectedEmpire,
	myPlans,
	sidebarCollapsed,
	setSidebarCollapsed,
	empireAnalytics,
	empireGetPrice,
	kpiFinancialMode,
	setKpiFinancialMode,
	sectors,
	planSectors,
	guideCoopBySector,
	sectorFocusId,
	setSectorFocusId,
	livePlanCount,
}) => {
	return (
		<>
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
									? empireAnalytics.totalCapEx / empireAnalytics.totalProfit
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
									.filter((e) => (Number((e as any).workforceCost) || 0) > 0)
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
																	kpiFinancialMode === m ? "filled" : "outlined"
																}
																color={
																	kpiFinancialMode === m ? "primary" : "default"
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
															netSupply >= 0 ? "info.light" : "error.light"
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
													Area {Math.round(totalUsedArea).toLocaleString()} /{" "}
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
							variant={sectorFocusId === "__live__" ? "filled" : "outlined"}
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
								color: sectorFocusId === "__live__" ? "#07110b" : "#4ade80",
							}}
						/>
					)}
					{sectors.map((sec) => {
						const isFocused = sectorFocusId === sec.id;
						const ownCnt = myPlans.filter(
							(p) => planSectors[p.id] === sec.id,
						).length;
						const linkedSet = new Set<string>();
						for (const a of ((sec as any).coopAssignments || []) as any[]) {
							if (
								a?.mode === "live" &&
								a?.planId &&
								!myPlans.some(
									(mp) => mp.id === a.planId && planSectors[mp.id] === sec.id,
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
									(mp) => mp.id === a.planId && planSectors[mp.id] === sec.id,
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
								onClick={() => setSectorFocusId(isFocused ? null : sec.id)}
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
								(!planSectors[p.id] || !validSecIds.has(planSectors[p.id])),
						).length;
						if (unCnt === 0) return null;
						return (
							<Chip
								size="small"
								label={`Unassigned (${unCnt})`}
								color={
									sectorFocusId === "__unassigned__" ? "default" : "default"
								}
								variant={
									sectorFocusId === "__unassigned__" ? "filled" : "outlined"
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
		</>
	);
};

import React from "react";
import {
	Button,
	Chip,
	IconButton,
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
import {
	Add as AddIcon,
	Delete as DeleteIcon,
	OpenInNew as OpenInNewIcon,
	Public as PublicIcon,
	RocketLaunch as RocketLaunchIcon,
	Share as ShareIcon,
} from "@mui/icons-material";
import { formatCurrency } from "../../../components/basemanager/helpers";
import {
	buildPlanMetricsSummary,
	getPlanetEnvironmentTags,
	normalizeCogcProgram,
} from "../planetutils";
import type { BasePlanRecord, EmpireRecord, PlannerPlanet } from "../types";

export interface PlansTableProps {
	plansList: BasePlanRecord[];
	showOwner: boolean;
	selectedEmpire: EmpireRecord | null;
	planetById: Map<string, PlannerPlanet>;
	distancesBySystem: Map<string, { jumps: number; distance?: number }>;
	planMetricsMap: Map<string, { dailyProfit: number; capEx: number }>;
	onOpenPlan: (planId: string) => void;
	onCreatePlan: () => void;
	onSharePlan: (plan: BasePlanRecord) => void;
	onDeletePlan: (plan: BasePlanRecord) => void;
}

export const PlansTable: React.FC<PlansTableProps> = ({
	plansList,
	showOwner,
	selectedEmpire,
	planetById,
	distancesBySystem,
	planMetricsMap,
	onOpenPlan,
	onCreatePlan,
	onSharePlan,
	onDeletePlan,
}) => {
	if (plansList.length === 0) {
		return (
			<Paper
				variant="outlined"
				sx={{ p: 4, textAlign: "center", bgcolor: "rgba(14, 14, 30, 0.72)" }}
			>
				<Typography color="text.secondary" sx={{ mb: 1.5 }}>
					{showOwner
						? "No base plans shared with you yet."
						: selectedEmpire
							? `No base plans in "${selectedEmpire.name}" yet.`
							: "Create an Empire first to start planning bases."}
				</Typography>
				{!showOwner && selectedEmpire && selectedEmpire.role !== "viewer" && (
					<Button
						variant="contained"
						startIcon={<AddIcon />}
						onClick={onCreatePlan}
					>
						Create First Base Plan
					</Button>
				)}
			</Paper>
		);
	}

	return (
		<TableContainer
			component={Paper}
			variant="outlined"
			sx={{ bgcolor: "rgba(14, 14, 30, 0.72)", overflowX: "auto" }}
		>
			<Table size="small">
				<TableHead>
					<TableRow>
						<TableCell sx={{ fontWeight: 800 }}>Plan</TableCell>
						<TableCell sx={{ fontWeight: 800 }}>Planet</TableCell>
						<TableCell sx={{ fontWeight: 800 }}>COGC</TableCell>
						<TableCell align="right" sx={{ fontWeight: 800 }}>
							Buildings / Permits
						</TableCell>
						<TableCell align="right" sx={{ fontWeight: 800 }}>
							Daily Net
						</TableCell>
						{showOwner && (
							<TableCell sx={{ fontWeight: 800 }}>Owner / Role</TableCell>
						)}
						<TableCell align="right" sx={{ fontWeight: 800 }}>
							Actions
						</TableCell>
					</TableRow>
				</TableHead>
				<TableBody>
					{plansList.map((plan) => {
						const pMeta =
							planetById.get(plan.planet_id) ||
							(plan.planet_natural_id
								? planetById.get(plan.planet_natural_id)
								: undefined);
						const envTags = pMeta ? getPlanetEnvironmentTags(pMeta) : [];
						const dist = pMeta ? distancesBySystem.get(pMeta.systemid) : null;
						const quick = buildPlanMetricsSummary(plan);
						const evalMetrics = planMetricsMap.get(plan.id);
						const cogcLabel = plan.plan_data?.activeCogc
							? normalizeCogcProgram(plan.plan_data.activeCogc) || null
							: null;
						const profit = evalMetrics?.dailyProfit || 0;

						return (
							<TableRow key={plan.id} hover>
								<TableCell sx={{ minWidth: 160 }}>
									<Stack
										direction="row"
										spacing={0.75}
										alignItems="center"
										flexWrap="wrap"
										useFlexGap
									>
										<Typography
											variant="body2"
											fontWeight={700}
											sx={{
												cursor: "pointer",
												"&:hover": { color: "primary.light" },
											}}
											onClick={() => onOpenPlan(plan.id)}
										>
											{plan.name}
										</Typography>
										<Chip
											size="small"
											label={`v${plan.version}`}
											variant="outlined"
											sx={{
												height: 18,
												fontSize: "0.75rem",
												fontVariantNumeric: "tabular-nums",
											}}
										/>
										{plan.is_public && (
											<Tooltip title="Public Read-Only Link Enabled">
												<Chip
													size="small"
													color="success"
													icon={<PublicIcon sx={{ fontSize: 12 }} />}
													label="Public"
													sx={{ height: 18, fontSize: "0.75rem" }}
												/>
											</Tooltip>
										)}
									</Stack>
									{plan.description && (
										<Typography
											variant="caption"
											color="text.secondary"
											display="block"
											noWrap
											sx={{ maxWidth: 260 }}
										>
											{plan.description}
										</Typography>
									)}
								</TableCell>

								<TableCell sx={{ minWidth: 150 }}>
									<Stack spacing={0.4}>
										<Stack
											direction="row"
											spacing={0.6}
											alignItems="center"
											flexWrap="wrap"
											useFlexGap
										>
											<Typography
												variant="body2"
												fontWeight={600}
												sx={{ whiteSpace: "nowrap" }}
											>
												{plan.planet_natural_id || plan.planet_id}
												{plan.planet_name &&
												plan.planet_name !== plan.planet_natural_id
													? ` · ${plan.planet_name}`
													: ""}
											</Typography>
											{dist && (
												<Chip
													size="small"
													variant="outlined"
													icon={<RocketLaunchIcon sx={{ fontSize: 11 }} />}
													label={dist.jumps === 0 ? "0j" : `${dist.jumps}j`}
													sx={{
														height: 18,
														fontSize: "0.75rem",
														fontVariantNumeric: "tabular-nums",
													}}
												/>
											)}
										</Stack>
										{envTags.length > 0 && (
											<Stack
												direction="row"
												spacing={0.4}
												flexWrap="wrap"
												useFlexGap
											>
												{envTags.slice(0, 3).map((t) => (
													<Chip
														key={t.key}
														size="small"
														color={t.severity}
														variant="outlined"
														label={t.label}
														sx={{ height: 17, fontSize: "0.75rem" }}
													/>
												))}
											</Stack>
										)}
									</Stack>
								</TableCell>

								<TableCell>
									{cogcLabel ? (
										<Chip
											size="small"
											color="secondary"
											variant="outlined"
											label={cogcLabel}
											sx={{ height: 20, fontSize: "0.80rem" }}
										/>
									) : (
										<Typography variant="caption" color="text.disabled">
											—
										</Typography>
									)}
								</TableCell>

								<TableCell
									align="right"
									sx={{
										fontVariantNumeric: "tabular-nums",
										whiteSpace: "nowrap",
									}}
								>
									<Typography
										variant="body2"
										sx={{ fontVariantNumeric: "tabular-nums" }}
									>
										{quick.buildingCount} bld · {quick.permitsUsed}/
										{quick.permitsTotal}
									</Typography>
								</TableCell>

								<TableCell
									align="right"
									sx={{
										fontVariantNumeric: "tabular-nums",
										whiteSpace: "nowrap",
									}}
								>
									<Typography
										variant="body2"
										fontWeight={800}
										color={profit >= 0 ? "success.main" : "error.main"}
										sx={{ fontVariantNumeric: "tabular-nums" }}
									>
										{profit >= 0 ? "+" : "-"}${formatCurrency(Math.abs(profit))}
										/d
									</Typography>
								</TableCell>

								{showOwner && (
									<TableCell>
										<Stack direction="row" spacing={0.5} alignItems="center">
											<Typography variant="caption" noWrap>
												{plan.owner_name || "Unknown"}
											</Typography>
											<Chip
												size="small"
												label={plan.role}
												color={plan.role === "editor" ? "secondary" : "default"}
												sx={{ height: 18, fontSize: "0.75rem" }}
											/>
										</Stack>
									</TableCell>
								)}

								<TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
									<Stack
										direction="row"
										spacing={0.4}
										justifyContent="flex-end"
										alignItems="center"
									>
										<Button
											size="small"
											variant="contained"
											startIcon={<OpenInNewIcon sx={{ fontSize: 13 }} />}
											sx={{ py: 0.25, px: 1, fontSize: "0.80rem" }}
											onClick={() => onOpenPlan(plan.id)}
										>
											Open
										</Button>
										{plan.role === "owner" && (
											<>
												<Tooltip title="Share & Manage Collaborators">
													<IconButton
														size="small"
														onClick={() => onSharePlan(plan)}
													>
														<ShareIcon fontSize="small" />
													</IconButton>
												</Tooltip>
												<Tooltip title="Delete Plan">
													<IconButton
														size="small"
														color="error"
														onClick={() => onDeletePlan(plan)}
													>
														<DeleteIcon fontSize="small" />
													</IconButton>
												</Tooltip>
											</>
										)}
									</Stack>
								</TableCell>
							</TableRow>
						);
					})}
				</TableBody>
			</Table>
		</TableContainer>
	);
};

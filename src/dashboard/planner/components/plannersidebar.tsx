import React from "react";
import {
	Box,
	Button,
	Chip,
	Divider,
	FormControl,
	IconButton,
	MenuItem,
	Paper,
	Select,
	Stack,
	TextField,
	Tooltip,
	Typography,
} from "@mui/material";
import {
	Add as AddIcon,
	Architecture as ArchitectureIcon,
	ChevronLeft as ChevronLeftIcon,
	ChevronRight as ChevronRightIcon,
	Delete as DeleteIcon,
	Edit as EditIcon,
	Group as GroupIcon,
	InfoOutlined as InfoOutlinedIcon,
	Settings as SettingsIcon,
	Share as ShareIcon,
	SwapHoriz as SwapHorizIcon,
	Visibility as VisibilityIcon,
	VisibilityOff as VisibilityOffIcon,
} from "@mui/icons-material";
import { respondSectorInviteApi } from "../api";
import { formatPlanetLabel } from "../planHelpers";
import type {
	BasePlanRecord,
	EmpireRecord,
	EmpireSector,
	GuideCoopAssignment,
	PlannerPlanet,
} from "../types";

export interface PlannerSidebarProps {
	sidebarCollapsed: boolean;
	setSidebarCollapsed: (v: boolean) => void;
	empireList: EmpireRecord[];
	selectedEmpire: EmpireRecord | null;
	selectedEmpireId: string;
	setSelectedEmpireId: React.Dispatch<React.SetStateAction<string>>;
	activeEmpireObj: EmpireRecord | undefined;
	currentUserId: string;
	plannerBootstrap: any;
	refreshPlannerBootstrap: () => Promise<any>;
	myPlans: BasePlanRecord[];
	othersPlans: BasePlanRecord[];
	empirePlans: BasePlanRecord[];
	empireAnalytics: any;
	excludedPlanIds: Record<string, boolean>;
	expandedPlanIds: Record<string, boolean>;
	setExpandedPlanIds: React.Dispatch<
		React.SetStateAction<Record<string, boolean>>
	>;
	togglePlanIncluded: (planId: string) => void;
	toggleSectorPlansIncluded: (
		targetPlanIds: string[],
		include: boolean,
	) => void;
	sectors: EmpireSector[];
	planSectors: Record<string, string>;
	guideCoopBySector: Record<string, GuideCoopAssignment[]>;
	sectorFocusId: string | null;
	setSectorFocusId: React.Dispatch<React.SetStateAction<string | null>>;
	sharedSectorFocusKey: string | null;
	setSharedSectorFocusKey: React.Dispatch<React.SetStateAction<string | null>>;
	canEditEmpireChainSettings: boolean;
	getSectorRole: (
		sec: EmpireSector,
	) => "owner" | "admin" | "editor" | "viewer" | null;
	handleAssignPlanSector: (planId: string, sectorId: string | null) => void;
	handleCreateSector: (name: string, color: string) => string | null;
	handleDeleteSector: (sectorId: string) => void;
	handleDeleteEmpire: (empire: EmpireRecord) => Promise<void>;
	handleDeletePlan: (plan: BasePlanRecord) => void;
	draggingPlanId: string | null;
	setDraggingPlanId: (v: string | null) => void;
	dragOverSectorId: string | null;
	setDragOverSectorId: React.Dispatch<React.SetStateAction<string | null>>;
	newSectorOpen: boolean;
	setNewSectorOpen: React.Dispatch<React.SetStateAction<boolean>>;
	newSectorName: string;
	setNewSectorName: (v: string) => void;
	newSectorColor: string;
	setNewSectorColor: (v: string) => void;
	setChainBuilderTargetSectorId: (v: string | null) => void;
	setChainBuilderOpen: (v: boolean) => void;
	setSectorSettingsId: (v: string | null) => void;
	setShareSectorId: (v: string | null) => void;
	setEditingEmpire: (v: EmpireRecord | null) => void;
	setEmpireModalOpen: (v: boolean) => void;
	setEmpireSettingsOpen: (v: boolean) => void;
	setShareModal: React.Dispatch<
		React.SetStateAction<{
			open: boolean;
			mode: "empire" | "plan";
			target: EmpireRecord | BasePlanRecord | null;
		}>
	>;
	setTourOpen: (v: boolean) => void;
	setPreselectedPlanet: (v: PlannerPlanet | null) => void;
	setPendingPlanSectorId: (v: string | null) => void;
	setCreatePlanOpen: (v: boolean) => void;
	setImportExportOpen: (v: boolean) => void;
	setPlanTab: (v: any) => void;
	navigate: (to: string) => void;
}

export const PlannerSidebar: React.FC<PlannerSidebarProps> = ({
	sidebarCollapsed,
	setSidebarCollapsed,
	empireList: empires,
	selectedEmpire,
	selectedEmpireId,
	setSelectedEmpireId,
	activeEmpireObj,
	currentUserId,
	plannerBootstrap,
	refreshPlannerBootstrap,
	myPlans,
	othersPlans,
	empirePlans,
	empireAnalytics,
	excludedPlanIds,
	expandedPlanIds,
	setExpandedPlanIds,
	togglePlanIncluded,
	toggleSectorPlansIncluded,
	sectors,
	planSectors,
	guideCoopBySector,
	sectorFocusId,
	setSectorFocusId,
	sharedSectorFocusKey,
	setSharedSectorFocusKey,
	canEditEmpireChainSettings,
	getSectorRole,
	handleAssignPlanSector,
	handleCreateSector,
	handleDeleteSector,
	handleDeleteEmpire,
	handleDeletePlan,
	draggingPlanId,
	setDraggingPlanId,
	dragOverSectorId,
	setDragOverSectorId,
	newSectorOpen,
	setNewSectorOpen,
	newSectorName,
	setNewSectorName,
	newSectorColor,
	setNewSectorColor,
	setChainBuilderTargetSectorId,
	setChainBuilderOpen,
	setSectorSettingsId,
	setShareSectorId,
	setEditingEmpire,
	setEmpireModalOpen,
	setEmpireSettingsOpen,
	setShareModal,
	setTourOpen,
	setPreselectedPlanet,
	setPendingPlanSectorId,
	setCreatePlanOpen,
	setImportExportOpen,
	setPlanTab,
	navigate,
}) => {
	return (
		<>
			{/* LEFT SIDEBAR: COLLAPSIBLE EMPIRE & PLANS NAVIGATION */}
			{!sidebarCollapsed && (
				<Paper
					variant="outlined"
					sx={{
						p: 1,
						display: "flex",
						flexDirection: "column",
						gap: 0.85,
						position: { md: "sticky" },
						top: { md: 10 },
						minHeight: { md: "calc(100vh - 28px)" },
						maxHeight: { md: "calc(100vh - 28px)" },
						bgcolor: "rgba(14, 14, 30, 0.72)",
						minWidth: 0,
						overflow: "hidden",
					}}
				>
					{false ? (
						<Box
							sx={{
								display: "flex",
								flexDirection: "row",
								alignItems: "center",
								gap: 0.75,
							}}
						>
							<Tooltip title="Expand Empire Sidebar">
								<IconButton
									size="small"
									onClick={() => setSidebarCollapsed(false)}
									sx={{ p: 0.5 }}
								>
									<ChevronRightIcon fontSize="small" />
								</IconButton>
							</Tooltip>
							<Typography
								variant="caption"
								fontWeight={800}
								color="text.secondary"
								sx={{
									display: { xs: "block", md: "none" },
									letterSpacing: 0.6,
								}}
							>
								{selectedEmpire
									? `${selectedEmpire.name} (${myPlans.length})`
									: "EMPIRES"}
							</Typography>
							<Chip
								size="small"
								label={myPlans.length}
								color="primary"
								variant="outlined"
								sx={{
									height: 20,
									fontSize: "0.80rem",
									fontVariantNumeric: "tabular-nums",
								}}
							/>
						</Box>
					) : (
						<>
							<Box
								data-tour-id="tour-empire-box"
								sx={{ display: "flex", flexDirection: "column", gap: 0.7 }}
							>
								<Box
									sx={{
										display: "flex",
										alignItems: "center",
										justifyContent: "space-between",
										gap: 0.5,
									}}
								>
									<Typography
										variant="caption"
										fontWeight={800}
										color="text.secondary"
										sx={{ letterSpacing: 0.8 }}
									>
										EMPIRE
									</Typography>
									<Box
										sx={{ display: "flex", alignItems: "center", gap: 0.25 }}
									>
										<Tooltip title="Empire Planner Guide">
											<IconButton
												size="small"
												onClick={() => setTourOpen(true)}
												sx={{ p: 0.35 }}
											>
												<InfoOutlinedIcon sx={{ fontSize: 15 }} />
											</IconButton>
										</Tooltip>
										<Tooltip title="New Empire">
											<IconButton
												size="small"
												color="primary"
												onClick={() => {
													setEditingEmpire(null);
													setEmpireModalOpen(true);
												}}
												sx={{ p: 0.35 }}
											>
												<AddIcon sx={{ fontSize: 16 }} />
											</IconButton>
										</Tooltip>
										<Tooltip title="Collapse Sidebar">
											<IconButton
												size="small"
												onClick={() => setSidebarCollapsed(true)}
												sx={{ p: 0.35 }}
											>
												<ChevronLeftIcon sx={{ fontSize: 16 }} />
											</IconButton>
										</Tooltip>
									</Box>
								</Box>

								{empires.length > 0 && (
									<FormControl size="small" fullWidth>
										<Select
											value={selectedEmpireId}
											onChange={(e) =>
												setSelectedEmpireId(String(e.target.value))
											}
											sx={{ fontSize: "0.78rem", fontWeight: 700 }}
										>
											{empires.map((emp) => (
												<MenuItem
													key={emp.id}
													value={emp.id}
													sx={{ fontSize: "0.78rem" }}
												>
													{emp.name} ({emp.role})
												</MenuItem>
											))}
										</Select>
									</FormControl>
								)}
							</Box>

							{selectedEmpire && (
								<Box
									sx={{
										display: "flex",
										alignItems: "center",
										justifyContent: "space-between",
										flexWrap: "wrap",
										gap: 0.5,
									}}
								>
									<Box sx={{ display: "flex", gap: 0.4, flexWrap: "wrap" }}>
										<Chip
											size="small"
											label={selectedEmpire.primary_station}
											color="primary"
											sx={{ height: 18, fontSize: "0.75rem" }}
										/>
										<Chip
											size="small"
											label={selectedEmpire.cx_settings.toUpperCase()}
											variant="outlined"
											sx={{ height: 18, fontSize: "0.75rem" }}
										/>
									</Box>
									{selectedEmpire.role === "owner" && (
										<Box
											data-tour-id="tour-empire-actions"
											sx={{ display: "flex", gap: 0.25 }}
										>
											<Tooltip title="Empire Bonuses & Permits">
												<IconButton
													size="small"
													onClick={() => setEmpireSettingsOpen(true)}
													sx={{ p: 0.3 }}
												>
													<SettingsIcon sx={{ fontSize: 14 }} />
												</IconButton>
											</Tooltip>
											<Tooltip title="Edit Empire">
												<IconButton
													size="small"
													onClick={() => {
														setEditingEmpire(selectedEmpire);
														setEmpireModalOpen(true);
													}}
													sx={{ p: 0.3 }}
												>
													<EditIcon sx={{ fontSize: 14 }} />
												</IconButton>
											</Tooltip>
											<Tooltip title="Share Empire">
												<IconButton
													size="small"
													onClick={() =>
														setShareModal({
															open: true,
															mode: "empire",
															target: selectedEmpire,
														})
													}
													sx={{ p: 0.3 }}
												>
													<ShareIcon sx={{ fontSize: 14 }} />
												</IconButton>
											</Tooltip>
											<Tooltip title="Delete Empire">
												<IconButton
													size="small"
													color="error"
													onClick={() => handleDeleteEmpire(selectedEmpire)}
													sx={{ p: 0.3 }}
												>
													<DeleteIcon sx={{ fontSize: 14 }} />
												</IconButton>
											</Tooltip>
										</Box>
									)}
								</Box>
							)}

							<Divider />

							<Box
								sx={{
									display: "flex",
									alignItems: "center",
									justifyContent: "space-between",
									gap: 0.5,
								}}
							>
								<Typography
									variant="caption"
									fontWeight={800}
									color="text.secondary"
									sx={{ letterSpacing: 0.8 }}
								>
									PLANS ({myPlans.length})
								</Typography>
								<Stack direction="row" spacing={0.25} alignItems="center">
									<Tooltip title="Assisted Production Chain Builder">
										<Button
											size="small"
											variant="text"
											onClick={() => {
												setChainBuilderTargetSectorId(null);
												setChainBuilderOpen(true);
											}}
											sx={{
												py: 0.1,
												px: 0.45,
												minWidth: 0,
												fontSize: "0.75rem",
												fontWeight: 700,
												textTransform: "none",
												color: "#38bdf8",
											}}
										>
											+ Chain
										</Button>
									</Tooltip>
									{selectedEmpire && selectedEmpire.role !== "viewer" && (
										<Button
											size="small"
											variant="text"
											onClick={() => setNewSectorOpen((v) => !v)}
											sx={{
												py: 0.1,
												px: 0.45,
												minWidth: 0,
												fontSize: "0.75rem",
												fontWeight: 700,
												textTransform: "none",
											}}
										>
											+ Sector
										</Button>
									)}
									{selectedEmpire && selectedEmpire.role !== "viewer" && (
										<Tooltip title="New Base Plan">
											<IconButton
												size="small"
												color="primary"
												onClick={() => {
													setPreselectedPlanet(null);
													setCreatePlanOpen(true);
												}}
												sx={{ p: 0.35 }}
											>
												<AddIcon sx={{ fontSize: 16 }} />
											</IconButton>
										</Tooltip>
									)}
								</Stack>
							</Box>

							{newSectorOpen && (
								<Box
									sx={{
										p: 0.65,
										borderRadius: 1,
										bgcolor: "rgba(255,255,255,0.04)",
										border: "1px solid rgba(123,104,238,0.28)",
										display: "flex",
										flexDirection: "column",
										gap: 0.5,
									}}
								>
									<TextField
										size="small"
										placeholder="Sector name (e.g. Metals)"
										value={newSectorName}
										onChange={(e) => setNewSectorName(e.target.value)}
										onKeyDown={(e) => {
											if (e.key === "Enter" && newSectorName.trim()) {
												handleCreateSector(newSectorName, newSectorColor);
												setNewSectorName("");
												setNewSectorOpen(false);
											}
										}}
										sx={{
											"& .MuiInputBase-input": {
												py: 0.35,
												px: 0.65,
												fontSize: "0.80rem",
											},
										}}
									/>
									<Stack
										direction="row"
										justifyContent="space-between"
										alignItems="center"
									>
										<Stack direction="row" spacing={0.4}>
											{[
												"#38bdf8",
												"#f59e0b",
												"#10b981",
												"#a855f7",
												"#fb7185",
												"#a3e635",
											].map((col) => (
												<Box
													key={col}
													onClick={() => setNewSectorColor(col)}
													sx={{
														width: 14,
														height: 19,
														borderRadius: "50%",
														bgcolor: col,
														cursor: "pointer",
														outline:
															newSectorColor === col
																? "2px solid #fff"
																: "none",
														outlineOffset: 1,
													}}
												/>
											))}
										</Stack>
										<Button
											size="small"
											variant="contained"
											disabled={!newSectorName.trim()}
											onClick={() => {
												handleCreateSector(newSectorName, newSectorColor);
												setNewSectorName("");
												setNewSectorOpen(false);
											}}
											sx={{
												py: 0.15,
												px: 0.75,
												fontSize: "0.75rem",
												minWidth: 0,
											}}
										>
											Add
										</Button>
									</Stack>
								</Box>
							)}

							<Stack
								data-tour-id="tour-plans-list"
								spacing={0.5}
								sx={{ flex: 1, minHeight: 0, overflowY: "auto", pr: 0.25 }}
							>
								{empirePlans.length === 0 ? (
									<Typography
										variant="caption"
										color="text.secondary"
										sx={{ py: 1 }}
									>
										No plans yet.
									</Typography>
								) : (
									(() => {
										const renderPlanRow = (plan: BasePlanRecord) => {
											const evalM = empireAnalytics.planMetricsMap.get(plan.id);
											const profit = evalM?.dailyProfit ?? 0;
											const isExcluded = Boolean(excludedPlanIds[plan.id]);
											const members = plan.members || [];
											const variantCopies = empirePlans.filter(
												(p) =>
													p.id !== plan.id &&
													(p.plan_data as any)?.sourcePlanId === plan.id,
											);
											const subCount = members.length + variantCopies.length;
											const isExpanded = Boolean(expandedPlanIds[plan.id]);
											const currentSecId = planSectors[plan.id] || "";
											return (
												<Box key={plan.id}>
													<Box
														draggable={
															sectors.length > 0 && canEditEmpireChainSettings
														}
														onDragStart={(e) => {
															if (
																sectors.length === 0 ||
																!canEditEmpireChainSettings
															)
																return;
															setDraggingPlanId(plan.id);
															e.dataTransfer.setData("text/plain", plan.id);
															e.dataTransfer.effectAllowed = "move";
														}}
														onDragEnd={() => {
															setDraggingPlanId(null);
															setDragOverSectorId(null);
														}}
														onClick={() =>
															navigate(
																`/dashboard/base-planner/${plan.id}?share=false`,
															)
														}
														sx={{
															px: 0.65,
															py: 0.45,
															borderRadius: 0.85,
															cursor:
																sectors.length > 0 && canEditEmpireChainSettings
																	? "grab"
																	: "pointer",
															opacity:
																draggingPlanId === plan.id
																	? 0.35
																	: isExcluded
																		? 0.45
																		: 1,
															border: "1px solid rgba(123, 104, 238, 0.14)",
															bgcolor: "rgba(255,255,255,0.02)",
															"&:hover": {
																bgcolor: "rgba(123, 104, 238, 0.14)",
																borderColor: "primary.main",
															},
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
															{subCount > 0 && (
																<IconButton
																	size="small"
																	onClick={(e) => {
																		e.stopPropagation();
																		setExpandedPlanIds((prev) => ({
																			...prev,
																			[plan.id]: !prev[plan.id],
																		}));
																	}}
																	sx={{
																		p: 0.1,
																		color: "text.secondary",
																		fontSize: "0.75rem",
																		width: 16,
																		height: 19,
																	}}
																>
																	{isExpanded ? "▾" : "▸"}
																</IconButton>
															)}
															<Typography
																variant="caption"
																fontWeight={700}
																noWrap
																sx={{
																	fontSize: "0.80rem",
																	flex: 1,
																	minWidth: 0,
																}}
															>
																{plan.name}
															</Typography>
															<Typography
																variant="caption"
																fontWeight={700}
																sx={{
																	fontSize: "0.75rem",
																	fontVariantNumeric: "tabular-nums",
																	color: isExcluded
																		? "text.disabled"
																		: profit >= 0
																			? "success.main"
																			: "error.main",
																	flexShrink: 0,
																}}
															>
																{isExcluded
																	? "Off"
																	: `${profit >= 0 ? "+" : "-"}$${Math.abs(profit) >= 1000 ? `${(Math.abs(profit) / 1000).toFixed(1)}K` : Math.round(Math.abs(profit))}`}
															</Typography>
															{!(plan.plan_data as any)?.isLiveSync &&
																plan.role === "owner" && (
																	<Tooltip
																		title={`Plan collaborators (${members.length})`}
																	>
																		<IconButton
																			size="small"
																			onClick={(e) => {
																				e.stopPropagation();
																				setShareModal({
																					open: true,
																					mode: "plan",
																					target: plan,
																				});
																			}}
																			sx={{
																				p: 0.2,
																				color:
																					members.length > 0
																						? "primary.light"
																						: "text.secondary",
																			}}
																		>
																			<GroupIcon sx={{ fontSize: 13 }} />
																		</IconButton>
																	</Tooltip>
																)}
															<Tooltip
																title={
																	isExcluded
																		? "Include in Empire totals"
																		: "Exclude from Empire totals"
																}
															>
																<IconButton
																	size="small"
																	onClick={(e) => {
																		e.stopPropagation();
																		togglePlanIncluded(plan.id);
																	}}
																	sx={{
																		p: 0.2,
																		color: isExcluded
																			? "text.disabled"
																			: "text.secondary",
																	}}
																>
																	{isExcluded ? (
																		<VisibilityOffIcon sx={{ fontSize: 13 }} />
																	) : (
																		<VisibilityIcon sx={{ fontSize: 13 }} />
																	)}
																</IconButton>
															</Tooltip>
															{!(plan.plan_data as any)?.isLiveSync &&
																plan.role === "owner" && (
																	<Tooltip title="Delete plan">
																		<IconButton
																			size="small"
																			onClick={(e) => {
																				e.stopPropagation();
																				handleDeletePlan(plan);
																			}}
																			sx={{
																				p: 0.2,
																				color: "text.disabled",
																				"&:hover": { color: "error.main" },
																			}}
																		>
																			<DeleteIcon sx={{ fontSize: 13 }} />
																		</IconButton>
																	</Tooltip>
																)}
														</Box>
														<Box
															sx={{
																display: "flex",
																alignItems: "center",
																justifyContent: "space-between",
																gap: 0.4,
																mt: 0.2,
															}}
														>
															<Typography
																variant="caption"
																color="text.secondary"
																noWrap
																sx={{ fontSize: "0.68rem", lineHeight: 1.1 }}
															>
																{formatPlanetLabel(
																	plan.planet_natural_id || plan.planet_id,
																	plan.planet_name,
																)}
															</Typography>
															{sectors.length > 0 &&
																canEditEmpireChainSettings &&
																(() => {
																	const linkedSec = !currentSecId
																		? sectors.find((s) =>
																				(
																					((s as any).coopAssignments ||
																						[]) as any[]
																				).some(
																					(a) =>
																						a?.mode === "live" &&
																						a?.planId === plan.id,
																				),
																			)
																		: undefined;
																	return (
																		<select
																			value={
																				currentSecId || linkedSec?.id || ""
																			}
																			onClick={(e) => e.stopPropagation()}
																			onChange={(e) => {
																				e.stopPropagation();
																				handleAssignPlanSector(
																					plan.id,
																					e.target.value || null,
																				);
																			}}
																			style={{
																				background: "rgba(15,18,36,0.9)",
																				color: "#cbd5e1",
																				border:
																					"1px solid rgba(148,163,184,0.22)",
																				borderRadius: 4,
																				fontSize: "0.68rem",
																				padding: "0px 2px",
																				maxWidth: 88,
																				cursor: "pointer",
																			}}
																		>
																			<option value="">No sector</option>
																			{sectors.map((s) => (
																				<option key={s.id} value={s.id}>
																					{s.name}
																				</option>
																			))}
																		</select>
																	);
																})()}
														</Box>
													</Box>
													{isExpanded && subCount > 0 && (
														<Stack
															spacing={0.25}
															sx={{
																pl: 1.5,
																pt: 0.25,
																borderLeft: "1px solid rgba(148,163,184,0.22)",
																ml: 0.75,
															}}
														>
															{members.map((m) => (
																<Box
																	key={`sub-m-${plan.id}-${m.accountid}`}
																	onClick={() =>
																		navigate(
																			`/dashboard/base-planner/${plan.id}?share=false`,
																		)
																	}
																	sx={{
																		display: "flex",
																		alignItems: "center",
																		justifyContent: "space-between",
																		px: 0.5,
																		py: 0.22,
																		borderRadius: 0.6,
																		cursor: "pointer",
																		bgcolor: "rgba(255,255,255,0.02)",
																		"&:hover": {
																			bgcolor: "rgba(123,104,238,0.12)",
																		},
																	}}
																>
																	<Typography
																		variant="caption"
																		noWrap
																		sx={{
																			fontSize: "0.75rem",
																			color: "#cbd5e1",
																			fontWeight: 600,
																		}}
																	>
																		{m.displayname ||
																			m.username ||
																			m.companycode ||
																			"Collaborator"}
																	</Typography>
																	<Typography
																		variant="caption"
																		sx={{
																			fontSize: "0.68rem",
																			color: "text.disabled",
																			fontWeight: 700,
																		}}
																	>
																		{m.role} · same plan
																	</Typography>
																</Box>
															))}
															{variantCopies.map((vc) => (
																<Box
																	key={`sub-v-${vc.id}`}
																	onClick={() =>
																		navigate(
																			`/dashboard/base-planner/${vc.id}?share=false`,
																		)
																	}
																	sx={{
																		display: "flex",
																		alignItems: "center",
																		justifyContent: "space-between",
																		px: 0.5,
																		py: 0.22,
																		borderRadius: 0.6,
																		cursor: "pointer",
																		bgcolor: "rgba(56,189,248,0.06)",
																		"&:hover": {
																			bgcolor: "rgba(56,189,248,0.14)",
																		},
																	}}
																>
																	<Typography
																		variant="caption"
																		noWrap
																		sx={{
																			fontSize: "0.75rem",
																			color: "#7dd3fc",
																			fontWeight: 600,
																		}}
																	>
																		{vc.name}
																	</Typography>
																	<Typography
																		variant="caption"
																		sx={{
																			fontSize: "0.68rem",
																			color: "#38bdf8",
																			fontWeight: 700,
																		}}
																	>
																		variant
																	</Typography>
																</Box>
															))}
														</Stack>
													)}
												</Box>
											);
										};

										if (sectors.length === 0) {
											return empirePlans.map(renderPlanRow);
										}

										const validSecIds = new Set(sectors.map((s) => s.id));
										const livePlans = empirePlans.filter(
											(p) =>
												Boolean((p.plan_data as any)?.isLiveSync) &&
												(!planSectors[p.id] ||
													!validSecIds.has(planSectors[p.id])),
										);
										const unassignedPlans = empirePlans.filter(
											(p) =>
												!Boolean((p.plan_data as any)?.isLiveSync) &&
												(!planSectors[p.id] ||
													!validSecIds.has(planSectors[p.id])),
										);

										return (
											<>
												{sectors.map((sec) => {
													const secRole = getSectorRole(sec);
													const canManageSec =
														secRole === "owner" ||
														secRole === "admin" ||
														canEditEmpireChainSettings;
													const canDeleteSec = secRole === "owner";
													const linkedIdsForSec = new Set<string>();
													for (const a of ((sec as any).coopAssignments ||
														[]) as any[]) {
														if (a?.mode === "live" && a?.planId)
															linkedIdsForSec.add(a.planId);
													}
													for (const a of guideCoopBySector[sec.id] || []) {
														if (a.mode === "live" && a.planId)
															linkedIdsForSec.add(a.planId);
													}
													const seenSecPids = new Set<string>();
													const secPlans = [
														...empirePlans,
														...othersPlans,
													].filter((p) => {
														if (seenSecPids.has(p.id)) return false;
														const isInSec = planSectors[p.id] === sec.id;
														const isLinkedLive = linkedIdsForSec.has(p.id);
														if (!isInSec && !isLinkedLive) return false;
														if (!isLinkedLive) {
															if (
																secRole === "owner" ||
																secRole === "admin" ||
																activeEmpireObj?.role === "owner"
															) {
																// allowed
															} else if (p.role === "owner") {
																// allowed
															} else if (
																(sec.viewerEnabledPlanIds || []).includes(p.id)
															) {
																// allowed
															} else if (
																!(p.members || []).some(
																	(m) => m.accountid === currentUserId,
																)
															) {
																return false;
															}
														}
														seenSecPids.add(p.id);
														return true;
													});
													const isFocused = sectorFocusId === sec.id;
													const isDimmedByFocus =
														Boolean(sectorFocusId) && !isFocused;
													const linkedLiveCount = 0;
													const allExcluded =
														secPlans.length > 0 &&
														secPlans.every((p) => excludedPlanIds[p.id]);
													const isDropTarget = dragOverSectorId === sec.id;
													return (
														<Box
															key={sec.id}
															onDragOver={(e) => {
																if (!canEditEmpireChainSettings) return;
																e.preventDefault();
																e.dataTransfer.dropEffect = "move";
																if (dragOverSectorId !== sec.id)
																	setDragOverSectorId(sec.id);
															}}
															onDragLeave={(e) => {
																if (
																	!e.currentTarget.contains(
																		e.relatedTarget as Node | null,
																	)
																) {
																	setDragOverSectorId((prev) =>
																		prev === sec.id ? null : prev,
																	);
																}
															}}
															onDrop={(e) => {
																e.preventDefault();
																const pid =
																	e.dataTransfer.getData("text/plain") ||
																	draggingPlanId;
																setDragOverSectorId(null);
																setDraggingPlanId(null);
																if (pid && canEditEmpireChainSettings) {
																	handleAssignPlanSector(pid, sec.id);
																}
															}}
															sx={{
																mb: 0.6,
																p: 0.35,
																borderRadius: 1,
																opacity: isDimmedByFocus ? 0.35 : 1,
																transition: "opacity 120ms ease",
																border: isDropTarget
																	? `1.5px dashed ${sec.color}`
																	: isFocused
																		? `1.5px solid ${sec.color}`
																		: "1px solid transparent",
																bgcolor: isDropTarget
																	? `${sec.color}18`
																	: isFocused
																		? `${sec.color}12`
																		: "transparent",
															}}
														>
															<Stack
																spacing={0.25}
																sx={{ px: 0.35, py: 0.25, mb: 0.25 }}
															>
																<Tooltip
																	title={
																		isFocused
																			? "Showing only this sector (click to show All Empire)"
																			: `Focus only "${sec.name}"`
																	}
																>
																	<Stack
																		direction="row"
																		spacing={0.5}
																		onClick={() => {
																			setSharedSectorFocusKey(null);
																			setSectorFocusId(
																				isFocused ? null : sec.id,
																			);
																		}}
																		sx={{
																			minWidth: 0,
																			width: "100%",
																			cursor: "pointer",
																			alignItems: "center",
																			justifyContent: "center",
																		}}
																	>
																		<Box
																			sx={{
																				width: 8,
																				height: 8,
																				borderRadius: "50%",
																				bgcolor: sec.color,
																				flexShrink: 0,
																			}}
																		/>
																		<Typography
																			variant="caption"
																			fontWeight={800}
																			noWrap
																			sx={{
																				fontSize: "0.75rem",
																				lineHeight: 1.2,
																				color: sec.color,
																			}}
																		>
																			{sec.name} ({secPlans.length}
																			{linkedLiveCount > 0
																				? `+${linkedLiveCount}`
																				: ""}
																			)
																		</Typography>
																	</Stack>
																</Tooltip>
																<Stack
																	direction="row"
																	spacing={0.15}
																	sx={{
																		width: "100%",
																		alignItems: "center",
																		justifyContent: "space-evenly",
																	}}
																>
																	{canManageSec && (
																		<Tooltip
																			title={`Public share settings for "${sec.name}"`}
																		>
																			<IconButton
																				size="small"
																				onClick={() => setShareSectorId(sec.id)}
																				sx={{
																					p: 0.15,
																					color: sec.publicShareToken
																						? "#4ade80"
																						: "text.secondary",
																				}}
																			>
																				<ShareIcon sx={{ fontSize: 13 }} />
																			</IconButton>
																		</Tooltip>
																	)}
																	{canManageSec && (
																		<Tooltip
																			title={`Add production chain guide to "${sec.name}"`}
																		>
																			<IconButton
																				size="small"
																				onClick={() => {
																					setChainBuilderTargetSectorId(sec.id);
																					setChainBuilderOpen(true);
																				}}
																				sx={{ p: 0.15, color: "#38bdf8" }}
																			>
																				<ArchitectureIcon
																					sx={{ fontSize: 12 }}
																				/>
																			</IconButton>
																		</Tooltip>
																	)}
																	{canManageSec && (
																		<Tooltip
																			title={`New base plan in "${sec.name}"`}
																		>
																			<IconButton
																				size="small"
																				color="primary"
																				onClick={() => {
																					setPendingPlanSectorId(sec.id);
																					setPreselectedPlanet(null);
																					setCreatePlanOpen(true);
																				}}
																				sx={{ p: 0.15 }}
																			>
																				<AddIcon sx={{ fontSize: 13 }} />
																			</IconButton>
																		</Tooltip>
																	)}
																	<Tooltip
																		title={`Sector settings & collaborators (${(sec.members || []).length}${secRole ? ` · ${secRole}` : ""})`}
																	>
																		<IconButton
																			size="small"
																			onClick={() =>
																				setSectorSettingsId(sec.id)
																			}
																			sx={{
																				p: 0.15,
																				color:
																					(sec.members || []).length > 0
																						? "#a78bfa"
																						: "text.secondary",
																			}}
																		>
																			<GroupIcon sx={{ fontSize: 12 }} />
																		</IconButton>
																	</Tooltip>
																	{secPlans.length > 0 && (
																		<Tooltip
																			title={
																				allExcluded
																					? "Show whole sector"
																					: "Hide whole sector"
																			}
																		>
																			<IconButton
																				size="small"
																				onClick={() =>
																					toggleSectorPlansIncluded(
																						secPlans.map((p) => p.id),
																						allExcluded,
																					)
																				}
																				sx={{
																					p: 0.15,
																					color: allExcluded
																						? "text.disabled"
																						: "text.secondary",
																				}}
																			>
																				{allExcluded ? (
																					<VisibilityOffIcon
																						sx={{ fontSize: 12 }}
																					/>
																				) : (
																					<VisibilityIcon
																						sx={{ fontSize: 12 }}
																					/>
																				)}
																			</IconButton>
																		</Tooltip>
																	)}
																	{canDeleteSec && (
																		<Tooltip title="Delete sector (owner only — plans return to Unassigned)">
																			<IconButton
																				size="small"
																				onClick={() =>
																					handleDeleteSector(sec.id)
																				}
																				sx={{
																					p: 0.15,
																					color: "text.disabled",
																					"&:hover": { color: "error.main" },
																				}}
																			>
																				<DeleteIcon sx={{ fontSize: 12 }} />
																			</IconButton>
																		</Tooltip>
																	)}
																</Stack>
															</Stack>
															<Stack spacing={0.4}>
																{secPlans.length === 0 ? (
																	<Typography
																		variant="caption"
																		color="text.disabled"
																		sx={{ px: 0.5, fontSize: "0.68rem" }}
																	>
																		Drop a plan here or click + to add one
																	</Typography>
																) : (
																	(() => {
																		const bldgSig = (pl: BasePlanRecord) => {
																			const plats = ((pl.plan_data as any)
																				?.baseData?.platforms || []) as any[];
																			return plats
																				.map(
																					(x) =>
																						`${String(x?.buildingTicker || x?.ticker || "").toUpperCase()}:${Number(x?.amount || 0)}`,
																				)
																				.sort()
																				.join("|");
																		};
																		const fmtD = (v: number) => {
																			const sign = v >= 0 ? "+" : "-";
																			const a = Math.abs(v);
																			if (a >= 1_000_000)
																				return `${sign}$${(a / 1_000_000).toFixed(2)}M/d`;
																			if (a >= 1_000)
																				return `${sign}$${(a / 1_000).toFixed(1)}K/d`;
																			return `${sign}$${Math.round(a)}/d`;
																		};
																		const userLabelFor = (
																			pl: BasePlanRecord,
																		) => {
																			const ops = (
																				((pl.plan_data as any)
																					?.assignedOperators || []) as any[]
																			)
																				.map((o) =>
																					String(o?.name || "").trim(),
																				)
																				.filter(Boolean);
																			if (ops.length > 0) return ops.join(", ");
																			const mems = (pl.members || [])
																				.filter(
																					(m) =>
																						m.accountid !== pl.owner_accountid,
																				)
																				.map((m) =>
																					String(
																						m.displayname ||
																							m.username ||
																							m.companycode ||
																							"",
																					).trim(),
																				)
																				.filter(Boolean);
																			if (mems.length > 0)
																				return mems.join(", ");
																			return pl.owner_name || "Owner";
																		};
																		const grouped = new Map<
																			string,
																			BasePlanRecord[]
																		>();
																		for (const p of secPlans) {
																			const k = (
																				p.planet_natural_id ||
																				p.name ||
																				p.id
																			).toUpperCase();
																			const arr = grouped.get(k) || [];
																			arr.push(p);
																			grouped.set(k, arr);
																		}
																		return Array.from(grouped.entries()).map(
																			([planetKey, plansOnPlanet]) => {
																				const sigs = plansOnPlanet.map(bldgSig);
																				const allSame =
																					plansOnPlanet.length > 1 &&
																					sigs.every((s) => s === sigs[0]);
																				const planetProfit =
																					plansOnPlanet.reduce(
																						(sum, p) =>
																							sum +
																							(empireAnalytics.planMetricsMap.get(
																								p.id,
																							)?.dailyProfit ?? 0),
																						0,
																					);
																				return (
																					<Box
																						key={planetKey}
																						sx={{
																							px: 0.55,
																							py: 0.4,
																							borderRadius: 0.85,
																							border:
																								"1px solid rgba(148,163,184,0.16)",
																							bgcolor: "rgba(15,23,42,0.5)",
																						}}
																					>
																						{/* Planet header row */}
																						<Stack
																							direction="row"
																							spacing={0.4}
																							sx={{
																								alignItems: "center",
																								justifyContent: "space-between",
																								mb: 0.25,
																							}}
																						>
																							<Stack
																								direction="row"
																								spacing={0.35}
																								sx={{
																									alignItems: "center",
																									minWidth: 0,
																								}}
																							>
																								<Typography
																									variant="caption"
																									fontWeight={800}
																									noWrap
																									sx={{
																										fontSize: "0.80rem",
																										color: "#f8fafc",
																									}}
																								>
																									{formatPlanetLabel(
																										plansOnPlanet[0]
																											?.planet_natural_id ||
																											planetKey,
																										plansOnPlanet[0]
																											?.planet_name,
																									)}
																								</Typography>
																								<Typography
																									variant="caption"
																									color="text.secondary"
																									sx={{
																										fontSize: "0.68rem",
																										flexShrink: 0,
																									}}
																								>
																									({plansOnPlanet.length})
																								</Typography>
																							</Stack>
																							<Typography
																								variant="caption"
																								fontWeight={800}
																								sx={{
																									fontSize: "0.68rem",
																									color:
																										planetProfit >= 0
																											? "#4ade80"
																											: "#f87171",
																									fontVariantNumeric:
																										"tabular-nums",
																									flexShrink: 0,
																								}}
																							>
																								{fmtD(planetProfit)}
																							</Typography>
																						</Stack>
																						{/* Per-user sub-rows */}
																						<Stack
																							spacing={0.22}
																							sx={{
																								pl: 0.65,
																								borderLeft:
																									"1.5px solid rgba(148,163,184,0.22)",
																							}}
																						>
																							{plansOnPlanet.map((pl) => {
																								const profit =
																									empireAnalytics.planMetricsMap.get(
																										pl.id,
																									)?.dailyProfit ?? 0;
																								const isLive = Boolean(
																									(pl.plan_data as any)
																										?.isLiveSync,
																								);
																								const isExcluded = Boolean(
																									excludedPlanIds[pl.id],
																								);
																								const uName = userLabelFor(pl);
																								return (
																									<Stack
																										key={pl.id}
																										direction="row"
																										spacing={0.3}
																										onClick={() =>
																											navigate(
																												`/dashboard/base-planner/${pl.id}?share=false`,
																											)
																										}
																										sx={{
																											alignItems: "center",
																											justifyContent:
																												"space-between",
																											px: 0.35,
																											py: 0.2,
																											borderRadius: 0.5,
																											cursor: "pointer",
																											opacity: isExcluded
																												? 0.45
																												: 1,
																											"&:hover": {
																												bgcolor:
																													"rgba(167,139,250,0.14)",
																											},
																										}}
																									>
																										<Stack
																											direction="row"
																											spacing={0.3}
																											sx={{
																												alignItems: "center",
																												minWidth: 0,
																											}}
																										>
																											<Typography
																												variant="caption"
																												fontWeight={700}
																												noWrap
																												sx={{
																													fontSize: "0.75rem",
																													color: "#cbd5e1",
																												}}
																											>
																												{uName}
																											</Typography>
																											{isLive && (
																												<Chip
																													size="small"
																													color="success"
																													label="LIVE"
																													sx={{
																														height: 18,
																														fontSize: "0.62rem",
																														fontWeight: 800,
																														"& .MuiChip-label":
																															{ px: 0.55 },
																													}}
																												/>
																											)}
																											{plansOnPlanet.length >
																												1 && (
																												<Chip
																													size="small"
																													variant="outlined"
																													color={
																														allSame
																															? "info"
																															: "warning"
																													}
																													label={
																														allSame
																															? "SAME"
																															: "DIFF"
																													}
																													sx={{
																														height: 18,
																														fontSize: "0.62rem",
																														fontWeight: 800,
																														"& .MuiChip-label":
																															{ px: 0.55 },
																													}}
																												/>
																											)}
																										</Stack>
																										<Stack
																											direction="row"
																											spacing={0.2}
																											sx={{
																												alignItems: "center",
																												flexShrink: 0,
																											}}
																										>
																											<Typography
																												variant="caption"
																												fontWeight={700}
																												sx={{
																													fontSize: "0.68rem",
																													color:
																														profit >= 0
																															? "#86efac"
																															: "#fca5a5",
																													fontVariantNumeric:
																														"tabular-nums",
																												}}
																											>
																												{fmtD(profit)}
																											</Typography>
																											<IconButton
																												size="small"
																												onClick={(e) => {
																													e.stopPropagation();
																													togglePlanIncluded(
																														pl.id,
																													);
																												}}
																												sx={{
																													p: 0.1,
																													color: isExcluded
																														? "text.disabled"
																														: "text.secondary",
																												}}
																											>
																												{isExcluded ? (
																													<VisibilityOffIcon
																														sx={{
																															fontSize: 11,
																														}}
																													/>
																												) : (
																													<VisibilityIcon
																														sx={{
																															fontSize: 11,
																														}}
																													/>
																												)}
																											</IconButton>
																										</Stack>
																									</Stack>
																								);
																							})}
																						</Stack>
																					</Box>
																				);
																			},
																		);
																	})()
																)}
															</Stack>
														</Box>
													);
												})}
												{livePlans.length > 0 && (
													<Box
														sx={{
															mb: 0.6,
															p: 0.35,
															borderRadius: 1,
															opacity:
																sectorFocusId && sectorFocusId !== "__live__"
																	? 0.35
																	: 1,
															transition: "opacity 120ms ease",
															border:
																sectorFocusId === "__live__"
																	? "1.5px solid #22c55e"
																	: "1px solid rgba(34,197,94,0.22)",
															bgcolor:
																sectorFocusId === "__live__"
																	? "rgba(34,197,94,0.12)"
																	: "rgba(34,197,94,0.04)",
														}}
													>
														<Tooltip
															title={
																sectorFocusId === "__live__"
																	? "Showing only Live sector (click to show All Empire)"
																	: "Focus only Live sector"
															}
														>
															<Stack
																direction="row"
																spacing={0.5}
																alignItems="center"
																onClick={() =>
																	setSectorFocusId(
																		sectorFocusId === "__live__"
																			? null
																			: "__live__",
																	)
																}
																sx={{
																	px: 0.35,
																	py: 0.2,
																	mb: 0.25,
																	cursor: "pointer",
																}}
															>
																<Box
																	sx={{
																		width: 8,
																		height: 8,
																		borderRadius: "50%",
																		bgcolor: "#22c55e",
																		flexShrink: 0,
																	}}
																/>
																<Typography
																	variant="caption"
																	fontWeight={800}
																	noWrap
																	sx={{ fontSize: "0.75rem", color: "#4ade80" }}
																>
																	Live ({livePlans.length})
																</Typography>
															</Stack>
														</Tooltip>
														<Stack spacing={0.4}>
															{livePlans.map(renderPlanRow)}
														</Stack>
													</Box>
												)}
												{(unassignedPlans.length > 0 ||
													draggingPlanId !== null) && (
													<Box
														onDragOver={(e) => {
															if (!canEditEmpireChainSettings) return;
															e.preventDefault();
															e.dataTransfer.dropEffect = "move";
															if (dragOverSectorId !== "__unassigned__")
																setDragOverSectorId("__unassigned__");
														}}
														onDragLeave={(e) => {
															if (
																!e.currentTarget.contains(
																	e.relatedTarget as Node | null,
																)
															) {
																setDragOverSectorId((prev) =>
																	prev === "__unassigned__" ? null : prev,
																);
															}
														}}
														onDrop={(e) => {
															e.preventDefault();
															const pid =
																e.dataTransfer.getData("text/plain") ||
																draggingPlanId;
															setDragOverSectorId(null);
															setDraggingPlanId(null);
															if (pid && canEditEmpireChainSettings) {
																handleAssignPlanSector(pid, null);
															}
														}}
														sx={{
															mt: 0.25,
															p: 0.35,
															borderRadius: 1,
															border:
																dragOverSectorId === "__unassigned__"
																	? "1.5px dashed #94a3b8"
																	: "1px solid transparent",
															bgcolor:
																dragOverSectorId === "__unassigned__"
																	? "rgba(148,163,184,0.12)"
																	: "transparent",
														}}
													>
														<Typography
															variant="caption"
															fontWeight={800}
															color="text.secondary"
															sx={{
																px: 0.35,
																fontSize: "0.75rem",
																display: "block",
																mb: 0.25,
															}}
														>
															Unassigned ({unassignedPlans.length})
														</Typography>
														{unassignedPlans.length === 0 ? (
															<Typography
																variant="caption"
																color="text.disabled"
																sx={{ px: 0.5, fontSize: "0.68rem" }}
															>
																Drop here to remove from sector
															</Typography>
														) : (
															<Stack spacing={0.4}>
																{unassignedPlans.map(renderPlanRow)}
															</Stack>
														)}
													</Box>
												)}
											</>
										);
									})()
								)}
								{(plannerBootstrap?.shared_sectors || []).length > 0 && (
									<Box
										sx={{
											mt: 1,
											pt: 0.75,
											borderTop: "1px solid rgba(148,163,184,0.18)",
										}}
									>
										<Typography
											variant="caption"
											fontWeight={800}
											sx={{
												px: 0.35,
												fontSize: "0.68rem",
												letterSpacing: 0.5,
												color: "#a78bfa",
												display: "block",
												mb: 0.4,
											}}
										>
											SHARED SECTORS (
											{(plannerBootstrap?.shared_sectors || []).length})
										</Typography>
										{(plannerBootstrap?.shared_sectors || []).map((ss) => {
											const allKnown = [
												...(plannerBootstrap?.my_plans || []),
												...(plannerBootstrap?.others_plans || []),
											];
											const allowedSet = new Set(ss.planIds || []);
											for (const a of ((ss.sector as any)?.coopAssignments ||
												[]) as any[]) {
												if (a?.mode === "live" && a?.planId)
													allowedSet.add(a.planId);
											}
											const secPlans = allKnown.filter((p) =>
												allowedSet.has(p.id),
											);
											return (
												<Box
													key={`${ss.empire_id}:${ss.sector.id}`}
													sx={{
														mb: 0.6,
														p: 0.35,
														borderRadius: 1,
														opacity:
															(sharedSectorFocusKey &&
																sharedSectorFocusKey !==
																	`${ss.empire_id}:${ss.sector.id}`) ||
															Boolean(sectorFocusId)
																? 0.35
																: 1,
														transition: "opacity 120ms ease",
														border:
															sharedSectorFocusKey ===
															`${ss.empire_id}:${ss.sector.id}`
																? `1.5px solid ${ss.sector.color}`
																: `1px solid ${ss.sector.color}44`,
														bgcolor:
															sharedSectorFocusKey ===
															`${ss.empire_id}:${ss.sector.id}`
																? `${ss.sector.color}18`
																: `${ss.sector.color}0d`,
													}}
												>
													<Stack
														direction="row"
														alignItems="center"
														justifyContent="space-between"
														sx={{ px: 0.3, py: 0.15, mb: 0.25 }}
													>
														<Tooltip title="Click to open this shared sector in Chain Graph">
															<Stack
																direction="row"
																spacing={0.5}
																alignItems="center"
																onClick={() => {
																	const myMem = (ss.sector.members || []).find(
																		(m) => m.accountid === currentUserId,
																	);
																	if (myMem?.status === "pending") return;
																	const key = `${ss.empire_id}:${ss.sector.id}`;
																	setSharedSectorFocusKey((prev) =>
																		prev === key ? null : key,
																	);
																	setSectorFocusId(null);
																	setPlanTab("chainGraph");
																}}
																sx={{ minWidth: 0, cursor: "pointer" }}
															>
																<Box
																	sx={{
																		width: 7,
																		height: 7,
																		borderRadius: "50%",
																		bgcolor: ss.sector.color,
																		flexShrink: 0,
																	}}
																/>
																<Typography
																	variant="caption"
																	fontWeight={800}
																	noWrap
																	sx={{
																		fontSize: "0.75rem",
																		color: ss.sector.color,
																	}}
																>
																	{ss.sector.name} ({secPlans.length}
																	{(() => {
																		const visibleIds = new Set(
																			secPlans.map((p) => p.id),
																		);
																		const lockedCount = (
																			ss.lockedPlans || []
																		).filter(
																			(lp) =>
																				!visibleIds.has(
																					String(lp.id || "").replace(
																						/^locked:/,
																						"",
																					),
																				),
																		).length;
																		return lockedCount > 0
																			? `+${lockedCount}🔒`
																			: "";
																	})()}
																	)
																</Typography>
															</Stack>
														</Tooltip>
														<Stack
															direction="row"
															spacing={0.25}
															alignItems="center"
														>
															{(() => {
																const myMem = (ss.sector.members || []).find(
																	(m) => m.accountid === currentUserId,
																);
																const isPendingInvite =
																	myMem?.status === "pending";
																return (
																	<Chip
																		size="small"
																		color={isPendingInvite ? "info" : "default"}
																		label={
																			isPendingInvite
																				? "INVITE"
																				: ss.role.toUpperCase()
																		}
																		sx={{
																			height: 18,
																			fontSize: "0.62rem",
																			fontWeight: 800,
																			"& .MuiChip-label": { px: 0.55 },
																		}}
																	/>
																);
															})()}
															<Tooltip
																title={`Sector settings & collaborators (${ss.role})`}
															>
																<IconButton
																	size="small"
																	onClick={() =>
																		setSectorSettingsId(ss.sector.id)
																	}
																	sx={{ p: 0.15, color: "#a78bfa" }}
																>
																	<GroupIcon sx={{ fontSize: 12 }} />
																</IconButton>
															</Tooltip>
														</Stack>
													</Stack>
													{(() => {
														const myMem = (ss.sector.members || []).find(
															(m) => m.accountid === currentUserId,
														);
														if (myMem?.status === "pending") {
															return (
																<Stack
																	direction="row"
																	spacing={0.4}
																	sx={{
																		px: 0.35,
																		py: 0.3,
																		alignItems: "center",
																		justifyContent: "space-between",
																	}}
																>
																	<Typography
																		variant="caption"
																		color="info.light"
																		sx={{
																			fontSize: "0.68rem",
																			fontWeight: 700,
																		}}
																	>
																		Accept sector invite?
																	</Typography>
																	<Stack direction="row" spacing={0.3}>
																		<Button
																			size="small"
																			variant="contained"
																			color="success"
																			onClick={() => {
																				void respondSectorInviteApi(
																					ss.empire_id,
																					ss.sector.id,
																					"accept",
																				)
																					.then(() => refreshPlannerBootstrap())
																					.catch(() => {});
																			}}
																			sx={{
																				minWidth: 0,
																				py: 0.1,
																				px: 0.5,
																				fontSize: "0.62rem",
																				fontWeight: 800,
																				textTransform: "none",
																			}}
																		>
																			Accept
																		</Button>
																		<Button
																			size="small"
																			variant="outlined"
																			color="error"
																			onClick={() => {
																				void respondSectorInviteApi(
																					ss.empire_id,
																					ss.sector.id,
																					"reject",
																				)
																					.then(() => refreshPlannerBootstrap())
																					.catch(() => {});
																			}}
																			sx={{
																				minWidth: 0,
																				py: 0.1,
																				px: 0.5,
																				fontSize: "0.62rem",
																				fontWeight: 800,
																				textTransform: "none",
																			}}
																		>
																			Reject
																		</Button>
																	</Stack>
																</Stack>
															);
														}
														const mySlots = (
															((ss.sector as any)?.coopAssignments ||
																[]) as any[]
														).filter(
															(c) =>
																c?.mode === "slot" &&
																c?.status === "pending" &&
																c?.targetAccountId === currentUserId,
														);
														return (
															<Stack spacing={0.35}>
																{secPlans.length === 0 &&
																(ss.lockedPlans?.length || 0) === 0 &&
																mySlots.length === 0 ? (
																	<Typography
																		variant="caption"
																		color="text.disabled"
																		sx={{ px: 0.5, fontSize: "0.68rem" }}
																	>
																		No plans visible to you in this sector.
																	</Typography>
																) : (
																	<>
																		{(() => {
																			const bldgSig = (pl: BasePlanRecord) => {
																				const plats = ((pl.plan_data as any)
																					?.baseData?.platforms || []) as any[];
																				return plats
																					.map(
																						(x) =>
																							`${String(x?.buildingTicker || x?.ticker || "").toUpperCase()}:${Number(x?.amount || 0)}`,
																					)
																					.sort()
																					.join("|");
																			};
																			const sigById = new Map(
																				secPlans.map((p) => [p.id, bldgSig(p)]),
																			);
																			const byPlanet = new Map<
																				string,
																				BasePlanRecord[]
																			>();
																			for (const p of secPlans) {
																				const key = (
																					p.planet_natural_id || p.id
																				).toUpperCase();
																				const arr = byPlanet.get(key) || [];
																				arr.push(p);
																				byPlanet.set(key, arr);
																			}
																			return Array.from(byPlanet.entries())
																				.sort(([a], [b]) => a.localeCompare(b))
																				.map(([pKey, peers]) => {
																					return (
																						<Box
																							key={`ss-planet-${pKey}`}
																							sx={{
																								px: 0.6,
																								py: 0.4,
																								borderRadius: 0.75,
																								border:
																									"1px solid rgba(148,163,184,0.16)",
																								bgcolor:
																									"rgba(255,255,255,0.02)",
																							}}
																						>
																							<Typography
																								variant="caption"
																								fontWeight={800}
																								noWrap
																								sx={{
																									fontSize: "0.74rem",
																									color: "#e2e8f0",
																									display: "block",
																									mb: 0.25,
																								}}
																							>
																								{formatPlanetLabel(
																									peers[0]?.planet_natural_id ||
																										pKey,
																									peers[0]?.planet_name,
																								)}{" "}
																								({peers.length})
																							</Typography>
																							<Stack spacing={0.25}>
																								{peers.map((sp) => {
																									const isLive = Boolean(
																										(sp.plan_data as any)
																											?.isLiveSync,
																									);
																									const mySig =
																										sigById.get(sp.id) || "";
																									const diffState =
																										peers.length > 1
																											? peers.every(
																													(peer) =>
																														(sigById.get(
																															peer.id,
																														) || "") === mySig,
																												)
																												? "same"
																												: "diff"
																											: null;
																									return (
																										<Stack
																											key={sp.id}
																											direction="row"
																											spacing={0.35}
																											onClick={() =>
																												navigate(
																													`/dashboard/base-planner/${sp.id}?share=false`,
																												)
																											}
																											sx={{
																												px: 0.4,
																												py: 0.2,
																												borderRadius: 0.5,
																												cursor: "pointer",
																												alignItems: "center",
																												justifyContent:
																													"space-between",
																												"&:hover": {
																													bgcolor:
																														"rgba(167,139,250,0.14)",
																												},
																											}}
																										>
																											<Typography
																												variant="caption"
																												color="text.secondary"
																												noWrap
																												sx={{
																													fontSize: "0.7rem",
																													fontWeight: 600,
																													minWidth: 0,
																												}}
																											>
																												{sp.owner_name ||
																													"Owner"}
																											</Typography>
																											<Stack
																												direction="row"
																												spacing={0.25}
																												sx={{
																													flexShrink: 0,
																													alignItems: "center",
																												}}
																											>
																												{isLive && (
																													<Chip
																														size="small"
																														color="success"
																														label="LIVE"
																														sx={{
																															height: 16,
																															fontSize:
																																"0.58rem",
																															fontWeight: 800,
																															"& .MuiChip-label":
																																{
																																	px: 0.45,
																																},
																														}}
																													/>
																												)}
																												{diffState && (
																													<Chip
																														size="small"
																														variant="outlined"
																														color={
																															diffState ===
																															"same"
																																? "info"
																																: "warning"
																														}
																														label={diffState.toUpperCase()}
																														sx={{
																															height: 16,
																															fontSize:
																																"0.58rem",
																															fontWeight: 800,
																															"& .MuiChip-label":
																																{
																																	px: 0.35,
																																},
																														}}
																													/>
																												)}
																											</Stack>
																										</Stack>
																									);
																								})}
																							</Stack>
																						</Box>
																					);
																				});
																		})()}
																		{(ss.lockedPlans || [])
																			.filter(
																				(lp) =>
																					!secPlans.some(
																						(p) =>
																							p.id ===
																							String(lp.id || "").replace(
																								/^locked:/,
																								"",
																							),
																					),
																			)
																			.map((lp) => (
																				<Box
																					key={`locked-${lp.id}`}
																					sx={{
																						px: 0.6,
																						py: 0.35,
																						borderRadius: 0.75,
																						opacity: 0.55,
																						border:
																							"1px dashed rgba(148,163,184,0.22)",
																						bgcolor: "rgba(15,23,42,0.35)",
																						cursor: "not-allowed",
																					}}
																				>
																					<Typography
																						variant="caption"
																						fontWeight={700}
																						noWrap
																						sx={{
																							fontSize: "0.75rem",
																							display: "block",
																							color: "text.secondary",
																						}}
																					>
																						🔒 {lp.name}
																					</Typography>
																					<Typography
																						variant="caption"
																						color="text.disabled"
																						noWrap
																						sx={{
																							fontSize: "0.68rem",
																							display: "block",
																						}}
																					>
																						{lp.builder_name}{" "}
																						{lp.planet_natural_id
																							? `· ${lp.planet_natural_id}`
																							: ""}{" "}
																						· no access
																					</Typography>
																				</Box>
																			))}
																		{mySlots.map((sl) => (
																			<Box
																				key={`slot-${sl.id}`}
																				onClick={() => {
																					const key = `${ss.empire_id}:${ss.sector.id}`;
																					setSharedSectorFocusKey(key);
																					setSectorFocusId(null);
																					setPlanTab("chainGuide");
																				}}
																				sx={{
																					px: 0.6,
																					py: 0.35,
																					borderRadius: 0.75,
																					cursor: "pointer",
																					border:
																						"1px dashed rgba(56,189,248,0.45)",
																					bgcolor: "rgba(56,189,248,0.08)",
																					"&:hover": { borderColor: "#38bdf8" },
																				}}
																			>
																				<Stack
																					direction="row"
																					spacing={0.35}
																					sx={{
																						alignItems: "center",
																						justifyContent: "space-between",
																					}}
																				>
																					<Typography
																						variant="caption"
																						fontWeight={800}
																						noWrap
																						sx={{
																							fontSize: "0.75rem",
																							color: "#7dd3fc",
																						}}
																					>
																						Slot: {sl.ticker} ({sl.amount}×{" "}
																						{sl.building})
																					</Typography>
																					<Chip
																						size="small"
																						color="info"
																						label="LINK"
																						sx={{
																							height: 19,
																							fontSize: "0.62rem",
																							fontWeight: 800,
																							"& .MuiChip-label": { px: 0.35 },
																						}}
																					/>
																				</Stack>
																				<Typography
																					variant="caption"
																					color="text.secondary"
																					noWrap
																					sx={{
																						fontSize: "0.68rem",
																						display: "block",
																					}}
																				>
																					Click to open Chain Guide &amp; link
																					live
																				</Typography>
																			</Box>
																		))}
																	</>
																)}
															</Stack>
														);
													})()}
												</Box>
											);
										})}
									</Box>
								)}
								{(() => {
									const shownInEmpireIds = new Set([
										...empirePlans.map((p) => p.id),
										...sectors.flatMap((s) =>
											(((s as any).coopAssignments || []) as any[])
												.filter((a) => a?.mode === "live" && a?.planId)
												.map((a) => a.planId),
										),
									]);
									const shownInSharedSectorIds = new Set(
										(plannerBootstrap?.shared_sectors || []).flatMap((ss) => [
											...(ss.planIds || []),
											...(((ss.sector as any)?.coopAssignments || []) as any[])
												.filter((a) => a?.mode === "live" && a?.planId)
												.map((a) => a.planId),
										]),
									);
									const standaloneSharedPlans = (
										plannerBootstrap?.others_plans || []
									).filter(
										(p) =>
											!shownInEmpireIds.has(p.id) &&
											!shownInSharedSectorIds.has(p.id),
									);
									if (standaloneSharedPlans.length === 0) return null;
									return (
										<Box
											sx={{
												mt: 1,
												pt: 0.75,
												borderTop: "1px solid rgba(148,163,184,0.18)",
											}}
										>
											<Typography
												variant="caption"
												fontWeight={800}
												sx={{
													px: 0.35,
													fontSize: "0.68rem",
													letterSpacing: 0.5,
													color: "#38bdf8",
													display: "block",
													mb: 0.4,
												}}
											>
												SHARED PLANS ({standaloneSharedPlans.length})
											</Typography>
											<Stack spacing={0.35}>
												{standaloneSharedPlans.map((sp) => (
													<Box
														key={sp.id}
														onClick={() =>
															navigate(
																`/dashboard/base-planner/${sp.id}?share=false`,
															)
														}
														sx={{
															px: 0.6,
															py: 0.4,
															borderRadius: 0.75,
															cursor: "pointer",
															border: "1px solid rgba(56,189,248,0.22)",
															bgcolor: "rgba(56,189,248,0.06)",
															"&:hover": {
																bgcolor: "rgba(56,189,248,0.14)",
																borderColor: "#38bdf8",
															},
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
																variant="caption"
																fontWeight={700}
																noWrap
																sx={{
																	fontSize: "0.80rem",
																	flex: 1,
																	minWidth: 0,
																}}
															>
																{sp.name}
															</Typography>
															<Chip
																size="small"
																label={sp.role.toUpperCase()}
																sx={{
																	height: 19,
																	fontSize: "0.62rem",
																	fontWeight: 800,
																	"& .MuiChip-label": { px: 0.4 },
																}}
															/>
														</Box>
														<Typography
															variant="caption"
															color="text.secondary"
															noWrap
															sx={{ fontSize: "0.68rem", display: "block" }}
														>
															{formatPlanetLabel(
																sp.planet_natural_id,
																sp.planet_name,
															)}
															{sp.owner_name ? ` · by ${sp.owner_name}` : ""}
														</Typography>
													</Box>
												))}
											</Stack>
										</Box>
									);
								})()}
							</Stack>
							<Divider />
							<Stack data-tour-id="tour-new-plan-btn" spacing={0.6}>
								{selectedEmpire && selectedEmpire.role !== "viewer" && (
									<Button
										size="small"
										variant="contained"
										fullWidth
										startIcon={<AddIcon sx={{ fontSize: 15 }} />}
										onClick={() => {
											setPreselectedPlanet(null);
											setCreatePlanOpen(true);
										}}
										sx={{ fontSize: "0.80rem", fontWeight: 700, py: 0.45 }}
									>
										New Base Plan
									</Button>
								)}
								<Button
									size="small"
									variant="outlined"
									fullWidth
									startIcon={<SwapHorizIcon sx={{ fontSize: 15 }} />}
									onClick={() => setImportExportOpen(true)}
									sx={{ fontSize: "0.80rem", fontWeight: 700, py: 0.45 }}
								>
									Import / Export
								</Button>
							</Stack>
						</>
					)}
				</Paper>
			)}
		</>
	);
};

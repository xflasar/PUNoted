import React from "react";
import {
	Alert,
	Box,
	Button,
	Chip,
	Dialog,
	DialogActions,
	DialogContent,
	DialogTitle,
	Divider,
	FormControlLabel,
	MenuItem,
	Paper,
	Select,
	Switch,
	TextField,
	ToggleButton,
	ToggleButtonGroup,
	Tooltip,
	Typography,
} from "@mui/material";
import { Add as AddIcon } from "@mui/icons-material";
import type { RankedPlanetModalState } from "../planHelpers";
import {
	isExtractionGroup,
	recommendPlanetsForGroup,
	type CxLiquidityEntry,
	type MergedGuideGroup,
	type PermitStrategy,
} from "../productionChainBuilder";
import type {
	EmpireSector,
	GuideCoopAssignment,
	PlannerPlanet,
	PlannerPlanetsCatalog,
} from "../types";
import type { SectorBuildGuide } from "./chainbuilderdialog";
import {
	SectorGuideChainMap,
	type GuideMaterialSourcing,
} from "./sectorguidechainmap";

export interface SectorGuideDialogProps {
	guideContext: any;
	setSectors: React.Dispatch<React.SetStateAction<EmpireSector[]>>;
	setSectorGuideId: (v: string | null) => void;
	setSectorGuides: React.Dispatch<
		React.SetStateAction<Record<string, SectorBuildGuide[]>>
	>;
	setGuideSourcingBySector: React.Dispatch<
		React.SetStateAction<Record<string, Record<string, GuideMaterialSourcing>>>
	>;
	setGuideRecipeOverridesBySector: React.Dispatch<
		React.SetStateAction<Record<string, Record<string, string>>>
	>;
	guideCoopBySector: Record<string, GuideCoopAssignment[]>;
	setGuideCoopBySector: React.Dispatch<
		React.SetStateAction<Record<string, GuideCoopAssignment[]>>
	>;
	cxLiquidityByTicker: Record<string, CxLiquidityEntry>;
	guideViewMode: "map" | "bases" | "layers" | "buildings";
	setGuideViewMode: (v: "map" | "bases" | "layers" | "buildings") => void;
	guideMinPermitUtilPct: number;
	setGuideMinPermitUtilPct: (v: number) => void;
	guideLowUtilAction: "warn" | "auto_cx";
	setGuideLowUtilAction: (v: "warn" | "auto_cx") => void;
	guideSmartMinPermit: boolean;
	setGuideSmartMinPermit: (v: boolean) => void;
	guidePermitStrategy: PermitStrategy;
	setGuidePermitStrategy: (v: PermitStrategy) => void;
	guideMaxJumps: number;
	setGuideMaxJumps: (v: number) => void;
	activeRecipes: any[];
	planetsCatalog: PlannerPlanetsCatalog | null;
	sectorBasePlan: any;
	canEditEmpireChainSettings: boolean;
	persistChainSettings: (patch: any) => Promise<void>;
	setChainBuilderTargetSectorId: (v: string | null) => void;
	setChainBuilderOpen: (v: boolean) => void;
	setPendingPlanSectorId: (v: string | null) => void;
	setPendingPlanPreload: (v: any) => void;
	setPreselectedPlanet: (v: PlannerPlanet | null) => void;
	setCreatePlanOpen: (v: boolean) => void;
	setRankedPlanetModal: (v: RankedPlanetModalState | null) => void;
	setRankedPlanetSearch: (v: string) => void;
	setRankedPlanetShowOccupied: (v: boolean) => void;
	navigate: (to: string) => void;
}

export const SectorGuideDialog: React.FC<SectorGuideDialogProps> = ({
	guideContext,
	setSectors,
	setSectorGuideId,
	setSectorGuides,
	setGuideSourcingBySector,
	setGuideRecipeOverridesBySector,
	guideCoopBySector,
	setGuideCoopBySector,
	cxLiquidityByTicker,
	guideViewMode,
	setGuideViewMode,
	guideMinPermitUtilPct,
	setGuideMinPermitUtilPct,
	guideLowUtilAction,
	setGuideLowUtilAction,
	guideSmartMinPermit,
	setGuideSmartMinPermit,
	guidePermitStrategy,
	setGuidePermitStrategy,
	guideMaxJumps,
	setGuideMaxJumps,
	activeRecipes,
	planetsCatalog,
	sectorBasePlan,
	canEditEmpireChainSettings,
	persistChainSettings,
	setChainBuilderTargetSectorId,
	setChainBuilderOpen,
	setPendingPlanSectorId,
	setPendingPlanPreload,
	setPreselectedPlanet,
	setCreatePlanOpen,
	setRankedPlanetModal,
	setRankedPlanetSearch,
	setRankedPlanetShowOccupied,
	navigate,
}) => {
	return (
		<>
			{/* Multi-Chain Sector Build Guide Dialog (merges all chains + recommends best planets!) */}
			{(() => {
				if (!guideContext) return null;
				const {
					guideSec,
					guideList,
					guideExpertLevel,
					sectorRecipeOverrides,
					sectorSourcing,
					merged,
					effectiveGuideGroups,
					sectorPlanned,
					builtCounts,
					guideBuyCxTickers,
					effectivePlannedOutputTickers,
					bldgAreaMap,
					occupiedSet,
					doneGroups,
					layers,
					consumedTickers,
					hasDepthData,
					findFitPlans,
					plansByTicker,
					extAssumedInfoByTicker,
					availableLivePlans,
					sectorPlanFitSummary,
				} = guideContext;
				const sectorCoopAssignments = guideCoopBySector[guideSec.id] || [];
				const saveSectorCoop = (next: GuideCoopAssignment[]) => {
					setGuideCoopBySector((prev) => {
						const updated = { ...prev, [guideSec.id]: next };
						try {
							localStorage.setItem(
								"punoted_guide_coop_v1",
								JSON.stringify(updated),
							);
						} catch {}
						return updated;
					});
				};
				const setGuideTickerRecipe = (
					ticker: string,
					recipeId: string | null,
				) => {
					const tkr = ticker.toUpperCase();
					setGuideRecipeOverridesBySector((prev) => {
						const cur = { ...(prev[guideSec.id] || {}) };
						if (!recipeId) delete cur[tkr];
						else cur[tkr] = recipeId;
						const updated = { ...prev, [guideSec.id]: cur };
						try {
							localStorage.setItem(
								"punoted_guide_recipe_overrides_v1",
								JSON.stringify(updated),
							);
						} catch {}
						setSectors((secs) => {
							const nextSecs = secs.map((s) =>
								s.id === guideSec.id ? { ...s, recipeOverrides: cur } : s,
							);
							persistChainSettings({ sectors: nextSecs });
							return nextSecs;
						});
						return updated;
					});
				};
				const setGuideTickerSourcing = (
					ticker: string,
					next: GuideMaterialSourcing,
				) => {
					const tkr = ticker.toUpperCase();
					setGuideSourcingBySector((prev) => {
						const curSec = { ...(prev[guideSec.id] || {}) };
						if (next.mode === "produce") delete curSec[tkr];
						else curSec[tkr] = { mode: next.mode, partners: next.partners };
						const updated = { ...prev, [guideSec.id]: curSec };
						try {
							localStorage.setItem(
								"punoted_guide_sourcing_v1",
								JSON.stringify(updated),
							);
						} catch {}
						setSectors((secs) => {
							const nextSecs = secs.map((s) =>
								s.id === guideSec.id ? { ...s, sourcing: curSec } : s,
							);
							persistChainSettings({ sectors: nextSecs });
							return nextSecs;
						});
						return updated;
					});
				};
				const permitHint = (building: string, count: number): string => {
					const area =
						Math.ceil(count) * (bldgAreaMap.get(building.toUpperCase()) || 20);
					if (area <= 500) return `~${area} area · 1 permit`;
					if (area <= 750) return `~${area} area · 2 permits`;
					if (area <= 1000) return `~${area} area · 3 permits`;
					return `~${area} area · ${Math.ceil(area / 1000)} bases (×3p)`;
				};
				const removeGuideAt = (idx: number) => {
					setSectorGuides((prev) => {
						const list = (prev[guideSec.id] || []).filter((_, i) => i !== idx);
						const next = { ...prev };
						if (list.length > 0) next[guideSec.id] = list;
						else delete next[guideSec.id];
						try {
							localStorage.setItem(
								"punoted_sector_guides",
								JSON.stringify(next),
							);
						} catch {
							// Ignore storage errors
						}
						if (list.length === 0) setSectorGuideId(null);
						return next;
					});
				};
				const isMapFullscreen = guideViewMode === "map";
				return (
					<Dialog
						open={false}
						onClose={() => setSectorGuideId(null)}
						fullScreen={false}
						maxWidth="xl"
						fullWidth
						PaperProps={{
							sx: {
								bgcolor: "#0b0e1a",
								backgroundImage: "none",
								height: isMapFullscreen ? "85vh" : undefined,
								maxHeight: isMapFullscreen ? "100vh" : "90vh",
								display: "flex",
								flexDirection: "column",
							},
						}}
					>
						<DialogTitle
							sx={{
								py: isMapFullscreen ? 0.55 : 1,
								px: 1.5,
								display: "flex",
								flexWrap: "wrap",
								alignItems: "center",
								justifyContent: "space-between",
								gap: 0.75,
								minHeight: isMapFullscreen ? 42 : undefined,
							}}
						>
							<Box
								sx={{
									display: "flex",
									flexWrap: "wrap",
									alignItems: "center",
									gap: 0.65,
								}}
							>
								<Box
									sx={{
										width: 9,
										height: 9,
										borderRadius: "50%",
										bgcolor: guideSec.color,
									}}
								/>
								<Typography
									variant="subtitle2"
									fontWeight={800}
									sx={{ fontSize: isMapFullscreen ? "0.86rem" : "0.95rem" }}
								>
									{guideSec.name}
								</Typography>
								<Chip
									size="small"
									color={
										doneGroups === merged.groups.length &&
										merged.groups.length > 0
											? "success"
											: "primary"
									}
									variant="outlined"
									label={`${doneGroups}/${merged.groups.length} built`}
									sx={{ height: 19, fontSize: "0.68rem", fontWeight: 700 }}
								/>
								{guideList.map((cg, idx) => (
									<Chip
										key={`${cg.chainLabel}-${idx}`}
										size="small"
										color="secondary"
										variant="outlined"
										label={`${cg.chainLabel} · ${cg.scaleQty}/d`}
										onDelete={() => removeGuideAt(idx)}
										sx={{
											height: 19,
											flexShrink: 0,
											fontSize: "0.68rem",
											fontWeight: 700,
										}}
									/>
								))}
							</Box>
							<Box
								sx={{
									display: "flex",
									flexWrap: "wrap",
									alignItems: "center",
									gap: 0.6,
								}}
							>
								<ToggleButtonGroup
									size="small"
									exclusive
									value={guideViewMode}
									onChange={(_, v) => {
										if (v) setGuideViewMode(v);
									}}
								>
									<ToggleButton
										value="map"
										sx={{
											py: 0.12,
											px: 0.65,
											fontSize: "0.68rem",
											fontWeight: 700,
										}}
									>
										Chain Map
									</ToggleButton>
									<ToggleButton
										value="layers"
										sx={{
											py: 0.12,
											px: 0.65,
											fontSize: "0.68rem",
											fontWeight: 700,
										}}
									>
										By Layer
									</ToggleButton>
									<ToggleButton
										value="bases"
										sx={{
											py: 0.12,
											px: 0.65,
											fontSize: "0.68rem",
											fontWeight: 700,
										}}
									>
										Base Plan (Auto)
									</ToggleButton>
									<ToggleButton
										value="buildings"
										sx={{
											py: 0.12,
											px: 0.65,
											fontSize: "0.68rem",
											fontWeight: 700,
										}}
									>
										By Building
									</ToggleButton>
								</ToggleButtonGroup>
								<Button
									size="small"
									variant="outlined"
									onClick={() => {
										setSectorGuideId(null);
										setChainBuilderTargetSectorId(guideSec.id);
										setChainBuilderOpen(true);
									}}
									sx={{
										py: 0.1,
										px: 0.65,
										fontSize: "0.68rem",
										fontWeight: 700,
										textTransform: "none",
									}}
								>
									+ Chain
								</Button>
								{canEditEmpireChainSettings && (
									<Button
										size="small"
										variant="contained"
										startIcon={<AddIcon sx={{ fontSize: 13 }} />}
										onClick={() => {
											setPendingPlanSectorId(guideSec.id);
											setPendingPlanPreload(null);
											setPreselectedPlanet(null);
											setSectorGuideId(null);
											setCreatePlanOpen(true);
										}}
										sx={{
											py: 0.12,
											px: 0.7,
											fontSize: "0.68rem",
											fontWeight: 700,
											textTransform: "none",
										}}
									>
										Add Plan
									</Button>
								)}
								<Button
									size="small"
									onClick={() => setSectorGuideId(null)}
									sx={{ py: 0.1, px: 0.6, minWidth: 0, fontSize: "0.75rem" }}
								>
									Close
								</Button>
							</Box>
						</DialogTitle>
						<Divider />
						<DialogContent
							sx={{
								p: isMapFullscreen ? 0.75 : 1.5,
								display: "flex",
								flexDirection: "column",
								gap: isMapFullscreen ? 0.5 : 1.1,
								flex: 1,
								minHeight: 0,
								overflowX: "hidden",
								overflowY: isMapFullscreen ? "hidden" : "auto",
							}}
						>
							{!isMapFullscreen && (
								<Paper
									variant="outlined"
									sx={{
										p: 0.9,
										bgcolor: "rgba(56,189,248,0.07)",
										borderColor: "rgba(56,189,248,0.24)",
									}}
								>
									<Typography
										variant="caption"
										color="text.secondary"
										sx={{ display: "block", lineHeight: 1.45 }}
									>
										<strong style={{ color: "#7dd3fc" }}>
											Reverse Depth Pipeline:
										</strong>{" "}
										Build line-by-line from the deepest raw layer up to final
										products. <strong>1 permit (500 area)</strong> is
										prioritized over <strong>2p (750)</strong> and{" "}
										<strong>3p (1,000)</strong> since each extra permit only
										gives +250 area (50%). Existing bases with spare space show{" "}
										<strong>Fits on Base</strong> ranked by fewest permits.
										{!hasDepthData && (
											<>
												{" "}
												<strong style={{ color: "#fbbf24" }}>
													(Tip: remove this older snapshot and re-add from Chain
													Builder to populate full D# layer &amp; co-location
													links.)
												</strong>
											</>
										)}
									</Typography>
								</Paper>
							)}

							{guideViewMode === "map" ? (
								<SectorGuideChainMap
									layers={layers}
									plannedByBuildingTicker={sectorPlanned.byBuildingTicker}
									buyCxTickers={guideBuyCxTickers}
									sourcingByTicker={sectorSourcing}
									onSetSourcing={setGuideTickerSourcing}
									recipes={activeRecipes}
									selectedRecipeByTicker={sectorRecipeOverrides}
									onSetRecipe={setGuideTickerRecipe}
									extAssumedInfoByTicker={extAssumedInfoByTicker}
									cxLiquidityByTicker={cxLiquidityByTicker}
									coopAssignments={sectorCoopAssignments}
									onAddCoopAssignment={(a) =>
										saveSectorCoop([...sectorCoopAssignments, a])
									}
									onUpdateCoopAssignment={(id, patch) =>
										saveSectorCoop(
											sectorCoopAssignments.map((x) =>
												x.id === id ? { ...x, ...patch } : x,
											),
										)
									}
									onDeleteCoopAssignment={(id) =>
										saveSectorCoop(
											sectorCoopAssignments.filter((x) => x.id !== id),
										)
									}
									onCreateManualPlan={(item) => {
										setPendingPlanSectorId(guideSec.id);
										setPendingPlanPreload({
											group: {
												building: item.building,
												expertise: item.expertise,
												color: item.color,
												totalBldgs: item.bldgs,
												maxDepth: item.depth,
												items: [item],
											},
											allGuideGroups: effectiveGuideGroups,
											expertLevel: guideExpertLevel,
											plannedByBuildingTicker: sectorPlanned.byBuildingTicker,
											plannedOutputTickers: effectivePlannedOutputTickers,
											buyCxTickers: guideBuyCxTickers,
											label: `Manual Co-op · ${item.ticker}`,
											manualPlayerMode: true,
										});
										setCreatePlanOpen(true);
									}}
									availableLivePlans={availableLivePlans}
									sectorPlanFitSummary={sectorPlanFitSummary}
									onOpenChainBuilder={() => {
										setChainBuilderTargetSectorId(guideSec.id);
										setChainBuilderOpen(true);
									}}
									fullHeight
									plansByTicker={plansByTicker}
									bldgAreaMap={bldgAreaMap}
									canEdit={canEditEmpireChainSettings}
									findFitPlans={(item, neededArea) =>
										findFitPlans(item.deeperInputs, neededArea).map((fp) => ({
											planId: fp.plan.id,
											planName: fp.plan.name,
											permitsNeeded: fp.permitsNeeded,
											freeInTier: fp.freeInTier,
											relation: `Already produces input (${item.deeperInputs.slice(0, 3).join(", ")})`,
										}))
									}
									onFindPlanets={(item) => {
										setRankedPlanetSearch("");
										setRankedPlanetShowOccupied(false);
										setRankedPlanetModal({
											sectorId: guideSec.id,
											group: {
												building: item.building,
												expertise: item.expertise,
												color: item.color,
												totalBldgs: item.bldgs,
												maxDepth: item.depth,
												items: [item],
											},
											allGuideGroups: effectiveGuideGroups,
											expertLevel: guideExpertLevel,
											plannedByBuildingTicker: sectorPlanned.byBuildingTicker,
											plannedOutputTickers: effectivePlannedOutputTickers,
											buyCxTickers: guideBuyCxTickers,
										});
									}}
									onCreatePlan={(item) => {
										setPendingPlanSectorId(guideSec.id);
										setPendingPlanPreload({
											group: {
												building: item.building,
												expertise: item.expertise,
												color: item.color,
												totalBldgs: item.bldgs,
												maxDepth: item.depth,
												items: [item],
											},
											allGuideGroups: effectiveGuideGroups,
											expertLevel: guideExpertLevel,
											label: `${item.ticker} (${item.building})`,
											plannedByBuildingTicker: sectorPlanned.byBuildingTicker,
											plannedOutputTickers: effectivePlannedOutputTickers,
											buyCxTickers: guideBuyCxTickers,
										});
										setPreselectedPlanet(null);
										setSectorGuideId(null);
										setCreatePlanOpen(true);
									}}
									onOpenPlan={(pid) => {
										setSectorGuideId(null);
										navigate(`/dashboard/base-planner/${pid}?share=false`);
									}}
								/>
							) : guideViewMode === "bases" ? (
								<Box
									sx={{ display: "flex", flexDirection: "column", gap: 0.75 }}
								>
									{/* Permit Efficiency & Smart Min-Permit Controls */}
									<Paper
										variant="outlined"
										sx={{
											p: 0.8,
											bgcolor: "rgba(15,23,42,0.5)",
											borderColor: "rgba(148,163,184,0.22)",
										}}
									>
										<Box
											sx={{
												display: "flex",
												flexWrap: "wrap",
												alignItems: "center",
												justifyContent: "space-between",
												gap: 1,
											}}
										>
											<Box
												sx={{
													display: "flex",
													flexWrap: "wrap",
													alignItems: "center",
													gap: 1,
												}}
											>
												<TextField
													size="small"
													type="number"
													label="Min Util %"
													value={guideMinPermitUtilPct}
													onChange={(e) => {
														const v = Math.max(
															20,
															Math.min(
																95,
																Math.round(Number(e.target.value) || 65),
															),
														);
														setGuideMinPermitUtilPct(v);
														try {
															localStorage.setItem(
																"punoted_guide_min_util_pct",
																String(v),
															);
														} catch {}
													}}
													inputProps={{ min: 20, max: 95, step: 5 }}
													sx={{
														width: 92,
														"& .MuiInputBase-input": {
															py: 0.45,
															fontSize: "0.80rem",
														},
													}}
												/>
												<Select
													size="small"
													value={
														guideSmartMinPermit ? "auto_cx" : guideLowUtilAction
													}
													disabled={guideSmartMinPermit}
													onChange={(e) => {
														const v =
															e.target.value === "auto_cx" ? "auto_cx" : "warn";
														setGuideLowUtilAction(v);
														try {
															localStorage.setItem(
																"punoted_guide_low_util_action",
																v,
															);
														} catch {}
													}}
													sx={{
														height: 30,
														fontSize: "0.80rem",
														fontWeight: 700,
														minWidth: 165,
													}}
												>
													<MenuItem value="warn" sx={{ fontSize: "0.80rem" }}>
														Low Util: Warn only
													</MenuItem>
													<MenuItem
														value="auto_cx"
														sx={{ fontSize: "0.80rem" }}
													>
														Low Util: Auto CX (if safe)
													</MenuItem>
												</Select>
												<Select
													size="small"
													value={guidePermitStrategy}
													onChange={(e) => {
														const v = e.target.value as PermitStrategy;
														setGuidePermitStrategy(v);
														try {
															localStorage.setItem(
																"punoted_guide_permit_strategy",
																v,
															);
														} catch {}
													}}
													sx={{
														height: 30,
														fontSize: "0.80rem",
														fontWeight: 700,
														minWidth: 180,
													}}
												>
													<MenuItem
														value="prefer_1p"
														sx={{ fontSize: "0.80rem" }}
													>
														Permits: Prefer 1p (500/p)
													</MenuItem>
													<MenuItem
														value="balanced"
														sx={{ fontSize: "0.80rem" }}
													>
														Permits: Balanced (fewer wins)
													</MenuItem>
													<MenuItem
														value="consolidate_3p"
														sx={{ fontSize: "0.80rem" }}
													>
														Permits: Stack 2p/3p (fewer bases)
													</MenuItem>
												</Select>
												<TextField
													size="small"
													type="number"
													label="Max Jumps"
													value={guideMaxJumps}
													onChange={(e) => {
														const v = Math.max(
															0,
															Math.min(
																50,
																Math.round(Number(e.target.value) || 0),
															),
														);
														setGuideMaxJumps(v);
														try {
															localStorage.setItem(
																"punoted_guide_max_jumps",
																String(v),
															);
														} catch {}
													}}
													inputProps={{ min: 0, max: 50 }}
													helperText={guideMaxJumps === 0 ? "Any" : undefined}
													sx={{
														width: 88,
														"& .MuiInputBase-input": {
															py: 0.45,
															fontSize: "0.80rem",
														},
													}}
												/>
											</Box>
											<Tooltip title="Aggressively consolidates small bases (same-tier & +1p upgrades that save a base) and moves low-utilization bases to CX when market volume safely supports it.">
												<FormControlLabel
													sx={{ m: 0 }}
													control={
														<Switch
															size="small"
															color="warning"
															checked={guideSmartMinPermit}
															onChange={(e) => {
																const next = e.target.checked;
																setGuideSmartMinPermit(next);
																try {
																	localStorage.setItem(
																		"punoted_guide_smart_min_permit",
																		String(next),
																	);
																} catch {}
															}}
														/>
													}
													label={
														<Typography
															variant="caption"
															fontWeight={800}
															sx={{
																fontSize: "0.80rem",
																color: guideSmartMinPermit
																	? "#fbbf24"
																	: "text.secondary",
															}}
														>
															Smart Min-Permit
														</Typography>
													}
												/>
											</Tooltip>
										</Box>
									</Paper>

									{sectorBasePlan && (
										<>
											<Box
												sx={{
													display: "flex",
													flexWrap: "wrap",
													alignItems: "center",
													gap: 0.55,
												}}
											>
												<Chip
													size="small"
													color="primary"
													variant="outlined"
													label={`${sectorBasePlan.summary.totalBases} base${sectorBasePlan.summary.totalBases === 1 ? "" : "s"}`}
													sx={{
														height: 20,
														fontSize: "0.75rem",
														fontWeight: 700,
													}}
												/>
												<Chip
													size="small"
													variant="outlined"
													label={`${sectorBasePlan.summary.totalPermits} total permit${sectorBasePlan.summary.totalPermits === 1 ? "" : "s"}`}
													sx={{
														height: 20,
														fontSize: "0.75rem",
														fontWeight: 700,
													}}
												/>
												<Chip
													size="small"
													color="info"
													variant="outlined"
													label={`${sectorBasePlan.summary.mixedBases} mixed`}
													sx={{
														height: 20,
														fontSize: "0.75rem",
														fontWeight: 700,
													}}
												/>
												{sectorBasePlan.summary.permitUpgrades > 0 && (
													<Chip
														size="small"
														color="warning"
														variant="outlined"
														label={`${sectorBasePlan.summary.permitUpgrades} +1p upgrade${sectorBasePlan.summary.permitUpgrades === 1 ? "" : "s"}`}
														sx={{
															height: 20,
															fontSize: "0.75rem",
															fontWeight: 700,
														}}
													/>
												)}
												{sectorBasePlan.summary.lowUtilBases > 0 && (
													<Chip
														size="small"
														color="warning"
														label={`${sectorBasePlan.summary.lowUtilBases} low util (<${guideMinPermitUtilPct}%)`}
														sx={{
															height: 20,
															fontSize: "0.75rem",
															fontWeight: 800,
														}}
													/>
												)}
												{sectorBasePlan.summary.autoCxCount > 0 && (
													<Chip
														size="small"
														color="info"
														label={`${sectorBasePlan.summary.autoCxCount} moved → CX`}
														sx={{
															height: 20,
															fontSize: "0.75rem",
															fontWeight: 800,
														}}
													/>
												)}
												<Chip
													size="small"
													color="success"
													variant="outlined"
													label={`${sectorBasePlan.summary.alreadyPlannedItems} already planned`}
													sx={{
														height: 20,
														fontSize: "0.75rem",
														fontWeight: 700,
													}}
												/>
											</Box>

											{sectorBasePlan.bases.length === 0 ? (
												<Alert severity="success" sx={{ py: 0.5 }}>
													All guide quotas are already planned across your
													sector!
												</Alert>
											) : (
												sectorBasePlan.bases.map((sb, idx) => (
													<Paper
														key={sb.id}
														variant="outlined"
														sx={{
															p: 0.85,
															bgcolor: "rgba(15,23,42,0.55)",
															borderColor: sb.isMixed
																? "rgba(56,189,248,0.35)"
																: "rgba(148,163,184,0.2)",
															borderLeft: `3px solid ${sb.color}`,
															display: "flex",
															flexDirection: "column",
															gap: 0.5,
														}}
													>
														<Box
															sx={{
																display: "flex",
																flexWrap: "wrap",
																alignItems: "center",
																justifyContent: "space-between",
																gap: 0.6,
															}}
														>
															<Box
																sx={{
																	display: "flex",
																	flexWrap: "wrap",
																	alignItems: "center",
																	gap: 0.55,
																}}
															>
																<Typography
																	variant="caption"
																	fontWeight={800}
																	sx={{
																		color: "#e2e8f0",
																		fontSize: "0.80rem",
																	}}
																>
																	Base #{idx + 1} · {sb.primaryBuilding}
																</Typography>
																{sb.baseCount > 1 && (
																	<Chip
																		size="small"
																		color="secondary"
																		label={`×${sb.baseCount} identical`}
																		sx={{
																			height: 18,
																			fontSize: "0.68rem",
																			fontWeight: 800,
																		}}
																	/>
																)}
																<Chip
																	size="small"
																	label={`L${sb.layerDepth}`}
																	sx={{
																		height: 18,
																		fontSize: "0.68rem",
																		fontWeight: 700,
																		bgcolor: "rgba(148,163,184,0.18)",
																	}}
																/>
																<Chip
																	size="small"
																	color={
																		sb.permitLevel === 1
																			? "success"
																			: sb.permitLevel === 2
																				? "warning"
																				: "default"
																	}
																	variant="outlined"
																	label={`${sb.permitLevel}p · ${sb.totalArea}/${sb.tierCap} (${sb.utilizationPct}%)`}
																	sx={{
																		height: 18,
																		fontSize: "0.68rem",
																		fontWeight: 700,
																	}}
																/>
																{sb.isMixed && (
																	<Chip
																		size="small"
																		color="info"
																		label="MIXED"
																		sx={{
																			height: 18,
																			fontSize: "0.68rem",
																			fontWeight: 800,
																		}}
																	/>
																)}
																{sb.permitUpgraded && (
																	<Tooltip
																		title={
																			sb.permitUpgradeReason ||
																			"Permit upgraded to consolidate a synergistic base"
																		}
																	>
																		<Chip
																			size="small"
																			color="warning"
																			label="+1p CONSOLIDATED"
																			sx={{
																				height: 18,
																				fontSize: "0.68rem",
																				fontWeight: 800,
																			}}
																		/>
																	</Tooltip>
																)}
																{sb.lowUtilization && (
																	<Tooltip
																		title={
																			sb.lowUtilCxCheck?.reason ||
																			`Permit utilization ${sb.utilizationPct}% is below ${guideMinPermitUtilPct}%`
																		}
																	>
																		<Chip
																			size="small"
																			color="warning"
																			variant="outlined"
																			label={`LOW UTIL (${sb.utilizationPct}%)`}
																			sx={{
																				height: 18,
																				fontSize: "0.68rem",
																				fontWeight: 800,
																			}}
																		/>
																	</Tooltip>
																)}
															</Box>
															{canEditEmpireChainSettings && (
																<Box
																	sx={{
																		display: "flex",
																		alignItems: "center",
																		gap: 0.5,
																	}}
																>
																	<Button
																		size="small"
																		variant="outlined"
																		color="success"
																		onClick={() => {
																			// Search planets for the PRIMARY material only (never lock into a rare 3-resource combo!)
																			// Ranked Planets will calculate real yield + adapt the best mix (e.g. FEO -> +FE) for each planet!
																			const primaryEntry =
																				sb.entries.find((e) => e.isPrimary) ||
																				sb.entries[0];
																			const primaryOnlyGroup: MergedGuideGroup =
																				primaryEntry
																					? {
																							building: primaryEntry.building,
																							expertise: primaryEntry.expertise,
																							color: sb.color,
																							totalBldgs: primaryEntry.amount,
																							maxDepth: sb.layerDepth,
																							items: [
																								{
																									ticker: primaryEntry.ticker,
																									qtyPerDay:
																										primaryEntry.qtyPerDay,
																									bldgs: primaryEntry.amount,
																									depth: sb.layerDepth,
																									inputs: primaryEntry.inputs,
																									recipeId:
																										primaryEntry.recipeId ||
																										undefined,
																								},
																							],
																						}
																					: sb.group;
																			setRankedPlanetSearch("");
																			setRankedPlanetShowOccupied(false);
																			setRankedPlanetModal({
																				sectorId: guideSec.id,
																				group: primaryOnlyGroup,
																				allGuideGroups: effectiveGuideGroups,
																				expertLevel: guideExpertLevel,
																				plannedByBuildingTicker:
																					sectorPlanned.byBuildingTicker,
																				plannedOutputTickers:
																					effectivePlannedOutputTickers,
																				buyCxTickers: guideBuyCxTickers,
																			});
																		}}
																		sx={{
																			py: 0.1,
																			px: 0.65,
																			fontSize: "0.68rem",
																			fontWeight: 700,
																			textTransform: "none",
																		}}
																	>
																		Planets
																	</Button>
																	<Button
																		size="small"
																		variant="contained"
																		startIcon={
																			<AddIcon sx={{ fontSize: 13 }} />
																		}
																		onClick={() => {
																			setPendingPlanSectorId(guideSec.id);
																			setPendingPlanPreload({
																				group: sb.group,
																				allGuideGroups: effectiveGuideGroups,
																				expertLevel: guideExpertLevel,
																				label: `Base #${idx + 1} · ${sb.primaryBuilding}${sb.isMixed ? " (Mixed)" : ""}`,
																				plannedByBuildingTicker:
																					sectorPlanned.byBuildingTicker,
																				plannedOutputTickers:
																					effectivePlannedOutputTickers,
																				buyCxTickers: guideBuyCxTickers,
																				fixedPayload: sb.payload,
																				permitUpgradeReason:
																					sb.permitUpgradeReason,
																			});
																			setPreselectedPlanet(null);
																			setSectorGuideId(null);
																			setCreatePlanOpen(true);
																		}}
																		sx={{
																			py: 0.1,
																			px: 0.65,
																			fontSize: "0.68rem",
																			fontWeight: 700,
																			textTransform: "none",
																		}}
																	>
																		Create Base
																	</Button>
																</Box>
															)}
														</Box>

														<Box
															sx={{
																display: "flex",
																flexWrap: "wrap",
																gap: 0.45,
															}}
														>
															{sb.entries.map((e, eIdx) => (
																<Tooltip
																	key={`${e.building}-${e.ticker}-${eIdx}`}
																	title={
																		e.isPrimary
																			? "Primary quota (filled first)"
																			: `Mixed in: ${e.mixReason || "consolidated"}`
																	}
																>
																	<Chip
																		size="small"
																		color={e.isPrimary ? "primary" : "info"}
																		variant={
																			e.isPrimary ? "outlined" : "filled"
																		}
																		label={`${e.amount}× ${e.building} → ${e.ticker}${e.isPrimary ? "" : " (mix)"}`}
																		sx={{
																			height: 20,
																			fontSize: "0.75rem",
																			fontWeight: 700,
																		}}
																	/>
																</Tooltip>
															))}
														</Box>

														{sb.permitUpgradeReason && (
															<Typography
																variant="caption"
																sx={{ fontSize: "0.75rem", color: "#fbbf24" }}
															>
																{sb.permitUpgradeReason}
															</Typography>
														)}

														{sb.permitTradeoffNote && (
															<Typography
																variant="caption"
																color="text.secondary"
																sx={{ fontSize: "0.68rem" }}
															>
																{sb.permitTradeoffNote}
															</Typography>
														)}

														{sb.lowUtilization && sb.lowUtilCxCheck && (
															<Typography
																variant="caption"
																sx={{
																	fontSize: "0.75rem",
																	color:
																		sb.lowUtilCxCheck.status === "supported"
																			? "#7dd3fc"
																			: "#fbbf24",
																}}
															>
																Low permit usage ({sb.totalArea}/{sb.tierCap} ={" "}
																{sb.utilizationPct}% &lt;{" "}
																{guideMinPermitUtilPct}%):{" "}
																{sb.lowUtilCxCheck.reason}
															</Typography>
														)}

														{(sb.inputCheck.onBase.length > 0 ||
															sb.inputCheck.planned.length > 0 ||
															sb.inputCheck.cx.length > 0 ||
															sb.inputCheck.missing.length > 0) && (
															<Box
																sx={{
																	display: "flex",
																	flexWrap: "wrap",
																	alignItems: "center",
																	gap: 0.4,
																}}
															>
																<Typography
																	variant="caption"
																	color="text.secondary"
																	sx={{
																		fontSize: "0.68rem",
																		fontWeight: 700,
																	}}
																>
																	Inputs:
																</Typography>
																{sb.inputCheck.onBase.map((t) => (
																	<Chip
																		key={`ob-${t}`}
																		size="small"
																		color="success"
																		variant="outlined"
																		label={`${t} (on-base)`}
																		sx={{
																			height: 17,
																			fontSize: "0.68rem",
																			fontWeight: 600,
																		}}
																	/>
																))}
																{sb.inputCheck.planned.map((t) => (
																	<Chip
																		key={`pl-${t}`}
																		size="small"
																		color="success"
																		variant="outlined"
																		label={`${t} (planned)`}
																		sx={{
																			height: 17,
																			fontSize: "0.68rem",
																			fontWeight: 600,
																		}}
																	/>
																))}
																{sb.inputCheck.cx.map((t) => (
																	<Chip
																		key={`cx-${t}`}
																		size="small"
																		color="info"
																		variant="outlined"
																		label={`${t} (CX)`}
																		sx={{
																			height: 17,
																			fontSize: "0.68rem",
																			fontWeight: 600,
																		}}
																	/>
																))}
																{sb.inputCheck.missing.map((t) => (
																	<Chip
																		key={`ms-${t}`}
																		size="small"
																		color="warning"
																		variant="outlined"
																		label={`${t} (unplanned)`}
																		sx={{
																			height: 17,
																			fontSize: "0.68rem",
																			fontWeight: 700,
																		}}
																	/>
																))}
															</Box>
														)}
													</Paper>
												))
											)}

											{sectorBasePlan.autoCxItems.length > 0 && (
												<Paper
													variant="outlined"
													sx={{
														p: 0.85,
														bgcolor: "rgba(56,189,248,0.06)",
														borderColor: "rgba(56,189,248,0.3)",
													}}
												>
													<Typography
														variant="caption"
														fontWeight={800}
														sx={{
															color: "#7dd3fc",
															display: "block",
															mb: 0.5,
														}}
													>
														Moved to CX — Saved{" "}
														{sectorBasePlan.autoCxItems.length} Low-Util Base
														{sectorBasePlan.autoCxItems.length === 1 ? "" : "s"}
													</Typography>
													<Box
														sx={{
															display: "flex",
															flexDirection: "column",
															gap: 0.35,
														}}
													>
														{sectorBasePlan.autoCxItems.map((cx) => (
															<Typography
																key={`${cx.building}-${cx.ticker}`}
																variant="caption"
																color="text.secondary"
																sx={{ fontSize: "0.75rem" }}
															>
																<strong style={{ color: "#e2e8f0" }}>
																	{cx.ticker}
																</strong>{" "}
																(was {cx.amount}× {cx.building}, {cx.oldArea}/
																{cx.oldTierCap} = {cx.oldUtilPct}%) →{" "}
																<strong>{cx.cxCheck.reason}</strong>
																{cx.cxCheck.dailyCost != null
																	? ` · ~$${Math.round(cx.cxCheck.dailyCost).toLocaleString()}/d`
																	: ""}
															</Typography>
														))}
													</Box>
												</Paper>
											)}
										</>
									)}
								</Box>
							) : guideViewMode === "layers" ? (
								<Box
									sx={{ display: "flex", flexDirection: "column", gap: 0.85 }}
								>
									{layers.map((layer) => (
										<Paper
											key={layer.depth}
											variant="outlined"
											sx={{
												p: 0.9,
												bgcolor: "rgba(15,23,42,0.5)",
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
													mb: 0.6,
												}}
											>
												<Typography
													variant="caption"
													fontWeight={800}
													sx={{ color: "#a5b4fc", fontSize: "0.80rem" }}
												>
													{layer.label}
												</Typography>
												<Typography
													variant="caption"
													color="text.secondary"
													sx={{ fontSize: "0.75rem" }}
												>
													{layer.items.length} material
													{layer.items.length > 1 ? "s" : ""} · ~
													{Math.ceil(layer.totalBldgs)} bldgs
												</Typography>
											</Box>
											<Box
												sx={{
													display: "flex",
													flexDirection: "column",
													gap: 0.5,
												}}
											>
												{layer.items.map((it) => {
													const itemKey = `${it.building.toUpperCase()}:${it.ticker.toUpperCase()}`;
													const itemHave = Math.floor(
														sectorPlanned.byBuildingTicker[itemKey] || 0,
													);
													const itemNeed = Math.max(1, Math.ceil(it.bldgs));
													const itemDone = itemHave >= itemNeed;
													const itemArea =
														Math.max(0, itemNeed - itemHave) *
														(bldgAreaMap.get(it.building.toUpperCase()) || 20);
													const fitPlans = findFitPlans(
														it.deeperInputs,
														Math.max(
															bldgAreaMap.get(it.building.toUpperCase()) || 20,
															itemArea,
														),
													);
													return (
														<Box
															key={`${it.building}-${it.ticker}`}
															sx={{
																p: 0.65,
																borderRadius: 1,
																bgcolor: itemDone
																	? "rgba(22,163,74,0.08)"
																	: "rgba(9,11,20,0.6)",
																borderLeft: `3px solid ${itemDone ? "#22c55e" : it.color}`,
																display: "flex",
																flexWrap: "wrap",
																alignItems: "center",
																justifyContent: "space-between",
																gap: 0.6,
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
																<Typography
																	variant="caption"
																	fontWeight={800}
																	sx={{ fontSize: "0.80rem" }}
																>
																	{it.ticker}
																</Typography>
																<Chip
																	size="small"
																	label={`${itemHave}/${itemNeed}× ${it.building}`}
																	sx={{
																		height: 19,
																		fontSize: "0.68rem",
																		fontWeight: 700,
																		bgcolor: `${it.color}26`,
																		color: it.color,
																	}}
																/>
																{itemDone ? (
																	<Chip
																		size="small"
																		color="success"
																		label="PLANNED"
																		sx={{
																			height: 18,
																			fontSize: "0.68rem",
																			fontWeight: 800,
																		}}
																	/>
																) : (
																	<Typography
																		variant="caption"
																		color="text.secondary"
																		sx={{ fontSize: "0.75rem" }}
																	>
																		{Math.ceil(it.qtyPerDay)}/d ·{" "}
																		{itemNeed - itemHave} left (~{itemArea}{" "}
																		area)
																	</Typography>
																)}
																{it.deeperInputs.length > 0 && (
																	<Tooltip
																		title={`Uses deeper-layer input(s): ${it.deeperInputs.join(", ")} — producing together saves transport & permits!`}
																	>
																		<Chip
																			size="small"
																			variant="outlined"
																			label={`Co-locate w/ ${it.deeperInputs.slice(0, 3).join(", ")}${it.deeperInputs.length > 3 ? "…" : ""}`}
																			sx={{
																				height: 19,
																				fontSize: "0.68rem",
																				fontWeight: 700,
																				color: "#c4b5fd",
																				borderColor: "rgba(196,181,253,0.4)",
																			}}
																		/>
																	</Tooltip>
																)}
																{fitPlans.map((fp) => (
																	<Tooltip
																		key={fp.plan.id}
																		title={`Adding ~${itemArea} area leaves this base at ${fp.permitsNeeded} permit${fp.permitsNeeded > 1 ? "s" : ""} (${fp.permitsNeeded === 1 ? "500" : fp.permitsNeeded === 2 ? "750 (+250)" : "1,000 (+250)"} max)`}
																	>
																		<Chip
																			size="small"
																			color={
																				fp.permitsNeeded === 1
																					? "success"
																					: fp.permitsNeeded === 2
																						? "warning"
																						: "default"
																			}
																			variant="outlined"
																			label={`Fits ${fp.plan.name} · ${fp.permitsNeeded}p (${fp.freeInTier} free)`}
																			onClick={() => {
																				setSectorGuideId(null);
																				navigate(
																					`/dashboard/base-planner/${fp.plan.id}?share=false`,
																				);
																			}}
																			sx={{
																				height: 19,
																				fontSize: "0.68rem",
																				fontWeight: 700,
																				cursor: "pointer",
																			}}
																		/>
																	</Tooltip>
																))}
															</Box>
															{canEditEmpireChainSettings && (
																<Button
																	size="small"
																	variant="outlined"
																	color="success"
																	onClick={() => {
																		setRankedPlanetSearch("");
																		setRankedPlanetShowOccupied(false);
																		setRankedPlanetModal({
																			sectorId: guideSec.id,
																			group: {
																				building: it.building,
																				expertise: it.expertise,
																				color: it.color,
																				totalBldgs: it.bldgs,
																				maxDepth: it.depth,
																				items: [it],
																			},
																			allGuideGroups: effectiveGuideGroups,
																			expertLevel: guideExpertLevel,
																			plannedByBuildingTicker:
																				sectorPlanned.byBuildingTicker,
																			plannedOutputTickers:
																				effectivePlannedOutputTickers,
																			buyCxTickers: guideBuyCxTickers,
																		});
																	}}
																	sx={{
																		py: 0.1,
																		px: 0.65,
																		fontSize: "0.68rem",
																		fontWeight: 700,
																		textTransform: "none",
																		flexShrink: 0,
																	}}
																>
																	Planets
																</Button>
															)}
														</Box>
													);
												})}
											</Box>
										</Paper>
									))}
								</Box>
							) : (
								<Box
									sx={{ display: "flex", flexDirection: "column", gap: 0.75 }}
								>
									{merged.groups.map((g) => {
										const have = builtCounts[g.building] || 0;
										const need = Math.max(1, Math.ceil(g.totalBldgs));
										const done = have >= need;
										const allRanked = !done
											? recommendPlanetsForGroup(
													planetsCatalog?.planets || [],
													g,
													occupiedSet,
													0,
												)
											: [];
										const isExt = isExtractionGroup(g);
										const hasTrueFinal =
											!isExt &&
											g.items.some(
												(it) =>
													it.isTarget ||
													(it.inputs?.length &&
														!consumedTickers.has(it.ticker.toUpperCase())),
											);
										const stageLabel = isExt
											? "EXTRACT"
											: hasTrueFinal
												? "FINAL"
												: (g.maxDepth || 0) > 0
													? `MID · D${g.maxDepth}`
													: "INTERMEDIATE";
										return (
											<Box
												key={g.building}
												sx={{
													p: 0.9,
													borderRadius: 1,
													bgcolor: "rgba(15,23,42,0.55)",
													border: "1px solid rgba(148,163,184,0.16)",
													borderLeft: `3px solid ${g.color}`,
												}}
											>
												<Box
													sx={{
														display: "flex",
														flexWrap: "wrap",
														alignItems: "center",
														justifyContent: "space-between",
														gap: 0.75,
														mb: 0.5,
													}}
												>
													<Box
														sx={{
															display: "flex",
															flexWrap: "wrap",
															alignItems: "center",
															gap: 0.65,
														}}
													>
														<Chip
															size="small"
															label={stageLabel}
															sx={{
																height: 17,
																fontSize: "0.68rem",
																fontWeight: 800,
																bgcolor: isExt
																	? "rgba(180,83,9,0.28)"
																	: "rgba(148,163,184,0.18)",
																color: isExt ? "#fdba74" : "#e2e8f0",
															}}
														/>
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
															{g.expertise} · {have}/{need} built (
															{permitHint(g.building, Math.max(0, need - have))}
															)
														</Typography>
														{done ? (
															<Chip
																size="small"
																color="success"
																label="DONE"
																sx={{
																	height: 17,
																	fontSize: "0.68rem",
																	fontWeight: 800,
																}}
															/>
														) : (
															<Chip
																size="small"
																color="error"
																variant="outlined"
																label={`${need - have} missing`}
																sx={{
																	height: 17,
																	fontSize: "0.68rem",
																	fontWeight: 800,
																}}
															/>
														)}
														{!done && g.totalBldgs <= 3 && (
															<Chip
																size="small"
																color="warning"
																variant="outlined"
																label="Mixable"
																sx={{
																	height: 17,
																	fontSize: "0.68rem",
																	fontWeight: 800,
																}}
															/>
														)}
													</Box>
													{canEditEmpireChainSettings && (
														<Box
															sx={{
																display: "flex",
																alignItems: "center",
																gap: 0.5,
															}}
														>
															{!done && (
																<Button
																	size="small"
																	variant="outlined"
																	color="success"
																	onClick={() => {
																		setRankedPlanetSearch("");
																		setRankedPlanetShowOccupied(false);
																		setRankedPlanetModal({
																			sectorId: guideSec.id,
																			group: g,
																			allGuideGroups: effectiveGuideGroups,
																			expertLevel: guideExpertLevel,
																			plannedByBuildingTicker:
																				sectorPlanned.byBuildingTicker,
																			plannedOutputTickers:
																				effectivePlannedOutputTickers,
																			buyCxTickers: guideBuyCxTickers,
																		});
																	}}
																	sx={{
																		py: 0.15,
																		px: 0.7,
																		fontSize: "0.75rem",
																		fontWeight: 700,
																		textTransform: "none",
																	}}
																>
																	Ranked Planets ({allRanked.length})
																</Button>
															)}
															<Button
																size="small"
																variant="outlined"
																startIcon={<AddIcon sx={{ fontSize: 13 }} />}
																onClick={() => {
																	setPendingPlanSectorId(guideSec.id);
																	setPendingPlanPreload({
																		group: g,
																		allGuideGroups: effectiveGuideGroups,
																		expertLevel: guideExpertLevel,
																		label: `${g.building} (${g.expertise})`,
																		plannedByBuildingTicker:
																			sectorPlanned.byBuildingTicker,
																		plannedOutputTickers:
																			effectivePlannedOutputTickers,
																		buyCxTickers: guideBuyCxTickers,
																	});
																	setPreselectedPlanet(null);
																	setSectorGuideId(null);
																	setCreatePlanOpen(true);
																}}
																sx={{
																	py: 0.15,
																	px: 0.7,
																	fontSize: "0.75rem",
																	fontWeight: 700,
																	textTransform: "none",
																}}
															>
																Add Plan
															</Button>
														</Box>
													)}
												</Box>
												<Box
													sx={{
														display: "flex",
														flexWrap: "wrap",
														gap: 0.5,
														width: "100%",
														minWidth: 0,
													}}
												>
													{g.items.map((it) => {
														const ih = Math.floor(
															sectorPlanned.byBuildingTicker[
																`${g.building.toUpperCase()}:${it.ticker.toUpperCase()}`
															] || 0,
														);
														const ineed = Math.max(1, Math.ceil(it.bldgs));
														const idone = ih >= ineed;
														return (
															<Chip
																key={it.ticker}
																size="small"
																color={idone ? "success" : "default"}
																variant="outlined"
																label={
																	ih > 0
																		? `${it.ticker} · ${ih}/${ineed}×`
																		: `${it.ticker} · ${it.bldgs.toFixed(1)}×`
																}
																sx={{
																	height: 22,
																	flexShrink: 0,
																	fontSize: "0.75rem",
																	fontWeight: 700,
																	"& .MuiChip-label": {
																		whiteSpace: "nowrap",
																	},
																}}
															/>
														);
													})}
												</Box>
											</Box>
										);
									})}
								</Box>
							)}

							{merged.buyList.length > 0 && !isMapFullscreen && (
								<Paper
									variant="outlined"
									sx={{
										p: 0.9,
										bgcolor: "rgba(15,23,42,0.45)",
										borderColor: "rgba(56,189,248,0.28)",
									}}
								>
									<Typography
										variant="caption"
										fontWeight={800}
										color="info.light"
										sx={{ display: "block", mb: 0.5 }}
									>
										Buy from CX ({merged.buyList.length} combined)
									</Typography>
									<Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.5 }}>
										{merged.buyList.map((b) => (
											<Chip
												key={b.ticker}
												size="small"
												color="info"
												variant="outlined"
												label={`${b.ticker} · ${Math.ceil(b.qtyPerDay)}/d`}
												sx={{
													height: 22,
													flexShrink: 0,
													fontSize: "0.75rem",
													fontWeight: 700,
												}}
											/>
										))}
									</Box>
								</Paper>
							)}
						</DialogContent>
						{!isMapFullscreen && (
							<DialogActions sx={{ px: 2, py: 1 }}>
								{canEditEmpireChainSettings && (
									<Button
										size="small"
										variant="contained"
										startIcon={<AddIcon fontSize="small" />}
										onClick={() => {
											setPendingPlanSectorId(guideSec.id);
											setPendingPlanPreload(null);
											setPreselectedPlanet(null);
											setSectorGuideId(null);
											setCreatePlanOpen(true);
										}}
									>
										+ Add Base Plan to "{guideSec.name}"
									</Button>
								)}
							</DialogActions>
						)}
					</Dialog>
				);
			})()}
		</>
	);
};

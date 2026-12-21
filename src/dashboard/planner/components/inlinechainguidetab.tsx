import React from "react";
import {
	Box,
	Button,
	Card,
	Chip,
	CircularProgress,
	Stack,
	Tooltip,
	Typography,
} from "@mui/material";
import { updateEmpireChainSettingsApi, respondSectorSlotApi } from "../api";
import {
	buildProductionChain,
	type CxLiquidityEntry,
} from "../productionChainBuilder";
import type { EmpireRecord, EmpireSector } from "../types";
import type { SectorBuildGuide } from "./chainbuilderdialog";
import {
	SectorGuideChainMap,
	type GuideMaterialSourcing,
} from "./sectorguidechainmap";

export interface InlineChainGuideTabProps {
	planTab: string;
	sharedSectorFocusKey: string | null;
	plannerBootstrap: any;
	sectorFocusId: string | null;
	sectors: EmpireSector[];
	setSectors: React.Dispatch<React.SetStateAction<EmpireSector[]>>;
	setPlanSectors: React.Dispatch<React.SetStateAction<Record<string, string>>>;
	selectedEmpire: EmpireRecord | null;
	getSectorRole: (
		sec: EmpireSector,
	) => "owner" | "admin" | "editor" | "viewer" | null;
	canEditEmpireChainSettings: boolean;
	currentUserId: string;
	userMetadata: any;
	sectorGuides: Record<string, SectorBuildGuide[]>;
	setSectorGuides: React.Dispatch<
		React.SetStateAction<Record<string, SectorBuildGuide[]>>
	>;
	setChainBuilderTargetSectorId: (v: string | null) => void;
	setChainBuilderOpen: (v: boolean) => void;
	sectorGuideId: string | null;
	setSectorGuideId: (v: string | null) => void;
	guideContext: any;
	planSectors: Record<string, string>;
	cxLiquidityByTicker: Record<string, CxLiquidityEntry>;
	sendSectorWs: (msg: any) => void;
	persistChainSettings: (patch: any) => Promise<void>;
	refreshPlannerBootstrap: () => Promise<any>;
	setToast: (
		v: {
			severity: "success" | "error" | "info" | "warning";
			message: string;
		} | null,
	) => void;
	setGuideSourcingBySector: React.Dispatch<
		React.SetStateAction<Record<string, Record<string, GuideMaterialSourcing>>>
	>;
	setGuideRecipeOverridesBySector: React.Dispatch<
		React.SetStateAction<Record<string, Record<string, string>>>
	>;
	activeBuildings: any[];
	activeRecipes: any[];
	empireGetPrice: (ticker: string) => number;
	setPendingPlanSectorId: (v: string | null) => void;
	setPendingPlanPreload: (v: any) => void;
	setCreatePlanOpen: (v: boolean) => void;
	navigate: (to: string) => void;
}

export const InlineChainGuideTab: React.FC<InlineChainGuideTabProps> = ({
	planTab,
	sharedSectorFocusKey,
	plannerBootstrap,
	sectorFocusId,
	sectors,
	setSectors,
	setPlanSectors,
	selectedEmpire,
	getSectorRole,
	canEditEmpireChainSettings,
	currentUserId,
	userMetadata,
	sectorGuides,
	setSectorGuides,
	setChainBuilderTargetSectorId,
	setChainBuilderOpen,
	sectorGuideId,
	setSectorGuideId,
	guideContext,
	planSectors,
	cxLiquidityByTicker,
	sendSectorWs,
	persistChainSettings,
	refreshPlannerBootstrap,
	setToast,
	setGuideSourcingBySector,
	setGuideRecipeOverridesBySector,
	activeBuildings,
	activeRecipes,
	empireGetPrice,
	setPendingPlanSectorId,
	setPendingPlanPreload,
	setCreatePlanOpen,
	navigate,
}) => {
	return (
		<>
			{planTab === "chainGuide" &&
				(() => {
					const sharedMatch = sharedSectorFocusKey
						? (plannerBootstrap?.shared_sectors || []).find(
								(ss) =>
									`${ss.empire_id}:${ss.sector.id}` === sharedSectorFocusKey,
							)
						: null;
					const inlineSec = sharedMatch
						? sharedMatch.sector
						: (sectorFocusId &&
							sectorFocusId !== "__live__" &&
							sectorFocusId !== "__unassigned__"
								? sectors.find((s) => s.id === sectorFocusId)
								: sectors.find(
										(s) =>
											(sectorGuides[s.id]?.length || 0) > 0 ||
											(s.guides?.length || 0) > 0,
									) || sectors[0]) || null;
					const inlineGuides = inlineSec
						? sectorGuides[inlineSec.id] ||
							(Array.isArray(inlineSec.guides) ? inlineSec.guides : [])
						: [];
					if (!inlineSec || inlineGuides.length === 0) {
						return (
							<Card
								variant="outlined"
								sx={{
									bgcolor: "rgba(14, 14, 30, 0.72)",
									p: 3,
									textAlign: "center",
								}}
							>
								<Typography
									variant="subtitle1"
									fontWeight={700}
									sx={{ mb: 0.75 }}
								>
									No Chain Guide attached
									{inlineSec ? ` to "${inlineSec.name}"` : ""}
								</Typography>
								<Typography
									variant="body2"
									color="text.secondary"
									sx={{ mb: 2 }}
								>
									Attach a production chain to see the interactive recipe DAG,
									sourcing switches, and plan coverage right inside this tab.
								</Typography>
								{!sharedMatch && (
									<Button
										variant="contained"
										size="small"
										onClick={() => {
											setChainBuilderTargetSectorId(inlineSec?.id || null);
											setChainBuilderOpen(true);
										}}
									>
										+ Add Production Chain
									</Button>
								)}
							</Card>
						);
					}
					const inlineActive = sectorGuideId === inlineSec.id && guideContext;
					return (
						<Box
							sx={{
								display: "flex",
								flexDirection: "column",
								height: "calc(100vh - 230px)",
								minHeight: 540,
								borderRadius: 1.5,
								overflow: "hidden",
								border: "1px solid rgba(123,104,238,0.22)",
								bgcolor: "#0b0e1a",
							}}
						>
							<Stack
								direction="row"
								sx={{
									px: 1.25,
									py: 0.6,
									alignItems: "center",
									justifyContent: "space-between",
									borderBottom: "1px solid rgba(148,163,184,0.16)",
									bgcolor: "rgba(16,16,32,0.85)",
								}}
							>
								<Stack
									direction="row"
									spacing={0.75}
									sx={{ alignItems: "center" }}
								>
									<Box
										sx={{
											width: 8,
											height: 8,
											borderRadius: "50%",
											bgcolor: inlineSec.color,
										}}
									/>
									<Typography
										variant="caption"
										fontWeight={800}
										sx={{ color: inlineSec.color, fontSize: "0.75rem" }}
									>
										{inlineSec.name} — Chain Guide
									</Typography>
									<Chip
										size="small"
										label={`${inlineGuides.length} chain${inlineGuides.length === 1 ? "" : "s"}`}
										sx={{
											height: 18,
											fontSize: "0.75rem",
											fontWeight: 700,
										}}
									/>
								</Stack>
								{inlineGuides.length > 0 &&
									(() => {
										const canScale = sharedMatch
											? sharedMatch.role === "owner" ||
												sharedMatch.role === "admin"
											: getSectorRole(inlineSec) === "owner" ||
												getSectorRole(inlineSec) === "admin" ||
												canEditEmpireChainSettings;
										const primaryGuide = inlineGuides[0];
										const effMultGuide = Math.max(
											0.1,
											(Number(primaryGuide.efficiencyPct) || 100) / 100,
										);
										const targetItems: Array<{
											ticker: string;
											qtyPerDay: number;
											building: string;
											bldgs: number;
											dailyPerBldg: number;
										}> = [];
										for (const grp of primaryGuide.groups || []) {
											for (const it of grp.items || []) {
												if (it.isTarget) {
													const tkr = it.ticker.toUpperCase();
													const recId =
														guideContext?.sectorRecipeOverrides?.[tkr] ||
														it.recipeId;
													const rec = recId
														? activeRecipes.find((r) => r.id === recId)
														: undefined;
													const outE = rec?.outputs?.find(
														(o) => String(o.ticker || "").toUpperCase() === tkr,
													);
													const dPerB = rec
														? (86400 /
																Math.max(
																	1,
																	Number((rec as any).duration) || 3600,
																)) *
															Math.max(0.0001, Number(outE?.amount) || 1) *
															effMultGuide
														: Math.max(
																0.01,
																(Number(it.qtyPerDay) || 1) /
																	Math.max(0.01, Number(it.bldgs) || 1),
															);
													const qty = Math.max(
														1,
														Math.round(Number(it.qtyPerDay) || 1),
													);
													const wholeBldgs = Math.max(
														1,
														Math.ceil(qty / Math.max(0.01, dPerB)),
													);
													targetItems.push({
														ticker: tkr,
														qtyPerDay: qty,
														building: String(
															grp.building || "BLDG",
														).toUpperCase(),
														bldgs: wholeBldgs,
														dailyPerBldg: dPerB,
													});
												}
											}
										}
										if (targetItems.length === 0) {
											targetItems.push({
												ticker:
													primaryGuide.chainLabel
														.split("+")[0]
														.trim()
														.toUpperCase() || "OUT",
												qtyPerDay: Math.max(
													1,
													Math.round(Number(primaryGuide.scaleQty) || 1),
												),
												building: "BLDG",
												bldgs: 1,
												dailyPerBldg: Math.max(
													1,
													Math.round(Number(primaryGuide.scaleQty) || 1),
												),
											});
										}
										const applyTargetQty = (
											targetTicker: string,
											nextQtyRaw: number,
										) => {
											const rawQty = Math.max(1, Math.round(nextQtyRaw) || 1);
											const cur = targetItems.find(
												(t) => t.ticker === targetTicker,
											);
											if (!cur) return;
											// Snap to whole-building exact output (e.g. 22,000 SF -> 21× REF = 22,470 SF/d) so output is never truncated!
											const wholeBldgs = Math.max(
												1,
												Math.ceil(rawQty / Math.max(0.01, cur.dailyPerBldg)),
											);
											const nextQty = Math.max(
												1,
												Math.round(wholeBldgs * cur.dailyPerBldg),
											);
											if (cur.qtyPerDay === nextQty) return;
											const nextTargets = targetItems.map((t) => ({
												ticker: t.ticker,
												qty: t.ticker === targetTicker ? nextQty : t.qtyPerDay,
											}));
											const savedRecs: Record<string, string> = {
												...(guideContext?.sectorRecipeOverrides || {}),
											};
											for (const grp of primaryGuide.groups || []) {
												for (const it of grp.items || []) {
													if (
														it.recipeId &&
														!savedRecs[it.ticker.toUpperCase()]
													) {
														savedRecs[it.ticker.toUpperCase()] = it.recipeId;
													}
												}
											}
											const rebuilt = buildProductionChain({
												label: primaryGuide.chainLabel,
												targets: nextTargets,
												scaleQty: 1,
												maxDepth: 12,
												thresholdPct: 0,
												recipes: activeRecipes,
												buildings: activeBuildings,
												getPrice: empireGetPrice,
												empireNetByTicker: {},
												buyCxSet: new Set(
													(primaryGuide.buyList || []).map((b) =>
														b.ticker.toUpperCase(),
													),
												),
												selectedRecipeByTicker: savedRecs,
												efficiencyMultiplier: Math.max(
													0.1,
													(Number(primaryGuide.efficiencyPct) || 100) / 100,
												),
											});
											const targetSet = new Set(
												nextTargets.map((t) => t.ticker.toUpperCase()),
											);
											const grpMap = new Map<
												string,
												(typeof primaryGuide.groups)[number]
											>();
											for (const n of rebuilt.nodes) {
												if (n.isBundleRoot || n.buyFromCx) continue;
												const bKey = n.buildingTicker || "EXTRACT";
												const g = grpMap.get(bKey) || {
													building: bKey,
													expertise: n.expertise,
													color: n.color,
													totalBldgs: 0,
													maxDepth: 0,
													items: [],
												};
												g.totalBldgs += n.estBuildings;
												g.maxDepth = Math.max(g.maxDepth || 0, n.depth || 0);
												g.items.push({
													ticker: n.ticker,
													qtyPerDay: n.totalQtyPerDay,
													bldgs: n.estBuildings,
													depth: n.depth,
													inputs: rebuilt.directInputsByTicker[n.ticker] || [],
													isTarget: targetSet.has(n.ticker.toUpperCase()),
													recipeId: n.recipeId || undefined,
												});
												grpMap.set(bKey, g);
											}
											const nextGuides = inlineGuides.map((g, gi) =>
												gi !== 0
													? g
													: {
															...g,
															scaleQty: nextTargets.reduce(
																(sum, t) => sum + t.qty,
																0,
															),
															groups: Array.from(grpMap.values()),
															buyList: rebuilt.nodes
																.filter((n) => !n.isBundleRoot && n.buyFromCx)
																.map((n) => ({
																	ticker: n.ticker,
																	qtyPerDay: n.totalQtyPerDay,
																	dailyCost: n.dailyValue,
																})),
														},
											);
											setSectorGuides((prev) => ({
												...prev,
												[inlineSec.id]: nextGuides,
											}));
											if (sharedMatch) {
												const managed = (plannerBootstrap?.shared_sectors || [])
													.filter(
														(x) =>
															x.empire_id === sharedMatch.empire_id &&
															(x.role === "owner" || x.role === "admin"),
													)
													.map((x) =>
														x.sector.id === inlineSec.id
															? { ...x.sector, guides: nextGuides }
															: x.sector,
													);
												void updateEmpireChainSettingsApi(
													sharedMatch.empire_id,
													{ sectors: managed },
												)
													.then(() => {
														sendSectorWs({
															action: "PLANNER_SECTOR_UPDATE",
															empireId: sharedMatch.empire_id,
															sectorId: inlineSec.id,
															patch: { refresh: true },
														});
														return refreshPlannerBootstrap();
													})
													.catch(() => {});
											} else {
												setSectors((secs) => {
													const nextSecs = secs.map((s) =>
														s.id === inlineSec.id
															? { ...s, guides: nextGuides }
															: s,
													);
													persistChainSettings({ sectors: nextSecs });
													if (selectedEmpire?.id) {
														sendSectorWs({
															action: "PLANNER_SECTOR_UPDATE",
															empireId: selectedEmpire.id,
															sectorId: inlineSec.id,
															patch: { refresh: true },
														});
													}
													return nextSecs;
												});
											}
										};
										return (
											<Stack
												direction="row"
												spacing={0.75}
												sx={{ alignItems: "center", flexWrap: "wrap" }}
											>
												{targetItems.map((ti) => (
													<Stack
														key={ti.ticker}
														direction="row"
														spacing={0.35}
														sx={{ alignItems: "center" }}
													>
														<Typography
															variant="caption"
															sx={{
																fontSize: "0.75rem",
																fontWeight: 800,
																color: "#7dd3fc",
															}}
														>
															{ti.ticker}:
														</Typography>
														<input
															key={`${inlineSec.id}-${ti.ticker}-${ti.qtyPerDay}`}
															type="number"
															min={1}
															step={100}
															defaultValue={ti.qtyPerDay}
															disabled={!canScale}
															onBlur={(e) =>
																applyTargetQty(
																	ti.ticker,
																	Number(e.target.value),
																)
															}
															onKeyDown={(e) => {
																if (e.key === "Enter") {
																	applyTargetQty(
																		ti.ticker,
																		Number(
																			(e.target as HTMLInputElement).value,
																		),
																	);
																	(e.target as HTMLInputElement).blur();
																}
															}}
															style={{
																width: 68,
																background: "rgba(15,23,42,0.8)",
																color: "#f8fafc",
																border: "1px solid rgba(56,189,248,0.35)",
																borderRadius: 4,
																fontSize: "0.75rem",
																fontWeight: 800,
																padding: "2px 5px",
																textAlign: "right",
															}}
														/>
														<Typography
															variant="caption"
															color="text.secondary"
															sx={{ fontSize: "0.68rem" }}
														>
															/d
														</Typography>
														<Tooltip
															title={`Whole-building output from ${ti.bldgs}× ${ti.building} (${Math.round(ti.dailyPerBldg).toLocaleString()}/d ea at ${Math.round(effMultGuide * 100)}%)`}
														>
															<Chip
																size="small"
																color="success"
																variant="outlined"
																label={`${ti.bldgs}× ${ti.building}`}
																sx={{
																	height: 21,
																	fontSize: "0.62rem",
																	fontWeight: 800,
																	"& .MuiChip-label": { px: 0.65 },
																}}
															/>
														</Tooltip>
													</Stack>
												))}
											</Stack>
										);
									})()}
							</Stack>
							<Box sx={{ flex: 1, minHeight: 0, overflow: "hidden" }}>
								{guideContext ? (
									(() => {
										const canEditGuideSec = sharedMatch
											? sharedMatch.role === "owner" ||
												sharedMatch.role === "admin"
											: getSectorRole(inlineSec) === "owner" ||
												getSectorRole(inlineSec) === "admin" ||
												canEditEmpireChainSettings;
										return (
											<SectorGuideChainMap
												layers={guideContext.layers}
												plannedByBuildingTicker={
													guideContext.sectorPlanned.byBuildingTicker
												}
												actualDailyByTicker={guideContext.actualDailyByTicker}
												maxLiveDailyByTicker={guideContext.maxLiveDailyByTicker}
												buyCxTickers={guideContext.guideBuyCxTickers}
												sourcingByTicker={guideContext.sectorSourcing}
												onSetSourcing={
													canEditGuideSec
														? (ticker, next) => {
																const tkr = ticker.toUpperCase();
																setGuideSourcingBySector((prev) => {
																	const curSec = {
																		...(prev[inlineSec.id] || {}),
																	};
																	const hasShortfall =
																		next.shortfallMode === "cx" ||
																		next.shortfallMode === "contract";
																	if (
																		next.mode === "produce" &&
																		!hasShortfall
																	) {
																		delete curSec[tkr];
																	} else {
																		curSec[tkr] = {
																			mode: next.mode,
																			partners: next.partners,
																			...(hasShortfall
																				? {
																						shortfallMode: next.shortfallMode,
																						shortfallPartner:
																							next.shortfallPartner || "",
																					}
																				: {}),
																		};
																	}
																	const updated = {
																		...prev,
																		[inlineSec.id]: curSec,
																	};
																	try {
																		localStorage.setItem(
																			"punoted_guide_sourcing_v1",
																			JSON.stringify(updated),
																		);
																	} catch {}
																	if (sharedMatch) {
																		const managed = (
																			plannerBootstrap?.shared_sectors || []
																		)
																			.filter(
																				(x) =>
																					x.empire_id ===
																						sharedMatch.empire_id &&
																					(x.role === "owner" ||
																						x.role === "admin"),
																			)
																			.map((x) =>
																				x.sector.id === inlineSec.id
																					? {
																							...x.sector,
																							sourcing: curSec,
																						}
																					: x.sector,
																			);
																		updateEmpireChainSettingsApi(
																			sharedMatch.empire_id,
																			{ sectors: managed },
																		)
																			.then(() => refreshPlannerBootstrap())
																			.catch(() => {});
																	} else {
																		setSectors((secs) => {
																			const nextSecs = secs.map((s) =>
																				s.id === inlineSec.id
																					? { ...s, sourcing: curSec }
																					: s,
																			);
																			persistChainSettings({
																				sectors: nextSecs,
																			});
																			return nextSecs;
																		});
																	}
																	return updated;
																});
															}
														: undefined
												}
												recipes={activeRecipes}
												selectedRecipeByTicker={
													guideContext.sectorRecipeOverrides
												}
												onSetRecipe={
													canEditGuideSec
														? (ticker, recipeId) => {
																const tkr = ticker.toUpperCase();
																setGuideRecipeOverridesBySector((prev) => {
																	const cur = {
																		...(prev[inlineSec.id] || {}),
																	};
																	if (!recipeId) delete cur[tkr];
																	else cur[tkr] = recipeId;
																	const updated = {
																		...prev,
																		[inlineSec.id]: cur,
																	};
																	try {
																		localStorage.setItem(
																			"punoted_guide_recipe_overrides_v1",
																			JSON.stringify(updated),
																		);
																	} catch {}
																	// Rebuild the primary guide from its current final-output targets using the newly chosen recipe
																	let nextGuidesForSec = inlineGuides;
																	if (inlineGuides.length > 0) {
																		const pg = inlineGuides[0];
																		const tItems: Array<{
																			ticker: string;
																			qty: number;
																		}> = [];
																		for (const grp of pg.groups || []) {
																			for (const it of grp.items || []) {
																				if (it.isTarget) {
																					tItems.push({
																						ticker: it.ticker.toUpperCase(),
																						qty: Math.max(
																							1,
																							Math.round(
																								Number(it.qtyPerDay) || 1,
																							),
																						),
																					});
																				}
																			}
																		}
																		if (tItems.length > 0) {
																			const mergedRecs: Record<string, string> =
																				{};
																			for (const grp of pg.groups || []) {
																				for (const it of grp.items || []) {
																					if (it.recipeId)
																						mergedRecs[
																							it.ticker.toUpperCase()
																						] = it.recipeId;
																				}
																			}
																			Object.assign(mergedRecs, cur);
																			if (!recipeId) delete mergedRecs[tkr];
																			const rebuilt = buildProductionChain({
																				label: pg.chainLabel,
																				targets: tItems,
																				scaleQty: 1,
																				maxDepth: 12,
																				thresholdPct: 0,
																				recipes: activeRecipes,
																				buildings: activeBuildings,
																				getPrice: empireGetPrice,
																				empireNetByTicker: {},
																				buyCxSet: new Set(
																					(pg.buyList || []).map((b) =>
																						b.ticker.toUpperCase(),
																					),
																				),
																				selectedRecipeByTicker: mergedRecs,
																				efficiencyMultiplier: Math.max(
																					0.1,
																					(Number(pg.efficiencyPct) || 100) /
																						100,
																				),
																			});
																			const targetSet = new Set(
																				tItems.map((t) => t.ticker),
																			);
																			const grpMap = new Map<
																				string,
																				(typeof pg.groups)[number]
																			>();
																			for (const n of rebuilt.nodes) {
																				if (n.isBundleRoot || n.buyFromCx)
																					continue;
																				const bKey =
																					n.buildingTicker || "EXTRACT";
																				const g = grpMap.get(bKey) || {
																					building: bKey,
																					expertise: n.expertise,
																					color: n.color,
																					totalBldgs: 0,
																					maxDepth: 0,
																					items: [],
																				};
																				g.totalBldgs += n.estBuildings;
																				g.maxDepth = Math.max(
																					g.maxDepth || 0,
																					n.depth || 0,
																				);
																				g.items.push({
																					ticker: n.ticker,
																					qtyPerDay: n.totalQtyPerDay,
																					bldgs: n.estBuildings,
																					depth: n.depth,
																					inputs:
																						rebuilt.directInputsByTicker[
																							n.ticker
																						] || [],
																					isTarget: targetSet.has(
																						n.ticker.toUpperCase(),
																					),
																					recipeId: n.recipeId || undefined,
																				});
																				grpMap.set(bKey, g);
																			}
																			nextGuidesForSec = inlineGuides.map(
																				(g, gi) =>
																					gi !== 0
																						? g
																						: {
																								...g,
																								groups: Array.from(
																									grpMap.values(),
																								),
																								buyList: rebuilt.nodes
																									.filter(
																										(n) =>
																											!n.isBundleRoot &&
																											n.buyFromCx,
																									)
																									.map((n) => ({
																										ticker: n.ticker,
																										qtyPerDay: n.totalQtyPerDay,
																										dailyCost: n.dailyValue,
																									})),
																							},
																			);
																			setSectorGuides((gp) => ({
																				...gp,
																				[inlineSec.id]: nextGuidesForSec,
																			}));
																		}
																	}
																	if (sharedMatch) {
																		const managed = (
																			plannerBootstrap?.shared_sectors || []
																		)
																			.filter(
																				(x) =>
																					x.empire_id ===
																						sharedMatch.empire_id &&
																					(x.role === "owner" ||
																						x.role === "admin"),
																			)
																			.map((x) =>
																				x.sector.id === inlineSec.id
																					? {
																							...x.sector,
																							recipeOverrides: cur,
																							guides: nextGuidesForSec,
																						}
																					: x.sector,
																			);
																		updateEmpireChainSettingsApi(
																			sharedMatch.empire_id,
																			{ sectors: managed },
																		)
																			.then(() => refreshPlannerBootstrap())
																			.catch(() => {});
																	} else {
																		setSectors((secs) => {
																			const nextSecs = secs.map((s) =>
																				s.id === inlineSec.id
																					? {
																							...s,
																							recipeOverrides: cur,
																							guides: nextGuidesForSec,
																						}
																					: s,
																			);
																			persistChainSettings({
																				sectors: nextSecs,
																			});
																			return nextSecs;
																		});
																	}
																	return updated;
																});
															}
														: undefined
												}
												extAssumedInfoByTicker={
													guideContext.extAssumedInfoByTicker
												}
												cxLiquidityByTicker={cxLiquidityByTicker}
												availableLivePlans={guideContext.availableLivePlans}
												sectorPlanFitSummary={guideContext.sectorPlanFitSummary}
												plansByTicker={guideContext.plansByTicker}
												bldgAreaMap={guideContext.bldgAreaMap}
												canEdit={canEditGuideSec}
												fullHeight
												findFitPlans={(item, neededArea) =>
													guideContext
														.findFitPlans(item.deeperInputs, neededArea)
														.map((fp) => ({
															planId: fp.plan.id,
															planName: fp.plan.name,
															permitsNeeded: fp.permitsNeeded,
															freeInTier: fp.freeInTier,
															relation: `Already produces input (${item.deeperInputs.slice(0, 3).join(", ")})`,
														}))
												}
												onCreatePlan={
													canEditGuideSec
														? (item) => {
																setPendingPlanSectorId(inlineSec.id);
																setPendingPlanPreload({
																	group: {
																		building: item.building,
																		expertise: item.expertise,
																		color: item.color,
																		totalBldgs: item.bldgs,
																		maxDepth: item.depth,
																		items: [item],
																	},
																	allGuideGroups:
																		guideContext.effectiveGuideGroups,
																	expertLevel: guideContext.guideExpertLevel,
																	plannedByBuildingTicker:
																		guideContext.sectorPlanned.byBuildingTicker,
																	plannedOutputTickers:
																		guideContext.effectivePlannedOutputTickers,
																	buyCxTickers: guideContext.guideBuyCxTickers,
																});
																setCreatePlanOpen(true);
															}
														: undefined
												}
												coopAssignments={
													((inlineSec as any).coopAssignments || []) as any
												}
												currentUserId={currentUserId || undefined}
												currentUserName={
													userMetadata?.displayname ||
													userMetadata?.username ||
													""
												}
												sectorMembers={(inlineSec.members || []) as any}
												onRespondSlot={(
													slotId,
													action,
													planId,
													planName,
													amount,
												) => {
													const targetEid = sharedMatch
														? sharedMatch.empire_id
														: selectedEmpire?.id;
													if (!targetEid) return;
													void respondSectorSlotApi(
														targetEid,
														inlineSec.id,
														slotId,
														action,
														planId,
														planName,
														amount,
													)
														.then(() => refreshPlannerBootstrap())
														.catch((err) => {
															setToast({
																severity: "error",
																message:
																	err?.message ||
																	"Failed to respond to slot invite",
															});
														});
												}}
												onAddCoopAssignment={
													canEditGuideSec
														? (a: any) => {
																const prev = ((inlineSec as any)
																	.coopAssignments || []) as any[];
																const entry = {
																	...a,
																	id:
																		a.id ||
																		`coop-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
																};
																const nextList = [...prev, entry];
																// Auto-invite user to sector as viewer (pending) if assigning a slot to someone not yet in the sector
																const withAutoInvite = (secObj: any) => {
																	const curMembers = Array.isArray(
																		secObj.members,
																	)
																		? [...secObj.members]
																		: [];
																	if (
																		a.mode === "slot" &&
																		a.targetAccountId &&
																		!curMembers.some(
																			(m: any) =>
																				m.accountid === a.targetAccountId,
																		)
																	) {
																		curMembers.push({
																			accountid: a.targetAccountId,
																			role: "viewer",
																			status: "pending",
																			displayname: a.playerName,
																			companycode: a.playerCode,
																		});
																	}
																	return {
																		...secObj,
																		coopAssignments: nextList,
																		members: curMembers,
																	};
																};
																if (sharedMatch) {
																	const managed = (
																		plannerBootstrap?.shared_sectors || []
																	)
																		.filter(
																			(x) =>
																				x.empire_id === sharedMatch.empire_id &&
																				(x.role === "owner" ||
																					x.role === "admin"),
																		)
																		.map((x) =>
																			x.sector.id === inlineSec.id
																				? withAutoInvite(x.sector)
																				: x.sector,
																		);
																	void updateEmpireChainSettingsApi(
																		sharedMatch.empire_id,
																		{ sectors: managed },
																	)
																		.then(() => refreshPlannerBootstrap())
																		.catch(() => {});
																} else {
																	setSectors((all) => {
																		const updated = all.map((s) =>
																			s.id === inlineSec.id
																				? withAutoInvite(s)
																				: s,
																		);
																		if (selectedEmpire?.id) {
																			void updateEmpireChainSettingsApi(
																				selectedEmpire.id,
																				{ sectors: updated },
																			).catch(() => {});
																		}
																		return updated;
																	});
																}
															}
														: undefined
												}
												onDeleteCoopAssignment={
													canEditGuideSec
														? (id: string) => {
																const prev = ((inlineSec as any)
																	.coopAssignments || []) as any[];
																const removed = prev.find((x) => x.id === id);
																const nextList = prev.filter(
																	(x) => x.id !== id,
																);
																const removedPlanId = removed?.planId
																	? String(removed.planId)
																	: "";
																const stillReferenced =
																	Boolean(removedPlanId) &&
																	nextList.some(
																		(x) =>
																			String(x?.planId || "") === removedPlanId,
																	);
																const nextPlanSectors = {
																	...planSectors,
																};
																let planSectorsChanged = false;
																if (
																	removedPlanId &&
																	!stillReferenced &&
																	nextPlanSectors[removedPlanId] ===
																		inlineSec.id
																) {
																	delete nextPlanSectors[removedPlanId];
																	planSectorsChanged = true;
																}
																if (sharedMatch) {
																	const managed = (
																		plannerBootstrap?.shared_sectors || []
																	)
																		.filter(
																			(x) =>
																				x.empire_id === sharedMatch.empire_id &&
																				(x.role === "owner" ||
																					x.role === "admin"),
																		)
																		.map((x) =>
																			x.sector.id === inlineSec.id
																				? {
																						...x.sector,
																						coopAssignments: nextList,
																					}
																				: x.sector,
																		);
																	void updateEmpireChainSettingsApi(
																		sharedMatch.empire_id,
																		{ sectors: managed },
																	)
																		.then(() => refreshPlannerBootstrap())
																		.catch(() => {});
																} else {
																	if (planSectorsChanged) {
																		setPlanSectors(nextPlanSectors);
																	}
																	setSectors((all) => {
																		const updated = all.map((s) =>
																			s.id === inlineSec.id
																				? ({
																						...s,
																						coopAssignments: nextList,
																					} as any)
																				: s,
																		);
																		if (selectedEmpire?.id) {
																			const patch: Record<string, any> = {
																				sectors: updated,
																			};
																			if (planSectorsChanged) {
																				patch.planSectors = nextPlanSectors;
																			}
																			void updateEmpireChainSettingsApi(
																				selectedEmpire.id,
																				patch,
																			).catch(() => {});
																		}
																		return updated;
																	});
																}
															}
														: undefined
												}
												onOpenPlan={(pid) => {
													setSectorGuideId(null);
													navigate(
														`/dashboard/base-planner/${pid}?share=false`,
													);
												}}
											/>
										);
									})()
								) : (
									<Box sx={{ p: 3, textAlign: "center" }}>
										<CircularProgress size={22} />
									</Box>
								)}
							</Box>
						</Box>
					);
				})()}
		</>
	);
};

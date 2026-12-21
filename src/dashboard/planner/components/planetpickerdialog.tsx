import React from "react";
import {
	Box,
	Button,
	Chip,
	Dialog,
	DialogContent,
	DialogTitle,
	Divider,
	FormControlLabel,
	Switch,
	Table,
	TableBody,
	TableCell,
	TableContainer,
	TableHead,
	TableRow,
	TextField,
	Typography,
} from "@mui/material";
import type { RankedPlanetModalState } from "../planHelpers";
import {
	buildPreloadedPlanPayload,
	isExtractionGroup,
	recommendPlanetsForGroup,
	type PreloadedPlanPayload,
} from "../productionChainBuilder";
import type { BasePlanRecord, PlannerPlanet } from "../types";

export interface RankedPlanetPickerDialogProps {
	modal: RankedPlanetModalState | null;
	userSites: any[] | null | undefined;
	myPlans: BasePlanRecord[];
	planets: PlannerPlanet[];
	distancesBySystem: Map<string, { jumps: number; distance?: number }>;
	activeBuildings: any[];
	activeRecipes: any[];
	search: string;
	onSearchChange: (value: string) => void;
	showOccupied: boolean;
	onShowOccupiedChange: (value: boolean) => void;
	maxJumps: number;
	onMaxJumpsChange: (value: number) => void;
	onClose: () => void;
	onSelectPlanet: (
		planet: PlannerPlanet,
		adaptedPayload: PreloadedPlanPayload,
	) => void;
}

export const RankedPlanetPickerDialog: React.FC<
	RankedPlanetPickerDialogProps
> = ({
	modal,
	userSites,
	myPlans,
	planets,
	distancesBySystem,
	activeBuildings,
	activeRecipes,
	search,
	onSearchChange,
	showOccupied,
	onShowOccupiedChange,
	maxJumps,
	onMaxJumpsChange,
	onClose,
	onSelectPlanet,
}) => {
	if (!modal) return null;

	const {
		group,
		allGuideGroups,
		expertLevel,
		plannedByBuildingTicker,
		plannedOutputTickers,
		buyCxTickers,
		fixedPayload,
	} = modal;

	const occupiedSet = new Set<string>();
	for (const s of userSites || []) {
		const nat = String(
			(s as any)?.planet_natural_id || (s as any)?.PlanetIdentifier || "",
		).toUpperCase();
		if (nat) occupiedSet.add(nat);
	}
	for (const p of myPlans) {
		const nat = String(p.planet_natural_id || "").toUpperCase();
		if (nat) occupiedSet.add(nat);
	}

	const q = search.trim().toUpperCase();
	const candidateMixGroups = allGuideGroups;
	const rawRanked = recommendPlanetsForGroup(planets, group, occupiedSet, 0, {
		includeOccupied: showOccupied,
		distancesBySystem,
		maxJumps,
		allowNoCogcFallback: group.items.length > 1 || isExtractionGroup(group),
	}).filter((r) => {
		if (!q) return true;
		return (
			r.planet.naturalid.toUpperCase().includes(q) ||
			String(r.planet.name || "")
				.toUpperCase()
				.includes(q) ||
			r.reason.toUpperCase().includes(q)
		);
	});

	const ranked = rawRanked
		.slice(0, 40)
		.map((r) => {
			const adaptedPayload =
				fixedPayload ||
				buildPreloadedPlanPayload({
					primaryGroup: group,
					candidateMixGroups,
					selectedPlanet: r.planet,
					buildings: activeBuildings,
					recipes: activeRecipes,
					expertLevel,
					includeMixSuggestions: true,
					requireReadyMixInputs: true,
					planetAwareMix: true,
					plannedByBuildingTicker,
					subtractPlanned: true,
					plannedOutputTickers,
					buyCxTickers,
				});
			const tierCap =
				adaptedPayload.permitLevel === 1
					? 500
					: adaptedPayload.permitLevel === 2
						? 750
						: 1000;
			const utilPct = Math.min(
				100,
				Math.round((adaptedPayload.totalArea / tierCap) * 100),
			);
			const mixBonus = fixedPayload
				? 0
				: Math.round(utilPct * 0.25) +
					adaptedPayload.mixedSuggestions.length * 8;
			return {
				...r,
				adaptedPayload,
				tierCap,
				utilPct,
				score: r.score + mixBonus,
			};
		})
		.sort((a, b) => b.score - a.score || (a.jumps ?? 999) - (b.jumps ?? 999));

	return (
		<Dialog
			open
			onClose={onClose}
			maxWidth="md"
			fullWidth
			PaperProps={{
				sx: {
					bgcolor: "#0d1020",
					backgroundImage: "none",
					maxHeight: "86vh",
				},
			}}
		>
			<DialogTitle
				sx={{
					py: 1.1,
					px: 2,
					display: "flex",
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
						gap: 0.75,
					}}
				>
					<Typography variant="subtitle1" fontWeight={800}>
						Ranked Planets — {group.building} ({group.expertise})
					</Typography>
					<Chip
						size="small"
						label={
							rawRanked.length > ranked.length
								? `top ${ranked.length} of ${rawRanked.length}`
								: `${ranked.length} matching`
						}
						sx={{ height: 20, fontSize: "0.75rem", fontWeight: 700 }}
					/>
				</Box>
				<Button size="small" onClick={onClose}>
					Close
				</Button>
			</DialogTitle>
			<Divider />
			<DialogContent
				sx={{
					p: 1.5,
					display: "flex",
					flexDirection: "column",
					gap: 1,
					overflowX: "hidden",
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
					<TextField
						size="small"
						placeholder="Search planet ID, name, or resource…"
						value={search}
						onChange={(e) => onSearchChange(e.target.value)}
						sx={{ width: { xs: "100%", sm: 240 } }}
					/>
					<TextField
						size="small"
						type="number"
						label="Max Jumps"
						value={maxJumps}
						onChange={(e) => {
							const v = Math.max(
								0,
								Math.min(50, Math.round(Number(e.target.value) || 0)),
							);
							onMaxJumpsChange(v);
						}}
						inputProps={{ min: 0, max: 50 }}
						sx={{ width: 92 }}
					/>
					<FormControlLabel
						control={
							<Switch
								size="small"
								checked={showOccupied}
								onChange={(e) => onShowOccupiedChange(e.target.checked)}
							/>
						}
						label={
							<Typography variant="caption" fontWeight={600}>
								Include occupied (stack group copies)
							</Typography>
						}
						sx={{ m: 0 }}
					/>
				</Box>
				<TableContainer
					sx={{
						maxHeight: 420,
						border: "1px solid rgba(255,255,255,0.08)",
						borderRadius: 1,
					}}
				>
					<Table
						size="small"
						stickyHeader
						sx={{ width: "100%", tableLayout: "fixed" }}
					>
						<TableHead>
							<TableRow>
								<TableCell sx={{ width: 48, fontWeight: 800, px: 0.75 }}>
									#
								</TableCell>
								<TableCell sx={{ fontWeight: 800, px: 0.75 }}>Planet</TableCell>
								<TableCell sx={{ width: 145, fontWeight: 800, px: 0.75 }}>
									Match
								</TableCell>
								<TableCell sx={{ width: 220, fontWeight: 800, px: 0.75 }}>
									Adapted Mix
								</TableCell>
								<TableCell
									align="right"
									sx={{ width: 62, fontWeight: 800, px: 0.75 }}
								>
									Score
								</TableCell>
								<TableCell
									align="center"
									sx={{ width: 84, fontWeight: 800, px: 0.5 }}
								>
									Action
								</TableCell>
							</TableRow>
						</TableHead>
						<TableBody>
							{ranked.slice(0, 150).map((r, idx) => (
								<TableRow key={r.planet.planetid} hover>
									<TableCell
										sx={{ fontSize: "0.80rem", fontWeight: 700, px: 0.75 }}
									>
										#{idx + 1}
									</TableCell>
									<TableCell sx={{ px: 0.75, overflowWrap: "anywhere" }}>
										<Typography variant="caption" fontWeight={800}>
											{r.planet.naturalid}
											{r.planet.name && r.planet.name !== r.planet.naturalid
												? ` (${r.planet.name})`
												: ""}
										</Typography>
										{r.isOccupied && (
											<Chip
												size="small"
												label="Occupied"
												color="warning"
												variant="outlined"
												sx={{
													height: 19,
													ml: 0.5,
													fontSize: "0.68rem",
													fontWeight: 700,
												}}
											/>
										)}
									</TableCell>
									<TableCell
										sx={{
											px: 0.75,
											fontSize: "0.80rem",
											color: "#86efac",
											fontWeight: 700,
											overflowWrap: "anywhere",
										}}
									>
										{r.reason}
									</TableCell>
									<TableCell sx={{ px: 0.75, overflowWrap: "anywhere" }}>
										{r.adaptedPayload.mixedSuggestions.length > 0 ? (
											<Box
												sx={{
													display: "flex",
													flexDirection: "column",
													gap: 0.2,
												}}
											>
												<Typography
													variant="caption"
													sx={{
														fontSize: "0.75rem",
														color: "#7dd3fc",
														fontWeight: 700,
														lineHeight: 1.25,
													}}
												>
													{r.adaptedPayload.mixedSuggestions
														.map(
															(m) =>
																`+${m.amount}× ${m.building} (${m.ticker})`,
														)
														.join(", ")}
												</Typography>
												<Typography
													variant="caption"
													color="text.secondary"
													sx={{ fontSize: "0.68rem" }}
												>
													{r.adaptedPayload.permitLevel}p ·{" "}
													{r.adaptedPayload.totalArea}/{r.tierCap} ({r.utilPct}
													%)
												</Typography>
											</Box>
										) : (
											<Typography
												variant="caption"
												color="text.secondary"
												sx={{ fontSize: "0.75rem" }}
											>
												Primary only · {r.adaptedPayload.permitLevel}p (
												{r.adaptedPayload.totalArea}/{r.tierCap} · {r.utilPct}%)
											</Typography>
										)}
									</TableCell>
									<TableCell
										align="right"
										sx={{
											px: 0.75,
											fontSize: "0.80rem",
											fontWeight: 700,
											fontVariantNumeric: "tabular-nums",
										}}
									>
										{Math.round(r.score)}
									</TableCell>
									<TableCell align="center" sx={{ px: 0.5 }}>
										<Button
											size="small"
											variant="outlined"
											onClick={() => onSelectPlanet(r.planet, r.adaptedPayload)}
											sx={{
												py: 0.15,
												px: 0.7,
												fontSize: "0.75rem",
												fontWeight: 700,
												textTransform: "none",
											}}
										>
											Select
										</Button>
									</TableCell>
								</TableRow>
							))}
						</TableBody>
					</Table>
				</TableContainer>
			</DialogContent>
		</Dialog>
	);
};

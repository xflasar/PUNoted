import React, { useMemo, useState } from "react";
import {
	Autocomplete,
	Box,
	Button,
	Card,
	Chip,
	FormControl,
	FormControlLabel,
	InputLabel,
	MenuItem,
	Select,
	Stack,
	Switch,
	Table,
	TableBody,
	TableCell,
	TableContainer,
	TableHead,
	TableRow,
	TextField,
	Tooltip,
	Typography,
} from "@mui/material";
import {
	Add as AddIcon,
	RocketLaunch as RocketLaunchIcon,
} from "@mui/icons-material";
import type { PlannerPlanet, PlannerPlanetsCatalog } from "../types";
import {
	buildPlanetExtractionRecipes,
	buildSystemGraph,
	computeDistancesFromOrigin,
	getPlanetEnvironmentTags,
	normalizeCogcProgram,
} from "../planetutils";
import { formatCurrency } from "../../../components/basemanager/helpers";
import { EXPERT_CATEGORIES } from "../../../components/basemanager/constants";

export interface PlanetExplorerProps {
	planetsCatalog: PlannerPlanetsCatalog | null;
	originSystemId: string | null;
	originLabel: string;
	prices: Record<string, { market: number; corp: number }>;
	defaultPricing: "market" | "corp";
	onCreatePlanOnPlanet: (planet: PlannerPlanet) => void;
}

export const PlanetExplorer: React.FC<PlanetExplorerProps> = ({
	planetsCatalog,
	originSystemId,
	originLabel,
	prices,
	defaultPricing,
	onCreatePlanOnPlanet,
}) => {
	const [searchText, setSearchText] = useState("");
	const [selectedTickers, setSelectedTickers] = useState<string[]>([]);
	const [fertileOnly, setFertileOnly] = useState(false);
	const [rockyOnly, setRockyOnly] = useState(false);
	const [noExtremeEnv, setNoExtremeEnv] = useState(false);
	const [cogcFilter, setCogcFilter] = useState("Any");
	const [maxJumps, setMaxJumps] = useState<string>("");
	const [sortBy, setSortBy] = useState<"roi" | "jumps" | "concentration">(
		"roi",
	);

	const systemGraph = useMemo(() => {
		if (!planetsCatalog) return null;
		return buildSystemGraph(planetsCatalog.systems, planetsCatalog.connections);
	}, [planetsCatalog]);

	const distancesBySystem = useMemo(() => {
		if (!systemGraph || !originSystemId) return new Map();
		return computeDistancesFromOrigin(systemGraph, originSystemId);
	}, [systemGraph, originSystemId]);

	const allResourceTickers = useMemo(() => {
		if (!planetsCatalog) return [];
		const set = new Set<string>();
		for (const p of planetsCatalog.planets) {
			for (const r of p.resources) set.add(r.ticker);
		}
		return Array.from(set).sort();
	}, [planetsCatalog]);

	const rows = useMemo(() => {
		if (!planetsCatalog) return [];
		const q = searchText.trim().toLowerCase();
		const maxJ = maxJumps.trim() !== "" ? Number(maxJumps) : null;

		const matches: Array<{
			planet: PlannerPlanet;
			dist: { jumps: number; parsecs: number } | null;
			estDailyExtractValue: number;
			maxConcentration: number;
		}> = [];

		for (const planet of planetsCatalog.planets) {
			if (
				q &&
				!planet.naturalid.toLowerCase().includes(q) &&
				!(planet.name && planet.name.toLowerCase().includes(q))
			) {
				continue;
			}
			if (
				selectedTickers.length > 0 &&
				!selectedTickers.every((t) =>
					planet.resources.some((r) => r.ticker === t),
				)
			) {
				continue;
			}
			if (
				fertileOnly &&
				(planet.fertility === null || planet.fertility <= -1)
			) {
				continue;
			}
			if (rockyOnly && planet.surface === false) {
				continue;
			}
			if (noExtremeEnv) {
				if (
					planet.temperature !== null &&
					(planet.temperature < -25 || planet.temperature > 75)
				)
					continue;
				if (
					planet.gravity !== null &&
					(planet.gravity < 0.25 || planet.gravity > 2.5)
				)
					continue;
				if (
					planet.pressure !== null &&
					(planet.pressure < 0.25 || planet.pressure > 2.0)
				)
					continue;
			}
			if (
				cogcFilter !== "Any" &&
				normalizeCogcProgram(planet.cogc) !== cogcFilter
			) {
				continue;
			}
			const dist = distancesBySystem.get(planet.systemid) || null;
			if (maxJ !== null && (!dist || dist.jumps > maxJ)) {
				continue;
			}

			const recipes = buildPlanetExtractionRecipes(planet.resources);
			let bestDaily = 0;
			for (const r of recipes) {
				const out = r.outputs?.[0];
				if (!out) continue;
				const unitPrice = prices[out.ticker]?.[defaultPricing] || 0;
				const val = (86400 / Math.max(1, r.duration)) * out.amount * unitPrice;
				if (val > bestDaily) bestDaily = val;
			}
			const maxConc = planet.resources.reduce(
				(mx, r) => Math.max(mx, r.factor ?? 0),
				0,
			);

			matches.push({
				planet,
				dist,
				estDailyExtractValue: bestDaily,
				maxConcentration: maxConc,
			});
		}

		matches.sort((a, b) => {
			if (sortBy === "jumps") {
				return (a.dist?.jumps ?? 9999) - (b.dist?.jumps ?? 9999);
			}
			if (sortBy === "concentration") {
				return b.maxConcentration - a.maxConcentration;
			}
			return b.estDailyExtractValue - a.estDailyExtractValue;
		});

		return matches.slice(0, 60);
	}, [
		planetsCatalog,
		searchText,
		selectedTickers,
		fertileOnly,
		rockyOnly,
		noExtremeEnv,
		cogcFilter,
		maxJumps,
		distancesBySystem,
		prices,
		defaultPricing,
		sortBy,
	]);

	return (
		<Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
			<Card sx={{ p: 2 }}>
				<Stack
					direction="row"
					justifyContent="space-between"
					alignItems="center"
					sx={{ mb: 1.5 }}
				>
					<Typography variant="subtitle1" fontWeight={700}>
						Planet Search & Extraction ROI Explorer
					</Typography>
					<Chip
						size="small"
						variant="outlined"
						icon={<RocketLaunchIcon sx={{ fontSize: 14 }} />}
						label={`Distances from: ${originLabel}`}
					/>
				</Stack>

				<Box
					sx={{
						display: "grid",
						gridTemplateColumns: {
							xs: "1fr",
							md: "1fr 1.6fr 1fr 0.7fr 0.9fr",
						},
						gap: 1.25,
						alignItems: "center",
					}}
				>
					<TextField
						size="small"
						label="Planet ID / Name"
						value={searchText}
						onChange={(e) => setSearchText(e.target.value)}
					/>
					<Autocomplete
						multiple
						size="small"
						limitTags={3}
						options={allResourceTickers}
						value={selectedTickers}
						onChange={(_, v) => setSelectedTickers(v)}
						renderInput={(params) => (
							<TextField
								{...params}
								label="Must Have Resources (e.g. FEO, H2O)"
							/>
						)}
					/>
					<FormControl size="small">
						<InputLabel>COGC Program</InputLabel>
						<Select
							label="COGC Program"
							value={cogcFilter}
							onChange={(e) => setCogcFilter(String(e.target.value))}
						>
							<MenuItem value="Any">Any COGC</MenuItem>
							{EXPERT_CATEGORIES.map((c) => (
								<MenuItem key={c} value={c}>
									{c}
								</MenuItem>
							))}
						</Select>
					</FormControl>
					<TextField
						size="small"
						type="number"
						label="Max Jumps"
						value={maxJumps}
						onChange={(e) => setMaxJumps(e.target.value)}
					/>
					<FormControl size="small">
						<InputLabel>Sort By</InputLabel>
						<Select
							label="Sort By"
							value={sortBy}
							onChange={(e) => setSortBy(e.target.value as any)}
						>
							<MenuItem value="roi">Best Extract ROI ($/d)</MenuItem>
							<MenuItem value="jumps">Closest Jumps</MenuItem>
							<MenuItem value="concentration">Max Resource %</MenuItem>
						</Select>
					</FormControl>
				</Box>

				<Stack
					direction="row"
					spacing={2}
					flexWrap="wrap"
					useFlexGap
					sx={{ mt: 1.25 }}
				>
					<FormControlLabel
						control={
							<Switch
								size="small"
								checked={fertileOnly}
								onChange={(e) => setFertileOnly(e.target.checked)}
							/>
						}
						label={<Typography variant="body2">Fertile Only</Typography>}
					/>
					<FormControlLabel
						control={
							<Switch
								size="small"
								checked={rockyOnly}
								onChange={(e) => setRockyOnly(e.target.checked)}
							/>
						}
						label={<Typography variant="body2">Rocky Only</Typography>}
					/>
					<FormControlLabel
						control={
							<Switch
								size="small"
								checked={noExtremeEnv}
								onChange={(e) => setNoExtremeEnv(e.target.checked)}
							/>
						}
						label={
							<Typography variant="body2">
								No Extreme Temp / Grav / Press
							</Typography>
						}
					/>
					<Typography
						variant="caption"
						color="text.secondary"
						sx={{ ml: "auto", alignSelf: "center" }}
					>
						Showing top {rows.length} matches
					</Typography>
				</Stack>
			</Card>

			<TableContainer component={Card}>
				<Table size="small">
					<TableHead>
						<TableRow>
							<TableCell>Planet</TableCell>
							<TableCell>Distance</TableCell>
							<TableCell>Resources</TableCell>
							<TableCell>Environment</TableCell>
							<TableCell>COGC</TableCell>
							<TableCell align="right">Best 1x Extractor / d</TableCell>
							<TableCell align="right">Action</TableCell>
						</TableRow>
					</TableHead>
					<TableBody>
						{rows.map(({ planet, dist, estDailyExtractValue }) => {
							const envTags = getPlanetEnvironmentTags(planet);
							const cogcLabel = normalizeCogcProgram(planet.cogc);
							return (
								<TableRow key={planet.planetid} hover>
									<TableCell>
										<Typography variant="body2" fontWeight={700}>
											{planet.naturalid}
										</Typography>
										{planet.name && planet.name !== planet.naturalid && (
											<Typography variant="caption" color="text.secondary">
												{planet.name}
											</Typography>
										)}
									</TableCell>
									<TableCell>
										{dist ? (
											<Chip
												size="small"
												variant="outlined"
												label={
													dist.jumps === 0
														? "0j (Origin)"
														: `${dist.jumps}j · ${dist.parsecs.toFixed(1)} pc`
												}
												sx={{ height: 20, fontSize: "0.7rem" }}
											/>
										) : (
											"—"
										)}
									</TableCell>
									<TableCell>
										<Stack
											direction="row"
											spacing={0.5}
											flexWrap="wrap"
											useFlexGap
										>
											{planet.resources.map((r) => (
												<Chip
													key={r.ticker}
													size="small"
													color="info"
													variant="outlined"
													label={`${r.ticker} ${((r.factor ?? 0) * 100).toFixed(0)}%`}
													sx={{ height: 20, fontSize: "0.68rem" }}
												/>
											))}
										</Stack>
									</TableCell>
									<TableCell>
										<Stack
											direction="row"
											spacing={0.4}
											flexWrap="wrap"
											useFlexGap
										>
											{envTags.map((t) => (
												<Tooltip key={t.key} title={t.detail}>
													<Chip
														size="small"
														color={t.severity}
														variant="outlined"
														label={t.label}
														sx={{ height: 20, fontSize: "0.66rem" }}
													/>
												</Tooltip>
											))}
										</Stack>
									</TableCell>
									<TableCell>
										{cogcLabel ? (
											<Chip
												size="small"
												label={cogcLabel}
												sx={{ height: 20, fontSize: "0.68rem" }}
											/>
										) : (
											<Typography variant="caption" color="text.secondary">
												—
											</Typography>
										)}
									</TableCell>
									<TableCell align="right">
										<Typography
											variant="body2"
											fontWeight={700}
											color="success.main"
										>
											${formatCurrency(estDailyExtractValue)}/d
										</Typography>
									</TableCell>
									<TableCell align="right">
										<Button
											size="small"
											variant="contained"
											startIcon={<AddIcon sx={{ fontSize: 15 }} />}
											onClick={() => onCreatePlanOnPlanet(planet)}
											sx={{ height: 26, fontSize: "0.72rem" }}
										>
											Plan Base
										</Button>
									</TableCell>
								</TableRow>
							);
						})}
					</TableBody>
				</Table>
			</TableContainer>
		</Box>
	);
};

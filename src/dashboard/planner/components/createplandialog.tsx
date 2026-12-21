import React, { useEffect, useMemo, useState } from "react";
import MaterialBadge from "../../../cosm/components/materialbadge";
import {
	Alert,
	Autocomplete,
	Box,
	Button,
	Checkbox,
	Chip,
	CircularProgress,
	Dialog,
	DialogActions,
	DialogContent,
	DialogTitle,
	FormControl,
	FormControlLabel,
	InputLabel,
	MenuItem,
	Select,
	Stack,
	TextField,
	ToggleButton,
	ToggleButtonGroup,
	Tooltip,
	Typography,
} from "@mui/material";
import {
	AcUnit,
	Cloud,
	Compress,
	FitnessCenter,
	Grass,
	Public,
	RocketLaunch,
	Search,
	Whatshot,
} from "@mui/icons-material";
import {
	createPlanApi,
	searchPlannerUsersApi,
	upsertEmpireMemberApi,
	upsertPlanMemberApi,
} from "../api";
import { FACTIONS } from "../../../components/basemanager/constants";
import {
	buildSystemGraph,
	computeDistancesFromOrigin,
	getPlanetEnvironmentTags,
	normalizeCogcProgram,
	type PlanetEnvIconKey,
} from "../planetutils";
import {
	buildPreloadedPlanPayload,
	isExtractionGroup,
	recommendPlanetsForGroup,
	type ChainBuildingDef,
	type ChainRecipeDef,
	type MergedGuideGroup,
	type PreloadedPlanPayload,
} from "../productionChainBuilder";
import type {
	BasePlanRecord,
	EmpireRecord,
	PlanDataPayload,
	PlannerHQ,
	PlannerPlanet,
	PlannerPlanetsCatalog,
	SectorMember,
	UserSearchResult,
} from "../types";

export interface PlanPreloadGuide {
	group: MergedGuideGroup;
	allGuideGroups: MergedGuideGroup[];
	expertLevel?: number;
	label?: string;
	plannedByBuildingTicker?: Record<string, number>;
	plannedOutputTickers?: string[];
	buyCxTickers?: string[];
	/** Precomputed exact layout from `planSectorBases` so dialog matches the guide 1:1. */
	fixedPayload?: PreloadedPlanPayload;
	permitUpgradeReason?: string;
	/** When true, shows a Manual Player Name/Code field and tags the saved plan as a manual co-op plan. */
	manualPlayerMode?: boolean;
}

export interface CreatePlanDialogProps {
	open: boolean;
	onClose: () => void;
	empire: EmpireRecord | null;
	hq: PlannerHQ | null;
	planetsCatalog: PlannerPlanetsCatalog | null;
	userSites?: any[];
	occupiedNaturalIds?: Set<string>;
	maxJumps?: number;
	initialPlanet?: PlannerPlanet | null;
	sectorName?: string | null;
	preloadGuide?: PlanPreloadGuide | null;
	buildings?: ChainBuildingDef[];
	recipes?: ChainRecipeDef[];
	getMatProps?: (ticker: string) => { weight: number; volume: number };
	storageLoopDays?: number;
	onCreated: (
		plan: BasePlanRecord,
		shareWarning?: string,
		linkedSectorMember?: SectorMember,
	) => void;
}

const ENV_ICON_MAP: Record<PlanetEnvIconKey, React.ReactElement> = {
	hot: <Whatshot sx={{ fontSize: 14 }} />,
	cold: <AcUnit sx={{ fontSize: 14 }} />,
	lowG: <FitnessCenter sx={{ fontSize: 14 }} />,
	highG: <FitnessCenter sx={{ fontSize: 14 }} />,
	lowP: <Compress sx={{ fontSize: 14 }} />,
	highP: <Compress sx={{ fontSize: 14 }} />,
	fertile: <Grass sx={{ fontSize: 14 }} />,
	gas: <Cloud sx={{ fontSize: 14 }} />,
	rocky: <Public sx={{ fontSize: 14 }} />,
};

export const CreatePlanDialog: React.FC<CreatePlanDialogProps> = ({
	open,
	onClose,
	empire,
	hq,
	planetsCatalog,
	userSites = [],
	occupiedNaturalIds,
	maxJumps = 0,
	initialPlanet = null,
	sectorName = null,
	preloadGuide = null,
	buildings = [],
	recipes = [],
	getMatProps,
	storageLoopDays = 5,
	onCreated,
}) => {
	const [selectedPlanet, setSelectedPlanet] = useState<PlannerPlanet | null>(
		null,
	);
	const [planName, setPlanName] = useState("");
	const [nameTouched, setNameTouched] = useState(false);
	const [description, setDescription] = useState("");
	const [importExisting, setImportExisting] = useState(false);
	const [enablePreload, setEnablePreload] = useState(true);
	const [enableMixSuggestions, setEnableMixSuggestions] = useState(true);
	const [assignMode, setAssignMode] = useState<"self" | "linked" | "manual">(
		"self",
	);
	const [manualPlayerName, setManualPlayerName] = useState("");
	const [userSearchQuery, setUserSearchQuery] = useState("");
	const [userSearchResults, setUserSearchResults] = useState<
		UserSearchResult[]
	>([]);
	const [userSearching, setUserSearching] = useState(false);
	const [selectedLinkedUser, setSelectedLinkedUser] =
		useState<UserSearchResult | null>(null);
	const [linkedRole, setLinkedRole] = useState<"editor" | "viewer">("editor");
	const [alsoInviteEmpire, setAlsoInviteEmpire] = useState(true);
	const [requireReadyMixInputs, setRequireReadyMixInputs] = useState(true);
	const [allowPermitUpgradeForMix, setAllowPermitUpgradeForMix] =
		useState(false);
	const [fillSurplusToPermit, setFillSurplusToPermit] = useState(true);
	const [subtractPlanned, setSubtractPlanned] = useState(true);
	const [useHqDefaults, setUseHqDefaults] = useState(true);
	const [faction, setFaction] = useState("No faction");
	const [usedPermitsInput, setUsedPermitsInput] = useState(1);
	const [totalPermitsInput, setTotalPermitsInput] = useState(1);
	const [creating, setCreating] = useState(false);
	const [error, setError] = useState<string | null>(null);

	const formatLinkedUserName = (u: UserSearchResult) =>
		u.displayname || u.username || u.companycode || "Player";

	const buildDefaultPlanName = (
		planet: PlannerPlanet | null,
		_mode: "self" | "linked" | "manual",
		_opName: string,
	) => {
		const planetLabel = planet
			? planet.name && planet.name !== planet.naturalid
				? `${planet.naturalid} (${planet.name})`
				: planet.naturalid
			: "";
		const suffix = preloadGuide
			? preloadGuide.group.items[0]?.ticker || preloadGuide.group.building
			: "Base";
		if (planetLabel) {
			return preloadGuide
				? `${planetLabel} — ${suffix}`
				: `${planetLabel} Base`;
		}
		return preloadGuide ? `${suffix} Base` : "";
	};

	useEffect(() => {
		if (!open) return;
		const initialMode = preloadGuide?.manualPlayerMode ? "manual" : "self";
		setAssignMode(initialMode);
		setManualPlayerName("");
		setSelectedLinkedUser(null);
		setUserSearchQuery("");
		setUserSearchResults([]);
		setLinkedRole("editor");
		setAlsoInviteEmpire(true);
		setSelectedPlanet(initialPlanet || null);
		setPlanName(buildDefaultPlanName(initialPlanet || null, initialMode, ""));
		setNameTouched(false);
		setDescription("");
		setImportExisting(false);
		setEnablePreload(Boolean(preloadGuide));
		setEnableMixSuggestions(true);
		setRequireReadyMixInputs(true);
		setAllowPermitUpgradeForMix(false);
		setFillSurplusToPermit(true);
		setSubtractPlanned(true);
		const hasHq = Boolean(hq);
		setUseHqDefaults(hasHq);
		setFaction(hq?.faction || "No faction");
		setUsedPermitsInput(Math.max(1, Number(hq?.used_permits) || 1));
		setTotalPermitsInput(Math.max(1, Number(hq?.total_permits) || 1));
		setError(null);
	}, [open, initialPlanet, hq, preloadGuide]);

	useEffect(() => {
		if (!open || assignMode !== "linked") return;
		const trimmed = userSearchQuery.trim();
		if (trimmed.length < 2) {
			setUserSearchResults([]);
			return;
		}
		let cancelled = false;
		const timer = setTimeout(async () => {
			setUserSearching(true);
			try {
				const users = await searchPlannerUsersApi(trimmed);
				if (!cancelled) setUserSearchResults(users);
			} catch {
				if (!cancelled) setUserSearchResults([]);
			} finally {
				if (!cancelled) setUserSearching(false);
			}
		}, 250);
		return () => {
			cancelled = true;
			clearTimeout(timer);
		};
	}, [open, assignMode, userSearchQuery]);

	const preloadPayload = useMemo(() => {
		if (!preloadGuide) return null;
		if (preloadGuide.fixedPayload) return preloadGuide.fixedPayload;
		if (buildings.length === 0) return null;
		const candidateMixGroups = preloadGuide.allGuideGroups.filter(
			(g) =>
				g.building.toUpperCase() !== preloadGuide.group.building.toUpperCase(),
		);
		return buildPreloadedPlanPayload({
			primaryGroup: preloadGuide.group,
			candidateMixGroups,
			selectedPlanet,
			buildings,
			recipes,
			expertLevel: preloadGuide.expertLevel ?? 5,
			includeMixSuggestions: enableMixSuggestions,
			requireReadyMixInputs,
			allowPermitUpgradeForMix,
			planetAwareMix: Boolean(selectedPlanet),
			plannedByBuildingTicker: preloadGuide.plannedByBuildingTicker,
			subtractPlanned,
			plannedOutputTickers: preloadGuide.plannedOutputTickers,
			buyCxTickers: preloadGuide.buyCxTickers,
			getMatProps,
			storageLoopDays,
			fillSurplusToPermit,
		});
	}, [
		preloadGuide,
		selectedPlanet,
		buildings,
		recipes,
		enableMixSuggestions,
		requireReadyMixInputs,
		allowPermitUpgradeForMix,
		fillSurplusToPermit,
		subtractPlanned,
		getMatProps,
		storageLoopDays,
	]);

	const originSystemId = empire?.home_system_id || hq?.system_id || null;
	const originLabel = empire?.home_planet_natural_id
		? `Empire Home (${empire.home_planet_natural_id})`
		: hq?.planet_natural_id
			? `Game HQ (${hq.planet_natural_id})`
			: "Not configured";

	const systemGraph = useMemo(() => {
		if (!planetsCatalog) return null;
		return buildSystemGraph(planetsCatalog.systems, planetsCatalog.connections);
	}, [planetsCatalog]);

	const distancesBySystem = useMemo(() => {
		if (!systemGraph || !originSystemId) return new Map();
		return computeDistancesFromOrigin(systemGraph, originSystemId);
	}, [systemGraph, originSystemId]);

	const effectiveOccupiedSet = useMemo(() => {
		const set = new Set<string>();
		if (occupiedNaturalIds) {
			occupiedNaturalIds.forEach((nat) => {
				if (nat) set.add(nat.toUpperCase());
			});
		}
		for (const s of userSites || []) {
			const nat = String(
				s?.PlanetIdentifier || s?.planet_natural_id || "",
			).toUpperCase();
			if (nat) set.add(nat);
		}
		return set;
	}, [occupiedNaturalIds, userSites]);

	const recommendedMeta = useMemo(() => {
		const planets = planetsCatalog?.planets;
		if (
			!open ||
			!preloadGuide ||
			!enablePreload ||
			importExisting ||
			!planets?.length
		) {
			return null;
		}
		const fixedExtTickers = preloadGuide.fixedPayload
			? Array.from(
					new Set(
						preloadGuide.fixedPayload.platforms
							.filter((pl) =>
								["EXT", "RIG", "COL"].includes(
									String(pl.buildingTicker || "").toUpperCase(),
								),
							)
							.flatMap((pl) =>
								(pl.activeRecipes || []).map((rid) =>
									rid.toLowerCase().startsWith("ext-")
										? rid.slice(4).toUpperCase()
										: rid.startsWith("PLANET-EXT-")
											? rid.split("-").slice(3).join("-").toUpperCase()
											: "",
								),
							)
							.filter(Boolean),
					),
				)
			: [];
		const targetGroup =
			fixedExtTickers.length > 0
				? { ...preloadGuide.group, requiredResources: fixedExtTickers }
				: preloadGuide.group;
		const effectiveMaxJumps = Number(maxJumps) > 0 ? Number(maxJumps) : 0;
		const runRank = (limitJumps: number) =>
			recommendPlanetsForGroup(planets, targetGroup, effectiveOccupiedSet, 0, {
				includeOccupied: true,
				distancesBySystem,
				maxJumps: limitJumps,
				allowNoCogcFallback: true,
			});
		let ranked = runRank(effectiveMaxJumps);
		let usedJumpFallback = false;
		if (effectiveMaxJumps > 0 && !ranked.some((r) => !r.isOccupied)) {
			const fallback = runRank(0);
			if (fallback.length > 0) {
				ranked = fallback;
				usedJumpFallback = true;
			}
		}
		// Keep open/unoccupied planets ranked first, then occupied ones
		const ordered = [
			...ranked.filter((r) => !r.isOccupied),
			...ranked.filter((r) => r.isOccupied),
		];
		const recByPlanetId = new Map<
			string,
			{
				rank: number;
				score: number;
				reason: string;
				isOccupied: boolean;
				jumps?: number;
			}
		>();
		const orderedIds = new Set<string>();
		ordered.forEach((r, idx) => {
			recByPlanetId.set(r.planet.planetid, {
				rank: idx + 1,
				score: r.score,
				reason: r.reason,
				isOccupied: r.isOccupied,
				jumps: r.jumps,
			});
			orderedIds.add(r.planet.planetid);
		});
		const orderedOptions = [
			...ordered.map((r) => r.planet),
			...planets.filter((p) => !orderedIds.has(p.planetid)),
		];
		const topPicks = ordered.filter((r) => !r.isOccupied).slice(0, 5);
		const requiredResources =
			fixedExtTickers.length > 0
				? fixedExtTickers
				: isExtractionGroup(preloadGuide.group)
					? preloadGuide.group.items.map((i) => i.ticker.toUpperCase())
					: [];
		return {
			recByPlanetId,
			orderedOptions,
			topPicks,
			openCount: ordered.filter((r) => !r.isOccupied).length,
			requiredResources,
			effectiveMaxJumps,
			usedJumpFallback,
		};
	}, [
		open,
		preloadGuide,
		enablePreload,
		importExisting,
		planetsCatalog,
		effectiveOccupiedSet,
		distancesBySystem,
		maxJumps,
	]);

	const matchingUserSite = useMemo(() => {
		if (!selectedPlanet || !Array.isArray(userSites)) return null;
		return (
			userSites.find(
				(s: any) =>
					s.PlanetId === selectedPlanet.planetid ||
					s.planetid === selectedPlanet.planetid ||
					s.PlanetIdentifier === selectedPlanet.naturalid ||
					s.planet_natural_id === selectedPlanet.naturalid,
			) || null
		);
	}, [selectedPlanet, userSites]);

	const handleSelectPlanet = (planet: PlannerPlanet | null) => {
		setSelectedPlanet(planet);
		setImportExisting(false);
		if (planet && !nameTouched) {
			const opName =
				assignMode === "manual"
					? manualPlayerName
					: assignMode === "linked" && selectedLinkedUser
						? formatLinkedUserName(selectedLinkedUser)
						: "";
			setPlanName(buildDefaultPlanName(planet, assignMode, opName));
		}
	};

	const renderDistanceChip = (systemId: string) => {
		if (!originSystemId) return null;
		const dist = distancesBySystem.get(systemId);
		if (!dist) {
			return (
				<Chip
					size="small"
					variant="outlined"
					label="No jump route"
					sx={{ height: 20, fontSize: "0.7rem", opacity: 0.7 }}
				/>
			);
		}
		if (dist.jumps === 0) {
			return (
				<Chip
					size="small"
					color="success"
					variant="outlined"
					icon={<RocketLaunch sx={{ fontSize: 13 }} />}
					label="0j (Origin)"
					sx={{ height: 20, fontSize: "0.7rem" }}
				/>
			);
		}
		return (
			<Chip
				size="small"
				color="primary"
				variant="outlined"
				icon={<RocketLaunch sx={{ fontSize: 13 }} />}
				label={`${dist.jumps}j · ${dist.parsecs.toFixed(1)} pc`}
				sx={{ height: 20, fontSize: "0.7rem" }}
			/>
		);
	};

	const handleCreate = async () => {
		if (!empire || !selectedPlanet || !planName.trim()) return;
		setCreating(true);
		setError(null);
		try {
			const rawBuildings: any[] =
				importExisting && matchingUserSite
					? matchingUserSite.Buildings || matchingUserSite.buildings || []
					: [];

			const platforms: any[] = [];
			const infrastructure: any[] = [];
			const infraTickers = new Set([
				"HB1",
				"HB2",
				"HB3",
				"HB4",
				"HB5",
				"HBB",
				"HBC",
				"HBM",
				"HBL",
				"STO",
			]);

			const counts = new Map<string, number>();
			for (const b of rawBuildings) {
				const ticker = String(
					b.BuildingTicker || b.buildingTicker || b.ticker || "",
				).toUpperCase();
				if (!ticker || ticker === "CM") continue;
				counts.set(ticker, (counts.get(ticker) || 0) + 1);
			}

			counts.forEach((amount, ticker) => {
				const entry = {
					id: `${ticker}-${Math.random().toString(36).slice(2, 8)}`,
					buildingTicker: ticker,
					amount,
					activeRecipes: [],
				};
				if (infraTickers.has(ticker)) {
					infrastructure.push(entry);
				} else {
					platforms.push(entry);
				}
			});

			const siteInvestedPermits =
				importExisting && matchingUserSite
					? Number(
							matchingUserSite.InvestedPermits ??
								matchingUserSite.invested_permits ??
								1,
						)
					: 1;
			const usedPermits = Math.max(1, Number(usedPermitsInput) || 1);
			const totalPermits = Math.max(
				usedPermits,
				Number(totalPermitsInput) || 1,
			);
			const shouldPreload = Boolean(
				enablePreload && preloadPayload && !importExisting,
			);

			// Remap synthetic "ext-TIO" IDs to planet-specific "PLANET-EXT-{EXT|RIG|COL}-TIO" and merge exact duplicates
			const normalizedPreloadPlatforms = shouldPreload
				? (() => {
						const planetResTickers = new Set(
							(selectedPlanet.resources || []).map((r) =>
								String(r.ticker || "").toUpperCase(),
							),
						);
						const mergedMap = new Map<
							string,
							{
								id: string;
								buildingTicker: string;
								amount: number;
								activeRecipes: string[];
							}
						>();
						for (const pl of preloadPayload!.platforms) {
							const bt = String(pl.buildingTicker || "").toUpperCase();
							const mappedRecipes = (pl.activeRecipes || []).map((rid) => {
								if (
									typeof rid === "string" &&
									rid.toLowerCase().startsWith("ext-")
								) {
									const tkr = rid.slice(4).trim().toUpperCase();
									if (planetResTickers.has(tkr)) {
										return `PLANET-EXT-${bt}-${tkr}`;
									}
								}
								return rid;
							});
							const key = `${bt}::${[...mappedRecipes].sort().join(",")}`;
							const prev = mergedMap.get(key);
							if (prev) prev.amount += Number(pl.amount) || 1;
							else
								mergedMap.set(key, {
									...pl,
									buildingTicker: bt,
									activeRecipes: mappedRecipes,
								});
						}
						return Array.from(mergedMap.values());
					})()
				: [];

			const initialData: Partial<PlanDataPayload> = {
				baseData: {
					permitLevel: shouldPreload
						? preloadPayload!.permitLevel
						: Math.min(3, Math.max(1, siteInvestedPermits)),
					platforms: shouldPreload ? normalizedPreloadPlatforms : platforms,
					infrastructure: shouldPreload
						? preloadPayload!.infrastructure
						: infrastructure,
				} as any,
				activeNeeds: shouldPreload ? preloadPayload!.activeNeeds : {},
				experts: shouldPreload ? preloadPayload!.experts : {},
				activeCogc: normalizeCogcProgram(selectedPlanet.cogc) || null,
				planetFactor: 100,
				faction: faction || "No faction",
				usedPermits,
				totalPermits,
				planDefaultPricing: empire.cx_settings || "market",
				globalMatPrices: {},
				ioDisplayMode: "profit",
				...(assignMode === "manual" && manualPlayerName.trim()
					? {
							isManualCoop: true,
							assignedOperators: [
								{ name: manualPlayerName.trim(), accountId: null },
							],
						}
					: assignMode === "linked" && selectedLinkedUser
						? {
								assignedOperators: [
									{
										name: formatLinkedUserName(selectedLinkedUser),
										accountId: selectedLinkedUser.accountid,
									},
								],
							}
						: {}),
			};

			const created = await createPlanApi({
				empire_id: empire.id,
				name: planName.trim(),
				planet_id: selectedPlanet.planetid,
				planet_natural_id: selectedPlanet.naturalid,
				planet_name: selectedPlanet.name,
				description: description.trim() || null,
				plan_data: initialData,
			});

			let shareWarning: string | undefined;
			let linkedSectorMember: SectorMember | undefined;
			if (assignMode === "linked" && selectedLinkedUser && created?.id) {
				try {
					const members = await upsertPlanMemberApi(created.id, {
						accountid: selectedLinkedUser.accountid,
						role: linkedRole,
					});
					created.members = members;
				} catch (shareErr: any) {
					shareWarning = `Plan created, but linking ${formatLinkedUserName(selectedLinkedUser)} failed: ${shareErr?.message || "unknown error"}. Retry from Share & Manage Collaborators.`;
				}
				if (alsoInviteEmpire && sectorName) {
					// Inside a sector: grant sector-level access instead of exposing the entire empire
					linkedSectorMember = {
						accountid: selectedLinkedUser.accountid,
						role: linkedRole === "editor" ? "admin" : "viewer",
						displayname:
							selectedLinkedUser.displayname || selectedLinkedUser.username,
						username: selectedLinkedUser.username,
						companycode: selectedLinkedUser.companycode || null,
					};
				} else if (alsoInviteEmpire && empire.role === "owner") {
					try {
						await upsertEmpireMemberApi(empire.id, {
							accountid: selectedLinkedUser.accountid,
							role: linkedRole,
						});
					} catch (empErr: any) {
						if (!shareWarning) {
							shareWarning = `Plan shared, but inviting ${formatLinkedUserName(selectedLinkedUser)} to empire "${empire.name}" failed: ${empErr?.message || "unknown error"}.`;
						}
					}
				}
			}

			onCreated(created, shareWarning, linkedSectorMember);
			onClose();
		} catch (err: any) {
			setError(err?.message || "Failed to create base plan");
		} finally {
			setCreating(false);
		}
	};

	const selectedEnvTags = selectedPlanet
		? getPlanetEnvironmentTags(selectedPlanet)
		: [];

	return (
		<Dialog open={open} onClose={onClose} fullWidth maxWidth="md">
			<DialogTitle>
				<Stack
					direction={{ xs: "column", sm: "row" }}
					justifyContent="space-between"
					alignItems={{ xs: "flex-start", sm: "center" }}
					spacing={1}
				>
					<Stack
						direction="row"
						spacing={1}
						alignItems="center"
						flexWrap="wrap"
						useFlexGap
					>
						<Typography variant="h6" fontWeight={700}>
							New Base Plan {empire ? `in ${empire.name}` : ""}
						</Typography>
						{sectorName && (
							<Chip
								size="small"
								color="secondary"
								variant="outlined"
								label={`Sector: ${sectorName}`}
								sx={{ height: 22, fontSize: "0.7rem", fontWeight: 700 }}
							/>
						)}
					</Stack>
					<Chip
						size="small"
						variant="outlined"
						icon={<RocketLaunch sx={{ fontSize: 14 }} />}
						label={`Distance from: ${originLabel}`}
					/>
				</Stack>
			</DialogTitle>
			<DialogContent dividers>
				<Stack spacing={2.5}>
					{error && <Alert severity="error">{error}</Alert>}

					<Box
						sx={{
							p: 1.5,
							borderRadius: 1.5,
							border: "1px solid rgba(255,255,255,0.1)",
							bgcolor: "rgba(255,255,255,0.02)",
						}}
					>
						<Stack spacing={1.25}>
							<Stack
								direction={{ xs: "column", sm: "row" }}
								justifyContent="space-between"
								alignItems={{ xs: "flex-start", sm: "center" }}
								spacing={1}
							>
								<Typography
									variant="caption"
									color="text.secondary"
									fontWeight={700}
									sx={{ letterSpacing: 0.4 }}
								>
									ASSIGN PLAN TO
								</Typography>
								<ToggleButtonGroup
									size="small"
									exclusive
									value={assignMode}
									onChange={(_, val) => {
										if (!val) return;
										setAssignMode(val);
										if (!nameTouched) {
											const opName =
												val === "manual"
													? manualPlayerName
													: val === "linked" && selectedLinkedUser
														? formatLinkedUserName(selectedLinkedUser)
														: "";
											setPlanName(
												buildDefaultPlanName(selectedPlanet, val, opName),
											);
										}
									}}
								>
									<ToggleButton
										value="self"
										sx={{
											px: 1.25,
											py: 0.35,
											fontSize: "0.72rem",
											textTransform: "none",
											fontWeight: 700,
										}}
									>
										Myself (Owner)
									</ToggleButton>
									<ToggleButton
										value="linked"
										sx={{
											px: 1.25,
											py: 0.35,
											fontSize: "0.72rem",
											textTransform: "none",
											fontWeight: 700,
										}}
									>
										Link PUNoted User
									</ToggleButton>
									<ToggleButton
										value="manual"
										sx={{
											px: 1.25,
											py: 0.35,
											fontSize: "0.72rem",
											textTransform: "none",
											fontWeight: 700,
										}}
									>
										Manual Player
									</ToggleButton>
								</ToggleButtonGroup>
							</Stack>

							{assignMode === "self" && (
								<Typography
									variant="caption"
									color="text.secondary"
									sx={{ fontSize: "0.68rem" }}
								>
									Saved directly in your plans. You remain owner and can share
									or reassign it anytime.
								</Typography>
							)}

							{assignMode === "linked" && (
								<Stack spacing={1}>
									<Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
										<Autocomplete
											fullWidth
											size="small"
											options={userSearchResults}
											value={selectedLinkedUser}
											inputValue={userSearchQuery}
											loading={userSearching}
											filterOptions={(x) => x}
											onInputChange={(_, val) => setUserSearchQuery(val)}
											onChange={(_, val) => {
												setSelectedLinkedUser(val);
												if (!nameTouched) {
													setPlanName(
														buildDefaultPlanName(
															selectedPlanet,
															"linked",
															val ? formatLinkedUserName(val) : "",
														),
													);
												}
											}}
											getOptionLabel={(u) =>
												`${formatLinkedUserName(u)}${u.companycode ? ` (${u.companycode})` : ""}`
											}
											isOptionEqualToValue={(a, b) =>
												a.accountid === b.accountid
											}
											noOptionsText={
												userSearchQuery.trim().length < 2
													? "Type at least 2 characters to search users"
													: "No matching users found"
											}
											renderInput={(params) => (
												<TextField
													{...params}
													label="Search Registered PUNoted User"
													placeholder="Username, display name, or company code..."
												/>
											)}
										/>
										<FormControl size="small" sx={{ minWidth: 120 }}>
											<InputLabel>Access</InputLabel>
											<Select
												label="Access"
												value={linkedRole}
												onChange={(e) =>
													setLinkedRole(e.target.value as "editor" | "viewer")
												}
											>
												<MenuItem value="editor">Editor</MenuItem>
												<MenuItem value="viewer">Viewer</MenuItem>
											</Select>
										</FormControl>
									</Stack>
									{(sectorName || empire?.role === "owner") && (
										<FormControlLabel
											sx={{ m: 0 }}
											control={
												<Checkbox
													size="small"
													checked={alsoInviteEmpire}
													onChange={(e) =>
														setAlsoInviteEmpire(e.target.checked)
													}
												/>
											}
											label={
												<Typography
													variant="caption"
													fontWeight={600}
													color="text.secondary"
												>
													{sectorName
														? `Also add to "${sectorName}" collaborators (${linkedRole === "editor" ? "Admin" : "Viewer"} — does not expose other sectors)`
														: "Also invite to empire (lets them see your empire & sectors)"}
												</Typography>
											}
										/>
									)}
									<Typography
										variant="caption"
										color="text.secondary"
										sx={{ fontSize: "0.68rem" }}
									>
										You stay <strong>Owner</strong> (coordinator can always edit
										or remove it). The plan is shared as{" "}
										<strong>
											{linkedRole === "editor" ? "Editor" : "Viewer"}
										</strong>{" "}
										and shows up in their <strong>Shared Plans</strong> list.
									</Typography>
								</Stack>
							)}

							{assignMode === "manual" && (
								<Stack spacing={0.75}>
									<TextField
										size="small"
										fullWidth
										label="Manual Player Name / Code"
										placeholder="e.g. Kova / X3M (non-registered co-op player)"
										value={manualPlayerName}
										onChange={(e) => {
											const next = e.target.value;
											setManualPlayerName(next);
											if (!nameTouched) {
												setPlanName(
													buildDefaultPlanName(selectedPlanet, "manual", next),
												);
											}
										}}
									/>
									<Typography
										variant="caption"
										color="text.secondary"
										sx={{ fontSize: "0.68rem" }}
									>
										For players not on PUNoted. Stays in your plans tagged{" "}
										<strong>Manual Co-op</strong> so the Chain Map &amp; Empire
										Graph track their quota.
									</Typography>
								</Stack>
							)}
						</Stack>
					</Box>

					<Autocomplete
						value={selectedPlanet}
						onChange={(_, val) => handleSelectPlanet(val)}
						options={
							recommendedMeta
								? recommendedMeta.orderedOptions
								: planetsCatalog?.planets || []
						}
						getOptionLabel={(p) =>
							p.name && p.name !== p.naturalid
								? `${p.naturalid} (${p.name})`
								: p.naturalid
						}
						isOptionEqualToValue={(a, b) => a.planetid === b.planetid}
						filterOptions={(options, state) => {
							const q = state.inputValue.trim().toLowerCase();
							if (!q) return options.slice(0, 60);
							const out: PlannerPlanet[] = [];
							for (const p of options) {
								if (
									p.naturalid.toLowerCase().includes(q) ||
									(p.name && p.name.toLowerCase().includes(q)) ||
									p.resources.some((r) => r.ticker.toLowerCase().includes(q))
								) {
									out.push(p);
									if (out.length >= 60) break;
								}
							}
							return out;
						}}
						renderOption={(props, planet) => {
							const { key: _key, ...optionProps } = props as any;
							const envTags = getPlanetEnvironmentTags(planet);
							const rec = recommendedMeta?.recByPlanetId.get(planet.planetid);
							return (
								<Box
									component="li"
									{...optionProps}
									key={planet.planetid}
									sx={{
										display: "flex",
										flexDirection: "column",
										alignItems: "flex-start !important",
										gap: 0.75,
										py: 1,
										borderBottom: "1px solid rgba(255,255,255,0.06)",
									}}
								>
									<Stack
										direction="row"
										spacing={1}
										alignItems="center"
										flexWrap="wrap"
										useFlexGap
										sx={{ width: "100%" }}
									>
										<Typography variant="body2" fontWeight={700}>
											{planet.naturalid}
										</Typography>
										{planet.name && planet.name !== planet.naturalid && (
											<Typography variant="body2" color="text.secondary">
												{planet.name}
											</Typography>
										)}
										{rec && (
											<Chip
												size="small"
												color={
													rec.isOccupied
														? "default"
														: rec.rank <= 5
															? "success"
															: "primary"
												}
												variant={rec.isOccupied ? "outlined" : "filled"}
												label={`#${rec.rank}${rec.isOccupied ? " · Occupied" : ""}${rec.reason ? ` · ${rec.reason}` : ""}`}
												sx={{
													height: 20,
													fontSize: "0.66rem",
													fontWeight: 700,
												}}
											/>
										)}
										<Box sx={{ ml: "auto" }}>
											{renderDistanceChip(planet.systemid)}
										</Box>
									</Stack>
									{planet.resources.length > 0 && (
										<Stack
											direction="row"
											spacing={0.5}
											flexWrap="wrap"
											useFlexGap
										>
											{planet.resources.map((res) => (
												<Box
													key={res.ticker}
													sx={{
														display: "inline-flex",
														alignItems: "center",
														gap: 0.35,
														px: 0.35,
														py: 0.1,
														borderRadius: 1,
														bgcolor: "rgba(56,189,248,0.08)",
														border: "1px solid rgba(56,189,248,0.22)",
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
														<MaterialBadge ticker={res.ticker} />
													</Box>
													{res.factor != null && (
														<Typography
															sx={{
																fontSize: "0.66rem",
																fontWeight: 700,
																color: "#7dd3fc",
															}}
														>
															{(res.factor * 100).toFixed(0)}%
														</Typography>
													)}
												</Box>
											))}
										</Stack>
									)}
									<Stack
										direction="row"
										spacing={0.5}
										flexWrap="wrap"
										useFlexGap
									>
										{envTags.map((tag) => (
											<Tooltip key={tag.key} title={tag.detail}>
												<Chip
													size="small"
													icon={ENV_ICON_MAP[tag.key]}
													color={tag.severity}
													variant="outlined"
													label={tag.label}
													sx={{ height: 20, fontSize: "0.68rem" }}
												/>
											</Tooltip>
										))}
									</Stack>
								</Box>
							);
						}}
						renderInput={(params) => (
							<TextField
								{...params}
								label={
									recommendedMeta
										? `Search Recommended Planets (${recommendedMeta.openCount} open for ${preloadGuide?.group.building})`
										: "Search Planet (ID, Name, or Resource Ticker like FEO, SI, H2O)"
								}
								placeholder="e.g. KW-020c, Montem, FEO..."
								helperText={
									recommendedMeta
										? `Ranked for ${preloadGuide?.group.building} (${preloadGuide?.group.expertise})${
												recommendedMeta.requiredResources.length > 0
													? ` · requires ${recommendedMeta.requiredResources.join(", ")}`
													: ""
											}${
												recommendedMeta.effectiveMaxJumps > 0
													? recommendedMeta.usedJumpFallback
														? ` · none ≤${recommendedMeta.effectiveMaxJumps}j, showing closest`
														: ` · ≤${recommendedMeta.effectiveMaxJumps}j`
													: ""
											}`
										: undefined
								}
							/>
						)}
					/>

					{recommendedMeta && recommendedMeta.topPicks.length > 0 && (
						<Box
							sx={{
								display: "flex",
								flexWrap: "wrap",
								alignItems: "center",
								gap: 0.6,
								mt: -1.25,
							}}
						>
							<Typography
								variant="caption"
								color="text.secondary"
								sx={{ fontSize: "0.66rem", fontWeight: 700 }}
							>
								Recommended:
							</Typography>
							{recommendedMeta.topPicks.map((r, idx) => {
								const isSelected =
									selectedPlanet?.planetid === r.planet.planetid;
								return (
									<Chip
										key={r.planet.planetid}
										size="small"
										clickable
										color={isSelected ? "success" : "primary"}
										variant={isSelected ? "filled" : "outlined"}
										onClick={() => handleSelectPlanet(r.planet)}
										label={`#${idx + 1} ${r.planet.naturalid}${r.reason ? ` · ${r.reason}` : ""}`}
										sx={{ height: 22, fontSize: "0.67rem", fontWeight: 600 }}
									/>
								);
							})}
						</Box>
					)}

					{selectedPlanet && (
						<Box
							sx={{
								p: 2,
								borderRadius: 1.5,
								border: "1px solid rgba(255,255,255,0.12)",
								bgcolor: "rgba(255,255,255,0.02)",
							}}
						>
							<Stack
								direction="row"
								justifyContent="space-between"
								alignItems="center"
								flexWrap="wrap"
								gap={1}
								sx={{ mb: 1 }}
							>
								<Typography variant="subtitle2" fontWeight={700}>
									Planet Telemetry: {selectedPlanet.naturalid}
									{selectedPlanet.name &&
									selectedPlanet.name !== selectedPlanet.naturalid
										? ` · ${selectedPlanet.name}`
										: ""}
								</Typography>
								{renderDistanceChip(selectedPlanet.systemid)}
							</Stack>

							<Stack
								direction="row"
								spacing={0.75}
								flexWrap="wrap"
								useFlexGap
								sx={{ mb: 1 }}
							>
								{selectedEnvTags.map((tag) => (
									<Tooltip key={tag.key} title={tag.detail}>
										<Chip
											size="small"
											icon={ENV_ICON_MAP[tag.key]}
											color={tag.severity}
											label={tag.label}
										/>
									</Tooltip>
								))}
								{selectedPlanet.cogc && (
									<Chip
										size="small"
										color="secondary"
										variant="outlined"
										label={`COGC: ${selectedPlanet.cogc}`}
									/>
								)}
							</Stack>

							<Typography
								variant="caption"
								color="text.secondary"
								display="block"
								sx={{ mb: 0.5 }}
							>
								Planetary Resources:
							</Typography>
							<Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap>
								{selectedPlanet.resources.length === 0 ? (
									<Typography variant="caption" color="text.secondary">
										No natural extraction resources recorded.
									</Typography>
								) : (
									selectedPlanet.resources.map((res) => (
										<Chip
											key={res.ticker}
											size="small"
											color="info"
											label={
												res.factor != null
													? `${res.ticker} · ${(res.factor * 100).toFixed(1)}% (${res.type || "RES"})`
													: res.ticker
											}
										/>
									))
								)}
							</Stack>
						</Box>
					)}

					<TextField
						label="Plan Name"
						value={planName}
						onChange={(e) => {
							setNameTouched(true);
							setPlanName(e.target.value);
						}}
						required
						fullWidth
						placeholder="e.g. Milliways Electronics Hub"
					/>

					<TextField
						label="Description / Notes (Optional)"
						value={description}
						onChange={(e) => setDescription(e.target.value)}
						fullWidth
						multiline
						minRows={2}
						placeholder="Production goal, shipping notes, or target expansion phase..."
					/>

					<Box
						sx={{
							p: 1.5,
							borderRadius: 1.5,
							border: "1px solid rgba(255,255,255,0.1)",
							bgcolor: "rgba(255,255,255,0.02)",
						}}
					>
						<FormControlLabel
							control={
								<Checkbox
									size="small"
									checked={useHqDefaults}
									onChange={(e) => {
										const checked = e.target.checked;
										setUseHqDefaults(checked);
										if (checked) {
											setFaction(hq?.faction || "No faction");
											setUsedPermitsInput(
												Math.max(1, Number(hq?.used_permits) || 1),
											);
											setTotalPermitsInput(
												Math.max(1, Number(hq?.total_permits) || 1),
											);
										} else {
											setFaction("No faction");
											setUsedPermitsInput(1);
											setTotalPermitsInput(1);
										}
									}}
								/>
							}
							label={
								<Typography variant="body2" fontWeight={600}>
									Use HQ Faction & Permits (uncheck for blank scratch plan)
								</Typography>
							}
						/>
						<Stack
							direction={{ xs: "column", sm: "row" }}
							spacing={1.5}
							sx={{ mt: 1 }}
						>
							<FormControl size="small" fullWidth>
								<InputLabel>Faction</InputLabel>
								<Select
									label="Faction"
									value={FACTIONS.includes(faction) ? faction : "No faction"}
									onChange={(e) => setFaction(String(e.target.value))}
								>
									{FACTIONS.map((f) => (
										<MenuItem key={f} value={f}>
											{f}
										</MenuItem>
									))}
								</Select>
							</FormControl>
							<TextField
								label="Used Permits"
								type="number"
								size="small"
								value={usedPermitsInput}
								onChange={(e) =>
									setUsedPermitsInput(Math.max(1, Number(e.target.value) || 1))
								}
								inputProps={{ min: 1 }}
								sx={{ minWidth: 120 }}
							/>
							<TextField
								label="Total Permits"
								type="number"
								size="small"
								value={totalPermitsInput}
								onChange={(e) =>
									setTotalPermitsInput(Math.max(1, Number(e.target.value) || 1))
								}
								inputProps={{ min: 1 }}
								sx={{ minWidth: 120 }}
							/>
						</Stack>
					</Box>

					{matchingUserSite && (
						<FormControlLabel
							control={
								<Checkbox
									checked={importExisting}
									onChange={(e) => setImportExisting(e.target.checked)}
								/>
							}
							label={`Import existing buildings & permits from your active site on ${selectedPlanet?.naturalid}`}
						/>
					)}

					{preloadGuide && preloadPayload && !importExisting && (
						<Box
							sx={{
								p: 1.5,
								borderRadius: 1.5,
								border: "1px solid rgba(56,189,248,0.3)",
								bgcolor: "rgba(56,189,248,0.06)",
							}}
						>
							<Box
								sx={{
									display: "flex",
									flexWrap: "wrap",
									alignItems: "center",
									justifyContent: "space-between",
									gap: 0.75,
									mb: 0.75,
								}}
							>
								<FormControlLabel
									sx={{ m: 0 }}
									control={
										<Checkbox
											size="small"
											checked={enablePreload}
											onChange={(e) => setEnablePreload(e.target.checked)}
										/>
									}
									label={
										<Typography
											variant="body2"
											fontWeight={700}
											sx={{ color: "#7dd3fc" }}
										>
											Preload from Guide:{" "}
											{preloadGuide.label ||
												`${preloadGuide.group.building} (${preloadGuide.group.expertise})`}
										</Typography>
									}
								/>
								{(() => {
									const cap =
										preloadPayload.permitLevel === 1
											? 500
											: preloadPayload.permitLevel === 2
												? 750
												: 1000;
									const pct = Math.round(
										(preloadPayload.totalArea / cap) * 100,
									);
									return (
										<Chip
											size="small"
											color={
												pct >= 90 ? "success" : pct >= 75 ? "warning" : "error"
											}
											variant="outlined"
											label={`${preloadPayload.permitLevel}p · ${preloadPayload.totalArea}/${cap} area (${pct}%)`}
											sx={{ height: 20, fontSize: "0.66rem", fontWeight: 700 }}
										/>
									);
								})()}
							</Box>

							{enablePreload && (
								<Stack spacing={0.9}>
									{preloadGuide.fixedPayload ? (
										<Typography
											variant="caption"
											color="text.secondary"
											sx={{ fontSize: "0.66rem" }}
										>
											Using exact quota-first layout from{" "}
											<strong>Base Plan (Auto)</strong> — recalculated live from
											your sector plans.
											{preloadGuide.permitUpgradeReason
												? ` ${preloadGuide.permitUpgradeReason}.`
												: ""}
										</Typography>
									) : (
										<Box
											sx={{
												display: "flex",
												flexWrap: "wrap",
												gap: 1.5,
												alignItems: "center",
											}}
										>
											<FormControlLabel
												sx={{ m: 0 }}
												control={
													<Checkbox
														size="small"
														checked={subtractPlanned}
														onChange={(e) =>
															setSubtractPlanned(e.target.checked)
														}
													/>
												}
												label={
													<Typography
														variant="caption"
														fontWeight={600}
														color="text.secondary"
													>
														Subtract already-planned in sector
													</Typography>
												}
											/>
											<FormControlLabel
												sx={{ m: 0 }}
												control={
													<Checkbox
														size="small"
														checked={enableMixSuggestions}
														onChange={(e) =>
															setEnableMixSuggestions(e.target.checked)
														}
													/>
												}
												label={
													<Typography
														variant="caption"
														fontWeight={600}
														color="text.secondary"
													>
														Auto mix-in after main quota (worthwhile space)
													</Typography>
												}
											/>
											{enableMixSuggestions && (
												<>
													<FormControlLabel
														sx={{ m: 0 }}
														control={
															<Checkbox
																size="small"
																checked={requireReadyMixInputs}
																onChange={(e) =>
																	setRequireReadyMixInputs(e.target.checked)
																}
															/>
														}
														label={
															<Typography
																variant="caption"
																fontWeight={600}
																color="text.secondary"
															>
																Only mix if inputs ready
															</Typography>
														}
													/>
													<FormControlLabel
														sx={{ m: 0 }}
														control={
															<Checkbox
																size="small"
																checked={allowPermitUpgradeForMix}
																onChange={(e) =>
																	setAllowPermitUpgradeForMix(e.target.checked)
																}
															/>
														}
														label={
															<Typography
																variant="caption"
																fontWeight={600}
																color="text.secondary"
															>
																Allow +1p upgrade if saves a base
															</Typography>
														}
													/>
												</>
											)}
											<FormControlLabel
												sx={{ m: 0 }}
												control={
													<Checkbox
														size="small"
														checked={fillSurplusToPermit}
														onChange={(e) =>
															setFillSurplusToPermit(e.target.checked)
														}
													/>
												}
												label={
													<Typography
														variant="caption"
														fontWeight={600}
														color="text.secondary"
													>
														Fill &gt;10% free area w/ surplus (CX/Contract)
													</Typography>
												}
											/>
										</Box>
									)}

									{preloadPayload.permitOptimizationNote && (
										<Alert severity="success" sx={{ py: 0.25, px: 1 }}>
											<Typography
												variant="caption"
												sx={{ fontSize: "0.65rem" }}
											>
												<strong>Permit fit (≤10% leeway):</strong>{" "}
												{preloadPayload.permitOptimizationNote}
											</Typography>
										</Alert>
									)}

									{preloadPayload.alreadyPlannedSkipped > 0 && (
										<Chip
											size="small"
											color="info"
											variant="outlined"
											label={`${preloadPayload.alreadyPlannedSkipped}× already planned in sector (subtracted)`}
											sx={{
												height: 20,
												fontSize: "0.62rem",
												fontWeight: 700,
												alignSelf: "flex-start",
											}}
										/>
									)}

									{preloadPayload.platformSummary.length === 0 ? (
										<Alert severity="success" sx={{ py: 0.25, px: 1 }}>
											<Typography
												variant="caption"
												sx={{ fontSize: "0.66rem" }}
											>
												This group is already fully planned in the sector!
												Uncheck{" "}
												<strong>Subtract already-planned in sector</strong>{" "}
												above if you want to create an extra copy.
											</Typography>
										</Alert>
									) : (
										<>
											<Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.5 }}>
												{preloadPayload.platformSummary.map((ps, idx) => (
													<Chip
														key={`${ps.building}-${ps.ticker}-${idx}`}
														size="small"
														color="primary"
														variant="outlined"
														label={`${ps.amount}× ${ps.building} → ${ps.ticker}`}
														sx={{
															height: 21,
															fontSize: "0.64rem",
															fontWeight: 700,
														}}
													/>
												))}
											</Box>

											<Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.5 }}>
												{preloadPayload.infrastructure.map((inf) => (
													<Chip
														key={inf.id}
														size="small"
														variant="outlined"
														label={`${inf.amount}× ${inf.buildingTicker}`}
														sx={{
															height: 20,
															fontSize: "0.62rem",
															fontWeight: 600,
														}}
													/>
												))}
												{Object.entries(preloadPayload.experts).map(
													([exp, lv]) => (
														<Chip
															key={exp}
															size="small"
															color="secondary"
															variant="outlined"
															label={`${exp} Lv${lv}`}
															sx={{
																height: 20,
																fontSize: "0.62rem",
																fontWeight: 700,
															}}
														/>
													),
												)}
												<Chip
													size="small"
													color="success"
													variant="outlined"
													label="WF Needs 100%"
													sx={{
														height: 20,
														fontSize: "0.62rem",
														fontWeight: 700,
													}}
												/>
											</Box>
											{preloadPayload.storageReport && (
												<Typography
													variant="caption"
													color="text.secondary"
													sx={{
														display: "block",
														fontSize: "0.64rem",
														mt: 0.4,
													}}
												>
													<strong>Storage:</strong>{" "}
													{preloadPayload.storageReport.buildingTicker
														? `${preloadPayload.storageReport.amount}× ${preloadPayload.storageReport.buildingTicker}`
														: "CM only"}{" "}
													(
													{Math.round(
														preloadPayload.storageReport.totalWeightCap,
													).toLocaleString()}
													t /{" "}
													{Math.round(
														preloadPayload.storageReport.totalVolumeCap,
													).toLocaleString()}
													m³ total) ·{" "}
													{preloadPayload.storageReport.daysOfExportCover !=
													null
														? `${preloadPayload.storageReport.daysOfExportCover}d export reserve`
														: "no exports"}{" "}
													(target {preloadPayload.storageReport.bufferDays}d
													loop, max 7d ·{" "}
													{Math.round(
														preloadPayload.storageReport.exportWeightPerDay,
													).toLocaleString()}
													t/d,{" "}
													{Math.round(
														preloadPayload.storageReport.exportVolumePerDay,
													).toLocaleString()}
													m³/d)
												</Typography>
											)}

											{(preloadPayload.primaryInputCheck.onBase.length > 0 ||
												preloadPayload.primaryInputCheck.planned.length > 0 ||
												preloadPayload.primaryInputCheck.cx.length > 0 ||
												preloadPayload.primaryInputCheck.missing.length >
													0) && (
												<Box
													sx={{
														display: "flex",
														flexWrap: "wrap",
														alignItems: "center",
														gap: 0.5,
													}}
												>
													<Typography
														variant="caption"
														color="text.secondary"
														sx={{ fontSize: "0.63rem", fontWeight: 700 }}
													>
														Primary inputs:
													</Typography>
													{preloadPayload.primaryInputCheck.onBase.map((t) => (
														<Chip
															key={`ob-${t}`}
															size="small"
															color="success"
															variant="outlined"
															label={`${t} (on-base)`}
															sx={{
																height: 19,
																fontSize: "0.6rem",
																fontWeight: 600,
															}}
														/>
													))}
													{preloadPayload.primaryInputCheck.planned.map((t) => (
														<Chip
															key={`pl-${t}`}
															size="small"
															color="success"
															variant="outlined"
															label={`${t} (planned)`}
															sx={{
																height: 19,
																fontSize: "0.6rem",
																fontWeight: 600,
															}}
														/>
													))}
													{preloadPayload.primaryInputCheck.cx.map((t) => (
														<Chip
															key={`cx-${t}`}
															size="small"
															color="info"
															variant="outlined"
															label={`${t} (CX)`}
															sx={{
																height: 19,
																fontSize: "0.6rem",
																fontWeight: 600,
															}}
														/>
													))}
													{preloadPayload.primaryInputCheck.missing.map((t) => (
														<Chip
															key={`ms-${t}`}
															size="small"
															color="warning"
															variant="outlined"
															label={`${t} (unplanned)`}
															sx={{
																height: 19,
																fontSize: "0.6rem",
																fontWeight: 700,
															}}
														/>
													))}
												</Box>
											)}
										</>
									)}

									{preloadPayload.mixedSuggestions.length > 0 && (
										<Alert severity="info" sx={{ py: 0.25, px: 1 }}>
											<Typography
												variant="caption"
												sx={{ fontSize: "0.66rem" }}
											>
												<strong>Mixed in:</strong>{" "}
												{preloadPayload.mixedSuggestions
													.map(
														(m) =>
															`${m.amount}× ${m.building} (${m.ticker}, +${m.addedArea} area — ${m.reason})`,
													)
													.join("; ")}
											</Typography>
										</Alert>
									)}

									{enableMixSuggestions &&
										requireReadyMixInputs &&
										preloadPayload.blockedMixSuggestions.length > 0 && (
											<Alert severity="warning" sx={{ py: 0.25, px: 1 }}>
												<Typography
													variant="caption"
													sx={{ fontSize: "0.65rem" }}
												>
													<strong>Held back (unplanned inputs):</strong>{" "}
													{preloadPayload.blockedMixSuggestions
														.map(
															(b) =>
																`${b.amount}× ${b.building} ${b.ticker} (needs ${b.missingInputs.join(", ")})`,
														)
														.join("; ")}
												</Typography>
											</Alert>
										)}

									{preloadPayload.cappedForBase && (
										<Alert severity="warning" sx={{ py: 0.25, px: 1 }}>
											<Typography
												variant="caption"
												sx={{ fontSize: "0.66rem" }}
											>
												Remaining group exceeds 1,000 area (3 permits).
												Preloaded 1 full base (~{preloadPayload.totalArea}{" "}
												area); {preloadPayload.skippedOverflowCount} remaining
												building(s) can be added via{" "}
												<strong>×Multiplier</strong> or another base.
											</Typography>
										</Alert>
									)}

									{selectedPlanet &&
										(() => {
											const pRes = new Set(
												(selectedPlanet.resources || []).map((r) =>
													String(r.ticker || "").toUpperCase(),
												),
											);
											const missingExt = Array.from(
												new Set(
													preloadPayload.platforms
														.filter((pl) =>
															["EXT", "RIG", "COL"].includes(
																String(pl.buildingTicker || "").toUpperCase(),
															),
														)
														.flatMap((pl) =>
															(pl.activeRecipes || []).map((rid) =>
																rid.toLowerCase().startsWith("ext-")
																	? rid.slice(4).toUpperCase()
																	: rid.startsWith("PLANET-EXT-")
																		? rid
																				.split("-")
																				.slice(3)
																				.join("-")
																				.toUpperCase()
																		: "",
															),
														)
														.filter((t) => t && !pRes.has(t)),
												),
											);
											return missingExt.length > 0 ? (
												<Alert severity="error" sx={{ py: 0.25, px: 1 }}>
													<Typography
														variant="caption"
														sx={{ fontSize: "0.66rem" }}
													>
														<strong>
															{selectedPlanet.naturalid} is missing:{" "}
															{missingExt.join(", ")}!
														</strong>{" "}
														Those extraction rows will be blank on this planet —
														pick a planet from <strong>Ranked Planets</strong>{" "}
														that carries all required resources.
													</Typography>
												</Alert>
											) : null;
										})()}
								</Stack>
							)}
						</Box>
					)}
				</Stack>
			</DialogContent>
			<DialogActions>
				<Button onClick={onClose} disabled={creating}>
					Cancel
				</Button>
				<Button
					variant="contained"
					onClick={handleCreate}
					disabled={
						!empire ||
						!selectedPlanet ||
						!planName.trim() ||
						(assignMode === "linked" && !selectedLinkedUser) ||
						(assignMode === "manual" && !manualPlayerName.trim()) ||
						creating
					}
					startIcon={creating ? <CircularProgress size={16} /> : undefined}
				>
					Create &amp; Open Builder
				</Button>
			</DialogActions>
		</Dialog>
	);
};

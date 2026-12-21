import React, { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import {
	Alert,
	Box,
	Button,
	Card,
	Chip,
	CircularProgress,
	Dialog,
	DialogActions,
	DialogContent,
	DialogTitle,
	Paper,
	Stack,
	Tab,
	Tabs,
	Typography,
} from "@mui/material";
import { API_BASE_URL } from "../config/api";
import { useStaticData } from "../dashboard/planner/shared/usestaticdata";
import {
	FALLBACK_BUILDINGS,
	FALLBACK_PRICES,
	FALLBACK_RECIPES,
} from "../components/basemanager/constants";
import {
	calculateBaseMetrics,
	formatCurrency,
} from "../components/basemanager/helpers";
import {
	buildPlanetExtractionRecipes,
	buildPlanMetricsSummary,
	getPlanetEnvironmentTags,
	normalizeCogcProgram,
	normalizeCxCode,
	normalizeFactionName,
} from "../dashboard/planner/planetutils";
import { BaseManager } from "../components/basemanager/basemanager";
import {
	computeEmpireMarketAnalysis,
	computeEmpireProductionAnalysis,
	computeEmpireSupplyAnalysis,
	computeWorkforceDailyCost,
	type EmpireEvaluatedPlan,
} from "../dashboard/planner/empireAnalytics";
import { EmpireProductionTab } from "../dashboard/planner/components/empireproductiontab";
import { EmpireMarketTab } from "../dashboard/planner/components/empiremarkettab";
import { EmpireChainGraph } from "../dashboard/planner/components/empirechaingraph";
import { SectorGuideChainMap } from "../dashboard/planner/components/sectorguidechainmap";
import {
	buildReverseDepthLayers,
	extractPlanPlatforms,
	mergeSectorBuildGuides,
	summarizeSectorPlanned,
} from "../dashboard/planner/productionChainBuilder";
import type { EmpireSector, PlannerPlanet } from "../dashboard/planner/types";
import MaterialBadge from "../cosm/components/materialbadge";

interface PublicSectorPayload {
	sector: EmpireSector & {
		anonymized?: boolean;
		hideLive?: boolean;
		coopAssignments?: Array<{
			id: string;
			ticker: string;
			building: string;
			playerName: string;
			playerCode: string;
			mode: string;
			amount: number;
			qtyPerDay?: number;
		}>;
	};
	empireName: string;
	primaryStation?: string;
	cxSettings: string;
	plans: Array<{
		id: string;
		empire_id: string;
		empire_cx_settings?: string;
		empire_primary_station?: string;
		name: string;
		planet_id: string;
		planet_natural_id: string;
		planet_name?: string;
		owner_name: string;
		plan_data?: any;
	}>;
	planets?: PlannerPlanet[];
}

type ShareTab = "production" | "chainGraph" | "chainGuide" | "market" | "plans";

export const PublicSectorView: React.FC = () => {
	const { token } = useParams<{ token: string }>();
	const { staticData } = useStaticData();
	const [data, setData] = useState<PublicSectorPayload | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [loading, setLoading] = useState(true);
	const [tab, setTab] = useState<ShareTab>("production");
	const [snapshotPlanId, setSnapshotPlanId] = useState<string | null>(null);

	useEffect(() => {
		if (!token) return;
		let cancelled = false;
		setLoading(true);
		setError(null);
		fetch(`${API_BASE_URL}public/planner/sectors/${encodeURIComponent(token)}`)
			.then(async (res) => {
				const json = await res.json();
				if (!res.ok || !json?.success) {
					throw new Error(
						json?.detail || "Sector link not found or sharing is disabled.",
					);
				}
				if (!cancelled) setData(json);
			})
			.catch((err) => {
				if (!cancelled)
					setError(err?.message || "Failed to load shared sector.");
			})
			.finally(() => {
				if (!cancelled) setLoading(false);
			});
		return () => {
			cancelled = true;
		};
	}, [token]);

	const cxCode = normalizeCxCode(data?.primaryStation || "IC1");
	const [rawCxRows, setRawCxRows] = useState<any[]>([]);

	useEffect(() => {
		let cancelled = false;
		fetch(`${API_BASE_URL}internal/cx/prices?cx=${encodeURIComponent(cxCode)}`)
			.then((res) => (res.ok ? res.json() : []))
			.then((json) => {
				if (!cancelled && Array.isArray(json)) setRawCxRows(json);
			})
			.catch(() => {
				if (!cancelled) setRawCxRows([]);
			});
		return () => {
			cancelled = true;
		};
	}, [cxCode]);

	const cxLiquidityByTicker = useMemo(() => {
		const map: Record<
			string,
			{
				dailyTraded?: number;
				askSupply?: number;
				filteredAskAmt?: number;
				price?: number;
			}
		> = {};
		for (const row of rawCxRows) {
			const tkr = String(row?.Ticker || row?.ticker || "")
				.split(".")[0]
				.trim()
				.toUpperCase();
			if (!tkr) continue;
			map[tkr] = {
				dailyTraded: Number(row[`${cxCode}-Traded`]) || 0,
				askSupply: Number(row[`${cxCode}-AskDepth`]) || 0,
				filteredAskAmt: Number(row[`${cxCode}-FilteredAskAmt`]) || 0,
				price:
					Number(row[`${cxCode}-AskPrice`]) ||
					Number(row[`${cxCode}-Average`]) ||
					0,
			};
		}
		return map;
	}, [rawCxRows, cxCode]);

	const pricesMap = useMemo(() => {
		const pricesRecord: Record<string, { market: number; corp: number }> = {
			...(FALLBACK_PRICES as Record<string, { market: number; corp: number }>),
		};
		const fallbacks = [cxCode, "IC1", "NC1", "CI1", "AI1"];
		for (const row of rawCxRows) {
			const ticker = String(row?.Ticker || row?.ticker || "")
				.split(".")[0]
				.trim()
				.toUpperCase();
			if (!ticker) continue;
			let market = 0;
			let corp = 0;
			for (const ex of fallbacks) {
				if (market <= 0) {
					const v =
						Number(row[`${ex}-AskPrice`]) ||
						Number(row[`${ex}-Average`]) ||
						Number(row[`${ex}-7dAvg`]) ||
						Number(row[`${ex}-30dAvg`]) ||
						0;
					if (v > 0) market = v;
				}
				if (corp <= 0) {
					const v =
						Number(row[`${ex}-BidPrice`]) ||
						Number(row[`${ex}-7dAvg`]) ||
						Number(row[`${ex}-Average`]) ||
						0;
					if (v > 0) corp = v;
				}
			}
			if (market > 0 || corp > 0) {
				pricesRecord[ticker] = {
					market: market > 0 ? market : corp,
					corp: corp > 0 ? corp : market,
				};
			}
		}
		return pricesRecord;
	}, [rawCxRows, cxCode]);

	const defaultPricingMode: "market" | "corp" =
		data?.cxSettings === "corp" ? "corp" : "market";

	const empireGetPrice = useMemo(
		() => (ticker: string) => {
			const rec = pricesMap[ticker];
			if (!rec) return 0;
			return defaultPricingMode === "corp" ? rec.corp : rec.market;
		},
		[pricesMap, defaultPricingMode],
	);

	const activeBuildings = useMemo(
		() =>
			staticData?.buildings?.length ? staticData.buildings : FALLBACK_BUILDINGS,
		[staticData],
	);

	const planetById = useMemo(() => {
		const map = new Map<string, PlannerPlanet>();
		for (const p of data?.planets || []) {
			if (p.planetid) map.set(p.planetid, p);
			if (p.naturalid) {
				map.set(p.naturalid, p);
				map.set(p.naturalid.toUpperCase(), p);
			}
		}
		return map;
	}, [data?.planets]);

	const activeRecipes = useMemo(() => {
		if (!staticData?.materials?.length) return FALLBACK_RECIPES;
		const seenIds = new Set<string>();
		const extCoveredTickers = new Set<string>();
		const list: any[] = [];
		(staticData.materials as any[]).forEach((mat) => {
			mat.inputRecipes?.forEach((r: any) => {
				const rid = String(r.processid || r.id || "");
				if (!rid || seenIds.has(rid)) return;
				seenIds.add(rid);
				const durSecs = r.durationmillis ? r.durationmillis / 1000 : 3600;
				const actualOutputs =
					r.outputs?.length > 0
						? r.outputs
						: [{ ticker: mat.ticker, amount: 1 }];
				const madeIn = String(r.madeIn || "").toUpperCase();
				if (madeIn === "EXT" || madeIn === "RIG" || madeIn === "COL") {
					for (const o of actualOutputs) {
						if (o?.ticker)
							extCoveredTickers.add(String(o.ticker).toUpperCase());
					}
				}
				list.push({
					id: rid,
					name: r.name || `${mat.ticker} Recipe`,
					madeIn: r.madeIn || "",
					duration: durSecs,
					inputs: (r.inputs || []).map((i: any) => ({
						ticker: i.ticker,
						amount: Number(i.amount) || 0,
					})),
					outputs: actualOutputs.map((o: any) => ({
						ticker: o.ticker,
						amount: Number(o.amount) || 0,
					})),
				});
			});
		});

		const resourceTypeByTicker = new Map<string, string>();
		for (const p of data?.planets || []) {
			for (const res of p?.resources || []) {
				const tkr = String(res?.ticker || "").toUpperCase();
				if (tkr && !resourceTypeByTicker.has(tkr)) {
					resourceTypeByTicker.set(
						tkr,
						String(res?.type || "MINERAL").toUpperCase(),
					);
				}
			}
		}
		for (const mat of staticData.materials as any[]) {
			const tkr = String(mat?.ticker || "").toUpperCase();
			if (!tkr) continue;
			if (mat?.resource && !resourceTypeByTicker.has(tkr)) {
				resourceTypeByTicker.set(tkr, "MINERAL");
			}
		}
		for (const [tkr, rType] of resourceTypeByTicker.entries()) {
			if (extCoveredTickers.has(tkr)) continue;
			const synthId = `ext-${tkr}`;
			if (seenIds.has(synthId)) continue;
			seenIds.add(synthId);
			const madeIn =
				rType === "GASEOUS" ? "COL" : rType === "LIQUID" ? "RIG" : "EXT";
			const durSecs =
				madeIn === "COL" ? 21600 : madeIn === "RIG" ? 17280 : 43200;
			list.push({
				id: synthId,
				name: `Extract ${tkr}`,
				madeIn,
				duration: durSecs,
				inputs: [],
				outputs: [{ ticker: tkr, amount: 1 }],
			});
		}
		return list.length > 0 ? list : FALLBACK_RECIPES;
	}, [staticData, data?.planets]);

	const getMatProps = useMemo(
		() => (ticker: string) => {
			const m = (staticData?.materials || []).find(
				(x: any) => (x.ticker || x.Ticker) === ticker,
			);
			return {
				weight: Number(m?.weight) || 0.5,
				volume: Number(m?.volume) || 0.5,
			};
		},
		[staticData],
	);

	const getCategory = useMemo(
		() => (tkr: string) => {
			const m = (staticData?.materials || []).find(
				(x: any) => (x.ticker || x.Ticker) === tkr,
			);
			return m?.category || m?.category_name || "other";
		},
		[staticData],
	);

	const evaluatedPlans = useMemo<EmpireEvaluatedPlan[]>(() => {
		if (!data?.plans?.length) return [];
		return data.plans.map((p) => {
			const pd = p.plan_data || {};
			const defaultPricing =
				pd.planDefaultPricing || p.empire_cx_settings || defaultPricingMode;
			const globalMatPrices = pd.globalMatPrices || {};
			const getPrice = (ticker: string) => {
				const mode = globalMatPrices[ticker] || defaultPricing;
				const rec = pricesMap[ticker];
				if (!rec) return 0;
				return mode === "corp" ? rec.corp : rec.market;
			};

			const activeData = {
				permitLevel: (pd.baseData as any)?.permitLevel ?? 1,
				platforms: (pd.baseData as any)?.platforms || [],
				infrastructure: (pd.baseData as any)?.infrastructure || [],
			};

			const planetMeta =
				planetById.get(p.planet_id) ||
				(p.planet_natural_id
					? planetById.get(p.planet_natural_id) ||
						planetById.get(p.planet_natural_id.toUpperCase())
					: undefined);
			const planRecipes = planetMeta?.resources?.length
				? [
						...buildPlanetExtractionRecipes(planetMeta.resources),
						...activeRecipes,
					]
				: activeRecipes;

			const normFaction = normalizeFactionName(pd.faction);
			const normCogc = pd.activeCogc
				? normalizeCogcProgram(pd.activeCogc) || null
				: null;
			const resolvedNeeds = pd.activeNeeds || {};

			const metrics = calculateBaseMetrics({
				activeData,
				activeBuildings,
				activeRecipes: planRecipes,
				activeNeeds: resolvedNeeds,
				experts: pd.experts || {},
				activeCogc: normCogc,
				planetFactor: pd.planetFactor ?? 100,
				getPrice,
				faction: normFaction,
				usedPermits: pd.usedPermits ?? 1,
				totalPermits: pd.totalPermits ?? 1,
				planetTelemetry: planetMeta || null,
				getMatProps,
			});

			const mult = Math.max(1, Math.round(Number(pd.planMultiplier) || 1));
			const scaledMaterialIO: Record<
				string,
				{ prod: number; cons: number; delta: number }
			> = {};
			Object.entries(metrics.materialIO || {}).forEach(
				([ticker, val]: [string, any]) => {
					const prod = (Number(val?.prod) || 0) * mult;
					const cons = (Number(val?.cons) || 0) * mult;
					scaledMaterialIO[ticker] = { prod, cons, delta: prod - cons };
				},
			);

			const wfCost =
				computeWorkforceDailyCost(metrics.workforce, resolvedNeeds, getPrice) *
				mult;
			const planRecord: any = {
				id: p.id,
				empire_id: p.empire_id || "public",
				empire_cx_settings: defaultPricing,
				empire_primary_station: cxCode,
				name: p.name,
				planet_id: p.planet_id,
				planet_natural_id: p.planet_natural_id,
				planet_name: p.planet_name,
				owner_accountid: p.owner_name,
				owner_name: p.owner_name,
				plan_data: pd,
				created_at: "",
				updated_at: "",
			};
			const quick = buildPlanMetricsSummary(planRecord);
			let wfDemand = 0;
			Object.values(metrics.workforce || {}).forEach((w: any) => {
				wfDemand += Number(w?.demand) || 0;
			});
			wfDemand *= mult;

			return {
				plan: planRecord,
				planet: planetMeta,
				materialIO: scaledMaterialIO,
				workforceCost: wfCost,
				workforceDemand: wfDemand,
				buildingCount: quick.buildingCount * mult,
				permitsUsed: pd.usedPermits ?? quick.permitsUsed,
				permitsTotal: pd.totalPermits ?? quick.permitsTotal,
				usedArea: (metrics.usedArea || 0) * mult,
				permitArea: (metrics.permitArea || 500) * mult,
				capEx: (metrics.totalCapEx || 0) * mult,
				dailyRepairCost: (metrics.dailyRepairCost || 0) * mult,
				dailyProfit: (metrics.totalDailyProfit || 0) * mult,
				grossDailyProfit: (metrics.grossDailyProfit || 0) * mult,
				totalWeightImport: (metrics.totalWeightImport || 0) * mult,
				totalWeightExport: (metrics.totalWeightExport || 0) * mult,
				totalVolumeImport: (metrics.totalVolumeImport || 0) * mult,
				totalVolumeExport: (metrics.totalVolumeExport || 0) * mult,
				faction: normFaction,
				cogc: normCogc,
			};
		});
	}, [
		data?.plans,
		defaultPricingMode,
		pricesMap,
		planetById,
		activeRecipes,
		activeBuildings,
		getMatProps,
		cxCode,
	]);

	const productionAnalysis = useMemo(
		() =>
			computeEmpireProductionAnalysis(
				evaluatedPlans,
				empireGetPrice,
				getMatProps,
			),
		[evaluatedPlans, empireGetPrice, getMatProps],
	);

	const supplyAnalysis = useMemo(
		() =>
			computeEmpireSupplyAnalysis(
				evaluatedPlans,
				planetById,
				null,
				getMatProps,
				empireGetPrice,
			),
		[evaluatedPlans, planetById, getMatProps, empireGetPrice],
	);

	const marketAnalysis = useMemo(
		() => computeEmpireMarketAnalysis(evaluatedPlans, empireGetPrice),
		[evaluatedPlans, empireGetPrice],
	);

	const totals = useMemo(() => {
		let profit = 0;
		let gross = 0;
		let capex = 0;
		let repair = 0;
		let buildings = 0;
		let wf = 0;
		let area = 0;
		let permitArea = 0;
		for (const e of evaluatedPlans) {
			profit += e.dailyProfit || 0;
			gross += e.grossDailyProfit || 0;
			capex += e.capEx || 0;
			repair += e.dailyRepairCost || 0;
			buildings += e.buildingCount || 0;
			wf += e.workforceDemand || 0;
			area += e.usedArea || 0;
			permitArea += e.permitArea || 0;
		}
		return { profit, gross, capex, repair, buildings, wf, area, permitArea };
	}, [evaluatedPlans]);

	const plansByPlanet = useMemo(() => {
		const map = new Map<string, EmpireEvaluatedPlan[]>();
		for (const ep of evaluatedPlans) {
			const key = ep.plan.planet_natural_id || ep.plan.planet_id || "Unknown";
			const list = map.get(key) || [];
			list.push(ep);
			map.set(key, list);
		}
		return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
	}, [evaluatedPlans]);

	const sectorGuides = Array.isArray(data?.sector?.guides)
		? data.sector.guides
		: [];
	const mergedGuide = useMemo(() => {
		if (sectorGuides.length === 0) return null;
		try {
			return mergeSectorBuildGuides(sectorGuides);
		} catch {
			return null;
		}
	}, [sectorGuides]);
	const guideLayers = useMemo(() => {
		if (!mergedGuide?.groups?.length) return [];
		return buildReverseDepthLayers(mergedGuide.groups);
	}, [mergedGuide]);
	const guideBuyCxTickers = useMemo(() => {
		const sourcing = data?.sector?.sourcing || {};
		const fromSourcing = Object.entries(sourcing)
			.filter(([, v]: [string, any]) => v?.mode === "cx")
			.map(([k]) => k.toUpperCase());
		const fromGuide = (mergedGuide?.buyList || [])
			.map((b: any) => String(b?.ticker || "").toUpperCase())
			.filter(Boolean);
		return Array.from(new Set([...fromGuide, ...fromSourcing]));
	}, [mergedGuide, data?.sector?.sourcing]);
	const hasGuide = guideLayers.length > 0;

	const guidePlannedByBldgTicker = useMemo(
		() =>
			summarizeSectorPlanned(
				evaluatedPlans.map((ep) => ep.plan),
				activeRecipes,
			).byBuildingTicker,
		[evaluatedPlans, activeRecipes],
	);

	const guideActualDailyByTicker = useMemo(() => {
		const map: Record<string, number> = {};
		for (const ep of evaluatedPlans) {
			for (const [tkr, io] of Object.entries(ep.materialIO || {})) {
				if ((io?.prod || 0) > 0) map[tkr] = (map[tkr] || 0) + io.prod;
			}
		}
		return map;
	}, [evaluatedPlans]);

	const guidePlansByTicker = useMemo(() => {
		const recipeById = new Map<string, any>();
		for (const r of activeRecipes) {
			if (r?.id) recipeById.set(String(r.id), r);
		}
		const map: Record<string, any[]> = {};
		for (const ep of evaluatedPlans) {
			const pd = ep.plan.plan_data || {};
			const mult = Math.max(1, Math.round(Number(pd.planMultiplier) || 1));
			const platforms = extractPlanPlatforms(pd);
			for (const pl of platforms) {
				const bt = String(pl?.buildingTicker || "")
					.trim()
					.toUpperCase();
				const amt = (Number(pl?.amount) || 1) * mult;
				if (!bt || amt <= 0) continue;
				const recList = Array.isArray(pl?.activeRecipes)
					? pl.activeRecipes
					: Array.isArray(pl?.recipes)
						? pl.recipes
						: [];
				for (const rc of recList) {
					const rid = typeof rc === "string" ? rc : rc?.recipeId || rc?.id;
					const rawOutTickers: string[] = [];
					const foundRec = rid ? recipeById.get(String(rid)) : null;
					if (foundRec?.outputs?.length) {
						for (const o of foundRec.outputs) {
							if (o?.ticker) rawOutTickers.push(String(o.ticker).toUpperCase());
						}
					} else if (
						typeof rid === "string" &&
						rid.toLowerCase().startsWith("ext-")
					) {
						rawOutTickers.push(rid.slice(4).toUpperCase());
					} else if (typeof rid === "string" && rid.startsWith("PLANET-EXT-")) {
						rawOutTickers.push(rid.split("-").slice(3).join("-").toUpperCase());
					}
					for (const outTkr of rawOutTickers) {
						if (!map[outTkr]) map[outTkr] = [];
						if (
							map[outTkr].some((x) => x.id === ep.plan.id && x.building === bt)
						)
							continue;
						map[outTkr].push({
							id: ep.plan.id,
							name: ep.plan.name,
							planetNaturalId: ep.plan.planet_natural_id,
							amount: amt,
							building: bt,
							inSector: true,
							ownerName: ep.plan.owner_name,
							isLiveSync: Boolean(pd.isLiveSync),
							isShared: true,
							isManualCoop: false,
						});
					}
				}
			}
		}
		return map;
	}, [evaluatedPlans, activeRecipes]);

	if (loading) {
		return (
			<Box
				sx={{
					minHeight: "100vh",
					display: "flex",
					alignItems: "center",
					justifyContent: "center",
					bgcolor: "#090915",
				}}
			>
				<CircularProgress />
			</Box>
		);
	}

	if (error || !data) {
		return (
			<Box
				sx={{
					minHeight: "100vh",
					p: 4,
					bgcolor: "#090915",
					display: "flex",
					alignItems: "center",
					justifyContent: "center",
				}}
			>
				<Alert severity="error" sx={{ maxWidth: 480 }}>
					{error || "Public sector not found."}
				</Alert>
			</Box>
		);
	}

	const { sector, empireName, plans } = data;
	const coop = sector.coopAssignments || [];
	const paybackDays = totals.profit > 0 ? totals.capex / totals.profit : null;
	const areaPct =
		totals.permitArea > 0
			? Math.round((totals.area / totals.permitArea) * 100)
			: 0;
	const sectorObj: EmpireSector = {
		id: sector.id,
		name: sector.name,
		color: sector.color,
		sourcing: sector.sourcing || {},
		guides: sector.guides || [],
		recipeOverrides: sector.recipeOverrides || {},
		plannedContracts: sector.plannedContracts || [],
	};
	const planSectorsMap = Object.fromEntries(
		plans.map((p) => [p.id, sector.id]),
	);
	const inputSourcingRules: Record<string, "produce" | "cx_buy"> = {};
	for (const [tkr, cfg] of Object.entries(sector.sourcing || {})) {
		if ((cfg as any)?.mode === "cx")
			inputSourcingRules[tkr.toUpperCase()] = "cx_buy";
	}

	return (
		<Box
			sx={{
				height: "100vh",
				bgcolor: "#090915",
				color: "#e2e8f0",
				display: "flex",
				flexDirection: { xs: "column", md: "row" },
				overflow: "hidden",
			}}
		>
			{/* Left Sidebar (matches Base Planner sidebar, sector-scoped) */}
			<Box
				sx={{
					width: { xs: "100%", md: 280 },
					flexShrink: 0,
					borderRight: { md: "1px solid rgba(255,255,255,0.08)" },
					borderBottom: { xs: "1px solid rgba(255,255,255,0.08)", md: "none" },
					bgcolor: "rgba(12, 12, 26, 0.92)",
					p: 1.5,
					display: "flex",
					flexDirection: "column",
					gap: 1.25,
					overflowY: "auto",
				}}
			>
				<Box
					sx={{ borderLeft: `3px solid ${sector.color || "#8b7cf6"}`, pl: 1 }}
				>
					<Typography variant="subtitle1" fontWeight={800} noWrap>
						{sector.name}
					</Typography>
					<Typography variant="caption" color="text.secondary" display="block">
						{empireName} · {cxCode} · {defaultPricingMode.toUpperCase()}
					</Typography>
					<Stack direction="row" spacing={0.5} sx={{ mt: 0.5 }} flexWrap="wrap">
						<Chip
							size="small"
							label="View Only"
							color="info"
							variant="outlined"
							sx={{ height: 18, fontSize: "0.62rem" }}
						/>
						{sector.anonymized && (
							<Chip
								size="small"
								label="Anonymized"
								color="warning"
								variant="outlined"
								sx={{ height: 18, fontSize: "0.62rem" }}
							/>
						)}
						{sector.hideLive && (
							<Chip
								size="small"
								label="Snapshot"
								color="secondary"
								variant="outlined"
								sx={{ height: 18, fontSize: "0.62rem" }}
							/>
						)}
					</Stack>
				</Box>

				<Typography
					variant="caption"
					sx={{ fontWeight: 800, color: "text.secondary", letterSpacing: 0.5 }}
				>
					PLANS ({plans.length})
				</Typography>

				<Stack spacing={0.75}>
					{plansByPlanet.map(([planetCode, list]) => {
						const planetProfit = list.reduce(
							(s, e) => s + (e.dailyProfit || 0),
							0,
						);
						return (
							<Paper
								key={planetCode}
								variant="outlined"
								sx={{ p: 0.9, bgcolor: "rgba(255,255,255,0.03)" }}
							>
								<Box
									sx={{
										display: "flex",
										justifyContent: "space-between",
										alignItems: "center",
									}}
								>
									<Typography
										sx={{
											fontSize: "0.74rem",
											fontWeight: 800,
											color: "#e2e8f0",
										}}
									>
										{planetCode} ({list.length})
									</Typography>
									<Typography
										sx={{
											fontSize: "0.68rem",
											fontWeight: 800,
											color: planetProfit >= 0 ? "#4ade80" : "#f87171",
										}}
									>
										{planetProfit >= 0 ? "+" : "-"}
										{formatCurrency(Math.abs(planetProfit))}/d
									</Typography>
								</Box>
								<Stack spacing={0.35} sx={{ mt: 0.4 }}>
									{list.map((ep) => (
										<Box
											key={ep.plan.id}
											onClick={() => setSnapshotPlanId(ep.plan.id)}
											sx={{
												display: "flex",
												justifyContent: "space-between",
												alignItems: "center",
												gap: 0.5,
												cursor: "pointer",
												px: 0.4,
												py: 0.2,
												borderRadius: 0.75,
												"&:hover": { bgcolor: "rgba(255,255,255,0.06)" },
											}}
										>
											<Stack
												direction="row"
												spacing={0.5}
												alignItems="center"
												sx={{ minWidth: 0 }}
											>
												<Typography
													sx={{
														fontSize: "0.68rem",
														color: "#93c5fd",
														fontWeight: 700,
													}}
													noWrap
												>
													{ep.plan.owner_name}
												</Typography>
												{Boolean(ep.plan.plan_data?.isLiveSync) && (
													<Chip
														size="small"
														label="LIVE"
														sx={{
															height: 15,
															fontSize: "0.56rem",
															fontWeight: 800,
															bgcolor: "rgba(34,197,94,0.18)",
															color: "#4ade80",
															"& .MuiChip-label": { px: 0.45 },
														}}
													/>
												)}
											</Stack>
											<Typography
												sx={{
													fontSize: "0.64rem",
													fontWeight: 700,
													color: ep.dailyProfit >= 0 ? "#86efac" : "#fca5a5",
												}}
											>
												{ep.dailyProfit >= 0 ? "+" : "-"}
												{formatCurrency(Math.abs(ep.dailyProfit))}/d
											</Typography>
										</Box>
									))}
								</Stack>
							</Paper>
						);
					})}
				</Stack>
			</Box>

			{/* Main Content Area — Reuses real Base Planner KPIs & Tabs in read-only mode */}
			<Box
				sx={{
					flex: 1,
					minWidth: 0,
					minHeight: 0,
					p: { xs: 1.5, md: 2 },
					display: "flex",
					flexDirection: "column",
					gap: 1.25,
				}}
			>
				{/* Top 3 KPI Cards */}
				<Box
					sx={{
						display: "grid",
						gridTemplateColumns: { xs: "1fr", sm: "repeat(3, 1fr)" },
						gap: 1.25,
						flexShrink: 0,
					}}
				>
					<Card
						variant="outlined"
						sx={{ p: 1.35, bgcolor: "rgba(14, 14, 30, 0.8)" }}
					>
						<Typography
							variant="caption"
							color="text.secondary"
							sx={{ fontWeight: 800, letterSpacing: 0.4 }}
						>
							DAILY FINANCIAL
						</Typography>
						<Typography
							variant="h5"
							fontWeight={800}
							sx={{ color: totals.profit >= 0 ? "#4ade80" : "#f87171" }}
						>
							{totals.profit >= 0 ? "+" : "-"}
							{formatCurrency(Math.abs(totals.profit))}/d
						</Typography>
						<Typography variant="caption" color="text.secondary">
							Gross {formatCurrency(totals.gross)}/d · Repair -
							{formatCurrency(totals.repair)}/d
						</Typography>
					</Card>

					<Card
						variant="outlined"
						sx={{ p: 1.35, bgcolor: "rgba(14, 14, 30, 0.8)" }}
					>
						<Typography
							variant="caption"
							color="text.secondary"
							sx={{ fontWeight: 800, letterSpacing: 0.4 }}
						>
							TOTAL CAPEX
						</Typography>
						<Typography variant="h5" fontWeight={800}>
							{formatCurrency(totals.capex)}
						</Typography>
						<Typography variant="caption" color="text.secondary">
							{paybackDays ? `Payback ${paybackDays.toFixed(1)}d` : "Payback —"}{" "}
							· {plans.length} bases
						</Typography>
					</Card>

					<Card
						variant="outlined"
						sx={{ p: 1.35, bgcolor: "rgba(14, 14, 30, 0.8)" }}
					>
						<Typography
							variant="caption"
							color="text.secondary"
							sx={{ fontWeight: 800, letterSpacing: 0.4 }}
						>
							BUILDINGS / WORKFORCE
						</Typography>
						<Typography variant="h5" fontWeight={800}>
							{totals.buildings.toLocaleString()} / {totals.wf.toLocaleString()}
						</Typography>
						<Typography variant="caption" color="text.secondary">
							Area {totals.area.toLocaleString()} /{" "}
							{totals.permitArea.toLocaleString()} ({areaPct}%)
						</Typography>
					</Card>
				</Box>

				{/* Tabs */}
				<Tabs
					value={tab}
					onChange={(_, v) => setTab(v)}
					centered
					sx={{
						minHeight: 36,
						flexShrink: 0,
						borderBottom: "1px solid rgba(255,255,255,0.08)",
						"& .MuiTab-root": {
							minHeight: 36,
							fontSize: "0.78rem",
							fontWeight: 700,
						},
					}}
				>
					<Tab
						value="production"
						label={`Material Summary (${productionAnalysis.materials.length})`}
					/>
					<Tab value="chainGraph" label="Chain Graph" />
					{hasGuide && <Tab value="chainGuide" label="Chain Guide" />}
					<Tab value="market" label="Market Analysis" />
					<Tab value="plans" label={`Plans (${plans.length})`} />
				</Tabs>

				<Box
					sx={{
						flex: 1,
						minHeight: 0,
						overflowY:
							tab === "production" ||
							tab === "chainGraph" ||
							tab === "chainGuide"
								? "hidden"
								: "auto",
						display: "flex",
						flexDirection: "column",
					}}
				>
					{tab === "production" && (
						<EmpireProductionTab
							analysis={productionAnalysis}
							dailyRepairCost={totals.repair}
							getCategory={getCategory}
						/>
					)}
					{tab === "chainGraph" && (
						<EmpireChainGraph
							empireId={`public-${sector.id}`}
							empireName={sector.name}
							primaryExchange={cxCode}
							canIncludeMembers={false}
							hasEmpireMembers={false}
							evaluatedPlans={evaluatedPlans}
							internalRoutes={supplyAnalysis.routes}
							getMatProps={getMatProps}
							getPrice={empireGetPrice}
							recipes={activeRecipes}
							buildings={activeBuildings}
							inputSourcingRules={inputSourcingRules}
							sectors={[sectorObj]}
							planSectors={planSectorsMap}
							initialNodePositions={sector.nodePositions}
							skipExternalFlows
						/>
					)}
					{tab === "chainGuide" && hasGuide && (
						<Box
							sx={{
								flex: 1,
								minHeight: 500,
								borderRadius: 1.5,
								overflow: "hidden",
								border: "1px solid rgba(123,104,238,0.22)",
								bgcolor: "#0b0e1a",
								display: "flex",
								flexDirection: "column",
							}}
						>
							<SectorGuideChainMap
								layers={guideLayers}
								plannedByBuildingTicker={guidePlannedByBldgTicker}
								actualDailyByTicker={guideActualDailyByTicker}
								buyCxTickers={guideBuyCxTickers}
								sourcingByTicker={sector.sourcing || {}}
								cxLiquidityByTicker={cxLiquidityByTicker}
								recipes={activeRecipes}
								selectedRecipeByTicker={sector.recipeOverrides || {}}
								coopAssignments={coop as any}
								plansByTicker={guidePlansByTicker}
								onOpenPlan={(planId) => setSnapshotPlanId(planId)}
							/>
						</Box>
					)}
					{tab === "market" && (
						<EmpireMarketTab
							cxCode={cxCode}
							pricingMode={defaultPricingMode}
							analysis={marketAnalysis}
						/>
					)}
					{tab === "plans" && (
						<Stack spacing={1.25}>
							<Box
								sx={{
									display: "grid",
									gridTemplateColumns: {
										xs: "1fr",
										sm: "repeat(2, 1fr)",
										lg: "repeat(3, 1fr)",
									},
									gap: 1.25,
								}}
							>
								{evaluatedPlans.map((ep) => (
									<Paper
										key={ep.plan.id}
										variant="outlined"
										onClick={() => setSnapshotPlanId(ep.plan.id)}
										sx={{
											p: 1.5,
											bgcolor: "rgba(14, 14, 30, 0.78)",
											cursor: "pointer",
											"&:hover": { borderColor: "rgba(139,124,246,0.55)" },
										}}
									>
										<Stack
											direction="row"
											spacing={1}
											alignItems="center"
											justifyContent="space-between"
										>
											<Typography variant="body2" fontWeight={800} noWrap>
												{ep.plan.name}
											</Typography>
											<Typography
												variant="caption"
												fontWeight={800}
												sx={{
													color: ep.dailyProfit >= 0 ? "#4ade80" : "#f87171",
												}}
											>
												{ep.dailyProfit >= 0 ? "+" : "-"}
												{formatCurrency(Math.abs(ep.dailyProfit))}/d
											</Typography>
										</Stack>
										<Typography
											variant="caption"
											color="text.secondary"
											display="block"
										>
											{ep.plan.planet_natural_id}
											{ep.plan.planet_name &&
											ep.plan.planet_name !== ep.plan.planet_natural_id
												? ` (${ep.plan.planet_name})`
												: ""}
										</Typography>
										<Typography
											variant="caption"
											sx={{ color: "#93c5fd", fontWeight: 700 }}
										>
											{ep.plan.owner_name}
										</Typography>
									</Paper>
								))}
							</Box>
							{coop.length > 0 && (
								<Stack spacing={0.75}>
									<Typography variant="subtitle2" fontWeight={800}>
										Assignments ({coop.length})
									</Typography>
									{coop.map((c) => (
										<Paper
											key={c.id}
											variant="outlined"
											sx={{
												px: 1.5,
												py: 0.9,
												bgcolor: "rgba(14,14,30,0.78)",
												display: "flex",
												alignItems: "center",
												justifyContent: "space-between",
												gap: 1,
											}}
										>
											<Stack direction="row" spacing={1} alignItems="center">
												<Box
													sx={{
														transform: "scale(0.72)",
														transformOrigin: "left center",
														mr: -1,
													}}
												>
													<MaterialBadge ticker={c.ticker} />
												</Box>
												<Typography variant="body2" fontWeight={700}>
													{c.playerName}
												</Typography>
												<Typography variant="caption" color="text.secondary">
													{c.amount}× {c.building}
												</Typography>
											</Stack>
											<Typography variant="caption" color="text.secondary">
												{c.mode.toUpperCase()}
											</Typography>
										</Paper>
									))}
								</Stack>
							)}
						</Stack>
					)}
				</Box>
			</Box>

			{/* Real read-only BaseManager view (same as public base plan share, no WebSocket) */}
			{(() => {
				const snap = snapshotPlanId
					? evaluatedPlans.find((e) => e.plan.id === snapshotPlanId) || null
					: null;
				if (!snap) return null;
				const pd = snap.plan.plan_data || {};
				const bd = pd.baseData || {};
				const assignedUser: any = {
					id: snap.plan.id,
					displayName: snap.plan.owner_name || "Planner",
					baseData: {
						status: "manual",
						permitLevel: bd.permitLevel ?? 1,
						platforms: Array.isArray(bd.platforms) ? bd.platforms : [],
						infrastructure: Array.isArray(bd.infrastructure)
							? bd.infrastructure
							: [],
						orderQueue: Array.isArray(bd.orderQueue) ? bd.orderQueue : [],
						storage: Array.isArray(bd.storage) ? bd.storage : [],
					},
					activeNeeds: pd.activeNeeds || {},
					experts: pd.experts || {},
					planetFactor: pd.planetFactor ?? 100,
					activeCogc: pd.activeCogc
						? normalizeCogcProgram(pd.activeCogc) || null
						: null,
					faction: normalizeFactionName(pd.faction),
					usedPermits: pd.usedPermits ?? 1,
					totalPermits: pd.totalPermits ?? 1,
					planDefaultPricing: pd.planDefaultPricing || defaultPricingMode,
					globalMatPrices: pd.globalMatPrices || {},
					ioDisplayMode: pd.ioDisplayMode || "profit",
				};
				const planetDisplayName =
					snap.plan.planet_name &&
					snap.plan.planet_name !== snap.plan.planet_natural_id
						? `${snap.plan.planet_natural_id} (${snap.plan.planet_name})`
						: snap.plan.planet_natural_id || snap.plan.planet_id;
				const planetEnvTags = snap.planet
					? getPlanetEnvironmentTags(snap.planet)
					: [];
				return (
					<Box
						sx={{
							position: "fixed",
							inset: 0,
							zIndex: 1300,
							bgcolor: "#090915",
							overflow: "auto",
							display: "flex",
							flexDirection: "column",
						}}
					>
						<BaseManager
							user={assignedUser}
							onUpdateUser={() => {}}
							currentUserId={null}
							isGroupOwner={false}
							planetName={planetDisplayName}
							staticData={staticData}
							standalone
							planName={snap.plan.name}
							cx={cxCode}
							readOnly
							effectiveRole="viewer"
							planetEnvTags={planetEnvTags}
							planetResources={snap.planet?.resources}
							planetTelemetry={snap.planet || null}
							planKey={`public-snap:${snap.plan.id}`}
							onClose={() => setSnapshotPlanId(null)}
						/>
					</Box>
				);
			})()}
		</Box>
	);
};

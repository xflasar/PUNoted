import {
	EXPERT_BONUS,
	FACTION_BONUSES,
	LUXURY_MULTIPLIERS,
	WORKER_NEEDS,
	WORKER_CONSUMPTION_PER_100,
	PERMIT_AREAS,
	STORAGE_BUILDING_CAPACITIES,
} from "./constants";
import type { EngineParams, EfficiencyBreakdown } from "./types";

/**
 * Formats a numeric value into a compact currency string (e.g., 1.5K, 2M).
 *
 * @param val - The numeric value to format.
 * @returns A formatted string representing the currency.
 */
export const formatCurrency = (val: number): string =>
	new Intl.NumberFormat("en-US", {
		notation: "compact",
		maximumFractionDigits: 1,
	}).format(val);

/**
 * Converts a duration in seconds into a human-readable string (e.g., '1d 2h 30m').
 *
 * @param seconds - The total duration in seconds.
 * @returns A formatted string representing the duration.
 */
export const formatDuration = (seconds: number): string => {
	const d = Math.floor(seconds / 86400);
	const h = Math.floor((seconds % 86400) / 3600);
	const m = Math.floor((seconds % 3600) / 60);
	const parts = [];
	if (d > 0) parts.push(`${d}d`);
	if (h > 0) parts.push(`${h}h`);
	if (m > 0) parts.push(`${m}m`);
	return parts.length > 0 ? parts.join(" ") : `${Math.floor(seconds)}s`;
};

/**
 * Normalizes a worker name by capitalizing the first letter and lowercasing the rest.
 *
 * @param w - The raw worker name.
 * @returns The normalized worker name.
 */
const normalizeWorker = (w: string): string =>
	w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();

/**
 * Core engine function that calculates all relevant metrics for a player's base.
 * This includes area usage, required materials for construction (CapEx),
 * workforce supply/demand and efficiencies, material inputs/outputs over a 24h period,
 * and overall profitability.
 *
 * @param params - The input parameters containing the base state and global modifiers.
 * @returns A comprehensive object containing the calculated base metrics.
 */
export const calculateBaseMetrics = (params: EngineParams) => {
	const {
		activeData,
		activeBuildings,
		activeRecipes,
		activeNeeds,
		experts,
		activeCogc,
		planetFactor,
		getPrice,
		faction = "no faction",
		usedPermits = 1,
		totalPermits = 1,
		planetTelemetry = null,
		getMatProps,
	} = params;

	const permitArea = PERMIT_AREAS[Number(activeData.permitLevel)] || 500;
	let usedArea = 25;
	let storageMaxWeight = 1500,
		storageMaxVolume = 1500,
		totalCapEx = 0; // Default 1500/1500

	const workforce: Record<string, any> = {
		Pioneer: { demand: 0, supply: 0, open: 0, efficiency: 0 },
		Settler: { demand: 0, supply: 0, open: 0, efficiency: 0 },
		Technician: { demand: 0, supply: 0, open: 0, efficiency: 0 },
		Engineer: { demand: 0, supply: 0, open: 0, efficiency: 0 },
		Scientist: { demand: 0, supply: 0, open: 0, efficiency: 0 },
	};

	const buildMaterials: Record<string, number> = {};

	/**
	 * Helper to accumulate building materials for a given ticker and count.
	 */
	const addBuildReq = (ticker: string, count: number) => {
		const bInfo = activeBuildings.find((b) => b.ticker === ticker);
		if (bInfo?.buildReq)
			bInfo.buildReq.forEach((req: any) => {
				buildMaterials[req.ticker] =
					(buildMaterials[req.ticker] || 0) + Number(req.amount) * count;
			});
	};

	// Calculate area, build materials, and worker demand for production platforms
	activeData.platforms.forEach((p: any) => {
		const b = activeBuildings.find((mb) => mb.ticker === p.buildingTicker);
		const amount = Number(p.amount) || 1;
		if (b) {
			usedArea += Number(b.area) * amount;
			addBuildReq(b.ticker, amount);
			if (b.workers)
				Object.keys(b.workers).forEach(
					(w) =>
						(workforce[normalizeWorker(w)].demand +=
							Number((b.workers as any)[w]) * amount),
				);
		}
	});

	// Calculate area, build materials, and worker supply/storage for infrastructure
	activeData.infrastructure.forEach((i: any) => {
		const b = activeBuildings.find((mb) => mb.ticker === i.buildingTicker);
		const amount = Number(i.amount) || 1;
		if (b) {
			usedArea += Number(b.area) * amount;
			addBuildReq(b.ticker, amount);
			if (b.supply)
				Object.keys(b.supply).forEach(
					(w) =>
						(workforce[normalizeWorker(w)].supply +=
							Number((b.supply as any)[w]) * amount),
				);
			const cap =
				STORAGE_BUILDING_CAPACITIES[String(b.ticker || "").toUpperCase()];
			const addW = cap?.weight ?? Number(b.storageWeight) ?? 0;
			const addV = cap?.volume ?? Number(b.storageVolume) ?? 0;
			if (addW > 0) storageMaxWeight += addW * amount;
			if (addV > 0) storageMaxVolume += addV * amount;
		}
	});

	// Add planetary environment construction materials (MCG/AEF/INS/TSH/SEA/HSE/MGC/BL) when planet telemetry is present
	const totalBuildingsPlaced =
		(activeData.platforms || []).reduce(
			(acc: number, p: any) => acc + (Number(p.amount) || 1),
			0,
		) +
		(activeData.infrastructure || []).reduce(
			(acc: number, i: any) => acc + (Number(i.amount) || 1),
			0,
		);
	if (planetTelemetry && totalBuildingsPlaced > 0) {
		const buildingStructures = totalBuildingsPlaced + 1; // +1 for Core Module (CM)
		if (planetTelemetry.surface === false) {
			buildMaterials.AEF = (buildMaterials.AEF || 0) + Math.ceil(usedArea / 3);
		} else {
			buildMaterials.MCG = (buildMaterials.MCG || 0) + usedArea * 4;
		}
		if (
			planetTelemetry.temperature !== null &&
			planetTelemetry.temperature !== undefined
		) {
			if (planetTelemetry.temperature < -25) {
				buildMaterials.INS = (buildMaterials.INS || 0) + usedArea * 10;
			} else if (planetTelemetry.temperature > 75) {
				buildMaterials.TSH = (buildMaterials.TSH || 0) + buildingStructures;
			}
		}
		if (
			planetTelemetry.pressure !== null &&
			planetTelemetry.pressure !== undefined
		) {
			if (planetTelemetry.pressure < 0.25) {
				buildMaterials.SEA = (buildMaterials.SEA || 0) + usedArea;
			} else if (planetTelemetry.pressure > 2.0) {
				buildMaterials.HSE = (buildMaterials.HSE || 0) + buildingStructures;
			}
		}
		if (
			planetTelemetry.gravity !== null &&
			planetTelemetry.gravity !== undefined
		) {
			if (planetTelemetry.gravity < 0.25) {
				buildMaterials.MGC = (buildMaterials.MGC || 0) + buildingStructures;
			} else if (planetTelemetry.gravity > 2.5) {
				buildMaterials.BL = (buildMaterials.BL || 0) + buildingStructures;
			}
		}
	}

	// Calculate total capital expenditure based on current material prices
	Object.entries(buildMaterials).forEach(
		([ticker, amt]) => (totalCapEx += amt * getPrice(ticker)),
	);

	// Determine workforce efficiency based on housing coverage and satisfied luxuries
	Object.keys(workforce).forEach((w) => {
		const wf = workforce[w];
		wf.open = Math.max(0, wf.supply - wf.demand);
		const needs = WORKER_NEEDS[w];
		let luxMult = 1.0;
		if (needs) {
			let activeLux = 0;
			needs.luxuries.forEach((l) => {
				if (activeNeeds[w]?.[l]) activeLux++;
			});
			const multiplierTable = LUXURY_MULTIPLIERS[needs.luxuries.length];
			luxMult = multiplierTable ? multiplierTable[activeLux] : 1.0;
		}
		const housingCoverage =
			wf.demand > 0 ? Math.min(1, wf.supply / wf.demand) : 1.0;
		wf.efficiency = luxMult * housingCoverage * 100;
	});

	const materialIO: Record<string, any> = {};
	const platformEfficiencies: Record<string, EfficiencyBreakdown> = {};
	const platformBuildingQueues: Record<string, any[]> = {};
	const platformActiveRecipes: Record<string, any[]> = {};

	const activeFactionLower = String(faction).toLowerCase().trim();
	const safeTotalPermits = Math.max(1, Number(totalPermits));
	// Modifier scales faction bonuses based on available vs used permits
	const permitModifier = -2 * (Number(usedPermits) / safeTotalPermits) + 3;

	// Calculate per-platform efficiencies and material input/output rates
	activeData.platforms.forEach((p: any) => {
		const bInfo = activeBuildings.find((mb) => mb.ticker === p.buildingTicker);
		const bCategory = bInfo?.category || "Unknown";
		const platformAmount = Number(p.amount) || 1;

		let buildingWorkforceEff = 100;
		if (bInfo?.workers) {
			Object.keys(bInfo.workers).forEach((w) => {
				const eff = workforce[normalizeWorker(w)]?.efficiency ?? 100;
				if (eff < buildingWorkforceEff) buildingWorkforceEff = eff; // Bottlenecked by lowest efficiency worker
			});
		}

		const bCategoryLower = String(bCategory)
			.toLowerCase()
			.replace(/_/g, " ")
			.trim();
		const activeCogcLower = activeCogc
			? String(activeCogc).toLowerCase().replace(/_/g, " ").trim()
			: "";

		const expCategoryKey = Object.keys(experts).find(
			(k) =>
				String(k).toLowerCase().replace(/_/g, " ").trim() === bCategoryLower,
		);
		const expCount = expCategoryKey ? experts[expCategoryKey] : 0;
		const expertBonus = EXPERT_BONUS[expCount] || 0;

		const cogcBonus =
			activeCogcLower === bCategoryLower && activeCogcLower !== "" ? 1.25 : 1.0;

		const baseFactionBonus =
			FACTION_BONUSES[activeFactionLower]?.[bCategoryLower] || 0;
		const factionBonus = baseFactionBonus * permitModifier;

		const resourceFactor = (Number(planetFactor) || 100) / 100;

		const totalEfficiency =
			(buildingWorkforceEff / 100) *
			(1 + expertBonus) *
			cogcBonus *
			(1 + factionBonus) *
			resourceFactor;

		platformEfficiencies[p.id] = {
			workforce: buildingWorkforceEff,
			expert: expertBonus * 100,
			faction: factionBonus * 100,
			cogc: cogcBonus,
			planet: resourceFactor * 100,
			total: totalEfficiency * 100,
		};

		// Adjust recipe durations based on calculated platform efficiency
		const bRecipes = (p.activeRecipes || [])
			.map((id: string) => {
				let baseRecipe = activeRecipes.find((r) => r.id === id);
				// Remap synthetic DB extraction IDs ("ext-TIO") -> planet-specific "PLANET-EXT-EXT-TIO" for BaseManager!
				if (
					!baseRecipe &&
					typeof id === "string" &&
					id.toLowerCase().startsWith("ext-")
				) {
					const rawTkr = id.slice(4).trim().toUpperCase();
					const bTicker = String(p.buildingTicker || "")
						.trim()
						.toUpperCase();
					baseRecipe =
						activeRecipes.find(
							(r) =>
								r.id === `PLANET-EXT-${bTicker}-${rawTkr}` ||
								(String(r.id || "").startsWith("PLANET-EXT-") &&
									String(r.madeIn || "").toUpperCase() === bTicker &&
									Array.isArray(r.outputs) &&
									r.outputs.some(
										(o: any) =>
											String(o?.ticker || "").toUpperCase() === rawTkr,
									)),
						) || undefined;
				}
				if (!baseRecipe) return null;
				return {
					...baseRecipe,
					duration:
						Number(baseRecipe.duration) / Math.max(0.0001, totalEfficiency),
				};
			})
			.filter(Boolean);

		platformActiveRecipes[p.id] = bRecipes;

		// Distribute recipes evenly across the amount of identical platforms
		const bOrders: any[] = Array(platformAmount).fill(null);
		if (bRecipes.length > 0) {
			for (let i = 0; i < platformAmount; i++) {
				bOrders[i] = bRecipes[i % bRecipes.length];
			}
		}
		platformBuildingQueues[p.id] = bOrders;

		// Tally material consumption and production over a 24h cycle
		if (bRecipes.length > 0 && totalEfficiency > 0) {
			let totalQueueDurationActual = 0;
			bRecipes.forEach(
				(r: any) => (totalQueueDurationActual += Number(r.duration) || 1),
			);

			const loopsPerDay = (86400 * platformAmount) / totalQueueDurationActual;

			bRecipes.forEach((recipe: any) => {
				recipe.inputs?.forEach((input: any) => {
					const inputAmt = Number(input.amount) || 0;
					if (!materialIO[input.ticker])
						materialIO[input.ticker] = { prod: 0, cons: 0, delta: 0 };
					materialIO[input.ticker].cons += inputAmt * loopsPerDay;
					materialIO[input.ticker].delta -= inputAmt * loopsPerDay;
				});
				recipe.outputs?.forEach((output: any) => {
					const outputAmt = Number(output.amount) || 0;
					if (!materialIO[output.ticker])
						materialIO[output.ticker] = { prod: 0, cons: 0, delta: 0 };
					materialIO[output.ticker].prod += outputAmt * loopsPerDay;
					materialIO[output.ticker].delta += outputAmt * loopsPerDay;
				});
			});
		}
	});

	// Add daily workforce consumables (essentials + enabled luxuries) per 100 staffed workers
	Object.entries(workforce).forEach(([w, wfData]: [string, any]) => {
		const activeWorkers = Math.min(
			Number(wfData.demand) || 0,
			Number(wfData.supply) || 0,
		);
		if (activeWorkers <= 0) return;
		const scale = activeWorkers / 100;
		const rates = WORKER_CONSUMPTION_PER_100[w] || {};
		const needs = WORKER_NEEDS[w];
		if (!needs) return;

		needs.essentials.forEach((ticker) => {
			const amt = (rates[ticker] || 0) * scale;
			if (amt <= 0) return;
			if (!materialIO[ticker])
				materialIO[ticker] = { prod: 0, cons: 0, delta: 0 };
			materialIO[ticker].cons += amt;
			materialIO[ticker].delta -= amt;
		});

		needs.luxuries.forEach((ticker) => {
			if (!activeNeeds[w]?.[ticker]) return;
			const amt = (rates[ticker] || 0) * scale;
			if (amt <= 0) return;
			if (!materialIO[ticker])
				materialIO[ticker] = { prod: 0, cons: 0, delta: 0 };
			materialIO[ticker].cons += amt;
			materialIO[ticker].delta -= amt;
		});
	});

	// Calculate aggregated profit and freight volumes
	let grossDailyProfit = 0,
		totalWeightImport = 0,
		totalWeightExport = 0,
		totalVolumeImport = 0,
		totalVolumeExport = 0;
	Object.entries(materialIO).forEach(([ticker, m]) => {
		const rawDelta = Number(m.delta);
		const matProps = getMatProps
			? getMatProps(ticker)
			: { weight: 0.5, volume: 0.5 };
		const weightUnit = Number(matProps?.weight) || 0.5;
		const volumeUnit = Number(matProps?.volume) || 0.5;
		grossDailyProfit += rawDelta * getPrice(ticker);
		if (rawDelta < 0) {
			totalWeightImport += Math.abs(rawDelta) * weightUnit;
			totalVolumeImport += Math.abs(rawDelta) * volumeUnit;
		} else {
			totalWeightExport += rawDelta * weightUnit;
			totalVolumeExport += rawDelta * volumeUnit;
		}
	});
	const dailyRepairCost = totalCapEx > 0 ? totalCapEx / 180 : 0;
	const totalDailyProfit = grossDailyProfit - dailyRepairCost;

	const allUniqueMaterials = Array.from(
		new Set([...Object.keys(materialIO), ...Object.keys(buildMaterials)]),
	).sort();

	return {
		usedArea,
		permitArea,
		storageMaxWeight,
		storageMaxVolume,
		totalCapEx,
		dailyRepairCost,
		grossDailyProfit,
		workforce,
		materialIO,
		platformEfficiencies,
		platformBuildingQueues,
		buildMaterials,
		totalWeightImport,
		totalWeightExport,
		totalVolumeImport,
		totalVolumeExport,
		totalDailyProfit,
		allUniqueMaterials,
		platformActiveRecipes,
	};
};

/**
 * Result structure for the node production aggregation calculation.
 */
export interface NodeAggregationResult {
	/** The material ticker being aggregated */
	targetTicker: string;
	/** Total gross output of the material across all users */
	totalOutput: number;
	/** Total gross consumption of the material across all users */
	totalConsumption: number;
	/** Net flow of the material (positive means surplus, negative means deficit) */
	netFlow: number;
	/** Combined daily required inputs to produce the target material */
	aggregatedInputs: Record<string, number>;
	/** Combined daily byproducts generated alongside the target material */
	byproducts: Record<string, number>;
	/** Number of users actively producing or consuming the target material */
	activeProducers: number;
	/** Detailed breakdown of production per user */
	userProd: any[];
}

/**
 * Aggregates production data across multiple users in a node for a specific target material.
 * Analyzes recipes to determine total inputs required and total byproducts generated.
 *
 * @param users - Array of users belonging to the node.
 * @param targetTicker - The material ticker to analyze.
 * @param staticData - Game static data containing materials and recipes.
 * @param getPrice - Function to get the price of a material.
 * @returns NodeAggregationResult detailing the aggregate production metrics.
 */
export const aggregateNodeProduction = (
	users: any[],
	targetTicker: string,
	staticData: any,
	getPrice: (ticker: string) => number,
): NodeAggregationResult => {
	const result = {
		targetTicker: targetTicker.toUpperCase(),
		totalOutput: 0,
		totalConsumption: 0,
		netFlow: 0,
		aggregatedInputs: {} as Record<string, number>,
		byproducts: {} as Record<string, number>,
		activeProducers: 0,
		userProd: [] as any[],
	};

	if (!users || users.length === 0 || !staticData) return result;

	// Flatten static recipes for easier lookup
	const activeRecipes: any[] = [];
	staticData.materials?.forEach((m: any) => {
		m.inputRecipes?.forEach((r: any) => {
			const actualOutputs =
				r.outputs?.length > 0 ? r.outputs : [{ ticker: m.ticker, amount: 1 }];
			activeRecipes.push({
				id: r.processid || r.id,
				duration: r.durationmillis ? r.durationmillis / 1000 : 0,
				madeIn: r.madeIn,
				ticker: m.ticker,
				inputs: r.inputs || [],
				outputs: actualOutputs,
			});
		});
	});

	// Iterate over each user and calculate their base metrics
	users.forEach((user) => {
		if (
			!user.baseData ||
			user.baseData.status === "uninitialized" ||
			!user.baseData.platforms
		) {
			result.userProd.push({
				username: user.displayName || user.username,
				isRegistered: user.isRegistered,
				prod: 0,
				cons: 0,
				net: 0,
			});
			return;
		}

		const metrics = calculateBaseMetrics({
			activeData: user.baseData,
			activeBuildings: staticData.buildings || [],
			activeRecipes: activeRecipes,
			activeWorkerNeeds: staticData.needs || {},
			activeNeeds: user.activeNeeds || {},
			experts: user.experts || {},
			activeCogc: user.activeCogc || null,
			planetFactor: user.planetFactor !== undefined ? user.planetFactor : 100,
			getPrice,
			faction: user.faction || "No faction",
			usedPermits: user.usedPermits || 1,
			totalPermits: user.totalPermits || 1,
		});

		const io = metrics.materialIO || {};
		const targetIO = io[result.targetTicker] || { prod: 0, cons: 0, delta: 0 };

		const userProd = targetIO.prod || 0;
		const userCons = targetIO.cons || 0;
		let userIsProducingTarget = false;

		if (userProd > 0 || userCons > 0) {
			result.totalOutput += userProd;
			result.totalConsumption += userCons;
		}

		// Analyze specific platform recipes to identify input/byproduct ratios
		user.baseData.platforms.forEach((p: any) => {
			const recipesOnPlatform = metrics.platformActiveRecipes[p.id] || [];
			const targetRecipes = recipesOnPlatform.filter((r: any) =>
				r.outputs?.some(
					(out: any) =>
						String(out.ticker).toUpperCase() === result.targetTicker,
				),
			);

			if (targetRecipes.length === 0) return;

			// EXACT PARALLEL RATIO ALLOCATION FOR NODE
			const platformAmount = Number(p.amount) || 1;
			const buildingsPerRecipe = platformAmount / recipesOnPlatform.length;
			const resourceFactor = (Number(user.planetFactor) || 100) / 100;

			targetRecipes.forEach((recipe: any) => {
				userIsProducingTarget = true;
				const loopsPerDay =
					(86400 / (Number(recipe.duration) || 1)) * buildingsPerRecipe;

				recipe.inputs?.forEach((input: any) => {
					const inputAmt = Number(input.amount) || 0;
					const consumedDaily = inputAmt * loopsPerDay;

					if (String(input.ticker).toUpperCase() === result.targetTicker) {
						// Internal consumption is already handled globally above
					} else {
						result.aggregatedInputs[input.ticker] =
							(result.aggregatedInputs[input.ticker] || 0) + consumedDaily;
					}
				});

				recipe.outputs?.forEach((output: any) => {
					if (String(output.ticker).toUpperCase() !== result.targetTicker) {
						const outputAmt = Number(output.amount) || 0;
						result.byproducts[output.ticker] =
							(result.byproducts[output.ticker] || 0) +
							outputAmt * loopsPerDay * resourceFactor;
					}
				});
			});
		});

		if (userIsProducingTarget) result.activeProducers++;

		result.userProd.push({
			username: user.displayName || user.username,
			isRegistered: user.isRegistered,
			prod: userProd,
			cons: userCons,
			net: userProd - userCons,
		});
	});

	result.netFlow = result.totalOutput - result.totalConsumption;
	return result;
};

import type { BasePlanRecord, PlannerPlanet, PlannerSystem } from "./types";

export function buildPlanetExtractionRecipes(
	planetResources: Array<{
		ticker: string;
		type: string | null;
		factor: number | null;
	}> = [],
	formatDur: (secs: number) => string = (s) => `${Math.round(s / 3600)}h`,
): any[] {
	return planetResources.map((res) => {
		const rType = String(res.type || "").toUpperCase();
		const madeIn =
			rType === "GASEOUS" ? "COL" : rType === "LIQUID" ? "RIG" : "EXT";
		// Real Prosperous Universe extraction cycle durations & daily base yields at 100% concentration:
		// COL = 60/d (6h base = 15 * factor), EXT = 70/d (12h base = 35 * factor), RIG = 70/d (4h48m base = 14 * factor)
		// In-game extraction orders always yield whole integers by scaling cycle duration proportionally.
		const baseDurSecs =
			madeIn === "COL" ? 21600 : madeIn === "RIG" ? 17280 : 43200;
		const cycleMultiplier = madeIn === "COL" ? 15 : madeIn === "RIG" ? 14 : 35;
		const factor = res.factor ?? 0.25;
		const rawYield = Math.max(0.01, factor * cycleMultiplier);
		const cycleYield = Math.max(1, Math.ceil(rawYield));
		const durSecs = Math.round(baseDurSecs * (cycleYield / rawYield));
		return {
			id: `PLANET-EXT-${madeIn}-${res.ticker}`,
			name: `Extract ${res.ticker} (${(factor * 100).toFixed(1)}%) ➔ ${cycleYield}${res.ticker} | ${formatDur(durSecs)}`,
			duration: durSecs,
			madeIn,
			ticker: res.ticker,
			inputs: [],
			outputs: [{ ticker: res.ticker, amount: cycleYield }],
			inStr: "Ext",
			outStr: `${cycleYield}${res.ticker}`,
		};
	});
}

export function normalizeCogcProgram(raw: string | null | undefined): string {
	if (!raw) return "";
	const cleaned = String(raw)
		.replace(/^ADVERTISING_/i, "")
		.replace(/_/g, " ")
		.trim()
		.toLowerCase();
	const map: Record<string, string> = {
		agriculture: "Agriculture",
		chemistry: "Chemistry",
		construction: "Construction",
		electronics: "Electronics",
		"food industries": "Food Industries",
		"fuel refining": "Fuel Refining",
		manufacturing: "Manufacturing",
		metallurgy: "Metallurgy",
		"resource extraction": "Resource Extraction",
	};
	return map[cleaned] || "";
}

export function normalizeCxCode(raw: string | null | undefined): string {
	const code = String(raw || "")
		.trim()
		.toUpperCase();
	const valid = new Set(["AI1", "IC1", "CI1", "NC1", "NC2", "CI2"]);
	if (valid.has(code)) return code;
	const legacyMap: Record<string, string> = {
		ANT: "AI1",
		HRT: "IC1",
		CIS: "CI1",
		BEN: "NC1",
		MOR: "NC2",
		HUB: "CI2",
	};
	return legacyMap[code] || "IC1";
}

export function normalizeFactionName(raw: string | null | undefined): string {
	const cleaned = String(raw || "")
		.trim()
		.toLowerCase();
	const map: Record<string, string> = {
		"no faction": "No faction",
		"antares initiative": "Antares Initiative",
		"castillo-ito mercantile": "Castillo-Ito Mercantile",
		"insitor cooperative": "Insitor Cooperative",
		"neo charter exploration": "NEO Charter Exploration",
	};
	return map[cleaned] || "No faction";
}

export function buildLiveSiteBaseline(
	planetId: string | null | undefined,
	planetNaturalId: string | null | undefined,
	userSites: any[] = [],
	productionData: Record<string, any> = {},
): any | null {
	if (!planetId && !planetNaturalId) return null;

	const matchedUserSite = (userSites || []).find(
		(s: any) =>
			(planetId &&
				(s.PlanetId === planetId ||
					s.planetid === planetId ||
					s.planet_id === planetId)) ||
			(planetNaturalId &&
				(s.PlanetIdentifier === planetNaturalId ||
					s.planet_natural_id === planetNaturalId)),
	);

	const matchedProdSite = Object.values(productionData || {}).find(
		(s: any) =>
			(planetId && s.planetid === planetId) ||
			(planetNaturalId &&
				(s.planet_name === planetNaturalId ||
					String(s.planet_name || "").includes(planetNaturalId))),
	);

	if (!matchedUserSite && !matchedProdSite) return null;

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
		"STA",
		"STE",
		"STV",
		"STW",
	]);

	const counts = new Map<string, number>();
	const rawSource =
		matchedUserSite?.Buildings ||
		matchedUserSite?.buildings ||
		matchedUserSite?.site_building_tickers;

	if (Array.isArray(rawSource) && rawSource.length > 0) {
		for (const b of rawSource) {
			const ticker = String(
				typeof b === "string"
					? b
					: b.BuildingTicker || b.buildingTicker || b.ticker || "",
			).toUpperCase();
			if (!ticker || ticker === "CM") continue;
			const amt =
				typeof b === "object" && b !== null
					? Number(b.amount ?? b.count ?? 1) || 1
					: 1;
			counts.set(ticker, (counts.get(ticker) || 0) + amt);
		}
	} else if (
		rawSource &&
		typeof rawSource === "object" &&
		!Array.isArray(rawSource)
	) {
		Object.entries(rawSource).forEach(([k, v]) => {
			const ticker = String(k).toUpperCase();
			const amt = Number(v) || 0;
			if (ticker && ticker !== "CM" && amt > 0) {
				counts.set(ticker, (counts.get(ticker) || 0) + amt);
			}
		});
	} else if (Array.isArray(matchedProdSite?.production_lines)) {
		for (const line of matchedProdSite.production_lines) {
			const ticker = String(line.type || "").toUpperCase();
			if (!ticker) continue;
			counts.set(
				ticker,
				Math.max(counts.get(ticker) || 0, Number(line.capacity) || 1),
			);
		}
	}

	const platforms: any[] = [];
	const infrastructure: any[] = [];
	counts.forEach((amount, ticker) => {
		const entry = {
			id: `live-${ticker}`,
			buildingTicker: ticker,
			amount,
			activeRecipes: [],
		};
		if (infraTickers.has(ticker)) infrastructure.push(entry);
		else platforms.push(entry);
	});

	const usedPermits = Number(
		matchedUserSite?.InvestedPermits ??
			matchedUserSite?.invested_permits ??
			matchedProdSite?.invested_permits ??
			1,
	);
	const totalPermits = Number(
		matchedUserSite?.Permits ??
			matchedUserSite?.permits ??
			matchedProdSite?.maximum_permits ??
			1,
	);
	const storage = Array.isArray(matchedProdSite?.storage_items)
		? matchedProdSite.storage_items.map((it: any) => ({
				ticker: it.ticker,
				amount: Number(it.amount) || 0,
			}))
		: [];

	return {
		status: "actual",
		permitLevel: Math.min(3, Math.max(1, usedPermits)),
		platforms,
		infrastructure,
		storage,
		usedPermits,
		totalPermits,
	};
}

export interface SystemGraphEdge {
	targetId: string;
	parsecs: number;
}

export interface SystemGraph {
	systemsMap: Map<string, PlannerSystem>;
	adjacency: Map<string, SystemGraphEdge[]>;
}

export interface SystemDistance {
	jumps: number;
	parsecs: number;
}

export type PlanetEnvIconKey =
	| "hot"
	| "cold"
	| "lowG"
	| "highG"
	| "lowP"
	| "highP"
	| "fertile"
	| "gas"
	| "rocky";

export interface PlanetEnvTag {
	key: PlanetEnvIconKey;
	label: string;
	detail: string;
	severity: "default" | "info" | "success" | "warning" | "error";
}

export function buildSystemGraph(
	systems: PlannerSystem[],
	connections: [string, string][],
): SystemGraph {
	const systemsMap = new Map<string, PlannerSystem>();
	const adjacency = new Map<string, SystemGraphEdge[]>();

	for (const sys of systems) {
		systemsMap.set(sys.systemid, sys);
		adjacency.set(sys.systemid, []);
	}

	for (const [a, b] of connections) {
		const sysA = systemsMap.get(a);
		const sysB = systemsMap.get(b);
		if (!sysA || !sysB) continue;

		const dx = (sysA.positionx ?? 0) - (sysB.positionx ?? 0);
		const dy = (sysA.positiony ?? 0) - (sysB.positiony ?? 0);
		const dz = (sysA.positionz ?? 0) - (sysB.positionz ?? 0);
		// DB coordinates are unscaled; starmap multiplies by 3 and divides by 36 -> /12 = parsecs
		const parsecs = Math.sqrt(dx * dx + dy * dy + dz * dz) / 12;

		adjacency.get(a)?.push({ targetId: b, parsecs });
		adjacency.get(b)?.push({ targetId: a, parsecs });
	}

	return { systemsMap, adjacency };
}

export function computeDistancesFromOrigin(
	graph: SystemGraph,
	originSystemId: string | null | undefined,
): Map<string, SystemDistance> {
	const result = new Map<string, SystemDistance>();
	if (!originSystemId || !graph.systemsMap.has(originSystemId)) {
		return result;
	}

	result.set(originSystemId, { jumps: 0, parsecs: 0 });
	const queue: string[] = [originSystemId];
	let head = 0;

	while (head < queue.length) {
		const currentId = queue[head++];
		const currentDist = result.get(currentId)!;
		const neighbors = graph.adjacency.get(currentId) || [];

		for (const edge of neighbors) {
			const nextJumps = currentDist.jumps + 1;
			const nextParsecs = currentDist.parsecs + edge.parsecs;
			const prev = result.get(edge.targetId);

			if (!prev) {
				result.set(edge.targetId, { jumps: nextJumps, parsecs: nextParsecs });
				queue.push(edge.targetId);
			} else if (prev.jumps === nextJumps && nextParsecs < prev.parsecs) {
				result.set(edge.targetId, { jumps: nextJumps, parsecs: nextParsecs });
			}
		}
	}

	return result;
}

export function computeSystemDistance(
	graph: SystemGraph,
	fromSystemId: string | null | undefined,
	toSystemId: string | null | undefined,
): SystemDistance | null {
	if (!fromSystemId || !toSystemId) return null;
	if (fromSystemId === toSystemId) return { jumps: 0, parsecs: 0 };
	const map = computeDistancesFromOrigin(graph, fromSystemId);
	return map.get(toSystemId) ?? null;
}

export function getPlanetEnvironmentTags(
	planet: PlannerPlanet,
): PlanetEnvTag[] {
	const tags: PlanetEnvTag[] = [];

	if (planet.surface === false) {
		tags.push({
			key: "gas",
			label: "Gas Giant",
			detail: "Non-rocky surface (gas giant)",
			severity: "warning",
		});
	} else {
		tags.push({
			key: "rocky",
			label: "Rocky",
			detail: "Rocky surface",
			severity: "default",
		});
	}

	if (planet.temperature !== null && planet.temperature !== undefined) {
		if (planet.temperature < -25) {
			tags.push({
				key: "cold",
				label: `Cold (${planet.temperature.toFixed(1)}°C)`,
				detail: "Requires INS (Temperature < -25°C)",
				severity: "info",
			});
		} else if (planet.temperature > 75) {
			tags.push({
				key: "hot",
				label: `Hot (${planet.temperature.toFixed(1)}°C)`,
				detail: "Requires TSH (Temperature > 75°C)",
				severity: "error",
			});
		}
	}

	if (planet.gravity !== null && planet.gravity !== undefined) {
		if (planet.gravity < 0.25) {
			tags.push({
				key: "lowG",
				label: `Low-G (${planet.gravity.toFixed(2)}g)`,
				detail: "Requires MGC (Gravity < 0.25g)",
				severity: "info",
			});
		} else if (planet.gravity > 2.5) {
			tags.push({
				key: "highG",
				label: `High-G (${planet.gravity.toFixed(2)}g)`,
				detail: "Requires BL (Gravity > 2.5g)",
				severity: "warning",
			});
		}
	}

	if (planet.pressure !== null && planet.pressure !== undefined) {
		if (planet.pressure < 0.25) {
			tags.push({
				key: "lowP",
				label: `Low-P (${planet.pressure.toFixed(2)} bar)`,
				detail: "Requires SEA (Pressure < 0.25 bar)",
				severity: "info",
			});
		} else if (planet.pressure > 2.0) {
			tags.push({
				key: "highP",
				label: `High-P (${planet.pressure.toFixed(2)} bar)`,
				detail: "Requires HSE (Pressure > 2.0 bar)",
				severity: "warning",
			});
		}
	}

	if (
		planet.fertility !== null &&
		planet.fertility !== undefined &&
		planet.fertility > -1
	) {
		tags.push({
			key: "fertile",
			label: `Fertile (${planet.fertility.toFixed(2)})`,
			detail: "Supports agricultural buildings",
			severity: planet.fertility >= 0 ? "success" : "info",
		});
	}

	return tags;
}

export interface PlanQuickSummary {
	buildingCount: number;
	permitsUsed: number;
	permitsTotal: number;
	platformCount: number;
	infraCount: number;
	permitLevel: number;
	planetFactor: number;
}

export function buildPlanMetricsSummary(
	plan: BasePlanRecord,
): PlanQuickSummary {
	const data = plan.plan_data || {};
	const baseData: any = data.baseData || {};
	const platforms: any[] = Array.isArray(baseData.platforms)
		? baseData.platforms
		: [];
	const infrastructure: any[] = Array.isArray(baseData.infrastructure)
		? baseData.infrastructure
		: [];
	const platformCount = platforms.reduce(
		(acc, p) => acc + (Number(p?.amount) || 1),
		0,
	);
	const infraCount = infrastructure.reduce(
		(acc, i) => acc + (Number(i?.amount) || 1),
		0,
	);

	return {
		buildingCount: platformCount + infraCount,
		permitsUsed: data.usedPermits ?? 1,
		permitsTotal: data.totalPermits ?? 1,
		platformCount,
		infraCount,
		permitLevel: Number(baseData.permitLevel) || 1,
		planetFactor: data.planetFactor ?? 100,
	};
}

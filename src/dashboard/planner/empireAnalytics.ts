import type { BasePlanRecord, PlannerPlanet } from "./types";
import type { StorageState, StorageUnit } from "../storage/types";
import { computeSystemDistance, type SystemGraph } from "./planetutils";
import {
	WORKER_CONSUMPTION_PER_100,
	WORKER_NEEDS,
} from "../../components/basemanager/constants";

export interface MaterialFlowEntry {
	prod: number;
	cons: number;
	delta: number;
}

export interface EmpireEvaluatedPlan {
	plan: BasePlanRecord;
	planet?: PlannerPlanet;
	materialIO: Record<string, MaterialFlowEntry>;
	workforceCost: number;
	workforceDemand: number;
	buildingCount: number;
	permitsUsed: number;
	permitsTotal: number;
	usedArea: number;
	permitArea: number;
	capEx: number;
	dailyRepairCost: number;
	dailyProfit: number;
	grossDailyProfit: number;
	totalWeightImport: number;
	totalWeightExport: number;
	totalVolumeImport: number;
	totalVolumeExport: number;
	faction: string;
	cogc: string | null;
}

export interface EmpireMaterialParticipant {
	planId: string;
	planName: string;
	planetLabel: string;
	amount: number;
	sharePct: number;
}

export interface EmpireMaterialProductionRow {
	ticker: string;
	totalProd: number;
	totalCons: number;
	netDelta: number;
	unitPrice: number;
	dailyNetValue: number;
	status: "surplus" | "deficit" | "balanced";
	volPerDay: number;
	wgtPerDay: number;
	producers: EmpireMaterialParticipant[];
	consumers: EmpireMaterialParticipant[];
}

export interface EmpireProductionAnalysis {
	materials: EmpireMaterialProductionRow[];
	totals: {
		planCount: number;
		totalBuildings: number;
		totalWorkforce: number;
		totalPermitsUsed: number;
		totalPermitsCap: number;
		totalUsedArea: number;
		totalPermitArea: number;
		surplusCount: number;
		deficitCount: number;
		balancedCount: number;
	};
}

export interface EmpireSupplyRoute {
	ticker: string;
	fromPlan: BasePlanRecord;
	toPlan: BasePlanRecord;
	qtyPerDay: number;
	volPerDay: number;
	wgtPerDay: number;
	jumps: number | null;
	parsecs: number | null;
}

export interface EmpirePlanStockDeficit {
	ticker: string;
	dailyDeficit: number;
	stockQty: number;
	daysRemaining: number | null;
}

export interface EmpirePlanStockRow {
	plan: BasePlanRecord;
	planetLabel: string;
	matchedStoreCount: number;
	totalStockUnits: number;
	deficits: EmpirePlanStockDeficit[];
	minDaysCoverage: number | null;
}

export interface EmpireExternalSupplyItem {
	ticker: string;
	dailyAmount: number;
	volPerDay: number;
	wgtPerDay: number;
	dailyValue: number;
	empireStock: number;
	daysRemaining: number | null;
}

export interface EmpireInputCoverageInfo {
	ticker: string;
	needed: number;
	totalEmpireProduced: number;
	allocated: number;
	short: number;
	status: "full" | "partial" | "none";
}

export interface EmpireSupplyAnalysis {
	hasStorageData: boolean;
	routes: EmpireSupplyRoute[];
	planSupplyRows: EmpirePlanStockRow[];
	externalImports: EmpireExternalSupplyItem[];
	externalExports: EmpireExternalSupplyItem[];
	/** Per-plan, per-input internal empire production coverage (keyed by `${planId}::${ticker}`). */
	coverageByPlanTicker: Record<string, EmpireInputCoverageInfo>;
	totals: {
		routeCount: number;
		internalDailyVolume: number;
		internalDailyWeight: number;
		externalImportVolume: number;
		externalImportWeight: number;
		externalExportVolume: number;
		externalExportWeight: number;
	};
}

export interface EmpireMarketDriver {
	ticker: string;
	netDelta: number;
	totalProd: number;
	totalCons: number;
	unitPrice: number;
	dailyValue: number;
	internalCoveredValue: number;
}

export interface EmpirePlanMarketRow {
	planId: string;
	planName: string;
	planetLabel: string;
	grossRevenue: number;
	dailyCost: number;
	workforceCost: number;
	dailyRepairCost: number;
	dailyProfit: number;
	capEx: number;
	marginPct: number | null;
	roiDays: number | null;
}

export interface EmpireMarketAnalysis {
	externalSalesRevenue: number;
	externalPurchaseCost: number;
	internalCoveredValue: number;
	totalGrossRevenue: number;
	totalGrossCost: number;
	totalWorkforceCost: number;
	totalRepairCost: number;
	totalDailyProfit: number;
	totalCapEx: number;
	netExternalBalance: number;
	roiDays: number | null;
	topProfitDrivers: EmpireMarketDriver[];
	topCostDrivers: EmpireMarketDriver[];
	topInternalSynergies: EmpireMarketDriver[];
	planBreakdown: EmpirePlanMarketRow[];
}

const EPSILON = 0.05;
const EXCLUDED_STORE_TYPES = new Set([
	"SHIP_STORE",
	"STL_FUEL_STORE",
	"FTL_FUEL_STORE",
]);

function getPlanPlanetLabel(plan: BasePlanRecord): string {
	const nat = plan.planet_natural_id || plan.planet_id;
	if (plan.planet_name && plan.planet_name !== nat) {
		return `${nat} (${plan.planet_name})`;
	}
	return nat;
}

/**
 * Computes daily workforce consumables cost matching calculateBaseMetrics logic.
 */
export function computeWorkforceDailyCost(
	workforce: Record<string, { demand?: number; supply?: number }> | undefined,
	activeNeeds: Record<string, Record<string, boolean>> | undefined,
	getPrice: (ticker: string) => number,
): number {
	if (!workforce) return 0;
	let total = 0;
	for (const [tier, wfData] of Object.entries(workforce)) {
		const activeWorkers = Math.min(
			Number(wfData?.demand) || 0,
			Number(wfData?.supply) || 0,
		);
		if (activeWorkers <= 0) continue;
		const scale = activeWorkers / 100;
		const rates = WORKER_CONSUMPTION_PER_100[tier] || {};
		const needs = WORKER_NEEDS[tier];
		if (!needs) continue;

		for (const ticker of needs.essentials) {
			const amt = (rates[ticker] || 0) * scale;
			if (amt > 0) total += amt * getPrice(ticker);
		}
		for (const ticker of needs.luxuries) {
			if (!activeNeeds?.[tier]?.[ticker]) continue;
			const amt = (rates[ticker] || 0) * scale;
			if (amt > 0) total += amt * getPrice(ticker);
		}
	}
	return total;
}

/**
 * Pure aggregator for the Production Plan tab: totals & per-plan breakdown by material.
 */
export function computeEmpireProductionAnalysis(
	evaluatedPlans: EmpireEvaluatedPlan[],
	getPrice: (ticker: string) => number,
	getMatProps: (ticker: string) => { weight: number; volume: number },
): EmpireProductionAnalysis {
	const aggMap = new Map<
		string,
		{
			totalProd: number;
			totalCons: number;
			producers: Array<{ plan: BasePlanRecord; amount: number }>;
			consumers: Array<{ plan: BasePlanRecord; amount: number }>;
		}
	>();

	let totalBuildings = 0;
	let totalWorkforce = 0;
	let totalPermitsUsed = 0;
	let totalPermitsCap = 0;
	let totalUsedArea = 0;
	let totalPermitArea = 0;

	for (const ep of evaluatedPlans) {
		totalBuildings += ep.buildingCount;
		totalWorkforce += ep.workforceDemand;
		totalPermitsUsed = Math.max(totalPermitsUsed, ep.permitsUsed);
		totalPermitsCap = Math.max(totalPermitsCap, ep.permitsTotal);
		totalUsedArea += ep.usedArea;
		totalPermitArea += ep.permitArea;

		for (const [ticker, val] of Object.entries(ep.materialIO || {})) {
			const prod = Number(val?.prod) || 0;
			const cons = Number(val?.cons) || 0;
			if (prod <= 0 && cons <= 0) continue;

			let entry = aggMap.get(ticker);
			if (!entry) {
				entry = { totalProd: 0, totalCons: 0, producers: [], consumers: [] };
				aggMap.set(ticker, entry);
			}
			entry.totalProd += prod;
			entry.totalCons += cons;
			if (prod > 0.001) entry.producers.push({ plan: ep.plan, amount: prod });
			if (cons > 0.001) entry.consumers.push({ plan: ep.plan, amount: cons });
		}
	}

	let surplusCount = 0;
	let deficitCount = 0;
	let balancedCount = 0;

	const materials: EmpireMaterialProductionRow[] = [];
	for (const [ticker, data] of aggMap.entries()) {
		const netDelta = data.totalProd - data.totalCons;
		const status: "surplus" | "deficit" | "balanced" =
			netDelta > EPSILON
				? "surplus"
				: netDelta < -EPSILON
					? "deficit"
					: "balanced";
		if (status === "surplus") surplusCount++;
		else if (status === "deficit") deficitCount++;
		else balancedCount++;

		const unitPrice = getPrice(ticker);
		const dailyNetValue = netDelta * unitPrice;
		const props = getMatProps(ticker);
		const volPerDay = Math.abs(netDelta) * (Number(props?.volume) || 0.5);
		const wgtPerDay = Math.abs(netDelta) * (Number(props?.weight) || 0.5);

		const producers: EmpireMaterialParticipant[] = data.producers
			.sort((a, b) => b.amount - a.amount)
			.map((p) => ({
				planId: p.plan.id,
				planName: p.plan.name,
				planetLabel: getPlanPlanetLabel(p.plan),
				amount: p.amount,
				sharePct: data.totalProd > 0 ? (p.amount / data.totalProd) * 100 : 0,
			}));

		const consumers: EmpireMaterialParticipant[] = data.consumers
			.sort((a, b) => b.amount - a.amount)
			.map((c) => ({
				planId: c.plan.id,
				planName: c.plan.name,
				planetLabel: getPlanPlanetLabel(c.plan),
				amount: c.amount,
				sharePct: data.totalCons > 0 ? (c.amount / data.totalCons) * 100 : 0,
			}));

		materials.push({
			ticker,
			totalProd: data.totalProd,
			totalCons: data.totalCons,
			netDelta,
			unitPrice,
			dailyNetValue,
			status,
			volPerDay,
			wgtPerDay,
			producers,
			consumers,
		});
	}

	materials.sort(
		(a, b) =>
			Math.abs(b.dailyNetValue) - Math.abs(a.dailyNetValue) ||
			Math.abs(b.netDelta) - Math.abs(a.netDelta),
	);

	return {
		materials,
		totals: {
			planCount: evaluatedPlans.length,
			totalBuildings,
			totalWorkforce,
			totalPermitsUsed,
			totalPermitsCap,
			totalUsedArea,
			totalPermitArea,
			surplusCount,
			deficitCount,
			balancedCount,
		},
	};
}

function matchPlanStorageUnits(
	plan: BasePlanRecord,
	allUnits: StorageUnit[],
): StorageUnit[] {
	const siteId = String((plan.plan_data as any)?.siteId || "").trim();
	const planetId = String(plan.planet_id || "").trim();
	const planetNat = String(plan.planet_natural_id || "")
		.trim()
		.toLowerCase();
	const planetName = String(plan.planet_name || "")
		.trim()
		.toLowerCase();

	return allUnits.filter((u) => {
		const uType = String(u.type || "").toUpperCase();
		if (EXCLUDED_STORE_TYPES.has(uType)) return false;

		if (siteId && (u.addressableid === siteId || u.storageid === siteId)) {
			return true;
		}
		if (planetId && String(u.storageplanetid || "").trim() === planetId) {
			return true;
		}
		const loc = String(u.storagelocation || "")
			.trim()
			.toLowerCase();
		if (
			loc &&
			((planetNat && loc.includes(planetNat)) ||
				(planetName && loc.includes(planetName)))
		) {
			return true;
		}
		return false;
	});
}

function collectStoreInventoryMap(
	units: StorageUnit[],
): Record<string, number> {
	const map: Record<string, number> = {};
	for (const u of units) {
		for (const item of u.items || []) {
			const ticker = String(item.name || "")
				.trim()
				.toUpperCase();
			const qty = Number(item.quantity) || 0;
			if (ticker && qty > 0) {
				map[ticker] = (map[ticker] || 0) + qty;
			}
		}
	}
	return map;
}

/**
 * Pure aggregator for the Supply tab: inter-base routes, external freight & live storage coverage.
 */
export function computeEmpireSupplyAnalysis(
	evaluatedPlans: EmpireEvaluatedPlan[],
	planetById: Map<string, PlannerPlanet>,
	systemGraph: SystemGraph | null,
	getMatProps: (ticker: string) => { weight: number; volume: number },
	getPrice: (ticker: string) => number,
	storageState?: StorageState | null,
	planPriorities?: Record<string, number>,
): EmpireSupplyAnalysis {
	const allUnits = storageState?.units ? Object.values(storageState.units) : [];
	const baseUnits = allUnits.filter(
		(u) => !EXCLUDED_STORE_TYPES.has(String(u.type || "").toUpperCase()),
	);
	const hasStorageData = baseUnits.length > 0;
	const empireInventory = hasStorageData
		? collectStoreInventoryMap(baseUnits)
		: {};

	const byTicker: Record<
		string,
		{
			surpluses: Array<{ plan: BasePlanRecord; qty: number }>;
			deficits: Array<{ plan: BasePlanRecord; qty: number }>;
		}
	> = {};
	const netMap: Record<string, number> = {};

	const planSupplyRows: EmpirePlanStockRow[] = [];

	for (const ep of evaluatedPlans) {
		const matchedUnits = hasStorageData
			? matchPlanStorageUnits(ep.plan, baseUnits)
			: [];
		const stockMap = collectStoreInventoryMap(matchedUnits);
		const totalStockUnits = Object.values(stockMap).reduce((s, q) => s + q, 0);
		const deficits: EmpirePlanStockDeficit[] = [];

		for (const [ticker, val] of Object.entries(ep.materialIO || {})) {
			const d = Number(val?.delta) || 0;
			netMap[ticker] = (netMap[ticker] || 0) + d;
			if (!byTicker[ticker]) byTicker[ticker] = { surpluses: [], deficits: [] };
			if (d > EPSILON) {
				byTicker[ticker].surpluses.push({ plan: ep.plan, qty: d });
			} else if (d < -EPSILON) {
				const absD = Math.abs(d);
				byTicker[ticker].deficits.push({ plan: ep.plan, qty: absD });
				const stockQty = stockMap[ticker] || 0;
				deficits.push({
					ticker,
					dailyDeficit: absD,
					stockQty,
					daysRemaining: hasStorageData ? stockQty / absD : null,
				});
			}
		}

		deficits.sort((a, b) => {
			if (a.daysRemaining !== null && b.daysRemaining !== null) {
				return a.daysRemaining - b.daysRemaining;
			}
			return b.dailyDeficit - a.dailyDeficit;
		});

		const minDaysCoverage =
			hasStorageData && deficits.length > 0
				? deficits.reduce((min, d) => {
						const rem = d.daysRemaining ?? Infinity;
						return rem < min ? rem : min;
					}, Infinity)
				: null;

		planSupplyRows.push({
			plan: ep.plan,
			planetLabel: getPlanPlanetLabel(ep.plan),
			matchedStoreCount: matchedUnits.length,
			totalStockUnits,
			deficits,
			minDaysCoverage:
				minDaysCoverage !== null && Number.isFinite(minDaysCoverage)
					? minDaysCoverage
					: null,
		});
	}

	const routes: EmpireSupplyRoute[] = [];
	const coverageByPlanTicker: Record<string, EmpireInputCoverageInfo> = {};
	let internalDailyVolume = 0;
	let internalDailyWeight = 0;

	const getPrio = (planId: string) => {
		const p = Number(planPriorities?.[planId]);
		return Number.isFinite(p) && p > 0 ? p : 99;
	};

	for (const [ticker, lists] of Object.entries(byTicker)) {
		const totalProduced = lists.surpluses.reduce((sum, x) => sum + x.qty, 0);
		const sList = lists.surpluses
			.map((x) => ({ ...x }))
			.sort((a, b) => b.qty - a.qty);
		// Allocate consumers by user-defined priority ASC (1 = highest), then qty DESC tie-breaker
		const dList = lists.deficits
			.map((x) => ({ ...x, originalQty: x.qty, allocated: 0 }))
			.sort((a, b) => getPrio(a.plan.id) - getPrio(b.plan.id) || b.qty - a.qty);
		const props = getMatProps(ticker);
		let si = 0;
		let di = 0;
		while (si < sList.length && di < dList.length) {
			const s = sList[si];
			const d = dList[di];
			if (s.plan.id === d.plan.id) {
				si++;
				continue;
			}
			const amount = Math.min(s.qty, d.qty);
			if (amount > EPSILON) {
				const fromPlanet =
					planetById.get(s.plan.planet_id) ||
					(s.plan.planet_natural_id
						? planetById.get(s.plan.planet_natural_id)
						: undefined);
				const toPlanet =
					planetById.get(d.plan.planet_id) ||
					(d.plan.planet_natural_id
						? planetById.get(d.plan.planet_natural_id)
						: undefined);
				const dist =
					systemGraph && fromPlanet && toPlanet
						? computeSystemDistance(
								systemGraph,
								fromPlanet.systemid,
								toPlanet.systemid,
							)
						: null;
				const volPerDay = amount * (Number(props?.volume) || 0.5);
				const wgtPerDay = amount * (Number(props?.weight) || 0.5);
				internalDailyVolume += volPerDay;
				internalDailyWeight += wgtPerDay;
				d.allocated += amount;
				routes.push({
					ticker,
					fromPlan: s.plan,
					toPlan: d.plan,
					qtyPerDay: amount,
					volPerDay,
					wgtPerDay,
					jumps: dist ? dist.jumps : null,
					parsecs: dist ? dist.parsecs : null,
				});
			}
			s.qty -= amount;
			d.qty -= amount;
			if (s.qty <= EPSILON) si++;
			if (d.qty <= EPSILON) di++;
		}

		// Record exact internal coverage status per consuming base for this material
		for (const d of dList) {
			const short = Math.max(0, d.originalQty - d.allocated);
			const status: "full" | "partial" | "none" =
				short <= EPSILON
					? "full"
					: totalProduced > EPSILON
						? "partial"
						: "none";
			coverageByPlanTicker[`${d.plan.id}::${ticker}`] = {
				ticker,
				needed: d.originalQty,
				totalEmpireProduced: totalProduced,
				allocated: d.allocated,
				short,
				status,
			};
		}
	}

	routes.sort(
		(a, b) =>
			b.qtyPerDay * getPrice(b.ticker) - a.qtyPerDay * getPrice(a.ticker),
	);

	const externalImports: EmpireExternalSupplyItem[] = [];
	const externalExports: EmpireExternalSupplyItem[] = [];
	let externalImportVolume = 0;
	let externalImportWeight = 0;
	let externalExportVolume = 0;
	let externalExportWeight = 0;

	for (const [ticker, net] of Object.entries(netMap)) {
		const props = getMatProps(ticker);
		const price = getPrice(ticker);
		const stock = empireInventory[ticker] || 0;
		if (net < -EPSILON) {
			const amt = Math.abs(net);
			const vol = amt * (Number(props?.volume) || 0.5);
			const wgt = amt * (Number(props?.weight) || 0.5);
			externalImportVolume += vol;
			externalImportWeight += wgt;
			externalImports.push({
				ticker,
				dailyAmount: amt,
				volPerDay: vol,
				wgtPerDay: wgt,
				dailyValue: amt * price,
				empireStock: stock,
				daysRemaining: hasStorageData ? stock / amt : null,
			});
		} else if (net > EPSILON) {
			const vol = net * (Number(props?.volume) || 0.5);
			const wgt = net * (Number(props?.weight) || 0.5);
			externalExportVolume += vol;
			externalExportWeight += wgt;
			externalExports.push({
				ticker,
				dailyAmount: net,
				volPerDay: vol,
				wgtPerDay: wgt,
				dailyValue: net * price,
				empireStock: stock,
				daysRemaining: null,
			});
		}
	}

	externalImports.sort((a, b) => b.dailyValue - a.dailyValue);
	externalExports.sort((a, b) => b.dailyValue - a.dailyValue);

	return {
		hasStorageData,
		routes,
		planSupplyRows,
		externalImports,
		externalExports,
		coverageByPlanTicker,
		totals: {
			routeCount: routes.length,
			internalDailyVolume,
			internalDailyWeight,
			externalImportVolume,
			externalImportWeight,
			externalExportVolume,
			externalExportWeight,
		},
	};
}

/**
 * Pure aggregator for the Market Analysis tab: internal synergy vs external CX sales/purchases, workforce, repair, ROI.
 */
export function computeEmpireMarketAnalysis(
	evaluatedPlans: EmpireEvaluatedPlan[],
	getPrice: (ticker: string) => number,
): EmpireMarketAnalysis {
	const totalsByMat = new Map<string, { prod: number; cons: number }>();

	let totalGrossRevenue = 0;
	let totalGrossCost = 0;
	let totalWorkforceCost = 0;
	let totalRepairCost = 0;
	let totalDailyProfit = 0;
	let totalCapEx = 0;

	const planBreakdown: EmpirePlanMarketRow[] = [];

	for (const ep of evaluatedPlans) {
		let planRev = 0;
		let planCost = 0;

		for (const [ticker, val] of Object.entries(ep.materialIO || {})) {
			const prod = Number(val?.prod) || 0;
			const cons = Number(val?.cons) || 0;
			const delta = Number(val?.delta) || 0;
			const price = getPrice(ticker);

			if (delta > 0) planRev += delta * price;
			else if (delta < 0) planCost += Math.abs(delta) * price;

			let agg = totalsByMat.get(ticker);
			if (!agg) {
				agg = { prod: 0, cons: 0 };
				totalsByMat.set(ticker, agg);
			}
			agg.prod += prod;
			agg.cons += cons;
		}

		totalGrossRevenue += planRev;
		totalGrossCost += planCost;
		totalWorkforceCost += ep.workforceCost;
		totalRepairCost += ep.dailyRepairCost;
		totalDailyProfit += ep.dailyProfit;
		totalCapEx += ep.capEx;

		const totalOutflow = planCost + ep.dailyRepairCost;
		const marginPct =
			planRev > 0 ? ((planRev - totalOutflow) / planRev) * 100 : null;
		const roiDays =
			ep.dailyProfit > 0 && ep.capEx > 0 ? ep.capEx / ep.dailyProfit : null;

		planBreakdown.push({
			planId: ep.plan.id,
			planName: ep.plan.name,
			planetLabel: getPlanPlanetLabel(ep.plan),
			grossRevenue: planRev,
			dailyCost: planCost,
			workforceCost: ep.workforceCost,
			dailyRepairCost: ep.dailyRepairCost,
			dailyProfit: ep.dailyProfit,
			capEx: ep.capEx,
			marginPct,
			roiDays,
		});
	}

	let externalSalesRevenue = 0;
	let externalPurchaseCost = 0;
	let internalCoveredValue = 0;

	const drivers: EmpireMarketDriver[] = [];

	for (const [ticker, { prod, cons }] of totalsByMat.entries()) {
		const price = getPrice(ticker);
		const netDelta = prod - cons;
		const internalQty = Math.min(prod, cons);
		const internalVal = internalQty * price;
		const netVal = netDelta * price;

		internalCoveredValue += internalVal;
		if (netDelta > 0) externalSalesRevenue += netVal;
		else if (netDelta < 0) externalPurchaseCost += Math.abs(netVal);

		drivers.push({
			ticker,
			netDelta,
			totalProd: prod,
			totalCons: cons,
			unitPrice: price,
			dailyValue: netVal,
			internalCoveredValue: internalVal,
		});
	}

	const topProfitDrivers = drivers
		.filter((d) => d.dailyValue > 0.01)
		.sort((a, b) => b.dailyValue - a.dailyValue)
		.slice(0, 8);

	const topCostDrivers = drivers
		.filter((d) => d.dailyValue < -0.01)
		.sort((a, b) => a.dailyValue - b.dailyValue)
		.slice(0, 8);

	const topInternalSynergies = drivers
		.filter((d) => d.internalCoveredValue > 0.01)
		.sort((a, b) => b.internalCoveredValue - a.internalCoveredValue)
		.slice(0, 8);

	planBreakdown.sort((a, b) => b.dailyProfit - a.dailyProfit);

	return {
		externalSalesRevenue,
		externalPurchaseCost,
		internalCoveredValue,
		totalGrossRevenue,
		totalGrossCost,
		totalWorkforceCost,
		totalRepairCost,
		totalDailyProfit,
		totalCapEx,
		netExternalBalance: externalSalesRevenue - externalPurchaseCost,
		roiDays:
			totalDailyProfit > 0 && totalCapEx > 0
				? totalCapEx / totalDailyProfit
				: null,
		topProfitDrivers,
		topCostDrivers,
		topInternalSynergies,
		planBreakdown,
	};
}

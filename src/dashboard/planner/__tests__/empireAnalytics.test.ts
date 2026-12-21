import { describe, expect, it } from "vitest";
import {
	computeEmpireMarketAnalysis,
	computeEmpireProductionAnalysis,
	computeEmpireSupplyAnalysis,
	type EmpireEvaluatedPlan,
} from "../empireAnalytics";
import type { BasePlanRecord, PlannerPlanet } from "../types";
import type { StorageState } from "../../storage/types";

function makePlan(
	id: string,
	name: string,
	planetId: string,
	natId: string,
): BasePlanRecord {
	return {
		id,
		empire_id: "emp-1",
		name,
		description: null,
		planet_id: planetId,
		planet_natural_id: natId,
		planet_name: natId,
		is_public: false,
		version: 1,
		plan_data: {},
		role: "owner",
		members: [],
		created_at: "",
		updated_at: "",
	};
}

const PRICES: Record<string, number> = {
	FEO: 100,
	FE: 500,
	MCG: 80,
	RAT: 200,
};
const getPrice = (t: string) => PRICES[t] || 0;
const getMatProps = (t: string) =>
	t === "FEO" ? { weight: 2, volume: 1 } : { weight: 0.5, volume: 0.5 };

describe("empireAnalytics", () => {
	const planA = makePlan("p-a", "Extractor Hub", "planet-1", "XK-001a");
	const planB = makePlan("p-b", "Smelter Hub", "planet-2", "XK-002b");

	const evaluatedPlans: EmpireEvaluatedPlan[] = [
		{
			plan: planA,
			materialIO: {
				FEO: { prod: 50, cons: 0, delta: 50 },
				RAT: { prod: 0, cons: 10, delta: -10 },
			},
			workforceCost: 2000,
			workforceDemand: 200,
			buildingCount: 4,
			permitsUsed: 2,
			permitsTotal: 3,
			usedArea: 250,
			permitArea: 500,
			capEx: 180000,
			dailyRepairCost: 1000,
			dailyProfit: 50 * 100 - 10 * 200 - 1000, // 2000
			grossDailyProfit: 3000,
			totalWeightImport: 5,
			totalWeightExport: 100,
			totalVolumeImport: 5,
			totalVolumeExport: 50,
			faction: "No faction",
			cogc: "Resource Extraction",
		},
		{
			plan: planB,
			materialIO: {
				FEO: { prod: 0, cons: 30, delta: -30 },
				FE: { prod: 15, cons: 0, delta: 15 },
				RAT: { prod: 0, cons: 5, delta: -5 },
			},
			workforceCost: 1000,
			workforceDemand: 100,
			buildingCount: 3,
			permitsUsed: 2,
			permitsTotal: 3,
			usedArea: 200,
			permitArea: 500,
			capEx: 360000,
			dailyRepairCost: 2000,
			dailyProfit: 15 * 500 - 30 * 100 - 5 * 200 - 2000, // 1500
			grossDailyProfit: 3500,
			totalWeightImport: 62.5,
			totalWeightExport: 7.5,
			totalVolumeImport: 32.5,
			totalVolumeExport: 7.5,
			faction: "No faction",
			cogc: "Metallurgy",
		},
	];

	it("aggregates Empire Production Plan with producers and consumers", () => {
		const prod = computeEmpireProductionAnalysis(
			evaluatedPlans,
			getPrice,
			getMatProps,
		);
		expect(prod.totals.planCount).toBe(2);
		expect(prod.totals.totalBuildings).toBe(7);
		expect(prod.totals.totalWorkforce).toBe(300);
		expect(prod.totals.surplusCount).toBe(2); // FEO (+20), FE (+15)
		expect(prod.totals.deficitCount).toBe(1); // RAT (-15)

		const feo = prod.materials.find((m) => m.ticker === "FEO")!;
		expect(feo.totalProd).toBe(50);
		expect(feo.totalCons).toBe(30);
		expect(feo.netDelta).toBe(20);
		expect(feo.status).toBe("surplus");
		expect(feo.producers).toHaveLength(1);
		expect(feo.consumers).toHaveLength(1);
	});

	it("computes inter-base Supply routes and storage coverage days", () => {
		const planetById = new Map<string, PlannerPlanet>([
			[
				"planet-1",
				{
					planetid: "planet-1",
					naturalid: "XK-001a",
					name: "XK-001a",
					systemid: "sys-1",
					cogc: null,
					surface: true,
					gravity: 1,
					temperature: 20,
					pressure: 1,
					radiation: 0,
					resources: [],
				},
			],
			[
				"planet-2",
				{
					planetid: "planet-2",
					naturalid: "XK-002b",
					name: "XK-002b",
					systemid: "sys-1",
					cogc: null,
					surface: true,
					gravity: 1,
					temperature: 20,
					pressure: 1,
					radiation: 0,
					resources: [],
				},
			],
		]);

		const storageState: StorageState = {
			lastUpdated: Date.now(),
			units: {
				s1: {
					storageid: "s1",
					addressableid: "site-a",
					storageplanetid: "planet-1",
					owner: "me",
					name: "Store A",
					type: "STORE",
					storagelocation: "XK-001a",
					volumecapacity: 1500,
					volumeload: 100,
					weightcapacity: 1500,
					weightload: 100,
					items: [{ name: "RAT", quantity: 50 }],
				},
			},
		};

		const supply = computeEmpireSupplyAnalysis(
			evaluatedPlans,
			planetById,
			null,
			getMatProps,
			getPrice,
			storageState,
		);

		expect(supply.hasStorageData).toBe(true);
		expect(supply.routes).toHaveLength(1);
		expect(supply.routes[0].ticker).toBe("FEO");
		expect(supply.routes[0].qtyPerDay).toBe(30);
		expect(supply.routes[0].wgtPerDay).toBe(60);

		const rowA = supply.planSupplyRows.find((r) => r.plan.id === "p-a")!;
		expect(rowA.minDaysCoverage).toBeCloseTo(5, 3); // 50 RAT / 10/d = 5 days
	});

	it("handles missing storage cleanly without confusing coverage numbers", () => {
		const supply = computeEmpireSupplyAnalysis(
			evaluatedPlans,
			new Map(),
			null,
			getMatProps,
			getPrice,
			null,
		);
		expect(supply.hasStorageData).toBe(false);
		expect(supply.planSupplyRows[0].minDaysCoverage).toBeNull();
	});

	it("preserves exact Market Analysis financial identity", () => {
		const mkt = computeEmpireMarketAnalysis(evaluatedPlans, getPrice);
		// FEO internal covered = min(50, 30) * 100 = 3000
		expect(mkt.internalCoveredValue).toBe(3000);
		// External sales = 20 FEO * 100 + 15 FE * 500 = 9500
		expect(mkt.externalSalesRevenue).toBe(9500);
		// External purchases = 15 RAT * 200 = 3000
		expect(mkt.externalPurchaseCost).toBe(3000);
		// Repairs = 1000 + 2000 = 3000
		expect(mkt.totalRepairCost).toBe(3000);
		// Net Profit = 9500 - 3000 - 3000 = 3500 === 2000 + 1500
		expect(mkt.totalDailyProfit).toBe(3500);
		expect(
			mkt.externalSalesRevenue - mkt.externalPurchaseCost - mkt.totalRepairCost,
		).toBe(mkt.totalDailyProfit);
	});

	it("allocates scarce internal production by planPriorities and reports full/partial/none coverage", () => {
		const producer = makePlan("p-rat-prod", "Farm", "AA-100a");
		const consumerHigh = makePlan("p-high", "High Prio Base", "AA-101b");
		const consumerLow = makePlan("p-low", "Low Prio Base", "AA-102c");
		const baseMeta = {
			workforceCost: 0,
			workforceDemand: 100,
			buildingCount: 1,
			permitsUsed: 1,
			permitsTotal: 5,
			usedArea: 100,
			permitArea: 500,
			capEx: 10000,
			dailyRepairCost: 0,
			dailyProfit: 1000,
			grossDailyProfit: 1000,
			totalWeightImport: 0,
			totalWeightExport: 0,
			totalVolumeImport: 0,
			totalVolumeExport: 0,
			faction: "Antares",
			cogc: null,
		};
		const plans: EmpireEvaluatedPlan[] = [
			{
				...baseMeta,
				plan: producer,
				materialIO: { RAT: { prod: 100, cons: 0, delta: 100 } },
			},
			{
				...baseMeta,
				plan: consumerHigh,
				materialIO: {
					RAT: { prod: 0, cons: 80, delta: -80 },
					LST: { prod: 0, cons: 10, delta: -10 },
				},
			},
			{
				...baseMeta,
				plan: consumerLow,
				materialIO: { RAT: { prod: 0, cons: 80, delta: -80 } },
			},
		];
		const supply = computeEmpireSupplyAnalysis(
			plans,
			new Map(),
			null,
			getMatProps,
			getPrice,
			null,
			{ "p-high": 1, "p-low": 5 },
		);
		expect(supply.coverageByPlanTicker["p-high::RAT"].status).toBe("full");
		expect(supply.coverageByPlanTicker["p-high::RAT"].allocated).toBeCloseTo(
			80,
		);
		expect(supply.coverageByPlanTicker["p-low::RAT"].status).toBe("partial");
		expect(supply.coverageByPlanTicker["p-low::RAT"].allocated).toBeCloseTo(20);
		expect(supply.coverageByPlanTicker["p-low::RAT"].short).toBeCloseTo(60);
		expect(supply.coverageByPlanTicker["p-high::LST"].status).toBe("none");
	});
});

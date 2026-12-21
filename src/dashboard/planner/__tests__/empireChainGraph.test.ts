import { describe, expect, it } from "vitest";
import {
	buildEmpireChainGraph,
	buildWcbCoopDemoData,
	traceConnectedChain,
} from "../empireChainGraph";
import type {
	EmpireEvaluatedPlan,
	EmpireSupplyRoute,
} from "../empireAnalytics";
import type { BasePlanRecord, EmpireChainExternalFlows } from "../types";

function makePlan(id: string, name: string, natId: string): BasePlanRecord {
	return {
		id,
		empire_id: "emp-1",
		name,
		description: null,
		planet_id: `p-${id}`,
		planet_natural_id: natId,
		planet_name: natId,
		is_public: false,
		version: 1,
		plan_data: { isLiveSync: true } as any,
		role: "owner",
		members: [],
		created_at: "",
		updated_at: "",
	};
}

function makeEvaluated(
	plan: BasePlanRecord,
	materialIO: Record<string, { prod: number; cons: number; delta: number }>,
	dailyProfit = 10000,
): EmpireEvaluatedPlan {
	return {
		plan,
		materialIO,
		workforceCost: 1000,
		workforceDemand: 200,
		buildingCount: 10,
		permitsUsed: 1,
		permitsTotal: 17,
		usedArea: 450,
		permitArea: 500,
		capEx: 150000,
		dailyRepairCost: 500,
		dailyProfit,
		grossDailyProfit: dailyProfit + 500,
		totalWeightImport: 100,
		totalWeightExport: 200,
		totalVolumeImport: 100,
		totalVolumeExport: 200,
		faction: "Antares",
		cogc: "MANUFACTURING",
	};
}

const getMatProps = () => ({ weight: 1.0, volume: 0.5 });
const PRICES: Record<string, number> = {
	C: 120,
	SIO: 50,
	MCG: 60,
	RAT: 200,
};
const getPrice = (t: string) => PRICES[t] || 10;

describe("empireChainGraph (consolidated hubs + % splits)", () => {
	it("routes unused/unsold Carbon (C) into the single Storage hub as a sole endpoint (100%)", () => {
		const planC = makePlan("c-base", "Carbon Extractor", "AB-101a");
		const evaluated = [
			makeEvaluated(planC, {
				C: { prod: 500, cons: 0, delta: 500 },
				RAT: { prod: 0, cons: 10, delta: -10 },
			}),
		];
		const externalFlows: EmpireChainExternalFlows = {
			schemaVersion: 1,
			empireId: "emp-1",
			days: 30,
			generatedAt: "2026-12-19T12:00:00Z",
			scopeUsers: [],
			cx: { openOrders: [], recentTrades: [] },
			contracts: [],
			storageTotals: [
				{
					ticker: "C",
					quantity: 12000,
					storeCount: 2,
					totalVolume: 6000,
					totalWeight: 12000,
				},
			],
			materialMeta: {
				C: { category: "elements", name: "carbon", weight: 1.0, volume: 0.5 },
			},
		};

		const graph = buildEmpireChainGraph({
			evaluatedPlans: evaluated,
			internalRoutes: [],
			primaryExchange: "IC1",
			externalFlows,
			getMatProps,
			getPrice,
			showStorage: true,
		});

		const storageNode = graph.nodes.find((n) => n.id === "storage-hub");
		expect(storageNode).toBeDefined();
		expect(graph.summary.storageEndpointCount).toBe(1);
		const carbonItem = storageNode?.storageItems?.find((i) => i.ticker === "C");
		expect(carbonItem?.isSoleEndpoint).toBe(true);
		expect(carbonItem?.sharePct).toBeCloseTo(100);
		expect(carbonItem?.stockQty).toBe(12000);

		const edgeToStorage = graph.edges.find(
			(e) => e.source === "base-c-base" && e.target === "storage-hub",
		);
		expect(edgeToStorage?.totalQtyPerDay).toBeCloseTo(500);
		expect(edgeToStorage?.items[0].sharePct).toBeCloseTo(100);
	});

	it("splits surplus with exact % across internal base, single Contracts Out hub, CX sell, and Storage", () => {
		const planA = makePlan("p-a", "Extractor", "XK-100a");
		const planB = makePlan("p-b", "Smelter", "XK-101b");
		const evaluated = [
			makeEvaluated(planA, { C: { prod: 1000, cons: 0, delta: 1000 } }),
			makeEvaluated(planB, {
				C: { prod: 0, cons: 200, delta: -200 },
				MCG: { prod: 400, cons: 0, delta: 400 },
			}),
		];
		const internalRoutes: EmpireSupplyRoute[] = [
			{
				ticker: "C",
				fromPlan: planA,
				toPlan: planB,
				qtyPerDay: 200,
				volPerDay: 100,
				wgtPerDay: 200,
				jumps: 1,
				parsecs: 10,
			},
		];
		const externalFlows: EmpireChainExternalFlows = {
			schemaVersion: 1,
			empireId: "emp-1",
			days: 30,
			generatedAt: "2026-12-19T12:00:00Z",
			scopeUsers: [],
			cx: {
				openOrders: [
					{
						orderId: "ord-1",
						ownerName: "xSupeFly",
						companyCode: "XSUP",
						exchange: "IC1",
						ticker: "C",
						side: "SELL",
						amount: 300,
						initialAmount: 300,
						limitAmount: 120,
						currency: "ICA",
						status: "PLACED",
						created: "2026-12-19T10:00:00Z",
					},
				],
				recentTrades: [
					{
						exchange: "IC1",
						ticker: "C",
						side: "SELL",
						currency: "ICA",
						totalQty: 6000, // 200/d (20%)
						dailyAvgQty: 200,
						avgPrice: 120,
						totalValue: 720_000,
						tradeCount: 9,
						lastTradeAt: "2026-12-19T10:00:00Z",
					},
				],
			},
			contracts: [
				{
					contractId: "ctr-1",
					localId: "CONT-42",
					name: "Carbon Supply",
					ownerName: "xSupeFly",
					companyCode: "XSUP",
					partnerName: "X3M Corp",
					partnerCode: "X3M",
					direction: "SELL",
					status: "PARTIALLY_FULFILLED",
					ticker: "C",
					amount: 2100,
					pickedUpAmount: 700,
					remainingAmount: 1400,
					dailyRate: 300, // 30%
					unitPrice: 115,
					currency: "ICA",
					termDays: 7,
					dueDate: "2026-12-25T00:00:00Z",
					isActive: true,
					isFulfilled: false,
				},
			],
			storageTotals: [],
			materialMeta: {},
		};

		const graph = buildEmpireChainGraph({
			evaluatedPlans: evaluated,
			internalRoutes,
			primaryExchange: "IC1",
			externalFlows,
			getMatProps,
			getPrice,
			showStorage: true,
		});

		// Consolidated: only 1 Contracts Out node and 1 Storage hub node
		expect(graph.nodes.filter((n) => n.kind === "contract_sell")).toHaveLength(
			1,
		);
		expect(graph.nodes.filter((n) => n.kind === "storage")).toHaveLength(1);

		const toInternal = graph.edges.find(
			(e) => e.source === "base-p-a" && e.target === "base-p-b",
		);
		const toContract = graph.edges.find(
			(e) => e.source === "base-p-a" && e.target === "contracts-out",
		);
		const toCx = graph.edges.find(
			(e) => e.source === "base-p-a" && e.target === "cx-sell-IC1",
		);
		const toStorage = graph.edges.find(
			(e) => e.source === "base-p-a" && e.target === "storage-hub",
		);

		expect(toInternal?.totalQtyPerDay).toBeCloseTo(200);
		expect(toInternal?.items[0].sharePct).toBeCloseTo(20);
		expect(toContract?.totalQtyPerDay).toBeCloseTo(300);
		expect(toContract?.items[0].sharePct).toBeCloseTo(30);
		expect(toCx?.totalQtyPerDay).toBeCloseTo(200);
		expect(toCx?.items[0].sharePct).toBeCloseTo(20);
		expect(toStorage?.totalQtyPerDay).toBeCloseTo(300);
		expect(toStorage?.items[0].sharePct).toBeCloseTo(30);

		const contractsNode = graph.nodes.find((n) => n.id === "contracts-out");
		expect(contractsNode?.partnerCount).toBe(1);
		expect(contractsNode?.contracts?.[0].partnerName).toBe("X3M Corp");

		const traced = traceConnectedChain("base-p-a", graph.edges);
		expect(traced.nodeIds.has("base-p-b")).toBe(true);
		expect(traced.nodeIds.has("contracts-out")).toBe(true);
		expect(traced.nodeIds.has("cx-sell-IC1")).toBe(true);
		expect(traced.nodeIds.has("storage-hub")).toBe(true);
	});

	it("uses actual open order qty instead of dividing by windowDays when no recent trades exist", () => {
		const planG = makePlan("g-base", "LB-599a (Live)", "LB-599a");
		const evaluated = [
			makeEvaluated(planG, { GAL: { prod: 370, cons: 0, delta: 370 } }),
		];
		const externalFlows: EmpireChainExternalFlows = {
			schemaVersion: 1,
			empireId: "emp-1",
			days: 30,
			isAllTime: false,
			effectiveDays: 30,
			generatedAt: "2026-12-19T12:00:00Z",
			scopeUsers: [],
			cx: {
				openOrders: [
					{
						orderId: "ord-gal",
						ownerName: "xSupeFly",
						companyCode: "XSUP",
						exchange: "IC1",
						ticker: "GAL",
						side: "SELL",
						amount: 111, // Should route 111 (30%), NOT 111/30 = 3.7 (1%)
						initialAmount: 111,
						limitAmount: 500,
						currency: "ICA",
						status: "PLACED",
						created: "2026-12-19T10:00:00Z",
					},
				],
				recentTrades: [],
			},
			contracts: [],
			storageTotals: [],
			materialMeta: {},
		};

		const graph = buildEmpireChainGraph({
			evaluatedPlans: evaluated,
			internalRoutes: [],
			primaryExchange: "IC1",
			externalFlows,
			getMatProps,
			getPrice,
			showStorage: true,
		});

		const toCx = graph.edges.find(
			(e) => e.source === "base-g-base" && e.target === "cx-sell-IC1",
		);
		const toStorage = graph.edges.find(
			(e) => e.source === "base-g-base" && e.target === "storage-hub",
		);
		expect(toCx?.totalQtyPerDay).toBeCloseTo(111);
		expect(toCx?.items[0].sharePct).toBeCloseTo(30);
		expect(toCx?.items[0].sourceDetail).toContain("Open order");
		expect(toStorage?.totalQtyPerDay).toBeCloseTo(259);
		expect(toStorage?.items[0].sharePct).toBeCloseTo(70);
	});

	it("shows all output tickers (SF, FF) on multi-output bases and splits parallel wires in per_material mode", () => {
		const planRef = makePlan("ref-base", "VH-778b (Live)", "VH-778b");
		const evaluated = [
			makeEvaluated(planRef, {
				SF: { prod: 15515, cons: 0, delta: 15515 },
				FF: { prod: 3448, cons: 0, delta: 3448 },
			}),
		];
		const externalFlows: EmpireChainExternalFlows = {
			schemaVersion: 1,
			empireId: "emp-1",
			days: 30,
			isAllTime: false,
			effectiveDays: 30,
			generatedAt: "2026-12-19T12:00:00Z",
			scopeUsers: [],
			cx: { openOrders: [], recentTrades: [] },
			contracts: [],
			storageTotals: [],
			materialMeta: {},
		};

		const grouped = buildEmpireChainGraph({
			evaluatedPlans: evaluated,
			internalRoutes: [],
			primaryExchange: "IC1",
			externalFlows,
			getMatProps,
			getPrice,
			showStorage: true,
			lineMode: "grouped",
		});
		const refNode = grouped.nodes.find((n) => n.id === "base-ref-base")!;
		expect(refNode.primaryMetric).toContain("SF");
		expect(refNode.primaryMetric).toContain("FF");
		expect(
			grouped.edges.filter(
				(e) => e.source === "base-ref-base" && e.target === "storage-hub",
			),
		).toHaveLength(1);

		const perMat = buildEmpireChainGraph({
			evaluatedPlans: evaluated,
			internalRoutes: [],
			primaryExchange: "IC1",
			externalFlows,
			getMatProps,
			getPrice,
			showStorage: true,
			lineMode: "per_material",
		});
		const edges = perMat.edges.filter(
			(e) => e.source === "base-ref-base" && e.target === "storage-hub",
		);
		expect(edges).toHaveLength(2);
		expect(edges[0].curveOffset).not.toBe(edges[1].curveOffset);
	});

	it("applies fixed user allocation rules (e.g. 15% CX, 20% Contracts, 65% Storage remainder)", () => {
		const planG = makePlan("g-fixed", "Fixed Base", "AB-202a");
		const evaluated = [
			makeEvaluated(planG, { GAL: { prod: 1000, cons: 0, delta: 1000 } }),
		];
		const externalFlows: EmpireChainExternalFlows = {
			schemaVersion: 1,
			empireId: "emp-1",
			days: 30,
			isAllTime: false,
			effectiveDays: 30,
			generatedAt: "2026-12-19T12:00:00Z",
			scopeUsers: [],
			cx: { openOrders: [], recentTrades: [] },
			contracts: [],
			storageTotals: [],
			materialMeta: {},
		};

		const graph = buildEmpireChainGraph({
			evaluatedPlans: evaluated,
			internalRoutes: [],
			primaryExchange: "IC1",
			externalFlows,
			getMatProps,
			getPrice,
			showStorage: true,
			allocationRules: {
				GAL: { mode: "fixed", cxPct: 15, contractPct: 20 },
			},
		});

		const toCx = graph.edges.find(
			(e) => e.source === "base-g-fixed" && e.target === "cx-sell-IC1",
		);
		const toCtr = graph.edges.find(
			(e) => e.source === "base-g-fixed" && e.target === "contracts-out",
		);
		const toSto = graph.edges.find(
			(e) => e.source === "base-g-fixed" && e.target === "storage-hub",
		);

		expect(toCx?.totalQtyPerDay).toBeCloseTo(150);
		expect(toCx?.items[0].sharePct).toBeCloseTo(15);
		expect(toCtr?.totalQtyPerDay).toBeCloseTo(200);
		expect(toCtr?.items[0].sharePct).toBeCloseTo(20);
		expect(toSto?.totalQtyPerDay).toBeCloseTo(650);
		expect(toSto?.items[0].sharePct).toBeCloseTo(65);
		expect(toSto?.items[0].sourceDetail).toContain("Fixed remainder");
	});

	it("builds CX Sell linked daily revenue leaderboard and flags missing inputs until covered or marked CX Buy", () => {
		const planSell = makePlan("p-sell", "Seller Base", "XY-010a");
		const evaluated = [
			makeEvaluated(planSell, {
				C: { prod: 100, cons: 0, delta: 100 }, // 100 * 120 = 12,000/d
				RAT: { prod: 0, cons: 20, delta: -20 }, // missing! (not covered & not cx_buy)
				MCG: { prod: 50, cons: 0, delta: 50 }, // 50 * 60 = 3,000/d
			}),
		];

		// When RAT is marked as "produce" (not covered internally) -> triggers warning
		const gWarn = buildEmpireChainGraph({
			evaluatedPlans: evaluated,
			internalRoutes: [],
			primaryExchange: "IC1",
			externalFlows: null,
			getMatProps,
			getPrice,
			showStorage: true,
			inputSourcingRules: { RAT: "produce" },
		});
		const sellerNode = gWarn.nodes.find((n) => n.id === "base-p-sell")!;
		expect(sellerNode.missingInputs).toHaveLength(1);
		expect(sellerNode.missingInputs?.[0].ticker).toBe("RAT");
		expect(gWarn.summary.missingInputBaseCount).toBe(1);
		expect(gWarn.summary.missingInputMaterialCount).toBe(1);
		expect(gWarn.nodes.find((n) => n.id === "cx-buy-IC1")).toBeUndefined();

		// CX Sell leaderboard ranks C (#1, 12k, 80%) ahead of MCG (#2, 3k, 20%)
		const cxSell = gWarn.nodes.find((n) => n.id === "cx-sell-IC1")!;
		expect(cxSell.linkedRevenuePerDay).toBeCloseTo(15000);
		expect(cxSell.cxSellLeaderboard?.[0].ticker).toBe("C");
		expect(cxSell.cxSellLeaderboard?.[0].sharePct).toBeCloseTo(80);
		expect(cxSell.cxSellLeaderboard?.[1].ticker).toBe("MCG");
		expect(cxSell.cxSellLeaderboard?.[1].sharePct).toBeCloseTo(20);

		// Default (unconfigured) treats RAT as CX Buy -> clears warning and adds CX Buy node
		const gCleared = buildEmpireChainGraph({
			evaluatedPlans: evaluated,
			internalRoutes: [],
			primaryExchange: "IC1",
			externalFlows: null,
			getMatProps,
			getPrice,
			showStorage: true,
		});
		expect(gCleared.summary.missingInputBaseCount).toBe(0);
		expect(gCleared.summary.missingInputMaterialCount).toBe(0);
		expect(gCleared.nodes.find((n) => n.id === "cx-buy-IC1")).toBeDefined();
	});

	it("collapses plans into Sector super-nodes and reroutes exact % across sectors (Metals 300 AL -> 20% Shipbuilding)", () => {
		const pMetal = makePlan("p-al", "Smelter", "AA-100a");
		const pShip = makePlan("p-ship", "Shipyard", "AA-200b");
		const evaluated = [
			makeEvaluated(pMetal, { AL: { prod: 300, cons: 0, delta: 300 } }),
			makeEvaluated(pShip, { AL: { prod: 0, cons: 100, delta: -100 } }),
		];
		const graph = buildEmpireChainGraph({
			evaluatedPlans: evaluated,
			internalRoutes: [],
			primaryExchange: "IC1",
			externalFlows: null,
			getMatProps,
			getPrice,
			viewMode: "sectors",
			sectors: [
				{ id: "sec-metals", name: "Metals", color: "#94a3b8" },
				{ id: "sec-ship", name: "Shipbuilding", color: "#38bdf8" },
			],
			planSectors: {
				"p-al": "sec-metals",
				"p-ship": "sec-ship",
			},
			sectorTransfers: [
				{
					id: "st-1",
					fromSectorId: "sec-metals",
					toSectorId: "sec-ship",
					ticker: "AL",
					mode: "pct",
					pct: 20,
				},
			],
		});

		const metalSec = graph.nodes.find((n) => n.id === "base-sector:sec-metals");
		const shipSec = graph.nodes.find((n) => n.id === "base-sector:sec-ship");
		expect(metalSec?.kind).toBe("sector");
		expect(shipSec?.kind).toBe("sector");

		const edge = graph.edges.find(
			(e) =>
				e.source === "base-sector:sec-metals" &&
				e.target === "base-sector:sec-ship",
		);
		expect(edge).toBeDefined();
		// 20% explicit rule routes 60 AL/d + automatic matching of remaining deficit (40 AL/d) = 100 AL/d total
		expect(edge?.items.some((i) => i.ticker === "AL")).toBe(true);
		expect(edge?.items[0].qtyPerDay).toBeGreaterThanOrEqual(60);

		// Filtering to Metals only hides Shipbuilding
		const filtered = buildEmpireChainGraph({
			evaluatedPlans: evaluated,
			internalRoutes: [],
			primaryExchange: "IC1",
			externalFlows: null,
			getMatProps,
			getPrice,
			viewMode: "sectors",
			sectors: [
				{ id: "sec-metals", name: "Metals", color: "#94a3b8" },
				{ id: "sec-ship", name: "Shipbuilding", color: "#38bdf8" },
			],
			planSectors: {
				"p-al": "sec-metals",
				"p-ship": "sec-ship",
			},
			selectedSectorIds: ["sec-metals"],
		});
		expect(
			filtered.nodes.find((n) => n.id === "base-sector:sec-metals"),
		).toBeDefined();
		expect(
			filtered.nodes.find((n) => n.id === "base-sector:sec-ship"),
		).toBeUndefined();
	});

	it("builds WCB co-op demo from real buildProductionChain with hideCxSells, hideContractsOut, owner POV, and cross-owner CTR edges", () => {
		const demo = buildWcbCoopDemoData({
			currentUserName: "Exupery",
			buildings: [
				{ ticker: "EXT", name: "Extractor", category: "Resource Extraction" },
				{ ticker: "SME", name: "Smelter", category: "Metallurgy" },
				{ ticker: "SKF", name: "Shipyard", category: "Manufacturing" },
				{ ticker: "ELP", name: "Electronics", category: "Electronics" },
			],
			recipes: [
				{
					id: "ext-ALO",
					madeIn: "EXT",
					duration: 43200,
					outputs: [{ ticker: "ALO", amount: 35 }],
					inputs: [],
				},
				{
					id: "r-al",
					madeIn: "SME",
					duration: 36000,
					outputs: [{ ticker: "AL", amount: 3 }],
					inputs: [{ ticker: "ALO", amount: 3 }],
				},
				{
					id: "r-wcb",
					madeIn: "SKF",
					duration: 86400,
					outputs: [{ ticker: "WCB", amount: 1 }],
					inputs: [{ ticker: "AL", amount: 100 }],
				},
				{
					id: "r-ffc",
					madeIn: "ELP",
					duration: 86400,
					outputs: [{ ticker: "FFC", amount: 1 }],
					inputs: [{ ticker: "AL", amount: 20 }],
				},
			],
		});
		const g = buildEmpireChainGraph({
			evaluatedPlans: demo.evaluatedPlans,
			internalRoutes: demo.internalRoutes,
			primaryExchange: "IC1",
			externalFlows: demo.externalFlows,
			getMatProps,
			getPrice,
			hideCxSells: true,
			hideContractsOut: true,
			showStorage: false,
			currentUserName: "Exupery",
			sectors: demo.sectors,
			planSectors: demo.planSectors,
			inputSourcingRules: demo.inputSourcingRules,
		});

		expect(g.nodes.filter((n) => n.kind === "cx_sell")).toHaveLength(0);
		expect(g.nodes.filter((n) => n.kind === "contract_sell")).toHaveLength(0);
		expect(g.nodes.filter((n) => n.kind === "storage")).toHaveLength(0);
		expect(
			g.nodes.some((n) => n.kind === "base" && n.id === "base-wcb-demo-COORD"),
		).toBe(true);
		expect(
			g.nodes.some((n) => n.kind === "base" && n.id === "base-wcb-demo-EXT"),
		).toBe(true);
		expect(
			g.nodes.some((n) => n.kind === "base" && n.id === "base-wcb-demo-SME"),
		).toBe(true);
		expect(
			g.nodes.some((n) => n.kind === "base" && n.id === "base-wcb-demo-ELP"),
		).toBe(true);
		expect(
			g.edges.some((e) => e.isCrossOwner && e.label.startsWith("CTR ·")),
		).toBe(true);
		expect(g.edges.some((e) => e.target === "base-wcb-demo-COORD")).toBe(true);
	});
});

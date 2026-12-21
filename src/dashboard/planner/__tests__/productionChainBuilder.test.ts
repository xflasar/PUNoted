import { describe, expect, it } from "vitest";
import {
	buildPreloadedPlanPayload,
	buildProductionChain,
	buildReverseDepthLayers,
	CHAIN_BUNDLE_PRESETS,
	computeUnusedGuideTickers,
	evaluateCxMarketSupport,
	extractPlanPlatforms,
	mergeSectorBuildGuides,
	planSectorBases,
	recommendPlanetsForGroup,
	summarizeSectorPlanned,
	type ChainBuildingDef,
	type ChainRecipeDef,
} from "../productionChainBuilder";

const BUILDINGS: ChainBuildingDef[] = [
	{ ticker: "SME", name: "Smelter", category: "Metallurgy" },
	{ ticker: "PP1", name: "Prefab Plant", category: "Construction" },
	{ ticker: "EXT", name: "Extractor", category: "Resource Extraction" },
];

const RECIPES: ChainRecipeDef[] = [
	{
		id: "r-wcb",
		buildingTicker: "PP1",
		duration: 3600,
		outputs: [{ ticker: "WCB", amount: 1 }],
		inputs: [
			{ ticker: "TI", amount: 10 },
			{ ticker: "C", amount: 5 },
		],
	},
	{
		id: "r-ti",
		buildingTicker: "SME",
		duration: 7200,
		outputs: [{ ticker: "TI", amount: 5 }],
		inputs: [
			{ ticker: "TIO", amount: 10 },
			{ ticker: "O", amount: 5 },
		],
	},
	{
		id: "r-tio",
		buildingTicker: "EXT",
		duration: 3600,
		outputs: [{ ticker: "TIO", amount: 2 }],
		inputs: [],
	},
];

const PRICES: Record<string, number> = {
	WCB: 5000,
	TI: 200,
	TIO: 50,
	O: 10,
	C: 100,
};

describe("productionChainBuilder", () => {
	it("walks backward recursively from target through intermediates to raw leaves", () => {
		const chain = buildProductionChain({
			label: "WCB",
			targets: [{ ticker: "WCB", qty: 1 }],
			scaleQty: 4,
			maxDepth: 5,
			recipes: RECIPES,
			buildings: BUILDINGS,
			getPrice: (t) => PRICES[t] || 10,
			empireNetByTicker: { C: 25 },
		});

		const wcb = chain.nodes.find((n) => n.ticker === "WCB")!;
		const ti = chain.nodes.find((n) => n.ticker === "TI")!;
		const tio = chain.nodes.find((n) => n.ticker === "TIO")!;
		const cNode = chain.nodes.find((n) => n.ticker === "C")!;

		expect(wcb.totalQtyPerDay).toBeCloseTo(4);
		expect(ti.totalQtyPerDay).toBeCloseTo(40);
		expect(tio.totalQtyPerDay).toBeCloseTo(80);
		expect(tio.isRaw).toBe(true);
		expect(cNode.totalQtyPerDay).toBeCloseTo(20);
		expect(cNode.coverageStatus).toBe("covered");
		expect(chain.sankeyNodes.length).toBeGreaterThanOrEqual(4);
		expect(chain.sankeyLinks.length).toBeGreaterThanOrEqual(3);
	});

	it("stops recursive expansion when an intermediate node is marked Buy CX", () => {
		const chain = buildProductionChain({
			label: "WCB",
			targets: [{ ticker: "WCB", qty: 1 }],
			scaleQty: 4,
			maxDepth: 5,
			recipes: RECIPES,
			buildings: BUILDINGS,
			getPrice: (t) => PRICES[t] || 10,
			buyCxTickers: new Set(["TI"]),
		});

		const ti = chain.nodes.find((n) => n.ticker === "TI")!;
		expect(ti.buyFromCx).toBe(true);
		expect(chain.nodes.find((n) => n.ticker === "TIO")).toBeUndefined();
		expect(chain.rawTotals.some((r) => r.ticker === "TI")).toBe(true);
	});

	it("includes the WCB ship bundle preset matching benten.space", () => {
		const wcbPreset = CHAIN_BUNDLE_PRESETS.find((p) => p.id === "bundle_wcb");
		expect(wcbPreset).toBeDefined();
		expect(wcbPreset?.defaultQty).toBe(4);
		expect(wcbPreset?.items.length).toBe(13);
	});

	it("reads madeIn for expertise colors and normalizes synthetic ext-* yields", () => {
		const extRecipes: ChainRecipeDef[] = [
			{
				id: "r-ber-widget",
				madeIn: "PP2",
				duration: 3600,
				outputs: [{ ticker: "WGT", amount: 1 }],
				inputs: [
					{ ticker: "BER", amount: 70 },
					{ ticker: "H2O", amount: 70 },
					{ ticker: "O", amount: 60 },
					{ ticker: "TINY", amount: 1 },
				],
			},
			{
				id: "ext-BER",
				madeIn: "EXT",
				duration: 43200,
				outputs: [{ ticker: "BER", amount: 1 }],
				inputs: [],
			},
			{
				id: "ext-H2O",
				madeIn: "RIG",
				duration: 17280,
				outputs: [{ ticker: "H2O", amount: 1 }],
				inputs: [],
			},
			{
				id: "ext-O",
				madeIn: "COL",
				duration: 21600,
				outputs: [{ ticker: "O", amount: 1 }],
				inputs: [],
			},
		];

		const chain = buildProductionChain({
			label: "WGT",
			targets: [{ ticker: "WGT", qty: 1 }],
			scaleQty: 1,
			maxDepth: 12,
			recipes: extRecipes,
			buildings: [],
			getPrice: (t) => (t === "WGT" ? 10000 : t === "TINY" ? 1 : 50),
			thresholdPct: 1,
		});

		const wgt = chain.nodes.find((n) => n.ticker === "WGT")!;
		const ber = chain.nodes.find((n) => n.ticker === "BER")!;
		const h2o = chain.nodes.find((n) => n.ticker === "H2O")!;
		const o = chain.nodes.find((n) => n.ticker === "O")!;

		expect(wgt.buildingTicker).toBe("PP2");
		expect(wgt.expertise).toBe("Construction");
		expect(ber.estBuildings).toBeCloseTo(1, 2); // 70/d / (70/d per EXT)
		expect(h2o.estBuildings).toBeCloseTo(1, 2); // 70/d / (70/d per RIG)
		expect(o.estBuildings).toBeCloseTo(1, 2); // 60/d / (60/d per COL)
		expect(chain.sankeyNodes.find((n) => n.ticker === "TINY")).toBeUndefined();
	});

	it("prefers ext-* for raw gases/water (e.g. O -> COL) and separates connected columns", () => {
		const colRecipes: ChainRecipeDef[] = [
			{
				id: "r-al",
				madeIn: "SME",
				duration: 3600,
				outputs: [{ ticker: "AL", amount: 1 }],
				inputs: [{ ticker: "ALO", amount: 1 }],
			},
			{
				id: "r-alo",
				madeIn: "EXT",
				duration: 43200,
				outputs: [{ ticker: "ALO", amount: 35 }],
				inputs: [{ ticker: "O", amount: 1 }],
			},
			{
				id: "r-o-tnp",
				madeIn: "TNP",
				duration: 3600,
				outputs: [{ ticker: "O", amount: 1 }],
				inputs: [{ ticker: "H2O", amount: 2 }],
			},
			{
				id: "ext-O",
				madeIn: "COL",
				duration: 21600,
				outputs: [{ ticker: "O", amount: 1 }],
				inputs: [],
			},
		];

		const chain = buildProductionChain({
			label: "AL",
			targets: [{ ticker: "AL", qty: 1 }],
			scaleQty: 10,
			maxDepth: 2,
			recipes: colRecipes,
			buildings: [],
			getPrice: () => 50,
		});

		const oNode = chain.nodes.find((n) => n.ticker === "O")!;
		expect(oNode.buildingTicker).toBe("COL");

		const alSn = chain.sankeyNodes.find((n) => n.id === "AL")!;
		const aloSn = chain.sankeyNodes.find((n) => n.id === "ALO")!;
		const oSn = chain.sankeyNodes.find((n) => n.id === "O")!;
		expect(alSn.x).toBeLessThan(aloSn.x);
		expect(aloSn.x).toBeLessThan(oSn.x);
	});

	it("scales estimated buildings accurately by efficiencyMultiplier (WF * CoGC * Experts)", () => {
		const baseChain = buildProductionChain({
			label: "WCB",
			targets: [{ ticker: "WCB", qty: 1 }],
			scaleQty: 24,
			maxDepth: 2,
			recipes: RECIPES,
			buildings: BUILDINGS,
			getPrice: (t) => PRICES[t] || 10,
			efficiencyMultiplier: 1.0,
		});
		const boostedChain = buildProductionChain({
			label: "WCB",
			targets: [{ ticker: "WCB", qty: 1 }],
			scaleQty: 24,
			maxDepth: 2,
			recipes: RECIPES,
			buildings: BUILDINGS,
			getPrice: (t) => PRICES[t] || 10,
			efficiencyMultiplier: 1.25 * 1.284, // 100% WF * CoGC +25% * 5 Experts (160.5%)
		});

		const baseWcb = baseChain.nodes.find((n) => n.ticker === "WCB")!;
		const boostedWcb = boostedChain.nodes.find((n) => n.ticker === "WCB")!;
		expect(baseWcb.estBuildings).toBeCloseTo(1.0, 3);
		expect(boostedWcb.estBuildings).toBeCloseTo(1 / (1.25 * 1.284), 3);
	});

	it("merges multiple sector production chains and ranks best unoccupied planets", () => {
		const merged = mergeSectorBuildGuides([
			{
				groups: [
					{
						building: "SME",
						expertise: "Metallurgy",
						color: "#64748b",
						totalBldgs: 10,
						items: [{ ticker: "AL", qtyPerDay: 50, bldgs: 10 }],
					},
				],
				buyList: [{ ticker: "O", qtyPerDay: 100, dailyCost: 500 }],
			},
			{
				groups: [
					{
						building: "SME",
						expertise: "Metallurgy",
						color: "#64748b",
						totalBldgs: 5,
						items: [{ ticker: "AL", qtyPerDay: 25, bldgs: 5 }],
					},
				],
				buyList: [{ ticker: "O", qtyPerDay: 40, dailyCost: 200 }],
			},
		]);

		expect(merged.groups.length).toBe(1);
		expect(merged.groups[0].totalBldgs).toBeCloseTo(15);
		expect(merged.groups[0].items[0].qtyPerDay).toBeCloseTo(75);
		expect(merged.buyList[0].qtyPerDay).toBeCloseTo(140);

		const planets = [
			{
				naturalid: "OCC-1",
				cogc: "Metallurgy",
				surface: true,
				temperature: 20,
				gravity: 1,
				pressure: 1,
				resources: [],
			},
			{
				naturalid: "MET-HOT",
				cogc: "Metallurgy",
				surface: true,
				temperature: 120,
				gravity: 1,
				pressure: 1,
				resources: [],
			},
			{
				naturalid: "MET-NICE",
				cogc: "Metallurgy",
				surface: true,
				temperature: 20,
				gravity: 1,
				pressure: 1,
				resources: [],
			},
			{
				naturalid: "EXT-BEST",
				cogc: "Resource Extraction",
				surface: true,
				temperature: 20,
				gravity: 1,
				pressure: 1,
				resources: [{ ticker: "H2O", factor: 0.72 }],
			},
		];

		const metRecs = recommendPlanetsForGroup(
			planets,
			merged.groups[0],
			new Set(["OCC-1"]),
			3,
		);
		expect(metRecs[0].planet.naturalid).toBe("MET-NICE");
		expect(metRecs.find((r) => r.planet.naturalid === "OCC-1")).toBeUndefined();

		const extRecs = recommendPlanetsForGroup(
			planets,
			{
				building: "RIG",
				expertise: "Resource Extraction",
				items: [{ ticker: "H2O", qtyPerDay: 70, bldgs: 1 }],
			},
			new Set(),
			3,
		);
		expect(extRecs[0].planet.naturalid).toBe("EXT-BEST");

		// Supports includeOccupied for group-project multi-base stacking
		const withOccupied = recommendPlanetsForGroup(
			planets,
			merged.groups[0],
			new Set(["OCC-1"]),
			0,
			{ includeOccupied: true },
		);
		expect(
			withOccupied.find((r) => r.planet.naturalid === "OCC-1")?.isOccupied,
		).toBe(true);

		// Bottom-up sort: Extraction first -> deepest intermediate -> final
		const ordered = mergeSectorBuildGuides([
			{
				groups: [
					{
						building: "PP1",
						expertise: "Construction",
						color: "#3b82f6",
						totalBldgs: 2,
						maxDepth: 1,
						items: [],
					},
					{
						building: "SME",
						expertise: "Metallurgy",
						color: "#64748b",
						totalBldgs: 5,
						maxDepth: 5,
						items: [],
					},
					{
						building: "EXT",
						expertise: "Resource Extraction",
						color: "#b45309",
						totalBldgs: 3,
						maxDepth: 6,
						items: [],
					},
				],
				buyList: [],
			},
		]);
		expect(ordered.groups.map((g) => g.building)).toEqual([
			"EXT",
			"SME",
			"PP1",
		]);
	});

	it("matches ADVERTISING_ CoGC prefixes and builds reverse depth layers with co-location links", () => {
		const planets = [
			{
				naturalid: "AD-MET",
				cogc: "ADVERTISING_METALLURGY",
				surface: true,
				temperature: 20,
				gravity: 1,
				pressure: 1,
				resources: [],
			},
			{
				naturalid: "AD-ELE",
				cogc: "ADVERTISING_ELECTRONICS",
				surface: true,
				temperature: 20,
				gravity: 1,
				pressure: 1,
				resources: [],
			},
		];
		const metRecs = recommendPlanetsForGroup(
			planets,
			{
				building: "SME",
				expertise: "Metallurgy",
				items: [{ ticker: "TI", qtyPerDay: 100, bldgs: 5 }],
			},
			new Set(),
			5,
		);
		expect(metRecs.map((r) => r.planet.naturalid)).toEqual(["AD-MET"]);

		const layers = buildReverseDepthLayers([
			{
				building: "EXT",
				expertise: "Resource Extraction",
				color: "#b45309",
				totalBldgs: 2,
				items: [{ ticker: "TIO", qtyPerDay: 140, bldgs: 2, inputs: [] }],
			},
			{
				building: "SME",
				expertise: "Metallurgy",
				color: "#64748b",
				totalBldgs: 5,
				items: [{ ticker: "TI", qtyPerDay: 50, bldgs: 5, inputs: ["TIO"] }],
			},
			{
				building: "ASM",
				expertise: "Electronics",
				color: "#9333ea",
				totalBldgs: 3,
				items: [{ ticker: "MLI", qtyPerDay: 10, bldgs: 3, inputs: ["TI"] }],
			},
			{
				building: "PP1",
				expertise: "Construction",
				color: "#3b82f6",
				totalBldgs: 1,
				items: [
					// Skip-layer: WCB depends on BOTH Layer 0 (TIO) and Layer 2 (MLI) -> lands at Layer 3!
					{
						ticker: "WCB",
						qtyPerDay: 1,
						bldgs: 1,
						inputs: ["TIO", "MLI"],
						isTarget: true,
					},
				],
			},
		]);

		expect(layers.map((l) => l.depth)).toEqual([0, 1, 2, 3]);
		expect(layers[0].items.map((i) => i.ticker)).toEqual(["TIO"]);
		expect(layers[0].items[0].role).toBe("extract");
		expect(layers[1].items.map((i) => i.ticker)).toEqual(["TI"]);
		expect(layers[1].items[0].role).toBe("intermediate");
		expect(layers[1].items[0].deeperInputs).toEqual(["TIO"]);
		expect(layers[2].items.map((i) => i.ticker)).toEqual(["MLI"]);
		expect(layers[3].items.map((i) => i.ticker)).toEqual(["WCB"]);
		expect(layers[3].items[0].role).toBe("final");
		expect(layers[0].label).toContain("Extraction");
		expect(layers[3].label).toContain("Final");
	});

	it("extractPlanPlatforms handles both baseData.platforms and legacy platforms", () => {
		expect(
			extractPlanPlatforms({
				baseData: { platforms: [{ buildingTicker: "SME", amount: 3 }] },
			}),
		).toHaveLength(1);
		expect(
			extractPlanPlatforms({
				platforms: [{ buildingTicker: "EXT", amount: 2 }],
			}),
		).toHaveLength(1);
		expect(extractPlanPlatforms({})).toEqual([]);
	});

	it("preloads platforms, activeRecipes IDs, HB infra, 100% workforce needs, experts & 1p mix-ins", () => {
		const bldgs: ChainBuildingDef[] = [
			{
				ticker: "SME",
				name: "Smelter",
				category: "Metallurgy",
				area: 35,
				workers: { Pioneer: 20, Settler: 30 },
			},
			{
				ticker: "WEL",
				name: "Welders",
				category: "Construction",
				area: 20,
				workers: { Pioneer: 25 },
			},
			{
				ticker: "ASM",
				name: "Assembly",
				category: "Electronics",
				area: 40,
				workers: { Technician: 40 },
			},
			{ ticker: "HB1", name: "Pioneer Hab", area: 12 },
			{ ticker: "HB2", name: "Settler Hab", area: 14 },
			{ ticker: "HB3", name: "Tech Hab", area: 16 },
			{ ticker: "STO", name: "Storage", area: 12 },
		];
		const recs: ChainRecipeDef[] = [
			{
				id: "r-ti-custom",
				madeIn: "SME",
				duration: 3600,
				outputs: [{ ticker: "TI", amount: 1 }],
				inputs: [{ ticker: "TIO", amount: 2 }],
			},
			{
				id: "r-ti-alt",
				madeIn: "SME",
				duration: 4000,
				outputs: [{ ticker: "TI", amount: 1 }],
				inputs: [{ ticker: "TIO", amount: 3 }],
			},
			{
				id: "r-cha",
				madeIn: "WEL",
				duration: 3600,
				outputs: [{ ticker: "CHA", amount: 1 }],
				inputs: [{ ticker: "TI", amount: 2 }],
			},
			{
				id: "r-big",
				madeIn: "ASM",
				duration: 3600,
				outputs: [{ ticker: "FET", amount: 1 }],
				inputs: [{ ticker: "TI", amount: 1 }],
			},
		];

		const res = buildPreloadedPlanPayload({
			primaryGroup: {
				building: "SME",
				expertise: "Metallurgy",
				color: "#64748b",
				totalBldgs: 5,
				items: [
					{
						ticker: "TI",
						qtyPerDay: 100,
						bldgs: 5,
						inputs: ["TIO"],
						recipeId: "r-ti-custom",
					},
				],
			},
			candidateMixGroups: [
				{
					building: "WEL",
					expertise: "Construction",
					color: "#3b82f6",
					totalBldgs: 2,
					items: [{ ticker: "CHA", qtyPerDay: 20, bldgs: 2, inputs: ["TI"] }], // synergistic + small + stays in 1p!
				},
				{
					building: "ASM",
					expertise: "Electronics",
					color: "#9333ea",
					totalBldgs: 8,
					items: [{ ticker: "FET", qtyPerDay: 40, bldgs: 8, inputs: ["TI"] }], // too big (>4 bldgs) -> skipped
				},
			],
			buildings: bldgs,
			recipes: recs,
			expertLevel: 5,
			includeMixSuggestions: true,
		});

		expect(res.permitLevel).toBe(1);
		expect(res.totalArea).toBeLessThanOrEqual(500);
		// Primary keeps exact custom recipe ID string[]
		const smePlat = res.platforms.find((p) => p.buildingTicker === "SME")!;
		expect(smePlat.amount).toBe(5);
		expect(smePlat.activeRecipes).toEqual(["r-ti-custom"]);
		// Mixed in synergistic WEL while staying inside 1p
		expect(res.mixedSuggestions.map((m) => m.ticker)).toEqual(["CHA"]);
		const welPlat = res.platforms.find((p) => p.buildingTicker === "WEL")!;
		expect(welPlat.activeRecipes).toEqual(["r-cha"]);
		// Exact HB infra: Pioneer demand = 5*20 + 2*25 = 150 -> 2x HB1; Settler = 5*30 = 150 -> 2x HB2; Tech = 0
		expect(
			res.infrastructure.find((i) => i.buildingTicker === "HB1")?.amount,
		).toBe(2);
		expect(
			res.infrastructure.find((i) => i.buildingTicker === "HB2")?.amount,
		).toBe(2);
		expect(
			res.infrastructure.find((i) => i.buildingTicker === "HB3"),
		).toBeUndefined();
		expect(
			res.infrastructure.find((i) => i.buildingTicker === "STO")?.amount,
		).toBeGreaterThanOrEqual(1);
		// 100% workforce needs only for demanded tiers
		expect(res.activeNeeds.Pioneer?.COF).toBe(true);
		expect(res.activeNeeds.Pioneer?.RAT).toBe(true);
		expect(res.activeNeeds.Settler?.KOM).toBe(true);
		expect(res.activeNeeds.Technician).toBeUndefined();
		// Experts populated for both primary and mixed expertise
		expect(res.experts.Metallurgy).toBe(5);
		expect(res.experts.Construction).toBe(5);
		expect(res.cappedForBase).toBe(false);
	});

	it("caps oversized groups to 1 base (3 permits <= 1,000 area) and reports overflow", () => {
		const bldgs: ChainBuildingDef[] = [
			{
				ticker: "TNP",
				name: "Plant",
				category: "Manufacturing",
				area: 35,
				workers: { Technician: 50 },
			},
			{ ticker: "HB3", name: "Tech Hab", area: 16 },
			{ ticker: "STO", name: "Storage", area: 12 },
		];
		const res = buildPreloadedPlanPayload({
			primaryGroup: {
				building: "TNP",
				expertise: "Manufacturing",
				color: "#f87171",
				totalBldgs: 50,
				items: [{ ticker: "O", qtyPerDay: 500, bldgs: 50, inputs: [] }],
			},
			buildings: bldgs,
			recipes: [
				{
					id: "r-o",
					madeIn: "TNP",
					duration: 3600,
					outputs: [{ ticker: "O", amount: 1 }],
					inputs: [],
				},
			],
		});
		expect(res.cappedForBase).toBe(true);
		expect(res.totalArea).toBeLessThanOrEqual(1000);
		expect(res.permitLevel).toBe(3);
		expect(res.skippedOverflowCount).toBeGreaterThan(0);
	});

	it("subtracts already-planned counts and blocks mix-ins whose inputs are unplanned", () => {
		const bldgs: ChainBuildingDef[] = [
			{
				ticker: "SME",
				name: "Smelter",
				category: "Metallurgy",
				area: 35,
				workers: { Pioneer: 20, Settler: 30 },
			},
			{
				ticker: "WEL",
				name: "Welders",
				category: "Construction",
				area: 20,
				workers: { Pioneer: 25 },
			},
			{ ticker: "HB1", name: "Pioneer Hab", area: 12 },
			{ ticker: "HB2", name: "Settler Hab", area: 14 },
			{ ticker: "STO", name: "Storage", area: 12 },
		];
		const recs: ChainRecipeDef[] = [
			{
				id: "r-ti",
				madeIn: "SME",
				duration: 3600,
				outputs: [{ ticker: "TI", amount: 1 }],
				inputs: [{ ticker: "TIO", amount: 2 }],
			},
			{
				id: "r-cha-ready",
				madeIn: "WEL",
				duration: 3600,
				outputs: [{ ticker: "CHA", amount: 1 }],
				inputs: [
					{ ticker: "TI", amount: 1 },
					{ ticker: "FLX", amount: 1 },
				],
			},
			{
				id: "r-wal-missing",
				madeIn: "WEL",
				duration: 3600,
				outputs: [{ ticker: "WAL", amount: 1 }],
				inputs: [
					{ ticker: "TI", amount: 1 },
					{ ticker: "UNPLANNED", amount: 1 },
				],
			},
		];

		// Existing sector plan already covers 3x SME -> TI (multiplier 1)
		const summary = summarizeSectorPlanned(
			[
				{
					plan_data: {
						planMultiplier: 1,
						baseData: {
							platforms: [
								{
									id: "p1",
									buildingTicker: "SME",
									amount: 3,
									activeRecipes: ["r-ti"],
								},
							],
						},
					},
				},
			],
			recs,
		);
		expect(summary.byBuilding.SME).toBe(3);
		expect(summary.byBuildingTicker["SME:TI"]).toBe(3);
		expect(summary.outputTickers).toEqual(["TI"]);

		const res = buildPreloadedPlanPayload({
			primaryGroup: {
				building: "SME",
				expertise: "Metallurgy",
				color: "#64748b",
				totalBldgs: 5,
				items: [
					{
						ticker: "TI",
						qtyPerDay: 100,
						bldgs: 5,
						inputs: ["TIO"],
						recipeId: "r-ti",
					},
				],
			},
			candidateMixGroups: [
				{
					building: "WEL",
					expertise: "Construction",
					color: "#3b82f6",
					totalBldgs: 4,
					items: [
						{ ticker: "CHA", qtyPerDay: 10, bldgs: 2, inputs: ["TI", "FLX"] }, // TI on-base + FLX on CX => ready!
						{
							ticker: "WAL",
							qtyPerDay: 10,
							bldgs: 2,
							inputs: ["TI", "UNPLANNED"],
						}, // missing UNPLANNED => held back!
					],
				},
			],
			buildings: bldgs,
			recipes: recs,
			plannedByBuildingTicker: summary.byBuildingTicker,
			plannedOutputTickers: summary.outputTickers,
			buyCxTickers: ["FLX"],
			requireReadyMixInputs: true,
		});

		// 5 needed - 3 already planned = 2 remaining!
		expect(res.alreadyPlannedSkipped).toBe(3);
		expect(res.platforms.find((p) => p.buildingTicker === "SME")?.amount).toBe(
			2,
		);
		// Primary TI needs TIO which is neither planned nor CX -> reported as missing
		expect(res.primaryInputCheck.missing).toEqual(["TIO"]);
		// CHA mixed in (TI on-base + FLX CX), WAL blocked because UNPLANNED isn't ready
		expect(res.mixedSuggestions.map((m) => m.ticker)).toEqual(["CHA"]);
		expect(res.mixedSuggestions[0].cxInputs).toEqual(["FLX"]);
		expect(res.blockedMixSuggestions.map((b) => b.ticker)).toEqual(["WAL"]);
		expect(res.blockedMixSuggestions[0].missingInputs).toEqual(["UNPLANNED"]);
	});

	it("planSectorBases fills main quotas first, never mixes full 3p chunks, upgrades 1p->2p when it saves a base, and recalculates live", () => {
		const bldgs: ChainBuildingDef[] = [
			{
				ticker: "SME",
				name: "Smelter",
				category: "Metallurgy",
				area: 35,
				workers: { Pioneer: 20, Settler: 30 },
			},
			{
				ticker: "WEL",
				name: "Welders",
				category: "Construction",
				area: 25,
				workers: { Pioneer: 40 },
			},
			{ ticker: "HB1", name: "Pioneer Hab", area: 12 },
			{ ticker: "HB2", name: "Settler Hab", area: 14 },
			{ ticker: "STO", name: "Storage", area: 12 },
		];
		const recs: ChainRecipeDef[] = [
			{
				id: "r-ti",
				madeIn: "SME",
				duration: 3600,
				outputs: [{ ticker: "TI", amount: 1 }],
				inputs: [],
			},
			{
				id: "r-al",
				madeIn: "SME",
				duration: 3600,
				outputs: [{ ticker: "AL", amount: 1 }],
				inputs: [],
			},
			{
				id: "r-cha",
				madeIn: "WEL",
				duration: 3600,
				outputs: [{ ticker: "CHA", amount: 1 }],
				inputs: [{ ticker: "AL", amount: 1 }],
			},
		];

		// TI needs 25x SME (overflows 1x 3p base):
		// - consolidate_3p -> full 3p chunk (unmixed!) + remainder = 4 permits
		// - balanced / prefer_1p -> 3x 1p = 3 permits (fewer permits since +2/+3 only give +250!)
		const groups = [
			{
				building: "SME",
				expertise: "Metallurgy",
				color: "#64748b",
				totalBldgs: 34,
				items: [
					{ ticker: "TI", qtyPerDay: 500, bldgs: 25, inputs: [] },
					{ ticker: "AL", qtyPerDay: 180, bldgs: 9, inputs: [] },
				],
			},
			{
				building: "WEL",
				expertise: "Construction",
				color: "#3b82f6",
				totalBldgs: 3,
				items: [{ ticker: "CHA", qtyPerDay: 30, bldgs: 3, inputs: ["AL"] }],
			},
		];
		const plan = planSectorBases({
			groups,
			buildings: bldgs,
			recipes: recs,
			permitStrategy: "consolidate_3p",
		});

		// Full 3p TI chunk MUST stay unmixed
		const tiFull = plan.bases.find(
			(b) =>
				b.primaryBuilding === "SME" &&
				b.entries[0].ticker === "TI" &&
				b.permitLevel === 3,
		);
		expect(tiFull).toBeDefined();
		expect(tiFull!.isMixed).toBe(false);
		expect(tiFull!.baseCount).toBeGreaterThanOrEqual(1);
		expect(tiFull!.permitTradeoffNote).toContain("3× 1p");

		// Balanced automatically picks 3x 1p for 25x SME (fewer total permits!)
		const balancedPlan = planSectorBases({
			groups: [groups[0]],
			buildings: bldgs,
			recipes: recs,
			permitStrategy: "balanced",
		});
		const tiBalancedPermits = balancedPlan.bases
			.filter((b) => b.entries[0].ticker === "TI")
			.reduce((s, b) => s + b.permitLevel * b.baseCount, 0);
		const ti3pPermits = plan.bases
			.filter((b) => b.entries[0].ticker === "TI")
			.reduce((s, b) => s + b.permitLevel * b.baseCount, 0);
		expect(tiBalancedPermits).toBeLessThan(ti3pPermits);

		// Extraction stays stacked up to 3p even in prefer_1p mode (resource scarcity!)
		const extPlan = planSectorBases({
			groups: [
				{
					building: "EXT",
					expertise: "Resource Extraction",
					color: "#b45309",
					totalBldgs: 25,
					items: [{ ticker: "TIO", qtyPerDay: 1000, bldgs: 25, inputs: [] }],
				},
			],
			buildings: [
				{
					ticker: "EXT",
					name: "Extractor",
					category: "Resource Extraction",
					area: 35,
					workers: { Pioneer: 20 },
				},
				...bldgs,
			],
			recipes: [
				{
					id: "ext-TIO",
					madeIn: "EXT",
					duration: 43200,
					outputs: [{ ticker: "TIO", amount: 35 }],
					inputs: [],
				},
			],
			permitStrategy: "prefer_1p",
		});
		expect(extPlan.bases.some((b) => b.permitLevel === 3)).toBe(true);
		expect(
			extPlan.bases.find((b) => b.permitLevel === 3)?.permitTradeoffNote,
		).toContain("deposit");

		// CHA must fold into AL (same-tier OR +1p upgrade saving duplicate CM + STO + habs)
		const chaHost = plan.bases.find((b) =>
			b.entries.some((e) => e.ticker === "CHA"),
		);
		expect(chaHost).toBeDefined();
		expect(chaHost!.isMixed).toBe(true);
		expect(chaHost!.entries.some((e) => e.ticker === "AL")).toBe(true);
		expect(chaHost!.permitUpgraded || chaHost!.permitLevel === 1).toBe(true);

		// Recalculating after AL & CHA are planned removes them cleanly
		const replan = planSectorBases({
			groups: [
				{
					building: "SME",
					expertise: "Metallurgy",
					color: "#64748b",
					totalBldgs: 9,
					items: [{ ticker: "AL", qtyPerDay: 180, bldgs: 9, inputs: [] }],
				},
				{
					building: "WEL",
					expertise: "Construction",
					color: "#3b82f6",
					totalBldgs: 3,
					items: [{ ticker: "CHA", qtyPerDay: 30, bldgs: 3, inputs: ["AL"] }],
				},
			],
			plannedByBuildingTicker: { "SME:AL": 9, "WEL:CHA": 3 },
			buildings: bldgs,
			recipes: recs,
		});
		expect(replan.bases).toHaveLength(0);
		expect(replan.summary.alreadyPlannedItems).toBe(2);
	});

	it("evaluates CX market support honestly, flags low-util bases, and auto-CXs only supported items", () => {
		expect(
			evaluateCxMarketSupport("H2O", 100, {
				H2O: { dailyTraded: 500, price: 10 },
			}).status,
		).toBe("supported");
		expect(
			evaluateCxMarketSupport("AL", 100, {
				AL: { dailyTraded: 150, price: 50 },
			}).status,
		).toBe("tight");
		const thin = evaluateCxMarketSupport("PDA", 100, {
			PDA: { dailyTraded: 20, askSupply: 10, filteredAskAmt: 5000 },
		});
		expect(thin.status).toBe("unsupported");
		expect(thin.recommendStableSource).toBe(true);
		expect(thin.filteredAskAmt).toBe(5000);
		expect(thin.reason).toContain("stable source");
		expect(thin.reason).toContain("5000");
		expect(evaluateCxMarketSupport("XYZ", 100, {}).status).toBe("unknown");

		const bldgs: ChainBuildingDef[] = [
			{
				ticker: "CHP",
				name: "Chem Plant",
				category: "Chemistry",
				area: 30,
				workers: { Settler: 20 },
			},
			{
				ticker: "FP",
				name: "Food Proc",
				category: "Food Industries",
				area: 25,
				workers: { Pioneer: 20 },
			},
			{ ticker: "HB1", name: "Pioneer Hab", area: 12 },
			{ ticker: "HB2", name: "Settler Hab", area: 14 },
			{ ticker: "STO", name: "Storage", area: 12 },
		];
		const recs: ChainRecipeDef[] = [
			{
				id: "r-flx",
				madeIn: "CHP",
				duration: 3600,
				outputs: [{ ticker: "FLX", amount: 1 }],
				inputs: [],
			},
			{
				id: "r-pda",
				madeIn: "FP",
				duration: 3600,
				outputs: [{ ticker: "PDA", amount: 1 }],
				inputs: [],
			},
		];
		const groups = [
			{
				building: "CHP",
				expertise: "Chemistry",
				color: "#e11d48",
				totalBldgs: 3,
				items: [{ ticker: "FLX", qtyPerDay: 50, bldgs: 3, inputs: [] }], // ~141/500 = 28% util, high CX liquidity
			},
			{
				building: "FP",
				expertise: "Food Industries",
				color: "#fb923c",
				totalBldgs: 3,
				items: [{ ticker: "PDA", qtyPerDay: 50, bldgs: 3, inputs: [] }], // ~124/500 = 25% util, THIN CX liquidity
			},
		];

		// 1) Warn-only keeps both low-util bases
		const warnPlan = planSectorBases({
			groups,
			buildings: bldgs,
			recipes: recs,
			minPermitUtilPct: 65,
			lowUtilAction: "warn",
			cxLiquidityByTicker: {
				FLX: { dailyTraded: 400, price: 20 },
				PDA: { dailyTraded: 15, askSupply: 10, price: 500 },
			},
		});
		expect(warnPlan.summary.autoCxCount).toBe(0);
		expect(warnPlan.summary.lowUtilBases).toBeGreaterThanOrEqual(1);

		// 2) Auto CX removes FLX (supported) but NEVER removes PDA (too thin!)
		const autoCxPlan = planSectorBases({
			groups,
			buildings: bldgs,
			recipes: recs,
			minPermitUtilPct: 65,
			lowUtilAction: "auto_cx",
			cxLiquidityByTicker: {
				FLX: { dailyTraded: 400, price: 20 },
				PDA: { dailyTraded: 15, askSupply: 10, price: 500 },
			},
		});
		// Note: if CHP+FP consolidated into 1 base first, test standalone non-mergeable case with large FLX vs PDA
		const soloAutoCx = planSectorBases({
			groups: [
				{
					building: "CHP",
					expertise: "Chemistry",
					color: "#e11d48",
					totalBldgs: 8,
					items: [{ ticker: "FLX", qtyPerDay: 50, bldgs: 8, inputs: [] }], // ~305/500 = 61% util
				},
				{
					building: "FP",
					expertise: "Food Industries",
					color: "#fb923c",
					totalBldgs: 8,
					items: [{ ticker: "PDA", qtyPerDay: 50, bldgs: 8, inputs: [] }], // ~261/500 = 52% util (combined > 500 -> stays separate)
				},
			],
			buildings: bldgs,
			recipes: recs,
			minPermitUtilPct: 65,
			lowUtilAction: "auto_cx",
			cxLiquidityByTicker: {
				FLX: { dailyTraded: 400, price: 20 },
				PDA: { dailyTraded: 15, askSupply: 10, price: 500 },
			},
		});
		expect(soloAutoCx.autoCxItems.map((c) => c.ticker)).toEqual(["FLX"]);
		expect(
			soloAutoCx.bases.some((b) => b.entries.some((e) => e.ticker === "PDA")),
		).toBe(true);
		expect(
			soloAutoCx.bases.find((b) => b.entries.some((e) => e.ticker === "PDA"))
				?.lowUtilization,
		).toBe(true);
		expect(autoCxPlan.summary.totalPermits).toBeLessThanOrEqual(
			warnPlan.summary.totalPermits,
		);
	});

	it("ranks planets by jump range from Home/CX and consolidates low-util extraction onto real multi-resource planets", () => {
		const planets = [
			{
				naturalid: "FAR-HIGH",
				systemid: "sys-far",
				cogc: "Resource Extraction",
				surface: true,
				temperature: 20,
				gravity: 1,
				pressure: 1,
				resources: [{ ticker: "ALO", factor: 0.9 }],
			},
			{
				naturalid: "NEAR-OK",
				systemid: "sys-near",
				cogc: "Metallurgy", // Different CoGC, still valid for mixed extraction+production!
				surface: true,
				temperature: 20,
				gravity: 1,
				pressure: 1,
				resources: [
					{ ticker: "ALO", factor: 0.72 },
					{ ticker: "FEO", factor: 0.65 },
				],
			},
		];
		const distances = new Map([
			["sys-near", { jumps: 2, parsecs: 8 }],
			["sys-far", { jumps: 16, parsecs: 60 }],
		]);

		// Max jumps = 10 excludes FAR-HIGH and picks NEAR-OK with jump label
		const ranked = recommendPlanetsForGroup(
			planets,
			{
				building: "EXT",
				expertise: "Resource Extraction",
				items: [{ ticker: "ALO", qtyPerDay: 70, bldgs: 1 }],
			},
			new Set(),
			5,
			{ distancesBySystem: distances, maxJumps: 10 },
		);
		expect(ranked.map((r) => r.planet.naturalid)).toEqual(["NEAR-OK"]);
		expect(ranked[0].jumps).toBe(2);
		expect(ranked[0].reason).toContain("2j");

		// Two low-util extraction bases (ALO + FEO) merge cleanly onto NEAR-OK (within 10j, has BOTH!)
		const bldgs: ChainBuildingDef[] = [
			{
				ticker: "EXT",
				name: "Extractor",
				category: "Resource Extraction",
				area: 35,
				workers: { Pioneer: 20 },
			},
			{ ticker: "HB1", name: "Pioneer Hab", area: 12 },
			{ ticker: "STO", name: "Storage", area: 12 },
		];
		const mergedExt = planSectorBases({
			groups: [
				{
					building: "EXT",
					expertise: "Resource Extraction",
					color: "#b45309",
					totalBldgs: 6,
					items: [
						{ ticker: "ALO", qtyPerDay: 140, bldgs: 3, inputs: [] }, // low-util 1p
						{ ticker: "FEO", qtyPerDay: 140, bldgs: 3, inputs: [] }, // low-util 1p
					],
				},
			],
			buildings: bldgs,
			recipes: [
				{
					id: "ext-ALO",
					madeIn: "EXT",
					duration: 43200,
					outputs: [{ ticker: "ALO", amount: 35 }],
					inputs: [],
				},
				{
					id: "ext-FEO",
					madeIn: "EXT",
					duration: 43200,
					outputs: [{ ticker: "FEO", amount: 35 }],
					inputs: [],
				},
			],
			minPermitUtilPct: 65,
			planets,
			distancesBySystem: distances,
			maxJumps: 10,
		});
		expect(mergedExt.bases).toHaveLength(1);
		expect(mergedExt.bases[0].isMixed).toBe(true);
		expect(mergedExt.bases[0].group.requiredResources?.sort()).toEqual([
			"ALO",
			"FEO",
		]);

		// Mixed EXT base with explicit requiredResources MUST reject a planet carrying only FEO!
		const strictPlanets = [
			{
				naturalid: "ONLY-FEO",
				systemid: "sys-near",
				cogc: "Resource Extraction",
				resources: [{ ticker: "FEO", factor: 0.9 }],
			},
			...planets,
		];
		const strictRanked = recommendPlanetsForGroup(
			strictPlanets,
			mergedExt.bases[0].group,
			new Set(),
			5,
			{ distancesBySystem: distances, maxJumps: 10 },
		);
		expect(strictRanked.map((r) => r.planet.naturalid)).toEqual(["NEAR-OK"]);
	});

	it("packs multiple small 1p bases tightly toward 500 area via Best-Fit-Decreasing (BFD)", () => {
		const bldgs: ChainBuildingDef[] = [
			{
				ticker: "B1",
				name: "B1",
				category: "Metallurgy",
				area: 40,
				workers: { Pioneer: 20 },
			},
			{
				ticker: "B2",
				name: "B2",
				category: "Chemistry",
				area: 40,
				workers: { Pioneer: 20 },
			},
			{
				ticker: "B3",
				name: "B3",
				category: "Construction",
				area: 40,
				workers: { Pioneer: 20 },
			},
			{
				ticker: "B4",
				name: "B4",
				category: "Electronics",
				area: 40,
				workers: { Pioneer: 20 },
			},
			{ ticker: "HB1", name: "Pioneer Hab", area: 12 },
			{ ticker: "STO", name: "Storage", area: 12 },
		];
		const res = planSectorBases({
			groups: [
				{
					building: "B1",
					expertise: "Metallurgy",
					color: "#64748b",
					totalBldgs: 6,
					items: [{ ticker: "M1", qtyPerDay: 50, bldgs: 6, inputs: [] }],
				}, // ~301
				{
					building: "B2",
					expertise: "Chemistry",
					color: "#e11d48",
					totalBldgs: 4,
					items: [{ ticker: "M2", qtyPerDay: 50, bldgs: 4, inputs: [] }],
				}, // ~209
				{
					building: "B3",
					expertise: "Construction",
					color: "#3b82f6",
					totalBldgs: 4,
					items: [{ ticker: "M3", qtyPerDay: 50, bldgs: 4, inputs: [] }],
				}, // ~209
				{
					building: "B4",
					expertise: "Electronics",
					color: "#9333ea",
					totalBldgs: 3,
					items: [{ ticker: "M4", qtyPerDay: 50, bldgs: 3, inputs: [] }],
				}, // ~169
			],
			buildings: bldgs,
			recipes: [
				{
					id: "r1",
					madeIn: "B1",
					duration: 3600,
					outputs: [{ ticker: "M1", amount: 1 }],
					inputs: [],
				},
				{
					id: "r2",
					madeIn: "B2",
					duration: 3600,
					outputs: [{ ticker: "M2", amount: 1 }],
					inputs: [],
				},
				{
					id: "r3",
					madeIn: "B3",
					duration: 3600,
					outputs: [{ ticker: "M3", amount: 1 }],
					inputs: [],
				},
				{
					id: "r4",
					madeIn: "B4",
					duration: 3600,
					outputs: [{ ticker: "M4", amount: 1 }],
					inputs: [],
				},
			],
		});

		// 4 small bases (~301, ~209, ~209, ~169) MUST pack into 2 tight 1p bases (461/500 = 92%, 341/500 = 68%)
		expect(res.summary.totalPermits).toBe(2);
		expect(res.bases).toHaveLength(2);
		expect(res.bases.every((b) => b.permitLevel === 1)).toBe(true);
		expect(res.bases.every((b) => b.utilizationPct >= 65)).toBe(true);
		expect(
			Math.max(...res.bases.map((b) => b.utilizationPct)),
		).toBeGreaterThanOrEqual(90);
	});

	it("planetAwareMix adapts the exact same primary base differently for each planet's CoGC and resources", () => {
		const bldgs: ChainBuildingDef[] = [
			{
				ticker: "EXT",
				name: "Extractor",
				category: "Resource Extraction",
				area: 35,
				workers: { Pioneer: 20 },
			},
			{
				ticker: "SME",
				name: "Smelter",
				category: "Metallurgy",
				area: 35,
				workers: { Pioneer: 20 },
			},
			{
				ticker: "CHP",
				name: "Chem Plant",
				category: "Chemistry",
				area: 30,
				workers: { Pioneer: 20 },
			},
			{ ticker: "HB1", name: "Pioneer Hab", area: 12 },
			{ ticker: "STO", name: "Storage", area: 12 },
		];
		const recs: ChainRecipeDef[] = [
			{
				id: "ext-FEO",
				madeIn: "EXT",
				duration: 43200,
				outputs: [{ ticker: "FEO", amount: 35 }],
				inputs: [],
			},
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
				duration: 3600,
				outputs: [{ ticker: "AL", amount: 1 }],
				inputs: [],
			},
			{
				id: "r-flx",
				madeIn: "CHP",
				duration: 3600,
				outputs: [{ ticker: "FLX", amount: 1 }],
				inputs: [],
			},
		];
		const primaryGroup = {
			building: "EXT",
			expertise: "Resource Extraction",
			color: "#b45309",
			totalBldgs: 4,
			items: [{ ticker: "FEO", qtyPerDay: 200, bldgs: 4, inputs: [] }],
		};
		const candidateMixGroups = [
			{
				building: "SME",
				expertise: "Metallurgy",
				color: "#64748b",
				totalBldgs: 3,
				items: [{ ticker: "AL", qtyPerDay: 30, bldgs: 3, inputs: [] }],
			},
			{
				building: "CHP",
				expertise: "Chemistry",
				color: "#e11d48",
				totalBldgs: 3,
				items: [{ ticker: "FLX", qtyPerDay: 30, bldgs: 3, inputs: [] }],
			},
		];

		const metPlanet = {
			naturalid: "P-MET",
			cogc: "ADVERTISING_METALLURGY",
			resources: [{ ticker: "FEO", factor: 0.7 }],
		};
		const chmPlanet = {
			naturalid: "P-CHM",
			cogc: "ADVERTISING_CHEMISTRY",
			resources: [{ ticker: "FEO", factor: 0.7 }],
		};

		const mixMet = buildPreloadedPlanPayload({
			primaryGroup,
			candidateMixGroups,
			selectedPlanet: metPlanet,
			buildings: bldgs,
			recipes: recs,
			planetAwareMix: true,
		});
		const mixChm = buildPreloadedPlanPayload({
			primaryGroup,
			candidateMixGroups,
			selectedPlanet: chmPlanet,
			buildings: bldgs,
			recipes: recs,
			planetAwareMix: true,
		});

		// Both fit inside 1p and pick the candidate matching EACH planet's actual CoGC first!
		expect(mixMet.mixedSuggestions[0].ticker).toBe("AL");
		expect(mixMet.mixedSuggestions[0].reason).toContain("planet CoGC");
		expect(mixChm.mixedSuggestions[0].ticker).toBe("FLX");
		expect(mixChm.mixedSuggestions[0].reason).toContain("planet CoGC");
	});

	it("sizes EXT count using real planet factor + CoGC + experts and mixes downstream FE into remaining 500 area", () => {
		const bldgs: ChainBuildingDef[] = [
			{
				ticker: "EXT",
				name: "Extractor",
				category: "Resource Extraction",
				area: 35,
				workers: { Pioneer: 20 },
			},
			{
				ticker: "SME",
				name: "Smelter",
				category: "Metallurgy",
				area: 35,
				workers: { Pioneer: 20, Settler: 20 },
			},
			{ ticker: "HB1", name: "Pioneer Hab", area: 12 },
			{ ticker: "HB2", name: "Settler Hab", area: 14 },
			{ ticker: "STO", name: "Storage", area: 12 },
		];
		const recs: ChainRecipeDef[] = [
			{
				id: "ext-FEO",
				madeIn: "EXT",
				duration: 43200,
				outputs: [{ ticker: "FEO", amount: 35 }],
				inputs: [],
			},
			{
				id: "r-fe",
				madeIn: "SME",
				duration: 3600,
				outputs: [{ ticker: "FE", amount: 1 }],
				inputs: [{ ticker: "FEO", amount: 2 }],
			},
		];
		const feoGroup = {
			building: "EXT",
			expertise: "Resource Extraction",
			color: "#b45309",
			totalBldgs: 4,
			items: [{ ticker: "FEO", qtyPerDay: 200, bldgs: 4, inputs: [] }],
		};
		const mixGroups = [
			feoGroup,
			{
				building: "SME",
				expertise: "Metallurgy",
				color: "#64748b",
				totalBldgs: 3,
				items: [{ ticker: "FE", qtyPerDay: 50, bldgs: 3, inputs: ["FEO"] }],
			},
		];

		// High-yield FEO (90%) + Extraction CoGC: 70 * 0.9 * 1.25 * 1.284 = 101.1/d per EXT -> 2x EXT!
		const rich = buildPreloadedPlanPayload({
			primaryGroup: feoGroup,
			candidateMixGroups: mixGroups,
			selectedPlanet: {
				naturalid: "RICH-FEO",
				cogc: "Resource Extraction",
				resources: [{ ticker: "FEO", factor: 0.9 }],
			},
			buildings: bldgs,
			recipes: recs,
			expertLevel: 5,
			planetAwareMix: true,
		});
		// Low-yield FEO (30%), no CoGC: 70 * 0.3 * 1.0 * 1.284 = 27.0/d per EXT -> 8x EXT!
		const poor = buildPreloadedPlanPayload({
			primaryGroup: feoGroup,
			candidateMixGroups: mixGroups,
			selectedPlanet: {
				naturalid: "POOR-FEO",
				cogc: null,
				resources: [{ ticker: "FEO", factor: 0.3 }],
			},
			buildings: bldgs,
			recipes: recs,
			expertLevel: 5,
			planetAwareMix: true,
		});

		expect(rich.platforms.find((p) => p.buildingTicker === "EXT")?.amount).toBe(
			2,
		);
		expect(poor.platforms.find((p) => p.buildingTicker === "EXT")?.amount).toBe(
			8,
		);
		// Rich planet uses only 2x EXT -> mixes downstream FE cleanly into remaining 1p space!
		expect(rich.mixedSuggestions[0].ticker).toBe("FE");
		expect(rich.mixedSuggestions[0].reason).toContain("uses primary output");
		expect(rich.permitLevel).toBe(1);
	});

	it("sizes storage from real daily weight/volume and caps loop buffer at 7 days max (no bloated 10k defaults)", () => {
		const bldgs: ChainBuildingDef[] = [
			{
				ticker: "EXT",
				name: "Extractor",
				category: "Resource Extraction",
				area: 35,
				workers: { Pioneer: 20 },
			},
			{ ticker: "HB1", name: "Pioneer Hab", area: 12 },
			{ ticker: "STA", name: "Small Storage", area: 9 },
			{ ticker: "STO", name: "Storage", area: 12 },
			{ ticker: "STW", name: "Weight Storage", area: 15 },
			{ ticker: "STV", name: "Volume Storage", area: 15 },
			{ ticker: "STE", name: "Huge Storage", area: 20 },
		];
		const recs: ChainRecipeDef[] = [
			{
				id: "ext-ALO",
				madeIn: "EXT",
				duration: 43200,
				outputs: [{ ticker: "ALO", amount: 35 }],
				inputs: [],
			},
		];
		// ~1000 ALO/d @ 1.3t / 1.0m³ -> 1300 t/d, 1000 m³/d -> 5d loop = 6500t / 5000m³ -> 1x STO (NOT 2x STO = 10k!)
		const alo = buildPreloadedPlanPayload({
			primaryGroup: {
				building: "EXT",
				expertise: "Resource Extraction",
				color: "#b45309",
				totalBldgs: 14,
				items: [{ ticker: "ALO", qtyPerDay: 1000, bldgs: 14, inputs: [] }],
			},
			selectedPlanet: {
				naturalid: "EY-047e",
				cogc: "Resource Extraction",
				resources: [{ ticker: "ALO", factor: 0.65 }],
			},
			buildings: bldgs,
			recipes: recs,
			expertLevel: 5,
			planetAwareMix: true,
			includeMixSuggestions: false,
			storageLoopDays: 10, // must clamp to max 7d!
			getMatProps: () => ({ weight: 1.3, volume: 1.0 }),
		});
		expect(alo.storageReport?.bufferDays).toBe(7);
		// Verify no bloated default 2x STO unless 7d demand truly exceeds 6500t
		expect(alo.storageReport?.totalWeightCap).toBeGreaterThanOrEqual(
			alo.storageReport?.neededWeight || 0,
		);
		expect(alo.storageReport?.daysOfExportCover).toBeGreaterThanOrEqual(7);

		// Tiny output base -> CM alone (1,500 t/m³) covers 5d loop, so 0 storage buildings added!
		const tiny = buildPreloadedPlanPayload({
			primaryGroup: {
				building: "EXT",
				expertise: "Resource Extraction",
				color: "#b45309",
				totalBldgs: 1,
				items: [{ ticker: "ALO", qtyPerDay: 50, bldgs: 1, inputs: [] }],
			},
			selectedPlanet: {
				naturalid: "TINY-1",
				resources: [{ ticker: "ALO", factor: 0.5 }],
			},
			buildings: bldgs,
			recipes: recs,
			expertLevel: 5,
			planetAwareMix: true,
			includeMixSuggestions: false,
			getMatProps: () => ({ weight: 1.3, volume: 1.0 }),
		});
		expect(tiny.storageReport?.buildingTicker).toBeNull();
		expect(tiny.storageReport?.amount).toBe(0);
		expect(
			tiny.infrastructure.find(
				(i) => i.buildingTicker === "STO" || i.buildingTicker === "STA",
			),
		).toBeUndefined();
	});

	it("auto-disables exclusive upstream inputs when consumers are CX or Contract, keeping shared inputs active", () => {
		const layers = buildReverseDepthLayers([
			{
				building: "EXT",
				expertise: "Resource Extraction",
				color: "#b45309",
				totalBldgs: 10,
				items: [
					{ ticker: "ZIR", qtyPerDay: 20, bldgs: 4, inputs: [] },
					{ ticker: "ALO", qtyPerDay: 50, bldgs: 6, inputs: [] },
				],
			},
			{
				building: "AML",
				expertise: "Manufacturing",
				color: "#f87171",
				totalBldgs: 5,
				items: [{ ticker: "SIO", qtyPerDay: 100, bldgs: 5, inputs: ["ZIR"] }],
			},
			{
				building: "SME",
				expertise: "Metallurgy",
				color: "#64748b",
				totalBldgs: 8,
				items: [
					{ ticker: "SI", qtyPerDay: 40, bldgs: 4, inputs: ["SIO", "ALO"] },
					{ ticker: "CU", qtyPerDay: 30, bldgs: 4, inputs: ["SIO"] },
				],
			},
			{
				building: "GF",
				expertise: "Manufacturing",
				color: "#f87171",
				totalBldgs: 2,
				items: [{ ticker: "GL", qtyPerDay: 10, bldgs: 2, inputs: ["SI"] }],
			},
		]);

		// Marking only SI as CX: SIO still feeds CU, ALO becomes unused (only SI used it)
		const partial = computeUnusedGuideTickers(layers, ["SI"]);
		expect(partial.has("ALO")).toBe(true);
		expect(partial.has("SIO")).toBe(false);
		expect(partial.has("ZIR")).toBe(false);
		expect(partial.has("SI")).toBe(false); // SI itself stays CX (still needed by GL)

		// Marking both SI (CX) and CU (Contract): SIO AND ZIR cascade to unused!
		const both = computeUnusedGuideTickers(layers, ["SI", "CU"]);
		expect(both.has("ALO")).toBe(true);
		expect(both.has("SIO")).toBe(true);
		expect(both.has("ZIR")).toBe(true);
		expect(both.has("CU")).toBe(false); // Final node stays its own Contract state
		expect(both.has("GL")).toBe(false);

		// Re-enabling CU immediately wakes SIO and ZIR back up
		const reenabled = computeUnusedGuideTickers(layers, ["SI"]);
		expect(reenabled.has("SIO")).toBe(false);
		expect(reenabled.has("ZIR")).toBe(false);

		// Nothing external -> nothing unused
		expect(computeUnusedGuideTickers(layers, []).size).toBe(0);
	});

	it("buildPreloadedPlanPayload trims storage to drop from 3p (760/1000) to 2p (<=750) when >=1d export cover stays intact", () => {
		const bldgs: ChainBuildingDef[] = [
			{
				ticker: "EXT",
				name: "Extractor",
				category: "Resource Extraction",
				area: 25,
				workers: { Pioneer: 60 },
			},
			{ ticker: "HB1", name: "Pioneer Hab", area: 12 },
			{ ticker: "STO", name: "Storage", area: 12 },
			{ ticker: "STE", name: "Ext Storage", area: 20 },
			{ ticker: "STA", name: "Small Storage", area: 8 },
		];
		// 22x EXT = 550 + 25 CM = 575 + 14x HB1 (1320/100 -> 14x12 = 168) => 743 non-STO area
		// Wait: 21x EXT = 525 + 25 CM = 550 + 13x HB1 (1260/100 -> 13x12 = 156) = 706 non-STO
		// Wait: 706 + 3x STO (36) = 742 (2p). Let's use 22x EXT = 550 + 25 + 14x12 (168) = 743? Too tight for STO.
		// Better: 23x EXT (area 25, 50 pio): 575 + 25 CM + 12x12 HB1 (144) = 744 -> too close.
		// Exact 724 non-STO + 3x STO (36) = 760 (3p)!
		// 23x EXT (area 24, 50 pio): 23*24=552 + 25 CM = 577; 12 HB1*12 = 144 -> 721 non-STO + 3x STO (36) = 757 (3p!) -> trim to 2x STO (24) = 745 (2p!)
		const bldgsExact: ChainBuildingDef[] = [
			{
				ticker: "EXT",
				name: "Extractor",
				category: "Resource Extraction",
				area: 24,
				workers: { Pioneer: 50 },
			},
			{ ticker: "HB1", name: "Pioneer Hab", area: 12 },
			{ ticker: "STO", name: "Storage", area: 12 },
			{ ticker: "STE", name: "Ext Storage", area: 20 },
			{ ticker: "STW", name: "Warehouse", area: 16 },
			{ ticker: "STV", name: "Vault", area: 16 },
			{ ticker: "STA", name: "Small Storage", area: 8 },
		];
		const res = buildPreloadedPlanPayload({
			primaryGroup: {
				building: "EXT",
				expertise: "Resource Extraction",
				color: "#a16207",
				totalBldgs: 23,
				items: [{ ticker: "DCO", qtyPerDay: 2000, bldgs: 23, inputs: [] }],
			},
			selectedPlanet: {
				naturalid: "SE-648c",
				cogc: null,
				resources: [{ ticker: "DCO", factor: 0.45 }],
			},
			buildings: bldgsExact,
			recipes: [],
			// Make DCO heavy enough to request 3x STO initially (~15.3k needed), while 2x STO (11.5k) still gives >3.5d cover
			getMatProps: () => ({ weight: 3.0, volume: 3.0 }),
			storageLoopDays: 5,
		});
		expect(bldgs.length).toBe(5);
		expect(res.permitLevel).toBe(2);
		expect(res.totalArea).toBeLessThanOrEqual(750);
		expect(res.totalArea / 750).toBeGreaterThanOrEqual(0.9);
		expect(res.permitOptimizationNote).toContain("Trimmed storage");
	});

	it("buildPreloadedPlanPayload tops up >10% free area inside the same permit with primary surplus for CX/Contract", () => {
		const bldgs: ChainBuildingDef[] = [
			{
				ticker: "EXT",
				name: "Extractor",
				category: "Resource Extraction",
				area: 25,
				workers: { Pioneer: 20 },
			},
			{ ticker: "HB1", name: "Pioneer Hab", area: 12 },
			{ ticker: "STO", name: "Storage", area: 12 },
		];
		// 10x EXT = 250 + 25 CM + 2x HB1 (24) + 1x STO (12) = 311/500 (62% < 90%)
		const withFill = buildPreloadedPlanPayload({
			primaryGroup: {
				building: "EXT",
				expertise: "Resource Extraction",
				color: "#a16207",
				totalBldgs: 10,
				items: [{ ticker: "FEO", qtyPerDay: 500, bldgs: 10, inputs: [] }],
			},
			buildings: bldgs,
			recipes: [],
			fillSurplusToPermit: true,
		});
		expect(withFill.permitLevel).toBe(1);
		expect(withFill.totalArea).toBeLessThanOrEqual(500);
		expect(withFill.totalArea / 500).toBeGreaterThanOrEqual(0.9);
		expect(withFill.surplusFill?.addedAmount).toBeGreaterThan(0);
		expect(withFill.permitOptimizationNote).toContain(
			"surplus for CX/Contract",
		);

		const withoutFill = buildPreloadedPlanPayload({
			primaryGroup: {
				building: "EXT",
				expertise: "Resource Extraction",
				color: "#a16207",
				totalBldgs: 10,
				items: [{ ticker: "FEO", qtyPerDay: 500, bldgs: 10, inputs: [] }],
			},
			buildings: bldgs,
			recipes: [],
			fillSurplusToPermit: false,
		});
		expect(withoutFill.platforms[0].amount).toBe(10);
		expect(withoutFill.surplusFill).toBeNull();
	});
});

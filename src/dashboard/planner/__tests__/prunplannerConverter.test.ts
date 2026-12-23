import { describe, it, expect } from "vitest";
import {
	fromPrunplannerPlan,
	toPrunplannerPlan,
	parsePrunplannerJson,
	serializePrunplannerJson,
	type ConverterRecipe,
	type PrunplannerPlanDetail,
} from "../prunplannerConverter";

let idCounter = 0;
const deterministicId = () => `test-id-${++idCounter}`;

const SAMPLE_RECIPES: ConverterRecipe[] = [
	{
		id: "bmp-mcg-rec",
		madeIn: "BMP",
		inputs: [
			{ ticker: "LST", amount: 4 },
			{ ticker: "SIO", amount: 2 },
		],
		outputs: [{ ticker: "MCG", amount: 50 }],
	},
	{
		id: "PLANET-EXT-EXT-LST",
		madeIn: "EXT",
		inputs: [],
		outputs: [{ ticker: "LST", amount: 24.5 }],
	},
];

describe("prunplannerConverter", () => {
	it("converts a realistic PRUNplanner plan into PUNoted PlanDataPayload cleanly", () => {
		idCounter = 0;
		const prunPlan: PrunplannerPlanDetail = {
			plan_name: "Nova Honshu MCG",
			planet_natural_id: "BS-788c",
			plan_permits_used: 2,
			plan_cogc: "MANUFACTURING",
			plan_corphq: false,
			empires: [
				{ uuid: "emp-1", empire_name: "Main Empire", empire_faction: "HORTUS" },
			],
			plan_data: {
				experts: [
					{ type: "Manufacturing", amount: 4 },
					{ type: "Food_Industries", amount: 2 },
				],
				workforce: [
					{ type: "pioneer", lux1: true, lux2: false },
					{ type: "settler", lux1: false, lux2: true },
				],
				infrastructure: [
					{ building: "HB1", amount: 31 },
					{ building: "STO", amount: 2 },
				],
				buildings: [
					{
						name: "BMP",
						amount: 27,
						active_recipes: [
							{ recipeid: "BMP#4xLST 2xSIO=>50xMCG", amount: 2 },
						],
					},
				],
			},
		};

		const result = fromPrunplannerPlan(
			prunPlan,
			SAMPLE_RECIPES,
			deterministicId,
		);

		expect(result.name).toBe("Nova Honshu MCG");
		expect(result.planetNaturalId).toBe("BS-788c");
		expect(result.warnings).toEqual([]);
		expect(result.skippedRecipes).toEqual([]);
		expect(result.planData.activeCogc).toBe("Manufacturing");
		expect(result.planData.experts).toEqual({
			Manufacturing: 4,
			"Food Industries": 2,
		});
		expect(result.planData.activeNeeds).toEqual({
			Pioneer: { PWO: true, COF: false },
			Settler: { REP: false, KOM: true },
		});
		expect(result.planData.baseData?.permitLevel).toBe(2);
		expect(result.planData.baseData?.infrastructure).toEqual([
			{ id: "test-id-1", buildingTicker: "HB1", amount: 31 },
			{ id: "test-id-2", buildingTicker: "STO", amount: 2 },
		]);
		expect(result.planData.baseData?.platforms).toEqual([
			{
				id: "test-id-3",
				buildingTicker: "BMP",
				amount: 27,
				activeRecipes: ["bmp-mcg-rec", "bmp-mcg-rec"],
			},
		]);
		expect(result.sourceEmpires).toHaveLength(1);
	});

	it("skips unmatched recipes and surfaces clear warnings for edge cases", () => {
		idCounter = 0;
		const edgePlan: Partial<PrunplannerPlanDetail> = {
			plan_name: "Edge Case Base",
			planet_natural_id: "VH-331a",
			plan_permits_used: 0,
			plan_cogc: "PIONEERS",
			plan_corphq: true,
			plan_data: {
				experts: [
					{ type: "Unknown_Cat", amount: 2 },
					{ type: "Resource_Extraction", amount: 9 },
				],
				workforce: [{ type: "unknown_tier", lux1: true, lux2: true }],
				infrastructure: [
					{ building: "HB1", amount: 2 },
					{ building: "INVALID_HAB", amount: 5 },
				],
				buildings: [
					{
						name: "EXT",
						amount: 4,
						active_recipes: [
							{ recipeid: "EXT#=>10xLST", amount: 1 },
							{ recipeid: "EXT#=>99xUNKNOWN", amount: 1 },
						],
					},
				],
			},
		};

		const result = fromPrunplannerPlan(
			edgePlan,
			SAMPLE_RECIPES,
			deterministicId,
		);

		expect(result.planData.baseData?.permitLevel).toBe(1);
		expect(result.planData.activeCogc).toBeNull();
		expect(result.planData.experts).toEqual({ "Resource Extraction": 5 });
		expect(result.planData.baseData?.infrastructure).toHaveLength(1);
		expect(result.planData.baseData?.platforms?.[0].activeRecipes).toEqual([
			"PLANET-EXT-EXT-LST",
		]);
		expect(result.skippedRecipes).toEqual(["EXT#=>99xUNKNOWN"]);
		expect(result.warnings.length).toBeGreaterThanOrEqual(5);
	});

	it("exports PUNoted BasePlanRecord to PRUNplanner PlanningPlanDetail without plan_summary", () => {
		const { payload, warnings } = toPrunplannerPlan(
			{
				name: "MCG Export",
				planet_natural_id: "BS-788c",
				planet_id: "bs-id",
				plan_data: {
					baseData: {
						status: "manual",
						permitLevel: 2,
						platforms: [
							{
								id: "p1",
								buildingTicker: "BMP",
								amount: 10,
								activeRecipes: ["bmp-mcg-rec", "bmp-mcg-rec", "missing-rec"],
							},
						],
						infrastructure: [{ buildingTicker: "HB1", amount: 10 }],
						storage: [],
					},
					activeNeeds: {
						Pioneer: { PWO: true, COF: false },
					},
					experts: { "Food Industries": 3 },
					activeCogc: "Food Industries",
				},
			},
			SAMPLE_RECIPES,
		);

		expect((payload as any).plan_summary).toBeUndefined();
		expect(payload.plan_name).toBe("MCG Export");
		expect(payload.planet_natural_id).toBe("BS-788c");
		expect(payload.plan_permits_used).toBe(2);
		expect(payload.plan_cogc).toBe("FOOD_INDUSTRIES");
		expect(payload.plan_corphq).toBe(false);
		expect(payload.plan_data.experts).toEqual([
			{ type: "Food_Industries", amount: 3 },
		]);
		expect(
			payload.plan_data.workforce.find((w) => w.type === "pioneer"),
		).toEqual({
			type: "pioneer",
			lux1: true,
			lux2: false,
		});
		expect(payload.plan_data.buildings[0].active_recipes).toEqual([
			{ recipeid: "BMP#4xLST 2xSIO=>50xMCG", amount: 2 },
			{ recipeid: "missing-rec", amount: 1 },
		]);
		expect(warnings).toContain(
			"Recipe 'missing-rec' metadata not found; exported raw ID for 'BMP'.",
		);
	});

	it("parses and serializes single and array JSON payloads safely", () => {
		const json = serializePrunplannerJson({
			plan_name: "JSON Test",
			planet_natural_id: "OT-580b",
			plan_permits_used: 1,
			plan_cogc: "---",
			plan_corphq: false,
			plan_data: {
				experts: [],
				workforce: [],
				infrastructure: [],
				buildings: [],
			},
		});
		const parsed = parsePrunplannerJson(json);
		expect(parsed.error).toBeUndefined();
		expect(parsed.plans).toHaveLength(1);

		const invalid = parsePrunplannerJson("{not valid json");
		expect(invalid.error).toBeDefined();
		expect(invalid.plans).toEqual([]);
	});

	it("normalizes ADVERTISING_* COGC strings on both export and import", () => {
		const exported = toPrunplannerPlan(
			{
				name: "VH-331a (Live)",
				planet_natural_id: "VH-331a",
				planet_id: "vh-id",
				plan_data: {
					activeCogc: "ADVERTISING_AGRICULTURE",
					baseData: {
						status: "manual",
						permitLevel: 1,
						platforms: [],
						infrastructure: [],
						storage: [],
					},
				},
			},
			SAMPLE_RECIPES,
		);
		expect(exported.payload.plan_cogc).toBe("AGRICULTURE");
		expect(exported.warnings).toEqual([]);

		const imported = fromPrunplannerPlan(
			{
				...exported.payload,
				plan_cogc: "ADVERTISING_AGRICULTURE",
			},
			SAMPLE_RECIPES,
		);
		expect(imported.planData.activeCogc).toBe("Agriculture");
		expect(imported.warnings).toEqual([]);
	});
});

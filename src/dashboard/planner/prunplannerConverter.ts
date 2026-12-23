import { v4 as uuidv4 } from "uuid";
import {
	EXPERT_CATEGORIES,
	WORKER_NEEDS,
} from "../../components/basemanager/constants";
import { normalizeCogcProgram } from "./planetutils";
import type { BasePlanRecord, PlanDataPayload } from "./types";

export const VALID_INFRA_TICKERS = new Set([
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

const WORKFORCE_COGC_SET = new Set([
	"PIONEERS",
	"SETTLERS",
	"TECHNICIANS",
	"ENGINEERS",
	"SCIENTISTS",
]);

const COGC_TO_PUNOTED: Record<string, string> = {
	AGRICULTURE: "Agriculture",
	CHEMISTRY: "Chemistry",
	CONSTRUCTION: "Construction",
	ELECTRONICS: "Electronics",
	FOOD_INDUSTRIES: "Food Industries",
	FUEL_REFINING: "Fuel Refining",
	MANUFACTURING: "Manufacturing",
	METALLURGY: "Metallurgy",
	RESOURCE_EXTRACTION: "Resource Extraction",
};

const PUNOTED_TO_COGC: Record<string, string> = Object.fromEntries(
	Object.entries(COGC_TO_PUNOTED).map(([k, v]) => [v.toLowerCase(), k]),
);

const EXPERT_TO_PUNOTED: Record<string, string> = {
	agriculture: "Agriculture",
	chemistry: "Chemistry",
	construction: "Construction",
	electronics: "Electronics",
	food_industries: "Food Industries",
	fuel_refining: "Fuel Refining",
	manufacturing: "Manufacturing",
	metallurgy: "Metallurgy",
	resource_extraction: "Resource Extraction",
};

const WORKFORCE_TIER_MAP: Record<string, string> = {
	pioneer: "Pioneer",
	settler: "Settler",
	technician: "Technician",
	engineer: "Engineer",
	scientist: "Scientist",
};

export interface PrunplannerRecipeRef {
	recipeid: string;
	amount: number;
}

export interface PrunplannerBuilding {
	name: string;
	amount: number;
	active_recipes: PrunplannerRecipeRef[];
}

export interface PrunplannerInfrastructure {
	building: string;
	amount: number;
}

export interface PrunplannerWorkforce {
	type: string;
	lux1: boolean;
	lux2: boolean;
}

export interface PrunplannerExpert {
	type: string;
	amount: number;
}

export interface PrunplannerPlanDataV1 {
	experts: PrunplannerExpert[];
	workforce: PrunplannerWorkforce[];
	infrastructure: PrunplannerInfrastructure[];
	buildings: PrunplannerBuilding[];
}

export interface PrunplannerEmpireRef {
	uuid?: string;
	empire_name?: string;
	empire_faction?: string;
	empire_permits_used?: number;
	empire_permits_total?: number;
}

export interface PrunplannerPlanDetail {
	uuid?: string;
	plan_name: string;
	planet_natural_id: string;
	plan_permits_used: number;
	plan_cogc?: string | null;
	plan_corphq?: boolean;
	plan_data: PrunplannerPlanDataV1;
	empires?: PrunplannerEmpireRef[];
	modified_at?: string;
}

export interface PrunplannerPlanCreatePayload {
	plan_name: string;
	planet_natural_id: string;
	plan_permits_used: number;
	plan_cogc: string;
	plan_corphq: boolean;
	plan_data: PrunplannerPlanDataV1;
	empire_uuid?: string;
}

export interface ConverterRecipe {
	id: string;
	madeIn?: string;
	inputs?: Array<{ ticker: string; amount: number }>;
	outputs?: Array<{ ticker: string; amount: number }>;
	ticker?: string;
}

export interface FromPrunplannerResult {
	name: string;
	planetNaturalId: string;
	planData: Partial<PlanDataPayload>;
	sourceEmpires: PrunplannerEmpireRef[];
	warnings: string[];
	skippedRecipes: string[];
}

export interface ToPrunplannerResult {
	payload: PrunplannerPlanCreatePayload;
	warnings: string[];
}

function parseMaterialSide(
	side: string,
): Array<{ ticker: string; amount: number }> {
	const items: Array<{ ticker: string; amount: number }> = [];
	const parts = side.replace(/\+/g, " ").trim().split(/\s+/).filter(Boolean);
	for (const part of parts) {
		const m = /^(\d+(?:\.\d+)?)x([A-Za-z0-9]{1,5})$/i.exec(part);
		if (m) {
			items.push({ amount: Number(m[1]), ticker: m[2].toUpperCase() });
		}
	}
	return items;
}

function normalizeSignature(
	building: string,
	inputs: Array<{ ticker: string; amount: number }>,
	outputs: Array<{ ticker: string; amount: number }>,
): string {
	const inSig = [...inputs]
		.map((i) => `${Number(i.amount)}x${String(i.ticker).toUpperCase()}`)
		.sort()
		.join(" ");
	const outSig = [...outputs]
		.map((o) => `${Number(o.amount)}x${String(o.ticker).toUpperCase()}`)
		.sort()
		.join(" ");
	return `${building.toUpperCase()}#${inSig}=>${outSig}`;
}

export function formatPrunplannerRecipeId(recipe: ConverterRecipe): string {
	const building = String(recipe.madeIn || "")
		.trim()
		.toUpperCase();
	const inStr = (recipe.inputs || [])
		.map((i) => `${Number(i.amount)}x${String(i.ticker).toUpperCase()}`)
		.join(" ");
	const outStr = (recipe.outputs || [])
		.map((o) => `${Number(o.amount)}x${String(o.ticker).toUpperCase()}`)
		.join(" ");
	return `${building}#${inStr}=>${outStr}`;
}

function findMatchingRecipe(
	recipeIdRaw: string,
	buildingTicker: string,
	availableRecipes: ConverterRecipe[],
): ConverterRecipe | null {
	const trimmed = String(recipeIdRaw || "").trim();
	if (!trimmed) return null;
	const bUpper = buildingTicker.toUpperCase();

	// 1. Exact ID match
	const exact = availableRecipes.find(
		(r) =>
			String(r.id || "")
				.trim()
				.toLowerCase() === trimmed.toLowerCase(),
	);
	if (exact) return exact;

	// 2. Canonical BUILDING#IN=>OUT (or ->) signature match & extraction fallback
	const hashIdx = trimmed.indexOf("#");
	if (hashIdx !== -1) {
		const recBuilding =
			trimmed.slice(0, hashIdx).trim().toUpperCase() || bUpper;
		const expr = trimmed.slice(hashIdx + 1).trim();
		const arrowMatch = /=>|->/.exec(expr);
		if (arrowMatch && arrowMatch.index !== undefined) {
			const parsedIn = parseMaterialSide(expr.slice(0, arrowMatch.index));
			const parsedOut = parseMaterialSide(
				expr.slice(arrowMatch.index + arrowMatch[0].length),
			);
			const targetSig = normalizeSignature(recBuilding, parsedIn, parsedOut);
			const sigMatch = availableRecipes.find((r) => {
				const rBuilding = String(r.madeIn || "")
					.trim()
					.toUpperCase();
				if (rBuilding !== recBuilding) return false;
				return (
					normalizeSignature(rBuilding, r.inputs || [], r.outputs || []) ===
					targetSig
				);
			});
			if (sigMatch) return sigMatch;

			// 3. Extraction building fallback (match by output ticker & building)
			if (
				(recBuilding === "EXT" ||
					recBuilding === "COL" ||
					recBuilding === "RIG") &&
				parsedOut.length >= 1
			) {
				const outTicker = parsedOut[0].ticker;
				const extMatch = availableRecipes.find((r) => {
					const rBuilding = String(r.madeIn || "")
						.trim()
						.toUpperCase();
					return (
						rBuilding === recBuilding &&
						(r.outputs || []).some(
							(o) => String(o.ticker).toUpperCase() === outTicker,
						)
					);
				});
				if (extMatch) return extMatch;
			}
		} else if (
			(recBuilding === "EXT" ||
				recBuilding === "COL" ||
				recBuilding === "RIG") &&
			expr
		) {
			// Handle extraction recipeid without arrow, e.g. 'EXT#LST' or 'EXT#1xLST'
			const parsed = parseMaterialSide(expr);
			const outTicker = (
				parsed[0]?.ticker || expr.replace(/[^A-Za-z0-9]/g, "")
			).toUpperCase();
			if (outTicker) {
				const extMatch = availableRecipes.find((r) => {
					const rBuilding = String(r.madeIn || "")
						.trim()
						.toUpperCase();
					return (
						rBuilding === recBuilding &&
						(r.outputs || []).some(
							(o) => String(o.ticker).toUpperCase() === outTicker,
						)
					);
				});
				if (extMatch) return extMatch;
			}
		}
	}

	return null;
}

/**
 * Pure converter: PRUNplanner PlanningPlanDetail -> PUNoted PlanDataPayload + metadata + warnings.
 */
export function fromPrunplannerPlan(
	input: Partial<PrunplannerPlanDetail>,
	availableRecipes: ConverterRecipe[] = [],
	idGen: () => string = uuidv4,
	defaults?: {
		faction?: string;
		usedPermits?: number;
		totalPermits?: number;
	},
): FromPrunplannerResult {
	const warnings: string[] = [];
	const skippedRecipes: string[] = [];

	const name =
		String(input?.plan_name || "").trim() || "Imported PRUNplanner Plan";
	const planetNaturalId = String(input?.planet_natural_id || "").trim();
	if (!planetNaturalId) {
		warnings.push("Missing planet_natural_id in PRUNplanner plan.");
	}

	// Permits (PRUNplanner allows 0..3, PUNoted uses 1..3)
	const rawPermits = Number(input?.plan_permits_used ?? 1);
	let permitLevel: 1 | 2 | 3 = 1;
	if (!Number.isFinite(rawPermits) || rawPermits < 1) {
		permitLevel = 1;
		warnings.push(
			`plan_permits_used (${input?.plan_permits_used}) adjusted to 1.`,
		);
	} else if (rawPermits > 3) {
		permitLevel = 3;
		warnings.push(`plan_permits_used (${rawPermits}) clamped to maximum 3.`);
	} else {
		permitLevel = Math.round(rawPermits) as 1 | 2 | 3;
	}

	// COGC
	const rawCogc = input?.plan_cogc
		? String(input.plan_cogc).trim().toUpperCase()
		: "---";
	let activeCogc: string | null = null;
	if (rawCogc && rawCogc !== "---" && rawCogc !== "NONE") {
		const normalizedCogc = normalizeCogcProgram(rawCogc);
		if (COGC_TO_PUNOTED[rawCogc]) {
			activeCogc = COGC_TO_PUNOTED[rawCogc];
		} else if (normalizedCogc) {
			activeCogc = normalizedCogc;
		} else if (WORKFORCE_COGC_SET.has(rawCogc)) {
			warnings.push(
				`Workforce COGC '${rawCogc}' is not supported in PUNoted; cleared to No COGC.`,
			);
		} else {
			warnings.push(`Unknown COGC '${rawCogc}'; cleared to No COGC.`);
		}
	}

	if (input?.plan_corphq) {
		warnings.push(
			"PRUNplanner 'plan_corphq' flag is managed at Empire HQ level in PUNoted.",
		);
	}

	const rawData = input?.plan_data || {
		experts: [],
		workforce: [],
		infrastructure: [],
		buildings: [],
	};

	// Experts
	const experts: Record<string, number> = {};
	for (const exp of rawData.experts || []) {
		const normKey = String(exp?.type || "")
			.trim()
			.toLowerCase()
			.replace(/\s+/g, "_");
		const mapped = EXPERT_TO_PUNOTED[normKey];
		if (!mapped) {
			warnings.push(`Unknown expert category '${exp?.type}' skipped.`);
			continue;
		}
		const amt = Math.max(0, Math.min(5, Math.round(Number(exp?.amount) || 0)));
		if (Number(exp?.amount) > 5) {
			warnings.push(
				`Expert count for '${mapped}' clamped from ${exp.amount} to 5.`,
			);
		}
		experts[mapped] = amt;
	}

	// Workforce needs (lux1, lux2 -> luxury tickers)
	const activeNeeds: Record<string, Record<string, boolean>> = {};
	for (const wf of rawData.workforce || []) {
		const tierName =
			WORKFORCE_TIER_MAP[
				String(wf?.type || "")
					.trim()
					.toLowerCase()
			];
		if (!tierName || !WORKER_NEEDS[tierName]) {
			warnings.push(`Unknown workforce tier '${wf?.type}' skipped.`);
			continue;
		}
		const [lux1Ticker, lux2Ticker] = WORKER_NEEDS[tierName].luxuries;
		activeNeeds[tierName] = {
			...(lux1Ticker ? { [lux1Ticker]: Boolean(wf.lux1) } : {}),
			...(lux2Ticker ? { [lux2Ticker]: Boolean(wf.lux2) } : {}),
		};
	}

	// Infrastructure
	const infrastructure: Array<{
		id: string;
		buildingTicker: string;
		amount: number;
	}> = [];
	for (const inf of rawData.infrastructure || []) {
		const ticker = String(inf?.building || "")
			.trim()
			.toUpperCase();
		const amount = Math.max(0, Math.round(Number(inf?.amount) || 0));
		if (amount <= 0) continue;
		if (!VALID_INFRA_TICKERS.has(ticker)) {
			warnings.push(`Unknown infrastructure building '${ticker}' skipped.`);
			continue;
		}
		infrastructure.push({ id: idGen(), buildingTicker: ticker, amount });
	}

	// Production Buildings & Recipes
	const platforms: Array<{
		id: string;
		buildingTicker: string;
		amount: number;
		activeRecipes: string[];
	}> = [];
	for (const bld of rawData.buildings || []) {
		const ticker = String(bld?.name || "")
			.trim()
			.toUpperCase();
		const amount = Math.max(0, Math.round(Number(bld?.amount) || 0));
		if (!ticker || amount <= 0) continue;

		const activeRecipes: string[] = [];
		for (const rec of bld.active_recipes || []) {
			const recAmt = Math.max(0, Math.round(Number(rec?.amount) || 0));
			if (recAmt <= 0) continue;
			const matched = findMatchingRecipe(
				rec.recipeid,
				ticker,
				availableRecipes,
			);
			if (!matched) {
				skippedRecipes.push(rec.recipeid);
				warnings.push(
					`Skipped unmatched recipe '${rec.recipeid}' on building '${ticker}'.`,
				);
				continue;
			}
			for (let i = 0; i < recAmt; i++) {
				activeRecipes.push(matched.id);
			}
		}

		platforms.push({
			id: idGen(),
			buildingTicker: ticker,
			amount,
			activeRecipes,
		});
	}

	return {
		name,
		planetNaturalId,
		planData: {
			baseData: {
				status: "manual",
				permitLevel,
				platforms,
				infrastructure,
				storage: [],
			},
			activeNeeds,
			experts,
			activeCogc,
			...(defaults?.faction ? { faction: defaults.faction } : {}),
			usedPermits: defaults?.usedPermits ?? permitLevel,
			totalPermits: defaults?.totalPermits ?? permitLevel,
			planetFactor: 100,
			planDefaultPricing: "market",
			globalMatPrices: {},
			ioDisplayMode: "profit",
		},
		sourceEmpires: Array.isArray(input?.empires) ? input.empires : [],
		warnings,
		skippedRecipes,
	};
}

/**
 * Pure converter: PUNoted BasePlanRecord -> PRUNplanner PlanningPlanDetail POST payload.
 * Omits plan_summary since PRUNplanner does not require it on creation.
 */
export function toPrunplannerPlan(
	plan: Pick<
		BasePlanRecord,
		"name" | "planet_natural_id" | "planet_id" | "plan_data"
	>,
	availableRecipes: ConverterRecipe[] = [],
	options: { corphq?: boolean; empireUuid?: string } = {},
): ToPrunplannerResult {
	const warnings: string[] = [];
	const data = (plan.plan_data || {}) as Partial<PlanDataPayload>;
	const baseData = (data.baseData || (data as any)) as NonNullable<
		PlanDataPayload["baseData"]
	>;

	const planName = String(plan.name || "PUNoted Plan").slice(0, 200);
	const planetNatId = String(
		plan.planet_natural_id || plan.planet_id || "",
	).trim();
	if (planetNatId.length !== 7) {
		warnings.push(
			`planet_natural_id '${planetNatId}' is not 7 characters (required by PRUNplanner API).`,
		);
	}

	const permits = Math.max(
		0,
		Math.min(3, Number(baseData?.permitLevel ?? data.usedPermits ?? 1)),
	);

	let planCogc = "---";
	if (data.activeCogc) {
		const normalized = normalizeCogcProgram(data.activeCogc);
		const mapped = normalized
			? PUNOTED_TO_COGC[normalized.toLowerCase()]
			: PUNOTED_TO_COGC[String(data.activeCogc).trim().toLowerCase()];
		if (mapped) {
			planCogc = mapped;
		} else {
			warnings.push(
				`Unrecognized activeCogc '${data.activeCogc}'; exported as '---'.`,
			);
		}
	}

	// Experts
	const expertsOut: PrunplannerExpert[] = [];
	const expertsMap = data.experts || {};
	for (const cat of EXPERT_CATEGORIES) {
		const amt = Math.max(0, Math.round(Number(expertsMap[cat]) || 0));
		if (amt > 0) {
			expertsOut.push({
				type: cat.replace(/\s+/g, "_"),
				amount: amt,
			});
		}
	}

	// Workforce
	const activeNeeds = data.activeNeeds || {};
	const workforceOut: PrunplannerWorkforce[] = Object.entries(
		WORKFORCE_TIER_MAP,
	).map(([prunTier, punotedTier]) => {
		const [lux1Ticker, lux2Ticker] = WORKER_NEEDS[punotedTier]?.luxuries || [];
		const tierNeeds = activeNeeds[punotedTier] || {};
		return {
			type: prunTier,
			lux1: Boolean(lux1Ticker && tierNeeds[lux1Ticker]),
			lux2: Boolean(lux2Ticker && tierNeeds[lux2Ticker]),
		};
	});

	// Infrastructure
	const infraOut: PrunplannerInfrastructure[] = (baseData?.infrastructure || [])
		.filter(
			(i) =>
				VALID_INFRA_TICKERS.has(String(i.buildingTicker || "").toUpperCase()) &&
				(Number(i.amount) || 0) > 0,
		)
		.map((i) => ({
			building: String(i.buildingTicker).toUpperCase(),
			amount: Math.round(Number(i.amount)),
		}));

	// Buildings & Active Recipes
	const buildingsOut: PrunplannerBuilding[] = (baseData?.platforms || [])
		.filter((p) => Number(p.amount) > 0)
		.map((p) => {
			const counts: Record<string, number> = {};
			for (const rid of p.activeRecipes || []) {
				counts[rid] = (counts[rid] || 0) + 1;
			}
			const active_recipes: PrunplannerRecipeRef[] = Object.entries(counts).map(
				([rid, amt]) => {
					const matched = availableRecipes.find((r) => r.id === rid);
					if (matched) {
						return {
							recipeid: formatPrunplannerRecipeId(matched),
							amount: amt,
						};
					}
					warnings.push(
						`Recipe '${rid}' metadata not found; exported raw ID for '${p.buildingTicker}'.`,
					);
					return { recipeid: rid, amount: amt };
				},
			);
			return {
				name: String(p.buildingTicker).toUpperCase().slice(0, 3),
				amount: Math.round(Number(p.amount)),
				active_recipes,
			};
		});

	const payload: PrunplannerPlanCreatePayload = {
		plan_name: planName,
		planet_natural_id: planetNatId,
		plan_permits_used: permits,
		plan_cogc: planCogc,
		plan_corphq: Boolean(options.corphq),
		plan_data: {
			experts: expertsOut,
			workforce: workforceOut,
			infrastructure: infraOut,
			buildings: buildingsOut,
		},
		...(options.empireUuid ? { empire_uuid: options.empireUuid } : {}),
	};

	return { payload, warnings };
}

export function serializePrunplannerJson(
	payload: PrunplannerPlanCreatePayload | PrunplannerPlanCreatePayload[],
): string {
	return JSON.stringify(payload, null, 2);
}

export function parsePrunplannerJson(text: string): {
	plans: Partial<PrunplannerPlanDetail>[];
	error?: string;
} {
	try {
		const parsed = JSON.parse(text);
		const arr = Array.isArray(parsed) ? parsed : [parsed];
		if (arr.length === 0) {
			return { plans: [], error: "JSON array is empty." };
		}
		for (const item of arr) {
			if (!item || typeof item !== "object" || !item.plan_data) {
				return {
					plans: [],
					error:
						"Invalid PRUNplanner JSON: missing required 'plan_data' object.",
				};
			}
		}
		return { plans: arr };
	} catch (err: any) {
		return { plans: [], error: err?.message || "Invalid JSON syntax." };
	}
}

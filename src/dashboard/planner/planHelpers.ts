import { WORKER_NEEDS } from "../../components/basemanager/constants";
import type { StorageState } from "../storage/types";
import { normalizeCogcProgram, normalizeFactionName } from "./planetutils";
import type { NodeAssignedUser } from "./shared/types";
import type {
	MergedGuideGroup,
	PreloadedPlanPayload,
} from "./productionChainBuilder";
import type { BasePlanRecord } from "./types";

export interface RankedPlanetModalState {
	sectorId: string;
	group: MergedGuideGroup;
	allGuideGroups: MergedGuideGroup[];
	expertLevel: number;
	plannedByBuildingTicker: Record<string, number>;
	plannedOutputTickers: string[];
	buyCxTickers: string[];
	fixedPayload?: PreloadedPlanPayload;
	permitUpgradeReason?: string;
}

export interface OperatorEntry {
	name: string;
	accountId?: string | null;
}

export function formatPlanetLabel(
	naturalId?: string | null,
	name?: string | null,
): string {
	const nat = String(naturalId || "").trim();
	const nm = String(name || "").trim();
	if (nm && nat && nm.toLowerCase() !== nat.toLowerCase()) {
		return `${nm} (${nat})`;
	}
	return nm || nat || "";
}

export function resolveAutoActiveNeeds(
	plan: BasePlanRecord,
	storageState?: StorageState | null,
): Record<string, Record<string, boolean>> {
	const pd = plan.plan_data || {};
	const baseNeeds: Record<string, Record<string, boolean>> = {};
	for (const [lvl, map] of Object.entries(pd.activeNeeds || {})) {
		baseNeeds[lvl] = { ...(map || {}) };
	}
	if (!Boolean((pd as any)?.isLiveSync)) return baseNeeds;

	const satMap = pd.workforceSatisfaction || {};
	const luxStockFromPlan = pd.liveStorageLuxuries || {};
	const siteId = String((pd as any)?.siteId || "").trim();
	const planetId = String(plan.planet_id || "").trim();
	const stockTickers = new Set<string>();

	for (const [tkr, qty] of Object.entries(luxStockFromPlan)) {
		if (Number(qty) > 0) stockTickers.add(tkr.toUpperCase());
	}
	if (storageState?.units) {
		for (const u of Object.values(storageState.units)) {
			if (
				(siteId && (u.addressableid === siteId || u.storageid === siteId)) ||
				(planetId && String(u.storageplanetid || "").trim() === planetId)
			) {
				for (const item of u.items || []) {
					if (Number(item.quantity) > 0 && item.name) {
						stockTickers.add(String(item.name).trim().toUpperCase());
					}
				}
			}
		}
	}

	for (const [tier, def] of Object.entries(WORKER_NEEDS)) {
		const sat = Number(satMap[tier] ?? 0);
		for (const lux of def.luxuries) {
			if (sat >= 0.99 || stockTickers.has(lux.toUpperCase())) {
				if (!baseNeeds[tier]) baseNeeds[tier] = {};
				baseNeeds[tier][lux] = true;
			}
		}
	}
	return baseNeeds;
}

export function mapPlanToAssignedUser(
	plan: BasePlanRecord,
	fallbackDisplayName: string,
	fallbackUserId: string,
	overrideActiveNeeds?: Record<string, Record<string, boolean>>,
): NodeAssignedUser {
	const pd = plan.plan_data || {};
	const baseData: any = pd.baseData || {
		permitLevel: 1,
		platforms: [],
		infrastructure: [],
	};
	return {
		userId: plan.owner_accountid || fallbackUserId,
		displayName: plan.owner_name || fallbackDisplayName || "Planner",
		baseData: {
			status: "manual",
			permitLevel: baseData.permitLevel ?? 1,
			platforms: Array.isArray(baseData.platforms) ? baseData.platforms : [],
			infrastructure: Array.isArray(baseData.infrastructure)
				? baseData.infrastructure
				: [],
			orderQueue: Array.isArray(baseData.orderQueue) ? baseData.orderQueue : [],
			storage: Array.isArray(baseData.storage) ? baseData.storage : [],
		} as any,
		activeNeeds: overrideActiveNeeds ?? pd.activeNeeds ?? {},
		experts: pd.experts || {},
		planetFactor: pd.planetFactor ?? 100,
		activeCogc: pd.activeCogc
			? normalizeCogcProgram(pd.activeCogc) || null
			: null,
		faction: normalizeFactionName(pd.faction),
		usedPermits: pd.usedPermits ?? 1,
		totalPermits: pd.totalPermits ?? 1,
		planDefaultPricing:
			pd.planDefaultPricing || plan.empire_cx_settings || "market",
		globalMatPrices: pd.globalMatPrices || {},
		ioDisplayMode: pd.ioDisplayMode || "profit",
	};
}

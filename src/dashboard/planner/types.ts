import type { NodeBaseData } from "./shared/types";

export type PlannerRole = "owner" | "editor" | "viewer";

export interface PlannerMember {
	accountid: string;
	role: "viewer" | "editor";
	displayname?: string | null;
	username?: string | null;
	companycode?: string | null;
}

export interface PlannerHQ {
	planet_id: string | null;
	system_id: string | null;
	planet_natural_id: string | null;
	planet_name: string | null;
	faction?: string | null;
	used_permits?: number | null;
	total_permits?: number | null;
}

export interface SectorMember {
	accountid: string;
	role: "admin" | "viewer";
	status?: "pending" | "accepted" | "rejected";
	displayname?: string | null;
	username?: string | null;
	companycode?: string | null;
}

export interface SectorContractPrice {
	price: number;
	currency: string;
}

export interface SectorPlannedContract {
	id: string;
	direction: "in" | "out";
	partner: string;
	ticker: string;
	qtyPerDay: number;
}

export interface EmpireSector {
	id: string;
	name: string;
	color: string;
	ownerAccountId?: string | null;
	ownerName?: string | null;
	members?: SectorMember[];
	viewerEnabledPlanIds?: string[];
	/** When true, sector is closed/self-contained (no implicit pull from other sectors or unassigned plans). */
	isolated?: boolean;
	/** Who owns excess/surplus material produced in this sector (`sector` overflow vs `producer` keeps/sells). */
	excessPolicy?: "sector" | "producer";
	/** Per-material internal contract payout set by the coordinator (e.g. GAL -> 300 ICA/u). */
	contractPrices?: Record<string, SectorContractPrice>;
	/** Planned sector-only Contracts In / Out (independent of historical game contracts). */
	plannedContracts?: SectorPlannedContract[];
	/** Attached production chain build guides saved in DB so all sector members share them. */
	guides?: any[];
	/** Per-ticker CX/Contract/Produce sourcing saved in DB so all sector members see the same state. */
	sourcing?: Record<string, any>;
	/** Per-ticker recipe overrides saved in DB so all sector members see the same recipes. */
	recipeOverrides?: Record<string, string>;
	/** Optional public view-only share token (DB-persisted in empires.chain_settings). */
	publicShareToken?: string;
	/** When true, public share links anonymize player names/company codes server-side. */
	publicShareAnonymize?: boolean;
	/** When true, public share links strip live-sync telemetry (LOW WF, missing inputs, LIVE badges) as a clean snapshot. */
	publicShareHideLive?: boolean;
	/** Persisted Chain Graph node positions shared across collaborators & public share links. */
	nodePositions?: Record<string, { x: number; y: number }>;
}

export interface SectorTransferRule {
	id: string;
	fromSectorId: string;
	toSectorId: string;
	ticker: string;
	mode: "pct" | "remaining";
	pct: number;
}

export interface GuideCoopAssignment {
	id: string;
	ticker: string;
	building: string;
	playerName: string;
	playerCode: string;
	mode: "live" | "manual" | "slot";
	/** Linked BasePlanRecord.id when mode === "live". */
	planId?: string;
	/** Invited registered PUNoted account ID when mode === "slot". */
	targetAccountId?: string;
	/** Slot invite lifecycle status (pending -> accepted | rejected). */
	status?: "pending" | "accepted" | "rejected";
	/** Committed building count (live mode syncs dynamically from real plan). */
	amount: number;
	/** Optional daily output estimate for Empire Chain Graph synthetic manual node. */
	qtyPerDay?: number;
	/** Outsourced base accounting: count as sector `profit` (default) or `expense` (paying the player). */
	accounting?: "profit" | "expense";
	/** Optional agreed supplier price per unit (DB-persisted in empires.chain_settings for all members). */
	unitPrice?: number;
	/** How much of a linked live base's output the sector buys (`needed`, `buffer`, or `all`). */
	buyMode?: "needed" | "buffer" | "all";
	/** Extra safety buffer % when buyMode === "buffer" (e.g. 10 = +10% above needed). */
	bufferPct?: number;
	mod?: boolean;
	note?: string;
}

export type PricingMode = "default" | "weighted" | "fixed";

export interface PricingChannelSide {
	weightUnit?: "pct" | "units";
	cxUnit?: "pct" | "units";
	corpUnit?: "pct" | "units";
	contractUnit?: "pct" | "units";
	cx?: number;
	corp?: number;
	contract?: number;
	fixedPrice?: number;
}

export interface MaterialPricingRule {
	mode: PricingMode;
	cxPct?: number;
	corpPct?: number;
	contractPct?: number;
	fixedPrice?: number;
	weightUnit?: "pct" | "units";
	buy?: PricingChannelSide;
	sell?: PricingChannelSide;
}

export interface PricingPreset {
	id: string;
	name: string;
	defaultTier: "market" | "corp";
	rules: Record<string, MaterialPricingRule>;
	updatedAt?: string;
}

export interface EmpireChainSettings {
	inputSourcingRules: Record<string, "produce" | "cx_buy">;
	allocationRules: Record<
		string,
		{ mode: "auto" | "fixed"; cxPct: number; contractPct: number }
	>;
	materialPricingRules?: Record<string, MaterialPricingRule>;
	pricingPresets?: PricingPreset[];
	activePricingPresetId?: string | null;
	sectorPricingPresetIds?: Record<string, string>;
	planPricingPresetIds?: Record<string, string>;
	planPriorities: Record<string, number>;
	sectors?: EmpireSector[];
	/** planId -> sectorId (missing key = Unassigned / No Sector). */
	planSectors?: Record<string, string>;
	sectorTransfers?: SectorTransferRule[];
}

export interface EmpireRecord {
	id: string;
	owner_accountid: string;
	owner_name?: string;
	name: string;
	home_planet_id: string | null;
	home_planet_natural_id: string | null;
	home_planet_name: string | null;
	home_system_id: string | null;
	primary_station: string;
	cx_settings: "market" | "corp";
	chain_settings?: EmpireChainSettings;
	role: PlannerRole;
	members: PlannerMember[];
	created_at: string;
	updated_at: string;
}

export interface PlanDataPayload {
	baseData: NodeBaseData;
	activeNeeds: Record<string, Record<string, boolean>>;
	experts: Record<string, number>;
	activeCogc: string | null;
	planetFactor: number;
	faction: string;
	usedPermits: number;
	totalPermits: number;
	planDefaultPricing: "market" | "corp";
	globalMatPrices: Record<string, "market" | "corp">;
	materialPricingRules?: Record<string, MaterialPricingRule>;
	pricingPresetId?: string | null;
	ioDisplayMode: "profit" | "importExport";
	planMultiplier?: number;
	assignedOperators?: Array<{ name: string; accountId?: string | null }>;
	needsMode?: "auto" | "manual";
	workforceSatisfaction?: Record<string, number>;
	liveStorageLuxuries?: Record<string, number>;
}

export interface BasePlanRecord {
	id: string;
	empire_id: string;
	empire_name?: string;
	empire_primary_station?: string;
	empire_cx_settings?: "market" | "corp";
	owner_accountid?: string;
	owner_name?: string;
	name: string;
	description: string | null;
	planet_id: string;
	planet_natural_id: string | null;
	planet_name: string | null;
	is_public: boolean;
	version: number;
	plan_data: Partial<PlanDataPayload>;
	role: PlannerRole;
	members: PlannerMember[];
	last_saved_by?: string | null;
	shared_input_sourcing_rules?: Record<string, "produce" | "cx_buy">;
	created_at: string;
	updated_at: string;
}

export interface PlanVersionRecord {
	id: string;
	plan_id: string;
	version: number;
	label: string | null;
	is_auto: boolean;
	summary: string | null;
	saved_by_accountid: string | null;
	saved_by_name: string | null;
	created_at: string;
}

export interface LockedSectorPlanStub {
	id: string;
	name: string;
	planet_natural_id: string | null;
	builder_name: string;
	planMultiplier: number;
}

export interface SharedSectorRecord {
	empire_id: string;
	sector: EmpireSector;
	role: "owner" | "admin" | "viewer";
	planIds: string[];
	lockedPlans?: LockedSectorPlanStub[];
	inputSourcingRules?: Record<string, "produce" | "cx_buy">;
}

export interface PlannerBootstrap {
	hq: PlannerHQ | null;
	empires: EmpireRecord[];
	my_plans: BasePlanRecord[];
	others_plans: BasePlanRecord[];
	shared_sectors?: SharedSectorRecord[];
}

export interface PlannerPlanetResource {
	ticker: string;
	type: string | null;
	factor: number | null;
}

export interface PlannerPlanet {
	planetid: string;
	naturalid: string;
	name: string | null;
	systemid: string;
	temperature: number | null;
	gravity: number | null;
	pressure: number | null;
	fertility: number | null;
	surface: boolean | null;
	sunlight: number | null;
	cogc: string | null;
	resources: PlannerPlanetResource[];
}

export interface PlannerSystem {
	systemid: string;
	naturalid: string | null;
	name: string | null;
	positionx: number | null;
	positiony: number | null;
	positionz: number | null;
}

export interface PlannerPlanetsCatalog {
	planets: PlannerPlanet[];
	systems: PlannerSystem[];
	connections: [string, string][];
}

export interface PlannerCollabUser {
	userId: string;
	displayName: string;
	role: PlannerRole;
}

export interface PlannerCursor {
	userId: string;
	displayName: string;
	role: PlannerRole;
	x: number;
	y: number;
	section?: string;
	updatedAt: number;
}

export interface UserSearchResult {
	accountid: string;
	username: string;
	displayname?: string | null;
	companycode?: string | null;
	is_registered?: boolean;
}

export interface EmpireCxOpenOrder {
	orderId: string;
	ownerName: string;
	companyCode: string;
	exchange: string;
	ticker: string;
	side: "BUY" | "SELL" | string;
	amount: number;
	initialAmount: number;
	limitAmount: number;
	currency: string;
	status: string;
	created: string | null;
}

export interface EmpireCxRecentTrade {
	exchange: string;
	ticker: string;
	side: "BUY" | "SELL" | string;
	currency: string;
	totalQty: number;
	dailyAvgQty: number;
	avgPrice: number;
	totalValue: number;
	tradeCount: number;
	lastTradeAt: string | null;
}

export interface EmpireContractFlow {
	contractId: string;
	localId: string;
	name: string;
	ownerName: string;
	companyCode: string;
	partnerName: string;
	partnerCode: string;
	direction: "BUY" | "SELL";
	status: string;
	ticker: string;
	amount: number;
	pickedUpAmount: number;
	remainingAmount: number;
	dailyRate: number;
	unitPrice: number | null;
	currency: string;
	termDays: number;
	dueDate: string | null;
	isActive: boolean;
	isFulfilled: boolean;
}

export interface EmpireStorageTotal {
	ticker: string;
	quantity: number;
	storeCount: number;
	totalVolume: number;
	totalWeight: number;
}

export interface EmpireMaterialMeta {
	category: string;
	name: string;
	weight: number;
	volume: number;
}

export interface EmpireChainExternalFlows {
	schemaVersion: number;
	empireId: string;
	days: number;
	isAllTime?: boolean;
	effectiveDays?: number;
	generatedAt: string;
	scopeUsers: Array<{
		accountid: string;
		displayname: string;
		companycode: string;
	}>;
	cx: {
		openOrders: EmpireCxOpenOrder[];
		recentTrades: EmpireCxRecentTrade[];
	};
	contracts: EmpireContractFlow[];
	storageTotals: EmpireStorageTotal[];
	materialMeta: Record<string, EmpireMaterialMeta>;
}

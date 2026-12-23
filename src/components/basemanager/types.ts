import type {
	NodeAssignedUser,
	StaticData,
} from "../../dashboard/planner/shared/types";
import type {
	PlanDataPayload,
	PlannerCollabUser,
	PlannerCursor,
	PlannerRole,
} from "../../dashboard/planner/types";
import type { EmpireInputCoverageInfo } from "../../dashboard/planner/empireAnalytics";
import type { PlanetEnvTag } from "../../dashboard/planner/planetutils";

/**
 * Properties required by the BaseManager component.
 */
export interface BaseManagerProps {
	/** The user whose base is being managed */
	user: NodeAssignedUser;
	/** Callback function to persist user updates */
	onUpdateUser: (updatedUser: NodeAssignedUser) => void;
	/** ID of the currently authenticated user */
	currentUserId: string | null;
	/** Whether the current user is the owner of the group */
	isGroupOwner: boolean;
	/** The name of the planet where the base is located */
	planetName?: string;
	/** Static game data containing buildings, recipes, prices, etc. */
	staticData: StaticData | null;
	/** If true, the component renders in a standalone view rather than a portal */
	standalone?: boolean;
	/** Optional name of the plan */
	planName?: string;
	/** Optional description of the plan */
	planDescription?: string;
	/** Callback function triggered when the user navigates back or closes */
	onClose?: () => void;
	/** Target CX for pricing (defaults to IC1) */
	cx?: string;
	/** Whether the base manager is in a read-only mode */
	readOnly?: boolean;
	/** Effective permission role for collaborative planning */
	effectiveRole?: PlannerRole;
	/** Optional planetary environmental tags to display in the header */
	planetEnvTags?: PlanetEnvTag[];
	/** Optional planetary resources for filtering extraction platforms & generating extraction recipes */
	planetResources?: Array<{
		ticker: string;
		type: string | null;
		factor: number | null;
	}>;
	/** Optional planetary environmental telemetry for 1:1 extra construction materials */
	planetTelemetry?: {
		temperature?: number | null;
		gravity?: number | null;
		pressure?: number | null;
		surface?: boolean | null;
	} | null;
	/** Current persisted plan version number */
	planVersion?: number;
	/** Stable identity key that resets draft state only when loading/restoring a different version */
	planKey?: string;
	/** Optional live game site snapshot for Sync On diff comparison & baseline import */
	liveBaselineData?: any;
	/** Optional multi-channel weighted/fixed material pricing rules (empire-scoped). */
	materialPricingRules?: Record<string, any>;
	/** Persist a material pricing rule update (`null` clears back to default). */
	onUpdateMaterialPricingRule?: (ticker: string, rule: any | null) => void;
	/** ISO timestamp of the last save */
	lastSavedAt?: string | null;
	/** Whether there are unsaved local changes */
	isDirty?: boolean;
	/** Whether a save request is currently in flight */
	isSaving?: boolean;
	/** Persist planner state to backend (save / autosave / checkpoint) */
	onSavePlanData?: (
		payload: PlanDataPayload,
		mode: "autosave" | "save" | "checkpoint",
		label?: string,
	) => Promise<void> | void;
	/** Open the plan version history modal */
	onOpenHistory?: () => void;
	/** Open the share / access management modal */
	onOpenShare?: () => void;
	/** Open the Import / Export modal (PRUNplanner & JSON) */
	onOpenImportExport?: () => void;
	/** Notify parent whenever editable planner state changes locally */
	onStateChange?: (payload: PlanDataPayload) => void;
	/** Incoming state patch from a collaborator via WebSocket or version restore */
	remotePatch?: {
		payload: Partial<PlanDataPayload>;
		nonce: number;
	} | null;
	/** Active online collaborators in the current plan room */
	collabUsers?: PlannerCollabUser[];
	/** Live remote collaborator cursor positions */
	collabCursors?: PlannerCursor[];
	/** Emit normalized cursor coordinates (0-100%) to collaborators */
	onCursorMove?: (xPct: number, yPct: number, section?: string) => void;
	/** Empire-level input sourcing choices ("produce" vs "cx_buy") shared with Chain Graph (editable even on Live plans) */
	inputSourcingRules?: Record<string, "produce" | "cx_buy">;
	/** Toggle input sourcing mode ("produce" vs "cx_buy") for a material ticker */
	onSetInputSourcing?: (ticker: string, mode: "produce" | "cx_buy") => void;
	/** Per-ticker internal empire production coverage for this plan */
	empireInputCoverage?: Record<string, EmpireInputCoverageInfo>;
}

/**
 * Breakdown of various efficiency multipliers affecting a production platform.
 */
export interface EfficiencyBreakdown {
	/** Efficiency derived from satisfied workforce needs (percentage) */
	workforce: number;
	/** Bonus from assigned experts (percentage) */
	expert: number;
	/** Bonus from faction membership and permit scaling (percentage) */
	faction: number;
	/** Multiplier from Chamber of Global Commerce (e.g., 1.25x or 1.0x) */
	cogc: number;
	/** Planetary resource extraction factor or baseline efficiency (percentage) */
	planet: number;
	/** Combined final efficiency multiplier (percentage) */
	total: number;
}

/**
 * Parameters passed to the base calculation engine.
 */
export interface EngineParams {
	/** Current active base state (draft or saved) */
	activeData: any;
	/** List of available building definitions */
	activeBuildings: any[];
	/** Flattened list of available production recipes */
	activeRecipes: any[];
	/** Mapping of satisfied workforce luxury needs */
	activeNeeds: Record<string, Record<string, boolean>>;
	/** Count of experts assigned per category */
	experts: Record<string, number>;
	/** Active planetary COGC program */
	activeCogc: string | null;
	/** Planet efficiency factor percentage */
	planetFactor: number;
	/** Helper to retrieve current market or corporate price for a ticker */
	getPrice: (ticker: string) => number;
	/** Active faction name for bonus calculation */
	faction?: string;
	/** Number of permits currently utilized on the planet */
	usedPermits?: number;
	/** Maximum permits available on the planet */
	totalPermits?: number;
	/** Optional planetary environmental telemetry for extra construction materials */
	planetTelemetry?: {
		temperature?: number | null;
		gravity?: number | null;
		pressure?: number | null;
		surface?: boolean | null;
	} | null;
	/** Optional lookup for exact material weight & volume */
	getMatProps?: (ticker: string) => { weight: number; volume: number };
}

/**
 * Data structure returned by the useBaseManagerData hook.
 */
export interface BaseManagerApiResponse {
	cxPrices: { ticker: string; price: number }[];
	corpPrices: { ticker: string; price: number }[];
}

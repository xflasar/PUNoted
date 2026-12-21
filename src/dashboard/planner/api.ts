import { API_BASE_URL } from "../../config/api";
import { fetchClient } from "../../utils/apiclient";
import type {
	BasePlanRecord,
	EmpireChainExternalFlows,
	EmpireChainSettings,
	EmpireRecord,
	PlanDataPayload,
	PlannerBootstrap,
	PlannerMember,
	PlannerPlanetsCatalog,
	PlanVersionRecord,
	UserSearchResult,
} from "./types";

async function parseJsonOrThrow<T>(
	res: Response,
	fallbackMsg: string,
): Promise<T> {
	if (!res.ok) {
		let detail: any = fallbackMsg;
		try {
			const body = await res.json();
			detail = body?.detail || body?.message || fallbackMsg;
		} catch {
			// ignore
		}
		const err: any = new Error(
			typeof detail === "string" ? detail : detail?.message || fallbackMsg,
		);
		err.status = res.status;
		err.detail = detail;
		throw err;
	}
	return res.json();
}

export async function fetchPlannerBootstrap(): Promise<PlannerBootstrap> {
	const res = await fetchClient("/internal/planner/bootstrap");
	const json = await parseJsonOrThrow<any>(
		res,
		"Failed to load planner bootstrap",
	);
	return {
		hq: json.hq || null,
		empires: json.empires || [],
		my_plans: json.my_plans || [],
		others_plans: json.others_plans || [],
		shared_sectors: json.shared_sectors || [],
	};
}

export async function fetchPlannerPlanetsCatalog(): Promise<PlannerPlanetsCatalog> {
	const res = await fetchClient("/internal/planner/planets");
	const json = await parseJsonOrThrow<any>(
		res,
		"Failed to load planets catalog",
	);
	return {
		planets: json.planets || [],
		systems: json.systems || [],
		connections: json.connections || [],
	};
}

export async function createEmpireApi(payload: {
	name: string;
	home_planet_id?: string | null;
	home_planet_natural_id?: string | null;
	home_planet_name?: string | null;
	home_system_id?: string | null;
	primary_station: string;
	cx_settings: "market" | "corp";
}): Promise<EmpireRecord> {
	const res = await fetchClient("/internal/planner/empires", {
		method: "POST",
		body: JSON.stringify(payload),
	});
	const json = await parseJsonOrThrow<any>(res, "Failed to create empire");
	return json.empire;
}

export async function updateEmpireApi(
	empireId: string,
	payload: {
		name?: string;
		home_planet_id?: string | null;
		home_planet_natural_id?: string | null;
		home_planet_name?: string | null;
		home_system_id?: string | null;
		primary_station?: string;
		cx_settings?: "market" | "corp";
		clear_home?: boolean;
	},
): Promise<EmpireRecord> {
	const res = await fetchClient(`/internal/planner/empires/${empireId}`, {
		method: "PATCH",
		body: JSON.stringify(payload),
	});
	const json = await parseJsonOrThrow<any>(res, "Failed to update empire");
	return json.empire;
}

export async function deleteEmpireApi(empireId: string): Promise<void> {
	const res = await fetchClient(`/internal/planner/empires/${empireId}`, {
		method: "DELETE",
	});
	await parseJsonOrThrow(res, "Failed to delete empire");
}

export async function upsertEmpireMemberApi(
	empireId: string,
	payload: { accountid?: string; username?: string; role: "viewer" | "editor" },
): Promise<PlannerMember[]> {
	const res = await fetchClient(
		`/internal/planner/empires/${empireId}/members`,
		{
			method: "POST",
			body: JSON.stringify(payload),
		},
	);
	const json = await parseJsonOrThrow<any>(
		res,
		"Failed to update empire member",
	);
	return json.members || [];
}

export async function removeEmpireMemberApi(
	empireId: string,
	memberId: string,
): Promise<void> {
	const res = await fetchClient(
		`/internal/planner/empires/${empireId}/members/${memberId}`,
		{ method: "DELETE" },
	);
	await parseJsonOrThrow(res, "Failed to remove empire member");
}

export async function fetchPlanApi(planId: string): Promise<BasePlanRecord> {
	const res = await fetchClient(`/internal/planner/plans/${planId}`);
	const json = await parseJsonOrThrow<any>(res, "Failed to load plan");
	return json.plan;
}

export async function fetchPublicPlanApi(
	planId: string,
): Promise<BasePlanRecord> {
	const res = await fetch(`${API_BASE_URL}public/planner/plans/${planId}`);
	const json = await parseJsonOrThrow<any>(
		res,
		"This plan is not publicly shared or does not exist.",
	);
	return json.plan;
}

export async function syncLiveSitesApi(
	empireId: string,
): Promise<{ synced: number; deleted: number }> {
	const res = await fetchClient("/internal/planner/sync-live-sites", {
		method: "POST",
		body: JSON.stringify({ empire_id: empireId }),
	});
	return parseJsonOrThrow(res, "Failed to sync live sites");
}

export async function createPlanApi(payload: {
	empire_id: string;
	name: string;
	planet_id: string;
	planet_natural_id?: string | null;
	planet_name?: string | null;
	description?: string | null;
	plan_data: Partial<PlanDataPayload>;
}): Promise<BasePlanRecord> {
	const res = await fetchClient("/internal/planner/plans", {
		method: "POST",
		body: JSON.stringify(payload),
	});
	const json = await parseJsonOrThrow<any>(res, "Failed to create plan");
	return json.plan;
}

export async function savePlanApi(
	planId: string,
	payload: {
		plan_data?: Partial<PlanDataPayload>;
		expected_version?: number | null;
		save_mode?: "autosave" | "save" | "checkpoint";
		label?: string | null;
		summary?: string | null;
		name?: string;
		description?: string | null;
		is_public?: boolean;
	},
): Promise<BasePlanRecord> {
	const res = await fetchClient(`/internal/planner/plans/${planId}`, {
		method: "PATCH",
		body: JSON.stringify(payload),
	});
	const json = await parseJsonOrThrow<any>(res, "Failed to save plan");
	return json.plan;
}

export async function deletePlanApi(planId: string): Promise<void> {
	const res = await fetchClient(`/internal/planner/plans/${planId}`, {
		method: "DELETE",
	});
	await parseJsonOrThrow(res, "Failed to delete plan");
}

export async function upsertPlanMemberApi(
	planId: string,
	payload: { accountid?: string; username?: string; role: "viewer" | "editor" },
): Promise<PlannerMember[]> {
	const res = await fetchClient(`/internal/planner/plans/${planId}/members`, {
		method: "POST",
		body: JSON.stringify(payload),
	});
	const json = await parseJsonOrThrow<any>(res, "Failed to update plan member");
	return json.members || [];
}

export async function removePlanMemberApi(
	planId: string,
	memberId: string,
): Promise<void> {
	const res = await fetchClient(
		`/internal/planner/plans/${planId}/members/${memberId}`,
		{ method: "DELETE" },
	);
	await parseJsonOrThrow(res, "Failed to remove plan member");
}

export async function fetchPlanVersionsApi(
	planId: string,
): Promise<PlanVersionRecord[]> {
	const res = await fetchClient(`/internal/planner/plans/${planId}/versions`);
	const json = await parseJsonOrThrow<any>(
		res,
		"Failed to load version history",
	);
	return json.versions || [];
}

export async function fetchPlanVersionApi(
	planId: string,
	versionId: string,
): Promise<PlanVersionRecord & { plan_data: Partial<PlanDataPayload> }> {
	const res = await fetchClient(
		`/internal/planner/plans/${planId}/versions/${versionId}`,
	);
	const json = await parseJsonOrThrow<any>(
		res,
		"Failed to load version snapshot",
	);
	return json.version;
}

export async function restorePlanVersionApi(
	planId: string,
	versionId: string,
): Promise<BasePlanRecord> {
	const res = await fetchClient(
		`/internal/planner/plans/${planId}/versions/${versionId}/restore`,
		{ method: "POST" },
	);
	const json = await parseJsonOrThrow<any>(res, "Failed to restore version");
	return json.plan;
}

export async function respondSectorInviteApi(
	empireId: string,
	sectorId: string,
	action: "accept" | "reject",
): Promise<EmpireChainSettings> {
	const res = await fetchClient(
		`/internal/planner/empires/${encodeURIComponent(empireId)}/sectors/${encodeURIComponent(sectorId)}/invite/respond`,
		{
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ action }),
		},
	);
	const json = await parseJsonOrThrow<{
		success: boolean;
		chainSettings: EmpireChainSettings;
	}>(res, "Failed to respond to sector invite");
	return json.chainSettings;
}

export async function respondSectorSlotApi(
	empireId: string,
	sectorId: string,
	slotId: string,
	action: "accept" | "reject",
	planId?: string,
	planName?: string,
	amount?: number,
): Promise<EmpireChainSettings> {
	const res = await fetchClient(
		`/internal/planner/empires/${encodeURIComponent(empireId)}/sectors/${encodeURIComponent(sectorId)}/slots/${encodeURIComponent(slotId)}/respond`,
		{
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ action, planId, planName, amount }),
		},
	);
	const json = await parseJsonOrThrow<{
		success: boolean;
		chainSettings: EmpireChainSettings;
	}>(res, "Failed to respond to sector slot invite");
	return json.chainSettings;
}

export async function searchPlannerUsersApi(
	query: string,
): Promise<UserSearchResult[]> {
	const trimmed = query.trim();
	if (trimmed.length < 2) return [];
	const res = await fetchClient(
		`/internal/users/search?q=${encodeURIComponent(trimmed)}`,
	);
	const json = await parseJsonOrThrow<any>(res, "Failed to search users");
	const rows = json.data || json.users || [];
	return rows
		.filter((u: any) => u && (u.accountid || u.id))
		.map((u: any) => ({
			accountid: String(u.accountid || u.id),
			username: String(u.username || u.displayname || ""),
			displayname: u.displayname ?? u.username ?? null,
			companycode: u.companycode ?? u.company_code ?? null,
			is_registered: u.is_registered !== false,
		}));
}

export async function fetchEmpireChainExternalFlowsApi(
	empireId: string,
	options?: { days?: number; includeMembers?: boolean },
): Promise<EmpireChainExternalFlows> {
	const params = new URLSearchParams();
	if (options?.days !== undefined) params.set("days", String(options.days));
	if (options?.includeMembers) params.set("include_members", "true");
	const qs = params.toString();
	const res = await fetchClient(
		`/internal/planner/empires/${empireId}/chain-external-flows${qs ? `?${qs}` : ""}`,
	);
	return parseJsonOrThrow<EmpireChainExternalFlows>(
		res,
		"Failed to load empire external chain flows",
	);
}

export async function updateEmpireChainSettingsApi(
	empireId: string,
	patch: Partial<EmpireChainSettings>,
): Promise<EmpireChainSettings> {
	const res = await fetchClient(
		`/internal/planner/empires/${empireId}/chain-settings`,
		{
			method: "PATCH",
			body: JSON.stringify(patch),
		},
	);
	const json = await parseJsonOrThrow<any>(
		res,
		"Failed to save empire chain settings",
	);
	return json.chainSettings;
}

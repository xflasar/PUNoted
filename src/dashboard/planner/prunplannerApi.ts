import { fetchClient } from "../../utils/apiclient";
import type {
	PrunplannerEmpireRef,
	PrunplannerPlanCreatePayload,
	PrunplannerPlanDetail,
} from "./prunplannerConverter";

export interface PrunplannerKeyStatus {
	hasKey: boolean;
	keyPreview: string | null;
}

async function parseOrThrow<T>(res: Response, fallbackMsg: string): Promise<T> {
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
		throw err;
	}
	return res.json();
}

function buildKeyHeaders(apiKeyOverride?: string): Record<string, string> {
	const trimmed = String(apiKeyOverride || "").trim();
	return trimmed ? { "X-Prunplanner-Api-Key": trimmed } : {};
}

export async function fetchPrunplannerKeyStatus(): Promise<PrunplannerKeyStatus> {
	const res = await fetchClient("/internal/planner/prunplanner/status");
	return parseOrThrow(res, "Failed to check PRUNplanner API key status");
}

export async function savePrunplannerApiKey(apiKey: string): Promise<void> {
	const res = await fetchClient("/internal/users/settings", {
		method: "PUT",
		body: JSON.stringify({ prunplannerApiKey: apiKey.trim() }),
	});
	await parseOrThrow(res, "Failed to save PRUNplanner API key");
}

export async function fetchPrunplannerEmpires(
	apiKeyOverride?: string,
): Promise<PrunplannerEmpireRef[]> {
	const res = await fetchClient("/internal/planner/prunplanner/empires", {
		headers: buildKeyHeaders(apiKeyOverride),
	});
	const json = await parseOrThrow<{ empires: PrunplannerEmpireRef[] }>(
		res,
		"Failed to load PRUNplanner empires",
	);
	return json.empires || [];
}

export async function fetchPrunplannerPlans(
	apiKeyOverride?: string,
): Promise<PrunplannerPlanDetail[]> {
	const res = await fetchClient("/internal/planner/prunplanner/plans", {
		headers: buildKeyHeaders(apiKeyOverride),
	});
	const json = await parseOrThrow<{ plans: PrunplannerPlanDetail[] }>(
		res,
		"Failed to load PRUNplanner plans (requires valid read or read_write key)",
	);
	return json.plans || [];
}

export async function exportPlanToPrunplanner(
	payload: PrunplannerPlanCreatePayload,
	apiKeyOverride?: string,
): Promise<PrunplannerPlanDetail> {
	const res = await fetchClient("/internal/planner/prunplanner/plans", {
		method: "POST",
		headers: buildKeyHeaders(apiKeyOverride),
		body: JSON.stringify(payload),
	});
	const json = await parseOrThrow<{ plan: PrunplannerPlanDetail }>(
		res,
		"Failed to export plan to PRUNplanner (requires read_write API key scope)",
	);
	return json.plan;
}

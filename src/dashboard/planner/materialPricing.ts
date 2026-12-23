import type { MaterialPricingRule } from "./types";

export interface ResolvePriceInput {
	ticker: string;
	defaultTier: "market" | "corp";
	marketPrice?: number | null;
	corpPrice?: number | null;
	rule?: MaterialPricingRule | null;
	legacyOverrideTier?: "market" | "corp" | null;
}

export interface ChannelSlice {
	volume: number;
	value: number;
}

export interface ChannelAllocation {
	cx: ChannelSlice;
	corp: ChannelSlice;
	contract: ChannelSlice;
	totalVolume: number;
	totalValue: number;
	effectiveUnitPrice: number;
}

function safePositive(v: number | null | undefined): number {
	const n = Number(v);
	return Number.isFinite(n) && n > 0 ? n : 0;
}

function resolveTierPrice(
	tier: "market" | "corp",
	marketPrice?: number | null,
	corpPrice?: number | null,
): number {
	const m = safePositive(marketPrice);
	const c = safePositive(corpPrice);
	if (tier === "corp") return c > 0 ? c : m;
	return m > 0 ? m : c;
}

/**
 * Single source of truth for effective unit price across `default`, `fixed`,
 * and `weighted` (CX / CORP / Contract) pricing modes.
 * Never returns NaN or negative numbers.
 */
export function resolveEffectivePrice({
	defaultTier,
	marketPrice,
	corpPrice,
	rule,
	legacyOverrideTier,
}: ResolvePriceInput): number {
	const m = safePositive(marketPrice);
	const c = safePositive(corpPrice);
	const fallbackTier = legacyOverrideTier || defaultTier;
	const fallbackPrice = resolveTierPrice(fallbackTier, m, c);

	if (!rule || rule.mode === "default") {
		return fallbackPrice;
	}

	if (rule.mode === "fixed") {
		const fp = Number(rule.fixedPrice);
		return Number.isFinite(fp) && fp >= 0 ? fp : fallbackPrice;
	}

	const cxPct = Math.max(0, Number(rule.cxPct) || 0);
	const corpPct = Math.max(0, Number(rule.corpPct) || 0);
	const ctrPct = Math.max(0, Number(rule.contractPct) || 0);
	const totalPct = cxPct + corpPct + ctrPct;

	if (!Number.isFinite(totalPct) || totalPct <= 0) {
		return fallbackPrice;
	}

	const cxPrice = resolveTierPrice("market", m, c);
	const corpResolved = resolveTierPrice("corp", m, c);
	const rawCtr = Number(rule.fixedPrice);
	const ctrPrice =
		Number.isFinite(rawCtr) && rawCtr > 0 ? rawCtr : fallbackPrice;

	const weighted =
		(cxPct * cxPrice + corpPct * corpResolved + ctrPct * ctrPrice) / totalPct;
	return Number.isFinite(weighted) && weighted >= 0 ? weighted : fallbackPrice;
}

/**
 * Splits a material volume across CX / CORP / Contract channels using the same
 * pricing rule so statistics and charts stay 100% consistent with unit pricing.
 */
export function resolveChannelSplit(
	input: ResolvePriceInput & { volume: number },
): ChannelAllocation {
	const vol = Number.isFinite(input.volume) ? Math.max(0, input.volume) : 0;
	const m = safePositive(input.marketPrice);
	const c = safePositive(input.corpPrice);
	const fallbackTier = input.legacyOverrideTier || input.defaultTier;
	const fallbackPrice = resolveTierPrice(fallbackTier, m, c);
	const rule = input.rule;

	if (!rule || rule.mode === "default") {
		const value = vol * fallbackPrice;
		const empty = { volume: 0, value: 0 };
		return {
			cx: fallbackTier === "market" ? { volume: vol, value } : empty,
			corp: fallbackTier === "corp" ? { volume: vol, value } : empty,
			contract: empty,
			totalVolume: vol,
			totalValue: value,
			effectiveUnitPrice: fallbackPrice,
		};
	}

	if (rule.mode === "fixed") {
		const fp = Number(rule.fixedPrice);
		const price = Number.isFinite(fp) && fp >= 0 ? fp : fallbackPrice;
		const value = vol * price;
		const empty = { volume: 0, value: 0 };
		return {
			cx: empty,
			corp: empty,
			contract: { volume: vol, value },
			totalVolume: vol,
			totalValue: value,
			effectiveUnitPrice: price,
		};
	}

	const cxPct = Math.max(0, Number(rule.cxPct) || 0);
	const corpPct = Math.max(0, Number(rule.corpPct) || 0);
	const ctrPct = Math.max(0, Number(rule.contractPct) || 0);
	const totalPct = cxPct + corpPct + ctrPct;
	if (!Number.isFinite(totalPct) || totalPct <= 0) {
		return resolveChannelSplit({ ...input, rule: null });
	}

	const cxW = cxPct / totalPct;
	const corpW = corpPct / totalPct;
	const ctrW = ctrPct / totalPct;

	const cxPrice = resolveTierPrice("market", m, c);
	const corpResolved = resolveTierPrice("corp", m, c);
	const rawCtr = Number(rule.fixedPrice);
	const ctrPrice =
		Number.isFinite(rawCtr) && rawCtr > 0 ? rawCtr : fallbackPrice;

	const cxVol = vol * cxW;
	const corpVol = vol * corpW;
	const ctrVol = vol * ctrW;
	const cxVal = cxVol * cxPrice;
	const corpVal = corpVol * corpResolved;
	const ctrVal = ctrVol * ctrPrice;
	const totalValue = cxVal + corpVal + ctrVal;

	return {
		cx: { volume: cxVol, value: cxVal },
		corp: { volume: corpVol, value: corpVal },
		contract: { volume: ctrVol, value: ctrVal },
		totalVolume: vol,
		totalValue,
		effectiveUnitPrice: vol > 0 ? totalValue / vol : fallbackPrice,
	};
}

/**
 * Normalizes arbitrary non-negative channel weights so they sum cleanly to 100.
 */
export function normalizeWeightsTo100(
	cxPct: number,
	corpPct: number,
	contractPct: number,
): { cxPct: number; corpPct: number; contractPct: number } {
	const a = Math.max(0, Number(cxPct) || 0);
	const b = Math.max(0, Number(corpPct) || 0);
	const c = Math.max(0, Number(contractPct) || 0);
	const total = a + b + c;
	if (total <= 0) return { cxPct: 100, corpPct: 0, contractPct: 0 };
	const cxN = Math.round((a / total) * 1000) / 10;
	const corpN = Math.round((b / total) * 1000) / 10;
	const ctrN = Math.max(0, Math.round((100 - cxN - corpN) * 10) / 10);
	return { cxPct: cxN, corpPct: corpN, contractPct: ctrN };
}

export function formatPricingBadge(
	rule?: MaterialPricingRule | null,
): string | null {
	if (!rule || rule.mode === "default") return null;
	if (rule.mode === "fixed") {
		const fp = Number(rule.fixedPrice);
		return Number.isFinite(fp) ? `@${fp.toFixed(fp >= 100 ? 0 : 1)}` : null;
	}
	return `${Math.round(rule.cxPct || 0)}/${Math.round(rule.corpPct || 0)}/${Math.round(rule.contractPct || 0)}`;
}

export interface ResolvedSidePricing {
	mode: "default" | "weighted" | "fixed";
	cxPct: number;
	corpPct: number;
	contractPct: number;
	contractPrice: number;
	effectivePrice: number;
	summary: string;
}

/**
 * Resolves either the `buy` or `sell` side independently for a material.
 * Preserves backward compatibility with flat top-level `cxPct/corpPct/contractPct/fixedPrice`.
 */
export function resolveSidePricing({
	defaultTier,
	marketPrice,
	corpPrice,
	rule,
	legacyOverrideTier,
	side,
}: ResolvePriceInput & { side: "buy" | "sell" }): ResolvedSidePricing {
	const m = safePositive(marketPrice);
	const c = safePositive(corpPrice);
	const fallbackTier = legacyOverrideTier || defaultTier;
	const fallbackPrice = resolveTierPrice(fallbackTier, m, c);
	const sideCfg = rule?.[side];

	if (!rule || (rule.mode === "default" && !sideCfg)) {
		return {
			mode: "default",
			cxPct: fallbackTier === "market" ? 100 : 0,
			corpPct: fallbackTier === "corp" ? 100 : 0,
			contractPct: 0,
			contractPrice: 0,
			effectivePrice: fallbackPrice,
			summary: fallbackTier === "corp" ? "Corp" : "Market",
		};
	}

	if (rule.mode === "fixed" && !sideCfg) {
		const fp = Number(rule.fixedPrice);
		const price = Number.isFinite(fp) && fp >= 0 ? fp : fallbackPrice;
		return {
			mode: "fixed",
			cxPct: 0,
			corpPct: 0,
			contractPct: 100,
			contractPrice: price,
			effectivePrice: price,
			summary: "Fixed",
		};
	}

	const cxRaw = Math.max(
		0,
		Number(
			sideCfg?.cx ?? rule.cxPct ?? (fallbackTier === "market" ? 100 : 0),
		) || 0,
	);
	const corpRaw = Math.max(
		0,
		Number(
			sideCfg?.corp ?? rule.corpPct ?? (fallbackTier === "corp" ? 100 : 0),
		) || 0,
	);
	const ctrRaw = Math.max(
		0,
		Number(sideCfg?.contract ?? rule.contractPct ?? 0) || 0,
	);
	const rawPrice = Number(sideCfg?.fixedPrice ?? rule.fixedPrice ?? 0);
	const contractPrice =
		Number.isFinite(rawPrice) && rawPrice >= 0 ? rawPrice : 0;
	const total = cxRaw + corpRaw + ctrRaw;

	if (total <= 0) {
		return {
			mode: "default",
			cxPct: fallbackTier === "market" ? 100 : 0,
			corpPct: fallbackTier === "corp" ? 100 : 0,
			contractPct: 0,
			contractPrice,
			effectivePrice: fallbackPrice,
			summary: fallbackTier === "corp" ? "Corp" : "Market",
		};
	}

	const cxPct = (cxRaw / total) * 100;
	const corpPct = (corpRaw / total) * 100;
	const contractPct = (ctrRaw / total) * 100;

	if (contractPct >= 99.5) {
		const price = contractPrice > 0 ? contractPrice : fallbackPrice;
		return {
			mode: "fixed",
			cxPct: 0,
			corpPct: 0,
			contractPct: 100,
			contractPrice: price,
			effectivePrice: price,
			summary: "Fixed",
		};
	}

	const cxPrice = resolveTierPrice("market", m, c);
	const corpResolved = resolveTierPrice("corp", m, c);
	const ctrPrice = contractPrice > 0 ? contractPrice : fallbackPrice;
	const eff =
		(cxPct * cxPrice + corpPct * corpResolved + contractPct * ctrPrice) / 100;

	const parts: string[] = [];
	if (cxPct > 0.4) parts.push(`${Math.round(cxPct)}% CX`);
	if (corpPct > 0.4) parts.push(`${Math.round(corpPct)}% Corp`);
	if (contractPct > 0.4) parts.push(`${Math.round(contractPct)}% Ctr`);

	const isSingleDefault =
		(cxPct >= 99.5 && fallbackTier === "market") ||
		(corpPct >= 99.5 && fallbackTier === "corp");

	return {
		mode: isSingleDefault ? "default" : "weighted",
		cxPct,
		corpPct,
		contractPct,
		contractPrice,
		effectivePrice: Number.isFinite(eff) && eff >= 0 ? eff : fallbackPrice,
		summary:
			parts.length > 0
				? parts.join(" · ")
				: fallbackTier === "corp"
					? "Corp"
					: "Market",
	};
}

/**
 * Fills the remaining percentage up to 100% into the specified channel.
 */
export function fillRemainingWeight(
	target: "cx" | "corp" | "contract",
	cxPct: number,
	corpPct: number,
	contractPct: number,
): { cxPct: number; corpPct: number; contractPct: number } {
	const a = Math.max(0, Number(cxPct) || 0);
	const b = Math.max(0, Number(corpPct) || 0);
	const c = Math.max(0, Number(contractPct) || 0);
	if (target === "cx") {
		return {
			cxPct: Math.max(0, Math.round((100 - b - c) * 10) / 10),
			corpPct: b,
			contractPct: c,
		};
	}
	if (target === "corp") {
		return {
			cxPct: a,
			corpPct: Math.max(0, Math.round((100 - a - c) * 10) / 10),
			contractPct: c,
		};
	}
	return {
		cxPct: a,
		corpPct: b,
		contractPct: Math.max(0, Math.round((100 - a - b) * 10) / 10),
	};
}

/**
 * Resolves the active MaterialPricingRule for a ticker following the 5-tier priority chain:
 *   1. Plan per-material override
 *   2. Plan-selected preset
 *   3. Empire linked preset
 *   4. Empire per-material rules
 *   5. null (falls back to legacy globalMatPrices / planDefaultPricing)
 */
export function resolvePlanMaterialRule(params: {
	ticker: string;
	planMaterialRules?: Record<string, MaterialPricingRule> | null;
	planPresetId?: string | null;
	empireActivePresetId?: string | null;
	empireMaterialRules?: Record<string, MaterialPricingRule> | null;
	presets?: Array<{
		id: string;
		rules: Record<string, MaterialPricingRule>;
	}> | null;
}): MaterialPricingRule | null {
	const tkr = String(params.ticker || "")
		.trim()
		.toUpperCase();
	if (!tkr) return null;

	const planDirect = params.planMaterialRules?.[tkr];
	if (planDirect && planDirect.mode !== "default") return planDirect;

	const presets = params.presets || [];
	if (params.planPresetId) {
		const pp = presets.find((p) => p.id === params.planPresetId);
		const rule = pp?.rules?.[tkr];
		if (rule && rule.mode !== "default") return rule;
	}

	if (params.empireActivePresetId) {
		const ep = presets.find((p) => p.id === params.empireActivePresetId);
		const rule = ep?.rules?.[tkr];
		if (rule && rule.mode !== "default") return rule;
	}

	const empDirect = params.empireMaterialRules?.[tkr];
	if (empDirect && empDirect.mode !== "default") return empDirect;

	return null;
}

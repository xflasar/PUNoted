import { describe, expect, it } from "vitest";
import {
	fillRemainingWeight,
	formatPricingBadge,
	normalizeWeightsTo100,
	resolveChannelSplit,
	resolveEffectivePrice,
	resolveSidePricing,
} from "../materialPricing";

describe("materialPricing (multi-channel weighted pricing)", () => {
	it("preserves default Market / Corp tier behavior unchanged", () => {
		expect(
			resolveEffectivePrice({
				ticker: "SF",
				defaultTier: "market",
				marketPrice: 20,
				corpPrice: 15,
			}),
		).toBe(20);
		expect(
			resolveEffectivePrice({
				ticker: "SF",
				defaultTier: "market",
				marketPrice: 20,
				corpPrice: 15,
				legacyOverrideTier: "corp",
			}),
		).toBe(15);
	});

	it("returns exact fixed price when mode is fixed", () => {
		expect(
			resolveEffectivePrice({
				ticker: "CAF",
				defaultTier: "market",
				marketPrice: 1200,
				corpPrice: 1100,
				rule: { mode: "fixed", fixedPrice: 950 },
			}),
		).toBe(950);
	});

	it("computes 30% CX / 60% CORP / 10% Contract blended price accurately", () => {
		// 0.30 * 100 + 0.60 * 80 + 0.10 * 50 = 30 + 48 + 5 = 83
		const price = resolveEffectivePrice({
			ticker: "AL",
			defaultTier: "market",
			marketPrice: 100,
			corpPrice: 80,
			rule: {
				mode: "weighted",
				cxPct: 30,
				corpPct: 60,
				contractPct: 10,
				fixedPrice: 50,
			},
		});
		expect(price).toBeCloseTo(83);
	});

	it("falls back safely without NaN when one live channel price is missing", () => {
		const price = resolveEffectivePrice({
			ticker: "LST",
			defaultTier: "market",
			marketPrice: 100,
			corpPrice: undefined,
			rule: {
				mode: "weighted",
				cxPct: 50,
				corpPct: 50,
				contractPct: 0,
			},
		});
		expect(Number.isNaN(price)).toBe(false);
		expect(price).toBeCloseTo(100);
	});

	it("splits volume and revenue across channels consistently with effective price", () => {
		const split = resolveChannelSplit({
			ticker: "AL",
			volume: 100,
			defaultTier: "market",
			marketPrice: 100,
			corpPrice: 80,
			rule: {
				mode: "weighted",
				cxPct: 30,
				corpPct: 60,
				contractPct: 10,
				fixedPrice: 50,
			},
		});
		expect(split.cx.volume).toBeCloseTo(30);
		expect(split.cx.value).toBeCloseTo(3000);
		expect(split.corp.volume).toBeCloseTo(60);
		expect(split.corp.value).toBeCloseTo(4800);
		expect(split.contract.volume).toBeCloseTo(10);
		expect(split.contract.value).toBeCloseTo(500);
		expect(split.totalValue).toBeCloseTo(8300);
		expect(split.effectiveUnitPrice).toBeCloseTo(83);
	});

	it("normalizes arbitrary weights to sum to 100 and formats badges", () => {
		const norm = normalizeWeightsTo100(1, 2, 1);
		expect(norm.cxPct).toBeCloseTo(25);
		expect(norm.corpPct).toBeCloseTo(50);
		expect(norm.contractPct).toBeCloseTo(25);
		expect(
			formatPricingBadge({
				mode: "weighted",
				cxPct: 30,
				corpPct: 60,
				contractPct: 10,
			}),
		).toBe("30/60/10");
		expect(formatPricingBadge({ mode: "fixed", fixedPrice: 450 })).toBe("@450");
	});

	it("resolves independent Buy and Sell sides cleanly with 0% channels and fallbacks", () => {
		const rule = {
			mode: "weighted" as const,
			buy: { cx: 40, corp: 50, contract: 10, fixedPrice: 100 },
			sell: { cx: 0, corp: 0, contract: 100, fixedPrice: 250 },
		};
		const buy = resolveSidePricing({
			ticker: "AL",
			side: "buy",
			defaultTier: "market",
			marketPrice: 200,
			corpPrice: 150,
			rule,
		});
		// 0.4 * 200 + 0.5 * 150 + 0.1 * 100 = 80 + 75 + 10 = 165
		expect(buy.mode).toBe("weighted");
		expect(buy.effectivePrice).toBeCloseTo(165);
		expect(buy.summary).toBe("40% CX · 50% Corp · 10% Ctr");

		const sell = resolveSidePricing({
			ticker: "AL",
			side: "sell",
			defaultTier: "market",
			marketPrice: 200,
			corpPrice: 150,
			rule,
		});
		expect(sell.mode).toBe("fixed");
		expect(sell.effectivePrice).toBe(250);
		expect(sell.summary).toBe("Fixed");
	});

	it("fills remaining percentage accurately into target channel", () => {
		const filled = fillRemainingWeight("contract", 40, 50, 0);
		expect(filled.cxPct).toBe(40);
		expect(filled.corpPct).toBe(50);
		expect(filled.contractPct).toBe(10);
	});
});

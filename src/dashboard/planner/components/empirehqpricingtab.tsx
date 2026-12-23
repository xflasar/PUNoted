import React, { useEffect, useMemo, useState } from "react";
import {
	Box,
	Button,
	Card,
	Chip,
	Dialog,
	DialogActions,
	DialogContent,
	DialogTitle,
	IconButton,
	MenuItem,
	Select,
	Snackbar,
	Stack,
	TextField,
	Tooltip,
	Typography,
} from "@mui/material";
import {
	Add as AddIcon,
	Business as BusinessIcon,
	CloseFullscreen as CloseFullscreenIcon,
	Code as CodeIcon,
	ContentCopy as ContentCopyIcon,
	ExpandLess as ExpandLessIcon,
	ExpandMore as ExpandMoreIcon,
	OpenInFull as OpenInFullIcon,
	Remove as RemoveIcon,
	Upload as UploadIcon,
} from "@mui/icons-material";
import MaterialBadge from "../../../cosm/components/materialbadge";
import { formatCurrency } from "../../../components/basemanager/helpers";
import { generateSupplyXit } from "../../../utils/xitgenerator";
import { useGlobalData } from "../../../context/globaldatacontext";

export interface EmpireHqPricingTabProps {
	cxCode: string;
	getMatProps: (ticker: string) => { weight: number; volume: number };
	getPrice: (ticker: string) => number;
	activePrices?: Record<string, { market: number; corp: number }>;
	customPrices: Record<string, number>;
	onSaveCustomPrices: (prices: Record<string, number>) => Promise<void>;
	collapsed?: boolean;
	onToggleCollapse?: () => void;
	focused?: boolean;
	onToggleFocus?: () => void;
}

const numSx = {
	fontVariantNumeric: "tabular-nums",
	whiteSpace: "nowrap",
} as const;

const MAT_COLORS: Record<string, string> = {
	BSE: "#38bdf8",
	BBH: "#60a5fa",
	BDE: "#818cf8",
	BTA: "#a78bfa",
	HSE: "#fbbf24",
	POW: "#4ade80",
	TRU: "#f87171",
	LTA: "#f472b6",
};

const HQ_UPGRADE_COSTS: Record<number, Record<string, number>> = {
	2: { BBH: 6, BDE: 4, BSE: 4, BTA: 2, MCG: 12, TRU: 4 },
	3: { BBH: 16, BDE: 12, BSE: 12, BTA: 6, MCG: 36, TRU: 12, OFF: 20 },
	4: { BBH: 24, BDE: 16, BSE: 16, BTA: 8, MCG: 48, MFK: 8, TRU: 16, UTS: 4 },
	5: { OFF: 40, SUN: 20, UTS: 8, MFK: 16 },
	6: { LBH: 6, LDE: 4, LSE: 4, LTA: 2, MCG: 24, TRU: 12, POW: 10 },
	7: { LBH: 12, LDE: 8, LSE: 8, LTA: 4, MCG: 36, TRU: 16, SP: 10 },
	8: { LBH: 16, LDE: 12, LSE: 12, LTA: 6, MCG: 48, TRU: 20, OFF: 60, SP: 2 },
	9: { LBH: 24, LDE: 16, LSE: 16, LTA: 8, MCG: 60, TRU: 24, SP: 10, POW: 10 },
	10: { OFF: 100, SP: 14, POW: 10 },
	11: { RBH: 6, RDE: 4, RSE: 4, RTA: 2, MCG: 48, TRU: 20, AAR: 4 },
	12: { RBH: 12, RDE: 8, RSE: 8, RTA: 4, MCG: 60, TRU: 24, BWS: 2 },
	13: { OFF: 200, BWS: 1, BMF: 1, AAR: 1 },
	14: { RBH: 16, RDE: 12, RSE: 12, RTA: 6, MCG: 100, TRU: 28, BWS: 2, AAR: 2 },
	15: { RBH: 24, RDE: 16, RSE: 16, RTA: 8, MCG: 150, TRU: 32, BWS: 2, BMF: 2 },
	16: { OFF: 300, LOG: 1 },
	17: { ABH: 12, ADE: 8, ASE: 8, ATA: 4, MCG: 200, TRU: 40, COM: 1 },
	18: { ADS: 1, OFF: 400 },
	19: {
		ABH: 24,
		ADE: 16,
		ADS: 1,
		ASE: 16,
		ATA: 8,
		COM: 1,
		LOG: 1,
		MCG: 500,
		TRU: 80,
	},
	20: { ADS: 1, COM: 1, LOG: 1, OFF: 500 },
};

function getHqLevelCosts(level: number): Record<string, number> {
	if (HQ_UPGRADE_COSTS[level]) return HQ_UPGRADE_COSTS[level];
	if (level >= 21) {
		const x = level - 20;
		const exp = x + Math.pow(2, x / 5);
		const special = Math.floor((2 * level) / 15);
		return {
			MCG: Math.floor(100 * exp),
			TRU: Math.floor(40 * exp),
			ABH: Math.floor(24 * exp),
			ADE: Math.floor(16 * exp),
			ASE: Math.floor(16 * exp),
			ATA: Math.floor(8 * exp),
			ADS: special,
			COM: special,
			LOG: special,
		};
	}
	return {};
}

export const EmpireHqPricingTab: React.FC<EmpireHqPricingTabProps> = ({
	cxCode,
	getMatProps,
	getPrice,
	activePrices,
	customPrices,
	onSaveCustomPrices,
	collapsed = false,
	onToggleCollapse,
	focused = false,
	onToggleFocus,
}) => {
	const { userMetadata, marketData } = useGlobalData();
	const userHqLevel =
		typeof userMetadata.hqLevel === "number" &&
		userMetadata.hqLevel >= 1 &&
		userMetadata.hqLevel <= 49
			? userMetadata.hqLevel
			: null;
	const [currentHqLevel, setCurrentHqLevel] = useState<number>(1);
	const [targetHqLevel, setTargetHqLevel] = useState<number>(5);
	const [priceMode, setPriceMode] = useState<"cx" | "corp" | "custom">("cx");
	const [jsonText, setJsonText] = useState("");
	const [savingPrices, setSavingPrices] = useState(false);
	const [jsonModalOpen, setJsonModalOpen] = useState(false);
	const [toast, setToast] = useState<string | null>(null);

	const marketLiquidity = useMemo(() => {
		const out: Record<string, { supply: number; dailyTraded: number }> = {};
		if (!marketData || typeof marketData !== "object") return out;
		const num = (v: unknown) => {
			const n = Number(v);
			return Number.isFinite(n) && n >= 0 ? n : 0;
		};
		for (const [rawKey, item] of Object.entries(marketData)) {
			if (!item || typeof item !== "object") continue;
			const row = item as Record<string, unknown>;
			const tkr = String(row.Ticker ?? row.ticker ?? rawKey)
				.split(".")[0]
				.trim()
				.toUpperCase();
			if (!tkr) continue;
			const supply =
				num(row[`${cxCode}-AskAvail`]) ||
				num(row[`${cxCode}-AskAmt`]) ||
				num(row[`${cxCode}-AskDepth`]) ||
				num(row.askamount) ||
				num(row.supply) ||
				0;
			const dailyTraded = num(row[`${cxCode}-Traded`]) || num(row.traded) || 0;
			out[tkr] = { supply, dailyTraded };
		}
		return out;
	}, [marketData, cxCode]);

	const resolveHqPrice = (ticker: string): number => {
		if (priceMode === "custom") {
			const c = Number(customPrices?.[ticker]);
			if (Number.isFinite(c) && c > 0) return c;
		}
		if (priceMode === "corp") {
			const cp = Number(activePrices?.[ticker]?.corp);
			if (Number.isFinite(cp) && cp > 0) return cp;
		}
		if (priceMode === "cx") {
			const mp = Number(activePrices?.[ticker]?.market);
			if (Number.isFinite(mp) && mp > 0) return mp;
		}
		return getPrice(ticker);
	};

	useEffect(() => {
		setJsonText(JSON.stringify(customPrices || {}, null, 2));
	}, [customPrices]);

	const hqSummary = useMemo(() => {
		const start = Math.max(1, Math.min(49, currentHqLevel));
		const end = Math.max(start + 1, Math.min(50, targetHqLevel));
		const materials: Record<string, number> = {};
		for (let lvl = start + 1; lvl <= end; lvl++) {
			const lvlCosts = getHqLevelCosts(lvl);
			for (const [tkr, amt] of Object.entries(lvlCosts)) {
				if (amt > 0) materials[tkr] = (materials[tkr] || 0) + amt;
			}
		}
		let totalWeight = 0;
		let totalVolume = 0;
		let totalCost = 0;
		let totalUnits = 0;
		Object.entries(materials).forEach(([ticker, qty]) => {
			const props = getMatProps(ticker);
			totalWeight += qty * (props.weight || 1);
			totalVolume += qty * (props.volume || 1);
			totalCost += qty * resolveHqPrice(ticker);
			totalUnits += qty;
		});
		return {
			start,
			end,
			materials,
			totalWeight,
			totalVolume,
			totalCost,
			totalUnits,
			permitsDelta: end - start,
		};
	}, [
		currentHqLevel,
		targetHqLevel,
		getMatProps,
		getPrice,
		priceMode,
		activePrices,
		customPrices,
	]);

	const handleCopyHqXit = () => {
		const xit = generateSupplyXit({
			siteName: `HQ Lvl ${hqSummary.start}->${hqSummary.end}`,
			materials: hqSummary.materials,
			exchange: cxCode,
		});
		navigator.clipboard.writeText(xit);
		setToast("Copied HQ Upgrade XIT ACT JSON");
	};

	const handleApplyPrices = async () => {
		try {
			const parsed = JSON.parse(jsonText);
			if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
				setToast("JSON must be an object mapping TICKER -> number");
				return;
			}
			const clean: Record<string, number> = {};
			Object.entries(parsed).forEach(([k, v]) => {
				const num = Number(v);
				if (k.trim() && Number.isFinite(num) && num >= 0) {
					clean[k.trim().toUpperCase()] = num;
				}
			});
			setSavingPrices(true);
			await onSaveCustomPrices(clean);
			setToast("Saved custom corp pricing");
		} catch {
			setToast("Invalid JSON syntax");
		} finally {
			setSavingPrices(false);
		}
	};

	const renderStepper = (
		label: string,
		value: number,
		min: number,
		max: number,
		onChange: (n: number) => void,
	) => (
		<Stack direction="row" spacing={0.6} alignItems="center">
			<Typography variant="caption" color="text.secondary" fontWeight={700}>
				{label}
			</Typography>
			<Box
				sx={{
					display: "inline-flex",
					alignItems: "center",
					border: "1px solid rgba(148,163,184,0.28)",
					borderRadius: "6px",
					bgcolor: "rgba(9,11,22,0.8)",
					height: 26,
				}}
			>
				<IconButton
					size="small"
					onClick={() => onChange(Math.max(min, value - 1))}
					sx={{ p: 0.25 }}
				>
					<RemoveIcon sx={{ fontSize: 13 }} />
				</IconButton>
				<Typography
					variant="caption"
					sx={{ minWidth: 22, textAlign: "center", fontWeight: 800, ...numSx }}
				>
					{value}
				</Typography>
				<IconButton
					size="small"
					onClick={() => onChange(Math.min(max, value + 1))}
					sx={{ p: 0.25 }}
				>
					<AddIcon sx={{ fontSize: 13 }} />
				</IconButton>
			</Box>
		</Stack>
	);

	return (
		<Card
			variant="outlined"
			sx={{
				p: collapsed ? 1 : 1.5,
				bgcolor: "rgba(14, 14, 30, 0.72)",
				minWidth: 0,
				display: "flex",
				flexDirection: "column",
				gap: collapsed ? 0 : 1.1,
				...(focused
					? { flex: 1, minHeight: 0 }
					: collapsed
						? { flexShrink: 0 }
						: { maxHeight: "50%", minHeight: 0, flexShrink: 0 }),
			}}
		>
			{/* Header Bar */}
			<Stack
				direction="row"
				spacing={1}
				alignItems="center"
				justifyContent="space-between"
				flexWrap="wrap"
			>
				<Stack
					direction="row"
					spacing={0.5}
					alignItems="center"
					onClick={onToggleCollapse}
					sx={{ cursor: onToggleCollapse ? "pointer" : "default" }}
				>
					{onToggleCollapse &&
						(collapsed ? (
							<ExpandMoreIcon fontSize="small" color="action" />
						) : (
							<ExpandLessIcon fontSize="small" color="action" />
						))}
					<BusinessIcon fontSize="small" color="primary" />
					<Typography variant="subtitle2" fontWeight={800}>
						HQ Upgrade Calculator
					</Typography>
					{collapsed && (
						<Chip
							size="small"
							label={`Lvl ${hqSummary.start}→${hqSummary.end} · $${formatCurrency(hqSummary.totalCost)}`}
							sx={{
								height: 20,
								fontSize: "0.66rem",
								fontWeight: 700,
								bgcolor: "rgba(56,189,248,0.14)",
								color: "#7dd3fc",
							}}
						/>
					)}
				</Stack>
				<Stack direction="row" spacing={0.5} alignItems="center">
					{onToggleFocus && (
						<Tooltip title={focused ? "Restore layout" : "Maximize panel"}>
							<IconButton size="small" onClick={onToggleFocus}>
								{focused ? (
									<CloseFullscreenIcon sx={{ fontSize: 16 }} />
								) : (
									<OpenInFullIcon sx={{ fontSize: 16 }} />
								)}
							</IconButton>
						</Tooltip>
					)}
				</Stack>
			</Stack>

			{!collapsed && (
				<Box
					sx={{
						display: "flex",
						flexDirection: "column",
						gap: 1.25,
						minHeight: 0,
						overflowY: "auto",
						pr: 0.25,
					}}
				>
					{/* Clean Controls Row */}
					<Stack
						direction="row"
						spacing={1}
						alignItems="center"
						justifyContent="space-between"
						flexWrap="wrap"
						useFlexGap
					>
						<Stack direction="row" spacing={0.75} alignItems="center">
							<Typography
								variant="caption"
								color="text.secondary"
								fontWeight={700}
							>
								From
							</Typography>
							<Select
								size="small"
								value={currentHqLevel}
								onChange={(e) => {
									const v = Number(e.target.value);
									setCurrentHqLevel(v);
									if (targetHqLevel <= v) setTargetHqLevel(Math.min(50, v + 1));
								}}
								sx={{
									height: 28,
									minWidth: 66,
									fontSize: "0.76rem",
									fontWeight: 700,
								}}
							>
								{Array.from({ length: 49 }, (_, i) => i + 1).map((lvl) => (
									<MenuItem key={lvl} value={lvl}>
										{lvl}
									</MenuItem>
								))}
							</Select>
							<Typography variant="caption" color="text.secondary">
								→
							</Typography>
							<Typography
								variant="caption"
								color="text.secondary"
								fontWeight={700}
							>
								To
							</Typography>
							<Select
								size="small"
								value={targetHqLevel}
								onChange={(e) => setTargetHqLevel(Number(e.target.value))}
								sx={{
									height: 28,
									minWidth: 66,
									fontSize: "0.76rem",
									fontWeight: 700,
								}}
							>
								{Array.from(
									{ length: Math.max(0, 50 - currentHqLevel) },
									(_, i) => currentHqLevel + 1 + i,
								).map((lvl) => (
									<MenuItem key={lvl} value={lvl}>
										{lvl}
									</MenuItem>
								))}
							</Select>
							<Tooltip
								title={
									userHqLevel !== null
										? `Set From to your HQ level (${userHqLevel}) and To to ${Math.min(50, userHqLevel + 1)}`
										: "HQ level not loaded from company profile yet"
								}
							>
								<span>
									<Button
										size="small"
										variant="outlined"
										disabled={userHqLevel === null}
										onClick={() => {
											if (userHqLevel === null) return;
											setCurrentHqLevel(userHqLevel);
											setTargetHqLevel(Math.min(50, userHqLevel + 1));
										}}
										sx={{
											height: 28,
											textTransform: "none",
											fontWeight: 700,
											fontSize: "0.72rem",
											px: 1,
										}}
									>
										{userHqLevel !== null ? `My HQ (L${userHqLevel})` : "My HQ"}
									</Button>
								</span>
							</Tooltip>
						</Stack>
						<Stack direction="row" spacing={0.75} alignItems="center">
							<Select
								size="small"
								value={priceMode}
								onChange={(e) =>
									setPriceMode(e.target.value as "cx" | "corp" | "custom")
								}
								sx={{ height: 28, fontSize: "0.74rem", fontWeight: 700 }}
							>
								<MenuItem value="cx">CX ({cxCode})</MenuItem>
								<MenuItem value="corp">CORP</MenuItem>
								<MenuItem value="custom">Custom</MenuItem>
							</Select>
							<Button
								size="small"
								variant="contained"
								startIcon={<ContentCopyIcon fontSize="small" />}
								onClick={handleCopyHqXit}
								sx={{ textTransform: "none", fontWeight: 700, height: 28 }}
							>
								Copy HQ XIT ACT
							</Button>
						</Stack>
					</Stack>

					{/* Clean KPI Strip */}
					<Box
						sx={{
							display: "grid",
							gridTemplateColumns: {
								xs: "repeat(2, minmax(0, 1fr))",
								sm:
									priceMode === "cx"
										? "repeat(5, minmax(0, 1fr))"
										: "repeat(4, minmax(0, 1fr))",
							},
							gap: 0.75,
						}}
					>
						{[
							{
								label: "Total Cost",
								value: `$${formatCurrency(hqSummary.totalCost)}`,
								color: "#38bdf8",
							},
							{
								label: "Total Volume",
								value: `${hqSummary.totalVolume.toFixed(1)} m³`,
								color: "#e2e8f0",
							},
							{
								label: "Total Weight",
								value: `${hqSummary.totalWeight.toFixed(1)} t`,
								color: "#e2e8f0",
							},
							{
								label: "Permits Gained",
								value: `+${hqSummary.permitsDelta} (${hqSummary.totalUnits} u)`,
								color: "#4ade80",
							},
							...(priceMode === "cx"
								? [
										(() => {
											let maxDays = 0;
											let hasUnknown = false;
											for (const [tkr, qty] of Object.entries(
												hqSummary.materials,
											)) {
												const liq = marketLiquidity[tkr];
												if (
													!liq ||
													(liq.supply === 0 && liq.dailyTraded === 0)
												) {
													hasUnknown = true;
													continue;
												}
												if (liq.supply >= qty) continue;
												if (liq.dailyTraded <= 0) {
													hasUnknown = true;
													continue;
												}
												const days = Math.ceil(
													(qty - liq.supply) / liq.dailyTraded,
												);
												if (days > maxDays) maxDays = days;
											}
											const value =
												maxDays > 0
													? `~${maxDays} d`
													: hasUnknown
														? "—"
														: "Instant";
											const color =
												maxDays > 0
													? "#fbbf24"
													: hasUnknown
														? "#94a3b8"
														: "#4ade80";
											return { label: "Est. Buy Time", value, color };
										})(),
									]
								: []),
						].map((kpi) => (
							<Box
								key={kpi.label}
								sx={{
									px: 1.1,
									py: 0.65,
									borderRadius: "6px",
									border: "1px solid rgba(139,124,246,0.2)",
									bgcolor: "rgba(9,11,22,0.65)",
								}}
							>
								<Typography
									variant="caption"
									color="text.secondary"
									sx={{
										fontSize: "0.62rem",
										textTransform: "uppercase",
										letterSpacing: 0.4,
										display: "block",
									}}
								>
									{kpi.label}
								</Typography>
								<Typography
									variant="subtitle2"
									fontWeight={800}
									sx={{ color: kpi.color, ...numSx }}
								>
									{kpi.value}
								</Typography>
							</Box>
						))}
					</Box>

					{/* Clean Material Cards (sorted by cost, no confusing progress bars) */}
					<Box
						sx={{
							display: "grid",
							gridTemplateColumns: {
								xs: "1fr",
								sm: "repeat(2, minmax(0, 1fr))",
								md: "repeat(3, minmax(0, 1fr))",
								lg: "repeat(4, minmax(0, 1fr))",
							},
							gap: 0.75,
						}}
					>
						{Object.entries(hqSummary.materials)
							.map(([ticker, qty]) => {
								const unitPrice = resolveHqPrice(ticker);
								return { ticker, qty, unitPrice, cost: qty * unitPrice };
							})
							.sort((a, b) => b.cost - a.cost)
							.map(({ ticker, qty, unitPrice, cost }) => {
								const liq = priceMode === "cx" ? marketLiquidity[ticker] : null;
								const supply = liq?.supply ?? 0;
								const dailyTraded = liq?.dailyTraded ?? 0;
								const hasLiqData = Boolean(
									liq && (supply > 0 || dailyTraded > 0),
								);
								const daysNeeded =
									!hasLiqData || supply >= qty
										? 0
										: dailyTraded > 0
											? Math.ceil((qty - supply) / dailyTraded)
											: null;
								return (
									<Box
										key={ticker}
										title={`${qty} × ${ticker} @ ${unitPrice.toLocaleString("en-US", { maximumFractionDigits: 2 })}/u = ${cost.toLocaleString("en-US", { maximumFractionDigits: 2 })}`}
										sx={{
											px: 1,
											py: 0.7,
											borderRadius: "6px",
											border: "1px solid rgba(139,124,246,0.2)",
											bgcolor: "rgba(9,11,22,0.65)",
											display: "flex",
											flexDirection: "column",
											gap: 0.45,
										}}
									>
										<Box
											sx={{
												display: "flex",
												alignItems: "center",
												justifyContent: "space-between",
												gap: 0.75,
											}}
										>
											<Box
												sx={{ display: "flex", alignItems: "center", gap: 0.6 }}
											>
												<Box
													sx={{
														display: "inline-flex",
														alignItems: "center",
														transform: "scale(0.7)",
														transformOrigin: "left center",
														mr: -1.1,
													}}
												>
													<MaterialBadge ticker={ticker} />
												</Box>
												<Typography
													variant="caption"
													fontWeight={800}
													sx={{ ...numSx, fontSize: "0.74rem" }}
												>
													×{qty}
												</Typography>
											</Box>
											<Box sx={{ textAlign: "right" }}>
												<Typography
													variant="caption"
													fontWeight={800}
													display="block"
													sx={{ ...numSx, fontSize: "0.74rem" }}
												>
													${formatCurrency(cost)}
												</Typography>
												<Typography
													variant="caption"
													color="text.secondary"
													display="block"
													sx={{ ...numSx, fontSize: "0.62rem" }}
												>
													@{formatCurrency(unitPrice)}/u
												</Typography>
											</Box>
										</Box>
										{priceMode === "cx" && (
											<Box
												sx={{
													display: "flex",
													alignItems: "center",
													justifyContent: "space-between",
													pt: 0.35,
													borderTop: "1px solid rgba(139,124,246,0.12)",
													fontSize: "0.6rem",
												}}
											>
												<Typography
													variant="caption"
													color="text.secondary"
													sx={{ ...numSx, fontSize: "0.6rem" }}
												>
													{hasLiqData
														? `Sup: ${Math.round(supply).toLocaleString()} · Avg/d: ${Math.round(dailyTraded).toLocaleString()}`
														: "Sup: — · Avg/d: —"}
												</Typography>
												{hasLiqData && (
													<Typography
														variant="caption"
														fontWeight={800}
														sx={{
															...numSx,
															fontSize: "0.6rem",
															color:
																daysNeeded === 0
																	? "#4ade80"
																	: daysNeeded === null
																		? "#f87171"
																		: "#fbbf24",
														}}
													>
														{daysNeeded === 0
															? "Instant"
															: daysNeeded === null
																? "No vol"
																: `~${daysNeeded} d`}
													</Typography>
												)}
											</Box>
										)}
									</Box>
								);
							})}
					</Box>
				</Box>
			)}

			<Snackbar
				open={Boolean(toast)}
				autoHideDuration={3000}
				onClose={() => setToast(null)}
				message={toast}
			/>
		</Card>
	);
};

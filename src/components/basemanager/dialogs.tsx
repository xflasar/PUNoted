import React, { useState } from "react";
import {
	Dialog,
	DialogTitle,
	DialogContent,
	DialogActions,
	Button,
	Box,
	Typography,
	IconButton,
	Card,
	FormControlLabel,
	Switch,
	Divider,
	ToggleButtonGroup,
	ToggleButton,
	Select,
	MenuItem,
	InputLabel,
	FormControl,
	TextField,
	alpha,
	useTheme,
} from "@mui/material";
import {
	Add as AddIcon,
	Remove as RemoveIcon,
	Settings as SettingsIcon,
	CloudSync as SyncIcon,
} from "@mui/icons-material";
import { EXPERT_CATEGORIES, EXPERT_BONUS, FACTIONS } from "./constants";
import { formatDuration } from "./helpers";
import { PricingTierCardGrid } from "./pricingtiercardgrid";
import {
	formatPricingBadge,
	normalizeWeightsTo100,
	resolveEffectivePrice,
} from "../../dashboard/planner/materialPricing";
import type {
	MaterialPricingRule,
	PricingMode,
} from "../../dashboard/planner/types";

/**
 * Props for the SettingsDialog component.
 */
export interface SettingsDialogProps {
	open: boolean;
	onClose: () => void;
	readOnly?: boolean;
	syncMode: "sync" | "manual";
	setSyncMode: (mode: "sync" | "manual") => void;
	setDraftBaseData: React.Dispatch<React.SetStateAction<any>>;
	planDefaultPricing: "market" | "corp";
	setPlanDefaultPricing: (pricing: "market" | "corp") => void;
	allUniqueMaterials: string[];
	globalMatPrices: Record<string, "market" | "corp">;
	setGlobalMatPrices: React.Dispatch<
		React.SetStateAction<Record<string, "market" | "corp">>
	>;
	activeFaction: string;
	setActiveFaction: (faction: string) => void;
	usedPermits: number;
	setUsedPermits: (permits: number) => void;
	totalPermits: number;
	setTotalPermits: (permits: number) => void;
	experts: Record<string, number>;
	setExperts: React.Dispatch<React.SetStateAction<Record<string, number>>>;
	liveBaselineData?: any;
	onPullLiveBaseline?: () => void;
	materialPricingRules?: Record<string, MaterialPricingRule>;
	onUpdateMaterialPricingRule?: (
		ticker: string,
		rule: MaterialPricingRule | null,
	) => void;
	activePrices?: Record<string, { market: number; corp: number }>;
}

/**
 * SettingsDialog Component
 *
 * Allows the user to configure global base settings such as the operating mode
 * (manual vs API synced), faction bonuses, HQ permits, expert allocations, and
 * default pricing tiers (market vs corporation) for materials.
 */
export const SettingsDialog: React.FC<SettingsDialogProps> = ({
	open,
	onClose,
	readOnly = false,
	syncMode,
	setSyncMode,
	setDraftBaseData,
	planDefaultPricing,
	setPlanDefaultPricing,
	allUniqueMaterials,
	globalMatPrices,
	setGlobalMatPrices,
	activeFaction,
	setActiveFaction,
	usedPermits,
	setUsedPermits,
	totalPermits,
	setTotalPermits,
	experts,
	setExperts,
	liveBaselineData,
	onPullLiveBaseline,
	materialPricingRules = {},
	onUpdateMaterialPricingRule,
	activePrices = {},
}) => {
	const theme = useTheme();
	const [editingTicker, setEditingTicker] = useState<string | null>(null);
	const editRule: MaterialPricingRule = (editingTicker &&
		materialPricingRules[editingTicker]) || {
		mode: "default",
	};
	const editPrices = editingTicker
		? activePrices[editingTicker] || { market: 0, corp: 0 }
		: { market: 0, corp: 0 };
	const editLegacyTier = editingTicker
		? globalMatPrices[editingTicker] || planDefaultPricing
		: planDefaultPricing;
	const previewEffective = editingTicker
		? resolveEffectivePrice({
				ticker: editingTicker,
				defaultTier: planDefaultPricing,
				marketPrice: editPrices.market,
				corpPrice: editPrices.corp,
				rule: editRule,
				legacyOverrideTier: editLegacyTier,
			})
		: 0;
	const weightSum =
		(Number(editRule.cxPct) || 0) +
		(Number(editRule.corpPct) || 0) +
		(Number(editRule.contractPct) || 0);
	const isWeightValid = Math.abs(weightSum - 100) <= 0.5;
	return (
		<Dialog open={open} onClose={onClose} fullWidth maxWidth="lg">
			<DialogTitle
				sx={{
					py: 1.5,
					px: 2.5,
					borderBottom: "1px solid rgba(123, 104, 238, 0.2)",
					display: "flex",
					alignItems: "center",
					justifyContent: "space-between",
				}}
			>
				<Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
					<SettingsIcon color="primary" fontSize="small" />
					<Typography variant="subtitle1" fontWeight={700}>
						Base Plan Settings
					</Typography>
				</Box>
			</DialogTitle>
			<DialogContent
				sx={{
					pt: "18px !important",
					pb: 2,
					px: 2.5,
					display: "grid",
					gridTemplateColumns: { xs: "1fr", md: "minmax(260px, 0.8fr) 1.6fr" },
					gap: 2,
					alignItems: "stretch",
					overflowY: "auto",
					maxHeight: "calc(88vh - 120px)",
				}}
			>
				{/* ROW 1 LEFT: HQ Faction & Permits */}
				<Card
					sx={{
						p: 1.75,
						display: "flex",
						flexDirection: "column",
						justifyContent: "space-between",
						gap: 1.5,
					}}
				>
					<Box sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}>
						<Typography
							variant="caption"
							color="text.secondary"
							sx={{
								fontWeight: 700,
								textTransform: "uppercase",
								letterSpacing: 0.4,
							}}
						>
							HQ Faction & Permits
						</Typography>
						<FormControl fullWidth size="small" disabled={readOnly}>
							<InputLabel>Faction Bonus</InputLabel>
							<Select
								value={
									FACTIONS.includes(activeFaction)
										? activeFaction
										: "No faction"
								}
								label="Faction Bonus"
								onChange={(e) => setActiveFaction(e.target.value)}
							>
								{FACTIONS.map((f) => (
									<MenuItem key={f} value={f}>
										{f}
									</MenuItem>
								))}
							</Select>
						</FormControl>
					</Box>
					<Box
						sx={{
							display: "flex",
							alignItems: "center",
							justifyContent: "space-between",
							pt: 0.5,
						}}
					>
						<Typography variant="body2" color="text.secondary">
							HQ Permits (Used / Total)
						</Typography>
						<Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
							<TextField
								type="number"
								size="small"
								disabled={readOnly}
								value={usedPermits}
								onChange={(e) =>
									setUsedPermits(Math.max(0, parseInt(e.target.value) || 0))
								}
								slotProps={{
									htmlInput: {
										style: { textAlign: "center", width: 42, padding: "4px" },
									},
								}}
							/>
							<Typography variant="body2" color="text.secondary">
								/
							</Typography>
							<TextField
								type="number"
								size="small"
								disabled={readOnly}
								value={totalPermits}
								onChange={(e) =>
									setTotalPermits(Math.max(1, parseInt(e.target.value) || 1))
								}
								slotProps={{
									htmlInput: {
										style: { textAlign: "center", width: 42, padding: "4px" },
									},
								}}
							/>
						</Box>
					</Box>
				</Card>

				{/* ROW 1 RIGHT: Base Experts (3-column compact grid — only 3 rows tall) */}
				<Card
					sx={{ p: 1.75, display: "flex", flexDirection: "column", gap: 1.25 }}
				>
					<Box
						sx={{
							pb: 0.75,
							borderBottom: "1px solid rgba(123, 104, 238, 0.18)",
							display: "flex",
							justifyContent: "space-between",
							alignItems: "center",
						}}
					>
						<Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
							Base Experts
						</Typography>
						<Typography
							variant="caption"
							color={
								Object.values(experts).reduce((a: any, b: any) => a + b, 0) >= 6
									? "warning.main"
									: "success.main"
							}
							sx={{ fontWeight: 800 }}
						>
							{Object.values(experts).reduce((a: any, b: any) => a + b, 0)} / 6
							Assigned
						</Typography>
					</Box>
					<Box
						sx={{
							display: "grid",
							gridTemplateColumns: {
								xs: "1fr",
								sm: "repeat(2, minmax(0, 1fr))",
								lg: "repeat(3, minmax(0, 1fr))",
							},
							gap: 0.75,
						}}
					>
						{EXPERT_CATEGORIES.map((cat) => {
							const val = experts[cat] || 0;
							return (
								<Box
									key={cat}
									sx={{
										display: "flex",
										alignItems: "center",
										justifyContent: "space-between",
										gap: 0.75,
										px: 1,
										py: 0.5,
										borderRadius: "6px",
										border: "1px solid",
										borderColor:
											val > 0 ? "primary.main" : "rgba(255,255,255,0.06)",
										bgcolor:
											val > 0
												? alpha(theme.palette.primary.main, 0.1)
												: "rgba(11, 11, 30, 0.45)",
									}}
								>
									<Typography
										variant="body2"
										noWrap
										title={cat}
										sx={{
											fontSize: "0.78rem",
											fontWeight: val > 0 ? 700 : 400,
											minWidth: 0,
										}}
									>
										{cat}
									</Typography>
									<Box
										sx={{
											display: "flex",
											alignItems: "center",
											gap: 0.6,
											flexShrink: 0,
										}}
									>
										<Box
											sx={{
												display: "flex",
												alignItems: "center",
												border: "1px solid rgba(123, 104, 238, 0.25)",
												borderRadius: "6px",
												bgcolor: "rgba(11, 11, 30, 0.7)",
											}}
										>
											<IconButton
												size="small"
												onClick={() =>
													setExperts((p: any) => ({
														...p,
														[cat]: Math.max(0, val - 1),
													}))
												}
												sx={{ p: 0.2 }}
											>
												<RemoveIcon sx={{ fontSize: 13 }} />
											</IconButton>
											<Typography
												variant="caption"
												sx={{
													minWidth: 16,
													textAlign: "center",
													fontWeight: 700,
												}}
											>
												{val}
											</Typography>
											<IconButton
												size="small"
												onClick={() => {
													if (
														Object.values(experts).reduce(
															(a: any, b: any) => a + b,
															0,
														) < 6 &&
														val < 5
													)
														setExperts((p: any) => ({
															...p,
															[cat]: val + 1,
														}));
												}}
												sx={{ p: 0.2 }}
											>
												<AddIcon sx={{ fontSize: 13 }} />
											</IconButton>
										</Box>
										<Typography
											variant="caption"
											sx={{
												width: 38,
												textAlign: "right",
												color: val > 0 ? "info.main" : "text.secondary",
												fontWeight: 700,
												fontSize: "0.7rem",
											}}
										>
											+{(EXPERT_BONUS[val] * 100).toFixed(1)}%
										</Typography>
									</Box>
								</Box>
							);
						})}
					</Box>
				</Card>

				{/* ROW 2 FULL WIDTH: Responsive Compact Card Grid (Option A) */}
				<PricingTierCardGrid
					readOnly={readOnly}
					planDefaultPricing={planDefaultPricing}
					setPlanDefaultPricing={setPlanDefaultPricing}
					allUniqueMaterials={allUniqueMaterials}
					globalMatPrices={globalMatPrices}
					setGlobalMatPrices={setGlobalMatPrices}
					materialPricingRules={materialPricingRules}
					onUpdateMaterialPricingRule={onUpdateMaterialPricingRule}
					activePrices={activePrices}
				/>
			</DialogContent>
			<DialogActions
				sx={{
					px: 2.5,
					py: 1.25,
					borderTop: "1px solid rgba(123, 104, 238, 0.2)",
				}}
			>
				<Button
					size="small"
					onClick={onClose}
					variant="contained"
					color="primary"
				>
					Done
				</Button>
			</DialogActions>
		</Dialog>
	);
};

/**
 * Props for the AddRecipeDialog component.
 */
export interface AddRecipeDialogProps {
	open: boolean;
	onClose: () => void;
	selected: string;
	setSelected: (recipeId: string) => void;
	available: any[];
	onAdd: (recipeIdOverride?: string) => void;
}

/**
 * AddRecipeDialog Component
 *
 * Searchable, fast recipe picker for the selected production platform.
 */
export const AddRecipeDialog: React.FC<AddRecipeDialogProps> = ({
	open,
	onClose,
	selected,
	setSelected,
	available,
	onAdd,
}) => {
	const [query, setQuery] = React.useState("");

	React.useEffect(() => {
		if (open) setQuery("");
	}, [open]);

	const filtered = React.useMemo(() => {
		const seenSigs = new Set<string>();
		const deduped: any[] = [];
		for (const r of available) {
			const inSig = Array.isArray(r.inputs)
				? r.inputs
						.map(
							(i: any) => `${String(i.ticker || "").toUpperCase()}:${i.amount}`,
						)
						.sort()
						.join(",")
				: String(r.inStr || "")
						.trim()
						.toUpperCase();
			const outSig = Array.isArray(r.outputs)
				? r.outputs
						.map(
							(o: any) => `${String(o.ticker || "").toUpperCase()}:${o.amount}`,
						)
						.sort()
						.join(",")
				: String(r.outStr || "")
						.trim()
						.toUpperCase();
			const sig = `${String(r.madeIn || "").toUpperCase()}|${inSig}=>${outSig}`;
			if (seenSigs.has(sig)) continue;
			seenSigs.add(sig);
			deduped.push(r);
		}
		const q = query.trim().toLowerCase();
		if (!q) return deduped;
		return deduped.filter(
			(r: any) =>
				String(r.inStr || "")
					.toLowerCase()
					.includes(q) ||
				String(r.outStr || "")
					.toLowerCase()
					.includes(q) ||
				String(r.ticker || "")
					.toLowerCase()
					.includes(q) ||
				String(r.name || "")
					.toLowerCase()
					.includes(q),
		);
	}, [available, query]);

	return (
		<Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
			<DialogTitle
				sx={{
					py: 1.25,
					px: 2,
					borderBottom: "1px solid rgba(123, 104, 238, 0.2)",
				}}
			>
				Add Recipe to Queue ({available.length})
			</DialogTitle>
			<DialogContent sx={{ pt: 1.5, pb: 1 }}>
				<TextField
					fullWidth
					size="small"
					autoFocus
					placeholder="Search by ticker (e.g. BSE, FE, SI, HE3)..."
					value={query}
					onChange={(e) => setQuery(e.target.value)}
					sx={{ mb: 1.5, mt: 0.5 }}
				/>
				{filtered.length === 0 ? (
					<Typography
						variant="body2"
						color="text.secondary"
						sx={{ py: 3, textAlign: "center" }}
					>
						No matching recipes available for this building.
					</Typography>
				) : (
					<Box
						sx={{
							maxHeight: 340,
							overflowY: "auto",
							display: "flex",
							flexDirection: "column",
							gap: 0.75,
						}}
					>
						{filtered.map((r: any) => {
							const isSelected = selected === r.id;
							return (
								<Box
									key={r.id}
									onClick={() => setSelected(r.id)}
									onDoubleClick={() => onAdd(r.id)}
									sx={{
										display: "flex",
										alignItems: "center",
										justifyContent: "space-between",
										px: 1.25,
										py: 0.9,
										borderRadius: "8px",
										cursor: "pointer",
										border: "1px solid",
										borderColor: isSelected
											? "primary.main"
											: "rgba(123, 104, 238, 0.16)",
										bgcolor: isSelected
											? "rgba(123, 104, 238, 0.18)"
											: "rgba(16, 16, 32, 0.45)",
										"&:hover": {
											borderColor: "primary.light",
											bgcolor: "rgba(123, 104, 238, 0.12)",
										},
									}}
								>
									<Box sx={{ minWidth: 0 }}>
										<Typography
											variant="body2"
											sx={{ fontFamily: "monospace", fontWeight: 700 }}
										>
											{r.inStr} ➔ {r.outStr}
										</Typography>
										<Typography variant="caption" color="text.secondary">
											Duration:{" "}
											{formatDuration(r.modifiedDuration || r.duration)}
										</Typography>
									</Box>
									<Button
										size="small"
										variant={isSelected ? "contained" : "outlined"}
										color="primary"
										onClick={(e) => {
											e.stopPropagation();
											onAdd(r.id);
										}}
										sx={{ minWidth: 64, height: 26, fontSize: "0.72rem" }}
									>
										Add
									</Button>
								</Box>
							);
						})}
					</Box>
				)}
			</DialogContent>
			<DialogActions
				sx={{ borderTop: "1px solid rgba(123, 104, 238, 0.2)", p: 1.25 }}
			>
				<Button size="small" onClick={onClose}>
					Close
				</Button>
				<Button
					size="small"
					variant="contained"
					color="primary"
					disabled={!selected}
					onClick={() => onAdd()}
				>
					Add Selected
				</Button>
			</DialogActions>
		</Dialog>
	);
};

import React from "react";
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
}) => {
	const theme = useTheme();
	return (
		<Dialog open={open} onClose={onClose} fullWidth maxWidth="md">
			<DialogTitle
				sx={{
					py: 1.25,
					px: 2,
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
					pt: 2,
					pb: 1.5,
					px: 2,
					display: "grid",
					gridTemplateColumns: { xs: "1fr", md: "1fr 1.05fr" },
					gap: 2,
				}}
			>
				{/* LEFT COLUMN: Operation Mode, Faction/Permits, Pricing */}
				<Box sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}>
					{/* Faction & HQ Permits */}
					<Card
						sx={{ p: 1.5, display: "flex", flexDirection: "column", gap: 1.25 }}
					>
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
						<Box
							sx={{
								display: "flex",
								alignItems: "center",
								justifyContent: "space-between",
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

					{/* Pricing & Material Overrides */}
					<Card
						sx={{ p: 1.5, display: "flex", flexDirection: "column", gap: 1 }}
					>
						<Box
							sx={{
								display: "flex",
								justifyContent: "space-between",
								alignItems: "center",
								gap: 1,
							}}
						>
							<Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
								Default Pricing Tier
							</Typography>
							<ToggleButtonGroup
								size="small"
								value={planDefaultPricing}
								exclusive
								onChange={(_, val) => val && setPlanDefaultPricing(val)}
								sx={{
									height: 28,
									"& .MuiToggleButton-root": {
										px: 1.5,
										fontSize: "0.75rem",
										fontWeight: 700,
									},
								}}
							>
								<ToggleButton value="market">Market</ToggleButton>
								<ToggleButton value="corp">Corp</ToggleButton>
							</ToggleButtonGroup>
						</Box>
						{allUniqueMaterials.length > 0 && (
							<>
								<Divider sx={{ borderColor: "rgba(123, 104, 238, 0.14)" }} />
								<Typography variant="caption" color="text.secondary">
									Material Overrides (Market / Corp)
								</Typography>
								<Box
									sx={{
										maxHeight: 150,
										overflowY: "auto",
										display: "grid",
										gridTemplateColumns:
											"repeat(auto-fill, minmax(115px, 1fr))",
										gap: 0.75,
									}}
								>
									{allUniqueMaterials.map((ticker: string) => (
										<Box
											key={ticker}
											sx={{
												px: 0.9,
												py: 0.45,
												borderRadius: "6px",
												border: "1px solid rgba(123, 104, 238, 0.18)",
												bgcolor: "rgba(11, 11, 30, 0.55)",
												display: "flex",
												justifyContent: "space-between",
												alignItems: "center",
											}}
										>
											<Typography variant="caption" fontWeight={700}>
												{ticker}
											</Typography>
											<ToggleButtonGroup
												size="small"
												value={globalMatPrices[ticker] || planDefaultPricing}
												exclusive
												onChange={(_, val) =>
													val &&
													setGlobalMatPrices((p: any) => ({
														...p,
														[ticker]: val,
													}))
												}
												sx={{
													height: 22,
													"& .MuiToggleButton-root": {
														px: 0.8,
														py: 0,
														fontSize: "0.68rem",
													},
												}}
											>
												<ToggleButton value="market">M</ToggleButton>
												<ToggleButton value="corp">C</ToggleButton>
											</ToggleButtonGroup>
										</Box>
									))}
								</Box>
							</>
						)}
					</Card>
				</Box>

				{/* RIGHT COLUMN: Base Experts */}
				<Card sx={{ p: 1.5, display: "flex", flexDirection: "column", gap: 1 }}>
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
					<Box sx={{ display: "flex", flexDirection: "column", gap: 0.6 }}>
						{EXPERT_CATEGORIES.map((cat) => {
							const val = experts[cat] || 0;
							return (
								<Box
									key={cat}
									sx={{
										display: "flex",
										alignItems: "center",
										justifyContent: "space-between",
										px: 1,
										py: 0.45,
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
										sx={{ fontSize: "0.8rem", fontWeight: val > 0 ? 700 : 400 }}
									>
										{cat}
									</Typography>
									<Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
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
												<RemoveIcon sx={{ fontSize: 14 }} />
											</IconButton>
											<Typography
												variant="caption"
												sx={{
													minWidth: 20,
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
												<AddIcon sx={{ fontSize: 14 }} />
											</IconButton>
										</Box>
										<Typography
											variant="caption"
											sx={{
												width: 44,
												textAlign: "right",
												color: val > 0 ? "info.main" : "text.secondary",
												fontWeight: 700,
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
			</DialogContent>
			<DialogActions
				sx={{
					px: 2,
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

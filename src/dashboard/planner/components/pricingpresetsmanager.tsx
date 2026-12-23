import React, { useMemo, useState } from "react";
import {
	Box,
	Button,
	Card,
	Checkbox,
	Chip,
	Dialog,
	DialogActions,
	DialogContent,
	DialogTitle,
	IconButton,
	InputAdornment,
	Stack,
	Table,
	TableBody,
	TableCell,
	TableContainer,
	TableHead,
	TableRow,
	TextField,
	ToggleButton,
	ToggleButtonGroup,
	Tooltip,
	Typography,
} from "@mui/material";
import {
	Add as AddIcon,
	CloseFullscreen as CloseFullscreenIcon,
	ContentCopy as ContentCopyIcon,
	Delete as DeleteIcon,
	Download as DownloadIcon,
	Edit as EditIcon,
	ExpandLess as ExpandLessIcon,
	ExpandMore as ExpandMoreIcon,
	Link as LinkIcon,
	OpenInFull as OpenInFullIcon,
	Search as SearchIcon,
} from "@mui/icons-material";
import { PricingTierCardGrid } from "../../../components/basemanager/pricingtiercardgrid";
import type { MaterialPricingRule, PricingPreset } from "../types";

export interface PricingLinkTarget {
	id: string;
	label: string;
	sublabel?: string;
}

export interface PricingPresetsManagerProps {
	presets: PricingPreset[];
	activePresetId: string | null;
	onSavePresets: (
		nextPresets: PricingPreset[],
		nextActiveId: string | null,
	) => void;
	canEdit: boolean;
	availableMaterials: string[];
	activePrices: Record<string, { market: number; corp: number }>;
	empires?: PricingLinkTarget[];
	sectors?: PricingLinkTarget[];
	plans?: PricingLinkTarget[];
	selectedEmpireId?: string | null;
	sectorPresetLinks?: Record<string, string>;
	planPresetLinks?: Record<string, string>;
	onToggleEmpirePreset?: (empireId: string, presetId: string | null) => void;
	onToggleSectorPreset?: (sectorId: string, presetId: string | null) => void;
	onTogglePlanPreset?: (planId: string, presetId: string | null) => void;
	collapsed?: boolean;
	onToggleCollapse?: () => void;
	focused?: boolean;
	onToggleFocus?: () => void;
}

function parseJsonOrCsvRules(
	raw: string,
): Record<string, MaterialPricingRule> | string {
	const trimmed = raw.trim();
	if (!trimmed) return {};
	// Try JSON first:
	// - Array: [{ "Ticker": "AL", "Price": 1500, ... }] (PRUNplanner format)
	// - Object: { "AL": 1500 } or { "AL": { mode: "fixed", fixedPrice: 1500 } }
	if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
		try {
			const parsed = JSON.parse(trimmed);
			const out: Record<string, MaterialPricingRule> = {};
			if (Array.isArray(parsed)) {
				for (const item of parsed) {
					if (!item || typeof item !== "object") continue;
					const row = item as Record<string, unknown>;
					const tkr = String(row.Ticker ?? row.ticker ?? "")
						.trim()
						.toUpperCase();
					const price = Number(row.Price ?? row.price);
					if (!tkr || !Number.isFinite(price) || price < 0) continue;
					out[tkr] = { mode: "fixed", fixedPrice: price };
				}
				return out;
			}
			if (!parsed || typeof parsed !== "object") {
				return "JSON must be an object mapping TICKER to a price/rule, or an array of { Ticker, Price } objects.";
			}
			for (const [k, v] of Object.entries(parsed)) {
				const tkr = k.trim().toUpperCase();
				if (!tkr) continue;
				if (typeof v === "number" && Number.isFinite(v) && v >= 0) {
					out[tkr] = { mode: "fixed", fixedPrice: v };
				} else if (v && typeof v === "object") {
					out[tkr] = v as MaterialPricingRule;
				}
			}
			return out;
		} catch {
			return "Invalid JSON syntax.";
		}
	}
	// Fallback: simple CSV (TICKER,PRICE per line)
	const out: Record<string, MaterialPricingRule> = {};
	for (const line of trimmed.split(/\r?\n/)) {
		const parts = line.split(/[,;\t]/).map((s) => s.trim());
		if (parts.length < 2) continue;
		const tkr = parts[0].toUpperCase();
		const price = Number(parts[1]);
		if (tkr === "TICKER" || !tkr || !Number.isFinite(price) || price < 0)
			continue;
		out[tkr] = { mode: "fixed", fixedPrice: price };
	}
	return out;
}

function buildPresetPriceMap(
	preset: PricingPreset,
	activePrices: Record<string, { market: number; corp: number }>,
): Record<string, number> {
	const out: Record<string, number> = {};
	const tier = preset.defaultTier || "market";
	const keys = Object.keys(preset.rules || {}).sort();
	for (const rawKey of keys) {
		const tkr = rawKey.trim().toUpperCase();
		const rule = preset.rules[rawKey];
		if (!rule || rule.mode === "default") continue;
		const base = activePrices[tkr];
		const fallback =
			tier === "corp"
				? base?.corp || base?.market || 0
				: base?.market || base?.corp || 0;
		let price = fallback;
		if (rule.mode === "fixed" && typeof rule.fixedPrice === "number") {
			price = rule.fixedPrice;
		} else if (rule.mode === "weighted" && rule.weights) {
			const cx = (rule.weights.cxPct || 0) / 100;
			const corp = (rule.weights.corpPct || 0) / 100;
			const ctr = (rule.weights.contractPct || 0) / 100;
			price =
				cx * (base?.market || fallback) +
				corp * (base?.corp || fallback) +
				ctr * (rule.contractPrice ?? fallback);
		}
		out[tkr] = Math.round(price * 100) / 100;
	}
	return out;
}

export const PricingPresetsManager: React.FC<PricingPresetsManagerProps> = ({
	presets,
	activePresetId,
	onSavePresets,
	canEdit,
	availableMaterials,
	activePrices,
	empires = [],
	sectors = [],
	plans = [],
	selectedEmpireId = null,
	sectorPresetLinks = {},
	planPresetLinks = {},
	onToggleEmpirePreset,
	onToggleSectorPreset,
	onTogglePlanPreset,
	collapsed = false,
	onToggleCollapse,
	focused = false,
	onToggleFocus,
}) => {
	const [createOpen, setCreateOpen] = useState(false);
	const [newName, setNewName] = useState("");
	const [importText, setImportText] = useState("");
	const [importError, setImportError] = useState<string | null>(null);
	const [presetSearch, setPresetSearch] = useState("");
	const [presetFilter, setPresetFilter] = useState<
		"all" | "active" | "linked" | "unlinked"
	>("all");

	const [editingPresetId, setEditingPresetId] = useState<string | null>(null);
	const [linkingPresetId, setLinkingPresetId] = useState<string | null>(null);
	const [exportPresetId, setExportPresetId] = useState<string | null>(null);
	const [exportFormat, setExportFormat] = useState<
		"json" | "csv" | "prunplanner"
	>("json");
	const [exportCopied, setExportCopied] = useState(false);
	const [linkScope, setLinkScope] = useState<"empires" | "sectors" | "plans">(
		"empires",
	);

	const editingPreset = useMemo(
		() => presets.find((p) => p.id === editingPresetId) || null,
		[presets, editingPresetId],
	);
	const linkingPreset = useMemo(
		() => presets.find((p) => p.id === linkingPresetId) || null,
		[presets, linkingPresetId],
	);
	const exportPreset = useMemo(
		() => presets.find((p) => p.id === exportPresetId) || null,
		[presets, exportPresetId],
	);
	const exportContent = useMemo(() => {
		if (!exportPreset) return "";
		const map = buildPresetPriceMap(exportPreset, activePrices);
		if (exportFormat === "json") {
			return JSON.stringify(map, null, 2);
		}
		if (exportFormat === "prunplanner") {
			const lines = ["Location,Type,CX,Ticker,Price"];
			for (const [tkr, price] of Object.entries(map)) {
				lines.push(`EMPIRE,BOTH,,${tkr},${price}`);
			}
			return lines.join("\n");
		}
		const lines = ["TICKER,PRICE"];
		for (const [tkr, price] of Object.entries(map)) {
			lines.push(`${tkr},${price}`);
		}
		return lines.join("\n");
	}, [exportPreset, exportFormat, activePrices]);

	const handleCreate = () => {
		const name = newName.trim();
		if (!name) {
			setImportError("Please enter a preset name.");
			return;
		}
		const parsed = parseJsonOrCsvRules(importText);
		if (typeof parsed === "string") {
			setImportError(parsed);
			return;
		}
		const id = `preset-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
		const created: PricingPreset = {
			id,
			name,
			defaultTier: "market",
			rules: parsed,
			updatedAt: new Date().toISOString(),
		};
		onSavePresets([...presets, created], activePresetId || id);
		setNewName("");
		setImportText("");
		setImportError(null);
		setCreateOpen(false);
	};

	const handleDuplicate = (preset: PricingPreset) => {
		const id = `preset-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
		const copy: PricingPreset = {
			...preset,
			id,
			name: `${preset.name} (Copy)`,
			rules: { ...preset.rules },
			updatedAt: new Date().toISOString(),
		};
		onSavePresets([...presets, copy], activePresetId);
	};

	const handleDelete = (id: string) => {
		const next = presets.filter((p) => p.id !== id);
		const nextActive = activePresetId === id ? null : activePresetId;
		onSavePresets(next, nextActive);
		if (editingPresetId === id) setEditingPresetId(null);
		if (linkingPresetId === id) setLinkingPresetId(null);
	};

	const updatePreset = (id: string, patch: Partial<PricingPreset>) => {
		const next = presets.map((p) =>
			p.id === id ? { ...p, ...patch, updatedAt: new Date().toISOString() } : p,
		);
		onSavePresets(next, activePresetId);
	};

	const handleUpdateRule = (
		presetId: string,
		ticker: string,
		rule: MaterialPricingRule | null,
	) => {
		const preset = presets.find((p) => p.id === presetId);
		if (!preset) return;
		const nextRules = { ...preset.rules };
		const tkr = ticker.trim().toUpperCase();
		if (!rule || rule.mode === "default") delete nextRules[tkr];
		else nextRules[tkr] = rule;
		updatePreset(presetId, { rules: nextRules });
	};

	const getLinkedBadges = (presetId: string): string[] => {
		const out: string[] = [];
		if (activePresetId === presetId && selectedEmpireId) {
			const emp = empires.find((e) => e.id === selectedEmpireId);
			out.push(`Empire: ${emp?.label || "Current"}`);
		}
		Object.entries(sectorPresetLinks).forEach(([sid, pid]) => {
			if (pid === presetId) {
				const sec = sectors.find((s) => s.id === sid);
				if (sec) out.push(`Sector: ${sec.label}`);
			}
		});
		Object.entries(planPresetLinks).forEach(([plid, pid]) => {
			if (pid === presetId) {
				const pl = plans.find((x) => x.id === plid);
				if (pl) out.push(`Plan: ${pl.label}`);
			}
		});
		return out;
	};

	const editingMaterials = useMemo(() => {
		const set = new Set<string>(availableMaterials);
		if (editingPreset) {
			Object.keys(editingPreset.rules || {}).forEach((t) => set.add(t));
		}
		return Array.from(set).sort();
	}, [availableMaterials, editingPreset]);

	const visiblePresets = useMemo(() => {
		const q = presetSearch.trim().toLowerCase();
		return presets.filter((p) => {
			if (q && !p.name.toLowerCase().includes(q)) return false;
			const isActive = activePresetId === p.id;
			const linkedCount = getLinkedBadges(p.id).length;
			if (presetFilter === "active") return isActive;
			if (presetFilter === "linked") return linkedCount > 0;
			if (presetFilter === "unlinked") return linkedCount === 0;
			return true;
		});
	}, [
		presets,
		presetSearch,
		presetFilter,
		activePresetId,
		sectorPresetLinks,
		planPresetLinks,
		selectedEmpireId,
	]);

	return (
		<Card
			variant="outlined"
			sx={{
				p: collapsed ? 1 : 1.5,
				bgcolor: "rgba(14, 14, 30, 0.72)",
				display: "flex",
				flexDirection: "column",
				gap: collapsed ? 0 : 1.1,
				...(focused
					? { flex: 1, minHeight: 0 }
					: collapsed
						? { flexShrink: 0 }
						: { flex: 1, minHeight: 0 }),
			}}
		>
			<Box
				sx={{
					display: "flex",
					alignItems: "center",
					justifyContent: "space-between",
					flexWrap: "wrap",
					gap: 1,
				}}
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
					<Typography variant="subtitle2" fontWeight={800}>
						Custom Pricing Presets ({presets.length})
					</Typography>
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
					{canEdit && (
						<Button
							size="small"
							variant="contained"
							startIcon={<AddIcon fontSize="small" />}
							onClick={() => {
								setImportError(null);
								setCreateOpen(true);
							}}
							sx={{ textTransform: "none", fontWeight: 700, height: 28 }}
						>
							New Custom Pricing
						</Button>
					)}
				</Stack>
			</Box>

			{!collapsed && (
				<>
					{presets.length > 0 && (
						<Stack
							direction="row"
							spacing={1}
							alignItems="center"
							flexWrap="wrap"
							useFlexGap
						>
							<TextField
								size="small"
								placeholder="Search presets…"
								value={presetSearch}
								onChange={(e) => setPresetSearch(e.target.value)}
								slotProps={{
									input: {
										startAdornment: (
											<InputAdornment position="start">
												<SearchIcon
													sx={{ fontSize: 15, color: "text.secondary" }}
												/>
											</InputAdornment>
										),
									},
								}}
								sx={{ width: { xs: "100%", sm: 190 } }}
							/>
							<Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
								{(
									[
										["all", "All"],
										["active", "Active"],
										["linked", "Linked"],
										["unlinked", "Unlinked"],
									] as const
								).map(([k, lbl]) => (
									<Chip
										key={k}
										size="small"
										clickable
										label={lbl}
										color={presetFilter === k ? "primary" : "default"}
										variant={presetFilter === k ? "filled" : "outlined"}
										onClick={() => setPresetFilter(k)}
										sx={{ height: 22, fontSize: "0.68rem", fontWeight: 700 }}
									/>
								))}
							</Stack>
						</Stack>
					)}

					{presets.length === 0 ? (
						<Typography variant="body2" color="text.secondary" sx={{ py: 1 }}>
							No custom pricing presets yet. Click{" "}
							<strong>New Custom Pricing</strong> to create one from a name and
							optional JSON/CSV.
						</Typography>
					) : (
						<TableContainer sx={{ flex: 1, minHeight: 0, overflowY: "auto" }}>
							<Table size="small" stickyHeader>
								<TableHead>
									<TableRow>
										<TableCell
											sx={{
												fontWeight: 800,
												fontSize: "0.72rem",
												bgcolor: "#0d1020",
											}}
										>
											Preset
										</TableCell>
										<TableCell
											sx={{
												fontWeight: 800,
												fontSize: "0.72rem",
												bgcolor: "#0d1020",
											}}
										>
											Rules
										</TableCell>
										<TableCell
											sx={{
												fontWeight: 800,
												fontSize: "0.72rem",
												bgcolor: "#0d1020",
											}}
										>
											Linked To
										</TableCell>
										<TableCell
											align="right"
											sx={{
												fontWeight: 800,
												fontSize: "0.72rem",
												bgcolor: "#0d1020",
											}}
										>
											Actions
										</TableCell>
									</TableRow>
								</TableHead>
								<TableBody>
									{visiblePresets.map((p) => {
										const linked = getLinkedBadges(p.id);
										const ruleCount = Object.keys(p.rules || {}).length;
										return (
											<TableRow key={p.id} hover>
												<TableCell sx={{ fontWeight: 700 }}>{p.name}</TableCell>
												<TableCell>
													<Chip
														size="small"
														label={`${ruleCount} override${ruleCount === 1 ? "" : "s"}`}
														variant="outlined"
														sx={{ height: 20, fontSize: "0.68rem" }}
													/>
												</TableCell>
												<TableCell>
													{linked.length === 0 ? (
														<Typography variant="caption" color="text.disabled">
															Not linked
														</Typography>
													) : (
														<Stack
															direction="row"
															spacing={0.5}
															flexWrap="wrap"
															useFlexGap
														>
															{linked.map((lbl) => (
																<Chip
																	key={lbl}
																	size="small"
																	label={lbl}
																	sx={{
																		height: 20,
																		fontSize: "0.66rem",
																		fontWeight: 700,
																		bgcolor: "rgba(139,124,246,0.18)",
																		color: "#c4b5fd",
																	}}
																/>
															))}
														</Stack>
													)}
												</TableCell>
												<TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
													<Tooltip title="Assign to Empires / Sectors / Plans">
														<IconButton
															size="small"
															onClick={() => setLinkingPresetId(p.id)}
														>
															<LinkIcon fontSize="small" />
														</IconButton>
													</Tooltip>
													<Tooltip title="Export JSON / CSV">
														<IconButton
															size="small"
															onClick={() => {
																setExportPresetId(p.id);
																setExportCopied(false);
															}}
														>
															<DownloadIcon fontSize="small" />
														</IconButton>
													</Tooltip>
													<Tooltip title="Edit Material Rules">
														<IconButton
															size="small"
															onClick={() => setEditingPresetId(p.id)}
														>
															<EditIcon fontSize="small" />
														</IconButton>
													</Tooltip>
													{canEdit && (
														<>
															<Tooltip title="Duplicate">
																<IconButton
																	size="small"
																	onClick={() => handleDuplicate(p)}
																>
																	<ContentCopyIcon fontSize="small" />
																</IconButton>
															</Tooltip>
															<Tooltip title="Delete">
																<IconButton
																	size="small"
																	color="error"
																	onClick={() => handleDelete(p.id)}
																>
																	<DeleteIcon fontSize="small" />
																</IconButton>
															</Tooltip>
														</>
													)}
												</TableCell>
											</TableRow>
										);
									})}
								</TableBody>
							</Table>
						</TableContainer>
					)}
				</>
			)}

			{/* Create Preset Modal (Name + optional JSON / CSV) */}
			<Dialog
				open={createOpen}
				onClose={() => setCreateOpen(false)}
				maxWidth="sm"
				fullWidth
				PaperProps={{
					sx: {
						bgcolor: "#0d1020",
						backgroundImage: "none",
						border: "1px solid rgba(139,124,246,0.38)",
					},
				}}
			>
				<DialogTitle sx={{ fontWeight: 800, pb: 1 }}>
					New Custom Pricing Preset
				</DialogTitle>
				<DialogContent
					dividers
					sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}
				>
					<TextField
						size="small"
						fullWidth
						label="Preset Name"
						placeholder="e.g. Fuel Mania Contracts"
						value={newName}
						onChange={(e) => {
							setNewName(e.target.value);
							setImportError(null);
						}}
					/>
					<TextField
						size="small"
						fullWidth
						multiline
						minRows={5}
						label="Optional JSON or CSV (TICKER,PRICE)"
						placeholder={'{"AL": 1500, "CAF": 950}\n— or —\nAL,1500\nCAF,950'}
						value={importText}
						onChange={(e) => {
							setImportText(e.target.value);
							setImportError(null);
						}}
						slotProps={{
							htmlInput: {
								style: { fontFamily: "Consolas, monospace", fontSize: 12 },
							},
						}}
					/>
					{importError && (
						<Typography variant="caption" color="error.main">
							{importError}
						</Typography>
					)}
				</DialogContent>
				<DialogActions>
					<Button size="small" onClick={() => setCreateOpen(false)}>
						Cancel
					</Button>
					<Button size="small" variant="contained" onClick={handleCreate}>
						Create Preset
					</Button>
				</DialogActions>
			</Dialog>

			{/* Assign / Link Modal */}
			<Dialog
				open={Boolean(linkingPreset)}
				onClose={() => setLinkingPresetId(null)}
				maxWidth="sm"
				fullWidth
				PaperProps={{
					sx: {
						bgcolor: "#0d1020",
						backgroundImage: "none",
						border: "1px solid rgba(139,124,246,0.38)",
					},
				}}
			>
				<DialogTitle
					sx={{
						fontWeight: 800,
						pb: 1,
						display: "flex",
						alignItems: "center",
						justifyContent: "space-between",
						gap: 1,
					}}
				>
					<span>Assign — {linkingPreset?.name}</span>
					<ToggleButtonGroup
						size="small"
						exclusive
						value={linkScope}
						onChange={(_, v) => v && setLinkScope(v)}
						sx={{
							height: 26,
							"& .MuiToggleButton-root": {
								px: 1.1,
								fontSize: "0.7rem",
								fontWeight: 700,
								textTransform: "none",
							},
						}}
					>
						<ToggleButton value="empires">Empires</ToggleButton>
						<ToggleButton value="sectors">Sectors</ToggleButton>
						<ToggleButton value="plans">Plans</ToggleButton>
					</ToggleButtonGroup>
				</DialogTitle>
				<DialogContent dividers sx={{ maxHeight: 360, overflowY: "auto" }}>
					{linkingPreset &&
						(() => {
							const rows =
								linkScope === "empires"
									? empires
									: linkScope === "sectors"
										? sectors
										: plans;
							if (rows.length === 0) {
								return (
									<Typography variant="body2" color="text.secondary">
										No {linkScope} available.
									</Typography>
								);
							}
							return (
								<Stack spacing={0.5}>
									{rows.map((r) => {
										const checked =
											linkScope === "empires"
												? r.id === selectedEmpireId &&
													activePresetId === linkingPreset.id
												: linkScope === "sectors"
													? sectorPresetLinks[r.id] === linkingPreset.id
													: planPresetLinks[r.id] === linkingPreset.id;
										const disabled =
											!canEdit ||
											(linkScope === "empires" && r.id !== selectedEmpireId);
										return (
											<Box
												key={r.id}
												onClick={() => {
													if (disabled) return;
													const next = checked ? null : linkingPreset.id;
													if (linkScope === "empires")
														onToggleEmpirePreset?.(r.id, next);
													else if (linkScope === "sectors")
														onToggleSectorPreset?.(r.id, next);
													else onTogglePlanPreset?.(r.id, next);
												}}
												sx={{
													display: "flex",
													alignItems: "center",
													justifyContent: "space-between",
													px: 1,
													py: 0.4,
													borderRadius: 1,
													border: "1px solid rgba(255,255,255,0.08)",
													cursor: disabled ? "default" : "pointer",
													opacity: disabled ? 0.55 : 1,
													"&:hover": disabled
														? undefined
														: { bgcolor: "rgba(139,124,246,0.1)" },
												}}
											>
												<Box>
													<Typography variant="body2" fontWeight={700}>
														{r.label}
													</Typography>
													{r.sublabel && (
														<Typography
															variant="caption"
															color="text.secondary"
														>
															{r.sublabel}
														</Typography>
													)}
												</Box>
												<Checkbox
													size="small"
													checked={checked}
													disabled={disabled}
												/>
											</Box>
										);
									})}
								</Stack>
							);
						})()}
				</DialogContent>
				<DialogActions>
					<Button size="small" onClick={() => setLinkingPresetId(null)}>
						Done
					</Button>
				</DialogActions>
			</Dialog>

			{/* Edit Preset Material Rules Overlay */}
			<Dialog
				open={Boolean(editingPreset)}
				onClose={() => setEditingPresetId(null)}
				maxWidth="lg"
				fullWidth
				PaperProps={{
					sx: {
						bgcolor: "#0d1020",
						backgroundImage: "none",
						border: "1px solid rgba(139,124,246,0.38)",
						maxHeight: "90vh",
					},
				}}
			>
				{editingPreset && (
					<>
						<DialogTitle
							sx={{
								display: "flex",
								alignItems: "center",
								justifyContent: "space-between",
								gap: 1,
								pb: 1,
							}}
						>
							<TextField
								size="small"
								label="Preset Name"
								disabled={!canEdit}
								value={editingPreset.name}
								onChange={(e) =>
									updatePreset(editingPreset.id, { name: e.target.value })
								}
								sx={{ width: 260 }}
							/>
							<Button
								size="small"
								variant="contained"
								onClick={() => setEditingPresetId(null)}
							>
								Done
							</Button>
						</DialogTitle>
						<DialogContent dividers sx={{ overflowY: "auto" }}>
							<PricingTierCardGrid
								readOnly={!canEdit}
								planDefaultPricing={editingPreset.defaultTier}
								setPlanDefaultPricing={(tier) =>
									updatePreset(editingPreset.id, { defaultTier: tier })
								}
								allUniqueMaterials={editingMaterials}
								globalMatPrices={{}}
								setGlobalMatPrices={() => {}}
								materialPricingRules={editingPreset.rules || {}}
								onUpdateMaterialPricingRule={
									canEdit
										? (tkr, rule) =>
												handleUpdateRule(editingPreset.id, tkr, rule)
										: undefined
								}
								activePrices={activePrices}
							/>
						</DialogContent>
					</>
				)}
			</Dialog>

			{/* Export Preset Modal (JSON / CSV, PRUNplanner-compatible flat price map) */}
			<Dialog
				open={Boolean(exportPreset)}
				onClose={() => setExportPresetId(null)}
				maxWidth="sm"
				fullWidth
				PaperProps={{
					sx: {
						bgcolor: "#0d1020",
						backgroundImage: "none",
						border: "1px solid rgba(139,124,246,0.38)",
					},
				}}
			>
				{exportPreset && (
					<>
						<DialogTitle
							sx={{
								display: "flex",
								alignItems: "center",
								justifyContent: "space-between",
								gap: 1,
								pb: 1,
							}}
						>
							<Typography variant="subtitle1" fontWeight={800}>
								Export Preset: {exportPreset.name}
							</Typography>
							<ToggleButtonGroup
								size="small"
								exclusive
								value={exportFormat}
								onChange={(_, v) => {
									if (v) {
										setExportFormat(v);
										setExportCopied(false);
									}
								}}
							>
								<ToggleButton value="json">JSON</ToggleButton>
								<ToggleButton value="csv">CSV</ToggleButton>
								<ToggleButton value="prunplanner">PRUNplanner CSV</ToggleButton>
							</ToggleButtonGroup>
						</DialogTitle>
						<DialogContent dividers>
							<Stack spacing={1}>
								<Typography variant="caption" color="text.secondary">
									{exportFormat === "json"
										? 'Flat {"TICKER": price} mapping.'
										: exportFormat === "prunplanner"
											? "PRUNplanner CSV format: Location,Type,CX,Ticker,Price"
											: "CSV format: TICKER,PRICE per line."}
								</Typography>
								<TextField
									multiline
									minRows={8}
									maxRows={16}
									fullWidth
									value={exportContent}
									slotProps={{
										htmlInput: {
											readOnly: true,
											style: { fontFamily: "monospace", fontSize: "0.78rem" },
										},
									}}
								/>
							</Stack>
						</DialogContent>
						<DialogActions sx={{ px: 2, py: 1 }}>
							<Button size="small" onClick={() => setExportPresetId(null)}>
								Close
							</Button>
							<Button
								size="small"
								variant="outlined"
								startIcon={<ContentCopyIcon fontSize="small" />}
								onClick={() => {
									navigator.clipboard.writeText(exportContent);
									setExportCopied(true);
								}}
							>
								{exportCopied ? "Copied!" : "Copy"}
							</Button>
							<Button
								size="small"
								variant="contained"
								startIcon={<DownloadIcon fontSize="small" />}
								onClick={() => {
									const ext = exportFormat === "json" ? "json" : "csv";
									const suffix =
										exportFormat === "prunplanner" ? "-prunplanner" : "";
									const blob = new Blob([exportContent], {
										type:
											exportFormat === "json"
												? "application/json"
												: "text/csv;charset=utf-8",
									});
									const url = URL.createObjectURL(blob);
									const a = document.createElement("a");
									const safeName =
										exportPreset.name
											.toLowerCase()
											.replace(/[^a-z0-9]+/g, "-")
											.replace(/^-|-$/g, "") || "preset";
									a.href = url;
									a.download = `${safeName}${suffix}.${ext}`;
									a.click();
									URL.revokeObjectURL(url);
								}}
							>
								Download .{exportFormat === "json" ? "JSON" : "CSV"}
							</Button>
						</DialogActions>
					</>
				)}
			</Dialog>
		</Card>
	);
};

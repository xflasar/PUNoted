import React, { useEffect, useMemo, useState } from "react";
import {
	Alert,
	Box,
	Button,
	Checkbox,
	Chip,
	CircularProgress,
	Dialog,
	DialogActions,
	DialogContent,
	DialogTitle,
	Divider,
	FormControl,
	FormControlLabel,
	InputLabel,
	MenuItem,
	Radio,
	RadioGroup,
	Select,
	Stack,
	Tab,
	Tabs,
	TextField,
	Typography,
} from "@mui/material";
import {
	CloudDownload as CloudDownloadIcon,
	CloudUpload as CloudUploadIcon,
	ContentCopy as ContentCopyIcon,
	Download as DownloadIcon,
	Key as KeyIcon,
	SwapHoriz as SwapHorizIcon,
	UploadFile as UploadFileIcon,
} from "@mui/icons-material";
import type {
	BasePlanRecord,
	EmpireRecord,
	PlannerHQ,
	PlannerPlanet,
} from "../types";
import { buildPlanetExtractionRecipes, normalizeCxCode } from "../planetutils";
import {
	fromPrunplannerPlan,
	parsePrunplannerJson,
	serializePrunplannerJson,
	toPrunplannerPlan,
	type ConverterRecipe,
	type PrunplannerPlanDetail,
} from "../prunplannerConverter";
import {
	exportPlanToPrunplanner,
	fetchPrunplannerKeyStatus,
	fetchPrunplannerPlans,
	savePrunplannerApiKey,
} from "../prunplannerApi";

export interface ImportExportDialogProps {
	open: boolean;
	onClose: () => void;
	empires: EmpireRecord[];
	selectedEmpireId: string;
	myPlans: BasePlanRecord[];
	activePlan?: BasePlanRecord | null;
	planetById: Map<string, PlannerPlanet>;
	staticData: { materials?: any[] } | null;
	hq?: PlannerHQ | null;
	onCreateEmpire: (payload: {
		name: string;
		primary_station: string;
		cx_settings: "market" | "corp";
	}) => Promise<EmpireRecord>;
	onCreatePlan: (payload: {
		empire_id: string;
		name: string;
		planet_id: string;
		planet_natural_id?: string | null;
		planet_name?: string | null;
		plan_data: any;
	}) => Promise<BasePlanRecord>;
	onCompleteRefresh: (importedEmpireId?: string) => Promise<void> | void;
}

interface ImportReportEntry {
	planName: string;
	planetNaturalId: string;
	warnings: string[];
	skippedRecipes: string[];
	error?: string;
}

function buildAvailableRecipesForPlanet(
	staticData: { materials?: any[] } | null,
	planetMeta?: PlannerPlanet,
): ConverterRecipe[] {
	const recipes: ConverterRecipe[] = [];
	if (staticData?.materials?.length) {
		for (const m of staticData.materials) {
			for (let idx = 0; idx < (m.inputRecipes || []).length; idx++) {
				const r = m.inputRecipes[idx];
				const madeInUpper = String(r.madeIn || "")
					.trim()
					.toUpperCase();
				if (
					planetMeta?.resources?.length &&
					(madeInUpper === "COL" ||
						madeInUpper === "EXT" ||
						madeInUpper === "RIG")
				) {
					continue;
				}
				const outputs =
					r.outputs?.length > 0 ? r.outputs : [{ ticker: m.ticker, amount: 1 }];
				recipes.push({
					id: r.processid || r.id || `${m.ticker}-${madeInUpper}-${idx}`,
					madeIn: r.madeIn,
					inputs: r.inputs || [],
					outputs,
					ticker: m.ticker,
				});
			}
		}
	}
	if (planetMeta?.resources?.length) {
		recipes.unshift(...buildPlanetExtractionRecipes(planetMeta.resources));
	}
	return recipes;
}

export const ImportExportDialog: React.FC<ImportExportDialogProps> = ({
	open,
	onClose,
	empires,
	selectedEmpireId,
	myPlans,
	activePlan = null,
	planetById,
	staticData,
	hq = null,
	onCreateEmpire,
	onCreatePlan,
	onCompleteRefresh,
}) => {
	const [tab, setTab] = useState<"api" | "json">("api");
	const [keyInput, setKeyInput] = useState("");
	const [hasSavedKey, setHasSavedKey] = useState(false);
	const [keyPreview, setKeyPreview] = useState<string | null>(null);
	const [savingKey, setSavingKey] = useState(false);
	const [exportEmpireName, setExportEmpireName] = useState("");

	const [loadingPlans, setLoadingPlans] = useState(false);
	const [remotePlans, setRemotePlans] = useState<PrunplannerPlanDetail[]>([]);
	const [selectedUuids, setSelectedUuids] = useState<Set<string>>(new Set());
	const [empireMode, setEmpireMode] = useState<"auto" | "target">("target");
	const [useHqDefaults, setUseHqDefaults] = useState(true);
	const [targetEmpireId, setTargetEmpireId] = useState<string>(
		selectedEmpireId || empires[0]?.id || "",
	);

	const [exportPlanId, setExportPlanId] = useState<string>(
		activePlan?.id || myPlans[0]?.id || "",
	);
	const [jsonInput, setJsonInput] = useState("");
	const [busy, setBusy] = useState(false);
	const [errorMsg, setErrorMsg] = useState<string | null>(null);
	const [successMsg, setSuccessMsg] = useState<string | null>(null);
	const [report, setReport] = useState<ImportReportEntry[]>([]);
	const [copiedJson, setCopiedJson] = useState(false);

	useEffect(() => {
		if (!open) return;
		setErrorMsg(null);
		setSuccessMsg(null);
		if (selectedEmpireId) setTargetEmpireId(selectedEmpireId);
		else if (empires[0]?.id) setTargetEmpireId(empires[0].id);
		if (activePlan?.id) setExportPlanId(activePlan.id);
		else if (myPlans[0]?.id) setExportPlanId(myPlans[0].id);

		fetchPrunplannerKeyStatus()
			.then((res) => {
				setHasSavedKey(res.hasKey);
				setKeyPreview(res.keyPreview);
			})
			.catch(() => {});
	}, [open, selectedEmpireId, activePlan?.id, empires, myPlans]);

	const selectedExportPlan = useMemo(
		() => activePlan || myPlans.find((p) => p.id === exportPlanId) || null,
		[activePlan, myPlans, exportPlanId],
	);

	const exportedResult = useMemo(() => {
		if (!selectedExportPlan) return null;
		const pMeta =
			planetById.get(selectedExportPlan.planet_id) ||
			(selectedExportPlan.planet_natural_id
				? planetById.get(selectedExportPlan.planet_natural_id)
				: undefined);
		const recipes = buildAvailableRecipesForPlanet(staticData, pMeta);
		return toPrunplannerPlan(selectedExportPlan, recipes);
	}, [selectedExportPlan, planetById, staticData]);

	const handleSaveKey = async () => {
		setSavingKey(true);
		setErrorMsg(null);
		setSuccessMsg(null);
		try {
			await savePrunplannerApiKey(keyInput);
			const st = await fetchPrunplannerKeyStatus();
			setHasSavedKey(st.hasKey);
			setKeyPreview(st.keyPreview);
			setKeyInput("");
			setSuccessMsg(
				st.hasKey
					? "PRUNplanner API key saved to your account."
					: "PRUNplanner API key cleared.",
			);
		} catch (err: any) {
			setErrorMsg(err?.message || "Failed to save PRUNplanner API key");
		} finally {
			setSavingKey(false);
		}
	};

	const handleFetchRemotePlans = async () => {
		setLoadingPlans(true);
		setErrorMsg(null);
		setSuccessMsg(null);
		setReport([]);
		try {
			const plans = await fetchPrunplannerPlans(keyInput.trim() || undefined);
			setRemotePlans(plans);
			setSelectedUuids(new Set(plans.map((p, idx) => p.uuid || String(idx))));
			if (plans.length === 0) {
				setSuccessMsg(
					"Connected cleanly, but no plans were found on PRUNplanner.",
				);
			}
		} catch (err: any) {
			setErrorMsg(err?.message || "Failed to fetch PRUNplanner plans");
		} finally {
			setLoadingPlans(false);
		}
	};

	const importParsedPlans = async (
		plansToImport: Partial<PrunplannerPlanDetail>[],
	) => {
		if (plansToImport.length === 0) return;
		setBusy(true);
		setErrorMsg(null);
		setSuccessMsg(null);
		const nextReport: ImportReportEntry[] = [];
		const empireByName = new Map<string, EmpireRecord>(
			empires.map((e) => [e.name.trim().toLowerCase(), e]),
		);

		let fallbackEmpireId = targetEmpireId || empires[0]?.id;
		let importedCount = 0;
		let lastImportedEmpireId: string | undefined;

		try {
			for (const prunPlan of plansToImport) {
				const natId = String(prunPlan.planet_natural_id || "").trim();
				const pMeta = planetById.get(natId);
				const recipes = buildAvailableRecipesForPlanet(staticData, pMeta);
				const hqDefaults =
					useHqDefaults && hq
						? {
								faction: hq.faction || "No faction",
								usedPermits: hq.used_permits ?? undefined,
								totalPermits: hq.total_permits ?? undefined,
							}
						: undefined;
				const conv = fromPrunplannerPlan(
					prunPlan,
					recipes,
					undefined,
					hqDefaults,
				);

				let destEmpireId = fallbackEmpireId;
				if (empireMode === "auto" && conv.sourceEmpires.length > 0) {
					const empName = String(
						conv.sourceEmpires[0].empire_name || "",
					).trim();
					if (empName) {
						const existing = empireByName.get(empName.toLowerCase());
						if (existing) {
							destEmpireId = existing.id;
						} else {
							try {
								const createdEmp = await onCreateEmpire({
									name: empName,
									primary_station: "IC1",
									cx_settings: "market",
								});
								empireByName.set(empName.toLowerCase(), createdEmp);
								destEmpireId = createdEmp.id;
								if (!fallbackEmpireId) fallbackEmpireId = createdEmp.id;
							} catch (e: any) {
								conv.warnings.push(
									`Could not auto-create empire '${empName}': ${e?.message || "error"}; using fallback empire.`,
								);
							}
						}
					}
				} else if (!destEmpireId) {
					const createdEmp = await onCreateEmpire({
						name: "Imported Empire",
						primary_station: normalizeCxCode("IC1"),
						cx_settings: "market",
					});
					destEmpireId = createdEmp.id;
					fallbackEmpireId = createdEmp.id;
				}

				if (!destEmpireId) {
					nextReport.push({
						planName: conv.name,
						planetNaturalId: natId || "?",
						warnings: conv.warnings,
						skippedRecipes: conv.skippedRecipes,
						error: "No target empire available.",
					});
					continue;
				}

				try {
					await onCreatePlan({
						empire_id: destEmpireId,
						name: conv.name,
						planet_id: pMeta?.planetid || natId,
						planet_natural_id: pMeta?.naturalid || natId,
						planet_name: pMeta?.name || natId,
						plan_data: conv.planData,
					});
					importedCount += 1;
					lastImportedEmpireId = destEmpireId;
					nextReport.push({
						planName: conv.name,
						planetNaturalId: natId || "?",
						warnings: conv.warnings,
						skippedRecipes: conv.skippedRecipes,
					});
				} catch (err: any) {
					nextReport.push({
						planName: conv.name,
						planetNaturalId: natId || "?",
						warnings: conv.warnings,
						skippedRecipes: conv.skippedRecipes,
						error: err?.message || "Failed to save imported plan.",
					});
				}
			}

			setReport(nextReport);
			if (importedCount > 0) {
				await onCompleteRefresh(lastImportedEmpireId);
				setSuccessMsg(
					`Imported ${importedCount} of ${plansToImport.length} plan(s) into PUNoted.`,
				);
			}
		} finally {
			setBusy(false);
		}
	};

	const handleImportSelectedApi = async () => {
		const chosen = remotePlans.filter((p, idx) =>
			selectedUuids.has(p.uuid || String(idx)),
		);
		await importParsedPlans(chosen);
	};

	const handleImportJson = async () => {
		setErrorMsg(null);
		const parsed = parsePrunplannerJson(jsonInput);
		if (parsed.error) {
			setErrorMsg(parsed.error);
			return;
		}
		await importParsedPlans(parsed.plans);
	};

	const handleExportToApi = async () => {
		if (!exportedResult) return;
		setBusy(true);
		setErrorMsg(null);
		setSuccessMsg(null);
		try {
			const created = await exportPlanToPrunplanner(
				exportedResult.payload,
				keyInput.trim() || undefined,
			);
			setSuccessMsg(
				`Exported '${created.plan_name}' to PRUNplanner (UUID: ${created.uuid || "created"}). Note: it is not linked to an Empire yet — open Planning → Management in PRUNplanner to assign it to an Empire.`,
			);
		} catch (err: any) {
			setErrorMsg(err?.message || "Failed to export plan to PRUNplanner");
		} finally {
			setBusy(false);
		}
	};

	const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
		const file = e.target.files?.[0];
		if (!file) return;
		const text = await file.text();
		setJsonInput(text);
	};

	const handleDownloadJson = () => {
		if (!exportedResult) return;
		const payload = exportEmpireName.trim()
			? ({
					...exportedResult.payload,
					empire_name: exportEmpireName.trim(),
				} as any)
			: exportedResult.payload;
		const json = serializePrunplannerJson(payload);
		const blob = new Blob([json], { type: "application/json" });
		const url = URL.createObjectURL(blob);
		const a = document.createElement("a");
		a.href = url;
		a.download = `${exportedResult.payload.planet_natural_id || "plan"}-${exportedResult.payload.plan_name.replace(/[^a-z0-9_-]/gi, "_")}.prunplanner.json`;
		a.click();
		URL.revokeObjectURL(url);
	};

	return (
		<Dialog open={open} onClose={onClose} fullWidth maxWidth="md">
			<DialogTitle
				sx={{ display: "flex", alignItems: "center", gap: 1, pb: 1 }}
			>
				<SwapHorizIcon color="primary" />
				<Typography variant="h6" fontWeight={700}>
					Import / Export (PRUNplanner & JSON)
				</Typography>
			</DialogTitle>
			<DialogContent
				dividers
				sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}
			>
				<Tabs
					value={tab}
					onChange={(_, v) => setTab(v)}
					sx={{ borderBottom: 1, borderColor: "divider" }}
				>
					<Tab value="api" label="PRUNplanner API Sync" />
					<Tab value="json" label="JSON Import / Export" />
				</Tabs>

				{errorMsg && <Alert severity="error">{errorMsg}</Alert>}
				{successMsg && <Alert severity="success">{successMsg}</Alert>}

				{tab === "api" && (
					<Stack spacing={1.5}>
						{/* API Key Bar (stored securely in backend DB, like FIO API) */}
						<Box
							sx={{
								p: 1.25,
								borderRadius: 1.5,
								border: "1px solid rgba(123, 104, 238, 0.25)",
								bgcolor: "rgba(18, 18, 38, 0.55)",
							}}
						>
							<Box
								sx={{
									display: "flex",
									alignItems: "center",
									justifyContent: "space-between",
									mb: 1,
									flexWrap: "wrap",
									gap: 0.5,
								}}
							>
								<Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
									<KeyIcon fontSize="small" color="primary" />
									<Typography variant="subtitle2" fontWeight={700}>
										PRUNplanner API Key
									</Typography>
									<Chip
										size="small"
										color={hasSavedKey ? "success" : "default"}
										variant="outlined"
										label={
											hasSavedKey
												? `Saved (${keyPreview || "DB"})`
												: "Not saved"
										}
									/>
								</Box>
								<Typography variant="caption" color="text.secondary">
									Uses <code>Authorization: Api-Key</code> · Write export
									requires <code>read_write</code> scope
								</Typography>
							</Box>
							<Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
								<TextField
									size="small"
									type="password"
									fullWidth
									sx={{ flex: 1, minWidth: 220 }}
									placeholder={
										hasSavedKey
											? "Leave blank to use saved key, or paste a new key..."
											: "Paste PRUNplanner API Key..."
									}
									value={keyInput}
									onChange={(e) => setKeyInput(e.target.value)}
								/>
								<Button
									variant="outlined"
									size="small"
									disabled={savingKey}
									onClick={handleSaveKey}
								>
									{savingKey ? "Saving..." : "Save Key to Account"}
								</Button>
								<Button
									variant="contained"
									size="small"
									startIcon={
										loadingPlans ? (
											<CircularProgress size={14} />
										) : (
											<CloudDownloadIcon />
										)
									}
									disabled={loadingPlans || (!hasSavedKey && !keyInput.trim())}
									onClick={handleFetchRemotePlans}
								>
									Load PRUNplanner Plans
								</Button>
							</Box>
						</Box>

						{/* Import Selection */}
						{remotePlans.length > 0 && (
							<Box
								sx={{
									p: 1.25,
									borderRadius: 1.5,
									border: "1px solid rgba(255,255,255,0.1)",
									bgcolor: "rgba(12, 12, 28, 0.45)",
								}}
							>
								<Box
									sx={{
										display: "flex",
										justifyContent: "space-between",
										alignItems: "center",
										flexWrap: "wrap",
										gap: 1,
										mb: 1,
									}}
								>
									<Typography variant="subtitle2" fontWeight={700}>
										Select Plans to Import ({selectedUuids.size} /{" "}
										{remotePlans.length})
									</Typography>
									<Box sx={{ display: "flex", gap: 1 }}>
										<Button
											size="small"
											onClick={() =>
												setSelectedUuids(
													new Set(
														remotePlans.map((p, idx) => p.uuid || String(idx)),
													),
												)
											}
										>
											Select All
										</Button>
										<Button
											size="small"
											onClick={() => setSelectedUuids(new Set())}
										>
											Clear
										</Button>
									</Box>
								</Box>

								<Box
									sx={{
										display: "flex",
										alignItems: "center",
										flexWrap: "wrap",
										gap: 2,
										mb: 1,
									}}
								>
									<RadioGroup
										row
										value={empireMode}
										onChange={(e) =>
											setEmpireMode(e.target.value as "auto" | "target")
										}
									>
										<FormControlLabel
											value="auto"
											control={<Radio size="small" />}
											label={
												<Typography variant="caption">
													Auto-group by PRUNplanner Empire
												</Typography>
											}
										/>
										<FormControlLabel
											value="target"
											control={<Radio size="small" />}
											label={
												<Typography variant="caption">
													Import into selected Empire
												</Typography>
											}
										/>
									</RadioGroup>
									{empires.length > 0 && (
										<FormControl size="small" sx={{ minWidth: 180 }}>
											<InputLabel>
												{empireMode === "auto"
													? "Fallback Empire"
													: "Target Empire"}
											</InputLabel>
											<Select
												value={targetEmpireId}
												label={
													empireMode === "auto"
														? "Fallback Empire"
														: "Target Empire"
												}
												onChange={(e) =>
													setTargetEmpireId(String(e.target.value))
												}
											>
												{empires.map((emp) => (
													<MenuItem key={emp.id} value={emp.id}>
														{emp.name}
													</MenuItem>
												))}
											</Select>
										</FormControl>
									)}
									<FormControlLabel
										control={
											<Checkbox
												size="small"
												checked={useHqDefaults}
												onChange={(e) => setUseHqDefaults(e.target.checked)}
											/>
										}
										label={
											<Typography variant="caption">
												Use HQ Faction & Permits
												{hq?.faction
													? ` (${hq.faction}, ${hq.used_permits ?? 1}/${hq.total_permits ?? 1})`
													: ""}
											</Typography>
										}
									/>
								</Box>

								<Box
									sx={{
										maxHeight: 220,
										overflowY: "auto",
										display: "flex",
										flexDirection: "column",
										gap: 0.5,
									}}
								>
									{remotePlans.map((rp, idx) => {
										const key = rp.uuid || String(idx);
										const checked = selectedUuids.has(key);
										const empNames = (rp.empires || [])
											.map((e) => e.empire_name)
											.filter(Boolean)
											.join(", ");
										return (
											<Box
												key={key}
												onClick={() => {
													const next = new Set(selectedUuids);
													if (checked) next.delete(key);
													else next.add(key);
													setSelectedUuids(next);
												}}
												sx={{
													display: "flex",
													alignItems: "center",
													justifyContent: "space-between",
													px: 1,
													py: 0.4,
													borderRadius: 1,
													cursor: "pointer",
													border: "1px solid",
													borderColor: checked
														? "primary.main"
														: "rgba(255,255,255,0.08)",
													bgcolor: checked
														? "rgba(123, 104, 238, 0.1)"
														: "transparent",
												}}
											>
												<Box
													sx={{
														display: "flex",
														alignItems: "center",
														gap: 0.75,
														minWidth: 0,
													}}
												>
													<Checkbox
														size="small"
														checked={checked}
														sx={{ p: 0.25 }}
													/>
													<Typography variant="body2" fontWeight={700} noWrap>
														{rp.plan_name}
													</Typography>
													<Chip
														size="small"
														label={rp.planet_natural_id}
														sx={{ height: 20, fontSize: "0.7rem" }}
													/>
													{empNames && (
														<Typography
															variant="caption"
															color="text.secondary"
															noWrap
														>
															({empNames})
														</Typography>
													)}
												</Box>
												<Typography
													variant="caption"
													color="text.secondary"
													sx={{ flexShrink: 0 }}
												>
													{(rp.plan_data?.buildings || []).length} bld ·{" "}
													{rp.plan_cogc || "---"}
												</Typography>
											</Box>
										);
									})}
								</Box>

								<Box
									sx={{ mt: 1.25, display: "flex", justifyContent: "flex-end" }}
								>
									<Button
										variant="contained"
										disabled={busy || selectedUuids.size === 0}
										onClick={handleImportSelectedApi}
										startIcon={
											busy ? (
												<CircularProgress size={14} />
											) : (
												<CloudDownloadIcon />
											)
										}
									>
										Import {selectedUuids.size} Selected Plan
										{selectedUuids.size === 1 ? "" : "s"}
									</Button>
								</Box>
							</Box>
						)}

						{/* Export to PRUNplanner */}
						{selectedExportPlan && exportedResult && (
							<Box
								sx={{
									p: 1.25,
									borderRadius: 1.5,
									border: "1px solid rgba(255,255,255,0.1)",
									bgcolor: "rgba(12, 12, 28, 0.45)",
								}}
							>
								<Typography
									variant="subtitle2"
									fontWeight={700}
									sx={{ mb: 0.75 }}
								>
									Export Plan to PRUNplanner (POST /planning/plan/)
								</Typography>
								<Box
									sx={{
										display: "flex",
										gap: 1,
										alignItems: "center",
										flexWrap: "wrap",
									}}
								>
									{!activePlan && myPlans.length > 0 && (
										<FormControl size="small" sx={{ minWidth: 220 }}>
											<InputLabel>Plan to Export</InputLabel>
											<Select
												value={exportPlanId}
												label="Plan to Export"
												onChange={(e) =>
													setExportPlanId(String(e.target.value))
												}
											>
												{myPlans.map((p) => (
													<MenuItem key={p.id} value={p.id}>
														{p.name} ({p.planet_natural_id || p.planet_id})
													</MenuItem>
												))}
											</Select>
										</FormControl>
									)}
									<Button
										variant="contained"
										color="secondary"
										disabled={busy || (!hasSavedKey && !keyInput.trim())}
										startIcon={
											busy ? (
												<CircularProgress size={14} />
											) : (
												<CloudUploadIcon />
											)
										}
										onClick={handleExportToApi}
									>
										Push &quot;{exportedResult.payload.plan_name}&quot; to
										PRUNplanner
									</Button>
								</Box>
								{exportedResult.warnings.length > 0 && (
									<Alert severity="warning" sx={{ mt: 1 }}>
										{exportedResult.warnings.join(" | ")}
									</Alert>
								)}
							</Box>
						)}
					</Stack>
				)}

				{tab === "json" && (
					<Stack spacing={1.5}>
						{/* JSON Import */}
						<Box>
							<Box
								sx={{
									display: "flex",
									justifyContent: "space-between",
									alignItems: "center",
									mb: 0.75,
									flexWrap: "wrap",
									gap: 1,
								}}
							>
								<Typography variant="subtitle2" fontWeight={700}>
									Import PRUNplanner JSON (Single plan or Array)
								</Typography>
								<Box sx={{ display: "flex", gap: 1, alignItems: "center" }}>
									{empires.length > 0 && (
										<FormControl size="small" sx={{ minWidth: 160 }}>
											<InputLabel>Target Empire</InputLabel>
											<Select
												value={targetEmpireId}
												label="Target Empire"
												onChange={(e) =>
													setTargetEmpireId(String(e.target.value))
												}
											>
												{empires.map((emp) => (
													<MenuItem key={emp.id} value={emp.id}>
														{emp.name}
													</MenuItem>
												))}
											</Select>
										</FormControl>
									)}
									<Button
										component="label"
										size="small"
										variant="outlined"
										startIcon={<UploadFileIcon />}
									>
										Upload .json
										<input
											type="file"
											accept=".json,application/json"
											hidden
											onChange={handleFileUpload}
										/>
									</Button>
								</Box>
							</Box>
							<TextField
								multiline
								minRows={4}
								maxRows={8}
								fullWidth
								placeholder='Paste PRUNplanner JSON here ({ "plan_name": "...", "planet_natural_id": "...", "plan_data": { ... } })'
								value={jsonInput}
								onChange={(e) => setJsonInput(e.target.value)}
								slotProps={{
									htmlInput: {
										style: { fontFamily: "monospace", fontSize: "0.78rem" },
									},
								}}
							/>
							<Box
								sx={{
									mt: 1,
									display: "flex",
									justifyContent: "space-between",
									alignItems: "center",
									flexWrap: "wrap",
									gap: 1,
								}}
							>
								<FormControlLabel
									control={
										<Checkbox
											size="small"
											checked={useHqDefaults}
											onChange={(e) => setUseHqDefaults(e.target.checked)}
										/>
									}
									label={
										<Typography variant="caption">
											Use HQ Faction & Permits
											{hq?.faction
												? ` (${hq.faction}, ${hq.used_permits ?? 1}/${hq.total_permits ?? 1})`
												: ""}
										</Typography>
									}
								/>
								<Button
									variant="contained"
									disabled={busy || !jsonInput.trim()}
									onClick={handleImportJson}
								>
									{busy ? "Importing..." : "Import from JSON"}
								</Button>
							</Box>
						</Box>

						<Divider />

						{/* JSON Export */}
						{selectedExportPlan && exportedResult && (
							<Box>
								<Box
									sx={{
										display: "flex",
										justifyContent: "space-between",
										alignItems: "center",
										mb: 0.75,
										flexWrap: "wrap",
										gap: 1,
									}}
								>
									<Typography variant="subtitle2" fontWeight={700}>
										Export as PRUNplanner JSON
									</Typography>
									<Box sx={{ display: "flex", gap: 1, alignItems: "center" }}>
										{!activePlan && myPlans.length > 0 && (
											<FormControl size="small" sx={{ minWidth: 200 }}>
												<InputLabel>Plan</InputLabel>
												<Select
													value={exportPlanId}
													label="Plan"
													onChange={(e) =>
														setExportPlanId(String(e.target.value))
													}
												>
													{myPlans.map((p) => (
														<MenuItem key={p.id} value={p.id}>
															{p.name}
														</MenuItem>
													))}
												</Select>
											</FormControl>
										)}
										<Button
											size="small"
											variant="outlined"
											startIcon={<ContentCopyIcon />}
											color={copiedJson ? "success" : "primary"}
											onClick={() => {
												navigator.clipboard.writeText(
													serializePrunplannerJson(exportedResult.payload),
												);
												setCopiedJson(true);
												setTimeout(() => setCopiedJson(false), 2000);
											}}
										>
											{copiedJson ? "Copied!" : "Copy JSON"}
										</Button>
										<TextField
											size="small"
											label="Empire name (optional)"
											placeholder="Leave blank for plain plan"
											value={exportEmpireName}
											onChange={(e) => setExportEmpireName(e.target.value)}
											sx={{
												mr: 0.75,
												minWidth: 195,
												"& .MuiInputBase-input": {
													py: 0.5,
													fontSize: "0.75rem",
												},
											}}
										/>
										<Button
											size="small"
											variant="contained"
											startIcon={<DownloadIcon />}
											onClick={handleDownloadJson}
										>
											Download .json
										</Button>
									</Box>
								</Box>
								{exportedResult.warnings.length > 0 && (
									<Alert severity="warning" sx={{ mb: 1 }}>
										{exportedResult.warnings.join(" | ")}
									</Alert>
								)}
								<TextField
									multiline
									minRows={4}
									maxRows={7}
									fullWidth
									slotProps={{
										htmlInput: {
											readOnly: true,
											style: { fontFamily: "monospace", fontSize: "0.76rem" },
										},
									}}
									value={serializePrunplannerJson(exportedResult.payload)}
								/>
							</Box>
						)}
					</Stack>
				)}

				{/* Conversion / Import Report */}
				{report.length > 0 && (
					<Box sx={{ mt: 1 }}>
						<Typography variant="subtitle2" fontWeight={700} sx={{ mb: 0.5 }}>
							Conversion Report
						</Typography>
						<Stack spacing={0.75} sx={{ maxHeight: 180, overflowY: "auto" }}>
							{report.map((entry, i) => (
								<Alert
									key={i}
									severity={
										entry.error
											? "error"
											: entry.warnings.length > 0
												? "warning"
												: "success"
									}
									sx={{ py: 0.25 }}
								>
									<Typography
										variant="caption"
										fontWeight={700}
										display="block"
									>
										{entry.planName} ({entry.planetNaturalId})
										{entry.error ? ` — Failed: ${entry.error}` : " — Imported"}
									</Typography>
									{entry.warnings.length > 0 && (
										<Typography
											variant="caption"
											display="block"
											color="text.secondary"
										>
											{entry.warnings.join(" · ")}
										</Typography>
									)}
								</Alert>
							))}
						</Stack>
					</Box>
				)}
			</DialogContent>
			<DialogActions>
				<Button onClick={onClose}>Close</Button>
			</DialogActions>
		</Dialog>
	);
};

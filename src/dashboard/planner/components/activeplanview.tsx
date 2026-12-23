import React from "react";
import {
	Alert,
	Box,
	Button,
	Chip,
	MenuItem,
	Select,
	Snackbar,
	Stack,
	ToggleButton,
	ToggleButtonGroup,
	Typography,
} from "@mui/material";
import { BaseManager } from "../../../components/basemanager/basemanager";
import { createEmpireApi, createPlanApi, fetchPlanApi } from "../api";
import { normalizeCxCode } from "../planetutils";
import type { NodeAssignedUser } from "../shared/types";
import type {
	BasePlanRecord,
	EmpireRecord,
	PlanDataPayload,
	PlannerPlanet,
} from "../types";
import { ImportExportDialog } from "./importexportdialog";
import { ShareAccessDialog } from "./shareaccessdialog";
import { VersionHistoryDialog } from "./versionhistorydialog";

export interface ActivePlanViewProps {
	activePlan: BasePlanRecord;
	setActivePlan: React.Dispatch<React.SetStateAction<BasePlanRecord | null>>;
	activePlanEmpireCoverage: any;
	assignedUser: NodeAssignedUser | null;
	canEditActivePlan: boolean;
	conflictAlert: {
		pendingPayload: PlanDataPayload;
		mode: "autosave" | "save" | "checkpoint";
		label?: string;
	} | null;
	copyPlansForPlanet: BasePlanRecord[];
	currentUserId: string;
	cursors: any;
	diffComparisonData: any;
	diffCopyPlanId: string;
	setDiffCopyPlanId: React.Dispatch<React.SetStateAction<string>>;
	diffHistoryVersion: {
		id: string;
		version: number;
		label: string | null;
		plan_data: Partial<PlanDataPayload>;
	} | null;
	setDiffHistoryVersion: React.Dispatch<
		React.SetStateAction<{
			id: string;
			version: number;
			label: string | null;
			plan_data: Partial<PlanDataPayload>;
		} | null>
	>;
	empireList: EmpireRecord[];
	formatDiffOptionLabel: (p: BasePlanRecord, isPrimaryLive?: boolean) => string;
	handleChangeLiveNeedsMode: (mode: "auto" | "manual") => void;
	handleCopyToOwnPlans: () => Promise<void>;
	handleCreateEditableCopy: () => Promise<void>;
	handleLocalStateChange: (nextState: any) => void;
	handleSavePlanData: (
		payload: PlanDataPayload,
		mode: "autosave" | "save" | "checkpoint",
		label?: string,
		forceOverwrite?: boolean,
	) => Promise<void>;
	handleSetInputSourcing: (ticker: string, mode: "produce" | "cx_buy") => void;
	historyOpen: boolean;
	setHistoryOpen: (v: boolean) => void;
	importExportOpen: boolean;
	setImportExportOpen: (v: boolean) => void;
	inputSourcingRules: Record<string, "produce" | "cx_buy">;
	isDirty: boolean;
	setIsDirty: (v: boolean) => void;
	isLiveSyncPlan: boolean;
	isPublicRoute: boolean;
	isSaving: boolean;
	isShareParamTrue: boolean;
	liveBaselineData: any;
	materialPricingRules?: Record<string, any>;
	onUpdateMaterialPricingRule?: (ticker: string, rule: any | null) => void;
	liveNeedsMode: "auto" | "manual";
	loadPlan: () => Promise<void>;
	localResetNonce: number;
	navigate: (to: string) => void;
	onlineUsers: any[];
	patchNonceRef: React.MutableRefObject<number>;
	pendingLocalDraft: any;
	setPendingLocalDraft: (v: any) => void;
	planetById: Map<string, PlannerPlanet>;
	planetDisplayName: string;
	planetEnvTags: any[];
	planetMeta: PlannerPlanet | undefined;
	plannerBootstrap: any;
	refreshPlannerBootstrap: () => Promise<any>;
	remotePatch: any;
	setRemotePatch: (v: any) => void;
	setSelectedEmpireId: React.Dispatch<React.SetStateAction<string>>;
	sendCursor: any;
	shareModal: {
		open: boolean;
		mode: "empire" | "plan";
		target: EmpireRecord | BasePlanRecord | null;
	};
	setShareModal: React.Dispatch<
		React.SetStateAction<{
			open: boolean;
			mode: "empire" | "plan";
			target: EmpireRecord | BasePlanRecord | null;
		}>
	>;
	staticData: any;
	toast: {
		severity: "success" | "error" | "info" | "warning";
		message: string;
	} | null;
	setToast: (
		v: {
			severity: "success" | "error" | "info" | "warning";
			message: string;
		} | null,
	) => void;
}

export const ActivePlanView: React.FC<ActivePlanViewProps> = ({
	activePlan,
	setActivePlan,
	activePlanEmpireCoverage,
	assignedUser,
	canEditActivePlan,
	conflictAlert,
	copyPlansForPlanet,
	currentUserId,
	cursors,
	diffComparisonData,
	diffCopyPlanId,
	setDiffCopyPlanId,
	diffHistoryVersion,
	setDiffHistoryVersion,
	empireList: empires,
	formatDiffOptionLabel,
	handleChangeLiveNeedsMode,
	handleCopyToOwnPlans,
	handleCreateEditableCopy,
	handleLocalStateChange,
	handleSavePlanData,
	handleSetInputSourcing,
	historyOpen,
	setHistoryOpen,
	importExportOpen,
	setImportExportOpen,
	inputSourcingRules,
	isDirty,
	setIsDirty,
	isLiveSyncPlan,
	isPublicRoute,
	isSaving,
	isShareParamTrue,
	liveBaselineData,
	materialPricingRules = {},
	onUpdateMaterialPricingRule,
	liveNeedsMode,
	loadPlan,
	localResetNonce,
	navigate,
	onlineUsers,
	patchNonceRef,
	pendingLocalDraft,
	setPendingLocalDraft,
	planetById,
	planetDisplayName,
	planetEnvTags,
	planetMeta,
	plannerBootstrap,
	refreshPlannerBootstrap,
	remotePatch,
	setRemotePatch,
	setSelectedEmpireId,
	sendCursor,
	shareModal,
	setShareModal,
	staticData,
	toast,
	setToast,
}) => {
	return (
		<Box
			sx={{
				display: "flex",
				flexDirection: "column",
				height: { xs: "auto", sm: "100vh" },
				minHeight: "100vh",
				overflowY: { xs: "auto", sm: "hidden" },
			}}
		>
			{isPublicRoute && (
				<Alert
					severity="info"
					sx={{ borderRadius: 0, py: 0.5 }}
					action={
						<Button
							size="small"
							color="inherit"
							onClick={() => navigate("/dashboard/base-planner")}
						>
							Open Dashboard
						</Button>
					}
				>
					Public Read-Only Base Plan Preview — Sign in with editor permissions
					to collaborate.
				</Alert>
			)}

			{!isPublicRoute && isShareParamTrue && activePlan.role !== "viewer" && (
				<Alert
					severity="info"
					sx={{ borderRadius: 0, py: 0.5 }}
					action={
						<Button
							size="small"
							color="inherit"
							onClick={() =>
								navigate(`/dashboard/base-planner/${activePlan.id}?share=false`)
							}
						>
							Switch to Edit Mode
						</Button>
					}
				>
					Viewing in share preview mode (`share=true`). Switch to edit mode to
					make changes.
				</Alert>
			)}

			{pendingLocalDraft && canEditActivePlan && (
				<Box
					sx={{
						display: "flex",
						alignItems: "center",
						justifyContent: "space-between",
						gap: 1,
						px: 1.5,
						py: 0.35,
						bgcolor: "rgba(0, 229, 255, 0.08)",
						borderBottom: "1px solid rgba(0, 229, 255, 0.25)",
						flexShrink: 0,
					}}
				>
					<Typography
						variant="caption"
						sx={{ fontSize: "0.80rem", color: "info.light" }}
						noWrap
					>
						Unsaved local draft (
						{new Date(pendingLocalDraft.updatedAt).toLocaleTimeString([], {
							hour: "2-digit",
							minute: "2-digit",
						})}
						)
					</Typography>
					<Stack direction="row" spacing={0.75} flexShrink={0}>
						<Button
							size="small"
							color="inherit"
							sx={{ height: 21, minWidth: 0, px: 0.85, fontSize: "0.75rem" }}
							onClick={() => {
								try {
									localStorage.removeItem(
										`punoted_planner_draft_${activePlan.id}`,
									);
								} catch {}
								setPendingLocalDraft(null);
							}}
						>
							Discard
						</Button>
						<Button
							size="small"
							color="primary"
							variant="contained"
							sx={{ height: 21, minWidth: 0, px: 1, fontSize: "0.75rem" }}
							onClick={() => {
								patchNonceRef.current += 1;
								setRemotePatch({
									payload: pendingLocalDraft.payload,
									nonce: patchNonceRef.current,
								});
								setIsDirty(true);
								setPendingLocalDraft(null);
							}}
						>
							Restore
						</Button>
					</Stack>
				</Box>
			)}

			{conflictAlert && (
				<Alert
					severity="warning"
					sx={{ borderRadius: 0 }}
					action={
						<Stack direction="row" spacing={1}>
							<Button size="small" color="inherit" onClick={loadPlan}>
								Reload Latest
							</Button>
							<Button
								size="small"
								color="error"
								variant="contained"
								onClick={() =>
									handleSavePlanData(
										conflictAlert.pendingPayload,
										conflictAlert.mode,
										conflictAlert.label,
										true,
									)
								}
							>
								Overwrite Server
							</Button>
						</Stack>
					}
				>
					Another collaborator saved a newer version of this plan while you were
					editing.
				</Alert>
			)}

			{isLiveSyncPlan && !isPublicRoute && (
				<Box
					sx={{
						px: 1.5,
						py: 0.4,
						bgcolor: "rgba(123, 104, 238, 0.12)",
						borderBottom: "1px solid rgba(123, 104, 238, 0.25)",
						display: "flex",
						alignItems: "center",
						justifyContent: "space-between",
						flexWrap: "wrap",
						gap: 1,
					}}
				>
					<Stack direction="row" spacing={1} alignItems="center">
						<Chip
							size="small"
							color="info"
							label="LIVE SYNC (READ-ONLY)"
							sx={{ height: 20, fontSize: "0.75rem", fontWeight: 800 }}
						/>
						<Button
							size="small"
							variant="contained"
							onClick={handleCreateEditableCopy}
							sx={{ py: 0.15, px: 1, fontSize: "0.80rem", fontWeight: 700 }}
						>
							Create Editable Copy
						</Button>
					</Stack>
					<Stack direction="row" spacing={0.75} alignItems="center">
						<Typography
							variant="caption"
							color="text.secondary"
							sx={{ fontSize: "0.80rem", fontWeight: 700 }}
						>
							WF Needs:
						</Typography>
						<ToggleButtonGroup
							size="small"
							exclusive
							value={liveNeedsMode}
							onChange={(_, v) => {
								if (v) handleChangeLiveNeedsMode(v);
							}}
							sx={{
								height: 24,
								"& .MuiToggleButton-root": {
									py: 0,
									px: 0.9,
									fontSize: "0.75rem",
									fontWeight: 700,
								},
							}}
						>
							<ToggleButton value="auto">Auto</ToggleButton>
							<ToggleButton value="manual">Manual</ToggleButton>
						</ToggleButtonGroup>
						<Typography
							variant="caption"
							color="text.secondary"
							sx={{ fontSize: "0.80rem", fontWeight: 700, ml: 0.5 }}
						>
							Diff with Copy:
						</Typography>
						<Select
							size="small"
							displayEmpty
							value={diffHistoryVersion ? "" : diffCopyPlanId}
							onChange={(e) => {
								setDiffHistoryVersion(null);
								setDiffCopyPlanId(String(e.target.value));
							}}
							sx={{
								height: 24,
								fontSize: "0.80rem",
								minWidth: 160,
								"& .MuiSelect-select": { py: 0.2, px: 1 },
							}}
						>
							<MenuItem value="" sx={{ fontSize: "0.80rem" }}>
								None (Live Only)
							</MenuItem>
							{copyPlansForPlanet.map((cp) => (
								<MenuItem
									key={cp.id}
									value={cp.id}
									sx={{ fontSize: "0.80rem" }}
								>
									{formatDiffOptionLabel(cp)}
								</MenuItem>
							))}
						</Select>
					</Stack>
				</Box>
			)}

			{!isLiveSyncPlan &&
				!isPublicRoute &&
				(diffHistoryVersion ||
					copyPlansForPlanet.length > 0 ||
					!canEditActivePlan) && (
					<Box
						sx={{
							px: 1.5,
							py: 0.35,
							bgcolor: diffHistoryVersion
								? "rgba(56, 189, 248, 0.12)"
								: "rgba(148, 163, 184, 0.08)",
							borderBottom: "1px solid rgba(148, 163, 184, 0.2)",
							display: "flex",
							alignItems: "center",
							justifyContent: "space-between",
							flexWrap: "wrap",
							gap: 1,
						}}
					>
						<Stack direction="row" spacing={0.75} alignItems="center">
							{!canEditActivePlan && (
								<>
									<Chip
										size="small"
										color="warning"
										variant="outlined"
										label="VIEW ONLY"
										sx={{ height: 20, fontSize: "0.75rem", fontWeight: 800 }}
									/>
									<Button
										size="small"
										variant="contained"
										onClick={handleCopyToOwnPlans}
										sx={{
											py: 0.1,
											px: 0.9,
											fontSize: "0.80rem",
											fontWeight: 700,
											textTransform: "none",
										}}
									>
										Copy to My Plans
									</Button>
								</>
							)}
							{diffHistoryVersion && (
								<>
									<Chip
										size="small"
										color="info"
										label={`Comparing vs v${diffHistoryVersion.version}${diffHistoryVersion.label ? ` · ${diffHistoryVersion.label}` : ""}`}
										sx={{ height: 20, fontSize: "0.75rem", fontWeight: 700 }}
									/>
									<Button
										size="small"
										onClick={() => setDiffHistoryVersion(null)}
										sx={{
											py: 0,
											px: 0.75,
											fontSize: "0.75rem",
											textTransform: "none",
										}}
									>
										Clear Diff
									</Button>
								</>
							)}
						</Stack>
						{copyPlansForPlanet.length > 0 && (
							<Stack direction="row" spacing={0.75} alignItems="center">
								<Typography
									variant="caption"
									color="text.secondary"
									sx={{ fontSize: "0.80rem", fontWeight: 700 }}
								>
									Diff with Live / Plan:
								</Typography>
								<Select
									size="small"
									displayEmpty
									value={diffHistoryVersion ? "" : diffCopyPlanId}
									onChange={(e) => {
										setDiffHistoryVersion(null);
										setDiffCopyPlanId(String(e.target.value));
									}}
									sx={{
										height: 24,
										fontSize: "0.80rem",
										minWidth: 165,
										"& .MuiSelect-select": { py: 0.2, px: 1 },
									}}
								>
									<MenuItem value="" sx={{ fontSize: "0.80rem" }}>
										None
									</MenuItem>
									{copyPlansForPlanet.map((cp) => (
										<MenuItem
											key={cp.id}
											value={cp.id}
											sx={{ fontSize: "0.80rem" }}
										>
											{formatDiffOptionLabel(cp)}
										</MenuItem>
									))}
								</Select>
							</Stack>
						)}
					</Box>
				)}

			<Box sx={{ flex: 1, minHeight: 0 }}>
				{assignedUser && (
					<BaseManager
						user={assignedUser}
						onUpdateUser={() => {}}
						currentUserId={currentUserId}
						isGroupOwner={activePlan.role === "owner"}
						inputSourcingRules={inputSourcingRules}
						onSetInputSourcing={handleSetInputSourcing}
						empireInputCoverage={activePlanEmpireCoverage}
						planetName={planetDisplayName}
						staticData={staticData}
						standalone={true}
						planName={activePlan.name}
						planDescription={activePlan.description || undefined}
						cx={normalizeCxCode(activePlan.empire_primary_station)}
						readOnly={!canEditActivePlan || isLiveSyncPlan}
						diffComparisonData={diffComparisonData}
						effectiveRole={activePlan.role}
						planetEnvTags={planetEnvTags}
						planetResources={planetMeta?.resources}
						planetTelemetry={planetMeta || null}
						planVersion={activePlan.version}
						planKey={`${activePlan.id}:${localResetNonce}:${liveNeedsMode}`}
						liveBaselineData={liveBaselineData}
						materialPricingRules={materialPricingRules}
						onUpdateMaterialPricingRule={onUpdateMaterialPricingRule}
						lastSavedAt={activePlan.updated_at}
						isDirty={isDirty}
						isSaving={isSaving}
						onSavePlanData={canEditActivePlan ? handleSavePlanData : undefined}
						onOpenHistory={
							!isPublicRoute ? () => setHistoryOpen(true) : undefined
						}
						onOpenShare={
							!isPublicRoute && activePlan.role === "owner"
								? () =>
										setShareModal({
											open: true,
											mode: "plan",
											target: activePlan,
										})
								: undefined
						}
						onOpenImportExport={
							!isPublicRoute ? () => setImportExportOpen(true) : undefined
						}
						onStateChange={handleLocalStateChange}
						remotePatch={remotePatch}
						collabUsers={onlineUsers}
						collabCursors={cursors}
						onCursorMove={!isPublicRoute ? sendCursor : undefined}
						onClose={() =>
							navigate(isPublicRoute ? "/" : "/dashboard/base-planner")
						}
					/>
				)}
			</Box>

			{!isPublicRoute && (
				<>
					<VersionHistoryDialog
						open={historyOpen}
						onClose={() => setHistoryOpen(false)}
						planId={activePlan.id}
						currentVersion={activePlan.version}
						canEdit={canEditActivePlan}
						onCompare={(ver) => {
							setDiffCopyPlanId("");
							setDiffHistoryVersion(ver);
							setToast({
								severity: "info",
								message: `Comparing current plan against v${ver.version}${ver.label ? ` (${ver.label})` : ""}.`,
							});
						}}
						onRestored={(restored) => {
							setActivePlan(restored);
							patchNonceRef.current += 1;
							setRemotePatch({
								payload: restored.plan_data || {},
								nonce: patchNonceRef.current,
							});
							setIsDirty(false);
							setPendingLocalDraft(null);
							try {
								localStorage.removeItem(
									`punoted_planner_draft_${activePlan.id}`,
								);
							} catch {}
							refreshPlannerBootstrap();
							setToast({
								severity: "success",
								message: `Restored plan to v${restored.version}`,
							});
						}}
					/>
					<ShareAccessDialog
						open={shareModal.open}
						onClose={() => setShareModal((prev) => ({ ...prev, open: false }))}
						mode={shareModal.mode}
						target={shareModal.target}
						onUpdated={async () => {
							await refreshPlannerBootstrap();
							if (
								activePlan &&
								shareModal.mode === "plan" &&
								shareModal.target?.id === activePlan.id
							) {
								try {
									const fresh = await fetchPlanApi(activePlan.id);
									setActivePlan(fresh);
									setShareModal((prev) =>
										prev.mode === "plan" && prev.target?.id === fresh.id
											? { ...prev, target: fresh }
											: prev,
									);
								} catch {
									loadPlan();
								}
							} else {
								loadPlan();
							}
						}}
					/>
					<ImportExportDialog
						open={importExportOpen}
						onClose={() => setImportExportOpen(false)}
						empires={empires}
						selectedEmpireId={activePlan.empire_id}
						myPlans={plannerBootstrap?.my_plans || []}
						activePlan={activePlan}
						planetById={planetById}
						staticData={staticData}
						hq={plannerBootstrap?.hq || null}
						onCreateEmpire={createEmpireApi}
						onCreatePlan={createPlanApi}
						onCompleteRefresh={async (importedEmpireId) => {
							await refreshPlannerBootstrap();
							if (importedEmpireId) setSelectedEmpireId(importedEmpireId);
						}}
					/>
				</>
			)}

			<Snackbar
				open={Boolean(toast)}
				autoHideDuration={3500}
				onClose={() => setToast(null)}
				anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
			>
				{toast ? (
					<Alert
						severity={toast.severity}
						variant="filled"
						onClose={() => setToast(null)}
					>
						{toast.message}
					</Alert>
				) : undefined}
			</Snackbar>
		</Box>
	);
};

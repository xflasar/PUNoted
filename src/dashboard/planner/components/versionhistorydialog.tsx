import React, { useEffect, useState } from "react";
import {
	Alert,
	Box,
	Button,
	Chip,
	CircularProgress,
	Dialog,
	DialogActions,
	DialogContent,
	DialogTitle,
	IconButton,
	List,
	ListItem,
	ListItemText,
	Stack,
	Typography,
} from "@mui/material";
import {
	AutoAwesome,
	Bookmark,
	Close,
	CompareArrows,
	History,
	Restore,
} from "@mui/icons-material";
import {
	fetchPlanVersionApi,
	fetchPlanVersionsApi,
	restorePlanVersionApi,
} from "../api";
import type {
	BasePlanRecord,
	PlanDataPayload,
	PlanVersionRecord,
} from "../types";

export interface VersionHistoryDialogProps {
	open: boolean;
	onClose: () => void;
	planId: string;
	currentVersion: number;
	canEdit: boolean;
	onRestored: (plan: BasePlanRecord) => void;
	onCompare?: (version: {
		id: string;
		version: number;
		label: string | null;
		plan_data: Partial<PlanDataPayload>;
	}) => void;
}

export const VersionHistoryDialog: React.FC<VersionHistoryDialogProps> = ({
	open,
	onClose,
	planId,
	currentVersion,
	canEdit,
	onRestored,
	onCompare,
}) => {
	const [versions, setVersions] = useState<PlanVersionRecord[]>([]);
	const [loading, setLoading] = useState(false);
	const [restoringId, setRestoringId] = useState<string | null>(null);
	const [comparingId, setComparingId] = useState<string | null>(null);
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		if (!open || !planId) return;
		setLoading(true);
		setError(null);
		fetchPlanVersionsApi(planId)
			.then((data) => setVersions(data))
			.catch((err: any) =>
				setError(err?.message || "Failed to load version history"),
			)
			.finally(() => setLoading(false));
	}, [open, planId]);

	const handleRestore = async (versionId: string) => {
		setRestoringId(versionId);
		setError(null);
		try {
			const restored = await restorePlanVersionApi(planId, versionId);
			onRestored(restored);
			onClose();
		} catch (err: any) {
			setError(err?.message || "Failed to restore version");
		} finally {
			setRestoringId(null);
		}
	};

	const handleCompare = async (v: PlanVersionRecord) => {
		if (!onCompare) return;
		setComparingId(v.id);
		setError(null);
		try {
			const full = await fetchPlanVersionApi(planId, v.id);
			onCompare({
				id: full.id,
				version: full.version,
				label: full.label ?? null,
				plan_data: full.plan_data || {},
			});
			onClose();
		} catch (err: any) {
			setError(err?.message || "Failed to load version snapshot for diff");
		} finally {
			setComparingId(null);
		}
	};

	return (
		<Dialog open={open} onClose={onClose} fullWidth maxWidth="md">
			<DialogTitle
				sx={{
					display: "flex",
					alignItems: "center",
					justifyContent: "space-between",
				}}
			>
				<Stack direction="row" spacing={1} alignItems="center">
					<History color="primary" />
					<Typography variant="h6" fontWeight={700}>
						Plan Version History
					</Typography>
				</Stack>
				<IconButton size="small" onClick={onClose}>
					<Close />
				</IconButton>
			</DialogTitle>
			<DialogContent dividers>
				<Alert severity="info" sx={{ mb: 2 }}>
					Retains up to <strong>15 snapshots</strong> per plan. Consecutive
					5-minute auto-saves within a 15-minute window coalesce into one
					snapshot so the database stays compact.
				</Alert>
				{error && (
					<Alert severity="error" sx={{ mb: 2 }}>
						{error}
					</Alert>
				)}
				{loading ? (
					<Box sx={{ display: "flex", justifyContent: "center", py: 4 }}>
						<CircularProgress />
					</Box>
				) : versions.length === 0 ? (
					<Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>
						No saved versions yet.
					</Typography>
				) : (
					<List disablePadding>
						{versions.map((v) => {
							const isCurrent = v.version === currentVersion;
							return (
								<ListItem
									key={v.id}
									divider
									sx={{
										px: 1.5,
										py: 1.25,
										bgcolor: isCurrent
											? "rgba(25, 118, 210, 0.08)"
											: "transparent",
										borderRadius: 1,
									}}
									secondaryAction={
										!isCurrent ? (
											<Stack direction="row" spacing={0.75} alignItems="center">
												{onCompare && (
													<Button
														size="small"
														variant="outlined"
														color="info"
														startIcon={
															comparingId === v.id ? (
																<CircularProgress size={14} />
															) : (
																<CompareArrows />
															)
														}
														disabled={
															restoringId !== null || comparingId !== null
														}
														onClick={() => handleCompare(v)}
													>
														Compare
													</Button>
												)}
												{canEdit && (
													<Button
														size="small"
														variant="outlined"
														startIcon={
															restoringId === v.id ? (
																<CircularProgress size={14} />
															) : (
																<Restore />
															)
														}
														disabled={
															restoringId !== null || comparingId !== null
														}
														onClick={() => handleRestore(v.id)}
													>
														Restore
													</Button>
												)}
											</Stack>
										) : undefined
									}
								>
									<ListItemText
										primary={
											<Stack
												direction="row"
												spacing={1}
												alignItems="center"
												flexWrap="wrap"
												useFlexGap
											>
												<Chip
													size="small"
													label={`v${v.version}`}
													color={isCurrent ? "primary" : "default"}
													sx={{ fontWeight: 700 }}
												/>
												<Chip
													size="small"
													icon={
														v.is_auto ? (
															<AutoAwesome sx={{ fontSize: 14 }} />
														) : (
															<Bookmark sx={{ fontSize: 14 }} />
														)
													}
													label={
														v.is_auto ? "Auto-save" : "Manual / Checkpoint"
													}
													color={v.is_auto ? "default" : "secondary"}
													variant="outlined"
												/>
												{v.label && (
													<Chip
														size="small"
														label={v.label}
														color="info"
														variant="outlined"
													/>
												)}
												{isCurrent && (
													<Chip size="small" label="Current" color="success" />
												)}
											</Stack>
										}
										secondary={
											<Typography
												variant="caption"
												color="text.secondary"
												sx={{ display: "block", mt: 0.75 }}
											>
												{new Date(v.created_at).toLocaleString()}
												{v.saved_by_name ? ` · by ${v.saved_by_name}` : ""}
												{v.summary ? ` · ${v.summary}` : ""}
											</Typography>
										}
									/>
								</ListItem>
							);
						})}
					</List>
				)}
			</DialogContent>
			<DialogActions>
				<Button onClick={onClose}>Close</Button>
			</DialogActions>
		</Dialog>
	);
};

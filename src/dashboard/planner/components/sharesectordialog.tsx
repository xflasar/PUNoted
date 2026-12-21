import React from "react";
import {
	Button,
	Dialog,
	DialogActions,
	DialogContent,
	DialogTitle,
	FormControlLabel,
	Stack,
	Switch,
	TextField,
	Typography,
} from "@mui/material";
import { Delete as DeleteIcon } from "@mui/icons-material";
import type { BasePlanRecord, EmpireSector } from "../types";

export interface ShareSectorDialogProps {
	shareSector: EmpireSector | null;
	onClose: () => void;
	onUpdateSector: (sectorId: string, patch: Partial<EmpireSector>) => void;
	onCopied: () => void;
}

export const ShareSectorDialog: React.FC<ShareSectorDialogProps> = ({
	shareSector,
	onClose,
	onUpdateSector,
	onCopied,
}) => {
	const shareUrl = shareSector?.publicShareToken
		? `${window.location.origin}/share/sector/${shareSector.publicShareToken}`
		: "";

	const updateShareSec = (patch: Partial<EmpireSector>) => {
		if (!shareSector) return;
		onUpdateSector(shareSector.id, patch);
	};

	return (
		<Dialog
			open={Boolean(shareSector)}
			onClose={onClose}
			maxWidth="xs"
			fullWidth
			PaperProps={{
				sx: {
					bgcolor: "#0d1020",
					backgroundImage: "none",
					border: "1px solid rgba(139,124,246,0.35)",
				},
			}}
		>
			<DialogTitle sx={{ fontWeight: 800, pb: 1 }}>
				Share Sector — {shareSector?.name}
			</DialogTitle>
			<DialogContent
				dividers
				sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}
			>
				<Typography variant="body2" color="text.secondary">
					Anyone with this link can view this sector read-only (no login
					required).
				</Typography>
				<FormControlLabel
					control={
						<Switch
							checked={Boolean(shareSector?.publicShareToken)}
							onChange={(e) => {
								if (e.target.checked) {
									const tok =
										typeof crypto !== "undefined" && crypto.randomUUID
											? crypto.randomUUID().replace(/-/g, "").slice(0, 20)
											: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
									updateShareSec({
										publicShareToken: tok,
										publicShareAnonymize:
											shareSector?.publicShareAnonymize ?? true,
										publicShareHideLive:
											shareSector?.publicShareHideLive ?? true,
									});
								} else {
									updateShareSec({ publicShareToken: undefined });
								}
							}}
						/>
					}
					label="Enable public view-only link"
				/>
				{shareSector?.publicShareToken && (
					<>
						<FormControlLabel
							control={
								<Switch
									checked={Boolean(shareSector.publicShareAnonymize)}
									onChange={(e) =>
										updateShareSec({
											publicShareAnonymize: e.target.checked,
										})
									}
								/>
							}
							label="Anonymize player names (Player 1, Player 2…)"
						/>
						<FormControlLabel
							control={
								<Switch
									checked={Boolean(shareSector.publicShareHideLive)}
									onChange={(e) =>
										updateShareSec({
											publicShareHideLive: e.target.checked,
										})
									}
								/>
							}
							label="Hide live telemetry (WF%, missing inputs, LIVE)"
						/>
						<TextField
							size="small"
							fullWidth
							label="Share Link"
							value={shareUrl}
							slotProps={{ input: { readOnly: true } }}
						/>
						<Stack direction="row" spacing={1}>
							<Button
								size="small"
								variant="contained"
								fullWidth
								onClick={() => {
									void navigator.clipboard?.writeText(shareUrl);
									onCopied();
								}}
							>
								Copy Link
							</Button>
							<Button
								size="small"
								variant="outlined"
								onClick={() =>
									window.open(shareUrl, "_blank", "noopener,noreferrer")
								}
							>
								Open
							</Button>
						</Stack>
					</>
				)}
			</DialogContent>
			<DialogActions>
				<Button size="small" onClick={onClose}>
					Close
				</Button>
			</DialogActions>
		</Dialog>
	);
};

export interface DeletePlanConfirmDialogProps {
	target: BasePlanRecord | null;
	deleting: boolean;
	onClose: () => void;
	onConfirm: () => void;
}

export const DeletePlanConfirmDialog: React.FC<
	DeletePlanConfirmDialogProps
> = ({ target, deleting, onClose, onConfirm }) => {
	return (
		<Dialog
			open={Boolean(target)}
			onClose={() => {
				if (!deleting) onClose();
			}}
			maxWidth="xs"
			fullWidth
			PaperProps={{
				sx: {
					bgcolor: "#0d1020",
					backgroundImage: "none",
					border: "1px solid rgba(239,68,68,0.35)",
				},
			}}
		>
			<DialogTitle sx={{ fontWeight: 800, pb: 1, color: "#fca5a5" }}>
				Delete Base Plan
			</DialogTitle>
			<DialogContent dividers>
				<Typography variant="body2" color="text.secondary">
					Are you sure you want to delete{" "}
					<strong style={{ color: "#f8fafc" }}>{target?.name}</strong>
					{target?.planet_natural_id ? ` (${target.planet_natural_id})` : ""}?
					This removes it from your empire and sector guide permanently.
				</Typography>
			</DialogContent>
			<DialogActions sx={{ px: 2, py: 1 }}>
				<Button size="small" onClick={onClose} disabled={deleting}>
					Cancel
				</Button>
				<Button
					size="small"
					color="error"
					variant="contained"
					onClick={onConfirm}
					disabled={deleting}
					startIcon={<DeleteIcon fontSize="small" />}
				>
					{deleting ? "Deleting..." : "Delete Plan"}
				</Button>
			</DialogActions>
		</Dialog>
	);
};

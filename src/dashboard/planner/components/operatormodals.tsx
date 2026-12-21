import React from "react";
import {
	Box,
	Button,
	Chip,
	Dialog,
	DialogActions,
	DialogContent,
	DialogTitle,
	FormControl,
	InputLabel,
	MenuItem,
	Select,
	Stack,
	TextField,
	Typography,
} from "@mui/material";
import { FACTIONS } from "../../../components/basemanager/constants";
import type { OperatorEntry } from "../planHelpers";
import type { BasePlanRecord, EmpireRecord } from "../types";

export interface OperatorModalProps {
	plan: BasePlanRecord | null;
	selectedEmpire: EmpireRecord | null;
	selectedEmpireId: string | null;
	multiplier: number;
	onMultiplierChange: (value: number) => void;
	operatorList: OperatorEntry[];
	onOperatorListChange: React.Dispatch<React.SetStateAction<OperatorEntry[]>>;
	manualOperatorName: string;
	onManualOperatorNameChange: (value: string) => void;
	saving: boolean;
	onClose: () => void;
	onClone: () => Promise<void>;
	onSave: () => Promise<void>;
}

export const OperatorModal: React.FC<OperatorModalProps> = ({
	plan,
	selectedEmpire,
	selectedEmpireId,
	multiplier,
	onMultiplierChange,
	operatorList,
	onOperatorListChange,
	manualOperatorName,
	onManualOperatorNameChange,
	saving,
	onClose,
	onClone,
	onSave,
}) => {
	return (
		<Dialog open={Boolean(plan)} onClose={onClose} maxWidth="xs" fullWidth>
			<DialogTitle sx={{ fontWeight: 800, pb: 1 }}>
				Plan Multiplier & Operators
			</DialogTitle>
			<DialogContent dividers>
				<Stack spacing={2} sx={{ pt: 0.5 }}>
					<Typography variant="caption" color="text.secondary">
						Scale <strong>{plan?.name}</strong> by how many people/bases run
						this exact setup, and optionally assign registered or manual
						operator names.
					</Typography>
					<TextField
						size="small"
						type="number"
						label="Base Count / Multiplier (×)"
						fullWidth
						value={multiplier}
						onChange={(e) =>
							onMultiplierChange(
								Math.max(
									1,
									Math.min(100, Math.round(Number(e.target.value) || 1)),
								),
							)
						}
						inputProps={{ min: 1, max: 100 }}
					/>
					{selectedEmpire && selectedEmpire.members.length > 0 && (
						<Box>
							<Typography
								variant="caption"
								color="text.secondary"
								display="block"
								sx={{ mb: 0.5 }}
							>
								Add from Empire Registry:
							</Typography>
							<Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
								{selectedEmpire.members.map((m) => {
									const label =
										m.displayname || m.username || m.companycode || m.accountid;
									const already = operatorList.some(
										(o) => o.accountId === m.accountid,
									);
									return (
										<Chip
											key={m.accountid}
											size="small"
											variant={already ? "filled" : "outlined"}
											color={already ? "primary" : "default"}
											label={label}
											onClick={() => {
												if (!already) {
													onOperatorListChange((prev) => [
														...prev,
														{ name: label, accountId: m.accountid },
													]);
												}
											}}
											sx={{
												height: 22,
												fontSize: "0.80rem",
												cursor: "pointer",
											}}
										/>
									);
								})}
							</Stack>
						</Box>
					)}
					<Stack direction="row" spacing={0.75}>
						<TextField
							size="small"
							fullWidth
							label="Add Manual Name (unregistered)"
							value={manualOperatorName}
							onChange={(e) => onManualOperatorNameChange(e.target.value)}
							onKeyDown={(e) => {
								if (e.key === "Enter" && manualOperatorName.trim()) {
									e.preventDefault();
									onOperatorListChange((prev) => [
										...prev,
										{ name: manualOperatorName.trim(), accountId: null },
									]);
									onManualOperatorNameChange("");
								}
							}}
						/>
						<Button
							size="small"
							variant="outlined"
							disabled={!manualOperatorName.trim()}
							onClick={() => {
								if (!manualOperatorName.trim()) return;
								onOperatorListChange((prev) => [
									...prev,
									{ name: manualOperatorName.trim(), accountId: null },
								]);
								onManualOperatorNameChange("");
							}}
						>
							Add
						</Button>
					</Stack>
					{operatorList.length > 0 && (
						<Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
							{operatorList.map((op, idx) => (
								<Chip
									key={`${op.name}-${idx}`}
									size="small"
									color={op.accountId ? "primary" : "default"}
									variant="outlined"
									label={op.name}
									onDelete={() =>
										onOperatorListChange((prev) =>
											prev.filter((_, i) => i !== idx),
										)
									}
									sx={{ height: 22, fontSize: "0.80rem" }}
								/>
							))}
						</Stack>
					)}
				</Stack>
			</DialogContent>
			<DialogActions
				sx={{ justifyContent: "space-between", flexWrap: "wrap", gap: 1 }}
			>
				<Button
					size="small"
					variant="outlined"
					color="secondary"
					disabled={saving || !plan || !selectedEmpireId}
					onClick={() => void onClone()}
				>
					Clone & Tweak Copy
				</Button>
				<Box sx={{ display: "flex", gap: 1 }}>
					<Button size="small" onClick={onClose} disabled={saving}>
						Cancel
					</Button>
					<Button
						size="small"
						variant="contained"
						disabled={saving || !plan}
						onClick={() => void onSave()}
					>
						{saving ? "Saving..." : "Save"}
					</Button>
				</Box>
			</DialogActions>
		</Dialog>
	);
};

export interface EmpireBonusesDialogProps {
	open: boolean;
	faction: string;
	onFactionChange: (value: string) => void;
	usedPermits: number;
	onUsedPermitsChange: (value: number) => void;
	totalPermits: number;
	onTotalPermitsChange: (value: number) => void;
	applying: boolean;
	disableApply: boolean;
	onClose: () => void;
	onApply: () => Promise<void>;
}

export const EmpireBonusesDialog: React.FC<EmpireBonusesDialogProps> = ({
	open,
	faction,
	onFactionChange,
	usedPermits,
	onUsedPermitsChange,
	totalPermits,
	onTotalPermitsChange,
	applying,
	disableApply,
	onClose,
	onApply,
}) => {
	return (
		<Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
			<DialogTitle sx={{ fontWeight: 800, pb: 1 }}>
				Empire Bonuses & Permits
			</DialogTitle>
			<DialogContent dividers>
				<Stack spacing={2} sx={{ pt: 0.5 }}>
					<FormControl size="small" fullWidth>
						<InputLabel>Faction Bonus</InputLabel>
						<Select
							label="Faction Bonus"
							value={faction}
							onChange={(e) => onFactionChange(String(e.target.value))}
						>
							{FACTIONS.map((f) => (
								<MenuItem key={f} value={f}>
									{f}
								</MenuItem>
							))}
						</Select>
					</FormControl>
					<Stack direction="row" spacing={1.5}>
						<TextField
							size="small"
							type="number"
							label="Used Permits"
							fullWidth
							value={usedPermits}
							onChange={(e) =>
								onUsedPermitsChange(Math.max(1, Number(e.target.value) || 1))
							}
							inputProps={{ min: 1 }}
						/>
						<TextField
							size="small"
							type="number"
							label="Total Permits"
							fullWidth
							value={totalPermits}
							onChange={(e) =>
								onTotalPermitsChange(Math.max(1, Number(e.target.value) || 1))
							}
							inputProps={{ min: 1 }}
						/>
					</Stack>
				</Stack>
			</DialogContent>
			<DialogActions>
				<Button size="small" onClick={onClose}>
					Close
				</Button>
				<Button
					size="small"
					variant="contained"
					disabled={applying || disableApply}
					onClick={() => void onApply()}
				>
					{applying ? "Applying..." : "Apply to all plans"}
				</Button>
			</DialogActions>
		</Dialog>
	);
};

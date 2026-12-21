import React, { useEffect, useLayoutEffect, useState } from "react";
import { Box, Button, Card, Chip, Stack, Typography } from "@mui/material";

export interface TourStep {
	targetId: string;
	title: string;
	body: string;
	showLegend?: boolean;
}

export const EMPIRE_TOUR_STORAGE_KEY = "punoted_empire_planner_tour_v1";

const TOUR_STEPS: TourStep[] = [
	{
		targetId: "tour-empire-box",
		title: "1. Empires & Test Empire",
		body: 'Switch between your Empires here, or click "+" to create a new one. For a safe sandbox, create a "Test Empire" — you can delete it anytime after the guide.',
	},
	{
		targetId: "tour-empire-actions",
		title: "2. Empire Settings, Edit & Delete",
		body: "Use Settings (gear) to configure Faction Bonus and Used/Total Permits across plans, Edit for Primary CX Station & Home planet, Share to collaborate, or Delete to remove a Test Empire.",
	},
	{
		targetId: "tour-plans-list",
		title: "3. Base Plans (Live vs Custom)",
		body: "All bases in the selected Empire appear here with their planet and daily net profit. You can either inspect your Live-synced bases or build your own custom plans from scratch.",
	},
	{
		targetId: "tour-new-plan-btn",
		title: "4. Create a Plan from Scratch or Import",
		body: 'Click "+ New Base Plan" to pick a planet, set a name, and design a base from scratch (uncheck HQ defaults for a blank slate). Or use Import / Export for PRUNplanner JSON/API.',
	},
	{
		targetId: "tour-kpi-cards",
		title: "5. Empire KPIs",
		body: "Instant summary of your Empire's plan count, combined Daily Net Profit (after repairs), Total CapEx, and total Buildings / Workforce demand.",
	},
	{
		targetId: "tour-tabs",
		title: "6. Planning Tabs",
		body: "Switch between Material Summary (24h I/O), Supply (inter-base routes & storage days left), Market Analysis (external CX vs internal synergy & ROI), Planet Explorer, and HQ & Pricing.",
	},
	{
		targetId: "tour-material-table",
		title: "7. Reading Material Summary",
		body: "Check 24h Produced/Consumed (P / C), Net Δ, merged Sourcing per planet, and daily Value. Use the filters above to isolate deficits or surpluses.",
		showLegend: true,
	},
];

export interface EmpirePlannerTourProps {
	open: boolean;
	onClose: (markCompleted: boolean) => void;
}

export const EmpirePlannerTour: React.FC<EmpirePlannerTourProps> = ({
	open,
	onClose,
}) => {
	const [stepIndex, setStepIndex] = useState(0);
	const [rect, setRect] = useState<DOMRect | null>(null);

	useEffect(() => {
		if (open) setStepIndex(0);
	}, [open]);

	const currentStep = TOUR_STEPS[stepIndex] || TOUR_STEPS[0];

	const updateTargetRect = () => {
		if (!open) return;
		const el = document.querySelector(
			`[data-tour-id="${currentStep.targetId}"]`,
		);
		if (el) {
			const r = el.getBoundingClientRect();
			if (r.width > 0 && r.height > 0) {
				setRect(r);
				return;
			}
		}
		setRect(null);
	};

	useLayoutEffect(() => {
		if (!open) return;
		const el = document.querySelector(
			`[data-tour-id="${currentStep.targetId}"]`,
		);
		if (el) {
			el.scrollIntoView({ block: "nearest", inline: "nearest" });
		}
		updateTargetRect();
		const id = window.setTimeout(updateTargetRect, 80);
		window.addEventListener("resize", updateTargetRect);
		window.addEventListener("scroll", updateTargetRect, true);
		return () => {
			window.clearTimeout(id);
			window.removeEventListener("resize", updateTargetRect);
			window.removeEventListener("scroll", updateTargetRect, true);
		};
	}, [open, stepIndex, currentStep.targetId]);

	if (!open) return null;

	const cardWidth = 340;
	const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
	const vh = typeof window !== "undefined" ? window.innerHeight : 800;

	let cardLeft = Math.max(16, (vw - cardWidth) / 2);
	let cardTop = Math.max(16, (vh - 240) / 2);

	if (rect) {
		// Prefer placing to the right of narrow left-sidebar elements, or below/above wide elements
		const spaceRight = vw - rect.right;
		const spaceBelow = vh - rect.bottom;
		if (rect.width < 320 && spaceRight >= cardWidth + 24) {
			cardLeft = rect.right + 14;
			cardTop = Math.min(Math.max(16, rect.top), vh - 260);
		} else if (spaceBelow >= 230) {
			cardLeft = Math.min(Math.max(16, rect.left), vw - cardWidth - 16);
			cardTop = rect.bottom + 12;
		} else {
			cardLeft = Math.min(Math.max(16, rect.left), vw - cardWidth - 16);
			cardTop = Math.max(16, rect.top - 220);
		}
	}

	const isLast = stepIndex === TOUR_STEPS.length - 1;

	return (
		<Box
			sx={{
				position: "fixed",
				inset: 0,
				zIndex: 1400,
				pointerEvents: "auto",
			}}
		>
			{rect ? (
				<Box
					sx={{
						position: "fixed",
						top: rect.top - 4,
						left: rect.left - 4,
						width: rect.width + 8,
						height: rect.height + 8,
						borderRadius: "8px",
						border: "2px solid #facc15",
						boxShadow:
							"0 0 0 9999px rgba(6, 6, 18, 0.62), 0 0 20px rgba(250, 204, 21, 0.55)",
						transition: "all 0.2s ease",
						pointerEvents: "none",
					}}
				/>
			) : (
				<Box
					sx={{
						position: "fixed",
						inset: 0,
						bgcolor: "rgba(6, 6, 18, 0.62)",
						pointerEvents: "none",
					}}
				/>
			)}

			<Card
				variant="outlined"
				sx={{
					position: "fixed",
					top: cardTop,
					left: cardLeft,
					width: Math.min(cardWidth, vw - 32),
					p: 1.75,
					bgcolor: "rgba(18, 18, 38, 0.97)",
					border: "1px solid rgba(250, 204, 21, 0.55)",
					boxShadow: "0 12px 36px rgba(0,0,0,0.65)",
					pointerEvents: "auto",
					transition: "top 0.2s ease, left 0.2s ease",
				}}
			>
				<Stack spacing={1.25}>
					<Stack
						direction="row"
						justifyContent="flex-start"
						alignItems="center"
					>
						<Chip
							size="small"
							label={`Guide ${stepIndex + 1} / ${TOUR_STEPS.length}`}
							sx={{
								height: 20,
								fontSize: "0.68rem",
								fontWeight: 800,
								bgcolor: "rgba(250, 204, 21, 0.16)",
								color: "#facc15",
							}}
						/>
					</Stack>

					<Typography variant="subtitle2" fontWeight={800}>
						{currentStep.title}
					</Typography>

					<Typography
						variant="body2"
						color="text.secondary"
						sx={{ fontSize: "0.8rem", lineHeight: 1.45 }}
					>
						{currentStep.body}
					</Typography>

					{currentStep.showLegend && (
						<Stack
							spacing={0.5}
							sx={{ p: 1, borderRadius: 1, bgcolor: "rgba(255,255,255,0.03)" }}
						>
							<Stack direction="row" spacing={0.75} alignItems="center">
								<Box
									sx={{
										width: 8,
										height: 8,
										borderRadius: "50%",
										bgcolor: "success.main",
									}}
								/>
								<Typography variant="caption">
									<strong>Green:</strong> Positive / surplus
								</Typography>
							</Stack>
							<Stack direction="row" spacing={0.75} alignItems="center">
								<Box
									sx={{
										width: 8,
										height: 8,
										borderRadius: "50%",
										bgcolor: "error.main",
									}}
								/>
								<Typography variant="caption">
									<strong>Red:</strong> Negative / deficit
								</Typography>
							</Stack>
							<Stack direction="row" spacing={0.75} alignItems="center">
								<Box
									sx={{
										width: 8,
										height: 8,
										borderRadius: "50%",
										bgcolor: "text.secondary",
									}}
								/>
								<Typography variant="caption">
									<strong>Gray:</strong> Neutral / balanced
								</Typography>
							</Stack>
							<Stack direction="row" spacing={0.75} alignItems="center">
								<Box
									sx={{
										width: 8,
										height: 8,
										borderRadius: "50%",
										bgcolor: "warning.main",
									}}
								/>
								<Typography variant="caption">
									<strong>Yellow / Orange:</strong> Buy from CX / contracts
								</Typography>
							</Stack>
						</Stack>
					)}

					<Stack
						direction="row"
						justifyContent="space-between"
						alignItems="center"
						sx={{ pt: 0.5 }}
					>
						<Button
							size="small"
							variant="outlined"
							disabled={stepIndex === 0}
							onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
							sx={{ fontSize: "0.72rem" }}
						>
							Back
						</Button>
						<Stack direction="row" spacing={0.75} alignItems="center">
							<Button
								size="small"
								color="inherit"
								onClick={() => onClose(true)}
								sx={{ fontSize: "0.72rem", opacity: 0.8 }}
							>
								Skip
							</Button>
							<Button
								size="small"
								variant="contained"
								onClick={() => {
									if (isLast) onClose(true);
									else setStepIndex((i) => i + 1);
								}}
								sx={{ fontSize: "0.72rem", fontWeight: 700 }}
							>
								{isLast ? "Finish" : "Next"}
							</Button>
						</Stack>
					</Stack>
				</Stack>
			</Card>
		</Box>
	);
};

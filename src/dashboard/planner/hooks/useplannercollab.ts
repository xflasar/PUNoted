import { useCallback, useEffect, useRef, useState } from "react";
import { useGlobalWs } from "../../websocket/useglobaluserws";
import type {
	PlannerCollabUser,
	PlannerCursor,
	PlanDataPayload,
} from "../types";

interface UsePlannerCollabProps {
	planId?: string | null;
	enabled: boolean;
	canEdit: boolean;
	currentUserId: string | null;
	onRemoteStatePatch: (
		state: Partial<PlanDataPayload>,
		fromName: string,
	) => void;
	onRemoteSourcingPatch?: (
		rules: Record<string, "produce" | "cx_buy">,
		fromName: string,
	) => void;
	onRemoteSaved?: (payload: {
		version: number;
		updatedAt: string;
		savedBy: string;
		saveMode: string;
	}) => void;
	onRemoteRestored?: (payload: {
		version: number;
		plan_data: Partial<PlanDataPayload>;
		restoredBy: string;
	}) => void;
}

export function usePlannerCollab({
	planId,
	enabled,
	canEdit,
	currentUserId,
	onRemoteStatePatch,
	onRemoteSourcingPatch,
	onRemoteSaved,
	onRemoteRestored,
}: UsePlannerCollabProps) {
	const [onlineUsers, setOnlineUsers] = useState<PlannerCollabUser[]>([]);
	const [cursors, setCursors] = useState<Record<string, PlannerCursor>>({});

	const callbacksRef = useRef({
		onRemoteStatePatch,
		onRemoteSourcingPatch,
		onRemoteSaved,
		onRemoteRestored,
	});
	callbacksRef.current = {
		onRemoteStatePatch,
		onRemoteSourcingPatch,
		onRemoteSaved,
		onRemoteRestored,
	};

	const handleWsMessage = useCallback(
		(msg: any) => {
			if (!planId || !enabled) return;
			if (msg.planId && msg.planId !== planId) return;

			switch (msg.type) {
				case "PLANNER_PRESENCE":
					if (Array.isArray(msg.users)) {
						setOnlineUsers(msg.users);
						const activeIds = new Set(msg.users.map((u: any) => u.userId));
						setCursors((prev) => {
							const next: Record<string, PlannerCursor> = {};
							Object.entries(prev).forEach(([uid, c]) => {
								if (activeIds.has(uid)) next[uid] = c;
							});
							return next;
						});
					}
					break;

				case "PLANNER_CURSOR":
					if (msg.userId && msg.userId !== currentUserId) {
						setCursors((prev) => ({
							...prev,
							[msg.userId]: {
								userId: msg.userId,
								displayName: msg.displayName || "Editor",
								role: msg.role || "viewer",
								x: Number(msg.x) || 0,
								y: Number(msg.y) || 0,
								section: msg.section || undefined,
								updatedAt: Date.now(),
							},
						}));
					}
					break;

				case "PLANNER_STATE_PATCH":
					if (msg.userId && msg.userId !== currentUserId && msg.state) {
						callbacksRef.current.onRemoteStatePatch(
							msg.state,
							msg.displayName || "Collaborator",
						);
					}
					break;

				case "PLANNER_SOURCING_PATCH":
					if (
						msg.userId &&
						msg.userId !== currentUserId &&
						msg.inputSourcingRules
					) {
						callbacksRef.current.onRemoteSourcingPatch?.(
							msg.inputSourcingRules,
							msg.displayName || "Collaborator",
						);
					}
					break;

				case "PLANNER_SAVED":
					callbacksRef.current.onRemoteSaved?.({
						version: msg.version,
						updatedAt: msg.updatedAt,
						savedBy: msg.savedBy,
						saveMode: msg.saveMode,
					});
					break;

				case "PLANNER_STATE_RESTORED":
					if (msg.plan_data) {
						callbacksRef.current.onRemoteRestored?.({
							version: msg.version,
							plan_data: msg.plan_data,
							restoredBy: msg.restoredBy,
						});
					}
					break;
			}
		},
		[planId, enabled, currentUserId],
	);

	const { send, status } = useGlobalWs(undefined, handleWsMessage);

	// Join / leave room lifecycle
	useEffect(() => {
		if (!planId || !enabled || status !== "connected") return;
		send({ action: "PLANNER_JOIN", planId });
		return () => {
			send({ action: "PLANNER_LEAVE", planId });
			setOnlineUsers([]);
			setCursors({});
		};
	}, [planId, enabled, status, send]);

	// Expire stale cursors after 4s of inactivity
	useEffect(() => {
		if (!enabled) return;
		const id = window.setInterval(() => {
			const cutoff = Date.now() - 4000;
			setCursors((prev) => {
				const entries = Object.entries(prev);
				if (entries.length === 0) return prev;
				let changed = false;
				const next: Record<string, PlannerCursor> = {};
				for (const [k, v] of entries) {
					if (v.updatedAt >= cutoff) next[k] = v;
					else changed = true;
				}
				return changed ? next : prev;
			});
		}, 2000);
		return () => window.clearInterval(id);
	}, [enabled]);

	const lastCursorSentRef = useRef(0);
	const sendCursor = useCallback(
		(xPercent: number, yPercent: number, section?: string) => {
			if (!planId || !enabled || status !== "connected") return;
			const now = Date.now();
			if (now - lastCursorSentRef.current < 65) return; // ~15 Hz throttle
			lastCursorSentRef.current = now;
			send({
				action: "PLANNER_CURSOR",
				planId,
				x: Math.round(xPercent * 100) / 100,
				y: Math.round(yPercent * 100) / 100,
				section,
			});
		},
		[planId, enabled, status, send],
	);

	const patchTimerRef = useRef<number | null>(null);
	const pendingPatchRef = useRef<Partial<PlanDataPayload> | null>(null);
	const sendStatePatch = useCallback(
		(state: Partial<PlanDataPayload>) => {
			if (!planId || !enabled || !canEdit || status !== "connected") return;
			pendingPatchRef.current = state;
			if (patchTimerRef.current !== null) return;
			patchTimerRef.current = window.setTimeout(() => {
				patchTimerRef.current = null;
				if (pendingPatchRef.current) {
					send({
						action: "PLANNER_STATE_PATCH",
						planId,
						state: pendingPatchRef.current,
					});
					pendingPatchRef.current = null;
				}
			}, 120);
		},
		[planId, enabled, canEdit, status, send],
	);

	const sendSourcingPatch = useCallback(
		(inputSourcingRules: Record<string, "produce" | "cx_buy">) => {
			if (!planId || !enabled || !canEdit || status !== "connected") return;
			send({
				action: "PLANNER_SOURCING_PATCH",
				planId,
				inputSourcingRules,
			});
		},
		[planId, enabled, canEdit, status, send],
	);

	useEffect(() => {
		return () => {
			if (patchTimerRef.current !== null) {
				window.clearTimeout(patchTimerRef.current);
				patchTimerRef.current = null;
			}
		};
	}, []);

	return {
		wsStatus: status,
		onlineUsers,
		cursors: Object.values(cursors),
		sendCursor,
		sendStatePatch,
		sendSourcingPatch,
	};
}

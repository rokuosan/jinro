import { useCallback, useEffect, useRef, useState } from "react";
import * as v from "valibot";
import type { GameState, SetupConfig } from "../../shared/game/index.ts";
import {
  CreateRoomResponseSchema,
  ServerToClientMessageSchema,
  buildLiveRoomSnapshot,
} from "../../shared/live/index.ts";
import type { AdminRemoteCommand, LiveTimerState } from "../../shared/live/index.ts";

export interface HostLiveSyncState {
  readonly status: "off" | "connecting" | "connected" | "reconnecting";
  readonly roomCode: string | null;
  readonly locked: boolean;
  readonly adminCount: number;
  readonly error: string | null;
}

export interface HostLiveSyncController {
  readonly syncState: HostLiveSyncState;
  readonly startSession: () => Promise<void>;
  readonly stopSession: () => void;
  readonly setLocked: (locked: boolean) => void;
  readonly revokeAdmins: () => void;
}

function buildWsUrl(roomCode: string, hostToken: string): string {
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${window.location.host}/api/rooms/${encodeURIComponent(roomCode)}/ws?role=host&token=${encodeURIComponent(hostToken)}`;
}

export function useHostLiveSync(params: {
  readonly setup: SetupConfig;
  readonly gameState: GameState | null;
  readonly timer: LiveTimerState | null;
  readonly onRemoteCommand: (command: AdminRemoteCommand) => void;
}): HostLiveSyncController {
  const { setup, gameState, timer, onRemoteCommand } = params;

  const [syncState, setSyncState] = useState<HostLiveSyncState>({
    status: "off",
    roomCode: null,
    locked: false,
    adminCount: 0,
    error: null,
  });

  const wsRef = useRef<WebSocket | null>(null);
  const credentialsRef = useRef<{ roomCode: string; hostToken: string } | null>(null);
  const manualStopRef = useRef(false);
  const reconnectTimerRef = useRef<number | null>(null);
  const connectRef = useRef<((roomCode: string, hostToken: string) => void) | null>(null);
  const revisionRef = useRef(0);
  const latestPayloadRef = useRef({ setup, gameState, timer });
  const commandHandlerRef = useRef(onRemoteCommand);

  useEffect(() => {
    latestPayloadRef.current = { setup, gameState, timer };
  }, [setup, gameState, timer]);

  useEffect(() => {
    commandHandlerRef.current = onRemoteCommand;
  }, [onRemoteCommand]);

  const pushSnapshot = useCallback(() => {
    const ws = wsRef.current;
    if (ws === null || ws.readyState !== WebSocket.OPEN) {
      return;
    }
    revisionRef.current += 1;
    const latest = latestPayloadRef.current;
    const snapshot = buildLiveRoomSnapshot({
      setup: latest.setup,
      gameState: latest.gameState,
      timer: latest.timer,
      revision: revisionRef.current,
    });
    ws.send(JSON.stringify({ type: "host_sync", snapshot }));
  }, []);

  const clearReconnectTimer = useCallback(() => {
    if (reconnectTimerRef.current !== null) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
  }, []);

  const connectSocket = useCallback(
    (roomCode: string, hostToken: string) => {
      clearReconnectTimer();
      const ws = new WebSocket(buildWsUrl(roomCode, hostToken));
      wsRef.current = ws;

      ws.addEventListener("open", () => {
        setSyncState((prev) => ({
          ...prev,
          status: "connected",
          roomCode,
          error: null,
        }));
        pushSnapshot();
      });

      ws.addEventListener("message", (event) => {
        if (typeof event.data !== "string") {
          return;
        }
        let parsedJson: unknown;
        try {
          parsedJson = JSON.parse(event.data);
        } catch {
          return;
        }
        const parsed = v.safeParse(ServerToClientMessageSchema, parsedJson);
        if (!parsed.success) {
          return;
        }
        const msg = parsed.output;
        switch (msg.type) {
          case "host_ready":
            setSyncState((prev) => ({
              ...prev,
              status: "connected",
              roomCode: msg.roomCode,
              locked: msg.locked,
              adminCount: msg.adminCount,
              error: null,
            }));
            break;
          case "presence":
            setSyncState((prev) => ({
              ...prev,
              locked: msg.locked,
              adminCount: msg.adminCount,
            }));
            break;
          case "request_sync":
            pushSnapshot();
            break;
          case "admin_command":
            commandHandlerRef.current(msg.command);
            break;
          case "room_error":
            setSyncState((prev) => ({ ...prev, error: msg.message }));
            break;
          case "admin_welcome":
          case "snapshot":
            break;
        }
      });

      ws.addEventListener("close", () => {
        if (wsRef.current === ws) {
          wsRef.current = null;
        }
        if (manualStopRef.current || credentialsRef.current === null) {
          return;
        }
        setSyncState((prev) => ({ ...prev, status: "reconnecting" }));
        reconnectTimerRef.current = window.setTimeout(() => {
          const creds = credentialsRef.current;
          if (creds !== null && !manualStopRef.current) {
            connectRef.current?.(creds.roomCode, creds.hostToken);
          }
        }, 1500);
      });
    },
    [clearReconnectTimer, pushSnapshot],
  );

  useEffect(() => {
    connectRef.current = connectSocket;
  }, [connectSocket]);

  // Sync setup / game state / timer running state immediately
  const timerRunning = timer?.running ?? null;
  const timerDay = timer?.day ?? null;
  const timerRemaining = timer?.remainingSeconds ?? null;

  useEffect(() => {
    if (syncState.status !== "connected") {
      return;
    }
    pushSnapshot();
  }, [syncState.status, setup, gameState, timerRunning, timerDay, pushSnapshot]);

  // Keep timer synchronized if adjusted manually or every 5s while running
  const lastSyncedRemainingRef = useRef<number | null>(null);
  useEffect(() => {
    if (syncState.status !== "connected" || timerRemaining === null) {
      lastSyncedRemainingRef.current = null;
      return;
    }
    const prev = lastSyncedRemainingRef.current;
    const jumped = prev !== null && Math.abs(prev - timerRemaining) >= 2;
    const periodic = timerRemaining % 5 === 0 || timerRemaining <= 10;
    if (prev === null || jumped || periodic) {
      pushSnapshot();
    }
    lastSyncedRemainingRef.current = timerRemaining;
  }, [syncState.status, timerRemaining, pushSnapshot]);

  // Periodic keep-alive ping
  useEffect(() => {
    if (syncState.status !== "connected") {
      return;
    }
    const ping = window.setInterval(() => {
      const ws = wsRef.current;
      if (ws !== null && ws.readyState === WebSocket.OPEN) {
        ws.send('{"type":"ping"}');
      }
    }, 25_000);
    return () => window.clearInterval(ping);
  }, [syncState.status]);

  useEffect(() => {
    return () => {
      manualStopRef.current = true;
      clearReconnectTimer();
      wsRef.current?.close(1000, "unmount");
    };
  }, [clearReconnectTimer]);

  const startSession = useCallback(async () => {
    if (credentialsRef.current !== null) {
      return;
    }
    manualStopRef.current = false;
    setSyncState({
      status: "connecting",
      roomCode: null,
      locked: false,
      adminCount: 0,
      error: null,
    });
    try {
      const res = await fetch("/api/rooms", { method: "POST" });
      if (!res.ok) {
        setSyncState((prev) => ({
          ...prev,
          status: "off",
          error: "連携ルームの発行に失敗しました。",
        }));
        return;
      }
      const body: unknown = await res.json();
      const parsed = v.safeParse(CreateRoomResponseSchema, body);
      if (!parsed.success) {
        setSyncState((prev) => ({
          ...prev,
          status: "off",
          error: "サーバー応答の形式が不正です。",
        }));
        return;
      }
      credentialsRef.current = {
        roomCode: parsed.output.roomCode,
        hostToken: parsed.output.hostToken,
      };
      connectSocket(parsed.output.roomCode, parsed.output.hostToken);
    } catch {
      setSyncState((prev) => ({
        ...prev,
        status: "off",
        error: "ネットワークに接続できませんでした。",
      }));
    }
  }, [connectSocket]);

  const stopSession = useCallback(() => {
    manualStopRef.current = true;
    clearReconnectTimer();
    const ws = wsRef.current;
    wsRef.current = null;
    if (ws !== null && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "host_revoke_admins" }));
    }
    ws?.close(1000, "stopped_by_host");
    credentialsRef.current = null;
    setSyncState({
      status: "off",
      roomCode: null,
      locked: false,
      adminCount: 0,
      error: null,
    });
  }, [clearReconnectTimer]);

  const setLocked = useCallback((locked: boolean) => {
    const ws = wsRef.current;
    if (ws !== null && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "host_set_lock", locked }));
    }
  }, []);

  const revokeAdmins = useCallback(() => {
    const ws = wsRef.current;
    if (ws !== null && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "host_revoke_admins" }));
    }
  }, []);

  return { syncState, startSession, stopSession, setLocked, revokeAdmins };
}

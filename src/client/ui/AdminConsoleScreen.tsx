import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Eye,
  Lock,
  Monitor,
  Pause,
  Play,
  Plus,
  Minus,
  RotateCcw,
  Shield,
  Sparkles,
  Swords,
  Unlock,
} from "lucide-react";
import * as v from "valibot";
import {
  FACTION_LABELS,
  ROLE_DEFINITIONS,
  getRoleSummaryEntries,
  resolvePlayerName,
} from "../../shared/game/index.ts";
import type { PublicNote, TruthLogEntry } from "../../shared/game/index.ts";
import {
  JoinRoomResponseSchema,
  RoomCodeSchema,
  ServerToClientMessageSchema,
  formatRoomCode,
  normalizeRoomCode,
} from "../../shared/live/index.ts";
import type {
  AdminRemoteCommand,
  LivePlayerSnapshot,
  LiveRoomSnapshot,
} from "../../shared/live/index.ts";
import { RoleEmblem } from "./RoleEmblem.tsx";
import {
  CLAIM_LABELS,
  CLAIM_ORDER,
  MARK_LABELS,
  MARK_ORDER,
  formatClock,
} from "./publicNoteLabels.ts";

interface AdminConsoleScreenProps {
  readonly initialCode: string | null;
  readonly onExit: () => void;
}

type ViewMode = "gm" | "public";

const VIEWER_TOKEN_PREFIX = "tsukikage-jinro:admin-token:";

function readStoredViewerToken(roomCode: string): string | null {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    return window.sessionStorage.getItem(`${VIEWER_TOKEN_PREFIX}${roomCode}`);
  } catch {
    return null;
  }
}

function storeViewerToken(roomCode: string, token: string): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.sessionStorage.setItem(`${VIEWER_TOKEN_PREFIX}${roomCode}`, token);
  } catch {
    // ストレージが使えない場合は無視して続行する
  }
}

function buildAdminWsUrl(roomCode: string, viewerToken: string): string {
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${window.location.host}/api/rooms/${encodeURIComponent(roomCode)}/ws?role=admin&token=${encodeURIComponent(viewerToken)}`;
}

function findPlayerName(players: ReadonlyArray<LivePlayerSnapshot>, id: string | null): string {
  if (id === null) {
    return "不明";
  }
  return players.find((p) => p.id === id)?.name ?? "不明";
}

function describeTruthEntry(
  entry: TruthLogEntry,
  players: ReadonlyArray<LivePlayerSnapshot>,
): string {
  switch (entry.kind) {
    case "oracle":
      return `初夜・天啓：${findPlayerName(players, entry.seerId)} → ${findPlayerName(players, entry.targetId)} は「白」`;
    case "divination": {
      const label = entry.result === "werewolf" ? "黒（人狼）" : "白（人間）";
      return `${entry.day === 0 ? "初夜" : `${entry.day}夜`}・占い：${findPlayerName(players, entry.seerId)} → ${findPlayerName(players, entry.targetId)}「${label}」${entry.cursedFox ? " / 呪殺！" : ""}`;
    }
    case "guard":
      return `${entry.day}夜・護衛：${findPlayerName(players, entry.knightId)} → ${findPlayerName(players, entry.targetId)}${entry.blockedAttack ? "（GJ!）" : ""}`;
    case "attack": {
      const out =
        entry.outcome === "guarded"
          ? "護衛阻止"
          : entry.outcome === "fox_immune"
            ? "妖狐不発"
            : "襲撃成功";
      return `${entry.day}夜・襲撃：${findPlayerName(players, entry.targetId)}（${out}）`;
    }
    case "execution":
      return `${entry.day}昼・追放：${findPlayerName(players, entry.targetId)}${entry.byRandomTiebreak ? "（ランダム）" : ""}`;
    case "no_execution":
      return `${entry.day}昼・追放：なし（同票）`;
    case "dawn":
      return entry.victimIds.length === 0
        ? `${entry.day}朝：犠牲者なし`
        : `${entry.day}朝：犠牲 ${entry.victimIds.map((id) => findPlayerName(players, id)).join("・")}`;
    case "victory":
      return `${entry.day}日目・決着：${FACTION_LABELS[entry.winner]} 勝利`;
  }
}

const ErrorBodySchema = v.object({
  error: v.object({
    message: v.string(),
  }),
});

export function AdminConsoleScreen({ initialCode, onExit }: AdminConsoleScreenProps) {
  const [codeInput, setCodeInput] = useState(
    initialCode !== null ? formatRoomCode(initialCode) : "",
  );
  const [viewMode, setViewMode] = useState<ViewMode>("gm");
  const [showCode, setShowCode] = useState(false);

  const [connStatus, setConnStatus] = useState<
    "disconnected" | "joining" | "connected" | "reconnecting"
  >("disconnected");
  const [connectedRoomCode, setConnectedRoomCode] = useState<string | null>(null);
  const [hostConnected, setHostConnected] = useState(false);
  const [adminCount, setAdminCount] = useState(0);
  const [locked, setLocked] = useState(false);
  const [snapshot, setSnapshot] = useState<LiveRoomSnapshot | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [timerAnchor, setTimerAnchor] = useState<{
    readonly key: string;
    readonly remainingSeconds: number;
    readonly running: boolean;
    readonly atMs: number;
  } | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const [editingPlayerId, setEditingPlayerId] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const manualDisconnectRef = useRef(false);
  const reconnectTimerRef = useRef<number | null>(null);
  const connectRef = useRef<((roomCode: string, viewerToken: string) => void) | null>(null);
  const sessionCredsRef = useRef<{ roomCode: string; viewerToken: string } | null>(null);

  const clearReconnect = useCallback(() => {
    if (reconnectTimerRef.current !== null) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
  }, []);

  const connectWs = useCallback(
    (roomCode: string, viewerToken: string) => {
      clearReconnect();
      const ws = new WebSocket(buildAdminWsUrl(roomCode, viewerToken));
      wsRef.current = ws;

      ws.addEventListener("open", () => {
        setConnStatus("connected");
        setConnectedRoomCode(roomCode);
        setErrorMsg(null);
      });

      ws.addEventListener("message", (event) => {
        if (typeof event.data !== "string") {
          return;
        }
        let raw: unknown;
        try {
          raw = JSON.parse(event.data);
        } catch {
          return;
        }
        const parsed = v.safeParse(ServerToClientMessageSchema, raw);
        if (!parsed.success) {
          return;
        }
        const msg = parsed.output;
        switch (msg.type) {
          case "admin_welcome":
            setConnStatus("connected");
            setConnectedRoomCode(msg.roomCode);
            setLocked(msg.locked);
            setHostConnected(msg.hostConnected);
            setAdminCount(msg.adminCount);
            if (msg.snapshot !== null) {
              setSnapshot(msg.snapshot);
              if (msg.snapshot.stage.kind === "active" && msg.snapshot.stage.timer !== null) {
                const t = msg.snapshot.stage.timer;
                const ts = Date.now();
                setNowMs(ts);
                setTimerAnchor({
                  key: `${msg.snapshot.revision}`,
                  remainingSeconds: t.remainingSeconds,
                  running: t.running,
                  atMs: ts,
                });
              } else {
                setTimerAnchor(null);
              }
            }
            break;
          case "snapshot":
            setSnapshot(msg.snapshot);
            if (msg.snapshot.stage.kind === "active" && msg.snapshot.stage.timer !== null) {
              const t = msg.snapshot.stage.timer;
              const ts = Date.now();
              setNowMs(ts);
              setTimerAnchor({
                key: `${msg.snapshot.revision}`,
                remainingSeconds: t.remainingSeconds,
                running: t.running,
                atMs: ts,
              });
            } else {
              setTimerAnchor(null);
            }
            break;
          case "presence":
            setLocked(msg.locked);
            setHostConnected(msg.hostConnected);
            setAdminCount(msg.adminCount);
            break;
          case "room_error":
            setErrorMsg(msg.message);
            break;
          case "host_ready":
          case "request_sync":
          case "admin_command":
            break;
        }
      });

      ws.addEventListener("close", (event) => {
        if (wsRef.current === ws) {
          wsRef.current = null;
        }
        if (manualDisconnectRef.current) {
          return;
        }
        if (event.code === 4003) {
          sessionCredsRef.current = null;
          setConnStatus("disconnected");
          setConnectedRoomCode(null);
          setSnapshot(null);
          setErrorMsg("iPad 側で接続が解除されました。");
          return;
        }
        if (event.code === 4000) {
          sessionCredsRef.current = null;
          setConnStatus("disconnected");
          setConnectedRoomCode(null);
          setSnapshot(null);
          setErrorMsg("ルームがリセットされました。");
          return;
        }
        if (sessionCredsRef.current !== null) {
          setConnStatus("reconnecting");
          reconnectTimerRef.current = window.setTimeout(() => {
            const creds = sessionCredsRef.current;
            if (creds !== null && !manualDisconnectRef.current) {
              connectRef.current?.(creds.roomCode, creds.viewerToken);
            }
          }, 1500);
        }
      });
    },
    [clearReconnect],
  );

  useEffect(() => {
    connectRef.current = connectWs;
  }, [connectWs]);

  const joinRoom = useCallback(
    async (rawCode: string) => {
      const parsedCode = v.safeParse(RoomCodeSchema, rawCode);
      if (!parsedCode.success) {
        setErrorMsg("6桁のルームコード（例: ABC-234）を入力してください。");
        return;
      }
      const code = parsedCode.output;
      manualDisconnectRef.current = false;
      setConnStatus("joining");
      setErrorMsg(null);

      try {
        const storedToken = readStoredViewerToken(code);
        const res = await fetch(`/api/rooms/${encodeURIComponent(code)}/join`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ viewerToken: storedToken }),
        });
        const body: unknown = await res.json();
        if (!res.ok) {
          const errParsed = v.safeParse(ErrorBodySchema, body);
          setConnStatus("disconnected");
          setErrorMsg(
            errParsed.success ? errParsed.output.error.message : "ルームに接続できませんでした。",
          );
          return;
        }
        const okParsed = v.safeParse(JoinRoomResponseSchema, body);
        if (!okParsed.success) {
          setConnStatus("disconnected");
          setErrorMsg("サーバー応答の形式が不正です。");
          return;
        }
        storeViewerToken(code, okParsed.output.viewerToken);
        sessionCredsRef.current = {
          roomCode: okParsed.output.roomCode,
          viewerToken: okParsed.output.viewerToken,
        };
        setLocked(okParsed.output.locked);
        connectWs(okParsed.output.roomCode, okParsed.output.viewerToken);
      } catch {
        setConnStatus("disconnected");
        setErrorMsg("ネットワークに接続できませんでした。");
      }
    },
    [connectWs],
  );

  const disconnect = useCallback(() => {
    manualDisconnectRef.current = true;
    clearReconnect();
    wsRef.current?.close(1000, "admin_disconnect");
    wsRef.current = null;
    sessionCredsRef.current = null;
    setConnStatus("disconnected");
    setConnectedRoomCode(null);
    setSnapshot(null);
    setErrorMsg(null);
  }, [clearReconnect]);

  const sendCommand = useCallback((command: AdminRemoteCommand) => {
    const ws = wsRef.current;
    if (ws === null || ws.readyState !== WebSocket.OPEN) {
      return;
    }
    ws.send(JSON.stringify({ type: "admin_command", command }));
  }, []);

  // Auto-join if ?code=XXXXXX was supplied
  const autoJoinedRef = useRef(false);
  useEffect(() => {
    if (autoJoinedRef.current || initialCode === null) {
      return;
    }
    if (v.safeParse(RoomCodeSchema, initialCode).success) {
      autoJoinedRef.current = true;
      const timer = window.setTimeout(() => {
        void joinRoom(initialCode);
      }, 0);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [initialCode, joinRoom]);

  // Keep-alive ping
  useEffect(() => {
    if (connStatus !== "connected") {
      return;
    }
    const ping = window.setInterval(() => {
      const ws = wsRef.current;
      if (ws !== null && ws.readyState === WebSocket.OPEN) {
        ws.send('{"type":"ping"}');
      }
    }, 25_000);
    return () => window.clearInterval(ping);
  }, [connStatus]);

  // Smooth local countdown clock derived from latest snapshot anchor
  const anchorRunning = timerAnchor?.running ?? false;
  useEffect(() => {
    if (!anchorRunning) {
      return;
    }
    const interval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 500);
    return () => window.clearInterval(interval);
  }, [anchorRunning]);

  const displaySeconds: number | null =
    timerAnchor === null
      ? null
      : timerAnchor.running
        ? Math.max(
            0,
            timerAnchor.remainingSeconds - Math.floor(Math.max(0, nowMs - timerAnchor.atMs) / 1000),
          )
        : timerAnchor.remainingSeconds;

  // 'H' shortcut to toggle GM <-> Public Monitor
  useEffect(() => {
    if (connStatus !== "connected") {
      return;
    }
    const handleKey = (event: KeyboardEvent): void => {
      const tag = document.activeElement?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
        return;
      }
      if (event.key.toLowerCase() === "h") {
        setViewMode((prev) => (prev === "gm" ? "public" : "gm"));
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [connStatus]);

  useEffect(() => {
    return () => {
      manualDisconnectRef.current = true;
      clearReconnect();
      wsRef.current?.close(1000, "unmount");
    };
  }, [clearReconnect]);

  // Pairing Screen
  if (connStatus === "disconnected" || connStatus === "joining") {
    return (
      <main className="public-moon-bg flex min-h-dvh flex-col items-center justify-center px-4 py-10">
        <div className="w-full max-w-md rounded-3xl border border-amber-300/25 bg-[#101521]/95 p-7 shadow-2xl">
          <div className="mb-5 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-amber-300/35 bg-amber-300/15 text-amber-200">
                <Monitor className="h-6 w-6" />
              </span>
              <div>
                <h1 className="font-[var(--font-display)] text-xl font-bold text-stone-50">
                  PC 管理者ビュー
                </h1>
                <p className="text-xs text-stone-400">月影人狼 リアルタイム同期コンソール</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onExit}
              className="flex h-9 items-center gap-1 rounded-lg border border-white/12 bg-white/5 px-2.5 text-xs text-stone-300 hover:bg-white/10"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              戻る
            </button>
          </div>

          <p className="mb-5 text-xs leading-relaxed text-stone-300">
            iPad 上部の「PC連携」を押して表示された6桁コードを入力してください。
            接続後は新規接続ロックで他端末の覗き見を防げます。
          </p>

          <form
            onSubmit={(event) => {
              event.preventDefault();
              void joinRoom(codeInput);
            }}
            className="space-y-4"
          >
            <div>
              <label
                htmlFor="room-code-input"
                className="mb-1.5 block text-xs font-medium text-stone-300"
              >
                6桁ペアリングコード
              </label>
              <input
                id="room-code-input"
                type="text"
                autoFocus
                autoComplete="off"
                placeholder="ABC-234"
                value={codeInput}
                maxLength={10}
                onChange={(event) => setCodeInput(event.target.value.toUpperCase())}
                className="h-14 w-full rounded-2xl border border-white/20 bg-[#080a0f] text-center font-mono text-2xl font-bold tracking-[0.22em] text-amber-100 placeholder:text-stone-600 focus:border-amber-300 focus:outline-none"
              />
            </div>

            {errorMsg !== null && (
              <div className="rounded-xl border border-rose-400/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-100">
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={connStatus === "joining" || normalizeRoomCode(codeInput).length !== 6}
              className="flex h-13 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-300 via-amber-200 to-amber-300 text-base font-bold text-stone-950 shadow-lg disabled:opacity-40"
            >
              {connStatus === "joining" ? "接続中…" : "リアルタイム接続する"}
            </button>
          </form>
        </div>
      </main>
    );
  }

  const stage = snapshot?.stage ?? null;
  const activeStage = stage?.kind === "active" ? stage : null;
  const editingPlayer =
    activeStage !== null && editingPlayerId !== null
      ? (activeStage.players.find((p) => p.id === editingPlayerId) ?? null)
      : null;

  const isGameOver = activeStage?.phaseKind === "game_over";
  const revealSecrets = viewMode === "gm" || isGameOver;

  const handleUpdateNote = (playerId: string, note: PublicNote): void => {
    sendCommand({ kind: "update_public_note", playerId, note });
  };

  return (
    <div className="public-moon-bg min-h-dvh text-stone-100">
      {/* Admin Header Bar */}
      <header className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#090c14]/90 px-4 py-3 backdrop-blur-md lg:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <span
            className={`h-2.5 w-2.5 shrink-0 rounded-full ${
              hostConnected && connStatus === "connected"
                ? "bg-emerald-400"
                : "bg-amber-400 animate-gentle-pulse"
            }`}
          />
          <div className="min-w-0">
            <p className="truncate font-[var(--font-display)] text-base font-bold text-stone-50">
              {snapshot?.villageTitle ?? "月影人狼"}
              <span className="ml-2 font-sans text-xs font-medium text-stone-400">
                {activeStage !== null ? activeStage.phaseLabel : "セットアップ中"}
              </span>
            </p>
            <p className="text-[11px] text-stone-400">
              {connStatus === "reconnecting"
                ? "再接続中…"
                : hostConnected
                  ? "iPad 同期中"
                  : "iPad 待機中"}{" "}
              · 接続PC {adminCount}台
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {connectedRoomCode !== null && (
            <button
              type="button"
              onClick={() => setShowCode((prev) => !prev)}
              className="h-9 rounded-lg border border-white/12 bg-white/5 px-2.5 font-mono text-xs text-stone-300 hover:bg-white/10"
              title="クリックでルームコードを表示/非表示"
            >
              {showCode ? formatRoomCode(connectedRoomCode) : "•••-•••"}
            </button>
          )}

          {/* Lock Toggle */}
          <button
            type="button"
            onClick={() => sendCommand({ kind: "set_lock", locked: !locked })}
            className={`flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition ${
              locked
                ? "border-emerald-400/45 bg-emerald-500/15 text-emerald-100"
                : "border-amber-300/35 bg-amber-300/12 text-amber-100"
            }`}
          >
            {locked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
            {locked ? "ロック中" : "新規ロック"}
          </button>

          {/* View Mode Switcher */}
          <div className="flex overflow-hidden rounded-lg border border-white/15 bg-black/40 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode("gm")}
              className={`flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-semibold transition ${
                viewMode === "gm"
                  ? "bg-amber-300 text-stone-950"
                  : "text-stone-300 hover:text-stone-100"
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              GM神視点
            </button>
            <button
              type="button"
              onClick={() => setViewMode("public")}
              className={`flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-semibold transition ${
                viewMode === "public"
                  ? "bg-sky-300 text-stone-950"
                  : "text-stone-300 hover:text-stone-100"
              }`}
            >
              <Monitor className="h-3.5 w-3.5" />
              公開モニター
            </button>
          </div>

          <button
            type="button"
            onClick={disconnect}
            className="h-9 rounded-lg border border-white/15 bg-white/5 px-3 text-xs text-stone-300 hover:bg-white/10"
          >
            切断
          </button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl px-4 py-6 lg:px-6">
        {stage === null && (
          <div className="rounded-3xl border border-white/10 bg-[#101521]/85 p-12 text-center text-sm text-stone-300">
            iPad からの最新状態を受信しています…
          </div>
        )}

        {/* Setup Stage Preview */}
        {stage?.kind === "setup" && (
          <div className="grid gap-6 lg:grid-cols-12">
            <section className="rounded-3xl border border-white/12 bg-[#101521]/90 p-6 lg:col-span-5">
              <h2 className="mb-3 text-lg font-bold text-stone-50">
                参加メンバー準備中（{stage.setup.players.length}人）
              </h2>
              <div className="space-y-2">
                {stage.setup.players.map((draft, idx) => (
                  <div
                    key={draft.id}
                    className="flex items-center gap-3 rounded-xl border border-white/8 bg-[#0b0f18] px-3.5 py-2.5"
                  >
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/8 text-xs font-semibold tabular-nums text-amber-200">
                      {idx + 1}
                    </span>
                    <span className="text-sm font-medium text-stone-100">
                      {resolvePlayerName(draft.name, idx)}
                    </span>
                  </div>
                ))}
              </div>
            </section>

            <section className="rounded-3xl border border-white/12 bg-[#101521]/90 p-6 lg:col-span-7">
              <h2 className="mb-3 text-lg font-bold text-stone-50">役職編成（iPad 同期）</h2>
              <div className="flex flex-wrap gap-2">
                {getRoleSummaryEntries(stage.setup.roleCounts).map(({ role, count }) => (
                  <div
                    key={role}
                    className="flex items-center gap-2 rounded-2xl border border-white/12 bg-[#0b0f18] px-4 py-2.5"
                  >
                    <RoleEmblem role={role} size={32} />
                    <span className="text-sm font-semibold text-stone-100">
                      {ROLE_DEFINITIONS[role].name}
                    </span>
                    <span className="font-bold tabular-nums text-amber-200">×{count}</span>
                  </div>
                ))}
              </div>
              <p className="mt-5 text-xs text-stone-400">
                iPad
                側で「村を開始する」を押すと、この画面にリアルタイムで配役・進行状況が表示されます。
                （ショートカット：<kbd className="rounded bg-white/10 px-1.5 py-0.5">H</kbd> キーで
                GM神視点 / 公開モニターを切替）
              </p>
            </section>
          </div>
        )}

        {/* Active Match — Public Projector Mode */}
        {activeStage !== null && !revealSecrets && (
          <div className="space-y-6">
            <section className="flex flex-col items-center justify-between gap-5 rounded-3xl border border-white/12 bg-[#101521]/90 p-6 text-center lg:flex-row lg:text-left">
              <div>
                <p className="text-xs font-medium tracking-[0.28em] text-amber-200/80">
                  {activeStage.phaseLabel}
                </p>
                <h1 className="mt-1 font-[var(--font-display)] text-4xl font-bold text-stone-50">
                  {snapshot?.villageTitle ?? "月影人狼"}
                </h1>
                <div className="mt-3 flex flex-wrap justify-center gap-1.5 lg:justify-start">
                  {getRoleSummaryEntries(activeStage.roleCounts).map(({ role, count }) => (
                    <span
                      key={role}
                      className="rounded-full border border-white/12 bg-white/[0.04] px-3 py-1 text-xs tabular-nums text-stone-200"
                    >
                      {ROLE_DEFINITIONS[role].name} ×{count}
                    </span>
                  ))}
                </div>
              </div>

              {activeStage.timer !== null && (
                <div className="flex flex-col items-center gap-3 rounded-2xl border border-amber-300/25 bg-black/35 px-7 py-5">
                  <span
                    className={`font-[var(--font-display)] text-6xl font-bold tabular-nums tracking-wider ${
                      (displaySeconds ?? 0) === 0
                        ? "text-rose-300 animate-gentle-pulse"
                        : (displaySeconds ?? 0) <= 30
                          ? "text-amber-300"
                          : "text-stone-50"
                    }`}
                  >
                    {formatClock(displaySeconds ?? activeStage.timer.remainingSeconds)}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => sendCommand({ kind: "timer_toggle" })}
                      className="flex h-10 items-center gap-1.5 rounded-xl bg-amber-300 px-4 text-xs font-bold text-stone-950"
                    >
                      {activeStage.timer.running ? (
                        <Pause className="h-4 w-4" />
                      ) : (
                        <Play className="h-4 w-4" />
                      )}
                      {activeStage.timer.running ? "一時停止" : "再開"}
                    </button>
                    <button
                      type="button"
                      onClick={() => sendCommand({ kind: "timer_adjust", deltaSeconds: -30 })}
                      className="h-10 rounded-xl border border-white/15 bg-white/5 px-3 text-xs text-stone-200"
                    >
                      -30秒
                    </button>
                    <button
                      type="button"
                      onClick={() => sendCommand({ kind: "timer_adjust", deltaSeconds: 60 })}
                      className="h-10 rounded-xl border border-white/15 bg-white/5 px-3 text-xs text-stone-200"
                    >
                      +1分
                    </button>
                  </div>
                </div>
              )}
            </section>

            {/* Public Board (No secrets rendered in DOM!) */}
            <section className="rounded-3xl border border-white/12 bg-[#101521]/85 p-5">
              <h2 className="mb-3 text-sm font-semibold text-stone-200">
                公開CO・生存盤面（クリックで iPad へメモ反映）
              </h2>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {activeStage.players.map((player) => {
                  const isDead = player.status.state === "dead";
                  const deadText =
                    player.status.state === "dead"
                      ? `${player.status.day}日目 ${player.status.reason === "execution" ? "追放" : "犠牲"}`
                      : null;
                  const markStyle =
                    player.publicNote.mark === "white"
                      ? "border-emerald-400/45 bg-emerald-500/12"
                      : player.publicNote.mark === "black"
                        ? "border-rose-400/50 bg-rose-500/15"
                        : player.publicNote.mark === "suspect"
                          ? "border-amber-300/45 bg-amber-400/12"
                          : "border-white/10 bg-[#0b0f18]";

                  return (
                    <button
                      key={player.id}
                      type="button"
                      onClick={() => setEditingPlayerId(player.id)}
                      className={`flex min-h-[116px] flex-col justify-between rounded-2xl border p-4 text-left transition ${
                        isDead ? "border-white/8 bg-black/35 opacity-55" : markStyle
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-md bg-white/10 px-2 py-0.5 text-xs tabular-nums text-stone-200">
                          席 {player.seat}
                        </span>
                        <span className="text-xs text-stone-300">
                          {deadText ?? MARK_LABELS[player.publicNote.mark]}
                        </span>
                      </div>
                      <div>
                        <p className="truncate text-xl font-bold text-stone-50">{player.name}</p>
                        {player.publicNote.claim !== "none" && (
                          <span className="mt-1 inline-block rounded-md bg-amber-300/20 px-2 py-0.5 text-xs font-semibold text-amber-100">
                            {CLAIM_LABELS[player.publicNote.claim]}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {/* Active Match — GM Omniscient Console */}
        {activeStage !== null && revealSecrets && (
          <div className="space-y-5">
            {/* Telemetry Strip */}
            <div className="grid gap-4 lg:grid-cols-12">
              {/* Active iPad Holder */}
              <section className="rounded-3xl border border-white/12 bg-[#101521]/90 p-5 lg:col-span-4">
                <p className="text-xs font-medium tracking-widest text-amber-200/80">現在の進行</p>
                <p className="mt-1 text-xl font-bold text-stone-50">{activeStage.phaseLabel}</p>
                {activeStage.activeTurn !== null ? (
                  <div className="mt-3 flex items-center gap-3 rounded-2xl border border-amber-300/30 bg-amber-300/[0.08] p-3">
                    <RoleEmblem role={activeStage.activeTurn.role} size={42} className="shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-stone-50">
                        席{activeStage.activeTurn.seat}：{activeStage.activeTurn.playerName}
                        <span className="ml-1.5 text-xs font-medium text-amber-200">
                          ({ROLE_DEFINITIONS[activeStage.activeTurn.role].name})
                        </span>
                      </p>
                      <p className="text-xs text-stone-300">
                        {activeStage.activeTurn.completed
                          ? `入力完了${activeStage.activeTurn.actionSummary !== null ? ` · ${activeStage.activeTurn.actionSummary}` : ""}`
                          : activeStage.activeTurn.unlocked
                            ? "画面を表示中（入力待ち）"
                            : "iPad 受け渡し待ち（ロック中）"}
                      </p>
                    </div>
                  </div>
                ) : activeStage.winner !== null ? (
                  <p className="mt-3 rounded-xl bg-emerald-500/15 px-3 py-2 text-sm font-bold text-emerald-100">
                    {FACTION_LABELS[activeStage.winner.winner]} 勝利
                  </p>
                ) : (
                  <p className="mt-3 text-xs text-stone-400">全体公開画面を表示中です。</p>
                )}
              </section>

              {/* Remote Timer */}
              <section className="rounded-3xl border border-white/12 bg-[#101521]/90 p-5 lg:col-span-4">
                <p className="text-xs font-medium tracking-widest text-amber-200/80">
                  リモート議論タイマー
                </p>
                {activeStage.timer !== null ? (
                  <div className="mt-2">
                    <div className="flex items-baseline justify-between gap-2">
                      <span
                        className={`font-[var(--font-display)] text-4xl font-bold tabular-nums ${
                          (displaySeconds ?? 0) === 0
                            ? "text-rose-300"
                            : (displaySeconds ?? 0) <= 30
                              ? "text-amber-300"
                              : "text-stone-50"
                        }`}
                      >
                        {formatClock(displaySeconds ?? activeStage.timer.remainingSeconds)}
                      </span>
                      <span className="text-xs text-stone-400">
                        {activeStage.timer.running ? "カウント中" : "停止中"}
                      </span>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => sendCommand({ kind: "timer_toggle" })}
                        className="flex h-9 items-center gap-1 rounded-lg bg-amber-300 px-3 text-xs font-bold text-stone-950"
                      >
                        {activeStage.timer.running ? (
                          <Pause className="h-3.5 w-3.5" />
                        ) : (
                          <Play className="h-3.5 w-3.5" />
                        )}
                        {activeStage.timer.running ? "停止" : "再開"}
                      </button>
                      <button
                        type="button"
                        onClick={() => sendCommand({ kind: "timer_adjust", deltaSeconds: -30 })}
                        className="flex h-9 items-center gap-0.5 rounded-lg border border-white/12 bg-white/5 px-2.5 text-xs text-stone-200"
                      >
                        <Minus className="h-3 w-3" />
                        30s
                      </button>
                      <button
                        type="button"
                        onClick={() => sendCommand({ kind: "timer_adjust", deltaSeconds: 60 })}
                        className="flex h-9 items-center gap-0.5 rounded-lg border border-white/12 bg-white/5 px-2.5 text-xs text-stone-200"
                      >
                        <Plus className="h-3 w-3" />
                        60s
                      </button>
                      <button
                        type="button"
                        onClick={() => sendCommand({ kind: "timer_reset" })}
                        className="flex h-9 items-center gap-1 rounded-lg border border-white/12 bg-white/5 px-2.5 text-xs text-stone-300"
                      >
                        <RotateCcw className="h-3 w-3" />
                        戻す
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="mt-4 text-xs text-stone-400">
                    昼の議論フェーズになると、ここから iPad のタイマーを遠隔操作できます。
                  </p>
                )}
              </section>

              {/* Parity & Rope Meter */}
              <section className="rounded-3xl border border-white/12 bg-[#101521]/90 p-5 lg:col-span-4">
                <p className="text-xs font-medium tracking-widest text-amber-200/80">
                  生存陣営バランス・吊り縄
                </p>
                <div className="mt-3 grid grid-cols-4 gap-2 text-center">
                  <div className="rounded-xl bg-rose-500/12 p-2">
                    <p className="text-[11px] text-rose-200">人狼</p>
                    <p className="text-xl font-bold tabular-nums text-rose-100">
                      {activeStage.parity.aliveWolves}
                    </p>
                  </div>
                  <div className="rounded-xl bg-amber-500/12 p-2">
                    <p className="text-[11px] text-amber-200">狂人</p>
                    <p className="text-xl font-bold tabular-nums text-amber-100">
                      {activeStage.parity.aliveMadmen}
                    </p>
                  </div>
                  <div className="rounded-xl bg-emerald-500/12 p-2">
                    <p className="text-[11px] text-emerald-200">人間計</p>
                    <p className="text-xl font-bold tabular-nums text-emerald-100">
                      {activeStage.parity.aliveHumans}
                    </p>
                  </div>
                  <div className="rounded-xl bg-purple-500/12 p-2">
                    <p className="text-[11px] text-purple-200">妖狐</p>
                    <p className="text-xl font-bold tabular-nums text-purple-100">
                      {activeStage.parity.aliveFoxes}
                    </p>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-stone-300">
                    残り追放猶予：
                    <strong className="tabular-nums text-amber-200">
                      {" "}
                      {activeStage.parity.remainingExecutions} 回
                    </strong>
                  </span>
                  {activeStage.parity.powerPlayAlert && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/20 px-2.5 py-0.5 font-semibold text-rose-200">
                      <AlertTriangle className="h-3 w-3" />
                      PP警戒
                    </span>
                  )}
                </div>
              </section>
            </div>

            {/* Live Night / Vote Preview Banners */}
            {activeStage.night !== null && (
              <section className="flex flex-wrap items-center gap-3 rounded-2xl border border-indigo-300/25 bg-indigo-950/35 px-4 py-3 text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-indigo-100">
                  <Swords className="h-4 w-4 text-rose-300" />
                  襲撃予定：{findPlayerName(activeStage.players, activeStage.night.attackTargetId)}
                </span>
                <span className="inline-flex items-center gap-1.5 font-semibold text-indigo-100">
                  <Sparkles className="h-4 w-4 text-amber-300" />
                  占い先：{findPlayerName(activeStage.players, activeStage.night.seerTargetId)}
                </span>
                <span className="inline-flex items-center gap-1.5 font-semibold text-indigo-100">
                  <Shield className="h-4 w-4 text-emerald-300" />
                  護衛先：{findPlayerName(activeStage.players, activeStage.night.guardTargetId)}
                </span>
                {activeStage.night.gjPreview && (
                  <span className="rounded-full bg-emerald-400/25 px-3 py-1 font-bold text-emerald-100">
                    ✨ GJ（護衛成功）見込み
                  </span>
                )}
                {activeStage.night.foxCursePreview && (
                  <span className="rounded-full bg-purple-400/25 px-3 py-1 font-bold text-purple-100">
                    💀 妖狐呪殺 見込み
                  </span>
                )}
              </section>
            )}

            <div className="grid gap-5 lg:grid-cols-12">
              {/* Omniscient Seat Grid */}
              <section className="rounded-3xl border border-white/12 bg-[#101521]/90 p-5 lg:col-span-8">
                <h2 className="mb-3 text-sm font-semibold text-stone-200">
                  全プレイヤー神視点（公開CO / マークをクリックで iPad と双方向同期）
                </h2>
                <div className="grid gap-3 sm:grid-cols-2">
                  {activeStage.players.map((player) => {
                    const role = ROLE_DEFINITIONS[player.role];
                    const isDead = player.status.state === "dead";
                    const isActiveHolder = activeStage.activeTurn?.playerId === player.id;
                    const factionBorder =
                      role.faction === "werewolf"
                        ? "border-rose-400/40"
                        : role.faction === "fox"
                          ? "border-purple-400/45"
                          : "border-white/12";

                    const isAttacked = activeStage.night?.attackTargetId === player.id;
                    const isGuarded = activeStage.night?.guardTargetId === player.id;
                    const isDivined = activeStage.night?.seerTargetId === player.id;
                    const voteTally =
                      activeStage.voting?.tally.find((entry) => entry.candidateId === player.id)
                        ?.count ?? 0;

                    return (
                      <div
                        key={player.id}
                        className={`rounded-2xl border p-3.5 ${factionBorder} ${
                          isDead ? "bg-black/35 opacity-60" : "bg-[#0b0f18]"
                        } ${isActiveHolder ? "ring-2 ring-amber-300" : ""}`}
                      >
                        <div className="flex items-start gap-3">
                          <RoleEmblem role={player.role} size={42} className="shrink-0" />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <p className="truncate font-bold text-stone-50">
                                <span className="mr-1.5 text-xs tabular-nums text-stone-400">
                                  #{player.seat}
                                </span>
                                {player.name}
                              </p>
                              <span className="text-[11px] font-medium text-stone-300">
                                {player.status.state === "alive"
                                  ? "生存"
                                  : `${player.status.day}日目 ${
                                      player.status.reason === "execution"
                                        ? "追放"
                                        : player.status.reason === "curse"
                                          ? "呪殺"
                                          : "襲撃"
                                    }`}
                              </span>
                            </div>

                            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                              <span className="rounded-md bg-white/10 px-2 py-0.5 font-semibold text-amber-100">
                                {role.name}
                              </span>
                              {isAttacked && (
                                <span className="rounded-md bg-rose-500/25 px-1.5 py-0.5 text-rose-100">
                                  襲撃対象
                                </span>
                              )}
                              {isGuarded && (
                                <span className="rounded-md bg-emerald-500/25 px-1.5 py-0.5 text-emerald-100">
                                  護衛対象
                                </span>
                              )}
                              {isDivined && (
                                <span className="rounded-md bg-amber-500/25 px-1.5 py-0.5 text-amber-100">
                                  占い対象
                                </span>
                              )}
                              {voteTally > 0 && (
                                <span className="rounded-md bg-sky-500/25 px-1.5 py-0.5 font-bold tabular-nums text-sky-100">
                                  {voteTally}票
                                </span>
                              )}
                            </div>

                            {/* Quick inline public note sync */}
                            <div className="mt-2.5 flex flex-wrap items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setEditingPlayerId(player.id)}
                                className="rounded-lg border border-white/15 bg-white/5 px-2 py-1 text-[11px] text-stone-200 hover:bg-white/10"
                              >
                                {CLAIM_LABELS[player.publicNote.claim]} /{" "}
                                {MARK_LABELS[player.publicNote.mark]}
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Right Rail: Truth Log & Live Ballots */}
              <aside className="space-y-4 lg:col-span-4">
                {activeStage.voting !== null && activeStage.voting.ballots.length > 0 && (
                  <section className="rounded-3xl border border-sky-300/25 bg-[#101521]/90 p-4">
                    <h3 className="mb-2 text-xs font-semibold tracking-wider text-sky-200">
                      リアルタイム投票状況
                    </h3>
                    <div className="space-y-1.5">
                      {activeStage.voting.ballots.map((ballot) => (
                        <div
                          key={`${ballot.voterId}-${ballot.targetId}`}
                          className="rounded-lg bg-white/[0.04] px-2.5 py-1.5 text-xs text-stone-200"
                        >
                          {findPlayerName(activeStage.players, ballot.voterId)} →{" "}
                          {findPlayerName(activeStage.players, ballot.targetId)}
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                <section className="rounded-3xl border border-white/12 bg-[#101521]/90 p-4">
                  <h3 className="mb-2 text-xs font-semibold tracking-wider text-amber-200">
                    真実のタイムライン
                  </h3>
                  {activeStage.truthLog.length === 0 ? (
                    <p className="text-xs text-stone-400">まだログはありません。</p>
                  ) : (
                    <div className="max-h-[420px] space-y-1.5 overflow-y-auto pr-1">
                      {[...activeStage.truthLog].reverse().map((entry, idx) => (
                        <div
                          key={`${entry.kind}-${entry.day}-${idx}`}
                          className="rounded-lg border border-white/8 bg-[#0b0f18] px-2.5 py-1.5 text-xs leading-relaxed text-stone-200"
                        >
                          {describeTruthEntry(entry, activeStage.players)}
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </aside>
            </div>
          </div>
        )}
      </main>

      {/* Public Note Editor Modal (synced to iPad) */}
      {editingPlayer !== null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={() => setEditingPlayerId(null)}
        >
          <div
            className="w-full max-w-md rounded-3xl border border-white/15 bg-[#121723] p-5 shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <h3 className="mb-1 text-lg font-bold text-stone-50">
              席{editingPlayer.seat}：{editingPlayer.name} の公開メモ編集
            </h3>
            <p className="mb-4 text-xs text-stone-400">変更は即座に iPad 画面へ反映されます。</p>

            <p className="mb-2 text-xs font-medium text-stone-300">自己申告（CO）</p>
            <div className="mb-4 grid grid-cols-3 gap-2">
              {CLAIM_ORDER.map((claim) => (
                <button
                  key={claim}
                  type="button"
                  onClick={() =>
                    handleUpdateNote(editingPlayer.id, {
                      ...editingPlayer.publicNote,
                      claim,
                    })
                  }
                  className={`h-11 rounded-xl border text-xs font-semibold ${
                    editingPlayer.publicNote.claim === claim
                      ? "border-amber-300 bg-amber-300/20 text-amber-100"
                      : "border-white/10 bg-white/5 text-stone-300"
                  }`}
                >
                  {CLAIM_LABELS[claim]}
                </button>
              ))}
            </div>

            <p className="mb-2 text-xs font-medium text-stone-300">盤面マーク</p>
            <div className="mb-5 grid grid-cols-4 gap-2">
              {MARK_ORDER.map((mark) => (
                <button
                  key={mark}
                  type="button"
                  onClick={() =>
                    handleUpdateNote(editingPlayer.id, {
                      ...editingPlayer.publicNote,
                      mark,
                    })
                  }
                  className={`h-11 rounded-xl border text-xs font-semibold ${
                    editingPlayer.publicNote.mark === mark
                      ? "border-amber-300 bg-amber-300/20 text-amber-100"
                      : "border-white/10 bg-white/5 text-stone-300"
                  }`}
                >
                  {MARK_LABELS[mark]}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setEditingPlayerId(null)}
              className="h-12 w-full rounded-2xl bg-amber-300 text-sm font-bold text-stone-950"
            >
              閉じる
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

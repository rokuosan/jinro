import { useCallback, useEffect, useState } from "react";
import { applyGameAction, createMatch, getActivePassPlayer } from "../shared/game/index.ts";
import type { AnyGameAction, GameState, SetupConfig } from "../shared/game/index.ts";
import type { AdminRemoteCommand } from "../shared/live/index.ts";
import { soundscape } from "./audio/soundscape.ts";
import { useDiscussionTimer } from "./hooks/useDiscussionTimer.ts";
import { useHostLiveSync } from "./hooks/useHostLiveSync.ts";
import { useWakeLock } from "./hooks/useWakeLock.ts";
import { loadMutedPreference, loadSavedSetup, saveMutedPreference, saveSetup } from "./storage.ts";
import { AdminConsoleScreen } from "./ui/AdminConsoleScreen.tsx";
import { ChronicleViewerScreen } from "./ui/ChronicleViewerScreen.tsx";
import { DawnBriefingScreen } from "./ui/DawnBriefingScreen.tsx";
import { DayDiscussionScreen } from "./ui/DayDiscussionScreen.tsx";
import { GameOverScreen } from "./ui/GameOverScreen.tsx";
import { HandoffGateScreen } from "./ui/HandoffGateScreen.tsx";
import { HeaderBar } from "./ui/HeaderBar.tsx";
import { LiveSyncModal } from "./ui/LiveSyncModal.tsx";
import { NightIntroScreen } from "./ui/NightIntroScreen.tsx";
import { PrivateTurnScreen } from "./ui/PrivateTurnScreen.tsx";
import { RulesDrawerModal } from "./ui/RulesDrawerModal.tsx";
import { SetupScreen } from "./ui/SetupScreen.tsx";
import { TableReturnScreen } from "./ui/TableReturnScreen.tsx";
import { VoteResultScreen } from "./ui/VoteResultScreen.tsx";
import { VotingScreen } from "./ui/VotingScreen.tsx";

const MAX_UNDO_HISTORY = 10;

function readChronicleIdFromUrl(): string | null {
  if (typeof window === "undefined") {
    return null;
  }
  const value = new URLSearchParams(window.location.search).get("chronicle");
  return value !== null && value.length > 0 ? value : null;
}

function readAdminEntryFromUrl(): { readonly active: boolean; readonly code: string | null } {
  if (typeof window === "undefined") {
    return { active: false, code: null };
  }
  const params = new URLSearchParams(window.location.search);
  const pathIsAdmin = window.location.pathname === "/admin";
  const adminParam = params.get("admin");
  const codeParam = params.get("code");
  if (pathIsAdmin) {
    return { active: true, code: codeParam };
  }
  if (adminParam !== null) {
    return { active: true, code: adminParam.length > 0 ? adminParam : codeParam };
  }
  return { active: false, code: null };
}

function phaseBadge(state: GameState | null, sharedChronicleId: string | null): string {
  if (sharedChronicleId !== null) {
    return "感想戦ログ閲覧";
  }
  if (state === null) {
    return "セットアップ";
  }
  switch (state.phase.kind) {
    case "role_reveal":
      return `役職配布 (${state.phase.cursor + 1}/${state.phase.queue.length})`;
    case "awaiting_reveal":
      return state.phase.pending.type === "vote"
        ? `${state.phase.pending.day}日目・開票待機`
        : state.phase.pending.type === "dawn"
          ? `${state.phase.pending.day}日目・夜明け待機`
          : "役職配布完了・待機";
    case "dawn_briefing":
      return `${state.phase.day}日目・朝`;
    case "day_discussion":
      return `${state.phase.day}日目・議論`;
    case "day_voting":
      return state.phase.round === 2
        ? `${state.phase.day}日目・決選投票`
        : `${state.phase.day}日目・投票`;
    case "vote_result":
      return `${state.phase.day}日目・投票結果`;
    case "night_intro":
      return `${state.phase.day}日目・夜開始`;
    case "night_action":
      return `${state.phase.day}日目・夜 (${state.phase.cursor + 1}/${state.phase.queue.length})`;
    case "game_over":
      return "ゲーム終了";
  }
}

export function App() {
  const [adminEntry, setAdminEntry] = useState<{
    readonly active: boolean;
    readonly code: string | null;
  }>(() => readAdminEntryFromUrl());
  const [setup, setSetup] = useState<SetupConfig>(() => loadSavedSetup());
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [history, setHistory] = useState<Array<GameState>>([]);
  const [muted, setMuted] = useState<boolean>(() => loadMutedPreference());
  const [rulesOpen, setRulesOpen] = useState(false);
  const [liveSyncOpen, setLiveSyncOpen] = useState(false);
  const [errorToast, setErrorToast] = useState<string | null>(null);
  const [sharedChronicleId, setSharedChronicleId] = useState<string | null>(() =>
    readChronicleIdFromUrl(),
  );

  useEffect(() => {
    soundscape.setMuted(muted);
  }, [muted]);

  useEffect(() => {
    saveSetup(setup);
  }, [setup]);

  useEffect(() => {
    if (errorToast === null) {
      return;
    }
    const timer = window.setTimeout(() => setErrorToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [errorToast]);

  const activeGame =
    !adminEntry.active && gameState !== null && gameState.phase.kind !== "game_over";
  useWakeLock(activeGame);

  const timerController = useDiscussionTimer(gameState);

  const dispatch = useCallback((action: AnyGameAction, pushUndo = true) => {
    setGameState((current) => {
      if (current === null) {
        return current;
      }
      const result = applyGameAction(current, action);
      if (!result.ok) {
        setErrorToast(result.error ?? "操作を実行できませんでした。");
        return current;
      }
      if (pushUndo && action.type !== "UPDATE_PUBLIC_NOTE") {
        setHistory((prev) => [...prev.slice(-(MAX_UNDO_HISTORY - 1)), current]);
      }

      const prevKind = current.phase.kind;
      const nextKind = result.state.phase.kind;
      if (action.type === "UNLOCK_CURRENT_PLAYER") {
        soundscape.play("unlock");
      } else if (action.type === "COMPLETE_PLAYER_HANDOFF") {
        soundscape.play("lock");
      } else if (
        action.type === "SUBMIT_ROLE_REVEAL_ACTION" ||
        action.type === "SUBMIT_NIGHT_ACTION" ||
        action.type === "CAST_SECRET_VOTE"
      ) {
        soundscape.play("select");
      }
      if (nextKind !== prevKind) {
        if (nextKind === "dawn_briefing") {
          soundscape.play("dawn");
        } else if (nextKind === "night_intro") {
          soundscape.play("night");
        } else if (nextKind === "vote_result") {
          soundscape.play("verdict");
        } else if (nextKind === "game_over") {
          soundscape.play("victory");
        }
      }
      return result.state;
    });
  }, []);

  const handleRemoteCommand = useCallback(
    (command: AdminRemoteCommand) => {
      switch (command.kind) {
        case "timer_toggle":
          timerController.toggle();
          break;
        case "timer_adjust":
          timerController.adjust(command.deltaSeconds);
          break;
        case "timer_reset":
          timerController.reset();
          break;
        case "update_public_note":
          dispatch(
            {
              type: "UPDATE_PUBLIC_NOTE",
              playerId: command.playerId,
              note: command.note,
            },
            false,
          );
          break;
        case "set_lock":
          break;
      }
    },
    [dispatch, timerController],
  );

  const liveSync = useHostLiveSync({
    setup,
    gameState,
    timer: timerController.timer,
    onRemoteCommand: handleRemoteCommand,
  });

  if (adminEntry.active) {
    return (
      <AdminConsoleScreen
        initialCode={adminEntry.code}
        onExit={() => {
          if (typeof window !== "undefined") {
            const url = new URL(window.location.href);
            if (url.pathname === "/admin") {
              url.pathname = "/";
            }
            url.searchParams.delete("admin");
            url.searchParams.delete("code");
            window.history.replaceState({}, "", url.toString());
          }
          setAdminEntry({ active: false, code: null });
        }}
      />
    );
  }

  const isPrivateMode =
    gameState !== null &&
    (gameState.phase.kind === "role_reveal" ||
      gameState.phase.kind === "night_action" ||
      (gameState.phase.kind === "day_voting" && gameState.rules.votingMode === "secret_pass"));

  const handleStartMatch = (): void => {
    try {
      const created = createMatch(setup);
      setHistory([]);
      setSharedChronicleId(null);
      setGameState(created);
      soundscape.play("night");
    } catch (error: unknown) {
      setErrorToast(error instanceof Error ? error.message : "村を開始できませんでした。");
    }
  };

  const handleUndo = (): void => {
    const previous = history.at(-1);
    if (previous === undefined) {
      return;
    }
    if (!window.confirm("直前の操作を取り消して1手前に戻しますか？")) {
      return;
    }
    setHistory((prev) => prev.slice(0, -1));
    setGameState(previous);
  };

  const handleReturnSetup = (): void => {
    if (
      gameState !== null &&
      gameState.phase.kind !== "game_over" &&
      !window.confirm("進行中のゲームを終了して設定画面へ戻りますか？")
    ) {
      return;
    }
    setGameState(null);
    setHistory([]);
  };

  const handleToggleMute = (): void => {
    setMuted((prev) => {
      const next = !prev;
      saveMutedPreference(next);
      return next;
    });
  };

  const handleExitChronicleViewer = (): void => {
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.delete("chronicle");
      window.history.replaceState({}, "", url.toString());
    }
    setSharedChronicleId(null);
  };

  const activePassPlayer = gameState === null ? null : getActivePassPlayer(gameState);

  return (
    <div className="min-h-dvh bg-[#080a0f] text-stone-100">
      <HeaderBar
        villageTitle={gameState?.villageTitle ?? setup.villageTitle}
        badge={phaseBadge(gameState, sharedChronicleId)}
        isPrivateMode={isPrivateMode}
        muted={muted}
        canUndo={history.length > 0 && gameState?.phase.kind !== "game_over"}
        showGameActions={gameState !== null && sharedChronicleId === null}
        liveSync={liveSync.syncState}
        onOpenLiveSync={() => setLiveSyncOpen(true)}
        onToggleMute={handleToggleMute}
        onOpenRules={() => setRulesOpen(true)}
        onUndo={handleUndo}
        onReturnSetup={handleReturnSetup}
      />

      {sharedChronicleId !== null ? (
        <ChronicleViewerScreen chronicleId={sharedChronicleId} onExit={handleExitChronicleViewer} />
      ) : gameState === null ? (
        <SetupScreen
          setup={setup}
          onChange={setSetup}
          onStart={handleStartMatch}
          onOpenRules={() => setRulesOpen(true)}
          onOpenAdminConsole={() => {
            if (typeof window !== "undefined") {
              const url = new URL(window.location.href);
              url.pathname = "/admin";
              window.history.replaceState({}, "", url.toString());
            }
            setAdminEntry({ active: true, code: null });
          }}
        />
      ) : gameState.phase.kind === "role_reveal" && activePassPlayer !== null ? (
        gameState.phase.unlocked ? (
          <PrivateTurnScreen
            key={`reveal-${activePassPlayer.id}`}
            state={gameState}
            actor={activePassPlayer}
            mode="role_reveal"
            onSubmitRoleReveal={(submission) =>
              dispatch({ type: "SUBMIT_ROLE_REVEAL_ACTION", submission })
            }
            onSubmitNightAction={(submission) =>
              dispatch({ type: "SUBMIT_NIGHT_ACTION", submission })
            }
            onCompleteHandoff={() => dispatch({ type: "COMPLETE_PLAYER_HANDOFF" })}
          />
        ) : (
          <HandoffGateScreen
            key={`reveal-gate-${activePassPlayer.id}`}
            player={activePassPlayer}
            currentStep={gameState.phase.cursor + 1}
            totalSteps={gameState.phase.queue.length}
            phaseTitle="役職配布"
            instruction={`iPad を「${activePassPlayer.name}」さんに渡してください。周囲から見えない角度で役職を確認してください。`}
            holdEnabled={gameState.rules.holdToUnlock}
            onUnlock={() => dispatch({ type: "UNLOCK_CURRENT_PLAYER" })}
          />
        )
      ) : gameState.phase.kind === "awaiting_reveal" ? (
        <TableReturnScreen
          state={gameState}
          onReveal={() => dispatch({ type: "REVEAL_PENDING_PHASE" })}
        />
      ) : gameState.phase.kind === "dawn_briefing" ? (
        <DawnBriefingScreen
          state={gameState}
          onAdvance={() => dispatch({ type: "ADVANCE_FROM_DAWN" })}
        />
      ) : gameState.phase.kind === "day_discussion" ? (
        <DayDiscussionScreen
          key={`discuss-${gameState.phase.day}`}
          state={gameState}
          secondsLeft={timerController.timer?.remainingSeconds ?? gameState.phase.durationSeconds}
          running={timerController.timer?.running ?? true}
          onToggleTimer={timerController.toggle}
          onAdjustTimer={timerController.adjust}
          onUpdateNote={(playerId, note) =>
            dispatch({ type: "UPDATE_PUBLIC_NOTE", playerId, note }, false)
          }
          onStartVoting={() => dispatch({ type: "START_DAY_VOTING" })}
        />
      ) : gameState.phase.kind === "day_voting" ? (
        <VotingScreen
          key={`vote-${gameState.phase.day}-${gameState.phase.round}-${gameState.phase.cursor}`}
          state={gameState}
          onUnlock={() => dispatch({ type: "UNLOCK_CURRENT_PLAYER" })}
          onCastSecretVote={(targetId) => dispatch({ type: "CAST_SECRET_VOTE", targetId })}
          onCompleteHandoff={() => dispatch({ type: "COMPLETE_PLAYER_HANDOFF" })}
          onResolveTabletopVote={(resolution) =>
            dispatch({ type: "RESOLVE_TABLETOP_VOTE", resolution })
          }
          onSwitchVotingMode={(mode) => dispatch({ type: "SWITCH_VOTING_MODE", mode })}
        />
      ) : gameState.phase.kind === "vote_result" ? (
        <VoteResultScreen
          key={`vote-result-${gameState.phase.day}-${gameState.phase.round}`}
          state={gameState}
          onAdvance={() => dispatch({ type: "ADVANCE_FROM_VOTE_RESULT" })}
        />
      ) : gameState.phase.kind === "night_intro" ? (
        <NightIntroScreen
          state={gameState}
          onStartNight={() => dispatch({ type: "START_NIGHT_PASS" })}
        />
      ) : gameState.phase.kind === "night_action" && activePassPlayer !== null ? (
        gameState.phase.unlocked ? (
          <PrivateTurnScreen
            key={`night-${gameState.phase.day}-${activePassPlayer.id}`}
            state={gameState}
            actor={activePassPlayer}
            mode="night_action"
            onSubmitRoleReveal={(submission) =>
              dispatch({ type: "SUBMIT_ROLE_REVEAL_ACTION", submission })
            }
            onSubmitNightAction={(submission) =>
              dispatch({ type: "SUBMIT_NIGHT_ACTION", submission })
            }
            onCompleteHandoff={() => dispatch({ type: "COMPLETE_PLAYER_HANDOFF" })}
          />
        ) : (
          <HandoffGateScreen
            key={`night-gate-${gameState.phase.day}-${activePassPlayer.id}`}
            player={activePassPlayer}
            currentStep={gameState.phase.cursor + 1}
            totalSteps={gameState.phase.queue.length}
            phaseTitle={`${gameState.phase.day}日目・夜の行動`}
            instruction={`iPad を「${activePassPlayer.name}」さんに渡してください。周囲から見えない角度で操作してください。`}
            holdEnabled={gameState.rules.holdToUnlock}
            onUnlock={() => dispatch({ type: "UNLOCK_CURRENT_PLAYER" })}
          />
        )
      ) : gameState.phase.kind === "game_over" ? (
        <GameOverScreen
          state={gameState}
          onRematch={handleStartMatch}
          onReturnSetup={handleReturnSetup}
        />
      ) : null}

      <RulesDrawerModal
        open={rulesOpen}
        roleCounts={gameState?.roleCounts ?? setup.roleCounts}
        onClose={() => setRulesOpen(false)}
      />

      <LiveSyncModal
        open={liveSyncOpen}
        isGameInProgress={activeGame}
        syncState={liveSync.syncState}
        onStart={() => void liveSync.startSession()}
        onStop={liveSync.stopSession}
        onSetLocked={liveSync.setLocked}
        onRevokeAdmins={liveSync.revokeAdmins}
        onClose={() => setLiveSyncOpen(false)}
      />

      {errorToast !== null && (
        <div
          role="alert"
          className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-2xl border border-rose-300/40 bg-rose-950/95 px-5 py-3 text-sm font-medium text-rose-100 shadow-2xl"
        >
          {errorToast}
        </div>
      )}
    </div>
  );
}

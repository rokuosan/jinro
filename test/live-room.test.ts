import { SELF } from "cloudflare:test";
import * as v from "valibot";
import { describe, expect, it } from "vite-plus/test";
import {
  DEFAULT_RULES,
  applyGameAction,
  createEmptyRoleCounts,
  createMatch,
  createPlayerDrafts,
  getActivePassPlayer,
} from "../src/shared/game/index.ts";
import type { GameState } from "../src/shared/game/index.ts";
import {
  ServerToClientMessageSchema,
  buildLiveRoomSnapshot,
  formatRoomCode,
  normalizeRoomCode,
} from "../src/shared/live/index.ts";
import type { ServerToClientMessage } from "../src/shared/live/index.ts";

async function readNextServerMessage(ws: WebSocket): Promise<ServerToClientMessage> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("WebSocket message timed out")), 3000);
    ws.addEventListener(
      "message",
      (event) => {
        clearTimeout(timer);
        if (typeof event.data !== "string") {
          reject(new Error("Expected string WebSocket message"));
          return;
        }
        const parsed = v.safeParse(ServerToClientMessageSchema, JSON.parse(event.data));
        if (!parsed.success) {
          reject(new Error(`Unexpected server message shape: ${event.data}`));
          return;
        }
        resolve(parsed.output);
      },
      { once: true },
    );
  });
}

async function readMatching<T>(
  ws: WebSocket,
  select: (msg: ServerToClientMessage) => T | undefined,
  label: string,
): Promise<T> {
  for (let i = 0; i < 10; i += 1) {
    const msg = await readNextServerMessage(ws);
    const matched = select(msg);
    if (matched !== undefined) {
      return matched;
    }
  }
  throw new Error(`Did not receive expected message: ${label}`);
}

describe("live room protocol and snapshot builder", () => {
  it("normalizes and formats 6-character room codes", () => {
    expect(normalizeRoomCode("ab c-234")).toBe("ABC234");
    expect(formatRoomCode("abc234")).toBe("ABC-234");
  });

  it("builds omniscient snapshots with GJ preview, fox curse preview, and parity", () => {
    const setup = {
      villageTitle: "月影ライブ村",
      players: createPlayerDrafts(6),
      roleCounts: {
        ...createEmptyRoleCounts(),
        werewolf: 1,
        seer: 1,
        knight: 1,
        fox: 1,
        villager: 2,
      },
      rules: DEFAULT_RULES,
    };
    const setupSnapshot = buildLiveRoomSnapshot({
      setup,
      gameState: null,
      timer: null,
      revision: 1,
      now: "2026-12-30T00:00:00.000Z",
    });
    expect(setupSnapshot.stage.kind).toBe("setup");

    const roles = ["werewolf", "seer", "knight", "fox", "villager", "villager"] as const;
    let state: GameState = {
      ...createMatch(setup, { rng: () => 0.1, now: "2026-12-30T00:00:00.000Z" }),
      day: 1,
      players: roles.map((role, index) => ({
        id: `p-${index + 1}`,
        name: `プレイヤー ${index + 1}`,
        seat: index + 1,
        role,
        status: { state: "alive" },
        publicNote: { claim: "none", mark: "neutral" },
      })),
      phase: { kind: "night_intro", day: 1 },
    };

    // Allows UPDATE_PUBLIC_NOTE even during night_intro
    const noteRes = applyGameAction(state, {
      type: "UPDATE_PUBLIC_NOTE",
      playerId: "p-2",
      note: { claim: "seer", mark: "white" },
    });
    expect(noteRes.ok).toBe(true);
    state = noteRes.state;

    state = applyGameAction(state, { type: "START_NIGHT_PASS" }).state;
    while (state.phase.kind === "night_action" && state.phase.cursor < 3) {
      state = applyGameAction(state, { type: "UNLOCK_CURRENT_PLAYER" }).state;
      const actor = getActivePassPlayer(state);
      if (actor?.role === "werewolf") {
        state = applyGameAction(state, {
          type: "SUBMIT_NIGHT_ACTION",
          submission: { kind: "attack", targetId: "p-2", signal: "stealth" },
        }).state;
      } else if (actor?.role === "seer") {
        state = applyGameAction(state, {
          type: "SUBMIT_NIGHT_ACTION",
          submission: { kind: "divine", targetId: "p-4" },
        }).state;
      } else if (actor?.role === "knight") {
        state = applyGameAction(state, {
          type: "SUBMIT_NIGHT_ACTION",
          submission: { kind: "guard", targetId: "p-2" },
        }).state;
      }
      state = applyGameAction(state, { type: "COMPLETE_PLAYER_HANDOFF" }).state;
    }

    const nightSnapshot = buildLiveRoomSnapshot({
      setup,
      gameState: state,
      timer: null,
      revision: 2,
      now: "2026-12-30T00:01:00.000Z",
    });
    expect(nightSnapshot.stage.kind).toBe("active");
    if (nightSnapshot.stage.kind === "active") {
      expect(nightSnapshot.stage.night?.gjPreview).toBe(true);
      expect(nightSnapshot.stage.night?.foxCursePreview).toBe(true);
      expect(nightSnapshot.stage.parity.aliveWolves).toBe(1);
      expect(nightSnapshot.stage.parity.aliveFoxes).toBe(1);
      expect(nightSnapshot.stage.parity.aliveHumans).toBe(4);
      expect(nightSnapshot.stage.parity.remainingExecutions).toBe(2);
    }
  });
});

describe("LiveRoomVault Durable Object and WebSocket sync", () => {
  it("supports pairing, lock enforcement, reconnect tokens, sync, remote commands, and revoke", async () => {
    const createRes = await SELF.fetch("https://example.com/api/rooms", { method: "POST" });
    expect(createRes.status).toBe(201);
    const created = await createRes.json<{ ok: boolean; roomCode: string; hostToken: string }>();
    expect(created.ok).toBe(true);
    expect(created.roomCode).toHaveLength(6);

    const infoRes = await SELF.fetch(`https://example.com/api/rooms/${created.roomCode}/info`);
    expect(infoRes.status).toBe(200);
    const info = await infoRes.json<{
      locked: boolean;
      adminCount: number;
      hostConnected: boolean;
    }>();
    expect(info.locked).toBe(false);
    expect(info.adminCount).toBe(0);

    // Non-WebSocket request rejected with 426
    const nonWsRes = await SELF.fetch(
      `https://example.com/api/rooms/${created.roomCode}/ws?role=host&token=${created.hostToken}`,
    );
    expect(nonWsRes.status).toBe(426);

    // Bad host token rejected
    const badHostWs = await SELF.fetch(
      `https://example.com/api/rooms/${created.roomCode}/ws?role=host&token=invalid_token_123456789012345678`,
      { headers: { upgrade: "websocket" } },
    );
    expect(badHostWs.status).toBe(401);

    // Host connects
    const hostUpgrade = await SELF.fetch(
      `https://example.com/api/rooms/${created.roomCode}/ws?role=host&token=${created.hostToken}`,
      { headers: { upgrade: "websocket" } },
    );
    expect(hostUpgrade.status).toBe(101);
    const hostWs = hostUpgrade.webSocket;
    expect(hostWs).toBeTruthy();
    if (hostWs === null || hostWs === undefined) {
      return;
    }
    hostWs.accept();
    const hostReady = await readMatching(
      hostWs,
      (msg) => (msg.type === "host_ready" ? msg : undefined),
      "host_ready",
    );
    expect(hostReady.roomCode).toBe(created.roomCode);

    // Admin joins and gets viewerToken
    const joinRes = await SELF.fetch(`https://example.com/api/rooms/${created.roomCode}/join`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ viewerToken: null }),
    });
    expect(joinRes.status).toBe(200);
    const joined = await joinRes.json<{ ok: boolean; viewerToken: string }>();
    expect(joined.ok).toBe(true);

    // Admin connects WS
    const adminUpgrade = await SELF.fetch(
      `https://example.com/api/rooms/${created.roomCode}/ws?role=admin&token=${joined.viewerToken}`,
      { headers: { upgrade: "websocket" } },
    );
    expect(adminUpgrade.status).toBe(101);
    const adminWs = adminUpgrade.webSocket;
    expect(adminWs).toBeTruthy();
    if (adminWs === null || adminWs === undefined) {
      return;
    }
    adminWs.accept();
    const adminWelcome = await readMatching(
      adminWs,
      (msg) => (msg.type === "admin_welcome" ? msg : undefined),
      "admin_welcome",
    );
    expect(adminWelcome.adminCount).toBe(1);

    // Host pushes snapshot -> Admin receives snapshot
    const snapshot = buildLiveRoomSnapshot({
      setup: {
        villageTitle: "同期村",
        players: createPlayerDrafts(6),
        roleCounts: {
          ...createEmptyRoleCounts(),
          werewolf: 1,
          madman: 1,
          seer: 1,
          knight: 1,
          villager: 2,
        },
        rules: DEFAULT_RULES,
      },
      gameState: null,
      timer: null,
      revision: 1,
      now: "2026-12-30T00:00:00.000Z",
    });

    const adminSnapshotPromise = readMatching(
      adminWs,
      (msg) => (msg.type === "snapshot" ? msg : undefined),
      "snapshot",
    );
    hostWs.send(JSON.stringify({ type: "host_sync", snapshot }));
    const received = await adminSnapshotPromise;
    expect(received.snapshot.villageTitle).toBe("同期村");

    // Admin locks room via command
    const lockedPresencePromise = readMatching(
      hostWs,
      (msg) => (msg.type === "presence" && msg.locked ? msg : undefined),
      "presence(locked=true)",
    );
    adminWs.send(
      JSON.stringify({ type: "admin_command", command: { kind: "set_lock", locked: true } }),
    );
    const lockedPresence = await lockedPresencePromise;
    expect(lockedPresence.locked).toBe(true);

    // New unapproved viewer rejected while locked
    const blockedJoin = await SELF.fetch(`https://example.com/api/rooms/${created.roomCode}/join`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ viewerToken: null }),
    });
    expect(blockedJoin.status).toBe(403);

    // Already-approved viewerToken can still reconnect while locked
    const reconnectJoin = await SELF.fetch(
      `https://example.com/api/rooms/${created.roomCode}/join`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ viewerToken: joined.viewerToken }),
      },
    );
    expect(reconnectJoin.status).toBe(200);

    // Admin sends remote timer_adjust command -> host receives it
    const hostCmdPromise = readMatching(
      hostWs,
      (msg) => (msg.type === "admin_command" ? msg : undefined),
      "admin_command",
    );
    adminWs.send(
      JSON.stringify({
        type: "admin_command",
        command: { kind: "timer_adjust", deltaSeconds: 60 },
      }),
    );
    const hostCmd = await hostCmdPromise;
    expect(hostCmd.command.kind).toBe("timer_adjust");
    if (hostCmd.command.kind === "timer_adjust") {
      expect(hostCmd.command.deltaSeconds).toBe(60);
    }

    // Host revokes all admins -> previous viewerToken is rejected while locked
    const zeroAdminPromise = readMatching(
      hostWs,
      (msg) => (msg.type === "presence" && msg.adminCount === 0 ? msg : undefined),
      "presence(adminCount=0)",
    );
    hostWs.send(JSON.stringify({ type: "host_revoke_admins" }));
    const zeroAdmin = await zeroAdminPromise;
    expect(zeroAdmin.adminCount).toBe(0);
    const revokedJoin = await SELF.fetch(`https://example.com/api/rooms/${created.roomCode}/join`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ viewerToken: joined.viewerToken }),
    });
    expect(revokedJoin.status).toBe(403);

    hostWs.close(1000, "done");
  });
});

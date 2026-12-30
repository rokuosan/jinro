import { bindings, defineConfig, exports } from "cf/config";
import * as entrypoint from "./src/worker/index.ts" with { type: "cf-worker" };

export default defineConfig({
  worker: {
    name: "jinro",
    compatibilityDate: "2026-12-15",
    entrypoint,
    assets: {
      notFoundHandling: "single-page-application",
      runWorkerFirst: ["/api/*"],
    },
    observability: {
      enabled: true,
    },
    exports: {
      ChronicleVault: exports.durableObject({ storage: "sqlite" }),
      LiveRoomVault: exports.durableObject({ storage: "sqlite" }),
    },
    env: {
      APP_NAME: bindings.text("月影人狼 — Tsukikage Jinro"),
      CHRONICLE_VAULT: bindings.durableObject({
        worker: "jinro",
        exportName: "ChronicleVault",
      }),
      LIVE_ROOM_VAULT: bindings.durableObject({
        worker: "jinro",
        exportName: "LiveRoomVault",
      }),
    },
  },
});

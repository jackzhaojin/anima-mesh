import "../providers/node-providers.js"; // register subprocess providers (Node entrypoint)
import type { InstanceStore } from "../instance/store.js";
import { FsInstanceStore } from "../instance/store-fs.js";
import { nodeSourceFs } from "../sources/local-files.js";
import { localMsGraphTokenManager } from "../sources/msgraph-auth-file.js";
import { localBrainOpener } from "../brains/local.js";
import { heartbeatCore, type HeartbeatCoreOptions, type HeartbeatResult } from "./heartbeat-core.js";
import { writeRunTraces } from "../telemetry/files.js";

export {
  PERIOD_HOURS,
  type HeartbeatDecision,
  type HeartbeatFailure,
  type HeartbeatResult,
} from "./heartbeat-core.js";

/**
 * Node convenience wrapper over heartbeat-core: defaults the store to the
 * local filesystem and ensures CLI providers are registered. Workers import
 * heartbeat-core directly with a remote store.
 */
export interface HeartbeatOptions extends Omit<HeartbeatCoreOptions, "store"> {
  /** Filesystem instance root; ignored when `store` is provided. */
  instanceRoot?: string;
  /** The storage seam. Default: FsInstanceStore(instanceRoot). */
  store?: InstanceStore;
}

export async function heartbeat(options: HeartbeatOptions): Promise<HeartbeatResult> {
  const { instanceRoot, store, ...rest } = options;
  const resolved =
    store ??
    (() => {
      if (!instanceRoot) throw new Error("heartbeat: provide `store` or `instanceRoot`");
      return new FsInstanceStore(instanceRoot);
    })();
  // Node tier: sources may read local working trees (caller can still override).
  const result = await heartbeatCore({
    sourceFs: nodeSourceFs,
    ...(resolved instanceof FsInstanceStore ? {
      msGraphToken: localMsGraphTokenManager(resolved.root, {
        env: rest.providerCtx?.env ?? resolved.instanceEnv(), fetchImpl: rest.providerCtx?.fetchImpl,
        log: rest.onProgress,
      }),
    } : {}),
    // Linked brains' sibling checkouts resolve against this instance's root.
    openLocalBrain: localBrainOpener(resolved.root),
    ...rest,
    store: resolved,
  });
  // v3.2: each run's spans as a trace file, when the brain opted in. Never fails the beat.
  await writeRunTraces(resolved, result.runs).catch(() => []);
  return result;
}

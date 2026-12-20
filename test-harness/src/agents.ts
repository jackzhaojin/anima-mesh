import { runDirectionCore } from "../../src/harness/direction-core.js";
import { localBrainOpener } from "../../src/brains/local.js";
import { nodeSourceFs } from "../../src/sources/local-files.js";
import type { AgentWorkerProvider } from "../../src/providers/types.js";
import { World } from "./world.js";

export interface AgentTurn {
  brain: string;
  sender: string;
  ask: string;
  reply: string;
  /** Drafts this run wrote or changed, relative to the brain's drafts dir. */
  drafts: string[];
  runId: string;
  ok: boolean;
  error?: string;
}

/**
 * A person asks the agent in a brain for something: one engine direction
 * run, exactly as a chat message would start one. The agent reads its brain
 * (and, through the `brains` source, what linked brains share), and ends
 * with draft-request blocks that the engine path-jails into the drafts dir.
 */
export async function askAgent(
  world: World,
  brain: string,
  sender: string,
  ask: string,
  provider: AgentWorkerProvider,
  env: Record<string, string | undefined>,
): Promise<AgentTurn> {
  const store = world.store(brain);
  const before = world.drafts(brain);
  // The engine names a run's report by the first 8 characters of its id: they must differ run to run.
  const runId = `${Math.random().toString(16).slice(2, 10)}-${world.clock.date()}-${brain}`;
  try {
    const report = await runDirectionCore({
      store,
      message: {
        channel: "harness",
        sender,
        text: ask,
        receivedAt: world.clock.now().toISOString(),
        audience: "direct",
      },
      provider,
      providerCtx: { env },
      sourceFs: nodeSourceFs,
      openLocalBrain: localBrainOpener(store.root),
      runId,
      now: world.clock.now(),
      timeZone: "America/New_York",
    });
    const after = world.drafts(brain);
    const drafts = [...after].filter(([p, m]) => before.get(p) !== m).map(([p]) => p);
    return { brain, sender, ask, reply: report.reply, drafts, runId, ok: report.ok };
  } catch (err) {
    return { brain, sender, ask, reply: "", drafts: [], runId, ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

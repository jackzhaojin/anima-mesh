import type { InstanceStore } from "./store.js";
import type { InstanceConfig } from "./config-core.js";
import type { Bundle } from "../okf/bundle-core.js";
import type { LedgerEntry } from "../ledger/ledger.js";
import type { ApprovalRecord, ApprovalStatus } from "../gates/approvals.js";

/**
 * A read-through store whose writes stay in memory (v3.0.1). Wraps any
 * store so a harness path can run end to end - `anima-mesh prompt` renders
 * an agent's exact prompt this way - without touching the instance: reports,
 * ledger lines and file writes are kept here and dropped with the object.
 * Reads see the overlay first (read-your-writes), then the wrapped store.
 * Workers-safe.
 */
export class OverlayStore implements InstanceStore {
  readonly reports = new Map<string, string>();
  readonly ledger: LedgerEntry[] = [];
  readonly files = new Map<string, string>();

  constructor(private readonly base: InstanceStore) {}

  get root(): string | undefined {
    return this.base.root;
  }
  get bundleDir(): string | undefined {
    return this.base.bundleDir;
  }

  loadConfig(): Promise<InstanceConfig> {
    return this.base.loadConfig();
  }
  loadBundle(): Promise<Bundle> {
    return this.base.loadBundle();
  }
  async readOptional(relPath: string): Promise<string | null> {
    return this.files.get(relPath) ?? this.base.readOptional(relPath);
  }
  listFiles(relDir: string): Promise<string[]> {
    return this.base.listFiles(relDir);
  }
  async listReports(): Promise<string[]> {
    return [...new Set([...(await this.base.listReports()), ...this.reports.keys()])].sort();
  }
  async readReport(name: string): Promise<string> {
    return this.reports.get(name) ?? this.base.readReport(name);
  }
  async writeReport(name: string, content: string): Promise<void> {
    this.reports.set(name, content);
  }
  reportPath(name: string): string {
    return `(not written) ${name}`;
  }
  async readLedger(): Promise<LedgerEntry[]> {
    return [...(await this.base.readLedger()), ...this.ledger];
  }
  async appendLedger(entry: LedgerEntry): Promise<void> {
    this.ledger.push(entry);
  }
  listApprovals(status?: ApprovalStatus): Promise<ApprovalRecord[]> {
    return this.base.listApprovals(status);
  }
  getApproval(id: string): Promise<ApprovalRecord | undefined> {
    return this.base.getApproval(id);
  }
  async writeFile(relPath: string, content: string): Promise<void> {
    this.files.set(relPath, content);
  }
  async flush(): Promise<{ commitSha?: string }> {
    return {};
  }
}

import { mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { Session } from './session-manager';

/** Where live sessions are kept between server restarts. */
export interface SessionStore {
  /** Schedule a save (coalesced). */
  save(s: Session): void;
  remove(id: string): void;
  loadAll(): Session[];
  /** Write everything pending now (shutdown). */
  flush(): void;
  /** Final results archive. */
  saveResults(s: Session, results: unknown): void;
}

// ---------------------------------------------------------------- serialization
// Session holds Maps/Sets; JSON needs plain arrays.

type Json = Record<string, unknown>;

export function serialize(s: Session): string {
  const q = s.question;
  return JSON.stringify({
    v: 1,
    ...s,
    participants: [...s.participants.values()],
    seenEvents: [...s.seenEvents].slice(-500),
    question: q && {
      ...q,
      answers: [...q.answers.entries()],
      extended: [...q.extended.entries()],
    },
  });
}

export function deserialize(raw: string): Session {
  const o = JSON.parse(raw) as Json;
  if (o['v'] !== 1) throw new Error('unknown session format');
  const q = o['question'] as Json | null;
  const participants = o['participants'] as Session['participants'] extends Map<string, infer P> ? P[] : never;
  const { v: _v, ...rest } = o;
  return {
    ...(rest as unknown as Session),
    participants: new Map(participants.map((p) => [p.id, p])),
    seenEvents: new Set(o['seenEvents'] as string[]),
    question: q
      ? ({
          ...q,
          answers: new Map(q['answers'] as [string, unknown][]),
          extended: new Map(q['extended'] as [string, number][]),
        } as unknown as Session['question'])
      : null,
  };
}

// ---------------------------------------------------------------- file store

/**
 * Zero-setup persistence for a presenter's laptop: one JSON file per session, written atomically
 * (temp file + rename) at most every `delayMs`. Final results go to `results/`.
 */
export class FileSessionStore implements SessionStore {
  private readonly pending = new Map<string, Session>();
  private timer: NodeJS.Timeout | null = null;
  private readonly sessionsDir: string;
  private readonly resultsDir: string;

  constructor(
    dir: string,
    private readonly delayMs = 200,
  ) {
    this.sessionsDir = join(dir, 'sessions');
    this.resultsDir = join(dir, 'results');
    mkdirSync(this.sessionsDir, { recursive: true });
    mkdirSync(this.resultsDir, { recursive: true });
  }

  save(s: Session): void {
    this.pending.set(s.id, s);
    this.timer ??= setTimeout(() => this.flush(), this.delayMs);
  }

  remove(id: string): void {
    this.pending.delete(id);
    rmSync(this.file(id), { force: true });
  }

  loadAll(): Session[] {
    const out: Session[] = [];
    mkdirSync(this.sessionsDir, { recursive: true });
    for (const f of readdirSync(this.sessionsDir)) {
      if (!f.endsWith('.json')) continue;
      try {
        out.push(deserialize(readFileSync(join(this.sessionsDir, f), 'utf8')));
      } catch {
        // A corrupt or old file must never stop the server from starting.
        renameSync(join(this.sessionsDir, f), join(this.sessionsDir, `${f}.bad`));
      }
    }
    return out;
  }

  flush(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    for (const s of this.pending.values()) this.atomicWrite(this.file(s.id), serialize(s));
    this.pending.clear();
  }

  saveResults(s: Session, results: unknown): void {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    this.atomicWrite(join(this.resultsDir, `${stamp}-${s.pin}.json`), JSON.stringify(results, null, 2));
  }

  private file(id: string): string {
    if (!/^[0-9a-f-]{36}$/.test(id)) throw new Error('bad session id');
    return join(this.sessionsDir, `${id}.json`);
  }

  private atomicWrite(path: string, data: string): void {
    // The folder may have been removed while the server runs (manual cleanup): recreate it.
    mkdirSync(dirname(path), { recursive: true });
    const tmp = `${path}.tmp`;
    writeFileSync(tmp, data);
    renameSync(tmp, path);
  }
}

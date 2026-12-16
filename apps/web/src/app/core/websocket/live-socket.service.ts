import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import type { Socket } from 'socket.io-client';
import type { Ack, ClientCommands, ServerEvents } from '@bla/contracts';

type Payload<E extends keyof ClientCommands> = Parameters<ClientCommands[E]>[0];
type AckData<E extends keyof ClientCommands> = Parameters<Parameters<ClientCommands[E]>[1]>[0] extends Ack<infer T> ? T : never;

/** crypto.randomUUID is unavailable on plain-http LAN pages (phones), so fall back. */
export const eventId = (): string =>
  globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;

/** API base URL: same host as the page, port 3000 (override with window.BLA_API_URL). */
export function apiUrl(): string {
  const w = window as unknown as { BLA_API_URL?: string };
  return w.BLA_API_URL ?? `${location.protocol}//${location.hostname}:3000`;
}

/**
 * Browser-only Socket.IO connection. socket.io-client is loaded with a dynamic import so it never runs
 * during SSR. Reconnection is automatic; `onConnect` handlers re-authenticate after every (re)connect.
 */
@Injectable()
export class LiveSocket {
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private socket: Socket | null = null;
  private ready: Promise<Socket> | null = null;
  private readonly connectHandlers: (() => void)[] = [];
  readonly connected = signal(false);
  /** server time − local time, from the last snapshot */
  readonly clockOffset = signal(0);

  connect(): Promise<Socket> {
    if (!this.browser) return new Promise(() => undefined);
    this.ready ??= import('socket.io-client').then(({ io }) => {
      const s = io(apiUrl(), { transports: ['websocket', 'polling'], reconnectionDelayMax: 4000 });
      s.on('connect', () => {
        this.connected.set(true);
        for (const h of this.connectHandlers) h();
      });
      s.on('disconnect', () => this.connected.set(false));
      this.socket = s;
      return s;
    });
    return this.ready;
  }

  onConnect(fn: () => void): void {
    this.connectHandlers.push(fn);
    if (this.socket?.connected) fn();
  }

  on<E extends keyof ServerEvents>(event: E, fn: ServerEvents[E]): void {
    void this.connect().then((s) => s.on(event as string, fn as (...a: unknown[]) => void));
  }

  async call<E extends keyof ClientCommands>(event: E, payload: Payload<E>): Promise<Ack<AckData<E>>> {
    const s = await this.connect();
    try {
      return (await s.timeout(6000).emitWithAck(event as string, payload)) as Ack<AckData<E>>;
    } catch {
      return { ok: false, error: 'NOT_FOUND' };
    }
  }

  /** Commands that carry an idempotency envelope. */
  send<E extends keyof ClientCommands>(event: E, payload: Payload<E> extends { payload: infer P } ? P : never) {
    return this.call(event, { eventId: eventId(), payload } as Payload<E>);
  }

  syncClock(serverTime: number): void {
    this.clockOffset.set(serverTime - Date.now());
  }

  serverNow(): number {
    return Date.now() + this.clockOffset();
  }

  disconnect(): void {
    this.socket?.disconnect();
    this.socket = null;
    this.ready = null;
    this.connected.set(false);
  }
}

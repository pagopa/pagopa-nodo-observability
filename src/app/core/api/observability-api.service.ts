import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { forkJoin, map, Observable } from 'rxjs';
import { SessionService } from '../auth/session.service';
import {
  Catalog,
  CatalogWithServiceIdentifiers,
  Creditor,
  Freshness,
  Overview,
  Page,
  Payment,
  PaymentSummary,
  PrimitiveWarning,
  Station,
} from '../../models/domain';
import { environment } from '../../../environments/environment';
import { ActivationsOutcomes, isActivationsOutcomes } from '../../models/analytics';
import { DbCheck, isDbCheck } from '../../models/db-check';
import { isMaintenances, Maintenances } from '../../models/maintenance';
import { NodeServicesCheck, toNodeServicesCheck } from '../../models/node-service';
import { isReEventsResponse, ReEventsRequest, ReEventsResponse } from '../../models/re-event';

export type Filters = Record<string, string | null | undefined>;
export interface TokenLookupFilters {
  paFiscalCode?: string;
  noticeNumber?: string;
}
export interface TokenLookupResult {
  paFiscalCode: string;
  noticeNumber: string;
  attemptId: string;
  projectionRevision: number;
}
export type EventScope = { scope: 'payment'; paFiscalCode: string; noticeNumber: string }
  | { scope: 'payment-list'; keys: string }
  | { scope: 'creditor-list'; keys: string }
  | ({ scope: 'overview' } & Filters)
  | ({ scope: 'creditor'; paFiscalCode: string } & Filters)
  | ({ scope: 'station'; paFiscalCode: string; stazione: string } & Filters);

/**
 * Without any SSE event within this delay, `connect()` emits a `stalled` event: an intermediary
 * that buffers the response (e.g. a gateway) would otherwise keep views waiting for `ready` forever.
 */
export const STREAM_STALL_TIMEOUT_MS = 5_000;

/**
 * The backend writes a `: keepalive` SSE comment every 30–60 s. Without any byte (event or comment)
 * within this delay the socket is considered dead (e.g. dropped silently by a proxy): `connect()`
 * emits `connection-error` and reconnects with `Last-Event-ID`.
 */
export const STREAM_IDLE_TIMEOUT_MS = 90_000;

/**
 * The backend ends an aggregate stream (overview, creditor, station) when its counters missed a change and
 * invalidates the replay: `connect()` emits `resync-required` and reconnects without `Last-Event-ID`, so the
 * view must reload its REST snapshot. Repeated closes within {@link RESYNC_QUICK_CLOSE_MS} of opening back off
 * exponentially up to {@link RESYNC_MAX_DELAY_MS}.
 */
export const RESYNC_BASE_DELAY_MS = 1_000;
export const RESYNC_MAX_DELAY_MS = 30_000;
export const RESYNC_QUICK_CLOSE_MS = 30_000;

const AGGREGATE_SCOPES: ReadonlySet<EventScope['scope']> = new Set(['overview', 'creditor', 'station']);

export class StreamHttpError extends Error {
  constructor(readonly status: number) {
    super(`Stream SSE non disponibile (${status}).`);
    this.name = 'StreamHttpError';
  }
}

@Injectable({ providedIn: 'root' })
export class ObservabilityApi {
  private readonly http = inject(HttpClient);
  private readonly sessionService = inject(SessionService);
  /** Prefisso backend configurabile via environment (vuoto in dev → proxy). */
  private readonly base = environment.apiBaseUrl;

  payments<T extends PaymentSummary | Payment['attempts'][number]>(filters: Filters): Observable<Page<T>> {
    return this.http.get<Page<T>>(`${this.base}/api/${filters['view'] === 'attempts' ? 'attempts' : 'payments'}`, {
      params: this.params(filters),
    });
  }

  payment(paFiscalCode: string, noticeNumber: string): Observable<Payment> {
    return this.http.get<Payment>(`${this.base}/api/payments/${encodeURIComponent(paFiscalCode)}/${encodeURIComponent(noticeNumber)}`);
  }

  checkDb(attemptId: string): Observable<DbCheck> {
    return this.http.get<unknown>(`${this.base}/api/attempts/${encodeURIComponent(attemptId)}/check-db`).pipe(
      map(value => {
        if (!isDbCheck(value) || value.attemptId !== attemptId) {
          throw new Error('Risposta Check DB non valida.');
        }

        return value;
      }),
    );
  }

  reEvents(attemptId: string, window: ReEventsRequest): Observable<ReEventsResponse> {
    return this.http.post<unknown>(
      `${this.base}/api/attempts/${encodeURIComponent(attemptId)}/re-events`, window,
      { cache: 'no-store' },
    ).pipe(map(value => {
      if (!isReEventsResponse(value) || value.attemptId !== attemptId
        || Date.parse(value.window.from) < Date.parse(window.from)
        || Date.parse(value.window.to) > Date.parse(window.to)) {
        throw new Error('Risposta RE non valida.');
      }
      return value;
    }));
  }

  overview(filters: Filters): Observable<Overview> {
    return this.http.get<Overview>(`${this.base}/api/overview`, { params: this.params(filters) });
  }

  /** Positive activations vs sendPaymentOutcome requests in one window; only time window and dimension filters. */
  activationsOutcomes(filters: Filters): Observable<ActivationsOutcomes> {
    const allowed = ['from', 'to', 'live', 'serviceIdentifier', 'psp', 'canale', 'stazione'];
    const params = this.params(Object.fromEntries(Object.entries(filters).filter(([key]) => allowed.includes(key))));
    return this.http.get<unknown>(`${this.base}/api/analytics/activations-outcomes`, { params }).pipe(
      map(value => {
        if (!isActivationsOutcomes(value)) throw new Error('Risposta di analytics non valida.');
        return value;
      }),
    );
  }

  /** Station maintenances of the next 7 days, cached daily by the backend. */
  maintenances(): Observable<Maintenances> {
    return this.http.get<unknown>(`${this.base}/api/apiconfig/maintenances`).pipe(
      map(value => {
        if (!isMaintenances(value)) throw new Error('Risposta delle manutenzioni programmate non valida.');
        return value;
      }),
    );
  }

  /** Version, cache id and database status of each Nodo microservice. */
  nodeServices(): Observable<NodeServicesCheck> {
    return this.http.get<unknown>(`${this.base}/api/nodo-monitoring/cache/version`, { cache: 'no-store' }).pipe(
      map(value => {
        const check = toNodeServicesCheck(value);
        if (!check) throw new Error('Risposta delle istanze del Nodo non valida.');
        return check;
      }),
    );
  }

  primitiveWarnings(filters: Filters): Observable<Page<PrimitiveWarning>> {
    return this.http.get<Page<PrimitiveWarning>>(`${this.base}/api/overview/primitive-warnings`, {
      params: this.params(filters),
    });
  }

  catalog(): Observable<Catalog> {
    return this.http.get<Catalog>(`${this.base}/api/catalog`);
  }

  serviceIdentifiers(): Observable<string[]> {
    return this.http.get<string[]>(`${this.base}/api/serviceIdentifiers`);
  }

  catalogWithServiceIdentifiers(): Observable<CatalogWithServiceIdentifiers> {
    return forkJoin({
      catalog: this.catalog(),
      serviceIdentifiers: this.serviceIdentifiers(),
    }).pipe(
      map(({ catalog, serviceIdentifiers }) => ({ ...catalog, serviceIdentifiers })),
    );
  }

  freshness(): Observable<Freshness> {
    return this.http.get<Freshness>(`${this.base}/api/freshness`);
  }

  creditors(filters: Filters): Observable<Page<Creditor>> {
    return this.http.get<Page<Creditor>>(`${this.base}/api/creditors`, { params: this.params(filters) });
  }

  creditor(paFiscalCode: string, filters: Filters): Observable<Overview> {
    return this.http.get<Overview>(`${this.base}/api/creditors/${encodeURIComponent(paFiscalCode)}`, { params: this.params(filters) });
  }

  stations(paFiscalCode: string, filters: Filters): Observable<Page<Station>> {
    return this.http.get<Page<Station>>(`${this.base}/api/creditors/${encodeURIComponent(paFiscalCode)}/stations`, {
      params: this.params(filters),
    });
  }

  reveal(attemptId: string): Observable<{ attemptId: string; paymentToken: string }> {
    return this.http.post<{ attemptId: string; paymentToken: string }>(`${this.base}/api/attempts/${encodeURIComponent(attemptId)}/reveal`, {});
  }

  lookupToken(paymentToken: string, filters: TokenLookupFilters = {}): Observable<TokenLookupResult> {
    return this.http.post<TokenLookupResult>(`${this.base}/api/token-lookup`, {
      paymentToken,
      ...filters,
    });
  }

  connect(scope: EventScope): Observable<MessageEvent<string>> {
    return new Observable<MessageEvent<string>>(subscriber => {
      let controller = new AbortController();
      let lastEventId: string | null = null;
      let replayExpired = false;
      let suspended = false;
      let retryDelay = 500;
      let resyncDelay = 0;
      const aggregate = AGGREGATE_SCOPES.has(scope.scope);
      let stallTimer: ReturnType<typeof setTimeout> | undefined;
      const clearStall = (): void => {
        clearTimeout(stallTimer);
        stallTimer = undefined;
      };
      const armStall = (): void => {
        clearStall();
        stallTimer = setTimeout(() => subscriber.next(new MessageEvent('stalled')), STREAM_STALL_TIMEOUT_MS);
      };
      const seen = new Set<string>();
      const run = async (activeController: AbortController): Promise<void> => {
        while (!activeController.signal.aborted) {
          try {
            const params = new URLSearchParams();
            for (const [key, value] of Object.entries(scope)) {
              if (typeof value === 'string' && value.length > 0) params.set(key, value);
            }
            const token = await this.sessionService.acquireToken();
            if (activeController.signal.aborted) return;
            const response = await fetch(`${this.base}/api/events?${params}`, {
              headers: {
                Authorization: `Bearer ${token}`,
                ...(lastEventId ? { 'Last-Event-ID': lastEventId } : {}),
                'X-Correlation-ID': crypto.randomUUID(),
              },
              signal: activeController.signal,
            });
            if (response.status === 410) {
              lastEventId = null;
              replayExpired = true;
              await new Promise(resolve => setTimeout(resolve, 150));
              continue;
            }
            if (!response.ok || !response.body) {
              if (response.status >= 500) {
                subscriber.next(new MessageEvent('connection-error', { data: JSON.stringify({ status: response.status }) }));
                await new Promise(resolve => setTimeout(resolve, retryDelay));
                retryDelay = Math.min(retryDelay * 2, 8_000);
                continue;
              }
              if (response.status === 401) void this.sessionService.handleUnauthorized();
              subscriber.error(new StreamHttpError(response.status));
              return;
            }
            retryDelay = 500;
            const openedAt = Date.now();
            if (replayExpired) {
              subscriber.next(new MessageEvent('replay-expired'));
              replayExpired = false;
            }
            const reader = response.body.getReader();
            const decoder = new TextDecoder();
            let pending = '';
            let eventName = 'message';
            let eventId = '';
            let data: string[] = [];
            let idleTimedOut = false;
            let idleTimer: ReturnType<typeof setTimeout> | undefined;
            const armIdle = (): void => {
              clearTimeout(idleTimer);
              idleTimer = setTimeout(() => {
                idleTimedOut = true;
                void reader.cancel().catch(() => undefined);
              }, STREAM_IDLE_TIMEOUT_MS);
            };
            const dispatch = (): void => {
              if (!data.length) return;
              if (eventId) lastEventId = eventId;
              const id = eventId;
              clearStall();
              if (!id || !seen.has(id)) {
                if (id) {
                  seen.add(id);
                  if (seen.size > 300) seen.delete(seen.values().next().value ?? '');
                }
                subscriber.next(new MessageEvent(eventName, { data: data.join('\n'), lastEventId: id }));
              }
              eventName = 'message';
              eventId = '';
              data = [];
            };
            armIdle();
            while (!activeController.signal.aborted) {
              const { value, done } = await reader.read().finally(() => clearTimeout(idleTimer));
              if (!done) armIdle();
              pending += decoder.decode(value, { stream: !done });
              const lines = pending.split(/\r?\n/);
              pending = lines.pop() ?? '';
              for (const line of lines) {
                if (line === '') dispatch();
                else if (!line.startsWith(':')) {
                  const separator = line.indexOf(':');
                  const field = separator < 0 ? line : line.slice(0, separator);
                  const content = separator < 0 ? '' : line.slice(separator + 1).replace(/^ /, '');
                  if (field === 'event') eventName = content;
                  if (field === 'id' && !content.includes('\0')) eventId = content;
                  if (field === 'data') data.push(content);
                }
              }
              if (done) break;
            }
            clearTimeout(idleTimer);
            await reader.cancel().catch(() => undefined);
            if (idleTimedOut && !activeController.signal.aborted) subscriber.next(new MessageEvent('connection-error'));
            if (aggregate && !idleTimedOut && !activeController.signal.aborted) {
              // A clean server close of an aggregate stream is a resync boundary: the replay is gone.
              lastEventId = null;
              seen.clear();
              resyncDelay = Date.now() - openedAt < RESYNC_QUICK_CLOSE_MS
                ? Math.min(Math.max(resyncDelay * 2, RESYNC_BASE_DELAY_MS), RESYNC_MAX_DELAY_MS)
                : RESYNC_BASE_DELAY_MS;
              subscriber.next(new MessageEvent('resync-required'));
              await new Promise(resolve => setTimeout(resolve, resyncDelay));
              continue;
            }
          } catch {
            if (activeController.signal.aborted) return;
            subscriber.next(new MessageEvent('connection-error'));
          }
          if (!activeController.signal.aborted) {
            await new Promise(resolve => setTimeout(resolve, retryDelay));
            retryDelay = Math.min(retryDelay * 2, 8_000);
          }
        }
      };
      const pageTarget = typeof window === 'undefined' ? null : window;
      const suspend = (): void => {
        suspended = true;
        clearStall();
        controller.abort();
      };
      const resume = (): void => {
        if (!suspended || subscriber.closed) return;
        suspended = false;
        controller = new AbortController();
        armStall();
        void run(controller);
      };
      pageTarget?.addEventListener('pagehide', suspend);
      pageTarget?.addEventListener('pageshow', resume);
      armStall();
      void run(controller);
      return () => {
        pageTarget?.removeEventListener('pagehide', suspend);
        pageTarget?.removeEventListener('pageshow', resume);
        clearStall();
        controller.abort();
      };
    });
  }

  private params(filters: Filters): HttpParams {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(filters)) {
      if (key !== 'view' && key !== 'cursorStack' && value !== null && value !== undefined && value !== '') {
        params = params.set(key, value);
      }
    }
    return params;
  }
}

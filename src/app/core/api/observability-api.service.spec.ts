import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { Catalog } from '../../models/domain';
import { ObservabilityApi, RESYNC_BASE_DELAY_MS, STREAM_IDLE_TIMEOUT_MS, STREAM_STALL_TIMEOUT_MS, StreamHttpError } from './observability-api.service';
import { SessionService } from '../auth/session.service';
import { RE_FIELDS } from '../../models/re-event';
import { apiPath } from './testing/api-path';

describe('ObservabilityApi catalog', () => {
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: SessionService, useValue: { token: signal('DEMO_VIEWER') } },
      ],
    });
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    try {
      httpTesting.verify();
    } finally {
      TestBed.resetTestingModule();
    }
  });

  const expectPath = (path: string) =>
    httpTesting.expectOne(request => new URL(request.url, location.origin).pathname === apiPath(path));

  it('reads the Nodo microservices from the cache version endpoint', async () => {
    const response = { checkedAt: '2026-11-04T13:10:36.723Z', nodes: [{
      node: 'NDP001', target: 'NDP001DEV', outcome: 'OK', dbStatus: 'UP', cacheId: '2575664583527662',
      version: '3.40.4', environment: 'ND', serviceIdentifier: 'NDP001DEV',
    }], cache: { outcome: 'OK', cacheId: '2575664583527662', version: 'GZIP_JSON-0.10.2',
      timestamp: '2026-11-24T09:53:25.633178+01:00[Europe/Rome]', environment: 'dev', serviceIdentifier: 'CACHE' } };
    const result = firstValueFrom(TestBed.inject(ObservabilityApi).nodeServices());
    const request = expectPath('/api/nodo-monitoring/cache/version');
    expect(request.request.method).toBe('GET');
    request.flush(response);
    await expect(result).resolves.toEqual(response);
  });

  it('reads the cached scheduled maintenances', async () => {
    const response = { fetchedAt: '2026-11-04T00:00:00.000Z', windowFrom: '2026-11-04T00:00:00.000Z',
      windowTo: '2026-11-11T00:00:00.000Z', stale: false, items: [{ brokerCode: 'B', brokerName: 'Broker',
        startDateTime: '2026-11-05T08:00:00.000Z', endDateTime: '2026-11-05T10:00:00.000Z', stations: ['B_01'],
        creditorInstitutions: [{ businessName: 'Ente', code: '00000000001' }] }] };
    const result = firstValueFrom(TestBed.inject(ObservabilityApi).maintenances());
    const request = expectPath('/api/apiconfig/maintenances');
    expect(request.request.method).toBe('GET');
    request.flush(response);
    await expect(result).resolves.toEqual(response);
  });

  it('rejects a malformed maintenances payload', async () => {
    const result = firstValueFrom(TestBed.inject(ObservabilityApi).maintenances());
    const failed = expect(result).rejects.toThrow('manutenzioni programmate non valida');
    expectPath('/api/apiconfig/maintenances').flush({ items: [{}] });
    await failed;
  });

  it('sends only the window and dimension filters to the analytics endpoint and rejects inconsistent totals', async () => {
    const api = TestBed.inject(ObservabilityApi);
    const response = { window: { from: '2026-11-24T09:00:00.000Z', to: null }, live: true,
      activatePaymentNoticeOk: { total: 5, activatePaymentNotice: 2, activatePaymentNoticeV2: 3 },
      sendPaymentOutcome: { total: 4, sendPaymentOutcome: 1, sendPaymentOutcomeV2: 3 }, difference: -1,
      tokens: { total: 5, acceptedOutcome: { total: 2, sendPaymentOutcome: 1, sendPaymentOutcomeV2: 1 },
        cancelledByMod3Cancel: { total: 1, mod3Cancel: 0, mod3CancelV2: 1 },
        otherCancelled: { total: 1, byCause: [{ cause: null as string | null, count: 1 }] },
        nonTerminal: { total: 1, byState: [{ state: 'PAYING', count: 1 }] },
        otherTerminal: { total: 0, byState: [] as { state: string; cause: string | null; count: number }[] } },
      coverage: { status: 'UNKNOWN', reasons: ['NO_INGESTION_WATERMARK'], lastObservedEventAt: '2026-11-24T09:59:00.000Z' as string | null },
      freshness: { status: 'CURRENT', lagSeconds: 2, gapsDetected: false, observedAt: '2026-11-24T10:00:00.000Z',
        lastProcessedAt: '2026-11-24T10:00:00.000Z', lastPublishedAt: '2026-11-24T10:00:00.000Z' },
      generatedAt: '2026-11-24T10:00:00.000Z' };
    const result = firstValueFrom(api.activationsOutcomes({ from: '2026-11-24T09:00:00.000Z', to: '2026-11-24T10:00:00.000Z',
      live: 'true', psp: 'ABI00001', stazione: '~unknown', serviceIdentifier: '', paFiscalCode: '00000000001', logicalState: 'PAID' }));
    const request = expectPath('/api/analytics/activations-outcomes');
    expect(request.request.method).toBe('GET');
    expect(request.request.params.keys().sort()).toEqual(['from', 'live', 'psp', 'stazione', 'to']);
    request.flush(response);
    await expect(result).resolves.toEqual(response);

    const invalid = firstValueFrom(api.activationsOutcomes({}));
    const failed = expect(invalid).rejects.toThrow('Risposta di analytics non valida');
    expectPath('/api/analytics/activations-outcomes').flush({ ...response, difference: 0 });
    await failed;

    const unavailable = { status: 'UNAVAILABLE', reasons: ['RETENTION'], lastObservedEventAt: null };
    const tokens = response.tokens;
    for (const body of [{ ...response, difference: 1 }, { ...response, tokens: undefined },
      { ...response, tokens: { ...tokens, total: 6 } },
      { ...response, tokens: { ...tokens, nonTerminal: { total: 1, byState: [{ state: 'PAYING', count: 2 }] } } },
      { ...response, tokens: { ...tokens, otherTerminal: { total: 0, byState: [{ state: 'FAILED', cause: 1, count: 0 }] } } },
      { ...response, tokens: null },
      { ...response, coverage: unavailable },
      { ...response, coverage: { ...response.coverage, status: 'COMPLETE' } }]) {
      const rejected = expect(firstValueFrom(api.activationsOutcomes({}))).rejects.toThrow('Risposta di analytics non valida');
      expectPath('/api/analytics/activations-outcomes').flush(body);
      await rejected;
    }
    const accepted = firstValueFrom(api.activationsOutcomes({}));
    expectPath('/api/analytics/activations-outcomes').flush({ ...response, tokens: null, coverage: unavailable });
    await expect(accepted).resolves.toEqual({ ...response, tokens: null, coverage: unavailable });
  });

  it('rejects a malformed Nodo microservices payload', async () => {
    const result = firstValueFrom(TestBed.inject(ObservabilityApi).nodeServices());
    const failed = expect(result).rejects.toThrow('Risposta delle istanze del Nodo non valida');
    expectPath('/api/nodo-monitoring/cache/version').flush({ nodes: 'none' });
    await failed;
  });

  it('posts only a UTC window and cursor to the technical attempt RE endpoint', async () => {
    const window = { from: '2026-10-23T10:00:00.000Z', to: '2026-10-23T11:00:00.000Z' };
    const result = firstValueFrom(TestBed.inject(ObservabilityApi).reEvents('attempt/1', window));
    const request = expectPath('/api/attempts/attempt%2F1/re-events');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(window);
    expect(request.request.params.keys()).toEqual([]);
    const response = { attemptId: 'attempt/1', source: 'RE', retrievedAt: window.to, window,
      coverage: 'WINDOW_ONLY', events: [], nextCursor: null, truncated: false, warnings: [] };
    request.flush(response);
    await expect(result).resolves.toEqual(response);
  });

  it('rejects wrong attempt identity or malformed RE events', async () => {
    const window = { from: '2026-10-23T10:00:00.000Z', to: '2026-10-23T11:00:00.000Z' };
    for (const patch of [{ attemptId: 'wrong' }, { events: [{}] },
      { events: [Object.fromEntries(RE_FIELDS.map(field => [field, null]))] }]) {
      const result = firstValueFrom(TestBed.inject(ObservabilityApi).reEvents('attempt-1', window));
      const failed = expect(result).rejects.toThrow('Risposta RE non valida');
      expectPath('/api/attempts/attempt-1/re-events').flush({
        attemptId: 'attempt-1', source: 'RE', retrievedAt: window.to, window,
        coverage: 'WINDOW_ONLY', events: [], nextCursor: null, truncated: false, warnings: [], ...patch,
      });
      await failed;
    }
  });

  it('checks an attempt through a read-only endpoint without sending token or database routing', async () => {
    const result = firstValueFrom(TestBed.inject(ObservabilityApi).checkDb('attempt/1'));
    const request = expectPath('/api/attempts/attempt%2F1/check-db');
    expect(request.request.method).toBe('GET');
    expect(request.request.params.keys()).toEqual([]);
    expect(request.request.body).toBeNull();
    const response = {
      attemptId: 'attempt/1', paFiscalCode: '00000000001', noticeNumber: '300000000000000001',
      serviceIdentifier: 'svc-1', projectionRevision: 1, source: 'NODO_ONLINE',
      checkedAt: '2026-10-23T10:00:00.000Z',
      observed: { logicalState: 'PAYING', attemptState: 'PAYMENT_UNKNOWN' },
      database: { logicalState: 'PAID', attemptState: null },
    };
    request.flush(response);
    await expect(result).resolves.toEqual(response);
  });

  it('rejects incomplete or misattributed Check DB responses instead of reporting a match', async () => {
    for (const response of [
      {},
      {
        attemptId: 'different', paFiscalCode: '00000000001', noticeNumber: '300000000000000001',
        serviceIdentifier: 'svc-1', projectionRevision: 1, source: 'NODO_ONLINE',
        checkedAt: '2026-10-23T10:00:00.000Z',
        observed: { logicalState: 'PAYING', attemptState: 'PAYING' },
        database: { logicalState: 'PAYING', attemptState: 'PAYING' },
      },
    ]) {
      const result = firstValueFrom(TestBed.inject(ObservabilityApi).checkDb('attempt/1'));
      const failure = expect(result).rejects.toThrow('Risposta Check DB non valida');
      expectPath('/api/attempts/attempt%2F1/check-db').flush(response);
      await failure;
    }
  });

  it('rejects missing provenance, invalid dates and states assigned to the wrong entity', async () => {
    const response = {
      attemptId: 'attempt-1', paFiscalCode: '00000000001', noticeNumber: '300000000000000001',
      serviceIdentifier: 'svc-1', projectionRevision: 1, source: 'NODO_ONLINE',
      checkedAt: '2026-10-23T10:00:00.000Z',
      observed: { logicalState: 'PAYING', attemptState: 'PAYING' },
      database: { logicalState: 'PAYING', attemptState: 'PAYING' },
    };
    for (const patch of [
      { source: undefined }, { source: 'UNKNOWN' }, { projectionRevision: 0 },
      { checkedAt: 'invalid' }, { checkedAt: '2026-02-30T10:00:00.000Z' },
      { database: { attemptState: 'PAYING' } },
      { database: { logicalState: 'CANCELLED', attemptState: 'PAYING' } },
      { observed: { logicalState: 'PAYING', attemptState: 'INSERTED' } },
    ]) {
      const result = firstValueFrom(TestBed.inject(ObservabilityApi).checkDb('attempt-1'));
      const failure = expect(result).rejects.toThrow('Risposta Check DB non valida');
      expectPath('/api/attempts/attempt-1/check-db').flush({ ...response, ...patch });
      await failure;
    }
  });

  it('composes the catalog and service identifiers from parallel requests', async () => {
    const api = TestBed.inject(ObservabilityApi);
    const catalog: Catalog = {
      logicalStates: ['INSERTED', 'PAYING', 'PAID', 'NOTICE_STORED', 'NOTIFIED'],
      attemptStates: ['PAYING', 'PAID'],
      warningStates: ['PAYMENT_UNKNOWN', 'PAYMENT_SEND_ERROR'],
      unknownFilterValue: '~unknown',
      serviceIdentifiers: ['old identifier', null],
      psps: ['psp-a', null],
      canali: ['channel-a', null],
      stazioni: ['station-a', null],
      aggregateFilterPolicy: 'ONE_ATTEMPT_DIMENSION;STATION_REQUIRES_PA',
    };
    const identifiers = ['service-a', 'service-b'];
    const resultPromise = firstValueFrom(api.catalogWithServiceIdentifiers());

    const catalogRequest = expectPath('/api/catalog');
    const identifiersRequest = expectPath('/api/serviceIdentifiers');
    expect(catalogRequest.request.method).toBe('GET');
    expect(identifiersRequest.request.method).toBe('GET');

    catalogRequest.flush(catalog);
    identifiersRequest.flush(identifiers);

    await expect(resultPromise).resolves.toEqual({ ...catalog, serviceIdentifiers: identifiers });
  });

  it('cancels the pending service-identifier request after catalog failure and can retry', async () => {
    const api = TestBed.inject(ObservabilityApi);
    const partialResults: unknown[] = [];
    const failedResult = new Promise<unknown>(resolve => {
      api.catalogWithServiceIdentifiers().subscribe({
        next: result => partialResults.push(result),
        error: resolve,
      });
    });
    const firstCatalogRequest = expectPath('/api/catalog');
    const firstIdentifiersRequest = expectPath('/api/serviceIdentifiers');

    firstCatalogRequest.flush({ error: 'catalog failed' }, { status: 500, statusText: 'Server Error' });
    await expect(failedResult).resolves.toMatchObject({ status: 500 });
    expect(partialResults).toEqual([]);
    expect(firstIdentifiersRequest.cancelled).toBe(true);

    const retryResult = firstValueFrom(api.catalogWithServiceIdentifiers());
    const retryCatalogRequest = expectPath('/api/catalog');
    const retryIdentifiersRequest = expectPath('/api/serviceIdentifiers');
    const catalog: Catalog = {
      logicalStates: ['INSERTED', 'PAYING', 'PAID', 'NOTICE_STORED', 'NOTIFIED'],
      attemptStates: ['PAYING'],
      warningStates: ['PAYMENT_UNKNOWN'],
      unknownFilterValue: '~unknown',
      serviceIdentifiers: [],
      psps: [],
      canali: [],
      stazioni: [],
      aggregateFilterPolicy: 'ONE_ATTEMPT_DIMENSION;STATION_REQUIRES_PA',
    };
    retryCatalogRequest.flush(catalog);
    retryIdentifiersRequest.flush(['retry-service']);
    await expect(retryResult).resolves.toEqual({ ...catalog, serviceIdentifiers: ['retry-service'] });
  });

  it('cancels the pending catalog request after service-identifier failure and can retry', async () => {
    const api = TestBed.inject(ObservabilityApi);
    const partialResults: unknown[] = [];
    const failedResult = new Promise<unknown>(resolve => {
      api.catalogWithServiceIdentifiers().subscribe({
        next: result => partialResults.push(result),
        error: resolve,
      });
    });
    const firstCatalogRequest = expectPath('/api/catalog');
    const firstIdentifiersRequest = expectPath('/api/serviceIdentifiers');

    firstIdentifiersRequest.flush({ error: 'identifiers failed' }, { status: 503, statusText: 'Unavailable' });
    await expect(failedResult).resolves.toMatchObject({ status: 503 });
    expect(partialResults).toEqual([]);
    expect(firstCatalogRequest.cancelled).toBe(true);

    const retryResult = firstValueFrom(api.catalogWithServiceIdentifiers());
    const retryCatalogRequest = expectPath('/api/catalog');
    const retryIdentifiersRequest = expectPath('/api/serviceIdentifiers');
    const catalog: Catalog = {
      logicalStates: ['INSERTED'],
      attemptStates: ['PAYING'],
      warningStates: ['PAYMENT_SEND_ERROR'],
      unknownFilterValue: '~unknown',
      serviceIdentifiers: ['stale'],
      psps: [null],
      canali: [null],
      stazioni: [null],
      aggregateFilterPolicy: 'ONE_ATTEMPT_DIMENSION;STATION_REQUIRES_PA',
    };
    retryCatalogRequest.flush(catalog);
    retryIdentifiersRequest.flush(['recovered-service']);

    await expect(retryResult).resolves.toEqual({ ...catalog, serviceIdentifiers: ['recovered-service'] });
  });
});

describe('ObservabilityApi SSE establishment', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        { provide: SessionService, useValue: session },
      ],
    });
  });

  const session = { acquireToken: vi.fn(), handleUnauthorized: vi.fn() };
  beforeEach(() => {
    session.acquireToken.mockReset().mockResolvedValue('entra.id.token');
    session.handleUnauthorized.mockReset().mockResolvedValue(undefined);
  });

  afterEach(() => vi.unstubAllGlobals());

  it('authenticates the stream with the Entra ID token and drops the session on 401', async () => {
    const fetch = vi.fn().mockResolvedValue(new Response('', { status: 401 }));
    vi.stubGlobal('fetch', fetch);
    const api = TestBed.inject(ObservabilityApi);

    await expect(firstValueFrom(api.connect({ scope: 'overview' })))
      .rejects.toMatchObject<Partial<StreamHttpError>>({ status: 401 });

    expect(session.acquireToken).toHaveBeenCalled();
    expect(new Headers(fetch.mock.calls[0][1]?.headers).get('Authorization')).toBe('Bearer entra.id.token');
    expect(session.handleUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('signals a stalled stream when a buffering intermediary withholds every event', async () => {
    vi.useFakeTimers();
    try {
      vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => undefined)));
      const api = TestBed.inject(ObservabilityApi);
      const events: string[] = [];
      const subscription = api.connect({ scope: 'overview' }).subscribe(event => events.push(event.type));

      await vi.advanceTimersByTimeAsync(STREAM_STALL_TIMEOUT_MS - 1);
      expect(events).toEqual([]);
      await vi.advanceTimersByTimeAsync(1);
      expect(events).toEqual(['stalled']);
      subscription.unsubscribe();
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not signal a stalled stream once an event has arrived', async () => {
    vi.useFakeTimers();
    try {
      vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(
        new ReadableStream({ start: controller => controller.enqueue(new TextEncoder().encode('event: ready\ndata: {"type":"ready"}\n\n')) }),
        { status: 200, headers: { 'Content-Type': 'text/event-stream' } },
      ))));
      const api = TestBed.inject(ObservabilityApi);
      const events: string[] = [];
      const subscription = api.connect({ scope: 'overview' }).subscribe(event => events.push(event.type));

      await vi.advanceTimersByTimeAsync(STREAM_STALL_TIMEOUT_MS * 2);
      expect(events).toEqual(['ready']);
      subscription.unsubscribe();
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps the stream open while keepalive comments arrive, without emitting them', async () => {
    vi.useFakeTimers();
    try {
      const encoder = new TextEncoder();
      let push: ((chunk: string) => void) | undefined;
      const fetch = vi.fn(() => Promise.resolve(new Response(
        new ReadableStream<Uint8Array>({
          start: controller => {
            push = chunk => controller.enqueue(encoder.encode(chunk));
            push('id: event-1\nevent: ready\ndata: {"type":"ready"}\n\n');
          },
        }),
        { status: 200, headers: { 'Content-Type': 'text/event-stream' } },
      )));
      vi.stubGlobal('fetch', fetch);
      const api = TestBed.inject(ObservabilityApi);
      const events: string[] = [];
      const subscription = api.connect({ scope: 'overview' }).subscribe(event => events.push(event.type));

      for (let i = 0; i < 4; i++) {
        await vi.advanceTimersByTimeAsync(STREAM_IDLE_TIMEOUT_MS - 1_000);
        push?.(': keepalive\n\n');
      }
      await vi.advanceTimersByTimeAsync(1_000);

      expect(events).toEqual(['ready']);
      expect(fetch).toHaveBeenCalledTimes(1);
      subscription.unsubscribe();
    } finally {
      vi.useRealTimers();
    }
  });

  it('reconnects with Last-Event-ID when neither events nor keepalives arrive', async () => {
    vi.useFakeTimers();
    try {
      const fetch = vi.fn(() => Promise.resolve(new Response(
        new ReadableStream<Uint8Array>({
          start: controller => controller.enqueue(new TextEncoder().encode('id: event-1\nevent: ready\ndata: {"type":"ready"}\n\n')),
        }),
        { status: 200, headers: { 'Content-Type': 'text/event-stream' } },
      )));
      vi.stubGlobal('fetch', fetch);
      const api = TestBed.inject(ObservabilityApi);
      const events: string[] = [];
      const subscription = api.connect({ scope: 'overview' }).subscribe(event => events.push(event.type));

      await vi.advanceTimersByTimeAsync(STREAM_IDLE_TIMEOUT_MS - 1);
      expect(events).toEqual(['ready']);
      await vi.advanceTimersByTimeAsync(1);
      expect(events).toEqual(['ready', 'connection-error']);
      await vi.advanceTimersByTimeAsync(500);

      expect(fetch).toHaveBeenCalledTimes(2);
      expect(new Headers((fetch.mock.calls[1] as unknown as [string, RequestInit])[1].headers).get('Last-Event-ID')).toBe('event-1');
      subscription.unsubscribe();
    } finally {
      vi.useRealTimers();
    }
  });

  const closingStream = (): Response => new Response(
    new ReadableStream<Uint8Array>({
      start: controller => {
        controller.enqueue(new TextEncoder().encode('id: event-1\nevent: ready\ndata: {"type":"ready"}\n\n'));
        controller.close();
      },
    }),
    { status: 200, headers: { 'Content-Type': 'text/event-stream' } },
  );
  const lastEventIdOf = (fetch: ReturnType<typeof vi.fn>, call: number): string | null =>
    new Headers((fetch.mock.calls[call] as unknown as [string, RequestInit])[1].headers).get('Last-Event-ID');

  it('signals a resync and reconnects without cursor, backing off, when the server ends an aggregate stream', async () => {
    vi.useFakeTimers();
    try {
      const fetch = vi.fn(() => Promise.resolve(closingStream()));
      vi.stubGlobal('fetch', fetch);
      const api = TestBed.inject(ObservabilityApi);
      const events: string[] = [];
      const subscription = api.connect({ scope: 'overview' }).subscribe(event => events.push(event.type));

      await vi.advanceTimersByTimeAsync(0);
      expect(events).toEqual(['ready', 'resync-required']);
      expect(fetch).toHaveBeenCalledTimes(1);

      await vi.advanceTimersByTimeAsync(RESYNC_BASE_DELAY_MS);
      expect(fetch).toHaveBeenCalledTimes(2);
      expect(lastEventIdOf(fetch, 1)).toBeNull();
      // The fresh stream reuses the event id, which must not be dropped as a duplicate.
      expect(events).toEqual(['ready', 'resync-required', 'ready', 'resync-required']);

      await vi.advanceTimersByTimeAsync(RESYNC_BASE_DELAY_MS);
      expect(fetch).toHaveBeenCalledTimes(2);
      await vi.advanceTimersByTimeAsync(RESYNC_BASE_DELAY_MS);
      expect(fetch).toHaveBeenCalledTimes(3);
      subscription.unsubscribe();
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps resuming a payment stream with Last-Event-ID after a server close', async () => {
    vi.useFakeTimers();
    try {
      const fetch = vi.fn(() => Promise.resolve(closingStream()));
      vi.stubGlobal('fetch', fetch);
      const api = TestBed.inject(ObservabilityApi);
      const events: string[] = [];
      const subscription = api.connect({ scope: 'payment', paFiscalCode: '00000000001', noticeNumber: '300000000000000001' })
        .subscribe(event => events.push(event.type));

      await vi.advanceTimersByTimeAsync(500);

      expect(events).toEqual(['ready']);
      expect(fetch).toHaveBeenCalledTimes(2);
      expect(lastEventIdOf(fetch, 1)).toBe('event-1');
      subscription.unsubscribe();
    } finally {
      vi.useRealTimers();
    }
  });

  it('preserves an HTTP 422 status from stream establishment', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 422 })));
    const api = TestBed.inject(ObservabilityApi);

    await expect(firstValueFrom(api.connect({ scope: 'overview', psp: 'psp-a', canale: 'channel-a' })))
      .rejects.toMatchObject<Partial<StreamHttpError>>({ status: 422 });
  });

  it('exposes an HTTP 500 status while retaining the retrying stream', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 500 })));
    const api = TestBed.inject(ObservabilityApi);

    const event = await firstValueFrom(api.connect({ scope: 'overview' }));

    expect(event.type).toBe('connection-error');
    expect(JSON.parse(event.data)).toEqual({ status: 500 });
  });

  it('signals replay expiration only after the fresh stream is established', async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce(new Response('', { status: 410 }))
      .mockResolvedValueOnce(new Response('', { status: 200 }));
    vi.stubGlobal('fetch', fetch);
    const api = TestBed.inject(ObservabilityApi);

    const event = await firstValueFrom(api.connect({ scope: 'payment', paFiscalCode: '00000000001', noticeNumber: '300000000000000001' }));

    expect(event.type).toBe('replay-expired');
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('sends one normalized page scope through a single SSE request', async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(
      'event: ready\ndata: {"type":"ready","scope":{"scope":"payment-list","keys":"00000000001:300000000000000001"},"projectionRevision":1}\n\n',
      { status: 200 },
    ));
    vi.stubGlobal('fetch', fetch);
    const api = TestBed.inject(ObservabilityApi);

    const event = await firstValueFrom(api.connect({
      scope: 'payment-list',
      keys: '00000000001:300000000000000001',
    }));

    expect(event.type).toBe('ready');
    expect(fetch).toHaveBeenCalledTimes(1);
    const url = new URL(String(fetch.mock.calls[0][0]), 'http://localhost');
    expect(url.searchParams.get('scope')).toBe('payment-list');
    expect(url.searchParams.get('keys')).toBe('00000000001:300000000000000001');
  });

  it('releases browser connections on pagehide and replays when a cached page is restored', async () => {
    const encoder = new TextEncoder();
    let eventNumber = 0;
    const fetch = vi.fn((_url: RequestInfo | URL, options?: RequestInit) => {
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(encoder.encode(`id: event-${++eventNumber}\nevent: ready\ndata: {"type":"ready"}\n\n`));
          options?.signal?.addEventListener('abort', () => {
            controller.error(new DOMException('Aborted', 'AbortError'));
          }, { once: true });
        },
      });
      return Promise.resolve(new Response(body, { status: 200 }));
    });
    vi.stubGlobal('fetch', fetch);
    const events: MessageEvent<string>[] = [];
    const subscription = TestBed.inject(ObservabilityApi).connect({ scope: 'overview' })
      .subscribe(event => events.push(event));

    try {
      await vi.waitFor(() => expect(events).toHaveLength(1));
      const firstSignal = fetch.mock.calls[0][1]?.signal;
      window.dispatchEvent(new Event('pagehide'));
      expect(firstSignal?.aborted).toBe(true);

      window.dispatchEvent(new Event('pageshow'));
      await vi.waitFor(() => expect(events).toHaveLength(2));
      expect(fetch).toHaveBeenCalledTimes(2);
      expect(new Headers(fetch.mock.calls[1][1]?.headers).get('Last-Event-ID')).toBe('event-1');
      expect(events.every(event => event.type === 'ready')).toBe(true);
    } finally {
      subscription.unsubscribe();
    }

    expect(fetch.mock.calls[1][1]?.signal?.aborted).toBe(true);
    window.dispatchEvent(new Event('pageshow'));
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});

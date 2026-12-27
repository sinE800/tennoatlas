import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RawApiResponse } from '@/lib/http';
import {
  ALECA_STATS_URL,
  AlecaStatsError,
  decodeAlecaStatsResponse,
  earliestDataPoint,
  fetchAlecaPublicStats,
  latestDataPoint,
  normalizeAlecaPublicStats,
  sharedAlecaScopes,
  summarizeTrades,
  tradeTypeLabel,
  type AlecaPublicStats,
} from '@/features/progress/alecaStats';

const PAYLOAD = {
  generalDataPoints: [
    {
      ts: '2026-12-01T10:00:00Z',
      plat: 120,
      credits: 500_000,
      endo: 1_200,
      ducats: 300,
      aya: 5,
      vitus: 10,
      relicOpened: 4,
      trades: 2,
      mr: 12,
      percentageCompletion: 63,
    },
    {
      ts: '2026-12-20T10:00:00Z',
      plat: 420,
      credits: 750_000,
      endo: 1_800,
      ducats: 150,
      aya: 8,
      vitus: 10,
      relicOpened: 9,
      trades: 7,
      mr: 13,
      percentageCompletion: 66,
    },
  ],
  trades: [
    {
      ts: '2026-12-10T12:00:00Z',
      tx: [{ name: 'ash_prime_set', displayName: 'Ash Prime Set', cnt: 1, rank: 0 }],
      rx: [{ name: 'platinum', displayName: 'Platinum', cnt: 80, rank: 0 }],
      user: 'Vendeur',
      type: 0,
      totalPlat: 80,
    },
    {
      ts: '2026-12-12T12:00:00Z',
      tx: [{ name: 'platinum', displayName: 'Platinum', cnt: 50, rank: 0 }],
      rx: [
        { name: 'ash_prime_set', displayName: 'Ash Prime Set', cnt: 1, rank: 0 },
        { name: 'primed_continuity', displayName: 'Primed Continuity', cnt: 1, rank: 10 },
      ],
      user: 'Acheteur',
      type: 1,
      totalPlat: -50,
    },
  ],
  lastUpdate: '2026-12-20T10:05:00Z',
  userHash: 'hash-anonyme',
  publicParts: 255,
  usernameWhenPublic: 'TennoTest',
};

const raw = (status: number, body: string, contentType = 'application/json'): RawApiResponse => ({
  status,
  body,
  contentType,
  base64: false,
  fromCache: false,
});

describe('alecaStats — normalisation', () => {
  it('normalise les points de statistiques et les échanges', () => {
    const stats = normalizeAlecaPublicStats(PAYLOAD);
    expect(stats).toMatchObject({
      lastUpdate: '2026-12-20T10:05:00Z',
      userHash: 'hash-anonyme',
      publicParts: 255,
      usernameWhenPublic: 'TennoTest',
    });
    expect(stats.generalDataPoints).toHaveLength(2);
    expect(stats.generalDataPoints[0]).toEqual({
      ts: '2026-12-01T10:00:00Z',
      plat: 120,
      credits: 500_000,
      endo: 1_200,
      ducats: 300,
      aya: 5,
      vitus: 10,
      relicOpened: 4,
      trades: 2,
      mr: 12,
      percentageCompletion: 63,
    });
    expect(stats.trades).toHaveLength(2);
    expect(stats.trades[0]).toMatchObject({ user: 'Vendeur', type: 0, totalPlat: 80 });
    expect(stats.trades[0].tx[0]).toEqual({ name: 'ash_prime_set', displayName: 'Ash Prime Set', count: 1, rank: 0 });
    expect(latestDataPoint(stats)?.plat).toBe(420);
    expect(earliestDataPoint(stats)?.plat).toBe(120);
  });

  it('tolère les champs manquants et filtre les entrées invalides', () => {
    const stats = normalizeAlecaPublicStats({
      generalDataPoints: [null, { plat: 'nope', credits: 1200, trades: 3 }, { ts: 'x' }],
      trades: [{ type: 2, tx: [{ name: '' }, { displayName: 'Objet' }], rx: 'pas un tableau' }],
    });
    expect(stats.generalDataPoints).toHaveLength(2);
    expect(stats.generalDataPoints[0]).toMatchObject({ ts: '', plat: null, credits: 1200, endo: null, trades: 3 });
    expect(stats.trades).toHaveLength(1);
    expect(stats.trades[0]).toMatchObject({ ts: '', user: '', type: 2, totalPlat: null });
    expect(stats.trades[0].tx).toEqual([{ name: 'Objet', displayName: 'Objet', count: 1, rank: null }]);
    expect(stats.trades[0].rx).toEqual([]);
    expect(stats).toMatchObject({ lastUpdate: null, userHash: null, publicParts: null, usernameWhenPublic: null });

    const empty = normalizeAlecaPublicStats({});
    expect(empty.generalDataPoints).toEqual([]);
    expect(empty.trades).toEqual([]);
    expect(latestDataPoint(empty)).toBeNull();
    expect(earliestDataPoint(empty)).toBeNull();
  });

  it('refuse les charges utiles qui ne sont pas des statistiques', () => {
    for (const payload of [null, 'texte', 42, [], { generalDataPoints: 'x' }, { trades: {} }]) {
      expect(() => normalizeAlecaPublicStats(payload)).toThrowError(AlecaStatsError);
      try {
        normalizeAlecaPublicStats(payload);
      } catch (error) {
        expect((error as AlecaStatsError).code).toBe('format');
      }
    }
  });

  it('décode les sections partagées du masque publicParts', () => {
    expect(sharedAlecaScopes(511)).toEqual([
      'Échanges',
      'Platine',
      'Ducats',
      'Endo',
      'Crédits',
      'Données du compte',
      'Aya',
      'Reliques',
      'Vitus',
    ]);
    expect(sharedAlecaScopes(255)).not.toContain('Vitus');
    expect(sharedAlecaScopes(5)).toEqual(['Échanges', 'Ducats']);
    expect(sharedAlecaScopes(2)).toEqual(['Platine']);
    expect(sharedAlecaScopes(0)).toEqual([]);
    expect(sharedAlecaScopes(null)).toEqual([]);
    expect(sharedAlecaScopes(undefined)).toEqual([]);
  });
});

describe('alecaStats — réponses HTTP et erreurs', () => {
  it('décode une réponse 200 valide (texte ou base64)', () => {
    const direct = decodeAlecaStatsResponse(raw(200, JSON.stringify(PAYLOAD)));
    expect(direct.generalDataPoints).toHaveLength(2);

    const encoded = Buffer.from(JSON.stringify(PAYLOAD), 'utf8').toString('base64');
    const fromBase64 = decodeAlecaStatsResponse({ status: 200, body: encoded, contentType: 'application/json', base64: true, fromCache: false });
    expect(fromBase64.usernameWhenPublic).toBe('TennoTest');
  });

  it('traduit le jeton invalide (HTTP 500 « Invalid token ») sans relayer l’URL', () => {
    const response = raw(500, JSON.stringify({ type: 'rfc9110', title: 'An error occurred', status: 500, detail: 'Invalid token' }), 'application/problem+json');
    let caught: unknown;
    try {
      decodeAlecaStatsResponse(response);
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(AlecaStatsError);
    const error = caught as AlecaStatsError;
    expect(error.code).toBe('invalid');
    expect(error.message).toContain('Jeton refusé');
    expect(error.message).not.toContain('http');
    expect(error.message).not.toContain('public?token');
  });

  it('gère les limites de débit, les erreurs serveur et les réponses illisibles', () => {
    const rate = (() => {
      try {
        decodeAlecaStatsResponse(raw(429, ''));
      } catch (error) {
        return error as AlecaStatsError;
      }
      return null;
    })();
    expect(rate?.code).toBe('server');
    expect(rate?.message).toContain('limite');

    const notFound = (() => {
      try {
        decodeAlecaStatsResponse(raw(404, ''));
      } catch (error) {
        return error as AlecaStatsError;
      }
      return null;
    })();
    expect(notFound?.code).toBe('server');

    const server = (() => {
      try {
        decodeAlecaStatsResponse(raw(503, 'indisponible'));
      } catch (error) {
        return error as AlecaStatsError;
      }
      return null;
    })();
    expect(server?.code).toBe('server');
    expect(server?.message).toContain('HTTP 503');

    const invalidJson = (() => {
      try {
        decodeAlecaStatsResponse(raw(200, '<html>oups</html>', 'text/html'));
      } catch (error) {
        return error as AlecaStatsError;
      }
      return null;
    })();
    expect(invalidJson?.code).toBe('format');
  });

  it('refuse un jeton vide avant tout appel réseau', async () => {
    await expect(fetchAlecaPublicStats('   ')).rejects.toMatchObject({ code: 'empty' });
  });

  it('appelle l’endpoint public et ne divulgue jamais le jeton dans les erreurs', async () => {
    const token = 'jeton-tres-secret-123';
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ detail: 'Invalid token' }), {
        status: 500,
        headers: { 'content-type': 'application/problem+json' },
      }),
    );
    let invalid: unknown;
    try {
      await fetchAlecaPublicStats(token);
    } catch (error) {
      invalid = error;
    }
    expect(invalid).toBeInstanceOf(AlecaStatsError);
    expect((invalid as AlecaStatsError).code).toBe('invalid');
    expect((invalid as AlecaStatsError).message).not.toContain(token);
    const [firstUrl] = fetchMock.mock.calls[0] as [string];
    expect(firstUrl.startsWith('/wf-aleca/api/stats/public?token=')).toBe(true);
    expect(firstUrl).toContain(encodeURIComponent(token));

    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify(PAYLOAD), { status: 200, headers: { 'content-type': 'application/json' } }),
    );
    const ok = await fetchAlecaPublicStats(`  ${token}  `);
    expect(ok.generalDataPoints).toHaveLength(2);
    expect(ok.usernameWhenPublic).toBe('TennoTest');
    expect(ALECA_STATS_URL).toBe('https://stats.alecaframe.com/api/stats/public');

    fetchMock.mockRejectedValueOnce(new Error(`network ${token}`));
    let network: unknown;
    try {
      await fetchAlecaPublicStats(token);
    } catch (error) {
      network = error;
    }
    expect(network).toBeInstanceOf(AlecaStatsError);
    expect((network as AlecaStatsError).code).toBe('network');
    expect((network as AlecaStatsError).message).not.toContain(token);
  });
});

describe('alecaStats — synthèse des échanges', () => {
  it('compte les ventes, achats, échanges et le volume de platine', () => {
    const stats: AlecaPublicStats = normalizeAlecaPublicStats(PAYLOAD);
    const summary = summarizeTrades(stats.trades);
    expect(summary.total).toBe(2);
    expect(summary.sales).toBe(1);
    expect(summary.purchases).toBe(1);
    expect(summary.exchanges).toBe(0);
    expect(summary.volumePlat).toBe(130);
    expect(summary.topItems[0]).toMatchObject({ name: 'Ash Prime Set', count: 2, platLinked: 2 });
    expect(tradeTypeLabel(0)).toBe('Vente');
    expect(tradeTypeLabel(1)).toBe('Achat');
    expect(tradeTypeLabel(2)).toBe('Échange');
    expect(tradeTypeLabel(null)).toBe('Transaction');
    expect(summarizeTrades([])).toEqual({ total: 0, sales: 0, purchases: 0, exchanges: 0, volumePlat: 0, topItems: [] });
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

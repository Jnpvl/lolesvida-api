import { RiotService } from './riot.service';
import { RiotApiException } from './riot.errors';

jest.mock('axios', () => {
  const get = jest.fn();
  return {
    __esModule: true,
    default: {
      create: jest.fn(() => ({ get })),
      isAxiosError: (err: unknown) =>
        Boolean(
          err &&
            typeof err === 'object' &&
            (err as { isAxiosError?: boolean }).isAxiosError,
        ),
    },
    AxiosError: class AxiosError extends Error {
      isAxiosError = true;
    },
  };
});

import axios from 'axios';

const mockedAxios = axios as unknown as {
  create: jest.Mock;
};

describe('RiotService', () => {
  function buildService(env: Record<string, string | undefined> = {}) {
    const config = {
      get: (key: string) => env[key],
    };
    const service = new RiotService(config as never);
    const http = mockedAxios.create.mock.results.at(-1)?.value as {
      get: jest.Mock;
    };
    return { service, http };
  }

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('uses mock dataSource when RIOT_API_KEY is missing', async () => {
    const { service } = buildService({});
    expect(service.dataSource).toBe('mock');
    expect(service.usingMock).toBe(true);
    const account = await service.resolveAccount('Demo', 'NA1', 'na1');
    expect(account.gameName).toBe('Demo');
    expect(account.puuid).toContain('mock-puuid');
  });

  it('calls Riot account-v1 when API key is set', async () => {
    const { service, http } = buildService({ RIOT_API_KEY: 'RGAPI-test' });
    expect(service.dataSource).toBe('riot');
    http.get.mockResolvedValue({
      status: 200,
      headers: {},
      data: { puuid: 'p1', gameName: 'Demo', tagLine: 'NA1' },
    });

    const account = await service.resolveAccount('Demo', 'NA1', 'na1');
    expect(account.puuid).toBe('p1');
    expect(http.get).toHaveBeenCalledWith(
      expect.stringContaining('/riot/account/v1/accounts/by-riot-id/Demo/NA1'),
    );
  });

  it('maps 404 to structured RiotApiException', async () => {
    const { service, http } = buildService({ RIOT_API_KEY: 'RGAPI-test' });
    http.get.mockResolvedValue({
      status: 404,
      headers: {},
      data: { status: { message: 'not found' } },
    });

    await expect(service.resolveAccount('Nope', 'NA1', 'na1')).rejects.toEqual(
      expect.any(RiotApiException),
    );
    try {
      await service.resolveAccount('Nope', 'NA1', 'na1');
    } catch (err) {
      expect((err as RiotApiException).getResponse()).toMatchObject({
        error: 'riot_not_found',
        statusCode: 404,
      });
    }
  });

  it('maps 401/403 to structured errors', async () => {
    const { service, http } = buildService({ RIOT_API_KEY: 'bad' });
    http.get.mockResolvedValue({ status: 401, headers: {}, data: {} });
    await expect(service.getMatchIds('p', 'na1')).rejects.toMatchObject({
      code: 'riot_unauthorized',
    });

    http.get.mockResolvedValue({ status: 403, headers: {}, data: {} });
    await expect(service.getMatch('NA1_1', 'na1')).rejects.toMatchObject({
      code: 'riot_forbidden',
    });
  });

  it('retries on 429 using Retry-After then succeeds', async () => {
    const { service, http } = buildService({
      RIOT_API_KEY: 'RGAPI-test',
      RIOT_MAX_RETRIES: '2',
    });

    http.get
      .mockResolvedValueOnce({
        status: 429,
        headers: { 'retry-after': '0' },
        data: {},
      })
      .mockResolvedValueOnce({
        status: 200,
        headers: {},
        data: ['NA1_1'],
      });

    await expect(service.getMatchIds('p', 'na1', 1)).resolves.toEqual(['NA1_1']);
    expect(http.get).toHaveBeenCalledTimes(2);
  });

  it('caches profile mastery within TTL', async () => {
    const { service, http } = buildService({
      RIOT_API_KEY: 'RGAPI-test',
      RIOT_PROFILE_TTL_SECONDS: '60',
    });
    http.get.mockResolvedValue({
      status: 200,
      headers: {},
      data: [{ championId: 1, championLevel: 7, championPoints: 100, lastPlayTime: 1 }],
    });

    await service.getChampionMastery('puuid', 'na1');
    await service.getChampionMastery('puuid', 'na1');
    expect(http.get).toHaveBeenCalledTimes(1);
  });
});

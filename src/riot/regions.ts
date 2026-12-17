/** Platform → regional routing for match-v5 / account-v1 */
export const PLATFORM_TO_REGIONAL: Record<string, string> = {
  na1: 'americas',
  br1: 'americas',
  la1: 'americas',
  la2: 'americas',
  euw1: 'europe',
  eun1: 'europe',
  tr1: 'europe',
  ru: 'europe',
  kr: 'asia',
  jp1: 'asia',
  oc1: 'sea',
  ph2: 'sea',
  sg2: 'sea',
  th2: 'sea',
  tw2: 'sea',
  vn2: 'sea',
};

export const SUPPORTED_PLATFORMS = Object.keys(PLATFORM_TO_REGIONAL);

export function normalizePlatform(region: string): string {
  const key = region.trim().toLowerCase();
  if (!PLATFORM_TO_REGIONAL[key]) {
    throw new Error(
      `Unsupported region "${region}". Use one of: ${SUPPORTED_PLATFORMS.join(', ')}`,
    );
  }
  return key;
}

export function regionalRouting(platform: string): string {
  return PLATFORM_TO_REGIONAL[normalizePlatform(platform)];
}

/** Queue IDs we analyze (SR + ARAM only) */
export const QUEUE_FILTERS = {
  solo: 420,
  flex: 440,
  normal_draft: 400,
  normal_blind: 430,
  aram: 450,
} as const;

export const SR_QUEUES = new Set([420, 440, 400, 430]);
export const ARAM_QUEUES = new Set([450]);
export const ANALYZED_QUEUES = new Set([...SR_QUEUES, ...ARAM_QUEUES]);

export function queueLabel(queueId: number): string {
  switch (queueId) {
    case 420:
      return 'Solo/Duo';
    case 440:
      return 'Flex';
    case 400:
      return 'Normal Draft';
    case 430:
      return 'Normal Blind';
    case 450:
      return 'ARAM';
    default:
      return `Queue ${queueId}`;
  }
}

export interface GeminiErrorClassification {
  status: number;
  code: 'QUOTA_EXCEEDED' | 'API_KEY_INVALID' | 'MODEL_NOT_FOUND' | 'UPSTREAM_ERROR';
  paidKeyRequired: boolean;
  cooldownMs: number;
  userMessage: string;
}

export function classifyGeminiError(err: unknown): GeminiErrorClassification {
  const anyErr = err as Record<string, unknown> | null | undefined;
  const rawMessage =
    typeof anyErr?.message === 'string'
      ? anyErr.message
      : typeof err === 'string'
        ? err
        : JSON.stringify(err ?? '');

  const rawStatus = Number(anyErr?.status ?? anyErr?.code);
  const lower = rawMessage.toLowerCase();

  const isQuota =
    rawStatus === 429 ||
    lower.includes('resource_exhausted') ||
    lower.includes('exceeded your current quota') ||
    lower.includes('rate limit');

  if (isQuota) {
    const isFreeTierZeroLimit =
      lower.includes('free_tier') ||
      lower.includes('limit: 0');
    return {
      status: 429,
      code: 'QUOTA_EXCEEDED',
      paidKeyRequired: isFreeTierZeroLimit,
      cooldownMs: isFreeTierZeroLimit ? 300_000 : 60_000,
      userMessage: isFreeTierZeroLimit
        ? 'Image and video generation require a billing-enabled Gemini API key. Select a paid key in Settings > Secrets.'
        : 'Gemini API quota reached. Please wait a moment or check your billing plan in Settings > Secrets.',
    };
  }

  if (
    rawStatus === 401 ||
    rawStatus === 403 ||
    lower.includes('permission_denied') ||
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid')
  ) {
    return {
      status: rawStatus === 403 ? 403 : 400,
      code: 'API_KEY_INVALID',
      paidKeyRequired: false,
      cooldownMs: 300_000,
      userMessage: 'Gemini API key is missing or invalid. Check your key in Settings > Secrets.',
    };
  }

  if (rawStatus === 404 || lower.includes('not_found')) {
    return {
      status: 404,
      code: 'MODEL_NOT_FOUND',
      paidKeyRequired: false,
      cooldownMs: 60_000,
      userMessage: 'The configured Gemini model could not be found.',
    };
  }

  return {
    status: Number.isFinite(rawStatus) && rawStatus >= 400 && rawStatus < 600 ? rawStatus : 502,
    code: 'UPSTREAM_ERROR',
    paidKeyRequired: false,
    cooldownMs: 15_000,
    userMessage: 'Gemini service is temporarily unavailable.',
  };
}

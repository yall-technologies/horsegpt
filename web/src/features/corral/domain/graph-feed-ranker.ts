// Pure domain helpers for PR 061: 2nd-degree graph feed ranking, minor follow guard, and recipient-local 10DLC quiet hours.

export const DIRECT_FOLLOW_WEIGHT = 100;
export const SECOND_DEGREE_WEIGHT = 55;
export const TAGGED_ENTITY_WEIGHT = 40;
export const BASE_DISCOVERY_WEIGHT = 10;
export const RECENCY_HALF_LIFE_HOURS = 24;
export const MIN_DECAY_FACTOR = 0.1;
export const ONE_UNIT = 1;
export const ZERO_SCORE = 0;
export const MS_PER_HOUR = 3600000;
export const DEFAULT_QUIET_START_HOUR = 21;
export const DEFAULT_QUIET_END_HOUR = 8;
export const HOURS_IN_DAY = 24;
export const FALLBACK_TIME_ZONE = "America/Denver";
export const MAX_FEED_DEPTH = 2;
export const DECIMAL_RADIX = 10;
export const SCORE_DECIMALS = 4;

export type CorralPostRecord = {
  id: string;
  author_id: string;
  body: string;
  media_kind: string;
  created_at: string;
  posted_as_thing_uuid?: string | null;
  posted_as_kind?: string | null;
  tagged_entity_uuids?: string[] | null;
};

export type SecondDegreeContext = {
  entityUuid: string;
  viaLabel: string;
  relation: string;
  hop: number;
};

export type RankedCorralPost = CorralPostRecord & {
  rankScore: number;
  matchKind: "direct" | "second_degree" | "tagged" | "discovery";
  explainChip: string | null;
};

export type MinorFollowGuardResult = {
  followState: "follow_and_subscribe" | "follow_only";
  allowMarketingSms: boolean;
  blockedReason: "minor_marketing_blocked" | null;
};

export type QuietHoursEvaluation = {
  isQuiet: boolean;
  allowedToSend: boolean;
  recipientLocalHour: number;
  resolvedTimeZone: string;
};

export function evaluateMinorFollowGuard(
  isMinor: boolean,
  requestedSubscribe: boolean,
): MinorFollowGuardResult {
  if (isMinor && requestedSubscribe) {
    return {
      followState: "follow_only",
      allowMarketingSms: false,
      blockedReason: "minor_marketing_blocked",
    };
  }
  if (requestedSubscribe) {
    return {
      followState: "follow_and_subscribe",
      allowMarketingSms: true,
      blockedReason: null,
    };
  }
  return {
    followState: "follow_only",
    allowMarketingSms: false,
    blockedReason: null,
  };
}

export function resolveLocalHour(now: Date, timeZone: string | null | undefined): {
  hour: number;
  resolvedTimeZone: string;
} {
  const candidate = (timeZone ?? "").trim() || FALLBACK_TIME_ZONE;
  const formatHour = (tz: string): number => {
    const formatter = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hour: "2-digit",
      hourCycle: "h23",
    });
    const raw = formatter.format(now);
    const parsed = Number.parseInt(raw, DECIMAL_RADIX);
    return Number.isNaN(parsed) ? ZERO_SCORE : parsed % HOURS_IN_DAY;
  };
  try {
    return { hour: formatHour(candidate), resolvedTimeZone: candidate };
  } catch {
    return { hour: formatHour(FALLBACK_TIME_ZONE), resolvedTimeZone: FALLBACK_TIME_ZONE };
  }
}

export function isWithinRecipientQuietHours(
  now: Date,
  recipientTimeZone: string | null | undefined,
  quietStartHour: number = DEFAULT_QUIET_START_HOUR,
  quietEndHour: number = DEFAULT_QUIET_END_HOUR,
): QuietHoursEvaluation {
  const { hour, resolvedTimeZone } = resolveLocalHour(now, recipientTimeZone);
  const start = ((quietStartHour % HOURS_IN_DAY) + HOURS_IN_DAY) % HOURS_IN_DAY;
  const end = ((quietEndHour % HOURS_IN_DAY) + HOURS_IN_DAY) % HOURS_IN_DAY;
  const isQuiet = start > end
    ? hour >= start || hour < end
    : start < end
      ? hour >= start && hour < end
      : false;
  return {
    isQuiet,
    allowedToSend: !isQuiet,
    recipientLocalHour: hour,
    resolvedTimeZone,
  };
}

function recencyDecay(createdAtIso: string, nowMs: number): number {
  const parsed = Date.parse(createdAtIso);
  if (Number.isNaN(parsed)) return MIN_DECAY_FACTOR;
  const ageHours = Math.max(ZERO_SCORE, (nowMs - parsed) / MS_PER_HOUR);
  const decay = ONE_UNIT / (ONE_UNIT + ageHours / RECENCY_HALF_LIFE_HOURS);
  return Math.max(MIN_DECAY_FACTOR, decay);
}

export function rankUnifiedFeed(
  posts: readonly CorralPostRecord[],
  directFollowUuids: ReadonlySet<string>,
  secondDegreeMap: ReadonlyMap<string, SecondDegreeContext>,
  nowMs: number = Date.now(),
): RankedCorralPost[] {
  const ranked: RankedCorralPost[] = posts.map((post) => {
    const actorUuid = post.posted_as_thing_uuid ?? post.author_id;
    const tagged = post.tagged_entity_uuids ?? [];
    let baseWeight = BASE_DISCOVERY_WEIGHT;
    let matchKind: RankedCorralPost["matchKind"] = "discovery";
    let explainChip: string | null = null;

    if (directFollowUuids.has(actorUuid) || directFollowUuids.has(post.author_id)) {
      baseWeight = DIRECT_FOLLOW_WEIGHT;
      matchKind = "direct";
      explainChip = "Following";
    } else {
      const via = secondDegreeMap.get(actorUuid) ?? secondDegreeMap.get(post.author_id);
      if (via) {
        baseWeight = SECOND_DEGREE_WEIGHT;
        matchKind = "second_degree";
        explainChip = `Because you follow ${via.viaLabel}`;
      }
    }

    const taggedHit = tagged.find((id) => directFollowUuids.has(id) || secondDegreeMap.has(id));
    if (taggedHit) {
      baseWeight += TAGGED_ENTITY_WEIGHT;
      if (matchKind === "discovery") {
        matchKind = "tagged";
        const via = secondDegreeMap.get(taggedHit);
        explainChip = via ? `Tagged via ${via.viaLabel}` : "Tagged in your network";
      }
    }

    const rankScore = Number((baseWeight * recencyDecay(post.created_at, nowMs)).toFixed(SCORE_DECIMALS));
    return { ...post, rankScore, matchKind, explainChip };
  });

  return ranked.sort((a, b) => {
    if (b.rankScore !== a.rankScore) return b.rankScore - a.rankScore;
    return Date.parse(b.created_at) - Date.parse(a.created_at);
  });
}

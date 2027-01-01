import { normalizeLeaderboard } from './leaderboard';
import { livePollInterval } from './refreshPolicy';
import { aimOrigin } from './aimService';
import { decodeAimDocument, encodeAimDocument } from './aimCodec';
import type { AimDocument } from './aimTypes';
import {
  ownedBuddies,
  applyBuddyChoices,
  equippedBuddy,
  sameBuddy,
  type BuddyChoice,
  type OwnedBuddy,
} from './buddies';
import { recordRequest } from './diagnostics';
import {
  weaponChoices,
  preparePreset,
  verifyPreset,
  type LoadoutPreset,
  type LoadoutEditor,
} from './presets';
import { orderResult } from './purchases';
import { submitConfirmedOffer } from './purchaseRequest';
import { ownedItemIds, ownedQuantities } from './ownership';
import { assertCookieSubject, cleanSessionCookies } from './sessionCookies';
import {
  DAY_MS,
  FULL_SNAPSHOT,
  keepCached,
  shouldFetchSection,
  type SnapshotPlan,
} from './refreshPolicy';
import { parseChatBootstrap } from './chatBootstrap';
import { prepareIdentityEdit, verifyIdentity } from './identity';
import {
  assertInQueue,
  assertLeader,
  assertQueueReady,
  assertQueueSelectable,
  assertRemovable,
  assertRequest,
  normalizeParty,
  normalizePartyPlayer,
  validateInviteCode,
  validateRiotId,
} from './party';
import type { Party } from './partyTypes';
import {
  ownedSprays,
  prepareSprayEdit,
  spraySlots,
  verifySprayEdit,
  SPRAY_TYPE,
  type SpraySlot,
  type SprayEdit,
} from './sprays';
import { PlayerScope } from './playerScope';
import { hasPlayerName, mergePlayerIdentity, nameAliases } from './playerNames';
import { glzOrigin, normalizeLive } from './live';
import { normalizeLiveEquipment } from './liveEquipment';
import { catalogWithContent } from './rank';
import type { PlayerRef, PlayerProfile, IdentityEdit } from './playerTypes';
import type {
  Catalog,
  CatalogItem,
  LiveGame,
  LoginTokens,
  MatchDetail,
  MatchSummary,
  Region,
  Section,
  Session,
  Snapshot,
  Store,
  Loadout,
} from './types';
import {
  accountFromUserInfo,
  decodeJwtClaimsUnverified,
  REGIONS,
  sessionActive,
  validateSession,
} from './auth';
import { CatalogClient } from './catalog';
import { HttpClient, SingleFlightCache, type RequestPolicy } from './http';
import {
  AppError,
  array,
  object,
  requiredNumber,
  safeError,
  sameSubject,
  text,
  token,
  uuid,
} from './validation';
import { normalizeMapRatings } from './mapRatings';
import {
  normalizePremierCrests,
  normalizePremierEligibility,
  normalizePremierMatchHistory,
  normalizePremierPlayer,
  normalizePremierRoster,
  normalizePremierSeasonMeta,
  type PremierOverview,
} from './premier';
import { normalizePenalties, type PenaltyReport } from './penalties';
import { normalizeMailbox, type RiotMail } from './mailbox';
import { itemFavorited, normalizeFavoriteIds } from './favorites';
import {
  ITEM_TYPES,
  normalizeCollection,
  normalizeLoadout,
  normalizeMatchDetail,
  normalizeMatches,
  normalizeAccountXp,
  normalizeDailyTicket,
  normalizeProgression,
  normalizeRank,
  normalizeStore,
  normalizeWallet,
} from './normalize';
const PLATFORM =
  'ew0KCSJwbGF0Zm9ybVR5cGUiOiAiUEMiLA0KCSJwbGF0Zm9ybU9TIjogIldpbmRvd3MiLA0KCSJwbGF0Zm9ybU9TVmVyc2lvbiI6ICIxMC4wLjE5MDQyLjEuMjU2LjY0Yml0IiwNCgkicGxhdGZvcm1DaGlwc2V0IjogIlVua25vd24iDQp9';
export async function connectAccount(
  http: HttpClient,
  input: LoginTokens,
  regionOverride?: Region,
): Promise<Session> {
  token(input.accessToken);
  if (!Number.isFinite(input.expiresAt) || input.expiresAt <= Date.now() + 30000)
    throw new AppError('SESSION_EXPIRED', 'The supplied session has expired.');
  const headers = {
    Authorization: `Bearer ${input.accessToken}`,
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  const [info, entitlements] = await Promise.all([
    http.json('https://auth.riotgames.com/userinfo', { headers }),
    http.json('https://entitlements.auth.riotgames.com/api/token/v1', {
      method: 'POST',
      headers,
      body: '{}',
    }),
  ]);
  const subject = uuid(object(info.data).sub);
  const cookies = cleanSessionCookies(input.reauthCookies);
  assertCookieSubject(cookies, subject);
  if (input.idToken) {
    const idSubject = text(decodeJwtClaimsUnverified(input.idToken).sub);
    if (idSubject && idSubject.toLowerCase() !== subject)
      throw new AppError('ACCOUNT_MISMATCH', 'The login tokens refer to different accounts.');
  }
  let detected: string | undefined;
  if (input.idToken) {
    try {
      const geo = await http.json('https://riot-geo.pas.si.riotgames.com/pas/v1/product/valorant', {
        method: 'PUT',
        headers,
        body: JSON.stringify({ id_token: token(input.idToken) }),
      });
      detected = text(object(object(geo.data).affinities).live) || undefined;
    } catch (error) {
      if (!regionOverride)
        throw new AppError(
          'REGION',
          'Riot could not detect the account region. Choose a region and reconnect.',
        );
    }
  }
  const region =
    regionOverride ?? (REGIONS.includes(detected as Region) ? (detected as Region) : undefined);
  if (!region) throw new AppError('REGION', 'Choose the account region to finish linking.');
  const session: Session = {
    version: 2,
    account: accountFromUserInfo(
      info.data,
      region,
      Math.min(input.expiresAt, Date.now() + 3600000),
    ),
    accessToken: input.accessToken,
    entitlementsToken: token(object(entitlements.data).entitlements_token),
    reauth: cookies.ssid ? { cookies, capturedAt: Date.now() } : undefined,
  };

  session.account.canReauth = Boolean(session.reauth?.cookies.ssid);
  return validateSession(session);
}
async function section<T>(loader: () => Promise<T>): Promise<Section<T>> {
  try {
    return { status: 'ready', data: await loader(), fetchedAt: Date.now() };
  } catch (error) {
    const e = safeError(error);
    return { status: 'error', message: e.message, code: e.code, retryAt: e.retryAt };
  }
}
export class RiotClient {
  private cache = new SingleFlightCache();
  private aliases = new Map<string, { name: string; tag: string; until: number }>();
  private loadoutEndpoint: 'v3' | 'v2' = 'v3';
  private storeEndpoint: 'v2' | 'v3' = 'v3';
  private identityWrite: Promise<Loadout> | undefined;
  private disposed = false;
  private sessionRejected = false;
  private rejectionFlight?: Promise<void>;
  private rejectSession(): Promise<void> {
    this.sessionRejected = true;
    this.cache.clear();
    return (this.rejectionFlight ??= Promise.resolve()
      .then(() => this.onRejected?.())
      .catch(() => {
        recordRequest({
          at: Date.now(),
          service: 'Session renewal',
          method: 'STATE',
          code: 'REJECTION_SAVE_FAILED',
          durationMs: 0,
        });
      }));
  }
  needsReauth() {
    return this.sessionRejected;
  }
  async settleRejection(): Promise<void> {
    await this.rejectionFlight;
  }
  constructor(
    private session: Session,
    private http: HttpClient,
    private publicClient: CatalogClient,
    private catalog: Catalog,
    readonly scope = new PlayerScope(
      session.account.puuid,
      session.account.gameName,
      session.account.tagLine,
    ),
    private onRejected?: () => Promise<void>,
  ) {
    validateSession(session);
  }
  updateCatalog(catalog: Catalog) {
    this.catalog = catalog;
  }
  isActive() {
    return !this.disposed && !this.sessionRejected && sessionActive(this.session);
  }
  dispose() {
    this.disposed = true;
    this.cache.clear();
  }
  private async read(
    path: string,
    ttlMs = 60000,
    method: 'GET' | 'POST' | 'PUT' | 'DELETE' = 'GET',
    body?: unknown,
    expectedSubject = this.session.account.puuid,
    host: 'pd' | 'shared' | 'glz' | 'sgp' = 'pd',
    policy: RequestPolicy = {},
  ) {
    if (this.disposed) throw new AppError('SESSION_REMOVED', 'The account was disconnected.');
    if (!sessionActive(this.session))
      throw new AppError('SESSION_EXPIRED', 'Your Riot session expired. Reconnect to refresh.');
    if (!path.startsWith('/') || path.includes('..') || path.includes('://') || path.includes('\\'))
      throw new AppError('NETWORK_POLICY', 'The request path is not allowed.');
    const { shard, region } = this.session.account;
    uuid(expectedSubject);
    const cluster =
      region === 'eu'
        ? 'euc1'
        : region === 'ap'
          ? 'apse1'
          : region === 'kr'
            ? 'apne1'
            : 'usw2';
    const origin =
      host === 'glz'
        ? glzOrigin(region, shard)
        : host === 'sgp'
          ? `https://${cluster}.pp.sgp.pvp.net`
          : `https://${host}.${shard}.a.pvp.net`;
    const encoded = method === 'GET' ? undefined : JSON.stringify(body ?? {});
    return this.cache.get(`${host}:${method}:${path}:${encoded ?? ''}`, ttlMs, async () => {
      const clientVersion = await this.publicClient.version();
      if (!this.isActive())
        throw new AppError('SESSION_EXPIRED', 'The account session changed. Refresh to retry.');
      const result = await this.http
        .json(
          `${origin}${path}`,
          {
            method,
            ...(ttlMs === 0 ? { cache: 'no-store' as const } : {}),
            ...(encoded !== undefined ? { body: encoded } : {}),
            headers: {
              Authorization: `Bearer ${this.session.accessToken}`,
              'X-Riot-Entitlements-JWT': this.session.entitlementsToken,
              'X-Riot-ClientVersion': clientVersion,
              'X-Riot-ClientPlatform': PLATFORM,
              'Content-Type': 'application/json',
              Accept: 'application/json',
              ...(ttlMs === 0 ? { 'Cache-Control': 'no-cache, no-store', Pragma: 'no-cache' } : {}),
            },
          },
          {
            ...policy,
            ...(host === 'glz' ? { priority: 'interactive' as const } : {}),
            beforeDispatch: async () => {
              if (!this.isActive())
                throw new AppError(
                  this.disposed ? 'SESSION_REMOVED' : 'SESSION_EXPIRED',
                  'The account changed before sending this request.',
                );
              await policy.beforeDispatch?.();
            },
          },
        )
        .catch(async (error) => {
          if (safeError(error).status === 401) await this.rejectSession();
          throw error;
        });
      if (this.disposed) throw new AppError('SESSION_REMOVED', 'The account was disconnected.');
      sameSubject(object(result.data), expectedSubject);
      return result;
    });
  }
  private async rankCatalog(): Promise<Catalog> {
    try {
      const result = await this.read(
        '/content-service/v3/content',
        10 * 60000,
        'GET',
        undefined,
        this.session.account.puuid,
        'shared',
      );
      return catalogWithContent(this.catalog, result.data);
    } catch (error) {
      const e = safeError(error);
      if (e.status === 401 || e.status === 403 || e.code === 'SESSION_REMOVED') throw e;
      return this.catalog;
    }
  }
  async rank(subject = this.session.account.puuid, fresh = false, preferredQueue = 'competitive') {
    this.scope.player(subject);
    const [result, catalog] = await Promise.all([
      this.read(`/mmr/v1/players/${uuid(subject)}`, fresh ? 0 : 60000, 'GET', undefined, subject),
      this.rankCatalog(),
    ]);
    return normalizeRank(result.data, catalog, undefined, preferredQueue);
  }
  async leaderboard(
    options: {
      seasonId?: string;
      startIndex?: number;
      size?: number;
      query?: string;
      fresh?: boolean;
    } = {},
  ) {
    const startIndex = options.startIndex ?? 0,
      size = options.size ?? 20,
      query = (options.query ?? '').trim().slice(0, 64);
    if (!Number.isInteger(startIndex) || startIndex < 0 || startIndex > 100000)
      throw new AppError('PAGINATION', 'Invalid leaderboard start index.');
    if (!Number.isInteger(size) || size < 1 || size > 510)
      throw new AppError('PAGINATION', 'Invalid leaderboard page size.');
    const catalog = options.seasonId ? this.catalog : await this.rankCatalog(),
      season = options.seasonId ? uuid(options.seasonId) : catalog.currentSeasonId;
    if (!season)
      throw new AppError('LEADERBOARD_UNAVAILABLE', 'Riot did not identify the current act.');
    const params = new URLSearchParams({
      startIndex: String(startIndex),
      size: String(size),
    });
    if (query) params.set('query', query);
    const affinity = this.session.account.shard,
      result = await this.read(
        `/mmr/v1/leaderboards/affinity/${affinity}/queue/competitive/season/${season}?${params}`,
        options.fresh ? 0 : 5 * 60000,
      );
    return normalizeLeaderboard(result.data, catalog);
  }
  async mapRatings(subject = this.session.account.puuid, seasonId?: string, fresh = false) {
    const player = uuid(subject);
    if (player !== this.session.account.puuid)
      throw new AppError(
        'MAP_RATING_PRIVATE',
        'Riot only exposes map ratings for the signed-in account.',
      );
    this.scope.player(player);
    const catalog = seasonId ? this.catalog : await this.rankCatalog();
    const season = seasonId ? uuid(seasonId) : catalog.currentSeasonId;
    if (!season)
      throw new AppError(
        'MAP_RATING_UNAVAILABLE',
        'Riot did not identify the current act for map ratings.',
      );
    const result = await this.read(
      `/region-index/v1/players/${player}?seasonID=${encodeURIComponent(season)}`,
      fresh ? 0 : 5 * 60000,
      'GET',
      undefined,
      player,
    );
    return normalizeMapRatings(result.data, player, season, catalog);
  }
  async mailbox(fresh = false, count = 50): Promise<RiotMail[]> {
    const subject = this.session.account.puuid;
    const capped = Math.max(1, Math.min(100, Math.floor(count)));
    const result = await this.read(
      `/mailbox/v1/${subject}/product/valorant?count=${capped}&includedStates=NEW&includedStates=READ&includedStates=ACKNOWLEDGED`,
      fresh ? 0 : 5 * 60000,
      'GET',
      undefined,
      subject,
      'sgp',
    );
    return normalizeMailbox(result.data, subject);
  }

  async premierOverview(fresh = false): Promise<PremierOverview> {
    const subject = this.session.account.puuid,
      affinity = this.session.account.region;
    let rosterId: string | undefined;
    try {
      const player = await this.read(
        `/premier/v2/players/${subject}`,
        fresh ? 0 : 5 * 60000,
        'GET',
        undefined,
        subject,
      );
      rosterId = normalizePremierPlayer(player.data, subject);
    } catch (reason) {
      if (![400, 404].includes(safeError(reason).status ?? 0)) throw reason;
    }
    const optional = async <T>(loader: () => Promise<T>): Promise<T | undefined> => {
      try {
        return await loader();
      } catch (reason) {
        if ([400, 403, 404].includes(safeError(reason).status ?? 0)) return undefined;
        throw reason;
      }
    };
    const [roster, eligibility, activeSeason, playerCrests] = await Promise.all([
      rosterId
        ? optional(async () =>
            this.read(
              `/premier/v2/rosters/${rosterId}/publicInfo`,
              fresh ? 0 : 5 * 60000,
              'GET',
              undefined,
              subject,
            ),
          )
        : Promise.resolve(undefined),
      optional(async () =>
        normalizePremierEligibility(
          (
            await this.read(
              '/premier/v1/player/eligibility',
              fresh ? 0 : 5 * 60000,
              'GET',
              undefined,
              subject,
            )
          ).data,
        ),
      ),
      optional(async () =>
        (
          await this.read(
            `/premier/v1/affinities/${affinity}/premier-seasons/active`,
            fresh ? 0 : 30 * 60000,
            'GET',
            undefined,
            subject,
          )
        ).data,
      ),
      optional(async () =>
        normalizePremierCrests(
          (
            await this.read(
              `/premier/v2/players/${subject}/crests`,
              fresh ? 0 : 5 * 60000,
              'GET',
              undefined,
              subject,
            )
          ).data,
        ),
      ),
    ]);
    const base = roster
      ? normalizePremierRoster(roster.data)
      : { members: [], matches: [], tournaments: [], crests: [] };
    const history = rosterId
      ? await optional(async () =>
          normalizePremierMatchHistory(
            (
              await this.read(
                `/premier/v1/rosters/${rosterId}/matchhistory`,
                fresh ? 0 : 5 * 60000,
                'GET',
                undefined,
                subject,
              )
            ).data,
          ),
        )
      : undefined;
    const overview: PremierOverview = {
      ...base,
      matches: history?.matches.length ? history.matches : base.matches,
      tournaments: history?.tournaments.length ? history.tournaments : base.tournaments,
      eligibility,
      activeSeason: normalizePremierSeasonMeta(activeSeason, base.season?.conference),
      crests: playerCrests ?? [],
    };
    const enriched = await this.enrichPremierOverview(overview);
    return { ...enriched, members: await this.resolveNames(enriched.members) };
  }

  private async enrichPremierOverview(overview: PremierOverview): Promise<PremierOverview> {
    const ids = overview.matches.slice(0, 2).map((match) => match.id);
    if (!ids.length || !overview.members.length) return overview;
    const details = new Map<string, MatchDetail>();
    await Promise.all(
      ids.map(async (id) => {
        try {
          const raw = await this.read(`/match-details/v1/matches/${id}`, 10 * 60000);
          details.set(
            id,
            normalizeMatchDetail(
              raw.data,
              this.session.account.puuid,
              this.catalog,
              this.session.account.puuid,
            ),
          );
        } catch {}
      }),
    );
    const cosmetics = new Map<string, Partial<(typeof overview.members)[number]>>();
    for (const detail of details.values())
      for (const player of detail.players)
        if (!cosmetics.has(player.subject))
          cosmetics.set(player.subject, {
            card: player.card,
            title: player.title,
            level: player.level,
            hidden: player.hidden,
            hideLevel: player.hideLevel,
          });
    overview.members = overview.members.map((member) => ({
      ...member,
      ...cosmetics.get(member.subject),
    }));
    overview.matches = overview.matches.map((match) => {
      const detail = details.get(match.id);
      if (!detail) return match;
      const self = detail.players.find((player) => player.self),
        won = self ? detail.teams.find((team) => team.id === self.teamId)?.won : undefined;
      return {
        ...match,
        outcome: won === true ? 'win' : won === false ? 'loss' : match.outcome,
      };
    });
    return overview;
  }

  private async resolveNames<T extends PlayerRef>(players: T[]): Promise<T[]> {
    const self = this.session.account;
    const ids = [
      ...new Set(
        players
          .filter(
            (p) =>
              p.subject !== self.puuid &&
              (this.aliases.get(p.subject)?.until ?? 0) < Date.now(),
          )
          .map((p) => uuid(p.subject)),
      ),
    ].slice(0, 20);
    if (ids.length)
      try {
        const response = await this.read('/name-service/v2/players', 5 * 60000, 'PUT', ids);
        for (const [id, alias] of nameAliases(response.data, ids)) {
          if (this.aliases.size >= 1500) this.aliases.delete(this.aliases.keys().next().value!);
          this.aliases.set(id, { ...alias, until: Date.now() + 10 * 60000 });
        }
      } catch {}
    return this.knownNames(players);
  }
  private knownNames<T extends PlayerRef>(players: T[]): T[] {
    const self = this.session.account;
    return players.map((player) => {
      if (player.subject === self.puuid)
        return { ...player, name: self.gameName, tag: self.tagLine };
      const alias = this.aliases.get(player.subject);
      if (alias) return { ...player, name: alias.name, tag: alias.tag };
      if (player.hidden) return { ...player, name: 'Hidden player', tag: '' };
      return { ...player, name: hasPlayerName(player.name) ? player.name : 'Name unavailable' };
    });
  }
  private matchChatTokens = new Map<string, { token?: string; at: number }>();
  private partyChatTokens = new Map<string, { token: string; room?: string; at: number }>();
  private lastLive?: LiveGame;
  private rememberMatchChatToken(matchId: string, raw: unknown): void {
    const value = text(object(raw).TeamMatchToken),
      id = uuid(matchId),
      now = Date.now();
    for (const [key, entry] of this.matchChatTokens)
      if (now - entry.at > 2 * 3600000) this.matchChatTokens.delete(key);
    if (this.matchChatTokens.size >= 20) {
      const oldest = [...this.matchChatTokens.entries()].sort((a, b) => a[1].at - b[1].at)[0];
      if (oldest) this.matchChatTokens.delete(oldest[0]);
    }
    this.matchChatTokens.set(id, { token: value || undefined, at: now });
  }

  async matchChatToken(matchId: string): Promise<string | undefined> {
    const id = uuid(matchId),
      cached = this.matchChatTokens.get(id);
    if (cached && Date.now() - cached.at < (cached.token ? 2 * 3600000 : 30000))
      return cached.token;
    await this.liveGame(true);
    const refreshed = this.matchChatTokens.get(id);
    if (!refreshed)
      throw new AppError(
        'MATCH_CHAT_UNAVAILABLE',
        'Riot did not expose a chat room for this live match.',
      );
    return refreshed.token;
  }

  async liveGame(fresh = false): Promise<LiveGame> {
    if (
      !fresh &&
      this.lastLive?.observedAt &&
      Date.now() - this.lastLive.observedAt < livePollInterval(this.lastLive)
    )
      return this.lastLive;
    return this.cache.get('live-result', 0, async () => {
      const game = await this.fetchLiveGame(fresh);
      this.lastLive = game;
      return game;
    });
  }
  private async fetchLiveGame(fresh = false): Promise<LiveGame> {
    const id = this.session.account.puuid;
    for (const mode of ['core-game', 'pregame'] as const) {
      let matchId: string;
      try {
        const current = object(
          (
            await this.read(
              `/${mode}/v1/players/${id}`,
              fresh ? 0 : 5000,
              'GET',
              undefined,
              id,
              'glz',
            )
          ).data,
        );
        matchId = uuid(current.MatchID);
      } catch (error) {
        const e = safeError(error);
        if (e.status === 404 || e.code === 'PLAYER_ABSENT') continue;
        throw e;
      }
      const state = mode === 'core-game' ? 'in_game' : 'agent_select';
      try {
        const detail = await this.read(
          `/${mode}/v1/matches/${matchId}`,
          fresh ? 0 : 5000,
          'GET',
          undefined,
          id,
          'glz',
        );
        this.rememberMatchChatToken(matchId, detail.data);
        const game = normalizeLive(detail.data, state, matchId, id, this.catalog);
        const players = game.players ?? [],
          names = this.resolveNames(players);
        let timer: ReturnType<typeof setTimeout> | undefined;
        try {
          game.players = await Promise.race([
            names,
            new Promise<typeof players>((resolve) => {
              timer = setTimeout(() => resolve(this.knownNames(players)), 200);
            }),
          ]);
        } finally {
          clearTimeout(timer);
        }
        void names
          .then((resolved) => {
            if (!this.isActive() || this.lastLive !== game) return;
            for (const player of resolved) this.scope.remember(player);
            this.lastLive = { ...game, players: resolved };
          })
          .catch(() => {});
        for (const player of game.players) this.scope.remember(player);
        return game;
      } catch (error) {
        const e = safeError(error);
        if (e.code === 'SESSION_REMOVED' || e.code === 'ACCOUNT_MISMATCH') throw e;
        return {
          state,
          matchId,
          observedAt: Date.now(),
          detailError: { code: e.code, message: e.message, retryAt: e.retryAt },
        };
      }
    }
    return { state: 'idle', observedAt: Date.now() };
  }
  private mergeLiveUpdate(game: LiveGame): LiveGame {
    const previous = this.lastLive;
    if (!previous?.players?.length || previous.matchId !== game.matchId || !game.players?.length)
      return game;
    const old = new Map(previous.players.map((player) => [player.subject, player]));
    return {
      ...game,
      players: game.players.map((player) => mergePlayerIdentity(old.get(player.subject), player)),
    };
  }

  /** Applies an explicit user-chosen agent selection or lock in the current pre-game lobby. */
  async selectAgent(matchId: string, agentId: string, lock = false): Promise<LiveGame> {
    const match = uuid(matchId),
      agent = uuid(agentId),
      self = this.session.account.puuid,
      current = await this.liveGame(true);
    if (current.state !== 'agent_select' || current.matchId !== match)
      throw new AppError('MATCH_SCOPE', 'Open your current agent select before choosing an agent.');
    const me = current.players?.find((player) => player.subject === self);
    if (!me)
      throw new AppError('ACCOUNT_MISMATCH', 'The live match does not contain your account.');
    if (me.selection === 'locked')
      throw new AppError('AGENT_LOCKED', 'Your agent is already locked in for this match.');
    if (!lock && me.agentId === agent && me.selection === 'selected') return current;
    const result = await this.read(
      `/pregame/v1/matches/${match}/${lock ? 'lock' : 'select'}/${agent}`,
      0,
      'POST',
      {},
      self,
      'glz',
    );
    const next = this.mergeLiveUpdate(
      normalizeLive(result.data, 'agent_select', match, self, this.catalog),
    );
    this.lastLive = next;
    return next;
  }

  /** Leaves the current pre-game lobby after explicit user confirmation. */
  async quitPregame(matchId: string): Promise<LiveGame> {
    const match = uuid(matchId),
      self = this.session.account.puuid,
      current = await this.liveGame(true);
    if (current.state !== 'agent_select' || current.matchId !== match)
      throw new AppError('MATCH_SCOPE', 'Only your current agent select can be left from Outpost.');
    await this.read(`/pregame/v1/matches/${match}/quit`, 0, 'POST', {}, self, 'glz', {
      allowEmptyJson: true,
    });
    const idle: LiveGame = { state: 'idle', observedAt: Date.now() };
    this.lastLive = idle;
    return idle;
  }

  /** Leaves the current live match after explicit user confirmation, using the phase-specific Riot mutation. */
  async quitMatch(matchId: string): Promise<LiveGame> {
    const match = uuid(matchId),
      self = this.session.account.puuid,
      current = await this.liveGame(true);
    if (current.matchId !== match || !['agent_select', 'in_game'].includes(current.state))
      throw new AppError('MATCH_SCOPE', 'Only your current match can be left from Outpost.');
    const path =
      current.state === 'agent_select'
        ? `/pregame/v1/matches/${match}/quit`
        : `/core-game/v1/players/${self}/disassociate/${match}`;
    await this.read(
      path,
      0,
      'POST',
      {},
      self,
      'glz',
      { allowEmptyJson: true },
    );
    const idle: LiveGame = { state: 'idle', observedAt: Date.now() };
    this.lastLive = idle;
    return idle;
  }

  /** Reads active account restrictions and queue penalties. */
  async penalties(): Promise<PenaltyReport> {
    const result = await this.read('/restrictions/v3/penalties', 60000);
    return normalizePenalties(result.data);
  }

  async liveEquipment(matchId: string) {
    const game = await this.liveGame(),
      self = this.session.account.puuid;
    if (
      !game.matchId ||
      game.matchId !== uuid(matchId) ||
      !game.players?.some((p) => p.subject === self) ||
      !['in_game', 'agent_select'].includes(game.state)
    )
      throw new AppError('MATCH_SCOPE', 'Open your current match to view equipped skins.');
    const mode = game.state === 'in_game' ? 'core-game' : 'pregame';
    const raw = (
      await this.read(
        `/${mode}/v1/matches/${game.matchId}/loadouts`,
        60000,
        'GET',
        undefined,
        self,
        'glz',
      )
    ).data;
    return normalizeLiveEquipment(raw, game, self, this.catalog);
  }
  async store(fresh = false): Promise<Store> {
    const id = this.session.account.puuid;

    const storefront = (version: 'v2' | 'v3') =>
      this.read(
        `/store/${version}/storefront/${id}`,
        fresh ? 0 : 60000,
        version === 'v3' ? 'POST' : 'GET',
      );
    let result,
      endpoint = this.storeEndpoint;
    try {
      result = await storefront(endpoint);
    } catch (error) {
      const e = safeError(error);
      if (e.status !== 404 && e.status !== 405 && e.status !== 410) throw e;
      endpoint = endpoint === 'v3' ? 'v2' : 'v3';
      result = await storefront(endpoint);
      this.storeEndpoint = endpoint;
    }
    let fallbackPrices: unknown;
    const panel = object(object(result.data).SkinsPanelLayout);
    if (array(panel.SingleItemOffers).length && array(panel.SingleItemStoreOffers).length === 0) {
      try {
        fallbackPrices = (await this.read('/store/v1/offers/', DAY_MS)).data;
      } catch {}
    }
    return normalizeStore(
      result.data,
      this.catalog,
      result.serverTime,
      result.receivedAt,
      endpoint,
      fallbackPrices,
    );
  }
  async matchHistory(
    start = 0,
    count = 20,
    subject = this.session.account.puuid,
    fresh = false,
  ): Promise<MatchSummary[]> {
    if (
      !Number.isInteger(start) ||
      start < 0 ||
      start > 1000 ||
      !Number.isInteger(count) ||
      count < 1 ||
      count > 20
    )
      throw new AppError('PAGINATION', 'The requested match range is invalid.');
    this.scope.player(subject);
    const id = uuid(subject),
      query = `startIndex=${start}&endIndex=${start + count}`;
    const [history, updates] = await Promise.all([
      this.read(
        `/match-history/v1/history/${id}?${query}`,
        fresh ? 0 : 60000,
        'GET',
        undefined,
        id,
      ),
      this.read(
        `/mmr/v1/players/${id}/competitiveupdates?${query}&queue=competitive`,
        fresh ? 0 : 60000,
        'GET',
        undefined,
        id,
      ).catch(() => undefined),
    ]);
    const matches = normalizeMatches(history.data, updates?.data, this.catalog);
    for (const match of matches) this.scope.allowMatch(id, uuid(match.id));
    return matches;
  }
  async matchDetail(
    id: string,
    subject = this.session.account.puuid,
    fresh = false,
  ): Promise<MatchDetail> {
    id = uuid(id);
    subject = uuid(subject);
    this.scope.player(subject);
    if (!this.scope.allowsMatch(subject, id)) await this.matchHistory(0, 20, subject);
    if (!this.scope.allowsMatch(subject, id))
      throw new AppError('MATCH_SCOPE', 'Open a match from this player’s loaded history.');
    const raw = await this.read(`/match-details/v1/matches/${id}`, fresh ? 0 : 60000);
    const detail = normalizeMatchDetail(
      raw.data,
      subject,
      this.catalog,
      this.session.account.puuid,
    );
    await this.applyPerformanceScore(detail, raw.data, subject, fresh);
    detail.players = await this.resolveNames(detail.players);
    for (const player of detail.players) this.scope.remember(player);
    detail.duels = detail.duels.map((duel) => ({
      ...duel,
      name: detail.players.find((p) => p.subject === duel.subject)?.name ?? duel.name,
    }));
    return detail;
  }
  private async applyPerformanceScore(
    detail: MatchDetail,
    raw: unknown,
    subject: string,
    fresh: boolean,
  ): Promise<void> {
    if (subject !== this.session.account.puuid) return;
    if (detail.performanceScore != null) return;
    if (object(raw).hasTempValues !== true) return;
    if (!['competitive', 'premier'].includes(detail.queue)) return;
    let season: string;
    try {
      season = uuid(object(object(raw).matchInfo).seasonId);
    } catch {
      return;
    }
    try {
      const ratings = await this.mapRatings(subject, season, fresh);
      const row = ratings
        .flatMap((rating) => [rating.bestMatch, ...rating.recentMatches])
        .find(
          (match) =>
            match?.id?.toLowerCase() === detail.id.toLowerCase() &&
            typeof match.performance === 'number' &&
            match.performance >= 0 &&
            match.performance <= 500,
        );
      if (!row || typeof row.performance !== 'number') return;
      const score = Math.round(row.performance);
      detail.performanceScore = score;
      const self = detail.players.find((player) => player.subject === subject);
      if (self) self.performanceScore = score;
    } catch {
      // Map ratings are an optional exact-score source; never make a valid match unavailable.
    }
  }
  private async aimHeaders() {
    const version = await this.publicClient.version();
    if (!this.isActive())
      throw new AppError(
        'AIM_AUTH_EXPIRY',
        'The settings authorization expired. Pull down to renew it.',
      );
    return {
      Authorization: `Bearer ${this.session.accessToken}`,
      'X-Riot-Entitlements-JWT': this.session.entitlementsToken,
      'X-Riot-ClientPlatform': PLATFORM,
      'X-Riot-ClientVersion': version,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    };
  }
  async readAimDocument(): Promise<AimDocument> {
    if (!this.isActive())
      throw new AppError('SESSION_EXPIRED', 'Renew the account before loading aim settings.');
    const result = await this.http
      .json(
        aimOrigin(this.session.account.region) + '/playerPref/v3/getPreference/Ares.PlayerSettings',
        {
          headers: {
            ...(await this.aimHeaders()),
            'Cache-Control': 'no-cache, no-store',
            Pragma: 'no-cache',
          },
          cache: 'no-store',
        },
        {
          aimSettings: true,
          maxResponseBytes: 512 * 1024,
          beforeDispatch: async () => {
            if (!this.isActive())
              throw new AppError('SESSION_EXPIRED', 'The account changed before loading settings.');
          },
        },
      )
      .catch(async (reason) => {
        if (safeError(reason).code.startsWith('AIM_')) throw reason;
        if (safeError(reason).status === 401)
          throw new AppError(
            'AIM_AUTH',
            'Riot rejected access to aim settings. Other account features are unchanged.',
            undefined,
            401,
          );
        if (safeError(reason).status === 403)
          throw new AppError(
            'AIM_ACCESS',
            'Riot did not allow aim settings access for this account.',
            undefined,
            403,
          );
        throw reason;
      });
    if (!this.isActive())
      throw new AppError('SESSION_REMOVED', 'The account changed while loading settings.');
    const subject = object(result.data).Subject ?? object(result.data).subject;
    if (subject !== undefined && uuid(subject) !== this.session.account.puuid)
      throw new AppError('ACCOUNT_MISMATCH', 'Riot returned another account settings response.');
    return decodeAimDocument(result.data);
  }
  async writeAimDocument(data: Record<string, unknown>, guard: () => void): Promise<void> {
    const payload = encodeAimDocument(data);
    await this.http
      .json(
        aimOrigin(this.session.account.region) + '/playerPref/v3/savePreference',
        {
          method: 'PUT',
          headers: await this.aimHeaders(),
          body: JSON.stringify(payload),
        },
        {
          aimSettings: true,
          allowEmptyJson: true,
          maxResponseBytes: 512 * 1024,
          beforeDispatch: async () => {
            if (!this.isActive())
              throw new AppError('SESSION_EXPIRED', 'The account session changed before saving.');
            guard();
          },
        },
      )
      .catch(async (reason) => {
        if (safeError(reason).code.startsWith('AIM_')) throw reason;
        if (safeError(reason).status === 401)
          throw new AppError(
            'AIM_AUTH',
            'Riot rejected access to aim settings. Other account features are unchanged.',
            undefined,
            401,
          );
        if (safeError(reason).status === 403)
          throw new AppError(
            'AIM_ACCESS',
            'Riot did not allow aim settings access for this account.',
            undefined,
            403,
          );
        throw reason;
      });
  }
  async chatBootstrap() {
    if (!this.isActive())
      throw new AppError('SESSION_EXPIRED', 'Reconnect your account before opening chat.');
    const headers = {
      Authorization: `Bearer ${this.session.accessToken}`,
      'X-Riot-Entitlements-JWT': this.session.entitlementsToken,
    };
    const [pas, config] = await Promise.all([
      this.http.text('https://riot-geo.pas.si.riotgames.com/pas/v1/service/chat', { headers }),
      this.http.json(
        'https://clientconfig.rpg.riotgames.com/api/v1/config/player?app=Riot%20Client',
        { headers },
      ),
    ]).catch(async (error) => {
      if (safeError(error).status === 401) await this.rejectSession();
      throw error;
    });
    if (!this.isActive())
      throw new AppError('SESSION_REMOVED', 'The account changed while opening chat.');
    return parseChatBootstrap(this.session, pas.data, config.data);
  }
  private async matchIdentity(
    subject: string,
    matchId: string,
  ): Promise<import('./friendLookup').IdentityObservation> {
    this.scope.player(subject);
    if (!this.scope.allowsMatch(subject, matchId))
      throw new AppError('MATCH_SCOPE', 'Open a match from the loaded history.');
    const raw = await this.read(`/match-details/v1/matches/${uuid(matchId)}`, 24 * 60 * 60000);
    const detail = normalizeMatchDetail(
      raw.data,
      subject,
      this.catalog,
      this.session.account.puuid,
    );
    const player = detail.players.find((p) => p.subject === subject);
    return { player: player && !player.hidden ? player : undefined, observedAt: detail.startedAt };
  }
  async friendIdentity(subject: string): Promise<import('./friendLookup').IdentityObservation> {
    subject = uuid(subject);
    this.scope.player(subject);
    const raw = await this.read(
      `/match-history/v1/history/${subject}?startIndex=0&endIndex=1`,
      60000,
      'GET',
      undefined,
      subject,
    );
    const history = normalizeMatches(raw.data, undefined, this.catalog),
      match = history[0];
    if (!match) return { observedAt: 0 };
    this.scope.allowMatch(subject, uuid(match.id));
    return this.matchIdentity(subject, match.id);
  }
  async playerProfile(
    subject: string,
    identityLoader?: (
      matchId: string,
    ) => Promise<import('./friendLookup').IdentityObservation | undefined>,
  ): Promise<PlayerProfile> {
    subject = uuid(subject);
    const entry = this.scope.player(subject);
    const [rank, matches] = await Promise.all([
      section(() => this.rank(subject)),
      section(() => this.matchHistory(0, 20, subject)),
    ]);
    if (this.disposed) throw new AppError('SESSION_REMOVED', 'The account was disconnected.');
    let observed: import('./friendLookup').IdentityObservation | undefined;
    if (matches.status === 'ready' && matches.data[0]) {
      try {
        observed = identityLoader
          ? await identityLoader(matches.data[0].id)
          : await this.matchIdentity(subject, matches.data[0].id);
      } catch {}
    }
    if (this.disposed)
      throw new AppError('SESSION_REMOVED', 'The account changed while loading this profile.');
    const player = observed?.player
      ? {
          ...observed.player,
          name: hasPlayerName(observed.player.name) ? observed.player.name : entry.player.name,
          tag: observed.player.tag || entry.player.tag,
        }
      : entry.player;
    return {
      player,
      rank,
      matches,
      fetchedAt: Date.now(),
      identitySource: observed?.player ? 'match' : entry.source,
      identityObservedAt: observed?.observedAt,
    };
  }
  private async rawLoadout() {
    const base = `/personalization/${this.loadoutEndpoint}/players/${this.session.account.puuid}/playerloadout`;
    try {
      return { path: base, raw: (await this.read(base, 0)).data };
    } catch (error) {
      const e = safeError(error);
      if (this.loadoutEndpoint !== 'v3' || ![404, 405, 410].includes(e.status ?? 0)) throw e;
      const path = `/personalization/v2/players/${this.session.account.puuid}/playerloadout`;
      const raw = (await this.read(path, 0)).data;
      normalizeLoadout(raw, this.catalog);
      this.loadoutEndpoint = 'v2';
      return { path, raw };
    }
  }
  async loadout(): Promise<Loadout> {
    const { raw } = await this.rawLoadout();
    return { ...normalizeLoadout(raw, this.catalog), endpoint: this.loadoutEndpoint };
  }
  async saveIdentity(edit: IdentityEdit): Promise<Loadout> {
    if (this.identityWrite)
      throw new AppError('SAVE_IN_PROGRESS', 'Wait for the current identity change to finish.');
    const run = async () => {
      const id = this.session.account.puuid;
      const { path, raw: current } = await this.rawLoadout();
      const owned = async (type: string) => {
        const response = object((await this.read(`/store/v1/entitlements/${id}/${type}`, 0)).data);
        const entries = Array.isArray(response.Entitlements)
          ? response.Entitlements
          : array(response.EntitlementsByTypes).flatMap((g) => array(object(g).Entitlements));
        return new Set(entries.map((e) => text(object(e).ItemID).toLowerCase()));
      };
      const [cards, titles] = await Promise.all([
        edit.cardId ? owned(ITEM_TYPES.card) : new Set<string>(),
        edit.titleId ? owned(ITEM_TYPES.title) : new Set<string>(),
      ]);
      const body = prepareIdentityEdit(current, edit, cards, titles);

      await this.read(path, 0, 'PUT', body);
      const verified = (await this.read(path, 0)).data;
      verifyIdentity(verified, body);
      this.cache.clear();
      return normalizeLoadout(verified, this.catalog);
    };
    const work = run();
    this.identityWrite = work;
    try {
      return await work;
    } finally {
      if (this.identityWrite === work) this.identityWrite = undefined;
    }
  }
  async ownedIds(type: string, fresh = true): Promise<Set<string>> {
    if (!Object.values(ITEM_TYPES).includes(type))
      throw new AppError('ITEM_TYPE', 'Unsupported collection category.');
    const id = this.session.account.puuid,
      raw = object(
        (await this.read(`/store/v1/entitlements/${id}/${type}`, fresh ? 0 : 60000)).data,
      );
    return ownedItemIds(raw, type);
  }
  async ownedQuantities(type: string): Promise<Map<string, number>> {
    if (!Object.values(ITEM_TYPES).includes(type))
      throw new AppError('ITEM_TYPE', 'Unsupported collection category.');
    const raw = (await this.read(`/store/v1/entitlements/${this.session.account.puuid}/${type}`, 0))
      .data;
    return ownedQuantities(raw, type);
  }
  async purchaseBundle(
    _lines: import('./types').BundleLine[],
    _price: number,
    _beforeDispatch: () => Promise<void>,
  ): Promise<never> {
    throw new AppError(
      'BUNDLE_ROUTE',
      "Bundle purchases aren't supported on Riot's current store route yet. No request was sent. Buy this bundle in VALORANT.",
    );
  }

  async wallet(fresh = false) {
    return normalizeWallet(
      (await this.read(`/store/v1/wallet/${this.session.account.puuid}`, fresh ? 0 : 60000)).data,
    );
  }
  async saveBuddy(
    weaponId: string,
    buddy: BuddyChoice | null,
    expectedVersion?: number,
    beforeWrite?: () => void,
  ): Promise<Loadout> {
    weaponId = uuid(weaponId);
    if (this.identityWrite)
      throw new AppError('SAVE_IN_PROGRESS', 'Wait for the current loadout change.');
    const run = async () => {
      const initial = await this.rawLoadout();
      if (expectedVersion !== undefined && object(initial.raw).Version !== expectedVersion)
        throw new AppError(
          'LOADOUT_CONFLICT',
          'Your loadout changed. Pull down and review it before applying.',
        );
      const owned = buddy ? await this.buddyInventory(true) : [];
      const latest = await this.rawLoadout(),
        r = object(latest.raw);
      if (
        r.Version !== object(initial.raw).Version ||
        JSON.stringify(r.Guns) !== JSON.stringify(object(initial.raw).Guns)
      )
        throw new AppError('LOADOUT_CONFLICT', 'Your equipment changed in another client.');
      if (
        !Array.isArray(r.Guns) ||
        !r.Guns.some((g) => text(object(g).ID).toLowerCase() === weaponId) ||
        !r.Identity ||
        typeof r.Incognito !== 'boolean' ||
        (!Array.isArray(r.ActiveExpressions) && !Array.isArray(r.Sprays))
      )
        throw new AppError('SCHEMA', 'The current loadout is incomplete. Nothing was changed.');
      const Guns = applyBuddyChoices(r.Guns.map(object), new Map([[weaponId, { buddy }]]), owned);
      const body = {
        Guns,
        Identity: r.Identity,
        Incognito: r.Incognito,
        ...(r.ActiveExpressions !== undefined ? { ActiveExpressions: r.ActiveExpressions } : {}),
        ...(r.Sprays !== undefined ? { Sprays: r.Sprays } : {}),
      };
      await this.read(latest.path, 0, 'PUT', body, this.session.account.puuid, 'pd', {
        beforeDispatch: async () => {
          beforeWrite?.();
          if (!this.isActive())
            throw new AppError('SESSION_EXPIRED', 'The session changed before applying.');
        },
      });
      const verified = (await this.read(latest.path, 0)).data;
      const gun = array(object(verified).Guns).find(
        (g) => text(object(g).ID).toLowerCase() === weaponId,
      );
      if (!gun || !sameBuddy(equippedBuddy(gun), buddy))
        throw new AppError(
          'SAVE_UNCONFIRMED',
          'The buddy change has not been confirmed. Pull down before trying again.',
        );
      this.cache.clear();
      return normalizeLoadout(verified, this.catalog);
    };
    const work = run();
    this.identityWrite = work;
    try {
      return await work;
    } finally {
      if (this.identityWrite === work) this.identityWrite = undefined;
    }
  }

  private async partyRequest(
    path: string,
    method: 'GET' | 'POST' | 'DELETE' = 'GET',
    body?: unknown,
    ttlMs = 0,
  ) {
    return this.read(path, ttlMs, method, body, this.session.account.puuid, 'glz', {
      allowEmptyJson: true,
    });
  }
  private async currentPartyId(fresh = true): Promise<string> {
    const raw = (
      await this.partyRequest(
        `/parties/v1/players/${this.session.account.puuid}`,
        'GET',
        undefined,
        fresh ? 0 : 5000,
      )
    ).data;
    return normalizePartyPlayer(raw, this.session.account.puuid).partyId;
  }
  private async readParty(partyId: string, ttlMs = 0): Promise<Party> {
    const raw = (
      await this.partyRequest(`/parties/v1/parties/${uuid(partyId)}`, 'GET', undefined, ttlMs)
    ).data;
    const party = normalizeParty(raw, partyId, this.session.account.puuid, this.catalog);
    return { ...party, members: await this.resolveNames(party.members) };
  }

  async party(fresh = false): Promise<Party> {
    try {
      return await this.readParty(await this.currentPartyId(fresh), fresh ? 0 : 5000);
    } catch (error) {
      const e = safeError(error);
      if (e.status === 404)
        throw new AppError(
          'PARTY_ABSENT',
          'No party is open. Start VALORANT on your computer first.',
        );
      throw e;
    }
  }

  async partyChatToken(partyId: string): Promise<{ token: string; room?: string }> {
    const id = uuid(partyId),
      cached = this.partyChatTokens.get(id);
    if (cached && Date.now() - cached.at < 10 * 60000) return cached;
    const raw = (
      await this.partyRequest(`/parties/v1/parties/${id}/muctoken`, 'GET', undefined, 0)
    ).data;
    const root = object(raw),
      value = text(root.Token),
      room = text(root.Room) || undefined;
    if (!value)
      throw new AppError(
        'PARTY_CHAT_UNAVAILABLE',
        'Riot did not provide access to this party chat room.',
      );
    const result = { token: value, room };
    for (const [key, entry] of this.partyChatTokens)
      if (Date.now() - entry.at > 3600000) this.partyChatTokens.delete(key);
    if (this.partyChatTokens.size >= 20) {
      const oldest = [...this.partyChatTokens.entries()].sort((a, b) => a[1].at - b[1].at)[0];
      if (oldest) this.partyChatTokens.delete(oldest[0]);
    }
    this.partyChatTokens.set(id, { ...result, at: Date.now() });
    return result;
  }

  private async confirmParty(partyId: string, raw: unknown): Promise<Party> {
    try {
      const party = normalizeParty(raw, partyId, this.session.account.puuid, this.catalog);
      return { ...party, members: await this.resolveNames(party.members) };
    } catch {
      return this.readParty(partyId);
    }
  }
  async setReady(ready: boolean): Promise<Party> {
    const party = await this.party(true),
      id = this.session.account.puuid;
    if (!party.members.some((m) => m.self))
      throw new AppError('PARTY_SCOPE', 'You are no longer in this party.');
    const result = await this.partyRequest(
      `/parties/v1/parties/${party.id}/members/${id}/setReady`,
      'POST',
      { ready: ready === true },
    );
    this.cache.clear();
    return this.confirmParty(party.id, result.data);
  }
  async changeQueue(queueId: string): Promise<Party> {
    const party = await this.party(true);
    assertLeader(party, 'change the queue');
    const id = assertQueueSelectable(party, queueId);
    if (party.inQueue)
      throw new AppError('QUEUE_ACTIVE', 'Stop the queue before changing the mode.');
    const result = await this.partyRequest(`/parties/v1/parties/${party.id}/queue`, 'POST', {
      queueId: id,
    });
    this.cache.clear();
    return this.confirmParty(party.id, result.data);
  }
  async startQueue(beforeDispatch?: () => void): Promise<Party> {
    const party = await this.party(true);
    assertQueueReady(party);
    const result = await this.read(
      `/parties/v1/parties/${party.id}/matchmaking/join`,
      0,
      'POST',
      {},
      this.session.account.puuid,
      'glz',
      {
        beforeDispatch: async () => {
          beforeDispatch?.();
          if (!this.isActive())
            throw new AppError('SESSION_EXPIRED', 'The session changed before starting the queue.');
        },
      },
    );
    this.cache.clear();
    return this.confirmParty(party.id, result.data);
  }
  async startPracticeRange(): Promise<Party> {
    const party = await this.party(true);
    assertLeader(party, 'start The Range');
    if (party.members.length > 1)
      throw new AppError('RANGE_NOT_SOLO', 'The Range can only be started while you are alone in the party.');
    if (party.inQueue || ['MATCHMADE_GAME_STARTING', 'CUSTOM_GAME_STARTING'].includes(party.state.toUpperCase()))
      throw new AppError('MATCH_ACTIVE', 'Wait for the current match or queue action to finish.');
    const custom = await this.partyRequest(
      `/parties/v1/parties/${party.id}/makecustomgame`,
      'POST',
      {},
    );
    const customParty = await this.confirmParty(party.id, custom.data).catch(() => party);
    const id = this.session.account.puuid;
    try {
      await this.partyRequest(`/parties/v1/players/${id}/startsoloexperience`, 'POST', {
        gameType: 'ShootingRange',
        module: '',
      });
    } catch (error) {
      const e = safeError(error);
      if (e.status === 401 || e.status === 403 || e.code === 'SESSION_REMOVED') throw e;
      const own = customParty.members.find((member) => member.self),
        bestPod =
          customParty.preferredGamePods[0] ??
          [...(own?.pings ?? [])].sort((a, b) => a.ping - b.ping)[0]?.gamePodId ??
          '';
      await this.partyRequest(`/parties/v1/parties/${party.id}/customgamesettings`, 'POST', {
        Map: '/Game/Maps/PovegliaV2/RangeV2',
        Mode: '/Game/GameModes/ShootingRange/ShootingRangeGameMode.ShootingRangeGameMode_C',
        UseBots: false,
        GamePod: bestPod,
        GameRules: {
          allowGameModifiers: 'true',
          isOvertimeWinByTwo: 'false',
          playOutAllRounds: 'false',
          skipMatchHistory: 'false',
          tournamentMode: 'false',
        },
      });
      await this.partyRequest(`/parties/v1/parties/${party.id}/startcustomgame`, 'POST', {});
    }
    this.cache.clear();
    return this.party(true).catch(() => customParty);
  }

  async stopQueue(): Promise<Party> {
    const party = await this.party(true);
    assertInQueue(party);
    const result = await this.partyRequest(
      `/parties/v1/parties/${party.id}/matchmaking/leave`,
      'POST',
      {},
    );
    this.cache.clear();
    return this.confirmParty(party.id, result.data);
  }
  async setPartyAccessibility(accessibility: 'OPEN' | 'CLOSED'): Promise<Party> {
    if (accessibility !== 'OPEN' && accessibility !== 'CLOSED')
      throw new AppError('PARTY_ACCESS', 'Choose open or closed.');
    const party = await this.party(true);
    assertLeader(party, 'change who can join');
    const result = await this.partyRequest(
      `/parties/v1/parties/${party.id}/accessibility`,
      'POST',
      { accessibility },
    );
    this.cache.clear();
    return this.confirmParty(party.id, result.data);
  }
  async generatePartyCode(): Promise<Party> {
    const party = await this.party(true);
    assertLeader(party, 'create a party code');
    const result = await this.partyRequest(
      `/parties/v1/parties/${party.id}/invitecode`,
      'POST',
      {},
    );
    this.cache.clear();
    return this.confirmParty(party.id, result.data);
  }
  async disablePartyCode(): Promise<Party> {
    const party = await this.party(true);
    assertLeader(party, 'disable the party code');
    if (!party.inviteCode) throw new AppError('CODE_MISSING', 'This party has no code to disable.');
    const result = await this.partyRequest(`/parties/v1/parties/${party.id}/invitecode`, 'DELETE');
    this.cache.clear();
    return this.confirmParty(party.id, result.data);
  }
  async joinPartyByCode(code: string): Promise<Party> {
    const value = validateInviteCode(code);
    const result = await this.partyRequest(
      `/parties/v1/players/joinbycode/${encodeURIComponent(value)}`,
      'POST',
      {},
    );
    this.cache.clear();
    const returned = text(object(result.data).ID);
    return returned ? this.confirmParty(uuid(returned), result.data) : this.party(true);
  }
  async invitePlayer(name: string, tag: string): Promise<Party> {
    const riotId = validateRiotId(name, tag);
    const party = await this.party(true);
    if (!party.selfIsLeader && !party.members.find((m) => m.self)?.moderator)
      throw new AppError(
        'PARTY_NOT_LEADER',
        'Only the party leader or a moderator can invite players.',
      );
    const result = await this.partyRequest(
      `/parties/v1/parties/${party.id}/invites/name/${encodeURIComponent(riotId.name)}/tag/${encodeURIComponent(riotId.tag)}`,
      'POST',
      {},
    );
    this.cache.clear();
    return this.confirmParty(party.id, result.data);
  }
  async declineJoinRequest(requestId: string): Promise<Party> {
    const party = await this.party(true);
    const id = assertRequest(party, requestId);
    const result = await this.partyRequest(
      `/parties/v1/parties/${party.id}/request/${encodeURIComponent(id)}/decline`,
      'POST',
      {},
    );
    this.cache.clear();
    return this.confirmParty(party.id, result.data);
  }
  async removePartyMember(subject: string): Promise<Party> {
    const party = await this.party(true);
    const id = assertRemovable(party, subject);
    await this.partyRequest(`/parties/v1/players/${id}`, 'DELETE');
    this.cache.clear();
    return this.readParty(party.id);
  }
  async refreshPartyMember(subject: string): Promise<Party> {
    const party = await this.party(true),
      id = uuid(subject);
    if (!party.members.some((m) => m.subject === id))
      throw new AppError('PARTY_MEMBER_MISSING', 'That player is no longer in the party.');
    const base = `/parties/v1/parties/${party.id}/members/${id}`;

    await Promise.all(
      ['refreshCompetitiveTier', 'refreshPlayerIdentity', 'refreshPings'].map((action) =>
        this.partyRequest(`${base}/${action}`, 'POST', {}).catch(() => undefined),
      ),
    );
    this.cache.clear();
    return this.readParty(party.id);
  }

  async sprayEditor(): Promise<{ slots: SpraySlot[]; owned: CatalogItem[]; version?: number }> {
    const [{ raw }, inventory] = await Promise.all([
      this.rawLoadout(),
      this.read(`/store/v1/entitlements/${this.session.account.puuid}/${SPRAY_TYPE}`, 0).then(
        (r) => r.data,
      ),
    ]);
    return {
      slots: spraySlots(raw, this.catalog),
      owned: ownedSprays(inventory, this.catalog),
      version:
        typeof object(raw).Version === 'number' ? (object(raw).Version as number) : undefined,
    };
  }
  async saveSprays(
    edits: SprayEdit[],
    expectedVersion?: number,
    beforeWrite?: () => void,
  ): Promise<Loadout> {
    if (this.identityWrite)
      throw new AppError('SAVE_IN_PROGRESS', 'Wait for the current loadout change to finish.');
    const run = async () => {
      const initial = await this.rawLoadout();
      if (expectedVersion !== undefined && object(initial.raw).Version !== expectedVersion)
        throw new AppError('LOADOUT_CONFLICT', 'Your loadout changed. Review it before applying.');
      const owned = await this.ownedIds(SPRAY_TYPE);
      const latest = await this.rawLoadout();
      if (object(latest.raw).Version !== object(initial.raw).Version)
        throw new AppError('LOADOUT_CONFLICT', 'Your loadout changed in another client.');
      const body = prepareSprayEdit(latest.raw, edits, owned, expectedVersion);
      await this.read(latest.path, 0, 'PUT', body, this.session.account.puuid, 'pd', {
        beforeDispatch: async () => {
          beforeWrite?.();
          if (!this.isActive())
            throw new AppError('SESSION_EXPIRED', 'The session changed before applying.');
        },
      });
      const verified = (await this.read(latest.path, 0)).data;
      verifySprayEdit(verified, body);
      this.cache.clear();
      return normalizeLoadout(verified, this.catalog);
    };
    const work = run();
    this.identityWrite = work;
    try {
      return await work;
    } finally {
      if (this.identityWrite === work) this.identityWrite = undefined;
    }
  }
  async buddyInventory(fresh = true): Promise<OwnedBuddy[]> {
    const raw = (
      await this.read(
        `/store/v1/entitlements/${this.session.account.puuid}/${ITEM_TYPES.buddy}`,
        fresh ? 0 : 300000,
      )
    ).data;
    return ownedBuddies(raw, this.catalog);
  }
  async loadoutEditor(): Promise<LoadoutEditor> {
    const [{ raw }, levels, chromas, buddies] = await Promise.all([
      this.rawLoadout(),
      this.ownedIds(ITEM_TYPES.skin),
      this.ownedIds(ITEM_TYPES.chroma),
      section(() => this.buddyInventory(false)),
    ]);
    return {
      current: weaponChoices(raw),
      ownedLevels: [...levels],
      ownedChromas: [...chromas],
      ownedBuddies: buddies.status === 'ready' ? buddies.data : [],
      buddyError: buddies.status === 'error' ? buddies.message : undefined,
      version:
        typeof object(raw).Version === 'number' ? (object(raw).Version as number) : undefined,
    };
  }
  async applyPreset(preset: LoadoutPreset): Promise<Loadout> {
    if (this.identityWrite)
      throw new AppError('SAVE_IN_PROGRESS', 'Wait for the current equipment change to finish.');
    const run = async () => {
      const initial = await this.rawLoadout();
      const [levels, chromas, buddies] = await Promise.all([
        this.ownedIds(ITEM_TYPES.skin),
        this.ownedIds(ITEM_TYPES.chroma),
        preset.weapons.some((w) => w.buddy) ? this.buddyInventory(true) : Promise.resolve([]),
      ]);
      const latest = await this.rawLoadout();
      if (
        JSON.stringify(weaponChoices(initial.raw)) !== JSON.stringify(weaponChoices(latest.raw)) ||
        object(initial.raw).Version !== object(latest.raw).Version
      )
        throw new AppError(
          'LOADOUT_CONFLICT',
          'Equipment changed in another client. Review it before applying again.',
        );
      const body = preparePreset(
        latest.raw,
        preset,
        this.session.account.puuid,
        levels,
        chromas,
        this.catalog,
        buddies,
      );
      await this.read(latest.path, 0, 'PUT', body);
      const verified = (await this.read(latest.path, 0)).data;
      verifyPreset(verified, preset.weapons);
      this.cache.clear();
      return normalizeLoadout(verified, this.catalog);
    };
    const work = run();
    this.identityWrite = work;
    try {
      return await work;
    } finally {
      if (this.identityWrite === work) this.identityWrite = undefined;
    }
  }

  async purchaseOffer(orderKey: string, offerId: string, beforeDispatch: () => Promise<void>) {
    const result = await submitConfirmedOffer(
      (path, body, policy) =>
        this.read(path, 0, 'POST', body, this.session.account.puuid, 'pd', policy),
      orderKey,
      offerId,
      async () => {
        if (!this.isActive())
          throw new AppError('SESSION_EXPIRED', 'The selected session expired before submission.');
        await beforeDispatch();
        if (!this.isActive())
          throw new AppError(
            'SESSION_EXPIRED',
            'The selected session changed before network dispatch.',
          );
      },
    );
    this.cache.clear();
    return result;
  }

  async getOrder(orderId: string) {
    return orderResult((await this.read(`/store/v1/order/${uuid(orderId)}`, 0)).data, orderId);
  }
  async snapshot(
    previous?: Snapshot | null,
    plan: SnapshotPlan = FULL_SNAPSHOT,
  ): Promise<Snapshot> {
    const id = this.session.account.puuid;
    if (previous && previous.accountId !== id)
      throw new AppError('ACCOUNT_MISMATCH', 'Cached snapshot belongs to another account.');
    const pick = async <T>(
      enabled: boolean,
      old: Section<T> | undefined,
      loader: () => Promise<T>,
    ): Promise<Section<T>> =>
      shouldFetchSection(enabled, old, plan.missingOnly)
        ? keepCached(old, await section(loader))
        : (old ?? {
            status: 'error',
            code: 'NOT_LOADED',
            message: 'Open this feature or pull down to refresh.',
          });
    const [store, wallet, rank, xp, progression, collection, loadout, liveGame, matches] =
      await Promise.all([
        pick(plan.store, previous?.store, () => this.store(true)),
        pick(plan.store, previous?.wallet, async () =>
          normalizeWallet((await this.read(`/store/v1/wallet/${id}`)).data),
        ),
        pick(plan.account, previous?.rank, () =>
          this.rank(id, plan.fresh, plan.rankQueue ?? 'competitive'),
        ),
        pick(plan.account, previous?.xp, async () =>
          normalizeAccountXp(
            (await this.read(`/account-xp/v1/players/${id}`, plan.fresh ? 0 : 60000)).data,
          ),
        ),
        pick(plan.account, previous?.progression, async () => {
          const [contracts, mastery, ticket] = await Promise.all([
            this.read(`/contracts/v1/contracts/${id}`, plan.fresh ? 0 : 60000),
            this.read(`/bloomline/v0/players/${id}`, plan.fresh ? 0 : 60000).catch(() => undefined),
            this.read(`/daily-ticket/v1/${id}`, plan.fresh ? 0 : 60000).catch(() => undefined),
          ]);
          const progression = normalizeProgression(contracts.data, this.catalog, mastery?.data, id),
            dailyTicket = ticket ? normalizeDailyTicket(ticket.data) : undefined;
          return dailyTicket ? { ...progression, dailyTicket } : progression;
        }),
        pick(plan.collection, previous?.collection, async () => {
          const entitlementWork = Promise.all(
            Object.values(ITEM_TYPES).map(async (type) => {
              const value = object(
                (await this.read(`/store/v1/entitlements/${id}/${type}`, 5 * 60000)).data,
              );
              if (Array.isArray(value.EntitlementsByTypes)) return value.EntitlementsByTypes;
              if (Array.isArray(value.Entitlements))
                return [{ ItemTypeID: type, Entitlements: value.Entitlements }];
              throw new AppError(
                'SCHEMA',
                'An inventory category is unavailable. The collection is not being reported as complete.',
              );
            }),
          );
          const favoriteWork = this.read(`/favorites/v1/players/${id}/favorites`, 5 * 60000)
            .then((result) => normalizeFavoriteIds(result.data))
            .catch(() => new Set<string>());
          const [groups, favorites] = await Promise.all([entitlementWork, favoriteWork]);
          return normalizeCollection({ EntitlementsByTypes: groups.flat() }, this.catalog).map(
            (item) => (itemFavorited(item, favorites) ? { ...item, favorite: true } : item),
          );
        }),
        pick(plan.account, previous?.loadout, () => this.loadout()),
        pick(plan.live, previous?.liveGame, () => this.liveGame()),
        pick(plan.account, previous?.matches, () => this.matchHistory(0, 20, id, plan.fresh)),
      ]);
    return {
      accountId: id,
      fetchedAt: Date.now(),
      demo: false,
      store,
      wallet,
      rank,
      xp,
      progression,
      collection,
      loadout,
      liveGame,
      matches,
    };
  }
}

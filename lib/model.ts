// The Launch Radar model: one sealed snapshot of the protocol universe in, one ranked board out.
//
// The board's question is narrow: which protocols that record no token yet would be worth the most
// if they issued one at the scale they have already reached, and what should a reader do about each
// one. Every number on the board is derived from the snapshot's own figures by the functions in this
// file. No protocol name is ever special-cased, and no figure is typed in by hand.
//
// The value model is a comparables model, the way an analyst would price a private company:
//
//   peers      Protocols whose token already trades (the snapshot records a market cap) are the
//              comparables. For each one, ratio = mcap_usd / tvl_usd says what the market pays for
//              a dollar of that protocol's TVL. Ratios are winsorised to [0.005, 5] so one broken
//              record cannot bend a category.
//   multiple   A category's multiple is the median ratio of its launched peers, shrunk toward the
//              global median by the peer count (weight n/6, capped at 1): a category with two
//              peers leans on the market-wide figure, a category with six or more stands alone.
//   growth     Seven-day TVL growth, clamped to [-50, +100] percent, moves the value by up to
//              +/-60 percent of itself: a protocol gathering TVL is worth more than a shrinking
//              one of the same size, and the clamp keeps one hot week from deciding a rank.
//   seasoning  A protocol that has run longer with no token has had more time to prove the TVL is
//              real, so its multiple is trusted more: the seasoning factor rises from 0.65 for a
//              brand-new listing to 1.0 at four years. An unrecorded age counts as 270 days.
//
//   implied    = round(tvl_usd x multiple x growth_factor x seasoning_factor), at least $1
//   range      = the same product with the category's shrunk 25th and 75th percentile peer ratios
//                in place of the median: what the value would be at the peer range's edges.
//
// The board ranks every protocol the radar may rank: the snapshot's whole watchlist first (the
// floor, never a ceiling), then every other protocol that records no token and is not a wrapped,
// staked or bridged product of one that trades, an exchange, or a versioned pool of another
// protocol. Protocols whose token already trades are never ranked: they are set aside as the
// comparables, with the market's own values, in the live set.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants, stated in full on the dashboard's method view. */
export interface ModelConstants {
  peer_min_tvl_usd: number;
  ratio_floor: number;
  ratio_cap: number;
  shrink_peers: number;
  growth_weight: number;
  growth_floor_pct: number;
  growth_cap_pct: number;
  seasoning_base: number;
  seasoning_span: number;
  seasoning_days: number;
  unknown_age_days: number;
}

export const MODEL: ModelConstants = {
  peer_min_tvl_usd: 1_000_000,
  ratio_floor: 0.005,
  ratio_cap: 5,
  shrink_peers: 6,
  growth_weight: 0.6,
  growth_floor_pct: -50,
  growth_cap_pct: 100,
  seasoning_base: 0.65,
  seasoning_span: 0.35,
  seasoning_days: 1460,
  unknown_age_days: 270,
};

/** The model's version label: the dashboard names it beside every figure it produces. */
export const MODEL_VERSION = 'launch-multiple-1';

/** How many live-token protocols the dashboard's Already trading view carries, by market cap. */
export const LIVE_ROWS = 40;

/** How many named comparables the dashboard shows per category, by market cap. */
export const PEERS_PER_CATEGORY = 3;

/** One category's peer evidence: how many launched peers, and what the market pays for their TVL. */
export interface CategoryStats {
  category: string;
  peers: number;
  median: number;
  p25: number;
  p75: number;
  /** The multiple the model uses for the category: its median shrunk toward the global median. */
  multiple: number;
  /** The range's edges: the category's p25 and p75 shrunk the same way, so the range brackets the multiple. */
  low: number;
  high: number;
}

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json: the ranked board's row, with the model's working shown. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  age_days: number | null;
  token_status: 'pre-token';
  watchlist: boolean;
  implied_value_usd: number;
  implied_low_usd: number;
  implied_high_usd: number;
  model: {
    category_multiple: number;
    category_peers: number;
    growth_multiplier: number;
    seasoning_multiplier: number;
  };
  farm_steps: string[];
}

/** The dashboard's compact view of one board row. Keys are short because data.js is a download. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  cat: string | null;
  chains: string[];
  tvl: number;
  chg: number | null;
  listed: string | null;
  age: number | null;
  mult: number;
  gm: number;
  sm: number;
  imp: number;
  lo: number;
  hi: number;
  wl: boolean;
  steps: string[];
}

/** A live-token protocol: it already trades, so the board shows the market's own value, not a model's. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
  ratio: number | null;
}

/** One named comparable: a launched peer the detail view cites for a category. */
export interface PeerRow {
  name: string;
  mcap_usd: number;
  tvl_usd: number;
  ratio: number;
}

/** Everything the dashboard renders, from the snapshot. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  stats: {
    protocols_scanned: number;
    pre_token: number;
    board_rows: number;
    watchlist: number;
    live: number;
    global_median: number;
    global_peers: number;
  };
  categories: CategoryStats[];
  rows: RadarRow[];
  live: LiveRow[];
  peers: Record<string, PeerRow[]>;
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

export const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Categories that are products of another protocol, or an exchange, never a launch of their own. */
const PRODUCT_CATEGORIES = new Set(['CEX', 'Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC']);

/** Names that begin with an exchange's name belong to that exchange's product line. */
const EXCHANGE_PREFIXES = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];

/**
 * Whether a protocol is a wrapped, staked or bridged product of a token that already trades, an
 * exchange, or a versioned pool: the same exclusions the snapshot's watchlist rule states, applied
 * to the whole board, so nothing the board ranks is another protocol's product.
 */
export function isProductOrExchange(p: SnapshotProtocol): boolean {
  if (p.category !== null && PRODUCT_CATEGORIES.has(p.category)) return true;
  if (VERSIONED.test(p.name)) return true;
  const words = p.name.toLowerCase().split(/[^a-z]+/);
  if (words.includes('wrapped') || words.includes('staked') || words.includes('staking')) return true;
  return EXCHANGE_PREFIXES.some((x) => p.name.startsWith(x));
}

/** Whether the board may rank a protocol: it records no token and is no one's product. */
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && !isProductOrExchange(p);
}

// ---------------------------------------------------------------- the comparables

/** A launched peer's market multiple of TVL, winsorised so one broken record bends nothing. */
function peerRatio(p: SnapshotProtocol, model: ModelConstants): number | null {
  if (p.mcap_usd === null || p.tvl_usd < model.peer_min_tvl_usd) return null;
  const r = p.mcap_usd / p.tvl_usd;
  if (!Number.isFinite(r) || r <= 0) return null;
  return Math.min(model.ratio_cap, Math.max(model.ratio_floor, r));
}

/** The q-th percentile of a sorted array, by linear interpolation between closest ranks. */
function percentile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0]!;
  const at = (sorted.length - 1) * q;
  const lo = Math.floor(at);
  const hi = Math.ceil(at);
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (at - lo);
}

/** The peer evidence: one market-wide entry, and one entry per category that has launched peers. */
export interface StatsBook {
  global: CategoryStats;
  byCategory: Map<string, CategoryStats>;
}

/** Every category's peer evidence, plus the market-wide figures. */
export function categoryStats(snapshot: Snapshot, model: ModelConstants = MODEL): StatsBook {
  const byCategory = new Map<string, number[]>();
  const all: number[] = [];
  for (const p of snapshot.protocols) {
    const r = peerRatio(p, model);
    if (r === null) continue;
    all.push(r);
    const key = p.category ?? '';
    const list = byCategory.get(key) ?? [];
    list.push(r);
    byCategory.set(key, list);
  }
  all.sort((a, b) => a - b);
  const globalMedian = percentile(all, 0.5);
  const globalP25 = percentile(all, 0.25);
  const globalP75 = percentile(all, 0.75);
  const global: CategoryStats = {
    category: '',
    peers: all.length,
    median: round4(globalMedian),
    p25: round4(globalP25),
    p75: round4(globalP75),
    multiple: round4(globalMedian),
    low: round4(globalP25),
    high: round4(globalP75),
  };
  const map = new Map<string, CategoryStats>();
  for (const [key, ratios] of byCategory) {
    ratios.sort((a, b) => a - b);
    const median = percentile(ratios, 0.5);
    const p25 = percentile(ratios, 0.25);
    const p75 = percentile(ratios, 0.75);
    const weight = Math.min(1, ratios.length / model.shrink_peers);
    const multiple = round4(weight * median + (1 - weight) * globalMedian);
    map.set(key, {
      category: key === '' ? 'Uncategorised' : key,
      peers: ratios.length,
      median: round4(median),
      p25: round4(p25),
      p75: round4(p75),
      multiple,
      low: round4(Math.min(multiple, weight * p25 + (1 - weight) * globalP25)),
      high: round4(Math.max(multiple, weight * p75 + (1 - weight) * globalP75)),
    });
  }
  return { global, byCategory: map };
}

/** The stats a category scores with: its own, or the market-wide ones when it has no peers. */
function statsFor(book: StatsBook, category: string | null): CategoryStats {
  return book.byCategory.get(category ?? '') ?? book.global;
}

// ---------------------------------------------------------------- the value model

/** The growth factor one protocol gets: its clamped seven-day TVL growth, weighted. */
export function growthMultiplier(change7d: number | null, model: ModelConstants = MODEL): number {
  const g = Math.min(model.growth_cap_pct, Math.max(model.growth_floor_pct, finite(change7d, 0)));
  return round4(1 + (g / 100) * model.growth_weight);
}

/** The seasoning factor one protocol gets: how long it has run with no token, trusted with time. */
export function seasoningMultiplier(age: number | null, model: ModelConstants = MODEL): number {
  const days = Math.min(Math.max(age ?? model.unknown_age_days, 0), model.seasoning_days);
  return round4(model.seasoning_base + (days / model.seasoning_days) * model.seasoning_span);
}

/** One protocol's implied value and range, with every factor the dashboard shows. */
export function impliedValue(
  p: SnapshotProtocol,
  asOf: string,
  stats: StatsBook,
  model: ModelConstants = MODEL,
): { implied: number; low: number; high: number; multiple: number; gm: number; sm: number; age: number | null; peers: number } {
  const age = ageDays(asOf, p.listed_at);
  const st = statsFor(stats, p.category);
  const gm = growthMultiplier(p.change_7d, model);
  const sm = seasoningMultiplier(age, model);
  const at = (multiple: number): number => Math.max(1, Math.round(p.tvl_usd * multiple * gm * sm));
  return { implied: at(st.multiple), low: at(st.low), high: at(st.high), multiple: st.multiple, gm, sm, age, peers: st.peers };
}

// ---------------------------------------------------------------- the farm plan

/** How costly a chain is to work on, from its name alone: mainnet, mid-cost, or cheap. */
type GasTier = { perTx: string; bridge: string; weekly: string };
function gasTier(chain: string): GasTier {
  if (chain === 'Ethereum') return { perTx: '$8', bridge: '$12', weekly: '$10' };
  if (chain === 'Solana') return { perTx: '$0.05', bridge: '$1', weekly: '$0.25' };
  if (chain.includes('Bitcoin')) return { perTx: '$2', bridge: '$3', weekly: '$3' };
  return { perTx: '$0.30', bridge: '$2', weekly: '$1' };
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 500;
  if (p.tvl_usd >= 1_000_000_000) return 250;
  if (p.tvl_usd >= 250_000_000) return 150;
  if (p.tvl_usd >= 50_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 45;
  if (age < 180) return 60;
  if (age < 365) return 45;
  if (age < 730) return 35;
  return 30;
}

/** The category's two working actions: the position to open, and the second act that completes it. */
function actionsFor(p: SnapshotProtocol, capital: number, chain: string): [string, string] {
  const c = (p.category ?? '').toLowerCase();
  const n = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral'))
    return [
      `Supply $${capital} of USDC or ETH to ${n} on ${chain} and leave the position open.`,
      `Borrow no more than 40% against the supply once, hold the borrow a full week, then repay it: activity on both sides of the market is what points programs count.`,
    ];
  if (c.includes('dex'))
    return [
      `Add $${capital} of liquidity to ${n}'s busiest stable or ETH pair on ${chain} and keep the LP position open.`,
      `Route two or three small swaps a week through ${n}'s own interface rather than an aggregator, so the trades land in its own volume.`,
    ];
  if (c.includes('derivative') || c.includes('perpetual') || c.includes('options'))
    return [
      `Deposit $${capital} of USDC as margin on ${n} and open one small hedged position.`,
      `Close and reopen a small position each week to build a steady volume record without carrying directional risk.`,
    ];
  if (c.includes('curator') || c.includes('allocator') || c.includes('yield') || c.includes('farm'))
    return [
      `Deposit $${capital} into a ${n} vault on ${chain} and keep the vault shares in the same wallet.`,
      `Split a second, smaller deposit into another ${n} vault on a different market, so the wallet shows breadth as well as size.`,
    ];
  if (c.includes('bridge'))
    return [
      `Bridge $${capital} of USDC to ${chain} through ${n} and put the bridged funds to work in one app there.`,
      `Bridge a small amount back a week later: a round trip is the usage pattern bridge points programs reward.`,
    ];
  if (c.includes('staking') || c.includes('restak'))
    return [
      `Stake $${capital} of the chain's staking asset through ${n} and keep the receipt token.`,
      `Use the receipt token in one of ${n}'s listed partner apps, which is where second-order points usually sit.`,
    ];
  if (c.includes('prediction'))
    return [
      `Fund $${capital} on ${n} and take small positions in two or three liquid markets.`,
      `Let at least one position settle rather than selling out early: settled volume is the record that counts.`,
    ];
  if (c.includes('rwa') || c.includes('basis'))
    return [
      `Mint $${capital} of ${n}'s yield asset on ${chain} and hold it in the farming wallet.`,
      `Redeem a small slice once, after the first month, so the wallet shows a complete mint-and-redeem cycle.`,
    ];
  if (c.includes('stable') || c.includes('synthetic'))
    return [
      `Mint $${capital} of the asset through ${n} on ${chain} against collateral, and hold what you mint.`,
      `Provide part of the minted asset to its main liquidity pool so the position earns while it waits.`,
    ];
  if (c.includes('chain'))
    return [
      `Bridge $${capital} of working capital to ${n}'s chain and make it the wallet's home chain for a month.`,
      `Use two native apps on the chain each week: transactions spread across apps are what chain campaigns count.`,
    ];
  if (c.includes('launchpad'))
    return [
      `Complete ${n}'s registration and identity checks early, before any sale window opens.`,
      `Take one small allocation of $${capital} or less in the next sale rather than waiting for a bigger one.`,
    ];
  if (c.includes('insurance'))
    return [
      `Buy $${capital} of cover from ${n} on a position you already hold on ${chain}.`,
      `Renew the cover once when it lapses: two policy periods read as a real customer, not a drive-by.`,
    ];
  if (c.includes('privacy'))
    return [
      `Make a shielded deposit of $${capital} through ${n} on ${chain}.`,
      `Make one shielded transfer a week: steady private usage, not one large deposit, is the pattern that counts.`,
    ];
  if (c.includes('index'))
    return [
      `Mint $${capital} of a ${n} index token on ${chain} and hold it.`,
      `Add a small top-up each month so the position's history spans more than one snapshot.`,
    ];
  if (c.includes('payment'))
    return [
      `Route a real payment of $${capital} or less through ${n} rather than a test transfer to yourself.`,
      `Pay through ${n} once a week: frequency is the metric payment campaigns publish.`,
    ];
  return [
    `Deposit $${capital} of USDC into ${n} on ${chain} and keep the position open.`,
    `Repeat the deposit in a second week rather than doubling the first: two separate weeks count for more than one large day.`,
  ];
}

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/**
 * A protocol's farm plan: six steps, each an action with a cost and a time. The plan is derived from
 * the protocol's own record (category, chains, TVL, age) and its chain's cost tier, never from a
 * hand-written list of names.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const gas = gasTier(chain);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const [open, second] = actionsFor(p, capital, chain);
  return [
    {
      text: `Set up one wallet dedicated to ${p.name} and nothing else, back its seed phrase up offline, and label the address in your farm log.`,
      cost: 'no fees',
      time: '10 minutes',
    },
    {
      text: `Fund the wallet and bridge what you need to ${chain}, keeping a small gas reserve in the chain's own asset.`,
      cost: `about ${gas.bridge} to bridge and ${gas.perTx} for the first transaction`,
      time: '20 minutes',
    },
    { text: open, cost: `$${capital} of capital and about ${gas.perTx} of gas`, time: '15 minutes to set up' },
    { text: second, cost: `about ${gas.perTx} of gas`, time: '10 minutes' },
    {
      text: `Hold the position for at least ${hold} days and repeat one qualifying action each week, so the activity spans several weekly snapshots.`,
      cost: `the $${capital} stays in the position, plus about ${gas.weekly} of gas a week`,
      time: `${hold} days, 10 minutes a week`,
    },
    {
      text: `Check ${p.name}'s own points or rewards page every week, and if a token launches, claim only from the link that page publishes, then keep the position through the first epoch rather than exiting on day one.`,
      cost: 'nothing to check, and never pay anyone to claim',
      time: '5 minutes a week',
    },
  ];
}

// ---------------------------------------------------------------- the board

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** The protocols the board ranks, strongest first, with ranks 1..n and a farm plan each. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const stats = categoryStats(snapshot, model);
  const index = bySlug(snapshot.protocols);
  const chosen = new Map<string, SnapshotProtocol>();
  // The watchlist is the floor: every slug on it is ranked, whatever the filters below would say.
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The early radar: every other protocol that records no token and is no one's product.
  for (const p of snapshot.protocols) {
    if (!chosen.has(p.slug) && isRankable(p)) chosen.set(p.slug, p);
  }
  const watch = new Set(snapshot.watchlist);
  const scored = [...chosen.values()].map((p) => ({ p, v: impliedValue(p, snapshot.as_of, stats, model) }));
  scored.sort(
    (a, b) =>
      b.v.implied - a.v.implied ||
      b.p.tvl_usd - a.p.tvl_usd ||
      (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0),
  );
  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    listed_at: s.p.listed_at,
    age_days: s.v.age,
    token_status: 'pre-token' as const,
    watchlist: watch.has(s.p.slug),
    implied_value_usd: s.v.implied,
    implied_low_usd: s.v.low,
    implied_high_usd: s.v.high,
    model: {
      category_multiple: s.v.multiple,
      category_peers: s.v.peers,
      growth_multiplier: s.v.gm,
      seasoning_multiplier: s.v.sm,
    },
    farm_steps: farmSteps(s.p, s.v.age).map(stepText),
  }));
}

/** The live-token protocols, by market cap: the comparables, with the market's own values. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : 1))
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
      ratio: p.mcap_usd !== null && p.tvl_usd > 0 ? round4(p.mcap_usd / p.tvl_usd) : null,
    }));
}

/** The named comparables per category: the largest launched peers, for the detail view. */
export function categoryPeers(snapshot: Snapshot, model: ModelConstants = MODEL): Record<string, PeerRow[]> {
  const byCategory = new Map<string, SnapshotProtocol[]>();
  for (const p of snapshot.protocols) {
    if (peerRatio(p, model) === null) continue;
    const key = p.category ?? '';
    const list = byCategory.get(key) ?? [];
    list.push(p);
    byCategory.set(key, list);
  }
  const out: Record<string, PeerRow[]> = {};
  for (const [key, list] of byCategory) {
    out[key] = list
      .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0))
      .slice(0, PEERS_PER_CATEGORY)
      .map((p) => ({ name: p.name, mcap_usd: p.mcap_usd!, tvl_usd: p.tvl_usd, ratio: round4(p.mcap_usd! / p.tvl_usd) }));
  }
  return out;
}

/** A board row's compact form for data.js. */
export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    cat: row.category,
    chains: row.chains,
    tvl: row.tvl_usd,
    chg: row.change_7d,
    listed: row.listed_at,
    age: row.age_days,
    mult: row.model.category_multiple,
    gm: row.model.growth_multiplier,
    sm: row.model.seasoning_multiplier,
    imp: row.implied_value_usd,
    lo: row.implied_low_usd,
    hi: row.implied_high_usd,
    wl: row.watchlist,
    steps: row.farm_steps,
  };
}

/** Everything the dashboard renders, from the snapshot, with the board it must agree with. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const stats = categoryStats(snapshot, model);
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    stats: {
      protocols_scanned: snapshot.protocols.length,
      pre_token: snapshot.protocols.filter(isPreToken).length,
      board_rows: board.length,
      watchlist: snapshot.watchlist.length,
      live: snapshot.protocols.filter((p) => !isPreToken(p)).length,
      global_median: stats.global.median,
      global_peers: stats.global.peers,
    },
    categories: [...stats.byCategory.values()].sort((a, b) => b.peers - a.peers || (a.category < b.category ? -1 : 1)),
    rows: board.map(radarRow),
    live: liveRows(snapshot),
    peers: categoryPeers(snapshot, model),
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, size, ranks, order, values, farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  if (board.length < 100 || board.length > 4000) return `the board holds ${board.length} rows, outside 100..4000`;
  const slugs = new Set(board.map((r) => r.slug));
  if (slugs.size !== board.length) return 'the board names a slug twice';
  const known = new Set(snapshot.protocols.map((p) => p.slug));
  for (const r of board) if (!known.has(r.slug)) return `${r.slug} is not one of the snapshot's protocols`;
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0 || r.implied_value_usd > 100_000_000_000_000) {
      return `${r.slug} has implied value ${r.implied_value_usd}`;
    }
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) {
      const t = s.trim();
      if (t.length < 20 || t.length > 600) return `${r.slug} has a farm step of ${t.length} characters`;
    }
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}

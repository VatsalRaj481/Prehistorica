export interface MediaItem {
  url: string;
  type: 'photo' | 'art' | 'scale_diagram' | 'fossil_specimen' | 'skeletal_reconstruction' | 'comparative_anatomy' | 'scientific_figure' | 'taxonomy_diagram' | 'placeholder' | string;
  credit: string;
  sourceUrl: string;
}

export interface TaxonomyHierarchy {
  domain: string;
  kingdom: string;
  phylum: string;
  class: string;
  order: string;
  family: string;
  genus: string;
  species: string;
}

export interface SizeMetricEstimate {
  value: number | null;
  unit: string;
  confidence: 'well-supported' | 'estimated' | 'disputed';
}

export interface SizeEstimate {
  length: SizeMetricEstimate;
  height: SizeMetricEstimate;
  weight: SizeMetricEstimate;
}

export interface SourceCitation {
  citation: string;
  url: string;
}

export interface ExtantRelativeSource {
  title: string;
  url_or_doi?: string;
}

export interface StructuredExtantRelatives {
  status: 'established' | 'debated' | 'uncertain' | 'none';
  groups: string[];
  rationale?: string;
  ecologicalAnalogues?: string[];
  sources?: ExtantRelativeSource[];
  verified: boolean;
}

export interface Species {
  id: number;
  name: string;
  scientificName: string;
  nameMeaning: string;
  timePeriod: string;
  epoch?: string | null;
  myaStart: number;
  myaEnd: number;
  dietType: string;
  diet: 'carnivore' | 'herbivore' | 'omnivore' | 'piscivore' | 'filter_feeder' | 'unknown';
  dietDetails: string;
  habitat: 'terrestrial' | 'marine' | 'freshwater' | 'aerial' | 'semi_aquatic';
  clade: string;
  locations: string[];
  country?: string | null;
  fossilFormation?: string | null;
  geographicRange?: { region: string; country: string; fossilFormation: string } | null;
  taxonomicClassification: string;
  taxonomy?: TaxonomyHierarchy | null;
  taxonomicStatus: 'valid' | 'disputed' | 'synonym' | 'nomen_dubium';
  genus?: string | null;
  family?: string | null;
  creatureType?: string | null;
  reconstructionImageUrl: string | null;
  fossilImageUrl: string | null;
  media?: MediaItem[];
  discoveryHistory: string;
  interestingFacts: string[];
  lengthM: number | null;
  heightM: number | null;
  weightKg: number | null;
  sizeNotes: string;
  sizeEstimate?: SizeEstimate | null;
  sizeComparisonToHuman: boolean;
  extinctionEvent?: string | null;
  closestLivingRelatives?: string[] | StructuredExtantRelatives | null;
  extantRelatives?: StructuredExtantRelatives | null;
  sources?: SourceCitation[];
  placeholder?: boolean;
  isMapFallback?: boolean;
  comparisonSilhouette?: {
    url?: string | null;
    sourceUrl?: string | null;
    license?: string | null;
    credit?: string | null;
    taxon?: string | null;
    taxonMatch?: 'species-specific' | 'generic approximation, not species-specific' | string | null;
  } | null;
  createdAt: string;
  updatedAt: string;
  catalogPage?: number;
  relatedSpecies?: Species[];
}

export interface PaginatedSpeciesResponse {
  data: Species[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export interface AutocompleteItem {
  id: number;
  name: string;
  scientificName: string;
  clade: string;
  fossilFormation?: string | null;
  reconstructionImageUrl?: string | null;
}

const rawApiUrl = import.meta.env.VITE_API_URL || (import.meta.env.DEV ? 'http://localhost:5000/api' : 'https://prehistorica.onrender.com/api');
const cleanApiUrl = rawApiUrl.replace(/\/$/, '');
const API_BASE = cleanApiUrl.endsWith('/api') ? cleanApiUrl : `${cleanApiUrl}/api`;

/**
 * Verified base catalog count across static archives.
 * Kept strictly synchronized with Prisma static JSON exports.
 */
export const VERIFIED_CATALOG_COUNT = 831;

const TOTAL_STORAGE_KEY = 'prehistorica_live_specimens_total';

/**
 * Dynamic single source of truth for cataloged specimens count across Prehistorica.
 * Initialized from localStorage if previously cached, or falls back to VERIFIED_CATALOG_COUNT.
 */
let liveSpecimensTotal: number = (() => {
  try {
    const cached = localStorage.getItem(TOTAL_STORAGE_KEY);
    if (cached) {
      const parsed = parseInt(cached, 10);
      if (!isNaN(parsed) && parsed >= VERIFIED_CATALOG_COUNT) return parsed;
    }
  } catch {}
  return VERIFIED_CATALOG_COUNT;
})();

export function getLiveSpecimensTotal(): number {
  return liveSpecimensTotal;
}

export function setLiveSpecimensTotal(count: number): void {
  if (typeof count === 'number' && count > 0) {
    liveSpecimensTotal = count;
    try {
      localStorage.setItem(TOTAL_STORAGE_KEY, count.toString());
    } catch {}
  }
}

/**
 * Fetches all species records across all pages until completely retrieved.
 * Continues paginating dynamically so it never truncates as the catalog grows.
 */
export async function fetchAllSpecies(pageSize = 100): Promise<Species[]> {
  const allSpecies: Species[] = [];
  let currentPage = 1;
  let totalPages = 1;

  while (currentPage <= totalPages) {
    const res = await fetchSpecies({ page: currentPage, limit: pageSize });
    if ('data' in res && Array.isArray(res.data)) {
      allSpecies.push(...res.data);
      totalPages = res.pagination?.totalPages || 1;
    } else if (Array.isArray(res)) {
      allSpecies.push(...res);
      break;
    } else {
      break;
    }
    currentPage++;
  }

  return allSpecies;
}

/**
 * Fire-and-forget wake ping to wake up a sleeping backend immediately upon app load.
 * Does not block rendering and silently ignores errors.
 */
export function wakePing(): void {
  const healthUrl = `${API_BASE}/health`;
  fetch(healthUrl, { method: 'GET' }).catch(() => {
    // Silently ignore errors
  });
}

/**
 * Fetch wrapper with retry-with-backoff for handling cold starts / temporary gateway timeouts.
 */
export async function fetchWithRetry(
  url: string,
  options?: RequestInit,
  retries = 3,
  delayMs = 3000
): Promise<Response> {
  let lastError: any = null;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const response = await fetch(url, options);
      if (!response.ok && [502, 503, 504].includes(response.status) && attempt < retries) {
        await new Promise((resolve) => setTimeout(resolve, delayMs));
        continue;
      }
      return response;
    } catch (err) {
      lastError = err;
      if (attempt < retries) {
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
  }

  throw lastError || new Error(`Request failed after ${retries} retries`);
}

export async function fetchSpecies(filters?: {
  diet?: string | string[];
  habitat?: string | string[];
  clade?: string | string[];
  location?: string;
  time_period?: string;
  mya_start?: number;
  mya_end?: number;
  search?: string;
  fossil_formation?: string;
  country?: string;
  creature_type?: string;
  min_length?: number;
  max_length?: number;
  page?: number;
  limit?: number;
}): Promise<Species[] | PaginatedSpeciesResponse> {
  const params = new URLSearchParams();

  if (filters?.diet) {
    const dietVal = Array.isArray(filters.diet) ? filters.diet.join(',') : filters.diet;
    if (dietVal) params.append('diet', dietVal);
  }
  if (filters?.habitat) {
    const habVal = Array.isArray(filters.habitat) ? filters.habitat.join(',') : filters.habitat;
    if (habVal) params.append('habitat', habVal);
  }
  if (filters?.clade) {
    const cladeVal = Array.isArray(filters.clade) ? filters.clade.join(',') : filters.clade;
    if (cladeVal) params.append('clade', cladeVal);
  }

  if (filters?.location) params.append('location', filters.location);
  if (filters?.time_period) params.append('time_period', filters.time_period);
  if (filters?.mya_start !== undefined) params.append('mya_start', filters.mya_start.toString());
  if (filters?.mya_end !== undefined) params.append('mya_end', filters.mya_end.toString());
  if (filters?.search) params.append('search', filters.search);
  if (filters?.creature_type) params.append('creature_type', filters.creature_type);
  if (filters?.fossil_formation) params.append('fossil_formation', filters.fossil_formation);
  if (filters?.country) params.append('country', filters.country);
  if (filters?.min_length !== undefined) params.append('min_length', filters.min_length.toString());
  if (filters?.max_length !== undefined) params.append('max_length', filters.max_length.toString());
  if (filters?.page) params.append('page', filters.page.toString());
  if (filters?.limit) params.append('limit', filters.limit.toString());

  const cacheKey = params.toString();
  if (speciesQueryCache.has(cacheKey)) {
    return speciesQueryCache.get(cacheKey)!;
  }

  const url = `${API_BASE}/species?${cacheKey}`;
  const response = await fetchWithRetry(url);
  if (!response.ok) {
    throw new Error('Failed to fetch species');
  }
  const data = await response.json();

  if (data && typeof data === 'object' && 'pagination' in data && data.pagination?.total) {
    setLiveSpecimensTotal(data.pagination.total);
  }

  // Populate individual species detail cache from the page items
  const items = Array.isArray(data) ? data : data?.data;
  if (Array.isArray(items)) {
    for (const item of items) {
      if (item && item.id && !speciesDetailCache.has(item.id)) {
        speciesDetailCache.set(item.id, item);
      }
    }
  }

  speciesQueryCache.set(cacheKey, data);
  return data;
}

// Client-side in-memory cache stores
const speciesDetailCache = new Map<number, Species>();
const speciesQueryCache = new Map<string, Species[] | PaginatedSpeciesResponse>();
const autocompleteCache = new Map<string, AutocompleteItem[]>();
let creatureOfTheDayCache: { dateStr: string; data: Species } | null = null;

export async function fetchSpeciesById(id: number): Promise<Species> {
  if (speciesDetailCache.has(id)) {
    const cached = speciesDetailCache.get(id)!;
    // If it's a full record with interestingFacts / relatedSpecies, return immediately
    if (cached.interestingFacts && cached.taxonomy) {
      return cached;
    }
  }

  const response = await fetchWithRetry(`${API_BASE}/species/${id}`);
  if (!response.ok) {
    throw new Error(`Failed to fetch species with id ${id}`);
  }
  const data = await response.json();
  speciesDetailCache.set(id, data);
  return data;
}

export async function fetchCreatureOfTheDay(): Promise<Species> {
  const todayStr = new Date().toISOString().split('T')[0];
  if (creatureOfTheDayCache && creatureOfTheDayCache.dateStr === todayStr) {
    return creatureOfTheDayCache.data;
  }

  const response = await fetchWithRetry(`${API_BASE}/species/creature-of-the-day`);
  if (!response.ok) {
    throw new Error('Failed to fetch creature of the day');
  }
  const data = await response.json();
  creatureOfTheDayCache = { dateStr: todayStr, data };
  return data;
}

export async function fetchSpeciesAutocomplete(q: string): Promise<AutocompleteItem[]> {
  const clean = (q || '').trim().toLowerCase();
  if (!clean || clean.length < 2) return [];

  if (autocompleteCache.has(clean)) {
    return autocompleteCache.get(clean)!;
  }

  const response = await fetchWithRetry(`${API_BASE}/species/search/autocomplete?q=${encodeURIComponent(clean)}`);
  if (!response.ok) {
    throw new Error('Failed to fetch search autocomplete suggestions');
  }
  const data = await response.json();
  autocompleteCache.set(clean, data);
  return data;
}

export function clearClientCache(): void {
  speciesDetailCache.clear();
  speciesQueryCache.clear();
  autocompleteCache.clear();
  creatureOfTheDayCache = null;
  extinctionsCache = null;
  climateCurvesCache = null;
  extinctionSlugCache.clear();
  rosterCache = null;
  rosterPromise = null;
}

export interface SpeciesRosterItem {
  id: number;
  name: string;
  scientificName: string;
  clade: string;
  timePeriod: string;
  myaStart?: number;
  myaEnd?: number;
  taxonomy?: TaxonomyHierarchy | null;
  silhouetteUrl?: string | null;
  diet?: string;
  habitat?: string;
  fossilFormation?: string | null;
  reconstructionImageUrl?: string | null;
  lengthM?: number | null;
  heightM?: number | null;
  weightKg?: number | null;
}

let rosterCache: SpeciesRosterItem[] | null = null;
let rosterPromise: Promise<SpeciesRosterItem[]> | null = null;

export async function fetchSpeciesRoster(): Promise<SpeciesRosterItem[]> {
  if (rosterCache) return rosterCache;
  if (rosterPromise) return rosterPromise;

  rosterPromise = (async () => {
    try {
      const response = await fetchWithRetry(`${API_BASE}/species/roster`);
      if (response.ok) {
        const data = await response.json();
        if (Array.isArray(data) && data.length > 0) {
          rosterCache = data;
          setLiveSpecimensTotal(data.length);
          return data;
        }
      }
    } catch {
      // Fallback if /species/roster fails or is deploying
    }

    try {
      const fallbackRes = await fetchSpecies({ limit: 1000 });
      const rawList = Array.isArray(fallbackRes) ? fallbackRes : (fallbackRes as any).data || [];
      const mapped: SpeciesRosterItem[] = rawList.map((s: any) => ({
        id: s.id,
        name: s.name,
        scientificName: s.scientificName,
        clade: s.clade,
        timePeriod: s.timePeriod,
        fossilFormation: s.fossilFormation,
        reconstructionImageUrl: s.reconstructionImageUrl,
        lengthM: s.lengthM,
        heightM: s.heightM,
        weightKg: s.weightKg
      }));
      rosterCache = mapped;
      return mapped;
    } finally {
      rosterPromise = null;
    }
  })();

  return rosterPromise;
}

const speciesCompareCache = new Map<number, Species>();

export function primeSpeciesCache(species: Species): void {
  if (species && species.id) {
    speciesCompareCache.set(species.id, species);
  }
}

export async function fetchSpeciesCompare(ids: number[]): Promise<Species[]> {
  if (!ids || ids.length === 0) return [];

  const missingIds = ids.filter(id => !speciesCompareCache.has(id));

  if (missingIds.length > 0) {
    const response = await fetchWithRetry(`${API_BASE}/species/compare?ids=${missingIds.join(',')}`);
    if (!response.ok) {
      throw new Error('Failed to fetch species comparison data');
    }
    const fetchedSpecies: Species[] = await response.json();
    for (const s of fetchedSpecies) {
      speciesCompareCache.set(s.id, s);
    }
  }

  return ids.map(id => speciesCompareCache.get(id)).filter(Boolean) as Species[];
}

// ══════════════════════════════════════════════════════════════════════════════
// 🏛️ AI RESEARCH PAVILION CLIENT APIS
// ══════════════════════════════════════════════════════════════════════════════

export interface CuratorGroundingSpecimen {
  id: number;
  name: string;
  scientificName: string;
  clade: string;
  timePeriod: string;
  similarity: number;
  imageUrl?: string | null;
  silhouetteUrl?: string | null;
}

export interface CuratorChatResponse {
  answer: string;
  referencedSpeciesIds: number[];
  groundedSpecimens: CuratorGroundingSpecimen[];
  isOffTopic?: boolean;
}

export interface AskChiefCuratorOptions {
  onChunk?: (token: string, accumulated: string) => void;
  onGrounded?: (specimens: CuratorGroundingSpecimen[]) => void;
  signal?: AbortSignal;
}

export async function askChiefCurator(
  query: string,
  history?: { role: 'user' | 'assistant'; content: string }[],
  options?: AskChiefCuratorOptions
): Promise<CuratorChatResponse> {
  const url = `${API_BASE}/curator/ask`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'text/event-stream'
    },
    body: JSON.stringify({ query, history, stream: true }),
    signal: options?.signal
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to communicate with Chief Curator');
  }

  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('text/event-stream')) {
    return response.json();
  }

  if (!response.body) {
    throw new Error('Streaming not supported in this environment');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let accumulatedAnswer = '';
  let groundedSpecimens: CuratorGroundingSpecimen[] = [];
  let referencedSpeciesIds: number[] = [];
  let isOffTopic = false;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const parts = buffer.split('\n\n');
      buffer = parts.pop() || '';

      for (const part of parts) {
        if (!part.trim()) continue;
        let eventType = 'message';
        let dataText = '';

        for (const line of part.split('\n')) {
          if (line.startsWith('event:')) {
            eventType = line.replace(/^event:\s*/, '').trim();
          } else if (line.startsWith('data:')) {
            dataText = line.replace(/^data:\s*/, '').trim();
          }
        }

        if (!dataText) continue;

        try {
          const parsed = JSON.parse(dataText);
          if (eventType === 'grounded' || parsed.type === 'grounded') {
            groundedSpecimens = parsed.groundedSpecimens || [];
            options?.onGrounded?.(groundedSpecimens);
          } else if (eventType === 'token' || parsed.type === 'token') {
            const token = parsed.token || '';
            accumulatedAnswer += token;
            options?.onChunk?.(token, accumulatedAnswer);
          } else if (eventType === 'done' || parsed.type === 'done') {
            if (parsed.answer) accumulatedAnswer = parsed.answer;
            if (parsed.groundedSpecimens) groundedSpecimens = parsed.groundedSpecimens;
            if (parsed.referencedSpeciesIds) referencedSpeciesIds = parsed.referencedSpeciesIds;
            if (parsed.isOffTopic !== undefined) isOffTopic = parsed.isOffTopic;
          } else if (eventType === 'error' || parsed.type === 'error') {
            throw new Error(parsed.error || 'Chief Curator streaming error');
          }
        } catch (parseErr: any) {
          if (parseErr.message && parseErr.message.includes('Chief Curator streaming error')) {
            throw parseErr;
          }
          console.warn('[SSE] Event parse warning:', parseErr);
        }
      }
    }
  } finally {
    reader.releaseLock();
  }

  return {
    answer: accumulatedAnswer,
    referencedSpeciesIds,
    groundedSpecimens,
    isOffTopic
  };
}

export interface FossilCandidate {
  name: string;
  scientificName: string;
  clade: string;
  confidence: 'High' | 'Moderate' | 'Tentative';
  rationale: string;
  speciesId?: number | null;
  reconstructionUrl?: string | null;
  silhouetteUrl?: string | null;
}

export interface FossilAnalysis {
  fossilAuthenticity: string;
  anatomicalElement: string;
  probableTaxa: string[];
  morphologicalObservations: string[];
  candidatePrehistoricaSpecies: FossilCandidate[];
  overallConfidence: number;
  preservationNotes: string;
  recommendedFurtherTests: string[];
}

export async function identifyFossil(
  imageBase64: string,
  mimeType = 'image/jpeg'
): Promise<{ analysis: FossilAnalysis }> {
  const response = await fetchWithRetry(`${API_BASE}/ai/fossil-lens`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ imageBase64, mimeType })
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to analyze fossil specimen');
  }
  return response.json();
}

export interface RunwayInteractionResult {
  coexisted: boolean;
  temporalGapMa: number;
  temporalVerdict: string;
  geographicOverlap: boolean;
  geographicNotes: string;
  physicalComparison: {
    speciesA: { name: string; lengthM: number; massKg: number; heightM: number; estimatedBiteForceN?: number };
    speciesB: { name: string; lengthM: number; massKg: number; heightM: number; estimatedBiteForceN?: number };
    massRatio: number;
    kineticAdvantage: string;
  };
  biomechanicalBreakdown: {
    offensiveCapabilities: string;
    defensiveCapabilities: string;
    locomotionAndAgility: string;
    lethalVulnerabilities: string;
  };
  ecologicalInteractionNarrative: string;
  curatorConclusion: string;
}

export async function simulateRunwayMatchup(speciesIds: number[]): Promise<{ cached: boolean; simulation: RunwayInteractionResult }> {
  const response = await fetchWithRetry(`${API_BASE}/ai/runway/matchup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ speciesIds })
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.error || 'Biomechanical simulation failed');
  }
  return response.json();
}

export interface SemanticSearchItem {
  id: number;
  name: string;
  scientificName: string;
  clade: string;
  diet: string;
  habitat: string;
  timePeriod: string;
  myaStart: number;
  myaEnd: number;
  fossilFormation?: string | null;
  country?: string | null;
  reconstructionImageUrl?: string | null;
  comparisonSilhouette?: any;
  similarity: number;
}

export async function fetchSemanticSearch(query: string, limit = 12): Promise<SemanticSearchItem[]> {
  if (!query || query.trim().length < 2) return [];
  const response = await fetchWithRetry(`${API_BASE}/ai/search/semantic?q=${encodeURIComponent(query.trim())}&limit=${limit}`);
  if (!response.ok) {
    throw new Error('Failed to perform semantic search');
  }
  return response.json();
}

export interface TrophicNode {
  id: string;
  name: string;
  scientificName?: string;
  speciesId?: number | null;
  trophicLevel: string;
  diet: string;
  relativeBiomassPercent: number;
}

export interface TrophicEdge {
  source: string;
  target: string;
  interactionType: string;
  strength: string;
}

export interface FormationFoodWebResult {
  formationName: string;
  era: string;
  paleoenvironment: string;
  climate: string;
  nodes: TrophicNode[];
  edges: TrophicEdge[];
  trophicPyramidSummary: string;
  stressorScenario?: {
    stressorName: string;
    impactDescription: string;
    vulnerableSpecies: string[];
    resilientSpecies: string[];
  };
}

export async function fetchFormationFoodWeb(
  formation: string,
  era = 'Mesozoic',
  stressor?: string
): Promise<{ cached: boolean; foodWeb: FormationFoodWebResult }> {
  const url = `${API_BASE}/ai/formation/food-web?formation=${encodeURIComponent(formation)}&era=${encodeURIComponent(era)}${stressor ? `&stressor=${encodeURIComponent(stressor)}` : ''}`;
  const response = await fetchWithRetry(url);
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to synthesize formation food web');
  }
  return response.json();
}

/**
 * 🌋 PostgreSQL-Backed Extinction Events & Paleoclimate Curves
 */
function normalizeExtinctionEvent(e: any): any {
  if (!e) return e;
  return {
    ...e,
    casualtyStats: e.casualtyStats || {
      speciesLossPercent: e.speciesLossPercent ?? 0,
      marineGeneraLossPercent: e.marineGeneraLossPercent ?? 0,
      terrestrialLossPercent: e.terrestrialLossPercent ?? 0,
      estimatedDuration: e.estimatedDuration || '',
    },
    killMechanisms: Array.isArray(e.killMechanisms)
      ? e.killMechanisms
      : typeof e.killMechanisms === 'string'
      ? (() => { try { return JSON.parse(e.killMechanisms); } catch { return []; } })()
      : [],
    decimatedClades: Array.isArray(e.decimatedClades)
      ? e.decimatedClades
      : typeof e.decimatedClades === 'string'
      ? (() => { try { return JSON.parse(e.decimatedClades); } catch { return []; } })()
      : [],
    survivorsAndRadiators: Array.isArray(e.survivorsAndRadiators)
      ? e.survivorsAndRadiators
      : typeof e.survivorsAndRadiators === 'string'
      ? (() => { try { return JSON.parse(e.survivorsAndRadiators); } catch { return []; } })()
      : [],
  };
}

let extinctionsCache: any[] | null = null;
const extinctionSlugCache = new Map<string, any>();
let climateCurvesCache: any[] | null = null;

export async function fetchExtinctionEvents(): Promise<any[]> {
  if (extinctionsCache) return extinctionsCache;
  try {
    const res = await fetchWithRetry(`${API_BASE}/extinctions`);
    if (!res.ok) throw new Error('Failed to fetch extinction events from database');
    const json = await res.json();
    const rawList = Array.isArray(json.data) ? json.data : [];
    const formatted = rawList.map(normalizeExtinctionEvent);
    extinctionsCache = formatted;
    return formatted;
  } catch (err) {
    console.warn('Live extinction events fetch failed, using curatorial baseline:', err);
    return [];
  }
}

export async function fetchExtinctionBySlug(slug: string): Promise<any> {
  if (extinctionSlugCache.has(slug)) {
    return extinctionSlugCache.get(slug);
  }
  const res = await fetchWithRetry(`${API_BASE}/extinctions/${encodeURIComponent(slug)}`);
  if (!res.ok) throw new Error(`Failed to fetch extinction event for ${slug}`);
  const json = await res.json();
  const formatted = normalizeExtinctionEvent(json.data);
  extinctionSlugCache.set(slug, formatted);
  return formatted;
}

export async function fetchPaleoclimateCurves(): Promise<any[]> {
  if (climateCurvesCache) return climateCurvesCache;
  try {
    const res = await fetchWithRetry(`${API_BASE}/climate-curves`);
    if (!res.ok) throw new Error('Failed to fetch climate curves from database');
    const json = await res.json();
    const data = json.data || [];
    climateCurvesCache = data;
    return data;
  } catch (err) {
    console.warn('Live paleoclimate curves fetch failed, using curatorial baseline:', err);
    return [];
  }
}




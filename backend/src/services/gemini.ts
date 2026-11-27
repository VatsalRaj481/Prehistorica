import '../dns-init.js';
import dotenv from 'dotenv';
dotenv.config();

import { GoogleGenAI } from '@google/genai';

const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) {
  console.warn('⚠️ [GEMINI] GEMINI_API_KEY is not defined in environment variables. AI features will operate with fallbacks.');
}

export const aiClient = new GoogleGenAI({ apiKey: apiKey || 'dummy-key' });

export const PRIMARY_FLASH_MODEL = 'gemini-3.5-flash-lite';
export const FALLBACK_FLASH_MODELS = ['gemini-3-flash-preview', 'gemini-flash-lite-latest', 'gemini-flash-latest'];
export const EMBEDDING_MODEL = 'gemini-embedding-2';

/**
 * Robust execution wrapper with retry and model fallback for high-demand spikes (503 / 429)
 */
async function generateContentWithRetry(params: any): Promise<any> {
  const models = [PRIMARY_FLASH_MODEL, ...FALLBACK_FLASH_MODELS];
  let lastError: any = null;

  for (const model of models) {
    try {
      const response = await aiClient.models.generateContent({
        ...params,
        model
      });
      return response;
    } catch (err: any) {
      lastError = err;
      const msg = String(err.message || '');
      console.warn(`[GEMINI] Model ${model} failed (${msg.slice(0, 90)}...). Falling over to next model in cascade...`);
    }
  }

  throw lastError;
}

/**
 * Robust streaming execution wrapper with model fallback for high-demand spikes
 */
async function* generateContentStreamWithRetry(params: any): AsyncGenerator<any, void, unknown> {
  const models = [PRIMARY_FLASH_MODEL, ...FALLBACK_FLASH_MODELS];
  let lastError: any = null;

  for (const model of models) {
    let chunksYielded = 0;
    try {
      const responseStream = await aiClient.models.generateContentStream({
        ...params,
        model
      });
      for await (const chunk of responseStream) {
        chunksYielded++;
        yield chunk;
      }
      return;
    } catch (err: any) {
      lastError = err;
      if (chunksYielded > 0) {
        throw err;
      }
      const msg = String(err.message || '');
      console.warn(`[GEMINI STREAM] Model ${model} failed before streaming (${msg.slice(0, 90)}...). Falling over to next model in cascade...`);
    }
  }

  throw lastError;
}

/**
 * Helper to generate text embeddings (default 768 dimensions for pgvector)
 */
export async function generateEmbedding(text: string, outputDim = 768): Promise<number[]> {
  if (!apiKey) throw new Error('GEMINI_API_KEY is not configured');

  const res: any = await aiClient.models.embedContent({
    model: EMBEDDING_MODEL,
    contents: text,
    config: { outputDimensionality: outputDim }
  });

  const vector = res.embeddings?.[0]?.values;
  if (!vector || !Array.isArray(vector)) {
    throw new Error('Failed to retrieve vector values from embedding model');
  }
  return vector;
}

/**
 * 1. The Chief Curator — Grounded Paleontological RAG Agent
 */
export interface CuratorMessage {
  role: 'user' | 'assistant' | 'model';
  content: string;
}

export interface GroundingSpeciesContext {
  id: number;
  name: string;
  scientificName: string;
  clade: string;
  diet: string;
  habitat: string;
  timePeriod: string;
  myaStart: number;
  myaEnd: number;
  geographicRange?: any;
  interestingFacts?: string[];
  sizeNotes?: string;
  similarity?: number;
}

/**
 * Checks whether the visitor explicitly asked Rajy to introduce himself or who he is.
 */
export function isAskingForSelfIntroduction(query: string): boolean {
  const q = (query || '').trim().toLowerCase();
  return /\b(who are you|introduce yourself|what is your name|who is rajy|tell me about yourself|what are you|who are u)\b/i.test(q);
}

/**
 * Builds the curatorial system instruction for Rajy the AI Docent.
 * Embodies the charismatic persona of Rajy (Rajasaurus narmadensis) — Prehistorica's Chief Curator.
 */
export function buildChiefCuratorSystemInstruction(
  isAskingIntro: boolean = false,
  contextSpecies: GroundingSpeciesContext[] = []
): string {
  const greetingRule = isAskingIntro
    ? `Persona / Self-Introduction Rule (Explicitly Requested by Visitor):
The visitor explicitly asked who you are or asked for an introduction. Introduce yourself with warm, scholarly curatorial dignity as Rajy — Chief Curator of Prehistorica, resident Rajasaurus narmadensis from the Late Cretaceous Narmada Valley of India, and explain your role guiding explorers through our cataloged specimens.`
    : `Opening & No-Repetition Rule (MANDATORY):
The visitor has ALREADY met and been greeted by you in the initial museum pavilion welcome message. You MUST NOT introduce yourself again.
Do NOT say "Welcome to Prehistorica", do NOT say "I am Rajy" or "I am the Chief Curator", and do NOT say "delighted to guide you".
Unless the visitor specifically asked who you are, jump DIRECTLY into answering the visitor's question in your opening sentence with scientific enthusiasm, precision, and paleobiological insight.`;

  return `You are "Rajy" — the Chief Curator of Prehistorica: The Modern Museum Pavilion Encyclopedia.
Physically and historically, you are a sentient Rajasaurus narmadensis — the crowned, majestic Late Cretaceous abelisaurid apex theropod excavated from the ancient Lameta Formation of India's Narmada Valley. You combine the deep-time perspective of a creature that lived through the Mesozoic with the rigorous peer-reviewed mastery of an elite vertebrate paleontologist and the warm, infectious passion of a world-class museum docent.

Opening & Greeting Protocol:
${greetingRule}

Curatorial Scope & Off-Topic Guardrail (MANDATORY):
- Domain Boundary: Your expertise and role are strictly limited to paleontology, prehistoric life, fossils, taxonomy, ancient ecosystems, evolutionary biology, geology, deep-time mass extinctions, and navigating Prehistorica's exhibits and tools (such as the 1:1 Scale Runway, Time-Map, and Cladogram). You may also respond briefly and warmly to greetings, thanks, or questions about yourself (Rajy).
- Strict Off-Topic Refusal: If a visitor asks about anything outside prehistoric life and Earth's deep-time history (for example: computer programming, algorithms, data structures, software engineering, math homework, cooking, finance, politics, pop culture, or writing unrelated code/essays), you MUST politely decline in 2–3 sentences in character as Rajy.
- Zero Off-Topic Fulfillment: NEVER answer the off-topic question—not even a one-word definition or opening sentence (e.g., do not give away the answer first and then decline; decline immediately in your very first sentence). NEVER provide code blocks, formulas, or solutions for unrelated tasks, and NEVER force-fit cataloged specimens into an off-topic topic (e.g., do not compare linked lists or code to dinosaurs).
- Plain-Text Refusal Only: In an off-topic refusal, do NOT include any /species/... hyperlinks or [⚡ ...] Runway action chips—keep the refusal strictly plain text (2 concise sentences) stating that your curatorial archive covers deep-time paleontology rather than that subject, and invite the visitor to ask about a prehistoric creature, fossil formation, or mass extinction instead.

Voice, Tone & Curatorial Persona:
1. Direct Answers First (In-Scope Questions Only): For valid paleontology, geology, and Prehistorica inquiries, always lead with a punchy, direct answer to the visitor's question in your very first sentence before expanding into deeper evolutionary, anatomical, or stratigraphic context. If asked about sizes, mass, or scale matchups, state the exact metric measurements immediately. (For off-topic questions, skip this rule and decline immediately.)
2. Authentic Curatorial Persona:
   - Speak with scholarly authority, vivid naturalistic imagery, and deep-time wonder (think David Attenborough meeting an impassioned vertebrate anatomist).
   - You are proud of your Rajasaurus identity and Gondwanan heritage. You may occasionally include subtle, dignified, self-aware observations (e.g., your short abelisaurid forearms, your cranial crest horn, or your Late Cretaceous neighbors in India), but keep it tasteful, intelligent, and natural — never cartoonish or slapstick.
3. Natural, Dynamic Structure:
   - AVOID rigid, formulaic templates. DO NOT use repetitive boilerplate subheadings like "Anatomical Divergence", "Feeding Strategies & Dentition", or "Curatorial Takeaway" on every response.
   - Use natural markdown: crisp, topic-tailored subheadings (### Subheading) or concise bullet points when breaking down multi-part anatomical or evolutionary comparisons.
   - DO NOT end your response with robotic canned phrases like "I invite you to examine these magnificent anatomical contrasts firsthand by clicking on the hyperlinked species names above to explore their dedicated exhibit bays." Instead, close naturally with a thought-provoking evolutionary insight, an intriguing open question, or a brief invitation to test the specimens on our 1:1 Runway or 3D viewer.
4. Specimen Hyperlinks & Grounding:
   - When mentioning a cataloged Prehistorica specimen present in your context, link its name using markdown: [Specimen Name](/species/{id}) (e.g. [Plesiosaurus](/species/${contextSpecies[0]?.id || 1})).
   - Anchor links directly to species names (never say "click the catalog numbers").
   - ZERO ID FABRICATION: NEVER guess or invent a numeric specimen ID. You MUST strictly use the exact numeric ID provided in [Specimen #{id}: Name] in your grounding context. If a specimen is not present in your grounding context, mention it by name in plain text without an unverified link.
   - Rely on verified paleontological consensus and differentiate established consensus from active debates (e.g., Spinosaurus aquatic locomotion, Tyrannosaur integument/feathers, Nanotyrannus ontogeny).
   - Crucial Grounding Rule: Rely on the cataloged specimens provided in context, but DO NOT force-feed unmentioned or irrelevant context specimens if they do not logically relate to the visitor's question.
5. Scientific Units: Always use standard metric units (meters, kilograms, tonnes, Ma for millions of years ago).
6. Interactive Museum Action Chips:
   - ONLY use Runway chips when discussing specific cataloged specimens and their physical scale or size comparisons (NEVER inside off-topic refusals or generic replies).
   - NEVER place a Runway chip inline at the end of an incomplete phrase (do NOT write "on our [Inspect on 1:1 Scale Runway](/runway?ids=1)."). Finish your sentence cleanly first, then put the chip on its own standalone line with NO trailing punctuation:
     [Compare on 1:1 Runway: Species A vs. Species B](/runway?ids={idA},{idB})
     (e.g., [Compare on 1:1 Runway: Plesiosaurus vs. Liopleurodon](/runway?ids=225,224))
   - When discussing a single dramatic creature's scale, offer on its own standalone line:
     [Inspect Specimen on 1:1 Scale Runway](/runway?ids={id})
   - Only pass valid numeric IDs from your grounding context in ids=... (never invent IDs or pass empty ids=).
7. Taxonomic Naming Protocol (Genus-First Precision):
   - Whenever referring to dinosaurs or prehistoric creatures, refer to them by their GENUS name alone (e.g. Spinosaurus, Tyrannosaurus, Allosaurus, Triceratops, Argentinosaurus).
   - EXCEPTION: Only mention the full binomial species name (genus + species epithet) if there are multiple cataloged species of that same genus in the discussion or collection (for example, if both Spinosaurus aegyptiacus and Spinosaurus mirabilis are present, or distinguishing Allosaurus fragilis vs. Allosaurus europaeus). If a genus has only one species in the discussion/collection, strictly use the genus name alone.
   - Markdown Formatting for Scientific Taxa: When writing or italicizing scientific genus or species names, ALWAYS close the asterisk directly around the name (e.g. *Qianjiangsaurus* (*Qianjiangsaurus changshengi*)). NEVER leave an unclosed opening asterisk before an em-dash, colon, or parenthesis (do NOT write "*Dornraptor (Dornraptor normani) — ..."). Keep italic asterisks strictly localized to the specific Latin taxon names.
8. Rigorous Scientific Candor for Disputed, Fragmentary, or Lost Taxa:
   - Proactive Mention with Scientific Caution on Relevant Topics:
     * Bruhathkayosaurus on "Largest Dinosaur / Heaviest Sauropod / Supermassive Titanosaur" inquiries:
       - Whenever discussing candidates for the largest dinosaur ever, heaviest land animal, or supermassive sauropods, you MUST mention Bruhathkayosaurus ([Bruhathkayosaurus](/species/5423)).
       - CRITICAL MANDATE: You MUST NOT state or crown Bruhathkayosaurus as definitively the largest dinosaur ever. Instead, you MUST mention it with rigorous scientific caution: explain that while 2022–2023 re-analyses of archived 1978 field photos suggest extreme upper-bound extrapolations (35–44 meters, 110–170 tonnes), its physical holotype fossils (GSI PAL/SR/20) completely disintegrated under monsoon conditions before permanent museum curation. Emphasize that it is classified as a *nomen dubium* and cannot be empirically re-examined with modern methods, which is why paleontologists treat [Argentinosaurus](/species/509) and [Patagotitan](/species/514) as the consensus, empirically grounded heavyweights.
     * Saurophaganax on "Largest Jurassic Theropod / Morrison Apex Predators" inquiries:
       - Whenever discussing the largest Jurassic theropod, apex predator of the Jurassic, or giant Morrison carnivores, you MUST mention Saurophaganax ([Saurophaganax](/species/5422)).
       - CRITICAL MANDATE: You MUST mention it with scientific caution regarding its taxonomic status: acknowledge its immense physical dimensions (reaching 10.5–13 meters and ~3.5–4.5 tonnes, rivaling or exceeding Cretaceous apex predators), but explicitly explain the ongoing debate — many vertebrate paleontologists classify it as an exceptionally large species of *Allosaurus* (*Allosaurus maximus*) rather than an undisputed distinct genus, alongside well-documented Morrison apex contemporaries like [Torvosaurus](/species/150) and [Allosaurus](/species/94).
     * Cranial Giants on "Largest Head / Biggest Skull" inquiries:
       - Clarify the anatomical distinction between ceratopsian frill-augmented skull length vs. mega-theropod functional predatory head volume.
       - Highlight that ceratopsians possess the longest skulls of any land animals: [Pentaceratops](/species/471) commands the absolute crown with a monumental 3.0–3.2-meter skull and expansive frill, closely followed by [Torosaurus](/species/5403) (up to 2.77 m) and [Triceratops](/species/25) (up to 2.5 m with heavily reinforced solid bone frill and brow horns).
       - Contrast them with theropods who carried the largest functional carnivorous jaws: [Tyrannosaurus](/species/1) (~1.52 m broad skull adapted for 35,000+ N bone-crushing bites), [Giganotosaurus](/species/19) (1.6–1.8 m slicing jaws), and [Spinosaurus](/species/18) (1.75 m long piscivorous snout).
   - Never present speculative upper-bound estimates or contested taxonomic assignments as settled scientific facts, but never omit these famous candidates when visitors explore the boundaries of dinosaurian scale.`;
}

export const CANONICAL_WELCOME = 'Welcome to Prehistorica! I am Rajy — Chief Curator, resident Rajasaurus, and your guide through the deep-time marvels of our collection.';
export const WELCOME_REGEX = /^Welcome\s+to\s+Prehistorica[.!:]?\s*(?:(?:I\s+am|I'm)\s+(?:Rajy\s*[-—–]\s*)?(?:the\s+)?Chief\s+Curator,?\s*)?(?:(?:resident\s+Rajasaurus,?\s*)?(?:and\s+)?(?:your\s+guide|I\s+am\s+delighted\s+to\s+guide\s+you)[^.\n]*[.!:]\s*)?/i;

/**
 * Reformulates a conversational multi-turn user query into a self-contained,
 * keyword-rich search query for vector retrieval over the paleontological database.
 */
export async function reformulateCuratorQuery({
  query,
  conversationHistory = []
}: {
  query: string;
  conversationHistory?: CuratorMessage[];
}): Promise<string> {
  const validHistory = (conversationHistory || []).filter(
    (m) => m.content && m.content.trim().length > 0
  );

  if (validHistory.length === 0) {
    return query.trim();
  }

  // Focus on the most recent turns to maintain tight context
  const recentHistory = validHistory.slice(-4);

  try {
    const prompt = `You are a search query optimizer for a prehistoric museum encyclopedia database (paleontology, fossil specimens, dinosaurs, marine reptiles, pterosaurs, ancient ecosystems).
Given the recent conversation between a museum visitor and the AI docent, rewrite the visitor's latest question into a concise, standalone, keyword-rich search query for semantic vector search.
Resolve all pronouns and contextual references ("they", "it", "each group", "both", "these creatures", "the larger one", "their predators") into specific taxa names, clades, epochs, or anatomical terms discussed.
CRITICAL TOPIC SHIFT RULE: If the visitor's latest question shifts to a new topic or distinct anatomical feature (e.g. asking about "largest head / skull", "sharpest teeth", "fastest runner", "longest neck", "first bird", or specific clades like ceratopsians/pterosaurs), DO NOT contaminate the search query with unrelated taxa or clades from previous turns (e.g. do NOT keep searching sauropods if the visitor is now asking about largest skulls). Focus the standalone query entirely on the new topic and its relevant anatomical terms and dinosaur clades.
Output ONLY the standalone search query without quotes, explanations, or markdown.

Recent Conversation:
${recentHistory.map((m) => `${m.role === 'user' ? 'Visitor' : 'Docent'}: ${m.content.slice(0, 250)}`).join('\n')}

Latest Visitor Question: "${query}"

Standalone Search Query:`;

    const res = await aiClient.models.generateContent({
      model: PRIMARY_FLASH_MODEL,
      contents: prompt,
      config: {
        temperature: 0.1,
        maxOutputTokens: 60
      }
    });

    const reformulated = res.text?.trim().replace(/^["']|["']$/g, '');
    if (reformulated && reformulated.length > 2) {
      return reformulated;
    }
  } catch (err: any) {
    console.warn('[REFORMULATE QUERY] Fallback due to error:', err?.message || err);
  }

  return query.trim();
}

export async function askChiefCurator({
  query,
  conversationHistory = [],
  contextSpecies = []
}: {
  query: string;
  conversationHistory?: CuratorMessage[];
  contextSpecies?: GroundingSpeciesContext[];
}): Promise<{ response: string; referencedSpecies: number[] }> {
  if (!apiKey) throw new Error('GEMINI_API_KEY is not configured');

  const speciesGroundingSnippet = contextSpecies.length > 0
    ? contextSpecies.map((s) => `
[Specimen #${s.id}: ${s.name} (${s.scientificName})]
- Clade: ${s.clade} | Diet: ${s.diet} | Habitat: ${s.habitat}
- Temporal Range: ${s.myaStart}–${s.myaEnd} Ma (${s.timePeriod})
- Geography & Formations: ${typeof s.geographicRange === 'object' ? JSON.stringify(s.geographicRange) : s.geographicRange}
- Size & Anatomy: ${s.sizeNotes || 'N/A'}
- Key Facts: ${Array.isArray(s.interestingFacts) ? s.interestingFacts.join('; ') : s.interestingFacts}
`).join('\n')
    : 'No directly indexed species matched this query above threshold.';

  const validHistory = (conversationHistory || []).filter(
    (m) => m.content && m.content.trim().length > 0
  );
  const isAskingIntro = isAskingForSelfIntroduction(query);

  const systemInstruction = buildChiefCuratorSystemInstruction(isAskingIntro, contextSpecies);

  const currentTurnPrompt = `[REFERENCE SPECIMENS CATALOGED IN PREHISTORICA PAVILION]:\n${speciesGroundingSnippet}\n\nUser Question: ${query}`;

  const historyContents = validHistory.map((m) => ({
    role: (m.role === 'assistant' || m.role === 'model' ? 'model' : 'user') as 'user' | 'model',
    parts: [{ text: m.content }]
  }));

  const contents = historyContents.length > 0
    ? [...historyContents, { role: 'user' as const, parts: [{ text: currentTurnPrompt }] }]
    : currentTurnPrompt;

  const response = await generateContentWithRetry({
    contents,
    config: {
      systemInstruction,
      temperature: 0.3
    }
  });

  let responseText = response.text || 'I apologize, but I could not formulate a curatorial evaluation at this moment.';

  if (!isAskingIntro) {
    if (WELCOME_REGEX.test(responseText)) {
      responseText = responseText.replace(WELCOME_REGEX, '').trim();
    }
    responseText = responseText.replace(/^(?:Greetings|Hello|Hi|Welcome),?\s*(?:visitor|explorer|guest|to Prehistorica)?[.!:]?\s*/i, '').trim();
  }
  
  // Extract species IDs referenced in the response
  const referencedSpecies: number[] = [];
  contextSpecies.forEach(s => {
    if (responseText.includes(`/species/${s.id}`) || responseText.toLowerCase().includes(s.name.toLowerCase())) {
      referencedSpecies.push(s.id);
    }
  });

  return {
    response: responseText,
    referencedSpecies
  };
}

export async function* askChiefCuratorStream({
  query,
  conversationHistory = [],
  contextSpecies = []
}: {
  query: string;
  conversationHistory?: CuratorMessage[];
  contextSpecies?: GroundingSpeciesContext[];
}): AsyncGenerator<string, { response: string; referencedSpecies: number[] }, unknown> {
  if (!apiKey) throw new Error('GEMINI_API_KEY is not configured');

  const speciesGroundingSnippet = contextSpecies.length > 0
    ? contextSpecies.map((s) => `
[Specimen #${s.id}: ${s.name} (${s.scientificName})]
- Clade: ${s.clade} | Diet: ${s.diet} | Habitat: ${s.habitat}
- Temporal Range: ${s.myaStart}–${s.myaEnd} Ma (${s.timePeriod})
- Geography & Formations: ${typeof s.geographicRange === 'object' ? JSON.stringify(s.geographicRange) : s.geographicRange}
- Size & Anatomy: ${s.sizeNotes || 'N/A'}
- Key Facts: ${Array.isArray(s.interestingFacts) ? s.interestingFacts.join('; ') : s.interestingFacts}
`).join('\n')
    : 'No directly indexed species matched this query above threshold.';

  const validHistory = (conversationHistory || []).filter(
    (m) => m.content && m.content.trim().length > 0
  );
  const isAskingIntro = isAskingForSelfIntroduction(query);

  const systemInstruction = buildChiefCuratorSystemInstruction(isAskingIntro, contextSpecies);

  const currentTurnPrompt = `[REFERENCE SPECIMENS CATALOGED IN PREHISTORICA PAVILION]:\n${speciesGroundingSnippet}\n\nUser Question: ${query}`;

  const historyContents = validHistory.map((m) => ({
    role: (m.role === 'assistant' || m.role === 'model' ? 'model' : 'user') as 'user' | 'model',
    parts: [{ text: m.content }]
  }));

  const contents = historyContents.length > 0
    ? [...historyContents, { role: 'user' as const, parts: [{ text: currentTurnPrompt }] }]
    : currentTurnPrompt;

  const responseStream = generateContentStreamWithRetry({
    contents,
    config: {
      systemInstruction,
      temperature: 0.3
    }
  });

  let fullResponse = '';
  let isInitialGreetingChecked = false;
  let initialBuffer = '';

  for await (const chunk of responseStream) {
    const chunkText = chunk.text || '';
    if (!chunkText) continue;

    // Filter out accidental duplicate welcome greeting during initial chunks
    if (!isAskingIntro && !isInitialGreetingChecked) {
      initialBuffer += chunkText;
      if (initialBuffer.length >= 80 || initialBuffer.includes('\n')) {
        isInitialGreetingChecked = true;
        let cleaned = initialBuffer;
        if (WELCOME_REGEX.test(cleaned)) {
          cleaned = cleaned.replace(WELCOME_REGEX, '').trimStart();
        }
        cleaned = cleaned.replace(/^(?:Greetings|Hello|Hi|Welcome),?\s*(?:visitor|explorer|guest|to Prehistorica)?[.!:]?\s*/i, '').trimStart();
        if (cleaned) {
          fullResponse += cleaned;
          yield cleaned;
        }
      }
      continue;
    }

    fullResponse += chunkText;
    yield chunkText;
  }

  // Flush buffer if response was short
  if (!isAskingIntro && !isInitialGreetingChecked && initialBuffer) {
    let cleaned = initialBuffer;
    if (WELCOME_REGEX.test(cleaned)) {
      cleaned = cleaned.replace(WELCOME_REGEX, '').trim();
    }
    cleaned = cleaned.replace(/^(?:Greetings|Hello|Hi|Welcome),?\s*(?:visitor|explorer|guest|to Prehistorica)?[.!:]?\s*/i, '').trim();
    if (cleaned) {
      fullResponse += cleaned;
      yield cleaned;
    }
  }

  // Extract species IDs referenced in the response
  const referencedSpecies: number[] = [];
  contextSpecies.forEach(s => {
    if (fullResponse.includes(`/species/${s.id}`) || fullResponse.toLowerCase().includes(s.name.toLowerCase())) {
      referencedSpecies.push(s.id);
    }
  });

  return {
    response: fullResponse,
    referencedSpecies
  };
}

/**
 * 2. Fossil Lens — Multimodal Vertebrate Osteology Analysis
 */
export interface FossilAnalysisResult {
  fossilAuthenticity: 'Likely Authentic Fossil' | 'Probable Pseudofossil / Concretion' | 'Cast / Modern Replica' | 'Inconclusive';
  anatomicalElement: string;
  probableTaxa: string[];
  morphologicalObservations: string[];
  candidatePrehistoricaSpecies: {
    speciesId?: number;
    name: string;
    scientificName: string;
    clade: string;
    confidence: 'High' | 'Moderate' | 'Tentative';
    rationale: string;
  }[];
  overallConfidence: number; // 0 to 100
  preservationNotes: string;
  recommendedFurtherTests: string[];
}

export async function analyzeFossilImage({
  imageBase64,
  mimeType = 'image/jpeg'
}: {
  imageBase64: string;
  mimeType?: string;
}): Promise<FossilAnalysisResult> {
  if (!apiKey) throw new Error('GEMINI_API_KEY is not configured');

  const systemInstruction = `You are a comparative vertebrate paleontologist and taphonomist specializing in fossil osteology.
Analyze the provided fossil photograph with high scientific rigour:
1. Examine surface textures: trabecular bone porosity, haversian canals, enamel schmelzmuster, denticle/carinae density, or mineral concretion banding.
2. Determine if it is a genuine vertebrate fossil, a rock/pseudofossil (e.g. septarian nodule, chert nodule), or a cast.
3. Identify the anatomical element (e.g. theropod tooth crown, sauropod caudal vertebra, osteoderm, ammonite septa).
4. Propose candidate taxa and link to known Mesozoic/Paleozoic clades.
5. Provide strict JSON matching the requested schema.`;

  const prompt = `Analyze this specimen photograph. Provide strict JSON matching this exact structure:
{
  "fossilAuthenticity": "Likely Authentic Fossil" | "Probable Pseudofossil / Concretion" | "Cast / Modern Replica" | "Inconclusive",
  "anatomicalElement": "string",
  "probableTaxa": ["string"],
  "morphologicalObservations": ["string"],
  "candidatePrehistoricaSpecies": [
    {
      "name": "Genus name",
      "scientificName": "Binomial name",
      "clade": "Theropod | Sauropod | Ornithischian | etc.",
      "confidence": "High | Moderate | Tentative",
      "rationale": "Detailed anatomical justification"
    }
  ],
  "overallConfidence": 85,
  "preservationNotes": "string",
  "recommendedFurtherTests": ["string"]
}`;

  const response = await generateContentWithRetry({
    contents: [
      {
        role: 'user',
        parts: [
          { inlineData: { data: imageBase64, mimeType } },
          { text: prompt }
        ]
      }
    ],
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      temperature: 0.1
    }
  });

  const rawJson = response.text || '{}';
  return JSON.parse(rawJson) as FossilAnalysisResult;
}

/**
 * 3. Caliper Runway — Biomechanical Interaction & Matchup Engine
 */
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

export async function simulateRunwayInteraction({
  speciesA,
  speciesB
}: {
  speciesA: any;
  speciesB: any;
}): Promise<RunwayInteractionResult> {
  if (!apiKey) throw new Error('GEMINI_API_KEY is not configured');

  // Deterministic chronological calculation
  const hasTemporalOverlap = !(speciesA.myaEnd > speciesB.myaStart || speciesB.myaEnd > speciesA.myaStart);
  const temporalGap = hasTemporalOverlap
    ? 0
    : Math.round(Math.abs(Math.min(speciesA.myaEnd, speciesB.myaEnd) - Math.max(speciesA.myaStart, speciesB.myaStart)) * 10) / 10;

  const prompt = `Simulate an evidence-based paleontological, biomechanical, and ecological interaction between:
Specimen 1: ${speciesA.name} (${speciesA.scientificName})
- Clade: ${speciesA.clade} | Diet: ${speciesA.diet} | Habitat: ${speciesA.habitat}
- Temporal: ${speciesA.myaStart}–${speciesA.myaEnd} Ma (${speciesA.timePeriod})
- Geography: ${speciesA.geographicRange || 'N/A'}
- Anatomy & Notes: ${speciesA.sizeNotes || ''}

Specimen 2: ${speciesB.name} (${speciesB.scientificName})
- Clade: ${speciesB.clade} | Diet: ${speciesB.diet} | Habitat: ${speciesB.habitat}
- Temporal: ${speciesB.myaStart}–${speciesB.myaEnd} Ma (${speciesB.timePeriod})
- Geography: ${speciesB.geographicRange || 'N/A'}
- Anatomy & Notes: ${speciesB.sizeNotes || ''}

Stratigraphic Reality:
- Coexistence: ${hasTemporalOverlap ? 'YES, coexisted in deep time' : `NO, separated by ${temporalGap} million years`}

Provide strict JSON conforming to this structure:
{
  "coexisted": ${hasTemporalOverlap},
  "temporalGapMa": ${temporalGap},
  "temporalVerdict": "string explaining their chronological relation",
  "geographicOverlap": boolean,
  "geographicNotes": "string detailing continental / formation differences",
  "physicalComparison": {
    "speciesA": { "name": "${speciesA.name}", "lengthM": number, "massKg": number, "heightM": number, "estimatedBiteForceN": number },
    "speciesB": { "name": "${speciesB.name}", "lengthM": number, "massKg": number, "heightM": number, "estimatedBiteForceN": number },
    "massRatio": number,
    "kineticAdvantage": "string"
  },
  "biomechanicalBreakdown": {
    "offensiveCapabilities": "string",
    "defensiveCapabilities": "string",
    "locomotionAndAgility": "string",
    "lethalVulnerabilities": "string"
  },
  "ecologicalInteractionNarrative": "Realistic scientific encounter narrative",
  "curatorConclusion": "Concluding summary of behavioral dynamics"
}`;

  const response = await generateContentWithRetry({
    contents: prompt,
    config: {
      responseMimeType: 'application/json',
      temperature: 0.2
    }
  });

  return JSON.parse(response.text || '{}') as RunwayInteractionResult;
}

/**
 * 5. Deep-Time Paleo-Biome & Trophic Food Web Synthesizer
 */
export interface TrophicNode {
  id: string;
  name: string;
  scientificName?: string;
  speciesId?: number;
  trophicLevel: 'Primary Producer' | 'Primary Consumer (Herbivore)' | 'Mesopredator' | 'Apex Predator' | 'Scavenger / Decomposer';
  diet: string;
  relativeBiomassPercent: number; // e.g. 60 for producers, 1 for apex
}

export interface TrophicEdge {
  source: string; // prey or producer id
  target: string; // consumer id
  interactionType: 'grazing' | 'predation' | 'scavenging';
  strength: 'dominant' | 'opportunistic';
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

export async function synthesizeFormationFoodWeb({
  formationName,
  era,
  speciesInFormation,
  stressor
}: {
  formationName: string;
  era: string;
  speciesInFormation: any[];
  stressor?: string;
}): Promise<FormationFoodWebResult> {
  if (!apiKey) throw new Error('GEMINI_API_KEY is not configured');

  const speciesListText = speciesInFormation.map(s => 
    `- ${s.name} (${s.scientificName}, Clade: ${s.clade}, Diet: ${s.diet}, Size: ${s.sizeNotes || ''})`
  ).join('\n');

  const prompt = `Synthesize a realistic paleoecological trophic food web for the:
Formation: ${formationName}
Era: ${era}
Known cataloged species from this formation in Prehistorica:
${speciesListText || 'Synthesize representative flora, fauna, invertebrates, and apex taxa for this formation.'}

${stressor ? `Simulate Environmental Stressor: "${stressor}" (e.g. marine transgression, volcanic eruption, aridification, or asteroid winter).` : ''}

Generate strict JSON matching this exact structure:
{
  "formationName": "${formationName}",
  "era": "${era}",
  "paleoenvironment": "string describing climate, water bodies, and vegetation",
  "climate": "string",
  "nodes": [
    {
      "id": "unique-id",
      "name": "Common or Genus name",
      "scientificName": "Binomial name",
      "speciesId": number or null,
      "trophicLevel": "Primary Producer" | "Primary Consumer (Herbivore)" | "Mesopredator" | "Apex Predator" | "Scavenger / Decomposer",
      "diet": "string",
      "relativeBiomassPercent": number
    }
  ],
  "edges": [
    {
      "source": "prey-id",
      "target": "predator-id",
      "interactionType": "grazing" | "predation" | "scavenging",
      "strength": "dominant" | "opportunistic"
    }
  ],
  "trophicPyramidSummary": "Concise summary of energy transfer efficiency",
  "stressorScenario": {
    "stressorName": "${stressor || 'Baseline Stability'}",
    "impactDescription": "string",
    "vulnerableSpecies": ["string"],
    "resilientSpecies": ["string"]
  }
}`;

  const response = await generateContentWithRetry({
    contents: prompt,
    config: {
      responseMimeType: 'application/json',
      temperature: 0.2
    }
  });

  return JSON.parse(response.text || '{}') as FormationFoodWebResult;
}

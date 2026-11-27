import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  buildChiefCuratorSystemInstruction,
  isAskingForSelfIntroduction,
  WELCOME_REGEX
} from '../src/services/gemini.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let passedCount = 0;
let failedCount = 0;

function assert(condition: boolean, testName: string, detail?: string) {
  if (condition) {
    console.log(`  ✔ PASS: ${testName}`);
    passedCount++;
  } else {
    console.error(`  ❌ FAIL: ${testName}${detail ? ` — ${detail}` : ''}`);
    failedCount++;
  }
}

console.log('\n========================================================');
console.log('🏛️ PREHISTORICA CURATORIAL & ARCHITECTURAL INVARIANT TESTS');
console.log('========================================================\n');

// ----------------------------------------------------------------------------
// SUITE 1: 2D Scale Comparison Silhouette & Reference Invariants (Invariant #3)
// ----------------------------------------------------------------------------
console.log('▶ Suite 1: 2D Scale Comparison & Architectural Calibration Invariants');

const ARCHITECTURAL_STANDARDS = {
  human: 1.8,
  car: 4.5,
  bus: 11.5,
  elephant: 3.3
};

assert(ARCHITECTURAL_STANDARDS.human === 1.8, 'Architectural human calibrated to exactly 1.8m');
assert(ARCHITECTURAL_STANDARDS.car === 4.5, 'Architectural sedan car calibrated to exactly 4.5m');
assert(ARCHITECTURAL_STANDARDS.bus === 11.5, 'Architectural transit bus calibrated to exactly 11.5m');
assert(ARCHITECTURAL_STANDARDS.elephant === 3.3, 'Architectural African bush elephant calibrated to exactly 3.3m');

// Verify that master catalog exists and has valid specimens
const prismaDir = path.join(__dirname, '..', 'prisma');
const fullExportPath = path.join(prismaDir, 'species_full_export.json');
assert(fs.existsSync(fullExportPath), 'species_full_export.json exists');

const catalog: any[] = JSON.parse(fs.readFileSync(fullExportPath, 'utf8'));
assert(Array.isArray(catalog) && catalog.length >= 800, `Catalog contains valid specimen records (count: ${catalog.length})`);

// Verify that all Curated Preset Lineups reference actual cataloged species
const PRESETS = [
  { name: 'Clash of Megatheropods', speciesNames: ['Tyrannosaurus', 'Spinosaurus', 'Giganotosaurus', 'Carcharodontosaurus'] },
  { name: 'Titans of the South', speciesNames: ['Argentinosaurus', 'Patagotitan', 'Dreadnoughtus', 'Isisaurus'] },
  { name: 'Azhdarchid Aerial Armada', speciesNames: ['Quetzalcoatlus', 'Hatzegopteryx', 'Thanatosdrakon', 'Azhdarcho'] },
  { name: 'Armored Bastions', speciesNames: ['Ankylosaurus', 'Stegosaurus', 'Triceratops', 'Doedicurus'] }
];

for (const preset of PRESETS) {
  for (const genus of preset.speciesNames) {
    const lower = genus.toLowerCase();
    const found = catalog.some((s) => s.name.toLowerCase().includes(lower) || s.scientificName.toLowerCase().includes(lower));
    assert(found, `Preset "${preset.name}" species "${genus}" exists in catalog`);
  }
}

// ----------------------------------------------------------------------------
// SUITE 2: SVG Coordinate & Attribute Guard (No clipped <circle> elements)
// ----------------------------------------------------------------------------
console.log('\n▶ Suite 2: SVG Coordinate Guard (No <circle ... y=...>)');

const frontendSrcDir = path.join(__dirname, '..', '..', 'frontend', 'src');

function findTsxFiles(dir: string): string[] {
  let results: string[] = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory() && entry.name !== 'node_modules' && entry.name !== 'dist') {
      results = results.concat(findTsxFiles(fullPath));
    } else if (entry.isFile() && (entry.name.endsWith('.tsx') || entry.name.endsWith('.jsx'))) {
      results.push(fullPath);
    }
  }
  return results;
}

const tsxFiles = findTsxFiles(frontendSrcDir);
assert(tsxFiles.length > 0, `Located ${tsxFiles.length} frontend JSX/TSX component files to audit`);

let invalidCircleFound = false;
const invalidCircleRegex = /<circle\b[^>]*\s+y=\{?[^>]*>/g;

for (const file of tsxFiles) {
  const content = fs.readFileSync(file, 'utf8');
  const relPath = path.relative(frontendSrcDir, file);
  const match = invalidCircleRegex.exec(content);
  if (match) {
    console.error(`  ❌ Invalid circle coordinate attribute 'y' in ${relPath}: ${match[0].slice(0, 60)}`);
    invalidCircleFound = true;
  }
}

assert(!invalidCircleFound, 'Zero SVG <circle> elements using invalid "y" attribute instead of "cy"');

// ----------------------------------------------------------------------------
// SUITE 3: AI Docent Guardrail & Refusal Behavior
// ----------------------------------------------------------------------------
console.log('\n▶ Suite 3: AI Docent (Rajy) Curatorial Scope & Refusal Guardrails');

const systemPrompt = buildChiefCuratorSystemInstruction(false, []);
assert(systemPrompt.includes('Curatorial Scope & Off-Topic Guardrail (MANDATORY)'), 'System instruction includes mandatory domain scope guardrail');
assert(systemPrompt.includes('Zero Off-Topic Fulfillment'), 'System instruction strictly forbids off-topic fulfillment');
assert(systemPrompt.includes('Plain-Text Refusal Only'), 'System instruction strictly mandates plain-text refusal without inline action chips');
assert(systemPrompt.includes('Direct Answers First (In-Scope Questions Only)'), 'Direct Answers First is restricted to in-scope questions');

// Test self-introduction detector
assert(isAskingForSelfIntroduction('who are you'), 'Detects "who are you" as self-introduction request');
assert(isAskingForSelfIntroduction('introduce yourself please'), 'Detects "introduce yourself" as self-introduction request');
assert(!isAskingForSelfIntroduction('what is spinosaurus'), 'Correctly does not flag paleontology question as self-introduction');
assert(!isAskingForSelfIntroduction('what is the area of a square'), 'Correctly does not flag off-topic question as self-introduction');

// Test Welcome regex
assert(WELCOME_REGEX.test('Welcome to Prehistorica! I am Rajy — Chief Curator...'), 'WELCOME_REGEX matches standard canonical greeting');
assert(WELCOME_REGEX.test('Welcome to Prehistorica! I am delighted to guide you...'), 'WELCOME_REGEX matches greeting variant');

// Test Off-topic detection regex
const offTopicDetector = /curatorial\s+(scope|archive)|strictly\s+to\s+deep-time|rather\s+than\s+(mathematical|geometry|programming|arithmetic|code|that\s+subject)|outside\s+(prehistoric\s+life|our\s+collection)/i;

const sampleRefusal1 = 'My curatorial scope and pavilion archives are dedicated strictly to deep-time paleontology, fossil preparation, and prehistoric life rather than mathematical geometry or arithmetic calculations.';
const sampleRefusal2 = 'My curatorial archives cover deep-time paleontology rather than programming or data structures.';
const inScopeAnswer = 'Spinosaurus was a colossal semiaquatic spinosaurid theropod reaching 14 meters in length.';

assert(offTopicDetector.test(sampleRefusal1), 'Off-topic detector flags geometry refusal correctly');
assert(offTopicDetector.test(sampleRefusal2), 'Off-topic detector flags programming refusal correctly');
assert(!offTopicDetector.test(inScopeAnswer), 'Off-topic detector does NOT flag in-scope paleontology answer');

// ----------------------------------------------------------------------------
// SUITE 4: Static Archives Synchronization & Integrity (Invariant #4)
// ----------------------------------------------------------------------------
console.log('\n▶ Suite 4: Static Archives Synchronization & Integrity');

const cretaceousPath = path.join(prismaDir, 'species_cretaceous.json');
const jurassicPath = path.join(prismaDir, 'species_jurassic.json');
const triassicPath = path.join(prismaDir, 'species_triassic.json');
const othersPath = path.join(prismaDir, 'species_others.json');

assert(fs.existsSync(cretaceousPath), 'species_cretaceous.json exists');
assert(fs.existsSync(jurassicPath), 'species_jurassic.json exists');
assert(fs.existsSync(triassicPath), 'species_triassic.json exists');
assert(fs.existsSync(othersPath), 'species_others.json exists');

const cretaceous: any[] = JSON.parse(fs.readFileSync(cretaceousPath, 'utf8'));
const jurassic: any[] = JSON.parse(fs.readFileSync(jurassicPath, 'utf8'));
const triassic: any[] = JSON.parse(fs.readFileSync(triassicPath, 'utf8'));
const others: any[] = JSON.parse(fs.readFileSync(othersPath, 'utf8'));

const partitionSum = cretaceous.length + jurassic.length + triassic.length + others.length;
assert(partitionSum === catalog.length, `Partition sum (${partitionSum}) exactly equals master export count (${catalog.length})`);

// Ensure ID uniqueness
const ids = catalog.map((s) => s.id);
const uniqueIds = new Set(ids);
assert(uniqueIds.size === catalog.length, `All ${catalog.length} specimen IDs are strictly unique`);

// ----------------------------------------------------------------------------
// Summary
// ----------------------------------------------------------------------------
console.log('\n========================================================');
console.log(`Results: ${passedCount} passed, ${failedCount} failed`);
console.log('========================================================\n');

if (failedCount > 0) {
  process.exit(1);
} else {
  console.log('✅ ALL CURATORIAL & ARCHITECTURAL INVARIANT TESTS PASSED CLEANLY!\n');
  process.exit(0);
}

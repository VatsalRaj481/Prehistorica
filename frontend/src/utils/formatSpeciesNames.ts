export interface SpeciesNameInput {
  name: string;
  scientificName?: string | null;
}

/**
 * Formats heading and subheading for species display cards:
 * - heading (White): Genus / Common Name (e.g., "Apatosaurus", "Araripesuchus")
 * - subheading (Yellow): Full scientific name (e.g., "Apatosaurus ajax", "Araripesuchus gomesii")
 */
export function getSpeciesDisplayNames(species: SpeciesNameInput) {
  const rawName = (species.name || '').trim();
  const rawSciName = (species.scientificName || '').trim();

  let heading = rawName;
  if (rawSciName && rawName.toLowerCase() === rawSciName.toLowerCase()) {
    heading = rawName.split(' ')[0];
  } else if (!rawSciName && rawName.includes(' ')) {
    heading = rawName.split(' ')[0];
  }

  if (heading) {
    heading = heading.charAt(0).toUpperCase() + heading.slice(1);
  }

  const subheading = rawSciName || rawName;

  return {
    heading,
    subheading
  };
}

/**
 * Splits a raw `nameMeaning` string into a concise quoted translation
 * and an optional unquoted root/honoree breakdown line.
 */
export function splitEtymology(raw?: string | null): { translation: string; notes: string | null } {
  const text = (raw || '').trim();
  if (!text) return { translation: '', notes: null };

  const semiIdx = text.indexOf(';');
  const parenIdx = text.indexOf(' (');

  // Prefer splitting at an earlier parenthetical (if it's not just a year like "(1984)"),
  // otherwise split at the first semicolon.
  const isYearParen = parenIdx !== -1 && /^\s*\(\d{4}\)/.test(text.slice(parenIdx));
  if (parenIdx !== -1 && !isYearParen && (semiIdx === -1 || parenIdx < semiIdx)) {
    const translation = text.slice(0, parenIdx).trim();
    const rest = text.slice(parenIdx + 1).trim();
    let notes = rest;
    if (rest.startsWith('(')) {
      const closeIdx = rest.indexOf(')');
      if (closeIdx !== -1) {
        const inside = rest.slice(1, closeIdx).trim();
        const after = rest.slice(closeIdx + 1).replace(/^[;,\s]+/, '').trim();
        notes = [inside, after].filter(Boolean).join(' · ');
      } else {
        notes = rest.slice(1).trim();
      }
    }
    return {
      translation,
      notes: notes ? notes.replace(/;\s*/g, ' · ') : null
    };
  }

  if (semiIdx !== -1) {
    const translation = text.slice(0, semiIdx).trim();
    const notes = text.slice(semiIdx + 1).trim().replace(/;\s*/g, ' · ');
    return { translation, notes: notes || null };
  }

  return { translation: text, notes: null };
}

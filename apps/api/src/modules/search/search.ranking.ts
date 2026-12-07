export interface HighlightSegment {
  text: string;
  matched: boolean;
}

/**
 * Pure ranking score: exact (400) > prefix (300) > substring/trigram (200 * sim) > full-text (100 * tsRank)
 */
export function computeMatchRank(
  candidateText: string,
  query: string,
  trigramSimilarity = 0,
  ftsRank = 0,
): number {
  const c = candidateText.trim().toLowerCase();
  const q = query.trim().toLowerCase();
  if (!q) return 0;
  if (c === q) return 400;
  if (c.startsWith(q)) return 300;
  if (c.includes(q)) return 240;
  if (trigramSimilarity > 0) return Math.round(200 * trigramSimilarity);
  return Math.round(100 * ftsRank);
}

/**
 * Splits text into plain/matched segments for safe React rendering (no raw HTML).
 */
export function splitHighlightSegments(text: string, query: string): HighlightSegment[] {
  const q = query.trim();
  if (!q) return [{ text, matched: false }];

  const lowerText = text.toLowerCase();
  const lowerQuery = q.toLowerCase();
  const segments: HighlightSegment[] = [];
  let cursor = 0;

  while (cursor < text.length) {
    const idx = lowerText.indexOf(lowerQuery, cursor);
    if (idx === -1) {
      segments.push({ text: text.slice(cursor), matched: false });
      break;
    }
    if (idx > cursor) {
      segments.push({ text: text.slice(cursor, idx), matched: false });
    }
    segments.push({ text: text.slice(idx, idx + q.length), matched: true });
    cursor = idx + q.length;
  }

  return segments.length > 0 ? segments : [{ text, matched: false }];
}

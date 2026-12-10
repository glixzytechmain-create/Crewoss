export type BriefAction = {
  title: string;
  detail: string;
  requiresHumanConfirmation?: boolean;
};

function isDegenerate(value: string): boolean {
  const words = value.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  if (words.length < 14) return false;
  const unique = new Set(words);
  if (unique.size / words.length < 0.45) return true;
  for (let n = 6; n <= 10 && n * 2 <= words.length; n += 1) {
    const seen = new Set<string>();
    for (let i = 0; i + n <= words.length; i += 1) {
      const gram = words.slice(i, i + n).join(' ');
      if (seen.has(gram)) return true;
      seen.add(gram);
    }
  }
  return false;
}

export function sanitizeSuggestedActions(
  actions: BriefAction[] | undefined | null,
): BriefAction[] {
  if (!Array.isArray(actions)) return [];
  const clean: BriefAction[] = [];
  for (const action of actions) {
    const title = String(action?.title ?? '').replace(/\s+/g, ' ').trim();
    const detail = String(action?.detail ?? '').replace(/\s+/g, ' ').trim();
    if (!title && !detail) continue;
    if (isDegenerate(title) || isDegenerate(detail)) continue;
    clean.push({
      title: title.slice(0, 120) || 'Review operations',
      detail: detail.slice(0, 200),
      requiresHumanConfirmation: action?.requiresHumanConfirmation ?? true,
    });
    if (clean.length >= 4) break;
  }
  return clean;
}

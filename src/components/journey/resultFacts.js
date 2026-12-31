// What the result card may say: every strength shows the person's own words or
// is left out, and the main insight is about them or it is computed from them.
const bare = detail => String(detail || '').replace(/^From your (?:CV|answers): "/, '').replace(/"$/, '').replace(/^[\s\-•*]+/, '');
import { clip, joinWrapped } from '../../../lib/assist/text.js';
const promotionLine = cv => clip((joinWrapped(cv).split('\n').find(line => /\bpromot/i.test(line)) || '').replace(/^[\s\-•*]+/, ''), 220);

export function ownStrengths(summary, cvText) {
  return summary.strong
    .map(item => ({ key: item.key, label: item.label, quote: bare(item.detail) || (item.key === 'careerProgression' ? promotionLine(cvText) : '') }))
    .filter(item => item.quote);
}

export function mainInsight(notice, strengths, weak) {
  if (notice) {
    const [headline, ...rest] = String(notice).split(/(?<=[.!]["”]?)\s+/);
    return { headline, detail: rest.join(' ') };
  }
  const [strong] = strengths;
  const [gap] = weak;
  if (!strong && !gap) return null;
  return {
    headline: [strong && `Strongest so far: ${strong.label.toLowerCase()}.`, gap && `First gap: ${gap.label.toLowerCase()}.`].filter(Boolean).join(' '),
    detail: [strong && `“${strong.quote.replace(/[.\s]+$/, '')}”.`, gap?.detail && `${gap.detail.replace(/[.\s]+$/, '')}.`].filter(Boolean).join(' '),
  };
}

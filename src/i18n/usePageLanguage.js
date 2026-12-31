import { useLayoutEffect, useMemo, useState } from 'react';
import { ENGLISH, hasPack, loadPack, packNow, translatePage } from './translate.js';
import { chatWords } from './chat-language.js';

// Draws the app in the chosen language for as long as the calling screen is
// open, with what the advisor said before the language was chosen.
export function usePageLanguage(language, { userId, token, conversationId } = {}) {
  const [, setArrived] = useState(null);
  const pack = hasPack(language) ? packNow(language) : ENGLISH;
  useLayoutEffect(() => {
    if (pack || !hasPack(language)) return undefined;
    let open = true;
    // A word list that does not arrive leaves the app in English.
    loadPack(language).then(() => { if (open) setArrived(language); }).catch(() => {});
    return () => { open = false; };
  }, [language, pack]);
  const words = useMemo(() => ({ language, userId, token, conversationId }), [language, userId, token, conversationId]);
  useLayoutEffect(() => {
    if (!pack) return undefined;
    const rest = chatWords(words);
    const undo = translatePage(pack, document.body, rest);
    return () => { rest.close(); undo(); };
  }, [pack, words]);
}

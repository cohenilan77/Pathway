import { useLayoutEffect, useState } from 'react';
import { hasPack, loadPack, packNow, translatePage } from './translate.js';

// Draws the app in the chosen language for as long as the calling screen is open.
export function usePageLanguage(language) {
  const [, setArrived] = useState(null);
  const pack = packNow(language);
  useLayoutEffect(() => {
    if (pack || !hasPack(language)) return undefined;
    let open = true;
    // A word list that does not arrive leaves the app in English.
    loadPack(language).then(() => { if (open) setArrived(language); }).catch(() => {});
    return () => { open = false; };
  }, [language, pack]);
  useLayoutEffect(() => (pack ? translatePage(pack) : undefined), [pack]);
}

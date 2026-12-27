// Set by the new chat shell, so screens inside it open essays in the sheet
// instead of their own editor. Without a provider they keep their editor.
import { createContext } from 'react';

export const EssaySheetContext = createContext(null);

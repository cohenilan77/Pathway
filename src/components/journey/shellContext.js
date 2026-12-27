// Set by the new chat shell for the screens inside it. Without a provider they
// keep their own behaviour.
import { createContext } from 'react';

// Opens essays in the sheet instead of the screen's own editor.
export const EssaySheetContext = createContext(null);
// The goal, its one next action and how to take it: { goal, take }.
export const JourneyContext = createContext(null);

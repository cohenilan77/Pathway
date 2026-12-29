// Set by the new chat shell for the screens inside it. Without a provider they
// keep their own behaviour.
import { createContext, useContext } from 'react';
import { BUBBLES } from '../../lib/platformShell.js';

// Opens essays in the sheet instead of the screen's own editor.
export const EssaySheetContext = createContext(null);
// The goal, its one next action and how to take it, with each chosen school's
// colour and short name: { goal, take, colours, names }.
export const JourneyContext = createContext(null);
// The round, coloured screens. Off outside the shell and with VITE_BUBBLES=false.
export const useNewLook = () => !!useContext(JourneyContext) && BUBBLES;

// The words for where the candidate wants to study, and the request made when a
// list has no school there.
import { listMissesPlaces, spoken, statedPlaces } from './exclusions.js';

export const placesLabel = (places) => spoken(places);

export const listForPlaces = (places) => `Regenerate my school list with schools in ${placesLabel(places)} only.`;

// Only that request, on such a list, builds a new one over a saved list.
export const asksForPlaces = (message, programs, profile) => listMissesPlaces(programs, profile)
  && String(message || '').trim() === listForPlaces(statedPlaces(profile));

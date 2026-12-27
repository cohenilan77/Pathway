// The search again for a list with no school where the candidate wants to study
// runs once per list and set of countries. It is remembered apart from the saved
// data, which the browser can rewrite.
import { getStore } from './store.js';
import { asksForPlaces, placesKey, placesLabel } from './school-places.js';
import { statedPlaces } from './exclusions.js';

const storeKey = (userId) => `places-searched:${userId}`;

export const searchedMessage = (profile) => `I already searched for schools in ${placesLabel(statedPlaces(profile))} for this list. You can look at the others with “Show the others”, or tell me a different country.`;

export async function searchedBefore(userId, message, programs, profile) {
  if (!asksForPlaces(message, programs, profile)) return false;
  return ((await getStore().get(storeKey(userId))) || []).includes(placesKey(programs, statedPlaces(profile)));
}

// The list that was searched and the one it produced are both done.
export async function rememberSearch(userId, lists, profile) {
  const places = statedPlaces(profile);
  const done = (await getStore().get(storeKey(userId))) || [];
  await getStore().set(storeKey(userId), [...new Set([...done, ...lists.map(list => placesKey(list, places))])].slice(-20));
}

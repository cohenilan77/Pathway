// One switch for the platform shell. It is off: candidates use the menu and chat
// layout. Set VITE_PLATFORM_SHELL=true at build time to turn it on. Undergraduate, admin and
// consultant screens never use the shell.
export const PLATFORM_SHELL = import.meta.env?.VITE_PLATFORM_SHELL === 'true';

export const usesPlatformShell = trackKey => PLATFORM_SHELL && trackKey !== 'undergraduate';

// The improved menu and chat journey. On unless the
// build sets VITE_JOURNEY_V2=false, which gives the earlier screens back.
export const JOURNEY_V2 = import.meta.env?.VITE_JOURNEY_V2 !== 'false';

// The chat with school bubbles and work beside it. On unless the build sets
// VITE_BUBBLES=false, which gives the menu-and-column layout back.
export const BUBBLES = import.meta.env?.VITE_BUBBLES !== 'false';

// Undergraduates have it in the round, coloured look only.
export const usesNewJourney = trackKey => usesPlatformShell(trackKey)
  || (JOURNEY_V2 && !['admin', 'consultant'].includes(trackKey) && (trackKey !== 'undergraduate' || (BUBBLES && !PLATFORM_SHELL)));

// The fixed CV, work and story questions belong to graduate candidates.
export const guidesGraduates = trackKey => usesNewJourney(trackKey) && trackKey !== 'undergraduate';

// The round, coloured screens, where saved work is called Files.
export const usesBubbles = trackKey => BUBBLES && usesNewJourney(trackKey) && !usesPlatformShell(trackKey);
export const filesPlaceFor = trackKey => (usesBubbles(trackKey) ? 'Files' : 'Documents');

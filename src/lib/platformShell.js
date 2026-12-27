// One switch for the platform shell. It is off: candidates use the menu and chat
// layout. Set VITE_PLATFORM_SHELL=true at build time to turn it on. Undergraduate, admin and
// consultant screens never use the shell.
export const PLATFORM_SHELL = import.meta.env?.VITE_PLATFORM_SHELL === 'true';

export const usesPlatformShell = trackKey => PLATFORM_SHELL && trackKey !== 'undergraduate';

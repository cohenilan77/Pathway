// One switch for the platform shell. Set VITE_PLATFORM_SHELL=false at build time
// to return to the previous candidate layout. Undergraduate, admin and
// consultant screens never use the shell.
export const PLATFORM_SHELL = import.meta.env?.VITE_PLATFORM_SHELL !== 'false';

export const usesPlatformShell = trackKey => PLATFORM_SHELL && trackKey !== 'undergraduate';

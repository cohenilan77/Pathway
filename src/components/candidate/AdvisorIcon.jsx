import React from 'react';

const PATHS = {
  bell: 'M6 17V11a6 6 0 0112 0v6l2 1H4zM10 21h4',
  go: 'M5 12h14M13 6l6 6-6 6',
  ok: 'M5 13l4 4L19 7',
  pen: 'M4 20l4-1L19 8l-3-3L5 16zM13 20h7',
  send: 'M12 19V5M6 11l6-6 6 6',
  clip: 'M15 7l-7 7a2.500 2.500 0 003.500 3.500l7.500-7.500a4.500 4.500 0 00-6.400-6.400L5 11.200a6.500 6.500 0 009.200 9.200L20 14.600',
  retry: 'M20 12a8 8 0 11-2.400-5.700L20 8.500M20 3.500v5h-5',
};

export default function Icon({ name }) {
  return <svg className="pa-ic" viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[name] || PATHS.go} /></svg>;
}

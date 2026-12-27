import React from 'react';

const Svg = ({ d, size = 18 }) => <svg className="pp-icon" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true"><path d={d} /></svg>;

export const SendIcon = () => <Svg d="M12 19V5M6 11l6-6 6 6" />;
export const ClipIcon = () => <Svg d="M15 7l-7 7a2.5 2.5 0 003.5 3.5l7.5-7.5a4.5 4.5 0 00-6.4-6.4L5 11.2a6.5 6.5 0 009.2 9.2L20 14.6" />;
export const OkIcon = () => <Svg d="M5 13l4 4L19 7" />;
export const LockIcon = () => <Svg d="M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 017 0v3" size={15} />;

import React from 'react';

export function renderFormattedText(text) {
  const lines = String(text || '').split('\n')
    // Divider lines carry nothing to read; headings and table rows read as text.
    .filter(line => !/^\s*(?:-{3,}|\*{3,}|_{3,}|\|[\s:|-]+\|)\s*$/.test(line))
    .map(line => line.replace(/^\s*#{1,6}\s+(.+?)\s*#*$/, (_, heading) => `**${heading.replace(/\*/g, '')}**`)
      .replace(/^\s*\|(.+)\|\s*$/, (_, cells) => cells.split('|').map(cell => cell.trim()).filter(Boolean).join(' · ')));
  return lines.map((line, li) => {
    const bulletMatch = line.match(/^\s*[*-]\s+(.*)$/);
    const content = bulletMatch ? `• ${bulletMatch[1]}` : line;
    const parts = content.split(/(\*\*[^*]+\*\*)/g);
    return (
      <React.Fragment key={li}>
        {parts.map((part, pi) =>
          part.startsWith('**') && part.endsWith('**')
            ? <strong key={pi}>{part.slice(2, -2)}</strong>
            : part.replace(/\*/g, '')
        )}
        {li < lines.length - 1 && <br />}
      </React.Fragment>
    );
  });
}

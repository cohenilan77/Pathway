// The strategist thread in the advisor column. Loading, sending and read marks
// stay in Chat.jsx.
import React from 'react';
import { chatT, formatChatDate } from '../../lib/chatI18n.js';
import { SendIcon } from './icons.jsx';

export default function StrategistColumn({ dir, language, thread, loading, loadError, input, setInput, sending, send, onKey, endRef, parseOptions, strategist }) {
  return (
    <div className="pp-chat" dir={dir}>
      <div className="pp-log" tabIndex={0} role="region" aria-label={chatT(language, 'viewingConsultant')}>
        <p className="pp-note">{chatT(language, 'viewingConsultant')}</p>
        {loading && <p className="pp-note">{chatT(language, 'loadingMessages')}</p>}
        {!loading && loadError && <p className="pp-note pp-late" role="alert">{chatT(language, 'failedToLoadMessages')}</p>}
        {!loading && !loadError && !thread.length && (
          <>
            <p>{language === 'English' ? 'No messages yet. Write your first question.' : chatT(language, 'emptyChatState')}</p>
            <p className="pp-note">{strategist ? `Your strategist is ${strategist}.` : 'We are assigning your strategist. You will see their name here.'}</p>
          </>
        )}
        {thread.map(message => {
          const mine = message.senderRole === 'candidate';
          const parsed = mine ? null : parseOptions(message.text);
          return (
            <div key={message.id} className={mine ? 'pp-you' : 'pp-say'}>
              <bdi className="pp-bdi">{parsed ? parsed.mainText : message.text}</bdi>
              {parsed && (
                <div className="pp-acts">
                  {parsed.options.map(option => <button type="button" key={option} onClick={() => send(option)} disabled={sending}>{option}</button>)}
                </div>
              )}
              {message.sentAt && <bdi className="pp-when">{formatChatDate(message.sentAt, language)}</bdi>}
            </div>
          );
        })}
        <div ref={endRef} />
      </div>
      <form className="pp-compose" onSubmit={event => { event.preventDefault(); send(); }}>
        <input value={input} onChange={event => setInput(event.target.value)} onKeyDown={onKey} dir={dir} placeholder={chatT(language, 'writeMessageToConsultant')} aria-label={chatT(language, 'writeMessageToConsultant')} />
        <button type="submit" className="pp-send" disabled={sending || !input.trim()} aria-label={chatT(language, 'send')}><SendIcon /></button>
      </form>
    </div>
  );
}

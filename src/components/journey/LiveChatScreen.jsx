// The strategist's thread, in the same shapes as the advisor's. Loading,
// sending and read marks stay in Chat.jsx.
import React from 'react';
import { chatT, formatChatDate } from '../../lib/chatI18n.js';
import { SendIcon } from '../platform/icons.jsx';

export default function LiveChatScreen({ dir, language, thread, loading, loadError, input, setInput, sending, send, onKey, endRef, parseOptions, strategist }) {
  const words = key => (language === 'English' ? chatT(language, key).replace('consultant', 'strategist') : language === 'Spanish' ? chatT(language, key).replace('consultor', 'estratega') : chatT(language, key));
  return (
    <div className="pj-live">
      <header data-colour="lilac" dir={dir}>
        <i className="pj-face" aria-hidden="true" translate="no">{strategist ? strategist.trim().charAt(0).toUpperCase() : '?'}</i>
        <div>
          <h2>{strategist ? <span translate="no">{strategist}</span> : 'Your strategist'}</h2>
          <p>{strategist ? 'Your strategist. A real person reads this chat.' : 'We are assigning your strategist. You will see their name here.'}</p>
        </div>
      </header>
      <div className="pp-log" dir={dir} tabIndex={0} role="log" aria-label={words('viewingConsultant')}>
        {loading && <p className="pj-page-note">{chatT(language, 'loadingMessages')}</p>}
        {!loading && loadError && <p className="pj-page-note" role="alert">{chatT(language, 'failedToLoadMessages')}</p>}
        {!loading && !loadError && !thread.length && <div className="pp-say"><p>{language === 'English' ? 'No messages yet. Write your first question.' : chatT(language, 'emptyChatState')}</p></div>}
        {thread.map((message) => {
          const mine = message.senderRole === 'candidate';
          const parsed = mine ? null : parseOptions(message.text);
          const when = message.sentAt && <bdi className="pj-when">{formatChatDate(message.sentAt, language)}</bdi>;
          const said = <bdi className="pj-said" translate="no">{parsed ? parsed.mainText : message.text}</bdi>;
          return mine ? <div key={message.id} className="pp-you">{said}{when}</div> : (
            <div key={message.id} className="pp-say">
              <p>{said}{when}</p>
              {parsed && <div className="pp-acts">{parsed.options.map(option => <button type="button" key={option} disabled={sending} onClick={() => send(option)}>{option}</button>)}</div>}
            </div>
          );
        })}
        <div ref={endRef} />
      </div>
      <form className="pj-compose pj-line" dir={dir} onSubmit={(event) => { event.preventDefault(); send(); }}>
        <input value={input} onChange={event => setInput(event.target.value)} onKeyDown={onKey} dir={dir} placeholder={words('writeMessageToConsultant')} aria-label={words('writeMessageToConsultant')} />
        <button type="submit" className="pj-send" disabled={sending || !input.trim()} aria-label={chatT(language, 'send')}><SendIcon /></button>
      </form>
    </div>
  );
}

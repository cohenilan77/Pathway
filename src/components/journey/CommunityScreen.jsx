// The community: one room for each school, the people in it and private chats.
// Loading, sending and connecting stay in Community.jsx.
import React, { useContext, useEffect, useRef, useState } from 'react';
import { SCHOOL_COLOURS } from '../../../lib/school-progress.js';
import { SendIcon } from '../platform/icons.jsx';
import { JourneyContext } from './shellContext.js';

const STARTERS = ['Which round are you applying in?', 'Has anyone visited the campus?', 'How are you preparing for the interview?'];
const initialsOf = (name = '') => {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  return parts.length ? `${parts[0][0]}${parts.length > 1 ? parts.at(-1)[0] : ''}`.toUpperCase() : '?';
};
const colourOf = id => SCHOOL_COLOURS[[...String(id)].reduce((sum, char) => sum + char.charCodeAt(0), 0) % SCHOOL_COLOURS.length];
const Face = ({ id, text }) => <i className="pj-face" data-colour={colourOf(id)} aria-hidden="true" translate="no">{text}</i>;
const people = n => (n ? `${n} ${n === 1 ? 'person' : 'people'} in the community` : 'You are the first one here');

export default function CommunityScreen({ groups, personalChats, group, messages, members, connections, sending, currentUser, onSelect, onSend, onMessage, onConnect, setCandTab, career }) {
  const { colours = {}, names = {} } = useContext(JourneyContext) || {};
  const [text, setText] = useState('');
  const [showPeople, setShowPeople] = useState(false);
  const log = useRef(null);
  const input = useRef(null);
  const rooms = useRef(null);
  const room = group?.id;
  const direct = group?.type === 'personal';
  const roomNow = useRef(room);
  roomNow.current = room;

  // Only a new message or another room moves the thread, never a refresh.
  useEffect(() => { if (log.current) log.current.scrollTop = log.current.scrollHeight; }, [messages.length, room]);
  // Words not yet sent are kept for each room, also through a new sign-in.
  const draftKey = id => `pj_draft_${currentUser?.id}_${id}`;
  const write = (value) => {
    setText(value);
    if (value) sessionStorage.setItem(draftKey(room), value); else sessionStorage.removeItem(draftKey(room));
  };
  useEffect(() => {
    setText((room && sessionStorage.getItem(draftKey(room))) || '');
    setShowPeople(false);
    // On a phone the rooms are a row that scrolls: keep the open one in sight.
    rooms.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [room]);

  const send = async (event) => {
    event.preventDefault();
    const words = text.trim();
    if (!words || sending || !room) return;
    write('');
    // Give the words back if they did not go, unless another room is open now.
    if (!(await onSend(room, words)) && roomNow.current === room) write(words);
  };
  const colourFor = (item, index) => colours[item.name] || SCHOOL_COLOURS[index % SCHOOL_COLOURS.length];

  const noRooms = !groups.length && !personalChats.length;
  // A career direction has no schools, so none are asked for.
  const chooseSchools = career ? (
    <section className="pj-empty" data-colour="lime">
      <h2>No conversations yet</h2>
      <p>Private chats with people you connect with show here.</p>
      <button type="button" className="pj-btn pj-primary" onClick={() => setCandTab('advisor')}>Go to your advisor</button>
    </section>
  ) : (
    <section className="pj-empty" data-colour="lime">
      <h2>Choose your schools first</h2>
      <p>Each school you choose has a room here, with others applying to it.</p>
      <button type="button" className="pj-btn pj-primary" onClick={() => setCandTab('advisor')}>Go to your advisor</button>
    </section>
  );
  if (noRooms && !members.length) return <div className="pj-page">{chooseSchools}</div>;
  const roomColour = direct ? colourOf(group.memberId) : colourFor(group || {}, Math.max(0, groups.findIndex(item => item.id === room)));
  return (
    <div className="pj-rooms" data-none={noRooms || undefined} data-people={showPeople || !group || undefined} data-alone={!members.length || undefined}>
      {!noRooms && <nav className="pj-room-list" ref={rooms} aria-label="Rooms">
        {groups.map((item, index) => (
          <button type="button" key={item.id} data-colour={colourFor(item, index)} aria-current={item.id === room ? 'true' : undefined} title={item.name} onClick={() => { onSelect(item.id); setShowPeople(false); }}>
            <i className="pj-face" aria-hidden="true" translate="no">{initialsOf(names[item.name] || item.name).slice(0, 1)}</i><b translate="no">{names[item.name] || item.name}</b>
          </button>
        ))}
        {personalChats.map(chat => (
          <button type="button" key={chat.id} data-colour={colourOf(chat.memberId)} aria-current={chat.id === room ? 'true' : undefined} data-unread={chat.unread || undefined} onClick={() => { onSelect(chat.id); setShowPeople(false); }}>
            <i className="pj-face" aria-hidden="true" translate="no">{chat.initials}</i><span><b translate="no">{chat.name}</b><small>{chat.unread ? 'New message' : 'Private'}</small></span>
          </button>
        ))}
      </nav>}

      {noRooms ? chooseSchools : <section className="pj-room" data-colour={roomColour} aria-label={group?.name}>
        {group ? (
          <>
            <header>
              <div><h2 translate="no">{group.name}</h2><p>{direct ? 'Private conversation' : people(members.length)}</p></div>
              {members.length > 0 && <button type="button" className="pj-btn pj-people-open" aria-expanded={showPeople} onClick={() => setShowPeople(value => !value)}>{showPeople ? 'Chat' : 'People'}</button>}
            </header>
            <div className="pj-room-log" ref={log} tabIndex={0} role="log" aria-label="Messages">
              {!messages.length && (
                <div className="pj-empty">
                  <h2>{direct ? 'Say hello' : 'Start the conversation'}</h2>
                  <p>{direct ? 'Only the two of you can read this chat.' : 'Ask something you would like to know from others applying here.'}</p>
                  {!direct && <div className="pj-starters">{STARTERS.map(line => <button type="button" key={line} onClick={(event) => { write(event.currentTarget.textContent); input.current?.focus(); }}>{line}</button>)}</div>}
                </div>
              )}
              {messages.map((message) => {
                const mine = String(message.userId) === String(currentUser?.id);
                return (
                  <div key={message.id} className="pj-msg" data-mine={mine || undefined}>
                    {!mine && <Face id={message.userId} text={initialsOf(message.userName || 'User')} />}
                    <div>
                      <small>{!mine && <b translate="no">{message.userName || 'User'}</b>}<time>{new Date(message.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time></small>
                      <p translate="no" dir="auto">{message.text}</p>
                    </div>
                  </div>
                );
              })}
            </div>
            <form className="pj-compose pj-line" onSubmit={send}>
              <input ref={input} value={text} onChange={event => write(event.target.value)} placeholder="Write a message" aria-label="Write a message" />
              <button type="submit" className="pj-send" disabled={sending || !text.trim()} aria-label="Send message"><SendIcon /></button>
            </form>
          </>
        ) : <div className="pj-empty"><h2>Choose a conversation</h2><p>Pick a school, or message someone.</p></div>}
      </section>}

      {members.length > 0 && (
        <aside className="pj-people" aria-label="People">
          <h2>People</h2>
          <ul>
            {members.map((member) => {
              const key = String(member.id);
              const partner = connections.partners.includes(key);
              const invited = !partner && connections.received.includes(key);
              const asked = !partner && !invited && connections.sent.includes(key);
              const link = partner ? 'Connected' : invited ? 'Accept' : asked ? 'Asked' : 'Connect';
              const initials = member.initials || initialsOf(member.name);
              return (
                <li key={member.id}>
                  <Face id={member.id} text={initials} />
                  <span><b translate="no">{initials}</b>{member.residency && <small translate="no">{member.residency}</small>}</span>
                  <div>
                    <button type="button" aria-label={`Message ${initials}`} disabled={sending} data-later={!connections.canMessage.includes(key) || undefined} onClick={() => { onMessage(member.id); setShowPeople(false); }}>Message</button>
                    <button type="button" aria-label={`${link}: ${initials}`} aria-pressed={partner || asked} onClick={() => onConnect(member.id)}>{link}</button>
                  </div>
                </li>
              );
            })}
          </ul>
        </aside>
      )}
    </div>
  );
}

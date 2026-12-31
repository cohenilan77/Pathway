import { useEffect, useRef } from 'react';
import { NEW_SESSION } from '../lib/new-session.js';
import './new-session.css';

export default function NewSessionDialog({ used, onCancel, onConfirm }) {
  const dialog = useRef(null);
  const safe = useRef(null);
  useEffect(() => { dialog.current?.showModal(); safe.current?.focus(); }, []);
  return (
    <dialog ref={dialog} className="pw-sure" aria-labelledby="pw-sure-title" aria-describedby="pw-sure-text"
      onCancel={(event) => { event.preventDefault(); onCancel(); }} onClick={event => event.target === dialog.current && onCancel()}>
      <div>
        <h2 id="pw-sure-title">{NEW_SESSION.title}</h2>
        <div id="pw-sure-text">
          <p>{NEW_SESSION.text}</p>
          <p>{NEW_SESSION.stays}</p>
          {used && <p>{NEW_SESSION.used}</p>}
        </div>
        <div className="pw-sure-row">
          <button type="button" ref={safe} onClick={onCancel}>{NEW_SESSION.cancel}</button>
          <button type="button" className="pw-sure-delete" onClick={onConfirm}>{NEW_SESSION.confirm}</button>
        </div>
      </div>
    </dialog>
  );
}

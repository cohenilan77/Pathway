// The application story in the Workspace: the same card, always at hand.
import React from 'react';
import { changeStoryText, CONFIRM_STORY, storyView } from '../../../lib/story-card.js';
import StoryCard from './StoryCard.jsx';
import { useNewLook } from './shellContext.js';

// A story changed by hand in the Workspace is shown in the student's words.
export const savedStory = ({ strategy, profile, narrativeText }) =>
  storyView(strategy, { profile, pitch: strategy?.confirmationStatus === 'confirmed' ? narrativeText : '' });

export default function StoryPage(props) {
  const { busy, send, setInput, setCandTab } = props;
  const newLook = useNewLook();
  const view = savedStory(props);
  if (!view) {
    return newLook ? (
      <div className="pj-page">
        <section className="pj-empty" data-colour="lilac">
          <h2>Your story starts with your advisor</h2>
          <p>Answer a few questions there. Your CV and essays will then follow one clear story.</p>
          <button type="button" className="pj-btn pj-primary" onClick={() => setCandTab('advisor')}>Go to your advisor</button>
        </section>
      </div>
    ) : null;
  }
  const change = () => { setCandTab('advisor'); setInput(changeStoryText(props.language)); setTimeout(() => document.getElementById('pp-input')?.focus(), 80); };
  const confirm = () => { setCandTab('advisor'); send(CONFIRM_STORY, { action: 'confirm_strategy' }); };
  return (
    <div className="pj-story-page">
      <StoryCard view={view} busy={busy} onConfirm={confirm} onChange={change} />
      {view.confirmed && <div className="pj-row"><button type="button" className="pj-btn" onClick={change}>Change something</button></div>}
    </div>
  );
}

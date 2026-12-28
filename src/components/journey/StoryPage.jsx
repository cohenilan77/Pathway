// The application story in the Workspace: the same card, always at hand.
import React from 'react';
import { changeStoryText, CONFIRM_STORY, storyView } from '../../../lib/story-card.js';
import StoryCard from './StoryCard.jsx';

// A story changed by hand in the Workspace is shown in the student's words.
export const savedStory = ({ strategy, profile, narrativeText }) =>
  storyView(strategy, { profile, pitch: strategy?.confirmationStatus === 'confirmed' ? narrativeText : '' });

export default function StoryPage(props) {
  const { busy, send, setInput, setCandTab } = props;
  const view = savedStory(props);
  if (!view) return null;
  const change = () => { setCandTab('advisor'); setInput(changeStoryText(props.language)); setTimeout(() => document.getElementById('pp-input')?.focus(), 80); };
  const confirm = () => { setCandTab('advisor'); send(CONFIRM_STORY, { action: 'confirm_strategy' }); };
  return (
    <div className="pj-story-page">
      <StoryCard view={view} busy={busy} onConfirm={confirm} onChange={change} />
      {view.confirmed && <div className="pj-row"><button type="button" className="pj-btn" onClick={change}>Change something</button></div>}
    </div>
  );
}

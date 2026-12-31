import React from 'react';
import Chat from './Chat.jsx';
import PlanCards from './PlanCards.jsx';

// Undergraduate "Live Chat" tab: the shared Chat thread, with the same plan
// comparison as Settings below it.
export default function LiveChatHub(props) {
  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
      <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
        <Chat {...props} />
      </div>
      {props.plan !== 'ai_strategy' && (
        <div className="pw-livechat-packages" style={{ padding: '18px 28px 28px', borderTop: '1px solid #dbe4f7', flexShrink: 0 }}>
          <PlanCards profile={props.profile} plan={props.plan} setShowContactModal={props.setShowContactModal} planRequest={props.planRequest} instantPlans={props.instantPlans} />
        </div>
      )}
    </div>
  );
}

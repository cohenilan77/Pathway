// Plans, what they are applying for and their own details. Saving stays in
// Settings.jsx.
import React from 'react';
import PlanCards from '../candidate/PlanCards.jsx';
import { OkIcon } from '../platform/icons.jsx';

const Field = ({ label, ...input }) => <label className="pj-field"><span>{label}</span><input {...input} /></label>;

export default function SettingsScreen({ categories, category, onCategory, plan, planRequest, instantPlans, setShowContactModal, form, setForm, details, setDetails, email, saving, onSave, onUnlock, passwords, setPasswords, savingPassword, onPassword, onNew, onSignOut, mustConfirm, extras, profile }) {
  const typed = (set, key) => event => set(prev => ({ ...prev, [key]: event.target.value }));
  const about = (
    <section className="pj-panel" aria-labelledby="pj-about">
      <h2 id="pj-about">About you</h2>
      <p>Only used to make your advice fit you.</p>
      <div className="pj-fields">
        <Field label="Full name" value={details.name || ''} onChange={typed(setDetails, 'name')} autoComplete="name" />
        <Field label="Email" value={email} disabled />
        <Field label="Country of residence" value={details.country || ''} onChange={typed(setDetails, 'country')} placeholder="e.g. United States" autoComplete="country-name" />
        <Field label="Age" type="number" inputMode="numeric" value={details.age || ''} onChange={typed(setDetails, 'age')} placeholder="e.g. 27" />
        <Field label="Phone number" type="tel" value={details.phone || ''} onChange={typed(setDetails, 'phone')} placeholder="Optional" autoComplete="tel" />
        <Field label="LinkedIn" value={details.linkedin || ''} onChange={typed(setDetails, 'linkedin')} placeholder="Optional" />
      </div>
    </section>
  );
  if (mustConfirm) {
    return (
      <div className="pj-page pj-settings">
        <section className="pj-empty" data-colour="lilac"><h2>Check your details to start</h2><p>We ask this once after you sign in with Google or Outlook. Name, country and age are needed.</p></section>
        {about}
        <div className="pj-row"><button type="button" className="pj-btn pj-primary" disabled={saving} onClick={onUnlock}>{saving ? 'Saving…' : 'Save and start'}</button></div>
      </div>
    );
  }
  return (
    <div className="pj-page pj-settings">
      <section aria-labelledby="pj-plans"><h2 id="pj-plans">Plans</h2><PlanCards profile={profile} plan={plan} setShowContactModal={setShowContactModal} planRequest={planRequest} instantPlans={instantPlans} /></section>
      <section aria-labelledby="pj-kind">
        <h2 id="pj-kind">What are you applying for?</h2>
        <div className="pj-kinds" role="group" aria-labelledby="pj-kind">
          {categories.map(item => (
            <button type="button" key={item.key} aria-pressed={category === item.key} onClick={() => { if (category !== item.key) onCategory(item.key); }}>
              <b>{item.label}</b><small>{item.desc}</small>{category === item.key && <OkIcon />}
            </button>
          ))}
        </div>
      </section>
      <div className="pj-pair">
        {about}
        <section className="pj-panel" aria-labelledby="pj-profile">
          <h2 id="pj-profile">Your profile</h2>
          <p>Filled in from your chat. What you change here is what your advisor uses.</p>
          <div className="pj-fields">
            <Field label="Degree you want" value={form.degree} onChange={typed(setForm, 'degree')} placeholder="MBA, MSc, PhD" />
            <Field label="GPA" value={form.gpa} onChange={typed(setForm, 'gpa')} placeholder="e.g. 3.7" />
            <Field label="Test score" value={form.gmat} onChange={typed(setForm, 'gmat')} placeholder="e.g. GRE 320" />
          </div>
        </section>
        <button type="button" className="pj-btn pj-primary" disabled={saving} onClick={onSave}>{saving ? 'Saving…' : 'Save changes'}</button>
      </div>
      <details className="pj-panel">
        <summary>Change your password</summary>
        <p>Changing your password signs you out on every other device.</p>
        <form onSubmit={(event) => { event.preventDefault(); onPassword(); }}>
          <div className="pj-fields">
            <Field label="Current password" type="password" autoComplete="current-password" value={passwords.currentPassword} onChange={typed(setPasswords, 'currentPassword')} />
            <Field label="New password" type="password" autoComplete="new-password" value={passwords.newPassword} onChange={typed(setPasswords, 'newPassword')} />
            <Field label="New password again" type="password" autoComplete="new-password" value={passwords.confirmPassword} onChange={typed(setPasswords, 'confirmPassword')} />
          </div>
          <button type="submit" className="pj-btn pj-primary" disabled={savingPassword}>{savingPassword ? 'Saving…' : 'Change password'}</button>
        </form>
      </details>
      {extras}
      <div className="pj-row pj-settings-end">
        <button type="button" className="pj-btn" onClick={() => onSignOut()}>Sign out</button>
        <button type="button" className="pj-link" onClick={() => onNew()}>New session</button>
      </div>
    </div>
  );
}

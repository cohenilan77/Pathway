// What the tracker's tick and reminder buttons save.
import { addReminder, completeReminder, findReminder } from '../../lib/reminders.js';

export function stepActions({ reminders, setReminders, setCompletedTasks, setUndergradTaskStatus }) {
  const setTaskDone = (source, ref, done) => {
    if (source === 'engine') setUndergradTaskStatus?.(ref, done ? 'done' : 'todo');
    else setCompletedTasks?.(prev => ({ ...(prev || {}), [ref]: done }));
  };
  return {
    setTaskDone,
    toggleStep: (step) => {
      setTaskDone(step.source, step.ref, !step.done);
      const linked = findReminder(reminders, 'task', step.ref);
      if (!step.done && linked) setReminders(items => completeReminder(items, linked.id));
    },
    remindStep: (step, dueAt) => setReminders(items => addReminder(items, { title: step.title, kind: step.kind, ref: step.ref || step.id, dueAt })),
  };
}

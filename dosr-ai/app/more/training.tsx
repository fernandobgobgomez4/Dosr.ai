// Lifts — its own wedge on the More wheel (11-05): your training, pulled out of
// Progress. Same screen as Progress's old Lifts tab (this week, tracked lifts,
// sessions, log a lift); Alex's Lift Planner lands here. Route is `training`
// because /more/lifts is already the tracked-lifts list it links to.
import React from 'react';
import { ProgressScreen } from './progress';
import { PartScope } from '../../lib/ThemeContext';

export default function TrainingScreen() {
  // The Lifts page wears lift red (E20: the domain owns its colour).
  return (
    <PartScope part="lift">
      <ProgressScreen />
    </PartScope>
  );
}

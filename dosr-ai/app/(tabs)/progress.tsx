// The Progress tab (11-05 wheel rework: Progress moved off the More wheel into
// Profile's tab slot). Body for now: weight and photos. Lifts have their own
// wedge on the wheel (app/more/training.tsx). The Progress rework replaces this.
import React from 'react';
import { ProgressScreen } from '../more/progress';

export default function ProgressTab() {
  return <ProgressScreen mode="tab" />;
}

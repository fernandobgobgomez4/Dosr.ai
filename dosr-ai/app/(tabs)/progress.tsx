// The Progress tab (v2, 11-05): the shutter home. Six parts of your health
// scored from what you log (lib/progress/score.ts), with section pages, the
// stack timeline, photos and a share card behind it. The old body/photos
// screen still lives at app/more/progress.tsx for the Lifts wedge.
import React from 'react';
import { ProgressHome } from '../../components/progress/ProgressHome';

export default function ProgressTab() {
  return <ProgressHome />;
}

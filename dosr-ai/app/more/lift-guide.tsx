// /more/lift-guide?id=<exerciseId> — a lift's page as its own route, for the
// ways in from outside the Library (onboarding). The Library itself keeps one
// LiftGuideView mounted instead, so its 3D player boots once (11-02).
import React from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { LiftGuideView } from '../../components/lifts/LiftGuideView';

export default function LiftGuideScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  return <LiftGuideView id={id} onBack={() => router.back()} backLabel="Back" />;
}

// The Cycle page folded into Stacks (11-08): each stack card now carries its
// own cycle timeline, and the cycle editor opens from the card. This route
// stays so any old link (or a cached wheel) still lands somewhere useful.
import { Redirect } from 'expo-router';

export default function CycleRedirect() {
  return <Redirect href="/more/stacks" />;
}

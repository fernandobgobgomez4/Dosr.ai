// The old water settings page. The Water page's own sheet has every control (12-26), so an old link
// lands there.
import { Redirect } from 'expo-router';

export default function WaterSettingsRedirect() {
  return <Redirect href="/more/water" />;
}

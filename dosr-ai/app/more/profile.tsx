// The You page and Settings are one page since build 55 (Fernando 12-26). This route stays so an old
// link (an invite, a saved notification) still lands on it.
import { Redirect } from 'expo-router';

export default function ProfileRedirect() {
  return <Redirect href="/more/settings" />;
}

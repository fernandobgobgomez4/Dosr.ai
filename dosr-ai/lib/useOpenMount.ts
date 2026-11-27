// Mount a root sheet only while it's open (C4 #24). The paywall sheets and the Pro welcome
// live at the root for the whole session; closed, RN's Modal skips their children but their
// own bodies (app data, site maps, rotation plans) still re-ran on every log. The shell
// renders the sheet while `visible`, and for `lingerMs` after it closes so the Modal's
// slide-out still plays, then unmounts it.
import { useEffect, useState } from 'react';

export function useOpenMount(visible: boolean, lingerMs = 600): boolean {
  const [lingering, setLingering] = useState(false);
  useEffect(() => {
    if (visible) {
      setLingering(true);
      return;
    }
    const t = setTimeout(() => setLingering(false), lingerMs);
    return () => clearTimeout(t);
  }, [visible, lingerMs]);
  return visible || lingering;
}

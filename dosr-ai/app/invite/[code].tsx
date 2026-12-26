// Invite link (11-08): dosrai://invite/K7QM2P. Holds the friend's code on the
// device and moves on: signed out → sign-up (the code field is open and
// filled), signed in → Settings (the Invite card's "friend's code" field is filled,
// if the account is still in its first 3 days). The server decides whether the
// code counts; this screen only carries it.
import { useEffect } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSession } from '../../lib/SessionContext';
import { normalizeInviteCode, setPendingInviteCode } from '../../lib/referrals';
import { warmReferralStatus } from '../../components/InviteCard';

export default function InviteLink() {
  const { code } = useLocalSearchParams<{ code?: string }>();
  const router = useRouter();
  const { session, loaded } = useSession();

  useEffect(() => {
    if (!loaded) return;
    const c = normalizeInviteCode(typeof code === 'string' ? code : null);
    (async () => {
      if (c) await setPendingInviteCode(c);
      if (session) warmReferralStatus();
      router.replace((session ? '/more/settings' : '/sign-up') as never);
    })();
  }, [code, loaded, session, router]);

  return null;
}

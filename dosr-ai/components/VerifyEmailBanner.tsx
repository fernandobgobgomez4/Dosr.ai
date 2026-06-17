// Verify-email banner — shown on Home only while the signed-in user's email
// is unconfirmed. Dismissible (hides for this session) and auto-clears the
// moment the email becomes verified, since `emailConfirmed` is derived live
// from the Supabase session (SessionContext refreshes on app foreground).
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useTheme } from '../lib/ThemeContext';
import { fonts } from '../lib/theme';
import { haptic } from '../lib/haptics';
import { supabase } from '../lib/supabase';
import { useSession } from '../lib/SessionContext';
import { Icon } from './Icon';

const AMBER = '#fbbf24';

export function VerifyEmailBanner() {
  const { colors } = useTheme();
  const { session, emailConfirmed } = useSession();
  const [dismissed, setDismissed] = useState(false);
  const [resendState, setResendState] = useState<'idle' | 'sending' | 'sent'>('idle');

  const email = session?.user?.email ?? '';

  // Only for a signed-in user with an unconfirmed email who hasn't dismissed.
  if (!session || !email || emailConfirmed || dismissed) return null;

  const resend = async () => {
    if (resendState !== 'idle') return;
    haptic('light');
    setResendState('sending');
    const { error } = await supabase.auth.resend({ type: 'signup', email });
    if (error) {
      haptic('error');
      setResendState('idle');
      return;
    }
    haptic('success');
    setResendState('sent');
  };

  return (
    <View
      style={{
        backgroundColor: 'rgba(251,191,36,0.10)',
        borderWidth: 1,
        borderColor: 'rgba(251,191,36,0.32)',
        borderRadius: 12,
        paddingVertical: 11,
        paddingHorizontal: 12,
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 10,
      }}
    >
      <View style={{ marginTop: 1 }}>
        <Icon name="warn" size={15} color={AMBER} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text
          style={{
            fontSize: 12.5,
            fontWeight: '700',
            color: colors.white,
            fontFamily: fonts.bold,
            letterSpacing: -0.13,
          }}
        >
          Verify your email
        </Text>
        <Text
          style={{
            fontSize: 11,
            color: colors.mutedHi,
            fontFamily: fonts.regular,
            marginTop: 2,
            lineHeight: 15.5,
          }}
        >
          We sent a link to {email}. Tap it to confirm your account.
        </Text>
        <Pressable
          onPress={resend}
          disabled={resendState !== 'idle'}
          hitSlop={12}
          style={{ marginTop: 6, alignSelf: 'flex-start', paddingVertical: 8 }}
        >
          <Text
            style={{
              fontSize: 11,
              fontWeight: '700',
              fontFamily: fonts.bold,
              color: resendState === 'sent' ? colors.em : AMBER,
              letterSpacing: -0.05,
            }}
          >
            {resendState === 'sending'
              ? 'Sending…'
              : resendState === 'sent'
                ? 'Email sent ✓'
                : 'Resend email'}
          </Text>
        </Pressable>
      </View>
      <Pressable
        onPress={() => {
          haptic('tick');
          setDismissed(true);
        }}
        hitSlop={6}
        style={{
          width: 36,
          height: 36,
          alignItems: 'center',
          justifyContent: 'center',
          marginTop: -6,
          marginRight: -6,
        }}
      >
        <Icon name="x" size={14} color={colors.muted} />
      </Pressable>
    </View>
  );
}

// Creator avatar — solid color tile with initials. Shared by the Social tab
// (discover/messages/profile sheet) and the DM thread page.
import React from 'react';
import { Text, View } from 'react-native';
import { fonts } from '../lib/theme';
import type { Creator } from '../lib/creators';

export function Avatar({ creator, size, radius }: { creator: Creator; size: number; radius: number }) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        backgroundColor: creator.color,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ fontSize: size * 0.3, fontWeight: '800', color: '#000', fontFamily: fonts.extrabold }}>
        {creator.initials}
      </Text>
    </View>
  );
}

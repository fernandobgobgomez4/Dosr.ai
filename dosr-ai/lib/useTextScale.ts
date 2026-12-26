// How much bigger the phone's text setting makes our capped text (1 to TEXT_SCALE_CAP), for the few places
// where a drawing has to make room for the words above it.
import { useWindowDimensions } from 'react-native';
import { TEXT_SCALE_CAP } from './theme';

export function useTextScale(): number {
  const { fontScale } = useWindowDimensions();
  return Math.min(Math.max(1, fontScale || 1), TEXT_SCALE_CAP);
}

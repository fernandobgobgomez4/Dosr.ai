// Icon set — the web build's custom inline-SVG `Ic` component ported to
// react-native-svg. Same ~51 outline icons + 20 filled variants, same names.
// `currentColor` doesn't exist in RN, so the color is passed explicitly and
// inherited by children via the wrapping <G>.
import React from 'react';
import Svg, { Circle, G, Line, Path, Polygon, Polyline, Rect } from 'react-native-svg';
import { livePalette } from '../lib/theme';

type Builder = (c: string) => React.ReactNode;

const OUTLINE = {
  // Closed paths (z-terminated) need an explicit fill="none" — react-native-svg
  // doesn't reliably inherit fill="none" from the wrapping <G> on Android, so
  // without this the home shape silhouettes as a black house.
  home: () => (
    <Path
      d="M3 10.5L12 3l9 7.5V20a1.5 1.5 0 01-1.5 1.5h-4V14h-7v7.5h-4A1.5 1.5 0 013 20v-9.5z"
      fill="none"
    />
  ),
  cal: () => (
    <>
      <Rect x={3} y={4} width={18} height={18} rx={2.5} />
      <Line x1={3} y1={10} x2={21} y2={10} />
      <Line x1={8} y1={2} x2={8} y2={6} />
      <Line x1={16} y1={2} x2={16} y2={6} />
    </>
  ),
  calc: (c: string) => (
    <>
      <Rect x={4} y={2} width={16} height={20} rx={2.5} />
      <Line x1={8} y1={7} x2={16} y2={7} />
      <Circle cx={8.5} cy={12} r={0.9} fill={c} />
      <Circle cx={12} cy={12} r={0.9} fill={c} />
      <Circle cx={15.5} cy={12} r={0.9} fill={c} />
      <Circle cx={8.5} cy={16.5} r={0.9} fill={c} />
      <Circle cx={12} cy={16.5} r={0.9} fill={c} />
      <Circle cx={15.5} cy={16.5} r={0.9} fill={c} />
    </>
  ),
  lib: () => (
    <>
      <Path d="M4 19.5A2.5 2.5 0 016.5 17H20" fill="none" />
      <Path d="M6.5 2H20v20H6.5A2.5 2.5 0 014 19.5v-15A2.5 2.5 0 016.5 2z" fill="none" />
    </>
  ),
  user: () => (
    <>
      <Path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2" fill="none" />
      <Circle cx={12} cy={7} r={4} fill="none" />
    </>
  ),
  warn: () => (
    <>
      <Path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
      <Line x1={12} y1={9} x2={12} y2={13} />
      <Line x1={12} y1={17} x2={12.01} y2={17} strokeWidth={2.5} strokeLinecap="round" />
    </>
  ),
  check: () => <Polyline points="20 6 9 17 4 12" />,
  chevR: () => <Polyline points="9 18 15 12 9 6" />,
  chevL: () => <Polyline points="15 18 9 12 15 6" />,
  chevD: () => <Polyline points="6 9 12 15 18 9" />,
  chevU: () => <Polyline points="6 15 12 9 18 15" />,
  lock: () => (
    <>
      <Rect x={5} y={11} width={14} height={10} rx={2} />
      <Path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </>
  ),
  search: () => (
    <>
      <Circle cx={11} cy={11} r={8} />
      <Line x1={21} y1={21} x2={16.65} y2={16.65} />
    </>
  ),
  x: () => (
    <>
      <Line x1={18} y1={6} x2={6} y2={18} />
      <Line x1={6} y1={6} x2={18} y2={18} />
    </>
  ),
  gear: () => (
    <>
      <Circle cx={12} cy={12} r={3} fill="none" />
      <Path fill="none" d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-2 2 2 2 0 01-2-2v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83 0 2 2 0 010-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 01-2-2 2 2 0 012-2h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 010-2.83 2 2 0 012.83 0l.06.06a1.65 1.65 0 001.82.33H9a1.65 1.65 0 001-1.51V3a2 2 0 012-2 2 2 0 012 2v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 0 2 2 0 010 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9a1.65 1.65 0 001.51 1H21a2 2 0 012 2 2 2 0 01-2 2h-.09a1.65 1.65 0 00-1.51 1z" />
    </>
  ),
  bell: () => (
    <>
      <Path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9" />
      <Path d="M13.73 21a2 2 0 01-3.46 0" />
    </>
  ),
  flame: () => (
    <Path d="M8.5 14.5A2.5 2.5 0 0011 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 11-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 002.5 2.5z" />
  ),
  plus: () => (
    <>
      <Line x1={12} y1={5} x2={12} y2={19} />
      <Line x1={5} y1={12} x2={19} y2={12} />
    </>
  ),
  shield: () => <Path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />,
  spark: () => <Path d="M12 3l1.5 4.5L18 9l-4.5 1.5L12 15l-1.5-4.5L6 9l4.5-1.5L12 3z" />,
  trend: () => (
    <>
      <Polyline points="3 17 9 11 13 15 21 7" />
      <Polyline points="14 7 21 7 21 14" />
    </>
  ),
  // Filter (D28): three centred lines, shortest at the bottom (a funnel read as lines).
  filter: () => (
    <>
      <Line x1={4} y1={7} x2={20} y2={7} />
      <Line x1={7} y1={12} x2={17} y2={12} />
      <Line x1={10} y1={17} x2={14} y2={17} />
    </>
  ),
  menu: () => (
    <>
      <Line x1={4} y1={7} x2={20} y2={7} />
      <Line x1={4} y1={12} x2={20} y2={12} />
      <Line x1={4} y1={17} x2={14} y2={17} />
    </>
  ),
  edit: () => (
    <>
      <Path d="M12 20h9" />
      <Path d="M16.5 3.5a2.121 2.121 0 013 3L7 19l-4 1 1-4z" />
    </>
  ),
  face: (c: string) => (
    <>
      <Circle cx={12} cy={12} r={9} />
      <Circle cx={9} cy={10.5} r={0.9} fill={c} stroke="none" />
      <Circle cx={15} cy={10.5} r={0.9} fill={c} stroke="none" />
      <Path d="M9 14.5 Q12 16.5 15 14.5" />
    </>
  ),
  flask: () => (
    <>
      <Path d="M9 3h6" />
      <Path d="M10 3v6.5L4.5 18a2 2 0 001.7 3h11.6a2 2 0 001.7-3L14 9.5V3" />
      <Line x1={7} y1={14} x2={17} y2={14} />
    </>
  ),
  droplet: () => <Path d="M12 2.5s-6 7-6 11.5a6 6 0 0012 0c0-4.5-6-11.5-6-11.5z" />,
  vial: () => (
    <>
      <Path d="M16 2H8" />
      <Path d="M9 2v15a3 3 0 006 0V2" />
      <Line x1={9} y1={9} x2={15} y2={9} />
    </>
  ),
  pill: () => (
    <>
      <Rect x={3} y={9} width={18} height={6} rx={3} rotation={-45} origin="12, 12" />
      <Line x1={8.5} y1={8.5} x2={15.5} y2={15.5} />
    </>
  ),
  chart: () => (
    <>
      <Line x1={12} y1={20} x2={12} y2={10} />
      <Line x1={18} y1={20} x2={18} y2={4} />
      <Line x1={6} y1={20} x2={6} y2={16} />
    </>
  ),
  star: () => (
    <Polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
  ),
  badge: () => (
    <Polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
  ),
  arrowR: () => (
    <>
      <Line x1={5} y1={12} x2={19} y2={12} />
      <Polyline points="12 5 19 12 12 19" />
    </>
  ),
  save: () => (
    <>
      <Path d="M19 21H5a2 2 0 01-2-2V5a2 2 0 012-2h11l5 5v11a2 2 0 01-2 2z" />
      <Polyline points="17 21 17 13 7 13 7 21" />
      <Polyline points="7 3 7 8 15 8" />
    </>
  ),
  heart: () => (
    <Path d="M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 000-7.78z" />
  ),
  comment: () => <Path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" />,
  send: () => (
    <>
      <Line x1={22} y1={2} x2={11} y2={13} />
      <Polygon points="22 2 15 22 11 13 2 9 22 2" />
    </>
  ),
  users: () => (
    <>
      <Path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" fill="none" />
      <Circle cx={9} cy={7} r={4} fill="none" />
      <Path d="M23 21v-2a4 4 0 00-3-3.87" fill="none" />
      <Path d="M16 3.13a4 4 0 010 7.75" fill="none" />
    </>
  ),
  feed: () => <Path d="M4 6h16M4 12h16M4 18h10" />,
  book: () => (
    <Path d="M2 3h6a4 4 0 014 4v14a3 3 0 00-3-3H2zM22 3h-6a4 4 0 00-4 4v14a3 3 0 013-3h7z" />
  ),
  // Graduation cap — the Learn tab. Deliberately NOT a book: `lib` and `book`
  // are already the Library/Templates icons.
  cap: () => (
    <>
      <Path d="M12 4.5 2.5 9.25 12 14l9.5-4.75L12 4.5z" fill="none" />
      <Path d="M6.5 11.5V16c0 1.66 2.46 3 5.5 3s5.5-1.34 5.5-3v-4.5" fill="none" />
      <Line x1={21.5} y1={9.25} x2={21.5} y2={15} />
    </>
  ),
  share: () => (
    <>
      <Circle cx={18} cy={5} r={3} />
      <Circle cx={6} cy={12} r={3} />
      <Circle cx={18} cy={19} r={3} />
      <Line x1={8.59} y1={13.51} x2={15.42} y2={17.49} />
      <Line x1={15.41} y1={6.51} x2={8.59} y2={10.49} />
    </>
  ),
  moreH: (c: string) => (
    <>
      <Circle cx={12} cy={12} r={1.5} fill={c} stroke="none" />
      <Circle cx={6} cy={12} r={1.5} fill={c} stroke="none" />
      <Circle cx={18} cy={12} r={1.5} fill={c} stroke="none" />
    </>
  ),
  upload: () => (
    <>
      <Polyline points="16 16 12 12 8 16" />
      <Line x1={12} y1={12} x2={12} y2={21} />
      <Path d="M20.39 18.39A5 5 0 0018 9h-1.26A8 8 0 103 16.3" />
    </>
  ),
  activity: () => <Polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />,
  dna: () => (
    <>
      <Path d="M2 15c6.667-6 13.333 0 20-6" />
      <Path d="M9 22c1.798-1.998 2.518-3.995 2.807-5.993" />
      <Path d="M2 9c6.667-6 13.333 0 20-6" />
      <Path d="M15 2c-1.798 1.998-2.518 3.995-2.807 5.993" />
    </>
  ),
  userPlus: () => (
    <>
      <Path d="M16 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" />
      <Circle cx={8.5} cy={7} r={4} />
      <Line x1={20} y1={8} x2={20} y2={14} />
      <Line x1={23} y1={11} x2={17} y2={11} />
    </>
  ),
  msg: () => (
    <Path d="M21 11.5a8.38 8.38 0 01-.9 3.8 8.5 8.5 0 01-7.6 4.7 8.38 8.38 0 01-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 01-.9-3.8 8.5 8.5 0 014.7-7.6 8.38 8.38 0 013.8-.9h.5a8.48 8.48 0 018 8v.5z" />
  ),
  camera: () => (
    <>
      <Path d="M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2z" />
      <Circle cx={12} cy={13} r={4} />
    </>
  ),
  file: () => (
    <>
      <Path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
      <Polyline points="14 2 14 8 20 8" />
    </>
  ),
  info: () => (
    <>
      <Circle cx={12} cy={12} r={10} />
      <Line x1={12} y1={16} x2={12} y2={12} />
      <Line x1={12} y1={8} x2={12.01} y2={8} strokeWidth={2.5} />
    </>
  ),
  reply: () => (
    <>
      <Polyline points="9 17 4 12 9 7" />
      <Path d="M20 18v-2a4 4 0 00-4-4H4" />
    </>
  ),
  body: () => (
    <>
      <Circle cx={12} cy={4} r={2} />
      <Path d="M10 6h4v6h2l-1 8h-2v-4h-2v4H9l-1-8h2z" />
    </>
  ),
  rotate: () => (
    <>
      <Polyline points="23 4 23 10 17 10" />
      <Polyline points="1 20 1 14 7 14" />
      <Path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15" />
    </>
  ),
  clock: () => (
    <>
      <Circle cx={12} cy={12} r={10} />
      <Polyline points="12 6 12 12 16 14" />
    </>
  ),
  eye: () => (
    <>
      <Path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
      <Circle cx={12} cy={12} r={3} />
    </>
  ),
  // Settings tiles (build 55): units, look, sounds, vibration.
  ruler: () => (
    <>
      <Rect x={2} y={7} width={20} height={10} rx={2} />
      <Path d="M7 7v4M12 7v5M17 7v4" />
    </>
  ),
  contrast: (c: string) => (
    <>
      <Circle cx={12} cy={12} r={10} />
      <Path d="M12 2a10 10 0 010 20z" fill={c} />
    </>
  ),
  sound: () => (
    <>
      <Path d="M11 5L6 9H2v6h4l5 4V5z" />
      <Path d="M15.5 8.5a5 5 0 010 7M18.6 5.4a9.4 9.4 0 010 13.2" />
    </>
  ),
  vibrate: () => (
    <>
      <Rect x={8} y={4} width={8} height={16} rx={2} />
      <Path d="M4.5 8.5v7M1.5 10.5v3M19.5 8.5v7M22.5 10.5v3" />
    </>
  ),
  // Report a coach reply (Apple 1.2 / Play AI-generated content).
  flag: () => (
    <>
      <Path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" />
      <Line x1={4} y1={22} x2={4} y2={15} />
    </>
  ),
};

const FILLED: Record<string, Builder> = {
  home: (c) => (
    <Path
      d="M3 10.5L12 3l9 7.5V20a1.5 1.5 0 01-1.5 1.5h-4V14h-7v7.5h-4A1.5 1.5 0 013 20v-9.5z"
      fill={c}
      stroke="none"
    />
  ),
  cal: (c) => (
    <>
      <Rect x={3} y={4} width={18} height={18} rx={2.5} fill={c} stroke="none" />
      <Line x1={3} y1={10} x2={21} y2={10} stroke={livePalette().surface} />
      <Line x1={8} y1={2} x2={8} y2={6} stroke={c} strokeWidth={2.5} />
      <Line x1={16} y1={2} x2={16} y2={6} stroke={c} strokeWidth={2.5} />
    </>
  ),
  user: (c) => (
    <>
      <Circle cx={12} cy={7} r={4} fill={c} stroke="none" />
      <Path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2" fill={c} stroke="none" />
    </>
  ),
  users: (c) => (
    <>
      <Circle cx={9} cy={7} r={4} fill={c} stroke="none" />
      <Path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" fill={c} stroke="none" />
      <Path d="M23 21v-2a4 4 0 00-3-3.87" />
      <Path d="M16 3.13a4 4 0 010 7.75" />
    </>
  ),
  lib: (c) => (
    <Path
      d="M6.5 2H20v20H6.5A2.5 2.5 0 014 19.5v-15A2.5 2.5 0 016.5 2z"
      fill={c}
      stroke="none"
    />
  ),
  heart: (c) => (
    <Path
      d="M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 000-7.78z"
      fill={c}
      stroke="none"
    />
  ),
  star: (c) => (
    <Polygon
      points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"
      fill={c}
      stroke="none"
    />
  ),
  badge: (c) => (
    <Polygon
      points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"
      fill={c}
      stroke="none"
    />
  ),
  vial: (c) => (
    <>
      <Path d="M16 2H8" />
      <Path d="M9 2v15a3 3 0 006 0V2" fill={c} stroke="none" />
    </>
  ),
  flask: (c) => (
    <>
      <Path d="M9 3h6" />
      <Path
        d="M10 3v6.5L4.5 18a2 2 0 001.7 3h11.6a2 2 0 001.7-3L14 9.5V3"
        fill={c}
        stroke="none"
      />
    </>
  ),
  droplet: (c) => (
    <Path
      d="M12 2.5s-6 7-6 11.5a6 6 0 0012 0c0-4.5-6-11.5-6-11.5z"
      fill={c}
      stroke="none"
    />
  ),
  book: (c) => (
    <Path
      d="M2 3h6a4 4 0 014 4v14a3 3 0 00-3-3H2zM22 3h-6a4 4 0 00-4 4v14a3 3 0 013-3h7z"
      fill={c}
      stroke="none"
    />
  ),
  cap: (c) => (
    <>
      <Path d="M12 4.5 2.5 9.25 12 14l9.5-4.75L12 4.5z" fill={c} stroke="none" />
      <Path d="M6.5 11.5V16c0 1.66 2.46 3 5.5 3s5.5-1.34 5.5-3v-4.5" fill="none" />
      <Line x1={21.5} y1={9.25} x2={21.5} y2={15} />
    </>
  ),
  feed: (c) => (
    <>
      <Rect x={3} y={5} width={18} height={2.5} rx={1} fill={c} stroke="none" />
      <Rect x={3} y={11} width={18} height={2.5} rx={1} fill={c} stroke="none" />
      <Rect x={3} y={17} width={11} height={2.5} rx={1} fill={c} stroke="none" />
    </>
  ),
  comment: (c) => (
    <Path
      d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"
      fill={c}
      stroke="none"
    />
  ),
  bell: (c) => (
    <>
      <Path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9" fill={c} stroke="none" />
      <Path d="M13.73 21a2 2 0 01-3.46 0" stroke={livePalette().surface} strokeWidth={1.5} />
    </>
  ),
  flame: (c) => (
    <Path
      d="M8.5 14.5A2.5 2.5 0 0011 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 11-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 002.5 2.5z"
      fill={c}
      stroke="none"
    />
  ),
  spark: (c) => (
    <Path
      d="M12 3l1.5 4.5L18 9l-4.5 1.5L12 15l-1.5-4.5L6 9l4.5-1.5L12 3z"
      fill={c}
      stroke="none"
    />
  ),
  shield: (c) => (
    <Path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" fill={c} stroke="none" />
  ),
  check: (c) => (
    <>
      <Circle cx={12} cy={12} r={10} fill={c} stroke="none" />
      <Polyline points="17 9 11 15 7 12" stroke={livePalette().surface} strokeWidth={2.5} />
    </>
  ),
  face: (c) => (
    <>
      <Circle cx={12} cy={12} r={10} fill={c} stroke="none" />
      <Circle cx={9} cy={10.5} r={1.2} fill={livePalette().surface} stroke="none" />
      <Circle cx={15} cy={10.5} r={1.2} fill={livePalette().surface} stroke="none" />
      <Path d="M9 14.5 Q12 16.8 15 14.5" stroke={livePalette().surface} strokeWidth={1.6} strokeLinecap="round" />
    </>
  ),
};

export type IconName = keyof typeof OUTLINE;

type IconProps = {
  name: IconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
  filled?: boolean;
};

export function Icon({
  name,
  size = 20,
  color = livePalette().text,
  strokeWidth = 1.7,
  filled = false,
}: IconProps) {
  const outline = OUTLINE as Record<string, Builder>;
  const build = filled && FILLED[name] ? FILLED[name] : outline[name];
  if (!build) return null;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <G
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {build(color)}
      </G>
    </Svg>
  );
}

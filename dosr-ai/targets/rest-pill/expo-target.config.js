// Lock-screen + Dynamic Island rest pill (Live Activity), built by @bacons/apple-targets at prebuild.
// The app starts/updates/ends it through modules/rest-activity; lib/restTimer.ts drives both.
/** @type {import('@bacons/apple-targets/app.plugin').Config} */
module.exports = {
  type: 'widget',
  name: 'RestPill',
  displayName: 'Rest timer',
  bundleIdentifier: '.restpill',
  deploymentTarget: '16.2',
  frameworks: ['SwiftUI', 'WidgetKit', 'ActivityKit'],
  // The DOSR-AI blade mark, white on clear; RestPill.swift tints it with the accent.
  images: { dosrMark: './dosr-mark.png' },
};

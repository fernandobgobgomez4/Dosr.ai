// Health Connect's "privacy policy" link (E24). Health Connect opens the app with
// ACTION_SHOW_PERMISSIONS_RATIONALE (Android 13 and below) or, from Android 14, through an
// activity-alias guarded by START_VIEW_PERMISSION_USAGE. Google Play's Health Connect review checks
// that this shows the app's privacy policy. react-native-health-connect's own plugin points both at
// MainActivity (which just opens Home), so this replaces it: a tiny activity that opens the policy
// in the browser and closes. The library's permission delegate is registered by its Expo module,
// not by that plugin, so nothing else is lost.
const fs = require('fs');
const path = require('path');
const { AndroidConfig, withAndroidManifest, withDangerousMod } = require('@expo/config-plugins');

const ACTIVITY = '.HealthPrivacyActivity';

const kotlin = (pkg, url) => `package ${pkg}

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Bundle

/** Health Connect's privacy-policy link lands here: open the policy, then close. */
class HealthPrivacyActivity : Activity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    try {
      startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("${url}")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    } catch (e: Exception) {
      // no browser: nothing to show
    }
    finish()
  }
}
`;

module.exports = function withHealthConnectPrivacy(config, { url }) {
  const pkg = config.android && config.android.package;
  if (!pkg) throw new Error('withHealthConnectPrivacy: android.package is required');
  config = withDangerousMod(config, [
    'android',
    async (c) => {
      const dir = path.join(c.modRequest.platformProjectRoot, 'app', 'src', 'main', 'java', ...pkg.split('.'));
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'HealthPrivacyActivity.kt'), kotlin(pkg, url));
      return c;
    },
  ]);
  return withAndroidManifest(config, (c) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(c.modResults);
    app.activity = (app.activity || []).filter((a) => a.$['android:name'] !== ACTIVITY);
    app.activity.push({
      $: { 'android:name': ACTIVITY, 'android:exported': 'true', 'android:theme': '@android:style/Theme.Translucent.NoTitleBar', 'android:excludeFromRecents': 'true' },
      'intent-filter': [{ action: [{ $: { 'android:name': 'androidx.health.ACTION_SHOW_PERMISSIONS_RATIONALE' } }] }],
    });
    app['activity-alias'] = (app['activity-alias'] || []).filter((a) => a.$['android:name'] !== 'ViewPermissionUsageActivity');
    app['activity-alias'].push({
      $: {
        'android:name': 'ViewPermissionUsageActivity',
        'android:exported': 'true',
        'android:targetActivity': ACTIVITY,
        'android:permission': 'android.permission.START_VIEW_PERMISSION_USAGE',
      },
      'intent-filter': [
        {
          action: [{ $: { 'android:name': 'android.intent.action.VIEW_PERMISSION_USAGE' } }],
          category: [{ $: { 'android:name': 'android.intent.category.HEALTH_PERMISSIONS' } }],
        },
      ],
    });
    return c;
  });
};

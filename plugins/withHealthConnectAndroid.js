const fs = require('fs');
const path = require('path');
const { withAndroidManifest, withDangerousMod, withMainActivity } = require('@expo/config-plugins');

function ensureIntentFilter(activity, actionName, categoryName) {
  activity['intent-filter'] = activity['intent-filter'] || [];

  const exists = activity['intent-filter'].some((intentFilter) => {
    const actions = intentFilter.action || [];
    const categories = intentFilter.category || [];

    const hasAction = actions.some((action) => action.$?.['android:name'] === actionName);
    const hasCategory = categoryName
      ? categories.some((category) => category.$?.['android:name'] === categoryName)
      : true;

    return hasAction && hasCategory;
  });

  if (!exists) {
    const intentFilter = {
      action: [{ $: { 'android:name': actionName } }],
    };

    if (categoryName) {
      intentFilter.category = [{ $: { 'android:name': categoryName } }];
    }

    activity['intent-filter'].push(intentFilter);
  }
}

function withHealthConnectManifest(config) {
  return withAndroidManifest(config, (modConfig) => {
    const application = modConfig.modResults.manifest.application?.[0];
    const activities = application?.activity || [];
    const mainActivity = activities.find((activity) => activity.$?.['android:name'] === '.MainActivity');

    if (mainActivity) {
      ensureIntentFilter(mainActivity, 'androidx.health.ACTION_SHOW_PERMISSIONS_RATIONALE');
      ensureIntentFilter(
        mainActivity,
        'android.intent.action.VIEW_PERMISSION_USAGE',
        'android.intent.category.HEALTH_PERMISSIONS'
      );
    }

    return modConfig;
  });
}

function withHealthConnectMainActivity(config) {
  return withMainActivity(config, (modConfig) => {
    if (modConfig.modResults.language !== 'kt') {
      return modConfig;
    }

    let contents = modConfig.modResults.contents;

    if (!contents.includes('dev.matinzd.healthconnect.permissions.HealthConnectPermissionDelegate')) {
      contents = contents.replace(
        'import com.facebook.react.defaults.DefaultReactActivityDelegate\n',
        'import com.facebook.react.defaults.DefaultReactActivityDelegate\n\nimport dev.matinzd.healthconnect.permissions.HealthConnectPermissionDelegate\n'
      );
    }

    if (!contents.includes('HealthConnectPermissionDelegate.setPermissionDelegate(this)')) {
      contents = contents.replace(
        '    super.onCreate(null)\n',
        '    super.onCreate(null)\n    HealthConnectPermissionDelegate.setPermissionDelegate(this)\n'
      );
    }

    modConfig.modResults.contents = contents;
    return modConfig;
  });
}

function withBrandedAndroidSplash(config) {
  return withDangerousMod(config, [
    'android',
    (modConfig) => {
      const projectRoot = modConfig.modRequest.projectRoot;
      const splashSource = path.join(projectRoot, 'assets', 'splash-icon.png');
      const resRoot = path.join(projectRoot, 'android', 'app', 'src', 'main', 'res');
      const drawableDirs = ['drawable-mdpi', 'drawable-hdpi', 'drawable-xhdpi', 'drawable-xxhdpi', 'drawable-xxxhdpi'];

      if (!fs.existsSync(splashSource) || !fs.existsSync(resRoot)) {
        return modConfig;
      }

      drawableDirs.forEach((dirName) => {
        const targetDir = path.join(resRoot, dirName);
        fs.mkdirSync(targetDir, { recursive: true });
        fs.copyFileSync(splashSource, path.join(targetDir, 'splashscreen_logo.png'));
      });

      return modConfig;
    },
  ]);
}

module.exports = function withHealthConnectAndroid(config) {
  config = withHealthConnectManifest(config);
  config = withHealthConnectMainActivity(config);
  config = withBrandedAndroidSplash(config);
  return config;
};

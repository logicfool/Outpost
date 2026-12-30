const {
  withAndroidManifest,
  withMainApplication,
  withDangerousMod,
} = require('expo/config-plugins');
const fs = require('node:fs/promises'),
  path = require('node:path');

const PACKAGE = 'app.outpost.homewidgets';
const RECEIVERS = [
  {
    className: `${PACKAGE}.OutpostStoreWidgetProvider`,
    label: 'Daily Shop',
    resource: '@xml/outpost_store_widget_info',
    configure: `${PACKAGE}.OutpostStoreWidgetConfigureActivity`,
  },
  {
    className: `${PACKAGE}.OutpostRankWidgetProvider`,
    label: 'Rank',
    resource: '@xml/outpost_rank_widget_info',
    configure: `${PACKAGE}.OutpostRankWidgetConfigureActivity`,
  },
];

function receiverConfig({ className, label, resource, configure }) {
  return {
    $: {
      'android:name': className,
      'android:exported': 'true',
      'android:label': label,
    },
    'intent-filter': [
      {
        action: [{ $: { 'android:name': 'android.appwidget.action.APPWIDGET_UPDATE' } }],
      },
    ],
    'meta-data': [
      {
        $: {
          'android:name': 'android.appwidget.provider',
          'android:resource': resource,
        },
      },
    ],
  };
}

function withHomeWidgets(config) {
  config = withAndroidManifest(config, (c) => {
    const app = c.modResults.manifest.application?.[0];
    if (!app) throw Error('Android application manifest missing');
    app.receiver ??= [];
    for (const receiver of RECEIVERS) {
      const existing = app.receiver.find((row) => row.$?.['android:name'] === receiver.className);
      if (existing) Object.assign(existing, receiverConfig(receiver));
      else app.receiver.push(receiverConfig(receiver));

      app.activity ??= [];
      const attrs = {
        'android:name': receiver.configure,
        'android:exported': 'true',
        'android:excludeFromRecents': 'true',
        'android:theme': '@android:style/Theme.Material.NoActionBar',
      };
      const activity = app.activity.find((row) => row.$?.['android:name'] === receiver.configure);
      if (activity) activity.$ = { ...activity.$, ...attrs };
      else app.activity.push({ $: attrs });

    }
    return c;
  });
  config = withMainApplication(config, (c) => {
    const call = 'app.outpost.homewidgets.OutpostHomeWidgetsPackage.install(this)';
    if (c.modResults.contents.includes(call)) return c;
    const anchor = 'PackageList(this).packages.apply {';
    if (!c.modResults.contents.includes(anchor))
      throw Error('Unsupported MainApplication template for home widgets');
    c.modResults.contents = c.modResults.contents.replace(anchor, anchor + '\n          ' + call);
    return c;
  });
  return withDangerousMod(config, [
    'android',
    async (c) => {
      const from = path.join(c.modRequest.projectRoot, 'native/home-widgets/android'),
        javaTo = path.join(
          c.modRequest.platformProjectRoot,
          'app/src/main/java/app/outpost/homewidgets',
        ),
        resTo = path.join(c.modRequest.platformProjectRoot, 'app/src/main/res');
      await fs.mkdir(javaTo, { recursive: true });
      for (const name of await fs.readdir(path.join(from, 'app/outpost/homewidgets')))
        if (name.endsWith('.java'))
          await fs.copyFile(path.join(from, 'app/outpost/homewidgets', name), path.join(javaTo, name));
      for (const directory of ['layout', 'drawable', 'xml']) {
        const target = path.join(resTo, directory);
        await fs.mkdir(target, { recursive: true });
        for (const name of await fs.readdir(path.join(from, 'res', directory)))
          await fs.copyFile(path.join(from, 'res', directory, name), path.join(target, name));
      }
      return c;
    },
  ]);
}
module.exports = withHomeWidgets;

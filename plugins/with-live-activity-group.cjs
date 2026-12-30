const { withEntitlementsPlist, withFinalizedMod } = require('expo/config-plugins');
const plist = require('@expo/plist').default;
const fs = require('node:fs');
const path = require('node:path');
const GROUP = 'group.app.outpost.valorant';

function mergeGroups(entitlements) {
  const key = 'com.apple.security.application-groups';
  const groups = Array.isArray(entitlements[key]) ? entitlements[key] : [];
  entitlements[key] = [...new Set([GROUP, ...groups])];
  return entitlements;
}

/** Gives the app and the Live Activity extension one shared container for agent artwork. */
module.exports = function withLiveActivityGroup(config) {
  config = withEntitlementsPlist(config, (c) => {
    c.modResults = mergeGroups({ ...c.modResults });
    return c;
  });
  return withFinalizedMod(config, [
    'ios',
    (c) => {
      const file = path.join(
      c.modRequest.platformProjectRoot,
      'LiveActivity',
      'LiveActivity.entitlements',
    );
      if (!fs.existsSync(file)) return c;
      let entitlements = {};
      try {
        entitlements = plist.parse(fs.readFileSync(file, 'utf8'));
      } catch {}
      fs.writeFileSync(file, plist.build(mergeGroups(entitlements)));
      return c;
    },
  ]);
};

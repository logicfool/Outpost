const test = require('node:test'),
  assert = require('node:assert/strict');
const { buildCatalog } = require('../.test-build/catalog.js');

const WEAPON = '77777777-7777-4777-8777-777777777777';

test('catalog preserves weapon handling, cost, penetration, and damage ranges', () => {
  const catalog = buildCatalog({
    weapons: {
      data: [
        {
          uuid: WEAPON,
          displayName: 'Vandal',
          category: 'EWeaponCategory::Rifle',
          displayIcon: 'https://media.valorant-api.com/weapons/vandal.png',
          killStreamIcon: 'https://media.valorant-api.com/weapons/vandal-kill.png',
          weaponStats: {
            fireRate: 9.75,
            magazineSize: 25,
            equipTimeSeconds: 1,
            reloadTimeSeconds: 2.5,
            wallPenetration: 'EWallPenetrationDisplayType::Medium',
            damageRanges: [
              {
                rangeStartMeters: 0,
                rangeEndMeters: 50,
                headDamage: 160,
                bodyDamage: 40,
                legDamage: 34,
              },
            ],
          },
          shopData: { cost: 2900, category: 'Rifles' },
          skins: [],
        },
      ],
    },
  });
  const vandal = catalog.weapons[WEAPON];
  assert.equal(vandal.category, 'Rifles');
  assert.equal(vandal.cost, 2900);
  assert.equal(vandal.fireRate, 9.75);
  assert.equal(vandal.magazineSize, 25);
  assert.equal(vandal.wallPenetration, 'Medium');
  assert.deepEqual(vandal.damageRanges[0], {
    startMeters: 0,
    endMeters: 50,
    head: 160,
    body: 40,
    leg: 34,
  });
});

test('catalog preserves agent roles, descriptions, abilities, and hotkey metadata', () => {
  const agentId = '11111111-2222-4333-8444-555555555555',
    catalog = buildCatalog({
      agents: {
        data: [
          {
            uuid: agentId,
            displayName: 'Jett',
            description: 'Representing her home country of South Korea.',
            isPlayableCharacter: true,
            isBaseContent: true,
            displayIcon: 'https://media.valorant-api.com/agents/jett-icon.png',
            fullPortrait: 'https://media.valorant-api.com/agents/jett-full.png',
            role: {
              displayName: 'Duelist',
              displayIcon: 'https://media.valorant-api.com/agents/roles/duelist.png',
            },
            abilities: [
              {
                slot: 'Ability1',
                displayName: 'Updraft',
                description: 'Instantly propel Jett high into the air.',
                displayIcon: 'https://media.valorant-api.com/agents/jett/updraft.png',
              },
            ],
          },
        ],
      },
    }),
    jett = catalog.items[agentId];
  assert.equal(jett.role, 'Duelist');
  assert.equal(jett.isDefault, true);
  assert.equal(jett.abilities[0].slot, 'Ability1');
  assert.equal(jett.abilities[0].name, 'Updraft');
  assert.match(jett.abilities[0].description, /propel/);
});

test('catalog preserves map callouts with world locations and regions', () => {
  const catalog = buildCatalog({
    maps: {
      data: [
        {
          uuid: '99999999-9999-4999-8999-999999999999',
          displayName: 'Ascent',
          mapUrl: '/Game/Maps/Ascent/Ascent',
          displayIcon: 'https://media.valorant-api.com/maps/ascent-icon.png',
          xMultiplier: 0.00007,
          yMultiplier: -0.00007,
          xScalarToAdd: 0.8,
          yScalarToAdd: 0.6,
          callouts: [
            {
              regionName: 'Tree',
              superRegion: 'ECalloutSuperRegion::A',
              superRegionName: 'A',
              location: { x: 3980.9, y: -5938.7, z: 400 },
            },
          ],
        },
      ],
    },
  });
  const ascent = catalog.maps['/Game/Maps/Ascent/Ascent'];
  assert.equal(ascent.callouts[0].regionName, 'Tree');
  assert.equal(ascent.callouts[0].superRegionName, 'A');
  assert.equal(Math.round(ascent.callouts[0].location.x), 3981);
});

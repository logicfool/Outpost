import type { CatalogItem } from './types';

export const DEMO_AGENT_INTEL: Record<
  string,
  Pick<CatalogItem, 'description' | 'role' | 'roleIcon' | 'abilities'>
> = {
  'Jett': {
    'description':
      "Representing her home country of South Korea, Jett's agile and evasive fighting style lets her take risks no one else can. She runs circles around every skirmish, cutting enemies up before they even know what hit them.",
    'role': 'Duelist',
    'roleIcon':
      'https://media.valorant-api.com/agents/roles/dbe8757e-9e92-4ed4-b39f-9dfc589691d4/displayicon.png',
    'abilities': [
      {
        'slot': 'Ability1',
        'name': 'Updraft',
        'description': 'INSTANTLY propel high into the air.',
        'icon':
          'https://media.valorant-api.com/agents/add6443a-41bd-e414-f6ad-e58d267f4e95/abilities/ability1/displayicon.png',
      },
      {
        'slot': 'Ability2',
        'name': 'Tailwind',
        'description':
          'INSTANTLY prepare a dash. REACTIVATE to dash forward or in your movement direction. Resets every two kills.',
        'icon':
          'https://media.valorant-api.com/agents/add6443a-41bd-e414-f6ad-e58d267f4e95/abilities/ability2/displayicon.png',
      },
      {
        'slot': 'Grenade',
        'name': 'Cloudburst',
        'description':
          'INSTANTLY throw a cloud. Forms into a brief smoke on any surface or after a delay. HOLD ACTIVATE to steer towards your crosshair.',
        'icon':
          'https://media.valorant-api.com/agents/add6443a-41bd-e414-f6ad-e58d267f4e95/abilities/grenade/displayicon.png',
      },
      {
        'slot': 'Ultimate',
        'name': 'Blade Storm',
        'description':
          'INSTANTLY access five accurate throwing knives that deal lethal damage with direct hits to the head. FIRE to shoot. On kills, refresh your knives. ALT FIRE to throw all remaining knives without a refresh.',
        'icon':
          'https://media.valorant-api.com/agents/add6443a-41bd-e414-f6ad-e58d267f4e95/abilities/ultimate/displayicon.png',
      },
      {
        'slot': 'Passive',
        'name': 'Drift',
        'description': 'HOLD JUMP while falling to glide.',
        'icon':
          'https://media.valorant-api.com/agents/add6443a-41bd-e414-f6ad-e58d267f4e95/abilities/passive/displayicon.png',
      },
    ],
  },
  'Omen': {
    'description':
      'A phantom of a memory, Omen hunts in the shadows. He renders enemies blind, teleports across the field, then lets paranoia take hold as his foe scrambles to uncover where he might strike next.',
    'role': 'Controller',
    'roleIcon':
      'https://media.valorant-api.com/agents/roles/4ee40330-ecdd-4f2f-98a8-eb1243428373/displayicon.png',
    'abilities': [
      {
        'slot': 'Ability1',
        'name': 'Paranoia',
        'description':
          'EQUIP Paranoia. FIRE to send it forward. Applies nearsight and deafens all players.',
        'icon':
          'https://media.valorant-api.com/agents/8e253930-4c05-31dd-1b6c-968525494517/abilities/ability1/displayicon.png',
      },
      {
        'slot': 'Ability2',
        'name': 'Dark Cover',
        'description':
          'ENTER Shadow Vision. REACTIVATE to cast a smoke. HOLD FIRE/ALT FIRE to adjust distance. RELOAD to toggle view.',
        'icon':
          'https://media.valorant-api.com/agents/8e253930-4c05-31dd-1b6c-968525494517/abilities/ability2/displayicon.png',
      },
      {
        'slot': 'Grenade',
        'name': 'Shrouded Step',
        'description':
          'EQUIP a Shrouded Step. FIRE to briefly channel, then teleport to a targeted location.',
        'icon':
          'https://media.valorant-api.com/agents/8e253930-4c05-31dd-1b6c-968525494517/abilities/grenade/displayicon.png',
      },
      {
        'slot': 'Ultimate',
        'name': 'From the Shadows',
        'description':
          'EQUIP a tactical map. FIRE to begin a teleport to a selected location. While teleporting, Omen appears as a destructible shade at the destination. REACTIVATE to cancel.',
        'icon':
          'https://media.valorant-api.com/agents/8e253930-4c05-31dd-1b6c-968525494517/abilities/ultimate/displayicon.png',
      },
    ],
  },
  'Sova': {
    'description':
      "Born from the eternal winter of Russia's tundra, Sova tracks, finds, and eliminates enemies with ruthless efficiency and precision. His custom bow and incredible scouting abilities ensure that even if you run, you cannot hide.",
    'role': 'Initiator',
    'roleIcon':
      'https://media.valorant-api.com/agents/roles/1b47567f-8f7b-444b-aae3-b0c634622d10/displayicon.png',
    'abilities': [
      {
        'slot': 'Ability1',
        'name': 'Shock Bolt',
        'description':
          'EQUIP a Shock Bolt. FIRE to shoot a bolt that explodes on any surface, dealing damage to all players. HOLD FIRE to increase the bolt\u2019s velocity. ALT FIRE to add up to two bounces.',
        'icon':
          'https://media.valorant-api.com/agents/320b2a48-4d9b-a075-30f1-1f93a9b638fa/abilities/ability1/displayicon.png',
      },
      {
        'slot': 'Ability2',
        'name': 'Recon Bolt',
        'description':
          'EQUIP a destructible Recon Bolt. FIRE to shoot a bolt that repeatedly reveals nearby enemies in range and line of sight. HOLD FIRE to increase the bolt\u2019s velocity. ALT FIRE to add up to two bounces.',
        'icon':
          'https://media.valorant-api.com/agents/320b2a48-4d9b-a075-30f1-1f93a9b638fa/abilities/ability2/displayicon.png',
      },
      {
        'slot': 'Grenade',
        'name': 'Owl Drone',
        'description':
          'EQUIP a destructible Owl Drone. FIRE to take control. FIRE again to shoot a dart that repeatedly reveals enemies.',
        'icon':
          'https://media.valorant-api.com/agents/320b2a48-4d9b-a075-30f1-1f93a9b638fa/abilities/grenade/displayicon.png',
      },
      {
        'slot': 'Ultimate',
        'name': "Hunter's Fury",
        'description':
          'EQUIP Hunter\u2019s Fury. FIRE to shoot a zone that deals damage. Can be fired up to two more times. Enemies hit are revealed to Sova.',
        'icon':
          'https://media.valorant-api.com/agents/320b2a48-4d9b-a075-30f1-1f93a9b638fa/abilities/ultimate/displayicon.png',
      },
    ],
  },
  'Killjoy': {
    'description':
      "The genius of Germany, Killjoy effortlessly secures key battlefield positions with her arsenal of inventions. If their damage doesn't take her enemies out, the debuff her robots provide will make short work of them.",
    'role': 'Sentinel',
    'roleIcon':
      'https://media.valorant-api.com/agents/roles/5fc02f99-4091-4486-a531-98459a3e95e9/displayicon.png',
    'abilities': [
      {
        'slot': 'Grenade',
        'name': 'Nanoswarm',
        'description':
          'EQUIP a destructible Nanoswarm. FIRE to throw. ALT FIRE to lob. Nanoswarm stealths after landing. INTERACT to create a zone that deals damage to all players. Can be picked up during BUY PHASE.',
        'icon':
          'https://media.valorant-api.com/agents/1e58de9c-4950-5125-93e9-a0aee9f98746/abilities/grenade/displayicon.png',
      },
      {
        'slot': 'Ability1',
        'name': 'ALARMBOT',
        'description':
          'EQUIP a destructible Alarmbot. FIRE to place. Alarmbot stealths after placement. Triggers on nearby visible enemies in range. Chases the first enemy it sees, exploding and applying vulnerable. Can be recalled.',
        'icon':
          'https://media.valorant-api.com/agents/1e58de9c-4950-5125-93e9-a0aee9f98746/abilities/ability1/displayicon.png',
      },
      {
        'slot': 'Ability2',
        'name': 'TURRET',
        'description':
          'EQUIP a destructible Turret. While equipped, REACTIVATE to flip the direction or HOLD ALT FIRE to rotate. FIRE to place. Shoots at enemies in line of sight. Can be recalled.',
        'icon':
          'https://media.valorant-api.com/agents/1e58de9c-4950-5125-93e9-a0aee9f98746/abilities/ability2/displayicon.png',
      },
      {
        'slot': 'Ultimate',
        'name': 'Lockdown',
        'description':
          'EQUIP a destructible Lockdown. FIRE to prepare a zone. After a delay, detain enemies within range.',
        'icon':
          'https://media.valorant-api.com/agents/1e58de9c-4950-5125-93e9-a0aee9f98746/abilities/ultimate/displayicon.png',
      },
    ],
  },
  'Breach': {
    'description':
      'The bionic Swede Breach fires powerful, targeted kinetic blasts to aggressively clear a path through enemy ground. The damage and disruption he inflicts ensures no fight is ever fair.',
    'role': 'Initiator',
    'roleIcon':
      'https://media.valorant-api.com/agents/roles/1b47567f-8f7b-444b-aae3-b0c634622d10/displayicon.png',
    'abilities': [
      {
        'slot': 'Ability1',
        'name': 'Flashpoint',
        'description':
          'EQUIP a Flashpoint. FIRE to send it through a wall, exploding to flash all players looking at it.',
        'icon':
          'https://media.valorant-api.com/agents/5f8d3a7f-467b-97f3-062c-13acf203c006/abilities/ability1/displayicon.png',
      },
      {
        'slot': 'Ability2',
        'name': 'Fault Line',
        'description':
          'EQUIP Fault Line. HOLD FIRE to increase distance. RELEASE to detonate a zone that concusses all players.',
        'icon':
          'https://media.valorant-api.com/agents/5f8d3a7f-467b-97f3-062c-13acf203c006/abilities/ability2/displayicon.png',
      },
      {
        'slot': 'Grenade',
        'name': 'Aftershock',
        'description':
          'EQUIP Aftershock. FIRE to send a zone through a wall, exploding to repeatedly deal damage to all players.',
        'icon':
          'https://media.valorant-api.com/agents/5f8d3a7f-467b-97f3-062c-13acf203c006/abilities/grenade/displayicon.png',
      },
      {
        'slot': 'Ultimate',
        'name': 'Rolling Thunder',
        'description':
          'EQUIP Rolling Thunder. FIRE to send forward a wave that concusses and knocks up all players.',
        'icon':
          'https://media.valorant-api.com/agents/5f8d3a7f-467b-97f3-062c-13acf203c006/abilities/ultimate/displayicon.png',
      },
    ],
  },
  'Reyna': {
    'description':
      'Forged in the heart of Mexico, Reyna dominates single combat, popping off with each kill she scores. Her capability is only limited by her raw skill, making her sharply dependent on performance.',
    'role': 'Duelist',
    'roleIcon':
      'https://media.valorant-api.com/agents/roles/dbe8757e-9e92-4ed4-b39f-9dfc589691d4/displayicon.png',
    'abilities': [
      {
        'slot': 'Ability1',
        'name': 'Devour',
        'description':
          'INSTANTLY consume a Soul Orb to heal. Excess healing is converted into overheal. While ULTIMATE is active, Devour auto-casts.',
        'icon':
          'https://media.valorant-api.com/agents/a3bfb853-43b2-7238-a4f1-ad90e9e46bcc/abilities/ability1/displayicon.png',
      },
      {
        'slot': 'Ability2',
        'name': 'Dismiss',
        'description':
          'INSTANTLY consume a Soul Orb to briefly become intangible. REACTIVATE to cancel early. While ULTIMATE is active, also gain invisibility.',
        'icon':
          'https://media.valorant-api.com/agents/a3bfb853-43b2-7238-a4f1-ad90e9e46bcc/abilities/ability2/displayicon.png',
      },
      {
        'slot': 'Grenade',
        'name': 'Leer',
        'description':
          'EQUIP a destructible Leer. FIRE to send. After a delay, form, nearsighting enemies looking at it.',
        'icon':
          'https://media.valorant-api.com/agents/a3bfb853-43b2-7238-a4f1-ad90e9e46bcc/abilities/grenade/displayicon.png',
      },
      {
        'slot': 'Ultimate',
        'name': 'Empress',
        'description':
          'INSTANTLY gain empress. Empress grants combat stim, endless Soul Orb consumption, and permanent overheal.',
        'icon':
          'https://media.valorant-api.com/agents/a3bfb853-43b2-7238-a4f1-ad90e9e46bcc/abilities/ultimate/displayicon.png',
      },
    ],
  },
  'Viper': {
    'description':
      "The American Chemist, Viper deploys an array of poisonous chemical devices to control the battlefield and choke the enemy's vision. If the toxins don't kill her prey, her mindgames surely will.",
    'role': 'Controller',
    'roleIcon':
      'https://media.valorant-api.com/agents/roles/4ee40330-ecdd-4f2f-98a8-eb1243428373/displayicon.png',
    'abilities': [
      {
        'slot': 'Ability1',
        'name': 'Poison Cloud',
        'description':
          'EQUIP Poison Cloud. FIRE to throw. ALT FIRE to lob. REACTIVATE to consume fuel to create a toxic smoke that decays enemies. Can be picked up during BUY PHASE.',
        'icon':
          'https://media.valorant-api.com/agents/707eab51-4836-f488-046a-cda6bf494859/abilities/ability1/displayicon.png',
      },
      {
        'slot': 'Ability2',
        'name': 'Toxic Screen',
        'description':
          'EQUIP Toxic Screen. FIRE to send forward and place a line of emitters. REACTIVATE to consume fuel to create a toxic vision-blocking wall that decays enemies.',
        'icon':
          'https://media.valorant-api.com/agents/707eab51-4836-f488-046a-cda6bf494859/abilities/ability2/displayicon.png',
      },
      {
        'slot': 'Grenade',
        'name': 'Snake Bite',
        'description':
          'EQUIP Snake Bite. FIRE to launch. On landing, create a zone that grants vulnerable and deals low damage to all players.',
        'icon':
          'https://media.valorant-api.com/agents/707eab51-4836-f488-046a-cda6bf494859/abilities/grenade/displayicon.png',
      },
      {
        'slot': 'Ultimate',
        'name': "Viper's Pit",
        'description':
          'EQUIP Viper\u2019s Pit. FIRE to form a large toxic vision-blocking cloud that decays enemies inside. HOLD ACTIVATE to cancel the cloud.',
        'icon':
          'https://media.valorant-api.com/agents/707eab51-4836-f488-046a-cda6bf494859/abilities/ultimate/displayicon.png',
      },
    ],
  },
  'Cypher': {
    'description':
      "The Moroccan information broker, Cypher is a one-man surveillance network who keeps tabs on the enemy's every move. No secret is safe. No maneuver goes unseen. Cypher is always watching.",
    'role': 'Sentinel',
    'roleIcon':
      'https://media.valorant-api.com/agents/roles/5fc02f99-4091-4486-a531-98459a3e95e9/displayicon.png',
    'abilities': [
      {
        'slot': 'Ability1',
        'name': 'Cyber Cage',
        'description':
          'INSTANTLY throw a Cyber Cage. INTERACT to create a vision-blocking cylinder that plays an audio cue when enemies come in contact. Can be picked up during BUY PHASE.',
        'icon':
          'https://media.valorant-api.com/agents/117ed9e3-49f3-6512-3ccf-0cada7e3823b/abilities/ability1/displayicon.png',
      },
      {
        'slot': 'Ability2',
        'name': 'Spycam',
        'description':
          'EQUIP a destructible Spycam. FIRE to place. Spycam stealths after placement. REACTIVATE to control it. FIRE to shoot a dart that snapshots enemies hit until they remove it. Can be picked up.',
        'icon':
          'https://media.valorant-api.com/agents/117ed9e3-49f3-6512-3ccf-0cada7e3823b/abilities/ability2/displayicon.png',
      },
      {
        'slot': 'Grenade',
        'name': 'Trapwire',
        'description':
          'EQUIP a destructible Trapwire. FIRE to place a wire between surfaces. Trapwire stealths after placement. Triggers when enemies come in contact, tethering enemies, and after a delay, revealing them if Trapwire is not destroyed. Can be picked up.',
        'icon':
          'https://media.valorant-api.com/agents/117ed9e3-49f3-6512-3ccf-0cada7e3823b/abilities/grenade/displayicon.png',
      },
      {
        'slot': 'Ultimate',
        'name': 'Neural Theft',
        'description':
          'ACTIVATE on a targeted dead enemy. After a delay, snapshot living enemies twice.',
        'icon':
          'https://media.valorant-api.com/agents/117ed9e3-49f3-6512-3ccf-0cada7e3823b/abilities/ultimate/displayicon.png',
      },
    ],
  },
  'Skye': {
    'description':
      "Hailing from Australia, Skye and her band of beasts trailblaze the way through hostile territory. With her creations hampering the enemy, and her power to heal others, the team is strongest and safest by Skye's side.",
    'role': 'Initiator',
    'roleIcon':
      'https://media.valorant-api.com/agents/roles/1b47567f-8f7b-444b-aae3-b0c634622d10/displayicon.png',
    'abilities': [
      {
        'slot': 'Ability1',
        'name': 'Trailblazer',
        'description':
          'EQUIP a destructible Trailblazer. FIRE to take control. FIRE again to lunge and explode, concussing all players and dealing damage to enemies on direct hits.',
        'icon':
          'https://media.valorant-api.com/agents/6f2a04ca-43e0-be17-7f36-b3908627744d/abilities/ability1/displayicon.png',
      },
      {
        'slot': 'Ability2',
        'name': 'Guiding Light',
        'description':
          'EQUIP a Guiding Light. FIRE to send it forward. HOLD FIRE to steer towards your crosshair. REACTIVATE to detonate, flashing all players looking at it.',
        'icon':
          'https://media.valorant-api.com/agents/6f2a04ca-43e0-be17-7f36-b3908627744d/abilities/ability2/displayicon.png',
      },
      {
        'slot': 'Grenade',
        'name': 'Regrowth',
        'description':
          'EQUIP Regrowth. HOLD FIRE to heal allies in range and line of sight. Uses a limited healing pool. Cannot heal self.',
        'icon':
          'https://media.valorant-api.com/agents/6f2a04ca-43e0-be17-7f36-b3908627744d/abilities/grenade/displayicon.png',
      },
      {
        'slot': 'Ultimate',
        'name': 'Seekers',
        'description':
          'EQUIP destructible Seekers. FIRE to send out up to three Seekers. Chases the three closest enemies, nearsighting and slowing on impact.',
        'icon':
          'https://media.valorant-api.com/agents/6f2a04ca-43e0-be17-7f36-b3908627744d/abilities/ultimate/displayicon.png',
      },
    ],
  },
  'Raze': {
    'description':
      'Raze explodes out of Brazil with her big personality and big guns. With her blunt-force-trauma playstyle, she excels at flushing entrenched enemies and clearing tight spaces with a generous dose of "boom."',
    'role': 'Duelist',
    'roleIcon':
      'https://media.valorant-api.com/agents/roles/dbe8757e-9e92-4ed4-b39f-9dfc589691d4/displayicon.png',
    'abilities': [
      {
        'slot': 'Ability1',
        'name': 'Blast Pack',
        'description':
          'INSTANTLY throw a destructible Blast Pack that sticks to surfaces and fully arms after a delay. REACTIVATE to detonate, knocking away anything hit. If fully armed, Blast Pack will also deal damage to enemies.',
        'icon':
          'https://media.valorant-api.com/agents/f94c3b30-42be-e959-889c-5aa313dba261/abilities/ability1/displayicon.png',
      },
      {
        'slot': 'Ability2',
        'name': 'Paint Shells',
        'description':
          'EQUIP Paint Shells. FIRE to throw. ALT FIRE to lob. After a delay, explode, dealing damage and creating sub-munitions, each also dealing damage to all players. Resets every two kills.',
        'icon':
          'https://media.valorant-api.com/agents/f94c3b30-42be-e959-889c-5aa313dba261/abilities/ability2/displayicon.png',
      },
      {
        'slot': 'Grenade',
        'name': 'Boom Bot',
        'description':
          'EQUIP a destructible Boom Bot. FIRE to send it forward. Chases the first enemy it sees, exploding and dealing damage to enemies on impact.',
        'icon':
          'https://media.valorant-api.com/agents/f94c3b30-42be-e959-889c-5aa313dba261/abilities/grenade/displayicon.png',
      },
      {
        'slot': 'Ultimate',
        'name': 'Showstopper',
        'description':
          'INSTANTLY prepare Showstopper. FIRE to launch. Explodes on any surface, dealing high damage to all players.',
        'icon':
          'https://media.valorant-api.com/agents/f94c3b30-42be-e959-889c-5aa313dba261/abilities/ultimate/displayicon.png',
      },
    ],
  },
};

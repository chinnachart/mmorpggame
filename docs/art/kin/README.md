# Lumina Tales · Kin in motion

[Open the gallery source](index.html) · [Sprite index](manifest.json)

Run `python3 -m http.server 8764 --bind 127.0.0.1 --directory docs/art/kin` from the repository root and open the local server in a browser. Use the search and filters to choose a pet. Select a motion, pause, scrub, change speed or mirror the sprite. The gallery repeats all actions for inspection. The GIFs below also play directly on GitHub.

## Sprite layout

The 280 runtime IDs come from [KINS](https://github.com/chinnachart/mmorpggame/blob/54627bafa31542419eaa0332ea405fe66eaaf26d/server/data.js) at `54627ba`. This includes 3 starters, 249 tamed species and variants, and 28 Astral Kin including Nong Uan. The shared glacier_titan ID resolves to its Astral entry. Each entry in manifest.json includes the exact skill name, element and sheet path. Related forms share a body design with palette and crest variations.

Every transparent RGBA PNG is 1024 × 640. Each row has eight 128 × 128 cells from left to right. The ground anchor is (64, 102) in each cell. Mirror around x = 64 to face left. Keep shadows, evolution effects, shiny stars and Super Kin auras on separate game layers.

| Row (zero-based) | Motion | ms per frame | After frame 7 |
|---|---|---|---|
| 0 | summon | 90 | Return to idle |
| 1 | idle | 160 | Repeat |
| 2 | follow | 90 | Repeat |
| 3 | attack | 80 | Return to idle |
| 4 | skill | 110 | Return to idle |

Attack contact is frame 4. Skill art uses shared elemental cues. These timings are for illustration only. Existing server timing, damage, targeting and cooldowns remain unchanged.

## Preview index

### Set 1

![Kin set 1](preview/kin-01.gif)

| Slot | Name | Sprite ID | Element |
|---|---|---|---|
| 1 | Fluffkin | [fluffkin](sprites/fluffkin.png) | light |
| 2 | Emberkit | [emberkit](sprites/emberkit.png) | fire |
| 3 | Sproutling | [sproutling](sprites/sproutling.png) | plant |
| 4 | Nong Uan | [nong_uan](sprites/nong_uan.png) | light |
| 5 | Storm Roc | [storm_roc](sprites/storm_roc.png) | light |
| 6 | Glacier Titan | [glacier_titan](sprites/glacier_titan.png) | water |
| 7 | Moonlit Hare | [moon_hare](sprites/moon_hare.png) | light |
| 8 | Ember Phoenix | [ember_phoenix](sprites/ember_phoenix.png) | fire |
| 9 | Jellopop | [jellopop](sprites/jellopop.png) | water |
| 10 | Mossling | [mossling](sprites/mossling.png) | plant |
| 11 | Chrono Wyrm | [chrono_wyrm](sprites/chrono_wyrm.png) | light |
| 12 | Void Empress | [void_empress](sprites/void_empress.png) | dark |
| 13 | Worldseed Sprite | [worldseed](sprites/worldseed.png) | plant |
| 14 | Seraph Lumina | [seraph_lumina](sprites/seraph_lumina.png) | light |
| 15 | Abyss Leviathan | [abyss_leviathan](sprites/abyss_leviathan.png) | dark |
| 16 | Solar Drake | [solar_drake](sprites/solar_drake.png) | light |
| 17 | Pipflare | [pipflare](sprites/pipflare.png) | fire |
| 18 | Brookjelly | [brookjelly](sprites/brookjelly.png) | water |
| 19 | Glimhop | [glimhop](sprites/glimhop.png) | light |
| 20 | Shellby | [shellby](sprites/shellby.png) | water |
| 21 | Duskpip | [duskpip](sprites/duskpip.png) | dark |
| 22 | Pebblit | [pebblit](sprites/pebblit.png) | light |
| 23 | Emberboar | [emberboar](sprites/emberboar.png) | fire |
| 24 | Sparkmite | [sparkmite](sprites/sparkmite.png) | light |
| 25 | Thornpup | [thornpup](sprites/thornpup.png) | plant |
| 26 | Aurora Fluff | [aurora_fluff](sprites/aurora_fluff.png) | light |
| 27 | Frostveil Wyvern | [frostveil](sprites/frostveil.png) | water |
| 28 | Gilded Sprite | [gilded_sprite](sprites/gilded_sprite.png) | light |
| 29 | Obsidian Knight | [obsidian_knight](sprites/obsidian_knight.png) | dark |
| 30 | Verdant Golem | [verdant_golem](sprites/verdant_golem.png) | plant |
| 31 | Cinder Fox | [cinder_fox](sprites/cinder_fox.png) | fire |
| 32 | Tide Oracle | [tide_oracle](sprites/tide_oracle.png) | water |
| 33 | King Gelatus | [gelatus](sprites/gelatus.png) | water |
| 34 | Crystal Warden | [warden](sprites/warden.png) | light |
| 35 | Hollow Matriarch | [matriarch](sprites/matriarch.png) | fire |
| 36 | Tidecaller | [tidecaller](sprites/tidecaller.png) | water |
| 37 | Starfall Drake | [starfall_drake](sprites/starfall_drake.png) | light |
| 38 | Pyre Tyrant | [pyre_tyrant](sprites/pyre_tyrant.png) | fire |
| 39 | Frost Monarch | [frost_monarch](sprites/frost_monarch.png) | water |
| 40 | Widow of Thorns | [thorn_widow](sprites/thorn_widow.png) | dark |

### Set 2

![Kin set 2](preview/kin-02.gif)

| Slot | Name | Sprite ID | Element |
|---|---|---|---|
| 1 | Stormlord | [stormlord](sprites/stormlord.png) | light |
| 2 | Rift Colossus | [rift_colossus](sprites/rift_colossus.png) | dark |
| 3 | Aeon Drake | [aeon_drake](sprites/aeon_drake.png) | light |
| 4 | Null Sovereign | [null_sovereign](sprites/null_sovereign.png) | dark |
| 5 | Flame Emperor | [flame_emperor](sprites/flame_emperor.png) | fire |
| 6 | Winter Wyrm | [winter_wyrm](sprites/winter_wyrm.png) | water |
| 7 | Heart of the World Tree | [world_tree](sprites/world_tree.png) | dark |
| 8 | Chronos, the Last King | [chronos](sprites/chronos.png) | light |
| 9 | Capling | [capling](sprites/capling.png) | plant |
| 10 | Hopkin | [hopkin](sprites/hopkin.png) | light |
| 11 | Thornboar | [thornboar](sprites/thornboar.png) | plant |
| 12 | Duskwing | [duskwing](sprites/duskwing.png) | dark |
| 13 | Pebblor | [pebblor](sprites/pebblor.png) | light |
| 14 | Glowmite | [glowmite](sprites/glowmite.png) | fire |
| 15 | Geode Brute | [geode_brute](sprites/geode_brute.png) | dark |
| 16 | Ruin Crab | [ruin_crab](sprites/ruin_crab.png) | water |
| 17 | Drowned Knight | [drowned_knight](sprites/drowned_knight.png) | dark |
| 18 | Star Sprite | [star_sprite](sprites/star_sprite.png) | light |
| 19 | Cliff Golem | [cliff_golem](sprites/cliff_golem.png) | dark |
| 20 | Sky Wyvern | [sky_wyvern](sprites/sky_wyvern.png) | fire |
| 21 | Cloud Puff | [cloud_puff](sprites/cloud_puff.png) | water |
| 22 | Gale Hopper | [gale_hopper](sprites/gale_hopper.png) | plant |
| 23 | Crag Sentinel | [crag_sentinel](sprites/crag_sentinel.png) | dark |
| 24 | Thunder Wing | [thunder_wing](sprites/thunder_wing.png) | light |
| 25 | Cloudrift Roc | [cloudrift_roc](sprites/cloudrift_roc.png) | light |
| 26 | Cinder Jelly | [cinder_jelly](sprites/cinder_jelly.png) | fire |
| 27 | Ashcap | [ashcap](sprites/ashcap.png) | fire |
| 28 | Scorch Hopper | [scorch_hopper](sprites/scorch_hopper.png) | fire |
| 29 | Magma Boar | [magma_boar](sprites/magma_boar.png) | fire |
| 30 | Ember Bat | [ember_bat](sprites/ember_bat.png) | fire |
| 31 | Slag Golem | [slag_golem](sprites/slag_golem.png) | fire |
| 32 | Snow Wisp | [snow_wisp](sprites/snow_wisp.png) | water |
| 33 | Ice Crab | [ice_crab](sprites/ice_crab.png) | water |
| 34 | Frost Hopper | [frost_hopper](sprites/frost_hopper.png) | water |
| 35 | Glacier Brute | [glacier_brute](sprites/glacier_brute.png) | water |
| 36 | Rime Knight | [rime_knight](sprites/rime_knight.png) | water |
| 37 | Blizzard Wyvern | [blizzard_wyvern](sprites/blizzard_wyvern.png) | water |
| 38 | Gloomcap | [gloomcap](sprites/gloomcap.png) | plant |
| 39 | Shade Bat | [shade_bat](sprites/shade_bat.png) | dark |
| 40 | Thorn Stalker | [thorn_stalker](sprites/thorn_stalker.png) | plant |

### Set 3

![Kin set 3](preview/kin-03.gif)

| Slot | Name | Sprite ID | Element |
|---|---|---|---|
| 1 | Night Mite | [night_mite](sprites/night_mite.png) | dark |
| 2 | Grave Sentinel | [grave_sentinel](sprites/grave_sentinel.png) | dark |
| 3 | Dread Golem | [dread_golem](sprites/dread_golem.png) | dark |
| 4 | Spark Sprite | [spark_sprite](sprites/spark_sprite.png) | light |
| 5 | Thunder Hopper | [thunder_hopper](sprites/thunder_hopper.png) | light |
| 6 | Gale Wyvern | [gale_wyvern](sprites/gale_wyvern.png) | light |
| 7 | Storm Crab | [storm_crab](sprites/storm_crab.png) | water |
| 8 | Volt Golem | [volt_golem](sprites/volt_golem.png) | light |
| 9 | Tempest Phantom | [tempest_phantom](sprites/tempest_phantom.png) | light |
| 10 | Void Jelly | [void_jelly](sprites/void_jelly.png) | dark |
| 11 | Abyss Mite | [abyss_mite](sprites/abyss_mite.png) | dark |
| 12 | Rift Stalker | [rift_stalker](sprites/rift_stalker.png) | dark |
| 13 | Null Wisp | [null_wisp](sprites/null_wisp.png) | dark |
| 14 | Abyss Knight | [abyss_knight](sprites/abyss_knight.png) | dark |
| 15 | Chasm Brute | [chasm_brute](sprites/chasm_brute.png) | dark |
| 16 | Halo Sprite | [halo_sprite](sprites/halo_sprite.png) | light |
| 17 | Sun Jelly | [sun_jelly](sprites/sun_jelly.png) | fire |
| 18 | Dawn Wyvern | [dawn_wyvern](sprites/dawn_wyvern.png) | fire |
| 19 | Seraph Knight | [seraph_knight](sprites/seraph_knight.png) | light |
| 20 | Aurora Golem | [aurora_golem](sprites/aurora_golem.png) | light |
| 21 | Zenith Guardian | [zenith_guardian](sprites/zenith_guardian.png) | light |
| 22 | Null Jelly | [null_jelly](sprites/null_jelly.png) | dark |
| 23 | Shade Hopper | [shade_hopper](sprites/shade_hopper.png) | dark |
| 24 | Void Bat | [void_bat](sprites/void_bat.png) | dark |
| 25 | Rift Crab | [rift_crab](sprites/rift_crab.png) | dark |
| 26 | Hollow Knight | [hollow_knight](sprites/hollow_knight.png) | dark |
| 27 | Void Golem | [void_golem](sprites/void_golem.png) | dark |
| 28 | Magma Jelly | [magma_jelly](sprites/magma_jelly.png) | fire |
| 29 | Hellhound | [hellhound](sprites/hellhound.png) | fire |
| 30 | Cinder Imp | [cinder_imp](sprites/cinder_imp.png) | fire |
| 31 | Flame Wyvern | [flame_wyvern](sprites/flame_wyvern.png) | fire |
| 32 | Brimstone Golem | [brimstone_golem](sprites/brimstone_golem.png) | fire |
| 33 | Ash Titan | [ash_titan](sprites/ash_titan.png) | fire |
| 34 | Frost Jelly | [frost_jelly](sprites/frost_jelly.png) | water |
| 35 | Ice Wisp | [ice_wisp](sprites/ice_wisp.png) | water |
| 36 | Glacier Crab | [glacier_crab](sprites/glacier_crab.png) | water |
| 37 | Rime Wolf | [rime_wolf](sprites/rime_wolf.png) | water |
| 38 | Frost Knight | [frost_knight](sprites/frost_knight.png) | water |
| 39 | Moss Jelly | [moss_jelly](sprites/moss_jelly.png) | dark |
| 40 | Elder Capling | [elder_capling](sprites/elder_capling.png) | dark |

### Set 4

![Kin set 4](preview/kin-04.gif)

| Slot | Name | Sprite ID | Element |
|---|---|---|---|
| 1 | Thorn Beast | [thorn_beast](sprites/thorn_beast.png) | dark |
| 2 | Grove Widow | [grove_widow](sprites/grove_widow.png) | dark |
| 3 | Ancient Ent | [ancient_ent](sprites/ancient_ent.png) | dark |
| 4 | Elder Warden | [elder_warden](sprites/elder_warden.png) | dark |
| 5 | Dawn Jelly | [dawn_jelly](sprites/dawn_jelly.png) | light |
| 6 | Seraph Sprite | [seraph_sprite](sprites/seraph_sprite.png) | light |
| 7 | Sun Wyvern | [sun_wyvern](sprites/sun_wyvern.png) | light |
| 8 | Eternal Knight | [eternal_knight](sprites/eternal_knight.png) | light |
| 9 | Time Golem | [time_golem](sprites/time_golem.png) | light |
| 10 | Throne Guardian | [throne_guardian](sprites/throne_guardian.png) | light |
| 11 | Feral Cinder Jelly | [cinder_jelly_w1](sprites/cinder_jelly_w1.png) | fire |
| 12 | Feral Ashcap | [ashcap_w1](sprites/ashcap_w1.png) | fire |
| 13 | Feral Scorch Hopper | [scorch_hopper_w1](sprites/scorch_hopper_w1.png) | fire |
| 14 | Feral Magma Boar | [magma_boar_w1](sprites/magma_boar_w1.png) | fire |
| 15 | Slag Golem Chief | [slag_golem_c1](sprites/slag_golem_c1.png) | fire |
| 16 | Dire Scorch Hopper | [scorch_hopper_w2](sprites/scorch_hopper_w2.png) | fire |
| 17 | Dire Magma Boar | [magma_boar_w2](sprites/magma_boar_w2.png) | fire |
| 18 | Dire Ember Bat | [ember_bat_w2](sprites/ember_bat_w2.png) | fire |
| 19 | Dire Slag Golem | [slag_golem_w2](sprites/slag_golem_w2.png) | fire |
| 20 | Ashcap Chief | [ashcap_c2](sprites/ashcap_c2.png) | fire |
| 21 | Elder Ember Bat | [ember_bat_w3](sprites/ember_bat_w3.png) | fire |
| 22 | Elder Slag Golem | [slag_golem_w3](sprites/slag_golem_w3.png) | fire |
| 23 | Elder Cinder Jelly | [cinder_jelly_w3](sprites/cinder_jelly_w3.png) | fire |
| 24 | Elder Ashcap | [ashcap_w3](sprites/ashcap_w3.png) | fire |
| 25 | Magma Boar Chief | [magma_boar_c3](sprites/magma_boar_c3.png) | fire |
| 26 | Feral Snow Wisp | [snow_wisp_w1](sprites/snow_wisp_w1.png) | water |
| 27 | Feral Ice Crab | [ice_crab_w1](sprites/ice_crab_w1.png) | water |
| 28 | Feral Frost Hopper | [frost_hopper_w1](sprites/frost_hopper_w1.png) | water |
| 29 | Feral Glacier Brute | [glacier_brute_w1](sprites/glacier_brute_w1.png) | water |
| 30 | Blizzard Wyvern Chief | [blizzard_wyvern_c1](sprites/blizzard_wyvern_c1.png) | water |
| 31 | Dire Frost Hopper | [frost_hopper_w2](sprites/frost_hopper_w2.png) | water |
| 32 | Dire Glacier Brute | [glacier_brute_w2](sprites/glacier_brute_w2.png) | water |
| 33 | Dire Rime Knight | [rime_knight_w2](sprites/rime_knight_w2.png) | water |
| 34 | Dire Blizzard Wyvern | [blizzard_wyvern_w2](sprites/blizzard_wyvern_w2.png) | water |
| 35 | Ice Crab Chief | [ice_crab_c2](sprites/ice_crab_c2.png) | water |
| 36 | Elder Rime Knight | [rime_knight_w3](sprites/rime_knight_w3.png) | water |
| 37 | Elder Blizzard Wyvern | [blizzard_wyvern_w3](sprites/blizzard_wyvern_w3.png) | water |
| 38 | Elder Snow Wisp | [snow_wisp_w3](sprites/snow_wisp_w3.png) | water |
| 39 | Elder Ice Crab | [ice_crab_w3](sprites/ice_crab_w3.png) | water |
| 40 | Glacier Brute Chief | [glacier_brute_c3](sprites/glacier_brute_c3.png) | water |

### Set 5

![Kin set 5](preview/kin-05.gif)

| Slot | Name | Sprite ID | Element |
|---|---|---|---|
| 1 | Feral Gloomcap | [gloomcap_w1](sprites/gloomcap_w1.png) | plant |
| 2 | Feral Shade Bat | [shade_bat_w1](sprites/shade_bat_w1.png) | dark |
| 3 | Feral Thorn Stalker | [thorn_stalker_w1](sprites/thorn_stalker_w1.png) | plant |
| 4 | Feral Night Mite | [night_mite_w1](sprites/night_mite_w1.png) | dark |
| 5 | Dread Golem Chief | [dread_golem_c1](sprites/dread_golem_c1.png) | dark |
| 6 | Dire Thorn Stalker | [thorn_stalker_w2](sprites/thorn_stalker_w2.png) | plant |
| 7 | Dire Night Mite | [night_mite_w2](sprites/night_mite_w2.png) | dark |
| 8 | Dire Grave Sentinel | [grave_sentinel_w2](sprites/grave_sentinel_w2.png) | dark |
| 9 | Dire Dread Golem | [dread_golem_w2](sprites/dread_golem_w2.png) | dark |
| 10 | Shade Bat Chief | [shade_bat_c2](sprites/shade_bat_c2.png) | dark |
| 11 | Elder Grave Sentinel | [grave_sentinel_w3](sprites/grave_sentinel_w3.png) | dark |
| 12 | Elder Dread Golem | [dread_golem_w3](sprites/dread_golem_w3.png) | dark |
| 13 | Elder Gloomcap | [gloomcap_w3](sprites/gloomcap_w3.png) | plant |
| 14 | Elder Shade Bat | [shade_bat_w3](sprites/shade_bat_w3.png) | dark |
| 15 | Night Mite Chief | [night_mite_c3](sprites/night_mite_c3.png) | dark |
| 16 | Feral Spark Sprite | [spark_sprite_w1](sprites/spark_sprite_w1.png) | light |
| 17 | Feral Thunder Hopper | [thunder_hopper_w1](sprites/thunder_hopper_w1.png) | light |
| 18 | Feral Gale Wyvern | [gale_wyvern_w1](sprites/gale_wyvern_w1.png) | light |
| 19 | Feral Storm Crab | [storm_crab_w1](sprites/storm_crab_w1.png) | water |
| 20 | Tempest Phantom Chief | [tempest_phantom_c1](sprites/tempest_phantom_c1.png) | light |
| 21 | Dire Gale Wyvern | [gale_wyvern_w2](sprites/gale_wyvern_w2.png) | light |
| 22 | Dire Storm Crab | [storm_crab_w2](sprites/storm_crab_w2.png) | water |
| 23 | Dire Volt Golem | [volt_golem_w2](sprites/volt_golem_w2.png) | light |
| 24 | Dire Tempest Phantom | [tempest_phantom_w2](sprites/tempest_phantom_w2.png) | light |
| 25 | Thunder Hopper Chief | [thunder_hopper_c2](sprites/thunder_hopper_c2.png) | light |
| 26 | Elder Volt Golem | [volt_golem_w3](sprites/volt_golem_w3.png) | light |
| 27 | Elder Tempest Phantom | [tempest_phantom_w3](sprites/tempest_phantom_w3.png) | light |
| 28 | Elder Spark Sprite | [spark_sprite_w3](sprites/spark_sprite_w3.png) | light |
| 29 | Elder Thunder Hopper | [thunder_hopper_w3](sprites/thunder_hopper_w3.png) | light |
| 30 | Storm Crab Chief | [storm_crab_c3](sprites/storm_crab_c3.png) | water |
| 31 | Feral Void Jelly | [void_jelly_w1](sprites/void_jelly_w1.png) | dark |
| 32 | Feral Abyss Mite | [abyss_mite_w1](sprites/abyss_mite_w1.png) | dark |
| 33 | Feral Rift Stalker | [rift_stalker_w1](sprites/rift_stalker_w1.png) | dark |
| 34 | Feral Null Wisp | [null_wisp_w1](sprites/null_wisp_w1.png) | dark |
| 35 | Chasm Brute Chief | [chasm_brute_c1](sprites/chasm_brute_c1.png) | dark |
| 36 | Dire Rift Stalker | [rift_stalker_w2](sprites/rift_stalker_w2.png) | dark |
| 37 | Dire Null Wisp | [null_wisp_w2](sprites/null_wisp_w2.png) | dark |
| 38 | Dire Abyss Knight | [abyss_knight_w2](sprites/abyss_knight_w2.png) | dark |
| 39 | Dire Chasm Brute | [chasm_brute_w2](sprites/chasm_brute_w2.png) | dark |
| 40 | Abyss Mite Chief | [abyss_mite_c2](sprites/abyss_mite_c2.png) | dark |

### Set 6

![Kin set 6](preview/kin-06.gif)

| Slot | Name | Sprite ID | Element |
|---|---|---|---|
| 1 | Elder Abyss Knight | [abyss_knight_w3](sprites/abyss_knight_w3.png) | dark |
| 2 | Elder Chasm Brute | [chasm_brute_w3](sprites/chasm_brute_w3.png) | dark |
| 3 | Elder Void Jelly | [void_jelly_w3](sprites/void_jelly_w3.png) | dark |
| 4 | Elder Abyss Mite | [abyss_mite_w3](sprites/abyss_mite_w3.png) | dark |
| 5 | Null Wisp Chief | [null_wisp_c3](sprites/null_wisp_c3.png) | dark |
| 6 | Feral Halo Sprite | [halo_sprite_w1](sprites/halo_sprite_w1.png) | light |
| 7 | Feral Sun Jelly | [sun_jelly_w1](sprites/sun_jelly_w1.png) | fire |
| 8 | Feral Dawn Wyvern | [dawn_wyvern_w1](sprites/dawn_wyvern_w1.png) | fire |
| 9 | Feral Seraph Knight | [seraph_knight_w1](sprites/seraph_knight_w1.png) | light |
| 10 | Zenith Guardian Chief | [zenith_guardian_c1](sprites/zenith_guardian_c1.png) | light |
| 11 | Dire Dawn Wyvern | [dawn_wyvern_w2](sprites/dawn_wyvern_w2.png) | fire |
| 12 | Dire Seraph Knight | [seraph_knight_w2](sprites/seraph_knight_w2.png) | light |
| 13 | Dire Aurora Golem | [aurora_golem_w2](sprites/aurora_golem_w2.png) | light |
| 14 | Dire Zenith Guardian | [zenith_guardian_w2](sprites/zenith_guardian_w2.png) | light |
| 15 | Sun Jelly Chief | [sun_jelly_c2](sprites/sun_jelly_c2.png) | fire |
| 16 | Elder Aurora Golem | [aurora_golem_w3](sprites/aurora_golem_w3.png) | light |
| 17 | Elder Zenith Guardian | [zenith_guardian_w3](sprites/zenith_guardian_w3.png) | light |
| 18 | Elder Halo Sprite | [halo_sprite_w3](sprites/halo_sprite_w3.png) | light |
| 19 | Elder Sun Jelly | [sun_jelly_w3](sprites/sun_jelly_w3.png) | fire |
| 20 | Seraph Knight Chief | [seraph_knight_c3](sprites/seraph_knight_c3.png) | light |
| 21 | Feral Null Jelly | [null_jelly_w1](sprites/null_jelly_w1.png) | dark |
| 22 | Feral Shade Hopper | [shade_hopper_w1](sprites/shade_hopper_w1.png) | dark |
| 23 | Feral Void Bat | [void_bat_w1](sprites/void_bat_w1.png) | dark |
| 24 | Feral Rift Crab | [rift_crab_w1](sprites/rift_crab_w1.png) | dark |
| 25 | Void Golem Chief | [void_golem_c1](sprites/void_golem_c1.png) | dark |
| 26 | Dire Void Bat | [void_bat_w2](sprites/void_bat_w2.png) | dark |
| 27 | Dire Rift Crab | [rift_crab_w2](sprites/rift_crab_w2.png) | dark |
| 28 | Dire Hollow Knight | [hollow_knight_w2](sprites/hollow_knight_w2.png) | dark |
| 29 | Dire Void Golem | [void_golem_w2](sprites/void_golem_w2.png) | dark |
| 30 | Shade Hopper Chief | [shade_hopper_c2](sprites/shade_hopper_c2.png) | dark |
| 31 | Elder Hollow Knight | [hollow_knight_w3](sprites/hollow_knight_w3.png) | dark |
| 32 | Elder Void Golem | [void_golem_w3](sprites/void_golem_w3.png) | dark |
| 33 | Elder Null Jelly | [null_jelly_w3](sprites/null_jelly_w3.png) | dark |
| 34 | Elder Shade Hopper | [shade_hopper_w3](sprites/shade_hopper_w3.png) | dark |
| 35 | Rift Crab Chief | [rift_crab_c3](sprites/rift_crab_c3.png) | dark |
| 36 | Feral Magma Jelly | [magma_jelly_w1](sprites/magma_jelly_w1.png) | fire |
| 37 | Feral Hellhound | [hellhound_w1](sprites/hellhound_w1.png) | fire |
| 38 | Feral Cinder Imp | [cinder_imp_w1](sprites/cinder_imp_w1.png) | fire |
| 39 | Feral Flame Wyvern | [flame_wyvern_w1](sprites/flame_wyvern_w1.png) | fire |
| 40 | Ash Titan Chief | [ash_titan_c1](sprites/ash_titan_c1.png) | fire |

### Set 7

![Kin set 7](preview/kin-07.gif)

| Slot | Name | Sprite ID | Element |
|---|---|---|---|
| 1 | Dire Cinder Imp | [cinder_imp_w2](sprites/cinder_imp_w2.png) | fire |
| 2 | Dire Flame Wyvern | [flame_wyvern_w2](sprites/flame_wyvern_w2.png) | fire |
| 3 | Dire Brimstone Golem | [brimstone_golem_w2](sprites/brimstone_golem_w2.png) | fire |
| 4 | Dire Ash Titan | [ash_titan_w2](sprites/ash_titan_w2.png) | fire |
| 5 | Hellhound Chief | [hellhound_c2](sprites/hellhound_c2.png) | fire |
| 6 | Elder Brimstone Golem | [brimstone_golem_w3](sprites/brimstone_golem_w3.png) | fire |
| 7 | Elder Ash Titan | [ash_titan_w3](sprites/ash_titan_w3.png) | fire |
| 8 | Elder Magma Jelly | [magma_jelly_w3](sprites/magma_jelly_w3.png) | fire |
| 9 | Elder Hellhound | [hellhound_w3](sprites/hellhound_w3.png) | fire |
| 10 | Flame Wyvern Chief | [flame_wyvern_c3](sprites/flame_wyvern_c3.png) | fire |
| 11 | Feral Frost Jelly | [frost_jelly_w1](sprites/frost_jelly_w1.png) | water |
| 12 | Feral Ice Wisp | [ice_wisp_w1](sprites/ice_wisp_w1.png) | water |
| 13 | Feral Glacier Crab | [glacier_crab_w1](sprites/glacier_crab_w1.png) | water |
| 14 | Feral Rime Wolf | [rime_wolf_w1](sprites/rime_wolf_w1.png) | water |
| 15 | Glacier Titan Chief | [glacier_titan_c1](sprites/glacier_titan_c1.png) | water |
| 16 | Dire Glacier Crab | [glacier_crab_w2](sprites/glacier_crab_w2.png) | water |
| 17 | Dire Rime Wolf | [rime_wolf_w2](sprites/rime_wolf_w2.png) | water |
| 18 | Dire Frost Knight | [frost_knight_w2](sprites/frost_knight_w2.png) | water |
| 19 | Dire Glacier Titan | [glacier_titan_w2](sprites/glacier_titan_w2.png) | water |
| 20 | Ice Wisp Chief | [ice_wisp_c2](sprites/ice_wisp_c2.png) | water |
| 21 | Feral Moss Jelly | [moss_jelly_w1](sprites/moss_jelly_w1.png) | dark |
| 22 | Feral Elder Capling | [elder_capling_w1](sprites/elder_capling_w1.png) | dark |
| 23 | Feral Thorn Beast | [thorn_beast_w1](sprites/thorn_beast_w1.png) | dark |
| 24 | Feral Grove Widow | [grove_widow_w1](sprites/grove_widow_w1.png) | dark |
| 25 | Elder Warden Chief | [elder_warden_c1](sprites/elder_warden_c1.png) | dark |
| 26 | Dire Thorn Beast | [thorn_beast_w2](sprites/thorn_beast_w2.png) | dark |
| 27 | Dire Grove Widow | [grove_widow_w2](sprites/grove_widow_w2.png) | dark |
| 28 | Dire Ancient Ent | [ancient_ent_w2](sprites/ancient_ent_w2.png) | dark |
| 29 | Dire Elder Warden | [elder_warden_w2](sprites/elder_warden_w2.png) | dark |
| 30 | Elder Capling Chief | [elder_capling_c2](sprites/elder_capling_c2.png) | dark |
| 31 | Feral Dawn Jelly | [dawn_jelly_w1](sprites/dawn_jelly_w1.png) | light |
| 32 | Feral Seraph Sprite | [seraph_sprite_w1](sprites/seraph_sprite_w1.png) | light |
| 33 | Feral Sun Wyvern | [sun_wyvern_w1](sprites/sun_wyvern_w1.png) | light |
| 34 | Feral Eternal Knight | [eternal_knight_w1](sprites/eternal_knight_w1.png) | light |
| 35 | Throne Guardian Chief | [throne_guardian_c1](sprites/throne_guardian_c1.png) | light |
| 36 | Dire Sun Wyvern | [sun_wyvern_w2](sprites/sun_wyvern_w2.png) | light |
| 37 | Dire Eternal Knight | [eternal_knight_w2](sprites/eternal_knight_w2.png) | light |
| 38 | Dire Time Golem | [time_golem_w2](sprites/time_golem_w2.png) | light |
| 39 | Dire Throne Guardian | [throne_guardian_w2](sprites/throne_guardian_w2.png) | light |
| 40 | Seraph Sprite Chief | [seraph_sprite_c2](sprites/seraph_sprite_c2.png) | light |


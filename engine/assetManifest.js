/**
 * Canonical CC0 Poly Haven asset manifest for the Photorealistic Three.js Engine.
 * All files are cached locally under ./assets/models/, ./assets/hdri/, and ./assets/textures/
 * so they are downloaded once and reused across all episodes.
 */

export const ASSET_MANIFEST = {
  models: {
    // Bedroom props
    bed: { polyhavenId: 'GothicBed_01', resolution: '1k', localPath: 'assets/models/bed.glb' },
    nightstand: { polyhavenId: 'ClassicNightstand_01', resolution: '1k', localPath: 'assets/models/nightstand.glb' },
    lamp: { polyhavenId: 'desk_lamp_arm_01', resolution: '1k', localPath: 'assets/models/lamp.glb' },
    clock: { polyhavenId: 'alarm_clock_01', resolution: '1k', localPath: 'assets/models/clock.glb' },

    // Cafe / Sidewalk outdoor props
    cafe_table_set: { polyhavenId: 'outdoor_table_chair_set_01', resolution: '1k', localPath: 'assets/models/cafe_table_set.glb' },
    park_bench: { polyhavenId: 'painted_wooden_bench', resolution: '1k', localPath: 'assets/models/park_bench.glb' },
    street_lamp: { polyhavenId: 'street_lamp_01', resolution: '1k', localPath: 'assets/models/street_lamp.glb' },
    tree: { polyhavenId: 'quiver_tree_02', resolution: '1k', localPath: 'assets/models/tree.glb' },
    shrub: { polyhavenId: 'shrub_02', resolution: '1k', localPath: 'assets/models/shrub.glb' },
    potted_plant: { polyhavenId: 'potted_plant_02', resolution: '1k', localPath: 'assets/models/potted_plant.glb' },
    planter_box: { polyhavenId: 'planter_box_01', resolution: '1k', localPath: 'assets/models/planter_box.glb' },
    fire_hydrant: { polyhavenId: 'fire_hydrant', resolution: '1k', localPath: 'assets/models/fire_hydrant.glb' },

    // Brain Archive control room props
    console_desk: { polyhavenId: 'metal_office_desk', resolution: '1k', localPath: 'assets/models/console_desk.glb' },
    console_panel: { polyhavenId: 'vintage_radio_transceiver', resolution: '1k', localPath: 'assets/models/console_panel.glb' },
  },

  hdris: {
    indoor_warm: { polyhavenId: 'aft_lounge', resolution: '1k', localPath: 'assets/hdri/indoor_warm.hdr' },
    indoor_night: { polyhavenId: 'blaubeuren_night', resolution: '1k', localPath: 'assets/hdri/indoor_night.hdr' },
    outdoor_day: { polyhavenId: 'ballawley_park', resolution: '1k', localPath: 'assets/hdri/outdoor_day.hdr' },
  },

  textures: {
    wood_floor: { polyhavenId: 'laminate_floor_02', resolution: '1k', localDir: 'assets/textures/wood_floor' },
    plaster_wall: { polyhavenId: 'painted_plaster_wall', resolution: '1k', localDir: 'assets/textures/plaster_wall' },
    fabric: { polyhavenId: 'rough_linen', resolution: '1k', localDir: 'assets/textures/fabric' },
    asphalt: { polyhavenId: 'asphalt_02', resolution: '1k', localDir: 'assets/textures/asphalt' },
    sidewalk: { polyhavenId: 'brick_pavement_02', resolution: '1k', localDir: 'assets/textures/sidewalk' },
  },
};

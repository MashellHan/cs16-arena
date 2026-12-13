import { MapDefinition } from '@cs16/shared';

export const DUST_ARENA_MAP: MapDefinition = {
  name: 'de_dust_arena',
  bounds: { minX: -56, maxX: 56, minZ: -64, maxZ: 64 },
  colliders: [
    // ================= PERIMETER WALLS =================
    { id: 'wall_n', minX: -56, minY: 0, minZ: -64, maxX: 56, maxY: 10, maxZ: -62, material: 'sand_wall', blocksBullets: true, blocksMovement: true },
    { id: 'wall_s', minX: -56, minY: 0, minZ: 62, maxX: 56, maxY: 10, maxZ: 64, material: 'sand_wall', blocksBullets: true, blocksMovement: true },
    { id: 'wall_w', minX: -56, minY: 0, minZ: -62, maxX: -54, maxY: 10, maxZ: 62, material: 'sand_wall', blocksBullets: true, blocksMovement: true },
    { id: 'wall_e', minX: 54, minY: 0, minZ: -62, maxX: 56, maxY: 10, maxZ: 62, material: 'sand_wall', blocksBullets: true, blocksMovement: true },

    // ================= T SPAWN TERRACE & STEPS =================
    { id: 't_spawn_deck', minX: -20, minY: 0, minZ: 46, maxX: 20, maxY: 0.6, maxZ: 62, material: 'sand', blocksBullets: true, blocksMovement: true },
    { id: 't_step_n1', minX: -14, minY: 0, minZ: 44, maxX: 14, maxY: 0.4, maxZ: 46, material: 'sand', blocksBullets: true, blocksMovement: true },
    { id: 't_step_n2', minX: -14, minY: 0, minZ: 42, maxX: 14, maxY: 0.2, maxZ: 44, material: 'sand', blocksBullets: true, blocksMovement: true },
    { id: 't_step_w1', minX: -22, minY: 0, minZ: 46, maxX: -20, maxY: 0.4, maxZ: 58, material: 'sand', blocksBullets: true, blocksMovement: true },
    { id: 't_step_w2', minX: -24, minY: 0, minZ: 46, maxX: -22, maxY: 0.2, maxZ: 58, material: 'sand', blocksBullets: true, blocksMovement: true },
    { id: 't_step_e1', minX: 20, minY: 0, minZ: 46, maxX: 22, maxY: 0.4, maxZ: 58, material: 'sand', blocksBullets: true, blocksMovement: true },
    { id: 't_step_e2', minX: 22, minY: 0, minZ: 46, maxX: 24, maxY: 0.2, maxZ: 58, material: 'sand', blocksBullets: true, blocksMovement: true },
    { id: 't_spawn_pillar_w', minX: -19, minY: 0.6, minZ: 46, maxX: -15.5, maxY: 3.4, maxZ: 48.5, material: 'sand_wall', blocksBullets: true, blocksMovement: true },
    { id: 't_spawn_pillar_e', minX: 15.5, minY: 0.6, minZ: 46, maxX: 19, maxY: 3.4, maxZ: 48.5, material: 'sand_wall', blocksBullets: true, blocksMovement: true },

    // ================= MID & MID DOORS =================
    { id: 'mid_wall_w_s', minX: -13, minY: 0, minZ: 16, maxX: -10, maxY: 6.5, maxZ: 40, material: 'sand_wall', blocksBullets: true, blocksMovement: true },
    { id: 'mid_wall_w_lintel', minX: -13, minY: 3.6, minZ: 9, maxX: -10, maxY: 6.5, maxZ: 16, material: 'sand_wall', blocksBullets: true, blocksMovement: true },
    { id: 'mid_wall_w_n', minX: -13, minY: 0, minZ: -20, maxX: -10, maxY: 6.5, maxZ: 9, material: 'sand_wall', blocksBullets: true, blocksMovement: true },

    // Mid doors: solid metal frames + penetrable heavy wooden doors with iconic sniper gap
    { id: 'mid_frame_l', minX: -10, minY: 0, minZ: -2, maxX: -6, maxY: 4.5, maxZ: 0, material: 'door_metal', blocksBullets: true, blocksMovement: true },
    { id: 'mid_door_l', minX: -6, minY: 0, minZ: -1.6, maxX: -1.05, maxY: 4.2, maxZ: -0.4, material: 'crate_wood', blocksBullets: true, blocksMovement: true, penetrable: true },
    { id: 'mid_door_r', minX: 1.05, minY: 0, minZ: -1.6, maxX: 6, maxY: 4.2, maxZ: -0.4, material: 'crate_wood', blocksBullets: true, blocksMovement: true, penetrable: true },
    { id: 'mid_frame_r', minX: 6, minY: 0, minZ: -2, maxX: 10, maxY: 4.5, maxZ: 0, material: 'door_metal', blocksBullets: true, blocksMovement: true },
    { id: 'mid_door_lintel', minX: -10, minY: 4.2, minZ: -2, maxX: 10, maxY: 7.0, maxZ: 0, material: 'sand_wall', blocksBullets: true, blocksMovement: true },

    // Mid East wall (separates Mid from Long House) & Xbox
    { id: 'mid_wall_e_s', minX: 10, minY: 0, minZ: 20, maxX: 13, maxY: 6.5, maxZ: 40, material: 'sand_wall', blocksBullets: true, blocksMovement: true },
    { id: 'mid_xbox', minX: 1.8, minY: 0, minZ: 11.5, maxX: 4.6, maxY: 1.35, maxZ: 14.3, material: 'crate_metal', blocksBullets: true, blocksMovement: true },
    { id: 'mid_xbox_step', minX: 4.6, minY: 0, minZ: 11.8, maxX: 6.4, maxY: 0.68, maxZ: 14.0, material: 'crate_wood', blocksBullets: true, blocksMovement: true, penetrable: true },
    { id: 'mid_t_crate', minX: -5.5, minY: 0, minZ: 24, maxX: -3.5, maxY: 1.25, maxZ: 26.5, material: 'crate_wood', blocksBullets: true, blocksMovement: true, penetrable: true },

    // ================= A SHORT / CATWALK =================
    { id: 'cat_step_1', minX: 10, minY: 0, minZ: 16.5, maxX: 15.5, maxY: 0.27, maxZ: 18.0, material: 'sand', blocksBullets: true, blocksMovement: true },
    { id: 'cat_step_2', minX: 10, minY: 0, minZ: 15.0, maxX: 15.5, maxY: 0.54, maxZ: 16.5, material: 'sand', blocksBullets: true, blocksMovement: true },
    { id: 'cat_step_3', minX: 10, minY: 0, minZ: 13.5, maxX: 15.5, maxY: 0.81, maxZ: 15.0, material: 'sand', blocksBullets: true, blocksMovement: true },
    { id: 'cat_step_4', minX: 10, minY: 0, minZ: 12.0, maxX: 15.5, maxY: 1.08, maxZ: 13.5, material: 'sand', blocksBullets: true, blocksMovement: true },
    { id: 'cat_step_5', minX: 10, minY: 0, minZ: 10.5, maxX: 15.5, maxY: 1.35, maxZ: 12.0, material: 'sand', blocksBullets: true, blocksMovement: true },
    { id: 'cat_deck', minX: 10, minY: 0, minZ: -28, maxX: 16.5, maxY: 1.6, maxZ: 10.5, material: 'sand', blocksBullets: true, blocksMovement: true },
    { id: 'cat_parapet_w', minX: 10, minY: 1.6, minZ: -20, maxX: 10.7, maxY: 2.45, maxZ: 8.5, material: 'sand_wall', blocksBullets: true, blocksMovement: true },
    { id: 'cat_wall_e', minX: 16.5, minY: 0, minZ: -18, maxX: 18.5, maxY: 2.85, maxZ: 18, material: 'sand_wall', blocksBullets: true, blocksMovement: true },
    { id: 'short_connector', minX: 16.5, minY: 0, minZ: -30, maxX: 24, maxY: 1.6, maxZ: -20, material: 'sand', blocksBullets: true, blocksMovement: true },
    { id: 'short_crate', minX: 14.2, minY: 1.6, minZ: -23, maxX: 16.4, maxY: 2.85, maxZ: -20.8, material: 'crate_wood', blocksBullets: true, blocksMovement: true, penetrable: true },

    // ================= A LONG, LONG DOORS & PIT =================
    { id: 'long_house_w', minX: 20, minY: 0, minZ: 22, maxX: 22, maxY: 5.5, maxZ: 36, material: 'sand_wall', blocksBullets: true, blocksMovement: true },
    { id: 'long_house_s_l', minX: 22, minY: 0, minZ: 34, maxX: 25, maxY: 5.5, maxZ: 36, material: 'sand_wall', blocksBullets: true, blocksMovement: true },
    { id: 'long_house_s_r', minX: 31, minY: 0, minZ: 34, maxX: 42, maxY: 5.5, maxZ: 36, material: 'sand_wall', blocksBullets: true, blocksMovement: true },
    { id: 'long_house_s_lintel', minX: 25, minY: 3.6, minZ: 34, maxX: 31, maxY: 5.5, maxZ: 36, material: 'sand_wall', blocksBullets: true, blocksMovement: true },
    { id: 'long_house_e', minX: 40, minY: 0, minZ: 22, maxX: 42, maxY: 5.5, maxZ: 34, material: 'sand_wall', blocksBullets: true, blocksMovement: true },
    { id: 'long_house_n_l', minX: 22, minY: 0, minZ: 22, maxX: 31, maxY: 5.5, maxZ: 24, material: 'sand_wall', blocksBullets: true, blocksMovement: true },
    { id: 'long_house_n_r', minX: 38, minY: 0, minZ: 22, maxX: 40, maxY: 5.5, maxZ: 24, material: 'sand_wall', blocksBullets: true, blocksMovement: true },
    { id: 'long_house_n_lintel', minX: 31, minY: 3.6, minZ: 22, maxX: 38, maxY: 5.5, maxZ: 24, material: 'sand_wall', blocksBullets: true, blocksMovement: true },
    { id: 'long_house_roof', minX: 20, minY: 4.6, minZ: 22, maxX: 42, maxY: 5.5, maxZ: 36, material: 'concrete', blocksBullets: true, blocksMovement: true },

    { id: 'long_blue_bin', minX: 44, minY: 0, minZ: 16, maxX: 47.5, maxY: 1.45, maxZ: 19.5, material: 'crate_metal', blocksBullets: true, blocksMovement: true },
    { id: 'pit_ramp_1', minX: 41, minY: 0, minZ: 2, maxX: 43, maxY: 0.35, maxZ: 12, material: 'sand', blocksBullets: true, blocksMovement: true },
    { id: 'pit_ramp_2', minX: 43, minY: 0, minZ: 2, maxX: 45, maxY: 0.7, maxZ: 12, material: 'sand', blocksBullets: true, blocksMovement: true },
    { id: 'pit_cover_wall', minX: 45, minY: 0, minZ: 2, maxX: 46.2, maxY: 1.4, maxZ: 10, material: 'sand_wall', blocksBullets: true, blocksMovement: true },
    { id: 'pit_back_crate', minX: 49, minY: 0, minZ: 6, maxX: 52.5, maxY: 1.5, maxZ: 9.5, material: 'crate_wood', blocksBullets: true, blocksMovement: true, penetrable: true },
    { id: 'a_long_car', minX: 43, minY: 0, minZ: -15, maxX: 46.8, maxY: 1.4, maxZ: -11.5, material: 'crate_metal', blocksBullets: true, blocksMovement: true },
    { id: 'a_cross_crate', minX: 28, minY: 0, minZ: -17, maxX: 31, maxY: 1.35, maxZ: -14.5, material: 'crate_wood', blocksBullets: true, blocksMovement: true, penetrable: true },

    // ================= A SITE, RAMPS & COVER =================
    { id: 'a_site_deck', minX: 24, minY: 0, minZ: -48, maxX: 50, maxY: 1.6, maxZ: -26, material: 'sand', blocksBullets: true, blocksMovement: true },
    { id: 'a_ramp_1', minX: 35, minY: 0, minZ: -20, maxX: 48, maxY: 0.32, maxZ: -18, material: 'sand', blocksBullets: true, blocksMovement: true },
    { id: 'a_ramp_2', minX: 35, minY: 0, minZ: -22, maxX: 48, maxY: 0.64, maxZ: -20, material: 'sand', blocksBullets: true, blocksMovement: true },
    { id: 'a_ramp_3', minX: 35, minY: 0, minZ: -24, maxX: 48, maxY: 0.96, maxZ: -22, material: 'sand', blocksBullets: true, blocksMovement: true },
    { id: 'a_ramp_4', minX: 35, minY: 0, minZ: -26, maxX: 48, maxY: 1.28, maxZ: -24, material: 'sand', blocksBullets: true, blocksMovement: true },

    { id: 'ct_a_ramp_1', minX: 24, minY: 0, minZ: -50, maxX: 32, maxY: 1.28, maxZ: -48, material: 'sand', blocksBullets: true, blocksMovement: true },
    { id: 'ct_a_ramp_2', minX: 24, minY: 0, minZ: -52, maxX: 32, maxY: 0.96, maxZ: -50, material: 'sand', blocksBullets: true, blocksMovement: true },
    { id: 'ct_a_ramp_3', minX: 24, minY: 0, minZ: -54, maxX: 32, maxY: 0.64, maxZ: -52, material: 'sand', blocksBullets: true, blocksMovement: true },
    { id: 'ct_a_ramp_4', minX: 24, minY: 0, minZ: -56, maxX: 32, maxY: 0.32, maxZ: -54, material: 'sand', blocksBullets: true, blocksMovement: true },

    { id: 'a_crate_double', minX: 33.5, minY: 1.6, minZ: -39.5, maxX: 36.8, maxY: 3.9, maxZ: -36.2, material: 'crate_wood', blocksBullets: true, blocksMovement: true, penetrable: true },
    { id: 'a_crate_step', minX: 36.8, minY: 1.6, minZ: -39.5, maxX: 39.0, maxY: 2.75, maxZ: -37.0, material: 'crate_wood', blocksBullets: true, blocksMovement: true, penetrable: true },
    { id: 'a_crate_default', minX: 29.0, minY: 1.6, minZ: -34.0, maxX: 31.6, maxY: 2.95, maxZ: -31.5, material: 'crate_metal', blocksBullets: true, blocksMovement: true },
    { id: 'a_goose_wall', minX: 46.5, minY: 1.6, minZ: -48, maxX: 50, maxY: 5.2, maxZ: -42, material: 'sand_wall', blocksBullets: true, blocksMovement: true },
    { id: 'a_site_back_wall', minX: 34, minY: 1.6, minZ: -50, maxX: 46.5, maxY: 5.2, maxZ: -48, material: 'sand_wall', blocksBullets: true, blocksMovement: true },

    // ================= CT SPAWN & CT MID =================
    { id: 'ct_a_divider', minX: 17, minY: 0, minZ: -46, maxX: 20, maxY: 5.2, maxZ: -32, material: 'sand_wall', blocksBullets: true, blocksMovement: true },
    { id: 'ct_mid_crate', minX: 3.5, minY: 0, minZ: -34, maxX: 6.8, maxY: 1.45, maxZ: -31, material: 'crate_wood', blocksBullets: true, blocksMovement: true, penetrable: true },
    { id: 'ct_spawn_crate', minX: -5.5, minY: 0, minZ: -44, maxX: -2.5, maxY: 1.35, maxZ: -41, material: 'crate_metal', blocksBullets: true, blocksMovement: true },

    // ================= B TUNNELS & LOWER TUNNELS =================
    { id: 'b_tun_w', minX: -54, minY: 0, minZ: -18, maxX: -51, maxY: 5.5, maxZ: 36, material: 'brick', blocksBullets: true, blocksMovement: true },
    { id: 'b_tun_e_n', minX: -25, minY: 0, minZ: -18, maxX: -22, maxY: 5.5, maxZ: 8, material: 'brick', blocksBullets: true, blocksMovement: true },
    { id: 'b_tun_e_lintel', minX: -25, minY: 3.6, minZ: 8, maxX: -22, maxY: 5.5, maxZ: 16, material: 'brick', blocksBullets: true, blocksMovement: true },
    { id: 'b_tun_e_s', minX: -25, minY: 0, minZ: 16, maxX: -22, maxY: 5.5, maxZ: 36, material: 'brick', blocksBullets: true, blocksMovement: true },

    { id: 'lower_corridor_n', minX: -22, minY: 0, minZ: 6, maxX: -13, maxY: 5.5, maxZ: 8, material: 'brick', blocksBullets: true, blocksMovement: true },
    { id: 'lower_corridor_s', minX: -22, minY: 0, minZ: 16, maxX: -13, maxY: 5.5, maxZ: 18, material: 'brick', blocksBullets: true, blocksMovement: true },
    { id: 'lower_corridor_roof', minX: -22, minY: 3.6, minZ: 8, maxX: -13, maxY: 5.5, maxZ: 16, material: 'concrete', blocksBullets: true, blocksMovement: true },

    { id: 'b_tun_s_l', minX: -51, minY: 0, minZ: 34, maxX: -40, maxY: 5.5, maxZ: 36, material: 'brick', blocksBullets: true, blocksMovement: true },
    { id: 'b_tun_s_r', minX: -31, minY: 0, minZ: 34, maxX: -25, maxY: 5.5, maxZ: 36, material: 'brick', blocksBullets: true, blocksMovement: true },
    { id: 'b_tun_s_lintel', minX: -40, minY: 3.6, minZ: 34, maxX: -31, maxY: 5.5, maxZ: 36, material: 'brick', blocksBullets: true, blocksMovement: true },

    { id: 'b_tun_n_l', minX: -51, minY: 0, minZ: -18, maxX: -41, maxY: 5.5, maxZ: -16, material: 'brick', blocksBullets: true, blocksMovement: true },
    { id: 'b_tun_n_r', minX: -32, minY: 0, minZ: -18, maxX: -25, maxY: 5.5, maxZ: -16, material: 'brick', blocksBullets: true, blocksMovement: true },
    { id: 'b_tun_n_lintel', minX: -41, minY: 3.6, minZ: -18, maxX: -32, maxY: 5.5, maxZ: -16, material: 'brick', blocksBullets: true, blocksMovement: true },

    { id: 'b_tun_roof', minX: -51, minY: 4.5, minZ: -16, maxX: -25, maxY: 5.5, maxZ: 34, material: 'concrete', blocksBullets: true, blocksMovement: true },
    { id: 'b_tun_pillar', minX: -36, minY: 0, minZ: 2, maxX: -33, maxY: 4.5, maxZ: 5, material: 'concrete', blocksBullets: true, blocksMovement: true },
    { id: 'b_tun_crate', minX: -46, minY: 0, minZ: 16, maxX: -43.5, maxY: 1.35, maxZ: 18.5, material: 'crate_wood', blocksBullets: true, blocksMovement: true, penetrable: true },

    // ================= B SITE, PLATFORM, WINDOW, DOORS & COVER =================
    { id: 'b_plat_deck', minX: -54, minY: 0, minZ: -54, maxX: -40, maxY: 0.8, maxZ: -36, material: 'sand', blocksBullets: true, blocksMovement: true },
    { id: 'b_plat_step_e', minX: -40, minY: 0, minZ: -50, maxX: -38, maxY: 0.4, maxZ: -38, material: 'sand', blocksBullets: true, blocksMovement: true },
    { id: 'b_plat_step_s', minX: -50, minY: 0, minZ: -36, maxX: -40, maxY: 0.4, maxZ: -34, material: 'sand', blocksBullets: true, blocksMovement: true },

    { id: 'b_wall_s', minX: -25, minY: 0, minZ: -26, maxX: -22, maxY: 5.5, maxZ: -18, material: 'sand_wall', blocksBullets: true, blocksMovement: true },
    { id: 'b_window_sill', minX: -25, minY: 0, minZ: -31, maxX: -22, maxY: 1.0, maxZ: -26, material: 'sand_wall', blocksBullets: true, blocksMovement: true },
    { id: 'b_window_lintel', minX: -25, minY: 3.2, minZ: -31, maxX: -22, maxY: 5.5, maxZ: -26, material: 'sand_wall', blocksBullets: true, blocksMovement: true },
    { id: 'b_window_step_in', minX: -27.2, minY: 0, minZ: -30.5, maxX: -25, maxY: 0.55, maxZ: -26.5, material: 'crate_wood', blocksBullets: true, blocksMovement: true, penetrable: true },
    { id: 'b_window_step_out', minX: -22, minY: 0, minZ: -30.5, maxX: -19.8, maxY: 0.55, maxZ: -26.5, material: 'crate_wood', blocksBullets: true, blocksMovement: true, penetrable: true },

    { id: 'b_pillar_mid', minX: -25, minY: 0, minZ: -36, maxX: -22, maxY: 5.5, maxZ: -31, material: 'sand_wall', blocksBullets: true, blocksMovement: true },
    { id: 'b_door_s', minX: -25, minY: 0, minZ: -37, maxX: -22, maxY: 3.6, maxZ: -36, material: 'door_metal', blocksBullets: true, blocksMovement: true, penetrable: true },
    { id: 'b_door_n', minX: -25, minY: 0, minZ: -42, maxX: -22, maxY: 3.6, maxZ: -41, material: 'door_metal', blocksBullets: true, blocksMovement: true, penetrable: true },
    { id: 'b_door_lintel', minX: -25, minY: 3.6, minZ: -42, maxX: -22, maxY: 5.5, maxZ: -36, material: 'sand_wall', blocksBullets: true, blocksMovement: true },
    { id: 'b_wall_n', minX: -25, minY: 0, minZ: -56, maxX: -22, maxY: 5.5, maxZ: -42, material: 'sand_wall', blocksBullets: true, blocksMovement: true },

    { id: 'b_crate_double', minX: -36.2, minY: 0, minZ: -38.5, maxX: -32.8, maxY: 2.3, maxZ: -35.2, material: 'crate_metal', blocksBullets: true, blocksMovement: true },
    { id: 'b_crate_tunnel', minX: -43.2, minY: 0, minZ: -29.0, maxX: -40.5, maxY: 1.35, maxZ: -26.5, material: 'crate_wood', blocksBullets: true, blocksMovement: true, penetrable: true },
    { id: 'b_crate_back', minX: -49.0, minY: 0.8, minZ: -48.0, maxX: -45.5, maxY: 2.2, maxZ: -44.5, material: 'crate_metal', blocksBullets: true, blocksMovement: true },
  ],
  bombSites: [
    { id: 'A', center: { x: 37, y: 1.6, z: -33.5 }, minX: 28, maxX: 46, minY: 1.4, maxY: 5.5, minZ: -45, maxZ: -28 },
    { id: 'B', center: { x: -39, y: 0, z: -41 }, minX: -49, maxX: -27, minY: -0.2, maxY: 4.5, minZ: -51, maxZ: -26 },
  ],
  spawns: [
    { team: 'CT', position: { x: 0, y: 0, z: -52 }, yaw: Math.PI },
    { team: 'CT', position: { x: 4, y: 0, z: -51 }, yaw: Math.PI },
    { team: 'CT', position: { x: -4, y: 0, z: -51 }, yaw: Math.PI },
    { team: 'CT', position: { x: 8, y: 0, z: -53 }, yaw: Math.PI },
    { team: 'CT', position: { x: -8, y: 0, z: -53 }, yaw: Math.PI },
    { team: 'T', position: { x: 0, y: 0.6, z: 52 }, yaw: 0 },
    { team: 'T', position: { x: 4, y: 0.6, z: 53 }, yaw: 0 },
    { team: 'T', position: { x: -4, y: 0.6, z: 53 }, yaw: 0 },
    { team: 'T', position: { x: 8, y: 0.6, z: 51 }, yaw: 0 },
    { team: 'T', position: { x: -8, y: 0.6, z: 51 }, yaw: 0 },
  ],
  waypoints: [
    // T Spawn & Approaches
    { id: 't_spawn', position: { x: 0, y: 0.6, z: 51 }, neighbors: ['t_mid_entry', 't_long_entry', 't_b_approach'], area: 'T_SPAWN' },
    { id: 't_mid_entry', position: { x: 0, y: 0, z: 39 }, neighbors: ['t_spawn', 'mid_south'], area: 'MID' },
    { id: 'mid_south', position: { x: 0, y: 0, z: 22 }, neighbors: ['t_mid_entry', 'mid_doors', 'catwalk_base', 'lower_tunnels'], area: 'MID', cover: true },
    { id: 'mid_doors', position: { x: 0, y: 0, z: 0 }, neighbors: ['mid_south', 'ct_mid'], area: 'MID_DOORS', cover: true },
    { id: 'ct_mid', position: { x: 0, y: 0, z: -28 }, neighbors: ['mid_doors', 'ct_spawn', 'b_doors_outside'], area: 'CT_SPAWN', cover: true },
    { id: 'ct_spawn', position: { x: 0, y: 0, z: -51 }, neighbors: ['ct_mid', 'ct_a_base', 'b_doors_outside'], area: 'CT_SPAWN' },

    // A Short / Catwalk
    { id: 'catwalk_base', position: { x: 12.5, y: 0, z: 18.8 }, neighbors: ['mid_south', 'catwalk_stairs'], area: 'CATWALK' },
    { id: 'catwalk_stairs', position: { x: 12.5, y: 0.81, z: 14 }, neighbors: ['catwalk_base', 'catwalk'], area: 'CATWALK' },
    { id: 'catwalk', position: { x: 12.5, y: 1.6, z: -6 }, neighbors: ['catwalk_stairs', 'catwalk_turn'], area: 'CATWALK', cover: true },
    { id: 'catwalk_turn', position: { x: 12.5, y: 1.6, z: -24.5 }, neighbors: ['catwalk', 'a_short'], area: 'CATWALK' },
    { id: 'a_short', position: { x: 20, y: 1.6, z: -27 }, neighbors: ['catwalk_turn', 'a_site'], area: 'CATWALK' },

    // A Long & Pit
    { id: 't_long_entry', position: { x: 28, y: 0, z: 40 }, neighbors: ['t_spawn', 'long_house_in'], area: 'A_LONG' },
    { id: 'long_house_in', position: { x: 28, y: 0, z: 34 }, neighbors: ['t_long_entry', 'long_house_out'], area: 'A_LONG' },
    { id: 'long_house_out', position: { x: 34.5, y: 0, z: 23 }, neighbors: ['long_house_in', 'a_long_mid'], area: 'A_LONG', cover: true },
    { id: 'a_long_mid', position: { x: 39, y: 0, z: 10 }, neighbors: ['long_house_out', 'a_long_pit', 'a_long_cross'], area: 'A_LONG' },
    { id: 'a_long_pit', position: { x: 43.5, y: 0.7, z: 6.0 }, neighbors: ['a_long_mid', 'a_long_cross'], area: 'A_LONG', cover: true },
    { id: 'a_long_cross', position: { x: 40, y: 0, z: -10 }, neighbors: ['a_long_mid', 'a_long_pit', 'a_ramp'], area: 'A_LONG', cover: true },
    { id: 'a_ramp', position: { x: 41, y: 1.28, z: -24.5 }, neighbors: ['a_long_cross', 'a_site'], area: 'A_SITE' },
    { id: 'a_site', position: { x: 37, y: 1.6, z: -33.5 }, neighbors: ['a_ramp', 'a_short', 'a_site_ct_top'], area: 'A_SITE', cover: true },
    { id: 'a_site_ct_top', position: { x: 27.5, y: 1.6, z: -42 }, neighbors: ['a_site', 'ct_a_ramp'], area: 'A_SITE' },
    { id: 'ct_a_ramp', position: { x: 28, y: 0.96, z: -51 }, neighbors: ['a_site_ct_top', 'ct_a_base'], area: 'CT_SPAWN' },
    { id: 'ct_a_base', position: { x: 28, y: 0, z: -58 }, neighbors: ['ct_a_ramp', 'ct_spawn'], area: 'CT_SPAWN' },

    // B Tunnels, Lower Tunnels & B Site
    { id: 't_b_approach', position: { x: -35, y: 0, z: 40 }, neighbors: ['t_spawn', 'b_tunnels_south'], area: 'B_TUNNELS' },
    { id: 'b_tunnels_south', position: { x: -35.5, y: 0, z: 26 }, neighbors: ['t_b_approach', 'b_tunnels'], area: 'B_TUNNELS' },
    { id: 'lower_tunnels', position: { x: -17.5, y: 0, z: 12 }, neighbors: ['mid_south', 'b_tunnels'], area: 'B_TUNNELS', cover: true },
    { id: 'b_tunnels', position: { x: -39, y: 0, z: 4 }, neighbors: ['b_tunnels_south', 'lower_tunnels', 'b_tunnels_exit'], area: 'B_TUNNELS', cover: true },
    { id: 'b_tunnels_exit', position: { x: -36.5, y: 0, z: -17 }, neighbors: ['b_tunnels', 'b_site'], area: 'B_TUNNELS' },
    { id: 'b_site', position: { x: -39, y: 0, z: -41 }, neighbors: ['b_tunnels_exit', 'b_site_plat', 'b_doors'], area: 'B_SITE', cover: true },
    { id: 'b_site_plat', position: { x: -44, y: 0.8, z: -42 }, neighbors: ['b_site'], area: 'B_SITE', cover: true },
    { id: 'b_doors', position: { x: -23.5, y: 0, z: -39 }, neighbors: ['b_site', 'b_doors_outside'], area: 'B_SITE', cover: true },
    { id: 'b_doors_outside', position: { x: -18, y: 0, z: -39 }, neighbors: ['b_doors', 'ct_mid', 'ct_spawn'], area: 'CT_SPAWN' },
  ],
};

/* =====================================================================
 * 资产映射表 —— 资产 id → assets/ 下的图片文件名
 * ---------------------------------------------------------------------
 * 维护方：DSH。必须与 prompts/manifest.json 的 file 字段保持一致。
 * 剧本（src/data/story.js）里一律写资产 id，不直接写文件名。
 *
 * 《寻找五毛钱》第一卷用到的是小学教室那套；
 * 大学生小卖部那套（bg_store 等）保留给后续卷次。
 * ===================================================================== */

window.ASSET_MAP = {
  // ---- 第一卷：小学教室 ----
  bg_classroom: 'bg_classroom.png',
  bg_toilet: 'bg_toilet.png',
  bg_title_first: 'bg_title_first.png',
  bg_store: 'bg_store.png',
  bg_street: 'bg_street.png',
  bg_road: 'bg_road.png',
  bg_sewer: 'bg_sewer.png',
  bg_rooftop: 'bg_rooftop.png',
  bg_alley: 'bg_alley.png',
  bg_title: 'bg_title.png',
  bg_cosmos: 'bg_cosmos.png',

  // ---- 第一卷：角色 ----
  char_student: 'char_student.png',
  char_deskmate: 'char_deskmate.png',
  char_frontdesk: 'char_frontdesk.png',
  char_backdesk: 'char_backdesk.png',
  char_teacher: 'char_teacher.png',
  char_hooligan: 'char_hooligan.png',
  char_strawberry: 'char_strawberry.png',

  // ---- 后续卷次角色（第一卷不用）----
  char_hero: 'char_hero.png',
  char_hero_joy: 'char_hero_joy.png',
  char_aunt: 'char_aunt.png',
  char_pigeon: 'char_pigeon.png',
  char_friend: 'char_friend.png',
  char_seer: 'char_seer.png',
  char_scavenger: 'char_scavenger.png',
};

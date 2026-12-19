/* =====================================================================
 * 图鉴模块 —— 结局解锁记录（key: cywml_gallery_v1）
 * ---------------------------------------------------------------------
 * 结构（docs/UI规格.md §十）：
 *   { unlockedEndings: ["F01", "F03", "F04"], achievements: [...], updatedAt: 1763500000000 }
 *   unlockedEndings 里同时记录 失败节点（Fxx）与 结局节点（Pxx），合计 6 个图鉴条目。
 *   achievements 为成就解锁记录（附加字段，用于跨存档持久化）。
 * 新游戏 / 清除存档 都不清空图鉴。
 * 图鉴顺序：按 story.scenes 里 fail / ending 节点的出现顺序。
 * ===================================================================== */
(function () {
  'use strict';

  var KEY = 'cywml_gallery_v1';
  var cache = null;

  function storage() {
    try { return window.localStorage; } catch (e) { return null; }
  }

  function fresh() {
    return { unlockedEndings: [], achievements: [], updatedAt: 0 };
  }

  function strArray(v) {
    if (!Array.isArray(v)) return [];
    return v.filter(function (x) { return typeof x === 'string'; });
  }

  function normalize(raw) {
    var out = fresh();
    if (raw && typeof raw === 'object') {
      out.unlockedEndings = strArray(raw.unlockedEndings);
      out.achievements = strArray(raw.achievements);
      if (typeof raw.updatedAt === 'number' && isFinite(raw.updatedAt)) out.updatedAt = raw.updatedAt;
    }
    return out;
  }

  function load() {
    var raw = null;
    try {
      var st = storage();
      raw = st ? st.getItem(KEY) : null;
    } catch (e) { raw = null; }
    var parsed = null;
    if (raw) {
      try { parsed = JSON.parse(raw); } catch (e) { parsed = null; }
    }
    cache = normalize(parsed);
    return cache;
  }

  function persist() {
    try {
      var st = storage();
      if (st) st.setItem(KEY, JSON.stringify(cache));
    } catch (e) { /* ignore */ }
  }

  function data() {
    if (!cache) load();
    return cache;
  }

  /* 图鉴条目 id 顺序：fail 与 ending 节点按 scenes 出现顺序 */
  function allIds() {
    var story = window.STORY;
    if (!story || !story.scenes) return [];
    var ids = [];
    Object.keys(story.scenes).forEach(function (id) {
      var t = story.scenes[id].type;
      if (t === 'ending' || t === 'fail') ids.push(id);
    });
    return ids;
  }

  function failIds() {
    var story = window.STORY;
    return allIds().filter(function (id) {
      return story.scenes[id].type === 'fail';
    });
  }

  function endingIds() {
    var story = window.STORY;
    return allIds().filter(function (id) {
      return story.scenes[id].type === 'ending';
    });
  }

  /* 解锁一条图鉴（失败或结局）；返回是否本次新解锁 */
  function unlock(id) {
    var d = data();
    if (allIds().indexOf(id) < 0) return false;
    if (d.unlockedEndings.indexOf(id) >= 0) return false;
    d.unlockedEndings.push(id);
    d.updatedAt = Date.now();
    persist();
    return true;
  }

  function isUnlocked(id) {
    return data().unlockedEndings.indexOf(id) >= 0;
  }

  function isAchievementUnlocked(id) {
    return data().achievements.indexOf(id) >= 0;
  }

  function unlockAchievement(id) {
    var d = data();
    if (d.achievements.indexOf(id) >= 0) return false;
    d.achievements.push(id);
    d.updatedAt = Date.now();
    persist();
    return true;
  }

  /* 图鉴页条目列表（按剧本出现顺序）；
     未解锁条目只暴露占位信息，不包含任何剧情内容（不剧透） */
  function entries() {
    var story = window.STORY;
    if (!story || !story.scenes) return [];
    var d = data();
    var out = [];
    Object.keys(story.scenes).forEach(function (id) {
      var s = story.scenes[id];
      var unlocked = d.unlockedEndings.indexOf(id) >= 0;
      if (s.type === 'ending') {
        out.push({
          id: id,
          type: 'ending',
          unlocked: unlocked,
          name: unlocked ? (s.name || id) : '？？？',
          tier: unlocked ? (s.tier || '结局') : '未解锁',
          summary: unlocked ? (s.summary || '') : ''
        });
      } else if (s.type === 'fail') {
        out.push({
          id: id,
          type: 'fail',
          unlocked: unlocked,
          name: unlocked ? (s.title || id) : '？？？',
          tier: unlocked ? '失败结局' : '未解锁',
          summary: unlocked ? (s.summary || '') : ''
        });
      }
    });
    return out;
  }

  function unlockedCount() {
    return entries().filter(function (e) { return e.unlocked; }).length;
  }

  /* 成就列表（顺序按 STORY.achievements 出现顺序）；供图鉴页下半部分「成就」列表使用。
     未解锁条目只给占位信息（？？？ / 未解锁），不剧透成就名与说明 */
  function achievements() {
    var story = window.STORY;
    var list = (story && Array.isArray(story.achievements)) ? story.achievements : [];
    var d = data();
    var out = [];
    list.forEach(function (a) {
      if (!a || !a.id) return;
      var unlocked = d.achievements.indexOf(a.id) >= 0;
      out.push({
        id: a.id,
        unlocked: unlocked,
        name: unlocked ? (a.name || a.id) : '？？？',
        desc: unlocked ? (a.desc || '') : '未解锁'
      });
    });
    return out;
  }

  function achievementsUnlockedCount() {
    return achievements().filter(function (a) { return a.unlocked; }).length;
  }

  window.Gallery = {
    KEY: KEY,
    load: load,
    unlock: unlock,
    isUnlocked: isUnlocked,
    isAchievementUnlocked: isAchievementUnlocked,
    unlockAchievement: unlockAchievement,
    entries: entries,
    allIds: allIds,
    failIds: failIds,
    endingIds: endingIds,
    unlockedCount: unlockedCount,
    achievements: achievements,
    achievementsUnlockedCount: achievementsUnlockedCount
  };
})();

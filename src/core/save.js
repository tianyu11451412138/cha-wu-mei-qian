/* =====================================================================
 * 存档模块 —— localStorage 自动存档（key: cywml_save_v1）
 * ---------------------------------------------------------------------
 * 存档结构见 docs/UI规格.md §十：
 * {
 *   version: 1,
 *   nodeId: "S05",
 *   vars:   { fails: 0, asked: 1 },
 *   flags:  { asked_front: true },
 *   items:  [],
 *   failCount: 2,
 *   unlockedFails: ["F01", "F03"],
 *   updatedAt: 1763500000000
 * }
 * 附加字段（规格未列出，用于引擎内部，旧存档缺省时自动按 null 处理）：
 *   prevNode: 进入当前节点前的来源节点 id —— 结局变体 variants 按它切换
 *   failSource: 失败节点对应的来源节点 —— 「再来一次」回到这里
 *
 * 读取失败 / 数据损坏 / nodeId 在剧本里不存在 → 一律返回 null（视为无存档，不报错）
 * ===================================================================== */
(function () {
  'use strict';

  var KEY = 'cywml_save_v1';

  function storage() {
    try { return window.localStorage; } catch (e) { return null; }
  }

  function hasNode(id) {
    var story = window.STORY;
    return !!(story && story.scenes && typeof id === 'string' &&
      Object.prototype.hasOwnProperty.call(story.scenes, id));
  }

  /* 读取并校验存档；任何异常都吞掉并返回 null */
  function load() {
    var raw = null;
    try {
      var st = storage();
      raw = st ? st.getItem(KEY) : null;
    } catch (e) {
      return null;
    }
    if (!raw) return null;

    var data = null;
    try { data = JSON.parse(raw); } catch (e) { return null; }
    if (!data || typeof data !== 'object') return null;
    if (data.version !== 1) return null;
    if (typeof data.nodeId !== 'string') return null;
    if (!hasNode(data.nodeId)) return null;   // nodeId 不存在 → 视为损坏

    return {
      version: 1,
      nodeId: data.nodeId,
      // 附加字段：进入当前节点时的来源节点（变体解析）、失败来源节点（「再来一次」）
      prevNode: (typeof data.prevNode === 'string' && hasNode(data.prevNode)) ? data.prevNode : null,
      vars: (data.vars && typeof data.vars === 'object' && !Array.isArray(data.vars)) ? data.vars : {},
      flags: (data.flags && typeof data.flags === 'object' && !Array.isArray(data.flags)) ? data.flags : {},
      items: Array.isArray(data.items) ? data.items.filter(function (x) { return typeof x === 'string'; }) : [],
      failCount: (typeof data.failCount === 'number' && isFinite(data.failCount)) ? data.failCount : 0,
      unlockedFails: Array.isArray(data.unlockedFails) ? data.unlockedFails.filter(function (x) { return typeof x === 'string'; }) : [],
      failSource: (typeof data.failSource === 'string' && hasNode(data.failSource)) ? data.failSource : null,
      updatedAt: (typeof data.updatedAt === 'number' && isFinite(data.updatedAt)) ? data.updatedAt : 0
    };
  }

  function has() {
    return load() !== null;
  }

  /* 写入存档（自动补全 version / updatedAt） */
  function write(snapshot) {
    if (!snapshot || typeof snapshot !== 'object') return;
    var data = {
      version: 1,
      nodeId: snapshot.nodeId,
      prevNode: snapshot.prevNode || null,
      vars: snapshot.vars || {},
      flags: snapshot.flags || {},
      items: snapshot.items || [],
      failCount: snapshot.failCount || 0,
      unlockedFails: snapshot.unlockedFails || [],
      failSource: snapshot.failSource || null,
      updatedAt: Date.now()
    };
    try {
      var st = storage();
      if (st) st.setItem(KEY, JSON.stringify(data));
    } catch (e) { /* 存储不可用（隐私模式/配额满）时静默忽略 */ }
  }

  function clear() {
    try {
      var st = storage();
      if (st) st.removeItem(KEY);
    } catch (e) { /* ignore */ }
  }

  /* 时间戳 → "YYYY-MM-DD HH:mm" */
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function formatTime(ts) {
    if (!ts) return '';
    var d = new Date(ts);
    if (isNaN(d.getTime())) return '';
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) +
      ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  window.Save = {
    KEY: KEY,
    load: load,
    has: has,
    write: write,
    clear: clear,
    formatTime: formatTime
  };
})();

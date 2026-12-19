/* =====================================================================
 * 设置模块 —— 文字速度 / 音效 / 背景音乐 / 震动（key: cywml_settings_v1）
 * ---------------------------------------------------------------------
 * 结构：{ textSpeed: "normal", sound: true, bgm: true, shake: true }
 *   textSpeed: slow 60ms/字 | normal 30ms/字 | fast 12ms/字 | instant 0ms
 *   sound: 音效开关；bgm: 背景音乐开关（两者互相独立）
 * 所有设置即时写入 localStorage，刷新后保留。
 * ===================================================================== */
(function () {
  'use strict';

  var KEY = 'cywml_settings_v1';
  var SPEEDS = { slow: 60, normal: 30, fast: 12, instant: 0 };
  var DEFAULTS = { textSpeed: 'normal', sound: true, bgm: true, shake: true };
  var cache = null;

  function storage() {
    try { return window.localStorage; } catch (e) { return null; }
  }

  function hasSpeed(v) {
    return typeof v === 'string' && Object.prototype.hasOwnProperty.call(SPEEDS, v);
  }

  /* 把任意读到的数据归一化成合法设置 */
  function normalize(raw) {
    var out = { textSpeed: DEFAULTS.textSpeed, sound: DEFAULTS.sound, bgm: DEFAULTS.bgm, shake: DEFAULTS.shake };
    if (raw && typeof raw === 'object') {
      if (hasSpeed(raw.textSpeed)) out.textSpeed = raw.textSpeed;
      if (typeof raw.sound === 'boolean') out.sound = raw.sound;
      if (typeof raw.bgm === 'boolean') out.bgm = raw.bgm;
      if (typeof raw.shake === 'boolean') out.shake = raw.shake;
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

  function get() {
    if (!cache) load();
    return cache;
  }

  function set(key, value) {
    if (!cache) load();
    if (key === 'textSpeed') {
      if (!hasSpeed(value)) return;
      cache.textSpeed = value;
    } else if (key === 'sound') {
      cache.sound = !!value;
    } else if (key === 'bgm') {
      cache.bgm = !!value;
    } else if (key === 'shake') {
      cache.shake = !!value;
    } else {
      return;
    }
    persist();
  }

  /* 当前文字速度对应的每字毫秒数（即时生效） */
  function textDelay() {
    var s = get();
    var d = SPEEDS[s.textSpeed];
    return (typeof d === 'number') ? d : SPEEDS.normal;
  }

  /* 清档入口：只清游戏存档，不清图鉴 */
  function clearSave() {
    if (window.Save && typeof window.Save.clear === 'function') window.Save.clear();
  }

  window.Settings = {
    KEY: KEY,
    SPEEDS: SPEEDS,
    load: load,
    get: get,
    set: set,
    textDelay: textDelay,
    clearSave: clearSave
  };
})();

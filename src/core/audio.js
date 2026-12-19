/* =====================================================================
 * 音效模块 —— Web Audio 程序合成（不引入任何音频文件）
 * ---------------------------------------------------------------------
 * 全局对象名按任务要求为 window.Audio（会遮住浏览器内置的同名构造函数，
 * 本游戏不发 `new Audio()`，无冲突）。
 *
 * 音效表（见 docs/UI规格.md §九）：
 *   文字打字   每 3 个字符一个极短方波 "tick"（40ms），音量 0.03
 *   选项点击   方波 660Hz→880Hz，60ms
 *   失败       锯齿波 220Hz→80Hz 下滑，400ms
 *   结局达成   三音上行方波（C-E-G），各 90ms
 * 设置里关闭音效时全部静音。
 * 浏览器要求用户手势后才能出声 → 标题页第一次点击时调用 unlock()。
 * ===================================================================== */
(function () {
  'use strict';

  var ctx = null;
  var failed = false; // 环境不支持 Web Audio 时置真，后续直接跳过
  var playing = [];   // 正在发声的振荡器（退出游戏时统一掐掉，避免余音）

  function soundEnabled() {
    return !!(window.Settings && window.Settings.get().sound);
  }

  function ensureCtx() {
    if (ctx) return ctx;
    if (failed) return null;
    var Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) { failed = true; return null; }
    try {
      ctx = new Ctor();
    } catch (e) {
      failed = true;
      return null;
    }
    return ctx;
  }

  /* 首次用户手势：创建并恢复音频上下文 */
  function unlock() {
    var c = ensureCtx();
    if (!c) return;
    if (c.state === 'suspended') {
      try { c.resume(); } catch (e) { /* ignore */ }
    }
  }

  /*
   * 排程一个带包络的振荡器
   * wave  波形：'square' | 'sawtooth' ...
   * f0/f1 起始/结束频率（线性滑音）；f1 === f0 即定频
   * ms    持续时间（毫秒）
   * vol   峰值音量
   * delayMs 相对当前时间的延迟（毫秒），默认 0
   */
  function tone(wave, f0, f1, ms, vol, delayMs) {
    if (!soundEnabled()) return;
    var c = ensureCtx();
    if (!c) return;
    if (c.state === 'suspended') {
      try { c.resume(); } catch (e) { /* ignore */ }
    }
    try {
      var t = c.currentTime + (delayMs || 0) / 1000;
      var dur = ms / 1000;
      var osc = c.createOscillator();
      var gain = c.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(f0, t);
      if (f1 && f1 !== f0) osc.frequency.linearRampToValueAtTime(f1, t + dur);
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(t);
      osc.stop(t + dur + 0.03);
      // 登记到播放列表：退出游戏时要把所有还在响的音一次性掐掉
      playing.push(osc);
      osc.onended = function () {
        var idx = playing.indexOf(osc);
        if (idx >= 0) playing.splice(idx, 1);
      };
    } catch (e) { /* ignore */ }
  }

  /* 文字打字：40ms 极短方波 */
  function tick() {
    tone('square', 880, 880, 40, 0.03);
  }

  /* 选项点击：方波 660Hz→880Hz，60ms */
  function click() {
    tone('square', 660, 880, 60, 0.07);
  }

  /* 失败：锯齿波 220Hz→80Hz 下滑，400ms */
  function fail() {
    tone('sawtooth', 220, 80, 400, 0.12);
  }

  /* 结局达成：三音上行方波 C-E-G，各 90ms */
  function ending() {
    tone('square', 523.25, 523.25, 90, 0.06, 0);
    tone('square', 659.25, 659.25, 90, 0.06, 90);
    tone('square', 783.99, 783.99, 90, 0.06, 180);
  }

  /* 供 bgm.js 复用同一个 AudioContext（必要时创建，不再另建第二个） */
  function getContext() {
    return ensureCtx();
  }

  /* 停止所有正在发声的音效，并挂起共享的 AudioContext（退出游戏时调用） */
  function stopAll() {
    var list = playing.slice();
    playing.length = 0;
    for (var i = 0; i < list.length; i++) {
      try { list[i].stop(0); } catch (e) { /* ignore */ }
    }
    if (ctx) {
      try {
        if (ctx.state === 'running') ctx.suspend();
      } catch (e) { /* ignore */ }
    }
  }

  var api = {
    unlock: unlock,
    tick: tick,
    click: click,
    fail: fail,
    ending: ending,
    getContext: getContext,
    stopAll: stopAll
  };

  /* 只读属性 window.Audio.context —— 暴露共享的 AudioContext */
  Object.defineProperty(api, 'context', {
    get: function () { return ensureCtx(); },
    enumerable: true,
    configurable: true
  });

  window.Audio = api;
})();

/* =====================================================================
 * 背景音乐（BGM）—— 8-bit 俏皮校园循环，Web Audio 现场合成
 * ---------------------------------------------------------------------
 * 规格见 docs/UI规格.md §九「背景音乐」：
 *   - 与 audio.js 共用同一个 AudioContext（通过 window.Audio.getContext()）
 *   - 4 小节循环，主旋律 square / 低音 triangle
 *   - BPM 120，每音符 0.25 秒；主旋律音量 0.06，低音 0.03
 *   - lookahead 调度器：setInterval 25ms 一次，把未来 120ms 内该响的音符
 *     用 osc.start(精确时间) 排进音频时间轴
 *   - 场景：标题/游戏 播放；图鉴 30% 音量；设置/已退出 暂停
 *   - 切换场景 0.5 秒淡入淡出；失败演出短暂停 0.4 秒再回来
 *   - 设置「背景音乐」开关关闭 → 淡出停止；打开 → 淡入恢复（与音效独立）
 * ===================================================================== */
(function () {
  'use strict';

  /* ---- 音符表（照抄规格 §九，MIDI 音高，0 = 休止） ---- */
  var MELODY = [
    72, 76, 79, 76,   // 小节1: C5 E5 G5 E5
    74, 77, 81, 77,   // 小节2: D5 F5 A5 F5
    72, 76, 79, 84,   // 小节3: C5 E5 G5 C6
    79, 76, 74, 0     // 小节4: G5 E5 D5 休止
  ];
  /* 低音：每小节一个根音，整小节 */
  var BASS = [48, 45, 41, 43];   // C3 / A2 / F2 / G2

  var STEP_DUR = 0.25;            // 每音符 0.25 秒
  var BASS_DUR = STEP_DUR * 4;     // 低音整小节（= 4 个音符时值）
  var MELODY_WAVE = 'square';
  var BASS_WAVE = 'triangle';
  var MELODY_VOL = 0.06;
  var BASS_VOL = 0.03;

  var LOOKAHEAD_MS = 25;           // 调度器检查间隔
  var SCHEDULE_AHEAD = 0.12;       // 提前排程 120ms
  var FADE = 0.5;                  // 淡入淡出 0.5 秒
  var DUCK_MS = 400;               // 失败演出短暂停顿 0.4 秒

  /* 各场景的目标音量（相对主增益） */
  var SCENE_LEVEL = { title: 1, game: 1, gallery: 0.3, settings: 0, exit: 0 };

  var ctx = null;          // 共享 AudioContext（来自 window.Audio）
  var master = null;       // 总增益：控制淡入淡出、场景音量、开关
  var timer = null;        // setInterval 句柄（lookahead 调度器）
  var stopTimer = null;     // 淡出结束后停调度器的延时
  var duckTimer = null;    // 失败停顿结束后的恢复定时器
  var nextNoteTime = 0;    // 下一个音符的精确时间（音频时钟，秒）
  var step = 0;            // 0..15，对应 MELODY 下标
  var activeScene = 'title';
  var unlocked = false;    // 用户手势后 resume 过音频上下文
  var ducking = false;     // 失败演出短暂停顿中

  function midiToFreq(m) {
    return 440 * Math.pow(2, (m - 69) / 12);
  }

  /* 设置里的「背景音乐」开关（与音效互相独立） */
  function isEnabled() {
    return !!(window.Settings && window.Settings.get().bgm);
  }

  /* 复用 audio.js 的 AudioContext，绝不另建第二个 */
  function ensureCtx() {
    if (ctx) return ctx;
    var A = window.Audio;
    if (!A) return null;
    try {
      ctx = (typeof A.getContext === 'function') ? A.getContext() : (A.context || null);
    } catch (e) {
      ctx = null;
    }
    if (!ctx) return null;
    try {
      master = ctx.createGain();
      master.gain.value = 0;           // 初始静音，由淡入拉起
      master.connect(ctx.destination);
    } catch (e) {
      ctx = null;
      master = null;
      return null;
    }
    return ctx;
  }

  /* 主增益线性过渡到 target，耗时 seconds 秒 */
  function rampGain(target, seconds) {
    if (!ctx || !master) return;
    var now = ctx.currentTime;
    var g = master.gain;
    try {
      if (typeof g.cancelScheduledValues === 'function') g.cancelScheduledValues(now);
      g.setValueAtTime(Math.max(0, g.value), now);
      g.linearRampToValueAtTime(target, now + seconds);
    } catch (e) { /* ignore */ }
  }

  /* ---- lookahead 调度器 ---- */

  /* 排一个音符：osc.start(精确时间)，短包络避免咔哒声 */
  function playNote(time, midi, wave, dur, vol) {
    if (!ctx || !master) return;
    try {
      var osc = ctx.createOscillator();
      var g = ctx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(midiToFreq(midi), time);
      var attack = 0.012;
      var release = 0.04;
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(vol, time + attack);
      var relStart = Math.max(time + attack + 0.001, time + dur - release);
      g.gain.setValueAtTime(vol, relStart);
      g.gain.linearRampToValueAtTime(0.0001, time + dur);
      osc.connect(g);
      g.connect(master);
      osc.start(time);
      osc.stop(time + dur + 0.03);
    } catch (e) { /* ignore */ }
  }

  /* 排第 i 步（主旋律音 + 小节开头的低音根音） */
  function scheduleStep(i, time) {
    var midi = MELODY[i];
    if (midi > 0) {
      // 音符之间留一点点空隙，听感更利落
      playNote(time, midi, MELODY_WAVE, STEP_DUR - 0.01, MELODY_VOL);
    }
    if (i % 4 === 0) {
      var root = BASS[i / 4];
      if (root > 0) playNote(time, root, BASS_WAVE, BASS_DUR - 0.04, BASS_VOL);
    }
  }

  /* 每 25ms 跑一次：把未来 120ms 内的音符提前排进音频时间轴 */
  function scheduleTick() {
    if (!ctx || !master) return;
    var now = ctx.currentTime;
    while (nextNoteTime < now + SCHEDULE_AHEAD) {
      scheduleStep(step, nextNoteTime);
      step = (step + 1) % MELODY.length;
      nextNoteTime += STEP_DUR;      // 用 nextNoteTime 累加推进，循环回开头
    }
  }

  function startScheduler() {
    if (timer !== null) return;
    if (!ctx) return;
    if (stopTimer) { clearTimeout(stopTimer); stopTimer = null; }
    step = 0;                        // 每次（重新）启动从曲子开头循环
    nextNoteTime = ctx.currentTime + 0.06;
    timer = setInterval(scheduleTick, LOOKAHEAD_MS);
    scheduleTick();
  }

  function stopScheduler() {
    if (timer !== null) {
      clearInterval(timer);
      timer = null;
    }
  }

  /* 淡出结束后再停调度器（让淡出平滑） */
  function scheduleStop(seconds) {
    if (stopTimer) { clearTimeout(stopTimer); stopTimer = null; }
    if (timer === null) return;
    stopTimer = setTimeout(function () {
      stopTimer = null;
      if (targetLevel() <= 0) stopScheduler();
    }, Math.round(seconds * 1000) + 60);
  }

  /* ---- 音量 / 场景联动 ---- */

  function targetLevel() {
    if (!unlocked || !isEnabled() || ducking) return 0;
    var lv = SCENE_LEVEL[activeScene];
    return (typeof lv === 'number') ? lv : 0;
  }

  function applyVolume(fade) {
    if (!ctx || !master) return;
    var target = targetLevel();
    var seconds = (typeof fade === 'number') ? fade : FADE;
    rampGain(target, seconds);
    if (target > 0) {
      if (stopTimer) { clearTimeout(stopTimer); stopTimer = null; }
      startScheduler();
    } else {
      scheduleStop(seconds);
    }
  }

  /* 屏幕切换时调用（title / game / gallery / settings / exit） */
  function setScene(name) {
    activeScene = name || 'title';
    if (!ctx) return;                 // 还没解锁：只记录场景，等 unlock 后再启动
    applyVolume(FADE);
  }

  /* 设置开关变化后调用：按最新开关 / 场景立即淡入或淡出 */
  function refresh() {
    if (!unlocked) return;
    applyVolume(FADE);
  }

  /* 首次用户手势：resume 共享 AudioContext 并（按需）启动调度器 */
  function unlock() {
    var c = ensureCtx();
    if (!c) return;
    if (c.state === 'suspended') {
      try { c.resume(); } catch (e) { /* ignore */ }
    }
    unlocked = true;
    applyVolume(FADE);                // 从 0 淡入 0.5 秒
  }

  /* 失败演出：BGM 短暂停 0.4 秒再淡入回来 */
  function duckFail() {
    if (!unlocked || !ctx) return;
    ducking = true;
    rampGain(0, 0.06);              // 快速收掉，给震屏让路
    if (duckTimer) clearTimeout(duckTimer);
    duckTimer = setTimeout(function () {
      duckTimer = null;
      ducking = false;
      applyVolume(FADE);              // 0.5 秒淡入回来（按当前场景/开关）
    }, DUCK_MS);
  }

  function currentGain() {
    return master ? master.gain.value : 0;
  }

  /* 彻底停止 BGM：停调度器、清掉所有定时器、把主增益压到 0（退出游戏时调用） */
  function stop() {
    stopScheduler();
    if (stopTimer) { clearTimeout(stopTimer); stopTimer = null; }
    if (duckTimer) { clearTimeout(duckTimer); duckTimer = null; }
    ducking = false;
    unlocked = false;
    activeScene = 'exit';
    if (ctx && master) {
      try {
        var now = ctx.currentTime;
        master.gain.cancelScheduledValues(now);
        master.gain.setValueAtTime(0, now);
      } catch (e) { /* ignore */ }
    }
  }

  window.Bgm = {
    unlock: unlock,
    setScene: setScene,
    refresh: refresh,
    duckFail: duckFail,
    stop: stop,
    /* 以下仅供自测 / 调试 */
    isRunning: function () { return timer !== null; },
    debugState: function () {
      return {
        scene: activeScene,
        unlocked: unlocked,
        running: timer !== null,
        enabled: isEnabled(),
        ducking: ducking,
        step: step,
        gain: currentGain(),
        ctxState: ctx ? ctx.state : 'none',
        sameCtx: !!(ctx && window.Audio && typeof window.Audio.getContext === 'function' && window.Audio.getContext() === ctx)
      };
    }
  };
})();

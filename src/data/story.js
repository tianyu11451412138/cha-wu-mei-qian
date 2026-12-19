/* =====================================================================
 * 《寻找五毛钱》剧本数据 —— 引擎的唯一剧情真相源
 * ---------------------------------------------------------------------
 * 维护方：DSH（统筹）。Claude Code 只读，禁止修改本文件。
 *
 * ★ 来源：作者原稿《合集：我人生的那些事儿-第一卷-寻找五毛钱.docx》
 *   原稿归档：game/script/寻找五毛钱_原稿.docx / .txt
 *   本文件是原稿的**逐字转换**，台词一字未改。
 *   作者未写完的部分（去厕所 / 去操场小卖部）做成「待续」结局卡占位。
 *
 * ---------------------------------------------------------------------
 * 【数据结构】
 *
 * window.STORY = {
 *   meta:   { title, subtitle, version, start },
 *   vars:   { ... },                  // 初始变量
 *   items:  { ... },                  // 道具登记表
 *
 *   scenes: {
 *     "S01": {
 *       type: "normal",               // normal | fail | ending
 *       title: "场景名",               // 可选，调试/图鉴用
 *       bg: "classroom",              // 背景资产 id，见 src/data/assets.js
 *       cast: [ { id: "char_deskmate", at: "right" } ],   // at: left|center|right
 *       lines: [                      // 台词，按顺序播放
 *         { who: "旁白", text: "..." },
 *         { who: "同桌", text: "...", mood: "shout" },   // mood 可选：inner/shout
 *       ],
 *       choices: [                    // 只有 normal 场景需要
 *         {
 *           id: "c_s01_a",            // 可选，选了会记录（成就用）
 *           text: "选项文案",
 *           to: "S02",
 *           require: { flags: ["x"], notFlags: ["y"], items: ["z"] },
 *           give: ["ticket"],         // 可选，选完获得道具
 *           set:  { flag: true },     // 可选，选完设置标记/变量
 *         }
 *       ],
 *       next: [                       // 可选：无选项时自动跳转（条件分支）
 *         { require: { flags: ["asked_front"] }, to: "F04" },
 *         { to: "S12" },
 *       ],
 *     },
 *
 *     "F01": { type: "fail", title: "没礼貌的代价", big: "失败！", ... },
 *     "E01": { type: "ending", name: "辣条到手", tier: "真结局", summary: "...", ... }
 *   },
 *
 *   achievements: [ { id, name, desc, trigger: { ... } } ]
 * }
 *
 * 【同名结局的多条到达路径 —— variants】
 *   同一个失败/结局节点可以被多条线路到达，此时用 variants 按「来源节点」切换台词：
 *     "F02": {
 *       type: "fail", title: "面子比天大",
 *       lines: [ ...默认台词... ],       // 没有匹配变体时用这个
 *       variants: [
 *         { from: "T01B",                  // 从 T01B 进来时用这组台词
 *           bg: "bg_toilet",               // 背景也可以跟着变
 *           cast: [ ... ],
 *           lines: [ ... ] }
 *       ]
 *     }
 *   引擎按「进入该节点时的来源节点 id」匹配 variants[].from，匹配上则整组替换。
 *
 * 【条件 require】
 *   flags    —— 必须全部为真
 *   notFlags —— 必须全部为假
 *   items    —— 必须全部拥有
 *   （同一个 require 内，各组之间是 AND 关系）
 *
 * 【成就触发类型 trigger】
 *   { type: "fail", count: n }           累计失败 n 次
 *   { type: "failId", failId: "F01" }    触发过指定失败
 *   { type: "ending", endingId: "P01" }  达成指定结局
 *   { type: "flag", flag: "x" }          拥有指定标记
 *   { type: "allFailures" }              集齐全部失败
 *   { type: "allEndings" }               集齐全部结局
 * ===================================================================== */

window.STORY = {
  meta: {
    title: '寻找五毛钱',
    subtitle: '合集：我人生的那些事儿 · 第一卷',
    version: '1.0.0',
    start: 'S01',
  },

  vars: {
    fails: 0,        // 失败次数
    asked: 0,        // 已问过的人数
  },

  items: {},

  scenes: {

    /* ============================================================
     * 序章 · 消失的五毛钱
     * ============================================================ */

    S01: {
      type: 'normal',
      title: '序章·醒来',
      bg: 'bg_classroom',
      cast: [
        { id: 'char_deskmate', at: 'right' },
        { id: 'char_student', at: 'center' },
      ],
      lines: [
        { who: '旁白', text: '一觉醒来你穿越到了小学三年级，同桌把你叫起来，告诉你快上课了。' },
        { who: '旁白', text: '在记忆里，这个是你人生的转折点，你记得等一会你就会找不到五毛钱，之后人生开始走下坡路，你因为没有五毛钱从而被青梅嫌弃，之后一绝不振，最后只能回家种地。' },
        { who: '旁白', text: '这是最后一节课，你寻找你的抽屉，果然，五毛钱不见了。' },
        { who: '旁白', text: '现在有三个选项，问问前桌，问问同桌，问问后桌。' },
      ],
      choices: [
        { id: 'c_s01_a', text: '问问前桌', to: 'S02', set: { asked: 1 } },
        { id: 'c_s01_b', text: '问问同桌', to: 'S04', set: { asked: 1 } },
        { id: 'c_s01_c', text: '问问后桌', to: 'S08', set: { asked: 1 } },
      ],
    },

    /* ============================================================
     * 前桌分支
     * ============================================================ */

    S02: {
      type: 'normal',
      title: '前桌分支',
      bg: 'bg_classroom',
      cast: [
        { id: 'char_frontdesk', at: 'left' },
        { id: 'char_student', at: 'center' },
      ],
      lines: [
        { who: '旁白', text: '前桌分支：' },
      ],
      choices: [
        { id: 'c_s02_a', text: '（碰一碰前桌）你有看到我的五毛钱吗？', to: 'S03' },
        { id: 'c_s02_b', text: '（踢一脚他）儿子看见你父亲的五毛钱了吗？', to: 'F01' },
      ],
    },

    S03: {
      type: 'normal',
      title: '前桌的回答',
      bg: 'bg_classroom',
      cast: [
        { id: 'char_frontdesk', at: 'left' },
        { id: 'char_student', at: 'center' },
      ],
      lines: [
        { who: '旁白', text: '前桌回头看向你，无辜的摇了摇头：' },
        { who: '前桌', text: '没有哦。' },
        { who: '旁白', text: '回到座位，马上上课了，你只能问一个人。（同桌和后桌）' },
      ],
      next: [
        { to: 'S12', set: { asked_front: true } },
      ],
    },

    /* ============================================================
     * 同桌分支
     * ============================================================ */

    S04: {
      type: 'normal',
      title: '同桌分支',
      bg: 'bg_classroom',
      cast: [
        { id: 'char_deskmate', at: 'right' },
        { id: 'char_student', at: 'center' },
      ],
      lines: [
        { who: '旁白', text: '同桌分支：' },
      ],
      choices: [
        { id: 'c_s04_a', text: '同桌你看到谁拿我五毛钱了吗？', to: 'S05' },
        { id: 'c_s04_b', text: '同桌你有见到谁来过我这里吗？', to: 'S07' },
      ],
    },

    S05: {
      type: 'normal',
      title: '同桌的质问',
      bg: 'bg_classroom',
      cast: [
        { id: 'char_deskmate', at: 'right' },
        { id: 'char_student', at: 'center' },
      ],
      lines: [
        { who: '同桌', text: '你竟然有钱？上次借我的一毛钱什么时候换（捏拳头），你知不知到因为这件事我在我兄弟面前丢了面子？', mood: 'shout' },
      ],
      choices: [
        { id: 'c_s05_a', text: '我找到立刻还你', to: 'F02' },
        { id: 'c_s05_b', text: '牢底没石粒就没石粒，还赖上我了。', to: 'F03' },
      ],
    },

    S07: {
      type: 'normal',
      title: '同桌说去厕所了',
      bg: 'bg_classroom',
      cast: [
        { id: 'char_deskmate', at: 'right' },
        { id: 'char_student', at: 'center' },
      ],
      lines: [
        { who: '旁白', text: '没有啊？刚刚下课我去厕所了。' },
      ],
      next: [
        // 原稿标注：{此时如果已经问过前桌，则触发失败结局四}
        { require: { flags: ['asked_front'] }, to: 'F04' },
        { to: 'S12', set: { asked_desk: true } },
      ],
    },

    /* ============================================================
     * 后桌分支
     * ============================================================ */

    S08: {
      type: 'normal',
      title: '后桌分支',
      bg: 'bg_classroom',
      cast: [
        { id: 'char_backdesk', at: 'left' },
        { id: 'char_student', at: 'center' },
      ],
      lines: [
        { who: '旁白', text: '后桌分支：' },
      ],
      choices: [
        { id: 'c_s08_a', text: '你刚刚看见谁来我这里了吗？', to: 'S09' },
        { id: 'c_s08_b', text: '你刚刚下课去哪了？', to: 'S10' },
      ],
    },

    S09: {
      type: 'normal',
      title: '后桌说同桌翻过',
      bg: 'bg_classroom',
      cast: [
        { id: 'char_backdesk', at: 'left' },
        { id: 'char_student', at: 'center' },
      ],
      lines: [
        { who: '旁白', text: '没有哎，就你同桌来你这里翻了翻。' },
        { who: '旁白', text: '（同桌？那去问问同桌吧）' },
      ],
      next: [
        { to: 'S11', set: { asked_back: true, desk_altered: true } },
      ],
    },

    S10: {
      type: 'normal',
      title: '后桌说去小卖部了',
      bg: 'bg_classroom',
      cast: [
        { id: 'char_backdesk', at: 'left' },
        { id: 'char_student', at: 'center' },
      ],
      lines: [
        { who: '后桌', text: '我就在教室啊' },
        { who: '主角', text: '那你看见什么没有？' },
        { who: '后桌', text: '你同桌好像在你抽屉里翻倒了一阵，之后和兄弟去操场小卖部了好像。' },
      ],
      // 作者原稿标注：{进入真相线} —— 属分支标记，不作为台词显示
      note: '进入真相线',
      next: [
        { to: 'S10B', set: { asked_back: true, back_hint_store: true } },
      ],
    },

    S10B: {
      type: 'normal',
      title: '怎么追',
      bg: 'bg_classroom',
      cast: [
        { id: 'char_student', at: 'center' },
      ],
      lines: [
        { who: '旁白', text: '（同桌？那去问问同桌吧）' },
      ],
      // 作者原稿标注：{选项一需要再问同桌，之前同桌选项发生变化。选项二直接去操场小卖部寻找}
      // —— 属分支说明，不作为台词显示；两个选项的行为由 choices 本身表达
      note: '选项一需要再问同桌，之前同桌选项发生变化。选项二直接去操场小卖部寻找',
      choices: [
        { id: 'c_s10b_a', text: '再问同桌：你刚刚去哪了？', to: 'S11', set: { desk_altered: true } },
        { id: 'c_s10b_b', text: '直接去操场小卖部寻找', to: 'P02' },
      ],
    },

    S11: {
      type: 'normal',
      title: '同桌眼神躲闪',
      bg: 'bg_classroom',
      cast: [
        { id: 'char_deskmate', at: 'right' },
        { id: 'char_student', at: 'center' },
      ],
      lines: [
        { who: '旁白', text: '同桌改变后分支：你刚刚去哪了？' },
        { who: '同桌', text: '（眼神躲闪）去。。。去厕所了啊。' },
        { who: '旁白', text: '（那去厕所看看。）' },
      ],
      next: [
        { to: 'T01' },
      ],
    },

    /* ============================================================
     * 中心枢纽 —— 选项由已问过的人动态决定
     * ============================================================ */

    S12: {
      type: 'normal',
      title: '还要问谁',
      bg: 'bg_classroom',
      cast: [
        { id: 'char_student', at: 'center' },
      ],
      lines: [
        { who: '旁白', text: '上课铃还有一会儿响。' },
        { who: '旁白', text: '你还要问谁？' },
      ],
      choices: [
        {
          id: 'c_s12_front', text: '问问前桌', to: 'S02',
          require: { notFlags: ['asked_front'] },
        },
        {
          id: 'c_s12_desk', text: '问问同桌', to: 'S04',
          require: { notFlags: ['asked_desk', 'desk_altered'] },
        },
        {
          id: 'c_s12_back', text: '问问后桌', to: 'S08',
          require: { notFlags: ['asked_back'] },
        },
        {
          id: 'c_s12_desk2', text: '问同桌：你刚刚去哪了？', to: 'S11',
          require: { flags: ['desk_altered'] },
        },
        {
          id: 'c_s12_store', text: '去操场小卖部寻找', to: 'P02',
          require: { flags: ['back_hint_store'] },
        },
      ],
      // 一个选项都不剩时：上课铃响了
      next: [
        { to: 'F04' },
      ],
    },

    /* ============================================================
     * 失败结局（作者原稿给出的四个）
     * ============================================================ */

    F01: {
      type: 'fail',
      title: '没礼貌的代价',
      big: '失败！',
      bg: 'bg_classroom',
      cast: [
        { id: 'char_frontdesk', at: 'left' },
        { id: 'char_student', at: 'center' },
      ],
      lines: [
        { who: '前桌', text: '嗯？小宝见不乘哦。来，让我康康。', mood: 'shout' },
        { who: '旁白', text: '（被配了）' },
      ],
    },

    F02: {
      type: 'fail',
      title: '面子比天大',
      big: '失败！',
      bg: 'bg_classroom',
      cast: [
        { id: 'char_deskmate', at: 'right' },
        { id: 'char_student', at: 'center' },
      ],
      lines: [
        { who: '同桌', text: '什么？还要找到了才还我？晚了！我现在就要让你付出代价！', mood: 'shout' },
        { who: '旁白', text: '（被配了）' },
      ],
      // 同名失败结局的第二条到达路径：台词按「来源节点」切换
      variants: [
        {
          from: 'T01B',
          bg: 'bg_toilet',
          cast: [
            { id: 'char_hooligan', at: 'right' },
            { id: 'char_student', at: 'center' },
          ],
          lines: [
            { who: '混混', text: '竟然有人打扰劳资拉屎？不想活了！', mood: 'shout' },
            { who: '旁白', text: '（被配了）' },
          ],
        },
      ],
    },

    F03: {
      type: 'fail',
      title: '死因：没有石粒',
      big: '失败！',
      bg: 'bg_classroom',
      cast: [
        { id: 'char_deskmate', at: 'right' },
        { id: 'char_student', at: 'center' },
      ],
      lines: [
        { who: '同桌', text: '（彻底红温）你还叫上了，来让我看看你有没有石粒。', mood: 'shout' },
        { who: '旁白', text: '（被配了）' },
      ],
    },

    F04: {
      type: 'fail',
      title: '碌碌无为的一生',
      big: '失败！',
      bg: 'bg_classroom',
      cast: [
        { id: 'char_student', at: 'center' },
      ],
      lines: [
        { who: '旁白', text: '上课铃响了，你还是没有找到你的五毛钱。于是你的人生没有改变。' },
        { who: '旁白', text: '（给你机会你也不中用啊。）' },
      ],
      // 同名失败结局的第二条到达路径：门1 撞上班主任
      variants: [
        {
          from: 'T01A',
          bg: 'bg_toilet',
          cast: [
            { id: 'char_teacher', at: 'right' },
            { id: 'char_student', at: 'center' },
          ],
          lines: [
            { who: '旁白', text: '门1：推开后是班主任' },
            { who: '班主任', text: '上课了还在厕所，给我回去！', mood: 'shout' },
            { who: '旁白', text: '（你的人生没有改变。）' },
          ],
        },
      ],
    },

    /* ============================================================
     * 待续 —— 作者尚未写完的剧情，先做占位
     * ============================================================ */

    /* ============================================================
     * 厕所线 —— 作者新增（原稿《寻找五毛钱：序章》）
     * ============================================================ */

    T01: {
      type: 'normal',
      title: '到了厕所',
      bg: 'bg_toilet',
      cast: [
        { id: 'char_student', at: 'center' },
      ],
      lines: [
        { who: '旁白', text: '到了厕所，现在有四个门摆在你面前。' },
      ],
      choices: [
        { id: 'c_t01_1', text: '推开门1', to: 'T01A', set: { toilet_entered: true } },
        { id: 'c_t01_2', text: '推开门2', to: 'T01B', set: { toilet_entered: true } },
        { id: 'c_t01_3', text: '推开门3', to: 'T02', set: { toilet_entered: true } },
        { id: 'c_t01_4', text: '推开门4', to: 'T03', set: { toilet_entered: true } },
      ],
    },

    T01A: {
      type: 'normal',
      title: '门1·班主任',
      bg: 'bg_toilet',
      cast: [
        { id: 'char_teacher', at: 'right' },
        { id: 'char_student', at: 'center' },
      ],
      lines: [
        { who: '旁白', text: '门1：推开后是班主任' },
        { who: '班主任', text: '上课了还在厕所，给我回去！', mood: 'shout' },
      ],
      next: [
        { to: 'F04' },
      ],
    },

    T01B: {
      type: 'normal',
      title: '门2·混混',
      bg: 'bg_toilet',
      cast: [
        { id: 'char_hooligan', at: 'right' },
        { id: 'char_student', at: 'center' },
      ],
      lines: [
        { who: '旁白', text: '门2：混混在拉屎' },
        { who: '混混', text: '竟然有人打扰劳资拉屎？不想活了！', mood: 'shout' },
      ],
      next: [
        { to: 'F02' },
      ],
    },

    T02: {
      type: 'normal',
      title: '门3·九转草莓塔',
      bg: 'bg_toilet',
      cast: [
        { id: 'char_strawberry', at: 'right' },
        { id: 'char_student', at: 'center' },
      ],
      lines: [
        { who: '旁白', text: '门3：打开门，看见了九转巨型草莓塔，你决定' },
      ],
      choices: [
        { id: 'c_t02_a', text: '跑向隔壁', to: 'T04', set: { met_strawberry: true } },
        { id: 'c_t02_b', text: '跟它硬刚', to: 'F05', set: { met_strawberry: true } },
      ],
    },

    T03: {
      type: 'normal',
      title: '门4·井盖',
      bg: 'bg_toilet',
      cast: [
        { id: 'char_student', at: 'center' },
      ],
      lines: [
        { who: '旁白', text: '门4：一开门里面是一个井盖，你慌不择路跳了进去' },
      ],
      // 作者原稿标注：{进入下水道冒险线} —— 属分支标记，不作为台词显示
      note: '进入下水道冒险线',
      next: [
        { to: 'P01' },
      ],
    },

    T04: {
      type: 'normal',
      title: '隔壁是门4',
      bg: 'bg_toilet',
      cast: [
        { id: 'char_student', at: 'center' },
      ],
      lines: [
        { who: '旁白', text: '隔壁是门4，一开门里面是一个井盖，你慌不择路跳了进去' },
      ],
      // 作者原稿标注：{进入下水道冒险线} —— 属分支标记，不作为台词显示
      note: '进入下水道冒险线',
      next: [
        { to: 'P01' },
      ],
    },

    F05: {
      type: 'fail',
      title: '不要回答！不要回答！！不要回答！！！',
      big: '不要回答！',
      bg: 'bg_toilet',
      cast: [
        { id: 'char_strawberry', at: 'right' },
        { id: 'char_student', at: 'center' },
      ],
      lines: [
        { who: '旁白', text: '不敌对方，你的牺牲让他变成了十转草莓塔，于是它开始侵略地球。。。' },
        { who: '旁白', text: '不要回答！不要回答！！不要回答！！！' },
      ],
    },

    P01: {
      type: 'ending',
      name: '待续 · 下水道',
      tier: '待续',
      bg: 'bg_toilet',
      cast: [
        { id: 'char_student', at: 'center' },
      ],
      lines: [
        { who: '旁白', text: '井盖下面很深。' },
        { who: '旁白', text: '远处有光。' },
        { who: '旁白', text: '（第一卷·寻找五毛钱 · 未完待续）' },
      ],
      summary: '剧情正在创作中。下水道冒险线，作者待续，本卡为占位。',
    },

    P02: {
      type: 'ending',
      name: '待续 · 操场小卖部',
      tier: '待续',
      bg: 'bg_classroom',
      cast: [
        { id: 'char_student', at: 'center' },
      ],
      lines: [
        { who: '旁白', text: '你冲下楼梯，冲向操场的小卖部。' },
        { who: '旁白', text: '风很大，你的五毛钱在风里飘。' },
        { who: '旁白', text: '（第一卷·寻找五毛钱 · 未完待续）' },
      ],
      summary: '剧情正在创作中。后续由作者补完，本卡为占位。',
    },
  },

  /* ============================================================
   * 成就
   * ============================================================ */
  achievements: [
    { id: 'ach_first_fail', name: '第一滴血', desc: '经历第一次失败', trigger: { type: 'fail', count: 1 } },
    { id: 'ach_fail_3', name: '屡败屡战', desc: '累计失败 3 次', trigger: { type: 'fail', count: 3 } },
    { id: 'ach_all_fails', name: '全败收藏家', desc: '集齐全部 4 种失败结局', trigger: { type: 'allFailures' } },
    { id: 'ach_ending_all', name: '第一卷全收集', desc: '达成全部 6 个结局', trigger: { type: 'allEndings' } },
    { id: 'ach_polite', name: '文明礼貌', desc: '礼貌地问过前桌', trigger: { type: 'flag', flag: 'asked_front' } },
    { id: 'ach_rude', name: '一脚定乾坤', desc: '踢了前桌一脚', trigger: { type: 'failId', failId: 'F01' } },
    { id: 'ach_teacher', name: '老师来了', desc: '被上课铃拯救（或毁灭）', trigger: { type: 'failId', failId: 'F04' } },
    { id: 'ach_strawberry', name: '九转草莓塔', desc: '在厕所遇见了那个东西', trigger: { type: 'flag', flag: 'met_strawberry' } },
    { id: 'ach_hidden', name: '不要回答', desc: '解锁隐藏失败结局', trigger: { type: 'failId', failId: 'F05' } },
    { id: 'ach_toilet', name: '四扇门', desc: '在厕所里推开过四扇门', trigger: { type: 'flag', flag: 'toilet_entered' } },
  ],
};

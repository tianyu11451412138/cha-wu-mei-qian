# assets/ —— 美术素材

**维护方：Codex**（按 `prompts/manifest.json` 生图）　　**校验方：`tools/verify.py`**

## 目录里该放什么

只放游戏运行时用到的图片。当前计划：

| 类别 | 命名示例 | 说明 |
|---|---|---|
| 角色 | `char_hero.png`、`char_slime_green.png` | 主角、敌人 |
| 地块 | `tile_grass.png`、`tile_stone.png` | 可平铺的地面/平台 |
| 背景 | `bg_sky.png` | 背景层 |
| UI | `ui_start_btn.png` | 图标、按钮 |
| 特效 | `fx_hit.png` | 粒子、命中特效 |

## 命名规范（verify.py 会强制检查）

```
<类别>_<主体>[_<变体>].png
```

- 全部小写，词间用下划线
- 不含空格、不含中文、不含括号
- 必须以 `.png` 结尾
- 反例：`主角.png`、`Hero Image.png`、`slime-green.png`

## 素材从哪来

**唯一真相源是 `prompts/manifest.json`**。Codex 不自行编提示词，只按清单执行：

```bash
python tools/gen_image.py --manifest prompts/manifest.json --only char_hero,char_slime
```

脚本会：
1. 按 `style.global` + 条目 `prompt` 拼成完整提示词
2. 调用生图 API（每分钟 1 张，自动间隔）
3. 保存到 `assets/<file>`
4. **回写 manifest 里该条目的 `status`**

## 已知约束

- **每分钟只能生成 1 张**（wylon 的 IPM 限制），批量生成要排队，别并行
- 生图请求**不能带 `size` 参数**（中转不支持，带了 400）
- 素材风格必须全局统一，改风格要同步改 `manifest.json` 的 `style.global`

## 检查

```bash
python tools/verify.py
```

会检查：必需素材是否齐全、命名是否规范、有没有没登记的野文件、代码里的引用是否指向真实文件。

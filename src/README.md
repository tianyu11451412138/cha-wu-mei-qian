# src/ —— 游戏代码

**维护方：Claude Code**（按 `tasks/` 里的任务文件写）　　**校验方：`tools/verify.py`**

## 约定

| 项 | 约定 |
|---|---|
| 入口 | 根目录 `index.html` → `src/main.js` |
| 引擎 | Phaser 3（CDN 引入，不 npm install、不用构建工具） |
| 模块 | 一个文件一个职责，`src/entities/` 放角色类，`src/scenes/` 放场景 |
| 命名 | 小驼峰文件名（`player.js`、`slime.js`、`gameScene.js`） |
| 注释 | 中文 |
| 语法 | ES6+ |

## 目录建议

```
src/
├─ main.js           入口：Phaser 配置、场景注册
├─ player.js         主角
├─ entities/         敌人、道具等
├─ scenes/           各场景
└─ style.css         （在 src/ 外，根目录）
```

> 目录是建议不是硬规定。Claude Code 在任务文件里被明确要求创建什么就建什么。

## 硬性约束

1. **不引入构建工具** —— 没有 npm install / vite / webpack，双击 `index.html` 必须能跑
2. **不修改 `GDD.md` / `TASKS.md` / `tasks/`** —— 那是 DSH 的地盘
3. **不生成图片** —— 素材由 Codex 负责，需要新素材就在任务里提出来

## 检查

```bash
python tools/verify.py
```

会检查：JS 语法是否通过（`node --check`，只解析不执行）、代码里引用的图片路径是否存在。

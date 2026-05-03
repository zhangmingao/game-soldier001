# 士兵001号 · 真 3D 架构与扩展指南

## 当前结构（迭代起点）

| 路径 | 职责 |
|------|------|
| `index.html` | `importmap` 引入 Three.js CDN；加载 `game-config.js` 与 `js/main.js`（ES Module） |
| `js/main.js` | UI 事件、Resize、`requestAnimationFrame` 主循环；串联 simulation + 渲染 + 音效 |
| `js/simulation.js` | **纯玩法**：生成、移动、伤害、胜负、子弹抽象数据；**不依赖 Three** |
| `js/render-three.js` | **Three.js**：桥面、灯光、雾、敌人/玩家网格、`CSS2D` 血量字、弹道圆柱 |
| `js/world.js` | 车道索引 / `playerLane` 混合 → 世界 `XZ` |
| `js/actors/soldier-rig.js` | 玩家小队程序化骨骼：跑步摆腿、待机晃动、开火后坐（**非死模型**） |
| `js/actors/enemy-registry.js` | **敌人原型注册表**：按 `archetype` 创建不同网格与 `tick` 动画 |
| `js/audio.js` | Web Audio；通过 `simulation.hooks.onFire` 接入开火音效 |

## 扩展敌人种类（推荐流程）

1. **配置**：在 `game-config.js` 的 `enemies` 里为新 `type` 增加数值，并指定：
   - `archetype`：已在 `enemy-registry.js` 里注册的工厂名（或新增）。
   - `attack`：`{ mode: "contact" }` 或 `{ mode: "ranged", intervalSeconds: 1.2, hitDamage: 3 }`（远程钩子已在 `simulation.updateEnemyAttackSystems`）。
2. **生成表**：在 `buildLevelSpawnPlan`（`simulation.js`）或配置驱动的关卡表里加入该 `type`。
3. **视觉与动作**：在 `enemy-registry.js` 中：
   - `registerEnemyArchetype("myArch", factory)`，或
   - 往 `FACTORIES` 增加原型，返回 `{ root, tick, syncPose }`。

## 扩展动作（走向 GLTF）

当前为 **程序化关节摆动**（零外部模型文件）。若要替换为 **骨骼动画**：

1. 导出 glTF/glb（Blender / Mixamo）。
2. 新增 `js/actors/load-gltf-actor.js`：用 `GLTFLoader` 加载，`AnimationMixer` 播放 `idle` / `run` / `attack`。
3. 保持同一接口：`syncPose(entity, CONFIG)` 只更新根节点位置；`tick(entity, dt, CONFIG)` 驱动 Mixer + 状态机。

## 本地运行说明

ES Module + CDN 在 **`file://` 下常被浏览器拦截**。请在本目录执行：

```bash
npx serve .
```

浏览器打开提示的 `http://localhost:...`。

## 遗留 Canvas 版本

旧版单文件 Canvas 逻辑已备份为 `legacy-game-canvas.js`（仅供参考，默认入口不再使用）。

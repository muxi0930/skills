# Personal Agent Skills

个人 Agent Skill 合集仓库，兼容 `skills` CLI（`npx skills add`）。

## 包含的 Skills

| Skill | 说明 |
| :--- | :--- |
| `real-pixelart`（完美像素） | 将 AI 生成的伪像素图还原为规整的低分辨率像素艺术（基于 [Real-PixelArt](https://github.com/Bocchi-The-Glock/Real-PixelArt)） |
| [`music-download`](skills/music-download/SKILL.md) | 在拾音人音乐网匹配单曲或歌单，在 macOS 上下载并校验 MP3 |
| [`sculta`](skills/sculta/SKILL.md) | 使用 Sculta 创建、检查和实时预览参数化 3D 模型，可导出 STEP、STL、GLB 等格式的模型文件和 SVG 工程图 |

## 安装与更新

```bash
# 查看仓库中的所有 Skill
npx skills add muxi0930/skills --list

# 安装全部 Skill 到全局
npx skills add muxi0930/skills -g --all

# 单独安装 real-pixelart
npx skills add muxi0930/skills -g --skill real-pixelart

# 单独安装 sculta
npx skills add muxi0930/skills -g --skill sculta

# 更新已安装的 Skill
skills update -g
```

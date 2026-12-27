# TaskProof

**两个绿色成功提示，只有一个真通过。** 在本地协作台邀请一位只读成员。两个版本都显示成功，旧版却把用户存成了管理员。TaskProof 重新读出已保存的角色，指出发生错误的步骤和证据编号。

[打开中文实训台](https://xixihhhh.github.io/taskproof/zh/) · [English](README.md) · [任务规范](src/spec/task.schema.json) · [适配器示例](README.md#bring-your-own-app) · [Agent Skill](skills/taskproof/SKILL.md) · [下载 v0.1.0](https://github.com/xixihhhh/taskproof/releases/tag/v0.1.0)

[![真实 Chrome 操作演示，切换错误与修复版本、批量导入并检查四类产物](docs/assets/demo.gif)](https://xixihhhh.github.io/taskproof/zh/)

同一份 [task.yaml](examples/team-console/task.yaml) 可以用来做交互练习、Agent 评测、回归检查和使用指南。菜单邀请和 CSV 批量导入都能通过。运行中改坏管理员权限再恢复，仍会被判失败。

## 30 秒体验

打开[实训台](https://xixihhhh.github.io/taskproof/zh/)，点击「修复版本」和「批量导入」，确认导入。切换「错误版本」对照，再点「测试缺失证据」。任务选择器里的 `trim.silent` 还能实际裁剪、静音并下载 WAV。

在本机使用 Node.js 22.15 以上版本或 24 LTS。第一次下载需要网络，运行样例不需要模型或密钥。

```sh
npx -y --package https://github.com/xixihhhh/taskproof/releases/download/v0.1.0/taskproof-0.1.0.tgz taskproof demo
```

演示检查八组预期结果，包含应当失败的样本。单独测试错误版本会退出 1 并输出具体差异。

```text
role_after_reload: expected "viewer", got "admin" (step 2, E0003)
```

## 安装与编译

```sh
npm install -g https://github.com/xixihhhh/taskproof/releases/download/v0.1.0/taskproof-0.1.0.tgz
taskproof --version
taskproof init
taskproof test task.yaml
taskproof build task.yaml --out lab
taskproof diff buggy-release fixed-release
taskproof explain lab/regression.json
```

[Homebrew Tap](https://github.com/xixihhhh/homebrew-tap) 收录配方后可用 `brew install xixihhhh/tap/taskproof`。当前版本以 Release 附件为准。

| 产物 | 用法 |
|---|---|
| 互动练习 | 双击 `lab/practice.html`，无需本地服务器，任务和界面资源都在这个文件里 |
| 回归证明 | 查看 `regression.json`、`regression.junit.xml` 和 `regression.md`。每次操作后都有读取记录 |
| 中英指南 | `guide.en.md` 与 `guide.zh-CN.md` 记录标准解法。其他正确路径同样有效 |
| 演示工程 | 将 `solution.sforge.json` 导入 [ScreenForge](https://github.com/xixihhhh/screenforge)。它包含缩放位置、点击与按键计划，另需绑定匹配时间轴的 1280 × 720、30 fps 录屏 |

已有匹配录屏时可执行 `screenforge render lab/solution.sforge.json --input capture.mp4 -o solution.mp4 --res 1080p --fps 30`。

## 复测

安装后在源码目录里可直接使用仓库中的 [CSV 动作文件](examples/team-console/bulk.json)。

```sh
taskproof test examples/team-console/task.yaml --actions examples/team-console/bulk.json
taskproof test --release buggy-release --json
taskproof test --missing-evidence role_after_reload
taskproof test --actions examples/team-console/side-effect.json
taskproof build --example wave-lab --out audio
taskproof build --example preview --out audible
taskproof diff examples/wave-lab/task.yaml examples/wave-lab/preview.yaml
```

[Wave Lab](examples/wave-lab/wave.ts) 独立实现单声道 PCM 编辑。[适配器](examples/wave-lab/adapter.ts) 将一秒校准脉冲裁出中间 4000 帧，再从导出文件读取帧数、采样率和峰值。静音版 `audio/result.wav` 为 8000 Hz，时长半秒，峰值 0。保留原声版本的峰值为 12000。两项练习都支持快捷导出。

| test 和 build 退出码 | 含义 |
|---|---|
| 0 · passed | 必需证据齐全，最终条件成立，全程约束在所有观察点都成立 |
| 1 · failed | 至少一个已观察的值与规则冲突。既有违规又缺证据时，优先报告违规 |
| 2 · unverified | 观察缺失或适配器与内核判断不一致，未观察到明确违规。JUnit 将其计为错误 |
| 3 · 输入或运行错误 | 检查任务、动作文件及运行环境 |

即使判分失败，编译仍会输出所选报告。建议不同运行使用不同目录。`diff` 支持两份任务、两份回归 JSON 或内置版本名，列出变化字段、类别和建议重建的产物，不会自行重建。

## 接入自己的产品

[JSON Schema](src/spec/task.schema.json) 描述了任务格式。[英文 README 中的可执行购物车示例](README.md#bring-your-own-app) 使用 `reset`、`act`、`observe`、`grade` 四个方法接入新应用。用 `runAdapterConformance` 连续回放标准、等价和错误路径。自定义应用通过 SDK 接入，若要输出浏览器练习，需传入该产品的 HTML 渲染函数。CLI 只内置协作台和 Wave Lab。

- 初始状态由 `fixture` 提供。动作必须出现在 `allowedActions`。每个检查比较实际读取的 JSON 值与预期值。
- `goal` 在提交时检查。`invariants` 在重置后和每步动作后检查。`evidence` 列出的字段必须出现在每次读取中。明确知道某值不存在时可返回 null，观察不到时省略该字段。
- `reference` 只作演示，`guide` 为每步提供双语说明和镜头位置。`outputs` 选择需要哪些产物。更多信息见[协议说明](src/spec/README.md)。

## Agent 与可信边界

通过 `taskproof mcp` 启动独立进程。五个工具分别用于读取任务、执行沙盒动作、提交判分、解释失败和比较版本。示例参数见 [Agent Skill](skills/taskproof/SKILL.md)。重新启动进程会创建新练习。

命令行每轮使用独立的内存 SQLite 数据库，浏览器使用隔离的本地存储，存储不可用时界面会说明仅使用内存。样板外发队列不会发出真实邮件。网页首次成功缓存后可离线重载，也可直接打开编译出的单文件练习。

仅能证明样板在观察点上的结果。能改写宿主进程、浏览器存储或判分源码的人可以改变结果。独立考核时请让受测 Agent 只能使用五个 MCP 工具。详见[安全说明](SECURITY.md)和[贡献指南](CONTRIBUTING.md)。

[MIT 许可](LICENSE) · [讨论区](https://github.com/xixihhhh/taskproof/discussions)

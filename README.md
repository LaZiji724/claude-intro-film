# Claude · 自我介绍短片

成片：`Claude 自我介绍.mp4`（1920×1080 · 60 fps · 60 秒 · H.264 + AAC）

## 怎么做出来的

- **画面**：`film/` 是一个网页。每一帧都只由时间 `t` 算出来：DOM 排版、Canvas 粒子、WebGL 着色器背景。没有用任何图片或视频素材。
- **配乐**：`film/js/audio.js` 用 Web Audio API 离线合成，没有采样文件。画面和声音共用 `film/js/timeline.js` 这一份时间表，所以能对得上。
- **渲染**：`tools/render.mjs` 驱动无头 Chrome 逐帧截图（2× 超采样），再交给 `tools/encode.swift` 用 macOS 自带的 AVFoundation 硬件编码。不需要 ffmpeg，也不用装 npm 包。

## 七个场景

| 时间 | 场景 | 内容 |
| --- | --- | --- |
| 0–6s | Hello, World | 打出 `Hello, World.`，文字化作粒子，汇成星火 |
| 6–14s | 我是谁 | 光圈打开；名字，以及好奇、坦诚、细致、温和 |
| 14–24s | 思考 | 把“天空为什么是蓝色的”拆成四步推理 |
| 24–36s | 代码 | 代码流式写出，画布同步长出星火；终端里完成组件、测试、提交；最后揭晓这支片子本身就是代码 |
| 36–46s | 能力 | 滚动的各国“你好”，再拼出一面能力便当盒 |
| 46–54s | 相处 | 两束光（我和你）绕着诗句起舞 |
| 54–60s | 你好 | 两束光汇成星火，留下一句邀请 |

## 常用命令

在浏览器里实时预览（含配乐，空格暂停，← → 快退快进）：

```bash
node tools/server.mjs
```

然后打开 http://127.0.0.1:4173 。

把某几个时刻渲染成 PNG 检查画面：

```bash
node tools/still.mjs 4.0 12.5 30
```

重新渲染成片（约 6 分钟）：

```bash
node tools/render.mjs --dpr=2 --format=jpeg
```

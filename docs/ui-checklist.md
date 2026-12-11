# 界面规范检查清单

**简体中文** · 依据 [ui.im0o.top](https://ui.im0o.top) 的「基础规范」「去 AI 味」「组件用法」「细节打磨」四条轨道，结合本仓库 React 19 + Tailwind CSS 4 + Radix Slot + CVA + Lucide 的现状整理。

设计取向与写作约定仍以 [DESIGN.md](../DESIGN.md) 为准，颜色、间距、尺寸、动效数值仍以 [style.css](../web/src/style.css) 的已实现变量为唯一来源。本清单不复制像素值，只给出可判定的通过条件和当前仓库的实测状态。

标注含义：**符合** 表示当前实现已满足该条；**部分偏差** / **部分符合** 表示方向正确但仍有不符合之处，括号内说明了缺口；**偏差** 表示当前实现不满足，可按该条整改；**待确认** 表示需要先确定设计取舍才能判定，或当前没有对应场景。

---

## 一、底线：必须满足

任何改动都要先过这一节。这里的问题属于缺陷，不是风格偏好。

| 规则 | 通过条件 | 现状 |
| --- | --- | --- |
| 文字对比度 | 正文、辅助说明、状态文字与背景 ≥ 4.5:1。已实测：`--muted` 在浅色为 5.47–5.97:1，深色为 7.33–7.97:1；`--accent` 在浅色画布为 4.95:1；主按钮白字压在 `--accent-fill` 上为 4.52:1 | 符合 |
| 控件边界对比度 | 输入框、开关轨道、图标按钮边界与相邻背景 ≥ 3:1。已实测：`--line-strong` 浅色为 3.36:1（原 `#b8bab3` 仅 1.96:1），深色 3.09:1 | 符合 |
| 不只靠颜色区分状态 | 每种状态同时具备形状差异与文字。`.badge` 已按状态切换色值，且 `badge-ready`、`badge-success`、`badge-running` 为空心/实心圆点 + 文字，`badge-expired`、`badge-stopped` 为描边圆点 | 符合 |
| 焦点可见 | 全部交互元素有 `:focus-visible` 轮廓，`forced-colors` 下不消失。已实现 `outline: 2px solid var(--accent)` 与 `@media (forced-colors: active)` 的 `outline-color: Highlight` | 符合 |
| 焦点不被裁切 | 贴边滚动容器内的行改用 `outline-offset: -2px`。已实现于 `.overview-metrics .metric`、`.audition-line`、`.task-group > summary` | 符合 |
| 焦点归还 | 关闭面板、删除条目、会话锁定后焦点回到触发元素或其接班项。`InlineDetails` 已按 `returnFocusID` 复位并回退到 `#library-title`；会话锁定结束后复用 `sessionFocus` | 符合 |
| 文字即标签 | 字段名写在可见 `<label>` 上，`placeholder` 只给格式示例。`Field` 与 `.field-label` 已全部使用可见标签；`auth.codePlaceholder`、`library.searchPlaceholder` 为示例而非字段名 | 符合 |
| 热区尺寸 | 触屏与粗指针下按钮、开关、标签页、折叠触发头 ≥ 44px；桌面细指针下的紧凑图标按钮 ≥ 32px | 符合：粗指针由 `@media (max-width: 600px), (pointer: coarse)` 抬到 44px；桌面密集行用透明 `::after` 把 28px 盒子扩到 32px 热区，相邻热区中心距 34–36px 不重叠 |
| 数字不抖动 | 计时、进度、计数、表格数值列使用 `tabular-nums`。`style.css` 已有 24 处 `font-variant-numeric: tabular-nums` | 符合 |
| 禁止推挤邻项 | `:hover` 与选中态都不改 `font-weight`、`letter-spacing`、`border-width`、横向 `padding` | 符合：`.segmented button[aria-pressed="true"]` 与 `.filter-tabs button.active` 已去掉选中加粗，改用背景、文字色与阴影表达选中；`appearance.spec.ts` 现逐项比对标签栏几何，切换后位置与宽度必须完全一致 |
| 可选中文本 | 正文、路径、编号、报错可复制；点击型控件不选词 | 符合：`button`、`summary`、`label.check-field`、`label.switch-field`、`.checkbox-target` 已声明 `user-select: none`；`.error-box`、`pre`、表格数据未受限制 |
| 减弱动画 | `prefers-reduced-motion: reduce` 下取消位移、缩放与错峰，保留状态反馈 | 符合：仍以全局关闭位移与缩放，另为 `.skeleton-card`、`.skeleton-toolbar` 恢复低频脉冲、为 `.task-meter > span` 保留宽度过渡；toast 与面板入场动画保持 `none`，既有断言不受影响 |
| 主题切换同步 | 切换明暗时全页同帧变色，无半明半暗中间帧 | **偏差**：`style.css` 有 24 条含 `background`/`color` 的过渡，时长分散在 100/120/140/150/180/240/400ms 七档；`applyAppearance()` 直接改 `data-theme`，没有临时禁用过渡的同类选择器，切换瞬间各层异步变色 |
| 原生控件主题 | 深色下 `color-scheme: dark` 已声明在 `:root[data-theme="dark"]` | 符合 |
| 根节点底色 | `html` 上有 `background-color` 与 `color`，避免回弹露白 | 符合 |
| 滚动链隔离 | 浮层内部滚动到底不带动背后页面 | 符合：`.library-options-body` 与 `.info-hint-content` 已补 `overscroll-behavior: contain`，全仓共 8 处声明覆盖所有带内部滚动的浮层 |
| 命中即动作 | 有 hover 反馈的区域点击后必须有动作 | 符合：网格卡片的 hover 绑定在 `.library-open`、`.library-cover-open` 等真实按钮上，外层 `.library-group` 无悬停态 |
| 弹窗可关闭且焦点受限 | 弹层按 Esc 关闭并把焦点还给触发器 | 符合：原生 `<dialog showModal>` 承载全部确认（`.confirm-dialog`），自动获得焦点陷阱、Esc 与背景隔离；取消后焦点回到触发元素。`window.confirm` 调用点已归零 |

### 间距与层级

| 规则 | 通过条件 | 现状 |
| --- | --- | --- |
| 内边距大于子项间距 | 容器 padding ≥ 内部常规 gap 的 1.25 倍；同字段标签与输入框间距 4–6px，不同语义组之间拉到 20–24px | **部分偏差**。字段内间距正确：`.field` 的标签与输入框为 `gap: 5px`，落在 4–6px 内。但 `.settings-panel` 为 `padding: 20px 22px` 配 `gap: 18px`，内外比 1.11，低于 1.25，分组层级偏弱；`.panel` 为 `padding: 16px` 配 `.section-heading` 的 `margin-bottom: 10px`，比例尚可 |
| 分割线只用于跨语义区块 | 同级列表项之间不逐项画 `border-bottom`，改用间距或圆角悬停底色；容器已有边框时末项不留残线 | **偏差**：`style.css` 有 20 处 `border-bottom: 1px solid var(--line)` 用作逐行分隔，其中 `.job-row`、`.lyrics-state-row`、`.track-row`、`.library-list .library-group`、`.lyrics-provider-options li` 都是同级列表项逐行画线，只靠 `:last-child` 去掉最后一条 |
| 同心圆角 | 内层圆角 = 外层圆角 − 内边距，用 `max(0px, calc(...))` 兜底避免负值 | **部分偏差**：已有 4 处 `border-radius: calc(var(--radius-control) - N)` 的减法写法，方向正确；但全仓没有 `max(0px, ...)` 兜底，也没有把减法绑定到实际 padding，外层圆角小于内边距时会算出负值被浏览器丢弃 |
| 减少卡片嵌套 | 最多一层边框卡片，内层只用底色面差、同心圆角或间距区分 | 符合：`.panel` 内部子区块（`.maintenance-report`、`.info-note`）改用 `--subtle` 底色与细边，不再叠加阴影；`.panel.jobs-panel` 直接取消自身边框与阴影 |
| 字阶收敛 | 同一卡片内字号不超过三级；20px 以上标题用 500–600 字重；11–12px 全大写微标用正字距 | **部分偏差**。字重与字距方向正确（`h1` 600 配 `-.015em`；`.readiness-eyebrow` 为 0.75rem 大写配 `0.04em`）。但字号档位偏多：除 4 个 `--font-size-*` 变量外，`style.css` 还硬编码了 0.75/0.8125/0.875/0.9375/1/1.125/1.25/1.5/1.75/2/2.375rem 共 11 档，`.metric` 卡片内即出现 0.75rem 标签与 2rem 数值；`h1` 字距 -0.015em 也弱于该条建议的 -0.025em |
| 长文本不撑破容器 | Flex 子项设 `min-width: 0`，长串补 `overflow-wrap: anywhere`，右侧操作 `flex-shrink: 0` | 符合：`.main`、`.page-heading`、`.track-cell > div`、`.library-group-title` 等均声明 `min-width: 0`；`.track-name` 用 `-webkit-line-clamp: 2`，`.banner p`、`.task-activity strong` 有 `overflow-wrap: anywhere` |

---

## 二、去 AI 味

这三条针对模板感，优先级高于任何视觉偏好。

1. **按钮按对齐边排序**：主按钮贴紧对齐边，向内由重到轻递减。
   - 右对齐操作组（弹窗底栏、卡片右下、行尾）：左轻右重，幽灵/文本 → 描边 → 实心主按钮贴右缘。
   - 左对齐操作组（页面标题区、长表单底部）：左重右轻，主按钮贴左缘。
   - 竖排堆叠：上重下轻。
   - 同一产品内不混排两套顺序；独立的危险操作推到最左并用间距隔离。
   - 现状：**符合**。`.settings-save` 为「放弃修改（ghost）→ 保存（primary）」右对齐；`overview` 的 hero 动作为「主按钮 → 扫描（outline）」左重右轻。
2. **去掉左侧高亮竖条**：提示块、卡片分区、列表 hover/active 不得用单侧 3–4px 彩色竖线。改用全周 1px 低对比细边、柔和底色面差与文字明度。
   - 仅正文 `blockquote` 与 diff 变更槽例外。
   - 现状：**符合**。`.track-row.selected` 已去掉 `inset 3px 0`，只保留 `--accent-soft` 整行底色。
3. **界面文案两步法**：先去模型腔，再按控件收束。
   - 删空转开场（「此外」「值得注意的是」）、营销修饰、装饰 emoji、拟人卖萌。
   - 动词直接说动作，不名词化。
   - 标题、按钮、标签、单句提示、空态标题末尾不加「。」；两句及以上连续说明保留句号。
   - 按钮写「动词 + 对象」，不用「确定」「提交」。
   - 报错同时给客观原因与下一步。
   - 现状：**偏差**。`zh-CN.json` 有 169 条单句以「。」结尾（如 `jobs.completed` 「任务成功完成。」、`library.noMatchHint` 「尝试其他关键词或清除筛选。」）；另有两处「点击……」式指令（`audition.seekHint`、`audition.blocked`）应改写为动作本身。

---

## 三、组件选型

按场景选型，不按眼下哪个组件顺手。

| 场景 | 规则 | 现状 |
| --- | --- | --- |
| Tooltip 还是 Popover | 只读短说明用悬停/聚焦触发的 Tooltip（`role="tooltip"` + `aria-describedby`，不抢焦点）；一旦内容含按钮、链接、输入控件，必须换成点击触发的 Popover | 符合：`InfoHint` 只承载文字段落，无交互控件；本身是 `<details>`，可键盘展开、Esc 收起并归位焦点 |
| Modal 还是 Drawer | 破坏性确认与 2–3 字段的关键短决策用居中 Modal；详情检查、筛选、长表单用贴边 Drawer | 符合：删除、停止、修复、放弃草稿等确认改为居中 Modal（`ConfirmProvider` + 原生 dialog，最大 440px）；页内详情仍用 `InlineDetails` 就地展开，未叠 Drawer |
| Tabs 还是 Segmented | 2–5 个短标签互斥值选择用 Segmented（`role="radiogroup"` + `role="radio"` + `aria-checked`，带方向键与 roving tabindex）；超过 5 项、标签较长或切换整页区块用底线 Tabs（`role="tablist"`） | 部分符合：4 个 `.segmented`（浏览视图、封面尺寸、网格/列表、工作台范围）已改为 `radiogroup`/`radio` + `aria-checked`，并接上 `radioGroupKeys` 的方向键与 Home/End。`.filter-tabs` 仍是 `aria-pressed` 的筛选按钮——按规范这属于 Chip，本身正确；`settings-nav` 的 `role="tablist"` 实现正确 |
| Switch 还是 Checkbox | 改动即保存的偏好用 Switch（`role="switch"` + `aria-checked`，请求期 `aria-busy`，失败回滚并播报）；需点保存才落库的布尔项与多选列表用原生 checkbox | 符合：两处随表单提交的布尔项（`App.tsx` 的启用开关、`lyrics.tsx` 的自动补齐歌词）已改回原生 checkbox；`input[role="switch"]` 的样式规则与 `:not([role="switch"])` 限定一并清除。当前没有「改动即保存」的偏好项，因此无需 Switch |
| Toast 还是 Notification | 用户主动操作的回执用自动消失的 Toast（3–5s，`aria-live="polite"`）；外部推送或他人事件用常驻 Notification，不放短倒计时；不可逆确认用 Modal，定位修改的错误用行内提示 | 符合：成功提示 6 秒后自动消失、错误提示保留到手动关闭，`role="status"`/`role="alert"` 已区分 |
| Spinner / Skeleton / Progress | 0.3–3s 的局部提交用按钮内 Spinner 并锁宽；结构已知的首屏用等高 Skeleton（0 CLS）；超过 3s 且可量化的任务用确定型 Progress | 符合：`Loader2` 用于按钮内，`.library-loading` 为等高骨架，任务用 `.task-meter` 进度条与等宽百分比 |
| 空状态分三级 | 整页主视图用线框预览 + 标题 + 一句说明 + 唯一 CTA；常规区块用图标 + 标题 + 一句说明 + CTA；侧栏与小卡用单行迷你态 | **偏差**：`Empty` 只有图标、标题与按钮，`library.emptyHint`、`jobs.emptyHint` 等说明文案已写好却未渲染，用户看不到下一步 |
| Badge / Chip / Pill / Tag | Badge 只读计数或状态（`<span>`、无 hover、`tabular-nums`）；Chip 是可切换筛选（`aria-pressed`）；Pill 是高强调胶囊入口；Tag 是可移除分类（内置独立删除按钮 + `aria-label`） | 符合：`Badge` 为只读 `<span>` 且无 hover；`active-filters` 的筛选项是可移除 Tag 且带 `aria-label` |
| Sticky 还是 Fixed | 随所属区块滚走用 `sticky`；跨页常驻用 `fixed` | 符合：`.sidebar`、`.toast`、`.session-dialog` 为 `fixed`；`.inline-details > .detail-heading`、表头为 `sticky` |
| 分页还是加载更多 | 需要跳页、复查、分享链接用分页并把页码写进 URL；想连续下看又保留页脚用加载更多；无固定终点的信息流才用无限滚动 | 符合：`library` 与 `jobs` 用分页，偏移与筛选已同步到 URL |
| 宽表窄屏策略 | 跨行对比数字用冻结首列 + 横向滚动；逐条读完整信息转卡片；主字段够辨识时隐藏次要列并按行展开 | 符合：`@media (max-width: 1100px)` 把 `.track-table` 转为横向信息块，表头折叠为视觉隐藏 |
| 主导航结构 | 桌面 3–5 个平级入口用顶栏，6 个以上或需分组用侧栏；移动端 3–5 个常用页放底栏 | 符合：5 个入口，桌面侧栏、`≤600px` 转底栏 |
| 列表详情模式 | 连续处理多条用左右分栏；偶看细节用抽屉；详情复杂或需单独链接用整页 | 符合：详情以 `InlineDetails` 就地展开，歌词页有独立 URL |
| 底色/细边框/阴影分工 | 静止大块区域用底色深浅分开；并排卡片与控件用 1px 细边；阴影只给浮层 | 符合：`--shadow-card` 在明暗两套主题下均解析为 `none`，静止容器只靠 `--line` 细边与底色面差分层；`--shadow-float` 保留给 `.toast`、`.info-hint-content`、`.library-options-body` 等浮层 |
| 单页表单或多步向导 | 3–8 个互不依赖的字段用单页表单；后面的字段跟着前面选择变化或流程很长才用向导 | 符合：设置按分区单页呈现，切分区保留草稿 |

补充：**渐进披露最多两层**。主工作区 → 一层就地面板或弹窗；再往下需要的子配置改用行内控件，不再叠新的遮罩层。现状：**符合**。全仓 `<details>` 最大嵌套为两层（`lyrics.tsx` 的 `.lyrics-details` 内再嵌 provider 尝试明细；`ToolSection` 内嵌 `InfoHint`），没有出现弹窗套弹窗；ⓘ 说明气泡属于解释而非披露层级，不计入此限。

---

## 四、细节打磨（按本仓库技术栈筛选）

只保留在 React 19 + 原生 CSS 变量 + `details` 架构里可落地的条目；依赖第三方动画库、WebGL、`view-transition-name` 全站铺开的重型方案不在范围内。

### 排版与光学

1. **行高与折行**：标题字号越大行高比越小；多行标题加 `text-wrap: balance`，正文段落 `max-width: 65ch` 配 `text-wrap: pretty`。
   现状：**部分符合**。`h1`（1.35）、`.heading-content h1`（1.25）、`.completion-main-stat strong`（1.1）行高比合理，`h1`/`h2` 已加 `text-wrap: balance`，`.banner p` 与 `.empty-hint` 用 `text-wrap: pretty` 并限 46–68ch；其余长说明段落尚未限制行宽。
2. **图标光学重心**：非对称图标（播放三角、返回箭头）在圆钮内偏移约按钮边长 3–4%，`dir="rtl"` 时镜像。
   现状：**偏差**。`.track-audition-trigger` 内 `Play` 图标几何居中，无 `translateX` 补偿。
3. **按钮光学内边距**：纯文字按钮横向内边距约为纵向 2 倍；带单侧图标时图标侧收窄 2–4px（用 `padding-inline-start/end`）；纯图标按钮四边等距，不套 1:2。
   现状：**部分偏差**。`.ui-button` 为 `padding: 5px 13px`，横向/纵向比 2.6，符合 2 倍规则；`.button-icon` 四边等距 5px，也符合纯图标要求。但带图标与不带图标共用同一套 13px 横向内边距，没有按「图标侧收窄 2–4px」做光学补偿（图标与文字的 `gap: 8px` 落在 6–8px 区间内，无需调整）。
4. **裁行盒内边距**：卡片首尾文字加 `text-box: trim-both cap alphabetic`，让四边等 padding 看起来等距。
   现状：**偏差**，全仓未使用，属渐进增强，可按需补。
5. **带色调中性灰**：背景、边框、次要文字统一同一色相，低色度。
   现状：**符合**。浅色 `#f6f5f2`/`#e2e2dc` 偏暖，深色 `#111214`/`#303238` 偏冷，均为带色调中性灰，不是纯黑白灰。
6. **键值双列对齐**：详情属性用 `<dl>` + `grid-template-columns: minmax(88px, 120px) minmax(0, 1fr)`，`baseline` 对齐，`dd` 允许 `overflow-wrap: anywhere`。
   现状：**部分符合**。`.track-file > dl` 已是 `<dl>` + Grid 双列，`dt` 次级色、`dd` 主色，语义与拆分方式正确；但首列写死 `140px`（未用 `minmax` 随最长标签收放），且没有 `align-items: baseline`，长标签换行时基线会错开。
7. **悬挂缩进**：折行正文左对齐同一阅读轴；序号放在固定左槽。
   现状：**符合**。`.track-title-line` 用 Grid 固定首列放 `.track-index`，折行正文对齐同一轴。

### 动效

8. **非对称进退场**：进场 200–240ms 减速曲线，退场约 150ms 加速曲线；只过渡 `transform` 与 `opacity`；`prefers-reduced-motion` 下取消位移。
   现状：**偏差**。全仓 39 条 `transition` 声明共用同一条 `--ease` 曲线，只有 24 条走 `var(--duration)`（180ms），其余散落 100/120/140/150/240/320/400ms 的硬编码时长，进退场同参；`detail-enter`（160ms）与 `toast-enter`（200ms）只有进场关键帧，没有对应的退场参数；`recent-arrow` 与 `lyrics-arrow` 的 `transition: all` 已收敛为 `opacity` 与 `transform`。
9. **可打断动效**：不要用 `isAnimating` 拦点击，也不要两段独立 `@keyframes`；优先 `transition`，需要惯性时用 `requestAnimationFrame` 弹簧并只改 `transform`。
   现状：**符合**。全仓 4 个 `@keyframes` 均为单向（`equalizer`、`skeleton-pulse`、`detail-enter`、`toast-enter`），无 `isAnimating` 之类动画期点击锁。
10. **列表重排连续性**：排序或筛选后行平滑滑到新位置。原生可用 `view-transition-name: match-element`，旧浏览器用 `useLayoutEffect` 记录 `getBoundingClientRect().top` 做 FLIP。
    现状：**偏差**。`startViewTransition` 只用于封面跳转（`library.tsx` 的 `library-artwork`），且已正确跳过 `prefers-reduced-motion`；列表排序与筛选切换时行直接跳到新位置，无过渡。
11. **数字按位滚动**：关键计数器更新时仅变动位滚动，其余数位静止；视觉滚筒 `aria-hidden`，另配视觉隐藏的完整数值。
    现状：**待确认**。`.metric strong`、`.completion-main-stat strong` 直接替换文本，未做按位动画；若要做，须保留现有 `tabular-nums` 与读屏整句播报。
12. **乐观更新与回滚**：高频可逆操作先 0ms 翻转界面，失败立即回滚并就地展开原因与重试；支付、删除等低容错操作禁用乐观更新。
    现状：**偏差**。批量勾选已是本地状态（`toggle` 直接改 `selected`），方向正确；但修复、保存标签、撤销这些写操作统一等请求返回才更新，失败只弹 toast，不在原位置展开原因与重试入口。
13. **意图感知悬停延时**：冷启动 300–400ms（文字提示）、450–600ms（大卡片）；同组按钮热态后 0ms 切换；移出缓冲 200–250ms；键盘聚焦 0ms，Esc 立即收起。
    现状：**偏差**。`InfoHint` 是原生 `details`，点击即开、无进入延时也无移出缓冲，指针扫过一排 ⓘ 会逐个弹开；Esc 收起并归焦已实现，键盘路径（0ms）符合要求。
14. **视图滚动入场**：用 `animation-timeline: view()` 渐进增强，只改 `opacity`/`transform`，不绑 JS 滚动监听。
    现状：**偏差**，未使用；长列表可选择性补。

### 控件与输入

15. **自增高输入框**：单层外框，内部 `textarea` 增高到上限后转内部滚动；发送按钮在底部独立行，不遮挡文字。
    现状：**待确认**。`.lyrics-editor`（`rows={7}`）与 `playlist`（`rows={4}`）的 `textarea` 用固定行数，超出后由自身滚动；当前没有「发送」动作，不涉及按钮遮挡，按需决定是否补自动增高。
16. **固定前后缀**：不可变前后缀在框内固定展示，聚焦/错误/禁用统一作用于外层，粘贴时剥离重复前缀。
    现状：**待确认**。暂无此类字段；`webhook` 用 `type="url"` 由浏览器处理协议。新增地址、路径类字段时应套用。
17. **按内容配框宽**：短字段按字符宽配框，长字段占满；同行用 Grid 配对，不用一律 100%。
    现状：**部分偏差**。`.settings-panel .form-grid` 已是两列 Grid，`.lyrics-threshold input`（110px）、`.candidate-source-filter > select`（180px）这类短字段已按内容配宽；但 `source`、`output` 与短数字字段共用同一套 `width: 100%` 规则，短字段在宽屏下仍被拉到整列宽。
18. **失焦校验 + 即时消错**：首次输入不报错，失焦或提交后才提示；回到输入且满足规则时同步清除；`aria-invalid` + `aria-describedby`，错误容器 `role="alert"`；失败时焦点移到第一个无效字段。
    现状：**偏差**。认证表单依赖原生 `required` 与 CSS 的 `:user-invalid` 边框，失焦时机符合要求；但全仓没有 `aria-invalid`/`aria-describedby` 与逐字段错误文案容器，屏幕阅读器只在提交后听到整体 `role="alert"`。
19. **输入法组合态防误触**：Enter 提交前判 `isComposing || keyCode === 229`；输入即搜要跳过组合态并在 `compositionend` 补一次。
    现状：**符合**（实时过滤部分）。`lib/utils.ts` 新增 `isComposing()`，音乐库搜索、工作台搜索、操作记录搜索与歌词来源诊断 4 处实时过滤改为组合态期间跳过、`onCompositionEnd` 再补一次。表单提交靠浏览器在组合态拦截 Enter，无需额外 `keydown` 防护。
20. **动态文案按钮防抖宽**：多状态文案用 `inline-grid` 叠放并隐藏非激活项，按最长文案自然锁宽，不用固定 px。
    现状：**偏差**。`jobs` 的「详情/收起」用条件渲染切换文案（`App.tsx` 的 `expanded === key ? collapse : details`），切换瞬间按钮宽度变化并把相邻按钮推开；`audition` 的「跟随歌词」用 `aria-pressed` 切换样式，宽度稳定，符合要求。
21. **长数字分段**：卡号、账号、手机号按 4 位或自然节拍分段，复制时写纯数字，输入时保持光标位置。
    现状：**待确认**。当前没有卡号、手机号一类字段，无需整改；新增时按该条执行。
22. **字符计数**：不用 `maxLength` 硬截断，允许超限并禁用提交，超限尾段高亮，剩余字数等宽。
    现状：**偏差**。全仓 9 处 `maxLength`（80、100、160、250、500、1000、4096 等）静默截断，超出后用户既看不到剩余额度也不知道被截断。
23. **宽面板展开不重排**：不要对文本容器直接过渡 `width`；外层 `overflow: hidden` 裁切，内层锁目标定宽。
    现状：**待确认**。当前宽面板（`library-options-body` 为固定 288px、`inline-details` 为自适应高度）没有宽度动画；将来加侧栏滑移或面板展开动效时按该条实现。

### 可读性与信息组织

24. **状态只标异常项**：正常、已通过、已完成的条目不渲染高饱和徽标，改用中性低对比文字；只有需用户介入的异常态启用语义色 + 图标 + 文字，并在同行就近给出修复入口。
    现状：**符合**。`.badge-ready` 已改为中性底 + 次级文字色，只保留一枚绿色圆点区分完成状态；`.track-output` 的重复覆盖已删除，网格视图仍视觉隐藏该徽标。任务徽标（`.badge-success` 等）保持语义色，`cleanup-and-ui.spec.ts` 的采样断言不受影响。
25. **空状态一句话 + 一个按钮**：空态文案只留一句，再给唯一操作。
    现状：**符合**。`Empty` 已支持 `hint` 并在标题下渲染一句说明，`.empty-hint` 限 46ch；`library`（空库与无匹配两种）、`jobs`、`overview` 的构建区与任务区均接上已有译文，每个空态只有一个操作按钮。
26. **相对时间 + 悬停绝对值**：默认显示「3 分钟前」，悬停或聚焦时揭示完整时间戳；用 `<time dateTime>` 语义。
    现状：**偏差**。`useI18n` 的 `date`/`fullDate` 用 `Intl.DateTimeFormat` 输出绝对时间，全仓无 `Intl.RelativeTimeFormat`；`<time>` 只用于操作记录与歌词时间轴。
27. **截断位置按信息选**：自然语言标题尾部截断；带扩展名/哈希的文件名中部截断（前段省略、后段锁末尾 8–12 字符）；深层路径头部截断并保留文件名。
    现状：**部分偏差**。`.track-name`、`.track-byline`、`.job-row strong`、`.job-row small` 的尾部省略正确；但 `.task-path` 没有独立规则，继承 `.task-description > small` 的等宽整行块，长路径直接换行；`.track-file dd`、`.operation-table code` 用 `overflow-wrap: anywhere` 整体折行。三者都没有中段或头部截断，带版本号或哈希的文件名会丢掉最能区分的那一段。
28. **长文行宽**：正文容器 `max-width: 62ch`，表格与代码块不套此限制。
    现状：**部分偏差**。`.settings-title p` 已限 70ch，属正确范围；但 `.banner p`、`.info-hint-content`、`.empty` 里的长说明（如 `repair.confirm` 这类 300 字符以上文案）没有行宽上限，宽屏下会铺满。
29. **渐进披露两级**：见「组件选型」补充条。现状为**符合**，保持不再加深层级。
30. **高频操作外露**：行内直接外露 1–2 个高频动作，其余进单层溢出菜单，菜单项用动词短语。
    现状：**符合**：`track-output` 直接露出修复与详情按钮，低频动作收进 `selection-more`；菜单项为动宾短语。
31. **菜单按可用性分组**：可用项在上，不可用项集中在下并说明原因，`aria-disabled` 保留可读。
    现状：**待确认**：可在 `active-filters` 与筛选下拉的禁用情况上核对。
32. **空态与骨架等高**：骨架与真实内容结构等高，替换时 0 CLS。
    现状：**符合**：`.library-loading` 的骨架卡片保持 `aspect-ratio: 1`，与真实封面组等高。

### 交互细节

33. **44px 热区扩展**：图标视觉尺寸 16–24px，用透明 `::after` 把热区扩到桌面 ≥32px、触屏 ≥44px，且相邻热区不重叠。
    现状：**部分符合**。触屏与粗指针仍由统一规则把按钮、`summary`、复选框行抬到 44px 实心盒子；桌面细指针下，密集行内（`.track-output .ui-button`、`.forget-record`、`.detail-heading .ui-button`、`.task-delete`）的 28px 按钮改用透明 `::after` 把热区扩到 32px，视觉尺寸与行高不变。三处行间距 6–8px、中心距 34–36px，扩展后互不重叠。`.track-audition-trigger` 仍为 32px 盒子，未加扩展层。
34. **悬停显现行内操作**：次级操作在静止态隐藏，悬停或聚焦时与时间戳交叉切换；隐藏项保留在 DOM 与 Tab 序列，触屏下常驻。
    现状：**部分偏差**。`.track-expand-icon`、`.library-group-select` 用 `opacity` 切换而非 `display: none`，键盘仍可达，做法正确；但 `.track-expand-icon` 在 `(hover: none), (pointer: coarse)` 下没有强制显示规则（该处只处理了 `.library-group-select`），触屏用户看不到行可以展开的提示；`recent-arrow`、`lyrics-arrow` 用 `transition: all`，应只过渡 `opacity`/`transform`。
35. **滚动感知边缘渐隐**：仅在仍有未滚动内容的方向显示渐隐，到端点取消。
    现状：**偏差**，未实现；`.library-options-body`、`.sidebar-navigation` 等滚动区无边缘提示。
36. **双层阴影与渐变遮罩**：浮层阴影拆为近距接触影 + 远距漫反射影；叠字图片用多段非线性遮罩。
    现状：**部分符合**。`--shadow-float` 已是「远距漫反射 + 近距接触」两段阴影，静止容器的 `--shadow-card` 已解析为 `none`；图片叠字的多段非线性遮罩仍未使用。
37. **原生属性退场**：能纯 CSS 订阅 `details[open]`/`:popover-open` 的退场就用 `@starting-style` 与 `transition-behavior: allow-discrete`，而非 JS 控制。
    现状：**部分偏差**。`#library-comparison` 与 `.selection-more` 已用 `@supports (interpolate-size: allow-keywords)` + `::details-content` 的 `block-size` 过渡配 `allow-discrete` 做高度动画，是仓库里的正确样本；但全仓 0 处 `@starting-style`，`.info-hint`、`.library-options`、`.selection-more` 这些浮层仍是瞬时出现、无入场退场过渡。
38. **match-element 列表重排**：见动效第 10 条。
39. **粘性表头与层叠隔离**：粘性顶栏设明确低 `z-index`，内部绝对定位卡片加 `isolation: isolate`，不放纵堆到 `9999`。
    现状：**部分偏差**。`z-index` 集中在 10–100 之间、没有失控的 `9999`，`.sidebar`（10）、`.toast`（50）、`.session-dialog`（90）、`.skip-link`（100）分工清晰；但全仓 0 处 `isolation`，`.inline-details > .detail-heading`（`sticky` + `z-index: 4`）与卡片内含浮层（`.info-hint[open]`、`.library-options-body`）之间靠局部抬升 `z-index` 维持，未做局部层叠上下文隔离。
40. **容器查询自适应卡片**：复用卡片在外层声明 `container-type: inline-size`，用 `@container (max-width: 340px)` 切换排版，而不是只看窗口宽度。
    现状：**部分偏差**。`.operation-table-wrap` 已用 `container-type: inline-size` 配 `@container (width < 720px)` 把宽表转成卡片，是仓库里唯一正确用例；`.metric`、`.library-group`、`.job-row` 等复用卡片仍只按窗口断点（1100/800/600/440）排版，放进窄侧栏时不会切换。

---

## 五、纯 UI 改动的验收要求

按 [AGENTS.md](../AGENTS.md#change-scoped-acceptance) 的变更范围规则执行。

- 本清单的整改若只涉及样式、布局、图标或展示文案，且事件处理、API 调用、鉴权、设置、浏览器持久化与状态语义不变，按纯 UI 变更走；仅改一个文件路径不构成纯 UI 依据。
- 优先扩充既有 UI 检查（`web/tests/` 下的 `ui-refinement`、`workspace-layout`、`appearance`、`cleanup-and-ui`），保留其关注点：导航、密度、溢出、焦点与交互。不要新增只冻结装饰像素值的断言，也不要为了绕开回归而放宽现有断言。
- 必须保留的既有保证：键盘可达、焦点环可见、窄屏不横向溢出、长译文与长路径可容纳、`prefers-reduced-motion` 与 `forced-colors` 下可用、明暗两套主题下对比度达标。
- 修改 `zh-CN.json` 与 `en.json` 的键或占位符时，两份目录必须同步；改 `error.*` 文案需同时核对 `web/src/i18n.tsx` 映射的后端诊断措辞。
- 本地只做源码与静态检查，不安装依赖、不编译、不在本地跑应用验收或构建镜像；由 GitHub Actions 承担安装、编译与验收。

---

## 六、优先级建议

按「先修缺陷、再调体验」的顺序推进。

1. 底线缺陷：单句文案的句号与「点击」式指令、选中行左侧竖条、浅色输入框边框对比度、选中态与悬停的零位移、浮层 `overscroll-behavior: contain`、`window.confirm` 换成带对象标题的确认层、主题切换同帧变色。
2. 组件语义：`.segmented` 与 `.filter-tabs` 的 role 归位、设置页启用开关改回 checkbox（空状态补说明与唯一按钮已完成）。
3. 视觉降噪（已完成）：`ready` 徽标退回中性色、静止卡片去掉 `--shadow-card`、`transition: all` 收敛为 `opacity`/`transform`、减弱动画规则改为只取消位移与缩放。
4. 细节打磨：按「动效 → 输入 → 可读性 → 交互细节」逐条落地，每项独立提交，便于按纯 UI 变更单独验收。

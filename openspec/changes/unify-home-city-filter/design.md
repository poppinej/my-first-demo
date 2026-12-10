# Design

## Context

动机与变更范围见 `proposal.md`。与设计相关的现状约束：

- 首页 `app/page.tsx` 是 async server component，已通过 `getCurrentUser()` 直连后端；城市/主题参数先经内置清单校验再透传给联动区块。
- 列表页已确立降级先例：`app/attractions/page.tsx` 用 try/catch 把 `getCityOptions()` 失败收敛为 `null`，`AttractionFilters` 收到 `null` 时隐藏城市维度，且 `city` 仅在命中选项时透传。
- `CityTopicFilter` 的 `cities` / `topics` 目前都是可选 props，缺省引用 `filter-options.ts` 的 `CITIES` / `TOPICS` 常量。
- `GET /api/cities` 已是城市真源（`CityOption{slug, name}`，无分页，形状不变），前端 `getCityOptions()` 已有类型与实现。
- 主题无后端端点，`TOPICS` 四值为固定枚举。

## Goals / Non-Goals

**Goals:**

- 首页城市组选项与合法性校验同源：唯一来源为服务端城市真源，真源新增城市无需改前端代码即可出现在首页并被接受。
- 首页与列表页的城市降级口径一致：真源不可用 → 隐藏城市维度、`city` 一律不透传。
- 消除第二份城市清单（删除 `CITIES` 常量），使「遗漏传参」成为编译错误而非静默回退。

**Non-Goals:**

- 不抽象通用「下拉选项加载器」或改动主题维度的取数方式（主题仍为固定枚举）。
- 不引入请求级缓存 / `unstable_cache` / ISR；首页保持现有动态渲染。
- 不调整 `homepage-city-topic-filter` 其余 requirement（URL 写入、重置、联动范围、非法参数、布局）及其 scenarios。

## Decisions

### D1：真源失败时隐藏城市组（而非内置清单兜底）

`app/page.tsx` 将 `getCityOptions()` 失败收敛为 `null`，`CityTopicFilter` 收到 `null` 时不渲染城市下拉，只保留主题与重置。

- 否决「失败回退内置 4 城清单」：兜底清单缺杭州，正是本次要消灭的漂移源；保留它等于保留第二份真源，且用户看到的清单与真源不一致时会把「真源里有但兜底没有的城市」误判为不可选。
- 否决「城市组置灰显示不可用」：Radix Select 置灰需要额外的状态与提示文案，且「系统不可用」与「加载失败」语义混淆；列表页已验证「隐藏」方案，两端一致优先。

### D2：city 合法性以真源清单成员判断

`city = cityOptions?.some(o => o.slug === cityParam) ? cityParam : undefined`。不再使用 `isKnownValue(cityParam, CITIES)`，也不加 kebab-case 正则前置校验——真源成员判断本身即覆盖格式（真源值全为合法 slug）。

- 否决「保留 CITIES + 正则做前置格式校验」：`CITIES` 即将删除；列表页的 `CITY_PATTERN` 前置校验是为「先过滤明显非法值、再取真源」的顺序服务的，首页先拿真源后校验，无此需要。

### D3：`CityTopicFilter` 的 `cities` 改为必填 `FilterOption[] | null`

`topics` 保持可选（缺省 `TOPICS`）。城市选项的来源只有调用方（首页服务端组件）下发的真源，组件不再持有任何缺省城市清单。

- 否决「`cities?: FilterOption[]` 保留缺省 CITIES、由首页覆盖」：缺省值会让 `CITIES` 删不掉；且调用方忘传时静默回退 4 城假清单，与本次「单一真源」目标直接冲突。必填 + `null` 让遗漏在编译期暴露。
- 否决「拆成独立的城市筛选组件」：主题组仍需与城市组共享 `OptionSelect` 与重置逻辑，拆分只会重复代码；现约束（仅首页一个调用方）不值得为此重构。

### D4：首页两路取数并行并就地降级

```ts
const [user, cityOptions] = await Promise.all([
  getCurrentUser(),
  getCityOptions().catch(() => null),
])
```

- `getCurrentUser` 与 `getCityOptions` 互不依赖，串行 await 会多一个网络往返；`Promise.all` 不改变页面动态渲染方式（原本即因 `getCurrentUser` 动态）。
- `.catch(() => null)` 把降级收敛在一行，语义与列表页 try/catch 等价，页面不因此进入错误态。

### D5：删除 `CITIES`，`filter-options.ts` 只保留主题相关

`TOPICS`、`ALL_VALUE`、`isKnownValue` 保留（`isKnownValue` 仍被首页用于主题校验、被测试用于哨兵断言）。`filter-options.test.ts` 删除 CITIES 相关断言，保留 TOPICS 的 kebab-case/label 校验与 `isKnownValue` 行为测试。

- 否决「标记 deprecated 后保留」：无消费方的常量是死代码，下一次有人 import 就会把假清单带回来。

### D6：spec delta 只改「选项来源与全量渲染」

「非法参数值按未筛选处理」requirement 的「不在选项清单内」措辞在真源语义下自然成立（清单即渲染出的真源选项），atlantis 等 scenarios 行为不变，不做 delta，避免无行为变化的措辞重写。

## Risks / Trade-offs

- [首页每次渲染多一次 `GET /api/cities` 请求] → 载荷小（5 行 `{slug,name}`）、无分页，与列表页同等成本；若后续观测到首页时延明显上升，再单独立项评估缓存，本期 Out of Scope 已声明。
- [`CityTopicFilter` 必填 props 为破坏性变更，可能漏改其他调用方] → 已全仓检索：调用方仅 `app/page.tsx`；TypeScript 必填校验兜底。
- [首页测试若只 mock 成功路径，降级分支无回归保护] → `app/page.test.tsx` 增加「真源失败 → 城市组隐藏 + city 不透传」用例；`city-topic-filter.test.tsx` 增加 `cities={null}` 渲染用例。
- [真源顺序/内容变化直接影响首页下拉展示] → 这正是预期收益（与列表页同一真源、同一顺序）；`attractions-api` spec 已约定顺序稳定。
- [空真源与降级态的用户语义] → 城市真源返回空数组时与取数失败同口径：城市维度整体隐藏、`city` 不透传（评审 Low-1 修复，已补首页用例）。降级态下 URL 残留的 `city` 参数不予清理：此时无城市维度可校验，「重置」按既有 requirement「两维度均未选中时不可触发」保持禁用；残留参数不产生错误取数，真源恢复后自动重新生效。

## Migration Plan

纯前端行为改造，无数据迁移、无后端部署依赖、无 API 契约变化。回滚方式：revert 前端提交并回顶层指针；首页立即恢复内置 4 城口径，无残留状态。

## Open Questions

（无）

# Spec Delta

## ADDED Requirements

### Requirement: 评论条的锚点定位

帖子详情页的每条评论 MUST 携带稳定锚点 `comment-<commentId>`；当地址带 `#comment-<id>` 时 MUST 滚动到该评论并给出可辨的高亮，MUST NOT 报错或阻塞其余内容渲染；锚点指向不存在或已删除的评论时 MUST 保持页面正常呈现。

#### Scenario: 精确锚点定位

- **WHEN** 打开带 `#comment-123456` 的帖子详情地址且该评论存在
- **THEN** 页面滚动到该评论
- **AND** 该评论获得可见的高亮

#### Scenario: 锚点不存在

- **WHEN** 地址中的锚点指向不存在的评论标识
- **THEN** 页面正常呈现评论列表，不抛错也不空白

#### Scenario: 已删除评论的锚点

- **WHEN** 地址中的锚点指向一条已删除但仍以占位形式渲染的评论
- **THEN** 页面定位到该占位条目
- **AND** 不出现「评论不存在」之外的额外错误

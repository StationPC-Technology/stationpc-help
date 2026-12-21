// Fumadocs 用范围查询切换手机抽屉。旧内核只识别传统的 min-width 写法。
if (!window.matchMedia('(width >= 0px)').matches) {
  const matchMedia = window.matchMedia.bind(window);
  window.matchMedia = (query) =>
    matchMedia(query === '(width < 768px)' ? 'not all and (min-width: 768px)' : query);
}

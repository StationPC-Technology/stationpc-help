// Fumadocs 用范围查询切换手机抽屉。旧内核只识别传统的 min-width 写法。
if (!window.matchMedia('(width >= 0px)').matches) {
  const matchMedia = window.matchMedia.bind(window);
  window.matchMedia = (query) =>
    matchMedia(query === '(width < 768px)' ? 'not all and (min-width: 768px)' : query);
}

// Android 12 内嵌 WebView 可能把三键导航栏计入网页可视高度。
if (/\bAndroid 12\b[^)]*; wv\)/i.test(navigator.userAgent)) {
  document.documentElement.dataset.android12Webview = '';
}

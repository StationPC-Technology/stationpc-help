import type { Locale } from './i18n';

/**
 * 站首页（/）的界面文案。
 *
 * 与 `product-labels.ts` 的分工：那里放「跨页面骨架」的短词（产品线名、进入文档、篇数），
 * 这里只放首页专有的句子与分区标题。页面正文仍然只在 content/docs/<lang>/**，
 * 模块卡片的标题与热门文档都取自页面树，不在这里手写。
 */
interface HomeStrings {
  metaTitleSuffix: string;
  /** Hero 大标题（无品牌前缀的短版站名，品牌词在顶栏 logo 上） */
  heroTitle: string;
  searchPlaceholder: string;
  /** 搜索框右侧的提交按钮 */
  searchButton: string;
  /** 搜索框下方的「热门搜索」引导 */
  hotSearch: string;
  /** 搜索无结果时的提示 */
  noResults: string;
  /** 清空输入框的按钮，读屏用 */
  clear: string;
  /** 结果面板底部「查看全部结果」按钮 */
  searchMore: string;
  faq: string;
  /** FAQ 手风琴展开后的「阅读全文」链接 */
  readMore: string;
  /** 联系横幅的「了解更多」按钮 */
  learnMore: string;
  /** 联系横幅邮箱行的「邮箱」前缀 */
  emailLabel: string;
}

const homeStrings: Record<Locale, HomeStrings> = {
  en: {
    metaTitleSuffix: 'User Guides, Setup & Technical Support',
    heroTitle: 'Help Center',
    searchPlaceholder: 'Search all docs, e.g.”initialize”',
    searchButton: 'Search',
    hotSearch: 'Popular searches:',
    noResults: 'No matching documents',
    clear: 'Clear',
    searchMore: 'Show all results',
    faq: 'FAQ',
    readMore: 'Read the full guide',
    learnMore: 'Learn more',
    emailLabel: 'Email',
  },
  zh: {
    metaTitleSuffix: '使用指南、安装设置与技术支持',
    heroTitle: '帮助中心',
    searchPlaceholder: '搜索全部文档，例如「初始化」',
    searchButton: '搜索',
    hotSearch: '热门搜索：',
    noResults: '没有找到相关的文档',
    clear: '清除',
    searchMore: '查看全部结果',
    faq: '常见问题',
    readMore: '阅读完整文档',
    learnMore: '了解更多',
    emailLabel: '邮箱',
  },
  'zh-Hant': {
    metaTitleSuffix: '使用指南、安裝設定與技術支援',
    heroTitle: '說明中心',
    searchPlaceholder: '搜尋全部文件，例如「初始化」',
    searchButton: '搜尋',
    hotSearch: '熱門搜尋：',
    noResults: '找不到相關文件',
    clear: '清除',
    searchMore: '檢視全部結果',
    faq: '常見問題',
    readMore: '閱讀完整文件',
    learnMore: '瞭解更多',
    emailLabel: '信箱',
  },
  ja: {
    metaTitleSuffix: 'ユーザーガイド・初期設定・テクニカルサポート',
    heroTitle: 'ヘルプセンター',
    searchPlaceholder: 'ドキュメントを検索（例:「初期化」）',
    searchButton: '検索',
    hotSearch: '人気の検索：',
    noResults: '該当するドキュメントがありません',
    clear: 'クリア',
    searchMore: 'すべての結果を表示',
    faq: 'よくある質問',
    readMore: '全文を読む',
    learnMore: '詳しく見る',
    emailLabel: 'メール',
  },
  ko: {
    metaTitleSuffix: '사용 가이드, 초기 설정 및 기술 지원',
    heroTitle: '도움말 센터',
    searchPlaceholder: '문서 검색 (예: "초기화")',
    searchButton: '검색',
    hotSearch: '인기 검색어:',
    noResults: '일치하는 문서가 없습니다',
    clear: '지우기',
    searchMore: '모든 결과 보기',
    faq: '자주 묻는 질문',
    readMore: '전체 문서 보기',
    learnMore: '자세히 보기',
    emailLabel: '이메일',
  },
  de: {
    metaTitleSuffix: 'Benutzerhandbücher, Einrichtung und technischer Support',
    heroTitle: 'Hilfe-Center',
    searchPlaceholder: 'Alle Dokumente durchsuchen, z. B. „Initialisierung"',
    searchButton: 'Suchen',
    hotSearch: 'Beliebte Suchbegriffe:',
    noResults: 'Keine passenden Dokumente gefunden',
    clear: 'Löschen',
    searchMore: 'Alle Ergebnisse anzeigen',
    faq: 'Häufige Fragen',
    readMore: 'Vollständige Anleitung lesen',
    learnMore: 'Mehr erfahren',
    emailLabel: 'E-Mail',
  },
  fr: {
    metaTitleSuffix: 'Guides d’utilisation, configuration et assistance technique',
    heroTitle: 'Centre d’aide',
    searchPlaceholder: 'Rechercher dans les documents, ex. « initialisation »',
    searchButton: 'Rechercher',
    hotSearch: 'Recherches populaires :',
    noResults: 'Aucun document correspondant',
    clear: 'Effacer',
    searchMore: 'Afficher tous les résultats',
    faq: 'Questions fréquentes',
    readMore: 'Lire le guide complet',
    learnMore: 'En savoir plus',
    emailLabel: 'E-mail',
  },
  es: {
    metaTitleSuffix: 'Guías de usuario, configuración y soporte técnico',
    heroTitle: 'Centro de ayuda',
    searchPlaceholder: 'Buscar en los documentos, p. ej. «inicialización»',
    searchButton: 'Buscar',
    hotSearch: 'Búsquedas populares:',
    noResults: 'No se encontraron documentos',
    clear: 'Borrar',
    searchMore: 'Mostrar todos los resultados',
    faq: 'Preguntas frecuentes',
    readMore: 'Leer la guía completa',
    learnMore: 'Más información',
    emailLabel: 'Correo',
  },
  it: {
    metaTitleSuffix: 'Guide, configurazione e assistenza tecnica',
    heroTitle: 'Centro assistenza',
    searchPlaceholder: 'Cerca nelle guide',
    searchButton: 'Cerca',
    hotSearch: 'Ricerche frequenti',
    noResults: 'Nessun documento trovato',
    clear: 'Cancella',
    searchMore: 'Mostra tutti i risultati',
    faq: 'Domande frequenti',
    readMore: 'Leggi la guida completa',
    learnMore: 'Scopri di più',
    emailLabel: 'Email',
  },
};

export function getHomeStrings(locale: Locale | string): HomeStrings {
  return homeStrings[(locale as Locale) in homeStrings ? (locale as Locale) : 'en'];
}

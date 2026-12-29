/**
 * Roadmap 看板 UI 文案（旧站 RoadmapBoard.vue labels 字典迁移）。
 * 页面文案在 MDX 里走翻译流程，这里只放组件内部的固定标签。
 */
export type RoadmapLabels = {
  nextRelease: string;
  eta: string;
  itemUnit: string;
  planning: string;
  planned: string;
  developing: string;
  release: string;
  empty: string;
  viewDetail: string;
  collapse: string;
  close: string;
};

export const roadmapLabels: Record<string, RoadmapLabels> = {
  zh: {
    nextRelease: '下个版本', eta: '预计', itemUnit: '项更新', planning: '规划中', planned: '已排期',
    developing: '开发中', release: '已发布', empty: '暂无条目', viewDetail: '查看详情', collapse: '收起', close: '关闭',
  },
  'zh-Hant': {
    nextRelease: '下個版本', eta: '預計', itemUnit: '項更新', planning: '規劃中', planned: '已排期',
    developing: '開發中', release: '已發布', empty: '暫無條目', viewDetail: '查看詳情', collapse: '收起', close: '關閉',
  },
  en: {
    nextRelease: 'Next release', eta: 'Expected', itemUnit: 'updates', planning: 'Planning', planned: 'Scheduled',
    developing: 'In development', release: 'Released', empty: 'No items yet', viewDetail: 'View details', collapse: 'Collapse', close: 'Close',
  },
  ja: {
    nextRelease: '次のリリース', eta: '予定', itemUnit: '件の更新', planning: '計画中', planned: 'リリース予定',
    developing: '開発中', release: '公開済み', empty: '項目がありません', viewDetail: '詳細を見る', collapse: '閉じる', close: '閉じる',
  },
  ko: {
    nextRelease: '다음 버전', eta: '예정', itemUnit: '개 업데이트', planning: '계획 중', planned: '출시 예정',
    developing: '개발 중', release: '출시됨', empty: '항목이 없습니다', viewDetail: '자세히 보기', collapse: '접기', close: '닫기',
  },
  de: {
    nextRelease: 'Nächste Version', eta: 'Voraussichtlich', itemUnit: 'Updates', planning: 'In Planung', planned: 'Terminiert',
    developing: 'In Entwicklung', release: 'Veröffentlicht', empty: 'Keine Einträge', viewDetail: 'Details ansehen', collapse: 'Zuklappen', close: 'Schließen',
  },
  fr: {
    nextRelease: 'Prochaine version', eta: 'Prévu', itemUnit: 'mises à jour', planning: 'En planification', planned: 'Planifié',
    developing: 'En développement', release: 'Publié', empty: 'Aucune entrée', viewDetail: 'Voir les détails', collapse: 'Réduire', close: 'Fermer',
  },
  es: {
    nextRelease: 'Próxima versión', eta: 'Previsto', itemUnit: 'actualizaciones', planning: 'En planificación', planned: 'Programado',
    developing: 'En desarrollo', release: 'Publicado', empty: 'Sin elementos', viewDetail: 'Ver detalles', collapse: 'Contraer', close: 'Cerrar',
  },
  it: {
    nextRelease: 'Prossima versione', eta: 'Uscita prevista', itemUnit: 'novità', planning: 'In valutazione', planned: 'In programma',
    developing: 'In sviluppo', release: 'Pubblicato', empty: 'Nessuna voce', viewDetail: 'Vedi dettagli', collapse: 'Comprimi', close: 'Chiudi',
  },
};

export function getRoadmapLabels(locale: string): RoadmapLabels {
  return roadmapLabels[locale] ?? roadmapLabels.en;
}

const en = {
  ask: 'Ask AI', welcome: 'What do you want to know?', placeholder: 'Ask a question',
  summary: 'Summarize this page', desktop: 'How do I install my DA400?', portable: 'How do I initialize PocketCloud?',
  backup: 'How can I back up files?',
  send: 'Send', stop: 'Stop', close: 'Close', clear: 'Clear chat', retry: 'Retry', sources: 'Reference pages',
  searching: 'Searching the docs…', unavailable: 'Ask AI is not configured yet. You can still search the docs.',
  missing: 'I couldn’t find an answer in these docs. Try including your model or the feature name.',
  failed: 'Couldn’t complete the answer.', limited: 'Too many requests. Try again in a minute.', stopped: 'Stopped',
};

const copy: Record<string, typeof en> = {
  en,
  zh: {
    ask: '问 AI', welcome: '你想了解什么？', placeholder: '输入你的问题',
    summary: '总结当前页面', desktop: '如何安装 DA400？', portable: '如何初始化 PocketCloud？',
    backup: '如何备份文件？',
    send: '发送', stop: '停止生成', close: '关闭', clear: '清空对话', retry: '重试', sources: '参考文档',
    searching: '正在查找文档…', unavailable: 'AI 问答尚未配置，你仍可使用文档搜索。',
    missing: '当前文档没有足够依据回答这个问题。请补充设备型号或功能名称。',
    failed: '回答未能完成。', limited: '请求过于频繁，请稍后再试。', stopped: '已停止生成',
  },
  'zh-Hant': {
    ask: '問 AI', welcome: '你想了解什麼？', placeholder: '輸入你的問題',
    summary: '摘要目前頁面', desktop: '如何安裝 DA400？', portable: '如何初始化 PocketCloud？',
    backup: '如何備份檔案？',
    send: '傳送', stop: '停止產生', close: '關閉', clear: '清除對話', retry: '重試', sources: '參考文件',
    searching: '正在搜尋文件…', unavailable: 'AI 問答尚未設定，仍可使用文件搜尋。',
    missing: '目前的文件不足以回答這個問題。請補充裝置型號或功能名稱。',
    failed: '無法完成回答。', limited: '請求過於頻繁，請稍後再試。', stopped: '已停止產生',
  },
  ja: {
    ask: 'AI に質問', welcome: '何を知りたいですか？', placeholder: '質問を入力',
    summary: 'このページを要約して', desktop: 'DA400 の設置方法は？', portable: 'PocketCloud の初期設定方法は？',
    backup: 'ファイルをバックアップするには？',
    send: '送信', stop: '生成を停止', close: '閉じる', clear: '会話を消去', retry: '再試行', sources: '参考ページ',
    searching: 'ドキュメントを検索中…', unavailable: 'AI は未設定です。ドキュメント検索をご利用ください。',
    missing: '資料から回答を確認できません。機種や機能名を追加してください。',
    failed: '回答を完了できませんでした。', limited: 'しばらくしてから再試行してください。', stopped: '停止しました',
  },
  ko: {
    ask: 'AI에 질문', welcome: '무엇이 궁금하신가요?', placeholder: '질문을 입력하세요',
    summary: '이 페이지 요약하기', desktop: 'DA400을 어떻게 설치하나요?', portable: 'PocketCloud를 어떻게 초기화하나요?',
    backup: '파일을 어떻게 백업하나요?',
    send: '전송', stop: '생성 중지', close: '닫기', clear: '대화 지우기', retry: '다시 시도', sources: '참고 문서',
    searching: '문서 검색 중…', unavailable: 'AI가 설정되지 않았습니다. 문서 검색은 계속 사용할 수 있습니다.',
    missing: '문서에서 답을 찾지 못했습니다. 모델명이나 기능명을 추가해 주세요.',
    failed: '답변을 완료하지 못했습니다.', limited: '요청이 많습니다. 잠시 후 다시 시도하세요.', stopped: '중지됨',
  },
  de: {
    ask: 'KI fragen', welcome: 'Was möchtest du wissen?', placeholder: 'Frage stellen',
    summary: 'Diese Seite zusammenfassen', desktop: 'Wie installiere ich meinen DA400?', portable: 'Wie initialisiere ich PocketCloud?',
    backup: 'Wie sichere ich Dateien?',
    send: 'Senden', stop: 'Anhalten', close: 'Schließen', clear: 'Chat löschen', retry: 'Erneut versuchen', sources: 'Quellen',
    searching: 'Dokumentation wird durchsucht…', unavailable: 'Die KI ist noch nicht eingerichtet. Die Suche ist weiterhin verfügbar.',
    missing: 'In der Dokumentation fehlt eine Antwort. Nenne bitte das Modell oder die Funktion.',
    failed: 'Die Antwort konnte nicht abgeschlossen werden.', limited: 'Zu viele Anfragen. Bitte warte eine Minute.', stopped: 'Angehalten',
  },
  fr: {
    ask: 'Demander à l’IA', welcome: 'Que souhaitez-vous savoir ?', placeholder: 'Posez votre question',
    summary: 'Résumer cette page', desktop: 'Comment installer mon DA400 ?', portable: 'Comment initialiser PocketCloud ?',
    backup: 'Comment sauvegarder mes fichiers ?',
    send: 'Envoyer', stop: 'Arrêter', close: 'Fermer', clear: 'Effacer la discussion', retry: 'Réessayer', sources: 'Références',
    searching: 'Recherche en cours…', unavailable: 'L’IA n’est pas configurée. La recherche reste disponible.',
    missing: 'La documentation ne suffit pas pour répondre. Précisez le modèle ou la fonction.',
    failed: 'Réponse interrompue.', limited: 'Trop de demandes. Réessayez dans une minute.', stopped: 'Génération arrêtée',
  },
  es: {
    ask: 'Preguntar a la IA', welcome: '¿Qué quieres saber?', placeholder: 'Escribe una pregunta',
    summary: 'Resume esta página', desktop: '¿Cómo instalo mi DA400?', portable: '¿Cómo inicializo PocketCloud?',
    backup: '¿Cómo hago una copia de seguridad de mis archivos?',
    send: 'Enviar', stop: 'Detener', close: 'Cerrar', clear: 'Borrar chat', retry: 'Reintentar', sources: 'Referencias',
    searching: 'Buscando en los documentos…', unavailable: 'La IA aún no está configurada. Puedes usar la búsqueda.',
    missing: 'No hay información suficiente en la documentación. Indica el modelo o la función.',
    failed: 'No se pudo completar la respuesta.', limited: 'Demasiadas solicitudes. Espera un minuto.', stopped: 'Generación detenida',
  },
  it: {
    ask: 'Chiedi all’IA', welcome: 'Cosa vuoi sapere?', placeholder: 'Scrivi una domanda',
    summary: 'Riassumi questa pagina', desktop: 'Come installo il DA400?', portable: 'Come inizializzo PocketCloud?',
    backup: 'Come faccio il backup dei file?',
    send: 'Invia', stop: 'Interrompi', close: 'Chiudi', clear: 'Cancella la chat', retry: 'Riprova', sources: 'Fonti',
    searching: 'Ricerca nelle guide…', unavailable: 'L’IA non è ancora configurata. Puoi comunque cercare nelle guide.',
    missing: 'Non ho trovato una risposta nelle guide. Prova a specificare il modello o la funzione.',
    failed: 'Non è stato possibile completare la risposta.', limited: 'Troppe richieste. Riprova tra un minuto.', stopped: 'Risposta interrotta',
  },
};

export function chatCopy(locale: string) {
  return copy[locale] ?? en;
}

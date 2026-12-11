import { getContactStrings, type ContactItem } from '@/lib/contact-copy';

function Item({ item }: { item: ContactItem }) {
  // `pre` 以拉丁字母结尾（如「访问」「Join the」）且链接是英文时才补空格；
  // 中文/日文/韩文链接直接贴上去，避免「加入 内测组」这种多余空格。
  const cjk = /[\u3040-\u9fff\uac00-\ud7af]/;
  const needsSpace =
    item.pre.length > 0 &&
    !/\s$/.test(item.pre) &&
    !cjk.test(item.linkText?.charAt(0) ?? '');
  const tail = (
    <>
      {item.pre}
      {item.linkText && item.href ? (
        <>
          {needsSpace ? ' ' : null}
          <a href={item.href} target="_blank" rel="noreferrer">
            {item.linkText}
          </a>
        </>
      ) : null}
      {item.post}
    </>
  );

  return (
    <li>
      <strong>{item.label}</strong>
      {item.pre || item.linkText || item.post ? ': ' : null}
      {tail}
    </li>
  );
}

/**
 * 联系我们正文。桌面式与便携式共用同一份渠道信息，各自在自己的产品域下渲染，
 * 这样侧栏不会因为点「联系我们」而跳出产品（八个语言的文案在 contact-copy.ts）。
 */
export function ContactInfo({ locale }: { locale: string }) {
  const t = getContactStrings(locale);

  return (
    <div>
      <p>{t.intro}</p>
      <h2>{t.platform}</h2>
      <ul>
        {t.items.map((item) => (
          <Item key={item.label} item={item} />
        ))}
      </ul>
      <h2>{t.feedback}</h2>
      <ul>
        {t.feedbackItems.map((item) => (
          <Item key={item.label} item={item} />
        ))}
      </ul>
    </div>
  );
}

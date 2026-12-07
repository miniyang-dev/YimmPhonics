import Emoji from './Emoji';

/**
 * 句子題的圖（格式見 scripts/sentences.txt 開頭）：
 *   「🐶 👍」空格隔開的並排；「🐱*3」三隻貓；
 *   「A^B」A 在 B 上面、「A_B」A 在 B 下面、「A@B」A 在 B 裡面。
 */
export default function Pic({ pic, className }: { pic: string; className?: string }) {
  return (
    <span className={'pic' + (className ? ' ' + className : '')} aria-hidden="true">
      {pic.split(/\s+/).filter(Boolean).map((part, i) => (
        <Part key={i} part={part} />
      ))}
    </span>
  );
}

function Part({ part }: { part: string }) {
  const rel = part.match(/^(.+?)([\^_@])(.+)$/u);
  if (rel) {
    const [, a, op, b] = rel;
    if (op === '^')
      return (
        <span className="pic-stack">
          <span className="pic-small"><Emoji e={a} /></span>
          <Emoji e={b} />
        </span>
      );
    if (op === '_')
      return (
        <span className="pic-stack">
          <Emoji e={b} />
          <span className="pic-small"><Emoji e={a} /></span>
        </span>
      );
    return (
      <span className="pic-in">
        <Emoji e={b} />
        <span className="pic-inner"><Emoji e={a} /></span>
      </span>
    );
  }
  const many = part.match(/^(.+)\*(\d+)$/u);
  if (many) {
    const n = Number(many[2]);
    return (
      <span className={'pic-many n' + n}>
        {Array.from({ length: n }, (_, i) => (
          <Emoji key={i} e={many[1]} />
        ))}
      </span>
    );
  }
  return <Emoji e={part} />;
}

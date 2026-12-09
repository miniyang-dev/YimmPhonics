// 好幾個畫面共用的小元件：載入中、星星、進度點、翻頁
import Emoji from '../Emoji';

/** 題庫還在載入 */
export function Loading() {
  return (
    <div className="screen center">
      <Emoji e="⏳" />
    </div>
  );
}

/** 三顆星，拿到幾顆就亮幾顆。big：結算畫面那種大星星，一顆一顆跳出來 */
export function Stars({ stars, small, big }: { stars: number; small?: boolean; big?: boolean }) {
  const row = [1, 2, 3].map((n) =>
    big ? (
      <span key={n} className={n <= stars ? 'star big on' : 'star big'} style={{ animationDelay: `${n * 0.25}s` }}>
        ★
      </span>
    ) : (
      <span key={n} className={n <= stars ? 'star on' : 'star'}>
        ★
      </span>
    ),
  );
  if (big) return <div className="result-stars">{row}</div>;
  return <span className={'level-stars' + (small ? ' small' : '')}>{row}</span>;
}

/** 一輪的進度：做過的、現在這題、還沒做的。learn：先看一遍的階段 */
export function Dots({ count, at, learn }: { count: number; at: number; learn?: boolean }) {
  return (
    <div className="dots">
      {Array.from({ length: count }, (_, i) => (
        <span key={i} className={'dot' + (i < at ? ' done' : i === at ? ' now' : '') + (learn ? ' learn' : '')} />
      ))}
    </div>
  );
}

/** 選單一頁放幾個 */
export const PAGE = 12;

/** 上一頁／下一頁 */
export function Pager({ page, pages, onPage }: { page: number; pages: number; onPage: (p: number) => void }) {
  return (
    <div className="pager">
      <button className="round" disabled={page === 0} onClick={() => onPage(page - 1)} aria-label="上一頁">
        ◀
      </button>
      <span className="pager-num">
        {page + 1} / {pages}
      </span>
      <button className="round" disabled={page >= pages - 1} onClick={() => onPage(page + 1)} aria-label="下一頁">
        ▶
      </button>
    </div>
  );
}

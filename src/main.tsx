import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';
import { keepStorage } from './lib/storage';
import { needsInvite, syncWithFile } from './lib/sync';
import { takeCodesFromUrl } from './lib/family';
import { Admin, NeedInvite } from './screens/Family';

// 進度存在這台裝置上：請瀏覽器不要在空間不夠時自動清掉
void keepStorage();
// iPad／iPhone 的 Safari 不理 user-scalable=no：擋掉兩指縮放，小朋友才不會把畫面放大後回不來
document.addEventListener('gesturestart', (e) => e.preventDefault());

const root = createRoot(document.getElementById('root')!);
// 網址 # 後面的邀請連結（#f=…）或管理頁（#admin）
const { admin } = takeCodesFromUrl();
// 已經開著網頁時才貼上邀請連結：只有 # 後面變了，瀏覽器不會重新載入，自己重來一次
window.addEventListener('hashchange', () => {
  if (/(^#|&)(f|admin)(=|&|$)/.test(location.hash)) location.reload();
});
if (admin) root.render(<Admin />);
// 先跟電腦上的存檔對一次（有的話），畫面才出來：瀏覽器的資料不見時，小朋友看到的還是原本的進度。
// 對外網站還沒點過邀請連結的裝置，改顯示說明。
else void syncWithFile().finally(() => root.render(needsInvite() ? <NeedInvite /> : <App />));

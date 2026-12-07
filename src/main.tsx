import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';
import { keepStorage } from './lib/storage';
import { syncWithFile } from './lib/sync';

// 進度存在這台裝置上：請瀏覽器不要在空間不夠時自動清掉
void keepStorage();
// iPad／iPhone 的 Safari 不理 user-scalable=no：擋掉兩指縮放，小朋友才不會把畫面放大後回不來
document.addEventListener('gesturestart', (e) => e.preventDefault());

// 先跟電腦上的存檔對一次（有的話），畫面才出來：瀏覽器的資料不見時，小朋友看到的還是原本的進度
void syncWithFile().finally(() => createRoot(document.getElementById('root')!).render(<App />));

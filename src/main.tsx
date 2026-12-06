import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';
import { keepStorage, syncWithFile } from './lib/storage';

// 進度存在這台裝置上：請瀏覽器不要在空間不夠時自動清掉
void keepStorage();

// 先跟電腦上的存檔對一次（有的話），畫面才出來：瀏覽器的資料不見時，小朋友看到的還是原本的進度
void syncWithFile().finally(() => createRoot(document.getElementById('root')!).render(<App />));

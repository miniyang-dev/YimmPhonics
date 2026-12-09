// 進度有改動（這台存的、或從存檔整份換掉）就重畫：金幣、星星、錯字數才會是最新的
import { useEffect, useState } from 'react';
import { onSaved, subscribeStore } from '../lib/storage';

export function useStoreVersion(): number {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const bump = () => setVersion((v) => v + 1);
    const offChange = subscribeStore(bump);
    const offSaved = onSaved(bump);
    return () => {
      offChange();
      offSaved();
    };
  }, []);
  return version;
}

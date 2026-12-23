import React, { useMemo, useState } from 'react';
import { GameView } from './views/GameView';
import { PanelView } from './views/PanelView';

type Mode = 'game' | 'panel' | 'studio';

export const App: React.FC = () => {
  const initialMode = useMemo<Mode>(() => {
    const params = new URLSearchParams(window.location.search);
    const m = params.get('mode');
    if (m === 'game') return 'game';
    if (m === 'panel') return 'panel';
    return 'studio';
  }, []);

  const [mode, setMode] = useState<Mode>(initialMode);

  if (mode === 'game') {
    return <GameView onOpenPanel={() => setMode('studio')} />;
  }

  if (mode === 'panel') {
    return <PanelView onOpenGame={() => setMode('studio')} />;
  }

  // Varsayılan Stüdyo Modu: Solda canlı 9:16 Oyun (TikTok LIVE Studio önizleme), sağda Yayıncı Kontrol Paneli
  return (
    <div className="h-screen w-screen bg-slate-950 flex overflow-hidden">
      <div className="relative h-full w-[420px] xl:w-[460px] shrink-0 border-r border-slate-800 bg-slate-950">
        <div className="h-full w-full overflow-hidden [&>div]:w-full [&>div]:h-full">
          <GameView onOpenPanel={() => setMode('game')} />
        </div>
      </div>
      <div className="flex-1 min-w-0 h-full overflow-hidden [&>div]:w-full [&>div]:h-full">
        <PanelView onOpenGame={() => setMode('game')} />
      </div>
    </div>
  );
};

export default App;

import React, { useEffect, useRef, useState } from 'react';
import {
  AudioSettings,
  ChaosEffectId,
  ConnectionStatus,
  DisplaySettings,
  GameStateSnapshot,
  LiveEvent,
  SimulatorConfig,
  TriggerMatchType,
  TriggerRule,
} from '../shared/types';
import {
  ALL_EFFECT_IDS,
  CHAOS_EFFECTS,
  HELP_EFFECT_IDS,
  SABOTAGE_EFFECT_IDS,
  TOWER_TARGET_HEIGHT,
} from '../shared/effects';
import {
  DEFAULT_RULES,
  SIM_TR_COMMENTS,
  SIM_TR_GIFTS,
  SIM_TR_USERS,
  TR_PRESET_PROFILES,
} from '../shared/triggers';
import { syncClient } from '../shared/syncClient';
import {
  Copy,
  Check,
  ExternalLink,
  Flame,
  Gamepad2,
  Heart,
  Layers,
  MessageCircle,
  Play,
  Plus,
  Radio,
  RotateCcw,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Square,
  Trash2,
  Trophy,
  Volume2,
} from 'lucide-react';

type TabId = 'sim' | 'triggers' | 'leaderboard' | 'audio';

interface PanelViewProps {
  onOpenGame?: () => void;
}

const DEFAULT_AUDIO: AudioSettings = {
  sfxEnabled: true,
  sfxVolume: 0.65,
  ttsEnabled: false,
  ttsVolume: 0.85,
  musicEnabled: false,
  musicVolume: 0.25,
};

export const PanelView: React.FC<PanelViewProps> = ({ onOpenGame }) => {
  const [tab, setTab] = useState<TabId>('sim');
  const [tiktokUser, setTiktokUser] = useState('');
  const [connStatus, setConnStatus] = useState<ConnectionStatus>({
    state: 'disconnected',
    message: 'Bağlı değil — Simülatör aktif',
  });
  const [rules, setRules] = useState<TriggerRule[]>(() => {
    try {
      const saved = localStorage.getItem('zcv_rules_v1');
      if (saved) return JSON.parse(saved) as TriggerRule[];
    } catch {
      // ignore
    }
    return DEFAULT_RULES;
  });
  const [activePreset, setActivePreset] = useState<'low' | 'balanced' | 'chaos'>('balanced');
  const [audio, setAudio] = useState<AudioSettings>(DEFAULT_AUDIO);
  const [display, setDisplay] = useState<DisplaySettings>({
    aspectMode: '9:16',
    overlayMinimal: false,
    showGuideOverlay: true,
    showFeedOverlay: true,
  });
  const [sim, setSim] = useState<SimulatorConfig>({ running: false, intensity: 'medium' });
  const [snap, setSnap] = useState<GameStateSnapshot | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const simTimerRef = useRef<number | null>(null);
  const mainScrollRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (mainScrollRef.current) {
      mainScrollRef.current.scrollTop = 0;
    }
  }, [tab]);

  useEffect(() => {
    const unsub = syncClient.subscribe((msg) => {
      if (msg.kind === 'state') {
        setSnap(msg.payload as GameStateSnapshot);
      } else if (msg.kind === 'connection_status') {
        const p = msg.payload as { status: ConnectionStatus; username: string };
        setConnStatus(p.status);
      }
    });
    // İlk açılışta mevcut kural ve ayarları yayınla
    syncClient.send({ kind: 'rules_update', payload: rules });
    syncClient.send({ kind: 'audio_update', payload: audio });
    syncClient.send({ kind: 'settings_update', payload: display });
    return unsub;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Kuralları localStorage ve oyun penceresine senkronize et
  const applyRules = (next: TriggerRule[]) => {
    setRules(next);
    try {
      localStorage.setItem('zcv_rules_v1', JSON.stringify(next));
    } catch {
      // ignore
    }
    syncClient.send({ kind: 'rules_update', payload: next });
  };

  const applyPreset = (id: 'low' | 'balanced' | 'chaos') => {
    const found = TR_PRESET_PROFILES.find((p) => p.id === id);
    if (!found) return;
    setActivePreset(id);
    applyRules(found.rules.map((r) => ({ ...r })));
  };

  const applyAudio = (next: AudioSettings) => {
    setAudio(next);
    syncClient.send({ kind: 'audio_update', payload: next });
  };

  const applyDisplay = (next: DisplaySettings) => {
    setDisplay(next);
    syncClient.send({ kind: 'settings_update', payload: next });
  };

  // Sahte yayın simülatörü döngüsü
  useEffect(() => {
    if (simTimerRef.current) {
      window.clearInterval(simTimerRef.current);
      simTimerRef.current = null;
    }
    if (!sim.running) return;

    const intervalMs = sim.intensity === 'calm' ? 3200 : sim.intensity === 'medium' ? 1650 : 750;
    simTimerRef.current = window.setInterval(() => {
      const user = SIM_TR_USERS[Math.floor(Math.random() * SIM_TR_USERS.length)];
      const roll = Math.random();
      let ev: LiveEvent;

      if (roll < 0.35) {
        const gift = SIM_TR_GIFTS[Math.floor(Math.random() * SIM_TR_GIFTS.length)];
        ev = {
          id: `sim-${Date.now()}-${Math.random()}`,
          type: 'gift',
          username: user,
          nickname: user,
          giftName: gift.giftName,
          coinValue: gift.coinValue,
          repeatCount: 1,
          timestamp: Date.now(),
          source: 'simulator',
        };
      } else if (roll < 0.65) {
        const msg = SIM_TR_COMMENTS[Math.floor(Math.random() * SIM_TR_COMMENTS.length)];
        ev = {
          id: `sim-${Date.now()}-${Math.random()}`,
          type: 'comment',
          username: user,
          nickname: user,
          message: msg,
          timestamp: Date.now(),
          source: 'simulator',
        };
      } else if (roll < 0.88) {
        ev = {
          id: `sim-${Date.now()}-${Math.random()}`,
          type: 'like',
          username: user,
          nickname: user,
          likeCount: sim.intensity === 'chaos' ? 35 : 20,
          timestamp: Date.now(),
          source: 'simulator',
        };
      } else if (roll < 0.95) {
        ev = {
          id: `sim-${Date.now()}-${Math.random()}`,
          type: 'follow',
          username: user,
          nickname: user,
          timestamp: Date.now(),
          source: 'simulator',
        };
      } else {
        ev = {
          id: `sim-${Date.now()}-${Math.random()}`,
          type: 'share',
          username: user,
          nickname: user,
          timestamp: Date.now(),
          source: 'simulator',
        };
      }
      syncClient.send({ kind: 'live_event', payload: ev });
    }, intervalMs);

    return () => {
      if (simTimerRef.current) window.clearInterval(simTimerRef.current);
    };
  }, [sim]);

  const fireManualEffect = (effectId: ChaosEffectId) => {
    const user = SIM_TR_USERS[Math.floor(Math.random() * SIM_TR_USERS.length)];
    syncClient.send({
      kind: 'trigger_effect',
      payload: {
        effectId,
        username: user,
        detail: 'Manuel Test',
        announceTts: audio.ttsEnabled,
        source: 'manual',
      },
    });
  };

  const handleConnect = () => {
    const clean = tiktokUser.replace(/^@/, '').trim();
    if (!clean) return;
    setConnStatus({ state: 'connecting', message: `@${clean} bağlantısı kuruluyor...` });
    const ipc = (window as unknown as { zcvApi?: { connectTikTok?: (u: string) => Promise<void> } }).zcvApi;
    if (ipc?.connectTikTok) {
      void ipc.connectTikTok(clean);
    } else {
      syncClient.send({ kind: 'request_connect', payload: { username: clean } });
    }
  };

  const handleDisconnect = () => {
    const ipc = (window as unknown as { zcvApi?: { disconnectTikTok?: () => Promise<void> } }).zcvApi;
    if (ipc?.disconnectTikTok) {
      void ipc.disconnectTikTok();
    } else {
      syncClient.send({ kind: 'request_disconnect', payload: {} });
    }
    setConnStatus({ state: 'disconnected', message: 'Bağlantı kesildi' });
  };

  const handleOpenGameWindow = () => {
    const ipc = (window as unknown as { zcvApi?: { openGameWindow?: () => void } }).zcvApi;
    if (ipc?.openGameWindow) {
      ipc.openGameWindow();
      return;
    }
    if (onOpenGame) {
      onOpenGame();
      return;
    }
    window.open(`${window.location.origin}${window.location.pathname}?mode=game`, 'zcv_game', 'width=480,height=854');
  };

  const copyBrowserSourceUrl = () => {
    const url = 'http://localhost:3939/?mode=game';
    navigator.clipboard?.writeText(url);
    setCopiedUrl(true);
    window.setTimeout(() => setCopiedUrl(false), 1800);
  };

  const updateRule = (id: string, patch: Partial<TriggerRule>) => {
    applyRules(rules.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const addRule = () => {
    const next: TriggerRule = {
      id: `r-custom-${Date.now()}`,
      enabled: true,
      label: 'Yeni Özel Tetikleyici',
      matchType: 'comment_keyword',
      matchValue: 'kaos',
      effectId: 'tnt',
      intensity: 1,
      cooldownSec: 4,
      announceTts: true,
    };
    applyRules([next, ...rules]);
  };

  const removeRule = (id: string) => {
    applyRules(rules.filter((r) => r.id !== id));
  };

  const statusColor =
    connStatus.state === 'connected'
      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
      : connStatus.state === 'connecting'
      ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
      : connStatus.state === 'error'
      ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
      : 'bg-slate-800 text-slate-300 border-slate-700';

  return (
    <div className="h-screen w-screen bg-slate-950 text-slate-100 flex flex-col overflow-hidden">
      {/* ÜST BAŞLIK & BAĞLANTI ÇUBUĞU */}
      <header className="border-b border-slate-800 bg-slate-900/90 backdrop-blur-md px-5 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-400 to-orange-600 flex items-center justify-center text-2xl shadow-lg shadow-amber-500/20">
            ☕
          </div>
          <div>
            <h1 className="font-display text-xl font-bold leading-none text-amber-300">Zirvede Çay Var!</h1>
            <p className="text-[11px] text-slate-400 mt-0.5">Yayıncı Kontrol, Tetikleyici & Simülatör Paneli</p>
          </div>
        </div>

        {/* TikTok Bağlantı */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-xl bg-slate-950 border border-slate-700 px-2.5 py-1.5">
            <Radio className="w-4 h-4 text-rose-400 mr-1.5" />
            <span className="text-slate-500 text-xs mr-0.5">@</span>
            <input
              type="text"
              value={tiktokUser}
              onChange={(e) => setTiktokUser(e.target.value)}
              placeholder="tiktok_kullanici"
              className="bg-transparent outline-none text-xs text-white w-36 placeholder:text-slate-500"
            />
          </div>
          {connStatus.state === 'connected' ? (
            <button
              onClick={handleDisconnect}
              className="rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs px-3 py-2 cursor-pointer transition"
            >
              Bağlantıyı Kes
            </button>
          ) : (
            <button
              onClick={handleConnect}
              className="rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs px-3.5 py-2 cursor-pointer transition"
            >
              LIVE Bağlan
            </button>
          )}
          <span className={`text-[11px] font-semibold px-2.5 py-1.5 rounded-xl border ${statusColor}`}>
            {connStatus.message}
          </span>
          <button
            onClick={handleOpenGameWindow}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs px-3 py-2 cursor-pointer shadow transition"
          >
            <ExternalLink className="w-3.5 h-3.5" /> 9:16 Oyun Penceresi
          </button>
        </div>
      </header>

      {/* CANLI ÖZET ŞERİDİ */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 px-5 py-2.5 bg-slate-900/50 border-b border-slate-800/80 text-xs">
        <div className="rounded-lg bg-slate-950/70 border border-slate-800 px-2.5 py-1.5 flex items-center justify-between gap-2 whitespace-nowrap">
          <span className="text-slate-400">Yükseklik</span>
          <span className="font-mono font-bold text-amber-300">
            {(snap?.height ?? 0).toFixed(1)}m / {TOWER_TARGET_HEIGHT}m
          </span>
        </div>
        <div className="rounded-lg bg-slate-950/70 border border-slate-800 px-2.5 py-1.5 flex items-center justify-between gap-2 whitespace-nowrap">
          <span className="text-slate-400">Checkpoint</span>
          <span className="font-mono font-bold text-sky-300">{snap?.checkpointHeight ?? 0}m</span>
        </div>
        <div className="rounded-lg bg-slate-950/70 border border-slate-800 px-2.5 py-1.5 flex items-center justify-between gap-2 whitespace-nowrap">
          <span className="text-slate-400">Düşüş / Blok</span>
          <span className="font-mono font-bold text-white">
            {snap?.falls ?? 0} / {snap?.blocksLeft ?? 18}
          </span>
        </div>
        <div className="rounded-lg bg-slate-950/70 border border-slate-800 px-2.5 py-1.5 flex items-center justify-between gap-2 whitespace-nowrap">
          <span className="text-slate-400">Y / S</span>
          <span className="font-mono font-bold">
            <span className="text-emerald-400">{snap?.helpTotal ?? 0}</span> /{' '}
            <span className="text-rose-400">{snap?.sabotageTotal ?? 0}</span>
          </span>
        </div>
        <button
          onClick={copyBrowserSourceUrl}
          className="rounded-lg bg-slate-950/70 hover:bg-slate-800 border border-indigo-500/35 px-3 py-1.5 flex items-center justify-center gap-1.5 font-bold text-indigo-300 cursor-pointer transition whitespace-nowrap"
        >
          {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
          {copiedUrl ? 'URL Kopyalandı!' : 'LIVE Studio URL'}
        </button>
      </div>

      {/* SEKMELER */}
      <nav className="flex items-center gap-1 px-5 pt-2.5 border-b border-slate-800 bg-slate-950">
        {(
          [
            { id: 'sim', label: 'Simülatör & Test', icon: Gamepad2 },
            { id: 'triggers', label: 'Tetikleyici Editörü', icon: SlidersHorizontal },
            { id: 'leaderboard', label: 'Liderlik & Akış', icon: Trophy },
            { id: 'audio', label: 'Ses, TTS & LIVE Studio', icon: Volume2 },
          ] as { id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }[]
        ).map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-t-xl border-b-2 transition cursor-pointer ${
                active
                  ? 'border-amber-400 text-amber-300 bg-slate-900'
                  : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-900/50'
              }`}
            >
              <Icon className="w-4 h-4" />
              {t.label}
            </button>
          );
        })}
      </nav>

      {/* İÇERİK */}
      <main ref={mainScrollRef} className="flex-1 overflow-y-auto custom-scroll p-5 bg-slate-900/40">
        {/* ─── TAB 1: SİMÜLATÖR & TEST ─────────────────────────────── */}
        {tab === 'sim' && (
          <div className="max-w-6xl mx-auto flex flex-col gap-5">
            {/* Otomatik Sahte Yayın Botu + Oyun Kontrol */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h2 className="text-sm font-extrabold text-white flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-amber-400" /> Otomatik Sahte Yayın Simülatörü
                    </h2>
                    <p className="text-[11px] text-slate-400">Canlı yayına çıkmadan yüzlerce izleyici simüle et.</p>
                  </div>
                  <button
                    onClick={() => setSim((s) => ({ ...s, running: !s.running }))}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold cursor-pointer transition ${
                      sim.running
                        ? 'bg-rose-600 hover:bg-rose-500 text-white'
                        : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                    }`}
                  >
                    {sim.running ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    {sim.running ? 'Durdur' : 'Başlat'}
                  </button>
                </div>
                <div className="flex gap-2 mb-3">
                  {(['calm', 'medium', 'chaos'] as const).map((level) => (
                    <button
                      key={level}
                      onClick={() => setSim((s) => ({ ...s, intensity: level }))}
                      className={`flex-1 rounded-lg py-1.5 text-xs font-bold border transition cursor-pointer ${
                        sim.intensity === level
                          ? 'bg-amber-400/20 border-amber-400 text-amber-200'
                          : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      {level === 'calm' ? 'Sakin' : level === 'medium' ? 'Orta' : 'KAOS 🔥'}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() =>
                      syncClient.send({
                        kind: 'live_event',
                        payload: {
                          id: `l-${Date.now()}`,
                          type: 'like',
                          username: 'caykolik_61',
                          nickname: 'caykolik_61',
                          likeCount: 100,
                          timestamp: Date.now(),
                          source: 'simulator',
                        } satisfies LiveEvent,
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-800 hover:bg-slate-700 px-3 py-1.5 text-[11px] font-bold text-pink-300 cursor-pointer"
                  >
                    <Heart className="w-3.5 h-3.5" /> +100 Beğeni
                  </button>
                  <button
                    onClick={() =>
                      syncClient.send({
                        kind: 'live_event',
                        payload: {
                          id: `c-${Date.now()}`,
                          type: 'comment',
                          username: 'simitci_dayi',
                          nickname: 'simitci_dayi',
                          message: 'marti',
                          timestamp: Date.now(),
                          source: 'simulator',
                        } satisfies LiveEvent,
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-800 hover:bg-slate-700 px-3 py-1.5 text-[11px] font-bold text-sky-300 cursor-pointer"
                  >
                    <MessageCircle className="w-3.5 h-3.5" /> Yorum: "marti"
                  </button>
                </div>
              </div>

              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 flex flex-col justify-between">
                <div>
                  <h2 className="text-sm font-extrabold text-white flex items-center gap-1.5 mb-1">
                    <Layers className="w-4 h-4 text-sky-400" /> Hızlı Oyun & Ekran Kontrolü
                  </h2>
                  <p className="text-[11px] text-slate-400 mb-3">Yayın sırasında tek tıkla çerçeve veya konum değiştir.</p>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => applyDisplay({ ...display, aspectMode: display.aspectMode === '9:16' ? '16:9' : '9:16' })}
                    className="rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 py-2 text-xs font-bold text-amber-300 cursor-pointer"
                  >
                    Oran: {display.aspectMode}
                  </button>
                  <button
                    onClick={() => applyDisplay({ ...display, overlayMinimal: !display.overlayMinimal })}
                    className="rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 py-2 text-xs font-bold text-white cursor-pointer"
                  >
                    HUD: {display.overlayMinimal ? 'Minimal' : 'Tam'}
                  </button>
                  <button
                    onClick={() => syncClient.send({ kind: 'game_command', payload: 'checkpoint' })}
                    className="inline-flex items-center justify-center gap-1 rounded-xl bg-sky-600/25 hover:bg-sky-600/40 border border-sky-500/40 py-2 text-xs font-bold text-sky-200 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Checkpoint'e Dön
                  </button>
                  <button
                    onClick={() => syncClient.send({ kind: 'game_command', payload: 'reset' })}
                    className="rounded-xl bg-rose-600/25 hover:bg-rose-600/40 border border-rose-500/40 py-2 text-xs font-bold text-rose-200 cursor-pointer"
                  >
                    Oyunu Sıfırla (0m)
                  </button>
                </div>
              </div>
            </div>

            {/* Sabotaj Butonları */}
            <section className="rounded-2xl bg-slate-900 border border-rose-500/25 p-4">
              <h3 className="text-sm font-extrabold text-rose-300 flex items-center gap-1.5 mb-3">
                <Flame className="w-4 h-4" /> Sabotaj Efektleri (Tek Tık Test)
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {SABOTAGE_EFFECT_IDS.map((id) => {
                  const ef = CHAOS_EFFECTS[id];
                  return (
                    <button
                      key={id}
                      onClick={() => fireManualEffect(id)}
                      className="text-left rounded-xl bg-slate-950 hover:bg-rose-950/50 border border-slate-800 hover:border-rose-500/50 p-3 transition cursor-pointer group"
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-2xl group-hover:scale-110 transition-transform">{ef.emoji}</span>
                        <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300">
                          {ef.tier === 'low' ? 'Küçük' : ef.tier === 'mid' ? 'Orta' : 'DEV'}
                        </span>
                      </div>
                      <div className="text-xs font-extrabold text-white">{ef.name}</div>
                      <div className="text-[10px] text-slate-400 line-clamp-2 mt-0.5">{ef.description}</div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Yardım Butonları */}
            <section className="rounded-2xl bg-slate-900 border border-emerald-500/25 p-4">
              <h3 className="text-sm font-extrabold text-emerald-300 flex items-center gap-1.5 mb-3">
                <Shield className="w-4 h-4" /> Yardım Efektleri (Tek Tık Test)
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {HELP_EFFECT_IDS.map((id) => {
                  const ef = CHAOS_EFFECTS[id];
                  return (
                    <button
                      key={id}
                      onClick={() => fireManualEffect(id)}
                      className="text-left rounded-xl bg-slate-950 hover:bg-emerald-950/50 border border-slate-800 hover:border-emerald-500/50 p-3 transition cursor-pointer group"
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-2xl group-hover:scale-110 transition-transform">{ef.emoji}</span>
                        <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300">
                          +{ef.scoreValue}p
                        </span>
                      </div>
                      <div className="text-xs font-extrabold text-white">{ef.name}</div>
                      <div className="text-[10px] text-slate-400 line-clamp-2 mt-0.5">{ef.description}</div>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {/* ─── TAB 2: TETİKLEYİCİ EDİTÖRÜ ─────────────────────────── */}
        {tab === 'triggers' && (
          <div className="max-w-6xl mx-auto flex flex-col gap-4">
            {/* Hazır TR Profilleri */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {TR_PRESET_PROFILES.map((p) => (
                <button
                  key={p.id}
                  onClick={() => applyPreset(p.id)}
                  className={`text-left rounded-2xl p-3.5 border transition cursor-pointer ${
                    activePreset === p.id
                      ? 'bg-amber-400/15 border-amber-400 shadow-lg shadow-amber-500/10'
                      : 'bg-slate-900 border-slate-800 hover:border-slate-600'
                  }`}
                >
                  <div className="text-sm font-extrabold text-white">{p.name}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">{p.subtitle}</div>
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-slate-200">Aktif Kurallar ({rules.length})</h2>
              <button
                onClick={addRule}
                className="inline-flex items-center gap-1 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs px-3 py-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Yeni Kural Ekle
              </button>
            </div>

            <div className="flex flex-col gap-2">
              {rules.map((r) => (
                <div
                  key={r.id}
                  className={`rounded-xl bg-slate-900 border p-3 grid grid-cols-1 md:grid-cols-12 gap-2 items-center ${
                    r.enabled ? 'border-slate-700' : 'border-slate-800 opacity-55'
                  }`}
                >
                  <div className="md:col-span-3 flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={r.enabled}
                      onChange={(e) => updateRule(r.id, { enabled: e.target.checked })}
                      className="accent-amber-400 w-4 h-4 cursor-pointer"
                    />
                    <select
                      value={r.matchType}
                      onChange={(e) => updateRule(r.id, { matchType: e.target.value as TriggerMatchType })}
                      className="bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-white flex-1"
                    >
                      <option value="gift_name">Hediye Adı</option>
                      <option value="coin_range">Jeton Aralığı</option>
                      <option value="comment_keyword">Yorum Kelimesi</option>
                      <option value="like_goal">Beğeni Hedefi</option>
                      <option value="follow">Yeni Takip</option>
                      <option value="share">Yayın Paylaşım</option>
                    </select>
                  </div>

                  <div className="md:col-span-3 flex items-center gap-1.5">
                    {r.matchType === 'coin_range' ? (
                      <>
                        <input
                          type="number"
                          value={r.minCoins ?? 1}
                          onChange={(e) => updateRule(r.id, { minCoins: Number(e.target.value) })}
                          className="w-20 bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs font-mono text-amber-300"
                          placeholder="Min"
                        />
                        <span className="text-slate-500 text-xs">–</span>
                        <input
                          type="number"
                          value={r.maxCoins ?? 9999}
                          onChange={(e) => updateRule(r.id, { maxCoins: Number(e.target.value) })}
                          className="w-24 bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs font-mono text-amber-300"
                          placeholder="Max"
                        />
                      </>
                    ) : r.matchType === 'like_goal' ? (
                      <input
                        type="number"
                        value={r.likeThreshold ?? 100}
                        onChange={(e) => updateRule(r.id, { likeThreshold: Number(e.target.value) })}
                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs font-mono text-pink-300"
                        placeholder="Kaç beğeni?"
                      />
                    ) : (
                      <input
                        type="text"
                        value={r.matchValue}
                        onChange={(e) => updateRule(r.id, { matchValue: e.target.value })}
                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-white"
                        placeholder="Örn: Rose, Gül veya marti"
                      />
                    )}
                  </div>

                  <div className="md:col-span-3">
                    <select
                      value={r.effectId}
                      onChange={(e) => updateRule(r.id, { effectId: e.target.value as ChaosEffectId })}
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-white"
                    >
                      {ALL_EFFECT_IDS.map((eid) => (
                        <option key={eid} value={eid}>
                          {CHAOS_EFFECTS[eid].emoji} {CHAOS_EFFECTS[eid].name} (
                          {CHAOS_EFFECTS[eid].category === 'help' ? 'Y' : 'S'})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="md:col-span-2 flex items-center gap-1.5 text-[11px]">
                    <span className="text-slate-400">CD:</span>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      value={r.cooldownSec}
                      onChange={(e) => updateRule(r.id, { cooldownSec: Number(e.target.value) })}
                      className="w-14 bg-slate-950 border border-slate-700 rounded-lg px-1.5 py-1 text-xs font-mono text-white"
                    />
                    <label className="inline-flex items-center gap-1 text-slate-300 cursor-pointer ml-1">
                      <input
                        type="checkbox"
                        checked={r.announceTts}
                        onChange={(e) => updateRule(r.id, { announceTts: e.target.checked })}
                        className="accent-amber-400"
                      />
                      TTS
                    </label>
                  </div>

                  <div className="md:col-span-1 flex justify-end">
                    <button
                      onClick={() => removeRule(r.id)}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-950/40 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ─── TAB 3: LİDERLİK & CANLI AKIŞ ───────────────────────── */}
        {tab === 'leaderboard' && (
          <div className="max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-2xl bg-slate-900 border border-emerald-500/30 p-4">
              <h3 className="text-sm font-extrabold text-emerald-300 mb-3 flex items-center gap-1.5">
                <Shield className="w-4 h-4" /> En İyi Destekçiler
              </h3>
              {(snap?.topHelpers ?? []).length === 0 ? (
                <p className="text-xs text-slate-500">Henüz yardım puanı yok.</p>
              ) : (
                <div className="flex flex-col gap-2">
                  {snap!.topHelpers.map((u, idx) => (
                    <div key={u.username} className="flex items-center justify-between bg-slate-950 rounded-xl px-3 py-2 text-xs">
                      <span className="font-bold text-white">
                        {idx + 1}. @{u.username}
                      </span>
                      <span className="font-mono font-bold text-emerald-400">+{u.helpPoints}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl bg-slate-900 border border-rose-500/30 p-4">
              <h3 className="text-sm font-extrabold text-rose-300 mb-3 flex items-center gap-1.5">
                <Flame className="w-4 h-4" /> En Büyük Sabotajcılar
              </h3>
              {(snap?.topSaboteurs ?? []).length === 0 ? (
                <p className="text-xs text-slate-500">Henüz sabotaj puanı yok.</p>
              ) : (
                <div className="flex flex-col gap-2">
                  {snap!.topSaboteurs.map((u, idx) => (
                    <div key={u.username} className="flex items-center justify-between bg-slate-950 rounded-xl px-3 py-2 text-xs">
                      <span className="font-bold text-white">
                        {idx + 1}. @{u.username}
                      </span>
                      <span className="font-mono font-bold text-rose-400">{u.sabotagePoints}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
              <h3 className="text-sm font-extrabold text-amber-300 mb-3">Son Etkileşimler</h3>
              <div className="flex flex-col gap-1.5 max-h-96 overflow-y-auto custom-scroll">
                {(snap?.feed ?? []).length === 0 ? (
                  <p className="text-xs text-slate-500">Henüz olay yok.</p>
                ) : (
                  snap!.feed.map((f) => (
                    <div
                      key={f.id}
                      className={`rounded-lg px-2.5 py-1.5 text-xs border ${
                        f.category === 'help'
                          ? 'bg-emerald-950/35 border-emerald-500/25 text-emerald-100'
                          : 'bg-rose-950/35 border-rose-500/25 text-rose-100'
                      }`}
                    >
                      <span className="mr-1.5">{f.emoji}</span>
                      <b>@{f.username}</b> → {f.effectName} <span className="opacity-70">({f.detail})</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* ─── TAB 4: SES, TTS & LIVE STUDIO ──────────────────────── */}
        {tab === 'audio' && (
          <div className="max-w-4xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 flex flex-col gap-4">
              <h3 className="text-sm font-extrabold text-white">Ses & Türkçe TTS Anonsları</h3>

              <div className="flex items-center justify-between text-xs">
                <label className="font-bold flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={audio.sfxEnabled}
                    onChange={(e) => applyAudio({ ...audio, sfxEnabled: e.target.checked })}
                    className="accent-amber-400"
                  />
                  Oyun İçi Komik SFX
                </label>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={audio.sfxVolume}
                  onChange={(e) => applyAudio({ ...audio, sfxVolume: Number(e.target.value) })}
                  className="w-32 accent-amber-400"
                />
              </div>

              <div className="flex items-center justify-between text-xs">
                <label className="font-bold flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={audio.ttsEnabled}
                    onChange={(e) => applyAudio({ ...audio, ttsEnabled: e.target.checked })}
                    className="accent-amber-400"
                  />
                  Türkçe Spiker / TTS Okuma
                </label>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={audio.ttsVolume}
                  onChange={(e) => applyAudio({ ...audio, ttsVolume: Number(e.target.value) })}
                  className="w-32 accent-amber-400"
                />
              </div>

              <div className="flex items-center justify-between text-xs">
                <label className="font-bold flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={audio.musicEnabled}
                    onChange={(e) => applyAudio({ ...audio, musicEnabled: e.target.checked })}
                    className="accent-amber-400"
                  />
                  Ritmik Arka Plan Müziği
                </label>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={audio.musicVolume}
                  onChange={(e) => applyAudio({ ...audio, musicVolume: Number(e.target.value) })}
                  className="w-32 accent-amber-400"
                />
              </div>

              <div className="pt-2 border-t border-slate-800 flex flex-col gap-2 text-xs">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={display.showGuideOverlay}
                    onChange={(e) => applyDisplay({ ...display, showGuideOverlay: e.target.checked })}
                    className="accent-amber-400"
                  />
                  Oyun ekranında Hediye Kılavuzunu göster
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={display.showFeedOverlay}
                    onChange={(e) => applyDisplay({ ...display, showFeedOverlay: e.target.checked })}
                    className="accent-amber-400"
                  />
                  Oyun ekranında Canlı Olay Akışını göster
                </label>
              </div>
            </div>

            <div className="rounded-2xl bg-slate-900 border border-indigo-500/30 p-4 flex flex-col gap-2.5 text-xs">
              <h3 className="text-sm font-extrabold text-indigo-300">TikTok LIVE Studio Kurulum Rehberi</h3>
              <ol className="list-decimal list-inside space-y-1.5 text-slate-300 leading-relaxed">
                <li>
                  <b>Yöntem 1 (Önerilen — Pencere Yakalama):</b> Üstteki <b>"9:16 Oyun Penceresi"</b> butonuna tıkla. TikTok
                  LIVE Studio'da <b>Kaynak Ekle → Pencere Yakalama</b> seçip <i>"Zirvede Çay Var! — Oyun"</i> penceresini ekle.
                </li>
                <li>
                  <b>Yöntem 2 (Browser Source):</b> <code className="text-amber-300">npm run start:server</code> açıkken{' '}
                  <code className="text-amber-300">http://localhost:3939/?mode=game</code> adresini <b>Web / Tarayıcı Kaynağı</b>{' '}
                  olarak ekle (Önerilen çözünürlük: <code className="text-amber-300">1080×1920</code>).
                </li>
                <li>
                  <b>Yayıncı Kontrolü:</b> Bu paneli ikinci monitöründe veya arka planda açık bırak; canlı hediyeler otomatik
                  oyuna yansır.
                </li>
                <li>
                  <b>TikFinity Webhook:</b> İstersen TikFinity'den{' '}
                  <code className="text-amber-300">http://localhost:3939/webhook/tikfinity</code> adresine POST atabilirsin.
                </li>
              </ol>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};

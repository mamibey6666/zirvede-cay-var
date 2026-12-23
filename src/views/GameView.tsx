import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AudioSettings,
  ConnectionStatus,
  DisplaySettings,
  GameStateSnapshot,
  LiveEvent,
  TriggerEffectPayload,
  TriggerRule,
} from '../shared/types';
import { CHAOS_EFFECTS, TOWER_TARGET_HEIGHT } from '../shared/effects';
import { DEFAULT_RULES } from '../shared/triggers';
import { TriggerRuleEngine } from '../shared/ruleEngine';
import { syncClient } from '../shared/syncClient';
import { audioEngine } from '../game/audio';
import { ZirvedeCayEngine } from '../game/gameEngine';
import { Box, Flag, Flame, RotateCcw, Shield, SlidersHorizontal, Trophy } from 'lucide-react';

interface GameViewProps {
  onOpenPanel?: () => void;
}

const INITIAL_SNAPSHOT: GameStateSnapshot = {
  height: 0,
  maxHeight: 0,
  targetHeight: TOWER_TARGET_HEIGHT,
  checkpointHeight: 0,
  checkpointIndex: 0,
  layer: { index: 0, name: 'Mahalle Şantiyesi', rangeLabel: '0–25m', color: '#f59e0b' },
  blocksLeft: 18,
  falls: 0,
  elapsedSec: 0,
  bestTimeSec: null,
  victory: false,
  helpTotal: 0,
  sabotageTotal: 0,
  likeAccumulator: 0,
  activeEffects: [],
  feed: [],
  topHelpers: [],
  topSaboteurs: [],
  windVectorX: 0,
  gravityScale: 1,
  connectionStatus: { state: 'disconnected', message: 'Bağlı değil' },
  connectedUsername: '',
  aspectMode: '9:16',
  overlayMinimal: false,
  totalLikes: 0,
  totalGifts: 0,
  totalComments: 0,
};

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export const GameView: React.FC<GameViewProps> = ({ onOpenPanel }) => {
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<ZirvedeCayEngine | null>(null);
  const ruleEngineRef = useRef(new TriggerRuleEngine(DEFAULT_RULES));

  const [snap, setSnap] = useState<GameStateSnapshot>(INITIAL_SNAPSHOT);
  const [rules, setRules] = useState<TriggerRule[]>(DEFAULT_RULES);
  const [display, setDisplay] = useState<DisplaySettings>({
    aspectMode: '9:16',
    overlayMinimal: false,
    showGuideOverlay: true,
    showFeedOverlay: true,
  });
  const [banner, setBanner] = useState<{ emoji: string; title: string; user: string; isHelp: boolean; id: number } | null>(
    null
  );
  const bannerTimerRef = useRef<number | null>(null);

  const showBanner = (payload: TriggerEffectPayload) => {
    const def = CHAOS_EFFECTS[payload.effectId];
    if (!def) return;
    setBanner({
      emoji: def.emoji,
      title: def.name,
      user: payload.username,
      isHelp: def.category === 'help',
      id: Date.now(),
    });
    if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
    bannerTimerRef.current = window.setTimeout(() => setBanner(null), 2400);
  };

  useEffect(() => {
    if (!canvasHostRef.current) return;
    const engine = new ZirvedeCayEngine(canvasHostRef.current, (next) => {
      setSnap(next);
      syncClient.send({ kind: 'state', payload: next });
    });
    engineRef.current = engine;
    void engine.init();

    const unsub = syncClient.subscribe((msg) => {
      if (msg.kind === 'trigger_effect') {
        const payload = msg.payload as TriggerEffectPayload;
        engine.triggerEffect(payload);
        showBanner(payload);
      } else if (msg.kind === 'live_event') {
        const ev = msg.payload as LiveEvent;
        if (ev.type === 'like') engine.recordSocialStats('like', ev.likeCount ?? 1, ruleEngineRef.current.getLikeAccumulator());
        if (ev.type === 'gift') engine.recordSocialStats('gift', 1, ruleEngineRef.current.getLikeAccumulator());
        if (ev.type === 'comment') engine.recordSocialStats('comment', 1, ruleEngineRef.current.getLikeAccumulator());
        const triggered = ruleEngineRef.current.evaluate(ev);
        if (ev.type === 'like') {
          engine.recordSocialStats('like', 0, ruleEngineRef.current.getLikeAccumulator());
        }
        for (const p of triggered) {
          engine.triggerEffect(p);
          showBanner(p);
        }
      } else if (msg.kind === 'rules_update') {
        const nextRules = msg.payload as TriggerRule[];
        ruleEngineRef.current.setRules(nextRules);
        setRules(nextRules);
      } else if (msg.kind === 'audio_update') {
        audioEngine.updateSettings(msg.payload as AudioSettings);
      } else if (msg.kind === 'settings_update') {
        const nextDisplay = msg.payload as DisplaySettings;
        setDisplay(nextDisplay);
        engine.setDisplayMeta(nextDisplay.aspectMode, nextDisplay.overlayMinimal);
        window.setTimeout(() => engine.handleResize(), 40);
      } else if (msg.kind === 'connection_status') {
        const p = msg.payload as { status: ConnectionStatus; username: string };
        engine.setConnectionMeta(p.status, p.username);
      } else if (msg.kind === 'game_command') {
        const cmd = msg.payload as string;
        if (cmd === 'reset') engine.resetGame();
        if (cmd === 'checkpoint') engine.respawnAtCheckpoint(false);
        if (cmd === 'place_block') engine.placeBlock(false);
      }
    });

    // Electron IPC üzerinden doğrudan gelen olaylar (varsa)
    const ipc = (window as unknown as { zcvApi?: { onTikTokEvent?: (cb: (e: LiveEvent) => void) => void; onConnectionStatus?: (cb: (s: ConnectionStatus, u: string) => void) => void } }).zcvApi;
    if (ipc?.onTikTokEvent) {
      ipc.onTikTokEvent((ev) => {
        syncClient.send({ kind: 'live_event', payload: ev }, true);
      });
    }
    if (ipc?.onConnectionStatus) {
      ipc.onConnectionStatus((status, username) => {
        engine.setConnectionMeta(status, username);
        syncClient.send({ kind: 'connection_status', payload: { status, username } });
      });
    }

    return () => {
      unsub();
      if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  // Recompute resize when aspectMode toggles
  useEffect(() => {
    const t = window.setTimeout(() => engineRef.current?.handleResize(), 60);
    return () => window.clearTimeout(t);
  }, [display.aspectMode]);

  const helpPct = useMemo(() => {
    const total = snap.helpTotal + snap.sabotageTotal;
    if (total === 0) return 50;
    return Math.round((snap.helpTotal / total) * 100);
  }, [snap.helpTotal, snap.sabotageTotal]);

  const progressPct = Math.min(100, Math.max(0, (snap.height / snap.targetHeight) * 100));

  // Ekranda gösterilecek kompakt hediye kılavuzu (en çok ilgi çeken 5 kural)
  const guideItems = useMemo(() => {
    const active = rules.filter((r) => r.enabled);
    const picked = [
      active.find((r) => r.matchType === 'comment_keyword' && r.effectId === 'marti'),
      active.find((r) => r.matchType === 'like_goal'),
      active.find((r) => r.effectId === 'simit'),
      active.find((r) => r.effectId === 'tnt'),
      active.find((r) => r.effectId === 'jetpack'),
      active.find((r) => r.effectId === 'meteor'),
    ].filter(Boolean) as TriggerRule[];
    return picked.slice(0, 5);
  }, [rules]);

  const isVerticalFrame = display.aspectMode === '9:16';

  return (
    <div className="relative h-screen w-screen bg-slate-950 flex items-center justify-center overflow-hidden select-none">
      {/* TikTok LIVE Studio uyumlu 9:16 veya 16:9 çerçeve */}
      <div
        className={`relative overflow-hidden shadow-2xl ${
          isVerticalFrame
            ? 'h-full aspect-[9/16] max-w-full border-x border-slate-800/70'
            : 'h-full w-full'
        }`}
      >
        {/* 3D WebGL Sahne */}
        <div ref={canvasHostRef} className="h-full w-full cursor-grab active:cursor-grabbing" />

        {/* ÜST TELEMETRİ & YARDIM/SABOTAJ BARI */}
        <div className="pointer-events-none absolute inset-x-0 top-0 p-3 flex flex-col gap-2">
          {/* Yardım vs Sabotaj Güç Çubuğu */}
          <div className="flex items-center gap-2 rounded-full bg-slate-950/70 backdrop-blur-md px-2.5 py-1.5 border border-white/15 shadow-lg">
            <span className="text-[11px] font-extrabold text-emerald-300 whitespace-nowrap flex items-center gap-1">
              <Shield className="w-3.5 h-3.5" /> {helpPct}%
            </span>
            <div className="flex-1 h-2.5 rounded-full bg-red-500/80 overflow-hidden p-[1px]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-teal-300 transition-all duration-300"
                style={{ width: `${helpPct}%` }}
              />
            </div>
            <span className="text-[11px] font-extrabold text-rose-300 whitespace-nowrap flex items-center gap-1">
              {100 - helpPct}% <Flame className="w-3.5 h-3.5" />
            </span>
          </div>

          {/* İstatistik rozetleri */}
          <div className="flex items-start justify-between gap-2">
            <div className="flex flex-col gap-1.5">
              <div className="inline-flex items-center gap-2 rounded-xl bg-slate-950/72 backdrop-blur-md px-3 py-1.5 border border-amber-400/35 shadow">
                <span className="font-display text-xl font-bold text-amber-300 hud-text-shadow leading-none">
                  {snap.height.toFixed(1)}m
                </span>
                <span className="text-[11px] font-semibold text-slate-300">/ 100m</span>
              </div>
              <div
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-950/65 backdrop-blur-sm px-2.5 py-1 text-[11px] font-bold border border-white/10"
                style={{ color: snap.layer.color }}
              >
                <span>☕</span>
                <span>{snap.layer.name}</span>
              </div>
            </div>

            <div className="flex flex-col items-end gap-1">
              <div className="flex items-center gap-1.5">
                <div className="rounded-lg bg-slate-950/70 backdrop-blur-md px-2 py-1 text-[11px] font-mono font-bold text-white border border-white/10">
                  ⏱ {formatTime(snap.elapsedSec)}
                </div>
                <div className="rounded-lg bg-slate-950/70 backdrop-blur-md px-2 py-1 text-[11px] font-mono font-bold text-amber-300 border border-amber-400/25 flex items-center gap-1">
                  <Box className="w-3 h-3" /> {snap.blocksLeft}
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <div className="rounded-lg bg-slate-950/65 px-2 py-0.5 text-[10px] font-bold text-sky-300 border border-white/10 flex items-center gap-1">
                  <Flag className="w-3 h-3" /> CP {snap.checkpointHeight}m
                </div>
                <div className="rounded-lg bg-slate-950/65 px-2 py-0.5 text-[10px] font-bold text-rose-300 border border-white/10">
                  💥 {snap.falls} düşüş
                </div>
              </div>
            </div>
          </div>

          {/* Aktif süreli efekt rozetleri */}
          {snap.activeEffects.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mt-0.5">
              {snap.activeEffects.map((ef) => {
                const def = CHAOS_EFFECTS[ef.effectId];
                return (
                  <div
                    key={ef.effectId}
                    className="flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-extrabold text-white shadow-lg border border-white/25 animate-pop-in"
                    style={{ backgroundColor: `${def.color}dd` }}
                  >
                    <span>{def.emoji}</span>
                    <span>{def.shortLabel}</span>
                    <span className="font-mono opacity-90">{ef.remainingSec.toFixed(1)}s</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* ORTA-ÜST DEV OLAY BANNER'I */}
        {banner && (
          <div
            key={banner.id}
            className="pointer-events-none absolute inset-x-3 top-48 flex justify-center z-20"
          >
            <div
              className={`animate-pop-in ${
                banner.isHelp ? '' : 'animate-banner-shake'
              } flex items-center gap-2.5 rounded-2xl px-4 py-2 shadow-2xl border-2 backdrop-blur-md ${
                banner.isHelp
                  ? 'bg-emerald-950/85 border-emerald-400 text-emerald-100'
                  : 'bg-rose-950/85 border-rose-400 text-rose-100'
              }`}
            >
              <span className="text-3xl leading-none">{banner.emoji}</span>
              <div className="leading-tight">
                <div className="text-xs font-bold opacity-85">@{banner.user}</div>
                <div className="font-display text-lg font-bold tracking-wide">{banner.title}</div>
              </div>
            </div>
          </div>
        )}

        {/* SAĞ DİKEY YÜKSEKLİK ÇUBUĞU (0m → 100m Çay Bardağı) */}
        <div className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 flex flex-col items-center gap-1 z-10">
          <span className="text-lg drop-shadow">☕</span>
          <div className="relative h-48 w-3 rounded-full bg-slate-950/75 border border-white/20 overflow-hidden shadow-lg">
            {/* Checkpoint çizgileri */}
            {[25, 50, 75].map((cp) => (
              <div
                key={cp}
                className="absolute inset-x-0 h-[2px] bg-white/45"
                style={{ bottom: `${cp}%` }}
              />
            ))}
            <div
              className="absolute inset-x-0 bottom-0 rounded-full bg-gradient-to-t from-amber-500 via-yellow-400 to-emerald-400 transition-all duration-150"
              style={{ height: `${progressPct}%` }}
            />
          </div>
          <span className="text-[10px] font-mono font-bold text-white/85 hud-text-shadow">0m</span>
        </div>

        {/* SAĞ ALT CANLI OLAY AKIŞI */}
        {display.showFeedOverlay && snap.feed.length > 0 && !display.overlayMinimal && (
          <div className="pointer-events-none absolute right-3 bottom-16 w-52 flex flex-col gap-1 z-10">
            {snap.feed.slice(0, 3).map((item) => (
              <div
                key={item.id}
                className={`animate-pop-in flex items-center gap-1.5 rounded-lg px-2 py-1 text-[10.5px] font-semibold backdrop-blur-md border shadow ${
                  item.category === 'help'
                    ? 'bg-emerald-950/75 border-emerald-400/40 text-emerald-100'
                    : 'bg-rose-950/75 border-rose-400/40 text-rose-100'
                }`}
              >
                <span className="text-sm">{item.emoji}</span>
                <div className="min-w-0 flex-1 truncate">
                  <span className="font-bold">@{item.username}</span>{' '}
                  <span className="opacity-80">{item.detail}</span>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* SOL ALT İKONLU HEDİYE & YORUM KILAVUZU (Canlı yayın için) */}
        {display.showGuideOverlay && !display.overlayMinimal && (
          <div className="pointer-events-none absolute left-3 bottom-16 flex flex-col gap-1 z-10">
            <div className="rounded-xl bg-slate-950/72 backdrop-blur-md border border-white/15 px-2.5 py-2 shadow-lg">
              <div className="text-[9px] font-extrabold uppercase tracking-wider text-amber-300 mb-1">
                Etkileşim Kılavuzu
              </div>
              <div className="flex flex-col gap-0.5">
                {guideItems.map((r) => {
                  const def = CHAOS_EFFECTS[r.effectId];
                  const trigLabel =
                    r.matchType === 'like_goal'
                      ? `${r.likeThreshold ?? 100} ❤️`
                      : r.matchType === 'comment_keyword'
                      ? `"${r.matchValue.split(',')[0].trim()}"`
                      : r.matchType === 'coin_range'
                      ? `${r.minCoins}+ 🪙`
                      : r.matchValue.split(',')[0].trim();
                  return (
                    <div key={r.id} className="flex items-center justify-between gap-2.5 text-[10px] font-bold text-slate-100">
                      <span className="text-amber-200 font-mono">{trigLabel}</span>
                      <span className="flex items-center gap-1 whitespace-nowrap">
                        <span>{def.emoji}</span>
                        <span>{def.shortLabel}</span>
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* ALT MİNİ KONTROL ÇUBUĞU */}
        {!display.overlayMinimal && (
          <div className="absolute inset-x-0 bottom-0 p-2.5 flex items-center justify-between gap-2 bg-gradient-to-t from-slate-950/85 via-slate-950/40 to-transparent">
            <div className="pointer-events-none text-[9.5px] font-semibold text-white/85 flex items-center gap-1.5 whitespace-nowrap overflow-hidden">
              <span><b className="text-amber-300">WASD</b></span>
              <span><b className="text-amber-300">Space</b> Zıpla</span>
              <span><b className="text-amber-300">Shift</b> Atıl</span>
              <span><b className="text-amber-300">E/Sağ</b> Blok</span>
              <span><b className="text-amber-300">R</b> CP</span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => engineRef.current?.respawnAtCheckpoint(false)}
                title="Checkpoint'e dön (R)"
                className="pointer-events-auto rounded-lg bg-slate-900/80 hover:bg-slate-800 border border-white/15 p-1.5 text-slate-200 transition cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              {onOpenPanel && (
                <button
                  onClick={onOpenPanel}
                  className="pointer-events-auto inline-flex items-center gap-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-[11px] px-2.5 py-1 shadow transition cursor-pointer"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" /> Panel
                </button>
              )}
            </div>
          </div>
        )}

        {/* ZAFER EKRANI */}
        {snap.victory && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-5">
            <div className="animate-pop-in w-full max-w-xs rounded-3xl bg-gradient-to-b from-amber-500/25 via-slate-900/95 to-slate-950 border-2 border-amber-400 p-5 text-center shadow-2xl">
              <div className="text-5xl mb-2 animate-float-slow">☕🏆</div>
              <h2 className="font-display text-2xl font-bold text-amber-300">Zirvede Çay Var!</h2>
              <p className="text-sm text-slate-200 mt-1">Tebrikler usta, 100 metreyi aşıp demli çayı kaptın!</p>
              <div className="grid grid-cols-2 gap-2 my-4 text-xs">
                <div className="rounded-xl bg-white/5 p-2.5 border border-white/10">
                  <div className="text-slate-400">Süre</div>
                  <div className="font-mono text-lg font-bold text-white">{formatTime(snap.elapsedSec)}</div>
                </div>
                <div className="rounded-xl bg-white/5 p-2.5 border border-white/10">
                  <div className="text-slate-400">Düşüş</div>
                  <div className="font-mono text-lg font-bold text-rose-300">{snap.falls}</div>
                </div>
              </div>
              {snap.bestTimeSec !== null && (
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-300 mb-4">
                  <Trophy className="w-3.5 h-3.5" /> Rekor: {formatTime(snap.bestTimeSec)}
                </div>
              )}
              <button
                onClick={() => engineRef.current?.resetGame()}
                className="w-full rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold py-2.5 text-sm shadow-lg transition cursor-pointer"
              >
                Tekrar Tırman!
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

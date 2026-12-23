export type EffectCategory = 'sabotage' | 'help';

export type ChaosEffectId =
  // Sabotaj
  | 'marti'
  | 'kaygan'
  | 'lodos'
  | 'simit'
  | 'tnt'
  | 'beton'
  | 'meteor'
  | 'yercekimi'
  // Yardım
  | 'blok_paketi'
  | 'kalkan'
  | 'super_ziplama'
  | 'jetpack'
  | 'altin_kopru'
  | 'asansor';

export interface ChaosEffectDef {
  id: ChaosEffectId;
  category: EffectCategory;
  name: string;
  shortLabel: string;
  description: string;
  emoji: string;
  color: string;
  accent: string;
  defaultDurationSec: number;
  defaultCooldownSec: number;
  defaultIntensity: number; // 0.5 - 2.0
  tier: 'low' | 'mid' | 'high';
  ttsTemplate: string; // {user} ve {effect} destekli
  scoreValue: number; // Yardım/Sabotaj barı & liderlik puanı
}

export type LiveEventType = 'comment' | 'gift' | 'like' | 'follow' | 'share' | 'join';

export interface LiveEvent {
  id: string;
  type: LiveEventType;
  username: string;
  nickname: string;
  avatarUrl?: string;
  message?: string;
  giftName?: string;
  giftId?: number;
  coinValue?: number;
  repeatCount?: number;
  likeCount?: number;
  timestamp: number;
  source: 'tiktok' | 'tikfinity' | 'simulator';
}

export type TriggerMatchType = 'gift_name' | 'coin_range' | 'comment_keyword' | 'like_goal' | 'follow' | 'share';

export interface TriggerRule {
  id: string;
  enabled: boolean;
  label: string;
  matchType: TriggerMatchType;
  /** Hediye adı (virgülle birden fazla) veya yorum anahtar kelimesi */
  matchValue: string;
  /** coin_range için minimum ve maksimum jeton */
  minCoins?: number;
  maxCoins?: number;
  /** like_goal için kaç beğenide bir tetiklensin */
  likeThreshold?: number;
  effectId: ChaosEffectId;
  intensity: number;
  cooldownSec: number;
  announceTts: boolean;
}

export interface PresetProfile {
  id: 'low' | 'balanced' | 'chaos';
  name: string;
  subtitle: string;
  rules: TriggerRule[];
}

export interface ActiveEffectStatus {
  effectId: ChaosEffectId;
  remainingSec: number;
  totalSec: number;
  triggeredBy: string;
}

export interface FeedItem {
  id: string;
  effectId: ChaosEffectId;
  category: EffectCategory;
  effectName: string;
  emoji: string;
  username: string;
  detail: string;
  timestamp: number;
}

export interface LeaderboardEntry {
  username: string;
  helpPoints: number;
  sabotagePoints: number;
  events: number;
}

export interface GameLayerInfo {
  index: number;
  name: string;
  rangeLabel: string;
  color: string;
}

export interface GameStateSnapshot {
  height: number;
  maxHeight: number;
  targetHeight: number;
  checkpointHeight: number;
  checkpointIndex: number;
  layer: GameLayerInfo;
  blocksLeft: number;
  falls: number;
  elapsedSec: number;
  bestTimeSec: number | null;
  victory: boolean;
  helpTotal: number;
  sabotageTotal: number;
  likeAccumulator: number;
  activeEffects: ActiveEffectStatus[];
  feed: FeedItem[];
  topHelpers: LeaderboardEntry[];
  topSaboteurs: LeaderboardEntry[];
  windVectorX: number;
  gravityScale: number;
  connectionStatus: ConnectionStatus;
  connectedUsername: string;
  aspectMode: '9:16' | '16:9';
  overlayMinimal: boolean;
  totalLikes: number;
  totalGifts: number;
  totalComments: number;
}

export interface ConnectionStatus {
  state: 'disconnected' | 'connecting' | 'connected' | 'error';
  message: string;
  roomId?: string;
  viewerCount?: number;
}

export interface AudioSettings {
  sfxEnabled: boolean;
  sfxVolume: number; // 0..1
  ttsEnabled: boolean;
  ttsVolume: number; // 0..1
  musicEnabled: boolean;
  musicVolume: number; // 0..1
}

export interface TriggerEffectPayload {
  effectId: ChaosEffectId;
  username: string;
  detail?: string;
  intensity?: number;
  announceTts?: boolean;
  source?: 'tiktok' | 'tikfinity' | 'simulator' | 'manual';
}

export interface WsEnvelope {
  kind:
    | 'state'
    | 'trigger_effect'
    | 'live_event'
    | 'rules_update'
    | 'audio_update'
    | 'settings_update'
    | 'game_command'
    | 'connection_status'
    | 'request_connect'
    | 'request_disconnect'
    | 'sim_config';
  payload: unknown;
}

export interface DisplaySettings {
  aspectMode: '9:16' | '16:9';
  overlayMinimal: boolean;
  showGuideOverlay: boolean;
  showFeedOverlay: boolean;
}

export interface SimulatorConfig {
  running: boolean;
  intensity: 'calm' | 'medium' | 'chaos';
}

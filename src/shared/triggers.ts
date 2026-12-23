import { PresetProfile, TriggerRule } from './types';

const BALANCED_RULES: TriggerRule[] = [
  {
    id: 'r-like-blocks',
    enabled: true,
    label: '100 Beğeni → +5 Blok',
    matchType: 'like_goal',
    matchValue: '100 Beğeni',
    likeThreshold: 100,
    effectId: 'blok_paketi',
    intensity: 1,
    cooldownSec: 2,
    announceTts: false,
  },
  {
    id: 'r-follow-jump',
    enabled: true,
    label: 'Yeni Takip → Süper Zıplama',
    matchType: 'follow',
    matchValue: 'Takip',
    effectId: 'super_ziplama',
    intensity: 1,
    cooldownSec: 5,
    announceTts: true,
  },
  {
    id: 'r-share-shield',
    enabled: true,
    label: 'Paylaşım → Çelik Kalkan',
    matchType: 'share',
    matchValue: 'Paylaşım',
    effectId: 'kalkan',
    intensity: 1,
    cooldownSec: 6,
    announceTts: true,
  },
  {
    id: 'r-comment-marti',
    enabled: true,
    label: 'Yorum "marti" → Martı',
    matchType: 'comment_keyword',
    matchValue: 'marti, martı',
    effectId: 'marti',
    intensity: 0.85,
    cooldownSec: 4,
    announceTts: false,
  },
  {
    id: 'r-comment-kalkan',
    enabled: true,
    label: 'Yorum "destek" → +5 Blok',
    matchType: 'comment_keyword',
    matchValue: 'destek, blok, yardim, yardım',
    effectId: 'blok_paketi',
    intensity: 1,
    cooldownSec: 6,
    announceTts: false,
  },
  {
    id: 'r-gift-rose',
    enabled: true,
    label: 'Gül / 1–4 Jeton → Martı',
    matchType: 'gift_name',
    matchValue: 'Rose, Gül, TikTok',
    effectId: 'marti',
    intensity: 1,
    cooldownSec: 1.5,
    announceTts: false,
  },
  {
    id: 'r-gift-kaygan',
    enabled: true,
    label: '5–9 Jeton → Kaygan Yağ',
    matchType: 'coin_range',
    matchValue: '5-9',
    minCoins: 5,
    maxCoins: 9,
    effectId: 'kaygan',
    intensity: 1,
    cooldownSec: 3,
    announceTts: true,
  },
  {
    id: 'r-gift-lodos',
    enabled: true,
    label: '10–19 Jeton → Lodos',
    matchType: 'coin_range',
    matchValue: '10-19',
    minCoins: 10,
    maxCoins: 19,
    effectId: 'lodos',
    intensity: 1,
    cooldownSec: 3,
    announceTts: true,
  },
  {
    id: 'r-gift-simit',
    enabled: true,
    label: '20–49 Jeton → Dev Simit',
    matchType: 'coin_range',
    matchValue: '20-49',
    minCoins: 20,
    maxCoins: 49,
    effectId: 'simit',
    intensity: 1.1,
    cooldownSec: 2,
    announceTts: true,
  },
  {
    id: 'r-gift-kopru',
    enabled: true,
    label: '50–98 Jeton → Altın Köprü',
    matchType: 'coin_range',
    matchValue: '50-98',
    minCoins: 50,
    maxCoins: 98,
    effectId: 'altin_kopru',
    intensity: 1,
    cooldownSec: 4,
    announceTts: true,
  },
  {
    id: 'r-gift-tnt',
    enabled: true,
    label: '99–198 Jeton → TNT Patlama',
    matchType: 'coin_range',
    matchValue: '99-198',
    minCoins: 99,
    maxCoins: 198,
    effectId: 'tnt',
    intensity: 1.1,
    cooldownSec: 2,
    announceTts: true,
  },
  {
    id: 'r-gift-beton',
    enabled: true,
    label: '199–498 Jeton → Beton Yağmuru',
    matchType: 'coin_range',
    matchValue: '199-498',
    minCoins: 199,
    maxCoins: 498,
    effectId: 'beton',
    intensity: 1.15,
    cooldownSec: 3,
    announceTts: true,
  },
  {
    id: 'r-gift-jetpack',
    enabled: true,
    label: '499–998 Jeton → Jetpack',
    matchType: 'coin_range',
    matchValue: '499-998',
    minCoins: 499,
    maxCoins: 998,
    effectId: 'jetpack',
    intensity: 1.15,
    cooldownSec: 4,
    announceTts: true,
  },
  {
    id: 'r-gift-meteor',
    enabled: true,
    label: '999–2999 Jeton → Meteor',
    matchType: 'coin_range',
    matchValue: '999-2999',
    minCoins: 999,
    maxCoins: 2999,
    effectId: 'meteor',
    intensity: 1.35,
    cooldownSec: 5,
    announceTts: true,
  },
  {
    id: 'r-gift-asansor',
    enabled: true,
    label: '3000+ Jeton → Şantiye Asansörü',
    matchType: 'coin_range',
    matchValue: '3000+',
    minCoins: 3000,
    maxCoins: 999999,
    effectId: 'asansor',
    intensity: 1.3,
    cooldownSec: 6,
    announceTts: true,
  },
];

const LOW_BUDGET_RULES: TriggerRule[] = BALANCED_RULES.map((r) => {
  if (r.id === 'r-like-blocks') return { ...r, likeThreshold: 50, matchValue: '50 Beğeni', label: '50 Beğeni → +5 Blok' };
  if (r.id === 'r-gift-kaygan') return { ...r, minCoins: 1, maxCoins: 1, matchValue: '1', label: '1 Jeton → Kaygan Yağ' };
  if (r.id === 'r-gift-simit') return { ...r, minCoins: 5, maxCoins: 19, matchValue: '5-19', label: '5–19 Jeton → Dev Simit' };
  if (r.id === 'r-gift-tnt') return { ...r, minCoins: 20, maxCoins: 98, matchValue: '20-98', label: '20–98 Jeton → TNT Patlama' };
  if (r.id === 'r-gift-jetpack') return { ...r, minCoins: 99, maxCoins: 199, matchValue: '99-199', label: '99–199 Jeton → Jetpack' };
  if (r.id === 'r-gift-meteor') return { ...r, minCoins: 200, maxCoins: 499, matchValue: '200-499', label: '200–499 Jeton → Meteor' };
  if (r.id === 'r-gift-asansor') return { ...r, minCoins: 500, maxCoins: 999999, matchValue: '500+', label: '500+ Jeton → Şantiye Asansörü' };
  return { ...r };
});

const CHAOS_NIGHT_RULES: TriggerRule[] = BALANCED_RULES.map((r) => {
  if (r.matchType === 'comment_keyword' && r.effectId === 'marti') {
    return { ...r, cooldownSec: 2, intensity: 1.25 };
  }
  if (r.effectId === 'tnt' || r.effectId === 'beton' || r.effectId === 'meteor') {
    return { ...r, intensity: 1.5, cooldownSec: Math.max(1, r.cooldownSec - 1) };
  }
  if (r.id === 'r-gift-rose') {
    return { ...r, effectId: 'tnt', label: 'Gül / 1 Jeton → MİNİ TNT!', intensity: 0.75, cooldownSec: 1.2 };
  }
  return { ...r };
});

export const TR_PRESET_PROFILES: PresetProfile[] = [
  {
    id: 'low',
    name: 'Düşük Bütçeli Yayın',
    subtitle: 'Küçük hediyeler & beğeniler bile dev kaos yaratır',
    rules: LOW_BUDGET_RULES,
  },
  {
    id: 'balanced',
    name: 'Dengeli Şantiye',
    subtitle: 'Orta ve büyük yayınlar için ideal Yardım / Sabotaj dengesi',
    rules: BALANCED_RULES,
  },
  {
    id: 'chaos',
    name: 'Kaos Gecesi 🔥',
    subtitle: 'Gül = Mini TNT! Yüksek tempo, yoğun patlama ve kahkaha',
    rules: CHAOS_NIGHT_RULES,
  },
];

export const DEFAULT_RULES = BALANCED_RULES;

export const SIM_TR_USERS = [
  'ahmet_reis34',
  'zeynep_can',
  'kartal_06',
  'melis_izmir',
  'ustabasi_ali',
  'simitci_dayi',
  'baris_gamer',
  'elif_nur_tr',
  'caykolik_61',
  'deli_fisek',
  'mert_can_35',
  'selin_yayin',
  'trabzon_firtina',
  'bursa_bey',
  'santiye_sefi',
];

export const SIM_TR_COMMENTS = [
  'usta düşme çay soğuyor!!',
  'marti',
  'destek',
  'sola geç sola!',
  'oraya blok koy',
  'zirvede çay var mı gerçekten 😂',
  'martı saldırısı gelsin',
  'yardım',
  'helal be iyi tırmandın',
  'TNT ATIN ŞUNA',
];

export const SIM_TR_GIFTS = [
  { giftName: 'Rose', coinValue: 1 },
  { giftName: 'TikTok', coinValue: 1 },
  { giftName: 'Ice Cream Cone', coinValue: 5 },
  { giftName: 'Finger Heart', coinValue: 5 },
  { giftName: 'Rosa', coinValue: 10 },
  { giftName: 'Doughnut', coinValue: 30 },
  { giftName: 'Confetti', coinValue: 100 },
  { giftName: 'Galaxy', coinValue: 1000 },
];

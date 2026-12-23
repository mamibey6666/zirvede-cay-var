import { LiveEvent, TriggerEffectPayload, TriggerRule } from './types';

export class TriggerRuleEngine {
  private rules: TriggerRule[] = [];
  private cooldowns = new Map<string, number>();
  private likeAccumulator = 0;

  constructor(initialRules: TriggerRule[]) {
    this.rules = initialRules;
  }

  public setRules(rules: TriggerRule[]): void {
    this.rules = rules;
  }

  public getRules(): TriggerRule[] {
    return this.rules;
  }

  public getLikeAccumulator(): number {
    return this.likeAccumulator;
  }

  private canFire(rule: TriggerRule, nowMs: number): boolean {
    const last = this.cooldowns.get(rule.id) ?? 0;
    if (nowMs - last < rule.cooldownSec * 1000) return false;
    this.cooldowns.set(rule.id, nowMs);
    return true;
  }

  public evaluate(event: LiveEvent, nowMs = Date.now()): TriggerEffectPayload[] {
    const outputs: TriggerEffectPayload[] = [];
    const user = event.nickname || event.username || 'izleyici';

    if (event.type === 'like') {
      const add = Math.max(1, event.likeCount ?? 1);
      this.likeAccumulator += add;
      for (const rule of this.rules) {
        if (!rule.enabled || rule.matchType !== 'like_goal') continue;
        const threshold = Math.max(5, rule.likeThreshold ?? 100);
        if (this.likeAccumulator >= threshold) {
          this.likeAccumulator -= threshold;
          if (this.canFire(rule, nowMs)) {
            outputs.push({
              effectId: rule.effectId,
              username: user,
              detail: `${threshold} Beğeni!`,
              intensity: rule.intensity,
              announceTts: rule.announceTts,
              source: event.source,
            });
          }
        }
      }
      return outputs;
    }

    if (event.type === 'follow') {
      for (const rule of this.rules) {
        if (!rule.enabled || rule.matchType !== 'follow') continue;
        if (this.canFire(rule, nowMs)) {
          outputs.push({
            effectId: rule.effectId,
            username: user,
            detail: 'Takip etti!',
            intensity: rule.intensity,
            announceTts: rule.announceTts,
            source: event.source,
          });
        }
      }
      return outputs;
    }

    if (event.type === 'share') {
      for (const rule of this.rules) {
        if (!rule.enabled || rule.matchType !== 'share') continue;
        if (this.canFire(rule, nowMs)) {
          outputs.push({
            effectId: rule.effectId,
            username: user,
            detail: 'Yayını paylaştı!',
            intensity: rule.intensity,
            announceTts: rule.announceTts,
            source: event.source,
          });
        }
      }
      return outputs;
    }

    if (event.type === 'comment' && event.message) {
      const lower = event.message.toLowerCase().trim();
      for (const rule of this.rules) {
        if (!rule.enabled || rule.matchType !== 'comment_keyword') continue;
        const keywords = rule.matchValue
          .split(',')
          .map((k) => k.trim().toLowerCase())
          .filter(Boolean);
        if (keywords.some((kw) => lower === kw || lower.includes(kw))) {
          if (this.canFire(rule, nowMs)) {
            outputs.push({
              effectId: rule.effectId,
              username: user,
              detail: `"${event.message.slice(0, 20)}"`,
              intensity: rule.intensity,
              announceTts: rule.announceTts,
              source: event.source,
            });
            break;
          }
        }
      }
      return outputs;
    }

    if (event.type === 'gift') {
      const giftName = (event.giftName ?? '').toLowerCase().trim();
      const totalCoins = (event.coinValue ?? 1) * Math.max(1, event.repeatCount ?? 1);

      // 1) Önce isim eşleşmesi ara
      const byName = this.rules.find((r) => {
        if (!r.enabled || r.matchType !== 'gift_name') return false;
        const names = r.matchValue
          .split(',')
          .map((n) => n.trim().toLowerCase())
          .filter(Boolean);
        return names.some((n) => giftName === n || giftName.includes(n));
      });

      if (byName && this.canFire(byName, nowMs)) {
        outputs.push({
          effectId: byName.effectId,
          username: user,
          detail: `${event.giftName ?? 'Hediye'} (${totalCoins} 🪙)`,
          intensity: byName.intensity,
          announceTts: byName.announceTts,
          source: event.source,
        });
        return outputs;
      }

      // 2) Sonra jeton aralığına göre eşleştir
      const byCoins = this.rules.find((r) => {
        if (!r.enabled || r.matchType !== 'coin_range') return false;
        const min = r.minCoins ?? 0;
        const max = r.maxCoins ?? 999999;
        return totalCoins >= min && totalCoins <= max;
      });

      if (byCoins && this.canFire(byCoins, nowMs)) {
        outputs.push({
          effectId: byCoins.effectId,
          username: user,
          detail: `${event.giftName ?? 'Hediye'} (${totalCoins} 🪙)`,
          intensity: byCoins.intensity,
          announceTts: byCoins.announceTts,
          source: event.source,
        });
      }
    }

    return outputs;
  }
}

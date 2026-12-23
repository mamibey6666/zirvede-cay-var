import type { ConnectionStatus, LiveEvent } from '../src/shared/types';

type EventCallback = (ev: LiveEvent) => void;
type StatusCallback = (status: ConnectionStatus, username: string) => void;

/**
 * tiktok-live-connector v2 köprüsü.
 * Canlı TikTok yayınındaki yorum, hediye, beğeni, takip ve paylaşımları
 * uygulamanın ortak LiveEvent formatına çevirir.
 */
export class TikTokLiveBridge {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private connection: any = null;
  private currentUsername = '';
  private onEvent: EventCallback;
  private onStatus: StatusCallback;

  constructor(onEvent: EventCallback, onStatus: StatusCallback) {
    this.onEvent = onEvent;
    this.onStatus = onStatus;
  }

  public getUsername(): string {
    return this.currentUsername;
  }

  public async connect(rawUsername: string): Promise<void> {
    const username = rawUsername.replace(/^@/, '').trim();
    if (!username) {
      this.onStatus({ state: 'error', message: 'Lütfen geçerli bir kullanıcı adı gir' }, '');
      return;
    }

    await this.disconnect();
    this.currentUsername = username;
    this.onStatus({ state: 'connecting', message: `@${username} aranıyor...` }, username);

    try {
      const mod = await import('tiktok-live-connector');
      const { TikTokLiveConnection, WebcastEvent, ControlEvent } = mod;

      if (!TikTokLiveConnection) {
        throw new Error('TikTokLiveConnection sınıfı bulunamadı');
      }

      const conn = new TikTokLiveConnection(username, {
        processInitialData: false,
        enableExtendedGiftInfo: true,
      });
      this.connection = conn;

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const getUser = (d: any) => (d?.user ?? d ?? {}) as Record<string, unknown>;

      conn.on(WebcastEvent.CHAT, (raw) => {
        const data = raw as unknown as Record<string, unknown>;
        const user = getUser(data);
        this.onEvent({
          id: `tt-c-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          type: 'comment',
          username: String(user.uniqueId ?? data.uniqueId ?? 'izleyici'),
          nickname: String(user.nickname ?? data.nickname ?? user.uniqueId ?? 'izleyici'),
          avatarUrl: extractAvatar(user),
          message: String(data.comment ?? ''),
          timestamp: Date.now(),
          source: 'tiktok',
        });
      });

      conn.on(WebcastEvent.GIFT, (raw) => {
        const data = raw as unknown as Record<string, unknown>;
        // Streak hediyelerinde yalnızca streak bittiğinde veya tekil hediyede tetikle
        const giftDetails = (data.giftDetails ?? data.gift ?? {}) as Record<string, unknown>;
        const giftType = Number(data.giftType ?? giftDetails.type ?? 0);
        const repeatEnd = Boolean(data.repeatEnd ?? true);
        if (giftType === 1 && !repeatEnd) return;

        const user = getUser(data);
        this.onEvent({
          id: `tt-g-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          type: 'gift',
          username: String(user.uniqueId ?? data.uniqueId ?? 'izleyici'),
          nickname: String(user.nickname ?? data.nickname ?? user.uniqueId ?? 'izleyici'),
          avatarUrl: extractAvatar(user),
          giftName: String(data.giftName ?? giftDetails.name ?? giftDetails.giftName ?? 'Hediye'),
          giftId: Number(data.giftId ?? giftDetails.id ?? 0),
          coinValue: Number(data.diamondCount ?? giftDetails.diamondCount ?? 1),
          repeatCount: Number(data.repeatCount ?? 1),
          timestamp: Date.now(),
          source: 'tiktok',
        });
      });

      conn.on(WebcastEvent.LIKE, (raw) => {
        const data = raw as unknown as Record<string, unknown>;
        const user = getUser(data);
        this.onEvent({
          id: `tt-l-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          type: 'like',
          username: String(user.uniqueId ?? data.uniqueId ?? 'izleyici'),
          nickname: String(user.nickname ?? data.nickname ?? 'izleyici'),
          likeCount: Number(data.likeCount ?? data.count ?? 1),
          timestamp: Date.now(),
          source: 'tiktok',
        });
      });

      conn.on(WebcastEvent.FOLLOW, (raw) => {
        const data = raw as unknown as Record<string, unknown>;
        const user = getUser(data);
        this.onEvent({
          id: `tt-f-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          type: 'follow',
          username: String(user.uniqueId ?? data.uniqueId ?? 'izleyici'),
          nickname: String(user.nickname ?? data.nickname ?? 'izleyici'),
          timestamp: Date.now(),
          source: 'tiktok',
        });
      });

      conn.on(WebcastEvent.SHARE, (raw) => {
        const data = raw as unknown as Record<string, unknown>;
        const user = getUser(data);
        this.onEvent({
          id: `tt-s-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          type: 'share',
          username: String(user.uniqueId ?? data.uniqueId ?? 'izleyici'),
          nickname: String(user.nickname ?? data.nickname ?? 'izleyici'),
          timestamp: Date.now(),
          source: 'tiktok',
        });
      });

      conn.on(ControlEvent.DISCONNECTED, () => {
        this.onStatus({ state: 'disconnected', message: `@${username} bağlantısı koptu` }, username);
      });

      conn.on(ControlEvent.ERROR, (err: unknown) => {
        const msg = err instanceof Error ? err.message : String(err);
        this.onStatus({ state: 'error', message: `Hata: ${msg.slice(0, 60)}` }, username);
      });

      const state = await conn.connect();
      this.onStatus(
        {
          state: 'connected',
          message: `Canlı! @${username} (Oda #${state?.roomId ?? '?'})`,
          roomId: String(state?.roomId ?? ''),
        },
        username
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.onStatus(
        {
          state: 'error',
          message: `Bağlanamadı (canlı yayında mı?): ${msg.slice(0, 55)}`,
        },
        username
      );
    }
  }

  public async disconnect(): Promise<void> {
    if (this.connection) {
      try {
        await this.connection.disconnect();
      } catch {
        // ignore
      }
      this.connection = null;
    }
  }
}

function extractAvatar(user: Record<string, unknown>): string | undefined {
  const direct = user.profilePictureUrl;
  if (typeof direct === 'string') return direct;
  const pic = user.profilePicture as { urls?: string[] } | undefined;
  if (pic?.urls && pic.urls.length > 0) return pic.urls[0];
  return undefined;
}

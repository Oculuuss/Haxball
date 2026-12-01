import mqtt, { MqttClient } from 'mqtt';
import {
  ClubId,
  GameState,
  GoalReplay,
  MatchSettings,
  MatchStats,
  OnlineRosterEntry,
  SetPieceState,
  TeamId,
} from '../types/game';

export interface OnlineRoomState {
  code: string;
  myId: string;
  isHost: boolean;
  myTeam: TeamId;
  status: 'disconnected' | 'connecting' | 'waiting_for_peer' | 'ready' | 'playing';
  players: OnlineRosterEntry[];
  homeClub: ClubId;
  awayClub: ClubId;
  roomSettings?: Partial<MatchSettings>;
  errorMessage?: string;
}

export interface SyncPlayerSnapshot {
  onlineId?: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  isKicking: boolean;
  isSuperShot?: boolean;
}

export interface SyncStatePayload {
  ball: {
    x: number;
    y: number;
    vx: number;
    vy: number;
    rotation?: number;
    spin?: number;
    isSuperShot?: boolean;
  };
  players?: SyncPlayerSnapshot[];
  scoreRed: number;
  scoreBlue: number;
  timeRemaining: number;
  isOvertime: boolean;
  gameState?: GameState;
  countdownNumber?: number;
  setPiece?: SetPieceState;
}

interface HostManagedPlayer extends OnlineRosterEntry {
  lastSeen: number;
}

interface HostRoomData {
  code: string;
  nextPlayerSeq: number;
  players: HostManagedPlayer[];
  homeClub: ClubId;
  awayClub: ClubId;
  state: 'waiting' | 'ready' | 'playing';
  settings: MatchSettings;
}

// Public TLS WebSocket MQTT relays — works directly from Vercel, Netlify, AI Studio & mobile 4G/5G
const CLOUD_BROKERS = [
  'wss://broker.hivemq.com:8884/mqtt',
  'wss://test.mosquitto.org:8081/mqtt',
];

const TOPIC_PREFIX = 'haxpl/v2/rooms';

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 5; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

export class OnlineManager {
  private client: MqttClient | null = null;
  private hostRoom: HostRoomData | null = null;
  private guestPingTimer: ReturnType<typeof setInterval> | null = null;
  private hostPruneTimer: ReturnType<typeof setInterval> | null = null;
  private pendingJoinToken: string | null = null;
  private pendingJoinResolve: ((ok: boolean) => void) | null = null;
  private activeRoomCode: string = '';
  private intentionalLeave = false;

  public roomState: OnlineRoomState = {
    code: '',
    myId: '',
    isHost: false,
    myTeam: 'red',
    status: 'disconnected',
    players: [],
    homeClub: 'liverpool',
    awayClub: 'ipswich',
  };

  // Callbacks
  public onRoomUpdate?: (state: OnlineRoomState) => void;
  public onGameStart?: (settings: MatchSettings) => void;
  public onRemoteInput?: (input: {
    playerId: string;
    dx: number;
    dy: number;
    kick: boolean;
    isSuper: boolean;
  }) => void;
  public onSyncState?: (data: SyncStatePayload) => void;
  public onGoalEvent?: (team: TeamId) => void;
  public onMatchEnd?: (stats: MatchStats, replays?: GoalReplay[]) => void;
  public onRematchRequested?: () => void;
  public onConnectionLost?: (reason: string) => void;

  private topicMeta(code: string) {
    return `${TOPIC_PREFIX}/${code}/meta`;
  }

  private topicH2C(code: string) {
    return `${TOPIC_PREFIX}/${code}/h2c`;
  }

  private topicC2H(code: string) {
    return `${TOPIC_PREFIX}/${code}/c2h`;
  }

  private notifyUpdate() {
    this.onRoomUpdate?.({ ...this.roomState, players: [...this.roomState.players] });
  }

  private cleanupTimers() {
    if (this.guestPingTimer) {
      clearInterval(this.guestPingTimer);
      this.guestPingTimer = null;
    }
    if (this.hostPruneTimer) {
      clearInterval(this.hostPruneTimer);
      this.hostPruneTimer = null;
    }
  }

  private teardownClient(publishClose = false) {
    this.cleanupTimers();
    if (this.pendingJoinResolve) {
      const fn = this.pendingJoinResolve;
      this.pendingJoinResolve = null;
      fn(false);
    }
    this.pendingJoinToken = null;

    const existing = this.client;
    this.client = null;

    if (existing) {
      let sentClosePacket = false;
      if (publishClose && this.hostRoom && existing.connected) {
        const code = this.hostRoom.code;
        try {
          existing.publish(
            this.topicMeta(code),
            JSON.stringify({ alive: false }),
            { qos: 1, retain: true }
          );
          existing.publish(
            this.topicH2C(code),
            JSON.stringify({
              type: 'peer_left',
              closed: true,
              message: 'Oda kurucusu odadan ayrıldı. Oda kapatıldı.',
            }),
            { qos: 1 }
          );
          sentClosePacket = true;
        } catch {
          // ignore
        }
      } else if (!this.roomState.isHost && this.activeRoomCode && this.roomState.myId && existing.connected) {
        try {
          existing.publish(
            this.topicC2H(this.activeRoomCode),
            JSON.stringify({ type: 'leave_req', playerId: this.roomState.myId }),
            { qos: 0 }
          );
          sentClosePacket = true;
        } catch {
          // ignore
        }
      }

      try {
        if (sentClosePacket) {
          existing.end(false);
          setTimeout(() => {
            try {
              existing.end(true);
            } catch {
              // ignore
            }
          }, 150);
        } else {
          existing.end(true);
        }
      } catch {
        // ignore
      }
    }

    this.hostRoom = null;
    this.activeRoomCode = '';
  }

  private connectToBroker(
    brokerUrl: string,
    willConfig?: { topic: string; payload: string }
  ): Promise<MqttClient> {
    return new Promise((resolve, reject) => {
      const clientId = `haxpl_${Math.random().toString(36).slice(2, 10)}_${Date.now().toString(36)}`;
      let settled = false;

      const client = mqtt.connect(brokerUrl, {
        clientId,
        clean: true,
        connectTimeout: 6000,
        keepalive: 20,
        reconnectPeriod: 0, // Manage explicit failover / clean error UX ourselves
        will: willConfig
          ? {
              topic: willConfig.topic,
              payload: willConfig.payload,
              qos: 1,
              retain: true,
            }
          : undefined,
      });

      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          try {
            client.end(true);
          } catch {
            // ignore
          }
          reject(new Error('Broker connection timeout'));
        }
      }, 6500);

      client.on('connect', () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(client);
      });

      client.on('error', (err) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          try {
            client.end(true);
          } catch {
            // ignore
          }
          reject(err);
        }
      });

      client.on('close', () => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(new Error('Connection closed'));
          return;
        }

        if (this.client === client && !this.intentionalLeave && this.roomState.code) {
          const reason = 'Çevrimiçi bağlantı kesildi. Lütfen tekrar oda kurun veya katılın.';
          this.teardownClient(false);
          this.roomState = {
            code: '',
            myId: '',
            isHost: false,
            myTeam: 'red',
            status: 'disconnected',
            players: [],
            homeClub: 'liverpool',
            awayClub: 'ipswich',
            errorMessage: reason,
          };
          this.notifyUpdate();
          this.onConnectionLost?.(reason);
        }
      });
    });
  }

  private async connectAnyBroker(willConfig?: { topic: string; payload: string }): Promise<MqttClient> {
    let lastError: unknown = null;
    for (const url of CLOUD_BROKERS) {
      try {
        return await this.connectToBroker(url, willConfig);
      } catch (err) {
        lastError = err;
      }
    }
    throw lastError || new Error('Sunucuya bağlanılamadı.');
  }

  private recomputeHostRoomState() {
    if (!this.hostRoom || this.hostRoom.state === 'playing') return;
    const redCount = this.hostRoom.players.filter((p) => p.team === 'red').length;
    const blueCount = this.hostRoom.players.filter((p) => p.team === 'blue').length;
    this.hostRoom.state = redCount >= 1 && blueCount >= 1 ? 'ready' : 'waiting';
  }

  private getPublicPlayers(): OnlineRosterEntry[] {
    if (!this.hostRoom) return [];
    return this.hostRoom.players.map((p) => ({
      id: p.id,
      name: p.name,
      team: p.team,
      isHost: p.isHost,
      slot: p.slot,
    }));
  }

  private syncLocalHostState() {
    if (!this.hostRoom) return;
    const players = this.getPublicPlayers();
    const me = players.find((p) => p.id === 'p1');
    const redCount = players.filter((p) => p.team === 'red').length;
    const blueCount = players.filter((p) => p.team === 'blue').length;

    const status: OnlineRoomState['status'] =
      this.hostRoom.state === 'playing'
        ? 'playing'
        : redCount >= 1 && blueCount >= 1
          ? 'ready'
          : 'waiting_for_peer';

    this.roomState = {
      code: this.hostRoom.code,
      myId: 'p1',
      isHost: true,
      myTeam: me ? me.team : 'red',
      status,
      players,
      homeClub: this.hostRoom.homeClub,
      awayClub: this.hostRoom.awayClub,
      roomSettings: this.hostRoom.settings,
      errorMessage: undefined,
    };
    this.notifyUpdate();
  }

  private broadcastRoomStateFromHost() {
    if (!this.hostRoom || !this.client || !this.client.connected) return;
    this.syncLocalHostState();
    const payload = {
      type: 'room_state',
      code: this.hostRoom.code,
      state: this.hostRoom.state,
      homeClub: this.hostRoom.homeClub,
      awayClub: this.hostRoom.awayClub,
      settings: this.hostRoom.settings,
      players: this.getPublicPlayers(),
    };
    this.client.publish(this.topicH2C(this.hostRoom.code), JSON.stringify(payload), { qos: 1 });
  }

  private handleHostMessage(raw: string) {
    if (!this.hostRoom || !this.client) return;
    try {
      const msg = JSON.parse(raw);

      if (msg.type === 'player_input') {
        const sender = this.hostRoom.players.find((p) => p.id === msg.playerId);
        if (sender) {
          sender.lastSeen = Date.now();
          this.onRemoteInput?.({
            playerId: msg.playerId,
            dx: Number(msg.dx) || 0,
            dy: Number(msg.dy) || 0,
            kick: Boolean(msg.kick),
            isSuper: Boolean(msg.isSuper),
          });
        }
        return;
      }

      if (msg.type === 'guest_ping') {
        const sender = this.hostRoom.players.find((p) => p.id === msg.playerId);
        if (sender) sender.lastSeen = Date.now();
        return;
      }

      if (msg.type === 'join_req') {
        const clientToken = String(msg.clientToken || '');
        if (!clientToken) return;

        // Deduplicate retries from the same clientToken
        const existing = this.hostRoom.players.find((p) => (p as any).clientToken === clientToken);
        if (existing) {
          this.client.publish(
            this.topicH2C(this.hostRoom.code),
            JSON.stringify({
              type: 'join_ack',
              clientToken,
              code: this.hostRoom.code,
              myId: existing.id,
              state: this.hostRoom.state,
              homeClub: this.hostRoom.homeClub,
              awayClub: this.hostRoom.awayClub,
              settings: this.hostRoom.settings,
              players: this.getPublicPlayers(),
            }),
            { qos: 1 }
          );
          return;
        }

        if (this.hostRoom.state === 'playing') {
          this.client.publish(
            this.topicH2C(this.hostRoom.code),
            JSON.stringify({
              type: 'join_error',
              clientToken,
              message: 'Bu odada maç şu an devam ediyor. Maç bitiminde katılabilirsiniz.',
            }),
            { qos: 1 }
          );
          return;
        }

        if (this.hostRoom.players.length >= 8) {
          this.client.publish(
            this.topicH2C(this.hostRoom.code),
            JSON.stringify({
              type: 'join_error',
              clientToken,
              message: 'Bu oda şu an dolu (en fazla 8 oyuncu / 4v4).',
            }),
            { qos: 1 }
          );
          return;
        }

        const redCount = this.hostRoom.players.filter((p) => p.team === 'red').length;
        const blueCount = this.hostRoom.players.filter((p) => p.team === 'blue').length;

        let assignedTeam: TeamId = 'blue';
        if (blueCount === 0) {
          assignedTeam = 'blue';
        } else if (redCount === 0) {
          assignedTeam = 'red';
        } else if (redCount < 4 && (redCount < blueCount || blueCount >= 4)) {
          assignedTeam = 'red';
        } else {
          assignedTeam = 'blue';
        }

        const seq = this.hostRoom.nextPlayerSeq++;
        const playerId = `p${seq}`;
        const slot = this.hostRoom.players.filter((p) => p.team === assignedTeam).length;

        const newPlayer: HostManagedPlayer & { clientToken?: string } = {
          id: playerId,
          name: String(msg.playerName || '').trim() || `Oyuncu ${seq}`,
          team: assignedTeam,
          isHost: false,
          slot,
          lastSeen: Date.now(),
          clientToken,
        };

        this.hostRoom.players.push(newPlayer);
        this.recomputeHostRoomState();

        this.client.publish(
          this.topicH2C(this.hostRoom.code),
          JSON.stringify({
            type: 'join_ack',
            clientToken,
            code: this.hostRoom.code,
            myId: playerId,
            state: this.hostRoom.state,
            homeClub: this.hostRoom.homeClub,
            awayClub: this.hostRoom.awayClub,
            settings: this.hostRoom.settings,
            players: this.getPublicPlayers(),
          }),
          { qos: 1 }
        );

        this.broadcastRoomStateFromHost();
        return;
      }

      if (msg.type === 'leave_req') {
        const before = this.hostRoom.players.length;
        this.hostRoom.players = this.hostRoom.players.filter((p) => p.id !== msg.playerId);
        if (this.hostRoom.players.length !== before) {
          this.recomputeHostRoomState();
          this.broadcastRoomStateFromHost();
        }
        return;
      }

      if (msg.type === 'switch_team') {
        if (this.hostRoom.state === 'playing') return;
        const sender = this.hostRoom.players.find((p) => p.id === msg.playerId);
        if (!sender) return;
        sender.lastSeen = Date.now();
        const targetTeam: TeamId = msg.team === 'red' ? 'red' : 'blue';
        if (sender.team === targetTeam) return;
        const targetCount = this.hostRoom.players.filter((p) => p.team === targetTeam).length;
        if (targetCount >= 4) return;
        sender.team = targetTeam;
        this.recomputeHostRoomState();
        this.broadcastRoomStateFromHost();
        return;
      }

      if (msg.type === 'select_club') {
        if (this.hostRoom.state === 'playing') return;
        const sender = this.hostRoom.players.find((p) => p.id === msg.playerId);
        if (!sender) return;
        sender.lastSeen = Date.now();
        const side: TeamId = msg.side === 'blue' ? 'blue' : 'red';
        const clubId = typeof msg.clubId === 'string' ? (msg.clubId as ClubId) : null;
        if (!clubId) return;

        const redCaptain = this.hostRoom.players.find((p) => p.team === 'red');
        const blueCaptain = this.hostRoom.players.find((p) => p.team === 'blue');
        const canEditRed = side === 'red' && (sender.isHost || redCaptain?.id === sender.id);
        const canEditBlue =
          side === 'blue' &&
          (blueCaptain ? blueCaptain.id === sender.id || sender.isHost : sender.isHost);

        if (canEditRed) {
          this.hostRoom.homeClub = clubId;
          this.hostRoom.settings = { ...this.hostRoom.settings, homeClub: clubId };
          this.broadcastRoomStateFromHost();
        } else if (canEditBlue) {
          this.hostRoom.awayClub = clubId;
          this.hostRoom.settings = { ...this.hostRoom.settings, awayClub: clubId };
          this.broadcastRoomStateFromHost();
        }
      }
    } catch {
      // ignore malformed payload
    }
  }

  private applyGuestSnapshot(msg: any) {
    const players: OnlineRosterEntry[] = Array.isArray(msg.players) ? msg.players : this.roomState.players;
    const me = players.find((p) => p.id === this.roomState.myId);
    const redCount = players.filter((p) => p.team === 'red').length;
    const blueCount = players.filter((p) => p.team === 'blue').length;

    const nextStatus: OnlineRoomState['status'] =
      msg.state === 'playing'
        ? 'playing'
        : redCount >= 1 && blueCount >= 1
          ? 'ready'
          : 'waiting_for_peer';

    this.roomState = {
      ...this.roomState,
      code: msg.code || this.roomState.code,
      players,
      myTeam: me ? me.team : this.roomState.myTeam,
      isHost: false,
      homeClub: (msg.homeClub as ClubId) || this.roomState.homeClub,
      awayClub: (msg.awayClub as ClubId) || this.roomState.awayClub,
      roomSettings: msg.settings || this.roomState.roomSettings,
      status: nextStatus,
      errorMessage: undefined,
    };
  }

  private handleGuestMessage(topic: string, raw: string) {
    try {
      const msg = JSON.parse(raw);

      if (topic === this.topicMeta(this.activeRoomCode)) {
        if (msg && msg.alive === false) {
          if (this.pendingJoinResolve) {
            this.roomState.errorMessage = `"${this.activeRoomCode}" kodlu oda bulunamadı veya kapatıldı.`;
            this.notifyUpdate();
            const fn = this.pendingJoinResolve;
            this.pendingJoinResolve = null;
            fn(false);
            this.teardownClient(false);
          } else if (this.roomState.code) {
            const closeMsg = 'Oda kurucusu odadan ayrıldı. Oda kapatıldı.';
            this.teardownClient(false);
            this.roomState = {
              code: '',
              myId: '',
              isHost: false,
              myTeam: 'red',
              status: 'disconnected',
              players: [],
              homeClub: 'liverpool',
              awayClub: 'ipswich',
              errorMessage: closeMsg,
            };
            this.notifyUpdate();
            this.onConnectionLost?.(closeMsg);
          }
        }
        return;
      }

      switch (msg.type) {
        case 'join_ack':
          if (this.pendingJoinToken && msg.clientToken === this.pendingJoinToken) {
            this.pendingJoinToken = null;
            this.roomState = {
              code: msg.code,
              myId: msg.myId || '',
              isHost: false,
              myTeam: 'blue',
              status: 'waiting_for_peer',
              players: msg.players || [],
              homeClub: (msg.homeClub as ClubId) || 'liverpool',
              awayClub: (msg.awayClub as ClubId) || 'ipswich',
              roomSettings: msg.settings,
            };
            this.applyGuestSnapshot(msg);
            this.notifyUpdate();
            if (this.pendingJoinResolve) {
              const fn = this.pendingJoinResolve;
              this.pendingJoinResolve = null;
              fn(true);
            }
          }
          break;

        case 'join_error':
          if (this.pendingJoinToken && msg.clientToken === this.pendingJoinToken) {
            this.pendingJoinToken = null;
            this.roomState.errorMessage = msg.message || 'Odaya katılınamadı.';
            this.notifyUpdate();
            if (this.pendingJoinResolve) {
              const fn = this.pendingJoinResolve;
              this.pendingJoinResolve = null;
              fn(false);
            }
          }
          break;

        case 'room_state':
          if (!this.roomState.code) break;
          this.applyGuestSnapshot(msg);
          this.notifyUpdate();
          break;

        case 'game_started':
          if (!this.roomState.code) break;
          this.roomState.status = 'playing';
          this.roomState.roomSettings = msg.settings || this.roomState.roomSettings;
          this.notifyUpdate();
          this.onGameStart?.(msg.settings);
          break;

        case 'sync_state':
          this.onSyncState?.(msg);
          break;

        case 'goal_event':
          this.onGoalEvent?.(msg.team);
          break;

        case 'match_end':
          this.onMatchEnd?.(msg.stats, msg.replays);
          break;

        case 'rematch_request':
          this.onRematchRequested?.();
          break;

        case 'peer_left':
          if (msg.closed) {
            const closeMsg = msg.message || 'Oda kurucusu odadan ayrıldı. Oda kapatıldı.';
            this.teardownClient(false);
            this.roomState = {
              code: '',
              myId: '',
              isHost: false,
              myTeam: 'red',
              status: 'disconnected',
              players: [],
              homeClub: 'liverpool',
              awayClub: 'ipswich',
              errorMessage: closeMsg,
            };
            this.notifyUpdate();
            this.onConnectionLost?.(closeMsg);
          }
          break;
      }
    } catch {
      // ignore
    }
  }

  public async createRoom(settings: MatchSettings, playerName?: string): Promise<boolean> {
    this.intentionalLeave = false;
    this.teardownClient(false);

    const code = generateRoomCode();
    this.roomState = {
      ...this.roomState,
      status: 'connecting',
      errorMessage: undefined,
    };
    this.notifyUpdate();

    try {
      const client = await this.connectAnyBroker({
        topic: this.topicMeta(code),
        payload: JSON.stringify({ alive: false }),
      });

      this.client = client;
      this.activeRoomCode = code;

      const homeClub = settings.homeClub || 'liverpool';
      const awayClub = settings.awayClub || 'ipswich';
      const hostName = (playerName || '').trim() || 'Oyuncu 1';

      this.hostRoom = {
        code,
        nextPlayerSeq: 2,
        players: [
          {
            id: 'p1',
            name: hostName,
            team: 'red',
            isHost: true,
            slot: 0,
            lastSeen: Date.now(),
          },
        ],
        homeClub,
        awayClub,
        state: 'waiting',
        settings: {
          ...settings,
          mode: 'online_room',
          homeClub,
          awayClub,
        },
      };

      client.on('message', (topic, payload) => {
        if (topic === this.topicC2H(code)) {
          this.handleHostMessage(payload.toString());
        }
      });

      await new Promise<void>((resolve, reject) => {
        client.subscribe(this.topicC2H(code), { qos: 1 }, (err) => {
          if (err) reject(err);
          else resolve();
        });
      });

      // Announce room alive as retained meta so guests can detect existence immediately
      client.publish(
        this.topicMeta(code),
        JSON.stringify({ alive: true, code, createdAt: Date.now() }),
        { qos: 1, retain: true }
      );

      // Prune stale guests that haven't sent heartbeat/input for >18s
      this.hostPruneTimer = setInterval(() => {
        if (!this.hostRoom) return;
        const now = Date.now();
        const alivePlayers = this.hostRoom.players.filter(
          (p) => p.isHost || now - p.lastSeen < 18000
        );
        if (alivePlayers.length !== this.hostRoom.players.length) {
          this.hostRoom.players = alivePlayers;
          this.recomputeHostRoomState();
          this.broadcastRoomStateFromHost();
        }
      }, 5000);

      this.syncLocalHostState();
      return true;
    } catch (e) {
      console.error('Online createRoom error:', e);
      this.teardownClient(false);
      this.roomState = {
        code: '',
        myId: '',
        isHost: false,
        myTeam: 'red',
        status: 'disconnected',
        players: [],
        homeClub: 'liverpool',
        awayClub: 'ipswich',
        errorMessage: 'Çevrimiçi sunucuya bağlanılamadı. İnternet bağlantınızı kontrol edip tekrar deneyin.',
      };
      this.notifyUpdate();
      return false;
    }
  }

  public async joinRoom(rawCode: string, playerName?: string): Promise<boolean> {
    const code = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!code) {
      this.roomState.errorMessage = 'Lütfen geçerli bir oda kodu girin.';
      this.notifyUpdate();
      return false;
    }

    this.intentionalLeave = false;
    this.teardownClient(false);

    this.roomState = {
      ...this.roomState,
      status: 'connecting',
      errorMessage: undefined,
    };
    this.notifyUpdate();

    try {
      const client = await this.connectAnyBroker();
      this.client = client;
      this.activeRoomCode = code;

      const clientToken = `tok_${Math.random().toString(36).slice(2, 10)}`;
      this.pendingJoinToken = clientToken;

      client.on('message', (topic, payload) => {
        this.handleGuestMessage(topic, payload.toString());
      });

      await new Promise<void>((resolve, reject) => {
        client.subscribe([this.topicMeta(code), this.topicH2C(code)], { qos: 1 }, (err) => {
          if (err) reject(err);
          else resolve();
        });
      });

      const ok = await new Promise<boolean>((resolve) => {
        const timer = setTimeout(() => {
          if (this.pendingJoinResolve) {
            this.pendingJoinResolve = null;
            this.pendingJoinToken = null;
            this.roomState.errorMessage = `"${code}" kodlu oda bulunamadı veya kurucu yanıt vermiyor.`;
            this.notifyUpdate();
            this.teardownClient(false);
            resolve(false);
          }
        }, 5500);

        this.pendingJoinResolve = (joined: boolean) => {
          clearTimeout(timer);
          resolve(joined);
        };

        client.publish(
          this.topicC2H(code),
          JSON.stringify({
            type: 'join_req',
            clientToken,
            playerName: (playerName || '').trim() || undefined,
          }),
          { qos: 1 }
        );
      });

      if (ok) {
        this.guestPingTimer = setInterval(() => {
          if (this.client?.connected && this.activeRoomCode && this.roomState.myId) {
            this.client.publish(
              this.topicC2H(this.activeRoomCode),
              JSON.stringify({ type: 'guest_ping', playerId: this.roomState.myId }),
              { qos: 0 }
            );
          }
        }, 4000);
      }

      return ok;
    } catch (e) {
      console.error('Online joinRoom error:', e);
      this.teardownClient(false);
      this.roomState = {
        code: '',
        myId: '',
        isHost: false,
        myTeam: 'red',
        status: 'disconnected',
        players: [],
        homeClub: 'liverpool',
        awayClub: 'ipswich',
        errorMessage: 'Çevrimiçi sunucuya bağlanılamadı. İnternet bağlantınızı kontrol edip tekrar deneyin.',
      };
      this.notifyUpdate();
      return false;
    }
  }

  public switchTeam(team: TeamId) {
    if (!this.client?.connected || !this.activeRoomCode) return;
    if (this.roomState.isHost && this.hostRoom) {
      if (this.hostRoom.state === 'playing') return;
      const me = this.hostRoom.players.find((p) => p.id === 'p1');
      if (!me || me.team === team) return;
      const targetCount = this.hostRoom.players.filter((p) => p.team === team).length;
      if (targetCount >= 4) return;
      me.team = team;
      this.recomputeHostRoomState();
      this.broadcastRoomStateFromHost();
    } else {
      this.client.publish(
        this.topicC2H(this.activeRoomCode),
        JSON.stringify({ type: 'switch_team', playerId: this.roomState.myId, team }),
        { qos: 1 }
      );
    }
  }

  public selectClub(side: TeamId, clubId: ClubId) {
    if (!this.client?.connected || !this.activeRoomCode) return;
    if (this.roomState.isHost && this.hostRoom) {
      if (this.hostRoom.state === 'playing') return;
      if (side === 'red') {
        this.hostRoom.homeClub = clubId;
        this.hostRoom.settings = { ...this.hostRoom.settings, homeClub: clubId };
      } else {
        this.hostRoom.awayClub = clubId;
        this.hostRoom.settings = { ...this.hostRoom.settings, awayClub: clubId };
      }
      this.broadcastRoomStateFromHost();
    } else {
      this.client.publish(
        this.topicC2H(this.activeRoomCode),
        JSON.stringify({ type: 'select_club', playerId: this.roomState.myId, side, clubId }),
        { qos: 1 }
      );
    }
  }

  public updateRoomSettings(settings: Partial<MatchSettings>) {
    if (!this.client?.connected || !this.hostRoom || !this.roomState.isHost) return;
    this.hostRoom.settings = {
      ...this.hostRoom.settings,
      ...settings,
      homeClub: this.hostRoom.homeClub,
      awayClub: this.hostRoom.awayClub,
    };
    this.broadcastRoomStateFromHost();
  }

  public startGame() {
    if (!this.client?.connected || !this.hostRoom || !this.roomState.isHost) return;
    const redPlayers = this.hostRoom.players.filter((p) => p.team === 'red').slice(0, 4);
    const bluePlayers = this.hostRoom.players.filter((p) => p.team === 'blue').slice(0, 4);
    if (redPlayers.length === 0 || bluePlayers.length === 0) {
      this.roomState.errorMessage = 'Maçı başlatmak için her iki takımda da en az 1 oyuncu olmalıdır.';
      this.notifyUpdate();
      return;
    }

    const onlineRoster: OnlineRosterEntry[] = [
      ...redPlayers.map((p, idx) => ({
        id: p.id,
        name: p.name,
        team: 'red' as const,
        isHost: p.isHost,
        slot: idx,
      })),
      ...bluePlayers.map((p, idx) => ({
        id: p.id,
        name: p.name,
        team: 'blue' as const,
        isHost: p.isHost,
        slot: idx,
      })),
    ];

    this.hostRoom.state = 'playing';
    const matchSettings: MatchSettings = {
      ...this.hostRoom.settings,
      mode: 'online_room',
      homeClub: this.hostRoom.homeClub,
      awayClub: this.hostRoom.awayClub,
      onlineRedCount: redPlayers.length,
      onlineBlueCount: bluePlayers.length,
      onlineRoster,
    };
    this.hostRoom.settings = matchSettings;

    this.roomState.status = 'playing';
    this.roomState.roomSettings = matchSettings;
    this.notifyUpdate();

    this.client.publish(
      this.topicH2C(this.hostRoom.code),
      JSON.stringify({ type: 'game_started', settings: matchSettings }),
      { qos: 1 }
    );
    this.onGameStart?.(matchSettings);
  }

  public sendInput(input: {
    dx: number;
    dy: number;
    kick: boolean;
    isSuper: boolean;
  }) {
    if (this.client?.connected && this.activeRoomCode && this.roomState.myId) {
      this.client.publish(
        this.topicC2H(this.activeRoomCode),
        JSON.stringify({
          type: 'player_input',
          playerId: this.roomState.myId,
          ...input,
        }),
        { qos: 0 }
      );
    }
  }

  public sendSyncState(data: SyncStatePayload) {
    if (this.client?.connected && this.hostRoom && this.roomState.isHost) {
      this.client.publish(
        this.topicH2C(this.hostRoom.code),
        JSON.stringify({ type: 'sync_state', ...data }),
        { qos: 0 }
      );
    }
  }

  public sendGoal(team: TeamId) {
    if (this.client?.connected && this.hostRoom && this.roomState.isHost) {
      this.client.publish(
        this.topicH2C(this.hostRoom.code),
        JSON.stringify({ type: 'goal_event', team }),
        { qos: 1 }
      );
    }
  }

  public sendMatchEnd(stats: MatchStats, replays?: GoalReplay[]) {
    if (this.client?.connected && this.hostRoom && this.roomState.isHost) {
      this.hostRoom.state = 'ready';
      this.client.publish(
        this.topicH2C(this.hostRoom.code),
        JSON.stringify({ type: 'match_end', stats, replays }),
        { qos: 1 }
      );
    }
  }

  public sendRematch() {
    if (this.client?.connected && this.hostRoom && this.roomState.isHost) {
      this.hostRoom.state = 'playing';
      this.client.publish(
        this.topicH2C(this.hostRoom.code),
        JSON.stringify({ type: 'rematch_request' }),
        { qos: 1 }
      );
    }
  }

  public leaveRoom() {
    this.intentionalLeave = true;
    this.teardownClient(true);
    this.roomState = {
      code: '',
      myId: '',
      isHost: false,
      myTeam: 'red',
      status: 'disconnected',
      players: [],
      homeClub: 'liverpool',
      awayClub: 'ipswich',
    };
    this.notifyUpdate();
  }
}

export const onlineManager = new OnlineManager();

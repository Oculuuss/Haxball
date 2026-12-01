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

export class OnlineManager {
  private ws: WebSocket | null = null;
  private connectPromise: Promise<WebSocket> | null = null;
  private heartbeatInterval: ReturnType<typeof setInterval> | null = null;
  private pendingAckResolve: ((ok: boolean) => void) | null = null;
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

  private startHeartbeat() {
    this.stopHeartbeat();
    this.heartbeatInterval = setInterval(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        try {
          this.ws.send(JSON.stringify({ type: 'ping' }));
        } catch {
          // ignore
        }
      }
    }, 18000);
  }

  private stopHeartbeat() {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
  }

  private resolvePendingAck(ok: boolean) {
    if (this.pendingAckResolve) {
      const fn = this.pendingAckResolve;
      this.pendingAckResolve = null;
      fn(ok);
    }
  }

  private connect(): Promise<WebSocket> {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      return Promise.resolve(this.ws);
    }

    if (this.connectPromise) {
      return this.connectPromise;
    }

    // Close stale half-dead socket if any
    if (this.ws && this.ws.readyState !== WebSocket.CLOSED) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }

    this.intentionalLeave = false;

    this.connectPromise = new Promise((resolve, reject) => {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws`;

      let settled = false;
      const timeout = setTimeout(() => {
        if (!settled) {
          settled = true;
          this.connectPromise = null;
          this.roomState.status = 'disconnected';
          this.roomState.errorMessage = 'Sunucu bağlantısı zaman aşımına uğradı. Lütfen tekrar deneyin.';
          this.notifyUpdate();
          try {
            socket.close();
          } catch {
            // ignore
          }
          reject(new Error('WebSocket connection timeout'));
        }
      }, 8000);

      const socket = new WebSocket(wsUrl);
      this.ws = socket;
      this.roomState.status = 'connecting';
      this.roomState.errorMessage = undefined;
      this.notifyUpdate();

      socket.onopen = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        this.connectPromise = null;
        this.startHeartbeat();
        resolve(socket);
      };

      socket.onerror = (err) => {
        if (!settled) {
          settled = true;
          clearTimeout(timeout);
          this.connectPromise = null;
          this.stopHeartbeat();
          this.roomState.status = 'disconnected';
          this.roomState.errorMessage = 'Sunucuya bağlanılamadı. Lütfen tekrar deneyin.';
          this.notifyUpdate();
          reject(err);
        }
      };

      socket.onclose = () => {
        clearTimeout(timeout);
        this.connectPromise = null;
        this.stopHeartbeat();
        this.resolvePendingAck(false);

        if (this.ws === socket) {
          this.ws = null;
        }

        if (!settled) {
          settled = true;
          this.roomState.status = 'disconnected';
          this.roomState.errorMessage = 'Sunucu bağlantısı kurulamadı.';
          this.notifyUpdate();
          reject(new Error('WebSocket closed before opening'));
          return;
        }

        const wasInRoomOrMatch = Boolean(this.roomState.code);
        if (!this.intentionalLeave && wasInRoomOrMatch) {
          const reason = 'Oda bağlantısı kesildi. Lütfen tekrar oda kurun veya katılın.';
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
        } else if (this.roomState.status !== 'disconnected') {
          this.roomState.status = 'disconnected';
          this.notifyUpdate();
        }
      };

      socket.onmessage = (event) => {
        this.handleMessage(event.data);
      };
    });

    return this.connectPromise;
  }

  private applyRoomSnapshot(msg: any) {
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
      isHost: me ? me.isHost : this.roomState.isHost,
      homeClub: (msg.homeClub as ClubId) || this.roomState.homeClub,
      awayClub: (msg.awayClub as ClubId) || this.roomState.awayClub,
      roomSettings: msg.settings || this.roomState.roomSettings,
      status: nextStatus,
      errorMessage: undefined,
    };
  }

  private handleMessage(raw: string) {
    try {
      const msg = JSON.parse(raw);

      switch (msg.type) {
        case 'pong':
          break;

        case 'room_created':
          this.roomState = {
            code: msg.code,
            myId: msg.myId || 'p1',
            isHost: true,
            myTeam: 'red',
            status: 'waiting_for_peer',
            players: msg.players || [],
            homeClub: (msg.homeClub as ClubId) || 'liverpool',
            awayClub: (msg.awayClub as ClubId) || 'ipswich',
            roomSettings: msg.settings,
          };
          this.notifyUpdate();
          this.resolvePendingAck(true);
          break;

        case 'room_joined':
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
          this.applyRoomSnapshot(msg);
          this.notifyUpdate();
          this.resolvePendingAck(true);
          break;

        case 'room_state':
          this.applyRoomSnapshot(msg);
          this.notifyUpdate();
          break;

        case 'game_started':
          this.roomState.status = 'playing';
          this.roomState.roomSettings = msg.settings || this.roomState.roomSettings;
          this.notifyUpdate();
          this.onGameStart?.(msg.settings);
          break;

        case 'player_input':
          this.onRemoteInput?.(msg);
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
            const closeMsg = msg.message || 'Oda kurucusu odadan ayrıldı.';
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
          } else {
            this.roomState.errorMessage = msg.message;
            this.notifyUpdate();
          }
          break;

        case 'error':
          this.roomState.errorMessage = msg.message;
          this.notifyUpdate();
          this.resolvePendingAck(false);
          break;
      }
    } catch {
      // Ignore
    }
  }

  private notifyUpdate() {
    this.onRoomUpdate?.({ ...this.roomState, players: [...this.roomState.players] });
  }

  private waitForAck(timeoutMs = 8000): Promise<boolean> {
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        if (this.pendingAckResolve) {
          this.pendingAckResolve = null;
          this.roomState.errorMessage = 'Sunucudan yanıt alınamadı. Lütfen tekrar deneyin.';
          this.notifyUpdate();
          resolve(false);
        }
      }, timeoutMs);

      this.pendingAckResolve = (ok: boolean) => {
        clearTimeout(timer);
        resolve(ok);
      };
    });
  }

  public async createRoom(settings: MatchSettings, playerName?: string): Promise<boolean> {
    try {
      const socket = await this.connect();
      const ackPromise = this.waitForAck();
      socket.send(
        JSON.stringify({
          type: 'create_room',
          settings,
          playerName,
        })
      );
      return await ackPromise;
    } catch (e) {
      console.error(e);
      return false;
    }
  }

  public async joinRoom(code: string, playerName?: string): Promise<boolean> {
    try {
      const socket = await this.connect();
      const ackPromise = this.waitForAck();
      socket.send(
        JSON.stringify({
          type: 'join_room',
          code: code.trim().toUpperCase(),
          playerName,
        })
      );
      return await ackPromise;
    } catch (e) {
      console.error(e);
      return false;
    }
  }

  public switchTeam(team: TeamId) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'switch_team', team }));
    }
  }

  public selectClub(side: TeamId, clubId: ClubId) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'select_club', side, clubId }));
    }
  }

  public updateRoomSettings(settings: Partial<MatchSettings>) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'update_settings', settings }));
    }
  }

  public startGame() {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'start_game' }));
    }
  }

  public sendInput(input: {
    dx: number;
    dy: number;
    kick: boolean;
    isSuper: boolean;
  }) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'player_input', ...input }));
    }
  }

  public sendSyncState(data: SyncStatePayload) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'sync_state', ...data }));
    }
  }

  public sendGoal(team: TeamId) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'goal_event', team }));
    }
  }

  public sendMatchEnd(stats: MatchStats, replays?: GoalReplay[]) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'match_end', stats, replays }));
    }
  }

  public sendRematch() {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'rematch_request' }));
    }
  }

  public leaveRoom() {
    this.intentionalLeave = true;
    this.stopHeartbeat();
    this.resolvePendingAck(false);
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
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

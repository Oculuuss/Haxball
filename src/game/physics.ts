import { Ball, CLUBS, ClubId, GameState, GoalReplay, MatchSettings, Particle, PitchConfig, Player, ReplayFrame, SetPieceState, SetPieceType, StadiumType, TeamId } from '../types/game';
import { soundManager } from '../audio/soundManager';
import { KeyboardManager } from '../input/keyboard';

// Stadium pitch coordinate configurations
export const STADIUM_CONFIGS: Record<StadiumType, { pitch: PitchConfig; margin: { x: number; y: number } }> = {
  // Klasik Haxball Arenası (Hızlı & Çevik Arcade)
  classic: {
    pitch: {
      width: 1100,
      height: 660,
      goalWidth: 160,    // height of goal mouth
      goalDepth: 64,     // depth of goal net box
      lineWidth: 4,
      postRadius: 9,
      cornerRadius: 35,
    },
    margin: {
      x: 80,
      y: 60,
    },
  },
  // Devasa Grand Stadyum (Önceki Olimpik Boyutunda Profesyonel Stadyum)
  grand_stadium: {
    pitch: {
      width: 2550,
      height: 1440,
      goalWidth: 320,
      goalDepth: 110,
      lineWidth: 6.5,
      postRadius: 15,
      cornerRadius: 70,
    },
    margin: {
      x: 180,
      y: 130,
    },
  },
  // Olimpik Stad (2 Kat Büyütülmüş Devasa Atletizm Pisti & Olimpik Kompleks)
  olympic: {
    pitch: {
      width: 5100,
      height: 2880,
      goalWidth: 520,
      goalDepth: 155,
      lineWidth: 9,
      postRadius: 18,
      cornerRadius: 100,
    },
    margin: {
      x: 360,
      y: 260,
    },
  },
};

// Default backwards compatibility
export const PITCH_CONFIG: PitchConfig = STADIUM_CONFIGS.classic.pitch;
export const PITCH_MARGIN = STADIUM_CONFIGS.classic.margin;

export class GameEngine {
  public redPlayers: Player[] = [];
  public bluePlayers: Player[] = [];
  public playerRed!: Player;
  public playerBlue!: Player;
  public playerRed2?: Player;
  public playerBlue2?: Player;
  public ball!: Ball;
  public particles: Particle[] = [];
  public gameState: GameState = 'menu';
  public timeRemaining: number = 120; // seconds
  public matchDuration: number = 120;
  public settings: MatchSettings;
  public cameraShake: number = 0;
  public lastScorer: TeamId | null = null;
  public countdownNumber: number = 3;
  private countdownTimer: number = 0;
  public isOvertime: boolean = false;
  public totalMatchTime: number = 0;

  // Set-Piece State (Taç, Korner, Aut)
  public setPiece: SetPieceState = {
    active: false,
    type: 'throw_in',
    team: 'red',
    spotX: 0,
    spotY: 0,
    timer: 0,
    barrierRadius: 120,
  };
  private outOfBoundsGraceTimer: number = 0;

  // Match set-piece counters
  public redCorners: number = 0;
  public blueCorners: number = 0;
  public redThrowIns: number = 0;
  public blueThrowIns: number = 0;

  // Independent Set-based keyboard state manager
  public readonly keyboard = new KeyboardManager();

  // Touch virtual inputs
  public touchRed = { x: 0, y: 0, kick: false };
  public touchBlue = { x: 0, y: 0, kick: false };

  // Remote inputs per online player ID (used by Host in 1v1..4v4 online rooms)
  public remoteOnlineInputs = new Map<
    string,
    { dx: number; dy: number; kick: boolean; isSuper: boolean; prevKick: boolean }
  >();

  // Replay Recording System
  public frameBuffer: ReplayFrame[] = [];
  public goalReplays: GoalReplay[] = [];
  public activeReplayIndex: number = -1;
  public activeReplayFrame: number = 0;
  public isReplayPlaying: boolean = true;
  public replaySpeed: number = 0.6; // slow-mo by default for drama

  // Callbacks
  public onScoreChange?: (redScore: number, blueScore: number) => void;
  public onStateChange?: (state: GameState) => void;
  public onTimeUpdate?: (time: number) => void;
  public onGoalScored?: (team: TeamId) => void;
  public onMatchEnd?: () => void;
  public onSuperShotTriggered?: (team: TeamId) => void;
  public onSetPieceChange?: (setPiece: SetPieceState) => void;

  public get pitchConfig(): PitchConfig {
    const type = this.settings.stadiumType || 'classic';
    return STADIUM_CONFIGS[type]?.pitch || STADIUM_CONFIGS.classic.pitch;
  }

  public get pitchMargin(): { x: number; y: number } {
    const type = this.settings.stadiumType || 'classic';
    return STADIUM_CONFIGS[type]?.margin || STADIUM_CONFIGS.classic.margin;
  }

  public getActivePlayers(): Player[] {
    return [...this.redPlayers, ...this.bluePlayers];
  }

  private getFormationPositions(team: TeamId, count: number): { x: number; y: number; num: number }[] {
    const pitch = this.pitchConfig;
    const margin = this.pitchMargin;
    const centerY = pitch.height / 2;
    const pitchLeft = margin.x;
    const pitchRight = pitch.width - margin.x;
    const spanX = pitchRight - pitchLeft;
    const isOlympic = this.settings.stadiumType === 'olympic';
    const isGrand = this.settings.stadiumType === 'grand_stadium';
    const ySpread = isOlympic ? 320 : isGrand ? 175 : 85;

    let specs: { xPct: number; yOff: number; num: number }[];
    if (count <= 1) {
      specs = [{ xPct: 0.25, yOff: 0, num: team === 'red' ? 10 : 7 }];
    } else if (count === 2) {
      specs = [
        { xPct: 0.25, yOff: -ySpread, num: team === 'red' ? 10 : 7 },
        { xPct: 0.22, yOff: ySpread, num: 9 },
      ];
    } else if (count === 3) {
      specs = [
        { xPct: 0.28, yOff: -ySpread, num: team === 'red' ? 10 : 7 },
        { xPct: 0.28, yOff: ySpread, num: 9 },
        { xPct: 0.14, yOff: 0, num: 1 },
      ];
    } else {
      specs = [
        { xPct: 0.30, yOff: -ySpread * 0.9, num: team === 'red' ? 10 : 7 },
        { xPct: 0.30, yOff: ySpread * 0.9, num: 9 },
        { xPct: 0.16, yOff: -ySpread * 0.65, num: 8 },
        { xPct: 0.16, yOff: ySpread * 0.65, num: 4 },
      ];
    }

    return specs.map((s) => ({
      x: team === 'red' ? pitchLeft + spanX * s.xPct : pitchLeft + spanX * (1 - s.xPct),
      y: centerY + s.yOff,
      num: s.num,
    }));
  }

  constructor(settings: MatchSettings) {
    this.settings = settings;
    this.matchDuration = settings.durationSeconds;
    this.timeRemaining = settings.durationSeconds;
    this.initEntities();
  }

  public initEntities() {
    const pitch = this.pitchConfig;
    const centerY = pitch.height / 2;

    const isOlympic = this.settings.stadiumType === 'olympic';
    const isGrand = this.settings.stadiumType === 'grand_stadium';
    const playerRadius = isOlympic ? 36 : isGrand ? 31 : 24;
    const ballRadius = isOlympic ? 18.5 : isGrand ? 16 : 12.5;

    const homeClub = CLUBS[this.settings.homeClub || 'liverpool'] || CLUBS.liverpool;
    const awayClub = CLUBS[this.settings.awayClub || 'ipswich'] || CLUBS.ipswich;

    const createPlayer = (
      team: TeamId,
      name: string,
      x: number,
      y: number,
      num: number,
      isAi: boolean,
      onlineId?: string
    ): Player => {
      const club = team === 'red' ? homeClub : awayClub;
      const baseMass = isOlympic ? 1.35 : isGrand ? 1.18 : 1.0;
      const roleMassBonus = num === 1 || num === 4 ? 1.08 : num === 8 ? 1.03 : 1.0;
      return {
        id: team,
        onlineId,
        name,
        x,
        y,
        vx: 0,
        vy: 0,
        radius: playerRadius,
        color: club.color,
        accentColor: club.accentColor,
        glowColor: club.glowColor,
        number: num,
        score: 0,
        isAi,
        kickCooldown: 0,
        isKicking: false,
        kickCharge: 0,
        shots: 0,
        shotsOnTarget: 0,
        possessionFrames: 0,
        tapTimestamps: [],
        isSuperShot: false,
        superShotActiveTimer: 0,
        mass: baseMass * roleMassBonus,
      };
    };

    if (this.settings.mode === 'online_room') {
      const roster = this.settings.onlineRoster || [];
      const redEntries = roster.filter((r) => r.team === 'red').slice(0, 4);
      const blueEntries = roster.filter((r) => r.team === 'blue').slice(0, 4);

      const redCount = Math.max(1, Math.min(4, redEntries.length || this.settings.onlineRedCount || 1));
      const blueCount = Math.max(1, Math.min(4, blueEntries.length || this.settings.onlineBlueCount || 1));

      const redSlots = this.getFormationPositions('red', redCount);
      const blueSlots = this.getFormationPositions('blue', blueCount);

      this.redPlayers = redSlots.map((pos, idx) => {
        const entry = redEntries[idx];
        return createPlayer(
          'red',
          entry ? entry.name : `${homeClub.code} ${idx + 1}`,
          pos.x,
          pos.y,
          pos.num,
          false,
          entry?.id
        );
      });

      this.bluePlayers = blueSlots.map((pos, idx) => {
        const entry = blueEntries[idx];
        return createPlayer(
          'blue',
          entry ? entry.name : `${awayClub.code} ${idx + 1}`,
          pos.x,
          pos.y,
          pos.num,
          false,
          entry?.id
        );
      });
    } else {
      const format = this.settings.matchFormat || '1v1';
      const hasRed2 = format === '2v1' || format === '2v2';
      const hasBlue2 = format === '2v2';

      const redSlots = this.getFormationPositions('red', hasRed2 ? 2 : 1);
      const blueSlots = this.getFormationPositions('blue', hasBlue2 ? 2 : 1);

      const isRed1Ai = this.settings.mode === '1player_vs_ai' && this.settings.userTeam === 'blue';
      const isBlue1Ai =
        this.settings.mode === '1player_vs_ai'
          ? this.settings.userTeam === 'red'
          : this.settings.hostLocalPlayers === 2 && this.settings.mode === '2player';

      this.redPlayers = [
        createPlayer(
          'red',
          hasRed2 ? `${homeClub.name} 1 (WASD)` : `${homeClub.name} (${homeClub.code})`,
          redSlots[0].x,
          redSlots[0].y,
          redSlots[0].num,
          isRed1Ai
        ),
      ];
      if (hasRed2) {
        const isRed2Human = this.settings.hostLocalPlayers === 2;
        this.redPlayers.push(
          createPlayer(
            'red',
            isRed2Human ? `${homeClub.name} 2 (Yön+P)` : `${homeClub.name} 2 (AI)`,
            redSlots[1].x,
            redSlots[1].y,
            redSlots[1].num,
            !isRed2Human
          )
        );
      }

      this.bluePlayers = [
        createPlayer(
          'blue',
          hasBlue2 ? `${awayClub.name} 1` : `${awayClub.name} (${awayClub.code})`,
          blueSlots[0].x,
          blueSlots[0].y,
          blueSlots[0].num,
          isBlue1Ai
        ),
      ];
      if (hasBlue2) {
        const isBlue2Human = this.settings.guestLocalPlayers === 2;
        this.bluePlayers.push(
          createPlayer(
            'blue',
            isBlue2Human ? `${awayClub.name} 2` : `${awayClub.name} 2 (AI)`,
            blueSlots[1].x,
            blueSlots[1].y,
            blueSlots[1].num,
            !isBlue2Human
          )
        );
      }
    }

    // Backwards-compatible aliases
    this.playerRed = this.redPlayers[0];
    this.playerRed2 = this.redPlayers[1];
    this.playerBlue = this.bluePlayers[0];
    this.playerBlue2 = this.bluePlayers[1];

    this.ball = {
      x: pitch.width / 2,
      y: centerY,
      vx: 0,
      vy: 0,
      radius: ballRadius,
      rotation: 0,
      spin: 0,
      lastTouch: null,
      speedTrail: [],
      isSuperShot: false,
    };
  }

  public resetToKickoff(_scoringTeam?: TeamId) {
    const pitch = this.pitchConfig;
    const centerY = pitch.height / 2;

    this.ball.x = pitch.width / 2;
    this.ball.y = centerY;
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.rotation = 0;
    this.ball.spin = 0;
    this.ball.speedTrail = [];
    this.ball.isSuperShot = false;
    this.outOfBoundsGraceTimer = 0;
    if (this.setPiece.active) {
      this.setPiece.active = false;
      this.onSetPieceChange?.({ ...this.setPiece });
    }

    const redSlots = this.getFormationPositions('red', this.redPlayers.length);
    const blueSlots = this.getFormationPositions('blue', this.bluePlayers.length);

    const resetList = (players: Player[], slots: { x: number; y: number }[]) => {
      players.forEach((p, idx) => {
        const pos = slots[idx] || slots[0];
        p.x = pos.x;
        p.y = pos.y;
        p.vx = 0;
        p.vy = 0;
        p.isKicking = false;
        p.kickCooldown = 0;
        p.isSuperShot = false;
        p.superShotActiveTimer = 0;
        p.tapTimestamps = [];
      });
    };

    resetList(this.redPlayers, redSlots);
    resetList(this.bluePlayers, blueSlots);

    // Start 3 second kickoff countdown
    this.gameState = 'countdown';
    this.countdownNumber = 3;
    this.countdownTimer = 1.0;
    soundManager.playCountdown(false);
    this.onStateChange?.('countdown');
  }

  public startMatch(settings?: MatchSettings) {
    if (settings) {
      this.settings = settings;
      this.matchDuration = settings.durationSeconds;
      this.timeRemaining = settings.durationSeconds;
    }
    this.initEntities();
    this.remoteOnlineInputs.clear();
    for (const p of this.getActivePlayers()) {
      p.score = 0;
      p.shots = 0;
      p.shotsOnTarget = 0;
      p.possessionFrames = 0;
    }
    this.redCorners = 0;
    this.blueCorners = 0;
    this.redThrowIns = 0;
    this.blueThrowIns = 0;
    this.isOvertime = false;
    this.totalMatchTime = 0;
    this.particles = [];
    this.frameBuffer = [];
    this.goalReplays = [];

    if (this.settings.mode !== 'online_room') {
      this.playerRed.isAi = this.settings.mode === '1player_vs_ai' && this.settings.userTeam === 'blue';
      this.playerBlue.isAi =
        this.settings.mode === '1player_vs_ai'
          ? this.settings.userTeam === 'red'
          : this.settings.hostLocalPlayers === 2 && this.settings.mode === '2player';
    }

    this.resetToKickoff();
  }

  public update(rawDt: number) {
    // If in replay mode, step through replay frames
    if (this.gameState === 'replay') {
      this.updateReplay(rawDt);
      return;
    }

    // Clamp delta time to avoid physics tunneling
    const dt = Math.min(rawDt, 0.04);

    if (this.cameraShake > 0) {
      this.cameraShake = Math.max(0, this.cameraShake - dt * 25);
    }

    // Update particles
    this.updateParticles(dt);

    const activePlayers = this.getActivePlayers();

    // Update super shot timers
    for (const p of activePlayers) {
      if (p.superShotActiveTimer > 0) {
        p.superShotActiveTimer = Math.max(0, p.superShotActiveTimer - dt);
        if (p.superShotActiveTimer <= 0) {
          p.isSuperShot = false;
        }
      }
    }

    if (this.gameState === 'countdown') {
      this.countdownTimer -= dt;
      if (this.countdownTimer <= 0) {
        this.countdownNumber--;
        if (this.countdownNumber > 0) {
          this.countdownTimer = 0.85;
          soundManager.playCountdown(false);
        } else {
          // Play whistle and start playing!
          soundManager.playCountdown(true);
          soundManager.playWhistle(false);
          this.gameState = 'playing';
          this.onStateChange?.('playing');
        }
      }
      return;
    }

    if (this.gameState !== 'playing' && this.gameState !== 'goal') {
      return;
    }

    // Record replay frames during playing & goal celebration
    this.recordFrame();

    if (this.gameState !== 'playing') {
      return;
    }

    // Update match timer
    this.totalMatchTime += dt;
    if (this.timeRemaining > 0) {
      this.timeRemaining = Math.max(0, this.timeRemaining - dt);
      this.onTimeUpdate?.(this.timeRemaining);

      if (this.timeRemaining === 0) {
        // Time expired! Check if tied
        if (this.playerRed.score === this.playerBlue.score && this.settings.goldenGoalOnTie) {
          this.isOvertime = true;
        } else {
          this.endMatch();
          return;
        }
      }
    }

    // Update set-piece & out-of-bounds grace timers
    if (this.outOfBoundsGraceTimer > 0) {
      this.outOfBoundsGraceTimer = Math.max(0, this.outOfBoundsGraceTimer - dt);
    }
    if (this.setPiece.active) {
      this.setPiece.timer -= dt;
      // Keep ball anchored cleanly at set-piece spot until played
      this.ball.x = this.setPiece.spotX;
      this.ball.y = this.setPiece.spotY;
      this.ball.vx = 0;
      this.ball.vy = 0;
      this.ball.spin = 0;
      if (this.setPiece.timer <= 0) {
        this.clearSetPiece();
      }
    }

    // Handle inputs
    this.handleInputs(dt);

    // AI logic for any active bot player
    for (const p of activePlayers) {
      if (p.isAi) {
        const opponent = p.id === 'red' ? this.playerBlue : this.playerRed;
        this.updateAI(p, opponent, dt);
      }
    }

    // Sub-stepped physics for smooth, jitter-free Haxball contact pushing
    const SUBSTEPS = 3;
    const subDt = dt / SUBSTEPS;

    for (let step = 0; step < SUBSTEPS; step++) {
      // Physics step for all active players
      for (const p of activePlayers) {
        this.updatePlayerPhysics(p, subDt);
      }

      // Player vs Player collision (all active pairs)
      this.resolvePlayerPlayerCollision();

      // Ball physics (damping & rolling friction)
      if (!this.setPiece.active) {
        this.updateBallPhysics(subDt);
      }

      // Player vs Ball collision (0.7x Haxball dribbling, no sticky magnet)
      for (const p of activePlayers) {
        this.resolvePlayerBallCollision(p);
      }

      // Check boundary collisions & Taç / Korner / Aut
      if (!this.setPiece.active) {
        this.resolvePitchBoundaries();
      }
    }

    // Track possession
    this.trackPossession();

    // Check goals
    this.checkGoalCondition();

    // Clear just-pressed keys
    this.keyboard.endFrame();
  }

  // Record rolling buffer of last 240 frames (~4 seconds)
  private recordFrame() {
    const extras = [...this.redPlayers.slice(2), ...this.bluePlayers.slice(2)];
    this.frameBuffer.push({
      ball: {
        x: this.ball.x,
        y: this.ball.y,
        vx: this.ball.vx,
        vy: this.ball.vy,
        rotation: this.ball.rotation,
        spin: this.ball.spin,
        isSuperShot: this.ball.isSuperShot,
      },
      playerRed: {
        x: this.playerRed.x,
        y: this.playerRed.y,
        vx: this.playerRed.vx,
        vy: this.playerRed.vy,
        isKicking: this.playerRed.isKicking,
        isSuperShot: this.playerRed.isSuperShot,
      },
      playerBlue: {
        x: this.playerBlue.x,
        y: this.playerBlue.y,
        vx: this.playerBlue.vx,
        vy: this.playerBlue.vy,
        isKicking: this.playerBlue.isKicking,
        isSuperShot: this.playerBlue.isSuperShot,
      },
      playerRed2: this.playerRed2 ? {
        x: this.playerRed2.x,
        y: this.playerRed2.y,
        vx: this.playerRed2.vx,
        vy: this.playerRed2.vy,
        isKicking: this.playerRed2.isKicking,
        isSuperShot: this.playerRed2.isSuperShot,
      } : undefined,
      playerBlue2: this.playerBlue2 ? {
        x: this.playerBlue2.x,
        y: this.playerBlue2.y,
        vx: this.playerBlue2.vx,
        vy: this.playerBlue2.vy,
        isKicking: this.playerBlue2.isKicking,
        isSuperShot: this.playerBlue2.isSuperShot,
      } : undefined,
      extraPlayers: extras.length > 0 ? extras.map((p) => ({
        x: p.x,
        y: p.y,
        vx: p.vx,
        vy: p.vy,
        isKicking: p.isKicking,
        isSuperShot: p.isSuperShot,
      })) : undefined,
    });

    if (this.frameBuffer.length > 240) {
      this.frameBuffer.shift();
    }
  }

  // Replay playback loop
  private replayAccumulator = 0;
  private updateReplay(dt: number) {
    if (!this.isReplayPlaying || this.activeReplayIndex < 0 || this.activeReplayIndex >= this.goalReplays.length) {
      return;
    }

    const replay = this.goalReplays[this.activeReplayIndex];
    if (!replay || replay.frames.length === 0) return;

    this.replayAccumulator += dt * this.replaySpeed * 60;
    while (this.replayAccumulator >= 1) {
      this.replayAccumulator -= 1;
      this.activeReplayFrame++;
      if (this.activeReplayFrame >= replay.frames.length) {
        // Loop replay
        this.activeReplayFrame = 0;
      }
    }

    // Apply frame state to entities for renderer
    const frame = replay.frames[this.activeReplayFrame];
    if (frame) {
      this.ball.x = frame.ball.x;
      this.ball.y = frame.ball.y;
      this.ball.vx = frame.ball.vx;
      this.ball.vy = frame.ball.vy;
      this.ball.rotation = frame.ball.rotation;
      this.ball.spin = frame.ball.spin || 0;
      this.ball.isSuperShot = !!frame.ball.isSuperShot;

      this.playerRed.x = frame.playerRed.x;
      this.playerRed.y = frame.playerRed.y;
      this.playerRed.vx = frame.playerRed.vx;
      this.playerRed.vy = frame.playerRed.vy;
      this.playerRed.isKicking = frame.playerRed.isKicking;
      this.playerRed.isSuperShot = !!frame.playerRed.isSuperShot;

      this.playerBlue.x = frame.playerBlue.x;
      this.playerBlue.y = frame.playerBlue.y;
      this.playerBlue.vx = frame.playerBlue.vx;
      this.playerBlue.vy = frame.playerBlue.vy;
      this.playerBlue.isKicking = frame.playerBlue.isKicking;
      this.playerBlue.isSuperShot = !!frame.playerBlue.isSuperShot;

      if (this.playerRed2 && frame.playerRed2) {
        this.playerRed2.x = frame.playerRed2.x;
        this.playerRed2.y = frame.playerRed2.y;
        this.playerRed2.vx = frame.playerRed2.vx;
        this.playerRed2.vy = frame.playerRed2.vy;
        this.playerRed2.isKicking = frame.playerRed2.isKicking;
        this.playerRed2.isSuperShot = !!frame.playerRed2.isSuperShot;
      }

      if (this.playerBlue2 && frame.playerBlue2) {
        this.playerBlue2.x = frame.playerBlue2.x;
        this.playerBlue2.y = frame.playerBlue2.y;
        this.playerBlue2.vx = frame.playerBlue2.vx;
        this.playerBlue2.vy = frame.playerBlue2.vy;
        this.playerBlue2.isKicking = frame.playerBlue2.isKicking;
        this.playerBlue2.isSuperShot = !!frame.playerBlue2.isSuperShot;
      }

      if (frame.extraPlayers) {
        const extras = [...this.redPlayers.slice(2), ...this.bluePlayers.slice(2)];
        extras.forEach((p, idx) => {
          const snap = frame.extraPlayers?.[idx];
          if (snap) {
            p.x = snap.x;
            p.y = snap.y;
            p.vx = snap.vx;
            p.vy = snap.vy;
            p.isKicking = snap.isKicking;
            p.isSuperShot = !!snap.isSuperShot;
          }
        });
      }
    }
  }

  public setReplayFrame(index: number) {
    if (this.activeReplayIndex < 0 || this.activeReplayIndex >= this.goalReplays.length) return;
    const replay = this.goalReplays[this.activeReplayIndex];
    if (!replay) return;
    this.activeReplayFrame = Math.max(0, Math.min(replay.frames.length - 1, index));
  }

  public selectReplay(index: number) {
    if (index >= 0 && index < this.goalReplays.length) {
      this.activeReplayIndex = index;
      this.activeReplayFrame = 0;
      this.isReplayPlaying = true;
    }
  }

  private handleInputs(dt: number) {
    const kb = this.keyboard;

    // Online Room Mode (Host runs physics for local player + all remote players 1v1..4v4)
    if (this.settings.mode === 'online_room') {
      const activePlayers = this.getActivePlayers();
      const localId = this.settings.localOnlinePlayerId;
      const localPlayer =
        (localId ? activePlayers.find((p) => p.onlineId === localId) : undefined) || this.playerRed;

      // Host's own player controls (WASD + Arrows + Space/P + Touch)
      if (localPlayer) {
        let dx = 0;
        let dy = 0;
        if (kb.isDown('KeyW') || kb.isDown('ArrowUp') || kb.isDown('Numpad8')) dy -= 1;
        if (kb.isDown('KeyS') || kb.isDown('ArrowDown') || kb.isDown('Numpad5')) dy += 1;
        if (kb.isDown('KeyA') || kb.isDown('ArrowLeft') || kb.isDown('Numpad4')) dx -= 1;
        if (kb.isDown('KeyD') || kb.isDown('ArrowRight') || kb.isDown('Numpad6')) dx += 1;

        const touch = localPlayer.id === 'red' ? this.touchRed : this.touchBlue;
        if (touch.x !== 0 || touch.y !== 0) {
          dx = touch.x;
          dy = touch.y;
        }

        this.applyPlayerMovement(localPlayer, dx, dy, dt);

        const kickPressed = kb.isJustPressed('Space') || kb.isJustPressed('KeyP');
        if (kickPressed) {
          this.registerKickTap(localPlayer);
        }
        const kickHeld = kb.isDown('Space') || kb.isDown('KeyP') || touch.kick;
        if ((kickPressed || kickHeld) && localPlayer.kickCooldown <= 0) {
          this.attemptKick(localPlayer, dx, dy);
        }
      }

      // Remote peer players
      for (const p of activePlayers) {
        if (p === localPlayer) continue;
        const inp = p.onlineId ? this.remoteOnlineInputs.get(p.onlineId) : undefined;
        const rdx = inp?.dx || 0;
        const rdy = inp?.dy || 0;
        this.applyPlayerMovement(p, rdx, rdy, dt);

        if (inp) {
          if (inp.isSuper && !p.isSuperShot) {
            p.isSuperShot = true;
            p.superShotActiveTimer = 0.9;
          }
          if (inp.kick && !inp.prevKick) {
            this.registerKickTap(p);
          }
          if (inp.kick && p.kickCooldown <= 0) {
            this.attemptKick(p, rdx, rdy);
          }
          inp.prevKick = inp.kick;
        }
      }
      return;
    }

    // Red 1 (Player 1 on single PC / Host): strictly WASD and Space
    if (!this.playerRed.isAi) {
      const isSoloUser = this.settings.mode === '1player_vs_ai' && this.settings.userTeam === 'red';

      let dx = 0;
      let dy = 0;
      if (kb.isDown('KeyW')) dy -= 1;
      if (kb.isDown('KeyS')) dy += 1;
      if (kb.isDown('KeyA')) dx -= 1;
      if (kb.isDown('KeyD')) dx += 1;

      // In Solo AI mode, also allow Arrow keys for Red if player prefers them
      if (isSoloUser) {
        if (kb.isDown('ArrowUp') || kb.isDown('Numpad8')) dy -= 1;
        if (kb.isDown('ArrowDown') || kb.isDown('Numpad5')) dy += 1;
        if (kb.isDown('ArrowLeft') || kb.isDown('Numpad4')) dx -= 1;
        if (kb.isDown('ArrowRight') || kb.isDown('Numpad6')) dx += 1;
      }

      // Touch fallback for Red
      if (this.touchRed.x !== 0 || this.touchRed.y !== 0) {
        dx = this.touchRed.x;
        dy = this.touchRed.y;
      }

      this.applyPlayerMovement(this.playerRed, dx, dy, dt);

      // Red Kick: Space (or KeyP in solo mode) — completely independent from movement keys
      const redKickPressed = kb.isJustPressed('Space') || (isSoloUser && kb.isJustPressed('KeyP'));
      if (redKickPressed) {
        this.registerKickTap(this.playerRed);
      }
      const redKickHeld = kb.isDown('Space') || (isSoloUser && kb.isDown('KeyP')) || this.touchRed.kick;
      if ((redKickPressed || redKickHeld) && this.playerRed.kickCooldown <= 0) {
        this.attemptKick(this.playerRed, dx, dy);
      }
    }

    // Red 2 (Player 2 on same PC when playing 2v1 or 2v2 on host/local): strictly Arrow keys + KeyP
    if (this.playerRed2 && !this.playerRed2.isAi) {
      let dx = 0;
      let dy = 0;
      if (kb.isDown('ArrowUp') || kb.isDown('Numpad8') || kb.isDown('KeyI')) dy -= 1;
      if (kb.isDown('ArrowDown') || kb.isDown('Numpad5') || kb.isDown('Numpad2') || kb.isDown('KeyK')) dy += 1;
      if (kb.isDown('ArrowLeft') || kb.isDown('Numpad4') || kb.isDown('KeyJ')) dx -= 1;
      if (kb.isDown('ArrowRight') || kb.isDown('Numpad6') || kb.isDown('KeyL')) dx += 1;

      this.applyPlayerMovement(this.playerRed2, dx, dy, dt);

      const red2KickPressed = kb.isJustPressed('KeyP');
      if (red2KickPressed) {
        this.registerKickTap(this.playerRed2);
      }
      const red2KickHeld = kb.isDown('KeyP');
      if ((red2KickPressed || red2KickHeld) && this.playerRed2.kickCooldown <= 0) {
        this.attemptKick(this.playerRed2, dx, dy);
      }
    }

    // Blue 1 (Away): If human
    if (!this.playerBlue.isAi) {
      const isSoloUser = this.settings.mode === '1player_vs_ai' && this.settings.userTeam === 'blue';
      const isBlueLocalP2 = !this.playerRed2 && this.settings.mode === '2player';

      let dx = 0;
      let dy = 0;

      if (isSoloUser) {
        // Solo player controlling Blue can use either WASD or Arrows!
        if (kb.isDown('KeyW') || kb.isDown('ArrowUp') || kb.isDown('Numpad8')) dy -= 1;
        if (kb.isDown('KeyS') || kb.isDown('ArrowDown') || kb.isDown('Numpad5')) dy += 1;
        if (kb.isDown('KeyA') || kb.isDown('ArrowLeft') || kb.isDown('Numpad4')) dx -= 1;
        if (kb.isDown('KeyD') || kb.isDown('ArrowRight') || kb.isDown('Numpad6')) dx += 1;
      } else if (isBlueLocalP2) {
        if (kb.isDown('ArrowUp') || kb.isDown('Numpad8') || kb.isDown('KeyI')) dy -= 1;
        if (kb.isDown('ArrowDown') || kb.isDown('Numpad5') || kb.isDown('Numpad2') || kb.isDown('KeyK')) dy += 1;
        if (kb.isDown('ArrowLeft') || kb.isDown('Numpad4') || kb.isDown('KeyJ')) dx -= 1;
        if (kb.isDown('ArrowRight') || kb.isDown('Numpad6') || kb.isDown('KeyL')) dx += 1;
      }

      // Touch / Remote fallback for Blue
      if (this.touchBlue.x !== 0 || this.touchBlue.y !== 0) {
        dx = this.touchBlue.x;
        dy = this.touchBlue.y;
      }

      this.applyPlayerMovement(this.playerBlue, dx, dy, dt);

      // Blue Kick — completely independent from movement keys
      const blueKickPressed = isSoloUser
        ? (kb.isJustPressed('Space') || kb.isJustPressed('KeyP'))
        : (isBlueLocalP2 && kb.isJustPressed('KeyP'));

      const blueKickHeld = isSoloUser
        ? (kb.isDown('Space') || kb.isDown('KeyP') || this.touchBlue.kick)
        : ((isBlueLocalP2 && kb.isDown('KeyP')) || this.touchBlue.kick);

      if (blueKickPressed) {
        this.registerKickTap(this.playerBlue);
      }
      if ((blueKickPressed || blueKickHeld) && this.playerBlue.kickCooldown <= 0) {
        this.attemptKick(this.playerBlue, dx, dy);
      }
    }
  }

  // Triple-Tap Super Shot Handler
  public registerKickTap(player: Player) {
    const now = performance.now();
    // Keep taps from the last 700ms
    player.tapTimestamps = player.tapTimestamps.filter((t) => now - t < 700);
    player.tapTimestamps.push(now);

    if (player.tapTimestamps.length >= 3) {
      // 3 Kez üst üste basıldı: SÜPER ŞUT AKTİF!
      player.tapTimestamps = [];
      player.isSuperShot = true;
      player.superShotActiveTimer = 0.9; // remains charged for 0.9s

      soundManager.playSuperShot();
      this.cameraShake = Math.max(this.cameraShake, 10);
      this.spawnSuperChargeSparks(player.x, player.y, player.color);
      this.onSuperShotTriggered?.(player.id);
    }
  }

  public triggerTouchKick(team: TeamId) {
    let player = team === 'red' ? this.playerRed : this.playerBlue;
    if (this.settings.mode === 'online_room' && this.settings.localOnlinePlayerId) {
      const found = this.getActivePlayers().find((p) => p.onlineId === this.settings.localOnlinePlayerId);
      if (found) player = found;
    }
    this.registerKickTap(player);
    const touch = team === 'red' ? this.touchRed : this.touchBlue;
    touch.kick = true;
    if (player.kickCooldown <= 0) {
      this.attemptKick(player, touch.x, touch.y);
    }
  }

  public releaseTouchKick(team: TeamId) {
    if (team === 'red') {
      this.touchRed.kick = false;
    } else {
      this.touchBlue.kick = false;
    }
  }

  public resetTouchInputs() {
    this.touchRed.x = 0;
    this.touchRed.y = 0;
    this.touchRed.kick = false;
    this.touchBlue.x = 0;
    this.touchBlue.y = 0;
    this.touchBlue.kick = false;
  }

  public applyPlayerMovement(player: Player, dx: number, dy: number, dt: number) {
    const isOlympic = this.settings.stadiumType === 'olympic';
    const isGrand = this.settings.stadiumType === 'grand_stadium';
    const isGreenTurf = (this.settings.pitchColor || 'green') === 'green';
    const speedMult = this.settings.playerSpeedMultiplier || 1;
    const massFactor = 1 / Math.sqrt(player.mass || 1);

    // Physical inertia & acceleration tuned to feel weighty yet crisp:
    // Natural grass offers stronger cleat grip; black arena turf glides slightly faster.
    const turfGrip = isGreenTurf ? 1.06 : 0.94;
    const baseAccel = (isOlympic ? 3400 : isGrand ? 2550 : 1850) * speedMult * turfGrip * massFactor;
    const MAX_SPEED = (isOlympic ? 620 : isGrand ? 435 : 330) * speedMult;

    if (dx !== 0 || dy !== 0) {
      const len = Math.hypot(dx, dy);
      const ndx = dx / len;
      const ndy = dy / len;

      const curSpeed = Math.hypot(player.vx, player.vy);
      let effectiveAccel = baseAccel;

      // Realistic counter-steering inertia: when cutting against current momentum,
      // cleats dig in with progressive braking traction + brief momentum slide (no instant velocity snap!)
      if (curSpeed > 40) {
        const align = (player.vx * ndx + player.vy * ndy) / curSpeed;
        if (align < -0.2) {
          // Strong cleat braking traction without erasing momentum in 1 frame
          effectiveAccel *= 1.48 * turfGrip;
          if (curSpeed > MAX_SPEED * 0.55 && Math.random() < 0.42) {
            this.spawnGrassParticle(player.x, player.y + player.radius * 0.65);
          }
        }
      }

      player.vx += ndx * effectiveAccel * dt;
      player.vy += ndy * effectiveAccel * dt;

      // Soft physical speed cap (smooth bleed above MAX_SPEED rather than hard clipping)
      const newSpeed = Math.hypot(player.vx, player.vy);
      if (newSpeed > MAX_SPEED) {
        const bleed = 1 - Math.min(1, dt * 10);
        const clampedSpeed = MAX_SPEED + (newSpeed - MAX_SPEED) * bleed;
        player.vx = (player.vx / newSpeed) * clampedSpeed;
        player.vy = (player.vy / newSpeed) * clampedSpeed;
      }

      // Gentle turf particles while sprinting
      if (newSpeed > MAX_SPEED * 0.52 && Math.random() < 0.2) {
        this.spawnGrassParticle(player.x, player.y + player.radius * 0.6);
      }
    }
  }

  public attemptKick(player: Player, inputDx = 0, inputDy = 0) {
    player.kickCooldown = 0.22; // Quick, responsive cooldown
    player.isKicking = true;

    // Check distance to ball
    const dist = Math.hypot(this.ball.x - player.x, this.ball.y - player.y);
    const kickRange = player.radius + this.ball.radius + 18;

    if (dist <= kickRange) {
      // Opponents cannot kick the ball while a set piece belongs to the other team
      if (this.setPiece.active && player.id !== this.setPiece.team) {
        return;
      }

      // If taking a set piece, put ball back into live play!
      const wasSetPiece = this.setPiece.active;
      if (wasSetPiece) {
        this.clearSetPiece();
      }

      // Calculate unit direction from player to ball
      let dirX = (this.ball.x - player.x) / (dist || 1);
      let dirY = (this.ball.y - player.y) / (dist || 1);

      // Blend directional input so simultaneous WASD/Arrow + Shoot steers the shot responsively
      const inputLen = Math.hypot(inputDx, inputDy);
      if (inputLen > 0.01) {
        const idx = inputDx / inputLen;
        const idy = inputDy / inputLen;
        if (dirX * idx + dirY * idy > -0.25) {
          dirX = dirX * 0.74 + idx * 0.26;
          dirY = dirY * 0.74 + idy * 0.26;
          const n = Math.hypot(dirX, dirY) || 1;
          dirX /= n;
          dirY /= n;
        }
      }

      const pitch = this.pitchConfig;
      const margin = this.pitchMargin;

      // On corner or throw-in, nudge kick cleanly inward toward the pitch/goal area
      if (wasSetPiece) {
        const pitchCenterX = pitch.width / 2;
        const pitchCenterY = pitch.height / 2;
        const intoX = pitchCenterX - this.ball.x;
        const intoY = pitchCenterY - this.ball.y;
        const intoDist = Math.hypot(intoX, intoY) || 1;
        if (dirX * intoX + dirY * intoY < 0.1) {
          dirX = dirX * 0.4 + (intoX / intoDist) * 0.6;
          dirY = dirY * 0.4 + (intoY / intoDist) * 0.6;
          const n = Math.hypot(dirX, dirY) || 1;
          dirX /= n;
          dirY /= n;
        }
      }

      // Very light target assist when kicking forward (leaves genuine room for curve & corner aiming)
      const targetGoalX = player.id === 'red' ? pitch.width - margin.x : margin.x;
      const targetGoalY = pitch.height / 2;
      const toGoalX = targetGoalX - this.ball.x;
      const toGoalY = targetGoalY - this.ball.y;
      const toGoalDist = Math.hypot(toGoalX, toGoalY) || 1;

      if ((player.id === 'red' && dirX > 0.15) || (player.id === 'blue' && dirX < -0.15)) {
        dirX = dirX * 0.90 + (toGoalX / toGoalDist) * 0.10;
        dirY = dirY * 0.90 + (toGoalY / toGoalDist) * 0.10;
        const norm = Math.hypot(dirX, dirY) || 1;
        dirX /= norm;
        dirY /= norm;
      }

      // -------------------------------------------------------------
      // FALSO & KAVİS MEKANİĞİ (BALL SPIN / ANGULAR VELOCITY)
      // Adjustable by user: 'high' (Çok), 'normal' (Normal), 'none' (Falsosuz)
      // -------------------------------------------------------------
      const spinSetting = this.settings.spinLevel || 'normal';
      const isOlympic = this.settings.stadiumType === 'olympic';
      const isGrand = this.settings.stadiumType === 'grand_stadium';
      const isSuper = player.isSuperShot;

      if (spinSetting === 'none') {
        this.ball.spin = 0;
      } else {
        const tangentX = -dirY;
        const tangentY = dirX;
        const lateralPlayerVel = player.vx * tangentX + player.vy * tangentY;
        const lateralInput = inputLen > 0.01 ? (inputDx / inputLen) * tangentX + (inputDy / inputLen) * tangentY : 0;

        const speedNormRef = (isOlympic ? 540 : isGrand ? 390 : 300) * (this.settings.playerSpeedMultiplier || 1);
        const spinMult = spinSetting === 'high' ? 1.85 : 1.0;
        const maxSpin = spinSetting === 'high' ? 32 : 19;

        let computedSpin = ((lateralPlayerVel / speedNormRef) * 12.5 + lateralInput * 5.2) * spinMult;
        if (isSuper) computedSpin *= 1.25;
        this.ball.spin = Math.max(-maxSpin, Math.min(maxSpin, this.ball.spin * 0.25 + computedSpin));
      }

      // 3 KERE BASILDIĞINDA: SÜPER ŞUT 2X HIZ (Hem normal hem süper şut şiddeti yarıya düşürüldü)
      const basePower = isOlympic ? 825 : isGrand ? 610 : 430;
      const KICK_POWER = isSuper ? basePower * 2.0 : basePower; // 2X SPEED!

      this.ball.vx = dirX * KICK_POWER + player.vx * 0.32;
      this.ball.vy = dirY * KICK_POWER + player.vy * 0.32;
      this.ball.lastTouch = player.id;
      this.ball.isSuperShot = isSuper;

      // Slight physical recoil from striking a heavy football cleanly
      player.vx -= dirX * 22;
      player.vy -= dirY * 22;

      // Stats
      player.shots++;
      if ((player.id === 'red' && dirX > 0.4) || (player.id === 'blue' && dirX < -0.4)) {
        player.shotsOnTarget++;
      }

      // Audio & Juice
      if (isSuper) {
        soundManager.playSuperShot();
        this.cameraShake = Math.max(this.cameraShake, 22);
        this.spawnSuperShotExplosion(this.ball.x, this.ball.y, player.color);
        player.isSuperShot = false; // consume super shot
        player.superShotActiveTimer = 0;
      } else {
        soundManager.playKick(1.2);
        this.cameraShake = Math.max(this.cameraShake, 4);
        this.spawnKickParticles(this.ball.x, this.ball.y, player.color);
      }
    } else {
      // Whiff kick / mini dash along movement direction
      soundManager.playKick(0.3);
      const moveSpeed = Math.hypot(player.vx, player.vy);
      if (moveSpeed > 50) {
        player.vx *= 1.18;
        player.vy *= 1.18;
      } else if (inputDx !== 0 || inputDy !== 0) {
        const len = Math.hypot(inputDx, inputDy) || 1;
        player.vx += (inputDx / len) * 90;
        player.vy += (inputDy / len) * 90;
      }
    }
  }

  private updatePlayerPhysics(player: Player, dt: number) {
    // Realistic momentum glide & turf-dependent rolling friction
    const isGreenTurf = (this.settings.pitchColor || 'green') === 'green';
    // Lower factor = stops slightly faster on grass; higher factor = smoother arena slide on black turf
    const FRICTION = isGreenTurf ? 0.922 : 0.942;
    const frictionFactor = Math.pow(FRICTION, dt * 60);
    player.vx *= frictionFactor;
    player.vy *= frictionFactor;

    const speed = Math.hypot(player.vx, player.vy);
    if (speed < 3.5) {
      player.vx = 0;
      player.vy = 0;
    }

    // Position update
    player.x += player.vx * dt;
    player.y += player.vy * dt;

    // Cooldown update
    if (player.kickCooldown > 0) {
      player.kickCooldown = Math.max(0, player.kickCooldown - dt);
      if (player.kickCooldown <= 0) {
        player.isKicking = false;
      }
    }

    // Keep players inside pitch boundary & allow entering/exiting both goal nets smoothly
    const pitch = this.pitchConfig;
    const margin = this.pitchMargin;
    const isSetPieceTaker =
      this.setPiece.active &&
      player.id === this.setPiece.team &&
      this.setPiece.type !== 'goal_kick';
    const apron = isSetPieceTaker ? player.radius * 2 + this.ball.radius + 36 : 0;
    const pitchLeft = margin.x - apron;
    const pitchRight = pitch.width - margin.x + apron;
    const pitchTop = margin.y - apron;
    const pitchBottom = pitch.height - margin.y + apron;

    const centerY = pitch.height / 2;
    const goalHalf = pitch.goalWidth / 2;
    const goalTop = centerY - goalHalf;
    const goalBottom = centerY + goalHalf;
    const goalDepth = pitch.goalDepth;
    const postR = pitch.postRadius;

    // Smooth circular collisions with all 4 goalposts
    const posts = [
      { x: margin.x, y: goalTop },
      { x: margin.x, y: goalBottom },
      { x: pitch.width - margin.x, y: goalTop },
      { x: pitch.width - margin.x, y: goalBottom },
    ];
    for (const post of posts) {
      const pdx = player.x - post.x;
      const pdy = player.y - post.y;
      const pDist = Math.hypot(pdx, pdy);
      const minPostDist = player.radius + postR;
      if (pDist < minPostDist && pDist > 0.0001) {
        const pnx = pdx / pDist;
        const pny = pdy / pDist;
        const overlap = minPostDist - pDist;
        player.x += pnx * overlap;
        player.y += pny * overlap;
        const dot = player.vx * pnx + player.vy * pny;
        if (dot < 0) {
          player.vx -= pnx * dot;
          player.vy -= pny * dot;
        }
      }
    }

    // Allow entering & exiting the goal boxes when aligned with the goal mouth
    const inGoalMouthY = player.y > goalTop && player.y < goalBottom;
    const minXLimit = inGoalMouthY ? Math.min(pitchLeft, margin.x - goalDepth) : pitchLeft;
    const maxXLimit = inGoalMouthY ? Math.max(pitchRight, pitch.width - margin.x + goalDepth) : pitchRight;

    const smoothStep = Math.max(10, 420 * dt);
    const applySmoothClamp = !isSetPieceTaker && this.outOfBoundsGraceTimer > 0;

    if (player.x - player.radius < minXLimit) {
      const targetX = minXLimit + player.radius;
      const diff = targetX - player.x;
      player.x = applySmoothClamp && diff > smoothStep ? player.x + smoothStep : targetX;
      if (player.vx < 0) player.vx = 0;
    }
    if (player.x + player.radius > maxXLimit) {
      const targetX = maxXLimit - player.radius;
      const diff = player.x - targetX;
      player.x = applySmoothClamp && diff > smoothStep ? player.x - smoothStep : targetX;
      if (player.vx > 0) player.vx = 0;
    }

    // Inside the goal box, constrain vertically to the goal net top/bottom; otherwise to touchlines
    const insideGoalX = player.x < margin.x || player.x > pitch.width - margin.x;
    const minYLimit = insideGoalX && !isSetPieceTaker ? goalTop : pitchTop;
    const maxYLimit = insideGoalX && !isSetPieceTaker ? goalBottom : pitchBottom;

    if (player.y - player.radius < minYLimit) {
      const targetY = minYLimit + player.radius;
      const diff = targetY - player.y;
      player.y = applySmoothClamp && diff > smoothStep ? player.y + smoothStep : targetY;
      if (player.vy < 0) player.vy = 0;
    }
    if (player.y + player.radius > maxYLimit) {
      const targetY = maxYLimit - player.radius;
      const diff = player.y - targetY;
      player.y = applySmoothClamp && diff > smoothStep ? player.y - smoothStep : targetY;
      if (player.vy > 0) player.vy = 0;
    }

    // Set-piece barrier: keep opposing players outside barrierRadius until ball is played
    if (this.setPiece.active && player.id !== this.setPiece.team) {
      const bdx = player.x - this.setPiece.spotX;
      const bdy = player.y - this.setPiece.spotY;
      const bDist = Math.hypot(bdx, bdy);
      const minBarrier = this.setPiece.barrierRadius;
      if (bDist < minBarrier && bDist > 0.001) {
        const bnx = bdx / bDist;
        const bny = bdy / bDist;
        player.x = this.setPiece.spotX + bnx * minBarrier;
        player.y = this.setPiece.spotY + bny * minBarrier;
        const dot = player.vx * bnx + player.vy * bny;
        if (dot < 0) {
          player.vx -= bnx * dot;
          player.vy -= bny * dot;
        }
      }
    }
  }

  private resolveDiscCollision(p1: Player, p2: Player) {
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const dist = Math.hypot(dx, dy);
    const minDist = p1.radius + p2.radius;

    if (dist < minDist && dist > 0.001) {
      const nx = dx / dist;
      const ny = dy / dist;
      const overlap = minDist - dist;

      const m1 = p1.mass || 1;
      const m2 = p2.mass || 1;
      const invM1 = 1 / m1;
      const invM2 = 1 / m2;
      const totalInvMass = invM1 + invM2;

      // Mass-weighted separation for authentic physical presence
      const sepFactor = 1.04;
      p1.x -= nx * overlap * (invM1 / totalInvMass) * sepFactor;
      p1.y -= ny * overlap * (invM1 / totalInvMass) * sepFactor;
      p2.x += nx * overlap * (invM2 / totalInvMass) * sepFactor;
      p2.y += ny * overlap * (invM2 / totalInvMass) * sepFactor;

      // Relative velocity: velocity of p2 relative to p1
      const rvx = p2.vx - p1.vx;
      const rvy = p2.vy - p1.vy;

      // Normal velocity component (negative means moving towards each other)
      const velAlongNormal = rvx * nx + rvy * ny;

      // CRITICAL: ONLY apply impulse if discs are moving TOWARDS each other!
      if (velAlongNormal < 0) {
        // Shoulder-to-shoulder physical challenge: higher-momentum player pushes through smoothly
        const RESTITUTION = 0.44;
        const impulse = -(1 + RESTITUTION) * velAlongNormal / totalInvMass;

        p1.vx -= nx * impulse * invM1;
        p1.vy -= ny * impulse * invM1;
        p2.vx += nx * impulse * invM2;
        p2.vy += ny * impulse * invM2;

        // Tangential shoulder rub friction (omuz omuza mücadele direnci)
        const tx = -ny;
        const ty = nx;
        const velAlongTangent = rvx * tx + rvy * ty;
        const SHOULDER_FRICTION = 0.14;
        const tangentImpulse = -velAlongTangent * SHOULDER_FRICTION / totalInvMass;
        p1.vx -= tx * tangentImpulse * invM1;
        p1.vy -= ty * tangentImpulse * invM1;
        p2.vx += tx * tangentImpulse * invM2;
        p2.vy += ty * tangentImpulse * invM2;

        const impactIntensity = Math.abs(velAlongNormal);
        if (impactIntensity > 120) {
          soundManager.playBounce();
          this.spawnSparks((p1.x + p2.x) / 2, (p1.y + p2.y) / 2, impactIntensity > 340 ? 7 : 3);
        }
        if (impactIntensity > 380) {
          this.cameraShake = Math.max(this.cameraShake, Math.min(7, impactIntensity / 90));
        }
      }
    }
  }

  private resolvePlayerPlayerCollision() {
    const players = this.getActivePlayers();
    for (let i = 0; i < players.length; i++) {
      for (let j = i + 1; j < players.length; j++) {
        this.resolveDiscCollision(players[i], players[j]);
      }
    }
  }

  private clearSetPiece() {
    if (!this.setPiece.active) return;
    this.setPiece.active = false;
    this.outOfBoundsGraceTimer = 0.75;
    this.onSetPieceChange?.({ ...this.setPiece });
  }

  private triggerSetPiece(type: SetPieceType, team: TeamId, spotX: number, spotY: number) {
    const pitch = this.pitchConfig;
    const margin = this.pitchMargin;
    const centerY = pitch.height / 2;
    const isOlympic = this.settings.stadiumType === 'olympic';
    const isGrand = this.settings.stadiumType === 'grand_stadium';
    const barrierRadius = isOlympic ? 260 : isGrand ? 165 : 115;

    if (type === 'corner') {
      if (team === 'red') this.redCorners++;
      else this.blueCorners++;
    } else if (type === 'throw_in') {
      if (team === 'red') this.redThrowIns++;
      else this.blueThrowIns++;
    }

    this.ball.x = spotX;
    this.ball.y = spotY;
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.spin = 0;
    this.ball.isSuperShot = false;
    this.ball.speedTrail = [];

    this.setPiece = {
      active: true,
      type,
      team,
      spotX,
      spotY,
      timer: 5.5,
      barrierRadius,
    };

    soundManager.playWhistle(false);
    this.onSetPieceChange?.({ ...this.setPiece });

    // Position nearest teammate cleanly OUTSIDE the pitch line/corner facing into the field
    const teamPlayers = team === 'red' ? this.redPlayers : this.bluePlayers;
    const taker =
      teamPlayers.reduce((best, curr) => {
        const dBest = Math.hypot(best.x - spotX, best.y - spotY);
        const dCurr = Math.hypot(curr.x - spotX, curr.y - spotY);
        return dCurr < dBest ? curr : best;
      }, teamPlayers[0]) || (team === 'red' ? this.playerRed : this.playerBlue);
    const offset = taker.radius + this.ball.radius + 6;

    if (type === 'throw_in') {
      const isTop = spotY <= centerY;
      taker.x = spotX;
      taker.y = isTop ? spotY - offset : spotY + offset;
    } else if (type === 'corner') {
      const isLeft = spotX <= pitch.width / 2;
      const isTop = spotY <= centerY;
      taker.x = spotX + (isLeft ? -offset * 0.72 : offset * 0.72);
      taker.y = spotY + (isTop ? -offset * 0.72 : offset * 0.72);
    } else {
      // Goal kick (Aut)
      const isLeft = spotX < pitch.width / 2;
      taker.x = Math.max(margin.x + taker.radius, Math.min(pitch.width - margin.x - taker.radius, spotX + (isLeft ? -offset : offset)));
      taker.y = spotY;
    }
    taker.vx = 0;
    taker.vy = 0;

    // Push opposing players respectfully outside barrierRadius
    for (const p of this.getActivePlayers()) {
      if (p.id !== team) {
        const dx = p.x - spotX;
        const dy = p.y - spotY;
        const dist = Math.hypot(dx, dy);
        if (dist < barrierRadius + 20) {
          const nx = dist > 0.001 ? dx / dist : (team === 'red' ? 1 : -1);
          const ny = dist > 0.001 ? dy / dist : 0;
          p.x = Math.max(margin.x + p.radius, Math.min(pitch.width - margin.x - p.radius, spotX + nx * (barrierRadius + 24)));
          p.y = Math.max(margin.y + p.radius, Math.min(pitch.height - margin.y - p.radius, spotY + ny * (barrierRadius + 24)));
          p.vx = 0;
          p.vy = 0;
        }
      }
    }
  }

  private updateBallPhysics(dt: number) {
    const isGreenTurf = (this.settings.pitchColor || 'green') === 'green';
    const spinSetting = this.settings.spinLevel || 'normal';
    let ballSpeed = Math.hypot(this.ball.vx, this.ball.vy);

    if (spinSetting === 'none') {
      this.ball.spin = 0;
    }

    // -------------------------------------------------------------
    // 1. MAGNUS FORCE (Falso / Kavis):
    // Spin creates perpendicular aerodynamic acceleration proportional to spin * speed!
    // -------------------------------------------------------------
    if (spinSetting !== 'none' && ballSpeed > 55 && Math.abs(this.ball.spin) > 0.15) {
      const perpX = -this.ball.vy / ballSpeed;
      const perpY = this.ball.vx / ballSpeed;
      const MAGNUS_COEFF = spinSetting === 'high' ? 0.132 : 0.088;
      const magnusAccel = this.ball.spin * ballSpeed * MAGNUS_COEFF;
      this.ball.vx += perpX * magnusAccel * dt;
      this.ball.vy += perpY * magnusAccel * dt;
      ballSpeed = Math.hypot(this.ball.vx, this.ball.vy);
    }

    // -------------------------------------------------------------
    // 2. TURF-AWARE DAMPING & ROLLING DRAG
    // -------------------------------------------------------------
    const isShotSpeed = ballSpeed > 260;
    const BALL_DAMPING = isGreenTurf
      ? (isShotSpeed ? 0.986 : 0.973)
      : (isShotSpeed ? 0.991 : 0.981);
    const dampingFactor = Math.pow(BALL_DAMPING, dt * 60);
    this.ball.vx *= dampingFactor;
    this.ball.vy *= dampingFactor;

    // Gentle linear grass rolling drag
    if (ballSpeed > 0.01) {
      const LINEAR_DRAG = isGreenTurf ? (isShotSpeed ? 13 : 18) : (isShotSpeed ? 9 : 12);
      const speedDrop = Math.min(ballSpeed, LINEAR_DRAG * dt);
      const scale = (ballSpeed - speedDrop) / ballSpeed;
      this.ball.vx *= scale;
      this.ball.vy *= scale;
    }

    // Spin decay: slows gradually while soaring fast, decays faster on grass roll
    const spinDecayRate = spinSetting === 'high' ? (isShotSpeed ? 0.992 : 0.968) : (isShotSpeed ? 0.988 : 0.958);
    const spinDecay = Math.pow(spinDecayRate, dt * 60);
    this.ball.spin *= spinDecay;
    if (Math.abs(this.ball.spin) < 0.08) {
      this.ball.spin = 0;
    }

    const updatedSpeed = Math.hypot(this.ball.vx, this.ball.vy);
    if (updatedSpeed < 4) {
      this.ball.vx = 0;
      this.ball.vy = 0;
      this.ball.spin = 0;
    }

    // Position
    this.ball.x += this.ball.vx * dt;
    this.ball.y += this.ball.vy * dt;

    // Visual rotation combines forward rolling + angular spin
    this.ball.rotation += (updatedSpeed * dt) / this.ball.radius + this.ball.spin * dt * 1.15;

    // Clear super shot flag once ball slows down below threshold
    if (this.ball.isSuperShot && updatedSpeed < 220) {
      this.ball.isSuperShot = false;
    }

    this.updateBallVisualTrail();
  }

  public updateBallVisualTrail() {
    const updatedSpeed = Math.hypot(this.ball.vx, this.ball.vy);
    // Speed trail for fast shots, curved spin shots & super shots
    if (updatedSpeed > 220 || Math.abs(this.ball.spin) > 4.5) {
      this.ball.speedTrail.unshift({
        x: this.ball.x,
        y: this.ball.y,
        alpha: this.ball.isSuperShot ? 0.95 : Math.min(0.8, 0.45 + Math.abs(this.ball.spin) * 0.025),
        isSuper: this.ball.isSuperShot,
        spin: this.ball.spin,
      });
      const maxTrail = this.ball.isSuperShot ? 15 : Math.abs(this.ball.spin) > 4.5 ? 11 : 7;
      if (this.ball.speedTrail.length > maxTrail) {
        this.ball.speedTrail.pop();
      }
    } else if (this.ball.speedTrail.length > 0) {
      this.ball.speedTrail.pop();
    }
  }

  private resolvePlayerBallCollision(player: Player) {
    // Allow freshly kicked shots (~100ms) to clear the player cleanly without collision damping
    if (player.kickCooldown > 0.12) return;

    const dx = this.ball.x - player.x;
    const dy = this.ball.y - player.y;
    const dist = Math.hypot(dx, dy);
    const minDist = player.radius + this.ball.radius;

    if (dist < minDist && dist > 0.0001) {
      const nx = dx / dist;
      const ny = dy / dist;
      const overlap = minDist - dist;

      // Separate overlap cleanly along collision normal (no magnetic snapping)
      this.ball.x += nx * overlap * 0.88;
      this.ball.y += ny * overlap * 0.88;
      player.x -= nx * overlap * 0.12;
      player.y -= ny * overlap * 0.12;

      // If taking team touches the ball during a set piece, put it immediately into play
      let releasedSetPieceType: SetPieceType | null = null;
      let releasedSpotX = this.ball.x;
      let releasedSpotY = this.ball.y;
      if (this.setPiece.active) {
        if (player.id === this.setPiece.team) {
          releasedSetPieceType = this.setPiece.type;
          releasedSpotX = this.setPiece.spotX;
          releasedSpotY = this.setPiece.spotY;
          this.clearSetPiece();
        } else {
          return;
        }
      }

      const rvx = this.ball.vx - player.vx;
      const rvy = this.ball.vy - player.vy;
      const velAlongNormal = rvx * nx + rvy * ny;

      // Glancing tangential contact imparts gentle side-spin during dribbling / tight turns
      const spinSetting = this.settings.spinLevel || 'normal';
      if (spinSetting === 'none') {
        this.ball.spin = 0;
      } else {
        const tx = -ny;
        const ty = nx;
        const relTangentVel = (player.vx - this.ball.vx) * tx + (player.vy - this.ball.vy) * ty;
        if (Math.abs(relTangentVel) > 45) {
          const dribbleMult = spinSetting === 'high' ? 1.45 : 1.0;
          const maxDribbleSpin = spinSetting === 'high' ? 24 : 16;
          this.ball.spin = Math.max(
            -maxDribbleSpin,
            Math.min(
              maxDribbleSpin,
              this.ball.spin * 0.65 + (relTangentVel / Math.max(12, this.ball.radius)) * 0.14 * dribbleMult
            )
          );
        }
      }

      // Authentic circle-circle collision with realistic cushioned dribble restitution + mass ratio
      if (velAlongNormal < 0) {
        const RESTITUTION = 0.16;
        const invMassBall = 0.86;
        const invMassPlayer = 0.14 / (player.mass || 1);
        const impulse = -(1 + RESTITUTION) * velAlongNormal / (invMassBall + invMassPlayer);

        this.ball.vx += nx * impulse * invMassBall;
        this.ball.vy += ny * impulse * invMassBall;
        player.vx -= nx * impulse * invMassPlayer;
        player.vy -= ny * impulse * invMassPlayer;

        if (Math.abs(velAlongNormal) > 250) {
          soundManager.playBounce();
        }
      }

      // Ensure throw-ins & corners released from outside the line enter cleanly into the field
      if (releasedSetPieceType === 'throw_in' || releasedSetPieceType === 'corner') {
        const pitch = this.pitchConfig;
        if (releasedSpotY <= pitch.height / 2 && this.ball.vy < 45) {
          this.ball.vy = 65;
          this.ball.y += 2;
        } else if (releasedSpotY > pitch.height / 2 && this.ball.vy > -45) {
          this.ball.vy = -65;
          this.ball.y -= 2;
        }
        if (releasedSetPieceType === 'corner') {
          if (releasedSpotX <= pitch.width / 2 && this.ball.vx < 45) {
            this.ball.vx = 65;
            this.ball.x += 2;
          } else if (releasedSpotX > pitch.width / 2 && this.ball.vx > -45) {
            this.ball.vx = -65;
            this.ball.x -= 2;
          }
        }
      }

      this.ball.lastTouch = player.id;
    }
  }

  private resolvePitchBoundaries() {
    const pitch = this.pitchConfig;
    const margin = this.pitchMargin;
    const pitchLeft = margin.x;
    const pitchRight = pitch.width - margin.x;
    const pitchTop = margin.y;
    const pitchBottom = pitch.height - margin.y;
    const centerY = pitch.height / 2;
    const goalHalfHeight = pitch.goalWidth / 2;
    const goalTop = centerY - goalHalfHeight;
    const goalBottom = centerY + goalHalfHeight;
    const goalDepth = pitch.goalDepth;
    const r = this.ball.radius;
    const postR = pitch.postRadius;
    const isOlympic = this.settings.stadiumType === 'olympic';
    const isGrand = this.settings.stadiumType === 'grand_stadium';
    const isGreenTurf = (this.settings.pitchColor || 'green') === 'green';

    // Wall/Turf restitution factor (black synthetic arena rebounds slightly livelier than grass)
    const WALL_RESTITUTION = isGreenTurf ? 0.78 : 0.85;

    // -------------------------------------------------------------
    // HIGH-RESTITUTION METALLIC GOALPOST COLLISION (Direkten Dönen Top!)
    // Includes steel post elasticity (0.94) + spin-to-tangent ricochet deflection
    // -------------------------------------------------------------
    const leftTopPost = { x: pitchLeft, y: goalTop };
    const leftBottomPost = { x: pitchLeft, y: goalBottom };
    const rightTopPost = { x: pitchRight, y: goalTop };
    const rightBottomPost = { x: pitchRight, y: goalBottom };
    const posts = [leftTopPost, leftBottomPost, rightTopPost, rightBottomPost];

    for (const post of posts) {
      const dx = this.ball.x - post.x;
      const dy = this.ball.y - post.y;
      const dist = Math.hypot(dx, dy);
      if (dist < r + postR && dist > 0.0001) {
        const nx = dx / dist;
        const ny = dy / dist;
        const overlap = r + postR - dist;
        this.ball.x += nx * overlap;
        this.ball.y += ny * overlap;

        const dot = this.ball.vx * nx + this.ball.vy * ny;
        if (dot < 0) {
          const tx = -ny;
          const ty = nx;
          const tanVel = this.ball.vx * tx + this.ball.vy * ty;
          const POST_RESTITUTION = 0.94;

          // Reflect normal velocity with crisp steel post restitution
          const reflectedNormal = -dot * POST_RESTITUTION;
          // Spin bites against steel cylinder creating dramatic ricochet angle
          const spinKick = this.ball.spin * r * 0.42;
          const newTanVel = tanVel * 0.95 + spinKick;

          this.ball.vx = nx * reflectedNormal + tx * newTanVel;
          this.ball.vy = ny * reflectedNormal + ty * newTanVel;

          // Update ball spin dynamically from glancing post scrape
          this.ball.spin = Math.max(-20, Math.min(20, -this.ball.spin * 0.55 + (tanVel / r) * 0.35));

          soundManager.playPostHit();
          const impactSpeed = Math.abs(dot);
          this.cameraShake = Math.max(this.cameraShake, Math.min(14, 5 + impactSpeed / 120));
          this.spawnSparks(post.x + nx * postR, post.y + ny * postR, 12);
        }
      }
    }

    const setPiecesEnabled = this.settings.enableSetPieces !== false;
    const canTriggerOut = setPiecesEnabled && this.outOfBoundsGraceTimer <= 0;

    // 1. TOP & BOTTOM TOUCHLINES -> TAÇ (THROW-IN) OR HIGH-PRECISION WALL BOUNCE
    if (!setPiecesEnabled) {
      if (this.ball.y - r < pitchTop) {
        this.ball.y = pitchTop + r;
        this.ball.vy = Math.abs(this.ball.vy) * WALL_RESTITUTION;
        this.ball.vx += this.ball.spin * r * 0.25;
        this.ball.spin *= -0.65;
        if (Math.abs(this.ball.vy) > 150) soundManager.playBounce();
      }
      if (this.ball.y + r > pitchBottom) {
        this.ball.y = pitchBottom - r;
        this.ball.vy = -Math.abs(this.ball.vy) * WALL_RESTITUTION;
        this.ball.vx -= this.ball.spin * r * 0.25;
        this.ball.spin *= -0.65;
        if (Math.abs(this.ball.vy) > 150) soundManager.playBounce();
      }
    } else {
      if (this.ball.y < pitchTop - r * 0.35) {
        if (canTriggerOut) {
          const takingTeam: TeamId = this.ball.lastTouch === 'red' ? 'blue' : 'red';
          const spotX = Math.max(pitchLeft + 36, Math.min(pitchRight - 36, this.ball.x));
          this.triggerSetPiece('throw_in', takingTeam, spotX, pitchTop);
          return;
        } else {
          this.ball.y = pitchTop + r;
          this.ball.vy = Math.abs(this.ball.vy) * 0.45;
        }
      }
      if (this.ball.y > pitchBottom + r * 0.35) {
        if (canTriggerOut) {
          const takingTeam: TeamId = this.ball.lastTouch === 'red' ? 'blue' : 'red';
          const spotX = Math.max(pitchLeft + 36, Math.min(pitchRight - 36, this.ball.x));
          this.triggerSetPiece('throw_in', takingTeam, spotX, pitchBottom);
          return;
        } else {
          this.ball.y = pitchBottom - r;
          this.ball.vy = -Math.abs(this.ball.vy) * 0.45;
        }
      }
    }

    // 2. LEFT ENDLINE (GOAL NET vs KORNER / AUT / WALL BOUNCE)
    if (this.ball.y > goalTop && this.ball.y < goalBottom) {
      // Cushioned goal mesh absorbs impact & spin realistically
      if (this.ball.x - r < pitchLeft - goalDepth) {
        this.ball.x = pitchLeft - goalDepth + r;
        this.ball.vx = -this.ball.vx * 0.28;
        this.ball.vy *= 0.65;
        this.ball.spin *= 0.3;
      }
      if (this.ball.x < pitchLeft) {
        if (this.ball.y - r < goalTop) {
          this.ball.y = goalTop + r;
          this.ball.vy = -this.ball.vy * 0.35;
          this.ball.spin *= 0.4;
        }
        if (this.ball.y + r > goalBottom) {
          this.ball.y = goalBottom - r;
          this.ball.vy = -this.ball.vy * 0.35;
          this.ball.spin *= 0.4;
        }
      }
    } else if (!setPiecesEnabled) {
      if (this.ball.x - r < pitchLeft) {
        this.ball.x = pitchLeft + r;
        this.ball.vx = Math.abs(this.ball.vx) * WALL_RESTITUTION;
        this.ball.vy -= this.ball.spin * r * 0.25;
        this.ball.spin *= -0.65;
        if (Math.abs(this.ball.vx) > 150) soundManager.playBounce();
      }
    } else if (this.ball.x < pitchLeft - r * 0.35) {
      if (canTriggerOut) {
        if (this.ball.lastTouch === 'red') {
          // Red defender put it over own goal line -> KORNER for Blue at exact corner!
          const spotY = this.ball.y < centerY ? pitchTop : pitchBottom;
          this.triggerSetPiece('corner', 'blue', pitchLeft, spotY);
        } else {
          // Blue attacker shot wide -> AUT (Goal Kick) for Red!
          const goalKickX = pitchLeft + (isOlympic ? 195 : isGrand ? 105 : 55);
          const goalKickY = this.ball.y < centerY ? centerY - 35 : centerY + 35;
          this.triggerSetPiece('goal_kick', 'red', goalKickX, goalKickY);
        }
        return;
      } else {
        this.ball.x = pitchLeft + r;
        this.ball.vx = Math.abs(this.ball.vx) * 0.45;
      }
    }

    // 3. RIGHT ENDLINE (GOAL NET vs KORNER / AUT / WALL BOUNCE)
    if (this.ball.y > goalTop && this.ball.y < goalBottom) {
      if (this.ball.x + r > pitchRight + goalDepth) {
        this.ball.x = pitchRight + goalDepth - r;
        this.ball.vx = -this.ball.vx * 0.28;
        this.ball.vy *= 0.65;
        this.ball.spin *= 0.3;
      }
      if (this.ball.x > pitchRight) {
        if (this.ball.y - r < goalTop) {
          this.ball.y = goalTop + r;
          this.ball.vy = -this.ball.vy * 0.35;
          this.ball.spin *= 0.4;
        }
        if (this.ball.y + r > goalBottom) {
          this.ball.y = goalBottom - r;
          this.ball.vy = -this.ball.vy * 0.35;
          this.ball.spin *= 0.4;
        }
      }
    } else if (!setPiecesEnabled) {
      if (this.ball.x + r > pitchRight) {
        this.ball.x = pitchRight - r;
        this.ball.vx = -Math.abs(this.ball.vx) * WALL_RESTITUTION;
        this.ball.vy += this.ball.spin * r * 0.25;
        this.ball.spin *= -0.65;
        if (Math.abs(this.ball.vx) > 150) soundManager.playBounce();
      }
    } else if (this.ball.x > pitchRight + r * 0.35) {
      if (canTriggerOut) {
        if (this.ball.lastTouch === 'blue') {
          // Blue defender put it over own goal line -> KORNER for Red at exact corner!
          const spotY = this.ball.y < centerY ? pitchTop : pitchBottom;
          this.triggerSetPiece('corner', 'red', pitchRight, spotY);
        } else {
          // Red attacker shot wide -> AUT (Goal Kick) for Blue!
          const goalKickX = pitchRight - (isOlympic ? 195 : isGrand ? 105 : 55);
          const goalKickY = this.ball.y < centerY ? centerY - 35 : centerY + 35;
          this.triggerSetPiece('goal_kick', 'blue', goalKickX, goalKickY);
        }
        return;
      } else {
        this.ball.x = pitchRight - r;
        this.ball.vx = -Math.abs(this.ball.vx) * 0.45;
      }
    }
  }

  private checkGoalCondition() {
    const pitch = this.pitchConfig;
    const margin = this.pitchMargin;
    const pitchLeft = margin.x;
    const pitchRight = pitch.width - margin.x;
    const centerY = pitch.height / 2;
    const goalHalfHeight = pitch.goalWidth / 2;
    const goalTop = centerY - goalHalfHeight;
    const goalBottom = centerY + goalHalfHeight;

    // Left Goal: Ball fully crossed left goal line into net -> Blue scored!
    if (this.ball.x < pitchLeft - this.ball.radius && this.ball.y > goalTop && this.ball.y < goalBottom) {
      this.triggerGoal('blue');
      return;
    }

    // Right Goal: Ball fully crossed right goal line into net -> Red scored!
    if (this.ball.x > pitchRight + this.ball.radius && this.ball.y > goalTop && this.ball.y < goalBottom) {
      this.triggerGoal('red');
      return;
    }
  }

  private triggerGoal(scoringTeam: TeamId) {
    if (this.gameState === 'goal') return;

    this.gameState = 'goal';
    this.lastScorer = scoringTeam;
    this.cameraShake = 18;

    if (scoringTeam === 'red') {
      this.playerRed.score++;
    } else {
      this.playerBlue.score++;
    }

    // Save Goal Replay snapshot
    const replay: GoalReplay = {
      id: `goal-${Date.now()}-${this.goalReplays.length + 1}`,
      scorer: scoringTeam,
      scoreRed: this.playerRed.score,
      scoreBlue: this.playerBlue.score,
      matchTime: Math.round(this.totalMatchTime),
      frames: [...this.frameBuffer],
      goalFrameIndex: Math.max(0, this.frameBuffer.length - 1),
    };
    this.goalReplays.push(replay);

    this.onScoreChange?.(this.playerRed.score, this.playerBlue.score);
    this.onGoalScored?.(scoringTeam);
    this.onStateChange?.('goal');

    // Spawn massive confetti celebration
    this.spawnGoalConfetti(scoringTeam === 'red' ? '#ef4444' : '#3b82f6');
    soundManager.playGoal();

    // Golden goal check: if overtime, end match immediately!
    if (this.isOvertime) {
      setTimeout(() => {
        this.endMatch();
      }, 2500);
      return;
    }

    // Reset to kickoff after 2.8 seconds
    setTimeout(() => {
      if (this.gameState === 'goal') {
        this.resetToKickoff(scoringTeam);
      }
    }, 2800);
  }

  private endMatch() {
    this.gameState = 'gameover';
    soundManager.playWhistle(true);
    setTimeout(() => soundManager.playWhistle(true), 400);
    this.onStateChange?.('gameover');
    this.onMatchEnd?.();
  }

  private trackPossession() {
    let minRedDist = Infinity;
    for (const p of this.redPlayers) {
      const d = Math.hypot(this.ball.x - p.x, this.ball.y - p.y);
      if (d < minRedDist) minRedDist = d;
    }

    let minBlueDist = Infinity;
    for (const p of this.bluePlayers) {
      const d = Math.hypot(this.ball.x - p.x, this.ball.y - p.y);
      if (d < minBlueDist) minBlueDist = d;
    }

    if (minRedDist < 140 && minRedDist < minBlueDist) {
      this.playerRed.possessionFrames++;
    } else if (minBlueDist < 140 && minBlueDist < minRedDist) {
      this.playerBlue.possessionFrames++;
    }
  }

  // Smart AI Bot logic
  private updateAI(bot: Player, opponent: Player, dt: number) {
    const isRed = bot.id === 'red';
    const pitch = this.pitchConfig;
    const margin = this.pitchMargin;
    const ownGoalX = isRed ? margin.x : pitch.width - margin.x;
    const targetGoalX = isRed ? pitch.width - margin.x : margin.x;
    const targetGoalY = pitch.height / 2;

    const diff = this.settings.aiDifficulty;
    const reactionDelay = diff === 'easy' ? 0.65 : diff === 'normal' ? 0.85 : 1.0;
    const isOlympic = this.settings.stadiumType === 'olympic';
    const isGrand = this.settings.stadiumType === 'grand_stadium';
    const speedMult = this.settings.playerSpeedMultiplier || 1;
    const baseAiSpeed = diff === 'easy' ? 240 : diff === 'normal' ? 285 : 325;
    const maxSpeed = (isOlympic ? baseAiSpeed * 1.75 : isGrand ? baseAiSpeed * 1.3 : baseAiSpeed) * reactionDelay * speedMult;

    // Handle active set piece (Taç, Korner, Aut) cleanly for AI
    if (this.setPiece.active) {
      if (this.setPiece.team === bot.id) {
        // AI takes the set piece after a brief 0.75s visual pause
        const centerX = pitch.width / 2;
        const centerY = pitch.height / 2;
        const aimX = this.setPiece.type === 'corner' ? targetGoalX : centerX;
        const aimY = this.setPiece.type === 'corner' ? targetGoalY : centerY;
        const angleIntoPitch = Math.atan2(aimY - this.setPiece.spotY, aimX - this.setPiece.spotX);
        const standBack = bot.radius + this.ball.radius + 6;
        const tx = this.setPiece.spotX - Math.cos(angleIntoPitch) * standBack;
        const ty = this.setPiece.spotY - Math.sin(angleIntoPitch) * standBack;

        const dx = tx - bot.x;
        const dy = ty - bot.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 4) {
          bot.vx += (dx / dist) * 3400 * speedMult * dt;
          bot.vy += (dy / dist) * 3400 * speedMult * dt;
        }
        const curSpeed = Math.hypot(bot.vx, bot.vy);
        if (curSpeed > maxSpeed) {
          bot.vx = (bot.vx / curSpeed) * maxSpeed;
          bot.vy = (bot.vy / curSpeed) * maxSpeed;
        }

        const distToBall = Math.hypot(this.ball.x - bot.x, this.ball.y - bot.y);
        if (this.setPiece.timer < 4.75 && distToBall <= bot.radius + this.ball.radius + 18 && bot.kickCooldown <= 0) {
          this.attemptKick(bot);
        }
      } else {
        // Defending AI waits respectfully between ball and own goal outside the barrier
        const dxG = ownGoalX - this.setPiece.spotX;
        const dyG = targetGoalY - this.setPiece.spotY;
        const dG = Math.hypot(dxG, dyG) || 1;
        const waitDist = this.setPiece.barrierRadius + 30;
        const tx = this.setPiece.spotX + (dxG / dG) * waitDist;
        const ty = this.setPiece.spotY + (dyG / dG) * waitDist;
        const dx = tx - bot.x;
        const dy = ty - bot.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 10) {
          bot.vx += (dx / dist) * 3000 * speedMult * dt;
          bot.vy += (dy / dist) * 3000 * speedMult * dt;
        }
        const curSpeed = Math.hypot(bot.vx, bot.vy);
        if (curSpeed > maxSpeed) {
          bot.vx = (bot.vx / curSpeed) * maxSpeed;
          bot.vy = (bot.vy / curSpeed) * maxSpeed;
        }
      }
      return;
    }

    const isBallBehind = isRed ? this.ball.x < bot.x : this.ball.x > bot.x;

    let targetX = 0;
    let targetY = 0;

    if (isBallBehind) {
      // Retreat to goal defense line
      const standBack = isOlympic ? 240 : isGrand ? 140 : 70;
      targetX = ownGoalX + (isRed ? standBack : -standBack);
      targetY = Math.max(
        pitch.height / 2 - pitch.goalWidth / 2 + 10,
        Math.min(pitch.height / 2 + pitch.goalWidth / 2 - 10, this.ball.y)
      );
      if (bot.number === 9 || bot.number === 11) {
        targetY += (this.ball.y > pitch.height / 2 ? 60 : -60);
      }
    } else {
      // Offensive mode
      const angleToGoal = Math.atan2(targetGoalY - this.ball.y, targetGoalX - this.ball.x);
      const standBehindDistance = isOlympic ? 54 : isGrand ? 44 : 32;

      targetX = this.ball.x - Math.cos(angleToGoal) * standBehindDistance;
      targetY = this.ball.y - Math.sin(angleToGoal) * standBehindDistance;

      if (bot.number === 9 || bot.number === 11) {
        // Wing striker positioning
        targetY += (this.ball.y > pitch.height / 2 ? 75 : -75);
      }
    }

    const dx = targetX - bot.x;
    const dy = targetY - bot.y;
    const dist = Math.hypot(dx, dy);

    if (dist > 8) {
      const ndx = dx / dist;
      const ndy = dy / dist;
      bot.vx += ndx * 3900 * speedMult * dt;
      bot.vy += ndy * 3900 * speedMult * dt;

      const curSpeed = Math.hypot(bot.vx, bot.vy);
      if (curSpeed > maxSpeed) {
        bot.vx = (bot.vx / curSpeed) * maxSpeed;
        bot.vy = (bot.vy / curSpeed) * maxSpeed;
      }
    }

    // AI Kick & Super Shot
    const distToBall = Math.hypot(this.ball.x - bot.x, this.ball.y - bot.y);
    const kickRange = bot.radius + this.ball.radius + 15;

    if (distToBall <= kickRange && bot.kickCooldown <= 0) {
      const ballToGoalDirX = isRed ? 1 : -1;
      const ballDirX = (this.ball.x - bot.x) / (distToBall || 1);

      if (ballDirX * ballToGoalDirX > -0.2) {
        // Chance of bot triggering super shot on Hard mode!
        if (diff === 'hard' && Math.random() < 0.25) {
          bot.isSuperShot = true;
        }
        this.attemptKick(bot);
      }
    }
  }

  // Particle systems
  private spawnGrassParticle(x: number, y: number) {
    this.particles.push({
      x: x + (Math.random() - 0.5) * 12,
      y: y + (Math.random() - 0.5) * 6,
      vx: (Math.random() - 0.5) * 40,
      vy: -Math.random() * 30,
      color: Math.random() > 0.5 ? '#166534' : '#22c55e',
      size: 2 + Math.random() * 2,
      alpha: 0.6,
      life: 0,
      maxLife: 0.35,
      type: 'grass',
    });
  }

  private spawnSparks(x: number, y: number, count = 6) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 60 + Math.random() * 120;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        color: '#facc15',
        size: 2.5 + Math.random() * 2,
        alpha: 1.0,
        life: 0,
        maxLife: 0.4,
        type: 'spark',
      });
    }
  }

  private spawnSuperChargeSparks(x: number, y: number, color: string) {
    for (let i = 0; i < 20; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 80 + Math.random() * 160;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        color: Math.random() > 0.4 ? '#f59e0b' : color,
        size: 4 + Math.random() * 3,
        alpha: 1.0,
        life: 0,
        maxLife: 0.5,
        type: 'spark',
      });
    }
  }

  private spawnSuperShotExplosion(x: number, y: number, color: string) {
    // Blazing fiery explosion
    const colors = ['#f59e0b', '#ef4444', '#fbbf24', '#ffffff', color];
    for (let i = 0; i < 35; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 140 + Math.random() * 380;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        color: colors[Math.floor(Math.random() * colors.length)],
        size: 4 + Math.random() * 5,
        alpha: 1.0,
        life: 0,
        maxLife: 0.65,
        type: 'spark',
      });
    }
  }

  private spawnKickParticles(x: number, y: number, color: string) {
    for (let i = 0; i < 12; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 100 + Math.random() * 220;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        color: Math.random() > 0.3 ? color : '#ffffff',
        size: 3 + Math.random() * 3,
        alpha: 0.9,
        life: 0,
        maxLife: 0.45,
        type: 'spark',
      });
    }
  }

  public spawnGoalConfetti(primaryColor: string) {
    const colors = [primaryColor, '#ffffff', '#fbbf24', '#38bdf8', '#a855f7'];
    for (let i = 0; i < 80; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 150 + Math.random() * 450;
      this.particles.push({
        x: this.ball.x,
        y: this.ball.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 100,
        color: colors[Math.floor(Math.random() * colors.length)],
        size: 4 + Math.random() * 6,
        alpha: 1.0,
        life: 0,
        maxLife: 1.8 + Math.random() * 0.8,
        type: 'confetti',
      });
    }
  }

  public updateParticles(dt: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      if (p.type === 'confetti') {
        p.vy += 280 * dt;
        p.vx *= 0.97;
      } else {
        p.vx *= 0.92;
        p.vy *= 0.92;
      }

      p.alpha = Math.max(0, 1 - p.life / p.maxLife);
    }
  }

  public getStats() {
    const redPossFrames = this.redPlayers.reduce((sum, p) => sum + p.possessionFrames, 0);
    const bluePossFrames = this.bluePlayers.reduce((sum, p) => sum + p.possessionFrames, 0);
    const totalPossession = redPossFrames + bluePossFrames || 1;
    const redPoss = Math.round((redPossFrames / totalPossession) * 100);
    const bluePoss = 100 - redPoss;

    let winner: TeamId | 'tie' = 'tie';
    if (this.playerRed.score > this.playerBlue.score) winner = 'red';
    else if (this.playerBlue.score > this.playerRed.score) winner = 'blue';

    const redShots = this.redPlayers.reduce((sum, p) => sum + p.shots, 0);
    const blueShots = this.bluePlayers.reduce((sum, p) => sum + p.shots, 0);

    return {
      redScore: this.playerRed.score,
      blueScore: this.playerBlue.score,
      redShots,
      blueShots,
      redCorners: this.redCorners,
      blueCorners: this.blueCorners,
      redThrowIns: this.redThrowIns,
      blueThrowIns: this.blueThrowIns,
      redPossession: redPoss,
      bluePossession: bluePoss,
      winner,
      duration: Math.round(this.totalMatchTime),
    };
  }
}

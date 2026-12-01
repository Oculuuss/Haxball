export type TeamId = 'red' | 'blue';

export type ClubId =
  | 'liverpool'
  | 'arsenal'
  | 'aston_villa'
  | 'brentford'
  | 'chelsea'
  | 'tottenham'
  | 'man_city'
  | 'man_united'
  | 'ipswich';

export interface ClubInfo {
  id: ClubId;
  name: string;
  shortName: string;
  code: string;
  color: string;
  accentColor: string;
  secondaryColor: string;
  glowColor: string;
  ribbonGradient: string;
  scoreboardBg: string;
  scoreboardText: string;
  scoreboardShard1: string;
  scoreboardShard2: string;
  stadium: string;
  logo: string;
  characterImage: string;
}

export const CLUBS: Record<ClubId, ClubInfo> = {
  liverpool: {
    id: 'liverpool',
    name: 'Liverpool',
    shortName: 'Liverpool',
    code: 'LIV',
    color: '#c8102e',
    accentColor: '#990014',
    secondaryColor: '#f6eb61',
    glowColor: 'rgba(200, 16, 46, 0.45)',
    ribbonGradient: 'from-[#990014] via-[#c8102e] to-amber-500',
    scoreboardBg: '#d00d2d',
    scoreboardText: '#ffffff',
    scoreboardShard1: '#7d061b',
    scoreboardShard2: '#ffffff',
    stadium: 'Anfield',
    logo: '/assets/aistudio/20241203235700_Liverpool_FC_logo_2024_83e0bef3.png',
    characterImage: '/assets/aistudio/file_00000000c250820ab9350cd2af3eadb8_68744e1f.png',
  },
  arsenal: {
    id: 'arsenal',
    name: 'Arsenal',
    shortName: 'Arsenal',
    code: 'ARS',
    color: '#db0007',
    accentColor: '#023474',
    secondaryColor: '#ffffff',
    glowColor: 'rgba(219, 0, 7, 0.45)',
    ribbonGradient: 'from-[#023474] via-[#db0007] to-amber-400',
    scoreboardBg: '#ef0107',
    scoreboardText: '#ffffff',
    scoreboardShard1: '#9c0005',
    scoreboardShard2: '#ffffff',
    stadium: 'Emirates Stadium',
    logo: '/assets/aistudio/Arsenal-FC-Logo-Premier-League-Football-Club_5a9580df.png',
    characterImage: '/assets/aistudio/file_00000000b0c082438d85b8643cc5ff77_b764aa0a.png',
  },
  aston_villa: {
    id: 'aston_villa',
    name: 'Aston Villa',
    shortName: 'Aston Villa',
    code: 'AVL',
    color: '#670e36',
    accentColor: '#490024',
    secondaryColor: '#95bfe5',
    glowColor: 'rgba(103, 14, 54, 0.45)',
    ribbonGradient: 'from-[#490024] via-[#670e36] to-sky-400',
    scoreboardBg: '#670e36',
    scoreboardText: '#ffffff',
    scoreboardShard1: '#95bfe5',
    scoreboardShard2: '#480825',
    stadium: 'Villa Park',
    logo: '/assets/aistudio/Aston_Villa_07933d57.png',
    characterImage: '/assets/aistudio/file_000000002bfc81f4acb55fdc30ca14e8_17f424c0.png',
  },
  brentford: {
    id: 'brentford',
    name: 'Brentford',
    shortName: 'Brentford',
    code: 'BRE',
    color: '#e30613',
    accentColor: '#99000b',
    secondaryColor: '#ffffff',
    glowColor: 'rgba(227, 6, 19, 0.45)',
    ribbonGradient: 'from-[#99000b] via-[#e30613] to-amber-400',
    scoreboardBg: '#e30613',
    scoreboardText: '#ffffff',
    scoreboardShard1: '#111111',
    scoreboardShard2: '#ffffff',
    stadium: 'Gtech Community Stadium',
    logo: '/assets/aistudio/Brentford_FC1_40831016.png',
    characterImage: '/assets/aistudio/20261114_114820_0000_3112428c.png',
  },
  chelsea: {
    id: 'chelsea',
    name: 'Chelsea',
    shortName: 'Chelsea',
    code: 'CHE',
    color: '#034694',
    accentColor: '#022a5c',
    secondaryColor: '#ffffff',
    glowColor: 'rgba(3, 70, 148, 0.45)',
    ribbonGradient: 'from-[#022a5c] via-[#034694] to-amber-300',
    scoreboardBg: '#034694',
    scoreboardText: '#ffffff',
    scoreboardShard1: '#6aa9ff',
    scoreboardShard2: '#ffffff',
    stadium: 'Stamford Bridge',
    logo: '/assets/aistudio/chelsea.a22ea19b_6b6e84d2.png',
    characterImage: '/assets/aistudio/file_00000000f48881f4a27103c3d533e05a_9336cb9e.png',
  },
  tottenham: {
    id: 'tottenham',
    name: 'Tottenham Hotspur',
    shortName: 'Tottenham',
    code: 'TOT',
    color: '#132257',
    accentColor: '#091233',
    secondaryColor: '#ffffff',
    glowColor: 'rgba(19, 34, 87, 0.5)',
    ribbonGradient: 'from-[#091233] via-[#132257] to-sky-400',
    scoreboardBg: '#ffffff',
    scoreboardText: '#132257',
    scoreboardShard1: '#cbd5e1',
    scoreboardShard2: '#132257',
    stadium: 'Tottenham Hotspur Stadium',
    logo: '/assets/aistudio/Tottenham_Hotspur_42880a6e.png',
    characterImage: '/assets/aistudio/file_00000000018481f4b1c82f006cfa8948_445c30d3.png',
  },
  man_city: {
    id: 'man_city',
    name: 'Manchester City',
    shortName: 'Man City',
    code: 'MCI',
    color: '#6cabdd',
    accentColor: '#1c2c5b',
    secondaryColor: '#ffffff',
    glowColor: 'rgba(108, 171, 221, 0.48)',
    ribbonGradient: 'from-[#1c2c5b] via-[#6cabdd] to-amber-300',
    scoreboardBg: '#6cabdd',
    scoreboardText: '#ffffff',
    scoreboardShard1: '#1c2c5b',
    scoreboardShard2: '#ffffff',
    stadium: 'Etihad Stadium',
    logo: '/assets/aistudio/20160808091023_Manchester_City_78c3fac6.png',
    characterImage: '/assets/aistudio/20261114_123403_0000_c56a00fd.png',
  },
  man_united: {
    id: 'man_united',
    name: 'Manchester United',
    shortName: 'Man Utd',
    code: 'MUN',
    color: '#da291c',
    accentColor: '#111111',
    secondaryColor: '#fbe122',
    glowColor: 'rgba(218, 41, 28, 0.48)',
    ribbonGradient: 'from-[#111111] via-[#da291c] to-amber-400',
    scoreboardBg: '#da291c',
    scoreboardText: '#ffffff',
    scoreboardShard1: '#111111',
    scoreboardShard2: '#fbe122',
    stadium: 'Old Trafford',
    logo: '/assets/aistudio/Manchester_United_FC_logo_71fd4534.png',
    characterImage: '/assets/aistudio/20261114_123203_0000_2_f9ca77a6.jpg',
  },
  ipswich: {
    id: 'ipswich',
    name: 'Ipswich Town',
    shortName: 'Ipswich',
    code: 'IPS',
    color: '#004494',
    accentColor: '#002855',
    secondaryColor: '#ffffff',
    glowColor: 'rgba(0, 68, 148, 0.45)',
    ribbonGradient: 'from-[#002855] via-[#004494] to-cyan-400',
    scoreboardBg: '#004494',
    scoreboardText: '#ffffff',
    scoreboardShard1: '#de2c37',
    scoreboardShard2: '#ffffff',
    stadium: 'Portman Road',
    logo: '/assets/aistudio/960px-Ipswich_Town.svg_2c638912.png',
    characterImage: '/assets/aistudio/file_0000000051788210a1db15499d7fe5ea_0bca4f6b.png',
  },
};

export const TEAMS = {
  red: {
    id: 'red' as TeamId,
    name: 'Liverpool',
    shortName: 'LIV',
    code: 'LIV',
    color: '#c8102e',
    accentColor: '#990014',
    secondaryColor: '#f6eb61',
    glowColor: 'rgba(200, 16, 46, 0.45)',
    stadium: 'Anfield',
  },
  blue: {
    id: 'blue' as TeamId,
    name: 'Ipswich Town',
    shortName: 'IPS',
    code: 'IPS',
    color: '#004494',
    accentColor: '#002855',
    secondaryColor: '#ffffff',
    glowColor: 'rgba(0, 68, 148, 0.45)',
    stadium: 'Portman Road',
  },
} as const;

export type GameState = 'menu' | 'countdown' | 'playing' | 'goal' | 'paused' | 'gameover' | 'replay';

export type GameMode = '2player' | '1player_vs_ai' | 'online_room';

export type StadiumTheme = 'classic' | 'night' | 'indoor';

export type PitchColor = 'green' | 'black';

export type StadiumType = 'classic' | 'grand_stadium' | 'olympic';

export type MatchFormat = '1v1' | '2v1' | '2v2';

export type CameraMode = 'dynamic' | 'overview';

export type PlayerSpeedMultiplier = 0.5 | 0.75 | 1 | 1.25 | 1.5 | 2;

export type SpinLevel = 'high' | 'normal' | 'none';

export type SetPieceType = 'throw_in' | 'corner' | 'goal_kick';

export interface SetPieceState {
  active: boolean;
  type: SetPieceType;
  team: TeamId;
  spotX: number;
  spotY: number;
  timer: number;
  barrierRadius: number;
}

export interface OnlineRosterEntry {
  id: string;
  name: string;
  team: TeamId;
  isHost: boolean;
  slot: number;
}

export interface Player {
  id: TeamId;
  onlineId?: string;
  name: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  accentColor: string;
  glowColor: string;
  number: number;
  score: number;
  isAi: boolean;
  kickCooldown: number; // in seconds
  isKicking: boolean;
  kickCharge: number;
  shots: number;
  shotsOnTarget: number;
  possessionFrames: number;
  tapTimestamps: number[]; // timestamps of recent kick presses for 3-tap detection
  isSuperShot: boolean;
  superShotActiveTimer: number; // timer showing active super shot visual
  mass?: number; // physical weight for inertia & shoulder-to-shoulder duels
}

export interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  rotation: number;
  spin: number; // angular velocity in rad/s (positive = clockwise, negative = counter-clockwise)
  lastTouch: TeamId | null;
  speedTrail: { x: number; y: number; alpha: number; isSuper?: boolean; spin?: number }[];
  isSuperShot: boolean;
}

export interface ReplayPlayerSnap {
  x: number;
  y: number;
  vx: number;
  vy: number;
  isKicking: boolean;
  isSuperShot?: boolean;
}

export interface ReplayFrame {
  ball: { x: number; y: number; vx: number; vy: number; rotation: number; spin?: number; isSuperShot?: boolean };
  playerRed: ReplayPlayerSnap;
  playerBlue: ReplayPlayerSnap;
  playerRed2?: ReplayPlayerSnap;
  playerBlue2?: ReplayPlayerSnap;
  extraPlayers?: ReplayPlayerSnap[];
}

export interface GoalReplay {
  id: string;
  scorer: TeamId;
  scoreRed: number;
  scoreBlue: number;
  matchTime: number; // time when goal occurred
  frames: ReplayFrame[];
  goalFrameIndex: number;
}

export interface GoalPost {
  x: number;
  y: number;
  radius: number;
}

export interface GoalNet {
  x: number;
  y: number;
  width: number;
  height: number;
  side: 'left' | 'right';
}

export interface PitchConfig {
  width: number;
  height: number;
  goalWidth: number;
  goalDepth: number;
  lineWidth: number;
  postRadius: number;
  cornerRadius: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  alpha: number;
  life: number;
  maxLife: number;
  type: 'spark' | 'smoke' | 'confetti' | 'grass';
}

export interface MatchSettings {
  durationSeconds: number; // 60, 120, 180, 300
  mode: GameMode;
  matchFormat?: MatchFormat; // '1v1' | '2v1' | '2v2'
  aiDifficulty: 'easy' | 'normal' | 'hard';
  userTeam: TeamId; // for 1-player mode
  homeClub?: ClubId; // default 'liverpool'
  awayClub?: ClubId; // default 'ipswich'
  theme: StadiumTheme;
  pitchColor?: PitchColor;
  goldenGoalOnTie: boolean;
  stadiumType?: StadiumType;
  cameraMode?: CameraMode;
  enableSetPieces?: boolean;
  playerSpeedMultiplier?: PlayerSpeedMultiplier;
  spinLevel?: SpinLevel;
  hostLocalPlayers?: 1 | 2;
  guestLocalPlayers?: 1 | 2;
  onlineRedCount?: number;
  onlineBlueCount?: number;
  onlineRoster?: OnlineRosterEntry[];
  localOnlinePlayerId?: string;
}

export interface MatchStats {
  redScore: number;
  blueScore: number;
  redShots: number;
  blueShots: number;
  redCorners: number;
  blueCorners: number;
  redThrowIns: number;
  blueThrowIns: number;
  redPossession: number; // percentage
  bluePossession: number;
  winner: TeamId | 'tie';
  duration: number;
}

import React, { useState, useEffect, useRef } from 'react';
import { Volume2, VolumeX, Pause, Play, Copy, Check, Users, Camera, Maximize2 } from 'lucide-react';
import { CameraMode, CLUBS, ClubId, StadiumType, TeamId } from '../types/game';
import { PremierLeagueLion, ClubLogo } from './Crests';

interface ScoreboardProps {
  redScore: number;
  blueScore: number;
  timeRemaining: number;
  totalDuration: number;
  isOvertime: boolean;
  isMuted: boolean;
  isPaused: boolean;
  isRedAi: boolean;
  isBlueAi: boolean;
  homeClub?: ClubId;
  awayClub?: ClubId;
  isOnline?: boolean;
  roomCode?: string;
  myTeam?: TeamId;
  cameraMode?: CameraMode;
  stadiumType?: StadiumType;
  lastScorer?: TeamId | null;
  goalEventId?: number;
  onTriggerGoalDemo?: (team: TeamId) => void;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onRestart: () => void;
  onToggleCamera?: () => void;
  onToggleStadium?: () => void;
}

const LightningTransition: React.FC<{
  bgColor: string;
  shard1: string;
  shard2: string;
  mirrored?: boolean;
  isGoalActive?: boolean;
}> = ({ bgColor, shard1, shard2, mirrored = false, isGoalActive = false }) => (
  <svg
    viewBox="0 0 38 44"
    preserveAspectRatio="none"
    aria-hidden="true"
    className={`h-full w-7 sm:w-9 shrink-0 block transition-all duration-300 ${mirrored ? 'scale-x-[-1]' : ''} ${
      isGoalActive ? 'brightness-125' : ''
    }`}
  >
    {/* Deep Premier League Purple Core */}
    <rect x="0" y="0" width="38" height="44" fill="#37003c" />
    {/* Team primary wing cutting diagonally inward */}
    <polygon points="0,0 24,0 13,21 22,21 9,44 0,44" fill={bgColor} />
    {/* Primary diagonal club accent shard */}
    <polygon points="24,0 32,0 21,21 29,21 16,44 9,44 22,21 13,21" fill={shard1} />
    {/* Crisp secondary highlight slash */}
    <polygon points="32,0 35,0 24,21 21,21" fill={shard2} fillOpacity="0.88" />
    <polygon points="29,21 31.5,21 18.5,44 16,44" fill={shard2} fillOpacity="0.55" />
  </svg>
);

const GoalWingBackdrop: React.FC<{
  shard1: string;
  shard2: string;
  mirrored?: boolean;
}> = ({ shard1, shard2, mirrored = false }) => (
  <svg
    viewBox="0 0 260 44"
    preserveAspectRatio="none"
    aria-hidden="true"
    className={`absolute inset-0 w-full h-full pointer-events-none opacity-45 animate-pl-chevron-sweep ${
      mirrored ? 'scale-x-[-1]' : ''
    }`}
  >
    <polygon points="-20,0 16,0 5,21 14,21 1,44 -32,44" fill={shard1} fillOpacity="0.65" />
    <polygon points="34,0 60,0 49,21 58,21 45,44 19,44 32,21 23,21" fill={shard1} fillOpacity="0.5" />
    <polygon points="88,0 104,0 93,21 102,21 89,44 73,44 86,21 77,21" fill={shard2} fillOpacity="0.32" />
    <polygon points="136,0 164,0 153,21 162,21 149,44 121,44 134,21 125,21" fill={shard1} fillOpacity="0.55" />
    <polygon points="196,0 214,0 203,21 212,21 199,44 181,44 194,21 185,21" fill={shard2} fillOpacity="0.4" />
  </svg>
);

const getClubGoalTakeoverTheme = (
  clubId: ClubId,
  isHome: boolean
): {
  background: string;
  teamTextColor: string;
  goalTextColor: string;
  goalTextShadow?: string;
  crestBg: string;
} => {
  switch (clubId) {
    case 'arsenal':
      // Red & crisp white split just like ARS in 24/25 video
      return {
        background: isHome
          ? 'linear-gradient(105deg, #ef0107 0%, #c80005 44%, #ffffff 44.8%, #f4f4f5 100%)'
          : 'linear-gradient(75deg, #f4f4f5 0%, #ffffff 55.2%, #c80005 56%, #ef0107 100%)',
        teamTextColor: '#ffffff',
        goalTextColor: '#ef0107',
        goalTextShadow: '0 2px 6px rgba(239, 1, 7, 0.25)',
        crestBg: '#ffffff',
      };
    case 'man_united':
      // Red team wing + pitch-black GOAL arena with red/gold energy just like MUN in 24/25 video
      return {
        background: isHome
          ? 'linear-gradient(105deg, #da291c 0%, #9b1109 39%, #111111 40%, #09090b 100%)'
          : 'linear-gradient(75deg, #09090b 0%, #111111 60%, #9b1109 61%, #da291c 100%)',
        teamTextColor: '#ffffff',
        goalTextColor: '#ff3b2f',
        goalTextShadow: '0 0 14px rgba(251, 225, 34, 0.55), 0 2px 8px rgba(0, 0, 0, 0.9)',
        crestBg: '#111111',
      };
    case 'man_city':
      // Sky-blue to Etihad navy starry shimmer just like MCI in 24/25 video
      return {
        background: isHome
          ? 'linear-gradient(90deg, #6cabdd 0%, #3d7cb8 48%, #1c2c5b 100%)'
          : 'linear-gradient(90deg, #1c2c5b 0%, #3d7cb8 52%, #6cabdd 100%)',
        teamTextColor: '#ffffff',
        goalTextColor: '#ffffff',
        goalTextShadow: '0 0 12px rgba(108, 171, 221, 0.85), 0 2px 8px rgba(0, 0, 0, 0.6)',
        crestBg: '#ffffff',
      };
    case 'aston_villa':
      // Claret & sky-blue sweep just like AVL in 24/25 video
      return {
        background: isHome
          ? 'linear-gradient(90deg, #670e36 0%, #480825 50%, #95bfe5 100%)'
          : 'linear-gradient(90deg, #95bfe5 0%, #480825 50%, #670e36 100%)',
        teamTextColor: '#ffffff',
        goalTextColor: '#ffffff',
        goalTextShadow: '0 0 12px rgba(149, 191, 229, 0.9), 0 2px 6px rgba(72, 8, 37, 0.9)',
        crestBg: '#ffffff',
      };
    case 'tottenham':
      // Spurs deep midnight navy with golden highlight just like TOT in 24/25 video
      return {
        background: 'linear-gradient(90deg, #0b1437 0%, #132257 50%, #0b1437 100%)',
        teamTextColor: '#ffffff',
        goalTextColor: '#ffffff',
        goalTextShadow: '0 0 12px rgba(250, 204, 21, 0.65), 0 2px 6px rgba(0, 0, 0, 0.8)',
        crestBg: '#ffffff',
      };
    case 'chelsea':
      return {
        background: 'linear-gradient(90deg, #022a5c 0%, #034694 52%, #0a66c2 100%)',
        teamTextColor: '#ffffff',
        goalTextColor: '#ffffff',
        goalTextShadow: '0 0 10px rgba(250, 204, 21, 0.55), 0 2px 6px rgba(0, 0, 0, 0.7)',
        crestBg: '#ffffff',
      };
    case 'brentford':
      return {
        background: isHome
          ? 'linear-gradient(105deg, #e30613 0%, #b5040e 42%, #141414 43%, #1f1f23 100%)'
          : 'linear-gradient(75deg, #1f1f23 0%, #141414 57%, #b5040e 58%, #e30613 100%)',
        teamTextColor: '#ffffff',
        goalTextColor: '#ffffff',
        goalTextShadow: '0 2px 8px rgba(0, 0, 0, 0.8)',
        crestBg: '#ffffff',
      };
    case 'ipswich':
      return {
        background: 'linear-gradient(90deg, #002855 0%, #004494 55%, #0f5ec4 100%)',
        teamTextColor: '#ffffff',
        goalTextColor: '#ffffff',
        goalTextShadow: '0 0 10px rgba(222, 44, 55, 0.55), 0 2px 6px rgba(0, 0, 0, 0.7)',
        crestBg: '#ffffff',
      };
    case 'liverpool':
    default:
      // Deep Liverpool crimson wave just like LIV in 24/25 video
      return {
        background: 'linear-gradient(90deg, #7d061b 0%, #d00d2d 50%, #8e0820 100%)',
        teamTextColor: '#ffffff',
        goalTextColor: '#ffffff',
        goalTextShadow: '0 0 12px rgba(255, 255, 255, 0.45), 0 2px 8px rgba(0, 0, 0, 0.65)',
        crestBg: '#ffffff',
      };
  }
};

export const Scoreboard: React.FC<ScoreboardProps> = ({
  redScore,
  blueScore,
  timeRemaining,
  isOvertime,
  isMuted,
  isPaused,
  isRedAi,
  isBlueAi,
  homeClub = 'liverpool',
  awayClub = 'ipswich',
  isOnline = false,
  roomCode,
  myTeam,
  cameraMode = 'dynamic',
  stadiumType = 'olympic',
  lastScorer = null,
  goalEventId = 0,
  onTriggerGoalDemo,
  onToggleMute,
  onTogglePause,
  onToggleCamera,
}) => {
  const home = CLUBS[homeClub] || CLUBS.liverpool;
  const away = CLUBS[awayClub] || CLUBS.ipswich;

  const [copied, setCopied] = useState(false);

  // Live scoreboard display digits (updated during takeover & popped on reveal)
  const [displayedRed, setDisplayedRed] = useState(redScore);
  const [displayedBlue, setDisplayedBlue] = useState(blueScore);

  // Score flip animation triggers
  const [isPopRed, setIsPopRed] = useState(false);
  const [isPopBlue, setIsPopBlue] = useState(false);

  // Full-scorebug 3.6s Goal Takeover State
  const [goalElongatedTeam, setGoalElongatedTeam] = useState<TeamId | null>(null);
  const [takeoverPhase, setTakeoverPhase] = useState<'idle' | 'entering' | 'hold' | 'exiting'>('idle');

  // Full-screen stadium camera flash wash
  const [showStrobeFlash, setShowStrobeFlash] = useState(false);

  const prevGoalEventRef = useRef(goalEventId);
  const prevRedScoreRef = useRef(redScore);
  const prevBlueScoreRef = useRef(blueScore);
  const timeoutsRef = useRef<NodeJS.Timeout[]>([]);

  const clearGoalTimeouts = () => {
    timeoutsRef.current.forEach((t) => clearTimeout(t));
    timeoutsRef.current = [];
  };

  const triggerPremierLeagueGoalElongation = (scoringTeam: TeamId, targetRed: number, targetBlue: number) => {
    clearGoalTimeouts();

    setDisplayedRed(targetRed);
    setDisplayedBlue(targetBlue);
    setGoalElongatedTeam(scoringTeam);
    setTakeoverPhase('entering');
    setShowStrobeFlash(true);

    const holdTimer = setTimeout(() => {
      setTakeoverPhase('hold');
    }, 420);

    const flashTimer = setTimeout(() => {
      setShowStrobeFlash(false);
    }, 520);

    // Begin wipe-out at 3.15s and pop the updated score digit as the curtain uncovers it
    const exitTimer = setTimeout(() => {
      setTakeoverPhase('exiting');
      if (scoringTeam === 'red') {
        setIsPopRed(true);
      } else {
        setIsPopBlue(true);
      }
    }, 3150);

    // Finish full takeover at 3.6s (3-4 seconds as requested)
    const revertTimer = setTimeout(() => {
      setGoalElongatedTeam(null);
      setTakeoverPhase('idle');
    }, 3600);

    const popClearTimer = setTimeout(() => {
      setIsPopRed(false);
      setIsPopBlue(false);
    }, 3950);

    timeoutsRef.current.push(holdTimer, flashTimer, exitTimer, revertTimer, popClearTimer);
  };

  useEffect(() => {
    const isNewGoalEvent = goalEventId !== prevGoalEventRef.current && goalEventId > 0;
    const isRedScoreUp = redScore > prevRedScoreRef.current;
    const isBlueScoreUp = blueScore > prevBlueScoreRef.current;

    if (redScore === 0 && blueScore === 0 && (displayedRed > 0 || displayedBlue > 0)) {
      clearGoalTimeouts();
      setGoalElongatedTeam(null);
      setTakeoverPhase('idle');
      setDisplayedRed(0);
      setDisplayedBlue(0);
      setIsPopRed(false);
      setIsPopBlue(false);
      prevRedScoreRef.current = 0;
      prevBlueScoreRef.current = 0;
      prevGoalEventRef.current = goalEventId;
      return;
    }

    if (isNewGoalEvent || isRedScoreUp || isBlueScoreUp) {
      const scoringTeam = lastScorer || (isRedScoreUp ? 'red' : 'blue');
      const targetRed = isRedScoreUp
        ? redScore
        : scoringTeam === 'red' && redScore === displayedRed
        ? displayedRed + 1
        : redScore;
      const targetBlue = isBlueScoreUp
        ? blueScore
        : scoringTeam === 'blue' && blueScore === displayedBlue
        ? displayedBlue + 1
        : blueScore;
      triggerPremierLeagueGoalElongation(scoringTeam, targetRed, targetBlue);
    }

    prevGoalEventRef.current = goalEventId;
    prevRedScoreRef.current = redScore;
    prevBlueScoreRef.current = blueScore;
  }, [goalEventId, redScore, blueScore, lastScorer]);

  useEffect(() => {
    return () => {
      clearGoalTimeouts();
    };
  }, []);

  const minutes = Math.floor(timeRemaining / 60);
  const seconds = Math.floor(timeRemaining % 60);
  const formattedTime = `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  const isLowTime = timeRemaining <= 10 && timeRemaining > 0 && !isOvertime;

  const handleCopyCode = () => {
    if (roomCode) {
      navigator.clipboard.writeText(roomCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const stadiumLabel =
    stadiumType === 'olympic'
      ? 'OLYMPIC STADIUM'
      : stadiumType === 'grand_stadium'
      ? 'GRAND ARENA'
      : 'ANFIELD';

  const scoringClubForBar =
    goalElongatedTeam === 'red' ? home : goalElongatedTeam === 'blue' ? away : null;
  const takeoverTheme =
    goalElongatedTeam && scoringClubForBar
      ? getClubGoalTakeoverTheme(scoringClubForBar.id, goalElongatedTeam === 'red')
      : null;

  return (
    <header className="pointer-events-auto w-full max-w-5xl mx-auto px-2 pt-2.5 sm:pt-3.5 select-none z-30 transition-all font-sans">
      {/* SCREEN STROBE FLASH */}
      {showStrobeFlash && (
        <div
          className="fixed inset-0 pointer-events-none z-40 animate-pl-flash"
          style={{
            background:
              goalElongatedTeam === 'red'
                ? `radial-gradient(circle at 50% 12%, ${home.scoreboardBg}44, transparent 62%)`
                : `radial-gradient(circle at 50% 12%, ${away.scoreboardBg}44, transparent 62%)`,
          }}
        />
      )}

      <div className="relative flex flex-col items-center">
        {/* ========================================================
            PREMIER LEAGUE 2024/25 BROADCAST SCOREBUG
            - Normal: [HOME] [Shards] [SCORE | LION | SCORE] [Shards] [AWAY]
            - Goal Takeover (3.6s): Full-bar wipe covering score + opponent
              with scoring club name, centered club crest & giant GOAL!
           ======================================================== */}
        <div
          className={`relative flex items-stretch h-10 sm:h-11 rounded-tl-lg rounded-tr-lg shadow-[0_12px_30px_rgba(0,0,0,0.58)] transition-transform duration-300 ${
            goalElongatedTeam ? 'scale-[1.03]' : ''
          }`}
        >
          {/* 1. LEFT TEAM WING (HOME) */}
          <div
            className="relative flex items-center rounded-tl-lg overflow-hidden w-[78px] sm:w-[98px] pl-3 sm:pl-4 pr-1 shrink-0"
            style={{
              backgroundColor: home.scoreboardBg,
              color: home.scoreboardText,
            }}
          >
            <div className="flex items-center gap-1 w-full">
              <span className="font-black text-lg sm:text-[22px] tracking-wide leading-none uppercase">
                {home.code}
              </span>
              {isOnline && myTeam === 'red' && (
                <span
                  className="text-[8px] font-mono font-bold uppercase opacity-80 leading-none"
                  style={{ color: home.scoreboardText }}
                >
                  Sen
                </span>
              )}
              {isRedAi && (
                <span
                  className="text-[8px] font-mono font-bold uppercase px-1 py-0.5 rounded bg-black/25 leading-none"
                  style={{ color: '#ffffff' }}
                >
                  AI
                </span>
              )}
            </div>
          </div>

          {/* 2. LEFT LIGHTNING SHARD TRANSITION */}
          <LightningTransition
            bgColor={home.scoreboardBg}
            shard1={home.scoreboardShard1}
            shard2={home.scoreboardShard2}
            isGoalActive={goalElongatedTeam === 'red'}
          />

          {/* 3. CENTER PREMIER LEAGUE PURPLE CORE: [SCORE] [LION] [SCORE] */}
          <div className="relative flex items-center justify-center bg-[#37003c] px-1.5 sm:px-2.5 gap-2 sm:gap-3 shrink-0">
            {/* Home Score Digit */}
            <div className="w-6 sm:w-8 h-9 flex items-center justify-center overflow-hidden">
              <span
                key={`red-${displayedRed}-${isPopRed ? 'pop' : 'idle'}`}
                className={`text-white font-black text-[28px] sm:text-[34px] leading-none tabular-nums drop-shadow-[0_2px_5px_rgba(0,0,0,0.65)] ${
                  isPopRed ? 'animate-pl-roll-in' : ''
                }`}
              >
                {displayedRed}
              </span>
            </div>

            {/* Center Premier League Lion Crest (slightly protruding above bar just like broadcast) */}
            <div className="relative z-20 flex items-center justify-center -mt-1.5 sm:-mt-2">
              <PremierLeagueLion
                className={`w-9 h-9 sm:w-11 sm:h-11 ring-2 shadow-[0_3px_12px_rgba(0,0,0,0.55)] transition-all ${
                  isPopRed || isPopBlue ? 'ring-[#00ff85] animate-pl-lion-pulse' : 'ring-white'
                }`}
              />
            </div>

            {/* Away Score Digit */}
            <div className="w-6 sm:w-8 h-9 flex items-center justify-center overflow-hidden">
              <span
                key={`blue-${displayedBlue}-${isPopBlue ? 'pop' : 'idle'}`}
                className={`text-white font-black text-[28px] sm:text-[34px] leading-none tabular-nums drop-shadow-[0_2px_5px_rgba(0,0,0,0.65)] ${
                  isPopBlue ? 'animate-pl-roll-in' : ''
                }`}
              >
                {displayedBlue}
              </span>
            </div>
          </div>

          {/* 4. RIGHT LIGHTNING SHARD TRANSITION (MIRRORED) */}
          <LightningTransition
            bgColor={away.scoreboardBg}
            shard1={away.scoreboardShard1}
            shard2={away.scoreboardShard2}
            mirrored
            isGoalActive={goalElongatedTeam === 'blue'}
          />

          {/* 5. RIGHT TEAM WING (AWAY) */}
          <div
            className="relative flex items-center justify-end rounded-tr-lg overflow-hidden w-[78px] sm:w-[98px] pr-3 sm:pr-4 pl-1 shrink-0"
            style={{
              backgroundColor: away.scoreboardBg,
              color: away.scoreboardText,
            }}
          >
            <div className="flex items-center justify-end gap-1 w-full">
              {isBlueAi && (
                <span
                  className="text-[8px] font-mono font-bold uppercase px-1 py-0.5 rounded bg-black/25 leading-none"
                  style={{ color: '#ffffff' }}
                >
                  AI
                </span>
              )}
              {isOnline && myTeam === 'blue' && (
                <span
                  className="text-[8px] font-mono font-bold uppercase opacity-80 leading-none"
                  style={{ color: away.scoreboardText }}
                >
                  Sen
                </span>
              )}
              <span className="font-black text-lg sm:text-[22px] tracking-wide leading-none uppercase">
                {away.code}
              </span>
            </div>
          </div>

          {/* ========================================================
              FULL-BAR 24/25 PREMIER LEAGUE GOAL TAKEOVER (3.6 SECONDS)
              Covers scoring side + score + lion + opponent side!
             ======================================================== */}
          {goalElongatedTeam && scoringClubForBar && takeoverTheme && (
            <div
              className={`absolute -inset-x-0.5 inset-y-0 z-30 rounded-tl-lg rounded-tr-lg overflow-hidden flex items-center justify-between px-3 sm:px-4 shadow-[0_8px_28px_rgba(0,0,0,0.65)] ${
                takeoverPhase === 'entering'
                  ? goalElongatedTeam === 'red'
                    ? 'animate-pl-takeover-in-left'
                    : 'animate-pl-takeover-in-right'
                  : takeoverPhase === 'exiting'
                    ? goalElongatedTeam === 'red'
                      ? 'animate-pl-takeover-out-left'
                      : 'animate-pl-takeover-out-right'
                    : ''
              }`}
              style={{ background: takeoverTheme.background }}
            >
              {/* Kinetic club chevron shards + broadcast gloss sweep */}
              <GoalWingBackdrop
                shard1={scoringClubForBar.scoreboardShard1}
                shard2={scoringClubForBar.scoreboardShard2}
                mirrored={goalElongatedTeam === 'blue'}
              />
              <div className="absolute inset-0 w-1/2 bg-gradient-to-r from-transparent via-white/40 to-transparent skew-x-[-22deg] animate-pl-shimmer pointer-events-none" />

              {goalElongatedTeam === 'red' ? (
                <>
                  {/* Scoring Home Club Name (Left) */}
                  <div className="relative z-10 flex items-center flex-1 min-w-0 pr-2">
                    <span
                      className="font-black text-sm sm:text-lg tracking-wider uppercase truncate drop-shadow-[0_2px_4px_rgba(0,0,0,0.55)]"
                      style={{ color: takeoverTheme.teamTextColor }}
                    >
                      {scoringClubForBar.shortName}
                    </span>
                  </div>

                  {/* Centered Scoring Club Crest (Covering PL Lion area) */}
                  <div
                    className="relative z-20 flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-full p-1 ring-2 ring-white/90 shadow-[0_3px_12px_rgba(0,0,0,0.55)] shrink-0"
                    style={{ backgroundColor: takeoverTheme.crestBg }}
                  >
                    <ClubLogo clubId={scoringClubForBar.id} className="w-full h-full" />
                  </div>

                  {/* Giant GOAL Typography covering Score + Opponent Side */}
                  <div className="relative z-10 flex items-center justify-center flex-[1.25] pl-2">
                    <span
                      className="font-black text-xl sm:text-[27px] leading-none uppercase animate-pl-goal-word-punch"
                      style={{
                        color: takeoverTheme.goalTextColor,
                        textShadow: takeoverTheme.goalTextShadow,
                      }}
                    >
                      GOAL
                    </span>
                  </div>
                </>
              ) : (
                <>
                  {/* Giant GOAL Typography covering Left Opponent + Score */}
                  <div className="relative z-10 flex items-center justify-center flex-[1.25] pr-2">
                    <span
                      className="font-black text-xl sm:text-[27px] leading-none uppercase animate-pl-goal-word-punch"
                      style={{
                        color: takeoverTheme.goalTextColor,
                        textShadow: takeoverTheme.goalTextShadow,
                      }}
                    >
                      GOAL
                    </span>
                  </div>

                  {/* Centered Scoring Club Crest (Covering PL Lion area) */}
                  <div
                    className="relative z-20 flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-full p-1 ring-2 ring-white/90 shadow-[0_3px_12px_rgba(0,0,0,0.55)] shrink-0"
                    style={{ backgroundColor: takeoverTheme.crestBg }}
                  >
                    <ClubLogo clubId={scoringClubForBar.id} className="w-full h-full" />
                  </div>

                  {/* Scoring Away Club Name (Right) */}
                  <div className="relative z-10 flex items-center justify-end flex-1 min-w-0 pl-2">
                    <span
                      className="font-black text-sm sm:text-lg tracking-wider uppercase truncate text-right drop-shadow-[0_2px_4px_rgba(0,0,0,0.55)]"
                      style={{ color: takeoverTheme.teamTextColor }}
                    >
                      {scoringClubForBar.shortName}
                    </span>
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        {/* ========================================================
            ATTACHED PREMIER LEAGUE DARK PURPLE CLOCK TAB (00:00)
           ======================================================== */}
        <div
          className="relative z-10 flex items-center justify-center w-[124px] sm:w-[144px] h-6 sm:h-7 bg-[#2d0033] border-x border-b rounded-b-lg shadow-[0_8px_20px_rgba(0,0,0,0.5)] transition-colors duration-300"
          style={{
            borderColor: scoringClubForBar ? scoringClubForBar.scoreboardBg : 'rgba(255,255,255,0.15)',
          }}
        >
          <span
            className={`font-sans font-extrabold text-xs sm:text-sm tracking-wider tabular-nums ${
              goalElongatedTeam
                ? 'text-[#00ff85]'
                : isOvertime
                  ? 'text-amber-300'
                  : isLowTime
                    ? 'text-rose-300'
                    : 'text-white'
            }`}
          >
            {isOvertime ? 'A.G.' : formattedTime}
          </span>
        </div>

        {/* ========================================================
            DISCREET UTILITY CONTROLS & STADIUM / ROOM METADATA
           ======================================================== */}
        <div className="mt-1.5 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-[10px] font-mono tracking-wider text-zinc-400 bg-[#111111]/85 px-3 py-1 rounded-md border border-zinc-800/80 backdrop-blur-sm">
          <span className="uppercase text-zinc-300">{stadiumLabel}</span>

          {isOnline && roomCode && (
            <>
              <span className="text-zinc-700">/</span>
              <button
                type="button"
                tabIndex={-1}
                onMouseDown={(e) => e.preventDefault()}
                onClick={handleCopyCode}
                className="flex items-center gap-1 text-white hover:text-zinc-300 transition-colors font-mono"
                title="Oda Kodunu Kopyala"
              >
                <Users size={10} />
                <span>{roomCode}</span>
                {copied ? <Check size={10} /> : <Copy size={10} />}
              </button>
            </>
          )}

          <span className="text-zinc-700">/</span>

          <div className="flex items-center gap-1">
            {onToggleCamera && (
              <button
                type="button"
                tabIndex={-1}
                onMouseDown={(e) => e.preventDefault()}
                onClick={onToggleCamera}
                className={`p-1 rounded hover:bg-white/10 transition-colors ${
                  cameraMode === 'dynamic' ? 'text-[#00ff85]' : 'text-zinc-300 hover:text-white'
                }`}
                title={
                  cameraMode === 'dynamic'
                    ? 'Kamera: Dinamik Takip (Geniş Açıya Geç)'
                    : 'Kamera: Tam Saha (Dinamik Takibe Geç)'
                }
              >
                {cameraMode === 'dynamic' ? <Camera size={12} /> : <Maximize2 size={12} />}
              </button>
            )}

            {!isOnline && (
              <button
                type="button"
                tabIndex={-1}
                onMouseDown={(e) => e.preventDefault()}
                onClick={onTogglePause}
                className="p-1 rounded hover:bg-white/10 text-zinc-300 hover:text-white transition-colors"
                title={isPaused ? 'Devam Et' : 'Duraklat'}
              >
                {isPaused ? <Play size={12} className="text-[#00ff85]" /> : <Pause size={12} />}
              </button>
            )}

            <button
              type="button"
              tabIndex={-1}
              onMouseDown={(e) => e.preventDefault()}
              onClick={onToggleMute}
              className="p-1 rounded hover:bg-white/10 text-zinc-300 hover:text-white transition-colors"
              title={isMuted ? 'Sesi Aç' : 'Sesi Kapat'}
            >
              {isMuted ? <VolumeX size={12} className="text-red-400" /> : <Volume2 size={12} />}
            </button>
          </div>

          {onTriggerGoalDemo && (
            <>
              <span className="text-zinc-700 hidden lg:inline">/</span>
              <button
                type="button"
                tabIndex={-1}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => onTriggerGoalDemo('red')}
                className="hidden lg:inline-flex items-center text-zinc-400 hover:text-white transition-colors"
                title={`${home.name} Gol Animasyonu Önizleme`}
              >
                <span>{home.code} Gol Test</span>
              </button>
              <button
                type="button"
                tabIndex={-1}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => onTriggerGoalDemo('blue')}
                className="hidden lg:inline-flex items-center text-zinc-400 hover:text-white transition-colors"
                title={`${away.name} Gol Animasyonu Önizleme`}
              >
                <span>{away.code} Gol Test</span>
              </button>
            </>
          )}
        </div>
      </div>
    </header>
  );
};

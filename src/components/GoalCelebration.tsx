import React from 'react';
import { CLUBS, ClubId, TeamId } from '../types/game';
import { ClubLogo } from './Crests';

interface GoalCelebrationProps {
  scoringTeam: TeamId | null;
  redScore: number;
  blueScore: number;
  homeClub?: ClubId;
  awayClub?: ClubId;
}

export const GoalCelebration: React.FC<GoalCelebrationProps> = ({
  scoringTeam,
  homeClub = 'liverpool',
  awayClub = 'ipswich',
}) => {
  if (!scoringTeam) return null;

  const isRed = scoringTeam === 'red';
  const scoringClub = isRed ? CLUBS[homeClub] || CLUBS.liverpool : CLUBS[awayClub] || CLUBS.ipswich;

  return (
    <div className="absolute inset-0 z-20 pointer-events-none overflow-hidden select-none">
      {/* Stadium Camera Flash Light Sweep */}
      <div
        className="absolute inset-0 backdrop-blur-[1px] animate-pl-flash pointer-events-none"
        style={{
          background: `linear-gradient(180deg, ${scoringClub.scoreboardBg}38 0%, rgba(55,0,60,0.16) 45%, transparent 100%)`,
        }}
      />

      {/* Top Stadium Floodlights Flare on the Pitch */}
      <div
        className="absolute top-0 inset-x-0 h-44 pointer-events-none"
        style={{
          background: `linear-gradient(180deg, ${scoringClub.scoreboardShard1}28 0%, transparent 100%)`,
        }}
      />

      {/* Side Pitch Broadcast Lighting Wings */}
      <div
        className="absolute top-0 left-0 w-1/3 h-full pointer-events-none transition-opacity duration-500"
        style={{
          background: `linear-gradient(90deg, ${scoringClub.scoreboardBg}24 0%, transparent 100%)`,
        }}
      />
      <div
        className="absolute top-0 right-0 w-1/3 h-full pointer-events-none transition-opacity duration-500"
        style={{
          background: `linear-gradient(270deg, ${scoringClub.scoreboardBg}24 0%, transparent 100%)`,
        }}
      />

      {/* Subtle Upper-Edge Premier League Goal Flash Badge (does not block play or touch controls) */}
      <div
        className={`hidden sm:flex absolute top-24 ${
          isRed ? 'left-5 animate-pl-goal-lockup-left' : 'right-5 animate-pl-goal-lockup-right'
        } items-center gap-2.5 px-3 py-1.5 rounded-md border border-white/15 bg-[#37003c]/90 shadow-[0_8px_24px_rgba(0,0,0,0.5)]`}
        style={{
          borderLeftColor: isRed ? scoringClub.scoreboardBg : undefined,
          borderLeftWidth: isRed ? '4px' : undefined,
          borderRightColor: !isRed ? scoringClub.scoreboardBg : undefined,
          borderRightWidth: !isRed ? '4px' : undefined,
        }}
      >
        <div className="w-6 h-6 rounded-full bg-white p-0.5 flex items-center justify-center shrink-0">
          <ClubLogo clubId={scoringClub.id} className="w-full h-full" />
        </div>
        <div className="flex items-baseline gap-2">
          <span className="text-[11px] font-bold tracking-wider uppercase text-zinc-200">
            {scoringClub.name}
          </span>
          <span className="text-xs font-black italic tracking-widest text-[#00ff85] uppercase">
            GOAL
          </span>
        </div>
      </div>
    </div>
  );
};

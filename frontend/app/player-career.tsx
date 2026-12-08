import React, { useEffect, useState, useMemo, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTheme } from '../components/Theme';
import { getPlayerCareer, getPlayerHistory } from '../services/playerService';
import { Card } from '../components/Card';
import { LineChart } from '../components/Charts';
import TeamLogo from '../components/TeamLogo';
import { clientCache } from '../services/cache';
import { ErrorStateView, ListSkeletonGroup } from '../components/StateViews';
import { PlayerDnaCard } from '../components/intelligence/PlayerDnaCard';
import { getPlayerDna } from '../services/intelligenceService';
import { PlayerDnaData } from '../types/cricket';
import { addCricketOvers, toBalls } from '../utils/cricketStats';

type FormatFilter = 'ALL' | 'T20' | 'ODI';

interface AchievementBadge {
  id: string;
  icon: string;
  title: string;
  desc: string;
  unlocked: boolean;
  color: string;
  progress?: string;
}

export default function PlayerCareerScreen() {
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const playerId = Array.isArray(params.id) ? params.id[0] : params.id;
  const router = useRouter();
  const { colors, isDarkMode } = useTheme();

  const cachedCareer = playerId ? clientCache.get<any>(`player_career_${playerId}`, true) : null;
  const cachedHistory = playerId ? clientCache.get<any[]>(`player_history_${playerId}`, true) : null;

  const [playerData, setPlayerData] = useState<any>(cachedCareer || null);
  const [history, setHistory] = useState<any[]>(cachedHistory || []);
  const [isLoading, setIsLoading] = useState(Boolean(playerId && !cachedCareer));
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedFormat, setSelectedFormat] = useState<FormatFilter>('ALL');
  const [dnaData, setDnaData] = useState<PlayerDnaData | null>(null);
  const [dnaLoading, setDnaLoading] = useState(false);
  const [dnaError, setDnaError] = useState<string | null>(null);
  const [milestonesCategory, setMilestonesCategory] = useState<'batting' | 'bowling'>(() => {
    const batRuns = cachedCareer?.career?.batting?.runs || 0;
    const bowlWkts = cachedCareer?.career?.bowling?.wickets || 0;
    return bowlWkts > 5 && batRuns < 20 ? 'bowling' : 'batting';
  });

  const requestSeqRef = useRef(0);

  const fetchProfile = useCallback(async () => {
    if (!playerId) {
      setIsLoading(false);
      setErrorMsg('No player identifier provided.');
      return;
    }

    const seq = ++requestSeqRef.current;
    const careerKey = `player_career_${playerId}`;
    const historyKey = `player_history_${playerId}`;

    let cCareer = clientCache.get<any>(careerKey, true);
    let cHistory = clientCache.get<any[]>(historyKey, true);

    if (!cCareer || !cHistory) {
      const [diskCareer, diskHistory] = await Promise.all([
        cCareer ? Promise.resolve(cCareer) : clientCache.getAsync<any>(careerKey, true),
        cHistory ? Promise.resolve(cHistory) : clientCache.getAsync<any[]>(historyKey, true),
      ]);
      if (seq !== requestSeqRef.current) return;
      if (diskCareer) cCareer = diskCareer;
      if (diskHistory) cHistory = diskHistory;
    }

    if (cCareer) {
      setPlayerData(cCareer);
      const batRuns = cCareer?.career?.batting?.runs || 0;
      const bowlWkts = cCareer?.career?.bowling?.wickets || 0;
      if (bowlWkts > 5 && batRuns < 20) {
        setMilestonesCategory('bowling');
      }
    }
    if (cHistory) {
      setHistory(cHistory);
    }

    if (cCareer || cHistory) {
      setIsLoading(false);
    } else {
      setIsLoading(true);
    }
    setErrorMsg(null);

    try {
      const [careerRes, historyRes] = await Promise.all([
        getPlayerCareer(playerId),
        getPlayerHistory(playerId),
      ]);
      if (seq !== requestSeqRef.current) return;

      if (careerRes.success) {
        setPlayerData(careerRes.data);
        clientCache.set(careerKey, careerRes.data);
        const batRuns = careerRes.data?.career?.batting?.runs || 0;
        const bowlWkts = careerRes.data?.career?.bowling?.wickets || 0;
        if (bowlWkts > 5 && batRuns < 20) {
          setMilestonesCategory('bowling');
        }
      }
      if (historyRes.success) {
        setHistory(historyRes.data);
        clientCache.set(historyKey, historyRes.data);
      }
    } catch (err: any) {
      if (seq !== requestSeqRef.current) return;
      if (!cCareer) {
        setErrorMsg(err?.response?.data?.message || 'Failed to load player profile.');
      }
    } finally {
      if (seq === requestSeqRef.current) {
        setIsLoading(false);
      }
    }
  }, [playerId]);

  const loadDna = useCallback(async (fmt: FormatFilter) => {
    if (!playerId) return;
    setDnaLoading(true);
    setDnaError(null);
    try {
      const res = await getPlayerDna(playerId, fmt);
      setDnaData(res);
    } catch (err: any) {
      setDnaError(err?.response?.data?.message || 'Unable to compute Player DNA.');
    } finally {
      setDnaLoading(false);
    }
  }, [playerId]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) {
        fetchProfile();
      }
    });
    return () => {
      active = false;
    };
  }, [fetchProfile]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) {
        loadDna(selectedFormat);
      }
    });
    return () => {
      active = false;
    };
  }, [loadDna, selectedFormat]);

  const filteredHistory = useMemo(() => {
    if (selectedFormat === 'ALL') return history;
    return history.filter((h) => {
      const f = (h.format || '').toUpperCase();
      if (selectedFormat === 'T20') return f === 'T20' || f === 'T10';
      if (selectedFormat === 'ODI') return f === 'ODI' || f === 'CUSTOM';
      return true;
    });
  }, [history, selectedFormat]);

  const displayStats = useMemo(() => {
    if (!playerData) return null;
    const baseCareer = playerData.career || {};

    if (selectedFormat === 'ALL') {
      const b = baseCareer.batting || {};
      const bw = baseCareer.bowling || {};
      const fld = baseCareer.fielding || {};

      const allBatInn = b.innings ?? b.matches ?? 0;
      const outs = Math.max(0, allBatInn - (b.notOuts || 0));
      const avg = outs > 0 ? parseFloat(((b.runs || 0) / outs).toFixed(2)) : b.runs || 0;
      const sr = b.balls > 0 ? parseFloat((((b.runs || 0) / b.balls) * 100).toFixed(2)) : 0;

      const totalBallsBowled = toBalls(bw.overs || 0);
      const econ = totalBallsBowled > 0 ? parseFloat((((bw.runsConceded || 0) / totalBallsBowled) * 6).toFixed(2)) : 0;

      const allMatches = b.matches || baseCareer.matches || 0;
      const allBowlInn = bw.innings ?? 0;

      return {
        matches: allMatches,
        wins: baseCareer.wins || 0,
        losses: baseCareer.losses || 0,
        mvps: baseCareer.mvps || 0,
        batting: {
          matches: allMatches,
          innings: allBatInn,
          runs: b.runs || 0,
          balls: b.balls || 0,
          avg,
          sr,
          highestScore: b.highestScore || 0,
          fifties: b.fifties || 0,
          hundreds: b.hundreds || 0,
          fastestFifty: b.fastestFifty || null,
          fastestHundred: b.fastestHundred || null,
          fours: b.fours || 0,
          sixes: b.sixes || 0,
          ducks: b.ducks || 0,
          notOuts: b.notOuts || 0,
        },
        bowling: {
          matches: allMatches,
          innings: allBowlInn,
          wickets: bw.wickets || 0,
          overs: bw.overs || 0,
          econ,
          maidens: bw.maidens || 0,
          runsConceded: bw.runsConceded || 0,
          fiveWickets: bw.fiveWickets || 0,
          hattricks: bw.hattricks || 0,
          bestBowling: (bw.bestBowling && (bw.bestBowling.wickets > 0 || bw.bestBowling.runs > 0))
            ? bw.bestBowling
            : (() => {
                let bwW = 0;
                let bwR = 0;
                for (const h of history) {
                  const w = h.bowling?.wickets || 0;
                  const r = h.bowling?.runsConceded || 0;
                  if (w > bwW || (w === bwW && (bwR === 0 || r < bwR))) {
                    bwW = w;
                    bwR = r;
                  }
                }
                return { wickets: bwW, runs: bwR };
              })(),
        },
        fielding: {
          catches: fld.catches || 0,
          stumpings: fld.stumpings || 0,
          runOuts: fld.runOuts || 0,
        },
      };
    }

    // Compute format-specific stats directly from filtered match history
    let runs = 0;
    let balls = 0;
    let fours = 0;
    let sixes = 0;
    let highestScore = 0;
    let fifties = 0;
    let hundreds = 0;
    let ducks = 0;
    let notOuts = 0;

    let wickets = 0;
    let overs = 0;
    let runsConceded = 0;
    let maidens = 0;
    let fiveWickets = 0;
    let hattricks = 0;
    let bestWickets = 0;
    let bestRuns = 999;

    let catches = 0;
    let stumpings = 0;
    let runOuts = 0;
    let mvps = 0;

    let battingInnings = 0;
    let bowlingInnings = 0;

    filteredHistory.forEach((h) => {
      const bat = h.batting || {};
      const bowl = h.bowling || {};
      const fld = h.fielding || {};

      if (!bat.didNotBat && (bat.balls > 0 || bat.runs > 0 || (bat.outStatus && !bat.outStatus.toLowerCase().includes('did not')))) {
        battingInnings += 1;
      }
      if (!bowl.didNotBowl && (bowl.overs > 0 || bowl.runsConceded > 0 || bowl.wickets > 0)) {
        bowlingInnings += 1;
      }

      runs += bat.runs || 0;
      balls += bat.balls || 0;
      fours += bat.fours || 0;
      sixes += bat.sixes || 0;

      if ((bat.runs || 0) > highestScore) highestScore = bat.runs;
      if ((bat.runs || 0) >= 100) hundreds += 1;
      else if ((bat.runs || 0) >= 50) fifties += 1;

      const st = (bat.outStatus || '').toLowerCase();
      if (st.includes('not out') || st === 'not_out') notOuts += 1;
      if (bat.runs === 0 && !bat.didNotBat && (st.includes('out') || st.includes('bowled') || st.includes('caught') || st.includes('lbw'))) {
        ducks += 1;
      }

      wickets += bowl.wickets || 0;
      overs = addCricketOvers(overs, bowl.overs || 0);
      runsConceded += bowl.runsConceded || 0;
      maidens += bowl.maidens || 0;

      let hist5W = bowl.fiveWickets || 0;
      if (hist5W <= 0 && (bowl.wickets || 0) >= 5) hist5W = 1;
      fiveWickets += hist5W;
      hattricks += bowl.hattricks || 0;

      if (bowl.wickets > bestWickets || (bowl.wickets === bestWickets && bowl.runsConceded < bestRuns)) {
        bestWickets = bowl.wickets;
        bestRuns = bowl.runsConceded;
      }

      catches += fld.catches || 0;
      stumpings += fld.stumpings || 0;
      runOuts += fld.runOuts || 0;

      if (h.isMvp) mvps += 1;
    });

    const outs = Math.max(0, battingInnings - notOuts);
    const avg = outs > 0 ? parseFloat((runs / outs).toFixed(2)) : runs;
    const sr = balls > 0 ? parseFloat(((runs / balls) * 100).toFixed(2)) : 0;
    const totalBallsBowled = toBalls(overs);
    const econ = totalBallsBowled > 0 ? parseFloat(((runsConceded / totalBallsBowled) * 6).toFixed(2)) : 0;

    const totalMatches = filteredHistory.length;
    const totalBattingInnings = battingInnings;
    const totalBowlingInnings = bowlingInnings;

    return {
      matches: totalMatches,
      wins: playerData?.career?.wins || 0,
      losses: playerData?.career?.losses || 0,
      mvps,
      batting: {
        matches: totalMatches,
        innings: totalBattingInnings,
        runs,
        balls,
        avg,
        sr,
        highestScore,
        fifties,
        hundreds,
        fastestFifty: playerData?.career?.batting?.fastestFifty || null,
        fastestHundred: playerData?.career?.batting?.fastestHundred || null,
        fours,
        sixes,
        ducks,
        notOuts,
      },
      bowling: {
        matches: totalMatches,
        innings: totalBowlingInnings,
        wickets,
        overs: parseFloat(overs.toFixed(1)),
        econ,
        maidens,
        runsConceded,
        fiveWickets,
        hattricks,
        bestBowling: { wickets: bestWickets, runs: bestRuns === 999 ? 0 : bestRuns },
      },
      fielding: { catches, stumpings, runOuts },
    };
  }, [playerData, filteredHistory, selectedFormat]);

  // Achievement Badges derivation - Separate 🏏 Batting and 🎳 Bowling milestones
  const { battingBadges, bowlingBadges } = useMemo(() => {
    if (!playerData?.career) return { battingBadges: [], bowlingBadges: [] };
    const c = playerData.career;
    const bat = c.batting || {};
    const bowl = c.bowling || {};

    const batInnings = bat.innings ?? bat.matches ?? 0;
    const outs = Math.max(0, batInnings - (bat.notOuts || 0));
    const avg = outs > 0 ? bat.runs / outs : (bat.runs || 0);
    const sr = bat.balls > 0 ? (bat.runs / bat.balls) * 100 : 0;

    const bowlOvers = bowl.overs || 0;
    const bowlBalls = toBalls(bowlOvers);
    const bowlRuns = bowl.runsConceded || 0;
    const bowlEcon = bowlBalls > 0 ? (bowlRuns / bowlBalls) * 6 : 0;
    const bowlWkts = bowl.wickets || 0;
    const bowlBestW = bowl.bestBowling?.wickets || 0;
    const bowlBestR = bowl.bestBowling?.runs || 0;
    const ballsPerWkt = bowlWkts > 0 && bowlBalls > 0 ? bowlBalls / bowlWkts : 999;

    const batting: AchievementBadge[] = [
      {
        id: 'mvp_king',
        icon: '👑',
        title: 'MVP King',
        desc: 'Awarded for match-winning performances',
        unlocked: (c.mvps || 0) > 0,
        color: '#F59E0B',
        progress: `${c.mvps || 0} MVPs`,
      },
      {
        id: 'century_club',
        icon: '💯',
        title: 'Century Club',
        desc: 'Scored a majestic 100 in an innings',
        unlocked: (bat.hundreds || 0) > 0,
        color: '#10B981',
        progress: bat.fastestHundred ? `${bat.hundreds || 0} Hundreds (Fastest: ${bat.fastestHundred}b)` : `${bat.hundreds || 0} Hundreds`,
      },
      {
        id: 'fifty_factory',
        icon: '🏭',
        title: 'Fifty Factory',
        desc: 'Scored 50+ runs in a match',
        unlocked: (bat.fifties || 0) > 0,
        color: '#38BDF8',
        progress: bat.fastestFifty ? `${bat.fifties || 0} Fifties (Fastest: ${bat.fastestFifty}b)` : `${bat.fifties || 0} Fifties`,
      },
      {
        id: 'power_striker',
        icon: '⚡',
        title: 'Power Striker',
        desc: 'Career Strike Rate 150+ (min 15 balls)',
        unlocked: sr >= 150 && (bat.balls || 0) >= 15,
        color: '#EC4899',
        progress: `SR: ${sr.toFixed(1)}`,
      },
      {
        id: 'sixer_monarch',
        icon: '💥',
        title: 'Sixer Monarch',
        desc: 'Cracked 5 or more career sixes',
        unlocked: (bat.sixes || 0) >= 5,
        color: '#F97316',
        progress: `${bat.sixes || 0} Sixes`,
      },
      {
        id: 'the_finisher',
        icon: '🛡️',
        title: 'The Finisher',
        desc: 'Remained not out 2 or more times',
        unlocked: (bat.notOuts || 0) >= 2,
        color: '#14B8A6',
        progress: `${bat.notOuts || 0} Not Outs`,
      },
      {
        id: 'mr_consistent',
        icon: '📈',
        title: 'Mr. Consistent',
        desc: 'Batting average of 35.0+ in career',
        unlocked: avg >= 35 && (bat.matches || 0) >= 2,
        color: '#6366F1',
        progress: `Avg: ${avg.toFixed(1)}`,
      },
      {
        id: 'boundary_beast',
        icon: '🦁',
        title: 'Boundary Beast',
        desc: 'Smashed 15 or more career fours',
        unlocked: (bat.fours || 0) >= 15,
        color: '#EAB308',
        progress: `${bat.fours || 0} Fours`,
      },
      {
        id: 'run_machine',
        icon: '🏃',
        title: 'Run Machine',
        desc: 'Scored 100 or more career runs',
        unlocked: (bat.runs || 0) >= 100,
        color: '#06B6D4',
        progress: `${bat.runs || 0} Runs`,
      },
      {
        id: 'explosive',
        icon: '🧨',
        title: 'Explosive',
        desc: 'High score 30+ with 140+ strike rate',
        unlocked: (bat.highestScore || 0) >= 30 && sr >= 140,
        color: '#EF4444',
        progress: `HS: ${bat.highestScore || 0}`,
      },
      {
        id: 'world_no1_king',
        icon: '👑',
        title: 'World No. 1',
        desc: 'Achieved #1 spot in official ICC Rankings',
        unlocked: (c.rankingStats?.daysAtNo1 || 0) > 0,
        color: '#F59E0B',
        progress: `${c.rankingStats?.daysAtNo1 || 0} Days at #1`,
      },
      {
        id: 'dynasty_ruler',
        icon: '🏰',
        title: 'Dynasty Ruler',
        desc: 'Reigned 10+ days as World No. 1',
        unlocked: (c.rankingStats?.daysAtNo1 || 0) >= 10,
        color: '#8B5CF6',
        progress: `${c.rankingStats?.daysAtNo1 || 0}/10 Days`,
      },
    ];

    const bowling: AchievementBadge[] = [
      {
        id: 'hattrick_hero',
        icon: '🎩',
        title: 'Hat-trick Hero',
        desc: 'Took 3 or more wickets in an innings',
        unlocked: bowlBestW >= 3,
        color: '#8B5CF6',
        progress: `BBI: ${bowlBestW}/${bowlBestR}`,
      },
      {
        id: 'five_star_bowler',
        icon: '⭐',
        title: 'Five-Star Bowler',
        desc: 'Elite haul of 4+ wickets in an innings',
        unlocked: bowlBestW >= 4 || bowlWkts >= 15,
        color: '#F59E0B',
        progress: `BBI: ${bowlBestW}/${bowlBestR}`,
      },
      {
        id: 'wicket_king',
        icon: '👑',
        title: 'Wicket King',
        desc: 'Scalped 10 or more career wickets',
        unlocked: bowlWkts >= 10,
        color: '#EC4899',
        progress: `${bowlWkts} Wickets`,
      },
      {
        id: 'strike_machine',
        icon: '⚡',
        title: 'Strike Machine',
        desc: 'Takes a wicket every 18 balls or fewer',
        unlocked: bowlWkts >= 3 && ballsPerWkt <= 18,
        color: '#3B82F6',
        progress: `${ballsPerWkt < 999 ? ballsPerWkt.toFixed(1) : 0} balls/wkt`,
      },
      {
        id: 'economy_king',
        icon: '🔒',
        title: 'Economy King',
        desc: 'Maintained economy under 7.5 (min 4 ov)',
        unlocked: bowlOvers >= 4 && bowlEcon <= 7.5 && bowlEcon > 0,
        color: '#10B981',
        progress: `Econ: ${bowlEcon.toFixed(2)}`,
      },
      {
        id: 'death_destroyer',
        icon: '☠️',
        title: 'Death Destroyer',
        desc: 'Clinched 4+ career wickets with wins',
        unlocked: bowlWkts >= 4 && (c.wins || 0) >= 1,
        color: '#DC2626',
        progress: `${bowlWkts} Wickets`,
      },
      {
        id: 'dot_ball_king',
        icon: '🛑',
        title: 'Dot Ball King',
        desc: 'Bowled 1+ maiden overs or tight spells',
        unlocked: (bowl.maidens || 0) >= 1 || (bowlOvers >= 3 && bowlEcon <= 6.0 && bowlEcon > 0),
        color: '#06B6D4',
        progress: `${bowl.maidens || 0} Maidens`,
      },
      {
        id: 'bowling_beast',
        icon: '🦁',
        title: 'Bowling Beast',
        desc: 'Snared 5 or more career wickets',
        unlocked: bowlWkts >= 5,
        color: '#F97316',
        progress: `${bowlWkts} Wickets`,
      },
      {
        id: 'spell_master',
        icon: '🎯',
        title: 'Spell Master',
        desc: 'Delivered spell of 3+ wkts under 30 runs',
        unlocked: bowlBestW >= 3 && bowlBestR <= 30,
        color: '#A855F7',
        progress: `BBI: ${bowlBestW}/${bowlBestR}`,
      },
      {
        id: 'yorker_king',
        icon: '🚀',
        title: 'Yorker King',
        desc: 'Bowled 8 or more disciplined overs',
        unlocked: bowlOvers >= 8 || (bowlWkts >= 4 && bowlOvers >= 4),
        color: '#14B8A6',
        progress: `${bowlOvers} Overs`,
      },
      {
        id: 'world_no1_king_bowl',
        icon: '👑',
        title: 'World No. 1',
        desc: 'Achieved #1 spot in official ICC Rankings',
        unlocked: (c.rankingStats?.daysAtNo1 || 0) > 0,
        color: '#F59E0B',
        progress: `${c.rankingStats?.daysAtNo1 || 0} Days at #1`,
      },
      {
        id: 'dynasty_ruler_bowl',
        icon: '🏰',
        title: 'Dynasty Ruler',
        desc: 'Reigned 10+ days as World No. 1',
        unlocked: (c.rankingStats?.daysAtNo1 || 0) >= 10,
        color: '#8B5CF6',
        progress: `${c.rankingStats?.daysAtNo1 || 0}/10 Days`,
      },
    ];

    return { battingBadges: batting, bowlingBadges: bowling };
  }, [playerData]);

  const runsChartData = useMemo(
    () => filteredHistory.map((h) => ({ date: h.date, value: h.batting?.runs || h.runs || 0 })),
    [filteredHistory]
  );
  const wicketsChartData = useMemo(
    () => filteredHistory.map((h) => ({ date: h.date, value: h.bowling?.wickets || h.wickets || 0 })),
    [filteredHistory]
  );
  const srChartData = useMemo(
    () => filteredHistory.map((h) => ({ date: h.date, value: h.batting?.strikeRate || h.strikeRate || 0 })),
    [filteredHistory]
  );
  const econChartData = useMemo(
    () => filteredHistory.map((h) => ({ date: h.date, value: h.bowling?.economy || h.economy || 0 })),
    [filteredHistory]
  );

  if (isLoading) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <ListSkeletonGroup count={5} itemHeight={96} />
      </View>
    );
  }

  if (errorMsg && !playerData) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <ErrorStateView message={errorMsg} onRetry={fetchProfile} />
      </View>
    );
  }

  if (!playerData) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <ErrorStateView title="Player not found" message="Player profile not found or has been removed." onRetry={fetchProfile} />
      </View>
    );
  }

  const emptyStats = {
    matches: 0,
    wins: 0,
    losses: 0,
    mvps: 0,
    batting: {
      matches: 0,
      innings: 0,
      runs: 0,
      balls: 0,
      avg: 0,
      sr: 0,
      highestScore: 0,
      fifties: 0,
      hundreds: 0,
      fastestFifty: null,
      fastestHundred: null,
      fours: 0,
      sixes: 0,
      ducks: 0,
      notOuts: 0,
    },
    bowling: {
      matches: 0,
      innings: 0,
      wickets: 0,
      overs: 0,
      econ: 0,
      maidens: 0,
      runsConceded: 0,
      fiveWickets: 0,
      hattricks: 0,
      bestBowling: { wickets: 0, runs: 0 },
    },
    fielding: {
      catches: 0,
      stumpings: 0,
      runOuts: 0,
    },
  };

  const { player, insights } = playerData;
  const stats = displayStats || emptyStats;
  const batting = stats.batting;
  const bowling = stats.bowling;
  const fielding = stats.fielding;

  const winRate =
    stats.matches > 0 && stats.wins + stats.losses > 0
      ? Math.round((stats.wins / (stats.wins + stats.losses)) * 100)
      : null;

  return (
    <ScrollView style={[styles.container, { backgroundColor: colors.background }]} contentContainerStyle={styles.content}>
      {/* 1. Header Profile Card with National Flag & IPL Franchise Logo */}
      <Card style={[styles.profileHeaderCard, { borderColor: colors.border }]}>
        <View style={styles.headerRow}>
          {/* Avatar / Profile Initials */}
          <View style={[styles.largeAvatar, { backgroundColor: colors.surfaceLighter, borderColor: colors.primary + '55', borderWidth: 2 }]}>
            <Text style={[styles.largeAvatarText, { color: colors.primary }]}>
              {player.name ? player.name[0].toUpperCase() : 'P'}
            </Text>
          </View>

          {/* Name & Country / Team Badges */}
          <View style={styles.headerInfo}>
            <View style={styles.nameRow}>
              <Text style={[styles.playerName, { color: colors.text }]}>{player.name}</Text>
              {/* Authentic Country Flag Badge */}
              <View style={styles.flagBadge}>
                <TeamLogo
                  playerName={player.name}
                  teamId={player.nationalTeamId}
                  country={player.country}
                  size={24}
                  borderRadius={12}
                />
                <Text style={[styles.flagLabel, { color: colors.secondary || '#38BDF8' }]}>
                  {player.country || (player.nationalTeamId ? player.nationalTeamId.replace('INT_', '') : 'IND')}
                </Text>
              </View>
            </View>

            {/* Franchise Team / Aliases */}
            <View style={styles.tagsRow}>
              {player.iplTeamId && (
                <View style={[styles.franchiseBadge, { backgroundColor: colors.surfaceLighter, borderColor: colors.borderLight }]}>
                  <TeamLogo teamId={player.iplTeamId} size={18} borderRadius={9} />
                  <Text style={[styles.franchiseText, { color: colors.text }]}>
                    {player.iplTeamId.replace('IPL_', '')}
                  </Text>
                </View>
              )}
              {player.aliases?.length > 1 && (
                <Text style={[styles.aliasesLabel, { color: colors.textMuted }]} numberOfLines={1}>
                  aka {player.aliases.filter((a: string) => a.toLowerCase() !== player.name.toLowerCase()).slice(0, 2).join(', ')}
                </Text>
              )}
            </View>
          </View>
        </View>

        {/* Quick Career Summary Row */}
        <View style={[styles.recordsRow, { borderTopColor: colors.border }]}>
          <View style={styles.recordStat}>
            <Text style={[styles.recordValue, { color: colors.text }]}>{stats.matches || 0}</Text>
            <Text style={[styles.recordLabel, { color: colors.textMuted }]}>Matches</Text>
          </View>
          <View style={styles.recordStat}>
            <Text style={[styles.recordValue, { color: colors.primary }]}>{batting.innings ?? stats.matches ?? 0}</Text>
            <Text style={[styles.recordLabel, { color: colors.textMuted }]}>Bat Inn</Text>
          </View>
          <View style={styles.recordStat}>
            <Text style={[styles.recordValue, { color: colors.secondary || '#38BDF8' }]}>{bowling.innings ?? 0}</Text>
            <Text style={[styles.recordLabel, { color: colors.textMuted }]}>Bowl Inn</Text>
          </View>
          <View style={styles.recordStat}>
            <Text style={[styles.recordValue, { color: '#F59E0B' }]}>{stats.mvps || 0}</Text>
            <Text style={[styles.recordLabel, { color: colors.textMuted }]}>👑 MVPs</Text>
          </View>
          {winRate !== null && (
            <View style={styles.recordStat}>
              <Text style={[styles.recordValue, { color: '#10B981' }]}>{winRate}%</Text>
              <Text style={[styles.recordLabel, { color: colors.textMuted }]}>Win %</Text>
            </View>
          )}
        </View>
      </Card>

      {/* ICC Crown Dynasty Card (Days at World #1) */}
      {playerData?.career?.rankingStats && playerData.career.rankingStats.daysAtNo1 > 0 && (
        <Card
          style={[
            styles.dynastyCard,
            {
              backgroundColor: isDarkMode ? '#1e1b4b' : '#f5f3ff',
              borderColor: '#F59E0B',
              borderWidth: 1.5,
            },
          ]}
        >
          <View style={styles.dynastyHeader}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={{ fontSize: 20 }}>👑</Text>
              <Text style={[styles.dynastyTitle, { color: colors.text }]}>ICC World #1 Crown Reign</Text>
            </View>
            {playerData.career.rankingStats.isCurrentlyNo1 ? (
              <View style={styles.reigningBadge}>
                <Text style={styles.reigningBadgeText}>👑 REIGNING #1</Text>
              </View>
            ) : (
              <View style={[styles.reigningBadge, { backgroundColor: isDarkMode ? '#334155' : '#e2e8f0' }]}>
                <Text style={[styles.reigningBadgeText, { color: colors.text }]}>FORMER #1</Text>
              </View>
            )}
          </View>

          <View style={styles.dynastyStatsRow}>
            <View style={styles.dynastyStatBox}>
              <Text style={[styles.dynastyStatVal, { color: '#F59E0B' }]}>
                {playerData.career.rankingStats.daysAtNo1}
              </Text>
              <Text style={[styles.dynastyStatLbl, { color: colors.textMuted }]}>Days Ranked World #1</Text>
            </View>

            <View style={styles.dynastyDivider} />

            <View style={styles.dynastyStatBox}>
              <Text style={[styles.dynastyStatVal, { color: '#10B981' }]}>
                {playerData.career.rankingStats.longestReignDays || playerData.career.rankingStats.daysAtNo1}d
              </Text>
              <Text style={[styles.dynastyStatLbl, { color: colors.textMuted }]}>Longest Unbroken Streak</Text>
            </View>
          </View>

          {/* Current Category Badges if reigning */}
          {playerData.career.rankingStats.currentNo1Categories &&
            playerData.career.rankingStats.currentNo1Categories.length > 0 && (
              <View style={styles.currentCategoriesRow}>
                <Text style={[styles.currentCatLabel, { color: colors.textMuted }]}>Current Crown:</Text>
                {playerData.career.rankingStats.currentNo1Categories.map((cName: string, idx: number) => (
                  <View key={idx} style={styles.currentCatPill}>
                    <Text style={styles.currentCatPillText}>🏆 {cName}</Text>
                  </View>
                ))}
              </View>
            )}

          {/* Category Breakdown Chips */}
          {playerData.career.rankingStats.breakdown &&
            playerData.career.rankingStats.breakdown.filter((b: any) => b.daysAtNo1 > 0).length > 0 && (
              <View style={{ marginTop: 10, flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {playerData.career.rankingStats.breakdown
                  .filter((b: any) => b.daysAtNo1 > 0)
                  .map((item: any, idx: number) => (
                    <View
                      key={idx}
                      style={[
                        styles.breakdownChip,
                        {
                          backgroundColor: colors.surface,
                          borderColor: item.isCurrentNo1 ? '#F59E0B' : colors.border,
                        },
                      ]}
                    >
                      <Text style={[styles.breakdownChipText, { color: colors.text }]}>
                        {item.format} {item.category}:{' '}
                        <Text style={{ fontWeight: '800', color: '#F59E0B' }}>
                          {item.daysAtNo1} Days at #1
                        </Text>
                      </Text>
                    </View>
                  ))}
              </View>
            )}
        </Card>
      )}

      {/* 2. Format Selector Tabs (All Formats / T20 / ODI) */}
      <View style={[styles.formatTabsCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[styles.formatTabsLabel, { color: colors.textMuted }]}>FORMAT DIVISION:</Text>
        <View style={styles.formatTabsRow}>
          {(['ALL', 'T20', 'ODI'] as FormatFilter[]).map((fmt) => {
            const isSelected = selectedFormat === fmt;
            return (
              <TouchableOpacity
                key={fmt}
                activeOpacity={0.8}
                onPress={() => setSelectedFormat(fmt)}
                style={[
                  styles.formatTabBtn,
                  isSelected && { backgroundColor: colors.primary },
                  !isSelected && { backgroundColor: colors.surfaceLighter, borderColor: colors.border, borderWidth: 1 },
                ]}
              >
                <Text
                  style={[
                    styles.formatTabBtnText,
                    { color: isSelected ? '#FFF' : colors.text },
                  ]}
                >
                  {fmt === 'ALL' ? '🌐 All Formats' : fmt === 'T20' ? '🏏 T20 / T10' : '🏆 ODI / Custom'}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* 3. Milestones & Trophy Cabinet (Achievement Badges) */}
      <View style={styles.sectionWrap}>
        <View style={styles.sectionHeaderRow}>
          <Text style={[styles.sectionHeading, { color: colors.text }]}>🏆 Career Milestones & Badges</Text>
          <Text style={[styles.sectionBadgeCount, { color: colors.primary, backgroundColor: colors.primary + '20' }]}>
            {(milestonesCategory === 'batting' ? battingBadges : bowlingBadges).filter((b) => b.unlocked).length}/{(milestonesCategory === 'batting' ? battingBadges : bowlingBadges).length} Unlocked
          </Text>
        </View>

        {/* Milestone Category Switcher: 🏏 Batting / 🎳 Bowling */}
        <View style={styles.milestoneCategoryRow}>
          <TouchableOpacity
            style={[
              styles.milestoneCategoryBtn,
              { backgroundColor: colors.surface, borderColor: colors.border },
              milestonesCategory === 'batting' && { backgroundColor: colors.primary, borderColor: colors.primary }
            ]}
            onPress={() => setMilestonesCategory('batting')}
          >
            <Text
              style={[
                styles.milestoneCategoryBtnText,
                { color: milestonesCategory === 'batting' ? '#fff' : colors.textMuted },
                milestonesCategory === 'batting' && { fontWeight: '800' }
              ]}
            >
              🏏 Batting ({battingBadges.filter((b) => b.unlocked).length}/{battingBadges.length})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.milestoneCategoryBtn,
              { backgroundColor: colors.surface, borderColor: colors.border },
              milestonesCategory === 'bowling' && { backgroundColor: colors.primary, borderColor: colors.primary }
            ]}
            onPress={() => setMilestonesCategory('bowling')}
          >
            <Text
              style={[
                styles.milestoneCategoryBtnText,
                { color: milestonesCategory === 'bowling' ? '#fff' : colors.textMuted },
                milestonesCategory === 'bowling' && { fontWeight: '800' }
              ]}
            >
              🎳 Bowling ({bowlingBadges.filter((b) => b.unlocked).length}/{bowlingBadges.length})
            </Text>
          </TouchableOpacity>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.badgesScroll}
        >
          {(milestonesCategory === 'batting' ? battingBadges : bowlingBadges).map((badge) => (
            <View
              key={badge.id}
              style={[
                styles.badgeCard,
                {
                  backgroundColor: colors.surface,
                  borderColor: badge.unlocked ? badge.color : colors.border,
                  opacity: badge.unlocked ? 1 : 0.6,
                },
              ]}
            >
              <View
                style={[
                  styles.badgeIconWrap,
                  { backgroundColor: badge.unlocked ? badge.color + '25' : colors.surfaceLighter },
                ]}
              >
                <Text style={styles.badgeIcon}>{badge.icon}</Text>
              </View>
              <Text style={[styles.badgeTitle, { color: colors.text }]} numberOfLines={1}>
                {badge.title}
              </Text>
              <Text style={[styles.badgeDesc, { color: colors.textMuted }]} numberOfLines={2}>
                {badge.desc}
              </Text>
              <View
                style={[
                  styles.badgeStatusPill,
                  { backgroundColor: badge.unlocked ? badge.color + '20' : colors.surfaceLighter },
                ]}
              >
                <Text
                  style={[
                    styles.badgeStatusText,
                    { color: badge.unlocked ? badge.color : colors.textMuted },
                  ]}
                >
                  {badge.unlocked ? `✓ ${badge.progress || 'Unlocked'}` : '🔒 Locked'}
                </Text>
              </View>
            </View>
          ))}
        </ScrollView>
      </View>

      {/* 4. AI Career Intelligence Section */}
      {insights && (
        <View style={styles.insightsSection}>
          <Text style={[styles.sectionHeading, { color: colors.primary }]}>⚡ AI Career Intelligence</Text>
          <Card style={[styles.insightsCard, { borderColor: colors.primary + '40', backgroundColor: colors.surface }]}>
            {insights.summary ? (
              <Text style={[styles.insightsSummary, { color: colors.text }]}>{insights.summary}</Text>
            ) : null}

            {insights.strengths && insights.strengths.length > 0 && (
              <View style={styles.insightGroup}>
                <Text style={[styles.insightGroupLabel, { color: '#00ff88' }]}>Key Strengths</Text>
                {insights.strengths.map((s: string, idx: number) => (
                  <View key={idx} style={styles.bulletRow}>
                    <Text style={{ color: '#00ff88', marginRight: 6 }}>✓</Text>
                    <Text style={[styles.bulletText, { color: colors.text }]}>{s}</Text>
                  </View>
                ))}
              </View>
            )}

            {insights.weaknesses && insights.weaknesses.length > 0 && (
              <View style={styles.insightGroup}>
                <Text style={[styles.insightGroupLabel, { color: '#ffaa00' }]}>Areas to Watch</Text>
                {insights.weaknesses.map((w: string, idx: number) => (
                  <View key={idx} style={styles.bulletRow}>
                    <Text style={{ color: '#ffaa00', marginRight: 6 }}>!</Text>
                    <Text style={[styles.bulletText, { color: colors.text }]}>{w}</Text>
                  </View>
                ))}
              </View>
            )}

            {insights.suggestions && insights.suggestions.length > 0 && (
              <View style={styles.insightGroup}>
                <Text style={[styles.insightGroupLabel, { color: colors.secondary || '#38bdf8' }]}>Coaching Recommendations</Text>
                {insights.suggestions.map((sg: string, idx: number) => (
                  <View key={idx} style={styles.bulletRow}>
                    <Text style={{ color: colors.secondary || '#38bdf8', marginRight: 6 }}>➔</Text>
                    <Text style={[styles.bulletText, { color: colors.textMuted }]}>{sg}</Text>
                  </View>
                ))}
              </View>
            )}
          </Card>
        </View>
      )}

      {/* 4B. Player DNA Intelligence & Quick AI Analyst Link */}
      <PlayerDnaCard
        dna={dnaData}
        loading={dnaLoading}
        error={dnaError}
        onRetry={() => loadDna(selectedFormat)}
        onSelectSimilarPlayer={(simId) =>
          router.push({ pathname: '/player-career', params: { id: simId } })
        }
      />
      <TouchableOpacity
        style={{
          marginTop: 4,
          marginBottom: 14,
          paddingVertical: 11,
          borderRadius: 12,
          backgroundColor: colors.accent,
          borderWidth: 1,
          borderColor: colors.primary + '55',
          alignItems: 'center',
        }}
        onPress={() =>
          router.push({
            pathname: '/(drawer)/ai-analyst' as any,
            params: {
              playerId: playerId || '',
              prompt: `Analyze ${playerData?.player?.fullName || playerData?.player?.name || 'this player'} across formats`,
            },
          })
        }
      >
        <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '900' }}>
          Ask AI Cricket Analyst About This Player
        </Text>
      </TouchableOpacity>

      {/* 5. Batting Statistics Card */}
      <Text style={[styles.sectionHeading, { color: colors.text }]}>Batting Statistics ({selectedFormat})</Text>
      <Card style={styles.statsGridCard}>
        <View style={styles.gridRow}>
          <View style={styles.gridCol}>
            <Text style={[styles.gridVal, { color: colors.primary }]}>{stats.matches || 0}</Text>
            <Text style={[styles.gridLabel, { color: colors.textMuted }]}>Matches</Text>
          </View>
          <View style={styles.gridCol}>
            <Text style={[styles.gridVal, { color: colors.primary }]}>{batting.innings ?? stats.matches ?? 0}</Text>
            <Text style={[styles.gridLabel, { color: colors.textMuted }]}>Innings (Inn)</Text>
          </View>
          <View style={styles.gridCol}>
            <Text style={[styles.gridVal, { color: colors.text }]}>{batting.runs || 0}</Text>
            <Text style={[styles.gridLabel, { color: colors.textMuted }]}>Runs</Text>
          </View>
        </View>
        <View style={[styles.gridRow, { marginTop: 16 }]}>
          <View style={styles.gridCol}>
            <Text style={[styles.gridVal, { color: colors.text }]}>{batting.avg}</Text>
            <Text style={[styles.gridLabel, { color: colors.textMuted }]}>Average</Text>
          </View>
          <View style={styles.gridCol}>
            <Text style={[styles.gridVal, { color: colors.text }]}>{batting.sr}</Text>
            <Text style={[styles.gridLabel, { color: colors.textMuted }]}>Strike Rate</Text>
          </View>
          <View style={styles.gridCol}>
            <Text style={[styles.gridVal, { color: colors.text }]}>{batting.highestScore || 0}</Text>
            <Text style={[styles.gridLabel, { color: colors.textMuted }]}>Highest Score</Text>
          </View>
        </View>
        <View style={[styles.gridRow, { marginTop: 16 }]}>
          <View style={styles.gridCol}>
            <Text style={[styles.gridVal, { color: colors.text }]}>{batting.fifties || 0}</Text>
            <Text style={[styles.gridLabel, { color: colors.textMuted }]}>50s</Text>
          </View>
          <View style={styles.gridCol}>
            <Text style={[styles.gridVal, { color: colors.text }]}>{batting.hundreds || 0}</Text>
            <Text style={[styles.gridLabel, { color: colors.textMuted }]}>100s</Text>
          </View>
          <View style={styles.gridCol}>
            <Text style={[styles.gridVal, { color: colors.text }]}>{batting.balls || 0}</Text>
            <Text style={[styles.gridLabel, { color: colors.textMuted }]}>Balls Faced</Text>
          </View>
        </View>
        <View style={[styles.gridRow, { marginTop: 16 }]}>
          <View style={styles.gridCol}>
            <Text style={[styles.gridVal, { color: colors.text }]}>{batting.fours || 0}</Text>
            <Text style={[styles.gridLabel, { color: colors.textMuted }]}>Fours (4s)</Text>
          </View>
          <View style={styles.gridCol}>
            <Text style={[styles.gridVal, { color: colors.text }]}>{batting.sixes || 0}</Text>
            <Text style={[styles.gridLabel, { color: colors.textMuted }]}>Sixes (6s)</Text>
          </View>
          <View style={styles.gridCol}>
            <Text style={[styles.gridVal, { color: colors.text }]}>{batting.ducks || 0}</Text>
            <Text style={[styles.gridLabel, { color: colors.textMuted }]}>Ducks</Text>
          </View>
        </View>
        <View style={[styles.gridRow, { marginTop: 16 }]}>
          <View style={styles.gridCol}>
            <Text style={[styles.gridVal, { color: colors.primary }]}>
              {batting.fastestFifty ? `${batting.fastestFifty}b` : '—'}
            </Text>
            <Text style={[styles.gridLabel, { color: colors.textMuted }]}>⚡ Fastest 50</Text>
          </View>
          <View style={styles.gridCol}>
            <Text style={[styles.gridVal, { color: '#10B981' }]}>
              {batting.fastestHundred ? `${batting.fastestHundred}b` : '—'}
            </Text>
            <Text style={[styles.gridLabel, { color: colors.textMuted }]}>💯 Fastest 100</Text>
          </View>
          <View style={styles.gridCol}>
            <Text style={[styles.gridVal, { color: colors.text }]}>{batting.notOuts || 0}</Text>
            <Text style={[styles.gridLabel, { color: colors.textMuted }]}>Not Outs</Text>
          </View>
        </View>
      </Card>

      {/* 6. Bowling Statistics Card */}
      <Text style={[styles.sectionHeading, { color: colors.text }]}>Bowling Statistics ({selectedFormat})</Text>
      <Card style={styles.statsGridCard}>
        <View style={styles.gridRow}>
          <View style={styles.gridCol}>
            <Text style={[styles.gridVal, { color: colors.secondary || '#38BDF8' }]}>{stats.matches || 0}</Text>
            <Text style={[styles.gridLabel, { color: colors.textMuted }]}>Matches</Text>
          </View>
          <View style={styles.gridCol}>
            <Text style={[styles.gridVal, { color: colors.secondary || '#38BDF8' }]}>{bowling.innings ?? 0}</Text>
            <Text style={[styles.gridLabel, { color: colors.textMuted }]}>Innings (Inn)</Text>
          </View>
          <View style={styles.gridCol}>
            <Text style={[styles.gridVal, { color: colors.text }]}>{bowling.wickets || 0}</Text>
            <Text style={[styles.gridLabel, { color: colors.textMuted }]}>Wickets</Text>
          </View>
        </View>
        <View style={[styles.gridRow, { marginTop: 16 }]}>
          <View style={styles.gridCol}>
            <Text style={[styles.gridVal, { color: colors.text }]}>{bowling.overs || 0}</Text>
            <Text style={[styles.gridLabel, { color: colors.textMuted }]}>Overs</Text>
          </View>
          <View style={styles.gridCol}>
            <Text style={[styles.gridVal, { color: colors.text }]}>{bowling.econ}</Text>
            <Text style={[styles.gridLabel, { color: colors.textMuted }]}>Economy</Text>
          </View>
          <View style={styles.gridCol}>
            <Text style={[styles.gridVal, { color: colors.text }]}>
              {bowling.bestBowling?.wickets || 0}/{bowling.bestBowling?.runs || 0}
            </Text>
            <Text style={[styles.gridLabel, { color: colors.textMuted }]}>Best Bowling</Text>
          </View>
        </View>
        <View style={[styles.gridRow, { marginTop: 16 }]}>
          <View style={styles.gridCol}>
            <Text style={[styles.gridVal, { color: colors.text }]}>{bowling.maidens || 0}</Text>
            <Text style={[styles.gridLabel, { color: colors.textMuted }]}>Maidens</Text>
          </View>
          <View style={styles.gridCol}>
            <Text style={[styles.gridVal, { color: colors.text }]}>{bowling.runsConceded || 0}</Text>
            <Text style={[styles.gridLabel, { color: colors.textMuted }]}>Runs Conceded</Text>
          </View>
          <View style={styles.gridCol}>
            <Text style={[styles.gridVal, { color: colors.text }]}>
              {bowling.wickets > 0 ? (bowling.runsConceded / bowling.wickets).toFixed(1) : '—'}
            </Text>
            <Text style={[styles.gridLabel, { color: colors.textMuted }]}>Bowling Avg</Text>
          </View>
        </View>
        <View style={[styles.gridRow, { marginTop: 16 }]}>
          <View style={styles.gridCol}>
            <Text style={[styles.gridVal, { color: '#f59e0b' }]}>{bowling.fiveWickets || 0}</Text>
            <Text style={[styles.gridLabel, { color: colors.textMuted }]}>5W Hauls</Text>
          </View>
          <View style={styles.gridCol}>
            <Text style={[styles.gridVal, { color: '#10b981' }]}>{bowling.hattricks || 0}</Text>
            <Text style={[styles.gridLabel, { color: colors.textMuted }]}>Hat-tricks</Text>
          </View>
          <View style={styles.gridCol}>
            <Text style={[styles.gridVal, { color: colors.text }]}>{bowling.innings || 0}</Text>
            <Text style={[styles.gridLabel, { color: colors.textMuted }]}>Innings Bowled</Text>
          </View>
        </View>
      </Card>

      {/* 7. Fielding Statistics Card */}
      <Text style={[styles.sectionHeading, { color: colors.text }]}>Fielding Statistics</Text>
      <Card style={styles.statsGridCard}>
        <View style={styles.gridRow}>
          <View style={styles.gridCol}>
            <Text style={[styles.gridVal, { color: colors.text }]}>{fielding.catches || 0}</Text>
            <Text style={[styles.gridLabel, { color: colors.textMuted }]}>Catches</Text>
          </View>
          <View style={styles.gridCol}>
            <Text style={[styles.gridVal, { color: colors.text }]}>{fielding.stumpings || 0}</Text>
            <Text style={[styles.gridLabel, { color: colors.textMuted }]}>Stumpings</Text>
          </View>
          <View style={styles.gridCol}>
            <Text style={[styles.gridVal, { color: colors.text }]}>{fielding.runOuts || 0}</Text>
            <Text style={[styles.gridLabel, { color: colors.textMuted }]}>Run Outs</Text>
          </View>
        </View>
      </Card>

      {/* 8. Innings-by-Innings Match Log Table */}
      <View style={styles.sectionWrap}>
        <View style={styles.sectionHeaderRow}>
          <Text style={[styles.sectionHeading, { color: colors.text }]}>
            📋 Innings Match Log ({filteredHistory.length} Matches)
          </Text>
        </View>

        {filteredHistory.length === 0 ? (
          <Card style={[styles.emptyCard, { backgroundColor: colors.surface }]}>
            <Text style={{ color: colors.textMuted, fontSize: 13, textAlign: 'center' }}>
              No matches found for {selectedFormat} format.
            </Text>
          </Card>
        ) : (
          <View style={styles.matchLogList}>
            {filteredHistory.map((m: any, idx: number) => {
              const dateStr = m.date ? new Date(m.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Match ' + (idx + 1);
              const bat = m.batting || {};
              const bowl = m.bowling || {};
              const isNotOut = (bat.outStatus || '').toLowerCase().includes('not out') || (bat.outStatus || '').toLowerCase() === 'not_out';

              return (
                <Card
                  key={m._id ? `${m._id}-${idx}` : `${m.matchId || 'match'}-${idx}`}
                  style={[
                    styles.matchLogCard,
                    {
                      backgroundColor: colors.surface,
                      borderColor: m.isMvp ? '#F59E0B66' : colors.border,
                    },
                  ]}
                >
                  {/* Match Log Header */}
                  <View style={styles.matchLogHeader}>
                    <View style={styles.matchLogHeaderLeft}>
                      <View style={[styles.formatBadge, { backgroundColor: colors.surfaceLighter }]}>
                        <Text style={[styles.formatBadgeText, { color: colors.primary }]}>
                          {m.format || 'T20'}
                        </Text>
                      </View>
                      <Text style={[styles.matchDateText, { color: colors.textMuted }]}>{dateStr}</Text>
                    </View>

                    {m.isMvp && (
                      <View style={styles.mvpPill}>
                        <Text style={styles.mvpPillText}>👑 MVP</Text>
                      </View>
                    )}
                  </View>

                  {/* Opponent & Match Title */}
                  <View style={styles.opponentRow}>
                    <Text style={[styles.vsLabel, { color: colors.textMuted }]}>vs</Text>
                    <TeamLogo
                      teamName={m.opponentTeam?.name}
                      teamId={m.opponentTeam?.teamId}
                      country={m.opponentTeam?.name}
                      size={20}
                      borderRadius={10}
                    />
                    <Text style={[styles.opponentName, { color: colors.text }]} numberOfLines={1}>
                      {m.opponentTeam?.name || 'Opponent'}
                    </Text>
                    {m.result ? (
                      <Text style={[styles.resultSnippet, { color: colors.textMuted }]} numberOfLines={1}>
                        • {m.result}
                      </Text>
                    ) : null}
                  </View>

                  {/* Player's Innings Contribution Box */}
                  <View style={[styles.contributionGrid, { backgroundColor: colors.surfaceLighter, borderColor: colors.borderLight }]}>
                    {/* Batting Box */}
                    <View style={styles.contribCol}>
                      <Text style={[styles.contribLabel, { color: colors.textMuted }]}>BATTING</Text>
                      {bat.didNotBat ? (
                        <Text style={[styles.dnbText, { color: colors.textMuted }]}>Did Not Bat</Text>
                      ) : (
                        <View style={styles.statLine}>
                          <Text style={[styles.contribScore, { color: colors.text }]}>
                            {bat.runs || 0}
                            <Text style={{ fontSize: 12, fontWeight: '400', color: colors.textMuted }}>
                              ({bat.balls || 0}b)
                            </Text>
                          </Text>
                          <Text
                            style={[
                              styles.dismissalStatus,
                              { color: isNotOut ? '#10B981' : colors.textMuted },
                            ]}
                          >
                            {isNotOut ? 'NOT OUT' : bat.outStatus ? bat.outStatus.toUpperCase() : 'OUT'}
                          </Text>
                          <Text style={[styles.subStat, { color: colors.textMuted }]}>
                            4s: {bat.fours || 0} | 6s: {bat.sixes || 0} | SR: {bat.strikeRate || 0}
                          </Text>
                        </View>
                      )}
                    </View>

                    {/* Bowling Box */}
                    <View style={styles.contribCol}>
                      <Text style={[styles.contribLabel, { color: colors.textMuted }]}>BOWLING</Text>
                      {bowl.didNotBowl || (bowl.overs === 0 && bowl.wickets === 0) ? (
                        <Text style={[styles.dnbText, { color: colors.textMuted }]}>Did Not Bowl</Text>
                      ) : (
                        <View style={styles.statLine}>
                          <Text style={[styles.contribScore, { color: colors.primary }]}>
                            {bowl.wickets || 0} - {bowl.runsConceded || 0}
                          </Text>
                          <Text style={[styles.dismissalStatus, { color: colors.textMuted }]}>
                            {bowl.overs || 0} OVERS
                          </Text>
                          <Text style={[styles.subStat, { color: colors.textMuted }]}>
                            Econ: {bowl.economy || 0} | M: {bowl.maidens || 0}
                          </Text>
                        </View>
                      )}
                    </View>
                  </View>

                  {/* Link to Full Match Details */}
                  {m.matchId && (
                    <TouchableOpacity
                      activeOpacity={0.7}
                      onPress={() => router.push({ pathname: '/match-details', params: { id: m.matchId } })}
                      style={styles.viewMatchBtn}
                    >
                      <Text style={[styles.viewMatchText, { color: colors.primary }]}>
                        View Full Scorecard ➔
                      </Text>
                    </TouchableOpacity>
                  )}
                </Card>
              );
            })}
          </View>
        )}
      </View>

      {/* 9. Performance Trends (Graphs) */}
      <Text style={[styles.sectionHeading, { color: colors.text }]}>Career Performance Trends</Text>
      <LineChart data={runsChartData} title="Runs Per Match" colorType="primary" />
      <LineChart data={srChartData} title="Batting Strike Rate" colorType="secondary" />
      <LineChart data={wicketsChartData} title="Wickets Per Match" colorType="primary" />
      <LineChart data={econChartData} title="Bowling Economy Rate" colorType="warning" />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: {
    padding: 16,
    paddingBottom: 60,
    gap: 12,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  profileHeaderCard: {
    padding: 18,
    borderRadius: 16,
    borderWidth: 1,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  largeAvatar: {
    width: 68,
    height: 68,
    borderRadius: 34,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  largeAvatarText: {
    fontSize: 28,
    fontWeight: '900',
  },
  headerInfo: {
    flex: 1,
    gap: 4,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  playerName: {
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  flagBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 12,
    backgroundColor: 'rgba(56, 189, 248, 0.12)',
  },
  flagLabel: {
    fontSize: 11,
    fontWeight: '800',
  },
  tagsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  franchiseBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1,
  },
  franchiseText: {
    fontSize: 11,
    fontWeight: '800',
  },
  aliasesLabel: {
    fontSize: 12,
  },
  recordsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    borderTopWidth: 1,
    paddingTop: 14,
    marginTop: 4,
  },
  recordStat: {
    alignItems: 'center',
  },
  recordValue: {
    fontSize: 18,
    fontWeight: '800',
  },
  recordLabel: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
    textTransform: 'uppercase',
  },
  formatTabsCard: {
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    gap: 8,
  },
  formatTabsLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  formatTabsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  formatTabBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  formatTabBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  sectionWrap: {
    marginTop: 4,
    gap: 10,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionHeading: {
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  sectionBadgeCount: {
    fontSize: 12,
    fontWeight: '800',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  milestoneCategoryRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 12,
  },
  milestoneCategoryBtn: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  milestoneCategoryBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  badgesScroll: {
    paddingVertical: 4,
    gap: 12,
  },
  badgeCard: {
    width: 155,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1.5,
    gap: 6,
  },
  badgeIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 21,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 2,
  },
  badgeIcon: {
    fontSize: 22,
  },
  badgeTitle: {
    fontSize: 14,
    fontWeight: '800',
  },
  badgeDesc: {
    fontSize: 11,
    lineHeight: 15,
  },
  badgeStatusPill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    alignSelf: 'flex-start',
    marginTop: 4,
  },
  badgeStatusText: {
    fontSize: 10,
    fontWeight: '800',
  },
  insightsSection: {
    gap: 8,
  },
  insightsCard: {
    padding: 16,
    borderWidth: 1,
    borderRadius: 14,
  },
  insightsSummary: {
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 20,
    marginBottom: 12,
  },
  insightGroup: {
    marginTop: 8,
  },
  insightGroupLabel: {
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 4,
  },
  bulletText: {
    fontSize: 13,
    lineHeight: 18,
    flex: 1,
  },
  statsGridCard: {
    padding: 16,
    borderRadius: 14,
  },
  gridRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  gridCol: {
    flex: 1,
    alignItems: 'center',
  },
  gridVal: {
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 2,
  },
  gridLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  emptyCard: {
    padding: 24,
    borderRadius: 12,
    alignItems: 'center',
  },
  matchLogList: {
    gap: 12,
  },
  matchLogCard: {
    padding: 14,
    borderRadius: 14,
    borderWidth: 1.5,
    gap: 10,
  },
  matchLogHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  matchLogHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  formatBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  formatBadgeText: {
    fontSize: 11,
    fontWeight: '800',
  },
  matchDateText: {
    fontSize: 12,
    fontWeight: '500',
  },
  mvpPill: {
    backgroundColor: '#F59E0B25',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#F59E0B',
  },
  mvpPillText: {
    color: '#F59E0B',
    fontSize: 11,
    fontWeight: '800',
  },
  opponentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  vsLabel: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  opponentName: {
    fontSize: 14,
    fontWeight: '800',
  },
  resultSnippet: {
    fontSize: 12,
    flex: 1,
  },
  contributionGrid: {
    flexDirection: 'row',
    borderRadius: 10,
    borderWidth: 1,
    padding: 10,
    gap: 12,
  },
  contribCol: {
    flex: 1,
    gap: 3,
  },
  contribLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  statLine: {
    gap: 2,
  },
  contribScore: {
    fontSize: 16,
    fontWeight: '800',
  },
  dismissalStatus: {
    fontSize: 11,
    fontWeight: '700',
  },
  subStat: {
    fontSize: 10,
    marginTop: 2,
  },
  dnbText: {
    fontSize: 12,
    fontStyle: 'italic',
    marginTop: 4,
  },
  viewMatchBtn: {
    alignSelf: 'flex-end',
    paddingTop: 2,
  },
  viewMatchText: {
    fontSize: 12,
    fontWeight: '700',
  },
  dynastyCard: {
    padding: 16,
    borderRadius: 14,
    marginBottom: 14,
  },
  dynastyHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  dynastyTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  reigningBadge: {
    backgroundColor: '#F59E0B',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  reigningBadgeText: {
    color: '#000',
    fontSize: 10,
    fontWeight: '900',
  },
  dynastyStatsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingVertical: 8,
  },
  dynastyStatBox: {
    alignItems: 'center',
    flex: 1,
  },
  dynastyStatVal: {
    fontSize: 22,
    fontWeight: '900',
  },
  dynastyStatLbl: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
  },
  dynastyDivider: {
    width: 1,
    height: 32,
    backgroundColor: 'rgba(139, 92, 246, 0.25)',
  },
  currentCategoriesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 10,
  },
  currentCatLabel: {
    fontSize: 11,
    fontWeight: '700',
  },
  currentCatPill: {
    backgroundColor: 'rgba(245, 158, 11, 0.18)',
    borderWidth: 1,
    borderColor: '#F59E0B',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  currentCatPillText: {
    color: '#F59E0B',
    fontSize: 11,
    fontWeight: '800',
  },
  breakdownChip: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
  },
  breakdownChipText: {
    fontSize: 10,
    fontWeight: '600',
  },
});

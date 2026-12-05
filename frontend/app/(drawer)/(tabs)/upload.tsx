import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TextInput, TouchableOpacity, Alert, ActivityIndicator, KeyboardAvoidingView, Platform, Modal } from 'react-native';
import { useTheme } from '../../../components/Theme';
import { Button } from '../../../components/Button';
import Card from '../../../components/Card';
import api from '../../../services/api';
import { uploadScorecard } from '../../../services/matchService';
import SyncManager from '../../../services/SyncManager';
import * as ImagePicker from 'expo-image-picker';
import { Image } from 'expo-image';
import { Swipeable } from 'react-native-gesture-handler';
import Svg, { Path } from 'react-native-svg';
import { useRouter, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { ErrorAlertModal } from '../../../components/ErrorAlertModal';
import { parseApiError, AppErrorInfo } from '../../../utils/errorHelper';
import StadiumPicker from '../../../components/StadiumPicker';
import { POPULAR_STADIUM_CHIPS } from '../../../constants/stadiums';
import { NameMappingModal } from '../../../components/NameMappingModal';
import {
  ALL_DEFAULT_MAPPINGS,
  CSK_DEFAULT_TEAM_NAME,
  CSK_DEFAULT_MASTER_ID,
  CSK_PLAYING_XI_ORDER,
  CSK_DEFAULT_BOWLERS,
  PlayerNameMappingItem,
  buildMappingLookup,
  buildTeamMappingLookup,
  resolveMappedPlayerName,
  resolveMappedTeamName,
  replaceMappedNamesInText,
  fetchNameMappings,
} from '../../../services/nameMappingService';

const TrashIcon = ({ color }: { color: string }) => (
  <Svg width="24" height="24" viewBox="0 0 24 24" fill="none">
    <Path d="M16 9v10H8V9h8m-1.5-6h-5l-1 1H5v2h14V4h-3.5l-1-1zM18 7H6v12c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7z" fill={color} />
  </Svg>
);

const CameraIcon = ({ color }: { color: string }) => (
  <Svg width="20" height="20" viewBox="0 0 24 24" fill="none">

    <Path d="M12 15a3 3 0 100-6 3 3 0 000 6z" fill={color} />
    <Path d="M9 2L7.17 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2h-3.17L15 2H9zm3 15c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5z" fill={color} />
  </Svg>
);

const GalleryIcon = ({ color }: { color: string }) => (
  <Svg width="20" height="20" viewBox="0 0 24 24" fill="none">
    <Path d="M21 19V5c0-1.1-.9-2-2-2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2zM8.5 13.5l2.5 3.01L14.5 12l4.5 6H5l3.5-4.5z" fill={color} />
  </Svg>
);

const TABS = ['Scan OCR', 'Details', 'Batting', 'Bowling', 'Review'];

const PlayerAutocomplete = ({ value, onChangeText, onBlurTransform, players, colors, styles }: any) => {
  const [showSuggestions, setShowSuggestions] = useState(false);

  const filtered = players
    .filter((p: any) => p.name.toLowerCase().includes(value.toLowerCase()) && p.name.toLowerCase() !== value.toLowerCase())
    .slice(0, 5);

  return (
    <View style={{ position: 'relative', zIndex: showSuggestions ? 999 : 1 }}>
      <TextInput
        style={[styles.input, { backgroundColor: colors.surface, color: colors.text, borderColor: colors.border }]}
        value={value}
        onChangeText={(t) => {
          onChangeText(t);
          setShowSuggestions(true);
        }}
        onFocus={() => setShowSuggestions(true)}
        onBlur={() => {
          if (onBlurTransform && value) {
            const transformed = onBlurTransform(value);
            if (transformed && transformed !== value) {
              onChangeText(transformed);
            }
          }
          setTimeout(() => setShowSuggestions(false), 200);
        }}
        placeholder="Player Name"
        placeholderTextColor={colors.textMuted}
      />
      {showSuggestions && filtered.length > 0 && (
        <View style={{ position: 'absolute', top: 50, left: 0, right: 0, backgroundColor: colors.surfaceLighter || '#333', borderRadius: 8, elevation: 5, zIndex: 1000, borderWidth: 1, borderColor: colors.border }}>
          {filtered.map((p: any) => (
            <TouchableOpacity key={p._id} style={{ padding: 12, borderBottomWidth: 1, borderBottomColor: colors.border }} onPress={() => { onChangeText(p.name); setShowSuggestions(false); }}>
              <Text style={{ color: colors.text }}>{p.name}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}
    </View>
  );
};

export default function ManualMatchEntry() {
  const { colors } = useTheme();
  const router = useRouter();
  const { tournamentId: paramTournamentId } = useLocalSearchParams<{ tournamentId?: string }>();
  const [activeTab, setActiveTab] = useState(0);
  const [isSaving, setIsSaving] = useState(false);
  const isSavingRef = useRef(false);
  const [isOcrLoading, setIsOcrLoading] = useState(false);
  const [ocrStatusText, setOcrStatusText] = useState<string>('');
  const [selectedImages, setSelectedImages] = useState<string[]>([]);
  const [ocrConfidence, setOcrConfidence] = useState<number | null>(null);
  const [extractionEngine, setExtractionEngine] = useState<string | null>(null);
  const [validationWarnings, setValidationWarnings] = useState<string[]>([]);
  const [teamAId, setTeamAId] = useState<string | null>(null);
  const [teamBId, setTeamBId] = useState<string | null>(null);
  const [teamALogo, setTeamALogo] = useState<string>('');
  const [teamBLogo, setTeamBLogo] = useState<string>('');
  const [teamAMasterId, setTeamAMasterId] = useState<string>(CSK_DEFAULT_MASTER_ID);
  const [teamBMasterId, setTeamBMasterId] = useState<string>('');
  const [teamACandidates, setTeamACandidates] = useState<any[]>([]);
  const [teamBCandidates, setTeamBCandidates] = useState<any[]>([]);
  const [teamANeedsReview, setTeamANeedsReview] = useState<boolean>(false);
  const [teamBNeedsReview, setTeamBNeedsReview] = useState<boolean>(false);
  const [missingFieldsModalVisible, setMissingFieldsModalVisible] = useState<boolean>(false);
  const [missingFields, setMissingFields] = useState<Array<{ key: string; label: string; placeholder: string; value: string }>>([]);
  const [matchMilestones, setMatchMilestones] = useState<{
    centuries?: any[];
    fifties?: any[];
    topBowlers?: any[];
    highestIndividualScore?: string | null;
    bestBatter?: string | null;
    bestBowler?: string | null;
  } | null>(null);

  const [activeError, setActiveError] = useState<AppErrorInfo | null>(null);
  const [showErrorModal, setShowErrorModal] = useState<boolean>(false);

  const [matchInfo, setMatchInfo] = useState({
    date: new Date().toISOString().split('T')[0],
    teamName: CSK_DEFAULT_TEAM_NAME,
    opponentTeam: '',
    venueName: '',
    tournamentId: '',
    matchType: 'T20',
    overs: '20',
    result: '',
    mvp: '',
  });

  const initialBatting = () => Array.from({ length: 11 }).map((_, i) => ({
    id: Date.now().toString() + i, name: '', outStatus: 'out', runs: '0', balls: '0', fours: '0', sixes: '0'
  }));
  const initialBowling = () => Array.from({ length: 11 }).map((_, i) => ({
    id: Date.now().toString() + i + 100, name: '', overs: '0', maidens: '0', runs: '0', wickets: '0', hattricks: '0', fiveWickets: '0'
  }));

  const [batting, setBatting] = useState<any[]>(initialBatting());
  const [bowling, setBowling] = useState<any[]>(initialBowling());
  const [teamBBatting, setTeamBBatting] = useState<any[]>([]);
  const [teamABowling, setTeamABowling] = useState<any[]>([]);
  const [extrasA, setExtrasA] = useState<number>(0);
  const [extrasB, setExtrasB] = useState<number>(0);
  const [dbPlayers, setDbPlayers] = useState<any[]>([]);
  const [nameMappings, setNameMappings] = useState<PlayerNameMappingItem[]>(ALL_DEFAULT_MAPPINGS);
  const [mappingModalVisible, setMappingModalVisible] = useState(false);
  const [tournaments, setTournaments] = useState<any[]>([]);
  const [quickTourneyModalVisible, setQuickTourneyModalVisible] = useState(false);
  const [newTourneyName, setNewTourneyName] = useState('');
  const [isCreatingTourney, setIsCreatingTourney] = useState(false);
  const [cskTeamMaster, setCskTeamMaster] = useState<{ id: string | null; logo: string }>({ id: null, logo: '' });

  const mappingLookup = useMemo(() => buildMappingLookup(nameMappings), [nameMappings]);
  const teamMappingLookup = useMemo(() => buildTeamMappingLookup(nameMappings), [nameMappings]);

  const computedMilestones = useMemo(() => {
    const allBatters = [
      ...batting.map(b => ({ ...b, isTeamB: false, team: matchInfo.teamName || 'Team 1' })),
      ...teamBBatting.map(b => ({ ...b, isTeamB: true, team: matchInfo.opponentTeam || 'Team 2' }))
    ].filter(b => b.name && b.name.trim() !== '');

    const allBowlers = [
      ...bowling.map(b => ({ ...b, isTeamA: false, team: matchInfo.opponentTeam || 'Team 2' })),
      ...teamABowling.map(b => ({ ...b, isTeamA: true, team: matchInfo.teamName || 'Team 1' }))
    ].filter(b => b.name && b.name.trim() !== '');

    const liveCenturies = allBatters.filter(b => (Number(b.runs) || 0) >= 100);
    const liveFifties = allBatters.filter(b => (Number(b.runs) || 0) >= 50 && (Number(b.runs) || 0) < 100);
    const liveTopBowlers = allBowlers.filter(b => (Number(b.wickets) || 0) >= 3);

    let topBatter: any = null;
    let maxRuns = 0;
    for (const b of allBatters) {
      const r = Number(b.runs) || 0;
      if (r > maxRuns) {
        maxRuns = r;
        topBatter = b;
      }
    }

    let topBowler: any = null;
    let maxWickets = 0;
    for (const b of allBowlers) {
      const w = Number(b.wickets) || 0;
      if (w > maxWickets) {
        maxWickets = w;
        topBowler = b;
      }
    }

    const highestIndividual = topBatter
      ? `${topBatter.name} ${topBatter.runs}${((topBatter.outStatus || '').toLowerCase().includes('not') ? '*' : '')} (${topBatter.balls || 0} balls)`
      : null;

    return {
      centuries: liveCenturies,
      fifties: liveFifties,
      topBowlers: (matchMilestones?.topBowlers && matchMilestones.topBowlers.length > 0)
        ? matchMilestones.topBowlers
        : liveTopBowlers,
      highestIndividualScore: matchMilestones?.highestIndividualScore || highestIndividual,
      bestBatter: matchMilestones?.bestBatter || (topBatter ? `${topBatter.name} (${topBatter.runs} runs)` : null),
      bestBowler: matchMilestones?.bestBowler || (topBowler ? `${topBowler.name} (${topBowler.wickets} wkts)` : null),
    };
  }, [batting, teamBBatting, bowling, teamABowling, matchInfo.teamName, matchInfo.opponentTeam, matchMilestones]);

  const computedFieldingCatches = useMemo(() => {
    // Team B dismissals -> catches for our team
    const catchesList: Array<{ fielder: string; count: number }> = [];
    const catchCounts: { [name: string]: number } = {};
    const catchRegex = /\b(?:c|caught)\s+(.+?)(?:\s+b\s+(.+)|$)/i;
    const cAndBRegex = /\b(?:c\s*&\s*b|caught\s+and\s+bowled)\s+(.+)/i;

    teamBBatting.forEach(b => {
      const text = (b.dismissalText || b.outStatus || '').trim();
      let fName = b.fielder ? b.fielder.trim() : null;
      if (cAndBRegex.test(text)) {
        const m = text.match(cAndBRegex);
        if (m && m[1]) fName = m[1].trim();
        else if (b.bowler) fName = b.bowler.trim();
      } else if (catchRegex.test(text)) {
        const m = text.match(catchRegex);
        if (m && m[1]) fName = m[1].trim();
      }
      if (fName) {
        const subM = fName.match(/\bsub\s*\(([^)]+)\)/i);
        if (subM && subM[1]) fName = subM[1].trim();
        if (!['sub', 'substitute', 'out'].includes(fName.toLowerCase())) {
          catchCounts[fName] = (catchCounts[fName] || 0) + 1;
        }
      }
    });

    for (const [name, count] of Object.entries(catchCounts)) {
      catchesList.push({ fielder: name, count });
    }
    return catchesList;
  }, [teamBBatting]);

  const [battingInnings, setBattingInnings] = useState<'teamA' | 'teamB'>('teamA');
  const [bowlingInnings, setBowlingInnings] = useState<'teamB' | 'teamA'>('teamB');

  const fetchTournamentsList = useCallback(async () => {
    try {
      const res = await api.get('/tournaments');
      if (res.data?.success && Array.isArray(res.data.data)) {
        setTournaments(res.data.data);
      }
    } catch (err) {
      console.warn('Could not load tournaments:', err);
    }
  }, []);

  useEffect(() => {
    api.get('/players?limit=100').then(res => {
      const players = res.data.data;
      setDbPlayers(players || []);
    }).catch(err => console.error(err));

    fetchNameMappings().then(list => {
      if (Array.isArray(list) && list.length > 0) {
        setNameMappings(list);
      }
    }).catch(() => {});

    api.get('/teams?search=Chennai').then(res => {
      const list = res.data?.data || [];
      const csk = list.find((t: any) =>
        t.teamId === 'IPL_CSK' ||
        (t.name || '').toLowerCase().includes('chennai')
      );
      if (csk) {
        setCskTeamMaster({ id: csk._id, logo: csk.logoUrl || csk.logo || '' });
        setTeamAId(prev => prev || csk._id);
        setTeamAMasterId(prev => prev || csk.teamId || CSK_DEFAULT_MASTER_ID);
        setTeamALogo(prev => prev || csk.logoUrl || csk.logo || '');
      }
    }).catch(() => {});
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchTournamentsList();
    }, [fetchTournamentsList])
  );

  useEffect(() => {
    const incomingId = Array.isArray(paramTournamentId) ? paramTournamentId[0] : paramTournamentId;
    if (incomingId) {
      setMatchInfo(prev => ({ ...prev, tournamentId: incomingId }));
    }
  }, [paramTournamentId]);

  const handleQuickCreateTournament = async () => {
    if (!newTourneyName.trim()) {
      Alert.alert('Required', 'Tournament name enter karein.');
      return;
    }
    setIsCreatingTourney(true);
    try {
      const today = new Date().toISOString().split('T')[0];
      const nextMonth = new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0];
      const res = await api.post('/tournaments', {
        name: newTourneyName.trim(),
        startDate: today,
        endDate: nextMonth,
      });
      if (res.data?.success && res.data?.data?._id) {
        await fetchTournamentsList();
        setMatchInfo(prev => ({ ...prev, tournamentId: res.data.data._id }));
        setNewTourneyName('');
        setQuickTourneyModalVisible(false);
      }
    } catch (err: any) {
      Alert.alert('Error', err.response?.data?.message || err.message || 'Failed to create tournament');
    } finally {
      setIsCreatingTourney(false);
    }
  };

  const pickImage = async (fromCamera: boolean) => {
    try {
      let permissionResult;
      if (fromCamera) {
        permissionResult = await ImagePicker.requestCameraPermissionsAsync();
      } else {
        permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
      }

      if (!permissionResult.granted) {
        Alert.alert('Permission Denied', 'Permission to access camera or gallery is required.');
        return;
      }

      const remainingSlots = Math.max(1, 5 - selectedImages.length);
      if (selectedImages.length >= 5) {
        Alert.alert('Maximum Limit Reached', 'You can upload up to 5 scorecard photos at a time.');
        return;
      }

      if (fromCamera) {
        const pickerResult = await ImagePicker.launchCameraAsync({
          quality: 0.7,
        });
        if (!pickerResult.canceled && pickerResult.assets?.[0]?.uri) {
          setSelectedImages(prev => [...prev, pickerResult.assets[0].uri].slice(0, 5));
        }
      } else {
        const pickerResult = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'],
          allowsMultipleSelection: true,
          selectionLimit: remainingSlots,
          quality: 0.7,
        });
        if (!pickerResult.canceled && pickerResult.assets && pickerResult.assets.length > 0) {
          const uris = pickerResult.assets.map(a => a.uri);
          setSelectedImages(prev => [...prev, ...uris].slice(0, 5));
        }
      }
    } catch (err: any) {
      const parsed = parseApiError(err, 'Failed to Select Image');
      setActiveError(parsed);
      setShowErrorModal(true);
    }
  };

  const removeSelectedImage = (index: number) => {
    setSelectedImages(prev => prev.filter((_, i) => i !== index));
  };

  const clearAllImages = () => {
    setSelectedImages([]);
    setExtractionEngine(null);
    setOcrConfidence(null);
    setValidationWarnings([]);
  };

  const handleRunOcr = async () => {
    if (selectedImages.length === 0) {
      Alert.alert('No Image', 'Please choose between 1 to 5 scorecard images from camera or gallery first.');
      return;
    }

    setIsOcrLoading(true);
    setOcrStatusText('Connecting to server...');
    try {
      const result = await uploadScorecard(selectedImages, (status) => setOcrStatusText(status));
      if (result.success && result.data) {
        const d = result.data;
        if (d.ocrConfidence) {
          setOcrConfidence(Math.round(d.ocrConfidence * 100));
        }
        if (d.extractionEngine) {
          setExtractionEngine(d.extractionEngine);
        }
        if (d.validation?.warnings) {
          setValidationWarnings(d.validation.warnings);
        }
        if (d.milestones) {
          setMatchMilestones(d.milestones);
        }

        // Populate matchInfo & Team Master resolution
        if (d.matchInfo) {
          setTeamAId(d.matchInfo.teamAId || null);
          setTeamBId(d.matchInfo.teamBId || null);
          setTeamALogo(d.matchInfo.teamALogo || '');
          setTeamBLogo(d.matchInfo.teamBLogo || '');
          setTeamAMasterId(d.matchInfo.teamAMasterId || '');
          setTeamBMasterId(d.matchInfo.teamBMasterId || '');
          const detectedComp = (d.match?.competition || '').trim().toLowerCase();
          const matchedTourney = detectedComp
            ? tournaments.find(t =>
                (t.name || '').toLowerCase().includes(detectedComp) ||
                detectedComp.includes((t.name || '').toLowerCase())
              )
            : null;
          const mappedTeamA = resolveMappedTeamName(
            d.matchInfo.teamA || d.matchInfo.teamName || '',
            teamMappingLookup
          ) || CSK_DEFAULT_TEAM_NAME;
          const mappedTeamB = resolveMappedTeamName(
            d.matchInfo.teamB || d.matchInfo.opponentTeam || '',
            teamMappingLookup
          );
          setMatchInfo(prev => {
            const mappedResultWithTeams = replaceMappedNamesInText(
              d.matchInfo.result || prev.result || '',
              teamMappingLookup
            );
            return {
              ...prev,
              teamName: mappedTeamA,
              opponentTeam: mappedTeamB || prev.opponentTeam,
              venueName: d.matchInfo.venue || d.matchInfo.venueName || prev.venueName,
              date: d.matchInfo.date || prev.date,
              overs: d.matchInfo.overs ? String(d.matchInfo.overs) : prev.overs,
              tournamentId: prev.tournamentId || matchedTourney?._id || '',
              result: replaceMappedNamesInText(mappedResultWithTeams, mappingLookup),
              mvp: resolveMappedPlayerName(d.matchInfo.mvp || prev.mvp || '', mappingLookup),
            };
          });
        }

        if (d.teamAResolution) {
          setTeamANeedsReview(!!d.teamAResolution.needsReview);
          setTeamACandidates(d.teamAResolution.candidates || []);
        }

        if (d.teamBResolution) {
          setTeamBNeedsReview(!!d.teamBResolution.needsReview);
          setTeamBCandidates(d.teamBResolution.candidates || []);
        }

        // Populate Innings 1 / Team A Batting
        if (d.teamABatting && d.teamABatting.length > 0) {
          const formattedBat = d.teamABatting.map((row: any, idx: number) => ({
            id: Date.now().toString() + idx,
            name: resolveMappedPlayerName(row.name || '', mappingLookup),
            outStatus: row.dismissalStatus || row.outStatus || 'out',
            runs: String(row.runs ?? 0),
            balls: String(row.balls ?? 0),
            fours: String(row.fours ?? 0),
            sixes: String(row.sixes ?? 0),
            dismissalText: replaceMappedNamesInText(row.dismissalText || '', mappingLookup),
            dismissalType: row.dismissalType || '',
            fielder: resolveMappedPlayerName(row.fielder || '', mappingLookup),
            bowler: resolveMappedPlayerName(row.bowler || '', mappingLookup),
          }));
          setBatting(formattedBat);
        }

        // Populate Innings 1 / Team B Bowling
        if (d.teamBBowling && d.teamBBowling.length > 0) {
          const formattedBowl = d.teamBBowling.map((row: any, idx: number) => ({
            id: Date.now().toString() + idx + 100,
            name: resolveMappedPlayerName(row.name || '', mappingLookup),
            overs: String(row.overs ?? 0),
            maidens: String(row.maidens ?? 0),
            runs: String(row.runsConceded ?? row.runs ?? 0),
            wickets: String(row.wickets ?? 0),
            hattricks: String(row.hattricks ?? '0'),
            fiveWickets: String(row.fiveWickets ?? (Number(row.wickets) >= 5 ? '1' : '0')),
          }));
          setBowling(formattedBowl);
        }

        // Populate Innings 2 / Team B Batting
        if (d.teamBBatting && d.teamBBatting.length > 0) {
          const formattedTBat = d.teamBBatting.map((row: any, idx: number) => ({
            id: 'tb_' + Date.now().toString() + idx,
            name: resolveMappedPlayerName(row.name || '', mappingLookup),
            outStatus: row.dismissalStatus || row.outStatus || 'out',
            runs: String(row.runs ?? 0),
            balls: String(row.balls ?? 0),
            fours: String(row.fours ?? 0),
            sixes: String(row.sixes ?? 0),
            dismissalText: replaceMappedNamesInText(row.dismissalText || '', mappingLookup),
            dismissalType: row.dismissalType || '',
            fielder: resolveMappedPlayerName(row.fielder || '', mappingLookup),
            bowler: resolveMappedPlayerName(row.bowler || '', mappingLookup),
          }));
          setTeamBBatting(formattedTBat);
        }

        // Populate Innings 2 / Team A Bowling
        if (d.teamABowling && d.teamABowling.length > 0) {
          const formattedTBowl = d.teamABowling.map((row: any, idx: number) => ({
            id: 'ta_' + Date.now().toString() + idx + 200,
            name: resolveMappedPlayerName(row.name || '', mappingLookup),
            overs: String(row.overs ?? 0),
            maidens: String(row.maidens ?? 0),
            runs: String(row.runsConceded ?? row.runs ?? 0),
            wickets: String(row.wickets ?? 0),
            hattricks: String(row.hattricks ?? '0'),
            fiveWickets: String(row.fiveWickets ?? (Number(row.wickets) >= 5 ? '1' : '0')),
          }));
          setTeamABowling(formattedTBowl);
        }

        if (d.extrasA?.total) setExtrasA(Number(d.extrasA.total));
        if (d.extrasB?.total) setExtrasB(Number(d.extrasB.total));

        const engineLabel = d.extractionEngine === 'gemini-vision' ? 'Gemini AI Vision' : 'Optical OCR';

        // Check for essential fields that were NOT found in the scorecard image
        const missing: Array<{ key: string; label: string; placeholder: string; value: string }> = [];

        const curTeamA = d.matchInfo?.teamA || d.matchInfo?.teamName || '';
        const curTeamB = d.matchInfo?.teamB || d.matchInfo?.opponentTeam || '';
        const curVenue = d.matchInfo?.venue || d.matchInfo?.venueName || '';
        const curDate = d.matchInfo?.date || '';
        const curOvers = d.matchInfo?.overs ? String(d.matchInfo.overs) : '';
        const curResult = d.matchInfo?.result || '';

        if (!curTeamA.trim()) {
          missing.push({ key: 'teamName', label: 'Team 1 (Your Team)', placeholder: 'e.g. India', value: '' });
        }
        if (!curTeamB.trim()) {
          missing.push({ key: 'opponentTeam', label: 'Team 2 (Opponent)', placeholder: 'e.g. Australia', value: '' });
        }
        if (!curVenue.trim()) {
          missing.push({ key: 'venueName', label: 'Venue / Stadium', placeholder: 'e.g. Wankhede Stadium', value: '' });
        }
        if (!curDate.trim()) {
          missing.push({ key: 'date', label: 'Match Date (YYYY-MM-DD)', placeholder: new Date().toISOString().split('T')[0], value: new Date().toISOString().split('T')[0] });
        }
        if (!curOvers.trim()) {
          missing.push({ key: 'overs', label: 'Match Overs Limit', placeholder: '20', value: '20' });
        }
        if (!curResult.trim()) {
          missing.push({ key: 'result', label: 'Match Result', placeholder: 'e.g. India won by 6 runs', value: '' });
        }

        if (missing.length > 0) {
          setMissingFields(missing);
          setMissingFieldsModalVisible(true);
        } else {
          Alert.alert(
            `Scan Complete (${engineLabel}) 🎯`,
            `All match details, innings, and player stats were extracted successfully!\nQuality: ${Math.round((d.ocrConfidence || 0.9) * 100)}% Confidence.`,
            [
              { text: 'Review Data ➔', onPress: () => setActiveTab(4) },
              { text: 'Edit Details', onPress: () => setActiveTab(1) },
            ]
          );
        }
      } else {
        throw new Error(result.message || 'Scorecard scanning returned empty data.');
      }
    } catch (err: any) {
      console.error('Scan run error:', err);
      const parsed = parseApiError(err, 'Scorecard Scan Failed');
      setActiveError(parsed);
      setShowErrorModal(true);
    } finally {
      setIsOcrLoading(false);
    }
  };

  const handleUpdateMissingField = (key: string, val: string) => {
    setMissingFields(prev => prev.map(f => f.key === key ? { ...f, value: val } : f));
  };

  const handleConfirmMissingFields = async () => {
    const updatedInfo: any = { ...matchInfo };
    let newTeamA = matchInfo.teamName;
    let newTeamB = matchInfo.opponentTeam;

    for (const field of missingFields) {
      if (field.value.trim()) {
        const val = field.value.trim();
        if (field.key === 'teamName') {
          const mapped = resolveMappedTeamName(val, teamMappingLookup) || CSK_DEFAULT_TEAM_NAME;
          updatedInfo.teamName = mapped;
          newTeamA = mapped;
        } else if (field.key === 'opponentTeam') {
          const mapped = resolveMappedTeamName(val, teamMappingLookup);
          updatedInfo.opponentTeam = mapped;
          newTeamB = mapped;
        } else if (field.key === 'result') {
          updatedInfo.result = replaceMappedNamesInText(
            replaceMappedNamesInText(val, teamMappingLookup),
            mappingLookup
          );
        } else {
          updatedInfo[field.key] = val;
        }
      }
    }

    setMatchInfo(updatedInfo);
    setMissingFieldsModalVisible(false);

    // If team names were manually filled, resolve against Team Master
    if (newTeamA && !teamAMasterId) {
      try {
        const resA = await api.post('/teams/resolve', { teamName: newTeamA });
        if (resA.data.success && resA.data.data?.team) {
          setTeamAId(resA.data.data.team._id || null);
          setTeamAMasterId(resA.data.data.team.teamId || '');
          setTeamALogo(resA.data.data.team.logoUrl || resA.data.data.team.logo || '');
        }
      } catch (e) { }
    }
    if (newTeamB && !teamBMasterId) {
      try {
        const resB = await api.post('/teams/resolve', { teamName: newTeamB });
        if (resB.data.success && resB.data.data?.team) {
          setTeamBId(resB.data.data.team._id || null);
          setTeamBMasterId(resB.data.data.team.teamId || '');
          setTeamBLogo(resB.data.data.team.logoUrl || resB.data.data.team.logo || '');
        }
      } catch (e) { }
    }

    // Switch to Review tab to see complete scorecard with user filled missing items
    setActiveTab(4);
  };

  const loadCskBattingXI = () => {
    const applyXI = () => {
      setBatting(
        CSK_PLAYING_XI_ORDER.map((playerName, idx) => ({
          id: `csk_bat_${Date.now()}_${idx}`,
          name: playerName,
          outStatus: 'out',
          runs: '0',
          balls: '0',
          fours: '0',
          sixes: '0',
          dismissalText: '',
          dismissalType: '',
          fielder: '',
          bowler: '',
        }))
      );
    };
    const hasFilled = batting.some((b) => b.name && b.name.trim() !== '');
    if (hasFilled) {
      Alert.alert(
        'Load CSK Playing XI?',
        'Team 1 batting list me aapke 11 CSK players (Sanju Samson se Akeal Hosein) bhar diye jayenge.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Load XI', onPress: applyXI },
        ]
      );
    } else {
      applyXI();
    }
  };

  const loadCskBowlingUnit = () => {
    const applyBowlers = () => {
      setTeamABowling(
        CSK_DEFAULT_BOWLERS.map((playerName, idx) => ({
          id: `csk_bowl_${Date.now()}_${idx}`,
          name: playerName,
          overs: '4',
          maidens: '0',
          runs: '0',
          wickets: '0',
          hattricks: '0',
          fiveWickets: '0',
        }))
      );
    };
    const hasFilled = teamABowling.some((b) => b.name && b.name.trim() !== '');
    if (hasFilled) {
      Alert.alert(
        'Load CSK Bowlers?',
        'Team 1 bowling list me CSK bowlers (Khaleel, Kamboj, Noor, Akeal, Overton, Dube) load kiye jayenge.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Load Bowlers', onPress: applyBowlers },
        ]
      );
    } else {
      applyBowlers();
    }
  };

  const addBatsman = () => {
    setBatting([...batting, { id: Date.now().toString(), name: '', outStatus: 'out', runs: '0', balls: '0', fours: '0', sixes: '0' }]);
  };

  const updateBatsman = (id: string, field: string, value: string) => {
    setBatting(batting.map(b => b.id === id ? { ...b, [field]: value } : b));
  };

  const removeBatsman = (id: string) => {
    setBatting(batting.filter(b => b.id !== id));
  };

  const addTeamBBatsman = () => {
    setTeamBBatting(prev => [...prev, { id: 'tb_' + Date.now().toString(), name: '', outStatus: 'out', runs: '0', balls: '0', fours: '0', sixes: '0' }]);
  };

  const updateTeamBBatsman = (id: string, field: string, value: string) => {
    setTeamBBatting(prev => prev.map(b => b.id === id ? { ...b, [field]: value } : b));
  };

  const updateBatterMilestone = (id: string, field: 'fastestFiftyBalls' | 'fastestHundredBalls', value: string, isTeamB?: boolean) => {
    if (isTeamB) {
      updateTeamBBatsman(id, field, value);
    } else {
      updateBatsman(id, field, value);
    }
  };

  const removeTeamBBatsman = (id: string) => {
    setTeamBBatting(prev => prev.filter(b => b.id !== id));
  };

  const addBowler = () => {
    setBowling([...bowling, { id: Date.now().toString(), name: '', overs: '0', maidens: '0', runs: '0', wickets: '0', hattricks: '0', fiveWickets: '0' }]);
  };

  const updateBowler = (id: string, field: string, value: string) => {
    setBowling(bowling.map(b => b.id === id ? { ...b, [field]: value } : b));
  };

  const removeBowler = (id: string) => {
    setBowling(bowling.filter(b => b.id !== id));
  };

  const addTeamABowler = () => {
    setTeamABowling(prev => [...prev, { id: 'ta_' + Date.now().toString(), name: '', overs: '0', maidens: '0', runs: '0', wickets: '0', hattricks: '0', fiveWickets: '0' }]);
  };

  const updateTeamABowler = (id: string, field: string, value: string) => {
    setTeamABowling(prev => prev.map(b => b.id === id ? { ...b, [field]: value } : b));
  };

  const updateBowlerMilestone = (id: string, field: 'hattricks' | 'fiveWickets', value: string, isTeamA?: boolean) => {
    if (isTeamA) {
      updateTeamABowler(id, field, value);
    } else {
      updateBowler(id, field, value);
    }
  };

  const removeTeamABowler = (id: string) => {
    setTeamABowling(prev => prev.filter(b => b.id !== id));
  };

  const renderRightActions = (onDelete: () => void) => {
    return (
      <TouchableOpacity style={styles.deleteAction} onPress={onDelete}>
        <TrashIcon color="#fff" />
      </TouchableOpacity>
    );
  };

  const saveMatch = async () => {
    if (!matchInfo.teamName) {
      const valErr: AppErrorInfo = {
        title: 'Validation Error',
        message: 'Please enter your Team Name (Team 1) before saving the match.',
        suggestedFix: 'Go to the Details tab and enter your team name.',
      };
      setActiveError(valErr);
      setShowErrorModal(true);
      setActiveTab(1);
      return;
    }

    isSavingRef.current = true;
    setIsSaving(true);
    const calcTeamAWickets = batting.filter(b => {
      const s = (b.outStatus || '').toLowerCase();
      return s && !['not out', 'not_out', 'dnb', 'did not bat'].includes(s);
    }).length;
    const calcTeamBWickets = teamBBatting.filter(b => {
      const s = (b.outStatus || '').toLowerCase();
      return s && !['not out', 'not_out', 'dnb', 'did not bat'].includes(s);
    }).length;

    const mappedTeam1Name = resolveMappedTeamName(
      matchInfo.teamName || CSK_DEFAULT_TEAM_NAME,
      teamMappingLookup
    ) || CSK_DEFAULT_TEAM_NAME;
    const mappedTeam2Name = resolveMappedTeamName(
      matchInfo.opponentTeam || '',
      teamMappingLookup
    );
    const finalResult = matchInfo.result?.trim() || `${mappedTeam1Name} vs ${mappedTeam2Name || 'Team 2'}`;
    const resultMapped = replaceMappedNamesInText(
      replaceMappedNamesInText(finalResult, teamMappingLookup),
      mappingLookup
    );

    const payload = {
      tournamentId: matchInfo.tournamentId || undefined,
      matchInfo: {
        ...matchInfo,
        teamName: mappedTeam1Name,
        opponentTeam: mappedTeam2Name,
        tournamentId: matchInfo.tournamentId || undefined,
        mvp: resolveMappedPlayerName(matchInfo.mvp || '', mappingLookup),
        result: resultMapped,
        teamAId,
        teamBId,
        teamAMasterId,
        teamBMasterId,
        teamALogo,
        teamBLogo,
        teamAScore: {
          runs: batting.reduce((acc, b) => acc + (Number(b.runs) || 0), 0) + Number(extrasA || 0),
          wickets: calcTeamAWickets,
          overs: bowling.reduce((acc, b) => acc + (Number(b.overs) || 0), 0)
        },
        teamBScore: {
          runs: teamBBatting.reduce((acc, b) => acc + (Number(b.runs) || 0), 0) + Number(extrasB || 0),
          wickets: calcTeamBWickets,
          overs: teamABowling.reduce((acc, b) => acc + (Number(b.overs) || 0), 0)
        }
      },
      teamAId,
      teamBId,
      myTeamBatting: (() => {
        return batting.filter(b => b.name.trim() !== '').map(b => {
          const r = Number(b.runs) || 0;
          const balls = Number(b.balls) || 0;
          let f50 = b.fastestFiftyBalls ? Number(b.fastestFiftyBalls) : null;
          if ((!f50 || f50 <= 0) && r >= 50 && balls > 0) {
            f50 = Math.min(balls, Math.max(1, Math.round((50 / r) * balls)));
          }
          let f100 = b.fastestHundredBalls ? Number(b.fastestHundredBalls) : null;
          if ((!f100 || f100 <= 0) && r >= 100 && balls > 0) {
            f100 = Math.min(balls, Math.max(1, Math.round((100 / r) * balls)));
          }
          return {
            ...b,
            name: resolveMappedPlayerName(b.name, mappingLookup),
            dismissalText: replaceMappedNamesInText(b.dismissalText || '', mappingLookup),
            dismissalType: b.dismissalType || '',
            fielder: resolveMappedPlayerName(b.fielder || '', mappingLookup),
            bowler: resolveMappedPlayerName(b.bowler || '', mappingLookup),
            fastestFiftyBalls: f50 ? String(f50) : '',
            fastestHundredBalls: f100 ? String(f100) : ''
          };
        });
      })(),
      myTeamBowling: bowling.filter(b => b.name.trim() !== '').map(b => ({
        ...b,
        name: resolveMappedPlayerName(b.name, mappingLookup),
        fiveWickets: Number(b.fiveWickets) || (Number(b.wickets) >= 5 ? 1 : 0),
        hattricks: Number(b.hattricks) || 0,
      })),
      teamABatting: (() => {
        return batting.filter(b => b.name.trim() !== '').map(b => {
          const r = Number(b.runs) || 0;
          const balls = Number(b.balls) || 0;
          let f50 = b.fastestFiftyBalls ? Number(b.fastestFiftyBalls) : null;
          if ((!f50 || f50 <= 0) && r >= 50 && balls > 0) {
            f50 = Math.min(balls, Math.max(1, Math.round((50 / r) * balls)));
          }
          let f100 = b.fastestHundredBalls ? Number(b.fastestHundredBalls) : null;
          if ((!f100 || f100 <= 0) && r >= 100 && balls > 0) {
            f100 = Math.min(balls, Math.max(1, Math.round((100 / r) * balls)));
          }
          return {
            ...b,
            name: resolveMappedPlayerName(b.name, mappingLookup),
            dismissalText: replaceMappedNamesInText(b.dismissalText || '', mappingLookup),
            dismissalType: b.dismissalType || '',
            fielder: resolveMappedPlayerName(b.fielder || '', mappingLookup),
            bowler: resolveMappedPlayerName(b.bowler || '', mappingLookup),
            fastestFiftyBalls: f50 ? String(f50) : '',
            fastestHundredBalls: f100 ? String(f100) : ''
          };
        });
      })(),
      teamBBowling: bowling.filter(b => b.name.trim() !== '').map(b => ({
        ...b,
        name: resolveMappedPlayerName(b.name, mappingLookup),
        fiveWickets: Number(b.fiveWickets) || (Number(b.wickets) >= 5 ? 1 : 0),
        hattricks: Number(b.hattricks) || 0,
      })),
      teamBBatting: (() => {
        return teamBBatting.filter(b => b.name.trim() !== '').map(b => {
          const r = Number(b.runs) || 0;
          const balls = Number(b.balls) || 0;
          let f50 = b.fastestFiftyBalls ? Number(b.fastestFiftyBalls) : null;
          if ((!f50 || f50 <= 0) && r >= 50 && balls > 0) {
            f50 = Math.min(balls, Math.max(1, Math.round((50 / r) * balls)));
          }
          let f100 = b.fastestHundredBalls ? Number(b.fastestHundredBalls) : null;
          if ((!f100 || f100 <= 0) && r >= 100 && balls > 0) {
            f100 = Math.min(balls, Math.max(1, Math.round((100 / r) * balls)));
          }
          return {
            ...b,
            name: resolveMappedPlayerName(b.name, mappingLookup),
            dismissalText: replaceMappedNamesInText(b.dismissalText || '', mappingLookup),
            dismissalType: b.dismissalType || '',
            fielder: resolveMappedPlayerName(b.fielder || '', mappingLookup),
            bowler: resolveMappedPlayerName(b.bowler || '', mappingLookup),
            fastestFiftyBalls: f50 ? String(f50) : '',
            fastestHundredBalls: f100 ? String(f100) : ''
          };
        });
      })(),
      teamABowling: teamABowling.filter(b => b.name.trim() !== '').map(b => ({
        ...b,
        name: resolveMappedPlayerName(b.name, mappingLookup),
        fiveWickets: Number(b.fiveWickets) || (Number(b.wickets) >= 5 ? 1 : 0),
        hattricks: Number(b.hattricks) || 0,
      })),
      extrasA: { total: extrasA },
      extrasB: { total: extrasB },
      forceNew: true
    };

    try {
      // Try /matches/save (with fallback to /manual-match/save ONLY if 404 Not Found)
      let response;
      try {
        response = await api.post('/matches/save', payload);
      } catch (firstErr: any) {
        if (firstErr.response && firstErr.response.status === 404) {
          response = await api.post('/manual-match/save', payload);
        } else {
          throw firstErr;
        }
      }

      if (response.data.success) {
        Alert.alert('Success', 'Match saved successfully! Career statistics and team records updated.', [
          {
            text: 'OK',
            onPress: () => {
              setMatchInfo({
                date: new Date().toISOString().split('T')[0],
                teamName: CSK_DEFAULT_TEAM_NAME,
                opponentTeam: '',
                venueName: '',
                tournamentId: '',
                matchType: 'T20',
                overs: '20',
                result: '',
                mvp: '',
              });
              setTeamAId(cskTeamMaster.id);
              setTeamBId(null);
              setTeamALogo(cskTeamMaster.logo);
              setTeamBLogo('');
              setTeamAMasterId(CSK_DEFAULT_MASTER_ID);
              setTeamBMasterId('');
              setTeamACandidates([]);
              setTeamBCandidates([]);
              setTeamANeedsReview(false);
              setTeamBNeedsReview(false);
              setBatting(initialBatting());
              setBowling(initialBowling());
              setTeamBBatting([]);
              setTeamABowling([]);
              setExtrasA(0);
              setExtrasB(0);
              setSelectedImages([]);
              setOcrConfidence(null);
              setExtractionEngine(null);
              setValidationWarnings([]);
              setActiveTab(0);
              router.push('/(drawer)/(tabs)');
            }
          }
        ]);
      }
    } catch (err: any) {
      console.error('Save error:', err);
      const parsed = parseApiError(err, 'Save Match Failed');
      setActiveError(parsed);
      setShowErrorModal(true);
    } finally {
      setIsSaving(false);
      isSavingRef.current = false;
    }
  };

  return (
    <KeyboardAvoidingView style={[styles.container, { backgroundColor: colors.background }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {/* Tab Navigation */}
      <View style={[styles.tabBar, { borderBottomColor: colors.border }]}>
        {TABS.map((tab, idx) => (
          <TouchableOpacity
            key={tab}
            style={[styles.tabItem, activeTab === idx && { borderBottomColor: colors.primary, borderBottomWidth: 3 }]}
            onPress={() => setActiveTab(idx)}
          >
            <Text style={[styles.tabText, { color: activeTab === idx ? colors.primary : colors.textMuted }]}>{tab}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Real-time UI Error Notification Banner */}
      {activeError && (
        <View
          style={[
            styles.uiErrorBanner,
            {
              backgroundColor: colors.error + '18',
              borderColor: colors.error,
            },
          ]}
        >
          <View style={styles.uiErrorBannerLeft}>
            <Text style={{ fontSize: 20 }}>⚠️</Text>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <Text style={[styles.uiErrorBannerTitle, { color: colors.error }]}>
                  {activeError.title}
                </Text>
                {activeError.status ? (
                  <View style={[styles.uiErrorBadge, { backgroundColor: colors.error }]}>
                    <Text style={styles.uiErrorBadgeText}>HTTP {activeError.status}</Text>
                  </View>
                ) : null}
              </View>
              <Text style={[styles.uiErrorBannerMsg, { color: colors.text }]} numberOfLines={2}>
                {activeError.message}
              </Text>
            </View>
          </View>
          <View style={styles.uiErrorBannerActions}>
            <TouchableOpacity
              onPress={() => setShowErrorModal(true)}
              style={[styles.uiErrorDetailsBtn, { backgroundColor: colors.error }]}
            >
              <Text style={styles.uiErrorDetailsBtnText}>Details</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setActiveError(null)}
              style={styles.uiErrorCloseBtn}
            >
              <Text style={{ color: colors.textMuted, fontSize: 16, fontWeight: 'bold' }}>✕</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Tab 0: Scan Scorecard */}
        {activeTab === 0 && (
          <View style={styles.tabContent}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
              <Text style={[styles.sectionTitle, { color: colors.text, marginBottom: 0 }]}>Scorecard Image Scanner</Text>
              <TouchableOpacity
                onPress={() => setMappingModalVisible(true)}
                style={{
                  backgroundColor: colors.primary + '18',
                  borderColor: colors.primary + '60',
                  borderWidth: 1,
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                  borderRadius: 16,
                }}
              >
                <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '800' }}>
                  🔄 Name Map ({nameMappings.length})
                </Text>
              </TouchableOpacity>
            </View>
            <Text style={{ color: colors.textMuted, fontSize: 13, marginBottom: 18, lineHeight: 18 }}>
              Upload or snap any cricket scorecard screenshot or printout. Our Gemini AI Vision & OCR pipeline extracts teams, innings, batting, bowling, extras, and updates player career records automatically.
            </Text>

            <Card style={styles.ocrCard}>
              {selectedImages.length > 0 ? (
                <View style={styles.previewContainer}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', width: '100%', marginBottom: 10 }}>
                    <Text style={{ color: colors.text, fontWeight: '800', fontSize: 14 }}>
                      Selected Photos ({selectedImages.length}/5)
                    </Text>
                    <TouchableOpacity onPress={clearAllImages}>
                      <Text style={{ color: colors.error, fontWeight: '700', fontSize: 12 }}>Clear All</Text>
                    </TouchableOpacity>
                  </View>

                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingVertical: 4, gap: 10 }}>
                    {selectedImages.map((uri, idx) => (
                      <View key={uri + idx} style={{ position: 'relative', width: 130, height: 170, borderRadius: 10, overflow: 'hidden', borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceLighter }}>
                        <Image source={{ uri }} style={{ width: '100%', height: '100%' }} contentFit="cover" />
                        <View style={{ position: 'absolute', top: 6, left: 6, backgroundColor: 'rgba(0,0,0,0.7)', borderRadius: 12, paddingHorizontal: 8, paddingVertical: 2 }}>
                          <Text style={{ color: '#fff', fontSize: 11, fontWeight: '800' }}>#{idx + 1}</Text>
                        </View>
                        <TouchableOpacity
                          style={{ position: 'absolute', top: 6, right: 6, backgroundColor: 'rgba(255,59,48,0.9)', borderRadius: 12, width: 24, height: 24, justifyContent: 'center', alignItems: 'center' }}
                          onPress={() => removeSelectedImage(idx)}
                        >
                          <Text style={{ color: '#fff', fontSize: 12, fontWeight: '900' }}>✕</Text>
                        </TouchableOpacity>
                      </View>
                    ))}

                    {selectedImages.length < 5 && (
                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        <TouchableOpacity
                          style={{ width: 105, height: 170, borderRadius: 10, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.primary, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.primary + '10', padding: 8 }}
                          onPress={() => pickImage(false)}
                        >
                          <GalleryIcon color={colors.primary} />
                          <Text style={{ color: colors.primary, fontWeight: '800', fontSize: 12, textAlign: 'center', marginTop: 8 }}>
                            + Gallery
                          </Text>
                          <Text style={{ color: colors.textMuted, fontSize: 10, textAlign: 'center', marginTop: 2 }}>
                            ({5 - selectedImages.length} more)
                          </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          style={{ width: 105, height: 170, borderRadius: 10, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.primary, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.primary + '10', padding: 8 }}
                          onPress={() => pickImage(true)}
                        >
                          <CameraIcon color={colors.primary} />
                          <Text style={{ color: colors.primary, fontWeight: '800', fontSize: 12, textAlign: 'center', marginTop: 8 }}>
                            + Camera
                          </Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </ScrollView>

                  <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 10, textAlign: 'center' }}>
                    💡 Tip: Select 2 to 5 photos (e.g. Innings 1, Innings 2, Bowling, Summary) for a complete match scan.
                  </Text>
                </View>
              ) : (
                <View style={styles.imagePlaceholder}>
                  <Text style={{ color: colors.text, fontWeight: '800', fontSize: 15, marginBottom: 4 }}>
                    Select 2 to 5 Scorecard Photos
                  </Text>
                  <Text style={{ color: colors.textMuted, fontSize: 13, marginBottom: 16, textAlign: 'center', maxWidth: 320 }}>
                    Snap or choose 2 to 5 screenshots of the scorecard (Innings 1, Innings 2, bowling figures, or summary)
                  </Text>
                  <View style={styles.pickerButtonsRow}>
                    <TouchableOpacity style={[styles.pickerBtn, { backgroundColor: colors.surfaceLighter, borderColor: colors.border }]} onPress={() => pickImage(true)}>
                      <CameraIcon color={colors.primary} />
                      <Text style={[styles.pickerBtnText, { color: colors.text }]}>Take Photo</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={[styles.pickerBtn, { backgroundColor: colors.surfaceLighter, borderColor: colors.border }]} onPress={() => pickImage(false)}>
                      <GalleryIcon color={colors.primary} />
                      <Text style={[styles.pickerBtnText, { color: colors.text }]}>Gallery (Up to 5)</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}

              {selectedImages.length > 0 && (
                <Button
                  title={isOcrLoading ? (ocrStatusText || 'Scanning Scorecard with AI...') : `Analyze & Extract ${selectedImages.length} Image${selectedImages.length > 1 ? 's' : ''} 🚀`}
                  onPress={handleRunOcr}
                  variant="primary"
                  isLoading={isOcrLoading}
                  style={{ marginTop: 16, width: '100%' }}
                />
              )}

              {ocrConfidence !== null && (
                <View style={[styles.confidenceBadge, { backgroundColor: colors.primary + '20', borderColor: colors.primary }]}>
                  <Text style={{ color: colors.primary, fontWeight: '800' }}>
                    {extractionEngine === 'gemini-vision' ? '✨ Gemini AI Vision' : '⚙️ Optical OCR'}: {ocrConfidence}% Quality Score
                  </Text>
                </View>
              )}

              {validationWarnings.length > 0 && (
                <View style={{ marginTop: 14, padding: 12, backgroundColor: '#ff950020', borderRadius: 8, borderWidth: 1, borderColor: '#ff9500', width: '100%' }}>
                  <Text style={{ color: '#ff9500', fontWeight: '800', fontSize: 12, marginBottom: 4 }}>
                    ⚠️ SCORECARD INTEGRITY NOTICE
                  </Text>
                  {validationWarnings.slice(0, 2).map((warn, i) => (
                    <Text key={i} style={{ color: colors.text, fontSize: 12 }}>• {warn}</Text>
                  ))}
                  <Text style={{ color: colors.textMuted, fontSize: 11, marginTop: 4 }}>
                    Please review or adjust values in the Batting/Bowling tabs before saving.
                  </Text>
                </View>
              )}

              {matchInfo.result ? (
                <View style={[styles.resultBanner, { backgroundColor: colors.primary + '15', borderColor: colors.primary }]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={{ fontSize: 18 }}>🏆</Text>
                    <Text style={{ color: colors.primary, fontWeight: '800', fontSize: 14, flex: 1 }}>
                      {matchInfo.result}
                    </Text>
                  </View>
                  {matchInfo.mvp ? (
                    <Text style={{ color: colors.text, fontSize: 12, marginTop: 4 }}>
                      ⭐ Player of the Match: <Text style={{ color: colors.primary, fontWeight: '700' }}>{matchInfo.mvp}</Text>
                    </Text>
                  ) : null}
                  {(computedMilestones.centuries.length > 0 || computedMilestones.fifties.length > 0 || computedMilestones.topBowlers.length > 0) ? (
                    <View style={{ marginTop: 6, paddingTop: 6, borderTopWidth: 1, borderTopColor: colors.primary + '30' }}>
                      <Text style={{ color: colors.textMuted, fontSize: 11, fontWeight: '700' }}>
                        Records Detected: {[
                          computedMilestones.centuries.length > 0 ? `💯 ${computedMilestones.centuries.length}x 100s` : '',
                          computedMilestones.fifties.length > 0 ? `🏏 ${computedMilestones.fifties.length}x 50s` : '',
                          computedMilestones.topBowlers.length > 0 ? `🎯 ${computedMilestones.topBowlers.length}x 3W+ Hauls` : ''
                        ].filter(Boolean).join(' • ')}
                      </Text>
                    </View>
                  ) : null}
                  <TouchableOpacity onPress={() => setActiveTab(4)} style={{ marginTop: 8 }}>
                    <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '700' }}>
                      Review Complete Scorecard & Milestones ➔
                    </Text>
                  </TouchableOpacity>
                </View>
              ) : null}
            </Card>

            <TouchableOpacity style={styles.skipToManual} onPress={() => setActiveTab(1)}>
              <Text style={{ color: colors.primary, fontWeight: '700' }}>Or continue with Manual Entry ➔</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Tab 1: Match Details */}
        {activeTab === 1 && (
          <View style={styles.tabContent}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Match Details</Text>

            <View style={styles.inputGroup}>
              <Text style={[styles.label, { color: colors.textMuted }]}>Date (YYYY-MM-DD)</Text>
              <TextInput style={[styles.input, { backgroundColor: colors.surface, color: colors.text, borderColor: colors.border }]} value={matchInfo.date} onChangeText={t => setMatchInfo({ ...matchInfo, date: t })} />
            </View>

            <View style={styles.inputGroup}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                <Text style={[styles.label, { color: colors.textMuted }]}>Team 1 (My Team • CSK)</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  {matchInfo.teamName !== CSK_DEFAULT_TEAM_NAME && (
                    <TouchableOpacity
                      onPress={() => {
                        setMatchInfo(prev => ({ ...prev, teamName: CSK_DEFAULT_TEAM_NAME }));
                        setTeamAId(cskTeamMaster.id);
                        setTeamAMasterId(CSK_DEFAULT_MASTER_ID);
                        setTeamALogo(cskTeamMaster.logo);
                        setTeamANeedsReview(false);
                      }}
                      style={{ backgroundColor: '#F59E0B22', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 4 }}
                    >
                      <Text style={{ color: '#F59E0B', fontSize: 11, fontWeight: '800' }}>Reset to CSK</Text>
                    </TouchableOpacity>
                  )}
                  {teamAMasterId ? (
                    <View style={{ backgroundColor: colors.primary + '20', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 4 }}>
                      <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '700' }}>Master ID: {teamAMasterId}</Text>
                    </View>
                  ) : null}
                </View>
              </View>
              <TextInput
                style={[styles.input, { backgroundColor: colors.surface, color: colors.text, borderColor: teamANeedsReview ? '#ff9500' : colors.border }]}
                value={matchInfo.teamName}
                onChangeText={t => {
                  setMatchInfo({ ...matchInfo, teamName: t });
                  setTeamANeedsReview(false);
                }}
                onBlur={() => {
                  const mapped = resolveMappedTeamName(matchInfo.teamName || CSK_DEFAULT_TEAM_NAME, teamMappingLookup);
                  if (mapped !== matchInfo.teamName) {
                    setMatchInfo(prev => ({ ...prev, teamName: mapped }));
                  }
                }}
                placeholder="Chennai Super Kings"
                placeholderTextColor={colors.textMuted}
              />

              {teamANeedsReview && teamACandidates.length > 0 && (
                <View style={{ marginTop: 6 }}>
                  <Text style={{ color: '#ff9500', fontSize: 11, fontWeight: '700', marginBottom: 4 }}>Did you mean one of these Team Master records?</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                    {teamACandidates.map((c: any) => (
                      <TouchableOpacity
                        key={c.id}
                        style={{ paddingHorizontal: 8, paddingVertical: 4, backgroundColor: colors.surfaceLighter, borderRadius: 6, borderWidth: 1, borderColor: colors.primary, marginRight: 6, marginBottom: 4 }}
                        onPress={() => {
                          setMatchInfo(prev => ({ ...prev, teamName: c.name }));
                          setTeamAId(c.id);
                          setTeamAMasterId(c.teamId);
                          setTeamALogo(c.logo || '');
                          setTeamANeedsReview(false);
                        }}
                      >
                        <Text style={{ color: colors.text, fontSize: 11, fontWeight: '700' }}>
                          ✓ {c.name} {c.teamId ? `(${c.teamId})` : ''}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              )}
            </View>

            <View style={styles.inputGroup}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                <Text style={[styles.label, { color: colors.textMuted }]}>Team 2 (Opponent Team)</Text>
                {teamBMasterId ? (
                  <View style={{ backgroundColor: colors.primary + '20', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 4 }}>
                    <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '700' }}>Master ID: {teamBMasterId}</Text>
                  </View>
                ) : null}
              </View>
              <TextInput
                style={[styles.input, { backgroundColor: colors.surface, color: colors.text, borderColor: teamBNeedsReview ? '#ff9500' : colors.border }]}
                value={matchInfo.opponentTeam}
                onChangeText={t => {
                  setMatchInfo({ ...matchInfo, opponentTeam: t });
                  setTeamBNeedsReview(false);
                }}
                onBlur={() => {
                  const mapped = resolveMappedTeamName(matchInfo.opponentTeam, teamMappingLookup);
                  if (mapped !== matchInfo.opponentTeam) {
                    setMatchInfo(prev => ({ ...prev, opponentTeam: mapped }));
                  }
                }}
                placeholder="e.g. Mumbai Indians (or MUM, RCB)"
                placeholderTextColor={colors.textMuted}
              />

              {teamBNeedsReview && teamBCandidates.length > 0 && (
                <View style={{ marginTop: 6 }}>
                  <Text style={{ color: '#ff9500', fontSize: 11, fontWeight: '700', marginBottom: 4 }}>Did you mean one of these Team Master records?</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                    {teamBCandidates.map((c: any) => (
                      <TouchableOpacity
                        key={c.id}
                        style={{ paddingHorizontal: 8, paddingVertical: 4, backgroundColor: colors.surfaceLighter, borderRadius: 6, borderWidth: 1, borderColor: colors.primary, marginRight: 6, marginBottom: 4 }}
                        onPress={() => {
                          setMatchInfo(prev => ({ ...prev, opponentTeam: c.name }));
                          setTeamBId(c.id);
                          setTeamBMasterId(c.teamId);
                          setTeamBLogo(c.logo || '');
                          setTeamBNeedsReview(false);
                        }}
                      >
                        <Text style={{ color: colors.text, fontSize: 11, fontWeight: '700' }}>
                          ✓ {c.name} {c.teamId ? `(${c.teamId})` : ''}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              )}
            </View>

            <View style={styles.inputGroup}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <Text style={[styles.label, { color: colors.textMuted, marginBottom: 0 }]}>🏆 Tournament (Optional)</Text>
                <TouchableOpacity onPress={() => setQuickTourneyModalVisible(true)}>
                  <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '800' }}>+ New Tournament</Text>
                </TouchableOpacity>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 2 }}>
                <TouchableOpacity
                  onPress={() => setMatchInfo({ ...matchInfo, tournamentId: '' })}
                  style={{
                    paddingHorizontal: 12,
                    paddingVertical: 8,
                    borderRadius: 18,
                    borderWidth: 1,
                    borderColor: !matchInfo.tournamentId ? colors.primary : colors.border,
                    backgroundColor: !matchInfo.tournamentId ? colors.primary + '20' : colors.surface,
                  }}
                >
                  <Text style={{ color: !matchInfo.tournamentId ? colors.primary : colors.textMuted, fontSize: 12, fontWeight: '700' }}>
                    Friendly / Standalone
                  </Text>
                </TouchableOpacity>
                {tournaments.map((t) => {
                  const selected = matchInfo.tournamentId === t._id;
                  return (
                    <TouchableOpacity
                      key={t._id}
                      onPress={() => setMatchInfo({ ...matchInfo, tournamentId: t._id })}
                      style={{
                        paddingHorizontal: 12,
                        paddingVertical: 8,
                        borderRadius: 18,
                        borderWidth: 1,
                        borderColor: selected ? colors.primary : colors.border,
                        backgroundColor: selected ? colors.primary : colors.surface,
                      }}
                    >
                      <Text style={{ color: selected ? '#fff' : colors.text, fontSize: 12, fontWeight: '700' }}>
                        🏆 {t.name}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>

            <StadiumPicker
              label="Venue / Stadium"
              value={matchInfo.venueName}
              onChange={(venue) => setMatchInfo({ ...matchInfo, venueName: venue })}
              placeholder="e.g. Narendra Modi Stadium, Ahmedabad"
            />
            <View style={styles.rowInputs}>
              <View style={[styles.inputGroup, { flex: 1 }]}>
                <Text style={[styles.label, { color: colors.textMuted }]}>Match Type</Text>
                <TextInput style={[styles.input, { backgroundColor: colors.surface, color: colors.text, borderColor: colors.border }]} value={matchInfo.matchType} onChangeText={t => setMatchInfo({ ...matchInfo, matchType: t })} />
              </View>
              <View style={[styles.inputGroup, { flex: 1 }]}>
                <Text style={[styles.label, { color: colors.textMuted }]}>Overs</Text>
                <TextInput style={[styles.input, { backgroundColor: colors.surface, color: colors.text, borderColor: colors.border }]} value={matchInfo.overs} onChangeText={t => setMatchInfo({ ...matchInfo, overs: t })} keyboardType="numeric" />
              </View>
            </View>
            <View style={styles.inputGroup}>
              <Text style={[styles.label, { color: colors.textMuted }]}>Result</Text>
              <TextInput style={[styles.input, { backgroundColor: colors.surface, color: colors.text, borderColor: colors.border }]} value={matchInfo.result} onChangeText={t => setMatchInfo({ ...matchInfo, result: t })} placeholder="e.g. India won by 15 runs" placeholderTextColor={colors.textMuted} />
            </View>
            <View style={styles.inputGroup}>
              <Text style={[styles.label, { color: colors.textMuted }]}>Player of the Match (MVP)</Text>
              <TextInput style={[styles.input, { backgroundColor: colors.surface, color: colors.text, borderColor: colors.border }]} value={matchInfo.mvp} onChangeText={t => setMatchInfo({ ...matchInfo, mvp: t })} placeholder="e.g. Virat Kohli" placeholderTextColor={colors.textMuted} />
            </View>

            <Button title="Next: Batting ➔" onPress={() => setActiveTab(2)} variant="secondary" style={{ marginTop: 12 }} />
          </View>
        )}

        {/* Tab 2: Batting Tab */}
        {activeTab === 2 && (
          <View style={styles.tabContent}>
            <View style={[styles.inningsSwitchContainer, { backgroundColor: colors.surfaceLighter || '#262626', borderColor: colors.border }]}>
              <TouchableOpacity
                style={[
                  styles.inningsSwitchTab,
                  battingInnings === 'teamA' && { backgroundColor: colors.primary, shadowColor: colors.primary, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.3, elevation: 3 }
                ]}
                onPress={() => setBattingInnings('teamA')}
                activeOpacity={0.8}
              >
                <Text
                  numberOfLines={1}
                  style={[
                    styles.inningsSwitchTitle,
                    { color: battingInnings === 'teamA' ? '#fff' : colors.text }
                  ]}
                >
                  Inn 1: {matchInfo.teamName || 'Team 1'}
                </Text>
                <Text
                  style={[
                    styles.inningsSwitchSub,
                    { color: battingInnings === 'teamA' ? 'rgba(255,255,255,0.85)' : colors.textMuted }
                  ]}
                >
                  {batting.filter(b => b.name.trim()).length} Batters
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.inningsSwitchTab,
                  battingInnings === 'teamB' && { backgroundColor: colors.primary, shadowColor: colors.primary, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.3, elevation: 3 }
                ]}
                onPress={() => setBattingInnings('teamB')}
                activeOpacity={0.8}
              >
                <Text
                  numberOfLines={1}
                  style={[
                    styles.inningsSwitchTitle,
                    { color: battingInnings === 'teamB' ? '#fff' : colors.text }
                  ]}
                >
                  Inn 2: {matchInfo.opponentTeam || 'Team 2'}
                </Text>
                <Text
                  style={[
                    styles.inningsSwitchSub,
                    { color: battingInnings === 'teamB' ? 'rgba(255,255,255,0.85)' : colors.textMuted }
                  ]}
                >
                  {teamBBatting.filter(b => b.name.trim()).length} Batters
                </Text>
              </TouchableOpacity>
            </View>

            {battingInnings === 'teamA' ? (
              <>
                <View style={styles.headerRow}>
                  <Text style={[styles.sectionTitle, { color: colors.text, flex: 1 }]} numberOfLines={1}>
                    {matchInfo.teamName || 'Team 1'} Batting (Inn 1)
                  </Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <TouchableOpacity
                      onPress={loadCskBattingXI}
                      style={{
                        backgroundColor: '#F59E0B20',
                        borderColor: '#F59E0B70',
                        borderWidth: 1,
                        paddingHorizontal: 9,
                        paddingVertical: 4,
                        borderRadius: 12,
                      }}
                    >
                      <Text style={{ color: '#F59E0B', fontSize: 11, fontWeight: '800' }}>⚡ Load CSK XI</Text>
                    </TouchableOpacity>
                    <TouchableOpacity onPress={addBatsman}>
                      <Text style={[styles.addText, { color: colors.primary }]}>+ Add</Text>
                    </TouchableOpacity>
                  </View>
                </View>

                {batting.length === 0 ? (
                  <Text style={[styles.emptyText, { color: colors.textMuted }]}>No batsmen added. Tap "+ Add Batsman" to begin.</Text>
                ) : (
                  batting.map((b, idx) => (
                    <Swipeable key={b.id} renderRightActions={() => renderRightActions(() => removeBatsman(b.id))}>
                      <Card style={styles.rowCard}>
                        <View style={styles.rowInputs}>
                          <View style={[styles.inputGroup, { flex: 2, zIndex: 10 }]}>
                            <Text style={[styles.label, { color: colors.textMuted }]}>Player Name</Text>
                            <PlayerAutocomplete value={b.name} onChangeText={(t: string) => updateBatsman(b.id, 'name', t)} onBlurTransform={(val: string) => resolveMappedPlayerName(val, mappingLookup)} players={dbPlayers} colors={colors} styles={styles} />
                          </View>
                          <View style={[styles.inputGroup, { flex: 1 }]}>
                            <Text style={[styles.label, { color: colors.textMuted }]}>Status</Text>
                            <TextInput style={[styles.input, { backgroundColor: colors.surface, color: colors.text, borderColor: colors.border }]} value={b.outStatus} onChangeText={t => updateBatsman(b.id, 'outStatus', t)} placeholder="out/not_out/DNB" placeholderTextColor={colors.textMuted} />
                          </View>
                        </View>
                        <View style={styles.rowInputs}>
                          <View style={[styles.inputGroup, { flex: 1 }]}>
                            <Text style={[styles.label, { color: colors.textMuted }]}>R</Text>
                            <TextInput style={[styles.input, styles.numberInput, { backgroundColor: colors.surface, color: colors.text, borderColor: colors.border }]} value={b.runs} onChangeText={t => updateBatsman(b.id, 'runs', t)} keyboardType="numeric" />
                          </View>
                          <View style={[styles.inputGroup, { flex: 1 }]}>
                            <Text style={[styles.label, { color: colors.textMuted }]}>B</Text>
                            <TextInput style={[styles.input, styles.numberInput, { backgroundColor: colors.surface, color: colors.text, borderColor: colors.border }]} value={b.balls} onChangeText={t => updateBatsman(b.id, 'balls', t)} keyboardType="numeric" />
                          </View>
                          <View style={[styles.inputGroup, { flex: 1 }]}>
                            <Text style={[styles.label, { color: colors.textMuted }]}>4s</Text>
                            <TextInput style={[styles.input, styles.numberInput, { backgroundColor: colors.surface, color: colors.text, borderColor: colors.border }]} value={b.fours} onChangeText={t => updateBatsman(b.id, 'fours', t)} keyboardType="numeric" />
                          </View>
                          <View style={[styles.inputGroup, { flex: 1 }]}>
                            <Text style={[styles.label, { color: colors.textMuted }]}>6s</Text>
                            <TextInput style={[styles.input, styles.numberInput, { backgroundColor: colors.surface, color: colors.text, borderColor: colors.border }]} value={b.sixes} onChangeText={t => updateBatsman(b.id, 'sixes', t)} keyboardType="numeric" />
                          </View>
                        </View>
                        {Number(b.runs) >= 50 && (
                          <View style={[styles.milestoneCardBox, { backgroundColor: colors.surfaceLighter || 'rgba(255,255,255,0.04)', borderColor: colors.primary + '50', marginTop: 10 }]}>
                            <View style={{ flex: 1 }}>
                              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                                <Text style={{ fontSize: 12, fontWeight: '800', color: colors.primary }}>
                                  ⚡ 50 Reached In (Fastest 50 Record)?
                                </Text>
                                <Text style={{ fontSize: 11, color: colors.textMuted }}>
                                  (Optional)
                                </Text>
                              </View>
                              <View style={styles.inlineInputGroup}>
                                <TextInput
                                  style={[styles.milestoneInput, { backgroundColor: colors.surface, color: colors.text, borderColor: colors.primary + '60' }]}
                                  value={b.fastestFiftyBalls || ''}
                                  onChangeText={t => updateBatsman(b.id, 'fastestFiftyBalls', t)}
                                  placeholder={Number(b.balls) > 0 ? `e.g. ${b.balls}` : "e.g. 15"}
                                  placeholderTextColor={colors.textMuted}
                                  keyboardType="numeric"
                                />
                                <View style={[styles.inlineInputBadge, { backgroundColor: colors.primary + '25' }]}>
                                  <Text style={{ color: colors.primary, fontWeight: '900', fontSize: 11 }}>BALLS</Text>
                                </View>
                              </View>
                            </View>

                            {Number(b.runs) >= 100 && (
                              <View style={{ flex: 1, marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.border }}>
                                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                                  <Text style={{ fontSize: 12, fontWeight: '800', color: '#10B981' }}>
                                    💯 100 Reached In (Fastest 100 Record)?
                                  </Text>
                                  <Text style={{ fontSize: 11, color: colors.textMuted }}>
                                    (Optional)
                                  </Text>
                                </View>
                                <View style={styles.inlineInputGroup}>
                                  <TextInput
                                    style={[styles.milestoneInput, { backgroundColor: colors.surface, color: colors.text, borderColor: '#10B98160' }]}
                                    value={b.fastestHundredBalls || ''}
                                    onChangeText={t => updateBatsman(b.id, 'fastestHundredBalls', t)}
                                    placeholder={Number(b.balls) > 0 ? `e.g. ${b.balls}` : "e.g. 35"}
                                    placeholderTextColor={colors.textMuted}
                                    keyboardType="numeric"
                                  />
                                  <View style={[styles.inlineInputBadge, { backgroundColor: '#10B98125' }]}>
                                    <Text style={{ color: '#10B981', fontWeight: '900', fontSize: 11 }}>BALLS</Text>
                                  </View>
                                </View>
                              </View>
                            )}
                          </View>
                        )}
                        <View style={{ marginTop: 8, paddingTop: 6, borderTopWidth: 1, borderTopColor: colors.border }}>
                          <Text style={[styles.label, { color: colors.textMuted, fontSize: 11 }]}>
                            Dismissal / How Out (Optional)
                          </Text>
                          <TextInput
                            style={[
                              styles.input,
                              {
                                height: 42,
                                paddingVertical: 8,
                                paddingHorizontal: 12,
                                fontSize: 13,
                                backgroundColor: colors.surface,
                                color: colors.text,
                                borderColor: colors.border,
                                textAlignVertical: 'center',
                              }
                            ]}
                            value={b.dismissalText || ''}
                            onChangeText={t => updateBatsman(b.id, 'dismissalText', t)}
                            placeholder="e.g. c Warner b Starc"
                            placeholderTextColor={colors.textMuted}
                          />
                        </View>
                      </Card>
                    </Swipeable>
                  ))
                )}

                <View style={[styles.inputGroup, { marginTop: 12 }]}>
                  <Text style={[styles.label, { color: colors.textMuted }]}>Extras (Innings 1: Wides, No Balls, Byes)</Text>
                  <TextInput
                    style={[styles.input, { backgroundColor: colors.surface, color: colors.text, borderColor: colors.border }]}
                    value={String(extrasA || 0)}
                    onChangeText={t => setExtrasA(Number(t) || 0)}
                    keyboardType="numeric"
                  />
                </View>
              </>
            ) : (
              <>
                <View style={styles.headerRow}>
                  <Text style={[styles.sectionTitle, { color: colors.text }]}>
                    {matchInfo.opponentTeam || 'Team 2'} Batting (Inn 2)
                  </Text>
                  <TouchableOpacity onPress={addTeamBBatsman}>
                    <Text style={[styles.addText, { color: colors.primary }]}>+ Add Batsman</Text>
                  </TouchableOpacity>
                </View>

                {teamBBatting.length === 0 ? (
                  <View style={{ padding: 16, backgroundColor: colors.surfaceLighter, borderRadius: 8, marginVertical: 8, alignItems: 'center' }}>
                    <Text style={{ color: colors.textMuted, fontSize: 13, textAlign: 'center' }}>
                      No batsmen recorded for Innings 2 yet. Tap "+ Add Batsman" above to add players.
                    </Text>
                  </View>
                ) : (
                  teamBBatting.map((b, idx) => (
                    <Swipeable key={b.id} renderRightActions={() => renderRightActions(() => removeTeamBBatsman(b.id))}>
                      <Card style={styles.rowCard}>
                        <View style={styles.rowInputs}>
                          <View style={[styles.inputGroup, { flex: 2, zIndex: 10 }]}>
                            <Text style={[styles.label, { color: colors.textMuted }]}>Player Name</Text>
                            <PlayerAutocomplete value={b.name} onChangeText={(t: string) => updateTeamBBatsman(b.id, 'name', t)} onBlurTransform={(val: string) => resolveMappedPlayerName(val, mappingLookup)} players={dbPlayers} colors={colors} styles={styles} />
                          </View>
                          <View style={[styles.inputGroup, { flex: 1 }]}>
                            <Text style={[styles.label, { color: colors.textMuted }]}>Status</Text>
                            <TextInput style={[styles.input, { backgroundColor: colors.surface, color: colors.text, borderColor: colors.border }]} value={b.outStatus} onChangeText={t => updateTeamBBatsman(b.id, 'outStatus', t)} placeholder="out/not_out/DNB" placeholderTextColor={colors.textMuted} />
                          </View>
                        </View>
                        <View style={styles.rowInputs}>
                          <View style={[styles.inputGroup, { flex: 1 }]}>
                            <Text style={[styles.label, { color: colors.textMuted }]}>R</Text>
                            <TextInput style={[styles.input, styles.numberInput, { backgroundColor: colors.surface, color: colors.text, borderColor: colors.border }]} value={b.runs} onChangeText={t => updateTeamBBatsman(b.id, 'runs', t)} keyboardType="numeric" />
                          </View>
                          <View style={[styles.inputGroup, { flex: 1 }]}>
                            <Text style={[styles.label, { color: colors.textMuted }]}>B</Text>
                            <TextInput style={[styles.input, styles.numberInput, { backgroundColor: colors.surface, color: colors.text, borderColor: colors.border }]} value={b.balls} onChangeText={t => updateTeamBBatsman(b.id, 'balls', t)} keyboardType="numeric" />
                          </View>
                          <View style={[styles.inputGroup, { flex: 1 }]}>
                            <Text style={[styles.label, { color: colors.textMuted }]}>4s</Text>
                            <TextInput style={[styles.input, styles.numberInput, { backgroundColor: colors.surface, color: colors.text, borderColor: colors.border }]} value={b.fours} onChangeText={t => updateTeamBBatsman(b.id, 'fours', t)} keyboardType="numeric" />
                          </View>
                          <View style={[styles.inputGroup, { flex: 1 }]}>
                            <Text style={[styles.label, { color: colors.textMuted }]}>6s</Text>
                            <TextInput style={[styles.input, styles.numberInput, { backgroundColor: colors.surface, color: colors.text, borderColor: colors.border }]} value={b.sixes} onChangeText={t => updateTeamBBatsman(b.id, 'sixes', t)} keyboardType="numeric" />
                          </View>
                        </View>
                        {Number(b.runs) >= 50 && (
                          <View style={[styles.milestoneCardBox, { backgroundColor: colors.surfaceLighter || 'rgba(255,255,255,0.04)', borderColor: colors.primary + '50', marginTop: 10 }]}>
                            <View style={{ flex: 1 }}>
                              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                                <Text style={{ fontSize: 12, fontWeight: '800', color: colors.primary }}>
                                  ⚡ 50 Reached In (Fastest 50 Record)?
                                </Text>
                                <Text style={{ fontSize: 11, color: colors.textMuted }}>
                                  (Optional)
                                </Text>
                              </View>
                              <View style={styles.inlineInputGroup}>
                                <TextInput
                                  style={[styles.milestoneInput, { backgroundColor: colors.surface, color: colors.text, borderColor: colors.primary + '60' }]}
                                  value={b.fastestFiftyBalls || ''}
                                  onChangeText={t => updateTeamBBatsman(b.id, 'fastestFiftyBalls', t)}
                                  placeholder={Number(b.balls) > 0 ? `e.g. ${b.balls}` : "e.g. 15"}
                                  placeholderTextColor={colors.textMuted}
                                  keyboardType="numeric"
                                />
                                <View style={[styles.inlineInputBadge, { backgroundColor: colors.primary + '25' }]}>
                                  <Text style={{ color: colors.primary, fontWeight: '900', fontSize: 11 }}>BALLS</Text>
                                </View>
                              </View>
                            </View>

                            {Number(b.runs) >= 100 && (
                              <View style={{ flex: 1, marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.border }}>
                                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                                  <Text style={{ fontSize: 12, fontWeight: '800', color: '#10B981' }}>
                                    💯 100 Reached In (Fastest 100 Record)?
                                  </Text>
                                  <Text style={{ fontSize: 11, color: colors.textMuted }}>
                                    (Optional)
                                  </Text>
                                </View>
                                <View style={styles.inlineInputGroup}>
                                  <TextInput
                                    style={[styles.milestoneInput, { backgroundColor: colors.surface, color: colors.text, borderColor: '#10B98160' }]}
                                    value={b.fastestHundredBalls || ''}
                                    onChangeText={t => updateTeamBBatsman(b.id, 'fastestHundredBalls', t)}
                                    placeholder={Number(b.balls) > 0 ? `e.g. ${b.balls}` : "e.g. 35"}
                                    placeholderTextColor={colors.textMuted}
                                    keyboardType="numeric"
                                  />
                                  <View style={[styles.inlineInputBadge, { backgroundColor: '#10B98125' }]}>
                                    <Text style={{ color: '#10B981', fontWeight: '900', fontSize: 11 }}>BALLS</Text>
                                  </View>
                                </View>
                              </View>
                            )}
                          </View>
                        )}
                        <View style={{ marginTop: 8, paddingTop: 6, borderTopWidth: 1, borderTopColor: colors.border }}>
                          <Text style={[styles.label, { color: colors.textMuted, fontSize: 11 }]}>
                            Dismissal / Catch Details (e.g. c S Gill b J Bumrah)
                          </Text>
                          <TextInput
                            style={[
                              styles.input,
                              {
                                height: 42,
                                paddingVertical: 8,
                                paddingHorizontal: 12,
                                fontSize: 13,
                                backgroundColor: colors.surface,
                                color: colors.text,
                                borderColor: colors.border,
                                textAlignVertical: 'center',
                              }
                            ]}
                            value={b.dismissalText || ''}
                            onChangeText={t => updateTeamBBatsman(b.id, 'dismissalText', t)}
                            placeholder="e.g. c S Gill b J Bumrah (for catch stats)"
                            placeholderTextColor={colors.textMuted}
                          />
                        </View>
                      </Card>
                    </Swipeable>
                  ))
                )}

                <View style={[styles.inputGroup, { marginTop: 12 }]}>
                  <Text style={[styles.label, { color: colors.textMuted }]}>Extras (Innings 2: Wides, No Balls, Byes)</Text>
                  <TextInput
                    style={[styles.input, { backgroundColor: colors.surface, color: colors.text, borderColor: colors.border }]}
                    value={String(extrasB || 0)}
                    onChangeText={t => setExtrasB(Number(t) || 0)}
                    keyboardType="numeric"
                  />
                </View>
              </>
            )}

            <Button title="Next: Bowling ➔" onPress={() => setActiveTab(3)} variant="secondary" style={{ marginTop: 16 }} />
          </View>
        )}

        {/* Tab 3: Bowling Tab */}
        {activeTab === 3 && (
          <View style={styles.tabContent}>
            <View style={[styles.inningsSwitchContainer, { backgroundColor: colors.surfaceLighter || '#262626', borderColor: colors.border }]}>
              <TouchableOpacity
                style={[
                  styles.inningsSwitchTab,
                  bowlingInnings === 'teamB' && { backgroundColor: colors.primary, shadowColor: colors.primary, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.3, elevation: 3 }
                ]}
                onPress={() => setBowlingInnings('teamB')}
                activeOpacity={0.8}
              >
                <Text
                  numberOfLines={1}
                  style={[
                    styles.inningsSwitchTitle,
                    { color: bowlingInnings === 'teamB' ? '#fff' : colors.text }
                  ]}
                >
                  Inn 1: {matchInfo.opponentTeam || 'Team 2'}
                </Text>
                <Text
                  style={[
                    styles.inningsSwitchSub,
                    { color: bowlingInnings === 'teamB' ? 'rgba(255,255,255,0.85)' : colors.textMuted }
                  ]}
                >
                  {bowling.filter(b => b.name.trim()).length} Bowlers
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.inningsSwitchTab,
                  bowlingInnings === 'teamA' && { backgroundColor: colors.primary, shadowColor: colors.primary, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.3, elevation: 3 }
                ]}
                onPress={() => setBowlingInnings('teamA')}
                activeOpacity={0.8}
              >
                <Text
                  numberOfLines={1}
                  style={[
                    styles.inningsSwitchTitle,
                    { color: bowlingInnings === 'teamA' ? '#fff' : colors.text }
                  ]}
                >
                  Inn 2: {matchInfo.teamName || 'Team 1'}
                </Text>
                <Text
                  style={[
                    styles.inningsSwitchSub,
                    { color: bowlingInnings === 'teamA' ? 'rgba(255,255,255,0.85)' : colors.textMuted }
                  ]}
                >
                  {teamABowling.filter(b => b.name.trim()).length} Bowlers
                </Text>
              </TouchableOpacity>
            </View>

            {bowlingInnings === 'teamB' ? (
              <>
                <View style={styles.headerRow}>
                  <Text style={[styles.sectionTitle, { color: colors.text }]}>
                    {matchInfo.opponentTeam || 'Team 2'} Bowling (Inn 1)
                  </Text>
                  <TouchableOpacity onPress={addBowler}>
                    <Text style={[styles.addText, { color: colors.primary }]}>+ Add Bowler</Text>
                  </TouchableOpacity>
                </View>

                {bowling.length === 0 ? (
                  <Text style={[styles.emptyText, { color: colors.textMuted }]}>No bowlers added. Tap "+ Add Bowler" to begin.</Text>
                ) : (
                  bowling.map((b, idx) => (
                    <Swipeable key={b.id} renderRightActions={() => renderRightActions(() => removeBowler(b.id))}>
                      <Card style={styles.rowCard}>
                        <View style={[styles.inputGroup, { zIndex: 10 }]}>
                          <Text style={[styles.label, { color: colors.textMuted }]}>Bowler Name</Text>
                          <PlayerAutocomplete value={b.name} onChangeText={(t: string) => updateBowler(b.id, 'name', t)} onBlurTransform={(val: string) => resolveMappedPlayerName(val, mappingLookup)} players={dbPlayers} colors={colors} styles={styles} />
                        </View>
                        <View style={styles.rowInputs}>
                          <View style={[styles.inputGroup, { flex: 1 }]}>
                            <Text style={[styles.label, { color: colors.textMuted }]}>O</Text>
                            <TextInput style={[styles.input, styles.numberInput, { backgroundColor: colors.surface, color: colors.text, borderColor: colors.border }]} value={b.overs} onChangeText={t => updateBowler(b.id, 'overs', t)} keyboardType="numeric" />
                          </View>
                          <View style={[styles.inputGroup, { flex: 1 }]}>
                            <Text style={[styles.label, { color: colors.textMuted }]}>M</Text>
                            <TextInput style={[styles.input, styles.numberInput, { backgroundColor: colors.surface, color: colors.text, borderColor: colors.border }]} value={b.maidens} onChangeText={t => updateBowler(b.id, 'maidens', t)} keyboardType="numeric" />
                          </View>
                          <View style={[styles.inputGroup, { flex: 1 }]}>
                            <Text style={[styles.label, { color: colors.textMuted }]}>R</Text>
                            <TextInput style={[styles.input, styles.numberInput, { backgroundColor: colors.surface, color: colors.text, borderColor: colors.border }]} value={b.runs} onChangeText={t => updateBowler(b.id, 'runs', t)} keyboardType="numeric" />
                          </View>
                          <View style={[styles.inputGroup, { flex: 1 }]}>
                            <Text style={[styles.label, { color: colors.textMuted }]}>W</Text>
                            <TextInput style={[styles.input, styles.numberInput, { backgroundColor: colors.surface, color: colors.text, borderColor: colors.border }]} value={b.wickets} onChangeText={t => updateBowler(b.id, 'wickets', t)} keyboardType="numeric" />
                          </View>
                        </View>
                      </Card>
                    </Swipeable>
                  ))
                )}
              </>
            ) : (
              <>
                <View style={styles.headerRow}>
                  <Text style={[styles.sectionTitle, { color: colors.text, flex: 1 }]} numberOfLines={1}>
                    {matchInfo.teamName || 'Team 1'} Bowling (Inn 2)
                  </Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <TouchableOpacity
                      onPress={loadCskBowlingUnit}
                      style={{
                        backgroundColor: '#F59E0B20',
                        borderColor: '#F59E0B70',
                        borderWidth: 1,
                        paddingHorizontal: 9,
                        paddingVertical: 4,
                        borderRadius: 12,
                      }}
                    >
                      <Text style={{ color: '#F59E0B', fontSize: 11, fontWeight: '800' }}>⚡ CSK Bowlers</Text>
                    </TouchableOpacity>
                    <TouchableOpacity onPress={addTeamABowler}>
                      <Text style={[styles.addText, { color: colors.primary }]}>+ Add</Text>
                    </TouchableOpacity>
                  </View>
                </View>

                {teamABowling.length === 0 ? (
                  <View style={{ padding: 16, backgroundColor: colors.surfaceLighter, borderRadius: 8, marginVertical: 8, alignItems: 'center' }}>
                    <Text style={{ color: colors.textMuted, fontSize: 13, textAlign: 'center' }}>
                      No bowlers recorded for Innings 2 yet. Tap "+ Add Bowler" above to add bowlers.
                    </Text>
                  </View>
                ) : (
                  teamABowling.map((b, idx) => (
                    <Swipeable key={b.id} renderRightActions={() => renderRightActions(() => removeTeamABowler(b.id))}>
                      <Card style={styles.rowCard}>
                        <View style={[styles.inputGroup, { zIndex: 10 }]}>
                          <Text style={[styles.label, { color: colors.textMuted }]}>Bowler Name</Text>
                          <PlayerAutocomplete value={b.name} onChangeText={(t: string) => updateTeamABowler(b.id, 'name', t)} onBlurTransform={(val: string) => resolveMappedPlayerName(val, mappingLookup)} players={dbPlayers} colors={colors} styles={styles} />
                        </View>
                        <View style={styles.rowInputs}>
                          <View style={[styles.inputGroup, { flex: 1 }]}>
                            <Text style={[styles.label, { color: colors.textMuted }]}>O</Text>
                            <TextInput style={[styles.input, styles.numberInput, { backgroundColor: colors.surface, color: colors.text, borderColor: colors.border }]} value={b.overs} onChangeText={t => updateTeamABowler(b.id, 'overs', t)} keyboardType="numeric" />
                          </View>
                          <View style={[styles.inputGroup, { flex: 1 }]}>
                            <Text style={[styles.label, { color: colors.textMuted }]}>M</Text>
                            <TextInput style={[styles.input, styles.numberInput, { backgroundColor: colors.surface, color: colors.text, borderColor: colors.border }]} value={b.maidens} onChangeText={t => updateTeamABowler(b.id, 'maidens', t)} keyboardType="numeric" />
                          </View>
                          <View style={[styles.inputGroup, { flex: 1 }]}>
                            <Text style={[styles.label, { color: colors.textMuted }]}>R</Text>
                            <TextInput style={[styles.input, styles.numberInput, { backgroundColor: colors.surface, color: colors.text, borderColor: colors.border }]} value={b.runs} onChangeText={t => updateTeamABowler(b.id, 'runs', t)} keyboardType="numeric" />
                          </View>
                          <View style={[styles.inputGroup, { flex: 1 }]}>
                            <Text style={[styles.label, { color: colors.textMuted }]}>W</Text>
                            <TextInput style={[styles.input, styles.numberInput, { backgroundColor: colors.surface, color: colors.text, borderColor: colors.border }]} value={b.wickets} onChangeText={t => updateTeamABowler(b.id, 'wickets', t)} keyboardType="numeric" />
                          </View>
                        </View>
                      </Card>
                    </Swipeable>
                  ))
                )}
              </>
            )}

            <Button title="Next: Review Match ➔" onPress={() => setActiveTab(4)} variant="secondary" style={{ marginTop: 16 }} />
          </View>
        )}

        {/* Tab 4: Review Tab */}
        {activeTab === 4 && (
          <View style={styles.tabContent}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Review Match & Career Sync</Text>
            <Card style={styles.summaryCard}>
              <Text style={[styles.summaryTitle, { color: colors.text }]}>{matchInfo.teamName || 'Team 1'} vs {matchInfo.opponentTeam || 'Team 2'}</Text>
              {matchInfo.tournamentId ? (
                <Text style={{ color: colors.primary, fontWeight: '800', fontSize: 12, marginBottom: 4 }}>
                  🏆 Tournament: {tournaments.find(t => t._id === matchInfo.tournamentId)?.name || 'Selected Tournament'}
                </Text>
              ) : null}
              <Text style={{ color: colors.textMuted }}>Date: {matchInfo.date} | Venue: {matchInfo.venueName || 'N/A'}</Text>
              <Text style={{ color: colors.textMuted }}>Result: {matchInfo.result || 'In progress'}</Text>
              {matchInfo.mvp ? (
                <Text style={{ color: colors.primary, fontWeight: '700', marginTop: 4 }}>Player of Match: {matchInfo.mvp}</Text>
              ) : null}

              <View style={styles.divider} />

              <Text style={[styles.summarySubtitle, { color: colors.text }]}>Innings 1 ({matchInfo.teamName || 'Team 1'})</Text>
              <Text style={{ color: colors.textMuted }}>Batsmen: {batting.filter(b => b.name.trim()).length} players</Text>
              <Text style={{ color: colors.textMuted }}>Batting Runs: {batting.reduce((s, b) => s + (Number(b.runs) || 0), 0)} | Extras: {extrasA}</Text>
              <Text style={{ color: colors.text, fontWeight: '700', marginTop: 2 }}>
                Total Score: {batting.reduce((s, b) => s + (Number(b.runs) || 0), 0) + extrasA} runs
              </Text>

              {teamBBatting.length > 0 && (
                <>
                  <View style={styles.divider} />
                  <Text style={[styles.summarySubtitle, { color: colors.text }]}>Innings 2 ({matchInfo.opponentTeam || 'Team 2'})</Text>
                  <Text style={{ color: colors.textMuted }}>Batsmen: {teamBBatting.filter(b => b.name.trim()).length} players</Text>
                  <Text style={{ color: colors.textMuted }}>Batting Runs: {teamBBatting.reduce((s, b) => s + (Number(b.runs) || 0), 0)} | Extras: {extrasB}</Text>
                  <Text style={{ color: colors.text, fontWeight: '700', marginTop: 2 }}>
                    Total Score: {teamBBatting.reduce((s, b) => s + (Number(b.runs) || 0), 0) + extrasB} runs
                  </Text>
                </>
              )}

              <View style={styles.divider} />

              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8, gap: 8 }}>
                <Text style={[styles.summarySubtitle, { color: colors.text, marginBottom: 0, flex: 1 }]} numberOfLines={1}>
                  🌟 Match Records & Milestones
                </Text>
                <View style={{ backgroundColor: colors.primary + '20', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, flexShrink: 0 }}>
                  <Text style={{ color: colors.primary, fontSize: 10, fontWeight: '800' }}>AI ANALYZED</Text>
                </View>
              </View>

              {/* Match Result & Margin Box */}
              <View style={[styles.milestoneCard, { backgroundColor: colors.surfaceLighter || '#252525', borderColor: colors.border }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text style={{ fontSize: 20 }}>🏆</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: colors.textMuted, fontSize: 10, fontWeight: '800', letterSpacing: 0.5 }}>MATCH OUTCOME</Text>
                    <Text style={{ color: colors.primary, fontSize: 15, fontWeight: '900', marginTop: 1 }}>
                      {matchInfo.result || 'Result pending'}
                    </Text>
                  </View>
                </View>

                {matchInfo.mvp ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: colors.border }}>
                    <Text style={{ fontSize: 18 }}>⭐</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: colors.textMuted, fontSize: 10, fontWeight: '800', letterSpacing: 0.5 }}>PLAYER OF THE MATCH</Text>
                      <Text style={{ color: colors.text, fontSize: 14, fontWeight: '800', marginTop: 1 }}>{matchInfo.mvp}</Text>
                    </View>
                  </View>
                ) : null}

                {computedMilestones.highestIndividualScore ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: colors.border }}>
                    <Text style={{ fontSize: 18 }}>🏏</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: colors.textMuted, fontSize: 10, fontWeight: '800', letterSpacing: 0.5 }}>HIGHEST INDIVIDUAL SCORE</Text>
                      <Text style={{ color: colors.primary, fontSize: 14, fontWeight: '800', marginTop: 1 }}>{computedMilestones.highestIndividualScore}</Text>
                    </View>
                  </View>
                ) : null}
              </View>

              {/* Batting Milestones: 100s & 50s */}
              <View style={{ marginTop: 12 }}>
                <Text style={{ color: colors.textMuted, fontSize: 11, fontWeight: '800', marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5 }}>
                  Batting Milestones & Fastest Records (50s & 100s)
                </Text>

                {computedMilestones.centuries.length > 0 && (
                  <View style={{ marginBottom: 10 }}>
                    {computedMilestones.centuries.map((c: any, i: number) => (
                      <View key={'cen_' + (c.id || i)} style={[styles.milestoneCardBox, { backgroundColor: '#ffd70012', borderColor: '#ffd70050', marginBottom: 8 }]}>
                        <View style={styles.milestoneCardTop}>
                          <Text style={{ fontSize: 20 }}>💯</Text>
                          <View style={{ flex: 1 }}>
                            <Text style={{ color: '#ffd700', fontWeight: '900', fontSize: 14 }}>
                              {c.name} - {c.runs} Runs {c.balls ? `(${c.balls}b)` : ''}
                            </Text>
                            <Text style={{ color: colors.textMuted, fontSize: 11, marginTop: 2 }}>
                              {c.team ? `${c.team} • ` : ''}{c.fours || 0} Fours, {c.sixes || 0} Sixes
                            </Text>
                          </View>
                          <View style={[styles.pillBadge, { backgroundColor: '#ffd700' }]}>
                            <Text style={{ color: '#000', fontSize: 10, fontWeight: '900' }}>CENTURY</Text>
                          </View>
                        </View>

                        {/* Editable Fastest 50 & 100 Balls Inputs */}
                        <View style={[styles.milestoneInputSection, { borderTopColor: '#ffd70030' }]}>
                          <View style={{ flex: 1 }}>
                            <Text style={{ fontSize: 11, fontWeight: '800', color: '#ffd700', marginBottom: 4 }}>
                              ⚡ 50 In (Balls)?
                            </Text>
                            <View style={styles.inlineInputGroup}>
                              <TextInput
                                style={[styles.milestoneInput, { backgroundColor: colors.surface, color: colors.text, borderColor: '#ffd70050' }]}
                                value={c.fastestFiftyBalls || ''}
                                onChangeText={val => updateBatterMilestone(c.id, 'fastestFiftyBalls', val, c.isTeamB)}
                                placeholder={c.balls ? `e.g. ${Math.min(Number(c.balls), Math.round((50 / Number(c.runs)) * Number(c.balls)))}` : "15"}
                                placeholderTextColor={colors.textMuted}
                                keyboardType="numeric"
                              />
                              <View style={[styles.inlineInputBadge, { backgroundColor: '#ffd70025' }]}>
                                <Text style={{ color: '#ffd700', fontWeight: '900', fontSize: 11 }}>BALLS</Text>
                              </View>
                            </View>
                          </View>

                          <View style={{ flex: 1, marginLeft: 10 }}>
                            <Text style={{ fontSize: 11, fontWeight: '800', color: '#ffd700', marginBottom: 4 }}>
                              ⚡ 100 In (Balls)?
                            </Text>
                            <View style={styles.inlineInputGroup}>
                              <TextInput
                                style={[styles.milestoneInput, { backgroundColor: colors.surface, color: colors.text, borderColor: '#ffd70050' }]}
                                value={c.fastestHundredBalls || ''}
                                onChangeText={val => updateBatterMilestone(c.id, 'fastestHundredBalls', val, c.isTeamB)}
                                placeholder={c.balls ? `e.g. ${c.balls}` : "35"}
                                placeholderTextColor={colors.textMuted}
                                keyboardType="numeric"
                              />
                              <View style={[styles.inlineInputBadge, { backgroundColor: '#ffd70025' }]}>
                                <Text style={{ color: '#ffd700', fontWeight: '900', fontSize: 11 }}>BALLS</Text>
                              </View>
                            </View>
                          </View>
                        </View>
                      </View>
                    ))}
                  </View>
                )}

                {computedMilestones.fifties.length > 0 && (
                  <View style={{ marginBottom: 10 }}>
                    {computedMilestones.fifties.map((f: any, i: number) => (
                      <View key={'fif_' + (f.id || i)} style={[styles.milestoneCardBox, { backgroundColor: colors.primary + '12', borderColor: colors.primary + '50', marginBottom: 8 }]}>
                        <View style={styles.milestoneCardTop}>
                          <Text style={{ fontSize: 20 }}>🏏</Text>
                          <View style={{ flex: 1 }}>
                            <Text style={{ color: colors.primary, fontWeight: '900', fontSize: 14 }}>
                              {f.name} - {f.runs} Runs {f.balls ? `(${f.balls}b)` : ''}
                            </Text>
                            <Text style={{ color: colors.textMuted, fontSize: 11, marginTop: 2 }}>
                              {f.team ? `${f.team} • ` : ''}{f.fours || 0} Fours, {f.sixes || 0} Sixes
                            </Text>
                          </View>
                          <View style={[styles.pillBadge, { backgroundColor: colors.primary }]}>
                            <Text style={{ color: '#fff', fontSize: 10, fontWeight: '900' }}>FIFTY (50)</Text>
                          </View>
                        </View>

                        {/* Editable Fastest 50 Balls Input */}
                        <View style={[styles.milestoneInputSection, { borderTopColor: colors.primary + '30' }]}>
                          <View style={{ flex: 1 }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                              <Text style={{ fontSize: 11, fontWeight: '800', color: colors.primary }}>
                                ⚡ 50 Reached In (Fastest 50 Record)?
                              </Text>
                              <Text style={{ fontSize: 10, color: colors.textMuted }}>
                                (Career stats me save hoga)
                              </Text>
                            </View>
                            <View style={styles.inlineInputGroup}>
                              <TextInput
                                style={[styles.milestoneInput, { backgroundColor: colors.surface, color: colors.text, borderColor: colors.primary + '60' }]}
                                value={f.fastestFiftyBalls || ''}
                                onChangeText={val => updateBatterMilestone(f.id, 'fastestFiftyBalls', val, f.isTeamB)}
                                placeholder={f.balls ? `e.g. ${f.balls}` : "e.g. 15"}
                                placeholderTextColor={colors.textMuted}
                                keyboardType="numeric"
                              />
                              <View style={[styles.inlineInputBadge, { backgroundColor: colors.primary + '25' }]}>
                                <Text style={{ color: colors.primary, fontWeight: '900', fontSize: 11 }}>BALLS</Text>
                              </View>
                            </View>
                          </View>
                        </View>
                      </View>
                    ))}
                  </View>
                )}

                {computedMilestones.centuries.length === 0 && computedMilestones.fifties.length === 0 && (
                  <Text style={{ color: colors.textMuted, fontSize: 12, fontStyle: 'italic', marginBottom: 4 }}>
                    No 50s or 100s scored in this match.
                  </Text>
                )}
              </View>

              {/* Bowling Milestones: 3W+ Hauls with Hat-trick & 5W Inputs */}
              <View style={{ marginTop: 10 }}>
                <Text style={{ color: colors.textMuted, fontSize: 11, fontWeight: '800', marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.5 }}>
                  Bowling Highlights (3+ Wickets, Hat-tricks & 5W Hauls)
                </Text>

                {computedMilestones.topBowlers.length > 0 ? (
                  <View style={{ marginBottom: 6 }}>
                    {computedMilestones.topBowlers.map((bw: any, i: number) => {
                      const isFiveW = Number(bw.wickets) >= 5;
                      const hasHatTrick = (Number(bw.hattricks) || 0) > 0;

                      return (
                        <View key={'bw_' + (bw.id || i)} style={[styles.milestoneCardBox, { backgroundColor: '#10b98112', borderColor: '#10b98150', marginBottom: 8 }]}>
                          <View style={styles.milestoneCardTop}>
                            <Text style={{ fontSize: 20 }}>🎯</Text>
                            <View style={{ flex: 1 }}>
                              <Text style={{ color: '#10b981', fontWeight: '900', fontSize: 14 }}>
                                {bw.name} - {bw.wickets} Wickets
                              </Text>
                              <Text style={{ color: colors.textMuted, fontSize: 11, marginTop: 2 }}>
                                {bw.team ? `${bw.team} • ` : ''}{bw.runsConceded ?? bw.runs ?? 0} runs ({bw.overs} ov)
                              </Text>
                            </View>
                            <View style={[styles.pillBadge, { backgroundColor: isFiveW ? '#f59e0b' : '#10b981' }]}>
                              <Text style={{ color: '#fff', fontSize: 10, fontWeight: '900' }}>
                                {isFiveW ? '5W HAUL' : `${bw.wickets}W HAUL`}
                              </Text>
                            </View>
                          </View>

                          {/* Editable Hat-trick and 5W Haul Inputs */}
                          <View style={[styles.milestoneInputSection, { borderTopColor: '#10b98130', flexDirection: 'row', gap: 10 }]}>
                            {/* Hat-trick Input / Quick Toggle */}
                            <View style={{ flex: 1 }}>
                              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                                <Text style={{ fontSize: 11, fontWeight: '800', color: '#10b981' }}>
                                  🎩 Hat-trick li?
                                </Text>
                                <Text style={{ fontSize: 9.5, color: colors.textMuted }}>
                                  (3 balls 3 wkts)
                                </Text>
                              </View>
                              <View style={styles.inlineInputGroup}>
                                <TextInput
                                  style={[styles.milestoneInput, { backgroundColor: colors.surface, color: colors.text, borderColor: '#10b98160' }]}
                                  value={String(bw.hattricks ?? '0')}
                                  onChangeText={val => updateBowlerMilestone(bw.id, 'hattricks', val, bw.isTeamA)}
                                  placeholder="0"
                                  placeholderTextColor={colors.textMuted}
                                  keyboardType="numeric"
                                />
                                <TouchableOpacity
                                  activeOpacity={0.7}
                                  onPress={() => {
                                    const nextVal = hasHatTrick ? '0' : '1';
                                    updateBowlerMilestone(bw.id, 'hattricks', nextVal, bw.isTeamA);
                                  }}
                                  style={[
                                    styles.inlineInputBadge,
                                    { backgroundColor: hasHatTrick ? '#10b981' : '#10b98125' }
                                  ]}
                                >
                                  <Text style={{ color: hasHatTrick ? '#fff' : '#10b981', fontWeight: '900', fontSize: 11 }}>
                                    {hasHatTrick ? '✓ 1 HAT-TRICK' : '+ ADD 1'}
                                  </Text>
                                </TouchableOpacity>
                              </View>
                            </View>

                            {/* 5-Wicket Haul confirmation box (if wickets >= 5) */}
                            {isFiveW && (
                              <View style={{ flex: 1 }}>
                                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                                  <Text style={{ fontSize: 11, fontWeight: '800', color: '#f59e0b' }}>
                                    🔥 5W Haul
                                  </Text>
                                  <Text style={{ fontSize: 9.5, color: colors.textMuted }}>
                                    (Auto-detected)
                                  </Text>
                                </View>
                                <View style={styles.inlineInputGroup}>
                                  <TextInput
                                    style={[styles.milestoneInput, { backgroundColor: colors.surface, color: colors.text, borderColor: '#f59e0b60' }]}
                                    value={String(bw.fiveWickets ?? '1')}
                                    onChangeText={val => updateBowlerMilestone(bw.id, 'fiveWickets', val, bw.isTeamA)}
                                    placeholder="1"
                                    placeholderTextColor={colors.textMuted}
                                    keyboardType="numeric"
                                  />
                                  <View style={[styles.inlineInputBadge, { backgroundColor: '#f59e0b25' }]}>
                                    <Text style={{ color: '#f59e0b', fontWeight: '900', fontSize: 11 }}>5W</Text>
                                  </View>
                                </View>
                              </View>
                            )}
                          </View>
                        </View>
                      );
                    })}
                  </View>
                ) : (
                  <Text style={{ color: colors.textMuted, fontSize: 12, fontStyle: 'italic', marginBottom: 4 }}>
                    No 3+ wicket hauls recorded in this match.
                  </Text>
                )}
              </View>

              {/* Fielding Highlights (Catches from Opponent Batting) */}
              <View style={{ marginTop: 10 }}>
                <Text style={{ color: colors.textMuted, fontSize: 11, fontWeight: '800', marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.5 }}>
                  Fielding Highlights (Catches from Opponent Scorecard)
                </Text>
                {computedFieldingCatches.length > 0 ? (
                  <View style={{ marginBottom: 6 }}>
                    {computedFieldingCatches.map((fc: any, i: number) => (
                      <View key={'fc_' + i} style={[styles.milestoneBadgeRow, { backgroundColor: '#0284c718', borderColor: '#0284c750' }]}>
                        <Text style={{ fontSize: 16 }}>🧤</Text>
                        <View style={{ flex: 1 }}>
                          <Text style={{ color: '#0284c7', fontWeight: '800', fontSize: 13 }}>
                            {fc.fielder} - {fc.count} Catch{fc.count > 1 ? 'es' : ''}
                          </Text>
                          <Text style={{ color: colors.textMuted, fontSize: 11 }}>
                            Opponent dismissals credited to {matchInfo.teamName || 'Your Team'}
                          </Text>
                        </View>
                        <View style={[styles.pillBadge, { backgroundColor: '#0284c7' }]}>
                          <Text style={{ color: '#fff', fontSize: 10, fontWeight: '900' }}>{fc.count} CATCH{fc.count > 1 ? 'ES' : ''}</Text>
                        </View>
                      </View>
                    ))}
                  </View>
                ) : (
                  <Text style={{ color: colors.textMuted, fontSize: 12, fontStyle: 'italic', marginBottom: 4 }}>
                    No catches recorded from opponent scorecard.
                  </Text>
                )}
              </View>

              {/* Top Performers */}
              {(computedMilestones.bestBatter || computedMilestones.bestBowler) && (
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                  {computedMilestones.bestBatter ? (
                    <View style={[styles.topPerformerBox, { backgroundColor: colors.surfaceLighter || '#252525', borderColor: colors.border }]}>
                      <Text style={{ color: colors.textMuted, fontSize: 10, fontWeight: '800' }}>⚡ TOP BATTER</Text>
                      <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700', marginTop: 2 }} numberOfLines={1}>{computedMilestones.bestBatter}</Text>
                    </View>
                  ) : null}
                  {computedMilestones.bestBowler ? (
                    <View style={[styles.topPerformerBox, { backgroundColor: colors.surfaceLighter || '#252525', borderColor: colors.border }]}>
                      <Text style={{ color: colors.textMuted, fontSize: 10, fontWeight: '800' }}>⚡ TOP BOWLER</Text>
                      <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700', marginTop: 2 }} numberOfLines={1}>{computedMilestones.bestBowler}</Text>
                    </View>
                  ) : null}
                </View>
              )}

              <View style={styles.divider} />
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 13 }}>
                  Career Mode Sync:
                </Text>
                <Text style={{ color: colors.textMuted, fontSize: 13 }}>
                  Both teams and all player career stats will update
                </Text>
              </View>
            </Card>

            <Button
              title={isSaving ? "Saving to Career Mode..." : "Save Match to Career Mode 🚀"}
              onPress={saveMatch}
              variant="primary"
              style={styles.saveBtn}
              disabled={isSaving}
            />
          </View>
        )}
      </ScrollView>

      {/* Missing Fields Modal - prompts ONLY for fields not found in the scorecard */}
      <Modal
        visible={missingFieldsModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setMissingFieldsModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalOverlay}
        >
          <View style={[styles.modalCard, { backgroundColor: colors.surface || '#1e1e1e', borderColor: colors.border }]}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1, paddingRight: 10 }}>
                <Text style={[styles.modalTitle, { color: colors.text }]}>
                  📝 Enter Missing Details
                </Text>
                <Text style={[styles.modalSubtitle, { color: colors.textMuted }]}>
                  Scorecard scanned! Only {missingFields.length} field{missingFields.length > 1 ? 's were' : ' was'} not found on the image:
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setMissingFieldsModalVisible(false)}
                style={styles.closeBtn}
              >
                <Text style={{ color: colors.textMuted, fontSize: 18, fontWeight: '700' }}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 380, marginVertical: 12 }}>
              {missingFields.map((field, idx) => (
                <View key={field.key} style={styles.missingFieldRow}>
                  <View style={styles.missingBadgeRow}>
                    <Text style={[styles.missingFieldBadge, { backgroundColor: colors.primary + '25', color: colors.primary }]}>
                      MISSING #{idx + 1}
                    </Text>
                    <Text style={[styles.missingFieldLabel, { color: colors.text }]}>
                      {field.label}
                    </Text>
                  </View>
                  {field.key === 'venueName' && (
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8, marginTop: 4 }}>
                      {POPULAR_STADIUM_CHIPS.map((chip) => {
                        const isSelected = field.value === chip.fullName;
                        return (
                          <TouchableOpacity
                            key={chip.shortName}
                            style={{
                              paddingHorizontal: 8,
                              paddingVertical: 4,
                              backgroundColor: isSelected ? colors.primary + '25' : colors.surfaceLighter,
                              borderColor: isSelected ? colors.primary : colors.border,
                              borderWidth: 1,
                              borderRadius: 12,
                              marginRight: 6,
                            }}
                            onPress={() => handleUpdateMissingField(field.key, chip.fullName)}
                          >
                            <Text style={{ fontSize: 11, fontWeight: isSelected ? '700' : '500', color: isSelected ? colors.primary : colors.text }}>
                              {isSelected ? '✓ ' : ''}{chip.shortName}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </ScrollView>
                  )}
                  <TextInput
                    style={[styles.missingInput, { backgroundColor: colors.background, color: colors.text, borderColor: colors.border }]}
                    placeholder={field.placeholder}
                    placeholderTextColor={colors.textMuted}
                    value={field.value}
                    onChangeText={(val) => handleUpdateMissingField(field.key, val)}
                    autoCapitalize={field.key === 'teamName' || field.key === 'opponentTeam' || field.key === 'venueName' ? 'words' : 'none'}
                    keyboardType={field.key === 'overs' ? 'numeric' : 'default'}
                  />
                </View>
              ))}
            </ScrollView>

            <View style={styles.modalActionsRow}>
              <TouchableOpacity
                style={[styles.skipBtn, { borderColor: colors.border }]}
                onPress={() => {
                  setMissingFieldsModalVisible(false);
                  setActiveTab(1);
                }}
              >
                <Text style={[styles.skipBtnText, { color: colors.textMuted }]}>Edit in Tabs</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.confirmBtn, { backgroundColor: colors.primary }]}
                onPress={handleConfirmMissingFields}
              >
                <Text style={styles.confirmBtnText}>Save & Proceed to Review ➔</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Detailed Diagnostics & Error Modal */}
      <ErrorAlertModal
        visible={showErrorModal}
        error={activeError}
        onClose={() => setShowErrorModal(false)}
      />

      {/* WCC2 / Custom Player Name Auto-Mapping Modal */}
      <NameMappingModal
        visible={mappingModalVisible}
        onClose={() => setMappingModalVisible(false)}
        onMappingsUpdated={(updated) => setNameMappings(updated)}
      />

      {/* Quick Create Tournament Modal */}
      <Modal
        visible={quickTourneyModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setQuickTourneyModalVisible(false)}
      >
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'center', padding: 20 }}>
          <View style={{ backgroundColor: colors.surface, borderRadius: 16, padding: 18, borderWidth: 1, borderColor: colors.border }}>
            <Text style={{ color: colors.text, fontSize: 17, fontWeight: '900', marginBottom: 6 }}>
              🏆 Create Tournament
            </Text>
            <Text style={{ color: colors.textMuted, fontSize: 12, marginBottom: 14 }}>
              Tournament create hote hi ye match uski Points Table aur Orange/Purple Cap me count hoga.
            </Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.background, color: colors.text, borderColor: colors.border, marginBottom: 14 }]}
              placeholder="e.g. IPL 2026, World Cup 2026"
              placeholderTextColor={colors.textMuted}
              value={newTourneyName}
              onChangeText={setNewTourneyName}
            />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <TouchableOpacity
                style={{ flex: 1, height: 42, borderRadius: 10, borderWidth: 1, borderColor: colors.border, justifyContent: 'center', alignItems: 'center' }}
                onPress={() => setQuickTourneyModalVisible(false)}
              >
                <Text style={{ color: colors.textMuted, fontWeight: '700' }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={{ flex: 1, height: 42, borderRadius: 10, backgroundColor: colors.primary, justifyContent: 'center', alignItems: 'center' }}
                onPress={handleQuickCreateTournament}
                disabled={isCreatingTourney}
              >
                {isCreatingTourney ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={{ color: '#fff', fontWeight: '800' }}>Create & Link</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  tabBar: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    paddingTop: 8,
    justifyContent: 'space-around',
  },
  tabItem: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabText: {
    fontWeight: '700',
    fontSize: 13,
    textAlign: 'center',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 150,
  },
  inningsSwitchContainer: {
    flexDirection: 'row',
    borderRadius: 12,
    borderWidth: 1,
    padding: 4,
    marginBottom: 16,
    gap: 6,
  },
  inningsSwitchTab: {
    flex: 1,
    paddingVertical: 9,
    paddingHorizontal: 8,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inningsSwitchTitle: {
    fontWeight: '800',
    fontSize: 12,
    textAlign: 'center',
  },
  inningsSwitchSub: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
    textAlign: 'center',
  },
  numberInput: {
    textAlign: 'center',
    paddingHorizontal: 4,
    fontWeight: '700',
  },
  uiErrorBanner: {
    marginHorizontal: 16,
    marginTop: 10,
    marginBottom: 4,
    borderRadius: 12,
    borderWidth: 1.5,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  uiErrorBannerLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  uiErrorBannerTitle: {
    fontWeight: '800',
    fontSize: 13,
  },
  uiErrorBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  uiErrorBadgeText: {
    color: '#FFF',
    fontSize: 10,
    fontWeight: '800',
  },
  uiErrorBannerMsg: {
    fontSize: 12,
    lineHeight: 16,
    marginTop: 2,
  },
  uiErrorBannerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  uiErrorDetailsBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
  },
  uiErrorDetailsBtnText: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '700',
  },
  uiErrorCloseBtn: {
    padding: 6,
  },
  tabContent: {
    flex: 1,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '900',
    marginBottom: 20,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  addText: {
    fontWeight: '700',
    fontSize: 15,
  },
  inputGroup: {
    marginBottom: 16,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 6,
    textTransform: 'uppercase',
  },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
  },
  rowInputs: {
    flexDirection: 'row',
    gap: 12,
  },
  rowCard: {
    padding: 16,
    marginBottom: 16,
  },
  deleteAction: {
    backgroundColor: '#ff3b30',
    justifyContent: 'center',
    alignItems: 'center',
    width: 70,
    height: '90%',
    borderRadius: 12,
    marginLeft: 10,
  },
  emptyText: {
    textAlign: 'center',
    marginTop: 40,
    fontStyle: 'italic',
  },
  summaryCard: {
    padding: 20,
    marginBottom: 24,
  },
  summaryTitle: {
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 8,
  },
  summarySubtitle: {
    fontSize: 16,
    fontWeight: '700',
    marginTop: 10,
    marginBottom: 6,
  },
  divider: {
    height: 1,
    backgroundColor: 'rgba(150, 150, 150, 0.2)',
    marginVertical: 12,
  },
  saveBtn: {
    marginTop: 10,
  },
  ocrCard: {
    padding: 18,
    alignItems: 'center',
    marginBottom: 20,
  },
  imagePlaceholder: {
    width: '100%',
    paddingVertical: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickerButtonsRow: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
    justifyContent: 'center',
  },
  pickerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    borderWidth: 1,
  },
  pickerBtnText: {
    fontWeight: '700',
    fontSize: 14,
  },
  previewContainer: {
    width: '100%',
    alignItems: 'center',
    marginBottom: 10,
  },
  imagePreview: {
    width: '100%',
    height: 220,
    borderRadius: 8,
    marginBottom: 8,
  },
  repickBtn: {
    paddingVertical: 6,
  },
  confidenceBadge: {
    marginTop: 14,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 20,
    borderWidth: 1,
  },
  skipToManual: {
    alignItems: 'center',
    paddingVertical: 12,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalCard: {
    width: '100%',
    maxWidth: 500,
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 8,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 10,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 4,
  },
  modalSubtitle: {
    fontSize: 13,
    lineHeight: 18,
  },
  closeBtn: {
    padding: 6,
  },
  missingFieldRow: {
    marginBottom: 14,
  },
  missingBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  missingFieldBadge: {
    fontSize: 10,
    fontWeight: '800',
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 4,
    overflow: 'hidden',
  },
  missingFieldLabel: {
    fontSize: 13,
    fontWeight: '700',
  },
  missingInput: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  modalActionsRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 8,
  },
  skipBtn: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  skipBtnText: {
    fontWeight: '700',
    fontSize: 13,
  },
  confirmBtn: {
    flex: 2,
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmBtnText: {
    color: '#fff',
    fontWeight: '800',
    fontSize: 14,
  },
  resultBanner: {
    marginTop: 14,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1.5,
    width: '100%',
  },
  milestoneCard: {
    padding: 14,
    borderRadius: 10,
    borderWidth: 1,
    marginTop: 6,
  },
  milestoneBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
    gap: 10,
    marginBottom: 6,
  },
  pillBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
  },
  topPerformerBox: {
    flex: 1,
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
  },
  milestoneInputRow: {
    flexDirection: 'row',
    marginTop: 8,
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
  },
  milestoneCardBox: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1.5,
    marginTop: 6,
  },
  milestoneCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  milestoneInputSection: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  inlineInputGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  milestoneInput: {
    flex: 1,
    height: 42,
    borderWidth: 1.5,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    fontSize: 14,
    fontWeight: '800',
  },
  inlineInputBadge: {
    paddingHorizontal: 10,
    height: 42,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  inlineInputUnit: {
    fontSize: 12,
    fontWeight: '700',
  },
});

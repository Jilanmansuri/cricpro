import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useTheme } from '../../../components/Theme';
import { Button } from '../../../components/Button';
import Card from '../../../components/Card';
import api from '../../../services/api';
import { uploadScorecard } from '../../../services/matchService';
import { clientCache } from '../../../services/cache';
import * as ImagePicker from 'expo-image-picker';
import { Image } from 'expo-image';
import { useRouter, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { ErrorAlertModal } from '../../../components/ErrorAlertModal';
import { parseApiError, AppErrorInfo } from '../../../utils/errorHelper';
import StadiumPicker from '../../../components/StadiumPicker';
import { NameMappingModal } from '../../../components/NameMappingModal';
import { CameraIcon, GalleryIcon } from '../../../components/Icons';
import { BatterRowCard } from '../../../components/upload/BatterRowCard';
import { BowlerRowCard } from '../../../components/upload/BowlerRowCard';
import { MissingFieldsModal } from '../../../components/upload/MissingFieldsModal';
import { QuickTournamentModal } from '../../../components/upload/QuickTournamentModal';
import {
  computeMilestones,
  computeFieldingCatches,
  buildMatchSavePayload,
} from '../../../utils/scorecardCalculations';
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
import {
  MATCH_STAGE_OPTIONS,
  MatchInfoForm,
  MissingFieldItem,
  PlayerSummary,
  TeamCandidate,
  TournamentSummary,
  UploadBatterRow,
  UploadBowlerRow,
} from '../../../types/cricket';

const TABS = ['Scan OCR', 'Details', 'Batting', 'Bowling', 'Review'];

export default function ManualMatchEntry() {
  const { colors } = useTheme();
  const router = useRouter();
  const { tournamentId: paramTournamentId } = useLocalSearchParams<{ tournamentId?: string | string[] }>();

  const rowSeqRef = useRef(0);
  const nextRowId = useCallback((prefix: string) => {
    rowSeqRef.current += 1;
    return `${prefix}_${Date.now()}_${rowSeqRef.current}`;
  }, []);

  const createInitialBatting = useCallback((): UploadBatterRow[] =>
    Array.from({ length: 11 }).map((_, i) => ({
      id: `init_bat_${Date.now()}_${i}`,
      name: '',
      outStatus: 'out',
      runs: '0',
      balls: '0',
      fours: '0',
      sixes: '0',
    })), []);

  const createInitialBowling = useCallback((): UploadBowlerRow[] =>
    Array.from({ length: 11 }).map((_, i) => ({
      id: `init_bowl_${Date.now()}_${i}`,
      name: '',
      overs: '0',
      maidens: '0',
      runs: '0',
      wickets: '0',
      hattricks: '0',
      fiveWickets: '0',
    })), []);

  const [activeTab, setActiveTab] = useState(0);
  const [isSaving, setIsSaving] = useState(false);
  const isSavingRef = useRef(false);
  const [isOcrLoading, setIsOcrLoading] = useState(false);
  const isOcrLoadingRef = useRef(false);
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
  const [teamACandidates, setTeamACandidates] = useState<TeamCandidate[]>([]);
  const [teamBCandidates, setTeamBCandidates] = useState<TeamCandidate[]>([]);
  const [teamANeedsReview, setTeamANeedsReview] = useState<boolean>(false);
  const [teamBNeedsReview, setTeamBNeedsReview] = useState<boolean>(false);
  const [missingFieldsModalVisible, setMissingFieldsModalVisible] = useState<boolean>(false);
  const [missingFields, setMissingFields] = useState<MissingFieldItem[]>([]);
  const [matchMilestones, setMatchMilestones] = useState<any | null>(null);

  const [activeError, setActiveError] = useState<AppErrorInfo | null>(null);
  const [showErrorModal, setShowErrorModal] = useState<boolean>(false);

  const incomingTournamentId = Array.isArray(paramTournamentId) ? paramTournamentId[0] : paramTournamentId;

  const [matchInfo, setMatchInfo] = useState<MatchInfoForm>(() => ({
    date: new Date().toISOString().split('T')[0],
    teamName: CSK_DEFAULT_TEAM_NAME,
    opponentTeam: '',
    venueName: '',
    tournamentId: incomingTournamentId || '',
    matchType: 'T20',
    overs: '20',
    result: '',
    mvp: '',
    stage: 'league',
  }));

  const [batting, setBatting] = useState<UploadBatterRow[]>(() => createInitialBatting());
  const [bowling, setBowling] = useState<UploadBowlerRow[]>(() => createInitialBowling());
  const [teamBBatting, setTeamBBatting] = useState<UploadBatterRow[]>([]);
  const [teamABowling, setTeamABowling] = useState<UploadBowlerRow[]>([]);
  const [extrasAStr, setExtrasAStr] = useState<string>('0');
  const [extrasBStr, setExtrasBStr] = useState<string>('0');
  const [dbPlayers, setDbPlayers] = useState<PlayerSummary[]>([]);
  const [nameMappings, setNameMappings] = useState<PlayerNameMappingItem[]>(ALL_DEFAULT_MAPPINGS);
  const [mappingModalVisible, setMappingModalVisible] = useState(false);
  const [tournaments, setTournaments] = useState<TournamentSummary[]>([]);
  const [quickTourneyModalVisible, setQuickTourneyModalVisible] = useState(false);
  const [newTourneyName, setNewTourneyName] = useState('');
  const [isCreatingTourney, setIsCreatingTourney] = useState(false);
  const [cskTeamMaster, setCskTeamMaster] = useState<{ id: string | null; logo: string }>({ id: null, logo: '' });

  const extrasA = useMemo(() => Math.max(0, Number(extrasAStr) || 0), [extrasAStr]);
  const extrasB = useMemo(() => Math.max(0, Number(extrasBStr) || 0), [extrasBStr]);

  const mappingLookup = useMemo(() => buildMappingLookup(nameMappings), [nameMappings]);
  const teamMappingLookup = useMemo(() => buildTeamMappingLookup(nameMappings), [nameMappings]);

  const computedMilestones = useMemo(
    () =>
      computeMilestones({
        batting,
        teamBBatting,
        bowling,
        teamABowling,
        teamName: matchInfo.teamName,
        opponentTeam: matchInfo.opponentTeam,
        matchMilestones,
      }),
    [batting, teamBBatting, bowling, teamABowling, matchInfo.teamName, matchInfo.opponentTeam, matchMilestones]
  );

  const computedFieldingCatches = useMemo(
    () => computeFieldingCatches(teamBBatting),
    [teamBBatting]
  );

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
    let active = true;
    api.get('/players?limit=100')
      .then((res) => {
        if (active) setDbPlayers(res.data?.data || []);
      })
      .catch((err) => console.error(err));

    fetchNameMappings()
      .then((list) => {
        if (active && Array.isArray(list) && list.length > 0) {
          setNameMappings(list);
        }
      })
      .catch(() => {});

    api.get('/teams?search=Chennai')
      .then((res) => {
        if (!active) return;
        const list = res.data?.data || [];
        const csk = list.find(
          (t: any) => t.teamId === 'IPL_CSK' || (t.name || '').toLowerCase().includes('chennai')
        );
        if (csk) {
          setCskTeamMaster({ id: csk._id, logo: csk.logoUrl || csk.logo || '' });
          setTeamAId((prev) => prev || csk._id);
          setTeamAMasterId((prev) => prev || csk.teamId || CSK_DEFAULT_MASTER_ID);
          setTeamALogo((prev) => prev || csk.logoUrl || csk.logo || '');
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchTournamentsList();
      if (incomingTournamentId) {
        setMatchInfo((prev) =>
          prev.tournamentId === incomingTournamentId
            ? prev
            : { ...prev, tournamentId: incomingTournamentId }
        );
      }
    }, [fetchTournamentsList, incomingTournamentId])
  );

  const handleQuickCreateTournament = useCallback(async () => {
    if (isCreatingTourney) return;
    if (!newTourneyName.trim()) {
      Alert.alert('Required', 'Please enter a tournament name.');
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
        setMatchInfo((prev) => ({ ...prev, tournamentId: res.data.data._id }));
        setNewTourneyName('');
        setQuickTourneyModalVisible(false);
      }
    } catch (err: any) {
      Alert.alert('Error', err.response?.data?.message || err.message || 'Failed to create tournament');
    } finally {
      setIsCreatingTourney(false);
    }
  }, [fetchTournamentsList, isCreatingTourney, newTourneyName]);

  const pickImage = useCallback(async (fromCamera: boolean) => {
    try {
      const permissionResult = fromCamera
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permissionResult.granted) {
        Alert.alert('Permission Denied', 'Permission to access camera or gallery is required.');
        return;
      }

      if (selectedImages.length >= 5) {
        Alert.alert('Maximum Limit Reached', 'You can upload up to 5 scorecard photos at a time.');
        return;
      }
      const remainingSlots = Math.max(1, 5 - selectedImages.length);

      if (fromCamera) {
        const pickerResult = await ImagePicker.launchCameraAsync({ quality: 0.7 });
        if (!pickerResult.canceled && pickerResult.assets?.[0]?.uri) {
          setSelectedImages((prev) => [...prev, pickerResult.assets[0].uri].slice(0, 5));
        }
      } else {
        const pickerResult = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'],
          allowsMultipleSelection: true,
          selectionLimit: remainingSlots,
          quality: 0.7,
        });
        if (!pickerResult.canceled && pickerResult.assets && pickerResult.assets.length > 0) {
          const uris = pickerResult.assets.map((a) => a.uri);
          setSelectedImages((prev) => [...prev, ...uris].slice(0, 5));
        }
      }
    } catch (err: any) {
      const parsed = parseApiError(err, 'Failed to Select Image');
      setActiveError(parsed);
      setShowErrorModal(true);
    }
  }, [selectedImages.length]);

  const removeSelectedImage = useCallback((index: number) => {
    setSelectedImages((prev) => prev.filter((_, i) => i !== index));
  }, []);

  const clearAllImages = useCallback(() => {
    setSelectedImages([]);
    setExtractionEngine(null);
    setOcrConfidence(null);
    setValidationWarnings([]);
  }, []);

  const handleRunOcr = useCallback(async () => {
    if (isOcrLoadingRef.current) return;
    if (selectedImages.length === 0) {
      Alert.alert('No Image', 'Please choose between 1 to 5 scorecard images from camera or gallery first.');
      return;
    }

    isOcrLoadingRef.current = true;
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

        if (d.matchInfo) {
          const rawA = (d.matchInfo.teamA || d.matchInfo.teamName || '').trim();
          const rawB = (d.matchInfo.teamB || d.matchInfo.opponentTeam || '').trim();
          const mappedTeamA =
            resolveMappedTeamName(rawA, teamMappingLookup) ||
            CSK_DEFAULT_TEAM_NAME;
          const mappedTeamB = resolveMappedTeamName(rawB, teamMappingLookup);
          const teamAChangedByMap = mappedTeamA.toLowerCase() !== rawA.toLowerCase();
          const teamBChangedByMap = mappedTeamB.toLowerCase() !== rawB.toLowerCase();

          setTeamAId(teamAChangedByMap ? null : (d.matchInfo.teamAId || null));
          setTeamBId(teamBChangedByMap ? null : (d.matchInfo.teamBId || null));
          setTeamALogo(teamAChangedByMap ? '' : (d.matchInfo.teamALogo || ''));
          setTeamBLogo(teamBChangedByMap ? '' : (d.matchInfo.teamBLogo || ''));
          setTeamAMasterId(teamAChangedByMap ? '' : (d.matchInfo.teamAMasterId || ''));
          setTeamBMasterId(teamBChangedByMap ? '' : (d.matchInfo.teamBMasterId || ''));
          const detectedComp = (d.match?.competition || '').trim().toLowerCase();
          const matchedTourney = detectedComp
            ? tournaments.find(
                (t) =>
                  (t.name || '').toLowerCase().includes(detectedComp) ||
                  detectedComp.includes((t.name || '').toLowerCase())
              )
            : null;
          setMatchInfo((prev) => {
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

        const mapBatterRows = (rows: any[], prefix: string): UploadBatterRow[] =>
          rows.map((row: any, idx: number) => ({
            id: nextRowId(`${prefix}_${idx}`),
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

        const mapBowlerRows = (rows: any[], prefix: string): UploadBowlerRow[] =>
          rows.map((row: any, idx: number) => ({
            id: nextRowId(`${prefix}_${idx}`),
            name: resolveMappedPlayerName(row.name || '', mappingLookup),
            overs: String(row.overs ?? 0),
            maidens: String(row.maidens ?? 0),
            runs: String(row.runsConceded ?? row.runs ?? 0),
            wickets: String(row.wickets ?? 0),
            hattricks: String(row.hattricks ?? '0'),
            fiveWickets: String(row.fiveWickets ?? (Number(row.wickets) >= 5 ? '1' : '0')),
          }));

        if (d.teamABatting && d.teamABatting.length > 0) {
          setBatting(mapBatterRows(d.teamABatting, 'ocr_batA'));
        }
        if (d.teamBBowling && d.teamBBowling.length > 0) {
          setBowling(mapBowlerRows(d.teamBBowling, 'ocr_bowlB'));
        }
        if (d.teamBBatting && d.teamBBatting.length > 0) {
          setTeamBBatting(mapBatterRows(d.teamBBatting, 'ocr_batB'));
        }
        if (d.teamABowling && d.teamABowling.length > 0) {
          setTeamABowling(mapBowlerRows(d.teamABowling, 'ocr_bowlA'));
        }

        if (d.extrasA?.total !== undefined) setExtrasAStr(String(Number(d.extrasA.total) || 0));
        if (d.extrasB?.total !== undefined) setExtrasBStr(String(Number(d.extrasB.total) || 0));

        const engineLabel = d.extractionEngine === 'gemini-vision' ? 'Gemini AI Vision' : 'Optical OCR';
        const missing: MissingFieldItem[] = [];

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
          const today = new Date().toISOString().split('T')[0];
          missing.push({ key: 'date', label: 'Match Date (YYYY-MM-DD)', placeholder: today, value: today });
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
      isOcrLoadingRef.current = false;
      setIsOcrLoading(false);
    }
  }, [mappingLookup, nextRowId, selectedImages, teamMappingLookup, tournaments]);

  const handleUpdateMissingField = useCallback((key: string, val: string) => {
    setMissingFields((prev) => prev.map((f) => (f.key === key ? { ...f, value: val } : f)));
  }, []);

  const handleConfirmMissingFields = useCallback(async () => {
    const updatedInfo: MatchInfoForm = { ...matchInfo };
    let newTeamA = matchInfo.teamName;
    let newTeamB = matchInfo.opponentTeam;

    for (const field of missingFields) {
      if (field.value.trim()) {
        const val = field.value.trim();
        if (field.key === 'teamName') {
          const mapped = resolveMappedTeamName(val, teamMappingLookup) || CSK_DEFAULT_TEAM_NAME;
          updatedInfo.teamName = mapped;
          newTeamA = mapped;
          setTeamAId(null);
          setTeamAMasterId('');
          setTeamALogo('');
        } else if (field.key === 'opponentTeam') {
          const mapped = resolveMappedTeamName(val, teamMappingLookup);
          updatedInfo.opponentTeam = mapped;
          newTeamB = mapped;
          setTeamBId(null);
          setTeamBMasterId('');
          setTeamBLogo('');
        } else if (field.key === 'result') {
          updatedInfo.result = replaceMappedNamesInText(
            replaceMappedNamesInText(val, teamMappingLookup),
            mappingLookup
          );
        } else {
          (updatedInfo as any)[field.key] = val;
        }
      }
    }

    setMatchInfo(updatedInfo);
    setMissingFieldsModalVisible(false);

    if (newTeamA && !teamAMasterId) {
      try {
        const resA = await api.post('/teams/resolve', { teamName: newTeamA });
        if (resA.data?.success && resA.data.data?.team) {
          setTeamAId(resA.data.data.team._id || null);
          setTeamAMasterId(resA.data.data.team.teamId || '');
          setTeamALogo(resA.data.data.team.logoUrl || resA.data.data.team.logo || '');
        }
      } catch {
        // Optional team master resolution
      }
    }
    if (newTeamB && !teamBMasterId) {
      try {
        const resB = await api.post('/teams/resolve', { teamName: newTeamB });
        if (resB.data?.success && resB.data.data?.team) {
          setTeamBId(resB.data.data.team._id || null);
          setTeamBMasterId(resB.data.data.team.teamId || '');
          setTeamBLogo(resB.data.data.team.logoUrl || resB.data.data.team.logo || '');
        }
      } catch {
        // Optional team master resolution
      }
    }

    setActiveTab(4);
  }, [mappingLookup, matchInfo, missingFields, teamAMasterId, teamBMasterId, teamMappingLookup]);

  const loadCskBattingXI = useCallback(() => {
    const applyXI = () => {
      setBatting(
        CSK_PLAYING_XI_ORDER.map((playerName, idx) => ({
          id: nextRowId(`csk_bat_${idx}`),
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
  }, [batting, nextRowId]);

  const loadCskBowlingUnit = useCallback(() => {
    const applyBowlers = () => {
      setTeamABowling(
        CSK_DEFAULT_BOWLERS.map((playerName, idx) => ({
          id: nextRowId(`csk_bowl_${idx}`),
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
  }, [nextRowId, teamABowling]);

  const addBatsman = useCallback(() => {
    setBatting((prev) => [...prev, { id: nextRowId('bat'), name: '', outStatus: 'out', runs: '0', balls: '0', fours: '0', sixes: '0' }]);
  }, [nextRowId]);

  const updateBatsman = useCallback((id: string, field: keyof UploadBatterRow, value: string) => {
    setBatting((prev) => prev.map((b) => (b.id === id ? { ...b, [field]: value } : b)));
  }, []);

  const removeBatsman = useCallback((id: string) => {
    setBatting((prev) => prev.filter((b) => b.id !== id));
  }, []);

  const addTeamBBatsman = useCallback(() => {
    setTeamBBatting((prev) => [...prev, { id: nextRowId('tb'), name: '', outStatus: 'out', runs: '0', balls: '0', fours: '0', sixes: '0' }]);
  }, [nextRowId]);

  const updateTeamBBatsman = useCallback((id: string, field: keyof UploadBatterRow, value: string) => {
    setTeamBBatting((prev) => prev.map((b) => (b.id === id ? { ...b, [field]: value } : b)));
  }, []);

  const removeTeamBBatsman = useCallback((id: string) => {
    setTeamBBatting((prev) => prev.filter((b) => b.id !== id));
  }, []);

  const updateBatterMilestone = useCallback(
    (id: string, field: 'fastestFiftyBalls' | 'fastestHundredBalls', value: string, isTeamB?: boolean) => {
      if (isTeamB) {
        updateTeamBBatsman(id, field, value);
      } else {
        updateBatsman(id, field, value);
      }
    },
    [updateBatsman, updateTeamBBatsman]
  );

  const addBowler = useCallback(() => {
    setBowling((prev) => [...prev, { id: nextRowId('bowl'), name: '', overs: '0', maidens: '0', runs: '0', wickets: '0', hattricks: '0', fiveWickets: '0' }]);
  }, [nextRowId]);

  const updateBowler = useCallback((id: string, field: keyof UploadBowlerRow, value: string) => {
    setBowling((prev) => prev.map((b) => (b.id === id ? { ...b, [field]: value } : b)));
  }, []);

  const removeBowler = useCallback((id: string) => {
    setBowling((prev) => prev.filter((b) => b.id !== id));
  }, []);

  const addTeamABowler = useCallback(() => {
    setTeamABowling((prev) => [...prev, { id: nextRowId('ta'), name: '', overs: '0', maidens: '0', runs: '0', wickets: '0', hattricks: '0', fiveWickets: '0' }]);
  }, [nextRowId]);

  const updateTeamABowler = useCallback((id: string, field: keyof UploadBowlerRow, value: string) => {
    setTeamABowling((prev) => prev.map((b) => (b.id === id ? { ...b, [field]: value } : b)));
  }, []);

  const removeTeamABowler = useCallback((id: string) => {
    setTeamABowling((prev) => prev.filter((b) => b.id !== id));
  }, []);

  const updateBowlerMilestone = useCallback(
    (id: string, field: 'hattricks' | 'fiveWickets', value: string, isTeamA?: boolean, bowlerName?: string) => {
      const cleanVal = value.replace(/[^0-9]/g, '');
      const applyUpdate = (rows: UploadBowlerRow[]) =>
        rows.map((b) => {
          if (id && b.id === id) return { ...b, [field]: cleanVal };
          if (!id && bowlerName && b.name.trim().toLowerCase() === bowlerName.trim().toLowerCase()) {
            return { ...b, [field]: cleanVal };
          }
          return b;
        });

      if (isTeamA) {
        setTeamABowling(applyUpdate);
      } else {
        setBowling(applyUpdate);
      }
    },
    []
  );

  const onBlurPlayerMap = useCallback(
    (val: string) => resolveMappedPlayerName(val, mappingLookup),
    [mappingLookup]
  );

  const handleSwapTeamInnings = useCallback(() => {
    const prevBatA = batting;
    const prevBatB = teamBBatting;
    const prevBowlB = bowling;
    const prevBowlA = teamABowling;
    const prevExtrasA = extrasAStr;
    const prevExtrasB = extrasBStr;

    setBatting(prevBatB.length > 0 ? prevBatB : createInitialBatting());
    setTeamBBatting(prevBatA);
    setBowling(prevBowlA.length > 0 ? prevBowlA : createInitialBowling());
    setTeamABowling(prevBowlB);
    setExtrasAStr(prevExtrasB);
    setExtrasBStr(prevExtrasA);
  }, [batting, bowling, createInitialBatting, createInitialBowling, extrasAStr, extrasBStr, teamABowling, teamBBatting]);

  const resetFormState = useCallback(() => {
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
      stage: 'league',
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
    setMatchMilestones(null);
    setBatting(createInitialBatting());
    setBowling(createInitialBowling());
    setTeamBBatting([]);
    setTeamABowling([]);
    setExtrasAStr('0');
    setExtrasBStr('0');
    setSelectedImages([]);
    setOcrConfidence(null);
    setExtractionEngine(null);
    setValidationWarnings([]);
    setActiveTab(0);
  }, [createInitialBatting, createInitialBowling, cskTeamMaster]);

  const saveMatch = useCallback(async () => {
    if (isSavingRef.current) return;

    if (!matchInfo.teamName.trim()) {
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

    const payload = buildMatchSavePayload({
      matchInfo,
      batting,
      teamBBatting,
      bowling,
      teamABowling,
      extrasA,
      extrasB,
      teamAId,
      teamBId,
      teamAMasterId,
      teamBMasterId,
      teamALogo,
      teamBLogo,
      mappingLookup,
      teamMappingLookup,
    });

    try {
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

      if (response.data?.success) {
        await clientCache.invalidateStatsCaches();
        resetFormState();
        Alert.alert('Success', 'Match saved successfully! Career statistics and team records updated.', [
          {
            text: 'OK',
            onPress: () => router.push('/(drawer)/(tabs)'),
          },
        ]);
      }
    } catch (err: any) {
      console.error('Save error:', err);
      const parsed = parseApiError(err, 'Save Match Failed');
      setActiveError(parsed);
      setShowErrorModal(true);
    } finally {
      isSavingRef.current = false;
      setIsSaving(false);
    }
  }, [
    batting,
    bowling,
    extrasA,
    extrasB,
    mappingLookup,
    matchInfo,
    resetFormState,
    router,
    teamABowling,
    teamAId,
    teamALogo,
    teamAMasterId,
    teamBBatting,
    teamBId,
    teamBLogo,
    teamBMasterId,
    teamMappingLookup,
  ]);

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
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

      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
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
                  setTeamAId(null);
                  setTeamAMasterId('');
                  setTeamALogo('');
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
                  setTeamBId(null);
                  setTeamBMasterId('');
                  setTeamBLogo('');
                  setTeamBNeedsReview(false);
                }}
                onBlur={() => {
                  const mapped = resolveMappedTeamName(matchInfo.opponentTeam, teamMappingLookup);
                  if (mapped !== matchInfo.opponentTeam) {
                    setMatchInfo(prev => ({ ...prev, opponentTeam: mapped }));
                  }
                  const target = mapped.trim();
                  if (target) {
                    api.post('/teams/resolve', { teamName: target })
                      .then((res) => {
                        const resolvedTeam = res.data?.data?.team;
                        if (resolvedTeam && res.data?.data?.resolved) {
                          setTeamBId(resolvedTeam._id || null);
                          setTeamBMasterId(resolvedTeam.teamId || '');
                          setTeamBLogo(resolvedTeam.logoUrl || resolvedTeam.logo || '');
                        }
                      })
                      .catch(() => {});
                  }
                }}
                placeholder="e.g. Lucknow Super Giants, Mumbai Indians (or LSG, MI)"
                placeholderTextColor={colors.textMuted}
              />

              {/* Quick IPL Opponent Team Pills */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 6, marginTop: 8, paddingVertical: 2 }}
              >
                {[
                  { short: 'LSG', name: 'Lucknow Super Giants', masterId: 'IPL_LSG' },
                  { short: 'MI', name: 'Mumbai Indians', masterId: 'IPL_MI' },
                  { short: 'RCB', name: 'Royal Challengers Bengaluru', masterId: 'IPL_RCB' },
                  { short: 'KKR', name: 'Kolkata Knight Riders', masterId: 'IPL_KKR' },
                  { short: 'DC', name: 'Delhi Capitals', masterId: 'IPL_DC' },
                  { short: 'SRH', name: 'Sunrisers Hyderabad', masterId: 'IPL_SRH' },
                  { short: 'GT', name: 'Gujarat Titans', masterId: 'IPL_GT' },
                  { short: 'RR', name: 'Rajasthan Royals', masterId: 'IPL_RR' },
                  { short: 'PBKS', name: 'Punjab Kings', masterId: 'IPL_PBKS' },
                ].map((opt) => {
                  const isActive =
                    teamBMasterId === opt.masterId ||
                    matchInfo.opponentTeam.trim().toLowerCase() === opt.name.toLowerCase();
                  return (
                    <TouchableOpacity
                      key={opt.masterId}
                      onPress={() => {
                        setMatchInfo(prev => ({ ...prev, opponentTeam: opt.name }));
                        setTeamBId(null);
                        setTeamBMasterId(opt.masterId);
                        setTeamBLogo('');
                        setTeamBNeedsReview(false);
                      }}
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 5,
                        borderRadius: 14,
                        borderWidth: 1,
                        borderColor: isActive ? colors.primary : colors.border,
                        backgroundColor: isActive ? colors.primary + '22' : colors.surfaceLighter,
                      }}
                    >
                      <Text style={{ color: isActive ? colors.primary : colors.textMuted, fontSize: 11, fontWeight: '800' }}>
                        {opt.short}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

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

            <View style={styles.inputGroup}>
              <Text style={[styles.label, { color: colors.textMuted }]}>🏁 Match Stage</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 2 }}>
                {MATCH_STAGE_OPTIONS.map((stageOpt) => {
                  const activeStage = matchInfo.stage || 'league';
                  const selected = activeStage === stageOpt.value;
                  const accentColor = stageOpt.value === 'final' ? '#F59E0B' : stageOpt.isPlayoff ? '#8B5CF6' : colors.primary;
                  return (
                    <TouchableOpacity
                      key={stageOpt.value}
                      onPress={() => setMatchInfo({ ...matchInfo, stage: stageOpt.value })}
                      style={{
                        paddingHorizontal: 12,
                        paddingVertical: 8,
                        borderRadius: 18,
                        borderWidth: 1,
                        borderColor: selected ? accentColor : colors.border,
                        backgroundColor: selected ? accentColor : colors.surface,
                      }}
                    >
                      <Text style={{ color: selected ? '#fff' : colors.text, fontSize: 12, fontWeight: '700' }}>
                        {stageOpt.value === 'final' ? `🏆 ${stageOpt.label}` : stageOpt.label}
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
            <TouchableOpacity
              onPress={handleSwapTeamInnings}
              style={{
                marginBottom: 10,
                paddingVertical: 8,
                paddingHorizontal: 12,
                borderRadius: 10,
                borderWidth: 1,
                borderColor: colors.primary + '55',
                backgroundColor: colors.primary + '14',
                alignItems: 'center',
              }}
            >
              <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '800' }}>
                ⇄ Swap Innings Players ({matchInfo.teamName || 'Team 1'} ↔ {matchInfo.opponentTeam || 'Team 2'})
              </Text>
            </TouchableOpacity>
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
                  <Text style={[styles.emptyText, { color: colors.textMuted }]}>No batsmen added. Tap &quot;+ Add&quot; to begin.</Text>
                ) : (
                  batting.map((b) => (
                    <BatterRowCard
                      key={b.id}
                      batter={b}
                      players={dbPlayers}
                      onBlurTransform={onBlurPlayerMap}
                      onUpdate={updateBatsman}
                      onRemove={removeBatsman}
                    />
                  ))
                )}

                <View style={[styles.inputGroup, { marginTop: 12 }]}>
                  <Text style={[styles.label, { color: colors.textMuted }]}>Extras (Innings 1: Wides, No Balls, Byes)</Text>
                  <TextInput
                    style={[styles.input, { backgroundColor: colors.surface, color: colors.text, borderColor: colors.border }]}
                    value={extrasAStr}
                    onChangeText={setExtrasAStr}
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
                      No batsmen recorded for Innings 2 yet. Tap &quot;+ Add Batsman&quot; above to add players.
                    </Text>
                  </View>
                ) : (
                  teamBBatting.map((b) => (
                    <BatterRowCard
                      key={b.id}
                      batter={b}
                      players={dbPlayers}
                      onBlurTransform={onBlurPlayerMap}
                      onUpdate={updateTeamBBatsman}
                      onRemove={removeTeamBBatsman}
                      dismissalPlaceholder="e.g. c S Gill b J Bumrah (for catch stats)"
                    />
                  ))
                )}

                <View style={[styles.inputGroup, { marginTop: 12 }]}>
                  <Text style={[styles.label, { color: colors.textMuted }]}>Extras (Innings 2: Wides, No Balls, Byes)</Text>
                  <TextInput
                    style={[styles.input, { backgroundColor: colors.surface, color: colors.text, borderColor: colors.border }]}
                    value={extrasBStr}
                    onChangeText={setExtrasBStr}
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
            <TouchableOpacity
              onPress={handleSwapTeamInnings}
              style={{
                marginBottom: 10,
                paddingVertical: 8,
                paddingHorizontal: 12,
                borderRadius: 10,
                borderWidth: 1,
                borderColor: colors.primary + '55',
                backgroundColor: colors.primary + '14',
                alignItems: 'center',
              }}
            >
              <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '800' }}>
                ⇄ Swap Team Bowling Lists ({matchInfo.teamName || 'Team 1'} ↔ {matchInfo.opponentTeam || 'Team 2'})
              </Text>
            </TouchableOpacity>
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
                  <Text style={[styles.emptyText, { color: colors.textMuted }]}>No bowlers added. Tap &quot;+ Add Bowler&quot; to begin.</Text>
                ) : (
                  bowling.map((b) => (
                    <BowlerRowCard
                      key={b.id}
                      bowler={b}
                      players={dbPlayers}
                      onBlurTransform={onBlurPlayerMap}
                      onUpdate={updateBowler}
                      onRemove={removeBowler}
                    />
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
                      No bowlers recorded for Innings 2 yet. Tap &quot;+ Add&quot; above to add bowlers.
                    </Text>
                  </View>
                ) : (
                  teamABowling.map((b) => (
                    <BowlerRowCard
                      key={b.id}
                      bowler={b}
                      players={dbPlayers}
                      onBlurTransform={onBlurPlayerMap}
                      onUpdate={updateTeamABowler}
                      onRemove={removeTeamABowler}
                    />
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
                                {bw.team ? `${bw.team} • ` : ''}{bw.runs ?? 0} runs ({bw.overs} ov)
                              </Text>
                            </View>
                            <View style={[styles.pillBadge, { backgroundColor: isFiveW ? '#f59e0b' : '#10b981' }]}>
                              <Text style={{ color: '#fff', fontSize: 10, fontWeight: '900' }}>
                                {isFiveW ? '5W HAUL' : `${bw.wickets}W HAUL`}
                              </Text>
                            </View>
                          </View>

                          {/* Editable Hat-trick and 5W Haul Inputs */}
                          <View style={[styles.milestoneInputSection, { borderTopColor: '#10b98130', flexDirection: 'column', alignItems: 'stretch', gap: 10 }]}>
                            {/* Hat-trick Input / Quick Toggle */}
                            <View style={{ width: '100%' }}>
                              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                                <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#10b981' }}>
                                  🎩 Hat-trick li?
                                </Text>
                                <Text style={{ fontSize: 10, color: colors.textMuted }}>
                                  (3 balls 3 wkts)
                                </Text>
                              </View>
                              <View style={styles.inlineInputGroup}>
                                <TextInput
                                  style={[styles.milestoneInput, { flex: 0, width: 64, textAlign: 'center', backgroundColor: colors.surface, color: colors.text, borderColor: '#10b98160' }]}
                                  value={String(bw.hattricks ?? '0')}
                                  onChangeText={val => updateBowlerMilestone(bw.id, 'hattricks', val, bw.isTeamA, bw.name)}
                                  placeholder="0"
                                  placeholderTextColor={colors.textMuted}
                                  keyboardType="numeric"
                                />
                                <TouchableOpacity
                                  activeOpacity={0.7}
                                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                  onPress={() => {
                                    const nextVal = hasHatTrick ? '0' : '1';
                                    updateBowlerMilestone(bw.id, 'hattricks', nextVal, bw.isTeamA, bw.name);
                                  }}
                                  style={[
                                    styles.inlineInputBadge,
                                    { flex: 1, backgroundColor: hasHatTrick ? '#10b981' : '#10b98125', borderWidth: 1, borderColor: '#10b98160' }
                                  ]}
                                >
                                  <Text style={{ color: hasHatTrick ? '#fff' : '#10b981', fontWeight: '900', fontSize: 12 }}>
                                    {hasHatTrick ? `✓ ${bw.hattricks} HAT-TRICK ADDED` : '+ ADD HAT-TRICK (1)'}
                                  </Text>
                                </TouchableOpacity>
                              </View>
                            </View>

                            {/* 5-Wicket Haul confirmation box (if wickets >= 5) */}
                            {isFiveW && (
                              <View style={{ width: '100%' }}>
                                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                                  <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#f59e0b' }}>
                                    🔥 5W Haul
                                  </Text>
                                  <Text style={{ fontSize: 10, color: colors.textMuted }}>
                                    (Auto-detected)
                                  </Text>
                                </View>
                                <View style={styles.inlineInputGroup}>
                                  <TextInput
                                    style={[styles.milestoneInput, { flex: 0, width: 64, textAlign: 'center', backgroundColor: colors.surface, color: colors.text, borderColor: '#f59e0b60' }]}
                                    value={String(bw.fiveWickets ?? '1')}
                                    onChangeText={val => updateBowlerMilestone(bw.id, 'fiveWickets', val, bw.isTeamA, bw.name)}
                                    placeholder="1"
                                    placeholderTextColor={colors.textMuted}
                                    keyboardType="numeric"
                                  />
                                  <View style={[styles.inlineInputBadge, { flex: 1, backgroundColor: '#f59e0b25' }]}>
                                    <Text style={{ color: '#f59e0b', fontWeight: '900', fontSize: 12 }}>5W HAUL</Text>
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

      <MissingFieldsModal
        visible={missingFieldsModalVisible}
        missingFields={missingFields}
        onChangeField={handleUpdateMissingField}
        onClose={() => setMissingFieldsModalVisible(false)}
        onEditInTabs={() => {
          setMissingFieldsModalVisible(false);
          setActiveTab(1);
        }}
        onConfirm={handleConfirmMissingFields}
      />

      <ErrorAlertModal
        visible={showErrorModal}
        error={activeError}
        onClose={() => setShowErrorModal(false)}
      />

      <NameMappingModal
        visible={mappingModalVisible}
        onClose={() => setMappingModalVisible(false)}
        onMappingsUpdated={(updated) => setNameMappings(updated)}
      />

      <QuickTournamentModal
        visible={quickTourneyModalVisible}
        name={newTourneyName}
        isSubmitting={isCreatingTourney}
        onChangeName={setNewTourneyName}
        onCancel={() => setQuickTourneyModalVisible(false)}
        onCreate={handleQuickCreateTournament}
      />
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

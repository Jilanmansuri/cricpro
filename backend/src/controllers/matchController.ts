import { Request, Response } from 'express';
import { MatchRepository } from '../repositories/MatchRepository';
import { PlayerMatchStatsRepository } from '../repositories/PlayerMatchStatsRepository';
import { MatchService } from '../services/MatchService';
import { Player } from '../models/Player';
import { cacheManager } from '../utils/cacheManager';

const matchRepository = new MatchRepository();
const playerMatchStatsRepository = new PlayerMatchStatsRepository();
const matchService = new MatchService();

export const getMatches = async (req: Request, res: Response): Promise<void> => {
  const page = parseInt(req.query.page as string) || 1;
  const limit = parseInt(req.query.limit as string) || 10;
  const userId = (req as any).user?._id;

  try {
    const filter = userId ? { createdBy: userId } : {};
    const total = await matchRepository.count(filter);
    const matches = await matchRepository.find(filter, {
      page,
      limit,
      sort: { date: -1 },
      populate: ['teamA', 'teamB', 'venueId']
    });

    res.json({
      success: true,
      data: matches,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getMatchById = async (req: Request, res: Response): Promise<void> => {
  try {
    const match = await matchRepository.findById(req.params.id, ['teamA', 'teamB', 'venueId', 'mvp', 'tournamentId']);
    if (!match) {
      res.status(404).json({ success: false, message: 'Match not found' });
      return;
    }

    const playerStats = await playerMatchStatsRepository.find(
      { matchId: match._id },
      { populate: 'playerId' }
    );

    res.json({
      success: true,
      data: {
        match,
        playerStats
      }
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const checkDuplicateMatch = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = (req as any).user?._id;
    const result = await matchService.checkDuplicateMatch({ ...req.body, userId });
    res.json({
      success: true,
      isDuplicate: result.isDuplicate,
      match: result.match
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const uploadScorecard = async (req: Request, res: Response): Promise<void> => {
  const fs = await import('fs');
  const files: Express.Multer.File[] = (req.files as Express.Multer.File[]) || (req.file ? [req.file] : []);
  const imagePaths = files.map(f => f.path);

  try {
    if (imagePaths.length === 0) {
      res.status(400).json({ success: false, message: 'Please upload at least one scorecard image (up to 5 images)' });
      return;
    }

    const { GeminiExtractionService } = await import('../services/GeminiExtractionService');
    const { ScorecardValidationService } = await import('../services/ScorecardValidationService');
    const { OcrService } = await import('../services/OcrService');
    const { ParserService } = await import('../services/ParserService');

    const geminiService = new GeminiExtractionService();
    const validationService = new ScorecardValidationService();

    let extractedScorecard: any = null;
    let extractionEngine = 'gemini-vision';
    let rawText = '';
    let ocrConfidence = 0.95;

    if (geminiService.isAvailable()) {
      try {
        console.log(`[ScorecardScan] Attempting Gemini Vision extraction on ${imagePaths.length} image(s)...`);
        extractedScorecard = await geminiService.extractScorecardFromImage(imagePaths);
      } catch (geminiError: any) {
        console.warn('[ScorecardScan] Gemini extraction failed, falling back to local OCR:', geminiError.message);
      }
    }

    // Fallback to local OCR if Gemini is unavailable or failed (using first image)
    if (!extractedScorecard) {
      extractionEngine = 'tesseract-ocr';
      console.log('[ScorecardScan] Running local Sharp + Tesseract OCR...');
      const ocrService = new OcrService();
      const parserService = new ParserService();

      const ocrResult = await ocrService.processAndExtractText(imagePaths[0]);
      rawText = ocrResult.text;
      ocrConfidence = ocrResult.confidence;
      const parsedData = parserService.parseScorecardText(ocrResult.text);

      // Adapt parser output to structured innings format
      extractedScorecard = {
        match: {
          teams: [parsedData.matchInfo.teamA, parsedData.matchInfo.teamB],
          teamA: parsedData.matchInfo.teamA,
          teamB: parsedData.matchInfo.teamB,
          date: parsedData.matchInfo.date,
          venue: parsedData.matchInfo.venue,
          competition: null,
          format: 'T20',
          matchType: 'T20',
          overs: parsedData.matchInfo.overs,
          result: {
            winner: null,
            text: parsedData.matchInfo.result,
            margin: null
          },
          playerOfMatch: parsedData.matchInfo.mvp
        },
        innings: [
          {
            inningsNumber: 1,
            battingTeam: parsedData.matchInfo.teamA,
            bowlingTeam: parsedData.matchInfo.teamB,
            total: parsedData.matchInfo.teamAScore,
            batters: parsedData.teamABatting.map(b => ({
              ...b,
              dismissalStatus: b.outStatus
            })),
            bowlers: parsedData.teamBBowling,
            extras: { total: 0 }
          },
          {
            inningsNumber: 2,
            battingTeam: parsedData.matchInfo.teamB,
            bowlingTeam: parsedData.matchInfo.teamA,
            total: parsedData.matchInfo.teamBScore,
            batters: parsedData.teamBBatting.map(b => ({
              ...b,
              dismissalStatus: b.outStatus
            })),
            bowlers: parsedData.teamABowling,
            extras: { total: 0 }
          }
        ]
      };
    }

    // Clean up temporary uploaded files
    for (const imgPath of imagePaths) {
      if (imgPath && fs.existsSync(imgPath)) {
        try {
          fs.unlinkSync(imgPath);
        } catch (err) {
          console.error('Failed to cleanup temp upload file:', err);
        }
      }
    }

    // Run Auto Player & Team Name Mapping (e.g. WCC2 fake names -> Original CSK & Real Teams)
    const { NameMappingService, CSK_CANONICAL_NAME, CSK_PLAYER_NAMES_SET, getCskPlayerProfile } = await import('../services/NameMappingService');
    const nameMappingService = new NameMappingService();
    const userId = (req as any).user?._id;
    const mappingResult = await nameMappingService.applyMappingsToPayload(extractedScorecard, userId);
    extractedScorecard = mappingResult.payload;
    if (mappingResult.replacedCount > 0) {
      console.log(`[ScorecardScan] Auto-mapped ${mappingResult.replacedCount} player/team reference(s):`, mappingResult.replacements);
    }

    // Run Scorecard Validation
    const validationResult = validationService.validateScorecard(extractedScorecard);

    // Resolve Teams against Team Master
    const { TeamMatchingService } = await import('../services/TeamMatchingService');
    const teamMatchingService = new TeamMatchingService();

    let teamAResolution = await teamMatchingService.resolveTeamMaster(
      extractedScorecard.match.teamA,
      { league: extractedScorecard.match.competition || extractedScorecard.match.format },
      undefined,
      userId
    );
    let teamBResolution = await teamMatchingService.resolveTeamMaster(
      extractedScorecard.match.teamB,
      { league: extractedScorecard.match.competition || extractedScorecard.match.format },
      undefined,
      userId
    );

    // 1. Anchor Team A (My Team) = ALWAYS Chennai Super Kings when CSK is in the match or Team A is unspecified
    const dbPlayers = await Player.find({});
    const dbPlayerNames = new Set(dbPlayers.map(p => p.name.trim().toLowerCase()));

    const rawInn1 = extractedScorecard.innings?.[0] || {};
    const rawInn2 = extractedScorecard.innings?.[1] || {};

    const isCskNameOrTeam = (res: any, rawName?: string): boolean => {
      if (res?.team?.teamId === 'IPL_CSK') return true;
      const n = (res?.team?.officialName || res?.team?.displayName || res?.team?.name || rawName || '').toLowerCase();
      return n.includes('chennai') || n === 'csk' || n === 'che' || n.includes('super kings');
    };

    const isCskPlayerName = (name?: string): boolean => {
      if (!name) return false;
      if (getCskPlayerProfile(name)) return true;
      return CSK_PLAYER_NAMES_SET.has(name.trim().toLowerCase());
    };

    const countCskPlayers = (inn: any): number => {
      const battersCount = (inn.batters || []).filter((b: any) => isCskPlayerName(b.name)).length;
      const bowlersCount = (inn.bowlers || []).filter((b: any) => isCskPlayerName(b.name)).length;
      return battersCount + bowlersCount;
    };

    const inn1BatterUserMatches = (rawInn1.batters || []).filter((b: any) =>
      b.name && dbPlayerNames.has(b.name.trim().toLowerCase())
    ).length;

    const inn2BatterUserMatches = (rawInn2.batters || []).filter((b: any) =>
      b.name && dbPlayerNames.has(b.name.trim().toLowerCase())
    ).length;

    const inn1CskBatters = (rawInn1.batters || []).filter((b: any) => isCskPlayerName(b.name)).length;
    const inn2CskBatters = (rawInn2.batters || []).filter((b: any) => isCskPlayerName(b.name)).length;
    const inn1CskBowlers = (rawInn1.bowlers || []).filter((b: any) => isCskPlayerName(b.name)).length;
    const inn2CskBowlers = (rawInn2.bowlers || []).filter((b: any) => isCskPlayerName(b.name)).length;

    // CSK's batting innings has CSK batters AND/OR opponent innings (rawInn2) has CSK bowlers
    const inn1CskEvidence = inn1CskBatters + inn2CskBowlers;
    const inn2CskEvidence = inn2CskBatters + inn1CskBowlers;

    const teamAIsCsk = isCskNameOrTeam(teamAResolution, extractedScorecard.match.teamA);
    const teamBIsCsk = isCskNameOrTeam(teamBResolution, extractedScorecard.match.teamB);

    const teamANameLower = (extractedScorecard.match.teamA || '').trim().toLowerCase();
    const inn1BatCskName = isCskNameOrTeam(undefined, rawInn1.battingTeam);
    const inn2BatCskName = isCskNameOrTeam(undefined, rawInn2.battingTeam);
    const inn1BatTeamLower = (rawInn1.battingTeam || '').trim().toLowerCase();
    const inn2BatTeamLower = (rawInn2.battingTeam || '').trim().toLowerCase();

    let teamAInnings = rawInn1;
    let teamBInnings = rawInn2;
    let shouldSwapTeams = false;

    // Priority 1: Keep Team A = CSK metadata slot
    if (teamBIsCsk && !teamAIsCsk) {
      shouldSwapTeams = true;
    } else if (!teamAIsCsk && inn2CskEvidence > inn1CskEvidence) {
      shouldSwapTeams = true;
    }

    // Priority 2: Independently align innings (teamAInnings MUST be CSK batting innings)
    if (inn2CskEvidence > inn1CskEvidence) {
      teamAInnings = rawInn2;
      teamBInnings = rawInn1;
    } else if (inn1CskEvidence > inn2CskEvidence) {
      teamAInnings = rawInn1;
      teamBInnings = rawInn2;
    } else if (inn2BatCskName && !inn1BatCskName) {
      teamAInnings = rawInn2;
      teamBInnings = rawInn1;
    } else if (inn1BatCskName && !inn2BatCskName) {
      teamAInnings = rawInn1;
      teamBInnings = rawInn2;
    } else if (!teamAIsCsk && !teamBIsCsk && inn2BatterUserMatches > inn1BatterUserMatches) {
      teamAInnings = rawInn2;
      teamBInnings = rawInn1;
      shouldSwapTeams = true;
    } else if (!teamAIsCsk && !teamBIsCsk && inn2BatTeamLower && inn2BatTeamLower === teamANameLower && inn1BatTeamLower !== teamANameLower) {
      teamAInnings = rawInn2;
      teamBInnings = rawInn1;
    }

    // CRITICAL FIX: If innings were swapped, we MUST also swap team resolutions and names
    // so Team A's name matches Team A's score & batting, and Team B's name matches Team B's!
    let activeTeamAResolution = teamAResolution;
    let activeTeamBResolution = teamBResolution;
    let activeRawTeamA = extractedScorecard.match.teamA;
    let activeRawTeamB = extractedScorecard.match.teamB;

    if (shouldSwapTeams) {
      activeTeamAResolution = teamBResolution;
      activeTeamBResolution = teamAResolution;
      activeRawTeamA = extractedScorecard.match.teamB;
      activeRawTeamB = extractedScorecard.match.teamA;
    }

    // If Team A (My Team) wasn't identified or has CSK players with generic/missing team name, lock My Team to Chennai Super Kings
    const isGenericTeamA =
      !activeRawTeamA ||
      ['team a', 'team 1', 'unknown', 'null', ''].includes(String(activeRawTeamA).trim().toLowerCase());
    if ((isGenericTeamA && !isCskNameOrTeam(activeTeamBResolution, activeRawTeamB)) ||
        (!isCskNameOrTeam(activeTeamAResolution, activeRawTeamA) && !isCskNameOrTeam(activeTeamBResolution, activeRawTeamB) && countCskPlayers(teamAInnings) > 0)) {
      const cskRes = await teamMatchingService.resolveTeamMaster(CSK_CANONICAL_NAME, { league: 'IPL' }, undefined, userId);
      activeTeamAResolution = cskRes;
      activeRawTeamA = CSK_CANONICAL_NAME;
    }

    const teamABatting = teamAInnings.batters || [];
    const teamBBowling = teamAInnings.bowlers || [];
    const teamBBatting = teamBInnings.batters || [];
    const teamABowling = teamBInnings.bowlers || [];
    const extrasA = teamAInnings.extras || { total: 0 };
    const extrasB = teamBInnings.extras || { total: 0 };
    const teamAScore = teamAInnings.total || { runs: 0, wickets: 0, overs: 0 };
    const teamBScore = teamBInnings.total || { runs: 0, wickets: 0, overs: 0 };

    const resolvedTeamAName = activeTeamAResolution.team
      ? (activeTeamAResolution.team.displayName || activeTeamAResolution.team.officialName || activeTeamAResolution.team.name)
      : (teamAInnings.battingTeam || activeRawTeamA);

    const resolvedTeamBName = activeTeamBResolution.team
      ? (activeTeamBResolution.team.displayName || activeTeamBResolution.team.officialName || activeTeamBResolution.team.name)
      : (teamBInnings.battingTeam || activeRawTeamB);


    // SMART CRICKET LOGIC ENGINE: DEDUCE WINNER, MARGIN & MILESTONES
    const allBatters = [...teamABatting, ...teamBBatting];
    const allBowlers = [...teamABowling, ...teamBBowling];

    // 1. Deduce Result and Margin automatically from scores if not already clear
    let matchResultText = (extractedScorecard.match.result?.text || '').trim();
    const runsA = Number(teamAScore.runs || 0);
    const runsB = Number(teamBScore.runs || 0);
    const wktsB = Number(teamBScore.wickets || 0);

    if (!matchResultText || matchResultText.toLowerCase() === 'null' || matchResultText.length < 3) {
      if (runsA > 0 && runsB > 0) {
        if (runsA > runsB) {
          const marginRuns = runsA - runsB;
          matchResultText = `${resolvedTeamAName} won by ${marginRuns} run${marginRuns > 1 ? 's' : ''}`;
        } else if (runsB > runsA) {
          const wktsRemaining = Math.max(1, 10 - wktsB);
          matchResultText = `${resolvedTeamBName} won by ${wktsRemaining} wicket${wktsRemaining > 1 ? 's' : ''}`;
        } else if (runsA === runsB) {
          matchResultText = 'Match tied';
        }
      }
    }

    // 2. Identify Centuries (100s)
    const centuries = allBatters
      .filter(b => Number(b.runs) >= 100)
      .map(b => {
        const notOut = (b.dismissalStatus || '').toLowerCase().includes('not');
        return {
          name: b.name,
          runs: Number(b.runs),
          balls: Number(b.balls || 0),
          fours: Number(b.fours || 0),
          sixes: Number(b.sixes || 0),
          label: `${b.name} ${b.runs}${notOut ? '*' : ''} (${b.balls || 0}b, ${b.fours || 0}x4, ${b.sixes || 0}x6)`
        };
      });

    // 3. Identify Half-Centuries (50s)
    const fifties = allBatters
      .filter(b => Number(b.runs) >= 50 && Number(b.runs) < 100)
      .map(b => {
        const notOut = (b.dismissalStatus || '').toLowerCase().includes('not');
        return {
          name: b.name,
          runs: Number(b.runs),
          balls: Number(b.balls || 0),
          fours: Number(b.fours || 0),
          sixes: Number(b.sixes || 0),
          label: `${b.name} ${b.runs}${notOut ? '*' : ''} (${b.balls || 0}b, ${b.fours || 0}x4, ${b.sixes || 0}x6)`
        };
      });

    // 4. Identify 3+ Wicket Hauls
    const topBowlers = allBowlers
      .filter(b => Number(b.wickets) >= 3)
      .map(b => ({
        name: b.name,
        overs: b.overs,
        maidens: Number(b.maidens || 0),
        runs: Number(b.runsConceded ?? b.runs ?? 0),
        wickets: Number(b.wickets),
        label: `${b.name} ${b.wickets}/${b.runsConceded ?? b.runs ?? 0} (${b.overs} ov)`
      }));

    // 5. Best Individual Performer & Suggested MVP
    const bestBatter = allBatters.reduce((top: any, cur: any) => Number(cur.runs || 0) > Number(top?.runs || 0) ? cur : top, allBatters[0] || null);
    const bestBowler = allBowlers.reduce((top: any, cur: any) => {
      const wCur = Number(cur.wickets || 0);
      const wTop = Number(top?.wickets || 0);
      if (wCur > wTop) return cur;
      if (wCur === wTop && Number(cur.runsConceded ?? cur.runs ?? 99) < Number(top?.runsConceded ?? top?.runs ?? 99)) return cur;
      return top;
    }, allBowlers[0] || null);

    let suggestedMvp = (extractedScorecard.match.playerOfMatch || '').trim();
    if (!suggestedMvp) {
      if (bestBatter && Number(bestBatter.runs) >= 50) {
        suggestedMvp = bestBatter.name;
      } else if (bestBowler && Number(bestBowler.wickets) >= 3) {
        suggestedMvp = bestBowler.name;
      } else if (bestBatter && Number(bestBatter.runs) > 0) {
        suggestedMvp = bestBatter.name;
      } else if (bestBowler) {
        suggestedMvp = bestBowler.name;
      }
    }

    const responsePayload = {
      extractionEngine,
      ocrConfidence: extractionEngine === 'gemini-vision' ? validationResult.scorecardConfidence : ocrConfidence,
      rawText,
      validation: validationResult,
      match: extractedScorecard.match,
      teamAResolution: {
        resolved: activeTeamAResolution.resolved,
        confidence: activeTeamAResolution.confidence,
        needsReview: activeTeamAResolution.needsReview,
        teamId: activeTeamAResolution.team?.teamId,
        id: activeTeamAResolution.team?._id,
        candidates: activeTeamAResolution.candidates.map(c => ({
          id: c.team._id,
          teamId: c.team.teamId,
          name: c.team.displayName || c.team.officialName || c.team.name,
          confidence: c.confidence,
          matchReason: c.matchReason,
          logo: c.team.logoUrl || c.team.logo
        }))
      },
      teamBResolution: {
        resolved: activeTeamBResolution.resolved,
        confidence: activeTeamBResolution.confidence,
        needsReview: activeTeamBResolution.needsReview,
        teamId: activeTeamBResolution.team?.teamId,
        id: activeTeamBResolution.team?._id,
        candidates: activeTeamBResolution.candidates.map(c => ({
          id: c.team._id,
          teamId: c.team.teamId,
          name: c.team.displayName || c.team.officialName || c.team.name,
          confidence: c.confidence,
          matchReason: c.matchReason,
          logo: c.team.logoUrl || c.team.logo
        }))
      },
      matchInfo: {
        teamA: resolvedTeamAName,
        teamB: resolvedTeamBName,
        teamName: resolvedTeamAName,
        opponentTeam: resolvedTeamBName,
        teamAId: activeTeamAResolution.team?._id?.toString(),
        teamBId: activeTeamBResolution.team?._id?.toString(),
        teamAMasterId: activeTeamAResolution.team?.teamId,
        teamBMasterId: activeTeamBResolution.team?.teamId,
        teamALogo: activeTeamAResolution.team?.logoUrl || activeTeamAResolution.team?.logo || '',
        teamBLogo: activeTeamBResolution.team?.logoUrl || activeTeamBResolution.team?.logo || '',
        date: extractedScorecard.match.date,
        venue: extractedScorecard.match.venue,
        venueName: extractedScorecard.match.venue,
        overs: extractedScorecard.match.overs || 20,
        result: matchResultText,
        mvp: suggestedMvp,
        teamAScore,
        teamBScore
      },
      milestones: {
        centuries,
        fifties,
        topBowlers,
        highestIndividualScore: bestBatter
          ? `${bestBatter.name} ${bestBatter.runs}${((bestBatter.dismissalStatus || '').toLowerCase().includes('not') ? '*' : '')} (${bestBatter.balls || 0} balls)`
          : null,
        bestBatter: bestBatter ? `${bestBatter.name} (${bestBatter.runs} runs)` : null,
        bestBowler: bestBowler ? `${bestBowler.name} (${bestBowler.wickets}/${bestBowler.runsConceded ?? bestBowler.runs ?? 0})` : null
      },
      innings: extractedScorecard.innings,
      teamABatting,
      teamBBowling,
      teamBBatting,
      teamABowling,
      extrasA,
      extrasB,
      nameReplacements: mappingResult.replacements
    };

    res.json({
      success: true,
      message: `Scorecard processed successfully via ${extractionEngine}`,
      data: responsePayload
    });
  } catch (error: any) {
    for (const imgPath of imagePaths) {
      if (imgPath && fs.existsSync(imgPath)) {
        try {
          fs.unlinkSync(imgPath);
        } catch (_) {}
      }
    }
    console.error('Scorecard upload error:', error);
    res.status(500).json({ success: false, message: error.message || 'Failed to process scorecard image' });
  }
};

export const exportScorecard = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const format = (req.query.format as string) || 'csv';

    const match = await matchRepository.findById(id, ['teamA', 'teamB', 'venueId', 'mvp']);
    if (!match) {
      res.status(404).json({ success: false, message: 'Match not found' });
      return;
    }

    const playerStats = await playerMatchStatsRepository.find(
      { matchId: match._id },
      { populate: 'playerId' }
    );

    const { ExportHelper } = await import('../utils/ExportHelper');

    if (format === 'pdf') {
      const { PdfExportHelper } = await import('../utils/PdfExportHelper');
      const pdfBuffer = await PdfExportHelper.generateBulkMatchesPdf([{ match, playerStats }]);
      const filename = `scorecard_${id}.pdf`;

      if (req.query.base64 === 'true' || req.body.base64 === true) {
        res.json({
          success: true,
          format: 'pdf',
          filename,
          base64: pdfBuffer.toString('base64'),
        });
        return;
      }

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.setHeader('Content-Length', pdfBuffer.length);
      res.send(pdfBuffer);
      return;
    }

    if (format === 'html') {
      const html = ExportHelper.exportMatchToHtml(match, playerStats);
      res.setHeader('Content-Type', 'text/html');
      res.setHeader('Content-Disposition', `attachment; filename="scorecard_${id}.html"`);
      res.send(html);
    } else {
      const csv = ExportHelper.exportMatchToCsv(match, playerStats);
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="scorecard_${id}.csv"`);
      res.send(csv);
    }
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const bulkExportMatches = async (req: Request, res: Response): Promise<void> => {
  try {
    const { matchIds, format = 'pdf' } = req.body;

    if (!Array.isArray(matchIds) || matchIds.length === 0) {
      res.status(400).json({ success: false, message: 'Please provide an array of matchIds to export' });
      return;
    }

    const matchesData: Array<{ match: any; playerStats: any[] }> = [];

    for (const mId of matchIds) {
      try {
        const match = await matchRepository.findById(mId, ['teamA', 'teamB', 'venueId', 'mvp']);
        if (!match) continue;

        const playerStats = await playerMatchStatsRepository.find(
          { matchId: match._id },
          { populate: 'playerId' }
        );

        matchesData.push({ match, playerStats });
      } catch (err: any) {
        console.warn(`[bulkExport] Skipped match ${mId}:`, err.message);
      }
    }

    if (matchesData.length === 0) {
      res.status(404).json({ success: false, message: 'No valid matches found for the provided IDs' });
      return;
    }

    const timestamp = new Date().toISOString().slice(0, 10);

    if (format === 'pdf') {
      const { PdfExportHelper } = await import('../utils/PdfExportHelper');
      const pdfBuffer = await PdfExportHelper.generateBulkMatchesPdf(matchesData);
      const filename = `cricpro_matches_report_${timestamp}.pdf`;

      if (req.query.base64 === 'true' || req.body.base64 === true) {
        res.json({
          success: true,
          format: 'pdf',
          filename,
          base64: pdfBuffer.toString('base64'),
          matchCount: matchesData.length,
        });
        return;
      }

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.setHeader('Content-Length', pdfBuffer.length);
      res.send(pdfBuffer);
      return;
    }

    const { ExportHelper } = await import('../utils/ExportHelper');

    if (format === 'html') {
      const html = ExportHelper.exportBulkMatchesToHtml(matchesData);
      res.setHeader('Content-Type', 'text/html');
      res.setHeader('Content-Disposition', `attachment; filename="cricpro_matches_report_${timestamp}.html"`);
      res.send(html);
      return;
    }

    const csv = ExportHelper.exportBulkMatchesToCsv(matchesData);
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="cricpro_matches_report_${timestamp}.csv"`);
    res.send(csv);
  } catch (error: any) {
    console.error('Bulk export error:', error);
    res.status(500).json({ success: false, message: error.message || 'Failed to export matches' });
  }
};

export const deleteMatchById = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = (req as any).user?._id;
    const result = await matchService.deleteMatch(req.params.id, userId);
    res.json({
      success: true,
      message: 'Match deleted and all career, team, and tournament standings recalculated',
      data: result,
    });
  } catch (error: any) {
    const status = error.message?.includes('not found') ? 404 : error.message?.includes('authorized') ? 403 : 500;
    res.status(status).json({ success: false, message: error.message || 'Failed to delete match' });
  }
};

export const assignMatchTournament = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = (req as any).user?._id;
    const { tournamentId } = req.body;
    const updatedMatch = await matchService.assignMatchToTournament(req.params.id, tournamentId, userId);
    res.json({
      success: true,
      message: tournamentId ? 'Match linked to tournament and standings updated' : 'Match removed from tournament',
      data: updatedMatch,
    });
  } catch (error: any) {
    const status = error.message?.includes('not found') ? 404 : error.message?.includes('authorized') ? 403 : 500;
    res.status(status).json({ success: false, message: error.message || 'Failed to update match tournament' });
  }
};

export const updateMatchStage = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = (req as any).user?._id;
    const stage = String(req.body.stage || 'league').toLowerCase().trim();
    const allowed = ['league', 'qualifier1', 'eliminator', 'qualifier2', 'final'];
    if (!allowed.includes(stage)) {
      res.status(400).json({ success: false, message: `Invalid stage. Must be one of: ${allowed.join(', ')}` });
      return;
    }

    const match = await matchRepository.findById(req.params.id);
    if (!match) {
      res.status(404).json({ success: false, message: 'Match not found' });
      return;
    }
    if (userId && match.createdBy && match.createdBy.toString() !== userId.toString()) {
      res.status(403).json({ success: false, message: 'Not authorized to update this match' });
      return;
    }

    match.stage = stage as any;
    await match.save();
    cacheManager.invalidateAllStats();
    const updated = await matchRepository.findById(req.params.id, ['teamA', 'teamB', 'venueId', 'mvp', 'tournamentId']);
    res.json({
      success: true,
      message: `Match assigned to stage: ${stage}`,
      data: updated,
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message || 'Failed to update match stage' });
  }
};

export default { getMatches, getMatchById, checkDuplicateMatch, uploadScorecard, exportScorecard, bulkExportMatches, deleteMatchById, assignMatchTournament, updateMatchStage };

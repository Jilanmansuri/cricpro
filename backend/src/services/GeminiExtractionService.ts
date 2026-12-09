import { GoogleGenAI } from '@google/genai';
import fs from 'fs';
import path from 'path';

export interface StructuredScorecardData {
  match: {
    teams: string[];
    teamA: string;
    teamB: string;
    date: string | null;
    venue: string | null;
    competition: string | null;
    format: string | null;
    matchType: string | null;
    overs: number;
    toss?: {
      winner: string | null;
      decision: string | null;
    };
    result?: {
      winner: string | null;
      text: string | null;
      margin: string | null;
    };
    playerOfMatch?: string | null;
  };
  innings: Array<{
    inningsNumber: number;
    battingTeam: string;
    bowlingTeam: string;
    total: {
      runs: number;
      wickets: number;
      overs: number;
    };
    batters: Array<{
      name: string;
      runs: number;
      balls: number;
      fours: number;
      sixes: number;
      strikeRate?: number;
      dismissalStatus: string; // 'out' | 'not_out' | 'dnb' | 'retired_hurt'
      dismissalText?: string;
      dismissalType?: string;
      bowler?: string | null;
      fielder?: string | null;
      battingPosition?: number;
    }>;
    bowlers: Array<{
      name: string;
      overs: number;
      maidens: number;
      runsConceded: number;
      wickets: number;
      economy?: number;
      wides?: number;
      noBalls?: number;
    }>;
    extras?: {
      wides?: number;
      noBalls?: number;
      byes?: number;
      legByes?: number;
      penalty?: number;
      total: number;
    };
    fallOfWickets?: Array<{
      wicketNumber: number;
      score: number;
      over?: number;
      batter?: string;
    }>;
    partnerships?: Array<{
      wicketNumber?: number;
      batter1?: string;
      batter2?: string;
      runs: number;
      balls?: number;
    }>;
  }>;
}

export class GeminiExtractionService {
  private ai: GoogleGenAI | null = null;

  constructor() {
    const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
    if (apiKey) {
      this.ai = new GoogleGenAI({ apiKey });
    }
  }

  public isAvailable(): boolean {
    return !!(process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY);
  }

  public async extractScorecardFromImage(filePathOrPaths: string | string[]): Promise<StructuredScorecardData> {
    if (!this.ai) {
      const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
      if (!apiKey) {
        throw new Error('GEMINI_API_KEY is not configured in backend environment.');
      }
      this.ai = new GoogleGenAI({ apiKey });
    }

    const filePaths = Array.isArray(filePathOrPaths) ? filePathOrPaths : [filePathOrPaths];
    const imageParts: any[] = [];

    for (const filePath of filePaths) {
      if (!fs.existsSync(filePath)) {
        continue;
      }
      const ext = path.extname(filePath).toLowerCase();
      let mimeType = 'image/jpeg';
      if (ext === '.png') mimeType = 'image/png';
      else if (ext === '.webp') mimeType = 'image/webp';
      else if (ext === '.gif') mimeType = 'image/gif';

      const imageBytes = fs.readFileSync(filePath);
      const base64Data = imageBytes.toString('base64');
      imageParts.push({
        inlineData: {
          mimeType,
          data: base64Data
        }
      });
    }

    if (imageParts.length === 0) {
      throw new Error(`None of the provided scorecard image files were found.`);
    }

    const prompt = `You are an expert cricket statistician and computer vision analyst for the CricPro application.
You are provided with ${imageParts.length} cricket scorecard image(s) from the same match (for example, Innings 1 scorecard, Innings 2 scorecard, bowling figures, extras, or match summary).
Analyze all provided scorecard images carefully and merge/synthesize them into ONE unified, complete, high-precision match JSON structure.

CRITICAL INSTRUCTIONS:
1. Return ONLY a valid JSON object without any markdown code fence, without \`\`\`json, and without any explanatory text.
2. Adhere strictly to this JSON structure:
{
  "match": {
    "teams": ["Team A Name", "Team B Name"],
    "teamA": "Team A Name",
    "teamB": "Team B Name",
    "date": "YYYY-MM-DD or null",
    "venue": "Venue name or null",
    "competition": "Tournament or series name or null",
    "format": "T20, ODI, Test, or other format or null",
    "matchType": "T20, ODI, Test, or other format or null",
    "overs": 20,
    "toss": {
      "winner": "Toss winner team name or null",
      "decision": "bat or bowl or null"
    },
    "result": {
      "winner": "Winning team name or null",
      "text": "e.g. India won by 6 runs or null",
      "margin": "e.g. 6 runs or 4 wickets or null"
    },
    "playerOfMatch": "Player of the match name or null"
  },
  "innings": [
    {
      "inningsNumber": 1,
      "battingTeam": "Team A Name",
      "bowlingTeam": "Team B Name",
      "total": {
        "runs": 180,
        "wickets": 5,
        "overs": 20.0
      },
      "batters": [
        {
          "name": "Player Name",
          "runs": 45,
          "balls": 30,
          "fours": 4,
          "sixes": 2,
          "strikeRate": 150.0,
          "dismissalStatus": "out", // must be 'out', 'not_out', 'dnb', or 'retired_hurt'
          "dismissalText": "c Fielder b Bowler",
          "dismissalType": "caught", // 'caught', 'bowled', 'lbw', 'run_out', 'stumped', 'not_out'
          "bowler": "Bowler Name or null",
          "fielder": "Fielder Name or null",
          "battingPosition": 1
        }
      ],
      "bowlers": [
        {
          "name": "Bowler Name",
          "overs": 4.0,
          "maidens": 0,
          "runsConceded": 28,
          "wickets": 2,
          "economy": 7.0,
          "wides": 1,
          "noBalls": 0
        }
      ],
      "extras": {
        "wides": 2,
        "noBalls": 1,
        "byes": 0,
        "legByes": 1,
        "penalty": 0,
        "total": 4
      },
      "fallOfWickets": [
        {
          "wicketNumber": 1,
          "score": 30,
          "over": 4.2,
          "batter": "Player Name"
        }
      ],
      "partnerships": []
    }
  ]
}

SPECIFIC CRICKET EXTRACTION & COLUMN ACCURACY RULES:
- BATTERS TABLE COLUMNS:
  * Batter / Batsman: Player's exact name. Remove any captain '(c)' or keeper '(wk)' suffixes into the player name or leave them clean.
  * Dismissal: Look at the text below or beside the name (e.g. 'c Rohit b Bumrah', 'lbw b Shami', 'not out', 'run out').
  * R or Runs: MUST be the exact runs scored.
  * B or Balls: MUST be the exact balls faced. DO NOT swap runs and balls!
  * 4s: Exact count of boundaries (fours).
  * 6s: Exact count of maximums (sixes).
  * SR / Strike Rate: DO NOT confuse Strike Rate (e.g. 150.00) with Runs or Balls!
  * Status: If batter has '*' or 'not out', dismissalStatus MUST be 'not_out'. If marked 'dnb' or did not bat, dismissalStatus MUST be 'dnb'.

- BOWLERS TABLE COLUMNS:
  * Bowler: Player's exact name.
  * O or Overs: Overs bowled (e.g. 4.0, 3.2). In cricket, 3.2 means 3 overs and 2 balls.
  * M or Maidens: Maiden overs (e.g. 0, 1). DO NOT swap Maidens with Wickets!
  * R or Runs: Runs conceded by this bowler.
  * W or Wkts: Wickets taken by this bowler. DO NOT confuse with Maidens or Overs!
  * Econ: Economy rate.

- MOBILE CRICKET GAMES (WCC2, RC20, RC24) BATTING VS BOWLING SCORECARDS:
  * In mobile cricket games like World Cricket Championship (WCC2):
    1. If a screenshot has header 'INDIA' (or team name) and shows columns [O, M, R, W, E] with bowling figures (e.g. H Pandya 4.0 ov 60r 3w, J Bumrah 3.0 ov 24r 2w):
       - These players are INDIA'S BOWLERS.
       - The team BATTING in this innings is the OPPONENT (e.g. 'Australia')!
       - Therefore, for this innings: battingTeam = 'Australia', bowlingTeam = 'India'!
       - DO NOT treat India as the batting team on a bowling scorecard!
    2. If a screenshot has header 'INDIA' and shows columns [R, B, SR, 4s, 6s] with batting figures (e.g. S Yadav 100 40b, S Gill 20 11b):
       - These players are INDIA'S BATTERS.
       - Therefore, for this innings: battingTeam = 'India', bowlingTeam = 'Australia'!
  * CRITICAL FOR INNINGS SEPARATION:
    - NEVER mix Indian batters and Australian batters in the same innings!
    - Innings where India batted MUST have battingTeam: 'India' and only Indian batters.
    - Innings where Australia batted MUST have battingTeam: 'Australia' and only Australian batters.
    - The bowlers in India's batting innings are the Australian bowlers who bowled to them (Starc, Cummins, etc.).
    - The bowlers in Australia's batting innings are the Indian bowlers who bowled to them (Pandya, Bumrah, Siraj, Patel, Arshdeep).

- DEDUCING OPPONENT TEAM FROM DISMISSAL TEXT & FRANCHISE MATCHES:
  * If the opponent team (teamB) is not printed in the header, inspect the bowlers and fielders in the dismissal texts.
  * Note that IPL/franchise teams contain overseas players (e.g., Noor Ahmad plays for Chennai Super Kings, NOT Afghanistan in IPL; Nicholas Pooran plays for Lucknow Super Giants; Mitchell Starc/Mitchell Marsh may play for IPL teams). NEVER guess Afghanistan just because Noor Ahmad is on the scorecard.
  * Recognize WCC2 / mobile game franchise names (e.g., Lucknow Nawabs / LKN / LSG -> Lucknow Super Giants, Mumbai Champs / Mumbai Warriors / MI -> Mumbai Indians, Chennai Lions / CSK -> Chennai Super Kings).
  * NEVER leave teamB as generic 'Team B' if the opponent can be deduced from the header or player names!

- BOWLER EXTRACTION WHEN ONLY BATTING SCORECARD IS PROVIDED:
  * If an innings image shows only the batting scorecard without a separate bowling table:
    Extract bowlers who took wickets directly from the dismissals (e.g., 'b M Starcy' -> 1 wicket for M Starcy; 'c ... b M Bison' -> 1 wicket for M Bison).
    Include these bowlers in the innings 'bowlers' array with their wickets count so bowling records are not empty!

- MATCH OUTCOME & WINNER DECISION (GEMINI AI AS CRICKET ARBITER):
  * When both teams / innings are provided in the scorecard images, YOU (Gemini AI) MUST decide the match result:
    1. Compare Innings 1 total runs vs Innings 2 total runs:
       - If Innings 1 Runs > Innings 2 Runs:
         Set match.result.winner to the team batting first.
         Set match.result.margin to: (Innings 1 Runs - Innings 2 Runs) + " runs".
         Set match.result.text to: "[Winner Team] won by [margin] runs" (e.g. "India won by 45 runs").
       - If Innings 2 Runs > Innings 1 Runs:
         Set match.result.winner to the team chasing.
         Set match.result.margin to: (10 - Innings 2 Wickets fallen) + " wickets".
         Set match.result.text to: "[Winner Team] won by [margin] wickets" (e.g. "Australia won by 4 wickets").
       - If scores are identical:
         Set match.result.winner to "Tie".
         Set match.result.margin to "Tied".
         Set match.result.text to "Match tied".
       - If only 1 innings scorecard is provided:
         Set match.result.winner to null.
         Set match.result.text to "[Team Name] [Runs]/[Wickets] ([Overs] ov) - 1st Innings".
    2. Player of the Match / MVP (match.playerOfMatch):
       Pick the single most valuable individual performer (e.g. batter who scored 100 or match-winning 50+, or bowler who took 3+ wickets).

- HIGHEST INDIVIDUAL SCORE & MILESTONES:
  * Distinguish carefully between TEAM TOTAL RUNS (e.g. 302/5) and HIGHEST INDIVIDUAL SCORE (e.g. S Samson 124*).
  * Never confuse total runs of an innings with an individual batter's score.

- INNINGS TOTAL & EXTRAS:
  * Sum of all batter runs + Extras total MUST equal the innings total runs.
  * DO NOT hallucinate or guess numbers; extract the exact figures displayed on the scorecard.`;

    let responseText = '';
    const generationConfig = {
      responseMimeType: 'application/json',
      temperature: 0.1
    };

    try {
      const response = await this.ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: [
          {
            role: 'user',
            parts: [
              ...imageParts,
              {
                text: prompt
              }
            ]
          }
        ],
        config: generationConfig
      });
      responseText = response.text || '';
    } catch (primaryError: any) {
      console.warn('[GeminiExtraction] gemini-2.5-flash failed, attempting fallback to gemini-3.6-flash:', primaryError.message);
      try {
        const fallbackResponse = await this.ai.models.generateContent({
          model: 'gemini-3.6-flash',
          contents: [
            {
              role: 'user',
              parts: [
                ...imageParts,
                {
                  text: prompt
                }
              ]
            }
          ],
          config: generationConfig
        });
        responseText = fallbackResponse.text || '';
      } catch (secError: any) {
        console.error('[GeminiExtraction] All Gemini models failed:', secError.message);
        throw secError;
      }
    }

    if (!responseText.trim()) {
      throw new Error('Gemini API returned an empty response');
    }

    // Clean any potential markdown wrapping
    let cleanedJson = responseText.trim();
    if (cleanedJson.startsWith('```')) {
      cleanedJson = cleanedJson.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
    }

    try {
      const parsed: StructuredScorecardData = JSON.parse(cleanedJson);
      return parsed;
    } catch (parseError) {
      console.error('Failed to parse Gemini response as JSON:', responseText);
      throw new Error(`Gemini returned invalid JSON: ${(parseError as Error).message}`);
    }
  }
}

export default GeminiExtractionService;

import assert from 'assert';
import { PdfExportHelper } from '../utils/PdfExportHelper';

async function run() {
  const buf = await PdfExportHelper.generateIplSeasonReportPdf({
    tournamentName: 'IPL 2026',
    pointsTable: [
      { team: { teamId: 'IPL_CSK', name: 'Chennai Super Kings', shortName: 'CSK' }, played: 2, won: 2, lost: 0, tied: 0, nrr: 1.45, points: 4 },
      { team: { teamId: 'IPL_MI', name: 'Mumbai Indians', shortName: 'MI' }, played: 2, won: 1, lost: 1, tied: 0, nrr: 0.25, points: 2 },
    ],
    matches: [
      { teamA: { shortName: 'CSK' }, teamB: { shortName: 'MI' }, teamAScore: { runs: 205, wickets: 4, overs: 20 }, teamBScore: { runs: 185, wickets: 8, overs: 20 }, result: 'Chennai Super Kings won by 20 runs' },
    ],
    leaders: {
      orangeCap: [{ name: 'Sanju Samson', teamShortName: 'CSK', matches: 2, runs: 142, strikeRate: 175.3, fours: 12, sixes: 9 }],
      purpleCap: [{ name: 'Noor Ahmad', teamShortName: 'CSK', matches: 2, wickets: 5, economy: 6.5, bestFigures: '3/21' }],
    },
    cskH2H: [{ opponent: { name: 'Mumbai Indians' }, played: 1, won: 1, lost: 0, winRate: 100, cskHighest: 205 }],
    cskPlayers: [{ fullName: 'Sanju Samson', matches: 2, batting: { runs: 142, strikeRate: 175.3 }, bowling: { wickets: 0, economy: 0 }, fielding: { catches: 2, stumpings: 1 } }],
  });

  assert(Buffer.isBuffer(buf) && buf.length > 1000, 'Expected valid PDF buffer > 1000 bytes');
  assert(buf.subarray(0, 5).toString() === '%PDF-', 'Expected PDF header %PDF-');
  console.log(`✓ IPL Season PDF generated successfully (${buf.length} bytes)`);
}

run().catch((err) => {
  console.error('IPL PDF test failed:', err);
  process.exit(1);
});

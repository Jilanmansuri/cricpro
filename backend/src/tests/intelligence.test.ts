import assert from 'assert';
import {
  formatRunRate,
  inferPlayerRole,
  matchesFormatFilter,
  resolveMatchWinnerSide,
} from '../services/intelligence/cricketUtils';
import { MomentumService } from '../services/intelligence/MomentumService';
import { PlayerDnaService } from '../services/intelligence/PlayerDnaService';

console.log('--- CRICPRO INTELLIGENCE ENGINE TESTS ---');

function testCricketUtils() {
  assert.strictEqual(inferPlayerRole({ runs: 320, ballsFaced: 210, wickets: 0, oversBowled: 0, stumpings: 4 }), 'WK');
  assert.strictEqual(inferPlayerRole({ runs: 220, ballsFaced: 160, wickets: 12, oversBowled: 30, stumpings: 0 }), 'AR');
  assert.strictEqual(inferPlayerRole({ runs: 15, ballsFaced: 20, wickets: 18, oversBowled: 36, stumpings: 0 }), 'BOWL');
  assert.strictEqual(inferPlayerRole({ runs: 410, ballsFaced: 280, wickets: 0, oversBowled: 0, stumpings: 0 }), 'BAT');

  assert.strictEqual(matchesFormatFilter({ format: 'T20', overs: 20 }, 'T20'), true);
  assert.strictEqual(matchesFormatFilter({ format: 'ODI', overs: 50 }, 'T20'), false);
  assert.strictEqual(matchesFormatFilter({ overs: 20 }, 'ALL'), true);

  assert.strictEqual(formatRunRate(180, 20), 9);
  assert.strictEqual(formatRunRate(45, 4.3), 10);

  assert.strictEqual(
    resolveMatchWinnerSide({
      teamA: { name: 'India', shortName: 'IND' },
      teamB: { name: 'Australia', shortName: 'AUS' },
      teamAScore: { runs: 190 },
      teamBScore: { runs: 175 },
      result: 'India won by 15 runs',
    }),
    'teamA'
  );
  console.log('✓ cricketUtils tests passed.');
}

function testMomentumCurveConservation() {
  const svc = new MomentumService();
  const curve = (svc as any).deriveInningsCurve(184, 6, 20, [{ over: 4.2 }, { over: 16.4 }]);
  assert.strictEqual(curve.length, 20);
  const sumRuns = curve.reduce((s: number, o: any) => s + o.runs, 0);
  const sumWkts = curve.reduce((s: number, o: any) => s + o.wickets, 0);
  assert.strictEqual(sumRuns, 184, 'Derived curve runs must conserve exact innings total');
  assert.strictEqual(sumWkts, 2, 'Derived curve anchors exact fall-of-wickets count when FOW exists');
  console.log('✓ MomentumService curve conservation test passed.');
}

function testConsistencyScoreBounds() {
  const dna = new PlayerDnaService();
  const score = (dna as any).computeConsistencyScore([45, 52, 38, 60], [1, 2, 1], [6.5, 7.1, 6.2]);
  assert.ok(score >= 0 && score <= 100, 'Consistency score must remain bounded 0..100');
  const zeroScore = (dna as any).computeConsistencyScore([], [], []);
  assert.strictEqual(zeroScore, 0);
  console.log('✓ PlayerDnaService consistency bounds test passed.');
}

try {
  testCricketUtils();
  testMomentumCurveConservation();
  testConsistencyScoreBounds();
  console.log('ALL INTELLIGENCE UNIT TESTS PASSED!');
  process.exit(0);
} catch (err) {
  console.error('INTELLIGENCE TEST FAILED:', err);
  process.exit(1);
}

import assert from 'assert';
import { NameMappingService } from '../services/NameMappingService';

async function runTests() {
  console.log('--- CRICPRO AUTO PLAYER NAME MAPPING TESTS ---');
  const service = new NameMappingService();
  const { lookup } = await service.getMergedMappings();

  const expectedPairs: Array<[string, string]> = [
    ['M Darshan', 'Sanju Samson'],
    ['R Gautam', 'Ruturaj Gaikwad'],
    ['S Khizarb', 'Ayush Mhatre'],
    ['D Bandile', 'Dewald Brevis'],
    ['A Madhav', 'Shivam Dube'],
    ['J Havon', 'Jamie Overton'],
    ['R Javed', 'Urvil Patel'],
    ['S Carlisle', 'Anshul Kamboj'],
    ['K Aariz', 'Noor Ahmad'],
    ['A Hervin', 'Khaleel Ahmed'],
    ['K Tariqb', 'Akeal Hosein'],
  ];

  // 1. Direct & case/dot-insensitive mappings
  for (const [left, right] of expectedPairs) {
    assert.strictEqual(service.resolveName(left, lookup), right, `Expected ${left} -> ${right}`);
    assert.strictEqual(service.resolveName(left.toLowerCase(), lookup), right, `Expected lowercase ${left} -> ${right}`);
    const withDot = left.replace(' ', '. ');
    assert.strictEqual(service.resolveName(withDot, lookup), right, `Expected dotted ${withDot} -> ${right}`);
  }
  console.log('✓ All 11 CSK WCC2 -> Original CSK mappings verified (including case & dot variations).');

  // 2. Full scorecard payload mapping (innings, teamABatting, teamBBowling, dismissals, MVP)
  const samplePayload = {
    match: {
      teamA: 'Chennai Super Kings',
      teamB: 'Mumbai Indians',
      playerOfMatch: 'A Madhav',
    },
    matchInfo: {
      mvp: 'M Darshan',
      result: 'Chennai Super Kings won by 20 runs',
    },
    innings: [
      {
        inningsNumber: 1,
        batters: [
          {
            name: 'M Darshan',
            runs: 72,
            balls: 40,
            dismissalStatus: 'out',
            dismissalText: 'c S Carlisle b K Aariz',
            fielder: 'S Carlisle',
            bowler: 'K Aariz',
          },
          {
            name: 'D Bandile (c)',
            runs: 45,
            balls: 22,
            dismissalStatus: 'not_out',
          },
        ],
        bowlers: [
          { name: 'K Tariqb', overs: 4, maidens: 0, runsConceded: 26, wickets: 2 },
          { name: 'A Hervin', overs: 4, maidens: 0, runsConceded: 31, wickets: 1 },
        ],
        fallOfWickets: [{ wicketNumber: 1, score: 110, batter: 'R Gautam' }],
        partnerships: [{ batter1: 'M Darshan', batter2: 'S Khizarb', runs: 85 }],
      },
    ],
    teamABatting: [
      { name: 'R Javed', runs: 18, balls: 10 },
      { name: 'J Havon', runs: 24, balls: 11 },
    ],
  };

  const result = await service.applyMappingsToPayload(samplePayload);
  const out = result.payload;

  assert.strictEqual(out.match.playerOfMatch, 'Shivam Dube');
  assert.strictEqual(out.matchInfo.mvp, 'Sanju Samson');
  assert.strictEqual(out.innings[0].batters[0].name, 'Sanju Samson');
  assert.strictEqual(out.innings[0].batters[0].fielder, 'Anshul Kamboj');
  assert.strictEqual(out.innings[0].batters[0].bowler, 'Noor Ahmad');
  assert.strictEqual(out.innings[0].batters[0].dismissalText, 'c Anshul Kamboj b Noor Ahmad');
  assert.strictEqual(out.innings[0].batters[1].name, 'Dewald Brevis');
  assert.strictEqual(out.innings[0].bowlers[0].name, 'Akeal Hosein');
  assert.strictEqual(out.innings[0].bowlers[1].name, 'Khaleel Ahmed');
  assert.strictEqual(out.innings[0].fallOfWickets[0].batter, 'Ruturaj Gaikwad');
  assert.strictEqual(out.innings[0].partnerships[0].batter1, 'Sanju Samson');
  assert.strictEqual(out.innings[0].partnerships[0].batter2, 'Ayush Mhatre');
  assert.strictEqual(out.teamABatting[0].name, 'Urvil Patel');
  assert.strictEqual(out.teamABatting[1].name, 'Jamie Overton');
  assert(result.replacedCount > 0, 'Expected replacedCount > 0');

  console.log(`✓ Full scorecard payload transformation passed (${result.replacedCount} replacements).`);

  // 3. Team Name Auto-Mapping (WCC2 / Short Names -> Real Teams)
  const { teamLookup } = await service.getMergedMappings(undefined, 'team');
  const teamPairs: Array<[string, string]> = [
    ['CHE', 'Chennai Super Kings'],
    ['Chennai Lions', 'Chennai Super Kings'],
    ['Madras', 'Chennai Super Kings'],
    ['MUM', 'Mumbai Indians'],
    ['Mumbai Champs', 'Mumbai Indians'],
    ['BLR', 'Royal Challengers Bengaluru'],
    ['KOL', 'Kolkata Knight Riders'],
    ['DEL', 'Delhi Capitals'],
    ['HYD', 'Sunrisers Hyderabad'],
    ['RAJ', 'Rajasthan Royals'],
    ['PUN', 'Punjab Kings'],
    ['GUJ', 'Gujarat Titans'],
    ['LCK', 'Lucknow Super Giants'],
  ];
  for (const [left, right] of teamPairs) {
    assert.strictEqual(service.resolveTeamName(left, teamLookup), right, `Expected team ${left} -> ${right}`);
  }

  const wccTeamPayload = await service.applyMappingsToPayload({
    match: {
      teamA: 'Mumbai Champs',
      teamB: 'Chennai Lions',
      result: { text: 'Chennai Lions won by 15 runs', winner: 'Chennai Lions' },
    },
    innings: [
      { inningsNumber: 1, battingTeam: 'CHE', bowlingTeam: 'MUM', batters: [], bowlers: [] },
    ],
  });
  assert.strictEqual(wccTeamPayload.payload.match.teamA, 'Mumbai Indians');
  assert.strictEqual(wccTeamPayload.payload.match.teamB, 'Chennai Super Kings');
  assert.strictEqual(wccTeamPayload.payload.match.result.winner, 'Chennai Super Kings');
  assert.strictEqual(wccTeamPayload.payload.match.result.text, 'Chennai Super Kings won by 15 runs');
  assert.strictEqual(wccTeamPayload.payload.innings[0].battingTeam, 'Chennai Super Kings');
  assert.strictEqual(wccTeamPayload.payload.innings[0].bowlingTeam, 'Mumbai Indians');

  // 4. Idempotency (applying mappings repeatedly must NEVER double "Chennai Super Kings")
  const pass2 = await service.applyMappingsToPayload(wccTeamPayload.payload);
  const pass3 = await service.applyMappingsToPayload(pass2.payload);
  assert.strictEqual(pass3.payload.match.result.text, 'Chennai Super Kings won by 15 runs');
  assert.strictEqual(pass3.payload.match.teamB, 'Chennai Super Kings');

  // 5. Slash-joined fielders & lowercase CSK canonical names
  const slashPayload = await service.applyMappingsToPayload({
    innings: [
      {
        batters: [
          { name: 'dewald brevis', runs: 40, balls: 15, fielder: 'A Hervin / K Aariz', dismissalText: 'run out (K Tariqb / R Javed)' },
        ],
        bowlers: [],
      },
    ],
  });
  assert.strictEqual(slashPayload.payload.innings[0].batters[0].name, 'Dewald Brevis');
  assert.strictEqual(slashPayload.payload.innings[0].batters[0].fielder, 'Khaleel Ahmed / Noor Ahmad');
  assert.strictEqual(slashPayload.payload.innings[0].batters[0].dismissalText, 'run out (Akeal Hosein / Urvil Patel)');

  console.log('✓ Team name auto-mapping (WCC2/Short -> Real IPL Teams) + idempotency + slash fielders passed.');
  console.log('ALL NAME MAPPING TESTS PASSED!');
}

runTests().catch((err) => {
  console.error('Name mapping tests failed:', err);
  process.exit(1);
});

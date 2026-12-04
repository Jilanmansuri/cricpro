import PDFDocument from 'pdfkit';

interface MatchExportData {
  match: any;
  playerStats: any[];
}

export class PdfExportHelper {
  public static async generateBulkMatchesPdf(matchesData: MatchExportData[]): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      try {
        const doc = new PDFDocument({
          size: 'A4',
          margin: 36,
          bufferPages: true,
          info: {
            Title: 'CricStats Pro - Matches Export Report',
            Author: 'CricStats Pro',
            Subject: 'Cricket Match Scorecards',
          },
        });

        const buffers: Buffer[] = [];
        doc.on('data', (chunk) => buffers.push(chunk));
        doc.on('end', () => resolve(Buffer.concat(buffers)));
        doc.on('error', (err) => reject(err));

        const pageWidth = doc.page.width;
        const pageMargin = 36;
        const contentWidth = pageWidth - pageMargin * 2; // 523pt

        // Cover / Document Header
        doc
          .rect(pageMargin, doc.y, contentWidth, 54)
          .fill('#0F172A');

        doc
          .fillColor('#FFFFFF')
          .fontSize(16)
          .font('Helvetica-Bold')
          .text('CRICSTATS PRO', pageMargin + 16, 48, { characterSpacing: 1 });

        doc
          .fontSize(10)
          .font('Helvetica')
          .fillColor('#94A3B8')
          .text('OFFICIAL MATCH SCORECARD EXPORT REPORT', pageMargin + 16, 68);

        doc
          .fontSize(9)
          .font('Helvetica-Bold')
          .fillColor('#38BDF8')
          .text(
            `TOTAL MATCHES: ${matchesData.length}   |   EXPORT DATE: ${new Date().toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' }).toUpperCase()}`,
            pageMargin,
            104,
            { align: 'right', width: contentWidth }
          );

        doc.y = 120;
        doc.strokeColor('#CBD5E1').lineWidth(0.75).moveTo(pageMargin, doc.y).lineTo(pageMargin + contentWidth, doc.y).stroke();
        doc.y += 12;

        // Render each match
        matchesData.forEach((item, index) => {
          const { match, playerStats } = item;
          const matchNum = index + 1;

          // If not first match and remaining height is tight, start fresh page
          if (index > 0) {
            doc.addPage();
          }

          // Match Banner
          const teamAName = match.teamA?.name || match.teamA?.displayName || 'Team A';
          const teamBName = match.teamB?.name || match.teamB?.displayName || 'Team B';
          const matchDate = match.date ? new Date(match.date).toLocaleDateString(undefined, { dateStyle: 'medium' }) : 'N/A';
          const venue = match.venueId?.name || match.venueName || 'Unknown Venue';
          const format = match.format || `${match.overs || 20} Overs`;
          const result = match.result || 'Match Completed';

          // Match Card Header Box
          const bannerY = doc.y;
          doc
            .roundedRect(pageMargin, bannerY, contentWidth, 74, 6)
            .fillAndStroke('#F8FAFC', '#E2E8F0');

          // Match badge
          doc
            .roundedRect(pageMargin + 12, bannerY + 10, 80, 18, 4)
            .fill('#0284C7');
          doc
            .fillColor('#FFFFFF')
            .fontSize(8.5)
            .font('Helvetica-Bold')
            .text(`MATCH ${matchNum} OF ${matchesData.length}`, pageMargin + 12, bannerY + 14, { width: 80, align: 'center' });

          // Date & Venue
          doc
            .fillColor('#64748B')
            .fontSize(8.5)
            .font('Helvetica')
            .text(`📅 ${matchDate}   📍 ${venue}   ⏱️ ${format}`, pageMargin + 100, bannerY + 14);

          // Teams Title
          doc
            .fillColor('#0F172A')
            .fontSize(14)
            .font('Helvetica-Bold')
            .text(`${teamAName}   vs   ${teamBName}`, pageMargin + 12, bannerY + 34);

          // Scores summary
          const runsA = match.teamAScore?.runs ?? '-';
          const wktsA = match.teamAScore?.wickets ?? '-';
          const ovsA = match.teamAScore?.overs ? `(${match.teamAScore.overs} ov)` : '';

          const runsB = match.teamBScore?.runs ?? '-';
          const wktsB = match.teamBScore?.wickets ?? '-';
          const ovsB = match.teamBScore?.overs ? `(${match.teamBScore.overs} ov)` : '';

          doc
            .fontSize(10)
            .font('Helvetica-Bold')
            .fillColor('#1E293B')
            .text(`${teamAName}: `, pageMargin + 12, bannerY + 54, { continued: true })
            .fillColor('#0284C7')
            .text(`${runsA}/${wktsA} ${ovsA}    `, { continued: true })
            .fillColor('#1E293B')
            .text(`${teamBName}: `, { continued: true })
            .fillColor('#0284C7')
            .text(`${runsB}/${wktsB} ${ovsB}`);

          // Result Pill
          doc
            .fontSize(9)
            .font('Helvetica-Bold')
            .fillColor('#059669')
            .text(`🏆 ${result}`, pageMargin + 12, bannerY + 54, { align: 'right', width: contentWidth - 24 });

          doc.y = bannerY + 86;

          // Filter players for Innings 1 and Innings 2
          const teamAId = (match.teamA?._id || match.teamA)?.toString();
          const teamBId = (match.teamB?._id || match.teamB)?.toString();

          const teamABat = (playerStats || []).filter(
            (s) => s.teamId?.toString() === teamAId && !s.batting?.didNotBat
          );
          const teamBBowl = (playerStats || []).filter(
            (s) => s.teamId?.toString() === teamBId && !s.bowling?.didNotBowl
          );
          const teamBBat = (playerStats || []).filter(
            (s) => s.teamId?.toString() === teamBId && !s.batting?.didNotBat
          );
          const teamABowl = (playerStats || []).filter(
            (s) => s.teamId?.toString() === teamAId && !s.bowling?.didNotBowl
          );

          // Helper: Check Page Overflow
          const ensureSpace = (neededHeight: number) => {
            if (doc.y + neededHeight > doc.page.height - 40) {
              doc.addPage();
            }
          };

          // Helper: Draw Batting Table
          const drawBattingTable = (teamName: string, batters: any[], scoreObj: any) => {
            ensureSpace(45 + batters.length * 18);

            // Subheader
            doc
              .fillColor('#0F172A')
              .fontSize(11)
              .font('Helvetica-Bold')
              .text(`${teamName.toUpperCase()} BATTING INNINGS`, pageMargin, doc.y);
            doc.y += 4;

            const tableY = doc.y;
            // Table Header Bar
            doc
              .rect(pageMargin, tableY, contentWidth, 18)
              .fill('#0F172A');

            doc.fillColor('#FFFFFF').fontSize(8).font('Helvetica-Bold');
            doc.text('BATSMAN', pageMargin + 6, tableY + 5, { width: 140 });
            doc.text('DISMISSAL', pageMargin + 150, tableY + 5, { width: 150 });
            doc.text('RUNS', pageMargin + 305, tableY + 5, { width: 40, align: 'right' });
            doc.text('BALLS', pageMargin + 350, tableY + 5, { width: 40, align: 'right' });
            doc.text('4s', pageMargin + 395, tableY + 5, { width: 30, align: 'right' });
            doc.text('6s', pageMargin + 430, tableY + 5, { width: 30, align: 'right' });
            doc.text('SR', pageMargin + 465, tableY + 5, { width: 50, align: 'right' });

            let currY = tableY + 18;

            if (batters.length === 0) {
              doc
                .rect(pageMargin, currY, contentWidth, 20)
                .fillAndStroke('#FFFFFF', '#E2E8F0');
              doc
                .fillColor('#64748B')
                .fontSize(8.5)
                .font('Helvetica-Oblique')
                .text('No individual batting entries recorded', pageMargin + 10, currY + 6);
              currY += 20;
            } else {
              batters.forEach((row, rIdx) => {
                const bg = rIdx % 2 === 0 ? '#FFFFFF' : '#F8FAFC';
                doc.rect(pageMargin, currY, contentWidth, 18).fillAndStroke(bg, '#E2E8F0');

                const name = row.playerName || row.playerId?.name || 'Batsman';
                const status = (row.batting?.outStatus || 'not_out').replace(/_/g, ' ');
                const runs = row.batting?.runs ?? 0;
                const balls = row.batting?.balls ?? 0;
                const fours = row.batting?.fours ?? 0;
                const sixes = row.batting?.sixes ?? 0;
                const sr = balls > 0 ? ((runs / balls) * 100).toFixed(1) : '-';

                doc.fillColor('#0F172A').fontSize(8.5).font('Helvetica-Bold');
                doc.text(name, pageMargin + 6, currY + 5, { width: 140, ellipsis: true });

                doc.fillColor('#64748B').fontSize(8).font('Helvetica');
                doc.text(status, pageMargin + 150, currY + 5, { width: 150, ellipsis: true });

                doc.fillColor('#0284C7').fontSize(8.5).font('Helvetica-Bold');
                doc.text(String(runs), pageMargin + 305, currY + 5, { width: 40, align: 'right' });

                doc.fillColor('#475569').fontSize(8).font('Helvetica');
                doc.text(String(balls), pageMargin + 350, currY + 5, { width: 40, align: 'right' });
                doc.text(String(fours), pageMargin + 395, currY + 5, { width: 30, align: 'right' });
                doc.text(String(sixes), pageMargin + 430, currY + 5, { width: 30, align: 'right' });
                doc.text(String(sr), pageMargin + 465, currY + 5, { width: 50, align: 'right' });

                currY += 18;
              });
            }

            // Total Bar
            doc.rect(pageMargin, currY, contentWidth, 18).fillAndStroke('#E2E8F0', '#CBD5E1');
            doc.fillColor('#0F172A').fontSize(8.5).font('Helvetica-Bold');
            doc.text('TOTAL', pageMargin + 6, currY + 5);
            doc.text(
              `${scoreObj?.runs ?? '-'} / ${scoreObj?.wickets ?? '-'} (${scoreObj?.overs ?? '-'} Overs)`,
              pageMargin,
              currY + 5,
              { width: contentWidth - 8, align: 'right' }
            );

            doc.y = currY + 26;
          };

          // Helper: Draw Bowling Table
          const drawBowlingTable = (teamName: string, bowlers: any[]) => {
            ensureSpace(45 + bowlers.length * 18);

            // Subheader
            doc
              .fillColor('#0F172A')
              .fontSize(11)
              .font('Helvetica-Bold')
              .text(`${teamName.toUpperCase()} BOWLING INNINGS`, pageMargin, doc.y);
            doc.y += 4;

            const tableY = doc.y;
            // Table Header Bar
            doc
              .rect(pageMargin, tableY, contentWidth, 18)
              .fill('#1E293B');

            doc.fillColor('#FFFFFF').fontSize(8).font('Helvetica-Bold');
            doc.text('BOWLER', pageMargin + 6, tableY + 5, { width: 170 });
            doc.text('OVERS', pageMargin + 180, tableY + 5, { width: 60, align: 'right' });
            doc.text('MAIDENS', pageMargin + 245, tableY + 5, { width: 60, align: 'right' });
            doc.text('RUNS', pageMargin + 310, tableY + 5, { width: 60, align: 'right' });
            doc.text('WICKETS', pageMargin + 375, tableY + 5, { width: 65, align: 'right' });
            doc.text('ECONOMY', pageMargin + 445, tableY + 5, { width: 70, align: 'right' });

            let currY = tableY + 18;

            if (bowlers.length === 0) {
              doc
                .rect(pageMargin, currY, contentWidth, 20)
                .fillAndStroke('#FFFFFF', '#E2E8F0');
              doc
                .fillColor('#64748B')
                .fontSize(8.5)
                .font('Helvetica-Oblique')
                .text('No individual bowling entries recorded', pageMargin + 10, currY + 6);
              currY += 20;
            } else {
              bowlers.forEach((row, rIdx) => {
                const bg = rIdx % 2 === 0 ? '#FFFFFF' : '#F8FAFC';
                doc.rect(pageMargin, currY, contentWidth, 18).fillAndStroke(bg, '#E2E8F0');

                const name = row.playerName || row.playerId?.name || 'Bowler';
                const overs = row.bowling?.overs ?? 0;
                const maidens = row.bowling?.maidens ?? 0;
                const runs = row.bowling?.runsConceded ?? row.bowling?.runs ?? 0;
                const wkts = row.bowling?.wickets ?? 0;
                const econ = overs > 0 ? (runs / overs).toFixed(2) : '-';

                doc.fillColor('#0F172A').fontSize(8.5).font('Helvetica-Bold');
                doc.text(name, pageMargin + 6, currY + 5, { width: 170, ellipsis: true });

                doc.fillColor('#475569').fontSize(8).font('Helvetica');
                doc.text(String(overs), pageMargin + 180, currY + 5, { width: 60, align: 'right' });
                doc.text(String(maidens), pageMargin + 245, currY + 5, { width: 60, align: 'right' });
                doc.text(String(runs), pageMargin + 310, currY + 5, { width: 60, align: 'right' });

                doc.fillColor('#059669').fontSize(8.5).font('Helvetica-Bold');
                doc.text(String(wkts), pageMargin + 375, currY + 5, { width: 65, align: 'right' });

                doc.fillColor('#475569').fontSize(8).font('Helvetica');
                doc.text(String(econ), pageMargin + 445, currY + 5, { width: 70, align: 'right' });

                currY += 18;
              });
            }

            doc.y = currY + 16;
          };

          // Render Innings 1
          drawBattingTable(teamAName, teamABat, match.teamAScore);
          drawBowlingTable(teamBName, teamBBowl);

          // Render Innings 2
          drawBattingTable(teamBName, teamBBat, match.teamBScore);
          drawBowlingTable(teamAName, teamABowl);

          // Match Footer Rule
          doc.strokeColor('#E2E8F0').lineWidth(1).moveTo(pageMargin, doc.y).lineTo(pageMargin + contentWidth, doc.y).stroke();
          doc.y += 14;
        });

        // Add page numbers
        const pageRange = doc.bufferedPageRange();
        for (let i = 0; i < pageRange.count; i++) {
          doc.switchToPage(i);
          doc
            .fontSize(7.5)
            .fillColor('#94A3B8')
            .font('Helvetica')
            .text(
              `CricStats Pro • Match Scorecard Report • Page ${i + 1} of ${pageRange.count}`,
              pageMargin,
              doc.page.height - 24,
              { align: 'center', width: contentWidth }
            );
        }

        doc.end();
      } catch (err) {
        reject(err);
      }
    });
  }

  public static async generateIplSeasonReportPdf(reportData: {
    tournamentName?: string;
    pointsTable: any[];
    matches: any[];
    leaders: {
      orangeCap?: any[];
      purpleCap?: any[];
      mvps?: any[];
    };
    cskH2H?: any[];
    cskPlayers?: any[];
  }): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      try {
        const doc = new PDFDocument({
          size: 'A4',
          margin: 36,
          bufferPages: true,
          info: {
            Title: 'CricStats Pro - IPL Season Report',
            Author: 'CricStats Pro',
            Subject: 'IPL Standings, Leaders, CSK Squad & Match Results',
          },
        });

        const buffers: Buffer[] = [];
        doc.on('data', (chunk) => buffers.push(chunk));
        doc.on('end', () => resolve(Buffer.concat(buffers)));
        doc.on('error', (err) => reject(err));

        const pageMargin = 36;
        const contentWidth = doc.page.width - pageMargin * 2;
        const seasonTitle = reportData.tournamentName || 'ALL IPL SEASON';

        const ensureSpace = (needed: number) => {
          if (doc.y + needed > doc.page.height - 50) {
            doc.addPage();
            doc.y = 42;
          }
        };

        const drawSectionHeading = (title: string, accent = '#0284C7') => {
          ensureSpace(40);
          const y = doc.y;
          doc.rect(pageMargin, y, 4, 14).fill(accent);
          doc.fillColor('#0F172A').fontSize(11).font('Helvetica-Bold').text(title, pageMargin + 10, y + 1);
          doc.y = y + 22;
        };

        // Cover Header
        doc.rect(pageMargin, doc.y, contentWidth, 58).fill('#0F172A');
        doc
          .fillColor('#F59E0B')
          .fontSize(15)
          .font('Helvetica-Bold')
          .text('CRICSTATS PRO • IPL SEASON REPORT', pageMargin + 14, 48, { characterSpacing: 0.8 });
        doc
          .fillColor('#94A3B8')
          .fontSize(9.5)
          .font('Helvetica')
          .text(
            `${seasonTitle.toUpperCase()}   |   MATCHES: ${reportData.matches?.length || 0}   |   GENERATED: ${new Date().toLocaleDateString()}`,
            pageMargin + 14,
            70
          );
        doc.y = 112;

        // 1. Points Table
        drawSectionHeading('IPL POINTS TABLE', '#0284C7');
        const ptCols = [
          { label: '#', x: pageMargin + 6, w: 20, align: 'left' as const },
          { label: 'TEAM', x: pageMargin + 28, w: 200, align: 'left' as const },
          { label: 'P', x: pageMargin + 235, w: 34, align: 'right' as const },
          { label: 'W', x: pageMargin + 272, w: 34, align: 'right' as const },
          { label: 'L', x: pageMargin + 309, w: 34, align: 'right' as const },
          { label: 'T', x: pageMargin + 346, w: 30, align: 'right' as const },
          { label: 'NRR', x: pageMargin + 382, w: 72, align: 'right' as const },
          { label: 'PTS', x: pageMargin + 462, w: 50, align: 'right' as const },
        ];
        let cy = doc.y;
        doc.rect(pageMargin, cy, contentWidth, 20).fill('#E2E8F0');
        ptCols.forEach((c) => {
          doc.fillColor('#334155').fontSize(8).font('Helvetica-Bold').text(c.label, c.x, cy + 6, { width: c.w, align: c.align });
        });
        cy += 20;

        (reportData.pointsTable || []).forEach((row: any, idx: number) => {
          ensureSpace(22);
          if (doc.y < cy - 50) cy = doc.y;
          const isCsk = row.team?.teamId === 'IPL_CSK';
          const bg = isCsk ? '#FEF3C7' : idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC';
          doc.rect(pageMargin, cy, contentWidth, 19).fill(bg);
          if (idx === 3) {
            doc.strokeColor('#10B981').lineWidth(1).moveTo(pageMargin, cy + 19).lineTo(pageMargin + contentWidth, cy + 19).stroke();
          }
          const nrrStr = row.nrr >= 0 ? `+${Number(row.nrr).toFixed(3)}` : Number(row.nrr).toFixed(3);
          const vals = [
            String(idx + 1),
            String(row.team?.name || row.team?.shortName || 'Team'),
            String(row.played ?? 0),
            String(row.won ?? 0),
            String(row.lost ?? 0),
            String(row.tied ?? 0),
            nrrStr,
            String(row.points ?? 0),
          ];
          vals.forEach((v, cIdx) => {
            doc
              .fillColor(cIdx === 7 ? '#0284C7' : '#0F172A')
              .fontSize(8.5)
              .font(isCsk || cIdx === 7 ? 'Helvetica-Bold' : 'Helvetica')
              .text(v, ptCols[cIdx].x, cy + 5, { width: ptCols[cIdx].w, align: ptCols[cIdx].align });
          });
          cy += 19;
        });
        doc.y = cy + 16;

        // 2. Orange Cap & Purple Cap Leaders
        const orangeCap = reportData.leaders?.orangeCap || [];
        const purpleCap = reportData.leaders?.purpleCap || [];

        if (orangeCap.length > 0) {
          drawSectionHeading('ORANGE CAP LEADERS (MOST RUNS)', '#EA580C');
          let oy = doc.y;
          doc.rect(pageMargin, oy, contentWidth, 18).fill('#FFEDD5');
          doc.fillColor('#9A3412').fontSize(8).font('Helvetica-Bold')
            .text('#', pageMargin + 6, oy + 5)
            .text('BATTER', pageMargin + 28, oy + 5)
            .text('TEAM', pageMargin + 210, oy + 5)
            .text('M', pageMargin + 290, oy + 5, { width: 32, align: 'right' })
            .text('RUNS', pageMargin + 335, oy + 5, { width: 45, align: 'right' })
            .text('SR', pageMargin + 390, oy + 5, { width: 48, align: 'right' })
            .text('4s/6s', pageMargin + 448, oy + 5, { width: 64, align: 'right' });
          oy += 18;
          orangeCap.slice(0, 8).forEach((p: any, idx: number) => {
            ensureSpace(20);
            if (doc.y < oy - 50) oy = doc.y;
            doc.rect(pageMargin, oy, contentWidth, 18).fill(idx % 2 === 0 ? '#FFFFFF' : '#FFF7ED');
            doc.fillColor('#0F172A').fontSize(8.5).font('Helvetica-Bold').text(String(idx + 1), pageMargin + 6, oy + 5);
            doc.font('Helvetica').text(p.name || 'Player', pageMargin + 28, oy + 5, { width: 175 });
            doc.text(p.teamShortName || '-', pageMargin + 210, oy + 5, { width: 70 });
            doc.text(String(p.matches ?? 0), pageMargin + 290, oy + 5, { width: 32, align: 'right' });
            doc.font('Helvetica-Bold').text(String(p.runs ?? 0), pageMargin + 335, oy + 5, { width: 45, align: 'right' });
            doc.font('Helvetica').text(String(p.strikeRate ?? 0), pageMargin + 390, oy + 5, { width: 48, align: 'right' });
            doc.text(`${p.fours ?? 0}/${p.sixes ?? 0}`, pageMargin + 448, oy + 5, { width: 64, align: 'right' });
            oy += 18;
          });
          doc.y = oy + 14;
        }

        if (purpleCap.length > 0) {
          drawSectionHeading('PURPLE CAP LEADERS (MOST WICKETS)', '#7C3AED');
          let py = doc.y;
          doc.rect(pageMargin, py, contentWidth, 18).fill('#F3E8FF');
          doc.fillColor('#5B21B6').fontSize(8).font('Helvetica-Bold')
            .text('#', pageMargin + 6, py + 5)
            .text('BOWLER', pageMargin + 28, py + 5)
            .text('TEAM', pageMargin + 210, py + 5)
            .text('M', pageMargin + 290, py + 5, { width: 32, align: 'right' })
            .text('WKTS', pageMargin + 335, py + 5, { width: 45, align: 'right' })
            .text('ECON', pageMargin + 390, py + 5, { width: 48, align: 'right' })
            .text('BEST', pageMargin + 448, py + 5, { width: 64, align: 'right' });
          py += 18;
          purpleCap.slice(0, 8).forEach((p: any, idx: number) => {
            ensureSpace(20);
            if (doc.y < py - 50) py = doc.y;
            doc.rect(pageMargin, py, contentWidth, 18).fill(idx % 2 === 0 ? '#FFFFFF' : '#FAF5FF');
            doc.fillColor('#0F172A').fontSize(8.5).font('Helvetica-Bold').text(String(idx + 1), pageMargin + 6, py + 5);
            doc.font('Helvetica').text(p.name || 'Bowler', pageMargin + 28, py + 5, { width: 175 });
            doc.text(p.teamShortName || '-', pageMargin + 210, py + 5, { width: 70 });
            doc.text(String(p.matches ?? 0), pageMargin + 290, py + 5, { width: 32, align: 'right' });
            doc.font('Helvetica-Bold').text(String(p.wickets ?? 0), pageMargin + 335, py + 5, { width: 45, align: 'right' });
            doc.font('Helvetica').text(String(p.economy ?? 0), pageMargin + 390, py + 5, { width: 48, align: 'right' });
            doc.text(p.bestFigures || '-', pageMargin + 448, py + 5, { width: 64, align: 'right' });
            py += 18;
          });
          doc.y = py + 14;
        }

        // 3. CSK Squad Stats
        if (reportData.cskPlayers && reportData.cskPlayers.length > 0) {
          drawSectionHeading('CHENNAI SUPER KINGS (MY TEAM) SQUAD STATS', '#D97706');
          let sy = doc.y;
          doc.rect(pageMargin, sy, contentWidth, 18).fill('#FEF3C7');
          doc.fillColor('#92400E').fontSize(8).font('Helvetica-Bold')
            .text('PLAYER', pageMargin + 8, sy + 5)
            .text('M', pageMargin + 210, sy + 5, { width: 30, align: 'right' })
            .text('RUNS', pageMargin + 250, sy + 5, { width: 45, align: 'right' })
            .text('SR', pageMargin + 305, sy + 5, { width: 45, align: 'right' })
            .text('WKTS', pageMargin + 360, sy + 5, { width: 45, align: 'right' })
            .text('ECON', pageMargin + 415, sy + 5, { width: 45, align: 'right' })
            .text('C/ST', pageMargin + 468, sy + 5, { width: 44, align: 'right' });
          sy += 18;
          reportData.cskPlayers.forEach((p: any, idx: number) => {
            ensureSpace(20);
            if (doc.y < sy - 50) sy = doc.y;
            doc.rect(pageMargin, sy, contentWidth, 18).fill(idx % 2 === 0 ? '#FFFFFF' : '#FFFBEB');
            doc.fillColor('#0F172A').fontSize(8.5).font('Helvetica-Bold')
              .text(p.fullName || p.name || 'Player', pageMargin + 8, sy + 5, { width: 195 });
            doc.font('Helvetica')
              .text(String(p.matches ?? 0), pageMargin + 210, sy + 5, { width: 30, align: 'right' })
              .text(String(p.batting?.runs ?? 0), pageMargin + 250, sy + 5, { width: 45, align: 'right' })
              .text(String(p.batting?.strikeRate ?? 0), pageMargin + 305, sy + 5, { width: 45, align: 'right' })
              .text(String(p.bowling?.wickets ?? 0), pageMargin + 360, sy + 5, { width: 45, align: 'right' })
              .text(String(p.bowling?.economy ?? 0), pageMargin + 415, sy + 5, { width: 45, align: 'right' })
              .text(`${p.fielding?.catches ?? 0}/${p.fielding?.stumpings ?? 0}`, pageMargin + 468, sy + 5, { width: 44, align: 'right' });
            sy += 18;
          });
          doc.y = sy + 14;
        }

        // 4. CSK Head-to-Head
        if (reportData.cskH2H && reportData.cskH2H.length > 0) {
          drawSectionHeading('CSK HEAD-TO-HEAD VS ALL IPL TEAMS', '#0F766E');
          let hy = doc.y;
          doc.rect(pageMargin, hy, contentWidth, 18).fill('#CCFBF1');
          doc.fillColor('#115E59').fontSize(8).font('Helvetica-Bold')
            .text('OPPONENT', pageMargin + 8, hy + 5)
            .text('P', pageMargin + 230, hy + 5, { width: 35, align: 'right' })
            .text('W', pageMargin + 275, hy + 5, { width: 35, align: 'right' })
            .text('L', pageMargin + 320, hy + 5, { width: 35, align: 'right' })
            .text('WIN %', pageMargin + 370, hy + 5, { width: 55, align: 'right' })
            .text('CSK BEST', pageMargin + 435, hy + 5, { width: 78, align: 'right' });
          hy += 18;
          reportData.cskH2H.forEach((h: any, idx: number) => {
            ensureSpace(20);
            if (doc.y < hy - 50) hy = doc.y;
            doc.rect(pageMargin, hy, contentWidth, 18).fill(idx % 2 === 0 ? '#FFFFFF' : '#F0FDFA');
            doc.fillColor('#0F172A').fontSize(8.5).font('Helvetica-Bold')
              .text(h.opponent?.name || 'Team', pageMargin + 8, hy + 5, { width: 215 });
            doc.font('Helvetica')
              .text(String(h.played ?? 0), pageMargin + 230, hy + 5, { width: 35, align: 'right' })
              .text(String(h.won ?? 0), pageMargin + 275, hy + 5, { width: 35, align: 'right' })
              .text(String(h.lost ?? 0), pageMargin + 320, hy + 5, { width: 35, align: 'right' })
              .text(`${h.winRate ?? 0}%`, pageMargin + 370, hy + 5, { width: 55, align: 'right' })
              .text(String(h.cskHighest ?? '-'), pageMargin + 435, hy + 5, { width: 78, align: 'right' });
            hy += 18;
          });
          doc.y = hy + 14;
        }

        // 5. Match Results Summary
        if (reportData.matches && reportData.matches.length > 0) {
          drawSectionHeading('IPL MATCHES SUMMARY', '#334155');
          reportData.matches.slice(0, 40).forEach((m: any) => {
            ensureSpace(28);
            const tA = m.teamA?.shortName || m.teamA?.name || 'Team A';
            const tB = m.teamB?.shortName || m.teamB?.name || 'Team B';
            const sA = `${m.teamAScore?.runs ?? 0}/${m.teamAScore?.wickets ?? 0} (${m.teamAScore?.overs ?? 0})`;
            const sB = `${m.teamBScore?.runs ?? 0}/${m.teamBScore?.wickets ?? 0} (${m.teamBScore?.overs ?? 0})`;
            const dt = m.date ? new Date(m.date).toLocaleDateString(undefined, { dateStyle: 'short' }) : '';
            doc.fillColor('#0F172A').fontSize(8.5).font('Helvetica-Bold')
              .text(`${dt ? `[${dt}] ` : ''}${tA} ${sA}  vs  ${tB} ${sB}`, pageMargin + 6, doc.y);
            if (m.result) {
              doc.fillColor('#0284C7').fontSize(8).font('Helvetica').text(`   Result: ${m.result}`, pageMargin + 6, doc.y + 1);
            }
            doc.y += 4;
          });
        }

        const pageRange = doc.bufferedPageRange();
        for (let i = 0; i < pageRange.count; i++) {
          doc.switchToPage(i);
          doc
            .fontSize(7.5)
            .fillColor('#94A3B8')
            .font('Helvetica')
            .text(
              `CricStats Pro • IPL Season Report • Page ${i + 1} of ${pageRange.count}`,
              pageMargin,
              doc.page.height - 24,
              { align: 'center', width: contentWidth }
            );
        }

        doc.end();
      } catch (err) {
        reject(err);
      }
    });
  }
}

export default PdfExportHelper;

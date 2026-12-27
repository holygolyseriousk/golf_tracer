// CHANG Golf Shot Tracker Pro v7.5 — SG Engine, Environment Grade, Stats, Round & Precision Analytics
    window.sgBenchmark = localStorage.getItem('vibe_golf_sg_benchmark') || 'single';
    if (!SG_BENCHMARKS[window.sgBenchmark]) window.sgBenchmark = 'single';

    function interpolateSGTable(table, dist) {
        if (!table || table.length === 0) return 0;
        if (dist <= table[0][0]) return table[0][1];
        const lastIdx = table.length - 1;
        if (dist >= table[lastIdx][0]) {
            const [x1, y1] = table[lastIdx - 1];
            const [x2, y2] = table[lastIdx];
            const slope = (y2 - y1) / (x2 - x1);
            return y2 + slope * (dist - x2);
        }
        for (let i = 0; i < lastIdx; i++) {
            const [x1, y1] = table[i];
            const [x2, y2] = table[i + 1];
            if (dist >= x1 && dist <= x2) {
                const ratio = (dist - x1) / (x2 - x1);
                return y1 + ratio * (y2 - y1);
            }
        }
        return table[lastIdx][1];
    }

    function normalizeSGLie(shot, isFirstShot) {
        if (!shot) return 'FW';
        const l = String(shot.landing || '').trim();
        const c = shot.club;
        if (isHoleIn(c) || isConcede(c)) return 'GR';
        if (isGreen(l)) return 'GR';
        if (isTrouble(l) || shot.undulation === '트러블') return 'TR';
        if (isBunker(l) || l.includes('벙커')) return 'BK';
        if (isRough(l) || l === 'RF' || l.includes('러프')) return 'RH';
        if (isTee(l) || l === '티박스' || isFirstShot) return 'TEE';
        if (isFairway(l)) return 'FW';
        if (isPutter(c)) return 'GR';
        return 'FW';
    }

    function getExpectedStrokes(dist, lie, benchmarkKey) {
        const d = parseFloat(dist) || 0;
        if (d <= 0) return 0;
        const bKey = SG_BENCHMARKS[benchmarkKey] ? benchmarkKey : (window.sgBenchmark || 'single');
        const tableSet = SG_BENCHMARKS[bKey];
        let targetLie = lie || 'FW';
        if (targetLie === 'TR') {
            return interpolateSGTable(tableSet.RH, d) + 0.38;
        }
        if (targetLie === 'TEE' && d < 80) targetLie = 'FW';
        const table = tableSet[targetLie] || tableSet.FW;
        return interpolateSGTable(table, d);
    }

    // 단일 샷 기준 정통 SG 계산 (차트 & 클럽별 상세 모달 공통 사용)
    function evaluateShotSGAt(validShots, idx, benchmarkKey) {
        const s = validShots[idx];
        if (!s || s.isMulligan) return { cat: 'Unknown', sg: 0, counted: false };
        if (isHoleIn(s.club) || isPenalty(s.club) || isSpecialTee(s.club)) {
            return { cat: 'System', sg: 0, counted: false };
        }

        const bKey = SG_BENCHMARKS[benchmarkKey] ? benchmarkKey : (window.sgBenchmark || 'single');
        const isPuttOrOk = isPutter(s.club) || isConcede(s.club);
        const cat = isPuttOrOk ? 'Putter' : categorizeClub(s.club);
        if (!['Driver', 'WoodLong', 'MidShort', 'Wedge', 'Putter'].includes(cat)) {
            return { cat: 'Unknown', sg: 0, counted: false };
        }

        const startDist = isConcede(s.club) ? (parseFloat(s.distance) || 1.0) : (parseFloat(s.distance) || 0);
        const startLie = isConcede(s.club) ? 'GR' : normalizeSGLie(s, idx === 0);
        const startExp = getExpectedStrokes(startDist, startLie, bKey);

        // 컨시드(OK)는 해당 위치에서 1타로 홀아웃 처리
        if (isConcede(s.club)) {
            return { cat: 'Putter', sg: startExp - 1.0, counted: true };
        }

        // 바로 뒤따르는 벌타(PEN) 및 특설티(S.T)를 현재 샷의 벌타로 합산하고 다음 정상 샷을 탐색
        let penStrokes = 0;
        let k = idx + 1;
        while (k < validShots.length && (isPenalty(validShots[k].club) || isSpecialTee(validShots[k].club))) {
            penStrokes++;
            k++;
        }

        const nextReal = k < validShots.length ? validShots[k] : null;
        let endExp = 0;
        if (nextReal && !isHoleIn(nextReal.club)) {
            const endDist = isConcede(nextReal.club) ? (parseFloat(nextReal.distance) || 1.0) : (parseFloat(nextReal.distance) || 0);
            const endLie = isConcede(nextReal.club) ? 'GR' : normalizeSGLie(nextReal, false);
            endExp = getExpectedStrokes(endDist, endLie, bKey);
        }

        const shotSG = startExp - endExp - (1 + penStrokes);
        return { cat: cat, sg: shotSG, counted: true };
    }

    function calculateHoleSG(shots, par, benchmarkKey) {
        let sg = { Driver: 0, WoodLong: 0, MidShort: 0, Wedge: 0, Putter: 0 };
        let used = { Driver: 0, WoodLong: 0, MidShort: 0, Wedge: 0, Putter: 0 };
        if (!shots || shots.length === 0) return { sg, used };

        const bKey = SG_BENCHMARKS[benchmarkKey] ? benchmarkKey : (window.sgBenchmark || 'single');
        const validShots = shots.filter(s => !s.isMulligan);

        for (let i = 0; i < validShots.length; i++) {
            const res = evaluateShotSGAt(validShots, i, bKey);
            if (res.counted && sg[res.cat] !== undefined) {
                sg[res.cat] += res.sg;
                used[res.cat]++;
            }
        }
        return { sg, used };
    }

    window.syncSGBenchmarkSelectors = function() {
        const bKey = window.sgBenchmark || 'single';
        const s1 = document.getElementById('stats-sg-benchmark');
        const s2 = document.getElementById('round-sg-benchmark');
        if (s1) s1.value = bKey;
        if (s2) s2.value = bKey;
    };

    window.changeSGBenchmark = function(val) {
        if (!SG_BENCHMARKS[val]) return;
        window.sgBenchmark = val;
        localStorage.setItem('vibe_golf_sg_benchmark', val);
        syncSGBenchmarkSelectors();

        // 현재 열려있는 탭 및 모달 즉시 갱신
        if (document.getElementById('tab-precision') && !document.getElementById('tab-precision').classList.contains('hidden')) {
            renderPrecisionDashboard();
        }
        if (!document.getElementById('tab-statistics').classList.contains('hidden')) {
            renderStatisticsDashboard();
        }
        if (window.currentAnalysisRound && !document.getElementById('tab-analysis').classList.contains('hidden')) {
            refreshRoundSGSection(window.currentAnalysisRound);
            const detailLayer = document.getElementById('club-analysis-detail-layer');
            if (detailLayer && !detailLayer.classList.contains('hidden')) {
                openClubAnalysisModal(true);
            }
        }
    };

    function refreshRoundSGSection(round) {
        if (!round) return;
        let roundSG = { Driver: 0, WoodLong: 0, MidShort: 0, Wedge: 0, Putter: 0 };
        let roundSGUsed = { Driver: 0, WoodLong: 0, MidShort: 0, Wedge: 0, Putter: 0 };
        for (let h = 1; h <= 18; h++) {
            if (!round.scores[h] || round.scores[h] === 0) continue;
            const shots = round.shotDetails ? round.shotDetails[h] : null;
            if (shots && shots.length > 0) {
                const hSGRes = calculateHoleSG(shots, round.pars[h], window.sgBenchmark);
                for (let k in roundSG) {
                    roundSG[k] += hSGRes.sg[k];
                    roundSGUsed[k] += hSGRes.used[k];
                }
            }
        }
        renderSGChart('round-sg-chart', roundSG, roundSGUsed, 'round-sg-total-note', false);
    }

    function renderSGChart(canvasId, sgData, usedData, totalNoteId, isRoundAvg) {
        const ctx = document.getElementById(canvasId).getContext('2d');
        if(myCharts[canvasId]) myCharts[canvasId].destroy();

        const keys = ['Driver', 'WoodLong', 'MidShort', 'Wedge', 'Putter'];
        const labels = ['드라이버', '우드/롱아', '미들/숏아', '웨지', '퍼터'];
        const usedCounts = keys.map(k => (usedData && typeof usedData[k] === 'number') ? usedData[k] : null);
        const data = keys.map((k, idx) => {
            if (usedCounts[idx] === 0) return 0;
            return parseFloat((sgData[k] || 0).toFixed(2));
        });

        const minVal = Math.min(...data, 0);
        const maxVal = Math.max(...data, 0);
        const axisMin = Math.min(-2, Math.floor((minVal * 1.35) * 2) / 2);
        const axisMax = Math.max(2, Math.ceil((maxVal * 1.35) * 2) / 2);

        if (totalNoteId) {
            const noteEl = document.getElementById(totalNoteId);
            if (noteEl) {
                const totalSG = data.reduce((sum, v) => sum + v, 0);
                const bLabel = (SG_BENCHMARKS[window.sgBenchmark] || SG_BENCHMARKS.single).label;
                const sign = totalSG > 0 ? '+' : '';
                const colorCls = totalSG > 0 ? 'text-red-600' : (totalSG < 0 ? 'text-blue-600' : 'text-gray-600');
                const suffix = isRoundAvg ? '라운드 평균 합계' : '이번 라운드 합계';
                noteEl.innerHTML = `${bLabel} 대비 ${suffix}: <span class="${colorCls} font-black">${sign}${totalSG.toFixed(2)}타</span>`;
            }
        }

        myCharts[canvasId] = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: labels,
                datasets: [{
                    label: '타수 득실(SG)', data: data,
                    backgroundColor: data.map((v, i) => {
                        if (usedCounts[i] === 0 || v === 0) return 'rgba(156, 163, 175, 0.5)';
                        return v > 0 ? 'rgba(239, 68, 68, 0.7)' : 'rgba(59, 130, 246, 0.7)';
                    }),
                    borderColor: data.map((v, i) => {
                        if (usedCounts[i] === 0 || v === 0) return '#9ca3af';
                        return v > 0 ? '#ef4444' : '#3b82f6';
                    }),
                    borderWidth: 1, borderRadius: 4
                }]
            },
            options: {
                indexAxis: 'y', responsive: true, maintainAspectRatio: false,
                layout: { padding: { left: 16, right: 38 } },
                plugins: { legend: { display: false }, tooltip: { enabled: false }, customDataLabels: { display: true } },
                scales: {
                    x: { grid: { color: '#e5e7eb', drawBorder: false }, ticks: { font: {size: 10, weight: 'bold'}, color: '#9ca3af' }, suggestedMin: axisMin, suggestedMax: axisMax },
                    y: { grid: { display: false }, ticks: { font: {size: 10, weight: 'bold'}, color: '#4b5563' } }
                }
            },
            plugins: [{
                id: 'sgDataLabels',
                afterDatasetsDraw(chart) {
                    const ctx = chart.ctx;
                    chart.data.datasets[0].data.forEach((val, i) => {
                        const meta = chart.getDatasetMeta(0).data[i];
                        ctx.font = 'bold 10px sans-serif';
                        ctx.textBaseline = 'middle';
                        if (usedCounts[i] === 0) {
                            ctx.fillStyle = '#9ca3af';
                            ctx.textAlign = 'left';
                            ctx.fillText('미사용', meta.x + 6, meta.y);
                        } else if (val === 0) {
                            ctx.fillStyle = '#6b7280';
                            ctx.textAlign = 'left';
                            ctx.fillText('0.00타', meta.x + 6, meta.y);
                        } else if (val > 0) {
                            ctx.fillStyle = '#dc2626';
                            ctx.textAlign = 'left';
                            ctx.fillText('+' + val.toFixed(2) + '타', meta.x + 4, meta.y);
                        } else {
                            ctx.fillStyle = '#2563eb';
                            ctx.textAlign = 'right';
                            ctx.fillText(val.toFixed(2) + '타', meta.x - 4, meta.y);
                        }
                    });
                }
            }]
        });
    }


    function inferSeasonCondFromDate(dateStr) {
        if (!dateStr || typeof dateStr !== 'string' || dateStr.length < 7) return 'normal';
        const m = parseInt(dateStr.substring(5, 7), 10);
        if (m === 12 || m === 1 || m === 2) return 'winter';
        if (m === 3 || m === 11) return 'firm';
        return 'normal';
    }

    window.autoUpdateSeasonFromDate = function() {
        const dateEl = document.getElementById('round-date');
        const seasonEl = document.getElementById('round-season-cond');
        if (dateEl && seasonEl) {
            seasonEl.value = inferSeasonCondFromDate(dateEl.value);
        }
    };

    function getRoundEnvironment(round) {
        const tee = (round && round.tee && TEE_LABEL_MAP[round.tee]) ? round.tee : 'White';
        const wind = (round && ['없음', '약함', '중간', '강함'].includes(round.wind)) ? round.wind : '없음';
        const greenSpeed = (round && GREEN_SPEED_MAP[round.greenSpeed]) ? round.greenSpeed : '보통';
        const seasonCond = (round && SEASON_LABEL_MAP[round.seasonCond]) ? round.seasonCond : inferSeasonCondFromDate(round ? round.date : '');
        const weather = (round && round.weather && typeof round.weather === 'object') ? round.weather : null;
        return { tee, wind, greenSpeed, seasonCond, weather };
    }


    function lookupCourseGreenDiffsForRound(round) {
        if (!round || !round.courseName || typeof customGolfCourseMap !== 'object' || !customGolfCourseMap) return null;
        let foundCourse = null;
        for (const courses of Object.values(customGolfCourseMap)) {
            const match = (courses || []).find(c => c.name === round.courseName);
            if (match) { foundCourse = match; break; }
        }
        if (!foundCourse || !foundCourse.courses) return null;
        const fSub = foundCourse.courses.find(c => typeof c === 'object' && c.name === round.courseFront);
        const bSub = foundCourse.courses.find(c => typeof c === 'object' && c.name === round.courseBack);
        if ((!fSub || !fSub.greenDiffs) && (!bSub || !bSub.greenDiffs)) return null;
        const map = {};
        const fArr = (fSub && fSub.greenDiffs) ? fSub.greenDiffs : Array(9).fill('보통');
        const bArr = (bSub && bSub.greenDiffs) ? bSub.greenDiffs : Array(9).fill('보통');
        for (let i = 0; i < 9; i++) {
            map[i + 1] = fArr[i] || '보통';
            map[i + 10] = bArr[i] || '보통';
        }
        return map;
    }

    function calculateCourseTerrain(round) {
        let weightedElevSum = 0, absElevSum = 0, elevHoles = 0;
        let doglegCount = 0, layoutHoles = 0;
        let distSum = 0, distHoles = 0;
        let hardGreenCount = 0, greenDiffHoles = 0;

        const hasSavedHoleDiffs = round && round.holeGreenDiffs && Object.keys(round.holeGreenDiffs).length > 0;
        const fallbackCourseDiffs = hasSavedHoleDiffs ? null : lookupCourseGreenDiffsForRound(round);

        for (let h = 1; h <= 18; h++) {
            if (!round.scores || !round.scores[h] || round.scores[h] === 0) continue;

            if (round.holeElevations && round.holeElevations[h] !== undefined) {
                const e = parseFloat(round.holeElevations[h]) || 0;
                absElevSum += Math.abs(e);
                weightedElevSum += (e > 0 ? e * 1.2 : Math.abs(e) * 0.8);
                elevHoles++;
            }
            if (round.holeLayouts && round.holeLayouts[h]) {
                const lay = round.holeLayouts[h];
                layoutHoles++;
                if (lay === '좌도그렉' || lay === '우도그렉' || lay === 'S자코스') doglegCount++;
            }
            if (round.holeDistances && round.holeDistances[h]) {
                const d = parseFloat(round.holeDistances[h]) || 0;
                if (d > 0) { distSum += d; distHoles++; }
            }

            greenDiffHoles++;
            let hGreenDiff = '보통';
            if (hasSavedHoleDiffs && round.holeGreenDiffs[h]) {
                hGreenDiff = round.holeGreenDiffs[h];
            } else if (fallbackCourseDiffs && fallbackCourseDiffs[h]) {
                hGreenDiff = fallbackCourseDiffs[h];
            } else if (round.greenDiff === '어려움') {
                // v4.4 단일 필드 하위 호환
                hGreenDiff = '어려움';
            }
            if (hGreenDiff === '어려움') hardGreenCount++;
        }

        const weightedAbsElev = elevHoles > 0 ? (weightedElevSum / elevHoles) : 0;
        const avgAbsElev = elevHoles > 0 ? (absElevSum / elevHoles) : 0;
        const doglegRate = layoutHoles > 0 ? (doglegCount / layoutHoles) : 0;
        const dist18 = distHoles > 0 ? (distSum / distHoles) * 18 : (parseFloat(round.totalDistance) || 5800);
        const hardGreenRate = greenDiffHoles > 0 ? (hardGreenCount / greenDiffHoles) : 0;

        const elevFactor = Math.min(0.30, (weightedAbsElev / 15.0) * 0.25);
        const doglegFactor = Math.min(0.25, (doglegRate / 0.50) * 0.20);
        const distFactor = Math.min(0.20, (Math.max(0, dist18 - 5900) / 500.0) * 0.20);
        const terrainFactor = Math.min(0.55, elevFactor + doglegFactor + distFactor);
        const courseGreenDiffFactor = hardGreenRate * 0.35;

        return {
            weightedAbsElev, avgAbsElev, doglegCount, layoutHoles, doglegRate, dist18,
            elevFactor, doglegFactor, distFactor, terrainFactor,
            hardGreenCount, greenDiffHoles, hardGreenRate, courseGreenDiffFactor
        };
    }

    // 화이트 티 기준 CR/SR에 대한 타 티박스 자동 보정치

    function normalizeSubCourseCR9(val) {
        const n = parseFloat(val);
        if (!n || isNaN(n) || n <= 0) return null;
        return n >= 55 ? (n / 2) : n;
    }

    function normalizeSubCourseSR(val) {
        const n = parseFloat(val);
        if (!n || isNaN(n) || n < 55 || n > 165) return null;
        return Math.round(n);
    }

    function resolveCourseRatingCombination(courseName, frontName, backName, teeKey, par18Fallback = 72) {
        const tee = (teeKey && TEE_RATING_OFFSET[teeKey]) ? teeKey : 'White';
        let foundCourse = null;
        if (courseName && typeof customGolfCourseMap === 'object' && customGolfCourseMap) {
            for (const courses of Object.values(customGolfCourseMap)) {
                const match = (courses || []).find(c => c.name === courseName);
                if (match) { foundCourse = match; break; }
            }
        }
        const subs = (foundCourse && Array.isArray(foundCourse.courses)) ? foundCourse.courses : [];
        const fSub = subs.find(c => typeof c === 'object' && c.name === frontName);
        const bSub = subs.find(c => typeof c === 'object' && c.name === backName);

        const crF = fSub ? normalizeSubCourseCR9(fSub.courseRating) : null;
        const crB = bSub ? normalizeSubCourseCR9(bSub.courseRating) : null;
        const srF = fSub ? normalizeSubCourseSR(fSub.slopeRating) : null;
        const srB = bSub ? normalizeSubCourseSR(bSub.slopeRating) : null;

        const hasCR = (crF !== null || crB !== null);
        const hasSR = (srF !== null || srB !== null);
        const hasRating = hasCR || hasSR;

        const par18 = par18Fallback > 0 ? par18Fallback : 72;
        const whiteCR = (crF !== null && crB !== null)
            ? (crF + crB)
            : (crF !== null ? crF * 2 : (crB !== null ? crB * 2 : par18));
        const whiteSR = (srF !== null && srB !== null)
            ? Math.round((srF + srB) / 2)
            : (srF !== null ? srF : (srB !== null ? srB : 113));

        const off = TEE_RATING_OFFSET[tee] || TEE_RATING_OFFSET.White;
        const adjCR = Math.round((whiteCR + off.cr) * 10) / 10;
        const adjSR = Math.min(155, Math.max(55, Math.round(whiteSR + off.sr)));

        return {
            hasRating, hasCR, hasSR,
            whiteCR: Math.round(whiteCR * 10) / 10,
            whiteSR,
            adjCR, adjSR,
            par18,
            teeKey: tee,
            teeAdjusted: tee !== 'White'
        };
    }

    function lookupCourseRatingForRound(round) {
        const env = getRoundEnvironment(round);
        let parSum = 0, playedHoles = 0, scoreSum = 0;
        if (round && Array.isArray(round.pars) && Array.isArray(round.scores)) {
            for (let h = 1; h <= 18; h++) {
                if (round.scores[h] > 0) {
                    playedHoles++;
                    scoreSum += round.scores[h];
                    parSum += (round.pars[h] || 4);
                }
            }
        }
        const par18 = playedHoles > 0 ? Math.round((parSum / playedHoles) * 18) : 72;
        const res = resolveCourseRatingCombination(
            round ? round.courseName : '',
            round ? (round.courseFront || 'OUT') : 'OUT',
            round ? (round.courseBack || 'IN') : 'IN',
            env.tee,
            par18
        );
        const totalScore = scoreSum > 0 ? scoreSum : (round ? (parseFloat(round.totalScore) || 0) : 0);
        const score18 = (playedHoles > 0 && playedHoles < 18) ? (totalScore * (18 / playedHoles)) : totalScore;
        const whsDiff = (score18 > 0)
            ? Math.round(((score18 - res.adjCR) * (113 / res.adjSR)) * 10) / 10
            : null;
        return { ...res, playedHoles, score18, whsDiff };
    }

    window.updateRoundRatingPreview = function() {
        const el = document.getElementById('round-rating-preview');
        if (!el) return;
        const courseName = document.getElementById('round-course-name') ? document.getElementById('round-course-name').value : '';
        const frontName = document.getElementById('round-course-front') ? document.getElementById('round-course-front').value : 'OUT';
        const backName = document.getElementById('round-course-back') ? document.getElementById('round-course-back').value : 'IN';
        const teeKey = document.getElementById('round-tee') ? document.getElementById('round-tee').value : 'White';
        const r = resolveCourseRatingCombination(courseName, frontName, backName, teeKey, 72);
        const tInfo = TEE_LABEL_MAP[r.teeKey] || TEE_LABEL_MAP.White;
        if (r.hasRating) {
            const teeNote = r.teeAdjusted ? ` <span class="text-[9px] text-blue-600 font-bold">(${tInfo.icon}${tInfo.short} 보정)</span>` : '';
            el.innerHTML = `<span class="text-slate-600">📐 적용 코스 레이팅</span><span class="text-emerald-700 font-black">CR ${r.adjCR.toFixed(1)} · SR ${r.adjSR}${teeNote}</span>`;
        } else {
            el.innerHTML = `<span class="text-slate-500">📐 적용 코스 레이팅</span><span class="text-slate-400 font-semibold">미입력 (지형 기반 자동 보정)</span>`;
        }
    };

    function calculateEnvironmentAdjustedGrade(stats, round) {
        const env = getRoundEnvironment(round);
        const terrain = calculateCourseTerrain(round);
        const rating = lookupCourseRatingForRound(round);

        // 1) 기본 평점 (기존 고정 기준)
        const baseKiller = Math.max(0, 30 - (stats.dbCount * 3) - (stats.totalPen * 2) - (stats.threePuttHoles * 1));
        const girRate = stats.evalHoles > 0 ? (stats.girHits / stats.evalHoles) : 0;
        const baseGir = Math.min(20, (girRate / 0.50) * 20) + 10;

        let baseScram = 0;
        if (stats.scramblingChances > 0) baseScram = (stats.scramblingSuccess / stats.scramblingChances) * 10;
        else if (stats.girHits === stats.evalHoles && stats.evalHoles > 0) baseScram = 10;
        const baseAppr = stats.totalApprCount > 0 ? Math.max(0, 5 - (stats.avgApprDist / 5)) : 5;
        const basePutt = Math.max(0, 10 - (stats.avg1stPuttRem * 2));
        const baseShort = baseScram + baseAppr + basePutt;

        const firRate = stats.fwChances > 0 ? (stats.fwHits / stats.fwChances) : 1;
        const baseFir = Math.min(10, (firRate / 0.70) * 10);
        const missDirRate = stats.teeShotCount > 0 ? ((stats.sliceCount + stats.hookCount) / stats.teeShotCount) : 0;
        const baseStraight = (1 - missDirRate) * 5;
        const baseLong = baseFir + baseStraight;

        const baseGrade = Math.min(100, Math.max(0, Math.round(baseKiller + baseGir + baseShort + baseLong)));

        // 2) 환경 난이도 계수 산출 (CR/SR 입력 구장은 정적 지형 보정을 대체해 중복 가산 방지 · 쉬운 구장 감점 없음)
        const windShotMap = { '없음': 0.0, '약함': 0.15, '중간': 0.40, '강함': 0.70 };
        const windGreenMap = { '없음': 0.0, '약함': 0.0, '중간': 0.10, '강함': 0.25 };
        const speedFactor = (GREEN_SPEED_MAP[env.greenSpeed] ? GREEN_SPEED_MAP[env.greenSpeed].factor : 0.0);
        const seasonShotMap = { normal: 0.0, firm: 0.05, winter: 0.18 };
        const seasonGreenMap = { normal: 0.0, firm: 0.25, winter: 0.40 };
        const teeShotMap = { Red: 0.0, White: 0.0, Blue: 0.08, Black: 0.15 };

        let shotDiff = 0;
        let greenDiff = 0;
        let ratingShotFactor = 0;
        let ratingGreenFactor = 0;

        if (rating.hasRating) {
            const slopeFactor = Math.max(0, (rating.adjSR - 113) / 45.0);
            const crFactor = Math.max(0, (rating.adjCR - rating.par18) / 8.0);
            ratingShotFactor = Math.min(0.85, slopeFactor * 0.75 + crFactor * 0.55);
            ratingGreenFactor = Math.min(0.55, slopeFactor * 0.25 + crFactor * 0.45);

            shotDiff = Math.min(1.30,
                ratingShotFactor +
                (windShotMap[env.wind] || 0) +
                (seasonShotMap[env.seasonCond] || 0)
            );
            greenDiff = Math.min(1.25,
                ratingGreenFactor +
                speedFactor +
                (seasonGreenMap[env.seasonCond] || 0) +
                (windGreenMap[env.wind] || 0)
            );
        } else {
            shotDiff = Math.min(1.30,
                (windShotMap[env.wind] || 0) +
                terrain.terrainFactor +
                (seasonShotMap[env.seasonCond] || 0) +
                (teeShotMap[env.tee] || 0)
            );
            greenDiff = Math.min(1.25,
                terrain.courseGreenDiffFactor +
                speedFactor +
                (seasonGreenMap[env.seasonCond] || 0) +
                (windGreenMap[env.wind] || 0)
            );
        }

        // 3) 방식 B: 영역별 맞춤 기준 완화 적용
        const dboW = 3.0 / (1 + 0.25 * shotDiff + 0.15 * greenDiff);
        const penW = 2.0 / (1 + 0.35 * shotDiff);
        const p3W  = 1.0 / (1 + 0.45 * greenDiff);
        const adjKiller = Math.max(0, 30 - (stats.dbCount * dboW) - (stats.totalPen * penW) - (stats.threePuttHoles * p3W));

        const girTarget = Math.max(0.32, 0.50 / (1 + 0.30 * shotDiff + 0.18 * greenDiff));
        const adjGir = Math.min(20, (girRate / girTarget) * 20) + 10;

        let adjScram = 0;
        if (stats.scramblingChances > 0) {
            const scramTarget = Math.max(0.65, 1.0 / (1 + 0.25 * greenDiff));
            adjScram = Math.min(10, ((stats.scramblingSuccess / stats.scramblingChances) / scramTarget) * 10);
        } else if (stats.girHits === stats.evalHoles && stats.evalHoles > 0) {
            adjScram = 10;
        }
        const apprDiv = 5.0 * (1 + 0.30 * greenDiff + 0.15 * shotDiff);
        const adjAppr = stats.totalApprCount > 0 ? Math.max(0, 5 - (stats.avgApprDist / apprDiv)) : 5;
        const puttSlope = 2.0 / (1 + 0.35 * greenDiff);
        const adjPutt = Math.max(0, 10 - (stats.avg1stPuttRem * puttSlope));
        const adjShort = adjScram + adjAppr + adjPutt;

        const firTarget = Math.max(0.45, 0.70 / (1 + 0.30 * shotDiff));
        const adjFir = Math.min(10, (firRate / firTarget) * 10);
        const adjStraight = Math.min(5, (1 - (missDirRate / (1 + 0.30 * shotDiff))) * 5);
        const adjLong = adjFir + adjStraight;

        const adjGrade = Math.min(100, Math.max(baseGrade, Math.round(adjKiller + adjGir + adjShort + adjLong)));

        return {
            baseGrade,
            adjGrade,
            bonus: adjGrade - baseGrade,
            env,
            terrain,
            rating,
            shotDiff,
            greenDiff,
            areas: {
                killer: { label: '스코어킬러 (30)', base: baseKiller, adj: adjKiller },
                gir:    { label: '그린 적중 GIR (30)', base: baseGir, adj: adjGir },
                short:  { label: '숏게임·퍼트 (25)', base: baseShort, adj: adjShort },
                long:   { label: '롱게임·티샷 (15)', base: baseLong, adj: adjLong }
            }
        };
    }

    window.toggleGradeDetailLayer = function() {
        const layer = document.getElementById('grade-detail-layer');
        if (!layer) return;
        layer.classList.toggle('hidden');
    };
    window.closeGradeDetailLayer = function() {
        const layer = document.getElementById('grade-detail-layer');
        if (layer) layer.classList.add('hidden');
    };


    function goToAnalysisFromStats() {
      syncLocalDatabase(); if(roundHistoryDatabase.length === 0) return;
      const sorted = [...roundHistoryDatabase].sort((a, b) => new Date(b.date) - new Date(a.date));
      switchTab(3); document.getElementById('filter-analysis-year').value = "ALL"; document.getElementById('filter-analysis-course').value = "ALL"; runAnalysisDataPipeline();
      const selector = document.getElementById('analysis-round-selector'); selector.value = sorted[0].id; loadTargetRoundAnalysisData();
    }

    function calculateMetricsForRounds(roundsArr) {
        let metrics = {
            rounds: 0, avgScore: 0, sumScore: 0,
            fwHits: 0, fwChances: 0, girHits: 0, girChances: 0, scramSuccess: 0, scramChances: 0,
            totalPutts: 0, puttHoles: 0, bunkerHits: 0, sandSaves: 0, firstPuttSum: 0, firstPuttCount: 0,
            birdies: 0, doublePlus: 0, threePutts: 0, penalties: 0, teePenalties: 0,
            sg: { Driver: 0, WoodLong: 0, MidShort: 0, Wedge: 0, Putter: 0 },
            sgUsed: { Driver: 0, WoodLong: 0, MidShort: 0, Wedge: 0, Putter: 0 },
            bunkerHoleScoreSum: 0, bunkerHoleCount: 0,
            cleanHoleScoreSum: 0, cleanHoleCount: 0
        };

        roundsArr.forEach(round => {
            metrics.rounds++; metrics.sumScore += round.totalScore;
            for(let h=1; h<=18; h++) {
                let pVal = round.pars[h]; let sVal = round.scores[h];
                if(!sVal || sVal === 0) continue;
                
                if (sVal <= pVal - 1) metrics.birdies++; if (sVal >= pVal + 2) metrics.doublePlus++;
                if (pVal > 3) metrics.fwChances++;

                let shots = round.shotDetails ? round.shotDetails[h] : null;
                let validShots = shots ? shots.filter(s => s && !s.isMulligan) : [];
                if(validShots.length > 0) {
                    let hitGrBunk = false, hasAnyBunker = false, pCount = 0, fPuttDist = 0;
                    let lastClub = validShots[validShots.length-1].club; let isConceded = isConcede(lastClub);

                    validShots.forEach((s, idx) => {
                        let c = s.club; let l = s.landing; if(isHoleIn(c) || isConcede(c)) return;
                        if(isPenalty(c)) { metrics.penalties++; if(idx === 1) metrics.teePenalties++; }
                        if(isBunker(l)) hasAnyBunker = true;
                        if(isGRBunker(l)) hitGrBunk = true;
                        if(isPutter(c)) { pCount++; if(pCount === 1) fPuttDist = s.distance; }
                    });
                    
                    if (isConceded) { pCount++; if (pCount === 1) fPuttDist = 1.0; }
                    metrics.totalPutts += pCount;
                    
                    if(pCount > 0) { metrics.puttHoles++; if (pCount >= 3) metrics.threePutts++; }
                    if(fPuttDist > 0) { metrics.firstPuttSum += fPuttDist; metrics.firstPuttCount++; }
                    if(hitGrBunk) { metrics.bunkerHits++; if(sVal <= pVal) metrics.sandSaves++; }
                    if(validShots[1] && isFairway(validShots[1].landing) && pVal > 3) metrics.fwHits++;

                    let targetIdx = pVal - 3; let actualGirIdx = -1;
                    for(let i=0; i<=targetIdx; i++) {
                        if(validShots[i]) {
                            let isGreenHit = false;
                            if(validShots[i+1]) { if (isGreen(validShots[i+1].landing) || isPutter(validShots[i+1].club) || isHoleIn(validShots[i+1].club) || isConcede(validShots[i+1].club)) isGreenHit = true; } 
                            else if (isHoleIn(validShots[i].club) || isConcede(validShots[i].club)) isGreenHit = true;
                            if (isGreenHit) { actualGirIdx = i; break; }
                        }
                    }

                    let isGirSuccess = actualGirIdx !== -1; let evalIdx = isGirSuccess ? actualGirIdx : targetIdx; let evalShot = validShots[evalIdx];
                    if (evalShot && !isPenalty(evalShot.club) && !isSpecialTee(evalShot.club)) {
                        metrics.girChances++;
                        if (isGirSuccess) metrics.girHits++; else { metrics.scramChances++; if (sVal <= pVal) metrics.scramSuccess++; }
                    }

                    let holeSGRes = calculateHoleSG(shots, pVal);
                    for(let k in metrics.sg) {
                        metrics.sg[k] += holeSGRes.sg[k];
                        metrics.sgUsed[k] += holeSGRes.used[k];
                    }

                    let overPar = sVal - pVal;
                    if (hasAnyBunker) { metrics.bunkerHoleScoreSum += overPar; metrics.bunkerHoleCount++; } 
                    else { metrics.cleanHoleScoreSum += overPar; metrics.cleanHoleCount++; }
                }
            }
        });
        metrics.avgScore = metrics.rounds > 0 ? (metrics.sumScore / metrics.rounds) : 0;
        return metrics;
    }

    window.showSharedTrendLayer = function(id) {
        const layer = document.getElementById('shared-trend-layer'); const conf = window.metricSparkData[id]; if(!conf) return;
        if (window.currentOpenTrendId === id && !layer.classList.contains('hidden')) { layer.classList.add('hidden'); window.currentOpenTrendId = null; return; }
        window.currentOpenTrendId = id; document.getElementById('trend-layer-title').innerText = `📊 ${conf.label} 최근 5경기 추이`; layer.classList.remove('hidden');

        const ctx = document.getElementById('shared-trend-canvas').getContext('2d'); if(myCharts['shared-trend']) myCharts['shared-trend'].destroy();
        
        const trendDataLabelsPlugin = {
            id: 'trendDataLabels',
            afterDatasetsDraw(chart) {
                const { ctx, data } = chart;
                ctx.save();
                chart.getDatasetMeta(0).data.forEach((datapoint, index) => {
                    const value = data.datasets[0].data[index];
                    const { x, y } = datapoint.tooltipPosition();
                    ctx.fillStyle = '#065f46';
                    ctx.font = 'bold 10px sans-serif';
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'bottom';
                    ctx.fillText(value + conf.unit, x, y - 6);
                });
                ctx.restore();
            }
        };

        myCharts['shared-trend'] = new Chart(ctx, {
            type: 'line', data: { labels: conf.labels, datasets: [{ data: conf.data, borderColor: '#059669', borderWidth: 2, pointRadius: 4, pointBackgroundColor: '#fff', tension: 0.3 }] },
            options: { responsive: true, maintainAspectRatio: false, layout: { padding: { top: 25, left: 15, right: 15, bottom: 0 } }, plugins: { legend: {display: false}, tooltip: {enabled: false} }, scales: { x: { ticks: { font: {size: 9} }, grid: {display: false} }, y: { display: false, min: Math.min(...conf.data)*0.8, max: Math.max(...conf.data)*1.2 } } },
            plugins: [trendDataLabelsPlugin]
        });
        layer.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    };

    function renderStatisticsDashboard() {
      syncLocalDatabase(); window.metricSparkData = {}; let targetArray = [...roundHistoryDatabase]; if(targetArray.length === 0) return;
      const sortedByDateDesc = [...targetArray].sort((a, b) => new Date(b.date) - new Date(a.date)); const lastRound = sortedByDateDesc[0];
      document.getElementById('stats-last-score').innerText = `${lastRound.totalScore} 타`; document.getElementById('stats-last-course').innerText = lastRound.courseName || "미지정 골프장";
      document.getElementById('stats-course-count').innerText = `${targetArray.filter(r => r.courseName === lastRound.courseName).length}회차`;
      document.getElementById('stats-last-date').innerText = `📅 ${lastRound.date || '--'}`; document.getElementById('stats-last-time').innerText = `⏰ ${lastRound.time || '--'}`;

      const currentYear = new Date().getFullYear().toString(); let thisYearRounds = sortedByDateDesc.filter(r => r.date && r.date.startsWith(currentYear)); let evalRounds = thisYearRounds.length >= 10 ? thisYearRounds : sortedByDateDesc.slice(0, 10);
      
      let allMetrics = calculateMetricsForRounds(evalRounds); let avgScore = Math.round(allMetrics.avgScore * 10) / 10; let handicap = Math.round((avgScore - 72) * 10) / 10;
      let tierName = "", tierColor = "";
      if (avgScore <= 72 && avgScore > 0) { tierName = "언더파"; tierColor = "bg-purple-100 text-purple-800 border-purple-200"; }
      else if (avgScore <= 81) { tierName = "싱글"; tierColor = "bg-blue-100 text-blue-800 border-blue-200"; }
      else if (avgScore <= 90) { tierName = "보기"; tierColor = "bg-emerald-100 text-emerald-800 border-emerald-200"; }
      else { tierName = "백돌이"; tierColor = "bg-amber-100 text-amber-800 border-amber-200"; }

      // 코스 레이팅(CR/SR)이 입력된 라운드가 있으면 WHS 디퍼렌셜 평균 기반 핸디캡으로 자동 반영
      let ratedCnt = 0, whsSum = 0, whsValidCnt = 0;
      evalRounds.forEach(r => {
          const ri = lookupCourseRatingForRound(r);
          if (ri.hasRating) ratedCnt++;
          if (ri.whsDiff !== null) { whsSum += ri.whsDiff; whsValidCnt++; }
      });
      const whsHandicap = whsValidCnt > 0 ? Math.round((whsSum / whsValidCnt) * 10) / 10 : handicap;
      const dispHandiVal = ratedCnt > 0 ? whsHandicap : handicap;
      const dispHandiTxt = dispHandiVal > 0 ? `+${dispHandiVal}` : `${dispHandiVal}`;

      const badge = document.getElementById('player-tier-badge'); badge.innerText = tierName; badge.className = `text-[15px] font-black px-3 py-1 bg-white text-emerald-800 rounded shadow-sm border border-emerald-200 leading-tight my-0.5`;
      document.getElementById('stats-avg-score').innerText = `${avgScore} 타`;
      document.getElementById('stats-handicap').innerHTML = ratedCnt > 0 ? `${dispHandiTxt}<span class="text-[8.5px] font-black text-emerald-600 ml-1">WHS</span>` : dispHandiTxt;
      document.getElementById('stats-rounds').innerText = `${thisYearRounds.length} / ${targetArray.length} 회`;

      const scaleValue = (val, worst, best) => {
          let clampedVal = val; if (worst < best) clampedVal = Math.max(worst, Math.min(best, val)); else clampedVal = Math.max(best, Math.min(worst, val));
          let score = 1 + 4 * ((clampedVal - worst) / (best - worst)); return parseFloat(score).toFixed(1);
      };
      
      let rateFIR = allMetrics.fwChances > 0 ? (allMetrics.fwHits / allMetrics.fwChances)*100 : 0; let rateGIR = allMetrics.girChances > 0 ? (allMetrics.girHits / allMetrics.girChances)*100 : 0;
      let rateScram = allMetrics.scramChances > 0 ? (allMetrics.scramSuccess / allMetrics.scramChances)*100 : 0; let avgPutt = allMetrics.puttHoles > 0 ? (allMetrics.totalPutts / allMetrics.puttHoles) : 2.0;

      let s_score = scaleValue(avgScore, 100, 72); let s_fir = scaleValue(rateFIR, 0, 70); let s_gir = scaleValue(rateGIR, 0, 60); let s_scram = scaleValue(rateScram, 0, 50); let s_putt = scaleValue(avgPutt, 2.5, 1.5); 
      let radarLabels = [`평균스코어(${avgScore}타)`, `FIR(${rateFIR.toFixed(0)}%)`, `GIR(${rateGIR.toFixed(0)}%)`, `스크램블링(${rateScram.toFixed(0)}%)`, `총 퍼트(${avgPutt.toFixed(1)}개)`];

      // Update Stance UI
      const stance = window.playerStance || 'Left';
      const stanceIcon = document.getElementById('player-stance-icon');
      const stanceText = document.getElementById('player-stance-text');
      if (stance === 'Right') {
          stanceIcon.style.transform = 'scaleX(1)';
          stanceText.innerText = '우타 플레이어';
      } else {
          stanceIcon.style.transform = 'scaleX(-1)';
          stanceText.innerText = '좌타 플레이어';
      }


      if(myCharts['radar-chart']) myCharts['radar-chart'].destroy();
      myCharts['radar-chart'] = new Chart(document.getElementById('radar-chart'), {
        type: 'radar',
        data: { labels: radarLabels, datasets: [{ data: [s_score, s_fir, s_gir, s_scram, s_putt], realData: [`${avgScore}타`, `${rateFIR.toFixed(0)}%`, `${rateGIR.toFixed(0)}%`, `${rateScram.toFixed(0)}%`, `${avgPutt.toFixed(1)}개`], backgroundColor: 'rgba(16, 185, 129, 0.2)', borderColor: 'rgba(16, 185, 129, 1)', borderWidth: 2, pointBackgroundColor: 'rgba(16, 185, 129, 1)', textColor: '#065f46' }] },
        options: { responsive: true, maintainAspectRatio: false, scales: { r: { min: 0, max: 6, ticks: {stepSize: 1, display: false}, grid: { color: 'rgba(59, 130, 246, 0.4)' }, angleLines: { color: 'rgba(59, 130, 246, 0.4)' }, pointLabels: { color: '#4b5563', font: {size: 10, weight: 'bold'} } } }, plugins: { legend: {display: false}, customDataLabels: false } }
      });

      window.cachedTargetRounds = targetArray;

      const jinxContainer = document.getElementById('stats-jinx-container');
      const jinxTitle = document.getElementById('stats-jinx-title');
      const jinxDesc = document.getElementById('stats-jinx-desc');
      const jinxLabel = document.getElementById('stats-jinx-label');
      const jinxValue = document.getElementById('stats-jinx-value');
      const jinxValBox = document.getElementById('stats-jinx-val-box');

      if (tierName === "백돌이") {
          jinxContainer.className = "p-3 rounded-xl border shadow-sm mt-2 flex justify-between items-center transition-colors bg-red-50 border-red-200";
          jinxTitle.className = "text-[12px] font-black text-red-800";
          jinxTitle.innerText = "🚨 나의 티샷 징크스";
          jinxDesc.className = "text-[9px] font-semibold mt-0.5 tracking-tight text-red-700";
          jinxDesc.innerText = "라운드당 평균 티샷 페널티(OB/해저드)";
          jinxValBox.className = "text-right bg-white px-2 py-1 rounded shadow-sm border border-red-100";
          jinxLabel.innerText = "라운드 평균";
          let avgTeePen = allMetrics.rounds > 0 ? (allMetrics.teePenalties / allMetrics.rounds) : 0;
          jinxValue.innerText = `${avgTeePen.toFixed(1)} 회`;
          jinxValue.className = `text-base font-black leading-none ${avgTeePen > 0 ? 'text-red-600' : 'text-emerald-600'}`;
      } else if (tierName === "보기") {
          let avgOverWithBunker = allMetrics.bunkerHoleCount > 0 ? (allMetrics.bunkerHoleScoreSum / allMetrics.bunkerHoleCount) : 0;
          let avgOverClean = allMetrics.cleanHoleCount > 0 ? (allMetrics.cleanHoleScoreSum / allMetrics.cleanHoleCount) : 0;
          let bunkerPenalty = avgOverWithBunker - avgOverClean;

          jinxContainer.className = "p-3 rounded-xl border shadow-sm mt-2 flex justify-between items-center transition-colors bg-amber-50 border-amber-200";
          jinxTitle.className = "text-[12px] font-black text-amber-800";
          jinxTitle.innerText = "🏖️ 나의 벙커 징크스";
          jinxDesc.className = "text-[9px] font-semibold mt-0.5 tracking-tight text-amber-700";
          jinxDesc.innerText = "벙커 진입 홀 vs 미진입 홀 스코어 차이";
          jinxValBox.className = "text-right bg-white px-2 py-1 rounded shadow-sm border border-amber-100";
          jinxLabel.innerText = "빠지면 평균";
          
          if (allMetrics.bunkerHoleCount === 0 || isNaN(bunkerPenalty)) {
              jinxValue.innerText = "데이터 부족"; jinxValue.className = "text-sm font-black text-gray-400 leading-none";
          } else if (bunkerPenalty <= 0) {
              jinxValue.innerText = "손실 없음!"; jinxValue.className = "text-base font-black text-emerald-600 leading-none";
          } else {
              jinxValue.innerText = `+${bunkerPenalty.toFixed(1)} 타`; jinxValue.className = "text-base font-black text-red-600 leading-none";
          }
      } else { 
          jinxContainer.className = "p-3 rounded-xl border shadow-sm mt-2 flex justify-between items-center transition-colors bg-blue-50 border-blue-200";
          jinxTitle.className = "text-[12px] font-black text-blue-800";
          jinxTitle.innerText = "🥶 나의 쓰리펏 징크스";
          jinxDesc.className = "text-[9px] font-semibold mt-0.5 tracking-tight text-blue-700";
          jinxDesc.innerText = "라운드당 평균 3펏 이상 발생 횟수";
          jinxValBox.className = "text-right bg-white px-2 py-1 rounded shadow-sm border border-blue-100";
          jinxLabel.innerText = "라운드 평균";
          
          let avg3Putt = allMetrics.rounds > 0 ? (allMetrics.threePutts / allMetrics.rounds) : 0;
          jinxValue.innerText = `${avg3Putt.toFixed(1)} 회`;
          jinxValue.className = `text-base font-black leading-none ${avg3Putt > 0 ? 'text-red-500' : 'text-emerald-600'}`;
      }

      const container = document.getElementById('dynamic-metrics-container'); container.innerHTML = '';
      const configMap = {
          '언더파': [{id: 'gir', lbl: 'GIR (%)'}, {id: 'puttDist', lbl: '첫 펏 거리 (M)'}, {id: 'scrambling', lbl: '스크램블링 (%)'}, {id: 'birdie', lbl: '버디율 (%)'}],
          '싱글': [{id: 'gir', lbl: 'GIR (%)'}, {id: 'puttDist', lbl: '첫 펏 거리 (M)'}, {id: 'scrambling', lbl: '스크램블링 (%)'}, {id: 'avgPutt', lbl: '평균 퍼트 (개)'}],
          '보기': [{id: 'scrambling', lbl: '스크램블링 (%)'}, {id: 'sand', lbl: '샌드세이브 (%)'}, {id: 'gir', lbl: 'GIR (%)'}, {id: 'threeputt', lbl: '3펏 비율 (%)'}],
          '백돌이': [{id: 'fir', lbl: 'FIR (%)'}, {id: 'penalty', lbl: '평균 페널티 (개)'}, {id: 'dbo', lbl: '더블이상 (%)'}, {id: 'threeputt', lbl: '3펏 비율 (%)'}]
      };

      const metricsConfig = configMap[tierName] || configMap['백돌이'];
      
      // 💡 1. 10경기 스코어 카드 추가 (1행 전체 사용: col-span-4)
      let recent10 = sortedByDateDesc.slice(0, 10).reverse();
      let recent10Labels = recent10.map(r => r.date.substring(5));
      let recent10Scores = recent10.map(r => r.totalScore);

      const scoreCard = document.createElement('div');
      scoreCard.className = "col-span-4 bg-white rounded-xl border border-gray-200 shadow-sm p-3 mb-1";
      scoreCard.innerHTML = `
          <div class="flex justify-between items-end mb-2">
              <h4 class="text-[11px] font-black text-gray-700">📊 최근 10경기 스코어 추이</h4>
              <span class="text-[9px] font-bold text-amber-600">평균 ${avgScore}타</span>
          </div>
          <div class="w-full h-24 relative"><canvas id="main-score-trend-canvas"></canvas></div>
      `;
      container.appendChild(scoreCard);

      // 💡 2. 기존 4개 지표 카드 아이콘들 추가 (2행에 4개 배치)
      let recent5 = sortedByDateDesc.slice(0, 5).reverse(); let sparkLabels = recent5.map(r => r.date.substring(5));

      metricsConfig.forEach(conf => {
          let mainVal = 0, unit = "";
          if(conf.id === 'gir') { mainVal = rateGIR.toFixed(0); unit="%"; }
          if(conf.id === 'fir') { mainVal = rateFIR.toFixed(0); unit="%"; }
          if(conf.id === 'scrambling') { mainVal = rateScram.toFixed(0); unit="%"; }
          if(conf.id === 'sand') { mainVal = allMetrics.bunkerHits>0 ? (allMetrics.sandSaves/allMetrics.bunkerHits*100).toFixed(0) : 0; unit="%"; }
          if(conf.id === 'puttDist') { mainVal = allMetrics.firstPuttCount>0 ? (allMetrics.firstPuttSum/allMetrics.firstPuttCount).toFixed(1) : 0; unit="M"; }
          if(conf.id === 'avgPutt') { mainVal = avgPutt.toFixed(1); unit="개"; }
          if(conf.id === 'birdie') { mainVal = allMetrics.girChances>0 ? (allMetrics.birdies/allMetrics.girChances*100).toFixed(0) : 0; unit="%"; }
          if(conf.id === 'threeputt') { mainVal = allMetrics.puttHoles>0 ? (allMetrics.threePutts/allMetrics.puttHoles*100).toFixed(0) : 0; unit="%"; }
          if(conf.id === 'dbo') { mainVal = allMetrics.girChances>0 ? (allMetrics.doublePlus/allMetrics.girChances*100).toFixed(0) : 0; unit="%"; }
          if(conf.id === 'penalty') { mainVal = allMetrics.rounds>0 ? (allMetrics.penalties/allMetrics.rounds).toFixed(1) : 0; unit="개"; }

          let sparkData = recent5.map(r => {
              let m = calculateMetricsForRounds([r]);
              if(conf.id === 'gir') return m.girChances>0 ? Math.round(m.girHits/m.girChances*100) : 0;
              if(conf.id === 'fir') return m.fwChances>0 ? Math.round(m.fwHits/m.fwChances*100) : 0;
              if(conf.id === 'scrambling') return m.scramChances>0 ? Math.round(m.scramSuccess/m.scramChances*100) : 0;
              if(conf.id === 'sand') return m.bunkerHits>0 ? Math.round(m.sandSaves/m.bunkerHits*100) : 0;
              if(conf.id === 'puttDist') return m.firstPuttCount>0 ? Number((m.firstPuttSum/m.firstPuttCount).toFixed(1)) : 0;
              if(conf.id === 'avgPutt') return m.puttHoles>0 ? Number((m.totalPutts/m.puttHoles).toFixed(1)) : 0;
              if(conf.id === 'birdie') return m.girChances>0 ? Math.round(m.birdies/m.girChances*100) : 0;
              if(conf.id === 'threeputt') return m.puttHoles>0 ? Math.round(m.threePutts/m.puttHoles*100) : 0;
              if(conf.id === 'dbo') return m.girChances>0 ? Math.round(m.doublePlus/m.girChances*100) : 0;
              if(conf.id === 'penalty') return m.penalties;
              return 0;
          });

          window.metricSparkData[conf.id] = { label: conf.lbl.split(' ')[0], labels: sparkLabels, data: sparkData, unit: unit };

          let lowerIsBetter = ['puttDist', 'avgPutt', 'threeputt', 'dbo', 'penalty', 'score'].includes(conf.id); let diffHtml = '';
          if (sparkData.length > 1) {
              let latestStat = sparkData[sparkData.length - 1]; let prevStat = sparkData[sparkData.length - 2]; let diffVal = latestStat - prevStat;
              let diffText = Math.abs(diffVal).toFixed(1).replace('.0', ''); let diffIcon = '-'; let diffColorClass = 'text-gray-400';
              if (diffVal !== 0) {
                  let isBetter = (lowerIsBetter && diffVal < 0) || (!lowerIsBetter && diffVal > 0);
                  diffColorClass = isBetter ? 'text-red-500' : 'text-blue-500'; diffIcon = diffVal > 0 ? '▲' : '▼';
              }
              diffHtml = `<div class="mt-0.5 text-[9px] font-bold ${diffColorClass} tracking-tighter">${diffIcon} ${diffText}${unit}</div>`;
          } else { diffHtml = `<div class="mt-0.5 text-[8px] font-bold text-gray-400 tracking-tighter">-</div>`; }
          
          let cleanLabel = conf.lbl.replace(' (%)', '').replace(' (M)', '').replace(' (개)', '');

          const cardDiv = document.createElement('div');
          cardDiv.className = "col-span-1 bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden transition-all cursor-pointer hover:border-emerald-400 hover:bg-emerald-50 aspect-square";
          cardDiv.onclick = () => showSharedTrendLayer(conf.id);
          cardDiv.innerHTML = `
              <div class="flex flex-col items-center justify-center w-full h-full p-1 relative">
                  <div class="text-[9px] font-bold text-gray-500 leading-tight mb-1 flex items-center justify-center gap-0.5 w-full break-keep text-center">
                      ${cleanLabel} <svg class="w-2.5 h-2.5 text-emerald-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M7 12l3-3 3 3 4-4M8 21l4-4 4 4M3 4h18M4 4h16v12a1 1 0 01-1 1H5a1 1 0 01-1-1V4z"></path></svg>
                  </div>
                  <div class="text-[13px] font-black text-emerald-700 leading-none mb-1">${mainVal}<span class="text-[8px] text-gray-400 font-normal ml-0.5">${unit}</span></div>
                  ${diffHtml}
              </div>
          `;
          container.appendChild(cardDiv);
      });

      // 💡 3. 10경기 스코어 차트 렌더링 (DOM 추가 후 실행)
      setTimeout(() => {
          const ctxScore = document.getElementById('main-score-trend-canvas');
          if (!ctxScore) return;
          if (myCharts['main-score-trend']) myCharts['main-score-trend'].destroy();
          
          myCharts['main-score-trend'] = new Chart(ctxScore.getContext('2d'), {
              type: 'line', 
              data: { 
                  labels: recent10Labels, 
                  datasets: [{ 
                      data: recent10Scores, 
                      borderColor: '#f59e0b', // 호박색 라인
                      backgroundColor: 'rgba(245, 158, 11, 0.1)', // 아래 연한 배경 채움
                      borderWidth: 2, 
                      pointRadius: 4, 
                      pointBackgroundColor: '#fff', 
                      fill: true,
                      tension: 0.3 
                  }] 
              },
              options: { 
                  responsive: true, maintainAspectRatio: false, 
                  layout: { padding: { top: 15, left: 10, right: 10, bottom: 0 } }, 
                  plugins: { legend: {display: false}, tooltip: {enabled: false} }, 
                  scales: { 
                      x: { ticks: { font: {size: 9}, color: '#9ca3af' }, grid: {display: false} }, 
                      y: { display: false, min: Math.min(...recent10Scores) - 5, max: Math.max(...recent10Scores) + 5 } 
                  } 
              },
              plugins: [{
                  id: 'scoreDataLabels',
                  afterDatasetsDraw(chart) {
                      const { ctx, data } = chart;
                      ctx.save();
                      chart.getDatasetMeta(0).data.forEach((datapoint, index) => {
                          const value = data.datasets[0].data[index];
                          const { x, y } = datapoint.tooltipPosition();
                          ctx.fillStyle = '#b45309'; 
                          ctx.font = 'bold 10px sans-serif';
                          ctx.textAlign = 'center';
                          ctx.textBaseline = 'bottom';
                          ctx.fillText(value, x, y - 6);
                      });
                      ctx.restore();
                  }
              }]
          });
      }, 0);
    }

    window.renderPrecisionDashboard = function() {
      syncLocalDatabase();
      const targetArray = [...roundHistoryDatabase];
      const emptyEl = document.getElementById('precision-empty-fallback');
      const contentEl = document.getElementById('precision-dashboard-content');

      if (targetArray.length === 0) {
        if (emptyEl) emptyEl.classList.remove('hidden');
        if (contentEl) contentEl.classList.add('hidden');
        return;
      }
      if (emptyEl) emptyEl.classList.add('hidden');
      if (contentEl) contentEl.classList.remove('hidden');

      const scopeEl = document.getElementById('stats-deep-scope');
      const scope = scopeEl ? scopeEl.value : 'ALL';
      const sorted = [...targetArray].sort((a, b) => new Date(b.date) - new Date(a.date));
      const scopedRounds = scope === 'LAST10' ? sorted.slice(0, 10) : sorted;

      window.cachedTargetRounds = targetArray;
      window.cachedPrecisionRounds = scopedRounds;

      // 1. 타수득실 (SG)
      const sgMetrics = calculateMetricsForRounds(scopedRounds);
      let sgAvg = { Driver: 0, WoodLong: 0, MidShort: 0, Wedge: 0, Putter: 0 };
      if (sgMetrics.rounds > 0) {
        for (let k in sgMetrics.sg) {
          sgAvg[k] = sgMetrics.sgUsed[k] > 0 ? (sgMetrics.sg[k] / sgMetrics.rounds) : 0;
        }
      }
      syncSGBenchmarkSelectors();
      renderSGChart('stats-sg-chart', sgAvg, sgMetrics.sgUsed, 'stats-sg-total-note', true);

      // 3. 퍼터분석 (퍼팅 미스 원인 분석)
      if (window.renderPuttMissMatrix) window.renderPuttMissMatrix();

      // 2. 타수절감 + 4. 연습처방 + 5. 약점분석 리포트
      if (window.renderDeepWeaknessAnalysis) window.renderDeepWeaknessAnalysis();

      // 4.5 디케이드 탄착군 & 타이거 5
      if (window.renderDecadeDispersion) window.renderDecadeDispersion();
    };

    function initAnalysisTabConfiguration() {
      syncLocalDatabase();
      const courseFilter = document.getElementById('filter-analysis-course'); courseFilter.innerHTML = '<option value="ALL">전체 구장</option>';
      [...new Set(roundHistoryDatabase.map(r => r.courseName).filter(Boolean))].sort().forEach(c => { const opt = document.createElement('option'); opt.value = c; opt.innerText = c; courseFilter.appendChild(opt); });
      document.getElementById('analysis-filter-container').classList.remove('hidden'); document.getElementById('analysis-dashboard-view').classList.add('hidden'); runAnalysisDataPipeline();
    }

    function runAnalysisDataPipeline() {
      const yearF = document.getElementById('filter-analysis-year').value; const courseF = document.getElementById('filter-analysis-course').value;
      const roundSelector = document.getElementById('analysis-round-selector'); roundSelector.innerHTML = '<option value="">-- 라운드를 선택하세요 --</option>';

      let filtered = roundHistoryDatabase.filter(r => ((yearF === "ALL") || (r.date && r.date.startsWith(yearF))) && ((courseF === "ALL") || (r.courseName === courseF)));
      if(filtered.length === 0) { document.getElementById('analysis-dashboard-view').classList.add('hidden'); document.getElementById('analysis-empty-fallback').classList.remove('hidden'); return; }
      filtered.sort((a, b) => new Date(b.date) - new Date(a.date));
      filtered.forEach(r => { const opt = document.createElement('option'); opt.value = r.id; opt.innerText = `⛳ ${r.courseName} | 📅 ${r.date} (${r.totalScore}타)`; roundSelector.appendChild(opt); });
      document.getElementById('analysis-empty-fallback').classList.add('hidden');
    }

    const fmtPct = (cnt, tot) => { if (tot === 0) return `0%<br><span class="text-[10px] text-gray-400 font-medium tracking-tighter">(0/0)</span>`; return `${Math.round((cnt / tot) * 100)}%<br><span class="text-[10px] text-gray-400 font-medium tracking-tighter">(${cnt}/${tot})</span>`; };
    const formatScoreDiff = diff => { let d = parseFloat(diff).toFixed(1); return d > 0 ? `+${d}` : d; };

    function loadTargetRoundAnalysisData() {
      const targetId = document.getElementById('analysis-round-selector').value; if(!targetId) return;
      const round = roundHistoryDatabase.find(r => r.id === targetId); if(!round) return;

      window.currentAnalysisRound = round; 
      closeGradeDetailLayer(); closeParDetailLayer(); closeTeeShotLayer(); closeGIRLayer(); closeMissedGIRLayer(); closeScoringLayer(); if(window.closePenaltyLayer) closePenaltyLayer(); if(window.closeBunkerLayer) closeBunkerLayer();

      let sortedAll = [...roundHistoryDatabase].sort((a,b) => new Date(b.date) - new Date(a.date));
      let last10Rounds = sortedAll.slice(0, 10); let best5Rounds = [...sortedAll].sort((a,b) => a.totalScore - b.totalScore).slice(0, 5);

      function calcRoundSetStats(roundSet) {
         let sumScore=0, p3s=0, p3c=0, p4s=0, p4c=0, p5s=0, p5c=0;
         roundSet.forEach(r => {
            sumScore += r.totalScore;
            for(let i=1; i<=18; i++) {
               if(r.scores[i] > 0) {
                  if(r.pars[i]===3) { p3s+=r.scores[i]; p3c++; } if(r.pars[i]===4) { p4s+=r.scores[i]; p4c++; } if(r.pars[i]===5) { p5s+=r.scores[i]; p5c++; }
               }
            }
         });
         return { avgScore: roundSet.length ? (sumScore / roundSet.length).toFixed(1) : "0.0", avgP3: p3c ? (p3s / p3c).toFixed(1) : "0.0", avgP4: p4c ? (p4s / p4c).toFixed(1) : "0.0", avgP5: p5c ? (p5s / p5c).toFixed(1) : "0.0" };
      }
      
      let statL10 = calcRoundSetStats(last10Rounds); let statB5 = calcRoundSetStats(best5Rounds); let statThis = calcRoundSetStats([round]);

document.getElementById('analysis-filter-container').classList.add('hidden');
      document.getElementById('target-analysis-title').innerText = round.courseName; 
      document.getElementById('target-analysis-date').innerText = `📅 ${round.date}   ⏰ ${round.time || ''}`; 
      document.getElementById('target-analysis-distance').innerText = `🛣️ 총 전장: ${toDisplayField(round.totalDistance || 6120, 0).toLocaleString()} ${getFieldUnit(true)}`;

      // 💡 추가: 홀별 경사도(holeElevations)를 평균 내어 화면에 표기
      let elevSum = 0;
      let elevCount = 0;
      for (let h = 1; h <= 18; h++) {
          if (round.scores[h] > 0 && round.holeElevations && round.holeElevations[h] !== undefined) {
              elevSum += parseFloat(round.holeElevations[h]) || 0;
              elevCount++;
          }
      }
      let avgElev = elevCount > 0 ? (elevSum / elevCount) : 0;
      let avgElevText = (avgElev > 0 ? "+" : "") + avgElev.toFixed(1) + " M";
      document.getElementById('target-analysis-elevation').innerText = `⛰️ 평균 경사: ${avgElevText}`;

      const anEnv = getRoundEnvironment(round);
      const teeBadge = TEE_LABEL_MAP[anEnv.tee] || TEE_LABEL_MAP.White;
      const speedBadge = GREEN_SPEED_MAP[anEnv.greenSpeed] || GREEN_SPEED_MAP['보통'];
      const seasonBadge = SEASON_LABEL_MAP[anEnv.seasonCond] || SEASON_LABEL_MAP.normal;
      const envLineParts = [`${teeBadge.icon}${teeBadge.short}`];
      if (anEnv.weather && typeof anEnv.weather.tempC === 'number') {
          envLineParts.push(`${anEnv.weather.weatherIcon || '🌤️'}${anEnv.weather.tempC.toFixed(0)}°C`);
      }
      envLineParts.push(formatWindStatusWithSpeed(anEnv.wind, anEnv.weather, true));
      envLineParts.push(`${speedBadge.icon}그린:${speedBadge.short}`);
      if (anEnv.seasonCond !== 'normal') envLineParts.push(`${seasonBadge.icon}${seasonBadge.short}`);
      const envLineEl = document.getElementById('target-analysis-env');
      if (envLineEl) envLineEl.innerText = envLineParts.join(' · ');

      document.getElementById('analysis-course-front').innerText = round.courseFront || 'OUT'; 
      document.getElementById('analysis-course-back').innerText = round.courseBack || 'IN';

      let anOutPar = 0, anInPar = 0, anOutScr = 0, anInScr = 0;
      for(let i = 1; i <= 18; i++) {
        const pVal = round.pars[i] || 4, sVal = round.scores[i] || 0;
        document.getElementById(`an-par-h${i}`).innerText = pVal; 
        renderScoreBadge(i, sVal, pVal, "an-");
        
        let hasMulligan = false;
        if(round.shotDetails && round.shotDetails[i]) {
            hasMulligan = round.shotDetails[i].some(shot => shot.isMulligan);
        }
        
        // Add a small red 'M' marker to the hole number cell if a mulligan was used.
        const holeCellOut = document.querySelector(`#an-score-h${i}`).closest('table').rows[0].cells[i <= 9 ? i : i - 9];
        // In the analysis table, the layout is rows[0] for 1~9, and rows[3] for 10~18.
        const targetRowIdx = i <= 9 ? 0 : 3;
        const targetColIdx = i <= 9 ? i : i - 9;
        
        const targetTable = document.querySelector(`#an-score-h${i}`).closest('table');
        if (targetTable && targetTable.rows[targetRowIdx]) {
            const holeTh = targetTable.rows[targetRowIdx].cells[targetColIdx];
            if (hasMulligan) {
                if(!holeTh.innerHTML.includes('text-red-500')) {
                    holeTh.innerHTML = `<span class="relative inline-block w-full">${i}<span class="absolute -top-1 -right-1 text-[8px] text-red-500 font-black">M</span></span>`;
                }
            } else {
                holeTh.innerHTML = `${i}`;
            }
        }
        if(i <= 9) { anOutPar += pVal; anOutScr += sVal; } else { anInPar += pVal; anInScr += sVal; }
      }
      document.getElementById('an-par-out-sum').innerText = anOutPar; document.getElementById('an-par-in-sum').innerText = anInPar;
      const fmtDiff = d => d > 0 ? `+${d}` : d < 0 ? d : 'E';
      document.getElementById('an-score-out-sum').innerHTML = `${anOutScr}<br><span class="text-[10px] text-red-500 font-black">(${fmtDiff(anOutScr - anOutPar)})</span>`; document.getElementById('an-score-in-sum').innerHTML = `${anInScr}<br><span class="text-[10px] text-red-500 font-black">(${fmtDiff(anInScr - anInPar)})</span>`;
      document.getElementById('target-analysis-score').innerHTML = `${round.totalScore} 타<br><span class="text-sm text-amber-200 block text-center mt-[-4px]">(${fmtDiff((anOutScr+anInScr) - (anOutPar+anInPar))})</span>`;

      let evalHoles = 0, girHits = 0, sandSaves = 0, scramblingChances = 0, scramblingSuccess = 0, dbCount = 0;
      let birdieCount = 0, parCount = 0, bogeyCount = 0, doubleCount = 0, totalPutts = 0, puttHoles = 0, threePuttHoles = 0, concedeCount = 0;
      let fwHits = 0, fwChances = 0, dSum = 0, dCnt = 0, maxTee = 0, totalPen = 0, teePen = 0, teeMissCount = 0;
      let fwBunkerCount = 0, grBunkerCount = 0, grBunkerHits = 0, girDistSum = 0, girDistCount = 0, appr30Sum = 0, appr30Count = 0, appr50Sum = 0, appr50Count = 0;
      let totalPenaltyStrokes = 0, totalTpCount = 0, totalBunkerLoss = 0;
      let girPuttSum = 0, girPuttCount = 0, sliceCount = 0, hookCount = 0, teeShotCount = 0, scoringChances = 0, scoringHits = 0;
      let missedGirExtraStrokesSum = 0, missedGirCount = 0;
      let missedLieStats = { 'FWRF': { count: 0, sumDist: 0 }, 'OBHZ': { count: 0, sumDist: 0 }, 'FBGB': { count: 0, sumDist: 0 } };
      let roundSG = { Driver: 0, WoodLong: 0, MidShort: 0, Wedge: 0, Putter: 0 };
      let roundSGUsed = { Driver: 0, WoodLong: 0, MidShort: 0, Wedge: 0, Putter: 0 };

      // 🔥 퍼팅 분석을 위한 3x3 매트릭스 세부 구조체 선언
      let matrixPutts = {
          'ST': { 'FL': [], 'UP': [], 'DN': [] },
          'SL': { 'FL': [], 'UP': [], 'DN': [] },
          'HK': { 'FL': [], 'UP': [], 'DN': [] }
      };
      let firstPuttRemSum = 0, firstPuttRemCount = 0;
      let totalPuttAttempts = 0, totalPuttSuccess = 0;
      let safetyChances = 0, safetySuccess = 0;
      let clutchChances = 0, clutchSuccess = 0;

      for (let h = 1; h <= 18; h++) {
        const score = round.scores[h], pVal = round.pars[h];
        if(!score || score === 0) continue;
        evalHoles++;

        let diff = score - pVal;
        if(diff <= -1) birdieCount++; else if(diff === 0) parCount++; else if(diff === 1) bogeyCount++; else if(diff >= 2) doubleCount++;
        if(score >= pVal + 2) dbCount++; if(pVal === 4 || pVal === 5) fwChances++;

        const rawShotsH = round.shotDetails ? round.shotDetails[h] : null;
        const shots = rawShotsH ? rawShotsH.filter(s => s && !s.isMulligan) : [];

        if(shots.length > 0) {
          let hSGRes = calculateHoleSG(shots, pVal);
          for(let k in roundSG) {
              roundSG[k] += hSGRes.sg[k];
              roundSGUsed[k] += hSGRes.used[k];
          }

          if (shots.length > 1) {
              let teeShotDistanceTraveled = shots[0].distance - shots[1].distance;
              let isNextDead = isPenalty(shots[1].club) || isSpecialTee(shots[1].club);
              let isGreenHit = isPutter(shots[1].club) || isHoleIn(shots[1].club) || isConcede(shots[1].club) || isGreen(shots[1].landing);
              let isTopping = shots[0].trajectory === 'TP';
              if (!isNextDead && !isGreenHit && ((teeShotDistanceTraveled > 0 && teeShotDistanceTraveled <= 100) || isTopping)) { teeMissCount++; }
          }

          let hitGrBunk = false, pCount = 0, firstPuttDist = '-', holeOut = '미완료', puttIdx = -1;
          let lastClub = shots[shots.length-1].club;
          if (isConcede(lastClub)) holeOut = '컨시드'; else if (isHoleIn(lastClub)) holeOut = '홀인';

          let holePuttsArray = [];
          shots.forEach((s, idx) => {
            let lie = s.landing; let dist = s.distance; let club = s.club;
            let traj = s.trajectory; 

            if (isPutter(club)) {
                holePuttsArray.push(idx);
                if (puttIdx === -1) { puttIdx = idx; firstPuttDist = dist + 'm'; }
            } else if (isConcede(club)) {
                concedeCount++;
                if (puttIdx === -1) { puttIdx = idx; firstPuttDist = '1.0m'; }
            } else if (isHoleIn(club)) {
                if (puttIdx === -1) { puttIdx = idx; firstPuttDist = '0m'; }
            }

            let nextDist = shots[idx+1] ? shots[idx+1].distance : 0; let distTraveled = getShotTraveledDistance(s, shots[idx+1]);

            if (isFWBunker(lie)) fwBunkerCount++; if (isGRBunker(lie)) { hitGrBunk = true; grBunkerCount++; }
            if (isPenalty(club)) { 
                totalPen++; 
                if (idx === 1) teePen++; 
                if (lie.includes('OB')) {
                    let nextClub = shots[idx+1] ? shots[idx+1].club : null;
                    if (nextClub && isSpecialTee(nextClub)) totalPenaltyStrokes += 2;
                    else totalPenaltyStrokes += 1;
                } else {
                    totalPenaltyStrokes += 1;
                }
            }
            if (traj === 'TP' && !isPutter(club) && !isPenalty(club) && !isSpecialTee(club) && !isHoleIn(club) && !isConcede(club)) {
                totalTpCount++;
            }

            if (idx === 0) {
                teeShotCount++; let isDead = shots[idx+1] && (isPenalty(shots[idx+1].club) || isSpecialTee(shots[idx+1].club));
                if (isDriver(club) && pVal !== 3 && !isDead) { 
                    dSum += distTraveled; dCnt++; 
                    if(distTraveled > maxTee) maxTee = distTraveled; 
                }
                if (isSlice(traj)) sliceCount++; if (isHook(traj)) hookCount++;
            }

            if (!isPutter(club) && !isPenalty(club) && !isSpecialTee(club)) {
                if (dist <= 50) {
                    let resultDist = nextDist; let isDead = shots[idx+1] && (isPenalty(shots[idx+1].club) || isSpecialTee(shots[idx+1].club));
                    if (!isDead) { if (dist <= 30) { appr30Sum += resultDist; appr30Count++; } else { appr50Sum += resultDist; appr50Count++; } }
                }
            }
          });

          if(hitGrBunk) { grBunkerHits++; if(score <= pVal) sandSaves++; }
          if(shots[1] && isFairway(shots[1].landing) && pVal > 3) fwHits++;
          
          for (let bIdx = 0; bIdx < shots.length; bIdx++) {
              let sB = shots[bIdx];
              if (sB.isMulligan) continue;
              if (isBunker(sB.landing)) {
                  let bShot = shots[bIdx];
                  if (!bShot) continue; 
                  let isPar3 = (pVal === 3);
                  let strokesUsed = 0;
                  for (let k = bIdx; k < shots.length; k++) {
                      let cShot = shots[k];
                      if (cShot.isMulligan) continue;
                      if (isPenalty(cShot.club)) { strokesUsed++; continue; }
                      strokesUsed++;
                      let nShot = shots.find((s, idx) => idx > k && !s.isMulligan);
                      let lAfter = '-';
                      if (nShot) {
                          if (isPutter(nShot.club) || isHoleIn(nShot.club) || isConcede(nShot.club)) lAfter = 'GR';
                          else lAfter = nShot.landing;
                      } else if (isHoleIn(cShot.club) || isConcede(cShot.club)) {
                          lAfter = 'GR';
                      }
                      let isPar5Sec = (pVal === 5 && bIdx === 1);
                      let tLies = isPar5Sec ? ['FW', 'GR'] : ['GR'];
                      if (tLies.includes(lAfter) || isGreen(lAfter) || lAfter.includes('OB') || lAfter.includes('HZ')) { break; }
                  }
                  let loss = strokesUsed - 1;
                  if (loss < 0) loss = 0;
                  if (isPar3) { loss = Math.max(0, score - pVal); }
                  totalBunkerLoss += loss;
              }
          }
          
          pCount = holePuttsArray.length + (holeOut === '컨시드' && shots[shots.length-1].club !== '퍼터' && !isPutter(shots[shots.length-1].club) ? 1 : 0);

          if(pCount > 0) {
             totalPutts += pCount; puttHoles++; if(pCount >= 3) threePuttHoles++;

             holePuttsArray.forEach((pIdx, arrayIndex) => {
                 let shot = shots[pIdx];
                 let d = shot.distance;
                 let t = shot.trajectory;
                 if (!t || t.indexOf('/') === -1) t = 'ST/FL';

                 let nextShot = shots[pIdx + 1];
                 let isSuccess = false; let missDist = 0; let isConceded = false;

                 if (nextShot) {
                     if (isHoleIn(nextShot.club)) { isSuccess = true; } 
                     else if (isConcede(nextShot.club)) { missDist = 1.0; isConceded = true; } 
                     else if (isPutter(nextShot.club)) { missDist = nextShot.distance; }
                 }

                 let [dir, slope] = t.split('/');
                 if (!matrixPutts[dir]) dir = 'ST';
                 if (!matrixPutts[dir][slope]) slope = 'FL';

                 matrixPutts[dir][slope].push({
                     hole: h,
                     dist: d,
                     isSuccess: isSuccess,
                     rem: missDist,
                     isConceded: isConceded,
                     puttNum: arrayIndex + 1,
                     totalPutts: pCount
                 });

                 if (d >= 10.0) { safetyChances++; if(isSuccess) safetySuccess++; }
                 if (d <= 2.0) { clutchChances++; if(isSuccess) clutchSuccess++; }

                 totalPuttAttempts++;
                 if(isSuccess) totalPuttSuccess++;

                 if (arrayIndex === 0 && !isSuccess) {
                     firstPuttRemSum += missDist;
                     firstPuttRemCount++;
                 }
             });
          }

          let validShotsArray = shots.filter(s => !s.isMulligan);
          let targetIdx = pVal - 3; let actualGirIdx = -1;
          for(let i=0; i<=targetIdx; i++) {
              if(validShotsArray[i]) {
                  let isGreenHit = false;
                  if (validShotsArray[i+1]) { if (isGreen(validShotsArray[i+1].landing) || isPutter(validShotsArray[i+1].club) || isHoleIn(validShotsArray[i+1].club) || isConcede(validShotsArray[i+1].club)) isGreenHit = true; } 
                  else if (isHoleIn(validShotsArray[i].club) || isConcede(validShotsArray[i].club)) { isGreenHit = true; }
                  if (isGreenHit) { actualGirIdx = i; break; }
              }
          }

          let isGirSuccess = actualGirIdx !== -1; let evalIdx = isGirSuccess ? actualGirIdx : targetIdx; let evalShot = shots[evalIdx];
          if (evalShot && !isPenalty(evalShot.club) && !isSpecialTee(evalShot.club)) {
              if (isGirSuccess) { girHits++; girPuttSum += pCount; girPuttCount++; if (parseFloat(firstPuttDist) > 0) { girDistSum += parseFloat(firstPuttDist); girDistCount++; } } 
              else { scramblingChances++; if (score <= pVal) scramblingSuccess++; }
          }
          
          let stdIdx = pVal - 3; let stdShot = (stdIdx >= 0 && validShotsArray[stdIdx]) ? validShotsArray[stdIdx] : null; let isStdValid = stdShot && !isPenalty(stdShot.club) && !isSpecialTee(stdShot.club);
          if (isStdValid) {
              let resultLie = '-'; let resultDist = validShotsArray[stdIdx + 1] ? validShotsArray[stdIdx + 1].distance : 0;
              if (validShotsArray[stdIdx + 1]) {
                  if (isPutter(validShotsArray[stdIdx + 1].club) || isHoleIn(validShotsArray[stdIdx + 1].club) || isConcede(validShotsArray[stdIdx + 1].club)) resultLie = 'GR'; else resultLie = validShotsArray[stdIdx + 1].landing;
              } else if (isHoleIn(stdShot.club) || isConcede(stdShot.club)) { resultLie = 'GR'; resultDist = 0; }

              if (pVal !== 3 && stdShot.distance <= 100) { scoringChances++; if (resultLie === 'GR' || isGreen(resultLie)) scoringHits++; }

              if (!isGirSuccess) {
                  let lostStrokes = 0;
                  for (let i = stdIdx + 1; i < validShotsArray.length; i++) {
                      let c = validShotsArray[i].club; if (isPutter(c) || isHoleIn(c) || isConcede(c)) break; lostStrokes++; if (isGreen(validShotsArray[i].landing)) break;
                  }
                  missedGirCount++; missedGirExtraStrokesSum += lostStrokes;

                  if (isBunker(resultLie)) { missedLieStats['FBGB'].count++; missedLieStats['FBGB'].sumDist += resultDist; }
                  else if (resultLie.includes('해저드') || resultLie.includes('OB') || resultLie.includes('페널티')) { missedLieStats['OBHZ'].count++; missedLieStats['OBHZ'].sumDist += resultDist; }
                  else if (resultLie !== 'GR' && !isGreen(resultLie)) { missedLieStats['FWRF'].count++; missedLieStats['FWRF'].sumDist += resultDist; }
              }
          }
        }
      }

      syncSGBenchmarkSelectors();
      renderSGChart('round-sg-chart', roundSG, roundSGUsed, 'round-sg-total-note', false);

      let totalApprSum = appr30Sum + appr50Sum; let totalApprCount = appr30Count + appr50Count;
      let avgApprDist = totalApprCount > 0 ? (totalApprSum / totalApprCount) : 0;
      let avg1stPuttRem = firstPuttRemCount > 0 ? (firstPuttRemSum / firstPuttRemCount) : 0;

      const gradeRes = calculateEnvironmentAdjustedGrade({
          dbCount, totalPen, threePuttHoles, evalHoles, girHits,
          scramblingChances, scramblingSuccess, totalApprCount, avgApprDist,
          avg1stPuttRem, fwChances, fwHits, teeShotCount, sliceCount, hookCount
      }, round);

      document.getElementById('target-analysis-grade').innerHTML = `${gradeRes.adjGrade}<span class="text-[12px] font-bold"></span>`;
      const gradeSubEl = document.getElementById('target-analysis-grade-sub');
      if (gradeSubEl) {
          if (gradeRes.bonus > 0) {
              gradeSubEl.innerText = `기본 ${gradeRes.baseGrade} (+${gradeRes.bonus}) ▾`;
              gradeSubEl.className = "text-[8.5px] text-amber-200 font-bold mt-1 whitespace-nowrap bg-emerald-900/60 px-1.5 py-0.5 rounded-full";
          } else {
              gradeSubEl.innerText = `환경보정 없음 ▾`;
              gradeSubEl.className = "text-[8.5px] text-emerald-200 font-semibold mt-1 whitespace-nowrap bg-emerald-900/40 px-1.5 py-0.5 rounded-full";
          }
      }

      // CR/SR 및 WHS 디퍼렌셜을 상단 스코어/환경 요약에 표시
      const rInfo = gradeRes.rating;
      if (rInfo && rInfo.hasRating) {
          const whsFmt = rInfo.whsDiff !== null ? (rInfo.whsDiff > 0 ? `+${rInfo.whsDiff.toFixed(1)}` : rInfo.whsDiff.toFixed(1)) : '-';
          const scoreBoxEl = document.getElementById('target-analysis-score');
          if (scoreBoxEl && rInfo.whsDiff !== null) {
              scoreBoxEl.innerHTML = `${round.totalScore} 타<br><span class="text-sm text-amber-200 block text-center mt-[-4px]">(${fmtDiff((anOutScr+anInScr) - (anOutPar+anInPar))})</span><span class="text-[9px] text-emerald-200 font-bold block mt-0.5 whitespace-nowrap">WHS ${whsFmt}</span>`;
          }
          const envElNow = document.getElementById('target-analysis-env');
          if (envElNow) {
              envElNow.innerText = `${envElNow.innerText} · CR ${rInfo.adjCR.toFixed(1)}/${rInfo.adjSR}`;
          }
      }

      // 환경 보정 상세 내역 레이어 채우기
      const gBadgesEl = document.getElementById('grade-env-badges');
      if (gBadgesEl) {
          const tInfo = TEE_LABEL_MAP[gradeRes.env.tee] || TEE_LABEL_MAP.White;
          const spInfo = GREEN_SPEED_MAP[gradeRes.env.greenSpeed] || GREEN_SPEED_MAP['보통'];
          const sInfo = SEASON_LABEL_MAP[gradeRes.env.seasonCond] || SEASON_LABEL_MAP.normal;
          const ter = gradeRes.terrain;
          const chip = (txt, active) => `<span class="px-2 py-0.5 rounded-full border ${active ? 'bg-amber-500/20 border-amber-400/60 text-amber-200' : 'bg-slate-700 border-slate-600 text-slate-300'}">${txt}</span>`;
          const badgeItems = [];
          if (rInfo && rInfo.hasRating) {
              const teeSub = rInfo.teeAdjusted ? ` (${tInfo.short}보정)` : '';
              badgeItems.push(`<span class="px-2 py-0.5 rounded-full border bg-emerald-500/25 border-emerald-400/70 text-emerald-200 font-black">📐 CR ${rInfo.adjCR.toFixed(1)} / SR ${rInfo.adjSR}${teeSub}</span>`);
              if (rInfo.whsDiff !== null) {
                  const whsTxt = rInfo.whsDiff > 0 ? `+${rInfo.whsDiff.toFixed(1)}` : rInfo.whsDiff.toFixed(1);
                  badgeItems.push(`<span class="px-2 py-0.5 rounded-full border bg-sky-500/25 border-sky-400/70 text-sky-200 font-black">🏅 WHS 디퍼렌셜 ${whsTxt}</span>`);
              }
              const wChipTxt = `💨 바람: ${formatWindStatusWithSpeed(gradeRes.env.wind, gradeRes.env.weather, false).replace(/^[🍃🌬️💨🌪️]\s*/, '')}`;
              if (gradeRes.env.weather && typeof gradeRes.env.weather.tempC === 'number') {
                  badgeItems.push(chip(`${gradeRes.env.weather.weatherIcon || '🌤️'} ${gradeRes.env.weather.weatherText || ''} ${gradeRes.env.weather.tempC.toFixed(1)}°C`, false));
              }
              badgeItems.push(chip(wChipTxt, gradeRes.env.wind !== '없음'));
              badgeItems.push(chip(`${spInfo.icon} 빠르기: ${gradeRes.env.greenSpeed}`, gradeRes.env.greenSpeed !== '보통'));
              badgeItems.push(chip(`${sInfo.icon} ${sInfo.short}`, gradeRes.env.seasonCond !== 'normal'));
          } else {
              const wChipTxt = `💨 바람: ${formatWindStatusWithSpeed(gradeRes.env.wind, gradeRes.env.weather, false).replace(/^[🍃🌬️💨🌪️]\s*/, '')}`;
              badgeItems.push(chip(`${tInfo.icon} ${tInfo.short}티`, gradeRes.env.tee === 'Blue' || gradeRes.env.tee === 'Black'));
              if (gradeRes.env.weather && typeof gradeRes.env.weather.tempC === 'number') {
                  badgeItems.push(chip(`${gradeRes.env.weather.weatherIcon || '🌤️'} ${gradeRes.env.weather.weatherText || ''} ${gradeRes.env.weather.tempC.toFixed(1)}°C`, false));
              }
              badgeItems.push(chip(wChipTxt, gradeRes.env.wind !== '없음'));
              badgeItems.push(chip(`${spInfo.icon} 빠르기: ${gradeRes.env.greenSpeed}`, gradeRes.env.greenSpeed !== '보통'));
              badgeItems.push(chip(`⛳ 어려운그린: ${ter.hardGreenCount}/${ter.greenDiffHoles}홀`, ter.hardGreenCount > 0));
              badgeItems.push(chip(`${sInfo.icon} ${sInfo.short}`, gradeRes.env.seasonCond !== 'normal'));
              badgeItems.push(chip(`⛰️ 지형: 고저 ±${ter.avgAbsElev.toFixed(0)}m · 도그렉 ${ter.doglegCount}홀`, ter.terrainFactor >= 0.08));
          }
          gBadgesEl.innerHTML = badgeItems.join('');
      }

      const gTbodyEl = document.getElementById('grade-detail-tbody');
      if (gTbodyEl) {
          const areaKeys = ['killer', 'gir', 'short', 'long'];
          let gRows = areaKeys.map(k => {
              const a = gradeRes.areas[k];
              const diff = a.adj - a.base;
              const diffHtml = diff >= 0.05 ? `<span class="text-emerald-400 font-black">+${diff.toFixed(1)}</span>` : `<span class="text-slate-500">0.0</span>`;
              return `<tr class="hover:bg-slate-700/60">
                  <td class="py-1.5 text-left pl-2 font-bold text-slate-200">${a.label}</td>
                  <td class="py-1.5 text-slate-300">${a.base.toFixed(1)}</td>
                  <td class="py-1.5 font-bold text-white">${a.adj.toFixed(1)}</td>
                  <td class="py-1.5">${diffHtml}</td>
              </tr>`;
          }).join('');
          const totDiffHtml = gradeRes.bonus > 0 ? `<span class="text-amber-300 font-black">+${gradeRes.bonus}점</span>` : `<span class="text-slate-400">0점</span>`;
          gRows += `<tr class="bg-slate-900/70 font-black border-t border-slate-600">
              <td class="py-2 text-left pl-2 text-emerald-300">종합 평점 (100)</td>
              <td class="py-2 text-slate-300">${gradeRes.baseGrade}점</td>
              <td class="py-2 text-amber-300 text-xs">${gradeRes.adjGrade}점</td>
              <td class="py-2">${totDiffHtml}</td>
          </tr>`;
          gTbodyEl.innerHTML = gRows;
      }

      const gNoteEl = document.getElementById('grade-detail-note');
      if (gNoteEl) {
          if (rInfo && rInfo.hasRating) {
              const whsTxt = rInfo.whsDiff !== null ? (rInfo.whsDiff > 0 ? `+${rInfo.whsDiff.toFixed(1)}` : rInfo.whsDiff.toFixed(1)) : '-';
              gNoteEl.innerHTML = `💡 <b>공식 코스 레이팅 보정 적용</b>: 등록된 <b>CR ${rInfo.adjCR.toFixed(1)} / SR ${rInfo.adjSR}</b>이 코스 지형 난이도를 대체하며(중복 가산 방지), 당일 바람·그린 빠르기·계절만 추가 반영됩니다. 쉬운 구장 감점은 없으며 코스 변별력은 <b>WHS 디퍼렌셜(${whsTxt})</b>에 양방향 반영됩니다. (샷 계수 <b>+${gradeRes.shotDiff.toFixed(2)}</b> · 그린 계수 <b>+${gradeRes.greenDiff.toFixed(2)}</b>)`;
          } else {
              gNoteEl.innerHTML = `💡 <b>지형 기반 자동 보정(방식 B)</b>: 바람·지형·티박스는 티샷/GIR/벌타 기준을, 홀별 그린 난이도·빠르기·계절은 숏게임·퍼트 기준을 완화합니다. (샷 계수 <b>+${gradeRes.shotDiff.toFixed(2)}</b> · 그린 계수 <b>+${gradeRes.greenDiff.toFixed(2)}</b>) <span class="text-emerald-300">* 골프장 관리에서 CR/SR 입력 시 공식 레이팅이 자동 적용됩니다.</span>`;
          }
      }

      let diffL10 = round.totalScore - parseFloat(statL10.avgScore); let diffB5 = round.totalScore - parseFloat(statB5.avgScore);
      document.getElementById('an-score-this').innerText = `${round.totalScore}타`; document.getElementById('an-score-last10').innerText = `${statL10.avgScore}타 (${formatScoreDiff(diffL10)}타)`; document.getElementById('an-score-best5').innerText = `${statB5.avgScore}타 (${formatScoreDiff(diffB5)}타)`;

      document.getElementById('an-p3-this').innerText = statThis.avgP3; document.getElementById('an-p3-l10').innerText = statL10.avgP3; document.getElementById('an-p3-b5').innerText = statB5.avgP3;
      document.getElementById('an-p4-this').innerText = statThis.avgP4; document.getElementById('an-p4-l10').innerText = statL10.avgP4; document.getElementById('an-p4-b5').innerText = statB5.avgP4;
      document.getElementById('an-p5-this').innerText = statThis.avgP5; document.getElementById('an-p5-l10').innerText = statL10.avgP5; document.getElementById('an-p5-b5').innerText = statB5.avgP5;

            
      const getPct = (cnt, tot) => tot > 0 ? Math.round((cnt / tot) * 100) : 0;
      let pctB = getPct(birdieCount, evalHoles);
      let pctP = getPct(parCount, evalHoles);
      let pctBo = getPct(bogeyCount, evalHoles);
      let pctD = getPct(doubleCount, evalHoles);
      
      const setBar = (id, pct) => {
          const el = document.getElementById(id);
          el.style.width = pct + '%';
          el.innerText = pct > 4 ? pct + '%' : ''; // 4% 이하면 글씨 생략 (칸이 너무 좁음)
      };

      setBar('bar-birdie', pctB);
      setBar('bar-par', pctP);
      setBar('bar-bogey', pctBo);
      setBar('bar-double', pctD);
      
      if(myCharts['score-dist']) myCharts['score-dist'].destroy();


      const checkWorse = (id, cur, prev) => {
        const box = document.getElementById(`an-${id}-container`), txt = document.getElementById(`an-${id}-this`);
        if(parseFloat(cur) > parseFloat(prev) && parseFloat(prev) > 0) { box.classList.add('border-red-400', 'border-2', 'bg-red-50'); box.classList.remove('border-gray-200', 'border', 'bg-slate-50'); txt.classList.add('text-red-600'); txt.classList.remove('text-gray-900'); }
        else { box.classList.remove('border-red-400', 'border-2', 'bg-red-50'); box.classList.add('border-gray-200', 'border', 'bg-slate-50'); txt.classList.remove('text-red-600'); txt.classList.add('text-gray-900'); }
      };
      checkWorse('p3', statThis.avgP3, statL10.avgP3); checkWorse('p4', statThis.avgP4, statL10.avgP4); checkWorse('p5', statThis.avgP5, statL10.avgP5);

      document.getElementById('an-penalty-total').innerText = `(${totalPenaltyStrokes + totalTpCount}타)`;
      document.getElementById('an-penalty-merged').innerText = `${totalPen} / ${teePen} / ${totalTpCount}`;
      document.getElementById('an-bunker-total').innerText = `(${totalBunkerLoss}타)`;
      document.getElementById('an-bunker-merged').innerText = `${fwBunkerCount} / ${grBunkerCount}`;
      document.getElementById('an-killer-3putt').innerHTML = fmtPct(threePuttHoles, puttHoles);
      document.getElementById('an-score-db-rate').innerHTML = fmtPct(dbCount, evalHoles);

      document.getElementById('an-dist-driver-avg').innerText = dCnt > 0 ? `${toDisplayField(dSum / dCnt, 1)} ${getFieldUnit(true)}` : `0 ${getFieldUnit(true)}`; document.getElementById('an-dist-max-tee').innerText = `${toDisplayField(maxTee, 1)} ${getFieldUnit(true)}`;
      document.getElementById('an-strat-fw').innerHTML = fmtPct(fwHits, fwChances); document.getElementById('an-slice-rate').innerHTML = fmtPct(sliceCount, teeShotCount); document.getElementById('an-hook-rate').innerHTML = fmtPct(hookCount, teeShotCount);

      document.getElementById('an-score-gir').innerHTML = fmtPct(girHits, evalHoles); document.getElementById('an-scoring-gir').innerHTML = fmtPct(scoringHits, scoringChances);
      document.getElementById('an-gir-dist').innerText = girDistCount > 0 ? `${toDisplayPutt(girDistSum / girDistCount, 1).toFixed(1)} ${getPuttUnit(true)}` : `0.0 ${getPuttUnit(true)}`; document.getElementById('an-gir-putt-avg').innerText = girPuttCount > 0 ? `${(girPuttSum/girPuttCount).toFixed(1)} 개` : "0.0 개";
      
      let avgMissExtraVal = missedGirCount > 0 ? (missedGirExtraStrokesSum / missedGirCount) : 0; let extraSign = avgMissExtraVal > 0 ? "+" : "";
      document.getElementById('an-missed-extra-strokes').innerText = `${extraSign}${avgMissExtraVal.toFixed(1)} 타`;

      let totalMissesStats = missedLieStats['FWRF'].count + missedLieStats['OBHZ'].count + missedLieStats['FBGB'].count; let missLieHtml = '';
      if (totalMissesStats > 0) {
          let arr = [];
          const addGroup = (key, label, colorClass) => {
              if (missedLieStats[key].count > 0) {
                  let pct = Math.round((missedLieStats[key].count / totalMissesStats) * 100); let avgDist = Math.round(missedLieStats[key].sumDist / missedLieStats[key].count);
                  arr.push(`<div class="flex flex-col items-center"><span class="${colorClass} font-bold text-[10px]">${label} ${pct}%</span><span class="text-[9px] text-gray-400 font-normal">(${avgDist}m)</span></div>`);
              }
          };
          addGroup('FWRF', 'FW/RF', 'text-emerald-600'); addGroup('FBGB', 'FB/GB', 'text-amber-500'); addGroup('OBHZ', 'OB/HZ', 'text-red-500');
          missLieHtml = `<div class="flex justify-center items-center gap-3 w-full pb-0.5">${arr.join('<div class="w-[1px] h-6 bg-gray-200"></div>')}</div>`;
      } else { missLieHtml = '--'; }
      document.getElementById('an-missed-lie-dist').innerHTML = missLieHtml;

      document.getElementById('an-score-scrambling').innerHTML = fmtPct(scramblingSuccess, scramblingChances); document.getElementById('an-short-sand').innerHTML = fmtPct(sandSaves, grBunkerHits);
      document.getElementById('an-appr-30').innerText = appr30Count > 0 ? `${toDisplayPutt(appr30Sum / appr30Count, 1).toFixed(1)} ${getPuttUnit(true)}` : `0.0 ${getPuttUnit(true)}`; document.getElementById('an-appr-50').innerText = appr50Count > 0 ? `${toDisplayPutt(appr50Sum / appr50Count, 1).toFixed(1)} ${getPuttUnit(true)}` : `0.0 ${getPuttUnit(true)}`;

      document.getElementById('an-putt-total-main').innerText = puttHoles > 0 ? `${totalPutts} 개` : "0 개";
      let mainSuccRate = totalPuttAttempts > 0 ? Math.round((totalPuttSuccess/totalPuttAttempts)*100) : 0;
      document.getElementById('an-putt-success-main').innerHTML = `${mainSuccRate} % <span class="text-[9px] text-gray-400 font-normal">성공</span>`;

      document.getElementById('p-mod-total').innerText = puttHoles > 0 ? `${totalPutts} 개` : "0 개";
      document.getElementById('p-mod-avg').innerText = puttHoles > 0 ? `${(totalPutts/puttHoles).toFixed(1)} 개` : "0.0 개";
      document.getElementById('p-mod-gir').innerText = girPuttCount > 0 ? `${(girPuttSum/girPuttCount).toFixed(1)} 개` : "0.0 개";
      document.getElementById('p-mod-3putt').innerHTML = `${threePuttHoles}회 <span class="text-[10px]">(${puttHoles > 0 ? Math.round(threePuttHoles/puttHoles*100) : 0}%)</span>`;
      document.getElementById('p-mod-rem').innerText = firstPuttRemCount > 0 ? `${toDisplayPutt(firstPuttRemSum/firstPuttRemCount, 1).toFixed(1)} ${getPuttUnit()}` : `0.0 ${getPuttUnit()}`;
      document.getElementById('p-mod-concede').innerText = `${concedeCount} 개`;

document.getElementById('putt-mod-safety').innerText = safetyChances > 0 ? Math.round((safetySuccess/safetyChances)*100) + '%' : '--%';
      document.getElementById('putt-mod-clutch').innerText = clutchChances > 0 ? Math.round((clutchSuccess/clutchChances)*100) + '%' : '--%';

      const dirs = ['ST', 'SL', 'HK'];
      const slopes = ['FL', 'UP', 'DN'];

      // 🔥 방향별 퍼트 통계 계산 (ST, SL, HK 성공률 및 평균 시도 거리)
      let dirStats = { 'ST': { att: 0, succ: 0, distSum: 0 }, 'SL': { att: 0, succ: 0, distSum: 0 }, 'HK': { att: 0, succ: 0, distSum: 0 } };
      dirs.forEach(dir => {
          slopes.forEach(slope => {
              matrixPutts[dir][slope].forEach(p => {
                  dirStats[dir].att++;
                  dirStats[dir].distSum += p.dist;
                  if(p.isSuccess) dirStats[dir].succ++;
              });
          });
      });

      const setDirStatUI = (dir, rateId, distId) => {
          let s = dirStats[dir];
          if(s.att === 0) {
              document.getElementById(rateId).innerText = '--%';
              document.getElementById(distId).innerText = '평균 --m';
          } else {
              document.getElementById(rateId).innerText = Math.round((s.succ / s.att) * 100) + '%';
              document.getElementById(distId).innerText = '평균 ' + toDisplayPutt(s.distSum / s.att, 1).toFixed(1) + getPuttUnit();
          }
      };

      setDirStatUI('ST', 'putt-mod-st-rate', 'putt-mod-st-dist');
      setDirStatUI('SL', 'putt-mod-sl-rate', 'putt-mod-sl-dist');
      setDirStatUI('HK', 'putt-mod-hk-rate', 'putt-mod-hk-dist');

      let tbodyHtml = '';
      const dirLabels = { 'ST': '<span class="text-[8px] sm:text-[9px]">똑바로</span><br><span class="text-[7px] sm:text-[8px] text-slate-400">(ST)</span>', 'SL': '<span class="text-[8px] sm:text-[9px]">슬라이스</span><br><span class="text-[7px] sm:text-[8px] text-slate-400">(SL)</span>', 'HK': '<span class="text-[8px] sm:text-[9px]">훅</span><br><span class="text-[7px] sm:text-[8px] text-slate-400">(HK)</span>' };

      const getPuttColor = (d) => {
          if (d >= 10) return 'text-purple-400';
          if (d >= 7) return 'text-amber-400';
          if (d >= 5) return 'text-blue-400';
          return 'text-emerald-400';
      };

      const slopeLabels = { 'UP': '<span class="text-[8px] sm:text-[9px]">오르막</span><br><span class="text-[7px] sm:text-[8px] text-slate-400">(UP)</span>', 'FL': '<span class="text-[8px] sm:text-[9px]">평지</span><br><span class="text-[7px] sm:text-[8px] text-slate-400">(FL)</span>', 'DN': '<span class="text-[8px] sm:text-[9px]">내리막</span><br><span class="text-[7px] sm:text-[8px] text-slate-400">(DN)</span>' };
      const displaySlopes = ['UP', 'FL', 'DN'];
      const isRightStanceMap = (window.playerStance === 'Right');
      const displayDirs = isRightStanceMap ? ['HK', 'ST', 'SL'] : ['SL', 'ST', 'HK'];
      const thLeft = document.getElementById('putt-matrix-th-left');
      const thCenter = document.getElementById('putt-matrix-th-center');
      const thRight = document.getElementById('putt-matrix-th-right');
      if (thLeft) thLeft.innerHTML = isRightStanceMap ? '훅<br><span class="text-[7px] text-sky-300">(좌←우)</span>' : '슬라이스<br><span class="text-[7px] text-sky-300">(좌←우)</span>';
      if (thCenter) thCenter.innerHTML = '똑바로<br><span class="text-[7px] text-slate-400">(직진)</span>';
      if (thRight) thRight.innerHTML = isRightStanceMap ? '슬라이스<br><span class="text-[7px] text-amber-300">(좌→우)</span>' : '훅<br><span class="text-[7px] text-amber-300">(좌→우)</span>';

      displaySlopes.forEach(slope => {
          let rowHtml = `<tr class="hover:bg-slate-700 transition-colors border-b border-slate-700">
              <td class="py-1 px-0.5 text-slate-300 border-r border-slate-600 align-middle leading-tight font-bold break-keep">${slopeLabels[slope]}</td>`;
          
          displayDirs.forEach(dir => {
              let putts = matrixPutts[dir][slope];
              if (!putts || putts.length === 0) {
                  rowHtml += `<td class="text-slate-600 py-4 border-r border-slate-600 align-middle">-</td>`;
              } else {
                  let cellHtml = putts.map(p => {
                      let remTxt = p.isSuccess ? `<span class="text-emerald-400 font-bold" title="홀인">H</span>` : (p.isConceded ? `<span class="text-amber-400 font-bold" title="컨시드(OK)">C</span>` : `${p.rem}m`);
                      let holeColor = p.puttNum === 1 ? 'text-emerald-400' : (p.puttNum === 2 ? 'text-amber-300' : (p.puttNum === 3 ? 'text-red-400' : 'text-white'));
                      
                      return `<div class="mb-1.5 ${getPuttColor(p.dist)} tracking-tighter text-[8.5px] sm:text-[10px] leading-tight break-keep flex flex-wrap justify-center items-center gap-x-1">
                          <span class="font-black ${holeColor}">${p.hole}H</span>
                          <span class="text-slate-600 hidden sm:inline">|</span>
                          <span class="font-bold">${p.dist}m</span>
                          <span class="text-slate-500 text-[7px]">▶</span>
                          <span>${remTxt}</span>
                      </div>`;
                  }).join('');
                  rowHtml += `<td class="py-1.5 border-r border-slate-600 align-top">${cellHtml}</td>`;
              }
          });
          rowHtml += `</tr>`;
          tbodyHtml += rowHtml;
      });
      document.getElementById('putt-matrix-tbody').innerHTML = tbodyHtml;

      let missions = [];
      const bLabelNow = (SG_BENCHMARKS[window.sgBenchmark] || SG_BENCHMARKS.single).label;
      const sgLabelsKo = { Driver: '드라이버', WoodLong: '우드/롱아이언', MidShort: '미들/숏아이언', Wedge: '웨지', Putter: '퍼터' };
      const sgClubDefault = { Driver: 'DR', WoodLong: '3W', MidShort: '7I', Wedge: 'SW', Putter: 'PT' };
      const sgSorted = Object.keys(roundSG)
          .filter(k => roundSGUsed[k] > 0 && roundSG[k] < -0.3)
          .sort((a, b) => roundSG[a] - roundSG[b]);

      if (sgSorted.length > 0) {
          const worstKey = sgSorted[0];
          const worstLoss = Math.abs(roundSG[worstKey]).toFixed(1);
          const drillMap = {
              Driver: `하체 밸런스·스텝 드릴 10회 후 페어웨이 폭(30m) 타깃 안착 7/10 성공 미션`,
              WoodLong: `트러블·세컨샷 대비 3/4 펀치샷 컨트롤 10구 및 안전 레이업 클럽 점검`,
              MidShort: `주력 아이언(7~9I) 캐리 거리 ±5m 편차 줄이기 10구 챌린지`,
              Wedge: `30·50·80m 구간별 핀이 아닌 '낙구 지점(캐리)' 반경 5m 안착 7/10 게임`,
              Putter: `2m 클러치 10연속 성공 + 10m 롱퍼트 반경 1m 존 안착 8/10 루틴`
          };
          missions.push({
              key: `${round.id}::sg_${worstKey}`,
              label: `${sgLabelsKo[worstKey]} 집중 보완`,
              club: sgClubDefault[worstKey] || '7I',
              target: 10,
              html: `📉 <b>${bLabelNow} 기준 최대 손실은 [${sgLabelsKo[worstKey]}](-${worstLoss}타)</b>입니다 → ${drillMap[worstKey]}.`
          });
      }

      let threePuttRate = puttHoles > 0 ? (threePuttHoles / puttHoles) : 0;
      if (threePuttRate >= 0.15 || threePuttHoles >= 2) {
          missions.push({
              key: `${round.id}::three_putt`,
              label: '퍼팅 거리감(3퍼트 방지)',
              club: 'PT',
              target: 10,
              html: `🎯 쓰리펏이 ${threePuttHoles}회(${Math.round(threePuttRate*100)}%) 발생했습니다. 퍼팅매트에서 1st 펏 후 1m 이내 붙이기 거리감을 집중 점검하세요.`
          });
      }
      if (teePen >= 2 || (fwChances > 0 && (fwHits / fwChances) < 0.4)) {
          missions.push({
              key: `${round.id}::tee_pen`,
              label: '티샷 템포·에이밍 고정',
              club: 'DR',
              target: 10,
              html: `🚀 티샷 페널티(${teePen}회)·페어웨이 안착률 저하가 있었습니다. 스윙 스피드보다 체중 이동·일관된 템포와 에이밍 루틴을 먼저 고정하세요.`
          });
      }
      let scramRate = scramblingChances > 0 ? (scramblingSuccess / scramblingChances) : 1;
      if (scramblingChances >= 3 && scramRate < 0.3) {
          missions.push({
              key: `${round.id}::scrambling`,
              label: '그린 주변 숏게임(10~30m)',
              club: 'SW',
              target: 10,
              html: `⛳ 스크램블링(${Math.round(scramRate*100)}%)이 아쉬웠습니다. 그린 주변 10~30m에서 런까지 계산한 캐리 스팟 공략을 정리해 보세요.`
          });
      }
      if (dbCount >= 3) {
          missions.push({
              key: `${round.id}::double_bogey`,
              label: '트러블 탈출·레이업 컨트롤',
              club: '7I',
              target: 10,
              html: `🚨 더블보기 이상이 ${dbCount}홀 나왔습니다. 트러블 상황에서 원온 욕심 대신 보기로 막는 탈출 전략이 필요합니다.`
          });
      }
      if (missions.length === 0) {
          missions.push({
              key: `${round.id}::maintain`,
              label: '템포 유지 가벼운 워밍업',
              club: '7I',
              target: 5,
              html: `🌟 전반적으로 빈틈없는 안정적인 샷을 보여주었습니다! 현재의 좋은 템포와 리듬을 기억하며 가볍게 몸만 풀어주세요.`
          });
      }

      window.currentRoundMissionsList = missions;
      window.renderCurrentRoundMissions = function() {
          const missionContainer = document.getElementById('an-practice-missions');
          if (!missionContainer) return;
          const list = window.currentRoundMissionsList || [];
          missionContainer.innerHTML = list.map((m, idx) => {
              const prog = (typeof getMissionProgress === 'function')
                  ? getMissionProgress(m.key, m.target)
                  : { count: 0, target: m.target, completed: false, completedDate: null, lastPracticeDate: null };
              const pct = Math.min(100, Math.round((prog.count / Math.max(1, prog.target)) * 100));
              const cardCls = prog.completed
                  ? 'bg-emerald-50/90 border-emerald-300 hover:bg-emerald-100/70'
                  : 'bg-white/90 border-indigo-200 hover:bg-indigo-100/60';
              const statusBadge = prog.completed
                  ? `<span class="px-1.5 py-0.5 rounded-full bg-emerald-600 text-white text-[9px] font-black shrink-0">✅ 완료 (${prog.completedDate || prog.lastPracticeDate || ''})</span>`
                  : `<span class="px-1.5 py-0.5 rounded-full bg-indigo-100 text-indigo-700 border border-indigo-200 text-[9px] font-black shrink-0">🎯 ${prog.count}/${prog.target}샷 · 연습입력 ❯</span>`;
              const lastDateTxt = (!prog.completed && prog.lastPracticeDate)
                  ? `<span class="text-[8.5px] text-slate-400 font-semibold">최근 연습: ${prog.lastPracticeDate}</span>`
                  : `<span class="text-[8.5px] text-indigo-400 font-semibold">추천 클럽: ${m.club}</span>`;
              return `<li onclick="startPracticeForMission(${idx})" class="cursor-pointer rounded-xl border p-2.5 transition-all active:scale-[0.99] space-y-1.5 ${cardCls}">
                  <div class="text-[10.5px] leading-snug break-keep ${prog.completed ? 'text-emerald-900 line-through decoration-emerald-400/70' : 'text-indigo-900'}">${m.html}</div>
                  <div class="flex items-center justify-between gap-2 pt-0.5">
                      ${lastDateTxt}
                      ${statusBadge}
                  </div>
                  <div class="w-full h-1.5 bg-slate-200/80 rounded-full overflow-hidden">
                      <div class="h-full ${prog.completed ? 'bg-emerald-500' : 'bg-indigo-500'} transition-all duration-300" style="width:${pct}%"></div>
                  </div>
              </li>`;
          }).join('');
      };

      window.startPracticeForMission = function(idx) {
          const list = window.currentRoundMissionsList || [];
          const m = list[idx];
          if (!m) return;
          openPracticeInputModal(null, { key: m.key, label: m.label, club: m.club, target: m.target });
      };

      window.renderCurrentRoundMissions();
      if (typeof window.renderTabletRoundAIAnalysisPanel === 'function') {
          window.renderTabletRoundAIAnalysisPanel(round);
      }
      if (typeof window.renderRoundPuttMissMatrix === 'function') {
          window.renderRoundPuttMissMatrix(round);
      }

      document.getElementById('analysis-dashboard-view').classList.remove('hidden');
    }

window.toggleParDetailLayer = function(parType) {
        const layer = document.getElementById('par-detail-layer');
        if (window.currentParDetailOpen === parType && !layer.classList.contains('hidden')) { window.closeParDetailLayer(); return; }
        window.currentParDetailOpen = parType; layer.classList.remove('hidden');
        document.querySelectorAll('.par-grid-btn').forEach(el => el.classList.remove('ring-2', 'ring-emerald-400', 'border-emerald-400'));
        document.getElementById(`an-p${parType}-container`).classList.add('ring-2', 'ring-emerald-400', 'border-emerald-400');

        const round = window.currentAnalysisRound; if(!round) return;
        document.getElementById('par-detail-title').innerText = `⛳ PAR ${parType} 상세 분석`;

        let theadHtml = '';
        if (parType === 3) theadHtml = `<tr class="border-b border-slate-600 font-bold"><th class="py-1">홀</th><th class="py-1 w-[15%]">거리</th><th class="py-1 w-[20%]">티클럽</th><th class="py-1">GIR</th><th class="py-1">첫펏</th><th class="py-1 w-[12%]">스코어</th></tr>`;
        else if (parType === 4) theadHtml = `<tr class="border-b border-slate-600 font-bold"><th class="py-1">홀</th><th class="py-1 w-[15%]">거리</th><th class="py-1 w-[12%]">구질</th><th class="py-1 w-[12%]">세컨</th><th class="py-1 w-[25%]">클럽(남은거리)</th><th class="py-1">GIR</th><th class="py-1 w-[12%]">스코어</th></tr>`;
        else if (parType === 5) theadHtml = `<tr class="border-b border-slate-600 font-bold"><th class="py-1">홀</th><th class="py-1 w-[15%]">거리</th><th class="py-1 w-[12%]">구질</th><th class="py-1 w-[20%]">세컨클럽</th><th class="py-1 w-[15%]">3rd거리</th><th class="py-1">GIR</th><th class="py-1 w-[12%]">스코어</th></tr>`;
        document.getElementById('par-detail-thead').innerHTML = theadHtml;

        let tbodyHtml = ''; let sumScore = 0, holeCount = 0, girCount = 0, firCount = 0;

        for(let h=1; h<=18; h++) {
            if (round.pars[h] === parType && round.scores[h] > 0) {
                holeCount++; const score = round.scores[h]; sumScore += score; const shots = (round.shotDetails[h] || []).filter(s => s && !s.isMulligan);
                const dist = shots.length > 0 ? shots[0].distance : round.holeDistances[h];
                let teeClub = '-', teeTraj = '-', secLie = '-', secClub = '-', secDist = '-', thirdDist = '-', firstPuttDist = '-';
                let pCount = 0, puttIdx = -1;

                shots.forEach((s, idx) => {
                    let c = s.club; let l = s.landing; let t = s.trajectory; if(isHoleIn(c) || isConcede(c)) return;
                    if (idx === 0) { teeClub = c; teeTraj = t; }
                    if (idx === 1) { secClub = c; secLie = l; secDist = s.distance; }
                    if (idx === 2) { thirdDist = s.distance; }

                    if (isPutter(c)) { if (puttIdx === -1) { puttIdx = idx; firstPuttDist = s.distance + 'm'; } } 
                    else if (isConcede(c)) { if (puttIdx === -1) { puttIdx = idx; firstPuttDist = '1.0m'; } } 
                    else if (isHoleIn(c)) { if (puttIdx === -1) { puttIdx = idx; firstPuttDist = '0m'; } }
                });

                let targetIdx = parType - 3; let actualGirIdx = -1;
                for(let i=0; i<=targetIdx; i++) {
                    if(shots[i]) {
                        let isGreenHit = false;
                        if(shots[i+1]) { if (isGreen(shots[i+1].landing) || isPutter(shots[i+1].club) || isHoleIn(shots[i+1].club) || isConcede(shots[i+1].club)) isGreenHit = true; } 
                        else if (isHoleIn(shots[i].club) || isConcede(shots[i].club)) isGreenHit = true;
                        if (isGreenHit) { actualGirIdx = i; break; }
                    }
                }
                let isGirSuccess = actualGirIdx !== -1;
                if (isGirSuccess && shots[actualGirIdx] && !isPenalty(shots[actualGirIdx].club) && !isSpecialTee(shots[actualGirIdx].club)) girCount++;
                if ((parType === 4 || parType === 5) && shots[1] && isFairway(shots[1].landing)) firCount++;
                
                const formatGIR = g => g ? `<span class="text-emerald-400 font-black">O</span>` : `<span class="text-slate-500">X</span>`;
                let tr = '';
                
                if (parType === 3) tr = `<tr class="hover:bg-slate-700 transition-colors"><td class="py-1.5 font-bold">${h}H</td><td>${dist}m</td><td>${teeClub}</td><td>${formatGIR(isGirSuccess)}</td><td>${firstPuttDist}</td><td class="text-sm">${formatScoreRelative(score, parType)}</td></tr>`;
                else if (parType === 4) tr = `<tr class="hover:bg-slate-700 transition-colors"><td class="py-1.5 font-bold">${h}H</td><td>${dist}m</td><td>${formatTraj(teeTraj)}</td><td>${formatLie(secLie)}</td><td><span class="font-bold">${secClub}</span> <span class="text-[8px] text-slate-400">(${secDist}m)</span></td><td>${formatGIR(isGirSuccess)}</td><td class="text-sm">${formatScoreRelative(score, parType)}</td></tr>`;
                else if (parType === 5) tr = `<tr class="hover:bg-slate-700 transition-colors"><td class="py-1.5 font-bold">${h}H</td><td>${dist}m</td><td>${formatTraj(teeTraj)}</td><td>${secClub}</td><td><span class="text-amber-100">${thirdDist !== '-' ? thirdDist+'m' : '-'}</span></td><td>${formatGIR(isGirSuccess)}</td><td class="text-sm">${formatScoreRelative(score, parType)}</td></tr>`;
                
                tbodyHtml += tr;
            }
        }
        document.getElementById('par-detail-tbody').innerHTML = tbodyHtml;

        let avg = holeCount > 0 ? (sumScore / holeCount).toFixed(1) : 0; let girRate = holeCount > 0 ? Math.round((girCount / holeCount)*100) : 0; let firRate = holeCount > 0 ? Math.round((firCount / holeCount)*100) : 0;
        let summaryHtml = `<span>평균: <span class="text-amber-400">${avg}타</span></span> <span class="text-slate-500">|</span> <span>GIR: <span class="text-emerald-400">${girRate}%</span></span>`;
        if (parType !== 3) summaryHtml += ` <span class="text-slate-500">|</span> <span>FIR: <span class="text-emerald-400">${firRate}%</span></span>`;
        document.getElementById('par-detail-summary').innerHTML = summaryHtml; layer.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    };

    window.closeParDetailLayer = function() {
        document.getElementById('par-detail-layer').classList.add('hidden'); window.currentParDetailOpen = null;
        document.querySelectorAll('.par-grid-btn').forEach(el => el.classList.remove('ring-2', 'ring-emerald-400', 'border-emerald-400'));
    };

   // 티샷 비거리 및 방향 분포 모달
// 티샷 비거리 및 방향 분포 모달
    window.toggleTeeShotLayer = function() {
        const layer = document.getElementById('tee-shot-detail-layer');
        if (!layer.classList.contains('hidden')) { layer.classList.add('hidden'); return; }
        
        layer.innerHTML = `
            <button onclick="closeTeeShotLayer()" class="absolute top-2 right-3 text-slate-400 hover:text-white font-bold text-xl">×</button>
            <h5 class="text-[12px] font-black text-blue-400 mb-2 border-b border-slate-600 pb-1.5">🚀 티샷 궤적 및 비거리 분포</h5>
            <div class="w-full h-56 relative mt-2"><canvas id="tee-shot-scatter-canvas"></canvas></div>
            <div class="mt-4 grid grid-cols-2 gap-2 text-[10px] text-slate-300 bg-slate-900 p-2.5 rounded-lg">
                <div class="flex flex-col gap-1.5">
                    <div class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-full border border-white bg-blue-500"></span> 페어웨이 (원)</div>
                    <div class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 bg-emerald-500" style="clip-path: polygon(50% 0%, 0% 100%, 100% 100%);"></span> 러프 (녹색 세모)</div>
                    <div class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 bg-yellow-500" style="clip-path: polygon(50% 0%, 0% 100%, 100% 100%);"></span> 벙커 (노란 세모)</div>
                </div>
                <div class="flex flex-col gap-1.5">
                    <div class="flex items-center gap-1.5"><span class="text-red-500 font-normal text-[14px] leading-none">×</span> 해저드/OB (빨간 X)</div>
                    <div class="flex items-center gap-1"><span class="text-red-400 font-bold">■</span> 슬라이스 계열 선</div>
                    <div class="flex items-center gap-1"><span class="text-blue-400 font-bold">■</span> 훅/드로우 계열 선</div>
                </div>
            </div>
        `;
        layer.classList.remove('hidden');

        const round = window.currentAnalysisRound; if(!round) return;
        let scatterData = [];
        
        const trajColorMap = { 'SL':'#ef4444', 'PSL':'#f87171', 'PS':'#fca5a5', 'FD':'#fda4af', 'ST':'#3b82f6', 'TP':'#3b82f6', 'DW':'#93c5fd', 'DR':'#93c5fd', 'PL':'#60a5fa', 'PHK':'#3b82f6', 'HK':'#1d4ed8', 'DF':'#ea580c', 'AP':'#10b981' };

        for(let h=1; h<=18; h++) {
            if(round.pars[h] === 3) continue; 
            const shots = (round.shotDetails[h] || []).filter(s => s && !s.isMulligan);
            if(shots.length > 0) {
                let firstShot = shots[0];
                if(isDriver(firstShot.club)) {
                    let distTraveled = Math.max(firstShot.distance - (shots[1] ? shots[1].distance : 0), 0);
                    let traj = firstShot.trajectory || 'ST'; 
                    
                    let lie = (shots[1] && shots[1].landing) ? shots[1].landing : 'FW';
                    let isDead = shots[1] && (isPenalty(shots[1].club) || isSpecialTee(shots[1].club));
                    
                    let shape = 'circle';
                    let pointColor = '#3b82f6'; 
                    let borderColor = '#2563eb';
                    let zone = 'FW';

                    if (isDead || lie === 'HZ' || lie === 'OB' || lie.includes('해저드') || lie.includes('페널티')) {
                        shape = 'crossRot'; pointColor = '#ef4444'; borderColor = '#dc2626'; zone = 'PENALTY';
                    } else if (lie === 'FWB' || lie === 'GRB' || lie.includes('벙커')) {
                        shape = 'triangle'; pointColor = '#eab308'; borderColor = '#ca8a04'; zone = 'BUNKER';
                    } else if (lie === 'RH' || lie === 'RF' || lie.includes('러프')) {
                        shape = 'triangle'; pointColor = '#10b981'; borderColor = '#059669'; zone = 'ROUGH';
                    }

                    // 🔥 1. 라이(존)에 따른 가로 분산(Spread) 밴드 설정
                    // 센터(5.0)를 기준으로 멀어지는 폭을 수학적으로 제한합니다.
                    let minMag = 0, maxMag = 0;
                    if (zone === 'PENALTY') { 
                        minMag = 2.4; maxMag = 2.8; // 기존 슬라이스 한계점 대비 30% 안쪽으로 들어옴
                    } else if (zone === 'BUNKER') { 
                        minMag = 1.7; maxMag = 2.1; 
                    } else if (zone === 'ROUGH') { 
                        minMag = 0.9; maxMag = 1.5; 
                    } else { 
                        minMag = 0.1; maxMag = 0.7; // 페어웨이는 중앙 근처
                    }

                    // 🔥 2. 스탠스에 따른 좌우 방향(Dir) 결정
                    let dir = 0;
                    let isSliceTraj = ['SL', 'PSL', 'PS', 'FD'].includes(traj);
                    let isHookTraj = ['HK', 'PHK', 'PL', 'DW', 'DR'].includes(traj);
                    
                    if (window.playerStance === 'Right') {
                        if (isSliceTraj) dir = 1; // Right-handed slice goes right
                        else if (isHookTraj) dir = -1; // Hook goes left
                        else dir = Math.random() < 0.5 ? -1 : 1; 
                    } else { // Left-handed
                        if (isSliceTraj) dir = -1; // Left-handed slice goes left
                        else if (isHookTraj) dir = 1; // Hook goes right
                        else dir = Math.random() < 0.5 ? -1 : 1; 
                    }
                    if (zone === 'FW' && (!isSliceTraj && !isHookTraj)) { minMag = 0.0; maxMag = 0.3; }

                    // 🔥 3. 샷마다 밴드 내에서 무작위로 위치시켜 자연스러운 탄착군 형성 (기존 억지 분산 로직 삭제)
                    let mag = minMag + (Math.random() * (maxMag - minMag));
                    let xVal = 5 + (dir * mag);

                    scatterData.push({ 
                        x: xVal, 
                        y: distTraveled, 
                        hole: h, 
                        shape: shape, 
                        bgColor: pointColor, 
                        borderColor: borderColor,
                        trajColor: trajColorMap[traj] || '#3b82f6',
                        trajType: traj
                    });
                }
            }
        }

        const ctx = document.getElementById('tee-shot-scatter-canvas').getContext('2d'); 
        if(myCharts['tee-scatter']) myCharts['tee-scatter'].destroy();
        
        myCharts['tee-scatter'] = new Chart(ctx, {
            type: 'scatter', 
            data: { 
                datasets: [{ 
                    data: scatterData, 
                    pointStyle: scatterData.map(d => d.shape), 
                    pointBackgroundColor: scatterData.map(d => d.bgColor), 
                    pointBorderColor: scatterData.map(d => d.borderColor),
                    backgroundColor: scatterData.map(d => d.bgColor), 
                    borderColor: scatterData.map(d => d.borderColor), 
                    pointRadius: 6,      
                    hoverRadius: 8,      
                    borderWidth: 1.5     
                }] 
            },
            options: {
                responsive: true, maintainAspectRatio: false,
                plugins: { legend: { display: false } }, 
                scales: { 
                    x: { min: 0.5, max: 9.5, ticks: { callback: val => ['', 'SL', 'PSL', 'PS', 'FD', 'ST', 'DW', 'PL', 'PHK', 'HK'][val] || '', font: {size:9} }, grid: {display:false} },
                    y: { grid: { color: '#334155', lineWidth: 0.5 }, ticks: { stepSize: 50, font: {size:10}, color: '#64748b' } }
                }
            },
            plugins: [{
                id: 'drawTrajectoryAndText',
                beforeDatasetsDraw(chart) {
                    const ctx = chart.ctx; const meta = chart.getDatasetMeta(0);
                    const unitX = chart.scales.x.getPixelForValue(6) - chart.scales.x.getPixelForValue(5); 

                    chart.data.datasets[0].data.forEach((dp, i) => {
                        const point = meta.data[i];
                        if (!point) return;
                        const start = { x: chart.scales.x.getPixelForValue(5), y: chart.scales.y.getPixelForValue(0) }; 
                        
                        // 공이 착지한 최종 좌표를 기준으로 역산 (페어웨이 슬라이스는 덜 휘고, OB 슬라이스는 크게 휨)
                        const distX = point.x - start.x;
                        const distY = point.y - start.y;

                        let cp1x, cp1y, cp2x, cp2y;

                        if (dp.trajType === 'ST' || dp.trajType === 'TP' || dp.trajType === 'PS' || dp.trajType === 'PL') {
                            cp1x = start.x + distX * 0.3; cp1y = start.y + distY * 0.3;
                            cp2x = start.x + distX * 0.7; cp2y = start.y + distY * 0.7;
                        
                        } else if (dp.trajType === 'FD' || dp.trajType === 'DW' || dp.trajType === 'DR') {
                            let offset = ['FD'].includes(dp.trajType) ? (unitX * 0.8) : (-unitX * 0.8); 
                            cp1x = start.x + offset; 
                            cp1y = start.y + distY * 0.4;
                            cp2x = point.x + offset * 0.3; 
                            cp2y = start.y + distY * 0.8;
                        
                        } else if (dp.trajType === 'SL' || dp.trajType === 'HK') {
                            cp1x = start.x + distX * 0.15; 
                            cp1y = start.y + distY * 0.4;
                            cp2x = start.x + distX * 0.5; 
                            cp2y = start.y + distY * 0.8;
                        
                        } else if (dp.trajType === 'PSL' || dp.trajType === 'PHK') {
                            cp1x = start.x + distX * 0.6; 
                            cp1y = start.y + distY * 0.4;
                            cp2x = start.x + distX * 0.85; 
                            cp2y = start.y + distY * 0.8; 
                        }

                        ctx.beginPath();
                        ctx.strokeStyle = dp.trajColor + 'C0'; 
                        ctx.lineWidth = 1.5; 
                        ctx.moveTo(start.x, start.y);
                        ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, point.x, point.y);
                        ctx.stroke();
                    });
                },
                afterDatasetsDraw(chart) {
                    const ctx = chart.ctx; const meta = chart.getDatasetMeta(0);
                    chart.data.datasets[0].data.forEach((dp, i) => {
                        const point = meta.data[i];
                        if (!point) return;
                        
                        ctx.fillStyle = '#ffffff'; 
                        ctx.font = 'normal 8.5px sans-serif'; 
                        ctx.textAlign = 'center';
                        ctx.textBaseline = 'middle';
                        
                        let textY = point.y;
                        if (dp.shape === 'triangle') textY += 2; 
                        
                        if (dp.shape === 'crossRot') {
                            ctx.shadowColor = 'rgba(0,0,0,0.6)'; 
                            ctx.shadowBlur = 2;
                            ctx.fillText(dp.hole, point.x, point.y - 10); 
                            ctx.shadowBlur = 0;
                        } else {
                            ctx.fillText(dp.hole, point.x, textY);
                        }
                    });
                }
            }]
        });
    };
        // 티샷거리 및 방향분포 모달 끝

        // 퍼트분석 모달 시작
window.togglePuttCountLayer = function() {
        document.getElementById('putt-dist-detail-layer').classList.add('hidden');
        document.getElementById('putt-count-detail-layer').classList.toggle('hidden');
    };
    window.closePuttCountLayer = function() {
        document.getElementById('putt-count-detail-layer').classList.add('hidden');
    };
    window.togglePuttDistLayer = function() {
        document.getElementById('putt-count-detail-layer').classList.add('hidden');
        document.getElementById('putt-dist-detail-layer').classList.toggle('hidden');
    };
    window.closePuttDistLayer = function() {
        document.getElementById('putt-dist-detail-layer').classList.add('hidden');
    };
        // 퍼트 분석 모달 끝


    window.closeTeeShotLayer = function() { document.getElementById('tee-shot-detail-layer').classList.add('hidden'); };

window.toggleGIRLayer = function() {
        closeMissedGIRLayer(); closeScoringLayer();
        const layer = document.getElementById('gir-detail-layer'); if (!layer.classList.contains('hidden')) { layer.classList.add('hidden'); return; }
        layer.classList.remove('hidden');

        const round = window.currentAnalysisRound; if(!round) return;

        let tbodyHtml = '';
        for(let h=1; h<=18; h++) {
            if(round.scores[h] === 0) continue;
            const pVal = round.pars[h]; const score = round.scores[h]; const shots = (round.shotDetails[h] || []).filter(s => s && !s.isMulligan);

            let firstPuttDist = '-'; let puttCount = 0; let puttIdx = -1;
            shots.forEach((s, idx) => {
                let c = s.club;
                if (isPutter(c)) { puttCount++; if (puttIdx === -1) { puttIdx = idx; firstPuttDist = s.distance + 'm'; } } 
                else if (isConcede(c)) { puttCount++; if (puttIdx === -1) { puttIdx = idx; firstPuttDist = '1.0m'; } } 
                else if (isHoleIn(c)) { if (puttIdx === -1) { puttIdx = idx; firstPuttDist = '0m'; } }
            });

            let targetIdx = pVal - 3; let actualGirIdx = -1;
            for(let i=0; i<=targetIdx; i++) {
                if(shots[i]) {
                    let isGreenHit = false;
                    if(shots[i+1]) { if (isGreen(shots[i+1].landing) || isPutter(shots[i+1].club) || isHoleIn(shots[i+1].club) || isConcede(shots[i+1].club)) isGreenHit = true; } 
                    else if (isHoleIn(shots[i].club) || isConcede(shots[i].club)) isGreenHit = true;
                    if (isGreenHit) { actualGirIdx = i; break; }
                }
            }

            let isGirSuccess = actualGirIdx !== -1; let evalIdx = isGirSuccess ? actualGirIdx : targetIdx; let evalShot = shots[evalIdx];

            if (isGirSuccess && evalShot && !isPenalty(evalShot.club) && !isSpecialTee(evalShot.club)) {
                let attemptClub = evalShot.club; let attemptDist = evalShot.distance;
                let attemptLie = evalIdx === 0 ? 'TEE' : (evalShot.undulation === '트러블' ? 'TR' : evalShot.landing);
                let uTxt = (evalShot.undulation && evalShot.undulation !== '평지' && evalShot.undulation !== '트러블') ? `·${evalShot.undulation.replace('발끝오르막','발↑').replace('발끝내리막','발↓')}` : '';
                
                tbodyHtml += `<tr class="hover:bg-slate-700 transition-colors">
                    <td class="py-1.5 font-bold">${h}H <span class="text-[8px] text-gray-400">(${pVal})</span></td>
                    <td class="leading-tight py-1"><span class="font-bold">${attemptClub}</span><br><span class="text-[8px] text-gray-400">${formatLie(attemptLie)}${uTxt}</span></td><td>${attemptDist}m</td><td class="text-emerald-300">${firstPuttDist}</td>
                    <td class="text-amber-100 font-bold">${puttCount}</td><td class="text-sm">${formatScoreRelative(score, pVal)}</td>
                </tr>`;
            }
        }
        if(tbodyHtml === '') tbodyHtml = '<tr><td colspan="6" class="py-4 text-slate-500 font-bold">GIR에 성공한 홀이 없습니다.</td></tr>';
        document.getElementById('gir-detail-tbody').innerHTML = tbodyHtml; layer.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    };
    window.closeGIRLayer = function() { document.getElementById('gir-detail-layer').classList.add('hidden'); };

    window.toggleScoringLayer = function() {
        closeGIRLayer(); closeMissedGIRLayer();
        const layer = document.getElementById('scoring-detail-layer'); if (!layer.classList.contains('hidden')) { layer.classList.add('hidden'); return; }
        layer.classList.remove('hidden');

        const round = window.currentAnalysisRound; if(!round) return;
        let tbodyHtml = ''; let sChances = 0, sHits = 0, sumFirstPutt = 0, hitPuttCount = 0;

        for(let h=1; h<=18; h++) {
            if(round.scores[h] === 0) continue;
            const pVal = round.pars[h]; const score = round.scores[h]; const shots = round.shotDetails[h] || [];

            let firstPuttDist = '-'; let puttIdx = -1;
            shots.forEach((s, idx) => {
                let c = s.club;
                if (isPutter(c) && puttIdx === -1) { puttIdx = idx; firstPuttDist = s.distance + 'm'; }
                else if (isConcede(c) && puttIdx === -1) { puttIdx = idx; firstPuttDist = '1.0m'; }
                else if (isHoleIn(c) && puttIdx === -1) { puttIdx = idx; firstPuttDist = '0m'; }
            });

            if (pVal === 3) continue; 
            let stdIdx = pVal - 3; let stdShot = (stdIdx >= 0 && shots[stdIdx]) ? shots[stdIdx] : null; let isStdValid = stdShot && !isPenalty(stdShot.club) && !isSpecialTee(stdShot.club);

            if (isStdValid && stdShot.distance <= 100) {
                sChances++; let attemptClub = stdShot.club; let attemptDist = stdShot.distance; let attemptLie = stdIdx === 0 ? '티박스' : stdShot.landing;
                
                let resultLie = '-'; let resultDist = shots[stdIdx + 1] ? shots[stdIdx + 1].distance : 0;
                if (shots[stdIdx + 1]) {
                    if (isPutter(shots[stdIdx + 1].club) || isHoleIn(shots[stdIdx + 1].club) || isConcede(shots[stdIdx + 1].club)) resultLie = 'GR'; else resultLie = shots[stdIdx + 1].landing;
                } else if (isHoleIn(stdShot.club) || isConcede(stdShot.club)) { resultLie = 'GR'; resultDist = 0; }
                
                let landedOnGreen = (resultLie === 'GR' || isGreen(resultLie));
                if (landedOnGreen) { sHits++; if (firstPuttDist !== '-') { sumFirstPutt += parseFloat(firstPuttDist); hitPuttCount++; } }
                let hitHtml = landedOnGreen ? `<span class="text-emerald-400 font-black">O</span>` : `<span class="text-slate-500">X</span>`;

                tbodyHtml += `<tr class="hover:bg-slate-700 transition-colors">
                    <td class="py-1.5 font-bold">${h}H <span class="text-[8px] text-gray-400">(${pVal})</span></td>
                    <td class="leading-tight py-1">${attemptDist}m<br><span class="text-[8px] text-gray-400">(${attemptClub}, ${formatLie(attemptLie)})</span></td>
                    <td class="leading-tight py-1">${formatLie(resultLie)}<br><span class="text-[8px] text-gray-400">(${landedOnGreen ? '0' : resultDist}m)</span></td>
                    <td>${hitHtml}</td><td class="text-emerald-300">${firstPuttDist}</td><td class="text-sm">${formatScoreRelative(score, pVal)}</td>
                </tr>`;
            }
        }
        if(tbodyHtml === '') tbodyHtml = '<tr><td colspan="6" class="py-4 text-slate-500 font-bold">100m 이하 스코어링 시도 기록이 없습니다.</td></tr>';
        document.getElementById('scoring-detail-tbody').innerHTML = tbodyHtml;
        let hitRate = sChances > 0 ? Math.round((sHits/sChances)*100) : 0; let avgPutt = hitPuttCount > 0 ? (sumFirstPutt/hitPuttCount).toFixed(1) : 0;
        document.getElementById('scoring-detail-summary').innerHTML = `<span>💡 추천 지표: <span class="text-emerald-400">100m 이내 안착률 ${hitRate}%</span></span><span class="text-slate-500">|</span><span>적중 시 평균 첫 펏: <span class="text-emerald-400">${avgPutt}m</span></span>`;
        layer.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    };
    window.closeScoringLayer = function() { document.getElementById('scoring-detail-layer').classList.add('hidden'); };

    window.toggleMissedGIRLayer = function() {
        closeGIRLayer(); closeScoringLayer();
        const layer = document.getElementById('missed-gir-detail-layer'); if (!layer.classList.contains('hidden')) { layer.classList.add('hidden'); return; }
        layer.classList.remove('hidden');

        const round = window.currentAnalysisRound; if(!round) return;

        let tbodyHtml = '';
        for(let h=1; h<=18; h++) {
            if(round.scores[h] === 0) continue;
            const pVal = round.pars[h]; const score = round.scores[h]; const shots = (round.shotDetails[h] || []).filter(s => s && !s.isMulligan);

            let firstPuttDist = '-'; let puttIdx = -1;
            shots.forEach((s, idx) => {
                let c = s.club;
                if (isPutter(c)) { if (puttIdx === -1) { puttIdx = idx; firstPuttDist = s.distance + 'm'; } } 
                else if (isConcede(c)) { if (puttIdx === -1) { puttIdx = idx; firstPuttDist = '1.0m'; } } 
                else if (isHoleIn(c)) { if (puttIdx === -1) { puttIdx = idx; firstPuttDist = '0m'; } }
            });

            let stdIdx = pVal - 3; let actualGirIdx = -1;
            for(let i=0; i<=stdIdx; i++) {
                if(shots[i]) {
                    let isGreenHit = false;
                    if(shots[i+1]) { if (isGreen(shots[i+1].landing) || isPutter(shots[i+1].club) || isHoleIn(shots[i+1].club) || isConcede(shots[i+1].club)) isGreenHit = true; } 
                    else if (isHoleIn(shots[i].club) || isConcede(shots[i].club)) isGreenHit = true;
                    if (isGreenHit) { actualGirIdx = i; break; }
                }
            }

            let isGirSuccess = actualGirIdx !== -1; let stdShot = (stdIdx >= 0 && shots[stdIdx]) ? shots[stdIdx] : null; let isStdValid = stdShot && !isPenalty(stdShot.club) && !isSpecialTee(stdShot.club);

            if (isStdValid && !isGirSuccess) {
                let attemptClub = stdShot.club; let attemptDist = stdShot.distance;
                let attemptLie = stdIdx === 0 ? 'TEE' : (stdShot.undulation === '트러블' ? 'TR' : stdShot.landing);
                let uTxt = (stdShot.undulation && stdShot.undulation !== '평지' && stdShot.undulation !== '트러블') ? `·${stdShot.undulation.replace('발끝오르막','발↑').replace('발끝내리막','발↓')}` : '';
                let resultLie = '-'; let resultDist = shots[stdIdx + 1] ? shots[stdIdx + 1].distance : 0;
                if (shots[stdIdx + 1]) {
                    if (isPutter(shots[stdIdx + 1].club) || isHoleIn(shots[stdIdx + 1].club) || isConcede(shots[stdIdx + 1].club)) resultLie = 'GR'; else resultLie = shots[stdIdx + 1].landing;
                } else if (isHoleIn(stdShot.club) || isConcede(stdShot.club)) { resultLie = 'GR'; resultDist = 0; }

                let lostStrokes = 0;
                for (let i = stdIdx + 1; i < shots.length; i++) { let c = shots[i].club; if (isPutter(c) || isHoleIn(c) || isConcede(c)) break; lostStrokes++; if (isGreen(shots[i].landing)) break; }
                let extraStrokesHtml = lostStrokes > 0 ? `<span class="text-red-400 font-black">+${lostStrokes}</span>` : `<span class="text-slate-400">0</span>`;

                tbodyHtml += `<tr class="hover:bg-slate-700 transition-colors">
                    <td class="py-1.5 font-bold">${h}H <span class="text-[8px] text-gray-400">(${pVal})</span></td>
                    <td class="leading-tight py-1">${attemptDist}m<br><span class="text-[8px] text-gray-400">(${attemptClub}, ${formatLie(attemptLie)}${uTxt})</span></td>
                    <td class="leading-tight py-1">${formatLie(resultLie)}<br><span class="text-[8px] text-gray-400">(${resultDist}m)</span></td>
                    <td class="font-bold text-amber-300 text-sm">${extraStrokesHtml}</td><td class="text-emerald-300">${firstPuttDist}</td><td class="text-sm">${formatScoreRelative(score, pVal)}</td>
                </tr>`;
            }
        }
        if(tbodyHtml === '') tbodyHtml = '<tr><td colspan="6" class="py-4 text-slate-500 font-bold">GIR 미적중 및 유효한 어프로치 기록이 없습니다.</td></tr>';
        document.getElementById('missed-gir-detail-tbody').innerHTML = tbodyHtml; layer.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    };
    window.closeMissedGIRLayer = function() { document.getElementById('missed-gir-detail-layer').classList.add('hidden'); };

    window.togglePenaltyLayer = function() {
        const layer = document.getElementById('penalty-detail-layer');
        if (!layer.classList.contains('hidden')) { layer.classList.add('hidden'); return; }
        layer.classList.remove('hidden');

        const round = window.currentAnalysisRound; if(!round) return;

        let penaltyEvents = [];

        for(let h=1; h<=18; h++) {
            if(round.scores[h] === 0) continue;
            const pVal = round.pars[h]; const score = round.scores[h]; const shots = round.shotDetails[h] || [];

            for (let idx = 0; idx < shots.length; idx++) {
                let s = shots[idx];

                if (isPenalty(s.club) || isSpecialTee(s.club) || isPutter(s.club) || isHoleIn(s.club) || isConcede(s.club)) continue;

                let attemptClub = s.club;
                let attemptDist = s.distance;
                let attemptLie = idx === 0 ? '티박스' : s.landing;
                let traj = s.trajectory;
                let isTop = (traj === 'TP');

                let isOB = false;
                let isHZ = false;
                let hasST = false;

                let next = shots[idx+1];
                if (next && isPenalty(next.club)) {
                    let resultLie = next.landing;
                    if (resultLie.includes('OB')) isOB = true;
                    else isHZ = true;
                    
                    let nextNext = shots[idx+2];
                    if (nextNext && isSpecialTee(nextNext.club)) {
                        hasST = true;
                    }
                }

                if (isOB || isHZ || isTop) {
                    let type = isOB ? 'OB' : (isHZ ? 'HZ' : 'TP');
                    penaltyEvents.push({
                        hole: h,
                        par: pVal,
                        score: score,
                        attemptClub: attemptClub,
                        attemptDist: attemptDist,
                        attemptLie: attemptLie,
                        traj: traj,
                        type: type,
                        hasST: hasST
                    });
                }
            }
        }

        let html = '';
        let obEvents = penaltyEvents.filter(e => e.type === 'OB');
        let hzEvents = penaltyEvents.filter(e => e.type === 'HZ');
        let tpEvents = penaltyEvents.filter(e => e.type === 'TP');

        const renderRow = (e) => {
            let trajFmt = formatTraj(e.traj);
            if (e.traj === 'TP') trajFmt = '<span class="text-amber-500 font-bold">탑핑</span>';
            let lostStrokes = e.score - e.par;
            let holeScoreText = lostStrokes > 0 ? `+${lostStrokes}` : (lostStrokes === 0 ? 'E' : lostStrokes);

            let directLoss = '';
            if (e.type === 'OB') {
                if (e.hasST) directLoss = '<span class="text-red-400 font-black">+1 / +1벌타</span>';
                else directLoss = '<span class="text-red-400 font-black">+1벌타</span>';
            }
            else if (e.type === 'HZ') directLoss = '<span class="text-blue-400 font-black">+1벌타</span>';
            else if (e.type === 'TP') directLoss = '<span class="text-amber-500 font-black">+1타로스</span>';

            return `<tr class="hover:bg-slate-700 transition-colors border-b border-slate-700">
                <td class="py-2.5 font-bold text-slate-300">${e.hole}H <span class="text-[8px] text-gray-400">(${e.par})</span></td>
                <td class="font-bold text-emerald-300">${e.attemptClub}</td>
                <td class="leading-tight py-1">${e.attemptDist}m<br><span class="text-[8px] text-gray-400">(${formatLie(e.attemptLie)})</span></td>
                <td class="leading-tight py-1 text-[11px]">${trajFmt}</td>
                <td class="text-[12px] leading-tight pt-1">${directLoss}<br><span class="text-[8px] font-normal text-gray-400">(홀최종: ${holeScoreText})</span></td>
            </tr>`;
        };

        if (obEvents.length > 0) {
            let obTotal = obEvents.reduce((sum, e) => sum + (e.hasST ? 2 : 1), 0);
            html += `<tr class="bg-slate-900"><td colspan="5" class="py-1.5 text-left px-3 text-[10px] font-black text-red-400 border-b border-slate-600">🔴 OB (Out of Bounds) <span class="text-white bg-red-500 px-1.5 py-0.5 rounded-full ml-1 text-[8px]">총 ${obTotal}벌타</span></td></tr>`;
            obEvents.forEach(e => { html += renderRow(e); });
        }
        if (hzEvents.length > 0) {
            html += `<tr class="bg-slate-900"><td colspan="5" class="py-1.5 text-left px-3 text-[10px] font-black text-blue-400 border-b border-slate-600">🌊 페널티 구역 (Hazard) <span class="text-white bg-blue-500 px-1.5 py-0.5 rounded-full ml-1 text-[8px]">총 ${hzEvents.length}벌타</span></td></tr>`;
            hzEvents.forEach(e => { html += renderRow(e); });
        }
        if (tpEvents.length > 0) {
            html += `<tr class="bg-slate-900"><td colspan="5" class="py-1.5 text-left px-3 text-[10px] font-black text-amber-500 border-b border-slate-600">⚠️ 탑핑 (Topping) <span class="text-white bg-amber-600 px-1.5 py-0.5 rounded-full ml-1 text-[8px]">총 ${tpEvents.length}로스</span></td></tr>`;
            tpEvents.forEach(e => { html += renderRow(e); });
        }

        if(html === '') html = '<tr><td colspan="5" class="py-4 text-slate-500 font-bold">페널티 샷 기록이 없습니다.</td></tr>';
        document.getElementById('penalty-detail-tbody').innerHTML = html; 
        layer.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    };
    window.closePenaltyLayer = function() { document.getElementById('penalty-detail-layer').classList.add('hidden'); };

    window.toggleBunkerLayer = function() {
        const layer = document.getElementById('bunker-detail-layer');
        if (!layer.classList.contains('hidden')) { layer.classList.add('hidden'); return; }
        layer.classList.remove('hidden');

        const round = window.currentAnalysisRound; if(!round) return;

        let bunkerEvents = [];

        for(let h=1; h<=18; h++) {
            if(round.scores[h] === 0) continue;
            const pVal = round.pars[h]; const score = round.scores[h]; const shots = round.shotDetails[h] || [];

            for (let idx = 0; idx < shots.length; idx++) {
                let s = shots[idx];
                
                // Identify the shot FROM the bunker
                if (isBunker(s.landing)) {
                    let bunkerType = isFWBunker(s.landing) ? 'FWB' : 'GRB';
                    
                    let bunkerShotIdx = idx; // 🔥 FIX: 벙커 샷 자체를 가져옴 (idx + 1 아님!)
                    let bunkerShot = shots[bunkerShotIdx];
                    if (!bunkerShot) continue; 
                    
                    let attemptClub = bunkerShot.club;
                    let attemptDist = bunkerShot.distance;
                    let attemptTraj = bunkerShot.trajectory;
                    
                    let isPar3 = (pVal === 3);
                    let isPar5Second = (pVal === 5 && bunkerShotIdx === 1);
                    let targetLies = isPar5Second ? ['FW', 'GR'] : ['GR'];
                    
                    let strokesUsed = 0;
                    let achievedTargetOnFirstTry = false;
                    
                    for (let k = bunkerShotIdx; k < shots.length; k++) {
                        let currentShot = shots[k];
                        if (isPenalty(currentShot.club)) { strokesUsed++; continue; }
                        strokesUsed++;
                        
                        let nextShot = shots[k+1];
                        let lieAfterShot = '-';
                        if (nextShot) {
                            if (isPutter(nextShot.club) || isHoleIn(nextShot.club) || isConcede(nextShot.club)) lieAfterShot = 'GR';
                            else lieAfterShot = nextShot.landing;
                        } else if (isHoleIn(currentShot.club) || isConcede(currentShot.club)) {
                            lieAfterShot = 'GR';
                        }
                        
                        // Check if the VERY FIRST escape shot hit the target
                        if (k === bunkerShotIdx) {
                            if (targetLies.includes(lieAfterShot) || isGreen(lieAfterShot)) {
                                achievedTargetOnFirstTry = true;
                            }
                        }

                        if (targetLies.includes(lieAfterShot) || isGreen(lieAfterShot) || lieAfterShot.includes('OB') || lieAfterShot.includes('HZ')) {
                            break;
                        }
                    }
                    
                    let loss = strokesUsed - 1;
                    if (loss < 0) loss = 0;
                    
                    let isSuccess = achievedTargetOnFirstTry;
                    if (isPar3) {
                        isSuccess = (score <= pVal);
                        loss = Math.max(0, score - pVal);
                    }

                    bunkerEvents.push({
                        hole: h,
                        par: pVal,
                        score: score,
                        bunkerType: bunkerType,
                        attemptClub: attemptClub,
                        attemptDist: attemptDist,
                        attemptTraj: attemptTraj,
                        loss: loss,
                        isSuccess: isSuccess
                    });
                }
            }
        }

        let html = '';
        let fwbEvents = bunkerEvents.filter(e => e.bunkerType === 'FWB');
        let grbEvents = bunkerEvents.filter(e => e.bunkerType === 'GRB');

        const renderRow = (e) => {
            let successHtml = e.isSuccess ? `<span class="text-emerald-400 font-black">O</span>` : `<span class="text-slate-500 font-bold">X</span>`;
            let lossHtml = e.loss > 0 ? `<span class="text-red-400 font-black">+${e.loss}</span>` : `<span class="text-emerald-400 font-bold">E</span>`;

            let trajFmt = formatTraj(e.attemptTraj);
            if (e.attemptTraj === 'TP') trajFmt = '<span class="text-amber-500 font-bold">탑핑</span>';
            else if (e.attemptTraj === 'DF') trajFmt = '<span class="text-orange-600 font-bold">뒷땅</span>';

            return `<tr class="hover:bg-slate-700 transition-colors border-b border-slate-700">
                <td class="py-2.5 font-bold text-slate-300">${e.hole}H <span class="text-[8px] text-gray-400">(${e.par})</span></td>
                <td class="leading-tight py-1 font-bold text-emerald-300">${e.attemptClub} <span class="text-slate-500 font-normal text-[9px]">/</span> <span class="text-white text-[11px]">${e.attemptDist}m</span> <span class="text-slate-500 font-normal text-[9px]">/</span> ${trajFmt}</td>
                <td class="py-1 text-base">${successHtml}</td>
                <td class="text-[13px] font-bold py-1">${lossHtml}</td>
            </tr>`;
        };

        if (fwbEvents.length > 0) {
            let avgLoss = fwbEvents.reduce((sum, e) => sum + e.loss, 0) / fwbEvents.length;
            let avgText = avgLoss > 0 ? `평균 +${avgLoss.toFixed(1)}타 로스` : `전체 세이브 완벽!`;
            let badgeColor = avgLoss > 0 ? 'bg-amber-600' : 'bg-emerald-600';
            html += `<tr class="bg-slate-900"><td colspan="4" class="py-1.5 text-left px-3 text-[10px] font-black text-amber-500 border-b border-slate-600">🏖️ 페어웨이 벙커 <span class="text-white ${badgeColor} px-1.5 py-0.5 rounded-full ml-1 text-[8px]">${avgText}</span></td></tr>`;
            fwbEvents.forEach(e => { html += renderRow(e); });
        }
        if (grbEvents.length > 0) {
            let avgLoss = grbEvents.reduce((sum, e) => sum + e.loss, 0) / grbEvents.length;
            let avgText = avgLoss > 0 ? `평균 +${avgLoss.toFixed(1)}타 로스` : `전체 세이브 완벽!`;
            let badgeColor = avgLoss > 0 ? 'bg-amber-500' : 'bg-emerald-500';
            html += `<tr class="bg-slate-900"><td colspan="4" class="py-1.5 text-left px-3 text-[10px] font-black text-amber-400 border-b border-slate-600">🏖️ 그린 벙커 <span class="text-white ${badgeColor} px-1.5 py-0.5 rounded-full ml-1 text-[8px]">${avgText}</span></td></tr>`;
            grbEvents.forEach(e => { html += renderRow(e); });
        }

        if(html === '') html = '<tr><td colspan="4" class="py-4 text-slate-500 font-bold">벙커 기록이 없습니다.</td></tr>';
        document.getElementById('bunker-detail-tbody').innerHTML = html; 
        layer.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    };
    window.closeBunkerLayer = function() { document.getElementById('bunker-detail-layer').classList.add('hidden'); };


    window.unhideAnalysisFilter = function() { document.getElementById('analysis-filter-container').classList.remove('hidden'); document.getElementById('analysis-dashboard-view').classList.add('hidden'); document.getElementById('analysis-round-selector').value = ""; };


    window.openClubAnalysisModal = function(isSilentRefresh = false) {
        const round = window.currentAnalysisRound;
        if (!round) return;
        const badgeEl = document.getElementById('club-analysis-sg-badge');
        if (badgeEl) badgeEl.innerText = (SG_BENCHMARKS[window.sgBenchmark] || SG_BENCHMARKS.single).label;

        let clubStats = {};
        const initClub = (c) => {
            if (!clubStats[c]) clubStats[c] = {
                use: 0, pen: 0, tp: 0, df: 0,
                distSum: 0, distCnt: 0,
                sg: 0, traj: {}, girTry: 0, girSucc: 0
            };
        };

        for (let h = 1; h <= 18; h++) {
            const pVal = round.pars[h];
            const shots = round.shotDetails[h] || [];
            let validShots = shots.filter(s => !s.isMulligan);

            validShots.forEach((s, i) => {
                let c = s.club;
                if (!c || isHoleIn(c) || isConcede(c) || isSpecialTee(c) || isPutter(c) || isPenalty(c)) return;
                initClub(c);
                
                clubStats[c].use++;
                
                let nextShot = validShots[i+1];
                let isDead = nextShot && (isPenalty(nextShot.club) || isSpecialTee(nextShot.club));

                if (isDead) { clubStats[c].pen++; }
                
                let t = s.trajectory;
                if (t === 'TP') clubStats[c].tp++;
                if (t === 'DF') clubStats[c].df++;
                if (t && t !== '-' && t !== 'TP' && t !== 'DF' && t !== 'AP' && !t.includes('/')) {
                    clubStats[c].traj[t] = (clubStats[c].traj[t] || 0) + 1;
                }

                let distTraveled = getShotTraveledDistance(s, nextShot);
                if (distTraveled > 0 && !isPenalty(c) && !isDead && t !== 'TP' && t !== 'DF' && t !== 'AP') {
                    clubStats[c].distSum += distTraveled;
                    clubStats[c].distCnt++;
                }

                const sgRes = evaluateShotSGAt(validShots, i, window.sgBenchmark);
                clubStats[c].sg += sgRes.sg;
            });

            let targetIdx = pVal - 3;
            if (targetIdx >= 0 && validShots[targetIdx]) {
                let evalShot = validShots[targetIdx];
                let isGreenHit = false;
                if (validShots[targetIdx+1]) { 
                    if (isGreen(validShots[targetIdx+1].landing) || isPutter(validShots[targetIdx+1].club) || isHoleIn(validShots[targetIdx+1].club) || isConcede(validShots[targetIdx+1].club)) isGreenHit = true; 
                } else if (isHoleIn(evalShot.club) || isConcede(evalShot.club)) { isGreenHit = true; }
                
                let c = evalShot.club;
                if (c && !isPenalty(c) && !isSpecialTee(c) && !isPutter(c) && !isHoleIn(c) && !isConcede(c)) {
                    initClub(c);
                    clubStats[c].girTry++;
                    if (isGreenHit) clubStats[c].girSucc++;
                }
            }
        }

        let html = '';
        let clubArr = Object.keys(clubStats).map(c => {
            return { name: c, data: clubStats[c] };
        }).sort((a, b) => {
            let idxA = myClubs.findIndex(club => club.name === a.name);
            let idxB = myClubs.findIndex(club => club.name === b.name);
            if (idxA === -1) idxA = 999;
            if (idxB === -1) idxB = 999;
            return idxA - idxB;
        });

        if (clubArr.length === 0) {
            html = '<tr><td colspan="7" class="py-4 text-center text-slate-400">데이터가 없습니다.</td></tr>';
        } else {
            clubArr.forEach(item => {
                let d = item.data;
                let avgDist = d.distCnt > 0 ? (d.distSum / d.distCnt) : 0;
                let overallAvg = getClubActualAvgDistance(item.name) || avgDist;
                let distRatio = overallAvg > 0 ? Math.round((avgDist / overallAvg) * 100) : 0;
                let distHtml = avgDist > 0 ? `<span class="font-bold text-white">${avgDist.toFixed(1)}</span><br><span class="text-[8px] ${distRatio >= 100 ? 'text-emerald-400' : 'text-amber-400'}">(${distRatio}%)</span>` : '<span class="text-slate-500">-</span>';

                let sgVal = d.sg;
                let sgHtml = sgVal > 0 ? `<span class="text-red-400 font-bold">+${sgVal.toFixed(1)}</span>` : (sgVal < 0 ? `<span class="text-blue-400 font-bold">${sgVal.toFixed(1)}</span>` : `<span class="text-slate-300">0.0</span>`);
                
                let mainTraj = '-';
                let maxTrajCnt = 0;
                for (let t in d.traj) {
                    if (d.traj[t] > maxTrajCnt) { maxTrajCnt = d.traj[t]; mainTraj = t; }
                }
                
                let girHtml = d.girTry > 0 ? `<span class="font-bold text-emerald-300">${Math.round((d.girSucc / d.girTry) * 100)}%</span><br><span class="text-[8px] text-slate-400">(${d.girSucc}/${d.girTry})</span>` : '<span class="text-slate-500">-</span>';

                html += `<tr class="border-b border-slate-700 hover:bg-slate-600 transition-colors">
                    <td class="py-2.5 px-1 sticky left-0 bg-slate-800 font-black text-emerald-400 border-r border-slate-700 shadow-[2px_0_4px_rgba(0,0,0,0.3)]">${item.name}</td>
                    <td class="py-2.5 px-1 text-slate-300"><span class="font-bold text-[11px]">${d.use}</span><span class="text-[8px] text-slate-400">회</span><br><span class="text-[9px] text-red-400 font-bold">(${d.pen})</span></td>
                    <td class="py-2.5 px-1 text-slate-300"><span class="text-amber-500 font-bold text-[11px]">${d.tp}</span><span class="text-[8px] text-slate-500 mx-0.5">/</span><span class="text-orange-500 font-bold text-[11px]">${d.df}</span></td>
                    <td class="py-2.5 px-1 leading-tight">${distHtml}</td>
                    <td class="py-2.5 px-1 text-[11px]">${sgHtml}</td>
                    <td class="py-2.5 px-1 text-[11px]">${formatTraj(mainTraj)}</td>
                    <td class="py-2.5 px-1 leading-tight">${girHtml}</td>
                </tr>`;
            });
        }
        
        document.getElementById('club-analysis-tbody').innerHTML = html;
        document.getElementById('club-analysis-detail-layer').classList.remove('hidden');
        if (!isSilentRefresh) {
            document.getElementById('club-analysis-detail-layer').scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
    };
    
    window.closeClubAnalysisModal = function() {
        document.getElementById('club-analysis-detail-layer').classList.add('hidden');
    };


    // =========================================================================
    // 🎯 퍼팅 미스 원인 분석 (어두운 매트릭스 영역 내 통합 · 9방위 좌표분석 & 상황별 분석)
    // =========================================================================
    window._puttHeatmapState = window._puttHeatmapState || {
        selectedSlope: 'UP',
        selectedDir: 'SL',
        axisFilter: null, // null | { kind: 'slope', key: 'UP'|'FL'|'DN' } | { kind: 'dir', key: 'SL'|'ST'|'HK' }
        cells: {},
        grandTotalMisses: 0
    };

    function _getPuttStanceLayout() {
        const isRight = (window.playerStance === 'Right');
        if (isRight) {
            return {
                dirs: ['HK', 'ST', 'SL'],
                labels: { 'HK': '훅(좌←우)', 'ST': '똑바로', 'SL': '슬라이스(좌→우)' },
                shortAxis: { 'HK': '훅(좌←우)', 'ST': '똑바로', 'SL': '슬라이스(좌→우)' },
                headerHtml: {
                    'HK': '훅<br><span class="text-[8px] font-bold text-sky-300">(좌←우)</span>',
                    'ST': '똑바로<br><span class="text-[8px] font-bold text-slate-400">(직진)</span>',
                    'SL': '슬라이스<br><span class="text-[8px] font-bold text-amber-300">(좌→우)</span>'
                }
            };
        }
        return {
            dirs: ['SL', 'ST', 'HK'],
            labels: { 'SL': '슬라이스(좌←우)', 'ST': '똑바로', 'HK': '훅(좌→우)' },
            shortAxis: { 'SL': '슬라이스(좌←우)', 'ST': '똑바로', 'HK': '훅(좌→우)' },
            headerHtml: {
                'SL': '슬라이스<br><span class="text-[8px] font-bold text-sky-300">(좌←우)</span>',
                'ST': '똑바로<br><span class="text-[8px] font-bold text-slate-400">(직진)</span>',
                'HK': '훅<br><span class="text-[8px] font-bold text-amber-300">(좌→우)</span>'
            }
        };
    }

    function _mapShotTo9WaySlot(shot, isSuccess) {
        if (isSuccess || shot.isSuccess || (typeof isHoleIn === 'function' && isHoleIn(shot.club))) {
            return 'MC';
        }
        const pr = String(shot.puttResult || '').trim();
        if (!pr) return null;

        const valid9 = ['OL', 'OC', 'OR', 'ML', 'MC', 'MR', 'SL', 'SC', 'SR'];
        if (valid9.includes(pr)) return pr;

        if (pr === 'LNG') return 'OC';
        if (pr === 'SHT') return 'SC';

        const parts = String(shot.trajectory || '').split('/');
        const line = parts[0] || 'ST';
        const stance = window.playerStance || 'Left';

        if (pr === 'PUL') return stance === 'Right' ? 'ML' : 'MR';
        if (pr === 'PSH') return stance === 'Right' ? 'MR' : 'ML';
        if (pr === 'PRO') {
            if (line === 'SL') return stance === 'Right' ? 'ML' : 'MR';
            return stance === 'Right' ? 'MR' : 'ML';
        }
        if (pr === 'AMA') {
            if (line === 'SL') return stance === 'Right' ? 'MR' : 'ML';
            return stance === 'Right' ? 'ML' : 'MR';
        }
        return null;
    }

    function _interpretPuttRootCause(shot, slot9, dir, slope) {
        const stance = window.playerStance || 'Left';
        const isLeftDir = slot9.endsWith('L');
        const isRightDir = slot9.endsWith('R');
        const isLong = slot9.startsWith('O');
        const isShort = slot9.startsWith('S');

        let isHighSide = false;
        let isLowSide = false;
        if (isLeftDir || isRightDir) {
            if (dir === 'SL') {
                isHighSide = (stance === 'Right') ? isLeftDir : isRightDir;
                isLowSide = !isHighSide;
            } else if (dir === 'HK') {
                isHighSide = (stance === 'Right') ? isRightDir : isLeftDir;
                isLowSide = !isHighSide;
            }
        }

        let isPullSide = false;
        let isPushSide = false;
        if (isLeftDir || isRightDir) {
            isPullSide = (stance === 'Right') ? isLeftDir : isRightDir;
            isPushSide = !isPullSide;
        }

        const rawCause = String(shot.puttCause || '').trim();
        let causeCat = rawCause;
        if (!['LINE', 'SWING', 'SPEED'].includes(causeCat)) {
            if ((slot9 === 'OC' || slot9 === 'SC') || ((isLong || isShort) && !isLeftDir && !isRightDir)) {
                causeCat = 'SPEED';
            } else if (dir === 'ST' && (isLeftDir || isRightDir)) {
                causeCat = 'SWING';
            } else if ((dir === 'SL' || dir === 'HK') && (isLeftDir || isRightDir)) {
                causeCat = 'LINE';
            } else {
                causeCat = 'SPEED';
            }
        }

        let subTag = '';
        if (causeCat === 'LINE') {
            if (dir === 'ST') subTag = '직진 라인 착시·에이밍 오차';
            else if (isHighSide) subTag = '라인을 더 봄(PRO)';
            else if (isLowSide) subTag = '라인을 덜 봄(AMA)';
            else subTag = '경사·브레이크 리딩 오차';
        } else if (causeCat === 'SWING') {
            if (isPushSide) subTag = '페이스 열림·밀림(Push)';
            else if (isPullSide) subTag = '페이스 닫힘·당김(Pull)';
            else subTag = '스트로크 궤도·임팩트 흔들림';
        } else {
            if (isLong && isLowSide) subTag = '오버 스피드(강해서 덜 꺾임)';
            else if (isShort && isLowSide) subTag = '스피드 부족(약해서 더 떨어짐)';
            else if (isLong) subTag = '오버 스피드(길음)';
            else if (isShort) subTag = '스피드 부족(짧음)';
            else subTag = '거리감·터치 편차';
        }

        return {
            causeCat,
            isExplicit: ['LINE', 'SWING', 'SPEED'].includes(rawCause),
            subTag
        };
    }

    function _ratioToBlueRedRgb(t) {
        const clamped = Math.max(0, Math.min(1, t));
        const stops = [
            { pos: 0.00, r: 37,  g: 99,  b: 235 },
            { pos: 0.28, r: 6,   g: 182, b: 212 },
            { pos: 0.52, r: 34,  g: 197, b: 94  },
            { pos: 0.76, r: 234, g: 179, b: 8   },
            { pos: 1.00, r: 239, g: 68,  b: 68  }
        ];
        for (let i = 0; i < stops.length - 1; i++) {
            const a = stops[i], b = stops[i + 1];
            if (clamped >= a.pos && clamped <= b.pos) {
                const localT = (clamped - a.pos) / Math.max(0.0001, (b.pos - a.pos));
                return {
                    r: Math.round(a.r + (b.r - a.r) * localT),
                    g: Math.round(a.g + (b.g - a.g) * localT),
                    b: Math.round(a.b + (b.b - a.b) * localT)
                };
            }
        }
        return { r: 239, g: 68, b: 68 };
    }

    function _drawSeamless3x3HeatmapCanvas(canvas, missCounts, cellMissTotal) {
        const size = 120;
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');

        const grid3x3 = [
            ['OL', 'OC', 'OR'],
            ['ML', null, 'MR'],
            ['SL', 'SC', 'SR']
        ];

        const shares = grid3x3.map(row =>
            row.map(code => (code && cellMissTotal > 0 ? (missCounts[code] || 0) / cellMissTotal : null))
        );

        const validShares = shares.flat().filter(v => v !== null);
        const cellMinShare = validShares.length > 0 ? Math.min(...validShares) : 0;
        const cellMaxShare = validShares.length > 0 ? Math.max(...validShares) : 0;

        const imgData = ctx.createImageData(size, size);
        const data = imgData.data;
        const anchors = [0.1667, 0.5, 0.8333];

        for (let py = 0; py < size; py++) {
            const ny = (py + 0.5) / size;
            for (let px = 0; px < size; px++) {
                const nx = (px + 0.5) / size;
                const idx = (py * size + px) * 4;

                if (cellMissTotal === 0) {
                    data[idx] = 30;
                    data[idx + 1] = 41;
                    data[idx + 2] = 59;
                    data[idx + 3] = 255;
                    continue;
                }

                let weightSum = 0;
                let rAcc = 0, gAcc = 0, bAcc = 0;

                for (let rIdx = 0; rIdx < 3; rIdx++) {
                    for (let cIdx = 0; cIdx < 3; cIdx++) {
                        const sVal = shares[rIdx][cIdx];
                        if (sVal === null) continue;

                        const dx = nx - anchors[cIdx];
                        const dy = ny - anchors[rIdx];
                        const distSq = dx * dx + dy * dy;
                        const w = Math.exp(-distSq * 13.0);

                        let normT = 0;
                        if (cellMaxShare > cellMinShare) {
                            normT = (sVal - cellMinShare) / (cellMaxShare - cellMinShare);
                        } else if (cellMaxShare > 0) {
                            normT = 0.5;
                        }

                        const rgb = _ratioToBlueRedRgb(normT);
                        rAcc += rgb.r * w;
                        gAcc += rgb.g * w;
                        bAcc += rgb.b * w;
                        weightSum += w;
                    }
                }

                data[idx] = Math.round(rAcc / weightSum);
                data[idx + 1] = Math.round(gAcc / weightSum);
                data[idx + 2] = Math.round(bAcc / weightSum);
                data[idx + 3] = 255;
            }
        }
        ctx.putImageData(imgData, 0, 0);
    }

    function _buildAxisAnalysisText(kind, key, cellStore) {
        const stance = window.playerStance || 'Left';
        const layout = _getPuttStanceLayout();
        const slopeNames = { 'UP': '오르막', 'FL': '평지', 'DN': '내리막' };
        const dirNames = layout.shortAxis;

        const agg = { tot: 0, holeIn: 0, miss: 0, L: 0, R: 0, O: 0, S: 0, slL: 0, slR: 0, hkL: 0, hkR: 0, stL: 0, stR: 0 };
        const addCell = (c, dr) => {
            if (!c) return;
            agg.tot += (c.total || 0);
            agg.holeIn += (c.holeIn || 0);
            agg.miss += (c.missTotal || 0);
            const cnts = c.counts || {};
            const l = (cnts.OL || 0) + (cnts.ML || 0) + (cnts.SL || 0);
            const r = (cnts.OR || 0) + (cnts.MR || 0) + (cnts.SR || 0);
            const o = (cnts.OL || 0) + (cnts.OC || 0) + (cnts.OR || 0);
            const s = (cnts.SL || 0) + (cnts.SC || 0) + (cnts.SR || 0);
            agg.L += l; agg.R += r; agg.O += o; agg.S += s;
            if (dr === 'SL') { agg.slL += l; agg.slR += r; }
            else if (dr === 'HK') { agg.hkL += l; agg.hkR += r; }
            else if (dr === 'ST') { agg.stL += l; agg.stR += r; }
        };

        if (kind === 'slope') {
            ['SL', 'ST', 'HK'].forEach(dr => addCell(cellStore[`${key}_${dr}`], dr));
        } else {
            ['UP', 'FL', 'DN'].forEach(sl => addCell(cellStore[`${sl}_${key}`], key));
        }

        const title = kind === 'slope' ? `${slopeNames[key]} 라인` : `${dirNames[key]} 라인`;
        if (agg.tot === 0) {
            return { title, text: `${title} 퍼팅 기록이 아직 없습니다.` };
        }
        const succPct = Math.round((agg.holeIn / agg.tot) * 100);
        if (agg.miss === 0) {
            return { title, text: `${title} 총 ${agg.tot}회 시도 · 성공률 ${succPct}% (미스 없음)` };
        }

        const notes = [`성공률 ${succPct}% · 미스 ${agg.miss}회`];

        if (kind === 'slope') {
            const bothLeft = (agg.slL > agg.slR && agg.hkL > agg.hkR && (agg.slL + agg.hkL) >= 2);
            const bothRight = (agg.slR > agg.slL && agg.hkR > agg.hkL && (agg.slR + agg.hkR) >= 2);
            if (bothLeft || (agg.L >= 3 && agg.L >= agg.R * 1.6)) {
                notes.push(`전반적으로 <b>좌측 에임·이탈(${agg.L}회 vs 우측 ${agg.R}회)</b>이 많습니다`);
            } else if (bothRight || (agg.R >= 3 && agg.R >= agg.L * 1.6)) {
                notes.push(`전반적으로 <b>우측 에임·이탈(${agg.R}회 vs 좌측 ${agg.L}회)</b>이 많습니다`);
            } else if (agg.L > agg.R) {
                notes.push(`좌측 미스(${agg.L}회)가 우측(${agg.R}회)보다 다소 많습니다`);
            } else if (agg.R > agg.L) {
                notes.push(`우측 미스(${agg.R}회)가 좌측(${agg.L}회)보다 다소 많습니다`);
            }

            if (agg.O >= 3 && agg.O > agg.S) {
                notes.push(`주로 <b>길게(지나침 ${agg.O}회)</b> 치는 경향이 있습니다`);
            } else if (agg.S >= 3 && agg.S > agg.O) {
                notes.push(`주로 <b>짧게(${agg.S}회)</b> 치는 경향이 있습니다`);
            } else if (agg.O > agg.S && agg.O >= 2) {
                notes.push(`지나침(${agg.O}회) 경향이 다소 보입니다`);
            } else if (agg.S > agg.O && agg.S >= 2) {
                notes.push(`짧음(${agg.S}회) 경향이 다소 보입니다`);
            }
        } else {
            // 라인(SL / ST / HK) 축 분석
            if (agg.O >= 3 && agg.O > agg.S) {
                notes.push(`이 라인에서 주로 <b>길게(지나침 ${agg.O}회)</b> 칩니다`);
            } else if (agg.S >= 3 && agg.S > agg.O) {
                notes.push(`이 라인에서 주로 <b>짧게(${agg.S}회)</b> 칩니다`);
            }

            if (key === 'ST') {
                if (agg.R >= 2 && agg.R > agg.L) {
                    const stType = stance === 'Right' ? '열림·밀림(Push)' : '당김(Pull)';
                    notes.push(`우측 미스(${agg.R}회) 우세 → <b>${stType}</b> 성향`);
                } else if (agg.L >= 2 && agg.L > agg.R) {
                    const stType = stance === 'Right' ? '당김(Pull)' : '열림·밀림(Push)';
                    notes.push(`좌측 미스(${agg.L}회) 우세 → <b>${stType}</b> 성향`);
                }
            } else {
                const isRightToLeft = (stance === 'Right') ? (key === 'HK') : (key === 'SL');
                const proCnt = isRightToLeft ? agg.R : agg.L;
                const amaCnt = isRightToLeft ? agg.L : agg.R;
                if (proCnt > amaCnt && proCnt >= 2) {
                    notes.push(`라인을 <b>더 본(프로라인 ${proCnt}회)</b> 경향이 있습니다`);
                } else if (amaCnt > proCnt && amaCnt >= 2) {
                    notes.push(`라인을 <b>덜 본(아마추어라인 ${amaCnt}회)</b> 경향이 있습니다`);
                } else if (agg.L > agg.R && agg.L >= 2) {
                    notes.push(`좌측 미스(${agg.L}회)가 많습니다`);
                } else if (agg.R > agg.L && agg.R >= 2) {
                    notes.push(`우측 미스(${agg.R}회)가 많습니다`);
                }
            }
        }

        return { title, text: notes.join(' · ') };
    }

    function _refreshAxisHighlightAndBanner() {
        const st = window._puttHeatmapState;
        const ax = st.axisFilter;
        const banner = document.getElementById('stat-miss-axis-banner');

        document.querySelectorAll('[data-putt-axis]').forEach(el => {
            const kKind = el.getAttribute('data-putt-axis-kind');
            const kVal = el.getAttribute('data-putt-axis-key');
            const active = !!(ax && ax.kind === kKind && ax.key === kVal);
            el.style.backgroundColor = active ? 'rgba(99, 102, 241, 0.35)' : '';
            el.style.color = active ? '#ffffff' : '';
            el.style.borderRadius = active ? '6px' : '';
        });

        if (!banner) return;
        if (!ax) {
            banner.classList.add('hidden');
            banner.innerHTML = '';
            return;
        }
        const info = _buildAxisAnalysisText(ax.kind, ax.key, st.cells || {});
        banner.classList.remove('hidden');
        banner.innerHTML = `
            <div class="flex items-start justify-between gap-2">
                <div class="leading-snug break-keep">
                    <span class="font-black text-indigo-300">[${info.title} 분석]</span>
                    <span class="text-slate-100 ml-1">${info.text}</span>
                </div>
                <button type="button" onclick="clearPuttAxisFilter()" class="text-[9px] font-bold text-slate-300 hover:text-white bg-slate-700/80 px-1.5 py-0.5 rounded shrink-0">닫기</button>
            </div>
        `;
    }

    window.selectPuttAxis = function(kind, key) {
        const st = window._puttHeatmapState;
        if (st.axisFilter && st.axisFilter.kind === kind && st.axisFilter.key === key) {
            st.axisFilter = null;
        } else {
            st.axisFilter = { kind, key };
        }
        _refreshAxisHighlightAndBanner();
    };

    window.clearPuttAxisFilter = function() {
        window._puttHeatmapState.axisFilter = null;
        _refreshAxisHighlightAndBanner();
    };

    window.selectPuttHeatmapCell = function(slope, dir) {
        window._puttHeatmapState.selectedSlope = slope;
        window._puttHeatmapState.selectedDir = dir;

        document.querySelectorAll('[data-putt-cell]').forEach(el => {
            const match = el.getAttribute('data-putt-cell') === `${slope}_${dir}`;
            el.style.outline = match ? '2px solid #ffffff' : 'none';
            el.style.outlineOffset = match ? '-2px' : '0px';
            el.style.zIndex = match ? '10' : '1';
        });

        const layout = _getPuttStanceLayout();
        const slopeNames = { 'UP': '오르막', 'FL': '평지', 'DN': '내리막' };
        const dirNames = layout.labels;
        const slotLabels = {
            'OL': '좌·김', 'OC': '김', 'OR': '우·김',
            'ML': '좌측', 'MR': '우측',
            'SL': '좌·짧음', 'SC': '짧음', 'SR': '우·짧음'
        };

        const cellData = window._puttHeatmapState.cells[`${slope}_${dir}`];
        const detailEl = document.getElementById('stat-miss-cell-detail');
        if (!detailEl) return;

        if (!cellData || cellData.total === 0) {
            detailEl.innerHTML = `<span class="text-slate-300">${slopeNames[slope]} × ${dirNames[dir]}</span><span class="text-slate-400">기록 없음</span>`;
            return;
        }

        if (cellData.missTotal === 0) {
            detailEl.innerHTML = `
                <span class="text-white font-black">${slopeNames[slope]} × ${dirNames[dir]}</span>
                <span class="text-emerald-300">미스 기록 없음</span>
            `;
            return;
        }

        const top3Misses = Object.entries(cellData.counts)
            .filter(([, cnt]) => cnt > 0)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 3);

        const missChipsHtml = top3Misses.map(([code, cnt], idx) => {
            const colorCls = idx === 0 ? 'text-rose-300 font-black' : (idx === 1 ? 'text-amber-200 font-bold' : 'text-sky-200 font-bold');
            return `<span class="${colorCls}">${slotLabels[code]} ${cnt}회</span>`;
        }).join('<span class="text-slate-600 mx-1">·</span>');

        const topCode = top3Misses[0][0];
        const stance = window.playerStance || 'Left';
        const isL = topCode.endsWith('L');
        const isR = topCode.endsWith('R');
        const isLong = topCode.startsWith('O');
        const isShort = topCode.startsWith('S');

        let cellOneLiner = '';
        if (dir === 'ST') {
            if (isL || isR) {
                const isPull = (stance === 'Right') ? isL : isR;
                const dirNote = isPull ? '당김(Pull)' : '열림·밀림(Push)';
                const distNote = isLong ? ' + 강함' : (isShort ? ' + 짧음' : '');
                cellOneLiner = `직진 라인에서 ${slotLabels[topCode]} 최다 → 페이스 ${dirNote}${distNote} 경향`;
            } else if (isLong) {
                cellOneLiner = `직진 라인에서 지나침 최다 → 스트로크 스피드가 다소 강함`;
            } else {
                cellOneLiner = `직진 라인에서 짧음 최다 → 스트로크 스피드 보강 필요`;
            }
        } else {
            const isRightToLeft = (stance === 'Right') ? (dir === 'HK') : (dir === 'SL');
            if (isL || isR) {
                const isPro = isRightToLeft ? isR : isL;
                const readTag = isPro ? '라인을 더 봄 · 프로라인(PRO)' : '라인을 덜 봄 · 아마추어라인(AMA)';
                const distNote = isLong ? ' (스피드도 다소 강함)' : (isShort ? ' (스피드도 다소 약함)' : '');
                cellOneLiner = `${slotLabels[topCode]} 최다 → ${readTag}${distNote}`;
            } else if (isLong) {
                cellOneLiner = `${slopeNames[slope]} 브레이크에서 지나침 최다 → 거리감 오버 스피드`;
            } else {
                cellOneLiner = `${slopeNames[slope]} 브레이크에서 짧음 최다 → 거리감 스피드 부족`;
            }
        }

        detailEl.innerHTML = `
            <div class="w-full flex flex-wrap items-center justify-between gap-1">
                <span class="text-white font-black">${slopeNames[slope]} × ${dirNames[dir]}</span>
                <span class="flex items-center flex-wrap">${missChipsHtml}</span>
            </div>
            <div class="w-full text-[9px] text-amber-300/95 font-semibold border-t border-slate-700/80 pt-1 mt-0.5 leading-snug break-keep">
                💡 ${cellOneLiner}
            </div>
        `;
    };

    window.renderPuttMissMatrix = function() {
        const puttSourceRounds = window.cachedPrecisionRounds || window.cachedTargetRounds || roundHistoryDatabase;
        const gridContainer = document.getElementById('stat-miss-heatmap-grid');
        if (!gridContainer) return;

        const layout = _getPuttStanceLayout();
        const colL = document.getElementById('stat-miss-col-left');
        const colC = document.getElementById('stat-miss-col-center');
        const colR = document.getElementById('stat-miss-col-right');
        const dirs = layout.dirs;

        if (colL) {
            colL.innerHTML = layout.headerHtml[dirs[0]];
            colL.setAttribute('data-putt-axis', '1');
            colL.setAttribute('data-putt-axis-kind', 'dir');
            colL.setAttribute('data-putt-axis-key', dirs[0]);
            colL.classList.add('cursor-pointer', 'hover:bg-slate-800/80', 'transition-colors');
            colL.onclick = () => selectPuttAxis('dir', dirs[0]);
        }
        if (colC) {
            colC.innerHTML = layout.headerHtml[dirs[1]];
            colC.setAttribute('data-putt-axis', '1');
            colC.setAttribute('data-putt-axis-kind', 'dir');
            colC.setAttribute('data-putt-axis-key', dirs[1]);
            colC.classList.add('cursor-pointer', 'hover:bg-slate-800/80', 'transition-colors');
            colC.onclick = () => selectPuttAxis('dir', dirs[1]);
        }
        if (colR) {
            colR.innerHTML = layout.headerHtml[dirs[2]];
            colR.setAttribute('data-putt-axis', '1');
            colR.setAttribute('data-putt-axis-kind', 'dir');
            colR.setAttribute('data-putt-axis-key', dirs[2]);
            colR.classList.add('cursor-pointer', 'hover:bg-slate-800/80', 'transition-colors');
            colR.onclick = () => selectPuttAxis('dir', dirs[2]);
        }

        const coordCardEl = document.getElementById('stat-miss-coord-card');

        if (!puttSourceRounds || puttSourceRounds.length === 0) {
            gridContainer.innerHTML = '<div class="py-6 text-center text-[10px] text-slate-400">분석할 퍼팅 데이터가 없습니다.</div>';
            if (coordCardEl) coordCardEl.innerHTML = `<div class="text-[9.5px] font-black text-indigo-300 mb-0.5">9방위 좌표분석</div><div class="text-[9.5px] text-slate-300">분석할 퍼팅 데이터가 없습니다.</div>`;
            return;
        }

        const distFilterEl = document.getElementById('stat-miss-dist-filter');
        const distLimit = distFilterEl ? (parseFloat(distFilterEl.value) || 6) : 6;

        const slopes = ['UP', 'FL', 'DN'];
        const slopeLabels = { 'UP': '오르막', 'FL': '평지', 'DN': '내리막' };
        const missSlots = ['OL', 'OC', 'OR', 'ML', 'MR', 'SL', 'SC', 'SR'];

        const cellStore = {};
        slopes.forEach(sl => {
            dirs.forEach(dr => {
                const counts = {};
                missSlots.forEach(k => counts[k] = 0);
                cellStore[`${sl}_${dr}`] = { total: 0, holeIn: 0, missTotal: 0, counts };
            });
        });

        const causeTotals = { LINE: 0, SWING: 0, SPEED: 0 };
        const subTagCounts = { LINE: {}, SWING: {}, SPEED: {} };
        let explicitCauseCount = 0;
        let grandTotalMisses = 0;

        puttSourceRounds.forEach(r => {
            if (r.shotDetails) Object.values(r.shotDetails).forEach(shots => {
                shots.forEach((s, idx) => {
                    if (s.isMulligan || !isPutter(s.club) || s.distance > distLimit) return;
                    const trajParts = String(s.trajectory || '').split('/');
                    let dir = trajParts[0] || 'ST';
                    let slope = trajParts[1] || 'FL';
                    if (!['SL', 'ST', 'HK'].includes(dir)) dir = 'ST';
                    if (!slopes.includes(slope)) slope = 'FL';

                    const nextShot = shots[idx + 1];
                    const isSuccess = !!(nextShot && typeof isHoleIn === 'function' && isHoleIn(nextShot.club));

                    const slot9 = _mapShotTo9WaySlot(s, isSuccess);
                    const cell = cellStore[`${slope}_${dir}`];
                    if (slot9 === 'MC') {
                        cell.holeIn++;
                        cell.total++;
                    } else if (slot9 && cell.counts[slot9] !== undefined) {
                        cell.counts[slot9]++;
                        cell.missTotal++;
                        cell.total++;
                        grandTotalMisses++;

                        const interp = _interpretPuttRootCause(s, slot9, dir, slope);
                        causeTotals[interp.causeCat]++;
                        subTagCounts[interp.causeCat][interp.subTag] = (subTagCounts[interp.causeCat][interp.subTag] || 0) + 1;
                        if (interp.isExplicit) explicitCauseCount++;
                    }
                });
            });
        });

        window._puttHeatmapState.cells = cellStore;
        window._puttHeatmapState.grandTotalMisses = grandTotalMisses;

        let rowsHtml = '';
        slopes.forEach((sl, rIdx) => {
            let colsHtml = '';
            dirs.forEach((dr, cIdx) => {
                const canvasId = `putt-hm-canvas-${sl}-${dr}`;
                const borderR = cIdx < 2 ? 'border-r border-slate-600/80' : '';
                const borderB = rIdx < 2 ? 'border-b border-slate-600/80' : '';
                const cData = cellStore[`${sl}_${dr}`];
                const hasData = cData.total > 0;
                const holeInPct = hasData ? Math.round(((cData.holeIn || 0) / cData.total) * 100) : null;
                const rateOverlay = hasData
                    ? `<div class="pointer-events-none absolute inset-0 flex items-center justify-center">
                           <span class="px-1.5 py-0.5 rounded-md bg-slate-950/60 text-white font-black text-[15px] sm:text-[17px] leading-none tracking-tight border border-white/25 shadow-md" style="text-shadow: 0 1px 3px rgba(0,0,0,0.95);">${holeInPct}%</span>
                       </div>`
                    : `<div class="pointer-events-none absolute inset-0 flex items-center justify-center">
                           <span class="text-slate-500 font-bold text-xs">-</span>
                       </div>`;

                colsHtml += `
                    <div data-putt-cell="${sl}_${dr}" onclick="selectPuttHeatmapCell('${sl}', '${dr}')"
                         class="relative aspect-square w-full ${borderR} ${borderB} cursor-pointer overflow-hidden">
                        <canvas id="${canvasId}" class="w-full h-full block"></canvas>
                        ${rateOverlay}
                    </div>
                `;
            });
            const rowBorderB = rIdx < 2 ? 'border-b border-slate-700/80' : '';
            rowsHtml += `
                <div class="grid grid-cols-[44px_1fr] items-stretch">
                    <div data-putt-axis="1" data-putt-axis-kind="slope" data-putt-axis-key="${sl}" onclick="selectPuttAxis('slope', '${sl}')"
                         class="flex items-center justify-center text-[9px] font-extrabold text-slate-300 border-r border-slate-600/80 ${rowBorderB} bg-slate-800/50 hover:bg-slate-700/70 cursor-pointer transition-colors select-none">
                        ${slopeLabels[sl]}
                    </div>
                    <div class="grid grid-cols-3 gap-0">
                        ${colsHtml}
                    </div>
                </div>
            `;
        });
        gridContainer.innerHTML = rowsHtml;

        slopes.forEach(sl => {
            dirs.forEach(dr => {
                const cvs = document.getElementById(`putt-hm-canvas-${sl}-${dr}`);
                if (cvs) {
                    const cData = cellStore[`${sl}_${dr}`];
                    _drawSeamless3x3HeatmapCanvas(cvs, cData.counts, cData.missTotal);
                }
            });
        });

        let selSlope = window._puttHeatmapState.selectedSlope || 'UP';
        let selDir = window._puttHeatmapState.selectedDir || dirs[0];
        if (!cellStore[`${selSlope}_${selDir}`] || cellStore[`${selSlope}_${selDir}`].total === 0) {
            outer: for (const sl of slopes) {
                for (const dr of dirs) {
                    if (cellStore[`${sl}_${dr}`].total > 0) {
                        selSlope = sl; selDir = dr;
                        break outer;
                    }
                }
            }
        }
        window.selectPuttHeatmapCell(selSlope, selDir);
        _refreshAxisHighlightAndBanner();

        // 어두운 매트릭스 내부 통합 카드 1: 9방위 좌표분석
        // 어두운 매트릭스 내부 통합 카드 2: 상황별 분석
        if (grandTotalMisses < 2) {
            const emptyMsg = distLimit === 999 ? "전체 거리 퍼팅 미스 기록이 부족합니다." : distLimit + "m 이내 퍼팅 기록이 부족합니다.";
            if (coordCardEl) coordCardEl.innerHTML = `<div class="text-[9.5px] font-black text-indigo-300 mb-0.5">9방위 좌표분석</div><div class="text-[9.5px] text-slate-300">${emptyMsg}</div>`;
            if (sitCardEl) sitCardEl.classList.add('hidden');
        } else {
            const causeLabelMap = { LINE: '라인미스', SWING: '스윙미스', SPEED: '스피드미스' };
            const rankedCauses = Object.entries(causeTotals)
                .filter(([, cnt]) => cnt > 0)
                .sort((a, b) => b[1] - a[1]);

            const parts = rankedCauses.map(([cKey, cnt]) => {
                const pct = Math.round((cnt / grandTotalMisses) * 100);
                const topSub = Object.entries(subTagCounts[cKey]).sort((a, b) => b[1] - a[1])[0];
                const subTxt = topSub ? ` (${topSub[0]})` : '';
                return `<b class="text-white">${causeLabelMap[cKey]} ${pct}%</b><span class="text-slate-300">${subTxt}</span>`;
            });

            const topCauseKey = rankedCauses[0][0];
            const topSubEntry = Object.entries(subTagCounts[topCauseKey]).sort((a, b) => b[1] - a[1])[0];
            const primaryDetail = topSubEntry ? topSubEntry[0] : causeLabelMap[topCauseKey];
            const basisNote = explicitCauseCount > 0 ? '' : ' <span class="text-[8px] text-slate-400">(9방위 자동)</span>';

            if (coordCardEl) {
                coordCardEl.innerHTML = `
                    <div class="text-[9.5px] font-black text-indigo-300 mb-0.5">9방위 좌표분석${basisNote}</div>
                    <div class="text-[9.5px] text-slate-200 leading-snug break-keep">
                        ${parts.join(' · ')} 순이며, 주로 <b class="text-amber-300">${primaryDetail}</b> 경향이 두드러집니다.
                    </div>
                `;
            }

            const stance = window.playerStance || 'Left';
            const sumCellDir = (c, side) => {
                if (!c) return 0;
                if (side === 'L') return (c.counts.OL || 0) + (c.counts.ML || 0) + (c.counts.SL || 0);
                if (side === 'R') return (c.counts.OR || 0) + (c.counts.MR || 0) + (c.counts.SR || 0);
                if (side === 'O') return (c.counts.OL || 0) + (c.counts.OC || 0) + (c.counts.OR || 0);
                if (side === 'S') return (c.counts.SL || 0) + (c.counts.SC || 0) + (c.counts.SR || 0);
                return 0;
            };

                    }
    };

    // =========================================================================
    // 🧠 딥 약점 분석 리포트 & 🔥 타수 절감 맞춤 연습 처방 엔진 (v4.6)
    // =========================================================================
    window.currentDeepTab = 'club';

    window.switchDeepTab = function(tabKey) {
        window.currentDeepTab = tabKey;
        document.querySelectorAll('.deep-tab-panel').forEach(el => el.classList.add('hidden'));
        ['club', 'reg', 'course', 'mental', 'strategy'].forEach(k => {
            const btn = document.getElementById(`btn-deep-${k}`);
            if (!btn) return;
            if (k === tabKey) {
                btn.className = 'py-1.5 rounded-md bg-white text-emerald-700 shadow-sm transition-all font-black';
            } else {
                btn.className = 'py-1.5 rounded-md text-gray-500 hover:text-gray-700 transition-all';
            }
        });
        const panel = document.getElementById(`deep-tab-${tabKey}`);
        if (panel) panel.classList.remove('hidden');
    };

    window.toggleDeepAllClubsTable = function() {
        const wrap = document.getElementById('deep-all-clubs-wrap');
        const btn = document.getElementById('btn-toggle-all-clubs');
        if (!wrap) return;
        const willShow = wrap.classList.contains('hidden');
        wrap.classList.toggle('hidden');
        if (btn) btn.innerText = willShow ? '전체 표 ▴' : '전체 표 ▾';
    };

    window.renderDeepWeaknessAnalysis = function() {
        const allRounds = window.cachedTargetRounds || roundHistoryDatabase || [];
        if (allRounds.length === 0) return;

        const scopeEl = document.getElementById('stats-deep-scope');
        const scope = scopeEl ? scopeEl.value : 'ALL';
        const sorted = [...allRounds].sort((a, b) => new Date(b.date) - new Date(a.date));
        const targetRounds = scope === 'LAST10' ? sorted.slice(0, 10) : sorted;
        const roundCount = targetRounds.length;
        const bKey = window.sgBenchmark || 'single';
        const bLabel = (SG_BENCHMARKS[bKey] || SG_BENCHMARKS.single).label;

        const scopeBadge = document.getElementById('deep-scope-badge');
        if (scopeBadge) scopeBadge.innerText = (scope === 'LAST10' ? `최근 ${roundCount}경기` : `전체 ${roundCount}경기`) + ' 기준';

        // --- 1. 거리 구간별 어프로치 버킷 ---
        const buckets = [
            { id: 'b30',  label: '30m 이하',   min: 0.1, max: 30,  cnt: 0, grHit: 0, proxSum: 0, proxCnt: 0, sgSum: 0 },
            { id: 'b60',  label: '30 ~ 60m',  min: 30,  max: 60,  cnt: 0, grHit: 0, proxSum: 0, proxCnt: 0, sgSum: 0 },
            { id: 'b90',  label: '60 ~ 90m',  min: 60,  max: 90,  cnt: 0, grHit: 0, proxSum: 0, proxCnt: 0, sgSum: 0 },
            { id: 'b120', label: '90 ~ 120m', min: 90,  max: 120, cnt: 0, grHit: 0, proxSum: 0, proxCnt: 0, sgSum: 0 },
            { id: 'b150', label: '120 ~ 150m',min: 120, max: 150, cnt: 0, grHit: 0, proxSum: 0, proxCnt: 0, sgSum: 0 },
            { id: 'b150p',label: '150m 초과',  min: 150, max: 9999,cnt: 0, grHit: 0, proxSum: 0, proxCnt: 0, sgSum: 0 }
        ];

        // --- 2. 누적 클럽별 통계 ---
        const clubMap = {};
        const ensureClub = (name) => {
            if (!clubMap[name]) clubMap[name] = { use: 0, sg: 0, miss: 0, pen: 0, tp: 0, df: 0, distSum: 0, distCnt: 0 };
        };

        // --- 3. 코스 조건별 통계 ---
        const elevStats = {
            up:   { label: '▲ 오르막 (+10m↑)', holes: 0, overSum: 0, girHit: 0, girTry: 0 },
            flat: { label: '▶ 평지 (0m)',      holes: 0, overSum: 0, girHit: 0, girTry: 0 },
            down: { label: '▼ 내리막 (-10m↓)', holes: 0, overSum: 0, girHit: 0, girTry: 0 }
        };
        const layStats = {
            '스트레이트': { label: '⬆️ 스트레이트', holes: 0, overSum: 0, firHit: 0, firTry: 0, penCnt: 0 },
            '좌도그렉':   { label: '↖️ 좌도그렉',   holes: 0, overSum: 0, firHit: 0, firTry: 0, penCnt: 0 },
            '우도그렉':   { label: '↗️ 우도그렉',   holes: 0, overSum: 0, firHit: 0, firTry: 0, penCnt: 0 },
            'S자코스':    { label: '⤴️ S자코스',    holes: 0, overSum: 0, firHit: 0, firTry: 0, penCnt: 0 }
        };
        const pinStats = {
            '앞핀': { label: '📍 앞핀', holes: 0, overSum: 0, fpSum: 0, fpCnt: 0, p3Cnt: 0, pHoles: 0 },
            '중핀': { label: '📍 중핀', holes: 0, overSum: 0, fpSum: 0, fpCnt: 0, p3Cnt: 0, pHoles: 0 },
            '백핀': { label: '📍 백핀', holes: 0, overSum: 0, fpSum: 0, fpCnt: 0, p3Cnt: 0, pHoles: 0 }
        };
        const gDiffStats = {
            '보통':   { label: '🟢 보통 그린',   holes: 0, overSum: 0, puttSum: 0, pHoles: 0, p3Cnt: 0 },
            '어려움': { label: '🔴 어려움 그린', holes: 0, overSum: 0, puttSum: 0, pHoles: 0, p3Cnt: 0 }
        };
        const undulStats = {
            '평지':       { label: '▶ 평지',       cnt: 0, miss: 0, sgSum: 0, reasons: {} },
            '오르막':     { label: '▲ 오르막',     cnt: 0, miss: 0, sgSum: 0, reasons: {} },
            '내리막':     { label: '▼ 내리막',     cnt: 0, miss: 0, sgSum: 0, reasons: {} },
            '발끝오르막': { label: '📐 발끝오르막', cnt: 0, miss: 0, sgSum: 0, reasons: {} },
            '발끝내리막': { label: '📐 발끝내리막', cnt: 0, miss: 0, sgSum: 0, reasons: {} }
        };
        const liePerfStats = {
            'FW':  { label: '🟢 페어웨이(FW)', cnt: 0, miss: 0, sgSum: 0 },
            'RH':  { label: '🟡 러프(RH)',     cnt: 0, miss: 0, sgSum: 0 },
            'FWB': { label: '🏖️ F.벙커(FWB)',  cnt: 0, miss: 0, sgSum: 0 },
            'GRB': { label: '🏖️ G.벙커(GRB)',  cnt: 0, miss: 0, sgSum: 0 },
            'TR':  { label: '🚨 트러블(TR)',    cnt: 0, miss: 0, sgSum: 0 }
        };
        const windPerfStats = {
            '앞':      { label: '💨 앞바람',     cnt: 0, miss: 0, sgSum: 0 },
            '뒤':      { label: '💨 뒷바람',     cnt: 0, miss: 0, sgSum: 0 },
            '슬라이스': { label: '💨 슬라이스풍', cnt: 0, miss: 0, sgSum: 0 },
            '훅':      { label: '💨 훅풍',       cnt: 0, miss: 0, sgSum: 0 },
            '무':      { label: '🍃 무풍/기본',  cnt: 0, miss: 0, sgSum: 0 }
        };
        const regTryRecords = [];

        // --- 4. 구간별 체력 & 멘탈 ---
        const stretches = [
            { label: '1~3H',   sub: '워밍업', min: 1,  max: 3,  holes: 0, overSum: 0 },
            { label: '4~9H',   sub: '전반',   min: 4,  max: 9,  holes: 0, overSum: 0 },
            { label: '10~12H', sub: '후반초', min: 10, max: 12, holes: 0, overSum: 0 },
            { label: '13~15H', sub: '후반중', min: 13, max: 15, holes: 0, overSum: 0 },
            { label: '16~18H', sub: '마무리', min: 16, max: 18, holes: 0, overSum: 0 }
        ];
        const mental = {
            afterDb:     { cnt: 0, overSum: 0, bounceBack: 0 },
            afterPen:    { cnt: 0, overSum: 0, bounceBack: 0 },
            afterBirdie: { cnt: 0, overSum: 0 },
            trouble:     { cnt: 0, dbPlus: 0 }
        };

        // --- 5. 의사결정 전략 & 멀리건 ---
        const par5Strat = {
            attack: { cnt: 0, scoreSum: 0, parBetter: 0, sgSum: 0 },
            layup:  { cnt: 0, scoreSum: 0, parBetter: 0, sgSum: 0 }
        };
        const shortPar4 = {
            driver: { cnt: 0, scoreSum: 0, firHit: 0, penCnt: 0, sgSum: 0 },
            safe:   { cnt: 0, scoreSum: 0, firHit: 0, penCnt: 0, sgSum: 0 }
        };
        const mulliganStats = { total: 0, byHole: {}, byClub: {} };

        // --- 6. 코치용 누적 SG & 퍼팅 미스 집계 ---
        const coachSG = { Driver: 0, WoodLong: 0, MidShort: 0, Wedge: 0, Putter: 0 };
        const coachUsed = { Driver: 0, WoodLong: 0, MidShort: 0, Wedge: 0, Putter: 0 };
        const puttMissCounts = { PRO: 0, AMA: 0, SHT: 0, LNG: 0, PUL: 0, PSH: 0 };
        let totalScoreSum = 0, total3Putts = 0, totalPuttHoles = 0, totalTeePen = 0, totalTeeSlice = 0, totalTeeHook = 0, totalTeeShots = 0;

        targetRounds.forEach(round => {
            totalScoreSum += (round.totalScore || 0);
            const fallbackDiffs = (round.holeGreenDiffs && Object.keys(round.holeGreenDiffs).length > 0) ? null : lookupCourseGreenDiffsForRound(round);

            let prevWasDb = false, prevWasPen = false, prevWasBirdie = false;

            for (let h = 1; h <= 18; h++) {
                const sVal = round.scores ? round.scores[h] : 0;
                const pVal = round.pars ? (round.pars[h] || 4) : 4;
                if (!sVal || sVal === 0) {
                    prevWasDb = false; prevWasPen = false; prevWasBirdie = false;
                    continue;
                }
                const over = sVal - pVal;

                // 멘탈: 직전 홀 이벤트 이후 현재 홀 성적
                if (h > 1) {
                    if (prevWasDb) { mental.afterDb.cnt++; mental.afterDb.overSum += over; if (over <= 0) mental.afterDb.bounceBack++; }
                    if (prevWasPen) { mental.afterPen.cnt++; mental.afterPen.overSum += over; if (over <= 0) mental.afterPen.bounceBack++; }
                    if (prevWasBirdie) { mental.afterBirdie.cnt++; mental.afterBirdie.overSum += over; }
                }

                // 구간별 체력
                const stObj = stretches.find(st => h >= st.min && h <= st.max);
                if (stObj) { stObj.holes++; stObj.overSum += over; }

                const rawShots = round.shotDetails ? (round.shotDetails[h] || []) : [];
                // 멀리건 집계
                rawShots.forEach(s => {
                    if (s && s.isMulligan) {
                        mulliganStats.total++;
                        mulliganStats.byHole[h] = (mulliganStats.byHole[h] || 0) + 1;
                        if (s.club) mulliganStats.byClub[s.club] = (mulliganStats.byClub[s.club] || 0) + 1;
                    }
                });

                const validShots = rawShots.filter(s => s && !s.isMulligan);
                const hSGRes = calculateHoleSG(rawShots, pVal, bKey);
                for (let k in coachSG) {
                    coachSG[k] += hSGRes.sg[k];
                    coachUsed[k] += hSGRes.used[k];
                }

                // 홀 기본 이벤트
                let hasPen = false, hasTrouble = false, pCount = 0, firstPuttDist = 0;
                validShots.forEach((s, i) => {
                    const c = s.club;
                    if (isPenalty(c)) {
                        hasPen = true; hasTrouble = true;
                        if (i === 1) totalTeePen++;
                    }
                    if (isBunker(s.landing) || isRough(s.landing) || isTrouble(s.landing)) hasTrouble = true;
                    if (isPutter(c)) {
                        pCount++;
                        if (pCount === 1) firstPuttDist = parseFloat(s.distance) || 0;
                        if (s.puttResult && (parseFloat(s.distance) || 0) <= 6) {
                            decodePuttMissComponents(s.puttResult, s.trajectory).forEach(code => {
                                if (puttMissCounts[code] !== undefined) puttMissCounts[code]++;
                            });
                        }
                    } else if (isConcede(c)) {
                        pCount++;
                        if (pCount === 1) firstPuttDist = parseFloat(s.distance) || 1.0;
                    }
                });

                if (pCount > 0) {
                    totalPuttHoles++;
                    if (pCount >= 3) total3Putts++;
                }
                if (hasTrouble) {
                    mental.trouble.cnt++;
                    if (over >= 2) mental.trouble.dbPlus++;
                }

                // GIR 판정 (validShots 기준)
                let targetIdx = pVal - 3, actualGirIdx = -1;
                for (let i = 0; i <= targetIdx; i++) {
                    if (validShots[i]) {
                        let isGr = false;
                        if (validShots[i + 1]) {
                            if (isGreen(validShots[i + 1].landing) || isPutter(validShots[i + 1].club) || isHoleIn(validShots[i + 1].club) || isConcede(validShots[i + 1].club)) isGr = true;
                        } else if (isHoleIn(validShots[i].club) || isConcede(validShots[i].club)) {
                            isGr = true;
                        }
                        if (isGr) { actualGirIdx = i; break; }
                    }
                }
                const isGir = actualGirIdx !== -1;
                const evalShot = validShots[isGir ? actualGirIdx : targetIdx];
                const isGirChance = !!(evalShot && !isPenalty(evalShot.club) && !isSpecialTee(evalShot.club));
                const isFir = pVal > 3 && validShots[1] && isFairway(validShots[1].landing);

                // 코스 조건별 집계
                const elevVal = (round.holeElevations && round.holeElevations[h] !== undefined) ? (parseFloat(round.holeElevations[h]) || 0) : 0;
                const eKey = elevVal > 0 ? 'up' : (elevVal < 0 ? 'down' : 'flat');
                elevStats[eKey].holes++; elevStats[eKey].overSum += over;
                if (isGirChance) { elevStats[eKey].girTry++; if (isGir) elevStats[eKey].girHit++; }

                const layVal = (round.holeLayouts && round.holeLayouts[h] && layStats[round.holeLayouts[h]]) ? round.holeLayouts[h] : '스트레이트';
                layStats[layVal].holes++; layStats[layVal].overSum += over;
                if (pVal > 3) {
                    layStats[layVal].firTry++;
                    if (isFir) layStats[layVal].firHit++;
                    if (validShots[1] && isPenalty(validShots[1].club)) layStats[layVal].penCnt++;
                }

                const pinVal = (round.pinPositions && round.pinPositions[h] && pinStats[round.pinPositions[h]]) ? round.pinPositions[h] : '중핀';
                pinStats[pinVal].holes++; pinStats[pinVal].overSum += over;
                if (firstPuttDist > 0) { pinStats[pinVal].fpSum += firstPuttDist; pinStats[pinVal].fpCnt++; }
                if (pCount > 0) { pinStats[pinVal].pHoles++; if (pCount >= 3) pinStats[pinVal].p3Cnt++; }

                let gdVal = '보통';
                if (round.holeGreenDiffs && round.holeGreenDiffs[h]) gdVal = round.holeGreenDiffs[h];
                else if (fallbackDiffs && fallbackDiffs[h]) gdVal = fallbackDiffs[h];
                else if (round.greenDiff === '어려움') gdVal = '어려움';
                if (!gDiffStats[gdVal]) gdVal = '보통';
                gDiffStats[gdVal].holes++; gDiffStats[gdVal].overSum += over;
                if (pCount > 0) { gDiffStats[gdVal].pHoles++; gDiffStats[gdVal].puttSum += pCount; if (pCount >= 3) gDiffStats[gdVal].p3Cnt++; }

                // 샷 단위 분석 (거리 구간 + 클럽 누적 + 전략)
                validShots.forEach((s, i) => {
                    const c = s.club;
                    if (!c || isHoleIn(c) || isConcede(c) || isPenalty(c) || isSpecialTee(c)) return;

                    const sgRes = evaluateShotSGAt(validShots, i, bKey);

                    // 티샷 구질 통계 (코치용)
                    if (i === 0 && pVal > 3) {
                        totalTeeShots++;
                        if (isSlice(s.trajectory)) totalTeeSlice++;
                        if (isHook(s.trajectory)) totalTeeHook++;
                    }

                    // 퍼터 제외 필드 클럽 랭킹 집계
                    if (!isPutter(c)) {
                        ensureClub(c);
                        clubMap[c].use++;
                        clubMap[c].sg += sgRes.sg;

                        const nextS = validShots[i + 1];
                        const isDead = nextS && (isPenalty(nextS.club) || isSpecialTee(nextS.club));
                        if (isDead) { clubMap[c].pen++; clubMap[c].miss++; }
                        else if (s.trajectory === 'TP') { clubMap[c].tp++; clubMap[c].miss++; }
                        else if (s.trajectory === 'DF') { clubMap[c].df++; clubMap[c].miss++; }

                        const distTraveled = getShotTraveledDistance(s, nextS);
                        if (distTraveled > 0 && !isDead && s.trajectory !== 'TP' && s.trajectory !== 'DF' && s.trajectory !== 'AP') {
                            clubMap[c].distSum += getNormalizedDistance(distTraveled, c, s.trajectory || 'ST', h, round, s);
                            clubMap[c].distCnt++;
                        }

                        // 거리 구간별 어프로치 버킷 (티샷 제외, 단 Par 3 티샷은 어프로치에 포함)
                        const isApproachShot = (pVal === 3 && i === 0) || (i > 0);
                        const shotDist = parseFloat(s.distance) || 0;
                        if (isApproachShot && shotDist > 0) {
                            const bk = buckets.find(b => (b.id === 'b30' ? shotDist <= 30 : (shotDist > b.min && shotDist <= b.max)));
                            if (bk) {
                                bk.cnt++;
                                bk.sgSum += sgRes.sg;
                                // 다음 정상 샷이 그린이면 적중 + 핀 접근 거리 기록
                                let k = i + 1;
                                let hadPenAfter = false;
                                while (k < validShots.length && (isPenalty(validShots[k].club) || isSpecialTee(validShots[k].club))) { hadPenAfter = true; k++; }
                                const nextReal = validShots[k];
                                if (!hadPenAfter) {
                                    if (!nextReal || isHoleIn(nextReal.club)) {
                                        bk.grHit++; bk.proxSum += 0; bk.proxCnt++;
                                    } else if (isConcede(nextReal.club)) {
                                        bk.grHit++; bk.proxSum += (parseFloat(nextReal.distance) || 1.0); bk.proxCnt++;
                                    } else if (isGreen(nextReal.landing) || isPutter(nextReal.club)) {
                                        bk.grHit++; bk.proxSum += (parseFloat(nextReal.distance) || 0); bk.proxCnt++;
                                    }
                                }
                            }
                        }

                        // 언듈레이션 / 라이 / 바람 방향별 성적 집계
                        const wasLegTr = (s.undulation === '트러블');
                        const sLieNorm = wasLegTr ? 'TR' : (s.landing || (i === 0 ? 'TEE' : 'FW'));
                        const sUndulNorm = wasLegTr ? '평지' : (s.undulation || '평지');
                        const sWindNorm = s.windDir || '무';

                        let shotMissReason = null;
                        if (isDead) shotMissReason = String(nextS.landing || '').includes('OB') ? 'OB' : 'HZ';
                        else if (s.trajectory === 'TP') shotMissReason = '탑핑';
                        else if (s.trajectory === 'DF') shotMissReason = '뒷땅';
                        else if (s.trajectory === 'SL' || s.trajectory === 'PSL') shotMissReason = '슬라이스';
                        else if (s.trajectory === 'HK' || s.trajectory === 'PHK') shotMissReason = '훅';
                        else if (nextS && isTrouble(nextS.landing)) shotMissReason = '트러블';

                        if (undulStats[sUndulNorm]) {
                            undulStats[sUndulNorm].cnt++;
                            undulStats[sUndulNorm].sgSum += sgRes.sg;
                            if (shotMissReason) {
                                undulStats[sUndulNorm].miss++;
                                undulStats[sUndulNorm].reasons[shotMissReason] = (undulStats[sUndulNorm].reasons[shotMissReason] || 0) + 1;
                            }
                        }
                        if (liePerfStats[sLieNorm]) {
                            liePerfStats[sLieNorm].cnt++;
                            liePerfStats[sLieNorm].sgSum += sgRes.sg;
                            if (shotMissReason) liePerfStats[sLieNorm].miss++;
                        }
                        if (windPerfStats[sWindNorm]) {
                            windPerfStats[sWindNorm].cnt++;
                            windPerfStats[sWindNorm].sgSum += sgRes.sg;
                            if (shotMissReason) windPerfStats[sWindNorm].miss++;
                        }
                    }
                });

                // 레귤러온 트라이 (GIR Approach) 레코드 수집
                const regTryIdx = isGir ? actualGirIdx : targetIdx;
                const regShot = (regTryIdx >= 0 && validShots[regTryIdx]) ? validShots[regTryIdx] : null;
                if (regShot && !isPenalty(regShot.club) && !isSpecialTee(regShot.club) && !isPutter(regShot.club) && !isHoleIn(regShot.club) && !isConcede(regShot.club)) {
                    const rDist = parseFloat(regShot.distance) || 0;
                    if (rDist > 0) {
                        const rBucketId = rDist <= 100 ? 'r100' : (rDist <= 120 ? 'r120' : (rDist <= 140 ? 'r140' : (rDist <= 160 ? 'r160' : (rDist <= 180 ? 'r180' : 'r180p'))));
                        const wasRegLegTr = (regShot.undulation === '트러블');
                        const rLie = wasRegLegTr ? 'TR' : (regTryIdx === 0 ? 'TEE' : (regShot.landing || 'FW'));
                        const rUndul = wasRegLegTr ? '평지' : (regShot.undulation || '평지');
                        const rWind = regShot.windDir || '무';
                        const rSG = evaluateShotSGAt(validShots, regTryIdx, bKey).sg;

                        const nextAfterReg = validShots[regTryIdx + 1];
                        let rSuccess = false, rProx = null, rResLie = '-', rResRem = 0;
                        const rHadPen = !!(nextAfterReg && (isPenalty(nextAfterReg.club) || isSpecialTee(nextAfterReg.club)));
                        if (!rHadPen) {
                            if (!nextAfterReg || isHoleIn(nextAfterReg.club)) {
                                rSuccess = true; rProx = 0; rResLie = 'HOLE';
                            } else if (isConcede(nextAfterReg.club)) {
                                rSuccess = true; rProx = parseFloat(nextAfterReg.distance) || 1.0; rResLie = 'OK';
                            } else if (isGreen(nextAfterReg.landing) || isPutter(nextAfterReg.club)) {
                                rSuccess = true; rProx = parseFloat(nextAfterReg.distance) || 0; rResLie = 'GR';
                            } else {
                                rResLie = nextAfterReg.landing || 'RH';
                                rResRem = parseFloat(nextAfterReg.distance) || 0;
                            }
                        } else {
                            rResLie = String(nextAfterReg.landing || '').includes('OB') ? 'OB' : 'HZ';
                            rResRem = parseFloat(nextAfterReg.distance) || 0;
                        }

                        regTryRecords.push({
                            date: round.date || '',
                            courseName: round.courseName || '구장',
                            hole: h, par: pVal, score: sVal, over: over,
                            dist: rDist, bucketId: rBucketId, club: regShot.club,
                            lie: rLie, undul: rUndul, wind: rWind, traj: regShot.trajectory || 'ST',
                            sg: rSG, success: rSuccess, prox: rProx, resLie: rResLie, resRem: rResRem
                        });
                    }
                }

                // 전략 1: 파5 세컨샷 (공략 vs 레이업)
                if (pVal === 5 && validShots.length >= 2 && validShots[1] && !isPenalty(validShots[1].club) && !isSpecialTee(validShots[1].club) && !isPutter(validShots[1].club)) {
                    const secCat = categorizeClub(validShots[1].club);
                    const secSG = evaluateShotSGAt(validShots, 1, bKey).sg;
                    if (secCat === 'WoodLong' || secCat === 'Driver') {
                        par5Strat.attack.cnt++; par5Strat.attack.scoreSum += sVal; par5Strat.attack.sgSum += secSG;
                        if (sVal <= 5) par5Strat.attack.parBetter++;
                    } else if (secCat === 'MidShort' || secCat === 'Wedge') {
                        par5Strat.layup.cnt++; par5Strat.layup.scoreSum += sVal; par5Strat.layup.sgSum += secSG;
                        if (sVal <= 5) par5Strat.layup.parBetter++;
                    }
                }

                // 전략 2: 짧은 파4 (320m 이하) 티샷 (드라이버 vs 우드/아이언)
                const holeDist = (validShots[0] && validShots[0].distance) ? parseFloat(validShots[0].distance) : (round.holeDistances ? parseFloat(round.holeDistances[h]) : 340);
                if (pVal === 4 && holeDist > 0 && holeDist <= 320 && validShots[0]) {
                    const teeClub = validShots[0].club;
                    const teeSG = evaluateShotSGAt(validShots, 0, bKey).sg;
                    const teeHadPen = validShots[1] && (isPenalty(validShots[1].club) || isSpecialTee(validShots[1].club));
                    const grp = isDriver(teeClub) ? shortPar4.driver : shortPar4.safe;
                    grp.cnt++; grp.scoreSum += sVal; grp.sgSum += teeSG;
                    if (isFir) grp.firHit++;
                    if (teeHadPen) grp.penCnt++;
                }

                prevWasDb = (over >= 2);
                prevWasPen = hasPen;
                prevWasBirdie = (over <= -1);
            }
        });

        // =====================================================================
        // RENDER 1: 🔥 타수 절감 시뮬레이션 & 맞춤 연습 처방
        // =====================================================================
        const avgScoreNow = roundCount > 0 ? (totalScoreSum / roundCount) : 0;
        const sgPerRound = {};
        const catNames = { Driver: '드라이버', WoodLong: '우드/롱아이언', MidShort: '미들/숏아이언', Wedge: '웨지', Putter: '퍼터' };
        Object.keys(coachSG).forEach(k => {
            sgPerRound[k] = (coachUsed[k] > 0 && roundCount > 0) ? (coachSG[k] / roundCount) : 0;
        });

        const lossRanking = Object.keys(sgPerRound)
            .filter(k => coachUsed[k] > 0 && sgPerRound[k] < -0.05)
            .sort((a, b) => sgPerRound[a] - sgPerRound[b]);

        const subEl = document.getElementById('coach-benchmark-subtitle');
        if (subEl) subEl.innerText = `${bLabel} 기준 · ${scope === 'LAST10' ? '최근 ' + roundCount : '전체 ' + roundCount}경기 누적 진단`;
        const drillsSubEl = document.getElementById('coach-drills-subtitle');
        if (drillsSubEl) drillsSubEl.innerText = `${bLabel} 기준 손실 상위 2개 영역 맞춤 훈련 처방`;

        const simBox = document.getElementById('coach-sim-box');
        const drillsList = document.getElementById('coach-drills-list');

        // 거리 버킷 중 가장 약한 웨지/아이언 구간 찾기
        const wedgeBuckets = buckets.slice(0, 3).filter(b => b.cnt >= 3);
        const ironBuckets = buckets.slice(3, 6).filter(b => b.cnt >= 3);
        const worstWedgeBk = wedgeBuckets.length ? [...wedgeBuckets].sort((a, b) => (a.sgSum / a.cnt) - (b.sgSum / b.cnt))[0] : null;
        const worstIronBk = ironBuckets.length ? [...ironBuckets].sort((a, b) => (a.sgSum / a.cnt) - (b.sgSum / b.cnt))[0] : null;

        // 주된 퍼팅 미스 성향 찾기
        const topPuttMiss = Object.entries(puttMissCounts).sort((a, b) => b[1] - a[1])[0];

        const buildDrillCard = (catKey, perRoundVal, rankIdx) => {
            let title = '', drill = '', passGoal = '';
            const lossTxt = perRoundVal.toFixed(2) + '타/R';
            if (catKey === 'Driver') {
                const sliceRate = totalTeeShots > 0 ? Math.round((totalTeeSlice / totalTeeShots) * 100) : 0;
                const hookRate = totalTeeShots > 0 ? Math.round((totalTeeHook / totalTeeShots) * 100) : 0;
                const avgTeePen = roundCount > 0 ? (totalTeePen / roundCount).toFixed(1) : '0.0';
                title = `🚀 드라이버 (${lossTxt})`;
                if (parseFloat(avgTeePen) >= 1.0) {
                    drill = `티샷 벌타가 라운드당 ${avgTeePen}회 발생합니다. 풀스윙 난타 대신 스텝·플라밍고 드릴로 하체 밸런스를 먼저 잡은 뒤 80% 힘으로 리듬을 고정하세요.`;
                    passGoal = `통과 기준: 드라이버 10구 중 좌우 30m 가상 페어웨이 7구 이상 안착`;
                } else {
                    const dirHint = sliceRate > hookRate ? `슬라이스(${sliceRate}%)` : (hookRate > sliceRate ? `훅(${hookRate}%)` : '좌우 편차');
                    drill = `티샷 ${dirHint} 관리가 핵심입니다. 에이밍 스틱을 두고 스타트 라인과 체중 이동 타이밍을 체크하며 스윙하세요.`;
                    passGoal = `통과 기준: 연속 5구 정타 + 원하는 한쪽 구질(페이드/드로우) 일관성 확보`;
                }
            } else if (catKey === 'WoodLong') {
                title = `🪵 우드/롱아이언 (${lossTxt})`;
                drill = `긴 클럽 미스샷이 타수를 깎고 있습니다. 연습장에서 매번 드라이버 다음 샷처럼 1구씩 루틴을 지켜 치고, 필드에선 트러블 시 펀치샷 탈출을 우선하세요.`;
                passGoal = `통과 기준: 3W·유틸·롱아 10구 중 탑핑/뒷땅 1회 이하, 캐리 170m+ 7구 이상`;
            } else if (catKey === 'MidShort') {
                const bkHint = worstIronBk ? ` 특히 [${worstIronBk.label}] 구간(적중 ${Math.round(worstIronBk.grHit/worstIronBk.cnt*100)}%)이 취약합니다.` : '';
                title = `🎯 미들/숏아이언 (${lossTxt})`;
                drill = `아이언 그린 적중률을 끌어올릴 차례입니다.${bkHint} 하체 회전 리드와 일정한 탄도 유지에 집중하며 매 샷 다른 타깃을 겨냥하세요.`;
                passGoal = `통과 기준: 주력 아이언(7~9I) 10구 중 설정 캐리 ±5m 이내 6구 이상`;
            } else if (catKey === 'Wedge') {
                const bkHint = worstWedgeBk ? ` [${worstWedgeBk.label}] 구간(평균SG ${(worstWedgeBk.sgSum/worstWedgeBk.cnt).toFixed(2)})을 집중 공략하세요.` : '';
                title = `⛳ 웨지·어프로치 (${lossTxt})`;
                drill = `100m 이내에서 타수를 지키는 게 싱글의 지름길입니다.${bkHint} 핀이 아니라 '낙구 지점(캐리)'을 30·50·70m로 쪼개 시계추 스윙 크기를 암기하세요.`;
                passGoal = `통과 기준: 30/50/70m 각 5구씩 캐리 오차 ±3m 이내 10/15 성공`;
            } else {
                const p3Rate = totalPuttHoles > 0 ? Math.round((total3Putts / totalPuttHoles) * 100) : 0;
                let missTip = '10m 롱퍼트 거리감과 2m 클러치 스트로크를 분리해 연습하세요.';
                if (topPuttMiss && topPuttMiss[1] >= 2) {
                    const mMap = {
                        SHT: '짧은 미스(SHT)가 많습니다. 홀컵 30cm 뒤를 목표 지점으로 삼고 과감히 통과시키세요.',
                        LNG: '지나치는 미스(LNG)가 잦습니다. 백스윙 크기를 줄이고 템포로 거리를 조절하세요.',
                        AMA: '경사를 덜 보는(AMA) 성향입니다. 평소 읽은 브레이크보다 1.5배 더 높게 겨냥하세요.',
                        PRO: '경사를 과하게 보는(PRO) 성향입니다. 라인을 조금 덜 보고 스피드를 맞추세요.',
                        PUL: '직진펏 당김(PUL)이 있습니다. 1m 앞에 게이트(티 2개)를 두고 통과 훈련을 하세요.',
                        PSH: '직진펏 밀림(PSH)이 있습니다. 임팩트 시 퍼터 헤드가 열리지 않게 직진 팔로우스루를 점검하세요.'
                    };
                    if (mMap[topPuttMiss[0]]) missTip = mMap[topPuttMiss[0]];
                }
                title = `🏌️‍♂️ 퍼터 (${lossTxt})`;
                drill = `쓰리펏 비율 ${p3Rate}%. ${missTip}`;
                passGoal = `통과 기준: 2m 10연속 홀인 + 10m 래그퍼트 반경 1m 존 8/10 안착`;
            }
            return `<div class="bg-slate-800/80 border border-slate-700 rounded-lg p-2.5 space-y-1">
                <div class="flex justify-between items-center">
                    <span class="text-[10.5px] font-black text-amber-300">처방 ${rankIdx + 1}. ${title}</span>
                </div>
                <p class="text-[10px] text-slate-200 leading-snug break-keep">${drill}</p>
                <p class="text-[9px] text-emerald-400 font-bold bg-emerald-950/60 px-2 py-1 rounded border border-emerald-800/60">✅ ${passGoal}</p>
            </div>`;
        };

        if (lossRanking.length === 0) {
            if (simBox) simBox.innerHTML = `🌟 현재 <b>${bLabel}</b> 기준 대비 눈에 띄는 손실 영역이 없습니다! 기준을 한 단계 올려(예: 스크래치 72타) 다음 목표의 약점을 점검해 보세요.`;
            if (drillsList) drillsList.innerHTML = `<div class="bg-slate-800/80 border border-emerald-700/60 rounded-lg p-2.5 text-[10px] text-emerald-300 font-bold text-center break-keep">🌟 모든 영역이 ${bLabel} 기준 이상입니다! 현재의 좋은 리듬을 유지하거나 상단 SG 기준을 한 단계 올려보세요.</div>`;
        } else {
            const top2 = lossRanking.slice(0, 2);
            const saveSum = top2.reduce((acc, k) => acc + Math.abs(sgPerRound[k]), 0);
            const projectedScore = Math.max(65, avgScoreNow - saveSum);
            const topNames = top2.map(k => `<b class="text-amber-300">[${catNames[k]}]</b>`).join('과 ');
            if (simBox) {
                simBox.innerHTML = `📊 <b>${bLabel}</b> 기준 대비 ${topNames}에서 라운드당 총 <b class="text-red-400">-${saveSum.toFixed(1)}타</b>를 잃고 있습니다.<br>이 ${top2.length}개 영역만 기준 수준으로 끌어올려도 평균 스코어가 <b class="text-white">${avgScoreNow.toFixed(1)}타 → <span class="text-emerald-400">${projectedScore.toFixed(1)}타</span></b>로 단축됩니다!`;
            }
            if (drillsList) {
                drillsList.innerHTML = top2.map((k, idx) => buildDrillCard(k, sgPerRound[k], idx)).join('');
            }
        }

        // =====================================================================
        // RENDER 2: 서브탭 1 — 거리 구간별 어프로치 & 누적 클럽 랭킹
        // =====================================================================
        const bkTbody = document.getElementById('deep-dist-bucket-tbody');
        if (bkTbody) {
            bkTbody.innerHTML = buckets.map(b => {
                if (b.cnt === 0) {
                    return `<tr class="text-gray-300"><td class="py-1.5 font-bold text-gray-500">${b.label}</td><td>0</td><td>-</td><td>-</td><td>-</td></tr>`;
                }
                const hitPct = Math.round((b.grHit / b.cnt) * 100);
                const avgProx = b.proxCnt > 0 ? (b.proxSum / b.proxCnt).toFixed(1) + 'm' : '-';
                const avgSG = b.sgSum / b.cnt;
                const sgCls = avgSG > 0.02 ? 'text-red-600 font-black' : (avgSG < -0.02 ? 'text-blue-600 font-black' : 'text-gray-500');
                const sgTxt = (avgSG > 0 ? '+' : '') + avgSG.toFixed(2);
                return `<tr class="hover:bg-slate-50">
                    <td class="py-1.5 font-bold text-slate-700">${b.label}</td>
                    <td class="py-1.5 text-slate-500">${b.cnt}</td>
                    <td class="py-1.5 text-emerald-700 font-bold">${hitPct}%</td>
                    <td class="py-1.5 text-slate-600">${avgProx}</td>
                    <td class="py-1.5 ${sgCls}">${sgTxt}</td>
                </tr>`;
            }).join('');
        }

        const bkInsight = document.getElementById('deep-dist-bucket-insight');
        if (bkInsight) {
            const validBks = buckets.filter(b => b.cnt >= 3);
            if (validBks.length >= 2) {
                const bestBk = [...validBks].sort((a, b) => (b.sgSum / b.cnt) - (a.sgSum / a.cnt))[0];
                const worstBk = [...validBks].sort((a, b) => (a.sgSum / a.cnt) - (b.sgSum / b.cnt))[0];
                bkInsight.innerHTML = `💡 최적 레이업 추천: <b>${bestBk.label}</b> (SG ${(bestBk.sgSum/bestBk.cnt)>=0?'+':''}${(bestBk.sgSum/bestBk.cnt).toFixed(2)}) · 집중 연습 필요: <span class="text-red-600 font-black">${worstBk.label}</span> (SG ${(worstBk.sgSum/worstBk.cnt).toFixed(2)})`;
            } else {
                bkInsight.innerText = '거리 구간별 3회 이상 데이터가 쌓이면 최적 레이업·연습 거리를 추천합니다.';
            }
        }

        const clubArr = Object.entries(clubMap).map(([name, d]) => ({
            name, ...d,
            avgSG: d.use > 0 ? d.sg / d.use : 0,
            missRate: d.use > 0 ? Math.round((d.miss / d.use) * 100) : 0,
            avgDist: d.distCnt > 0 ? (d.distSum / d.distCnt).toFixed(1) : '-'
        }));

        const rankedForCards = clubArr.filter(c => c.use >= 2);
        const top3 = [...rankedForCards].sort((a, b) => b.sg - a.sg).filter(c => c.sg > 0).slice(0, 3);
        const bot3 = [...rankedForCards].sort((a, b) => a.sg - b.sg).filter(c => c.sg < 0).slice(0, 3);

        const renderRankList = (arr, isGood) => {
            if (arr.length === 0) return `<p class="text-[9px] text-gray-400">해당 클럽 없음</p>`;
            return arr.map((c, idx) => `
                <div class="flex justify-between items-center bg-white/80 px-1.5 py-1 rounded border ${isGood ? 'border-red-100' : 'border-blue-100'}">
                    <span class="font-black text-gray-800">${idx+1}. ${c.name} <span class="text-[8px] font-normal text-gray-400">(${c.use}회)</span></span>
                    <span class="font-black ${isGood ? 'text-red-600' : 'text-blue-600'}">${c.sg > 0 ? '+' : ''}${c.sg.toFixed(1)}타</span>
                </div>
            `).join('');
        };
        const top3El = document.getElementById('deep-club-top3');
        const bot3El = document.getElementById('deep-club-bot3');
        if (top3El) top3El.innerHTML = renderRankList(top3, true);
        if (bot3El) bot3El.innerHTML = renderRankList(bot3, false);

        const allClubsTbody = document.getElementById('deep-all-clubs-tbody');
        if (allClubsTbody) {
            const ordered = [...clubArr].sort((a, b) => {
                let ia = myClubs.findIndex(mc => mc.name === a.name);
                let ib = myClubs.findIndex(mc => mc.name === b.name);
                return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
            });
            allClubsTbody.innerHTML = ordered.length ? ordered.map(c => {
                const sgCls = c.sg > 0.05 ? 'text-red-600 font-black' : (c.sg < -0.05 ? 'text-blue-600 font-black' : 'text-gray-500');
                return `<tr>
                    <td class="py-1.5 font-black text-emerald-700">${c.name}</td>
                    <td class="py-1.5">${c.use}회</td>
                    <td class="py-1.5">${c.avgDist === '-' ? '-' : c.avgDist + 'm'}</td>
                    <td class="py-1.5 ${c.missRate >= 20 ? 'text-red-500 font-bold' : 'text-slate-600'}">${c.missRate}% <span class="text-[8px] text-gray-400">(${c.miss})</span></td>
                    <td class="py-1.5 ${sgCls}">${c.sg > 0 ? '+' : ''}${c.sg.toFixed(1)} <span class="text-[8px] font-normal text-gray-400">(${c.avgSG >= 0 ? '+' : ''}${c.avgSG.toFixed(2)})</span></td>
                </tr>`;
            }).join('') : '<tr><td colspan="5" class="py-3 text-gray-400">클럽 데이터가 부족합니다.</td></tr>';
        }

        // =====================================================================
        // RENDER 3: 서브탭 2 — 코스 조건별 취약점
        // =====================================================================
        const fmtOver = (sum, cnt) => {
            if (!cnt) return '-';
            const v = sum / cnt;
            return (v > 0 ? '+' : '') + v.toFixed(2);
        };
        const courseCondEl = document.getElementById('deep-course-cond-content');
        if (courseCondEl) {
            const buildCondTable = (title, headers, rowsHtml) => `
                <div>
                    <p class="text-[10px] font-black text-gray-600 mb-1">${title}</p>
                    <table class="w-full text-center text-[10px] table-fixed border border-gray-100 rounded overflow-hidden">
                        <thead class="bg-slate-100 text-slate-500 border-b border-slate-200">
                            <tr>${headers.map(h => `<th class="py-1">${h}</th>`).join('')}</tr>
                        </thead>
                        <tbody class="divide-y divide-slate-100 font-semibold text-slate-700">${rowsHtml}</tbody>
                    </table>
                </div>`;

            const elevRows = ['up', 'flat', 'down'].map(k => {
                const d = elevStats[k];
                const girTxt = d.girTry > 0 ? Math.round((d.girHit / d.girTry) * 100) + '%' : '-';
                return `<tr><td class="py-1.5 text-left pl-2 font-bold">${d.label}</td><td>${d.holes}H</td><td class="${d.holes && (d.overSum/d.holes)>=1 ? 'text-red-600 font-black' : ''}">${fmtOver(d.overSum, d.holes)}</td><td class="text-emerald-700">${girTxt}</td></tr>`;
            }).join('');

            const layRows = ['스트레이트', '좌도그렉', '우도그렉', 'S자코스'].map(k => {
                const d = layStats[k];
                const firTxt = d.firTry > 0 ? Math.round((d.firHit / d.firTry) * 100) + '%' : '-';
                const penTxt = d.firTry > 0 ? Math.round((d.penCnt / d.firTry) * 100) + '%' : '-';
                return `<tr><td class="py-1.5 text-left pl-2 font-bold">${d.label}</td><td>${d.holes}H</td><td class="text-emerald-700">${firTxt}</td><td class="${d.penCnt>0?'text-red-500 font-bold':''}">${penTxt}</td><td class="${d.holes && (d.overSum/d.holes)>=1 ? 'text-red-600 font-black' : ''}">${fmtOver(d.overSum, d.holes)}</td></tr>`;
            }).join('');

            const pinRows = ['앞핀', '중핀', '백핀'].map(k => {
                const d = pinStats[k];
                const fpTxt = d.fpCnt > 0 ? (d.fpSum / d.fpCnt).toFixed(1) + 'm' : '-';
                const p3Txt = d.pHoles > 0 ? Math.round((d.p3Cnt / d.pHoles) * 100) + '%' : '-';
                return `<tr><td class="py-1.5 text-left pl-2 font-bold">${d.label}</td><td>${d.holes}H</td><td>${fpTxt}</td><td class="${d.p3Cnt>0?'text-orange-500 font-bold':''}">${p3Txt}</td><td>${fmtOver(d.overSum, d.holes)}</td></tr>`;
            }).join('');

            const gdRows = ['보통', '어려움'].map(k => {
                const d = gDiffStats[k];
                const avgP = d.pHoles > 0 ? (d.puttSum / d.pHoles).toFixed(2) + '개' : '-';
                const p3Txt = d.pHoles > 0 ? Math.round((d.p3Cnt / d.pHoles) * 100) + '%' : '-';
                return `<tr><td class="py-1.5 text-left pl-2 font-bold">${d.label}</td><td>${d.holes}H</td><td>${avgP}</td><td class="${d.p3Cnt>0?'text-orange-500 font-bold':''}">${p3Txt}</td><td>${fmtOver(d.overSum, d.holes)}</td></tr>`;
            }).join('');

            const fmtAvgSG = (sum, cnt) => {
                if (!cnt) return '-';
                const v = sum / cnt;
                const cls = v > 0.02 ? 'text-red-600 font-black' : (v < -0.02 ? 'text-blue-600 font-black' : 'text-gray-500');
                return `<span class="${cls}">${v > 0 ? '+' : ''}${v.toFixed(2)}</span>`;
            };

            const undulRows = ['평지', '오르막', '내리막', '발끝오르막', '발끝내리막'].map(k => {
                const d = undulStats[k];
                const missTxt = d.cnt > 0 ? Math.round((d.miss / d.cnt) * 100) + '%' : '-';
                const topR = Object.entries(d.reasons).sort((a, b) => b[1] - a[1])[0];
                const rTxt = topR ? `${topR[0]}(${topR[1]})` : (d.cnt > 0 ? '없음' : '-');
                return `<tr><td class="py-1.5 text-left pl-2 font-bold">${d.label}</td><td>${d.cnt}</td><td class="${d.cnt && (d.miss/d.cnt)>=0.3?'text-red-500 font-bold':''}">${missTxt}</td><td>${fmtAvgSG(d.sgSum, d.cnt)}</td><td class="text-[9px] text-slate-500">${rTxt}</td></tr>`;
            }).join('');

            const lieRows = ['FW', 'RH', 'FWB', 'GRB', 'TR'].map(k => {
                const d = liePerfStats[k];
                const missTxt = d.cnt > 0 ? Math.round((d.miss / d.cnt) * 100) + '%' : '-';
                return `<tr><td class="py-1.5 text-left pl-2 font-bold">${d.label}</td><td>${d.cnt}</td><td class="${d.cnt && (d.miss/d.cnt)>=0.3?'text-red-500 font-bold':''}">${missTxt}</td><td>${fmtAvgSG(d.sgSum, d.cnt)}</td></tr>`;
            }).join('');

            const windRows = ['앞', '뒤', '슬라이스', '훅', '무'].map(k => {
                const d = windPerfStats[k];
                const missTxt = d.cnt > 0 ? Math.round((d.miss / d.cnt) * 100) + '%' : '-';
                return `<tr><td class="py-1.5 text-left pl-2 font-bold">${d.label}</td><td>${d.cnt}</td><td class="${d.cnt && (d.miss/d.cnt)>=0.3?'text-red-500 font-bold':''}">${missTxt}</td><td>${fmtAvgSG(d.sgSum, d.cnt)}</td></tr>`;
            }).join('');

            courseCondEl.innerHTML =
                buildCondTable('📐 샷 언듈레이션(라이 경사)별 성적', ['언듈', '시도', '미스율', '평균SG', '주미스'], undulRows) +
                buildCondTable('📍 라이(공 위치)별 샷 성적', ['라이', '시도', '미스율', '평균SG'], lieRows) +
                buildCondTable('💨 샷 바람 방향별 성적', ['바람', '시도', '미스율', '평균SG'], windRows) +
                buildCondTable('⛰️ 홀 경사도별 성적', ['경사도', '홀수', '평균오버파', 'GIR'], elevRows) +
                buildCondTable('🗺️ 레이아웃별 티샷·스코어', ['레이아웃', '홀수', 'FIR', '티벌타', '오버파'], layRows) +
                buildCondTable('📍 핀 위치별 퍼팅·스코어', ['핀위치', '홀수', '첫펏', '3펏률', '오버파'], pinRows) +
                buildCondTable('⛳ 홀 그린 난이도별 성적', ['그린난이도', '홀수', '평균퍼트', '3펏률', '오버파'], gdRows);
        }

        const cCondInsight = document.getElementById('deep-course-cond-insight');
        if (cCondInsight) {
            const nonFlatUnduls = ['오르막', '내리막', '발끝오르막', '발끝내리막']
                .filter(k => undulStats[k].cnt >= 3)
                .map(k => ({ lbl: undulStats[k].label, sg: undulStats[k].sgSum / undulStats[k].cnt, miss: Math.round((undulStats[k].miss / undulStats[k].cnt) * 100) }));

            const candidates = [];
            ['up', 'flat', 'down'].forEach(k => { if (elevStats[k].holes >= 5) candidates.push({ lbl: elevStats[k].label, v: elevStats[k].overSum / elevStats[k].holes }); });
            ['좌도그렉', '우도그렉', 'S자코스'].forEach(k => { if (layStats[k].holes >= 3) candidates.push({ lbl: layStats[k].label, v: layStats[k].overSum / layStats[k].holes }); });
            ['앞핀', '중핀', '백핀'].forEach(k => { if (pinStats[k].holes >= 5) candidates.push({ lbl: pinStats[k].label, v: pinStats[k].overSum / pinStats[k].holes }); });
            if (gDiffStats['어려움'].holes >= 3) candidates.push({ lbl: '🔴 어려움 그린', v: gDiffStats['어려움'].overSum / gDiffStats['어려움'].holes });

            const insightParts = [];
            if (nonFlatUnduls.length > 0) {
                const worstU = nonFlatUnduls.sort((a, b) => a.sg - b.sg)[0];
                insightParts.push(`📐 언듈레이션 취약: <b>${worstU.lbl}</b> (평균SG ${worstU.sg.toFixed(2)}, 미스 ${worstU.miss}%)`);
            }
            if (candidates.length > 0) {
                const worst = candidates.sort((a, b) => b.v - a.v)[0];
                insightParts.push(`🚨 취약 코스 조건: <b>${worst.lbl}</b> (홀당 +${worst.v.toFixed(2)}타)`);
            }
            cCondInsight.innerHTML = insightParts.length > 0
                ? insightParts.join('<br>')
                : '언듈레이션·경사도·레이아웃·핀 위치 데이터가 쌓이면 취약 조건을 자동 진단합니다.';
        }

        // =====================================================================
        // RENDER 2.5: 서브탭 2 — 레귤러온 트라이 (GIR Approach) 분석
        // =====================================================================
        window.cachedRegTryRecords = regTryRecords;
        renderRegularOnTrySummary();
        renderRegularOnTryLog();

        // =====================================================================
        // RENDER 4: 서브탭 3 — 구간별 체력 흐름 & 멘탈/연쇄붕괴
        // =====================================================================
        const stretchGrid = document.getElementById('deep-stretch-grid');
        if (stretchGrid) {
            const validStretches = stretches.filter(s => s.holes > 0);
            const maxOver = validStretches.length ? Math.max(...validStretches.map(s => s.overSum / s.holes)) : 0;
            const minOver = validStretches.length ? Math.min(...validStretches.map(s => s.overSum / s.holes)) : 0;

            stretchGrid.innerHTML = stretches.map(s => {
                const avg = s.holes > 0 ? (s.overSum / s.holes) : null;
                const isWorst = avg !== null && validStretches.length > 1 && avg === maxOver;
                const isBest = avg !== null && validStretches.length > 1 && avg === minOver;
                const cardCls = isWorst ? 'bg-red-50 border-red-300 text-red-700' : (isBest ? 'bg-emerald-50 border-emerald-300 text-emerald-700' : 'bg-slate-50 border-gray-200 text-gray-700');
                return `<div class="p-1.5 rounded-lg border ${cardCls}">
                    <div class="text-[9px] font-black">${s.label}</div>
                    <div class="text-[8px] text-gray-400 mb-1">${s.sub}</div>
                    <div class="text-[11px] font-black">${avg === null ? '-' : (avg > 0 ? '+' : '') + avg.toFixed(2)}</div>
                </div>`;
            }).join('');
        }

        const mentalCards = document.getElementById('deep-mental-cards');
        if (mentalCards) {
            const mDbAvg = mental.afterDb.cnt > 0 ? fmtOver(mental.afterDb.overSum, mental.afterDb.cnt) + '타' : '-';
            const mDbBb = mental.afterDb.cnt > 0 ? Math.round((mental.afterDb.bounceBack / mental.afterDb.cnt) * 100) + '%' : '-';
            const mPenAvg = mental.afterPen.cnt > 0 ? fmtOver(mental.afterPen.overSum, mental.afterPen.cnt) + '타' : '-';
            const mBirAvg = mental.afterBirdie.cnt > 0 ? fmtOver(mental.afterBirdie.overSum, mental.afterBirdie.cnt) + '타' : '-';
            const mTrDb = mental.trouble.cnt > 0 ? Math.round((mental.trouble.dbPlus / mental.trouble.cnt) * 100) + '%' : '-';

            mentalCards.innerHTML = `
                <div class="bg-slate-50 border border-gray-200 rounded-lg p-2 text-center">
                    <p class="text-[9px] font-bold text-gray-500">더블↑ 직후 다음 홀</p>
                    <p class="text-[12px] font-black text-red-600 mt-0.5">${mDbAvg} <span class="text-[9px] text-emerald-600 font-bold">(바운스백 ${mDbBb})</span></p>
                    <p class="text-[8px] text-gray-400">${mental.afterDb.cnt}회 기준</p>
                </div>
                <div class="bg-slate-50 border border-gray-200 rounded-lg p-2 text-center">
                    <p class="text-[9px] font-bold text-gray-500">벌타(OB/HZ) 직후 다음 홀</p>
                    <p class="text-[12px] font-black text-orange-600 mt-0.5">${mPenAvg}</p>
                    <p class="text-[8px] text-gray-400">${mental.afterPen.cnt}회 기준</p>
                </div>
                <div class="bg-slate-50 border border-gray-200 rounded-lg p-2 text-center">
                    <p class="text-[9px] font-bold text-gray-500">버디 직후 다음 홀</p>
                    <p class="text-[12px] font-black text-blue-600 mt-0.5">${mBirAvg}</p>
                    <p class="text-[8px] text-gray-400">${mental.afterBirdie.cnt}회 기준</p>
                </div>
                <div class="bg-slate-50 border border-gray-200 rounded-lg p-2 text-center">
                    <p class="text-[9px] font-bold text-gray-500">트러블 홀 → 더블↑ 전환율</p>
                    <p class="text-[12px] font-black text-amber-600 mt-0.5">${mTrDb}</p>
                    <p class="text-[8px] text-gray-400">러프/벙커/벌타 ${mental.trouble.cnt}홀</p>
                </div>`;
        }

        const mentalInsight = document.getElementById('deep-mental-insight');
        if (mentalInsight) {
            const validSt = stretches.filter(s => s.holes >= 3);
            const worstSt = validSt.length ? [...validSt].sort((a, b) => (b.overSum / b.holes) - (a.overSum / a.holes))[0] : null;
            const tips = [];
            if (worstSt) tips.push(`<b>${worstSt.label}(${worstSt.sub})</b> 구간에서 홀당 +${(worstSt.overSum/worstSt.holes).toFixed(2)}타로 가장 많이 잃고 있습니다.`);
            if (mental.afterDb.cnt >= 3 && (mental.afterDb.overSum / mental.afterDb.cnt) >= 1.1) {
                tips.push(`더블보기 직후 다음 홀도 흔들리는 <b>연쇄 붕괴</b> 경향이 보입니다. 미스 직후엔 보기로 끊는 루틴을 챙겨보세요.`);
            }
            mentalInsight.innerHTML = tips.length ? '💡 ' + tips.join(' ') : '💡 전반적인 라운드 흐름과 멘탈 회복력이 안정적입니다.';
        }

        // =====================================================================
        // RENDER 5: 서브탭 4 — 의사결정 복기 & 멀리건 리포트
        // =====================================================================
        const stratEl = document.getElementById('deep-strategy-content');
        if (stratEl) {
            const fmtP5 = (g) => g.cnt > 0 ? {
                avg: (g.scoreSum / g.cnt).toFixed(2) + '타',
                par: Math.round((g.parBetter / g.cnt) * 100) + '%',
                sg: ((g.sgSum / g.cnt) >= 0 ? '+' : '') + (g.sgSum / g.cnt).toFixed(2)
            } : { avg: '-', par: '-', sg: '-' };
            const p5A = fmtP5(par5Strat.attack), p5L = fmtP5(par5Strat.layup);

            const fmtP4 = (g) => g.cnt > 0 ? {
                avg: (g.scoreSum / g.cnt).toFixed(2) + '타',
                fir: Math.round((g.firHit / g.cnt) * 100) + '%',
                pen: Math.round((g.penCnt / g.cnt) * 100) + '%',
                sg: ((g.sgSum / g.cnt) >= 0 ? '+' : '') + (g.sgSum / g.cnt).toFixed(2)
            } : { avg: '-', fir: '-', pen: '-', sg: '-' };
            const p4D = fmtP4(shortPar4.driver), p4S = fmtP4(shortPar4.safe);

            stratEl.innerHTML = `
                <div>
                    <p class="text-[10px] font-black text-gray-600 mb-1">🦅 파5 세컨샷 전략 비교 (공략 vs 레이업)</p>
                    <table class="w-full text-center text-[10px] table-fixed border border-gray-100 rounded overflow-hidden">
                        <thead class="bg-slate-100 text-slate-500 border-b border-slate-200">
                            <tr><th class="py-1 w-[34%]">전략</th><th class="py-1">시도</th><th class="py-1">평균스코어</th><th class="py-1">파 이하</th><th class="py-1">2nd SG</th></tr>
                        </thead>
                        <tbody class="divide-y divide-slate-100 font-semibold text-slate-700">
                            <tr><td class="py-1.5 text-left pl-2 font-bold">🔥 우드/롱아 공략</td><td>${par5Strat.attack.cnt}</td><td>${p5A.avg}</td><td class="text-emerald-700">${p5A.par}</td><td>${p5A.sg}</td></tr>
                            <tr><td class="py-1.5 text-left pl-2 font-bold">🛡️ 아이언 레이업</td><td>${par5Strat.layup.cnt}</td><td>${p5L.avg}</td><td class="text-emerald-700">${p5L.par}</td><td>${p5L.sg}</td></tr>
                        </tbody>
                    </table>
                </div>
                <div>
                    <p class="text-[10px] font-black text-gray-600 mb-1">🎯 짧은 파4 (320m↓) 티샷 선택 비교</p>
                    <table class="w-full text-center text-[10px] table-fixed border border-gray-100 rounded overflow-hidden">
                        <thead class="bg-slate-100 text-slate-500 border-b border-slate-200">
                            <tr><th class="py-1 w-[30%]">티샷 클럽</th><th class="py-1">시도</th><th class="py-1">스코어</th><th class="py-1">FIR</th><th class="py-1">벌타율</th><th class="py-1">SG</th></tr>
                        </thead>
                        <tbody class="divide-y divide-slate-100 font-semibold text-slate-700">
                            <tr><td class="py-1.5 text-left pl-2 font-bold">🚀 드라이버</td><td>${shortPar4.driver.cnt}</td><td>${p4D.avg}</td><td class="text-emerald-700">${p4D.fir}</td><td class="text-red-500">${p4D.pen}</td><td>${p4D.sg}</td></tr>
                            <tr><td class="py-1.5 text-left pl-2 font-bold">🛡️ 우드/아이언</td><td>${shortPar4.safe.cnt}</td><td>${p4S.avg}</td><td class="text-emerald-700">${p4S.fir}</td><td class="text-red-500">${p4S.pen}</td><td>${p4S.sg}</td></tr>
                        </tbody>
                    </table>
                </div>`;
        }

        const mgBox = document.getElementById('deep-mulligan-box');
        if (mgBox) {
            if (mulliganStats.total === 0) {
                mgBox.innerHTML = `<p class="text-center text-emerald-700 font-bold">✨ 조회 기간 내 멀리건 기록이 없습니다! (노멀리건 플레이)</p>`;
            } else {
                const topHoles = Object.entries(mulliganStats.byHole).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([h, c]) => `${h}H(${c}회)`).join(', ');
                const topClubs = Object.entries(mulliganStats.byClub).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([cl, c]) => `${cl}(${c}회)`).join(', ');
                mgBox.innerHTML = `
                    <div class="flex justify-between items-center"><span class="text-gray-500 font-bold">총 멀리건 (라운드 평균)</span><span class="font-black text-red-500">${mulliganStats.total}회 (${(mulliganStats.total / roundCount).toFixed(1)}회/R)</span></div>
                    <div class="flex justify-between items-center"><span class="text-gray-500 font-bold">멀리건 다발 홀 TOP 3</span><span class="font-bold text-slate-700">${topHoles || '-'}</span></div>
                    <div class="flex justify-between items-center"><span class="text-gray-500 font-bold">멀리건 다발 클럽 TOP 3</span><span class="font-bold text-slate-700">${topClubs || '-'}</span></div>`;
            }
        }
    };

    // =========================================================================
    // ⛳ 레귤러온 트라이 (GIR Approach) 요약 & 필터 상세 테이블 렌더러 (v4.9)
    // =========================================================================
    window.cachedRegTryRecords = [];

    window.selectRegTryDistBucket = function(bucketId) {
        const sel = document.getElementById('reg-filter-dist');
        if (!sel) return;
        sel.value = (sel.value === bucketId) ? 'ALL' : bucketId;
        renderRegularOnTrySummary();
        renderRegularOnTryLog();
    };

    window.resetRegTryFilters = function() {
        ['reg-filter-dist', 'reg-filter-lie', 'reg-filter-undul', 'reg-filter-result'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.value = 'ALL';
        });
        renderRegularOnTrySummary();
        renderRegularOnTryLog();
    };

    window.renderRegularOnTrySummary = function() {
        const recs = window.cachedRegTryRecords || [];
        const tbody = document.getElementById('deep-reg-summary-tbody');
        const chipsEl = document.getElementById('deep-reg-cond-chips');
        const activeBucket = document.getElementById('reg-filter-dist') ? document.getElementById('reg-filter-dist').value : 'ALL';

        const rBuckets = [
            { id: 'r100',  label: '100m 이하' },
            { id: 'r120',  label: '100~120m' },
            { id: 'r140',  label: '120~140m' },
            { id: 'r160',  label: '140~160m' },
            { id: 'r180',  label: '160~180m' },
            { id: 'r180p', label: '180m 초과' }
        ];

        if (tbody) {
            tbody.innerHTML = rBuckets.map(bk => {
                const sub = recs.filter(r => r.bucketId === bk.id);
                const isSelected = activeBucket === bk.id;
                const rowCls = isSelected ? 'bg-emerald-50 ring-1 ring-inset ring-emerald-400 cursor-pointer' : 'hover:bg-slate-50 cursor-pointer';
                if (sub.length === 0) {
                    return `<tr onclick="selectRegTryDistBucket('${bk.id}')" class="text-gray-300 ${rowCls}"><td class="py-1.5 font-bold text-gray-500">${bk.label}</td><td>0</td><td>-</td><td>-</td><td>-</td><td>-</td></tr>`;
                }
                const succList = sub.filter(r => r.success);
                const hitPct = Math.round((succList.length / sub.length) * 100);
                const clubCnts = {};
                sub.forEach(r => { clubCnts[r.club] = (clubCnts[r.club] || 0) + 1; });
                const topClubs = Object.entries(clubCnts).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([cl]) => cl).join('/');
                const proxList = succList.filter(r => r.prox !== null);
                const avgProx = proxList.length > 0 ? (proxList.reduce((a, r) => a + r.prox, 0) / proxList.length).toFixed(1) + 'm' : '-';
                const avgSG = sub.reduce((a, r) => a + r.sg, 0) / sub.length;
                const sgCls = avgSG > 0.02 ? 'text-red-600 font-black' : (avgSG < -0.02 ? 'text-blue-600 font-black' : 'text-gray-500');
                return `<tr onclick="selectRegTryDistBucket('${bk.id}')" class="${rowCls}">
                    <td class="py-1.5 font-bold text-slate-700">${bk.label}</td>
                    <td class="py-1.5 text-slate-500">${sub.length}</td>
                    <td class="py-1.5 font-black ${hitPct >= 50 ? 'text-emerald-600' : (hitPct < 25 ? 'text-red-500' : 'text-amber-600')}">${hitPct}%</td>
                    <td class="py-1.5 font-bold text-slate-700">${topClubs}</td>
                    <td class="py-1.5 text-slate-600">${avgProx}</td>
                    <td class="py-1.5 ${sgCls}">${avgSG > 0 ? '+' : ''}${avgSG.toFixed(2)}</td>
                </tr>`;
            }).join('');
        }

        if (chipsEl) {
            const buildMiniCard = (title, items) => {
                const body = items.length ? items.map(it => {
                    const pct = Math.round((it.hit / it.cnt) * 100);
                    return `<div class="flex justify-between items-center bg-white px-1.5 py-0.5 rounded border border-gray-100">
                        <span class="font-bold text-gray-700">${it.lbl} <span class="text-[8px] text-gray-400">(${it.cnt})</span></span>
                        <span class="font-black ${pct >= 50 ? 'text-emerald-600' : (pct < 25 ? 'text-red-500' : 'text-amber-600')}">${pct}%</span>
                    </div>`;
                }).join('') : `<p class="text-[8.5px] text-gray-400">기록 없음</p>`;
                return `<div class="bg-slate-50 border border-gray-200 rounded-lg p-2 space-y-1"><p class="text-[9px] font-black text-gray-600">${title}</p>${body}</div>`;
            };

            const lieOrder = [
                { k: 'TEE', lbl: '티박스' }, { k: 'FW', lbl: '페어웨이' },
                { k: 'RH', lbl: '러프' }, { k: 'FWB', lbl: 'F.벙커' }, { k: 'TR', lbl: '트러블' }
            ];
            const lieItems = lieOrder.map(o => {
                const s = recs.filter(r => r.lie === o.k);
                return { lbl: o.lbl, cnt: s.length, hit: s.filter(r => r.success).length };
            }).filter(x => x.cnt > 0);

            const undulOrder = ['평지', '오르막', '내리막', '발끝오르막', '발끝내리막'];
            const undulItems = undulOrder.map(u => {
                const s = recs.filter(r => r.undul === u);
                return { lbl: u.replace('발끝오르막', '발끝↑').replace('발끝내리막', '발끝↓'), cnt: s.length, hit: s.filter(r => r.success).length };
            }).filter(x => x.cnt > 0);

            chipsEl.innerHTML =
                buildMiniCard('📍 라이별 레귤러온 성공률', lieItems) +
                buildMiniCard('📐 언듈별 레귤러온 성공률', undulItems);
        }
    };

    window.renderRegularOnTryLog = function() {
        const recs = window.cachedRegTryRecords || [];
        const fDist = document.getElementById('reg-filter-dist') ? document.getElementById('reg-filter-dist').value : 'ALL';
        const fLie = document.getElementById('reg-filter-lie') ? document.getElementById('reg-filter-lie').value : 'ALL';
        const fUndul = document.getElementById('reg-filter-undul') ? document.getElementById('reg-filter-undul').value : 'ALL';
        const fRes = document.getElementById('reg-filter-result') ? document.getElementById('reg-filter-result').value : 'ALL';

        const filtered = recs.filter(r => {
            if (fDist !== 'ALL' && r.bucketId !== fDist) return false;
            if (fLie !== 'ALL' && r.lie !== fLie) return false;
            if (fUndul !== 'ALL' && r.undul !== fUndul) return false;
            if (fRes === 'O' && !r.success) return false;
            if (fRes === 'X' && r.success) return false;
            return true;
        });

        const sumEl = document.getElementById('deep-reg-log-summary');
        const tbody = document.getElementById('deep-reg-log-tbody');

        if (sumEl) {
            if (filtered.length === 0) {
                sumEl.innerText = '선택한 조건에 해당하는 레귤러온 트라이 기록이 없습니다.';
            } else {
                const succCnt = filtered.filter(r => r.success).length;
                const avgSG = filtered.reduce((a, r) => a + r.sg, 0) / filtered.length;
                sumEl.innerHTML = `총 <b>${filtered.length}회</b> 시도 · 성공 <b class="text-emerald-700">${succCnt}회 (${Math.round((succCnt/filtered.length)*100)}%)</b> · 평균 SG <b class="${avgSG>=0?'text-red-600':'text-blue-600'}">${avgSG>=0?'+':''}${avgSG.toFixed(2)}</b>`;
            }
        }

        if (tbody) {
            if (filtered.length === 0) {
                tbody.innerHTML = '<tr><td colspan="5" class="py-4 text-gray-400">해당 기록이 없습니다.</td></tr>';
                return;
            }
            const uShort = { '평지': '평지', '오르막': '오름', '내리막': '내림', '발끝오르막': '발↑', '발끝내리막': '발↓' };
            const fmtOverBadge = (ov) => {
                if (ov <= -1) return `<span class="text-blue-600 font-black">${ov}</span>`;
                if (ov === 0) return `<span class="text-emerald-700 font-bold">파</span>`;
                if (ov === 1) return `<span class="text-amber-600 font-bold">+1</span>`;
                return `<span class="text-red-600 font-black">+${ov}</span>`;
            };
            tbody.innerHTML = filtered.slice(0, 80).map(r => {
                const shortCourse = r.courseName.length > 6 ? r.courseName.slice(0, 6) : r.courseName;
                const windBadge = r.wind && r.wind !== '무' ? ` <span class="text-sky-600">💨${r.wind==='슬라이스'?'SL':(r.wind==='훅'?'HK':r.wind)}</span>` : '';
                const girHtml = r.success
                    ? '<span class="inline-block px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 font-black text-[9px]">O</span>'
                    : '<span class="inline-block px-1.5 py-0.5 rounded bg-red-100 text-red-600 font-black text-[9px]">X</span>';

                let resHtml = '';
                if (r.success) {
                    const proxTxt = r.resLie === 'HOLE' ? '홀인!' : (r.resLie === 'OK' ? '컨시드' : `GR ${r.prox}m`);
                    resHtml = `<span class="text-emerald-700 font-bold">${proxTxt}</span> · ${fmtOverBadge(r.over)}`;
                } else {
                    const trajBadge = (r.traj && r.traj !== 'ST' && r.traj !== '-') ? `<span class="text-[8.5px] text-slate-500">${r.traj}</span> ` : '';
                    const remTxt = (r.resLie === 'OB' || r.resLie === 'HZ') ? `${r.resLie}벌타` : `${r.resLie} ${r.resRem}m`;
                    resHtml = `${trajBadge}<span class="text-red-600 font-bold">${remTxt}</span> · ${fmtOverBadge(r.over)}`;
                }

                return `<tr class="hover:bg-slate-50">
                    <td class="py-1.5 px-0.5 leading-tight"><span class="font-bold text-slate-700">${shortCourse}</span><br><span class="text-[8px] text-gray-400">${r.hole}H(P${r.par})</span></td>
                    <td class="py-1.5 px-0.5 leading-tight"><span class="font-black text-emerald-700">${r.dist}m</span><br><span class="text-[9px] font-black text-slate-800">${r.club}</span></td>
                    <td class="py-1.5 px-0.5 leading-tight">${formatLie(r.lie)}<br><span class="text-[8.5px] text-amber-700 font-bold">${uShort[r.undul] || r.undul}</span>${windBadge}</td>
                    <td class="py-1.5">${girHtml}</td>
                    <td class="py-1.5 px-0.5 leading-tight text-left pl-1">${resHtml}</td>
                </tr>`;
            }).join('');
        }
    };

    // =========================================================================
    // 🎯 디케이드(DECADE) 거리 탄착군 · 3×3 미스 히트맵 · 타이거 5 엔진 (v5.2)
    // =========================================================================
    window.renderDecadeDispersion = function() {
        const rounds = window.cachedPrecisionRounds || window.cachedTargetRounds || roundHistoryDatabase || [];
        const clubSel = document.getElementById('decade-club-filter');
        const distGridEl = document.getElementById('decade-dist-dispersion-grid');
        const heatmapWrap = document.getElementById('decade-heatmap-wrap');
        const aimInsightEl = document.getElementById('decade-aim-insight');
        const t5Badge = document.getElementById('tiger5-per-round-badge');
        const t5Grid = document.getElementById('tiger5-grid');
        const t5Insight = document.getElementById('tiger5-insight');

        if (!rounds || rounds.length === 0) return;

        // 1) 클럽 필터 드롭다운 옵션 동기화 (기존 선택값 보존)
        if (clubSel) {
            const prevVal = clubSel.value || 'APPROACH_ALL';
            const usedClubs = new Set();
            rounds.forEach(r => {
                if (!r || !r.shotDetails) return;
                Object.values(r.shotDetails).forEach(rawShots => {
                    (rawShots || []).forEach(s => {
                        if (s && !s.isMulligan && s.club && !isPutter(s.club) && !isPenalty(s.club) && !isSpecialTee(s.club) && !isHoleIn(s.club) && !isConcede(s.club)) {
                            usedClubs.add(s.club);
                        }
                    });
                });
            });
            const orderedClubs = [
                ...myClubs.map(c => c.name).filter(n => !isPutter(n) && usedClubs.has(n)),
                ...[...usedClubs].filter(n => !myClubs.some(c => c.name === n))
            ];
            const baseOpts = [
                { v: 'APPROACH_ALL', n: '전체 어프로치' },
                { v: 'DIST_100M',    n: '100m 이하' },
                { v: 'DIST_100_150', n: '100~150m' },
                { v: 'DIST_150P',    n: '150m 초과' },
                { v: 'TEE_DR',       n: '티샷 (DR)' }
            ];
            clubSel.innerHTML =
                baseOpts.map(o => `<option value="${o.v}">${o.n}</option>`).join('') +
                (orderedClubs.length ? `<optgroup label="개별 클럽">${orderedClubs.map(cn => `<option value="CLUB:${cn}">${cn}</option>`).join('')}</optgroup>` : '');
            if ([...clubSel.options].some(o => o.value === prevVal)) clubSel.value = prevVal;
            else clubSel.value = 'APPROACH_ALL';
        }

        const filterVal = clubSel ? clubSel.value : 'APPROACH_ALL';
        const isTeeFilter = (filterVal === 'TEE_DR' || filterVal === 'CLUB:DR');

        // 2) 선택된 조건에 맞는 샷 수집 (거리 표준편차 + 3x3 미스존 + 숏사이드)
        const cleanDists = [];
        const zoneCounts = { OL: 0, OC: 0, OR: 0, ML: 0, CENTER: 0, MR: 0, SL: 0, SC: 0, SR: 0 };
        const teeZoneCounts = { TL: 0, ML: 0, CENTER: 0, MR: 0, TR: 0 };
        let recordedZoneShots = 0;
        let shortSideCnt = 0;
        let missZoneTotal = 0;

        rounds.forEach(r => {
            if (!r || !r.shotDetails) return;
            for (let h = 1; h <= 18; h++) {
                const pVal = (r.pars && r.pars[h]) ? r.pars[h] : 4;
                const rawShots = r.shotDetails[h] || [];
                const valid = rawShots.filter(s => s && !s.isMulligan);
                valid.forEach((s, i) => {
                    const c = s.club;
                    if (!c || isPutter(c) || isPenalty(c) || isSpecialTee(c) || isHoleIn(c) || isConcede(c)) return;
                    const d = parseFloat(s.distance) || 0;
                    const isApproach = (pVal === 3 && i === 0) || (i > 0);

                    if (filterVal === 'APPROACH_ALL' && !isApproach) return;
                    if (filterVal === 'DIST_100M' && (!isApproach || d <= 0 || d > 100)) return;
                    if (filterVal === 'DIST_100_150' && (!isApproach || d <= 100 || d > 150)) return;
                    if (filterVal === 'DIST_150P' && (!isApproach || d <= 150)) return;
                    if (filterVal === 'TEE_DR' && !(i === 0 && isDriver(c))) return;
                    if (filterVal.startsWith('CLUB:') && c !== filterVal.slice(5)) return;

                    // 거리 탄착군(표준편차)용 정타 비거리 수집
                    const nxt = valid[i + 1];
                    const isDead = !!(nxt && (isPenalty(nxt.club) || isSpecialTee(nxt.club)));
                    if (nxt && !isDead && s.trajectory !== 'TP' && s.trajectory !== 'DF' && s.trajectory !== 'AP') {
                        const traveled = getShotTraveledDistance(s, nxt);
                        if (traveled > 5) {
                            cleanDists.push(getNormalizedDistance(traveled, c, s.trajectory || 'ST', h, r, s));
                        }
                    }

                    // 타겟 미스 그리드 수집 (신규 기록된 샷)
                    if (s.targetMiss !== undefined) {
                        const tm = s.targetMiss || '';
                        if (isTeeFilter) {
                            const tk = ['TL', 'ML', 'MR', 'TR'].includes(tm) ? tm : 'CENTER';
                            teeZoneCounts[tk]++;
                            recordedZoneShots++;
                        } else {
                            const zk = ['OL', 'OC', 'OR', 'ML', 'MR', 'SL', 'SC', 'SR'].includes(tm) ? tm : 'CENTER';
                            zoneCounts[zk]++;
                            recordedZoneShots++;
                            if (zk !== 'CENTER') {
                                missZoneTotal++;
                                if (s.shortSide) shortSideCnt++;
                            }
                        }
                    }
                });
            }
        });

        // 거리 표준편차 및 80% 탄착 구간 계산
        let avgDist = 0, stdDist = 0, p10 = 0, p90 = 0;
        if (cleanDists.length > 0) {
            avgDist = cleanDists.reduce((a, b) => a + b, 0) / cleanDists.length;
            if (cleanDists.length >= 2) {
                const variance = cleanDists.reduce((acc, v) => acc + Math.pow(v - avgDist, 2), 0) / cleanDists.length;
                stdDist = Math.sqrt(variance);
            }
            const sortedD = [...cleanDists].sort((a, b) => a - b);
            p10 = sortedD[Math.floor(sortedD.length * 0.1)];
            p90 = sortedD[Math.min(sortedD.length - 1, Math.floor(sortedD.length * 0.9))];
        }

        if (distGridEl) {
            const ssTxt = missZoneTotal > 0 ? `${Math.round((shortSideCnt / missZoneTotal) * 100)}%` : '-';
            distGridEl.innerHTML = `
                <div class="bg-slate-50 border border-gray-200 rounded-lg p-1.5">
                    <span class="text-[8.5px] font-bold text-gray-400 block">평균 비거리</span>
                    <span class="text-[12px] font-black text-slate-800">${cleanDists.length ? avgDist.toFixed(1) + 'm' : '-'}</span>
                </div>
                <div class="bg-emerald-50/70 border border-emerald-200 rounded-lg p-1.5">
                    <span class="text-[8.5px] font-bold text-emerald-700 block">거리 탄착 (±1σ)</span>
                    <span class="text-[12px] font-black text-emerald-700">${cleanDists.length >= 2 ? '±' + stdDist.toFixed(1) + 'm' : '-'}</span>
                </div>
                <div class="bg-slate-50 border border-gray-200 rounded-lg p-1.5">
                    <span class="text-[8.5px] font-bold text-gray-400 block">${missZoneTotal > 0 ? '숏사이드 미스' : '80% 분포구간'}</span>
                    <span class="text-[11px] font-black ${missZoneTotal > 0 && (shortSideCnt / missZoneTotal) >= 0.4 ? 'text-red-600' : 'text-slate-700'}">${missZoneTotal > 0 ? ssTxt : (cleanDists.length >= 2 ? Math.round(p10) + '~' + Math.round(p90) + 'm' : '-')}</span>
                </div>`;
        }

        // 히트맵 렌더링
        if (heatmapWrap) {
            if (isTeeFilter) {
                const teeCells = [
                    { k: 'TL', n: '좌심함' }, { k: 'ML', n: '좌미스' }, { k: 'CENTER', n: '🎯 중앙' }, { k: 'MR', n: '우미스' }, { k: 'TR', n: '우심함' }
                ];
                const tot = recordedZoneShots;
                heatmapWrap.innerHTML = `
                    <div class="bg-slate-800 rounded-xl p-2.5 text-white space-y-1.5">
                        <div class="flex justify-between items-center text-[9px]">
                            <span class="font-bold text-emerald-300">🏌️‍♂️ 티샷 방향 탄착 분포</span>
                            <span class="text-slate-400">${tot > 0 ? '기록 ' + tot + '샷' : '신규 샷 입력시 자동 집계'}</span>
                        </div>
                        <div class="grid grid-cols-5 gap-1 text-center">
                            ${teeCells.map(cell => {
                                const cnt = teeZoneCounts[cell.k];
                                const pct = tot > 0 ? Math.round((cnt / tot) * 100) : 0;
                                let bg = 'bg-slate-700/80 border-slate-600 text-slate-300';
                                if (tot > 0 && cnt > 0) {
                                    if (cell.k === 'CENTER') bg = 'bg-emerald-600/90 border-emerald-400 text-white';
                                    else if (cell.k === 'TL' || cell.k === 'TR') bg = 'bg-red-600/90 border-red-400 text-white';
                                    else bg = 'bg-amber-500/90 border-amber-300 text-white';
                                }
                                return `<div class="border rounded-lg py-2 px-0.5 ${bg}">
                                    <span class="text-[8.5px] font-bold block leading-tight">${cell.n}</span>
                                    <span class="text-[11px] font-black block mt-0.5">${tot > 0 ? pct + '%' : '-'}</span>
                                    <span class="text-[7.5px] opacity-80 block">(${cnt})</span>
                                </div>`;
                            }).join('')}
                        </div>
                    </div>`;
            } else {
                const gridCells = [
                    { k: 'OL', n: '좌·김' },   { k: 'OC', n: '김' },     { k: 'OR', n: '우·김' },
                    { k: 'ML', n: '좌측' },    { k: 'CENTER', n: '🎯 정타' }, { k: 'MR', n: '우측' },
                    { k: 'SL', n: '좌·짧음' }, { k: 'SC', n: '짧음' },   { k: 'SR', n: '우·짧음' }
                ];
                const tot = recordedZoneShots;
                const maxMiss = Math.max(...['OL','OC','OR','ML','MR','SL','SC','SR'].map(k => zoneCounts[k]), 1);
                heatmapWrap.innerHTML = `
                    <div class="bg-gradient-to-b from-emerald-800 to-emerald-900 rounded-xl p-2.5 border border-emerald-700 shadow-inner space-y-1.5">
                        <div class="flex justify-between items-center text-[9px] text-emerald-100 px-0.5">
                            <span class="font-bold">🚩 핀 기준 3×3 탄착군 히트맵</span>
                            <span class="text-emerald-300 font-semibold">${tot > 0 ? '기록 ' + tot + '샷' : '샷 입력시 타겟결과 체크'}</span>
                        </div>
                        <div class="grid grid-cols-3 gap-1 text-center">
                            ${gridCells.map(cell => {
                                const cnt = zoneCounts[cell.k];
                                const pct = tot > 0 ? Math.round((cnt / tot) * 100) : 0;
                                let cls = 'bg-white/10 border-white/15 text-emerald-100';
                                if (tot > 0 && cnt > 0) {
                                    if (cell.k === 'CENTER') {
                                        cls = 'bg-emerald-500 border-emerald-300 text-white shadow-sm';
                                    } else {
                                        const ratio = cnt / maxMiss;
                                        if (ratio >= 0.75) cls = 'bg-rose-500 border-rose-300 text-white shadow-sm';
                                        else if (ratio >= 0.4) cls = 'bg-amber-500/90 border-amber-300 text-white';
                                        else cls = 'bg-white/20 border-white/30 text-white';
                                    }
                                }
                                return `<div class="border rounded-lg py-1.5 px-1 transition-all ${cls}">
                                    <span class="text-[8.5px] font-bold block leading-tight">${cell.n}</span>
                                    <span class="text-[11px] font-black block">${tot > 0 ? pct + '%' : '-'}</span>
                                    <span class="text-[7.5px] opacity-80 block">${cnt}회</span>
                                </div>`;
                            }).join('')}
                        </div>
                    </div>`;
            }
        }

        // 디케이드 공략 인사이트 문구
        if (aimInsightEl) {
            const parts = [];
            if (cleanDists.length >= 3) {
                parts.push(`📏 거리 탄착군 <b>${avgDist.toFixed(0)}m ± ${stdDist.toFixed(1)}m</b> (80% 구간 ${Math.round(p10)}~${Math.round(p90)}m)`);
            }
            if (isTeeFilter && recordedZoneShots >= 2) {
                const leftSum = teeZoneCounts.TL + teeZoneCounts.ML;
                const rightSum = teeZoneCounts.TR + teeZoneCounts.MR;
                if (leftSum > rightSum && leftSum >= 2) parts.push(`🧭 좌측 미스 비중(${Math.round(leftSum/recordedZoneShots*100)}%)이 높습니다 → 페어웨이 우측 1/3 에이밍 권장`);
                else if (rightSum > leftSum && rightSum >= 2) parts.push(`🧭 우측 미스 비중(${Math.round(rightSum/recordedZoneShots*100)}%)이 높습니다 → 페어웨이 좌측 1/3 에이밍 권장`);
            } else if (!isTeeFilter && missZoneTotal >= 2) {
                const zNames = { OL:'좌·김', OC:'김', OR:'우·김', ML:'좌측', MR:'우측', SL:'좌·짧음', SC:'짧음', SR:'우·짧음' };
                const topMiss = Object.entries(zoneCounts).filter(([k]) => k !== 'CENTER').sort((a, b) => b[1] - a[1])[0];
                if (topMiss && topMiss[1] > 0) {
                    const mPct = Math.round((topMiss[1] / recordedZoneShots) * 100);
                    const adviceMap = {
                        SL: '한 클럽 크게 잡고 핀 우측 중앙 에이밍',
                        SC: '핀 뒤쪽 에지 기준으로 한 클럽 여유 선택',
                        SR: '한 클럽 크게 잡고 핀 좌측 중앙 에이밍',
                        ML: '핀보다 5~7m 우측 안전 공간 겨냥',
                        MR: '핀보다 5~7m 좌측 안전 공간 겨냥',
                        OL: '클럽을 한 단계 낮추고 우측 중앙 공략',
                        OC: '핀 앞쪽 안전 마진 확보 후 한 클럽 짧게 공략',
                        OR: '클럽을 한 단계 낮추고 좌측 중앙 공략'
                    };
                    parts.push(`🎯 주 미스존: <b>${zNames[topMiss[0]]}(${mPct}%)</b> → ${adviceMap[topMiss[0]]}`);
                }
            }
            aimInsightEl.innerHTML = parts.length > 0
                ? parts.join('<br>')
                : '샷 입력 시 [타겟 결과]를 체크하면 나만의 3×3 탄착군 히트맵과 에이밍 처방이 자동 생성됩니다.';
        }

        // 3) 🐯 타이거 5 (Tiger 5) 치명적 5대 실수 계산
        const t5 = {
            par5Bogey:   { label: '파5 보기↑',    cnt: 0 },
            doublePlus:  { label: '더블보기↑',    cnt: 0 },
            threePutt:   { label: '쓰리펏',       cnt: 0 },
            wedgeBogey:  { label: '120m↓ 보기↑',  cnt: 0 },
            chipFail:    { label: '30m↓ 2타↑실패', cnt: 0 }
        };
        let validRoundsCnt = 0;

        rounds.forEach(r => {
            if (!r || !r.scores) return;
            let playedHoles = 0;
            for (let h = 1; h <= 18; h++) {
                const sVal = r.scores[h] || 0;
                const pVal = (r.pars && r.pars[h]) ? r.pars[h] : 4;
                if (sVal <= 0) continue;
                playedHoles++;
                const over = sVal - pVal;

                if (pVal === 5 && over >= 1) t5.par5Bogey.cnt++;
                if (over >= 2) t5.doublePlus.cnt++;

                const valid = (r.shotDetails && r.shotDetails[h]) ? r.shotDetails[h].filter(s => s && !s.isMulligan) : [];
                let pCnt = 0;
                let had120Approach = false;
                let had30Fail = false;

                valid.forEach((s, i) => {
                    const c = s.club;
                    if (isPutter(c) || isConcede(c)) pCnt++;
                    if (isPutter(c) || isPenalty(c) || isSpecialTee(c) || isHoleIn(c) || isConcede(c)) return;

                    const d = parseFloat(s.distance) || 0;
                    const isAppr = (pVal === 3 && i === 0) || (i > 0);
                    if (isAppr && d > 0 && d <= 120) had120Approach = true;

                    // 그린 주변 30m 이내(그린 밖) 샷에서 1타에 온그린 실패하거나 홀아웃까지 3타 이상 소요
                    if (i > 0 && d > 0 && d <= 30 && !isGreen(s.landing)) {
                        const nxt = valid[i + 1];
                        const hitGreenNow = !nxt || isHoleIn(nxt.club) || isConcede(nxt.club) || isPutter(nxt.club) || isGreen(nxt.landing);
                        const remStrokes = valid.slice(i).filter(x => !isHoleIn(x.club)).length;
                        if (!hitGreenNow || remStrokes >= 3) had30Fail = true;
                    }
                });

                if (pCnt >= 3) t5.threePutt.cnt++;
                if (had120Approach && over >= 1) t5.wedgeBogey.cnt++;
                if (had30Fail) t5.chipFail.cnt++;
            }
            if (playedHoles > 0) validRoundsCnt++;
        });

        const totalT5 = Object.values(t5).reduce((a, b) => a + b.cnt, 0);
        const perRoundT5 = validRoundsCnt > 0 ? (totalT5 / validRoundsCnt) : 0;

        if (t5Badge) {
            t5Badge.innerText = `평균 ${perRoundT5.toFixed(1)}개 / R`;
            t5Badge.className = perRoundT5 <= 3.0
                ? 'text-[9px] font-black px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700'
                : (perRoundT5 <= 5.5 ? 'text-[9px] font-black px-2 py-0.5 rounded-full bg-amber-100 text-amber-700' : 'text-[9px] font-black px-2 py-0.5 rounded-full bg-red-100 text-red-700');
        }

        if (t5Grid) {
            const keys = ['par5Bogey', 'doublePlus', 'threePutt', 'wedgeBogey', 'chipFail'];
            const maxCnt = Math.max(...keys.map(k => t5[k].cnt), 1);
            t5Grid.innerHTML = keys.map(k => {
                const it = t5[k];
                const isTop = it.cnt > 0 && it.cnt === maxCnt;
                const avgTxt = validRoundsCnt > 0 ? (it.cnt / validRoundsCnt).toFixed(1) : '0.0';
                return `<div class="rounded-lg border p-1.5 ${isTop ? 'bg-red-50 border-red-300' : 'bg-slate-50 border-gray-200'}">
                    <span class="text-[8px] font-bold ${isTop ? 'text-red-700' : 'text-gray-500'} block leading-tight break-keep">${it.label}</span>
                    <span class="text-[12px] font-black ${isTop ? 'text-red-600' : 'text-slate-800'} block mt-0.5">${it.cnt}회</span>
                    <span class="text-[7.5px] text-gray-400 block">${avgTxt}/R</span>
                </div>`;
            }).join('');
        }

        if (t5Insight) {
            const worstT5 = Object.values(t5).sort((a, b) => b.cnt - a.cnt)[0];
            if (!worstT5 || worstT5.cnt === 0) {
                t5Insight.innerText = '🌟 타이거 5 치명적 실수가 0건입니다! 완벽한 코스 매니지먼트를 유지하고 있습니다.';
            } else {
                t5Insight.innerHTML = `🚨 최대 누수 항목은 <b>[${worstT5.label}] (${worstT5.cnt}회)</b>입니다. 디케이드 목표(라운드당 3개 이하)를 위해 이 항목부터 줄여보세요.`;
            }
        }
    };


// =========================================================================
// 🤖 태블릿 가로모드 전용: 개별 경기 AI 종합 분석 & 직전 경기 비교 엔진
// =========================================================================
(function() {
    const AI_REPORT_CACHE_KEY = 'vibe_golf_ai_round_reports_v1';

    function _loadReportCache() {
        try {
            return JSON.parse(localStorage.getItem(AI_REPORT_CACHE_KEY) || '{}') || {};
        } catch (e) {
            return {};
        }
    }

    function _saveReportCache(cacheObj) {
        try {
            localStorage.setItem(AI_REPORT_CACHE_KEY, JSON.stringify(cacheObj));
        } catch (e) {}
    }

    function _escapeHtml(str) {
        return String(str || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function _getRoundSortTime(r) {
        if (!r || !r.date) return 0;
        const t = String(r.time || '07:00').padStart(5, '0');
        const ts = Date.parse(`${r.date}T${t}:00`);
        return isNaN(ts) ? (Date.parse(r.date) || 0) : ts;
    }

    function findPreviousRoundForComparison(round) {
        if (!round || !Array.isArray(roundHistoryDatabase)) return null;
        const sorted = [...roundHistoryDatabase]
            .filter(r => r && r.id && r.totalScore > 0)
            .sort((a, b) => _getRoundSortTime(b) - _getRoundSortTime(a));
        const idx = sorted.findIndex(r => r.id === round.id);
        if (idx === -1 || idx + 1 >= sorted.length) return null;
        return sorted[idx + 1];
    }

    function extractRoundSnapshotForAI(round) {
        if (!round) return null;
        const m = calculateMetricsForRounds([round]);
        const env = (typeof getRoundEnvironment === 'function') ? getRoundEnvironment(round) : { tee: 'White', wind: '없음', greenSpeed: '보통' };

        let parSum = 0, p3s = 0, p3c = 0, p4s = 0, p4c = 0, p5s = 0, p5c = 0;
        let drSum = 0, drCnt = 0, maxTee = 0, teeSlice = 0, teeHook = 0, teeTotal = 0;
        let sc100Hit = 0, sc100Try = 0, girPuttSum = 0, girPuttCnt = 0;
        let appr30Sum = 0, appr30Cnt = 0, appr50Sum = 0, appr50Cnt = 0;
        let fwBunkers = 0, grBunkers = 0, tpDfCnt = 0, concedeCnt = 0;
        let firstPuttRemSum = 0, firstPuttRemCnt = 0;
        const puttMissCounts = { SHT: 0, LNG: 0, PRO: 0, AMA: 0, PUL: 0, PSH: 0 };
        const worstHoles = [];
        const terrainSummary = [];

        for (let h = 1; h <= 18; h++) {
            const pVal = round.pars ? (round.pars[h] || 4) : 4;
            const sVal = round.scores ? (round.scores[h] || 0) : 0;
            if (!sVal || sVal <= 0) continue;
            parSum += pVal;
            if (pVal === 3) { p3s += sVal; p3c++; }
            else if (pVal === 4) { p4s += sVal; p4c++; }
            else if (pVal === 5) { p5s += sVal; p5c++; }

            const rawShots = (round.shotDetails && round.shotDetails[h]) ? round.shotDetails[h] : [];
            const valid = rawShots.filter(sh => sh && !sh.isMulligan);
            let hPen = 0, hPutts = 0, hFirstPuttSeen = false, hGir = false;
            const hTags = [];

            for (let i = 0; i < valid.length; i++) {
                const s = valid[i];
                const nxt = valid[i + 1];
                const c = s.club;
                if (isHoleIn(c)) continue;
                if (isConcede(c)) { concedeCnt++; hPutts++; continue; }
                if (isPenalty(c)) { hPen++; continue; }
                if (isSpecialTee(c)) continue;

                if (s.trajectory === 'TP' || s.trajectory === 'DF') tpDfCnt++;
                if (isFWBunker(s.landing)) fwBunkers++;
                if (isGRBunker(s.landing)) grBunkers++;
                if (Array.isArray(s.terrainTags) && s.terrainTags.length > 0) {
                    s.terrainTags.forEach(tg => { if (!hTags.includes(tg)) hTags.push(tg); });
                }

                // 티샷 분석 (Par4/5)
                if (i === 0 && pVal > 3) {
                    teeTotal++;
                    if (isSlice(s.trajectory)) teeSlice++;
                    if (isHook(s.trajectory)) teeHook++;
                    const dead = nxt && (isPenalty(nxt.club) || isSpecialTee(nxt.club));
                    if (!dead && nxt) {
                        const trav = getShotTraveledDistance(s, nxt);
                        if (trav > maxTee) maxTee = trav;
                        if (isDriver(c) && trav > 0 && s.trajectory !== 'TP' && s.trajectory !== 'DF') {
                            drSum += getNormalizedDistance(trav, c, s.trajectory || 'ST', h, round, s);
                            drCnt++;
                        }
                    }
                }

                // 100m 이하 / 30m / 50m 어프로치 분석
                if (!isPutter(c)) {
                    const dist = parseFloat(s.distance) || 0;
                    const landedGreen = !!(nxt && (isPutter(nxt.club) || isHoleIn(nxt.club) || isConcede(nxt.club) || isGreen(nxt.landing)));
                    if (dist > 0 && dist <= 100 && i > 0) {
                        sc100Try++;
                        if (landedGreen) sc100Hit++;
                    }
                    if (dist > 0 && dist <= 50 && landedGreen && nxt) {
                        const prox = isHoleIn(nxt.club) ? 0 : (isConcede(nxt.club) ? 1.0 : (parseFloat(nxt.distance) || 0));
                        appr50Sum += prox; appr50Cnt++;
                        if (dist <= 30) { appr30Sum += prox; appr30Cnt++; }
                    }
                } else {
                    hPutts++;
                    if (!hFirstPuttSeen) {
                        hFirstPuttSeen = true;
                        if (i <= pVal - 2) hGir = true;
                        if (nxt && !isHoleIn(nxt.club) && !isConcede(nxt.club) && isPutter(nxt.club)) {
                            const rem = parseFloat(nxt.distance);
                            if (!isNaN(rem) && rem >= 0) { firstPuttRemSum += rem; firstPuttRemCnt++; }
                        }
                    }
                    if (s.puttResult && typeof decodePuttMissComponents === 'function') {
                        decodePuttMissComponents(s.puttResult, s.trajectory).forEach(code => {
                            if (puttMissCounts[code] !== undefined) puttMissCounts[code]++;
                        });
                    }
                }
            }

            if (hGir && hPutts > 0) { girPuttSum += hPutts; girPuttCnt++; }
            const over = sVal - pVal;
            if (over >= 2) {
                const reasons = [];
                if (hPen > 0) reasons.push(`벌타${hPen}`);
                if (hPutts >= 3) reasons.push(`${hPutts}퍼트`);
                if (hTags.length > 0) reasons.push(hTags.join('/'));
                worstHoles.push({ hole: h, par: pVal, score: sVal, over, note: reasons.join(', ') || '트러블/미스' });
            }
            if (hTags.length > 0) {
                terrainSummary.push(`${h}H(${hTags.join('/')}, ${over >= 0 ? '+' + over : over})`);
            }
        }

        worstHoles.sort((a, b) => b.over - a.over);
        const firPct = m.fwChances > 0 ? Math.round((m.fwHits / m.fwChances) * 100) : 0;
        const girPct = m.girChances > 0 ? Math.round((m.girHits / m.girChances) * 100) : 0;
        const scramPct = m.scramChances > 0 ? Math.round((m.scramSuccess / m.scramChances) * 100) : 0;
        const sandPct = m.bunkerHits > 0 ? Math.round((m.sandSaves / m.bunkerHits) * 100) : null;
        const sc100Pct = sc100Try > 0 ? Math.round((sc100Hit / sc100Try) * 100) : null;
        const avgFirstPutt = m.firstPuttCount > 0 ? Number((m.firstPuttSum / m.firstPuttCount).toFixed(1)) : 0;
        const avgGirPutt = girPuttCnt > 0 ? Number((girPuttSum / girPuttCnt).toFixed(2)) : 0;
        const sgTotal = Number((m.sg.Driver + m.sg.WoodLong + m.sg.MidShort + m.sg.Wedge + m.sg.Putter).toFixed(2));
        const topPuttMiss = Object.entries(puttMissCounts).sort((a, b) => b[1] - a[1]).filter(x => x[1] > 0).slice(0, 2);

        return {
            id: round.id,
            courseName: round.courseName || '구장',
            date: round.date || '',
            subCourses: `${round.courseFront || 'OUT'}/${round.courseBack || 'IN'}`,
            totalScore: round.totalScore || 0,
            parSum: parSum || 72,
            overPar: (round.totalScore || 0) - (parSum || 72),
            env: { tee: env.tee, wind: env.wind, greenSpeed: env.greenSpeed },
            parAvg: {
                p3: p3c ? Number((p3s / p3c).toFixed(2)) : null,
                p4: p4c ? Number((p4s / p4c).toFixed(2)) : null,
                p5: p5c ? Number((p5s / p5c).toFixed(2)) : null
            },
            birdies: m.birdies,
            doublePlus: m.doublePlus,
            penalties: m.penalties,
            teePenalties: m.teePenalties,
            tpDfCnt,
            longGame: {
                driverAvg: drCnt > 0 ? Math.round(drSum / drCnt) : 0,
                maxTee: Math.round(maxTee),
                firPct,
                fwHits: m.fwHits,
                fwChances: m.fwChances,
                slicePct: teeTotal > 0 ? Math.round((teeSlice / teeTotal) * 100) : 0,
                hookPct: teeTotal > 0 ? Math.round((teeHook / teeTotal) * 100) : 0,
                sgDriver: Number(m.sg.Driver.toFixed(2)),
                sgWoodLong: Number(m.sg.WoodLong.toFixed(2))
            },
            shortGame: {
                girPct,
                girHits: m.girHits,
                girChances: m.girChances,
                sc100Pct,
                sc100Try,
                scramPct,
                scramSuccess: m.scramSuccess,
                scramChances: m.scramChances,
                sandPct,
                fwBunkers,
                grBunkers,
                avgFirstPutt,
                appr30: appr30Cnt > 0 ? Number((appr30Sum / appr30Cnt).toFixed(1)) : null,
                appr50: appr50Cnt > 0 ? Number((appr50Sum / appr50Cnt).toFixed(1)) : null,
                sgMidShort: Number(m.sg.MidShort.toFixed(2)),
                sgWedge: Number(m.sg.Wedge.toFixed(2))
            },
            putting: {
                totalPutts: m.totalPutts,
                avgPutts: m.puttHoles > 0 ? Number((m.totalPutts / m.puttHoles).toFixed(2)) : 0,
                avgGirPutt,
                threePutts: m.threePutts,
                concedeCnt,
                avgFirstPuttRem: firstPuttRemCnt > 0 ? Number((firstPuttRemSum / firstPuttRemCnt).toFixed(1)) : null,
                topMisses: topPuttMiss,
                sgPutter: Number(m.sg.Putter.toFixed(2))
            },
            sgTotal,
            worstHoles: worstHoles.slice(0, 3),
            terrainSummary: terrainSummary.slice(0, 5)
        };
    }

    function _gradeTagFromSG(sgVal) {
        if (sgVal >= 1.0) return '강점 A+';
        if (sgVal >= 0.0) return '양호 A';
        if (sgVal >= -1.5) return '보통 B';
        if (sgVal >= -3.0) return '주의 C';
        return '보완 D';
    }

    function buildLocalRoundAIAnalysis(cur, prev) {
        const longSG = cur.longGame.sgDriver + cur.longGame.sgWoodLong;
        const shortSG = cur.shortGame.sgMidShort + cur.shortGame.sgWedge;
        const puttSG = cur.putting.sgPutter;

        // 1) 종합 총평
        const bestArea = (longSG >= shortSG && longSG >= puttSG) ? '롱게임' : (shortSG >= puttSG ? '숏게임·아이언' : '퍼팅');
        const worstArea = (longSG <= shortSG && longSG <= puttSG) ? '롱게임' : (shortSG <= puttSG ? '숏게임·아이언' : '퍼팅');
        let overall = `${cur.courseName}에서 ${cur.totalScore}타(${cur.overPar >= 0 ? '+' + cur.overPar : cur.overPar})를 기록했습니다. 전체적으로 ${bestArea}이 스코어를 지켰고, ${worstArea}에서 타수 손실이 집중되었습니다.`;
        if (prev) {
            const diff = cur.totalScore - prev.totalScore;
            if (diff < 0) overall += ` 직전 경기(${prev.courseName} ${prev.totalScore}타) 대비 ${Math.abs(diff)}타 줄이며 확실한 상승 흐름을 만들었습니다.`;
            else if (diff > 0) overall += ` 직전 경기(${prev.courseName} ${prev.totalScore}타)보다 ${diff}타 늘어났으며, 벌타(${cur.penalties}회)와 더블↑(${cur.doublePlus}홀) 관리가 분기점이었습니다.`;
            else overall += ` 직전 경기(${prev.courseName} ${prev.totalScore}타)와 동일한 스코어를 유지했습니다.`;
        }

        // 2) 롱게임 포인트
        const longPoints = [];
        longPoints.push(`FIR ${cur.longGame.firPct}%(${cur.longGame.fwHits}/${cur.longGame.fwChances}), 드라이버 평균 ${cur.longGame.driverAvg > 0 ? cur.longGame.driverAvg + 'm' : '미집계'} (SG ${longSG >= 0 ? '+' : ''}${longSG.toFixed(1)}타)`);
        if (cur.teePenalties > 0) {
            longPoints.push(`티샷 벌타 ${cur.teePenalties}회 발생 — 좁은 홀·도그렉 구간에서 우드/아이언 티샷 전략 점검 필요`);
        } else {
            longPoints.push(`티샷 벌타 0회로 안정적인 티잉 구역 운영이 돋보였습니다.`);
        }
        if (cur.longGame.slicePct >= 25 || cur.longGame.hookPct >= 25) {
            const missDir = cur.longGame.slicePct >= cur.longGame.hookPct ? `슬라이스(${cur.longGame.slicePct}%)` : `훅(${cur.longGame.hookPct}%)`;
            longPoints.push(`티샷 ${missDir} 비중이 높아 에임 보정과 템포 안정화가 필요합니다.`);
        } else {
            longPoints.push(`좌우 구질 편차가 안정적으로 관리되어 세컨샷 공략이 수월했습니다.`);
        }

        // 3) 숏게임·아이언 포인트
        const shortPoints = [];
        shortPoints.push(`GIR ${cur.shortGame.girPct}%(${cur.shortGame.girHits}/${cur.shortGame.girChances}), 스크램블링 ${cur.shortGame.scramPct}% (SG ${shortSG >= 0 ? '+' : ''}${shortSG.toFixed(1)}타)`);
        if (cur.shortGame.sc100Pct !== null) {
            shortPoints.push(`100m 이내 스코어링 적중률 ${cur.shortGame.sc100Pct}%(${cur.shortGame.sc100Try}회 시도)${cur.shortGame.appr50 !== null ? `, 50m↓ 평균 핀접근 ${cur.shortGame.appr50}m` : ''}`);
        } else {
            shortPoints.push(`첫 퍼트 평균 거리 ${cur.shortGame.avgFirstPutt}m로 온그린 시 핀 접근도를 점검해 보세요.`);
        }
        if (cur.shortGame.grBunkers + cur.shortGame.fwBunkers > 0) {
            shortPoints.push(`벙커 ${cur.shortGame.fwBunkers + cur.shortGame.grBunkers}회 진입(FW ${cur.shortGame.fwBunkers}/GR ${cur.shortGame.grBunkers})${cur.shortGame.sandPct !== null ? ` · 샌드세이브 ${cur.shortGame.sandPct}%` : ''}`);
        } else if (cur.tpDfCnt > 0) {
            shortPoints.push(`필드 탑핑/뒷땅(TP·DF) ${cur.tpDfCnt}회 발생 — 라이·경사별 볼 위치 셋업 점검 권장`);
        } else {
            shortPoints.push(`큰 벙커·미스샷 트러블 없이 무난하게 그린 주변을 공략했습니다.`);
        }

        // 4) 퍼트 포인트
        const puttPoints = [];
        puttPoints.push(`총 ${cur.putting.totalPutts}퍼트(평균 ${cur.putting.avgPutts}개), 3퍼트 ${cur.putting.threePutts}회 (SG ${puttSG >= 0 ? '+' : ''}${puttSG.toFixed(1)}타)`);
        if (cur.putting.avgGirPutt > 0) {
            puttPoints.push(`GIR 적중 홀 평균 퍼트 ${cur.putting.avgGirPutt}개${cur.putting.avgFirstPuttRem !== null ? `, 미스 시 잔여거리 평균 ${cur.putting.avgFirstPuttRem}m` : ''}`);
        }
        if (cur.putting.topMisses.length > 0) {
            const mMap = { SHT: '짧음', LNG: '길음', PRO: '높게(PRO)', AMA: '낮게(AMA)', PUL: '당김', PSH: '밀림' };
            const mTxt = cur.putting.topMisses.map(([k, v]) => `${mMap[k] || k}(${v}회)`).join(', ');
            puttPoints.push(`주요 퍼트 미스 경향: ${mTxt} — 거리감·라인 리딩 우선 보정 필요`);
        } else {
            puttPoints.push(`컨시드 ${cur.putting.concedeCnt}회 획득 · 3퍼트 억제를 위한 롱퍼트 거리감 유지가 핵심입니다.`);
        }

        // 5) 직전 경기 비교 (잘한 점 vs 아쉬운 점)
        const goodList = [];
        const badList = [];
        if (prev) {
            const dScore = cur.totalScore - prev.totalScore;
            const dFir = cur.longGame.firPct - prev.longGame.firPct;
            const dGir = cur.shortGame.girPct - prev.shortGame.girPct;
            const dPutts = cur.putting.totalPutts - prev.putting.totalPutts;
            const dPen = cur.penalties - prev.penalties;
            const d3P = cur.putting.threePutts - prev.putting.threePutts;
            const dScram = cur.shortGame.scramPct - prev.shortGame.scramPct;

            if (dScore < 0) goodList.push(`총 스코어 ${Math.abs(dScore)}타 단축 (${prev.totalScore}타 → ${cur.totalScore}타)`);
            if (dFir > 0) goodList.push(`페어웨이 안착률(FIR) +${dFir}%p 개선 (${prev.longGame.firPct}% → ${cur.longGame.firPct}%)`);
            if (dGir > 0) goodList.push(`그린 적중률(GIR) +${dGir}%p 상승 (${prev.shortGame.girPct}% → ${cur.shortGame.girPct}%)`);
            if (dPutts < 0) goodList.push(`총 퍼트수 ${Math.abs(dPutts)}개 절감 (${prev.putting.totalPutts}개 → ${cur.putting.totalPutts}개)`);
            if (dPen < 0) goodList.push(`벌타 ${Math.abs(dPen)}타 감소 (${prev.penalties}회 → ${cur.penalties}회)`);
            if (dScram > 0) goodList.push(`스크램블링 +${dScram}%p 향상 (${prev.shortGame.scramPct}% → ${cur.shortGame.scramPct}%)`);

            if (dScore > 0) badList.push(`총 스코어 +${dScore}타 증가 (${prev.totalScore}타 → ${cur.totalScore}타)`);
            if (dFir < 0) badList.push(`페어웨이 안착률(FIR) ${dFir}%p 하락 (${prev.longGame.firPct}% → ${cur.longGame.firPct}%)`);
            if (dGir < 0) badList.push(`그린 적중률(GIR) ${dGir}%p 하락 (${prev.shortGame.girPct}% → ${cur.shortGame.girPct}%)`);
            if (dPutts > 0) badList.push(`총 퍼트수 +${dPutts}개 증가 (${prev.putting.totalPutts}개 → ${cur.putting.totalPutts}개)`);
            if (d3P > 0) badList.push(`쓰리펏 +${d3P}회 증가 (${prev.putting.threePutts}회 → ${cur.putting.threePutts}회)`);
            if (dPen > 0) badList.push(`페널티 +${dPen}회 증가 (${prev.penalties}회 → ${cur.penalties}회)`);

            if (goodList.length === 0) goodList.push(`직전 경기 대비 큰 변동 없이 ${bestArea} 중심의 일관된 흐름을 유지했습니다.`);
            if (badList.length === 0) badList.push(`직전 경기 대비 뚜렷하게 악화된 지표가 없는 전반적 상승 라운드였습니다.`);
        } else {
            goodList.push(`비교할 직전 경기가 없는 첫 기록입니다. 현재 ${bestArea}이 가장 안정적인 지표입니다.`);
            badList.push(`다음 라운드가 등록되면 직전 경기 대비 상승·하락 항목이 자동으로 비교됩니다.`);
        }

        const shortTermGoal = computeLocalShortTermGoal(cur, worstArea);
        const nextAction = shortTermGoal.tip;

        return {
            source: 'local',
            generatedAt: new Date().toISOString(),
            overall,
            longGame: { grade: _gradeTagFromSG(longSG), points: longPoints },
            shortGame: { grade: _gradeTagFromSG(shortSG), points: shortPoints },
            putting: { grade: _gradeTagFromSG(puttSG), points: puttPoints },
            compareGood: goodList.slice(0, 3),
            compareBad: badList.slice(0, 3),
            shortTermGoal,
            nextAction
        };
    }

    function computeLocalShortTermGoal(cur, worstArea) {
        const score = Number(cur.totalScore) || 0;
        const candidates = [];

        if (cur.teePenalties >= 1) {
            const saved = Math.min(5, Math.max(1, Math.round(cur.teePenalties * 1.3)));
            candidates.push({
                priority: saved + 0.3,
                title: '티샷 페널티 0개 도전',
                reason: `이번 경기 티샷 벌타 ${cur.teePenalties}회 발생`,
                savedStrokes: saved,
                expectedScore: Math.max(65, score - saved),
                tip: '좁은 홀·도그렉에서 무리한 드라이버 대신 우드·아이언 티샷으로 인플레이만 지켜도 바로 타수가 줄어듭니다.'
            });
        }
        if (cur.putting.threePutts >= 1) {
            const saved = Math.min(5, cur.putting.threePutts);
            candidates.push({
                priority: saved + 0.25,
                title: '쓰리펏 제로(0회) 도전',
                reason: `이번 경기 3퍼트 ${cur.putting.threePutts}회 발생`,
                savedStrokes: saved,
                expectedScore: Math.max(65, score - saved),
                tip: '첫 퍼트에서 홀인 욕심 대신 1m 원 안에 붙이는 거리감(스피드)에 집중하면 쓰리펏을 바로 지울 수 있습니다.'
            });
        }
        if (cur.tpDfCnt >= 2) {
            const saved = Math.min(4, Math.max(1, Math.round((cur.tpDfCnt - 1) * 0.85)));
            candidates.push({
                priority: saved + 0.1,
                title: '탑핑·뒷땅 1회 이하 도전',
                reason: `이번 경기 탑핑/뒷땅 ${cur.tpDfCnt}회 발생`,
                savedStrokes: saved,
                expectedScore: Math.max(65, score - saved),
                tip: '경사지·러프에서 풀스윙 욕심을 줄이고 3/4 컴팩트 스윙으로 정타 컨택부터 챙겨보세요.'
            });
        }
        if (cur.doublePlus >= 2) {
            const targetCnt = cur.doublePlus <= 2 ? 0 : 1;
            const saved = Math.min(5, Math.max(1, cur.doublePlus - targetCnt));
            candidates.push({
                priority: saved,
                title: targetCnt === 0 ? '노더블(더블보기↑ 0개) 도전' : '더블보기↑ 1개 이하로 막기',
                reason: `이번 경기 더블보기 이상 ${cur.doublePlus}홀 발생`,
                savedStrokes: saved,
                expectedScore: Math.max(65, score - saved),
                tip: '트러블 홀에서 파 세이브 욕심을 버리고 페어웨이 복귀 후 보기로 끊어내는 것이 핵심입니다.'
            });
        }
        if (cur.shortGame.sc100Try >= 2 && cur.shortGame.sc100Pct !== null && cur.shortGame.sc100Pct < 70) {
            const missCnt = Math.max(1, Math.round(cur.shortGame.sc100Try * (1 - cur.shortGame.sc100Pct / 100)));
            const saved = Math.min(3, Math.max(1, Math.ceil(missCnt * 0.6)));
            candidates.push({
                priority: saved + 0.05,
                title: '100m 이내 원온 성공률 70%+ 도전',
                reason: `이번 경기 100m↓ 적중률 ${cur.shortGame.sc100Pct}%(${cur.shortGame.sc100Try}회 시도)`,
                savedStrokes: saved,
                expectedScore: Math.max(65, score - saved),
                tip: '핀을 직접 겨냥하기보다 그린 중앙 안전 구역을 노려 웨지 온그린 확률을 높여보세요.'
            });
        }

        if (candidates.length > 0) {
            candidates.sort((a, b) => b.priority - a.priority);
            const best = candidates[0];
            return {
                title: best.title,
                reason: best.reason,
                savedStrokes: best.savedStrokes,
                expectedScore: best.expectedScore,
                tip: best.tip
            };
        }

        const fallbackTip = worstArea === '퍼팅'
            ? '현재의 안정적인 흐름을 유지하며 2~3m 퍼트 성공률만 1개 더 높여보세요.'
            : '노벌타·노쓰리펏 리듬을 지키면서 파5·짧은 파4에서 버디 찬스 1개를 더 만들어보세요.';
        return {
            title: '노벌타 · 노쓰리펏 안정 라운드 유지',
            reason: '치명적 실수가 적은 탄탄한 경기 운영',
            savedStrokes: 1,
            expectedScore: Math.max(65, score - 1),
            tip: fallbackTip
        };
    }

    function renderDeltaStrip(cur, prev) {
        const strip = document.getElementById('ai-round-delta-strip');
        if (!strip || !cur) return;

        const fmtDelta = (diff, unit, lowerIsBetter) => {
            if (prev === null) return `<span class="text-[9px] text-slate-400">첫 경기</span>`;
            if (diff === 0) return `<span class="text-[9px] text-slate-400">동일 (0${unit})</span>`;
            const good = lowerIsBetter ? (diff < 0) : (diff > 0);
            const cls = good ? 'text-emerald-400' : 'text-rose-400';
            const arrow = diff > 0 ? '▲' : '▼';
            return `<span class="text-[9px] font-black ${cls}">${arrow} ${diff > 0 ? '+' : ''}${diff}${unit}</span>`;
        };

        const items = [
            { lbl: '스코어', val: `${cur.totalScore}타`, dHtml: fmtDelta(prev ? cur.totalScore - prev.totalScore : 0, '타', true) },
            { lbl: 'FIR', val: `${cur.longGame.firPct}%`, dHtml: fmtDelta(prev ? cur.longGame.firPct - prev.longGame.firPct : 0, '%', false) },
            { lbl: 'GIR', val: `${cur.shortGame.girPct}%`, dHtml: fmtDelta(prev ? cur.shortGame.girPct - prev.shortGame.girPct : 0, '%', false) },
            { lbl: '총 퍼트', val: `${cur.putting.totalPutts}개`, dHtml: fmtDelta(prev ? cur.putting.totalPutts - prev.putting.totalPutts : 0, '개', true) },
            { lbl: '3퍼트', val: `${cur.putting.threePutts}회`, dHtml: fmtDelta(prev ? cur.putting.threePutts - prev.putting.threePutts : 0, '회', true) },
            { lbl: '페널티', val: `${cur.penalties}타`, dHtml: fmtDelta(prev ? cur.penalties - prev.penalties : 0, '타', true) }
        ];

        strip.innerHTML = items.map(it => `
            <div class="bg-slate-800/85 border border-slate-700/80 rounded-xl px-2 py-1.5 text-center flex flex-col items-center justify-center">
                <span class="text-[9px] font-bold text-slate-400">${it.lbl}</span>
                <span class="text-xs font-black text-white leading-tight mt-0.5">${it.val}</span>
                <div class="mt-0.5 leading-none">${it.dHtml}</div>
            </div>
        `).join('');
    }

    function applyAIReportToDOM(report, cur, prev) {
        const badgeEl = document.getElementById('ai-round-engine-badge');
        const subEl = document.getElementById('ai-round-compare-subtitle');
        const runBtn = document.getElementById('btn-run-tablet-ai-analysis');
        const refBtn = document.getElementById('btn-refresh-tablet-ai-analysis');
        const updEl = document.getElementById('ai-round-updated-at');
        const overallEl = document.getElementById('ai-round-overall-text');

        if (subEl) {
            subEl.innerText = prev
                ? `비교 대상(직전 경기): ${prev.date} ${prev.courseName} (${prev.totalScore}타) vs 이번 경기 ${cur.totalScore}타`
                : `비교 대상: 직전 경기 없음 (단독 라운드 분석 모드)`;
        }

        if (badgeEl) {
            if (report.source === 'gemini') {
                badgeEl.innerText = `✨ Gemini AI (${report.modelUsed || 'Flash'})`;
                badgeEl.className = 'text-[9px] font-black px-2 py-0.5 rounded-full bg-emerald-500/25 text-emerald-300 border border-emerald-400/60';
                if (runBtn) runBtn.classList.add('hidden');
                if (refBtn) refBtn.classList.remove('hidden');
            } else {
                badgeEl.innerText = '📊 자동 요약 (AI 심층분석 대기)';
                badgeEl.className = 'text-[9px] font-black px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-200 border border-amber-400/50';
                if (runBtn) runBtn.classList.remove('hidden');
                if (refBtn) refBtn.classList.add('hidden');
            }
        }

        if (updEl && report.generatedAt) {
            const dt = new Date(report.generatedAt);
            updEl.innerText = isNaN(dt.getTime()) ? '' : `${dt.getMonth()+1}/${dt.getDate()} ${String(dt.getHours()).padStart(2,'0')}:${String(dt.getMinutes()).padStart(2,'0')} 분석`;
        }

        if (overallEl) overallEl.innerText = report.overall || '';

        const setMetricLine = (id, txt) => { const el = document.getElementById(id); if (el) el.innerText = txt; };
        const setGrade = (id, txt) => { const el = document.getElementById(id); if (el) el.innerText = txt || '--'; };
        const setList = (id, arr, dot) => {
            const el = document.getElementById(id);
            if (!el) return;
            const list = Array.isArray(arr) ? arr : [];
            el.innerHTML = list.map(item => `<li class="flex items-start gap-1.5"><span class="shrink-0 mt-0.5">${dot}</span><span>${_escapeHtml(item)}</span></li>`).join('');
        };

        setGrade('ai-long-grade-badge', report.longGame?.grade);
        setMetricLine('ai-long-metrics', `FIR ${cur.longGame.firPct}% · DR ${cur.longGame.driverAvg > 0 ? cur.longGame.driverAvg + 'm' : '-'} · SG ${(cur.longGame.sgDriver + cur.longGame.sgWoodLong).toFixed(1)}`);
        setList('ai-long-points', report.longGame?.points, '•');

        setGrade('ai-short-grade-badge', report.shortGame?.grade);
        setMetricLine('ai-short-metrics', `GIR ${cur.shortGame.girPct}% · 스크램 ${cur.shortGame.scramPct}% · SG ${(cur.shortGame.sgMidShort + cur.shortGame.sgWedge).toFixed(1)}`);
        setList('ai-short-points', report.shortGame?.points, '•');

        setGrade('ai-putt-grade-badge', report.putting?.grade);
        setMetricLine('ai-putt-metrics', `${cur.putting.totalPutts}펏 · 3펏 ${cur.putting.threePutts}회 · SG ${cur.putting.sgPutter.toFixed(1)}`);
        setList('ai-putt-points', report.putting?.points, '•');

        setList('ai-compare-good-list', report.compareGood, '✅');
        setList('ai-compare-bad-list', report.compareBad, '🔻');

        const goal = (report.shortTermGoal && report.shortTermGoal.title)
            ? report.shortTermGoal
            : computeLocalShortTermGoal(cur, '');
        const savedNum = Math.max(1, Math.round(Number(goal.savedStrokes) || 1));
        const expScore = Number(goal.expectedScore) > 0
            ? Math.round(Number(goal.expectedScore))
            : Math.max(65, (Number(cur.totalScore) || 0) - savedNum);

        const titleEl = document.getElementById('ai-goal-title');
        const reasonEl = document.getElementById('ai-goal-reason');
        const projEl = document.getElementById('ai-goal-score-proj');
        const saveBadgeEl = document.getElementById('ai-goal-save-badge');
        const actEl = document.getElementById('ai-round-action-text');

        if (titleEl) titleEl.innerText = goal.title || '다음 경기 단기 목표';
        if (reasonEl) reasonEl.innerText = goal.reason || '이번 경기 핵심 손실 영역 기반';
        if (projEl) projEl.innerHTML = `${cur.totalScore}타 → <span class="text-emerald-300">${expScore}타</span>`;
        if (saveBadgeEl) saveBadgeEl.innerText = `-${savedNum}타 절감 기대`;
        if (actEl) actEl.innerText = goal.tip || report.nextAction || '';
    }

    async function callGeminiForRoundAnalysis(apiKey, curSnap, prevSnap) {
        const stanceKo = (window.playerStance === 'Right') ? '우타' : '좌타';
        const promptText = `당신은 PGA 투어 데이터 기반 전문 골프 코치입니다.
플레이어는 ${stanceKo} 골퍼입니다. 아래 제공된 [이번 라운드 데이터]와 [직전 라운드 데이터]를 종합 분석해 한국어로 간결하고 실전적인 코칭 리포트를 JSON으로만 반환하세요.

규칙:
1. 모든 코멘트는 반드시 제공된 실제 수치(FIR, GIR, SG, 퍼트수, 벌타, 최악의 홀 등)를 근거로 구체적으로 작성하세요.
2. 각 포인트는 태블릿 화면 카드에서 한눈에 읽히도록 1~2문장 이내로 명확하게 쓰세요.
3. longGame.points, shortGame.points, putting.points는 각각 2~3개 항목, compareGood과 compareBad는 각각 2~3개 항목으로 작성하세요.
4. 직전 라운드가 null이면 compareGood에는 이번 경기의 강점 2가지를, compareBad에는 보완점 2가지를 작성하세요.
5. shortTermGoal에는 다음 경기에서 스코어를 가장 확실하게 줄일 수 있는 '단 하나의 작은 실천 목표'(예: '티샷 페널티 0개 도전', '쓰리펏 제로(0회) 도전', '더블보기↑ 1개 이하로 막기' 등)와 근거(reason), 달성 시 예상 절감 타수(savedStrokes, 정수 1~5), 예상 스코어(expectedScore = 이번 totalScore - savedStrokes), 실행 팁(tip, 1문장)을 반드시 포함하세요.

[이번 라운드 데이터]
${JSON.stringify(curSnap)}

[직전 라운드 데이터]
${prevSnap ? JSON.stringify(prevSnap) : 'null (직전 경기 없음)'}

반환할 JSON 스키마:
{
  "overall": "이번 경기 종합 총평 (2~3문장)",
  "longGame": { "grade": "예: 강점 A / 보통 B / 주의 C", "points": ["포인트1", "포인트2", "포인트3"] },
  "shortGame": { "grade": "예: 강점 A / 보통 B / 주의 C", "points": ["포인트1", "포인트2", "포인트3"] },
  "putting": { "grade": "예: 강점 A / 보통 B / 주의 C", "points": ["포인트1", "포인트2", "포인트3"] },
  "compareGood": ["직전 경기 대비 잘한 점 1", "잘한 점 2"],
  "compareBad": ["직전 경기 대비 아쉬운 점 1", "아쉬운 점 2"],
  "shortTermGoal": {
    "title": "예: 쓰리펏 제로(0회) 도전",
    "reason": "예: 이번 경기 3퍼트 3회 발생",
    "savedStrokes": 3,
    "expectedScore": 84,
    "tip": "목표 달성을 위한 구체적 실행 팁 1문장"
  },
  "nextAction": "다음 라운드에서 바로 적용할 핵심 공략/연습 액션 1문장"
}`;

        const bodyPayload = {
            contents: [{ parts: [{ text: promptText }] }],
            generationConfig: {
                temperature: 0.25,
                responseMimeType: 'application/json'
            }
        };

        const models = ['gemini-2.5-flash', 'gemini-flash-latest'];
        let lastErr = '';

        const invoke = async (modelName) => {
            const clean = String(modelName).replace(/^models\//i, '');
            const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(clean)}:generateContent?key=${encodeURIComponent(apiKey)}`;
            const resp = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(bodyPayload)
            });
            if (resp.ok) {
                const json = await resp.json();
                const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
                if (!rawText) throw new Error('AI 응답이 비어 있습니다.');
                const cleanStr = rawText.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
                return { parsed: JSON.parse(cleanStr), modelUsed: clean };
            } else {
                let detail = `HTTP ${resp.status}`;
                try {
                    const ej = await resp.json();
                    if (ej?.error?.message) detail = ej.error.message;
                } catch (_) {}
                lastErr = detail;
                if ((resp.status === 400 || resp.status === 403) && /API key|API_KEY|permission|invalid/i.test(detail)) {
                    throw new Error('Gemini API 키가 올바르지 않습니다. [설정] 탭에서 키를 확인해 주세요.');
                }
                if (resp.status === 429) {
                    throw new Error('무료 API 요청 한도를 잠시 초과했습니다. 잠시 후 다시 시도해 주세요.');
                }
                return null;
            }
        };

        for (const m of models) {
            const res = await invoke(m);
            if (res) return res;
        }
        throw new Error(lastErr || 'Gemini AI 분석 호출에 실패했습니다.');
    }

    window.renderTabletRoundAIAnalysisPanel = function(round) {
        const targetRound = round || window.currentAnalysisRound;
        if (!targetRound) return;

        const curSnap = extractRoundSnapshotForAI(targetRound);
        const prevRound = findPreviousRoundForComparison(targetRound);
        const prevSnap = prevRound ? extractRoundSnapshotForAI(prevRound) : null;

        renderDeltaStrip(curSnap, prevSnap);

        const statusBar = document.getElementById('ai-round-status-bar');
        if (statusBar) statusBar.classList.add('hidden');

        const cacheKey = `${targetRound.id}__${prevRound ? prevRound.id : 'NONE'}`;
        const cache = _loadReportCache();
        if (cache[cacheKey] && cache[cacheKey].source === 'gemini') {
            applyAIReportToDOM(cache[cacheKey], curSnap, prevSnap);
        } else {
            const localReport = buildLocalRoundAIAnalysis(curSnap, prevSnap);
            applyAIReportToDOM(localReport, curSnap, prevSnap);
        }
    };

    window.runTabletRoundAIAnalysis = async function(forceRefresh = false) {
        const targetRound = window.currentAnalysisRound;
        if (!targetRound) return;

        const curSnap = extractRoundSnapshotForAI(targetRound);
        const prevRound = findPreviousRoundForComparison(targetRound);
        const prevSnap = prevRound ? extractRoundSnapshotForAI(prevRound) : null;
        const cacheKey = `${targetRound.id}__${prevRound ? prevRound.id : 'NONE'}`;

        if (!forceRefresh) {
            const cache = _loadReportCache();
            if (cache[cacheKey] && cache[cacheKey].source === 'gemini') {
                applyAIReportToDOM(cache[cacheKey], curSnap, prevSnap);
                return;
            }
        }

        const apiKey = (typeof getSavedGeminiApiKey === 'function')
            ? getSavedGeminiApiKey()
            : (localStorage.getItem('vibe_golf_gemini_api_key') || '').trim();

        const statusBar = document.getElementById('ai-round-status-bar');
        const statusTxt = document.getElementById('ai-round-status-text');

        if (!apiKey) {
            if (statusBar && statusTxt) {
                statusBar.classList.remove('hidden');
                statusTxt.innerText = 'Gemini API 키가 미설정 상태입니다. [설정 → AI 사진인식 API 키]에 키를 저장하면 Gemini AI 심층 코칭이 활성화됩니다. (현재 자동 요약 표시 중)';
            }
            const localReport = buildLocalRoundAIAnalysis(curSnap, prevSnap);
            applyAIReportToDOM(localReport, curSnap, prevSnap);
            return;
        }

        if (statusBar && statusTxt) {
            statusBar.classList.remove('hidden');
            statusTxt.innerText = 'Gemini AI가 이번 경기와 직전 경기 데이터를 종합 분석 중입니다... (3~6초 소요)';
        }

        try {
            const { parsed, modelUsed } = await callGeminiForRoundAnalysis(apiKey, curSnap, prevSnap);
            const report = {
                source: 'gemini',
                modelUsed,
                generatedAt: new Date().toISOString(),
                overall: parsed.overall || '',
                longGame: parsed.longGame || { grade: '--', points: [] },
                shortGame: parsed.shortGame || { grade: '--', points: [] },
                putting: parsed.putting || { grade: '--', points: [] },
                compareGood: Array.isArray(parsed.compareGood) ? parsed.compareGood : [],
                compareBad: Array.isArray(parsed.compareBad) ? parsed.compareBad : [],
                shortTermGoal: (parsed.shortTermGoal && parsed.shortTermGoal.title) ? parsed.shortTermGoal : null,
                nextAction: parsed.nextAction || ''
            };
            const cache = _loadReportCache();
            cache[cacheKey] = report;
            _saveReportCache(cache);
            applyAIReportToDOM(report, curSnap, prevSnap);
            if (statusBar) statusBar.classList.add('hidden');
        } catch (err) {
            if (statusBar && statusTxt) {
                statusBar.classList.remove('hidden');
                statusTxt.innerText = `⚠️ ${err.message || 'AI 분석 중 오류가 발생했습니다.'}`;
            }
        }
    };
})();


    // =========================================================================
    // 🎯 경기분석 탭(태블릿 가로모드) 전용: 단일 경기 퍼팅 미스 정밀 분석
    // =========================================================================
    window._roundPuttHeatmapState = {
        cells: {},
        selectedSlope: 'UP',
        selectedDir: 'SL',
        axisFilter: null,
        grandTotalMisses: 0
    };

    function _refreshRoundPuttAxisBanner() {
        const st = window._roundPuttHeatmapState;
        const af = st.axisFilter;
        const layout = _getPuttStanceLayout();
        const dirs = layout.dirs;
        const slopes = ['UP', 'FL', 'DN'];
        const slopeNames = { 'UP': '오르막', 'FL': '평지', 'DN': '내리막' };
        const dirNames = layout.labels;
        const slotLabels = {
            'OL': '좌·김', 'OC': '김', 'OR': '우·김',
            'ML': '좌측', 'MR': '우측',
            'SL': '좌·짧음', 'SC': '짧음', 'SR': '우·짧음'
        };

        document.querySelectorAll('[data-round-putt-axis]').forEach(el => {
            const match = af && el.getAttribute('data-round-putt-axis-kind') === af.kind && el.getAttribute('data-round-putt-axis-key') === af.key;
            el.classList.toggle('ring-1', !!match);
            el.classList.toggle('ring-emerald-400', !!match);
            el.classList.toggle('bg-emerald-950/70', !!match);
        });

        document.querySelectorAll('[data-round-putt-cell]').forEach(el => {
            const parts = (el.getAttribute('data-round-putt-cell') || '').split('_');
            const sl = parts[0], dr = parts[1];
            if (!af) {
                el.style.opacity = '1';
            } else {
                const match = (af.kind === 'slope' && sl === af.key) || (af.kind === 'dir' && dr === af.key);
                el.style.opacity = match ? '1' : '0.32';
            }
        });

        const bannerEl = document.getElementById('round-miss-axis-banner');
        if (!bannerEl) return;
        if (!af) {
            bannerEl.classList.add('hidden');
            bannerEl.innerHTML = '';
            return;
        }

        const keys = [];
        if (af.kind === 'slope') dirs.forEach(dr => keys.push(`${af.key}_${dr}`));
        else slopes.forEach(sl => keys.push(`${sl}_${af.key}`));

        let total = 0, holeIn = 0, missTotal = 0;
        const aggCounts = { OL: 0, OC: 0, OR: 0, ML: 0, MR: 0, SL: 0, SC: 0, SR: 0 };
        keys.forEach(k => {
            const c = st.cells[k];
            if (!c) return;
            total += c.total || 0;
            holeIn += c.holeIn || 0;
            missTotal += c.missTotal || 0;
            Object.keys(aggCounts).forEach(code => { aggCounts[code] += (c.counts && c.counts[code]) || 0; });
        });

        const axisTitle = af.kind === 'slope' ? `${slopeNames[af.key]} 전체` : `${dirNames[af.key]} 전체`;
        const sucPct = total > 0 ? Math.round((holeIn / total) * 100) : 0;
        const top3 = Object.entries(aggCounts).filter(([, cnt]) => cnt > 0).sort((a, b) => b[1] - a[1]).slice(0, 3);
        const topHtml = top3.length > 0
            ? top3.map(([code, cnt], idx) => {
                const cls = idx === 0 ? 'text-rose-300 font-black' : 'text-amber-200 font-bold';
                return `<span class="${cls}">${slotLabels[code]} ${cnt}회</span>`;
            }).join(' · ')
            : '<span class="text-emerald-300">미스 없음</span>';

        bannerEl.classList.remove('hidden');
        bannerEl.innerHTML = `
            <div class="flex items-center justify-between gap-2">
                <div class="min-w-0">
                    <span class="text-emerald-300 font-black">${axisTitle}</span>
                    <span class="text-slate-400 mx-1">|</span>
                    <span class="text-white font-bold">성공률 ${sucPct}% (${holeIn}/${total})</span>
                    <span class="text-slate-400 mx-1">·</span>
                    ${topHtml}
                </div>
                <button type="button" onclick="clearRoundPuttAxisFilter()" class="shrink-0 text-[9px] px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-600 font-bold">해제</button>
            </div>
        `;
    }

    window.selectRoundPuttAxis = function(kind, key) {
        const st = window._roundPuttHeatmapState;
        if (st.axisFilter && st.axisFilter.kind === kind && st.axisFilter.key === key) {
            st.axisFilter = null;
        } else {
            st.axisFilter = { kind, key };
        }
        _refreshRoundPuttAxisBanner();
    };

    window.clearRoundPuttAxisFilter = function() {
        window._roundPuttHeatmapState.axisFilter = null;
        _refreshRoundPuttAxisBanner();
    };

    window.selectRoundPuttHeatmapCell = function(slope, dir) {
        window._roundPuttHeatmapState.selectedSlope = slope;
        window._roundPuttHeatmapState.selectedDir = dir;

        document.querySelectorAll('[data-round-putt-cell]').forEach(el => {
            const match = el.getAttribute('data-round-putt-cell') === `${slope}_${dir}`;
            el.style.outline = match ? '2px solid #ffffff' : 'none';
            el.style.outlineOffset = match ? '-2px' : '0px';
            el.style.zIndex = match ? '10' : '1';
        });

        const layout = _getPuttStanceLayout();
        const slopeNames = { 'UP': '오르막', 'FL': '평지', 'DN': '내리막' };
        const dirNames = layout.labels;
        const slotLabels = {
            'OL': '좌·김', 'OC': '김', 'OR': '우·김',
            'ML': '좌측', 'MR': '우측',
            'SL': '좌·짧음', 'SC': '짧음', 'SR': '우·짧음'
        };

        const cellData = window._roundPuttHeatmapState.cells[`${slope}_${dir}`];
        const detailEl = document.getElementById('round-miss-cell-detail');
        if (!detailEl) return;

        if (!cellData || cellData.total === 0) {
            detailEl.innerHTML = `<span class="text-slate-300">${slopeNames[slope]} × ${dirNames[dir]}</span><span class="text-slate-400">기록 없음</span>`;
            return;
        }

        if (cellData.missTotal === 0) {
            detailEl.innerHTML = `
                <span class="text-white font-black">${slopeNames[slope]} × ${dirNames[dir]}</span>
                <span class="text-emerald-300">미스 기록 없음 (100% 성공)</span>
            `;
            return;
        }

        const top3Misses = Object.entries(cellData.counts)
            .filter(([, cnt]) => cnt > 0)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 3);

        const missChipsHtml = top3Misses.map(([code, cnt], idx) => {
            const colorCls = idx === 0 ? 'text-rose-300 font-black' : (idx === 1 ? 'text-amber-200 font-bold' : 'text-sky-200 font-bold');
            return `<span class="${colorCls}">${slotLabels[code]} ${cnt}회</span>`;
        }).join('<span class="text-slate-600 mx-1">·</span>');

        const topCode = top3Misses[0][0];
        const stance = window.playerStance || 'Left';
        const isL = topCode.endsWith('L');
        const isR = topCode.endsWith('R');
        const isLong = topCode.startsWith('O');
        const isShort = topCode.startsWith('S');

        let cellOneLiner = '';
        if (dir === 'ST') {
            if (isL || isR) {
                const isPull = (stance === 'Right') ? isL : isR;
                const dirNote = isPull ? '당김(Pull)' : '열림·밀림(Push)';
                const distNote = isLong ? ' + 강함' : (isShort ? ' + 짧음' : '');
                cellOneLiner = `직진 라인에서 ${slotLabels[topCode]} 최다 → 페이스 ${dirNote}${distNote} 경향`;
            } else if (isLong) {
                cellOneLiner = `직진 라인에서 지나침 최다 → 스트로크 스피드가 다소 강함`;
            } else {
                cellOneLiner = `직진 라인에서 짧음 최다 → 스트로크 스피드 보강 필요`;
            }
        } else {
            const isRightToLeft = (stance === 'Right') ? (dir === 'HK') : (dir === 'SL');
            if (isL || isR) {
                const isPro = isRightToLeft ? isR : isL;
                const readTag = isPro ? '라인을 더 봄 · 프로라인(PRO)' : '라인을 덜 봄 · 아마추어라인(AMA)';
                const distNote = isLong ? ' (스피드도 다소 강함)' : (isShort ? ' (스피드도 다소 약함)' : '');
                cellOneLiner = `${slotLabels[topCode]} 최다 → ${readTag}${distNote}`;
            } else if (isLong) {
                cellOneLiner = `${slopeNames[slope]} 브레이크에서 지나침 최다 → 터치 세기 조절 필요`;
            } else {
                cellOneLiner = `${slopeNames[slope]} 브레이크에서 짧음 최다 → 과감한 스트로크 필요`;
            }
        }

        detailEl.innerHTML = `
            <div class="w-full flex flex-wrap items-center justify-between gap-1">
                <span class="text-white font-black">${slopeNames[slope]} × ${dirNames[dir]} <span class="text-slate-400 font-semibold">(미스 ${cellData.missTotal}회)</span></span>
                <span>${missChipsHtml}</span>
            </div>
            <div class="w-full text-[9px] text-amber-200/95 font-semibold mt-0.5">${cellOneLiner}</div>
        `;
    };

    window.renderRoundPuttMissMatrix = function(targetRound) {
        const round = targetRound || window.currentAnalysisRound;
        const gridContainer = document.getElementById('round-miss-heatmap-grid');
        if (!gridContainer) return;

        const layout = _getPuttStanceLayout();
        const dirs = layout.dirs;
        const colL = document.getElementById('round-miss-col-left');
        const colC = document.getElementById('round-miss-col-center');
        const colR = document.getElementById('round-miss-col-right');

        [
            [colL, dirs[0]],
            [colC, dirs[1]],
            [colR, dirs[2]]
        ].forEach(([el, dKey]) => {
            if (!el) return;
            el.innerHTML = layout.headerHtml[dKey];
            el.setAttribute('data-round-putt-axis', '1');
            el.setAttribute('data-round-putt-axis-kind', 'dir');
            el.setAttribute('data-round-putt-axis-key', dKey);
            el.classList.add('cursor-pointer', 'hover:bg-slate-800/80', 'transition-colors');
            el.onclick = () => selectRoundPuttAxis('dir', dKey);
        });

        const coordCardEl = document.getElementById('round-miss-coord-card');
        const remGrid = document.getElementById('round-putt-line-rem-grid');
        const remScope = document.getElementById('round-putt-rem-scope');
        const causeList = document.getElementById('round-putt-dist-cause-list');

        if (!round || !round.shotDetails) {
            gridContainer.innerHTML = '<div class="py-6 text-center text-[10px] text-slate-400">이 경기의 퍼팅 데이터가 없습니다.</div>';
            if (coordCardEl) coordCardEl.innerHTML = `<div class="text-[9.5px] font-black text-indigo-300 mb-0.5">9방위 좌표분석</div><div class="text-[9.5px] text-slate-300">퍼팅 데이터가 없습니다.</div>`;
            if (remGrid) remGrid.innerHTML = '';
            if (causeList) causeList.innerHTML = '';
            return;
        }

        const distFilterEl = document.getElementById('round-miss-dist-filter');
        const distLimit = distFilterEl ? (parseFloat(distFilterEl.value) || 999) : 999;

        const slopes = ['UP', 'FL', 'DN'];
        const slopeLabels = { 'UP': '오르막', 'FL': '평지', 'DN': '내리막' };
        const missSlots = ['OL', 'OC', 'OR', 'ML', 'MR', 'SL', 'SC', 'SR'];

        const cellStore = {};
        slopes.forEach(sl => {
            dirs.forEach(dr => {
                const counts = {};
                missSlots.forEach(k => counts[k] = 0);
                cellStore[`${sl}_${dr}`] = { total: 0, holeIn: 0, missTotal: 0, counts };
            });
        });

        const causeTotals = { LINE: 0, SWING: 0, SPEED: 0 };
        const subTagCounts = { LINE: {}, SWING: {}, SPEED: {} };
        let explicitCauseCount = 0;
        let grandTotalMisses = 0;

        // 라인별 첫 펏 후 남은 거리 & 거리 미스/원인 비중 (단일 경기)
        const statsByLine = {
            SL: { attempts: 0, misses: 0, holeIn: 0, concedeCnt: 0, remSum: 0, remCnt: 0, okCnt: 0, sht: 0, lng: 0, cause: { LINE: 0, SWING: 0, SPEED: 0 } },
            ST: { attempts: 0, misses: 0, holeIn: 0, concedeCnt: 0, remSum: 0, remCnt: 0, okCnt: 0, sht: 0, lng: 0, cause: { LINE: 0, SWING: 0, SPEED: 0 } },
            HK: { attempts: 0, misses: 0, holeIn: 0, concedeCnt: 0, remSum: 0, remCnt: 0, okCnt: 0, sht: 0, lng: 0, cause: { LINE: 0, SWING: 0, SPEED: 0 } }
        };

        Object.values(round.shotDetails).forEach(rawShots => {
            const shots = (rawShots || []).filter(sh => sh && !sh.isMulligan);
            shots.forEach((s, idx) => {
                if (!isPutter(s.club)) return;
                const pDist = parseFloat(s.distance) || 0;
                if (distLimit < 999 && pDist > distLimit) return;

                const trajParts = String(s.trajectory || '').split('/');
                let dir = trajParts[0] || 'ST';
                let slope = trajParts[1] || 'FL';
                if (!['SL', 'ST', 'HK'].includes(dir)) dir = 'ST';
                if (!slopes.includes(slope)) slope = 'FL';

                const nextShot = shots[idx + 1] || null;
                const isSuccess = !!(nextShot && typeof isHoleIn === 'function' && isHoleIn(nextShot.club));
                const isConcedeShot = !!(nextShot && typeof isConcede === 'function' && isConcede(nextShot.club));
                const isNextPutt = !!(nextShot && isPutter(nextShot.club));

                // 1) 3x3 히트맵 집계
                const slot9 = _mapShotTo9WaySlot(s, isSuccess);
                const cell = cellStore[`${slope}_${dir}`];
                if (slot9 === 'MC') {
                    cell.holeIn++;
                    cell.total++;
                } else if (slot9 && cell.counts[slot9] !== undefined) {
                    cell.counts[slot9]++;
                    cell.missTotal++;
                    cell.total++;
                    grandTotalMisses++;

                    const interp = _interpretPuttRootCause(s, slot9, dir, slope);
                    causeTotals[interp.causeCat]++;
                    subTagCounts[interp.causeCat][interp.subTag] = (subTagCounts[interp.causeCat][interp.subTag] || 0) + 1;
                    if (interp.isExplicit) explicitCauseCount++;
                }

                // 2) 라인별 남은 거리 & 거리 미스/원인 비중 집계
                const bucket = statsByLine[dir] || statsByLine.ST;
                bucket.attempts++;
                if (isSuccess) bucket.holeIn++;
                if (isConcedeShot) bucket.concedeCnt++;

                const pr = String(s.puttResult || '').trim().toUpperCase();
                const isMiss = !isSuccess && (Boolean(pr) || isConcedeShot || isNextPutt);
                if (isMiss) {
                    bucket.misses++;
                    if (nextShot && !isConcedeShot && isNextPutt) {
                        const rem = parseFloat(nextShot.distance);
                        if (!isNaN(rem) && rem >= 0) {
                            bucket.remSum += rem;
                            bucket.remCnt++;
                            if (rem <= 1.2) bucket.okCnt++;
                        }
                    }
                }

                const addLineCause = (rawCause, inferredType) => {
                    const c = String(rawCause || '').trim().toUpperCase();
                    if (c.includes('LINE') || c.includes('에임') || c.includes('라인')) bucket.cause.LINE++;
                    else if (c.includes('SWING') || c.includes('스윙') || c.includes('밀') || c.includes('당')) bucket.cause.SWING++;
                    else if (c.includes('SPEED') || c.includes('스피드') || c.includes('거리')) bucket.cause.SPEED++;
                    else if (inferredType) bucket.cause[inferredType]++;
                };

                if (pr) {
                    if (pr === 'LNG' || pr.startsWith('O')) {
                        bucket.lng++;
                        addLineCause(s.puttCause, 'SPEED');
                    } else if (pr === 'SHT' || pr.startsWith('S')) {
                        bucket.sht++;
                        addLineCause(s.puttCause, 'SPEED');
                    }
                    if (pr.endsWith('L') || pr.endsWith('R') || ['PRO', 'AMA', 'PUL', 'PSH'].includes(pr)) {
                        if (pr === 'PUL' || pr === 'PSH') addLineCause(s.puttCause, 'SWING');
                        else addLineCause(s.puttCause, 'LINE');
                    } else if (s.puttCause) {
                        addLineCause(s.puttCause, null);
                    }
                } else if (s.puttCause) {
                    addLineCause(s.puttCause, null);
                }
            });
        });

        window._roundPuttHeatmapState.cells = cellStore;
        window._roundPuttHeatmapState.grandTotalMisses = grandTotalMisses;
        window._roundPuttHeatmapState.axisFilter = null;

        let rowsHtml = '';
        slopes.forEach((sl, rIdx) => {
            let colsHtml = '';
            dirs.forEach((dr, cIdx) => {
                const canvasId = `round-putt-hm-canvas-${sl}-${dr}`;
                const borderR = cIdx < 2 ? 'border-r border-slate-600/80' : '';
                const borderB = rIdx < 2 ? 'border-b border-slate-600/80' : '';
                const cData = cellStore[`${sl}_${dr}`];
                const hasData = cData.total > 0;
                const holeInPct = hasData ? Math.round(((cData.holeIn || 0) / cData.total) * 100) : null;
                const rateOverlay = hasData
                    ? `<div class="pointer-events-none absolute inset-0 flex items-center justify-center">
                           <span class="px-1.5 py-0.5 rounded-md bg-slate-950/60 text-white font-black text-[15px] sm:text-[17px] leading-none tracking-tight border border-white/25 shadow-md" style="text-shadow: 0 1px 3px rgba(0,0,0,0.95);">${holeInPct}%</span>
                       </div>`
                    : `<div class="pointer-events-none absolute inset-0 flex items-center justify-center">
                           <span class="text-slate-500 font-bold text-xs">-</span>
                       </div>`;

                colsHtml += `
                    <div data-round-putt-cell="${sl}_${dr}" onclick="selectRoundPuttHeatmapCell('${sl}', '${dr}')"
                         class="relative aspect-square w-full ${borderR} ${borderB} cursor-pointer overflow-hidden">
                        <canvas id="${canvasId}" class="w-full h-full block"></canvas>
                        ${rateOverlay}
                    </div>
                `;
            });
            const rowBorderB = rIdx < 2 ? 'border-b border-slate-700/80' : '';
            rowsHtml += `
                <div class="grid grid-cols-[44px_1fr] items-stretch">
                    <div data-round-putt-axis="1" data-round-putt-axis-kind="slope" data-round-putt-axis-key="${sl}" onclick="selectRoundPuttAxis('slope', '${sl}')"
                         class="flex items-center justify-center text-[9px] font-extrabold text-slate-300 border-r border-slate-600/80 ${rowBorderB} bg-slate-800/50 hover:bg-slate-700/70 cursor-pointer transition-colors select-none">
                        ${slopeLabels[sl]}
                    </div>
                    <div class="grid grid-cols-3 gap-0">
                        ${colsHtml}
                    </div>
                </div>
            `;
        });
        gridContainer.innerHTML = rowsHtml;

        slopes.forEach(sl => {
            dirs.forEach(dr => {
                const cvs = document.getElementById(`round-putt-hm-canvas-${sl}-${dr}`);
                if (cvs) {
                    const cData = cellStore[`${sl}_${dr}`];
                    _drawSeamless3x3HeatmapCanvas(cvs, cData.counts, cData.missTotal);
                }
            });
        });

        let selSlope = window._roundPuttHeatmapState.selectedSlope || 'UP';
        let selDir = window._roundPuttHeatmapState.selectedDir || dirs[0];
        if (!cellStore[`${selSlope}_${selDir}`] || cellStore[`${selSlope}_${selDir}`].total === 0) {
            outer: for (const sl of slopes) {
                for (const dr of dirs) {
                    if (cellStore[`${sl}_${dr}`].total > 0) {
                        selSlope = sl; selDir = dr;
                        break outer;
                    }
                }
            }
        }
        window.selectRoundPuttHeatmapCell(selSlope, selDir);
        _refreshRoundPuttAxisBanner();

        // 9방위 좌표분석 카드
        if (grandTotalMisses < 1) {
            const emptyMsg = distLimit === 999 ? '이 경기에 기록된 퍼팅 미스 좌표가 없습니다.' : `${distLimit}m 이내 퍼팅 미스 좌표 기록이 없습니다.`;
            if (coordCardEl) coordCardEl.innerHTML = `<div class="text-[9.5px] font-black text-indigo-300 mb-0.5">9방위 좌표분석</div><div class="text-[9.5px] text-slate-300">${emptyMsg}</div>`;
        } else {
            const causeLabelMap = { LINE: '라인미스', SWING: '스윙미스', SPEED: '스피드미스' };
            const rankedCauses = Object.entries(causeTotals).filter(([, cnt]) => cnt > 0).sort((a, b) => b[1] - a[1]);
            const parts = rankedCauses.map(([cKey, cnt]) => {
                const pct = Math.round((cnt / grandTotalMisses) * 100);
                const topSub = Object.entries(subTagCounts[cKey]).sort((a, b) => b[1] - a[1])[0];
                const subTxt = topSub ? ` (${topSub[0]})` : '';
                return `<b class="text-white">${causeLabelMap[cKey]} ${pct}%</b><span class="text-slate-300">${subTxt}</span>`;
            });
            const topCauseKey = rankedCauses[0][0];
            const topSubEntry = Object.entries(subTagCounts[topCauseKey]).sort((a, b) => b[1] - a[1])[0];
            const primaryDetail = topSubEntry ? topSubEntry[0] : causeLabelMap[topCauseKey];
            const basisNote = explicitCauseCount > 0 ? '' : ' <span class="text-[8px] text-slate-400">(9방위 자동)</span>';

            if (coordCardEl) {
                coordCardEl.innerHTML = `
                    <div class="text-[9.5px] font-black text-indigo-300 mb-0.5">9방위 좌표분석${basisNote}</div>
                    <div class="text-[9.5px] text-slate-200 leading-snug break-keep">
                        ${parts.join(' · ')} 순이며, 주로 <b class="text-amber-300">${primaryDetail}</b> 경향이 두드러집니다.
                    </div>
                `;
            }
        }

        // 라인별 첫 펏 후 남은 거리 + 라인별 거리 미스 & 미스 원인 비중
        const LINE_DEFS = [
            { key: 'SL', label: '슬라이스', badgeCls: 'text-sky-300' },
            { key: 'ST', label: '똑바로',   badgeCls: 'text-emerald-300' },
            { key: 'HK', label: '훅',       badgeCls: 'text-amber-300' }
        ];
        const totalConcedeCnt = LINE_DEFS.reduce((acc, ld) => acc + (statsByLine[ld.key]?.concedeCnt || 0), 0);
        if (remScope) {
            const baseScopeTxt = distLimit < 999 ? `${distLimit}m↓·OK제외` : '실측잔여·OK제외';
            remScope.innerText = `${baseScopeTxt} · OK ${totalConcedeCnt}개`;
        }
        if (remGrid) {
            remGrid.innerHTML = LINE_DEFS.map(ld => {
                const st = statsByLine[ld.key];
                const avgRemTxt = st.remCnt > 0 ? `${(st.remSum / st.remCnt).toFixed(1)}m` : '--m';
                const subInfoTxt = `OK ${st.concedeCnt}개${st.remCnt > 0 ? ` · 1m내${Math.round((st.okCnt / st.remCnt) * 100)}%` : ''}`;
                return `<div class="bg-slate-900/90 border border-slate-700/90 rounded-md px-1.5 py-1.5 flex flex-col items-center justify-center">
                    <span class="text-[8.5px] font-black ${ld.badgeCls}">${ld.label}</span>
                    <span class="text-xs font-black text-white mt-0.5 leading-tight">${avgRemTxt}</span>
                    <span class="text-[7.5px] text-emerald-300/90 font-semibold mt-0.5 leading-none">${subInfoTxt}</span>
                </div>`;
            }).join('');
        }
        if (causeList) {
            const causeLabels = { LINE: '라인/에임', SWING: '스윙/밀당', SPEED: '스피드/거리' };
            causeList.innerHTML = LINE_DEFS.map(ld => {
                const st = statsByLine[ld.key];
                const distMissTot = st.sht + st.lng;
                const shtPct = distMissTot > 0 ? Math.round((st.sht / distMissTot) * 100) : 0;
                const lngPct = distMissTot > 0 ? (100 - shtPct) : 0;
                const distSummary = distMissTot > 0
                    ? `<span class="text-blue-300">짧음 ${shtPct}%</span> · <span class="text-rose-300">길음 ${lngPct}%</span>`
                    : `<span class="text-slate-400">거리미스 없음</span>`;

                const cTot = st.cause.LINE + st.cause.SWING + st.cause.SPEED;
                let causeSummary = `<span class="text-slate-400">원인미기록</span>`;
                if (cTot > 0) {
                    const sortedC = Object.entries(st.cause).sort((a, b) => b[1] - a[1]);
                    causeSummary = sortedC
                        .filter(([, cnt]) => cnt > 0)
                        .slice(0, 2)
                        .map(([k, cnt]) => `${causeLabels[k]} ${Math.round((cnt / cTot) * 100)}%`)
                        .join(' · ');
                }

                return `<div class="bg-slate-900/90 border border-slate-700/90 rounded-md px-2 py-1 flex items-center justify-between gap-1.5 text-[8.5px]">
                    <div class="flex items-center gap-1.5 min-w-0">
                        <span class="font-black ${ld.badgeCls} shrink-0">${ld.label}</span>
                        <span class="font-bold truncate">${distSummary}</span>
                    </div>
                    <span class="text-indigo-200 font-bold shrink-0 text-right">${causeSummary}</span>
                </div>`;
            }).join('');
        }
    };

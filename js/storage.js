    // =========================================================================
    // 📏 실시간 거리 단위 변환 헬퍼 (DB는 항상 미터(m) 저장 · 화면 표시만 m ↔ yd/ft 변환)
    // =========================================================================
    const YARD_PER_METER = 1.0936133;
    const FEET_PER_METER = 3.2808399;

    function isYardMode() {
        return (window.playerUnit || localStorage.getItem('vibe_golf_unit') || 'm') === 'yd';
    }
    function getFieldUnit(upper = false) {
        const u = isYardMode() ? 'yd' : 'm';
        return upper ? u.toUpperCase() : u;
    }
    function getPuttUnit(upper = false) {
        const u = isYardMode() ? 'ft' : 'm';
        return upper ? u.toUpperCase() : u;
    }
    function toDisplayField(mVal, dec = 0) {
        const v = parseFloat(mVal);
        if (isNaN(v)) return 0;
        const conv = isYardMode() ? (v * YARD_PER_METER) : v;
        const mult = Math.pow(10, dec);
        return Math.round(conv * mult) / mult;
    }
    function fromInputField(dispVal, dec = 1) {
        const v = parseFloat(dispVal);
        if (isNaN(v)) return 0;
        const m = isYardMode() ? (v / YARD_PER_METER) : v;
        const mult = Math.pow(10, dec);
        return Math.round(m * mult) / mult;
    }
    function toDisplayPutt(mVal, dec = 1) {
        const v = parseFloat(mVal);
        if (isNaN(v)) return 0;
        const conv = isYardMode() ? (v * FEET_PER_METER) : v;
        const mult = Math.pow(10, dec);
        return Math.round(conv * mult) / mult;
    }
    function fromInputPutt(dispVal, dec = 2) {
        const v = parseFloat(dispVal);
        if (isNaN(v)) return 0;
        const m = isYardMode() ? (v / FEET_PER_METER) : v;
        const mult = Math.pow(10, dec);
        return Math.round(m * mult) / mult;
    }
    function fmtFieldDist(mVal, dec = 0, upper = false) {
        return `${toDisplayField(mVal, dec)}${getFieldUnit(upper)}`;
    }
    function fmtPuttDist(mVal, dec = 1, upper = false) {
        return `${toDisplayPutt(mVal, dec)}${getPuttUnit(upper)}`;
    }

// CHANG Golf Shot Tracker Pro v7.5 — State, Storage, Cloud Metadata, Backup & Course/Club Management
    // =========================================================================
    // ☁️ 클라우드 동기화 & PC 확장 대비 메타데이터 표준 헬퍼 (Offline-First)
    // =========================================================================
    window.APP_USER_ID = localStorage.getItem('vibe_golf_user_id') || 'local';

    function stampCloudMeta(record) {
        if (!record || typeof record !== 'object') return record;
        if (!record.userId) record.userId = window.APP_USER_ID || 'local';
        record.updatedAt = new Date().toISOString();
        record.synced = false;
        if (record.isDeleted === undefined) record.isDeleted = false;
        return record;
    }

    function ensureLocalCloudMetadata() {
        let roundsChanged = false;
        syncLocalDatabase();
        (roundHistoryDatabase || []).forEach(r => {
            if (!r || typeof r !== 'object') return;
            if (!r.userId) { r.userId = window.APP_USER_ID || 'local'; roundsChanged = true; }
            if (!r.updatedAt) { r.updatedAt = r.date ? (r.date + 'T00:00:00.000Z') : new Date().toISOString(); roundsChanged = true; }
            if (r.synced === undefined) { r.synced = false; roundsChanged = true; }
            if (r.isDeleted === undefined) { r.isDeleted = false; roundsChanged = true; }
        });
        if (roundsChanged) {
            localStorage.setItem('vibe_golf_history_db', JSON.stringify(roundHistoryDatabase));
        }

        if (typeof practiceShotsDatabase !== 'undefined' && Array.isArray(practiceShotsDatabase)) {
            let pracChanged = false;
            practiceShotsDatabase.forEach(p => {
                if (!p || typeof p !== 'object') return;
                if (!p.userId) { p.userId = window.APP_USER_ID || 'local'; pracChanged = true; }
                if (!p.updatedAt) { p.updatedAt = p.date ? (p.date + 'T00:00:00.000Z') : new Date().toISOString(); pracChanged = true; }
                if (p.synced === undefined) { p.synced = false; pracChanged = true; }
                if (p.isDeleted === undefined) { p.isDeleted = false; pracChanged = true; }
            });
            if (pracChanged) {
                localStorage.setItem('vibe_golf_practice_shots', JSON.stringify(practiceShotsDatabase));
            }
        }
    }

    let currentHole = 1;
    let scoreBoardData = Array(19).fill(0); 
    let parBoardData = [0, 4, 4, 3, 4, 5, 4, 3, 4, 5, 4, 4, 3, 4, 4, 5, 4, 3, 5]; 
    let holeDistanceCache = Array(19).fill(340);
    let roundHistoryDatabase = [];
    let currentEditingRoundId = null; 

    window.currentRoundHoleShots = {};
    window.currentRoundPins = {};
    window.lastSelectedPin = "중핀";
    window.pendingActionAfterHoleOut = null;
    let myCharts = {}; 
    window.metricSparkData = {}; 
    window.currentOpenTrendId = null; 
    window.currentParDetailOpen = null; 
    window.currentAnalysisRound = null; 

    function getNormalizedDistance(rawDist, club, traj, hIdx, roundObj, shotObj) {
        if (!rawDist || rawDist <= 0 || isPutter(club) || isHoleIn(club) || isConcede(club) || isPenalty(club) || isSpecialTee(club) || traj === 'TP' || traj === 'DF' || traj === 'AP') return rawDist;
        
        let normDist = rawDist;
        let layout = (roundObj.holeLayouts && roundObj.holeLayouts[hIdx]) ? roundObj.holeLayouts[hIdx] : '스트레이트';
        let hasShotElev = !!(shotObj && shotObj.shotElev !== undefined && shotObj.shotElev !== null && shotObj.shotElev !== '' && !isNaN(parseInt(shotObj.shotElev, 10)));
        let elev = hasShotElev
            ? parseInt(shotObj.shotElev, 10)
            : ((roundObj.holeElevations && roundObj.holeElevations[hIdx]) ? parseInt(roundObj.holeElevations[hIdx], 10) : 0);
        let stance = window.playerStance || 'Left';

        // 1. 경사도(고도) 보정: 샷별 개별 고저차(shotElev) 우선 반영, 10m 이상 시 1.15x 체감 계수 일관 적용
        if (elev !== 0) {
            let elevFactor = Math.abs(elev) >= 10 ? 1.15 : 1.0;
            normDist += Math.round(elev * elevFactor);
        }

        // 2. 도그렉 코스 최단거리 보정 (드라이버 기준)
        if (isDriver(club)) {
            let goesLeft = false; let goesRight = false;
            let isSliceFade = ['SL', 'PSL', 'FD', 'PS'].includes(traj);
            let isHookDraw = ['HK', 'PHK', 'DW', 'PL'].includes(traj);
            
            if (stance === 'Right') {
                if (isSliceFade) goesRight = true;
                if (isHookDraw) goesLeft = true;
            } else {
                if (isSliceFade) goesLeft = true;
                if (isHookDraw) goesRight = true;
            }

            if (layout === '좌도그렉' && goesLeft) normDist *= 0.85;
            else if (layout === '우도그렉' && goesRight) normDist *= 0.85;
            else if (layout === '좌도그렉' && goesRight) normDist *= 1.15;
            else if (layout === '우도그렉' && goesLeft) normDist *= 1.15;
        }

        // 3. 구질(스핀) 보정: 스트레이트 기준 잠재 비거리
        if (traj === 'SL' || traj === 'PSL') normDist *= 1.10;
        else if (traj === 'FD') normDist *= 1.05;
        else if (traj === 'DW') normDist *= 0.95;
        else if (traj === 'HK' || traj === 'PHK') normDist *= 0.90;

        // 4. 샷별 바람 방향 보정 (라운드 바람 세기와 연동)
        const wDir = shotObj && shotObj.windDir ? shotObj.windDir : '무';
        if (wDir && wDir !== '무') {
            const rWind = (roundObj && roundObj.wind) ? roundObj.wind : '중간';
            const windScaleMap = { '강함': 1.0, '중간': 0.65, '약함': 0.35, '없음': 0.50 };
            const wScale = windScaleMap[rWind] !== undefined ? windScaleMap[rWind] : 0.65;
            if (wDir === '앞') normDist *= (1 + 0.12 * wScale);
            else if (wDir === '뒤') normDist *= (1 - 0.10 * wScale);
            else if (wDir === '슬라이스' || wDir === '훅') normDist *= (1 + 0.03 * wScale);
        }

        return normDist;
    }

    const categorizeClub = (clubName) => {
        if (!clubName) return 'Unknown';
        let upper = String(clubName).trim().toUpperCase();
        // 특수 마커(홀인, 컨시드, 페널티, 특설티)는 클럽 집계에서 완전히 제외
        if (isHoleIn(upper) || isConcede(upper) || isPenalty(upper) || isSpecialTee(upper)) return 'System';
        if (isDriver(upper) || upper === '1W' || upper.includes('드라이버')) return 'Driver';
        if (isPutter(upper) || upper === 'PUTTER' || upper.includes('퍼터')) return 'Putter';
        // 웨지(PW, AW, SW 등 W가 포함된 클럽)를 우드보다 먼저 판별
        if (
            /^(P|A|S|G|L|PW|AW|SW|GW|LW|UW)$/.test(upper) ||
            /^(4[6-9]|5[0-9]|6[0-4])(°|도|W)?$/.test(upper) ||
            upper.includes('웨지') || upper.includes('WEDGE') || upper.includes('샌드') || upper.includes('어프로치')
        ) return 'Wedge';
        // 우드 / 유틸리티(하이브리드) / 롱아이언(1I~4I)
        if (
            /^[2-9]W$/.test(upper) ||
            /^[1-9]?[UH][0-9]?$/.test(upper) ||
            /^[1-4]I$/.test(upper) ||
            upper.includes('우드') || upper.includes('WOOD') ||
            upper.includes('유틸') || upper.includes('하이브리드') || upper.includes('HYBRID') || upper.includes('UTIL') ||
            upper.includes('2번') || upper.includes('3번') || upper.includes('4번')
        ) return 'WoodLong';
        // 미들/숏아이언(5I~9I)
        if (
            /^[5-9]I$/.test(upper) ||
            upper.includes('5번') || upper.includes('6번') || upper.includes('7번') || upper.includes('8번') || upper.includes('9번') ||
            upper.includes('아이언') || upper.includes('IRON')
        ) return 'MidShort';
        return 'Unknown';
    };

// 마이클럽 기본 세팅 (처음 접속 시 제공되는 영문 약어 및 맞춤 거리 기본값)
    let myClubs = JSON.parse(localStorage.getItem('vibe_golf_my_clubs')) || [
      { id: 1, name: 'DR', distance: 220 }, { id: 2, name: '3W', distance: 200 },
      { id: 3, name: '3I', distance: 185 }, { id: 4, name: '4I', distance: 175 }, { id: 5, name: '5I', distance: 165 },
      { id: 6, name: '6I', distance: 155 }, { id: 7, name: '7I', distance: 145 }, { id: 8, name: '8I', distance: 135 },
      { id: 9, name: '9I', distance: 125 }, { id: 10, name: 'PW', distance: 110 }, { id: 11, name: 'AW', distance: 100 },
      { id: 12, name: 'SW', distance: 90 }, { id: 13, name: 'PT', distance: 10 }
    ];

    // 🔥 2. 판별 함수 호환성 강화 (영문 약어 기준)
    const isDriver = (c) => c === 'DR';
    const isPutter = (c) => c === 'PT';
    const isPenalty = (c) => c === 'PEN';
    const isSpecialTee = (c) => c === 'S.T';
    const isHoleIn = (c) => c === 'HOLE';
    const isConcede = (c) => c === 'OK';

    const isGreen = (l) => l === 'GR';
    const isFWBunker = (l) => l === 'FWB';
    const isGRBunker = (l) => l === 'GRB';
    const isBunker = (l) => l === 'FWB' || l === 'GRB';
    const isFairway = (l) => l === 'FW';
    const isRough = (l) => l === 'RH';
    const isTee = (l) => l === 'TEE';
    const isTrouble = (l) => l === 'TR' || l === '트러블';

    const isSlice = (t) => t === "SL" || t === "PSL" || t === "PS"; 
    const isHook = (t) => t === "HK" || t === "PHK" || t === "PL";  
    const isFade = (t) => t === "FD";
    const isDraw = (t) => t === "DW"; 
    const isStraight = (t) => t === "ST" || t === "TP";

    const formatTraj = (t) => {
        if(!t || t === '-') return '-';
        if(t.includes('/')) {
            let [dir, slope] = t.split('/');
            let dirHtml = dir === 'ST' ? '<span class="text-slate-300">ST</span>' : (dir === 'SL' ? '<span class="text-red-400 font-bold">SL</span>' : '<span class="text-blue-400 font-bold">HK</span>');
            let slopeHtml = slope === 'FL' ? '<span class="text-slate-300">FL</span>' : (slope === 'UP' ? '<span class="text-red-400">UP</span>' : '<span class="text-blue-400">DN</span>');
            return `${dirHtml}<span class="text-[8px]">/${slopeHtml}</span>`;
        }
        if(isStraight(t)) return `<span class="text-slate-300">${t}</span>`;
        if(isSlice(t)) return `<span class="text-red-400 font-bold">${t}</span>`;
        if(isHook(t)) return `<span class="text-blue-400 font-bold">${t}</span>`;
        if(isFade(t)) return `<span class="text-amber-400">${t}</span>`;
        if(isDraw(t)) return `<span class="text-blue-300">${t}</span>`;
        if(t === 'DF') return `<span class="text-orange-600 font-bold">${t}</span>`;
        if(t === 'AP') return `<span class="text-emerald-500 font-bold">${t}</span>`;
        return t;
    };
    
    const formatLie = (l) => {
        if(!l || l === '-') return '-';
        if(isFairway(l)) return '<span class="text-emerald-400 font-bold">FW</span>';
        if(isRough(l) || l.includes('러프') || l.toUpperCase().includes('ROUGH')) return '<span class="text-amber-500 font-bold">RH</span>';
        if(isBunker(l)) return '<span class="text-amber-500 font-bold">BK</span>';
        if(isTrouble(l)) return '<span class="text-rose-500 font-black">TR</span>';
        if(l.includes('해저드') || l.includes('OB') || l.includes('페널티')) return `<span class="text-red-500 font-black">${l.includes('OB')?'OB':'HZ'}</span>`;
        if(isGreen(l)) return 'GR';
        if(l === '티박스' || isTee(l)) return '<span class="text-slate-400 font-bold">TEE</span>';
        return l;
    };

     const formatScoreRelative = (s, p) => {
        let diff = s - p;
        let txt = diff > 0 ? `+${diff}` : (diff === 0 ? 'E' : diff);
        if(diff < 0) return `<span class="text-blue-400 font-bold">${txt}</span>`;
        if(diff === 0) return `<span class="text-white">${txt}</span>`;
        if(diff === 1) return `<span class="text-amber-400">${txt}</span>`;
        return `<span class="text-red-400 font-bold">${txt}</span>`;
    };



    let customGolfCourseMap = JSON.parse(localStorage.getItem('vibe_golf_courses_v2'));
    if(!customGolfCourseMap) {
      customGolfCourseMap = defaultGolfCourseMap; localStorage.setItem('vibe_golf_courses_v2', JSON.stringify(customGolfCourseMap));
    }

    for(let i=1; i<=18; i++) {
      if(parBoardData[i] === 3) holeDistanceCache[i] = 140; else if(parBoardData[i] === 5) holeDistanceCache[i] = 480; else holeDistanceCache[i] = 340;
    }

    function syncLocalDatabase() { const dbRaw = localStorage.getItem('vibe_golf_history_db'); roundHistoryDatabase = dbRaw ? JSON.parse(dbRaw) : []; }


    window.openSettingModal = function(modalId) {
        if (modalId === 'modal-backup' && window.renderBackupRoundSelector) renderBackupRoundSelector();
        if (modalId === 'modal-course-json' && window.updateCourseBackupSummary) updateCourseBackupSummary();
        document.getElementById(modalId).classList.remove('hidden');
    };
    window.closeSettingModal = function(modalId) { document.getElementById(modalId).classList.add('hidden'); if(modalId === 'modal-club') { saveMyClubs(); } };

    let yardageNotesMap = JSON.parse(localStorage.getItem('vibe_golf_yardage_notes') || '{}');

    window.backupSelectedRoundIds = new Set();

    window.renderBackupRoundSelector = function() {
        syncLocalDatabase();
        const listEl = document.getElementById('backup-round-list');
        if (!listEl) return;
        const sorted = [...roundHistoryDatabase].sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));
        window.backupSelectedRoundIds = new Set(sorted.map(r => r.id));

        if (sorted.length === 0) {
            listEl.innerHTML = `<div class="p-4 text-center text-[10px] text-gray-400 font-bold">저장된 라운드 기록이 없습니다.</div>`;
            updateBackupSelectedSummary();
            return;
        }

        listEl.innerHTML = sorted.map(r => {
            const safeId = String(r.id).replace(/'/g, "\\'");
            const subTxt = (r.courseFront && r.courseBack) ? `(${r.courseFront}/${r.courseBack})` : '';
            return `<label class="flex items-center justify-between px-2.5 py-1.5 hover:bg-emerald-50/60 cursor-pointer gap-2">
                <div class="flex items-center gap-2 min-w-0">
                    <input type="checkbox" class="backup-round-chk rounded text-emerald-600 focus:ring-0 shrink-0" value="${safeId}" checked onchange="toggleBackupRoundId('${safeId}', this.checked)">
                    <span class="text-[9.5px] font-bold text-slate-400 shrink-0">${r.date || '--'}</span>
                    <span class="font-bold text-slate-700 truncate">${r.courseName || '구장'} <span class="text-[9px] font-normal text-slate-400">${subTxt}</span></span>
                </div>
                <span class="font-black text-emerald-600 shrink-0 text-[10.5px]">${r.totalScore || 0}타</span>
            </label>`;
        }).join('');
        updateBackupSelectedSummary();
    };

    window.toggleBackupRoundId = function(id, checked) {
        if (checked) window.backupSelectedRoundIds.add(id);
        else window.backupSelectedRoundIds.delete(id);
        updateBackupSelectedSummary();
    };

    window.selectBackupRounds = function(mode) {
        syncLocalDatabase();
        const sorted = [...roundHistoryDatabase].sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));
        const curYear = new Date().getFullYear().toString();
        let targetIds = [];
        if (mode === 'ALL') targetIds = sorted.map(r => r.id);
        else if (mode === 'NONE') targetIds = [];
        else if (mode === 'LAST5') targetIds = sorted.slice(0, 5).map(r => r.id);
        else if (mode === 'LAST1') targetIds = sorted.slice(0, 1).map(r => r.id);
        else if (mode === 'THIS_YEAR') targetIds = sorted.filter(r => r.date && r.date.startsWith(curYear)).map(r => r.id);

        window.backupSelectedRoundIds = new Set(targetIds);
        document.querySelectorAll('.backup-round-chk').forEach(chk => {
            chk.checked = window.backupSelectedRoundIds.has(chk.value);
        });
        updateBackupSelectedSummary();
    };

    function buildSelectedBackupString() {
        syncLocalDatabase();
        const selectedRounds = roundHistoryDatabase.filter(r => window.backupSelectedRoundIds.has(r.id));
        const includeNotes = document.getElementById('backup-include-notes') ? document.getElementById('backup-include-notes').checked : true;
        const includeExtra = document.getElementById('backup-include-extra') ? document.getElementById('backup-include-extra').checked : true;
        const minify = document.getElementById('backup-minify-json') ? document.getElementById('backup-minify-json').checked : true;

        let filteredNotes = null;
        if (includeNotes && yardageNotesMap && Object.keys(yardageNotesMap).length > 0) {
            if (selectedRounds.length === roundHistoryDatabase.length) {
                filteredNotes = yardageNotesMap;
            } else {
                const courseSet = new Set(selectedRounds.map(r => r.courseName));
                const partial = {};
                Object.entries(yardageNotesMap).forEach(([k, v]) => {
                    const cName = k.split('::')[0];
                    if (courseSet.has(cName)) partial[k] = v;
                });
                if (Object.keys(partial).length > 0) filteredNotes = partial;
            }
        }

        const pracList = (includeExtra && typeof practiceShotsDatabase !== 'undefined' && Array.isArray(practiceShotsDatabase)) ? practiceShotsDatabase : [];
        const clubList = (includeExtra && Array.isArray(myClubs)) ? myClubs : null;
        const missionObj = (includeExtra && typeof missionProgressMap !== 'undefined' && missionProgressMap && Object.keys(missionProgressMap).length > 0) ? missionProgressMap : null;
        const playerSettingsObj = includeExtra ? {
            stance: window.playerStance || 'Left',
            unit: window.playerUnit || 'm',
            defaultTee: window.playerDefaultTee || 'White'
        } : null;

        const hasExtra = !!(includeExtra && (pracList.length > 0 || (clubList && clubList.length > 0) || missionObj));
        const useObjectWrapper = !!(filteredNotes || hasExtra);

        let payload;
        if (useObjectWrapper) {
            payload = {
                version: '8.0',
                exportedAt: new Date().toISOString(),
                rounds: selectedRounds
            };
            if (filteredNotes) payload.yardageNotes = filteredNotes;
            if (includeExtra) {
                payload.practiceShots = pracList;
                if (clubList) payload.myClubs = clubList;
                if (missionObj) payload.missionProgress = missionObj;
                if (playerSettingsObj) payload.playerSettings = playerSettingsObj;
            }
        } else {
            payload = selectedRounds;
        }

        let jsonStr = '';
        if (minify) {
            if (Array.isArray(payload)) {
                jsonStr = '[\n' + payload.map(r => JSON.stringify(r)).join(',\n') + '\n]';
            } else {
                const parts = [
                    `"version":${JSON.stringify(payload.version)}`,
                    `"exportedAt":${JSON.stringify(payload.exportedAt)}`,
                    `"rounds":[\n` + payload.rounds.map(r => JSON.stringify(r)).join(',\n') + '\n]'
                ];
                if (payload.yardageNotes) parts.push(`"yardageNotes":${JSON.stringify(payload.yardageNotes)}`);
                if (payload.practiceShots) parts.push(`"practiceShots":[\n` + payload.practiceShots.map(p => JSON.stringify(p)).join(',\n') + '\n]');
                if (payload.myClubs) parts.push(`"myClubs":${JSON.stringify(payload.myClubs)}`);
                if (payload.missionProgress) parts.push(`"missionProgress":${JSON.stringify(payload.missionProgress)}`);
                if (payload.playerSettings) parts.push(`"playerSettings":${JSON.stringify(payload.playerSettings)}`);
                jsonStr = '{\n' + parts.join(',\n') + '\n}';
            }
        } else {
            jsonStr = JSON.stringify(payload, null, 2);
        }
        return {
            jsonStr,
            count: selectedRounds.length,
            hasNotes: !!filteredNotes,
            pracCount: pracList.length,
            hasExtra
        };
    }

    function setInlineBackupStatus(elId, msg, isWarn = false) {
        const el = document.getElementById(elId);
        if (!el) return;
        el.classList.remove('hidden');
        el.className = isWarn
            ? 'text-[9.5px] font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 break-keep'
            : 'text-[9.5px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5 break-keep';
        el.innerHTML = msg;
    }

    function triggerSafeTextFileDownload(fileName, textContent) {
        // 저장 전 JSON 무결성 자체 검증
        JSON.parse(textContent);
        const blob = new Blob([textContent], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.style.display = 'none';
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        // 모바일 브라우저 다운로드 스트림이 완전히 끝날 때까지 60초간 Blob URL 유지 (blocking alert 금지)
        setTimeout(() => {
            if (a.parentNode) document.body.removeChild(a);
            URL.revokeObjectURL(url);
        }, 60000);
        return (blob.size / 1024).toFixed(1);
    }

    function safeCopyTextToClipboard(text, targetTextareaEl, onDone) {
        if (targetTextareaEl) targetTextareaEl.value = text;
        const fallbackCopy = () => {
            const tmp = document.createElement('textarea');
            tmp.value = text;
            tmp.setAttribute('readonly', '');
            tmp.style.position = 'fixed';
            tmp.style.top = '0';
            tmp.style.left = '-9999px';
            document.body.appendChild(tmp);
            tmp.focus();
            tmp.setSelectionRange(0, text.length);
            let ok = false;
            try { ok = document.execCommand('copy'); } catch(e) { ok = false; }
            document.body.removeChild(tmp);
            onDone(ok, true);
        };
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text)
                .then(() => onDone(true, false))
                .catch(fallbackCopy);
        } else {
            fallbackCopy();
        }
    }

    window.updateBackupSelectedSummary = function() {
        const badge = document.getElementById('backup-selected-summary');
        if (!badge) return;
        syncLocalDatabase();
        const total = roundHistoryDatabase.length;
        const { jsonStr, count, pracCount } = buildSelectedBackupString();
        const kb = (new Blob([jsonStr]).size / 1024).toFixed(1);
        const pracTxt = pracCount > 0 ? ` + 연습${pracCount}` : '';
        badge.innerText = `${count}/${total}경기${pracTxt} · ${kb}KB`;
    };

    window.downloadBackupFile = function() {
        const { jsonStr, count, hasNotes, pracCount, hasExtra } = buildSelectedBackupString();
        if (count === 0 && !hasExtra) return alert("백업할 라운드 또는 연습 데이터를 선택하세요.");

        const today = new Date().toISOString().slice(0, 10).replace(/-/g, '');
        const fileName = `golf_backup_${today}_${count}R${pracCount > 0 ? '_' + pracCount + 'P' : ''}.txt`;
        try {
            const kb = triggerSafeTextFileDownload(fileName, jsonStr);
            const extraTxt = hasExtra ? ` + 연습(${pracCount})·클럽·미션` : '';
            setInlineBackupStatus('score-backup-status', `✅ <b>${fileName}</b> 저장 요청 완료 (${count}경기${extraTxt}${hasNotes ? ' + 야디지북' : ''} · ${kb}KB · ${jsonStr.length.toLocaleString()}자)<br><span class="text-[8.5px] text-emerald-700 font-semibold">다운로드 폴더에서 확인 후 '📁 파일 선택'으로 복원하세요.</span>`);
        } catch(e) {
            setInlineBackupStatus('score-backup-status', `❌ 파일 생성 오류: ${e.message}`, true);
        }
    };

    window.shareBackupFile = async function() {
        const { jsonStr, count, hasExtra } = buildSelectedBackupString();
        if (count === 0 && !hasExtra) return alert("공유할 라운드 또는 연습 데이터를 선택하세요.");
        const today = new Date().toISOString().slice(0, 10).replace(/-/g, '');
        const fileName = `golf_backup_${today}_${count}R.txt`;
        try {
            const file = new File([jsonStr], fileName, { type: 'text/plain' });
            if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
                await navigator.share({ title: '골프 스코어 백업', files: [file] });
                setInlineBackupStatus('score-backup-status', `✅ <b>${fileName}</b> 공유 완료 (${count}경기 · ${jsonStr.length.toLocaleString()}자)`);
                return;
            }
        } catch(e) {
            if (e && e.name === 'AbortError') return;
        }
        downloadBackupFile();
    };

    window.copyBackupToClipboard = function() {
        const { jsonStr, count } = buildSelectedBackupString();
        if (count === 0) return alert("복사할 라운드를 1개 이상 선택하세요.");
        const ioArea = document.getElementById('data-io-area');
        safeCopyTextToClipboard(jsonStr, ioArea, (ok) => {
            const kb = (new Blob([jsonStr]).size / 1024).toFixed(1);
            const warnLong = jsonStr.length > 1200 ? '<br><span class="text-amber-700">⚠️ 모바일 클립보드는 긴 텍스트가 잘릴 수 있으니 파일(.txt) 저장을 권장합니다.</span>' : '';
            setInlineBackupStatus('score-backup-status', `${ok ? '📋 클립보드 복사 완료' : '📝 아래 칸에 출력 완료'} (${count}경기 · ${kb}KB · ${jsonStr.length.toLocaleString()}자)${warnLong}`, jsonStr.length > 1200);
        });
    };

    window.exportData = function() {
        const { jsonStr, count, hasNotes } = buildSelectedBackupString();
        if (count === 0) return alert("내보낼 라운드를 1개 이상 선택하세요.");
        document.getElementById('data-io-area').value = jsonStr;
        const kb = (new Blob([jsonStr]).size / 1024).toFixed(1);
        alert(`선택한 ${count}경기 데이터(${kb}KB${hasNotes ? ', 야디지북 포함' : ''})가 텍스트 영역에 출력되었습니다.\n용량이 클 경우 위의 '텍스트 파일(.txt)로 저장'을 이용하시면 잘림 없이 안전하게 보관됩니다.`);
    };

    function parseAndMergeBackupText(rawText) {
        let val = (rawText || '').trim();
        if (!val) return alert("복원할 JSON 데이터가 비어 있습니다.");
        val = val.replace(/^```(?:json|txt)?\s*/i, '').replace(/\s*```$/i, '').trim();

        try {
            const parsed = JSON.parse(val);
            let incomingRounds = null;
            let incomingNotes = null;
            let incomingPractice = null;
            let incomingClubs = null;
            let incomingMissions = null;
            let incomingSettings = null;

            if (Array.isArray(parsed)) {
                incomingRounds = parsed;
            } else if (parsed && typeof parsed === 'object') {
                if (Array.isArray(parsed.rounds)) incomingRounds = parsed.rounds;
                if (parsed.yardageNotes && typeof parsed.yardageNotes === 'object') incomingNotes = parsed.yardageNotes;
                if (Array.isArray(parsed.practiceShots)) incomingPractice = parsed.practiceShots;
                if (Array.isArray(parsed.myClubs)) incomingClubs = parsed.myClubs;
                if (parsed.missionProgress && typeof parsed.missionProgress === 'object') incomingMissions = parsed.missionProgress;
                if (parsed.playerSettings && typeof parsed.playerSettings === 'object') incomingSettings = parsed.playerSettings;
            }

            if (incomingRounds || incomingPractice || incomingClubs || incomingMissions) {
                syncLocalDatabase();
                const roundsArr = incomingRounds || [];
                const currentMap = new Map(roundHistoryDatabase.map(r => [r.id, r]));
                let newCnt = 0, updCnt = 0;
                roundsArr.forEach(r => {
                    if (!r || !r.id) return;
                    if (currentMap.has(r.id)) updCnt++;
                    else newCnt++;
                });

                const summaryLines = [];
                if (roundsArr.length > 0) summaryLines.push(`- 라운드: ${roundsArr.length}경기 (신규 ${newCnt} / 갱신 ${updCnt})`);
                if (incomingPractice && incomingPractice.length > 0) summaryLines.push(`- 연습데이터: ${incomingPractice.length}샷`);
                if (incomingClubs && incomingClubs.length > 0) summaryLines.push(`- 클럽 세팅: ${incomingClubs.length}개`);
                if (incomingMissions && Object.keys(incomingMissions).length > 0) summaryLines.push(`- 미션 기록: ${Object.keys(incomingMissions).length}건`);
                if (incomingNotes && Object.keys(incomingNotes).length > 0) summaryLines.push(`- 야디지북 메모: ${Object.keys(incomingNotes).length}개`);

                if (confirm(`📦 통합 백업 복원 확인\n${summaryLines.join('\n')}\n\n기존 데이터와 병합 복원할까요?`)) {
                    if (roundsArr.length > 0) {
                        roundsArr.forEach(r => { if (r && r.id) currentMap.set(r.id, r); });
                        roundHistoryDatabase = Array.from(currentMap.values());
                        localStorage.setItem('vibe_golf_history_db', JSON.stringify(roundHistoryDatabase));
                    }
                    if (incomingNotes) {
                        yardageNotesMap = { ...yardageNotesMap, ...incomingNotes };
                        localStorage.setItem('vibe_golf_yardage_notes', JSON.stringify(yardageNotesMap));
                    }
                    if (incomingPractice && typeof practiceShotsDatabase !== 'undefined') {
                        const pMap = new Map((practiceShotsDatabase || []).map(p => [p.id, p]));
                        incomingPractice.forEach(p => { if (p && p.id) pMap.set(p.id, p); });
                        practiceShotsDatabase = Array.from(pMap.values());
                        localStorage.setItem('vibe_golf_practice_shots', JSON.stringify(practiceShotsDatabase));
                    }
                    if (incomingClubs && incomingClubs.length > 0) {
                        myClubs = incomingClubs;
                        localStorage.setItem('vibe_golf_my_clubs', JSON.stringify(myClubs));
                    }
                    if (incomingMissions && typeof missionProgressMap !== 'undefined') {
                        Object.entries(incomingMissions).forEach(([k, v]) => {
                            const cur = missionProgressMap[k];
                            if (!cur || (v && (v.completed || (v.count || 0) > (cur.count || 0)))) {
                                missionProgressMap[k] = v;
                            }
                        });
                        localStorage.setItem('vibe_golf_mission_progress', JSON.stringify(missionProgressMap));
                    }
                    if (incomingSettings) {
                        if (incomingSettings.stance) localStorage.setItem('vibe_golf_stance', incomingSettings.stance);
                        if (incomingSettings.unit) localStorage.setItem('vibe_golf_unit', incomingSettings.unit);
                        if (incomingSettings.defaultTee) localStorage.setItem('vibe_golf_default_tee', incomingSettings.defaultTee);
                    }
                    alert(`✅ 통합 데이터 복원이 완료되었습니다!`);
                    location.reload();
                }
            } else {
                alert("올바른 형태의 JSON 데이터가 아닙니다. (배열 또는 백업 형식 필요)");
            }
        } catch(e) {
            const tail = val.slice(-30);
            const looksCut = !val.endsWith('}') && !val.endsWith(']');
            const hint = looksCut
                ? `데이터가 중간에 잘린 것으로 보입니다! (현재 ${val.length.toLocaleString()}자, 끝부분: "...${tail}")\n클립보드 복사 대신 '📥 파일(.txt)로 저장' 후 '📁 파일 선택'으로 복원해 주세요.`
                : `파일 형식이 올바르지 않습니다. (${e.message})`;
            alert("데이터 파싱 오류: " + hint);
        }
    }

    window.handleBackupFileImport = function(inputEl) {
        const file = inputEl && inputEl.files && inputEl.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = function(e) {
            const text = e.target.result || '';
            inputEl.value = '';
            parseAndMergeBackupText(text);
        };
        reader.onerror = function() {
            inputEl.value = '';
            alert("파일을 읽는 중 오류가 발생했습니다.");
        };
        reader.readAsText(file, 'utf-8');
    };

    window.importData = function() {
        const val = document.getElementById('data-io-area').value;
        parseAndMergeBackupText(val);
    };

    // 코스 정보 수정 시 기존 라운드 기록에 선택 일괄 동기화 (샷 기록·스코어 보존)
    function syncCourseUpdatesToPastRounds(updates) {
        if (!updates || updates.length === 0) return 0;
        syncLocalDatabase();
        if (!roundHistoryDatabase || roundHistoryDatabase.length === 0) return 0;

        const matchedMap = new Map();
        roundHistoryDatabase.forEach((round, rIdx) => {
            updates.forEach(u => {
                if (!u || !u.courseName || !u.subCourse) return;
                if (round.courseName !== u.courseName) return;
                const matchFront = round.courseFront === u.subCourse.name;
                const matchBack = round.courseBack === u.subCourse.name;
                if (matchFront || matchBack) {
                    if (!matchedMap.has(rIdx)) matchedMap.set(rIdx, []);
                    if (matchFront) matchedMap.get(rIdx).push({ offset: 0, sub: u.subCourse });
                    if (matchBack) matchedMap.get(rIdx).push({ offset: 9, sub: u.subCourse });
                }
            });
        });

        if (matchedMap.size === 0) return 0;

        const msg = `이 코스 정보와 연결된 과거 라운드 ${matchedMap.size}건이 있습니다.\n변경된 코스 정보(파·거리·레이아웃·경사도·그린종류·그린난이도)를 기존 라운드에도 일괄 반영할까요?\n\n* 이미 입력된 샷 기록과 스코어는 그대로 유지됩니다.`;
        if (!confirm(msg)) return 0;

        matchedMap.forEach((halves, rIdx) => {
            const round = roundHistoryDatabase[rIdx];
            if (!Array.isArray(round.pars) || round.pars.length < 19) round.pars = [0, 4,4,3,4,5,4,3,4,5, 4,4,3,4,4,5,4,3,5];
            if (!Array.isArray(round.holeDistances) || round.holeDistances.length < 19) round.holeDistances = Array(19).fill(340);
            if (!round.holeLayouts || typeof round.holeLayouts !== 'object') round.holeLayouts = {};
            if (!round.holeElevations || typeof round.holeElevations !== 'object') round.holeElevations = {};
            if (!round.holeGreenTypes || typeof round.holeGreenTypes !== 'object') round.holeGreenTypes = {};
            if (!round.holeGreenDiffs || typeof round.holeGreenDiffs !== 'object') round.holeGreenDiffs = {};

            halves.forEach(({ offset, sub }) => {
                for (let i = 0; i < 9; i++) {
                    const h = offset + i + 1;
                    if (sub.pars && sub.pars[i] !== undefined) {
                        round.pars[h] = parseInt(sub.pars[i], 10) || round.pars[h] || 4;
                    }
                    if (sub.layouts && sub.layouts[i]) {
                        round.holeLayouts[h] = sub.layouts[i];
                    }
                    if (sub.elevations && sub.elevations[i] !== undefined) {
                        round.holeElevations[h] = parseInt(sub.elevations[i], 10) || 0;
                    }
                    if (sub.greenDiffs && sub.greenDiffs[i]) {
                        round.holeGreenDiffs[h] = sub.greenDiffs[i];
                    } else if (!round.holeGreenDiffs[h]) {
                        round.holeGreenDiffs[h] = '보통';
                    }

                    const gType = (sub.greenTypes && sub.greenTypes[i]) ? sub.greenTypes[i] : '원';
                    if (gType === '원') {
                        round.holeGreenTypes[h] = '원그린';
                    } else {
                        if (round.holeGreenTypes[h] !== '좌그린' && round.holeGreenTypes[h] !== '우그린') {
                            round.holeGreenTypes[h] = '좌그린';
                        }
                    }

                    if (sub.distances && sub.distances[i] !== undefined) {
                        const rawD = String(sub.distances[i]);
                        let parsedDist = 0;
                        if (rawD.includes('/') && gType !== '원') {
                            const parts = rawD.split('/');
                            parsedDist = (round.holeGreenTypes[h] === '우그린')
                                ? (parseFloat(parts[1]) || parseFloat(parts[0]) || 0)
                                : (parseFloat(parts[0]) || 0);
                        } else {
                            parsedDist = parseFloat(rawD.split('/')[0]) || 0;
                        }
                        if (parsedDist > 0) round.holeDistances[h] = parsedDist;
                    }
                }
            });

            let newTotalDist = 0;
            for (let h = 1; h <= 18; h++) newTotalDist += (parseFloat(round.holeDistances[h]) || 0);
            if (newTotalDist > 0) round.totalDistance = Math.round(newTotalDist);
        });

        localStorage.setItem('vibe_golf_history_db', JSON.stringify(roundHistoryDatabase));

        // 현재 열려있는 화면(히스토리·경기분석) 즉시 동기화
        buildRoundHistoryListView();
        if (window.currentAnalysisRound) {
            const refreshed = roundHistoryDatabase.find(r => r.id === window.currentAnalysisRound.id);
            if (refreshed) {
                window.currentAnalysisRound = refreshed;
                if (!document.getElementById('tab-analysis').classList.contains('hidden')) {
                    loadTargetRoundAnalysisData();
                }
            }
        }
        return matchedMap.size;
    }

    function formatCourseMapSafeJson(courseMap) {
        const map = courseMap || {};
        const regionEntries = Object.keys(map).filter(reg => Array.isArray(map[reg]) && map[reg].length > 0);
        if (regionEntries.length === 0) return '{}';
        const regionBlocks = regionEntries.map(reg => {
            const clubLines = map[reg].map(club => {
                if (!club || !Array.isArray(club.courses)) return '    ' + JSON.stringify(club);
                const subLines = club.courses.map(sub => '      ' + JSON.stringify(sub)).join(',\n');
                return `    {\n      "name":${JSON.stringify(club.name)},\n      "courses":[\n${subLines}\n      ]\n    }`;
            }).join(',\n');
            return `  ${JSON.stringify(reg)}: [\n${clubLines}\n  ]`;
        });
        return '{\n' + regionBlocks.join(',\n') + '\n}';
    }

    function getCourseBackupStats() {
        let clubCount = 0;
        let subCourseCount = 0;
        if (customGolfCourseMap && typeof customGolfCourseMap === 'object') {
            Object.values(customGolfCourseMap).forEach(list => {
                if (!Array.isArray(list)) return;
                clubCount += list.length;
                list.forEach(c => {
                    if (c && Array.isArray(c.courses)) subCourseCount += c.courses.length;
                });
            });
        }
        const jsonStr = formatCourseMapSafeJson(customGolfCourseMap);
        const kb = (new Blob([jsonStr]).size / 1024).toFixed(1);
        return { clubCount, subCourseCount, jsonStr, kb };
    }

    window.updateCourseBackupSummary = function() {
        const badge = document.getElementById('course-backup-summary');
        if (!badge) return;
        const { clubCount, subCourseCount, kb } = getCourseBackupStats();
        badge.innerText = `${clubCount}구장 · ${subCourseCount}코스 · ${kb}KB`;
        const statusEl = document.getElementById('course-backup-status');
        if (statusEl) statusEl.classList.add('hidden');
        const splitPanel = document.getElementById('course-split-copy-panel');
        if (splitPanel && !splitPanel.classList.contains('hidden')) renderCourseSplitCopyButtons();
    };

    window.downloadCourseBackupFile = function() {
        const { clubCount, subCourseCount, jsonStr } = getCourseBackupStats();
        if (clubCount === 0) return alert("저장할 골프장 데이터가 없습니다.");

        const today = new Date().toISOString().slice(0, 10).replace(/-/g, '');
        const fileName = `golf_courses_backup_${today}_${clubCount}clubs.txt`;
        try {
            const kb = triggerSafeTextFileDownload(fileName, jsonStr);
            setInlineBackupStatus('course-backup-status', `✅ <b>${fileName}</b> 저장 요청 완료 (${clubCount}구장 · ${subCourseCount}코스 · ${kb}KB · ${jsonStr.length.toLocaleString()}자)<br><span class="text-[8.5px] text-emerald-700 font-semibold">다운로드된 파일을 아래 '📁 백업 파일 선택'으로 바로 복원할 수 있습니다.</span>`);
        } catch(e) {
            setInlineBackupStatus('course-backup-status', `❌ 파일 생성 오류: ${e.message}`, true);
        }
    };

    window.shareCourseBackupFile = async function() {
        const { clubCount, subCourseCount, jsonStr } = getCourseBackupStats();
        if (clubCount === 0) return alert("공유할 골프장 데이터가 없습니다.");
        const today = new Date().toISOString().slice(0, 10).replace(/-/g, '');
        const fileName = `golf_courses_backup_${today}_${clubCount}clubs.txt`;
        try {
            const file = new File([jsonStr], fileName, { type: 'text/plain' });
            if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
                await navigator.share({ title: '골프장 코스 전체 백업', files: [file] });
                setInlineBackupStatus('course-backup-status', `✅ <b>${fileName}</b> 공유 완료 (${clubCount}구장 · ${subCourseCount}코스)`);
                return;
            }
        } catch(e) {
            if (e && e.name === 'AbortError') return;
        }
        downloadCourseBackupFile();
    };

    window.copyCourseBackupToClipboard = function() {
        const { clubCount, subCourseCount, jsonStr, kb } = getCourseBackupStats();
        if (clubCount === 0) return alert("복사할 골프장 데이터가 없습니다.");
        const area = document.getElementById('course-json-area');
        safeCopyTextToClipboard(jsonStr, area, (ok) => {
            const isBig = jsonStr.length > 1200;
            const warnTxt = isBig ? '<br><span class="text-amber-700">⚠️ 모바일 클립보드는 1,400자 이상이 잘릴 수 있습니다. 위의 <b>파일(.txt) 저장</b>이나 <b>구장별 분할 복사</b>를 권장합니다.</span>' : '';
            setInlineBackupStatus('course-backup-status', `${ok ? '📋 전체 복사 완료' : '📝 아래 칸에 출력 완료'} (${clubCount}구장 · ${subCourseCount}코스 · ${kb}KB · ${jsonStr.length.toLocaleString()}자)${warnTxt}`, isBig);
        });
    };

    window.courseSplitChunks = [];

    window.toggleCourseSplitCopyPanel = function() {
        const panel = document.getElementById('course-split-copy-panel');
        if (!panel) return;
        panel.classList.toggle('hidden');
        if (!panel.classList.contains('hidden')) renderCourseSplitCopyButtons();
    };

    function renderCourseSplitCopyButtons() {
        const listEl = document.getElementById('course-split-copy-list');
        if (!listEl) return;
        window.courseSplitChunks = [];
        Object.keys(customGolfCourseMap || {}).forEach(reg => {
            const list = customGolfCourseMap[reg];
            if (!Array.isArray(list)) return;
            list.forEach(club => {
                if (!club || !club.name) return;
                const singleObj = {};
                singleObj[reg] = [club];
                const str = formatCourseMapSafeJson(singleObj);
                window.courseSplitChunks.push({ reg, name: club.name, json: str, copied: false });
            });
        });

        if (window.courseSplitChunks.length === 0) {
            listEl.innerHTML = '<span class="text-[9.5px] text-gray-400">저장된 구장이 없습니다.</span>';
            return;
        }

        listEl.innerHTML = window.courseSplitChunks.map((ch, idx) => `
            <button type="button" id="btn-course-chunk-${idx}" onclick="copyCourseSplitChunk(${idx})" class="px-2 py-1 rounded-md border text-[9.5px] font-bold transition-all active:scale-95 bg-slate-50 border-slate-300 text-slate-700 hover:bg-amber-50">
                ${idx + 1}. ${ch.name} <span class="text-[8px] text-slate-400">(${ch.json.length}자)</span>
            </button>
        `).join('');
    }

    window.copyCourseSplitChunk = function(idx) {
        const ch = window.courseSplitChunks[idx];
        if (!ch) return;
        const area = document.getElementById('course-json-area');
        safeCopyTextToClipboard(ch.json, area, () => {
            ch.copied = true;
            const btn = document.getElementById(`btn-course-chunk-${idx}`);
            if (btn) {
                btn.className = 'px-2 py-1 rounded-md border text-[9.5px] font-black transition-all active:scale-95 bg-emerald-600 border-emerald-700 text-white';
                btn.innerHTML = `✓ ${idx + 1}. ${ch.name}`;
            }
            setInlineBackupStatus('course-backup-status', `📋 <b>[${idx + 1}/${window.courseSplitChunks.length}] ${ch.name}</b> 복사 완료 (${ch.json.length}자) — 새 앱에 붙여넣고 병합하세요.`);
        });
    };

    function parseAndMergeCourseJsonText(rawText, isFromFile) {
        let val = (rawText || '').trim();
        if (!val) return alert("JSON 데이터를 입력하세요.");
        try {
            // 마크다운 코드펜스(```json ... ```)가 포함된 경우 자동 정제
            val = val.replace(/^```(?:json|txt)?\s*/i, '').replace(/\s*```$/i, '').trim();

            const rawParsed = JSON.parse(val);
            const courseMapInput = (rawParsed && typeof rawParsed === 'object' && !Array.isArray(rawParsed) && rawParsed.courses && typeof rawParsed.courses === 'object' && !Array.isArray(rawParsed.courses))
                ? rawParsed.courses
                : rawParsed;

            if (!courseMapInput || typeof courseMapInput !== 'object' || Array.isArray(courseMapInput)) {
                return alert("올바른 골프장 JSON 형식이 아닙니다. (지역별 구장 객체 형태 필요)");
            }

            let incomingClubs = 0, incomingSubs = 0, newClubs = 0, updClubs = 0;
            const validRegions = [];
            Object.keys(courseMapInput).forEach(region => {
                const arr = courseMapInput[region];
                if (!Array.isArray(arr)) return;
                validRegions.push(region);
                arr.forEach(nc => {
                    if (!nc || !nc.name) return;
                    incomingClubs++;
                    if (Array.isArray(nc.courses)) incomingSubs += nc.courses.length;
                    const exists = (customGolfCourseMap[region] || []).some(c => c.name === nc.name);
                    if (exists) updClubs++; else newClubs++;
                });
            });

            if (incomingClubs === 0) {
                return alert("유효한 골프장 코스 데이터가 포함되어 있지 않습니다.");
            }

            if (isFromFile) {
                if (!confirm(`총 ${incomingClubs}개 구장 · ${incomingSubs}개 코스 (신규 ${newClubs}개 / 기존 갱신 ${updClubs}개)\n기존 골프장 목록과 병합 복원할까요?`)) {
                    return;
                }
            }

            const updatedPairs = [];
            validRegions.forEach(region => {
                if (!customGolfCourseMap[region]) customGolfCourseMap[region] = [];
                courseMapInput[region].forEach(newCourse => {
                    if (!newCourse || !newCourse.name) return;
                    let existingIdx = customGolfCourseMap[region].findIndex(c => c.name === newCourse.name);
                    if (existingIdx !== -1) {
                        // 기존에 수동 지정해 둔 홀별 그린 난이도(greenDiffs)가 있고 새 JSON에 없으면 보존
                        const prevCourse = customGolfCourseMap[region][existingIdx];
                        if (prevCourse && Array.isArray(prevCourse.courses) && Array.isArray(newCourse.courses)) {
                            newCourse.courses.forEach(newSub => {
                                if (typeof newSub === 'object') {
                                    const prevSub = prevCourse.courses.find(ps => typeof ps === 'object' && ps.name === newSub.name);
                                    if (prevSub) {
                                        if (!newSub.greenDiffs && prevSub.greenDiffs) newSub.greenDiffs = [...prevSub.greenDiffs];
                                        if (!newSub.courseRating && prevSub.courseRating) newSub.courseRating = prevSub.courseRating;
                                        if (!newSub.slopeRating && prevSub.slopeRating) newSub.slopeRating = prevSub.slopeRating;
                                    }
                                }
                            });
                        }
                        customGolfCourseMap[region][existingIdx] = newCourse;
                    } else {
                        customGolfCourseMap[region].push(newCourse);
                    }
                    if (newCourse && Array.isArray(newCourse.courses)) {
                        newCourse.courses.forEach(sub => {
                            if (typeof sub === 'object' && sub.name) {
                                updatedPairs.push({ courseName: newCourse.name, subCourse: sub });
                            }
                        });
                    }
                });
            });

            // 저장된 전체 골프장 목록을 이름순으로 정렬
            Object.keys(customGolfCourseMap).forEach(reg => {
                customGolfCourseMap[reg].sort((a, b) => a.name.localeCompare(b.name));
            });
            localStorage.setItem('vibe_golf_courses_v2', JSON.stringify(customGolfCourseMap));

            const syncedCnt = syncCourseUpdatesToPastRounds(updatedPairs);
            if (syncedCnt > 0) {
                alert(`✅ 골프장 ${incomingClubs}개 구장(${incomingSubs}코스)이 반영되었고, 과거 라운드 ${syncedCnt}건도 함께 업데이트되었습니다!`);
            } else {
                alert(`✅ 골프장 ${incomingClubs}개 구장(${incomingSubs}코스)이 성공적으로 복원·병합되었습니다!`);
            }

            const area = document.getElementById('course-json-area');
            if (area) area.value = '';

            if (window.updateCourseBackupSummary) updateCourseBackupSummary();
            if (window.updateManageCourseDropdown) updateManageCourseDropdown();
            updateCourseDropdown();
            closeSettingModal('modal-course-json');
        } catch(e) {
            const tail = val.slice(-30);
            const looksCut = !val.endsWith('}') && !val.endsWith(']');
            const hint = looksCut
                ? `데이터가 중간에 잘렸습니다! (현재 ${val.length.toLocaleString()}자, 끝부분: "...${tail}")\n모바일 클립보드 용량 제한으로 뒷부분이 잘린 상태입니다. '📥 전체 파일(.txt) 저장 → 📁 백업 파일 선택' 또는 '📦 구장별 분할 복사'를 이용해 주세요.`
                : `올바른 JSON 형태가 아닙니다. (${e.message})`;
            alert("데이터 파싱 오류: " + hint);
        }
    }

    window.handleCourseBackupFileImport = function(inputEl) {
        const file = inputEl && inputEl.files && inputEl.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = function(e) {
            const text = e.target.result || '';
            inputEl.value = '';
            parseAndMergeCourseJsonText(text, true);
        };
        reader.onerror = function() {
            inputEl.value = '';
            alert("파일을 읽는 중 오류가 발생했습니다.");
        };
        reader.readAsText(file, 'utf-8');
    };

    window.importCourseJson = function() {
        const val = document.getElementById('course-json-area').value;
        parseAndMergeCourseJsonText(val, false);
    };


    // =========================================================================
    // 📸 종이 스코어카드 AI 스캔 (해외·신규 골프장 코스 자동 등록)
    // =========================================================================
    window.lastScannedScorecard = null;

    window.triggerCourseScorecardScan = function(mode) {
        const key = getSavedGeminiApiKey();
        if (!key) {
            alert('먼저 [설정 → ✨ AI 사진인식 API 키]에 무료 Gemini API 키를 저장해 주세요.');
            return;
        }
        const targetId = mode === 'camera' ? 'course-scan-camera-input' : 'course-scan-gallery-input';
        const el = document.getElementById(targetId);
        if (el) el.click();
    };

    async function callGeminiVisionForScorecard(apiKey, base64Jpeg) {
        const promptText = `당신은 전 세계 골프장 종이 스코어카드 판독 전문가입니다.
첨부된 스코어카드 사진에서 골프장명, 9홀 단위 코스별 Par와 전장(거리), 코스 레이팅(CR), 슬롭 레이팅(SR)을 읽어 아래 JSON 형식으로만 반환하세요.
규칙:
1. 18홀 스코어카드라면 전반 9홀과 후반 9홀을 courses 배열에 2개 객체로 분리하세요 (예: OUT / IN 또는 실제 인쇄된 코스명). 9홀 카드라면 1개 객체로 반환하세요.
2. 각 코스의 pars는 반드시 길이 9의 숫자 배열(3, 4, 5), distances는 길이 9의 숫자 또는 문자열 배열로 반환하세요.
3. 티박스가 여러 개면 화이트(White / Regular / Men's) 티 거리를 우선 추출하세요.
4. 좌/우 투그린 거리가 함께 적혀 있으면 "340/355" 형태의 문자열로 반환하세요.
5. 거리 단위가 야드(yd/yards)면 그대로 숫자만 읽고 "unit": "yd"로, 미터(m)면 "unit": "m"로 표기하세요.
6. 스코어카드에 CR(Course Rating)이나 SR(Slope Rating)이 인쇄되어 있으면 추출하고 없으면 null로 두세요.

반환할 JSON 스키마:
{
  "courseName": "골프장명",
  "unit": "m" | "yd",
  "teeUsed": "White",
  "courses": [
    {
      "name": "OUT",
      "pars": [4,4,3,4,5,4,3,4,5],
      "distances": [340,320,145,350,490,330,155,360,500],
      "courseRating": number | null,
      "slopeRating": number | null
    }
  ]
}`;

        const bodyPayload = {
            contents: [{
                parts: [
                    { text: promptText },
                    { inline_data: { mime_type: 'image/jpeg', data: base64Jpeg } }
                ]
            }],
            generationConfig: {
                temperature: 0.0,
                responseMimeType: 'application/json'
            }
        };

        const models = ['gemini-2.5-flash', 'gemini-flash-latest'];
        let lastErrMsg = '';

        const tryInvokeModel = async (modelName) => {
            const cleanName = String(modelName).replace(/^models\//i, '');
            const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cleanName)}:generateContent?key=${encodeURIComponent(apiKey)}`;
            const resp = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(bodyPayload)
            });
            if (resp.ok) {
                const json = await resp.json();
                const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
                if (!rawText) throw new Error('AI 응답이 비어 있습니다.');
                const cleanJsonStr = rawText.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
                return { parsed: JSON.parse(cleanJsonStr), modelUsed: cleanName };
            } else {
                let errDetail = `HTTP ${resp.status}`;
                try {
                    const errJson = await resp.json();
                    if (errJson?.error?.message) errDetail = errJson.error.message;
                } catch (_) {}
                lastErrMsg = errDetail;
                if ((resp.status === 400 || resp.status === 403) && /API key|API_KEY|permission|invalid/i.test(errDetail)) {
                    throw new Error('API 키가 올바르지 않습니다. 키 설정을 확인해 주세요.');
                }
                if (resp.status === 429) {
                    throw new Error('무료 API 요청 한도를 잠시 초과했습니다. 잠시 후 다시 시도해 주세요.');
                }
                return null;
            }
        };

        for (const modelName of models) {
            const res = await tryInvokeModel(modelName);
            if (res) return res;
        }
        try {
            const listResp = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`);
            if (listResp.ok) {
                const listJson = await listResp.json();
                const candidates = (listJson.models || [])
                    .filter(m => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
                    .map(m => String(m.name || '').replace(/^models\//i, ''))
                    .filter(n => /gemini/i.test(n) && /flash/i.test(n) && !models.includes(n))
                    .sort((a, b) => b.localeCompare(a));
                for (const dynModel of candidates.slice(0, 3)) {
                    const res = await tryInvokeModel(dynModel);
                    if (res) return res;
                }
            }
        } catch (_) {}
        throw new Error(lastErrMsg || 'Gemini API 호출에 실패했습니다.');
    }

    window.applyScannedScorecardSubCourse = function(subIdx) {
        const sc = window.lastScannedScorecard;
        if (!sc || !sc.courses || !sc.courses[subIdx]) return;
        const sub = sc.courses[subIdx];

        document.getElementById('manage-course-name').disabled = true;
        document.getElementById('manage-sub-course').disabled = true;
        document.getElementById('manage-new-course-inputs').classList.remove('hidden');
        document.getElementById('manage-new-name').value = sc.courseName || '';
        document.getElementById('manage-new-sub').value = sub.name || (subIdx === 0 ? 'OUT' : 'IN');

        const crInput = document.getElementById('manage-course-rating');
        const srInput = document.getElementById('manage-slope-rating');
        if (crInput) crInput.value = sub.courseRating || '';
        if (srInput) srInput.value = sub.slopeRating || '';

        renderManageHoleList(sub.pars, sub.distances, sub.layouts, sub.elevations, sub.greenTypes, sub.greenDiffs);
    };

    window.saveAllScannedScorecardCourses = function() {
        const sc = window.lastScannedScorecard;
        if (!sc || !sc.courses || sc.courses.length === 0) return;

        const region = document.getElementById('manage-region').value;
        const editedCourseName = document.getElementById('manage-new-name')?.value.trim() || sc.courseName;
        if (!editedCourseName) return alert('새 골프장명을 입력해 주세요.');

        if (!customGolfCourseMap[region]) customGolfCourseMap[region] = [];
        let existIdx = customGolfCourseMap[region].findIndex(c => c.name === editedCourseName);
        if (existIdx === -1) {
            customGolfCourseMap[region].push({ name: editedCourseName, courses: [] });
            existIdx = customGolfCourseMap[region].length - 1;
        }
        const targetClub = customGolfCourseMap[region][existIdx];

        sc.courses.forEach(sub => {
            const newCourseObj = {
                name: sub.name,
                pars: [...sub.pars],
                distances: [...sub.distances],
                layouts: [...sub.layouts],
                elevations: [...sub.elevations],
                greenTypes: [...sub.greenTypes],
                greenDiffs: [...sub.greenDiffs]
            };
            if (sub.courseRating) newCourseObj.courseRating = sub.courseRating;
            if (sub.slopeRating) newCourseObj.slopeRating = sub.slopeRating;

            const subIdx = targetClub.courses.findIndex(c => (typeof c === 'object' ? c.name === sub.name : c === sub.name));
            if (subIdx !== -1) targetClub.courses[subIdx] = newCourseObj;
            else targetClub.courses.push(newCourseObj);
        });

        customGolfCourseMap[region].sort((a, b) => a.name.localeCompare(b.name));
        localStorage.setItem('vibe_golf_courses_v2', JSON.stringify(customGolfCourseMap));

        const subNames = sc.courses.map(s => s.name).join(', ');
        updateManageCourseDropdown();
        document.getElementById('manage-course-name').value = editedCourseName;
        updateManageSubCourseDropdown();
        updateCourseDropdown();
        if (window.updateCourseBackupSummary) updateCourseBackupSummary();
        alert(`✅ [${region}] ${editedCourseName} (${subNames}) ${sc.courses.length}개 코스가 일괄 저장되었습니다!`);
    };

    window.handleCourseScorecardScan = async function(inputEl) {
        const file = inputEl && inputEl.files && inputEl.files[0];
        if (!file) return;
        const apiKey = getSavedGeminiApiKey();
        if (!apiKey) { inputEl.value = ''; return; }

        const resBar = document.getElementById('course-scan-result-bar');
        const statusEl = document.getElementById('course-scan-status');
        const actionsEl = document.getElementById('course-scan-actions');
        if (resBar) resBar.classList.remove('hidden');
        if (actionsEl) { actionsEl.classList.add('hidden'); actionsEl.innerHTML = ''; }
        if (statusEl) statusEl.innerHTML = '✨ Gemini AI가 스코어카드를 판독 중입니다... (3~5초 소요)';

        try {
            const { base64 } = await compressImageToBase64Jpeg(file, 1800, 0.88);
            const { parsed, modelUsed } = await callGeminiVisionForScorecard(apiKey, base64);

            const isYard = String(parsed.unit || '').toLowerCase().includes('yd') || String(parsed.unit || '').toLowerCase().includes('yard');
            const rawCourses = Array.isArray(parsed.courses) ? parsed.courses : [];
            if (rawCourses.length === 0) throw new Error('스코어카드에서 홀 정보를 인식하지 못했습니다.');

            const normCourses = rawCourses.map((c, idx) => {
                const pars = [];
                const distances = [];
                const greenTypes = [];
                for (let h = 0; h < 9; h++) {
                    const p = parseInt(c.pars?.[h], 10);
                    pars.push([3, 4, 5].includes(p) ? p : 4);
                    const rawD = c.distances?.[h];
                    if (typeof rawD === 'string' && rawD.includes('/')) {
                        const parts = rawD.split('/').map(x => {
                            const n = parseFloat(String(x).replace(/[^\d.]/g, '')) || 340;
                            return isYard ? Math.round(n * 0.9144) : Math.round(n);
                        });
                        distances.push(`${parts[0]}/${parts[1] || parts[0]}`);
                        greenTypes.push('좌/우');
                    } else {
                        const n = parseFloat(String(rawD ?? '').replace(/[^\d.]/g, '')) || (pars[h] === 3 ? 140 : (pars[h] === 5 ? 480 : 340));
                        distances.push(String(isYard ? Math.round(n * 0.9144) : Math.round(n)));
                        greenTypes.push('원');
                    }
                }
                const cr = normalizeSubCourseCR9(c.courseRating);
                const sr = normalizeSubCourseSR(c.slopeRating);
                return {
                    name: String(c.name || (idx === 0 ? 'OUT' : 'IN')).trim(),
                    pars,
                    distances,
                    layouts: Array(9).fill('스트레이트'),
                    elevations: Array(9).fill(0),
                    greenTypes,
                    greenDiffs: Array(9).fill('보통'),
                    courseRating: cr ? Math.round(cr * 10) / 10 : null,
                    slopeRating: sr || null
                };
            });

            window.lastScannedScorecard = {
                courseName: String(parsed.courseName || '신규 골프장').trim(),
                unit: isYard ? 'yd' : 'm',
                courses: normCourses
            };

            // 야드 단위 카드면 해외 지역 자동 추천 (사용자가 변경 가능)
            const regSel = document.getElementById('manage-region');
            if (isYard && regSel && [...regSel.options].some(o => o.value === '해외')) {
                regSel.value = '해외';
            }

            applyScannedScorecardSubCourse(0);

            const unitMsg = isYard ? ' · <span class="text-emerald-300">야드→미터 자동환산</span>' : '';
            if (statusEl) {
                statusEl.innerHTML = `✅ <b>${window.lastScannedScorecard.courseName}</b> (${normCourses.length}개 코스) 인식 완료!${unitMsg} <span class="text-slate-400">(${modelUsed})</span>`;
            }
            if (actionsEl) {
                const subBtns = normCourses.map((sub, i) =>
                    `<button type="button" onclick="applyScannedScorecardSubCourse(${i})" class="px-2 py-0.5 bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 rounded text-[9px] font-bold">${sub.name} 확인</button>`
                ).join('');
                const bulkBtn = normCourses.length > 1
                    ? `<button type="button" onclick="saveAllScannedScorecardCourses()" class="px-2.5 py-0.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-[9.5px] font-black ml-auto shadow-sm">💾 ${normCourses.length}개 코스 일괄 저장</button>`
                    : '';
                actionsEl.innerHTML = subBtns + bulkBtn;
                actionsEl.classList.remove('hidden');
            }
        } catch (err) {
            if (statusEl) statusEl.innerHTML = `⚠️ ${err.message || '스코어카드 분석 중 오류가 발생했습니다.'}`;
        } finally {
            inputEl.value = '';
        }
    };

    window.openCourseManageModal = function() {
        const resBar = document.getElementById('course-scan-result-bar');
        if (resBar) resBar.classList.add('hidden');
        updateManageCourseDropdown();
        document.getElementById('modal-course').classList.remove('hidden');
    }

    window.updateManageCourseDropdown = function() {
        const region = document.getElementById('manage-region').value;
        const courseSel = document.getElementById('manage-course-name');
        courseSel.innerHTML = '';
        
        // 이름순(가나다순) 정렬 적용
        const courses = [...(customGolfCourseMap[region] || [])].sort((a, b) => a.name.localeCompare(b.name));
        
        courses.forEach(c => {
            const opt = document.createElement('option'); opt.value = c.name; opt.innerText = c.name;
            courseSel.appendChild(opt);
        });
        updateManageSubCourseDropdown();
    }

    window.updateManageSubCourseDropdown = function() {
        const region = document.getElementById('manage-region').value;
        const courseName = document.getElementById('manage-course-name').value;
        const subSel = document.getElementById('manage-sub-course');
        subSel.innerHTML = '';
        
        if (!courseName) {
            loadManageCourseDetails();
            return;
        }

        const courseObj = (customGolfCourseMap[region] || []).find(c => c.name === courseName);
        if (courseObj && courseObj.courses) {
            courseObj.courses.forEach(c => {
                const name = typeof c === 'object' ? c.name : c;
                const opt = document.createElement('option'); opt.value = name; opt.innerText = name;
                subSel.appendChild(opt);
            });
        }
        loadManageCourseDetails();
    }

    window.manageCourseTeeTab = 'White';
    window.manageCourseTeeDists = { White: Array(9).fill('340'), Black: Array(9).fill(''), Red: Array(9).fill('') };

    window.updateManageTeeTabStyles = function() {
        ['White', 'Black', 'Red'].forEach(t => {
            const btn = document.getElementById(`btn-manage-tee-${t}`);
            if (!btn) return;
            if (t === window.manageCourseTeeTab) {
                btn.className = 'py-1 rounded-md bg-white text-emerald-700 shadow-sm font-black transition-all';
            } else {
                btn.className = 'py-1 rounded-md text-slate-600 hover:text-slate-800 transition-all';
            }
        });
    };

    window.switchManageCourseTeeTab = function(teeKey) {
        if (!['White', 'Black', 'Red'].includes(teeKey)) return;
        const curTab = window.manageCourseTeeTab || 'White';
        // 현재 탭의 9홀 거리 입력값을 임시 저장
        const curArr = [];
        for (let i = 0; i < 9; i++) {
            const el = document.getElementById(`m-dist-${i}`);
            curArr.push(el ? el.value.trim() : '');
        }
        window.manageCourseTeeDists[curTab] = curArr;

        window.manageCourseTeeTab = teeKey;
        updateManageTeeTabStyles();

        const targetArr = window.manageCourseTeeDists[teeKey] || Array(9).fill('');
        const ph = teeKey === 'White' ? '340' : (teeKey === 'Black' ? '백티(선택)' : '프론트(선택)');
        for (let i = 0; i < 9; i++) {
            const el = document.getElementById(`m-dist-${i}`);
            if (el) {
                el.value = targetArr[i] !== undefined ? targetArr[i] : '';
                el.placeholder = ph;
            }
        }
    };

    window.loadManageCourseDetails = function() {
        const region = document.getElementById('manage-region').value;
        const courseName = document.getElementById('manage-course-name').value;
        const subName = document.getElementById('manage-sub-course').value;
        
        let pars = Array(9).fill(4);
        let dists = Array(9).fill('340');
        let backDists = Array(9).fill('');
        let frontDists = Array(9).fill('');
        let layouts = Array(9).fill('스트레이트');
        let elevs = Array(9).fill(0);
        let greenTypes = Array(9).fill('원');
        let greenDiffs = Array(9).fill('보통');
        let courseRating = '';
        let slopeRating = '';

        if (courseName && subName) {
            const courseObj = (customGolfCourseMap[region] || []).find(c => c.name === courseName);
            if (courseObj && courseObj.courses) {
                const subObj = courseObj.courses.find(c => (typeof c === 'object' ? c.name === subName : c === subName));
                if (subObj && typeof subObj === 'object') {
                    if(subObj.pars) pars = subObj.pars;
                    if(subObj.distances) dists = subObj.distances.map(v => String(v));
                    if(subObj.backDistances) backDists = subObj.backDistances.map(v => v ? String(v) : '');
                    if(subObj.frontDistances) frontDists = subObj.frontDistances.map(v => v ? String(v) : '');
                    if(subObj.layouts) layouts = subObj.layouts;
                    if(subObj.elevations) elevs = subObj.elevations;
                    if(subObj.greenTypes) greenTypes = subObj.greenTypes;
                    if(subObj.greenDiffs) greenDiffs = subObj.greenDiffs;
                    if(subObj.courseRating) courseRating = subObj.courseRating;
                    if(subObj.slopeRating) slopeRating = subObj.slopeRating;
                }
            }
        }

        window.manageCourseTeeTab = 'White';
        window.manageCourseTeeDists = { White: [...dists], Black: [...backDists], Red: [...frontDists] };
        updateManageTeeTabStyles();

        const crInput = document.getElementById('manage-course-rating');
        const srInput = document.getElementById('manage-slope-rating');
        if (crInput) crInput.value = courseRating;
        if (srInput) srInput.value = slopeRating;
        
        document.getElementById('manage-new-course-inputs').classList.add('hidden');
        document.getElementById('manage-course-name').disabled = false;
        document.getElementById('manage-sub-course').disabled = false;

        renderManageHoleList(pars, dists, layouts, elevs, greenTypes, greenDiffs);
    }

    window.prepareNewManageCourse = function() {
        document.getElementById('manage-course-name').disabled = true;
        document.getElementById('manage-sub-course').disabled = true;
        document.getElementById('manage-new-course-inputs').classList.remove('hidden');
        document.getElementById('manage-new-name').value = '';
        document.getElementById('manage-new-sub').value = '';
        const crInput = document.getElementById('manage-course-rating');
        const srInput = document.getElementById('manage-slope-rating');
        if (crInput) crInput.value = '';
        if (srInput) srInput.value = '';
        window.manageCourseTeeTab = 'White';
        window.manageCourseTeeDists = { White: Array(9).fill('340'), Black: Array(9).fill(''), Red: Array(9).fill('') };
        updateManageTeeTabStyles();
        renderManageHoleList(Array(9).fill(4), Array(9).fill('340'), Array(9).fill('스트레이트'), Array(9).fill(0), Array(9).fill('원'), Array(9).fill('보통'));
    }

    function applyManageGreenTypeBtnStyle(btn, val) {
        if (!btn) return;
        const normVal = (val === '좌/우' || val === '투') ? '좌/우' : '원';
        btn.dataset.val = normVal;
        btn.innerText = normVal === '좌/우' ? '투' : '원';
        btn.title = normVal === '좌/우' ? '투그린 (좌/우) · 터치시 전환' : '원그린 · 터치시 전환';
        if (normVal === '좌/우') {
            btn.className = "px-1.5 py-0.5 rounded text-[9.5px] font-black border bg-indigo-50 text-indigo-700 border-indigo-300 active:scale-95 transition-all leading-tight";
        } else {
            btn.className = "px-1.5 py-0.5 rounded text-[9.5px] font-black border bg-amber-50 text-amber-700 border-amber-300 active:scale-95 transition-all leading-tight";
        }
    }

    window.toggleManageGreenType = function(idx) {
        const btn = document.getElementById(`m-green-${idx}`);
        if (!btn) return;
        const nextVal = (btn.dataset.val === '좌/우') ? '원' : '좌/우';
        applyManageGreenTypeBtnStyle(btn, nextVal);
    }

    window.setAllManageGreenType = function(val) {
        for (let i = 0; i < 9; i++) {
            applyManageGreenTypeBtnStyle(document.getElementById(`m-green-${i}`), val);
        }
    }

    function applyManageGreenDiffBtnStyle(btn, val) {
        if (!btn) return;
        const normVal = (val === '어려움') ? '어려움' : '보통';
        btn.dataset.val = normVal;
        btn.title = normVal === '어려움' ? '그린 난이도: 어려움 (터치시 보통)' : '그린 난이도: 보통 (터치시 어려움)';
        btn.setAttribute('aria-label', normVal);
        if (normVal === '어려움') {
            btn.className = "w-4 h-4 rounded-full bg-red-500 ring-2 ring-red-200 shadow-sm active:scale-90 transition-all shrink-0";
        } else {
            btn.className = "w-4 h-4 rounded-full bg-emerald-500 ring-2 ring-emerald-200 shadow-sm active:scale-90 transition-all shrink-0";
        }
    }

    window.toggleManageGreenDiff = function(idx) {
        const btn = document.getElementById(`m-gdiff-${idx}`);
        if (!btn) return;
        const nextVal = (btn.dataset.val === '어려움') ? '보통' : '어려움';
        applyManageGreenDiffBtnStyle(btn, nextVal);
    }

    window.setAllManageGreenDiff = function(val) {
        for (let i = 0; i < 9; i++) {
            applyManageGreenDiffBtnStyle(document.getElementById(`m-gdiff-${i}`), val);
        }
    }

    window.renderManageHoleList = function(pars, dists, layouts, elevs, greenTypes, greenDiffs) {
        const tbody = document.getElementById('manage-hole-list');
        tbody.innerHTML = '';
        for(let i=0; i<9; i++) {
            let p = pars[i] || 4;
            let d = dists[i] || '340';
            let l = layouts[i] || '스트레이트';
            let e = elevs[i] || 0;
            let g = (greenTypes && (greenTypes[i] === '좌/우' || greenTypes[i] === '투')) ? '좌/우' : '원';
            let gd = (greenDiffs && greenDiffs[i] === '어려움') ? '어려움' : '보통';

            let gCls = g === '좌/우'
                ? 'px-1.5 py-0.5 rounded text-[9.5px] font-black border bg-indigo-50 text-indigo-700 border-indigo-300 active:scale-95 transition-all leading-tight'
                : 'px-1.5 py-0.5 rounded text-[9.5px] font-black border bg-amber-50 text-amber-700 border-amber-300 active:scale-95 transition-all leading-tight';
            let gTxt = g === '좌/우' ? '투' : '원';
            let gdCls = gd === '어려움'
                ? 'w-4 h-4 rounded-full bg-red-500 ring-2 ring-red-200 shadow-sm active:scale-90 transition-all shrink-0'
                : 'w-4 h-4 rounded-full bg-emerald-500 ring-2 ring-emerald-200 shadow-sm active:scale-90 transition-all shrink-0';
            
            tbody.innerHTML += `
                <tr class="bg-white group border-b border-gray-100">
                    <td class="py-1 font-black text-gray-700 text-[10px]">${i+1}H</td>
                    <td class="py-1 px-0.5"><input type="number" id="m-par-${i}" class="w-full text-center bg-gray-50 border border-gray-200 rounded py-1 text-[10px] font-bold text-emerald-700 outline-none" value="${p}"></td>
                    <td class="py-1 px-0.5">
                        <div class="flex items-center justify-center gap-1.5">
                            <button type="button" id="m-green-${i}" data-val="${g}" onclick="toggleManageGreenType(${i})" class="${gCls}" title="${g==='좌/우'?'투그린 (좌/우)':'원그린'}">${gTxt}</button>
                            <button type="button" id="m-gdiff-${i}" data-val="${gd}" onclick="toggleManageGreenDiff(${i})" class="${gdCls}" title="그린 난이도: ${gd}" aria-label="${gd}"></button>
                        </div>
                    </td>
                    <td class="py-1 px-0.5"><input type="text" id="m-dist-${i}" class="w-full text-center bg-gray-50 border border-gray-200 rounded py-1 text-[10px] font-bold outline-none" value="${d}"></td>
                    <td class="py-1 px-0.5">
                        <select id="m-lay-${i}" class="w-full text-center bg-slate-50 border border-slate-200 rounded py-1 text-[9px] font-bold text-slate-600 outline-none appearance-none">
                            <option value="스트레이트" ${l==='스트레이트'?'selected':''}>직선</option>
                            <option value="좌도그렉" ${l==='좌도그렉'?'selected':''}>좌도그렉</option>
                            <option value="우도그렉" ${l==='우도그렉'?'selected':''}>우도그렉</option>
                            <option value="S자코스" ${l==='S자코스'?'selected':''}>S자</option>
                        </select>
                    </td>
                    <td class="py-1 px-0.5">
                        <select id="m-elev-${i}" class="w-full text-center bg-blue-50 border border-blue-200 rounded py-1 text-[9px] font-bold text-blue-600 outline-none appearance-none">
                            <option value="0" ${e==0?'selected':''}>0m</option>
                            <option value="10" ${e==10?'selected':''}>+10m</option>
                            <option value="20" ${e==20?'selected':''}>+20m</option>
                            <option value="30" ${e==30?'selected':''}>+30m</option>
                            <option value="-10" ${e==-10?'selected':''}>-10m</option>
                            <option value="-20" ${e==-20?'selected':''}>-20m</option>
                            <option value="-30" ${e==-30?'selected':''}>-30m</option>
                        </select>
                    </td>
                </tr>
            `;
        }
    }

    window.saveManageCourse = function() {
        const region = document.getElementById('manage-region').value;
        const isNew = !document.getElementById('manage-new-course-inputs').classList.contains('hidden');
        
        let courseName, subName;
        if(isNew) {
            courseName = document.getElementById('manage-new-name').value.trim();
            subName = document.getElementById('manage-new-sub').value.trim() || '코스';
            if(!courseName) return alert('새 골프장명을 입력하세요.');
        } else {
            courseName = document.getElementById('manage-course-name').value;
            subName = document.getElementById('manage-sub-course').value;
            if(!courseName || !subName) return alert('수정할 코스를 선택하세요.');
        }

        // 현재 보고 있는 티 탭의 9홀 거리 입력값을 반영
        const curTab = window.manageCourseTeeTab || 'White';
        const curTabDists = [];
        for (let i = 0; i < 9; i++) {
            curTabDists.push(document.getElementById(`m-dist-${i}`).value.trim());
        }
        window.manageCourseTeeDists[curTab] = curTabDists;

        let pars = [], dists = [], layouts = [], elevs = [], greenTypes = [], greenDiffs = [];
        for(let i=0; i<9; i++) {
            pars.push(parseInt(document.getElementById(`m-par-${i}`).value) || 4);
            dists.push((window.manageCourseTeeDists.White && window.manageCourseTeeDists.White[i]) ? window.manageCourseTeeDists.White[i] : '340');
            layouts.push(document.getElementById(`m-lay-${i}`).value);
            elevs.push(parseInt(document.getElementById(`m-elev-${i}`).value) || 0);
            const gBtn = document.getElementById(`m-green-${i}`);
            greenTypes.push((gBtn && gBtn.dataset.val === '좌/우') ? '좌/우' : '원');
            const gdBtn = document.getElementById(`m-gdiff-${i}`);
            greenDiffs.push((gdBtn && gdBtn.dataset.val === '어려움') ? '어려움' : '보통');
        }

        const backDistsClean = (window.manageCourseTeeDists.Black || Array(9).fill('')).map(v => String(v || '').trim());
        const frontDistsClean = (window.manageCourseTeeDists.Red || Array(9).fill('')).map(v => String(v || '').trim());
        const hasBackDists = backDistsClean.some(v => v !== '');
        const hasFrontDists = frontDistsClean.some(v => v !== '');

        if(!customGolfCourseMap[region]) customGolfCourseMap[region] = [];
        
        const crRaw = document.getElementById('manage-course-rating') ? parseFloat(document.getElementById('manage-course-rating').value) : NaN;
        const srRaw = document.getElementById('manage-slope-rating') ? parseInt(document.getElementById('manage-slope-rating').value, 10) : NaN;
        if (!isNaN(srRaw) && (srRaw < 55 || srRaw > 165)) {
            return alert('슬롭레이팅(SR)은 보통 55~155 사이의 숫자로 입력해 주세요.');
        }

        let existIdx = customGolfCourseMap[region].findIndex(c => c.name === courseName);
        let newCourseObj = { name: subName, pars: pars, distances: dists, layouts: layouts, elevations: elevs, greenTypes: greenTypes, greenDiffs: greenDiffs };
        if (hasBackDists) newCourseObj.backDistances = backDistsClean.map((v, i) => v || dists[i]);
        if (hasFrontDists) newCourseObj.frontDistances = frontDistsClean.map((v, i) => v || dists[i]);
        if (!isNaN(crRaw) && crRaw > 0) newCourseObj.courseRating = Math.round(crRaw * 10) / 10;
        if (!isNaN(srRaw) && srRaw >= 55 && srRaw <= 165) newCourseObj.slopeRating = srRaw;

        if(existIdx !== -1) {
            let course = customGolfCourseMap[region][existIdx];
            let subIdx = course.courses.findIndex(c => (typeof c === 'object' ? c.name === subName : c === subName));
            if (subIdx !== -1) {
                course.courses[subIdx] = newCourseObj;
            } else {
                course.courses.push(newCourseObj);
            }
        } else {
            customGolfCourseMap[region].push({ name: courseName, courses: [newCourseObj] });
        }

        customGolfCourseMap[region].sort((a, b) => a.name.localeCompare(b.name));
        localStorage.setItem('vibe_golf_courses_v2', JSON.stringify(customGolfCourseMap));

        const syncedCnt = syncCourseUpdatesToPastRounds([{ courseName, subCourse: newCourseObj }]);
        // 과거 라운드 홀 정보 덮어쓰기를 건너뛰었더라도 CR/SR은 코스 DB 실시간 연동이므로 열린 분석/통계 화면을 즉시 갱신
        if (window.currentAnalysisRound && window.currentAnalysisRound.courseName === courseName && !document.getElementById('tab-analysis').classList.contains('hidden')) {
            loadTargetRoundAnalysisData();
        }
        if (!document.getElementById('tab-statistics').classList.contains('hidden')) {
            renderStatisticsDashboard();
        }
        if (syncedCnt > 0) {
            alert(`✅ [${courseName} - ${subName}] 저장 및 과거 라운드 ${syncedCnt}건 동기화가 완료되었습니다!`);
        } else {
            alert(`✅ [${courseName} - ${subName}] 저장되었습니다! (CR/SR은 해당 구장 분석에 자동 반영됩니다)`);
        }
        
        updateCourseDropdown(); 
        updateManageCourseDropdown();
        closeSettingModal('modal-course');
    }

    window.deleteManageCourse = function() {
        const region = document.getElementById('manage-region').value;
        const courseName = document.getElementById('manage-course-name').value;
        const subName = document.getElementById('manage-sub-course').value;

        if(!courseName || !subName) return alert('삭제할 코스를 선택하세요.');
        if(!confirm(`[${courseName} - ${subName}] 코스를 정말 삭제하시겠습니까?`)) return;

        let existIdx = customGolfCourseMap[region].findIndex(c => c.name === courseName);
        if(existIdx !== -1) {
            let course = customGolfCourseMap[region][existIdx];
            course.courses = course.courses.filter(c => (typeof c === 'object' ? c.name !== subName : c !== subName));
            
            if(course.courses.length === 0) {
                customGolfCourseMap[region].splice(existIdx, 1);
            }
            localStorage.setItem('vibe_golf_courses_v2', JSON.stringify(customGolfCourseMap));
            alert('삭제되었습니다.');
            updateCourseDropdown();
            updateManageCourseDropdown();
        }
    }

function getClubActualAvgDistance(clubName) {
      let dSum = 0, count = 0;
      roundHistoryDatabase.forEach(round => {
        if(round.shotDetails) Object.entries(round.shotDetails).forEach(([h, rawShots]) => {
          const shots = (rawShots || []).filter(sh => sh && !sh.isMulligan);
          shots.forEach((s, idx) => {
          let dTraveled = getShotTraveledDistance(s, shots[idx+1]);
          let isDead = shots[idx+1] && (isPenalty(shots[idx+1].club) || isSpecialTee(shots[idx+1].club));
          
          let nClub = s.club;
          let traj = s.trajectory || 'ST';

          if(nClub === clubName && dTraveled > 0 && !isPutter(nClub) && !isHoleIn(nClub) && !isConcede(nClub) && !isPenalty(nClub) && !isSpecialTee(nClub) && !isDead && traj !== 'TP' && traj !== 'DF' && traj !== 'AP') { 
              let normDist = getNormalizedDistance(dTraveled, nClub, traj, h, round, s);
              dSum += normDist; 
              count++; 
          }
        });
        });
      });
      (practiceShotsDatabase || []).forEach(p => {
        if (p && p.club === clubName && parseFloat(p.distance) > 0) {
          dSum += parseFloat(p.distance);
          count++;
        }
      });
      return count > 0 ? (dSum / count).toFixed(1) : 0;
    }

    function renderMyClubsList() {
      const container = document.getElementById('my-clubs-container'); container.innerHTML = '';
      myClubs.forEach((club, index) => {
        const avgDist = parseFloat(getClubActualAvgDistance(club.name)) || 0;
        const isPt = isPutter(club.name);
        const dispCfg = isPt ? toDisplayPutt(club.distance, 0) : toDisplayField(club.distance, 0);
        const dispAvg = avgDist > 0 ? (isPt ? fmtPuttDist(avgDist, 1) : fmtFieldDist(avgDist, 1)) : '-';
        const tr = document.createElement('tr');
        tr.innerHTML = `<td class="py-1 px-1 text-center border-b"><div class="flex flex-col items-center gap-0.5"><button onclick="moveClub(${index}, -1)" class="text-gray-400 bg-gray-100 rounded px-1 text-[10px]">▲</button><button onclick="moveClub(${index}, 1)" class="text-gray-400 bg-gray-100 rounded px-1 text-[10px]">▼</button></div></td>
          <td class="py-1 px-1 border-b"><input type="text" value="${club.name}" onchange="updateClubData(${index}, 'name', this.value)" class="w-full border rounded p-1 text-xs font-bold text-gray-700"></td>
          <td class="py-1 px-1 border-b"><input type="number" value="${dispCfg}" onchange="updateClubData(${index}, 'distance', this.value)" class="w-full border rounded p-1 text-xs font-bold text-center text-blue-600"></td>
          <td class="py-1 px-1 border-b text-center font-black text-emerald-600">${dispAvg}</td>
          <td class="py-1 px-1 border-b text-center"><button onclick="deleteClub(${index})" class="text-red-400 font-bold px-2 text-base hover:text-red-600">×</button></td>`;
        container.appendChild(tr);
      });
    }

    function updateClubData(idx, field, val) {
      if (field === 'distance') {
        const isPt = isPutter(myClubs[idx].name);
        val = isPt ? Math.round(fromInputPutt(val, 1)) : Math.round(fromInputField(val, 1));
      }
      myClubs[idx][field] = val;
    }
    function moveClub(idx, dir) { if(idx + dir < 0 || idx + dir >= myClubs.length) return; const t = myClubs[idx]; myClubs[idx] = myClubs[idx + dir]; myClubs[idx + dir] = t; renderMyClubsList(); }
    function deleteClub(idx) { if(!confirm("삭제하시겠습니까?")) return; myClubs.splice(idx, 1); renderMyClubsList(); }
    function addMyClub() { myClubs.push({ id: Date.now(), name: "새 클럽", distance: 100 }); renderMyClubsList(); }
    function saveMyClubs() { myClubs = myClubs.filter(c => c.name.trim() !== ""); localStorage.setItem('vibe_golf_my_clubs', JSON.stringify(myClubs)); }


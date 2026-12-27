// CHANG Golf Shot Tracker Pro v7.5 — Round Tracker, Scorecard, Yardage Book & Shot Input Modal

    function getYardageNoteKey(courseName, subCourseName, subHoleNum) {
        return `${courseName || ''}::${subCourseName || ''}::${subHoleNum}`;
    }

    function getCurrentHoleCourseContext() {
        const courseName = document.getElementById('round-course-name') ? document.getElementById('round-course-name').value : '';
        const frontName = document.getElementById('round-course-front') ? (document.getElementById('round-course-front').value || 'OUT') : 'OUT';
        const backName = document.getElementById('round-course-back') ? (document.getElementById('round-course-back').value || 'IN') : 'IN';
        const isFront = currentHole <= 9;
        const subCourseName = isFront ? frontName : backName;
        const subHoleNum = isFront ? currentHole : (currentHole - 9);
        return { courseName, subCourseName, subHoleNum };
    }

    function renderCurrentHoleYardageBook() {
        const statsEl = document.getElementById('yardage-past-stats');
        const badgeEl = document.getElementById('yardage-hole-badge');
        const inputEl = document.getElementById('hole-yardage-note');
        const statusEl = document.getElementById('yardage-save-status');
        if (!statsEl || !inputEl) return;
        if (statusEl) statusEl.classList.add('hidden');

        const { courseName, subCourseName, subHoleNum } = getCurrentHoleCourseContext();
        const key = getYardageNoteKey(courseName, subCourseName, subHoleNum);
        inputEl.value = yardageNotesMap[key] || '';

        syncLocalDatabase();
        let visits = 0, overSum = 0, bestScore = 99, worstScore = 0, penCount = 0;

        roundHistoryDatabase.forEach(r => {
            if (!r || r.courseName !== courseName) return;
            if (currentEditingRoundId && r.id === currentEditingRoundId) return;

            const matchPositions = [];
            if ((r.courseFront || 'OUT') === subCourseName) matchPositions.push(subHoleNum);
            if ((r.courseBack || 'IN') === subCourseName) matchPositions.push(subHoleNum + 9);

            matchPositions.forEach(hIdx => {
                const s = r.scores ? r.scores[hIdx] : 0;
                const p = r.pars ? (r.pars[hIdx] || 4) : 4;
                if (s && s > 0) {
                    visits++;
                    overSum += (s - p);
                    if (s < bestScore) bestScore = s;
                    if (s > worstScore) worstScore = s;
                    const shots = r.shotDetails ? (r.shotDetails[hIdx] || []) : [];
                    if (shots.some(sh => !sh.isMulligan && isPenalty(sh.club))) penCount++;
                }
            });
        });

        if (visits === 0) {
            statsEl.innerHTML = `<span class="text-slate-400">🆕 ${subCourseName} ${subHoleNum}H 첫 방문 · 공략 메모를 남겨두세요</span>`;
            if (badgeEl) badgeEl.classList.add('hidden');
        } else {
            const avgOver = overSum / visits;
            const avgOverTxt = avgOver > 0 ? `+${avgOver.toFixed(1)}` : (avgOver < 0 ? `${avgOver.toFixed(1)}` : 'E');
            const penTxt = penCount > 0 ? ` · 벌타 ${penCount}회` : '';
            statsEl.innerHTML = `📊 ${subCourseName} ${subHoleNum}H 과거 <b>${visits}회</b> 평균 <b class="${avgOver >= 1 ? 'text-red-400' : (avgOver <= 0.2 ? 'text-emerald-400' : 'text-amber-300')}">${avgOverTxt}</b> <span class="text-slate-400">(최고${bestScore}/최악${worstScore}${penTxt})</span>`;
            if (badgeEl) {
                if (avgOver >= 1.0 || (penCount / visits) >= 0.35) {
                    badgeEl.innerText = '🚨 마의 홀';
                    badgeEl.className = 'text-[9px] font-black px-1.5 py-0.5 rounded-full whitespace-nowrap bg-red-500/25 text-red-300 border border-red-400/60';
                } else if (avgOver <= 0.2) {
                    badgeEl.innerText = '✅ 효자 홀';
                    badgeEl.className = 'text-[9px] font-black px-1.5 py-0.5 rounded-full whitespace-nowrap bg-emerald-500/25 text-emerald-300 border border-emerald-400/60';
                } else {
                    badgeEl.classList.add('hidden');
                }
            }
        }
    }

    window.saveCurrentHoleYardageNote = function() {
        const inputEl = document.getElementById('hole-yardage-note');
        const statusEl = document.getElementById('yardage-save-status');
        if (!inputEl) return;
        const { courseName, subCourseName, subHoleNum } = getCurrentHoleCourseContext();
        if (!courseName) return;
        const key = getYardageNoteKey(courseName, subCourseName, subHoleNum);
        const val = inputEl.value.trim();
        if (val) yardageNotesMap[key] = val;
        else delete yardageNotesMap[key];
        localStorage.setItem('vibe_golf_yardage_notes', JSON.stringify(yardageNotesMap));
        if (statusEl) {
            statusEl.classList.remove('hidden');
            clearTimeout(window._yardageSaveTimer);
            window._yardageSaveTimer = setTimeout(() => statusEl.classList.add('hidden'), 1500);
        }
    };


    window.goToAnalysisFromHistory = function(roundId) {
      switchTab(3); document.getElementById('filter-analysis-year').value = "ALL"; document.getElementById('filter-analysis-course').value = "ALL";
      runAnalysisDataPipeline(); const selector = document.getElementById('analysis-round-selector');
      if (selector) { selector.value = roundId; loadTargetRoundAnalysisData(); }
    };

    window.goToEditFromAnalysis = function() {
      const roundId = document.getElementById('analysis-round-selector').value;
      if (roundId) { editSelectedRoundData(roundId); switchTab(2); }
    };

    function buildRoundHistoryListView() {
      syncLocalDatabase();
      const container = document.getElementById('history-cards-container'); container.innerHTML = '';
      if(roundHistoryDatabase.length === 0) {
        container.innerHTML = `<div class="bg-white p-6 rounded-xl border text-center text-xs text-gray-400 font-bold">저장된 라운드 기록이 없습니다.</div>`; return;
      }

      const sortMode = document.getElementById('history-sort') ? document.getElementById('history-sort').value : 'date_desc';
      let sortedRounds = [...roundHistoryDatabase];
      if(sortMode === 'date_desc') sortedRounds.sort((a,b) => new Date(b.date) - new Date(a.date));
      else if(sortMode === 'date_asc') sortedRounds.sort((a,b) => new Date(a.date) - new Date(b.date));
      else if(sortMode === 'course') sortedRounds.sort((a,b) => a.courseName.localeCompare(b.courseName));

      let currentYear = null;
      sortedRounds.forEach(round => {
        const roundYear = round.date ? round.date.substring(0, 4) : "알수없음";
        if(sortMode.includes('date') && roundYear !== currentYear) {
          currentYear = roundYear;
          const yearDiv = document.createElement('div'); yearDiv.className = "flex items-center gap-2 pt-2 pb-1";
          yearDiv.innerHTML = `<div class="w-full border-t border-gray-300"></div><span class="whitespace-nowrap text-[10px] font-black text-gray-400 bg-gray-100 px-2 py-0.5 rounded-full">${currentYear}년</span><div class="w-full border-t border-gray-300"></div>`;
          container.appendChild(yearDiv);
        }

        const div = document.createElement('div');
        div.className = "bg-white p-3.5 rounded-xl border border-gray-200 shadow-sm flex justify-between items-center";
        
        // 🔍 돋보기 아이콘 정의
        const searchIcon = `<svg xmlns="http://www.w3.org/2000/svg" class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>`;
        const delIcon = `<svg xmlns="http://www.w3.org/2000/svg" class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>`;

        let courseSubText = "";
        if (round.courseFront && round.courseBack) courseSubText = ` <span class="text-[11px] text-gray-500 font-semibold ml-1 tracking-tighter">(${round.courseFront}, ${round.courseBack})</span>`;

        const hEnv = getRoundEnvironment(round);
        const hTags = [];
        if (hEnv.tee !== 'White') hTags.push(`${TEE_LABEL_MAP[hEnv.tee].icon}${TEE_LABEL_MAP[hEnv.tee].short}`);
        if (hEnv.weather && typeof hEnv.weather.tempC === 'number') hTags.push(`${hEnv.weather.weatherIcon || '🌤️'}${Math.round(hEnv.weather.tempC)}°C`);
        if (hEnv.weather && typeof hEnv.weather.windSpeedMs === 'number') {
            hTags.push(formatWindStatusWithSpeed(hEnv.wind, hEnv.weather, true));
        } else if (hEnv.wind !== '없음') {
            hTags.push(`💨${hEnv.wind}`);
        }
        if (hEnv.greenSpeed !== '보통') hTags.push(`${GREEN_SPEED_MAP[hEnv.greenSpeed].icon}${GREEN_SPEED_MAP[hEnv.greenSpeed].short}`);
        const hTagsHtml = hTags.length > 0 ? ` <span class="text-[9px] text-sky-600 font-bold ml-1">${hTags.join(' ')}</span>` : '';

        div.innerHTML = `
          <div class="space-y-0.5 cursor-pointer flex-1" onclick="editSelectedRoundData('${round.id}')">
            <h4 class="text-sm font-black text-gray-800 tracking-tight flex items-center flex-wrap">${round.courseName}${courseSubText}</h4>
            <p class="text-[11px] font-semibold text-gray-400">📅 ${round.date} ${round.time ? '| ⏰ ' + round.time : ''}${hTagsHtml}</p>
          </div>
          <div class="flex items-center gap-3">
            <div class="text-right"><span class="text-[10px] text-gray-400 font-bold block">SCORE</span><span class="text-base font-black text-emerald-600">${round.totalScore}타</span></div>
            <div class="flex flex-col gap-1 border-l pl-2 border-gray-100">
              <button onclick="goToAnalysisFromHistory('${round.id}')" class="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded transition-colors" title="분석">${searchIcon}</button>
              <button onclick="deleteSelectedRoundData('${round.id}')" class="p-1.5 bg-red-50 hover:bg-red-100 text-red-500 rounded transition-colors" title="삭제">${delIcon}</button>
            </div>
          </div>
        `;
        container.appendChild(div);
      });
    }

    window.updateCourseDropdown = function() {
      const regionSelect = document.getElementById('round-region').value;
      const courseSelect = document.getElementById('round-course-name');
      courseSelect.innerHTML = '';
      
      // 이름순(가나다순) 정렬 적용
      const courses = [...(customGolfCourseMap[regionSelect] || [])].sort((a, b) => a.name.localeCompare(b.name));
      
      courses.forEach(c => {
        const opt = document.createElement('option'); opt.value = c.name; opt.innerText = c.name; courseSelect.appendChild(opt);
      });
      updateSubCourseDropdowns();
    };

    window.updateSubCourseDropdowns = function() {
      const region = document.getElementById('round-region').value;
      const courseName = document.getElementById('round-course-name').value;
      const courseObj = (customGolfCourseMap[region] || []).find(c => c.name === courseName);
      const subCourses = courseObj && courseObj.courses && courseObj.courses.length > 0 ? courseObj.courses : ["OUT", "IN"];
      const frontSelect = document.getElementById('round-course-front'); const backSelect = document.getElementById('round-course-back');
      
      frontSelect.innerHTML = ''; backSelect.innerHTML = '';
      subCourses.forEach(c => {
        const name = typeof c === 'string' ? c : c.name;
        const opt1 = document.createElement('option'); opt1.value = name; opt1.innerText = name; frontSelect.appendChild(opt1);
        const opt2 = document.createElement('option'); opt2.value = name; opt2.innerText = name; backSelect.appendChild(opt2);
      });
      if(subCourses.length > 1) backSelect.selectedIndex = 1;
      if(window.updateRoundRatingPreview) updateRoundRatingPreview();
      if(window.onRoundWeatherSourceChanged) onRoundWeatherSourceChanged();
    };

    function handleParChange() { syncHoleParToCard(); updateHoleView(); }
    function syncHoleParToCard() {
      const selectedPar = parseInt(document.getElementById('hole-par').value);
      parBoardData[currentHole] = selectedPar; document.getElementById(`par-h${currentHole}`).innerText = selectedPar; calculateTotalPars();
    }
    
    function calculateTotalPars() {
      let outPar = 0; let inPar = 0;
      for(let i=1; i<=9; i++) outPar += parBoardData[i]; for(let i=10; i<=18; i++) inPar += parBoardData[i];
      document.getElementById('par-out-sum').innerText = outPar; document.getElementById('par-in-sum').innerText = inPar;
    }


    window.isEditingTrackerInfo = false;
    window.trackerEditOrigCourseKey = '';

    function startBrandNewRound() {
      currentEditingRoundId = null; currentHole = 1;
      window.isEditingTrackerInfo = false;
      window.trackerEditOrigCourseKey = '';
      document.getElementById('round-date').value = new Date().toISOString().split('T')[0];
      document.getElementById('round-time').value = "07:00";
      document.getElementById('round-tee').value = window.playerDefaultTee || "White";
      document.getElementById('round-wind').value = "없음";
      document.getElementById('round-green-speed').value = "보통";
      window.currentRoundWeather = null;
      autoUpdateSeasonFromDate();
      document.getElementById('round-setting-title').innerText = "📋 새 라운드 등록";
      document.getElementById('btn-activate-tracker').innerText = "⚙️ 샷 트래커 활성화 (시작)";
      updateCourseDropdown();

      scoreBoardData = Array(19).fill(0); parBoardData = [0, 4, 4, 3, 4, 5, 4, 3, 4, 5, 4, 4, 3, 4, 4, 5, 4, 3, 5];
      window.currentRoundHoleShots = {}; window.currentRoundPins = {}; window.currentRoundLayouts = {}; window.currentRoundElevations = {}; window.currentRoundGreenTypes = {}; window.currentRoundGreenDiffs = {}; window.lastSelectedPin = "중핀"; window.lastSelectedGreen = "좌그린";

      for(let i=1; i<=18; i++) { renderScoreBadge(i, 0, parBoardData[i]); document.getElementById(`par-h${i}`).innerText = parBoardData[i]; }
      calculateTotalPars();
      document.getElementById('round-history-list-view').classList.add('hidden');
      document.getElementById('round-info-setting-box').classList.remove('hidden');
      updateRoundWindBadge();
      fetchRoundWeatherAuto(false);
    }

    function editRoundInfoInTracker() {
      window.isEditingTrackerInfo = true;
      window.trackerEditOrigCourseKey = [
          document.getElementById('round-course-name').value,
          document.getElementById('round-course-front').value,
          document.getElementById('round-course-back').value
      ].join('|');
      document.getElementById('shot-tracker-box').classList.add('hidden'); document.getElementById('live-scoreboard-box').classList.add('hidden'); document.getElementById('round-info-summary-bar').classList.add('hidden');
      document.getElementById('round-setting-title').innerText = "📋 라운드 정보 수정"; document.getElementById('btn-activate-tracker').innerText = "💾 수정 내용 적용 및 돌아가기";
      document.getElementById('round-info-setting-box').classList.remove('hidden');
    }

    window.handleActivateTrackerBtn = function() {
      if (window.isEditingTrackerInfo) {
          const newCourseKey = [
              document.getElementById('round-course-name').value,
              document.getElementById('round-course-front').value,
              document.getElementById('round-course-back').value
          ].join('|');
          const courseChanged = (newCourseKey !== window.trackerEditOrigCourseKey);
          window.isEditingTrackerInfo = false;
          // 코스 자체가 바뀐 게 아니라면(티박스/바람/그린/날짜만 수정) 기존 홀 설정과 샷 데이터를 보존
          activateShotTracker(!courseChanged);
      } else {
          activateShotTracker(false);
      }
    };

    function cancelRoundCreation() {
      document.getElementById('round-info-setting-box').classList.add('hidden');
      if (window.isEditingTrackerInfo || document.getElementById('btn-activate-tracker').innerText.includes('적용')) {
          window.isEditingTrackerInfo = false;
          activateShotTracker(true);
      } else {
          document.getElementById('round-history-list-view').classList.remove('hidden'); buildRoundHistoryListView();
      }
    }

window.activateShotTracker = function(isResume) {
      const teeKey = document.getElementById('round-tee') ? document.getElementById('round-tee').value : 'White';
      const teeMeta = TEE_LABEL_MAP[teeKey] || TEE_LABEL_MAP.White;
      document.getElementById('summary-golf-course').innerText = `${teeMeta.icon} ${document.getElementById('round-course-name').value || "골프장"}`;
      document.getElementById('summary-date').innerText = document.getElementById('round-date').value;
      updateTrackerSummaryWeatherLine();
      const frontName = document.getElementById('round-course-front').value || 'OUT'; const backName = document.getElementById('round-course-back').value || 'IN';
      document.getElementById('tracker-course-front').innerText = frontName; document.getElementById('tracker-course-back').innerText = backName;

      const region = document.getElementById('round-region').value;
      const courseName = document.getElementById('round-course-name').value;
      const courseObj = (customGolfCourseMap[region] || []).find(c => c.name === courseName);
      
      let frontPars = [4,4,3,4,5,4,3,4,5], frontDists = [340,340,140,340,480,340,140,340,480];
      let frontLayouts = Array(9).fill('스트레이트'), frontElevations = Array(9).fill(0), frontGreens = Array(9).fill('원'), frontGreenDiffs = Array(9).fill('보통');
      let backPars = [4,4,3,4,4,5,4,3,5], backDists = [340,340,140,340,340,480,340,140,480];
      let backLayouts = Array(9).fill('스트레이트'), backElevations = Array(9).fill(0), backGreens = Array(9).fill('원'), backGreenDiffs = Array(9).fill('보통');

      if (courseObj && courseObj.courses) {
          const fCourse = courseObj.courses.find(c => (typeof c === 'object' && c.name === frontName));
          if (fCourse) {
              if (fCourse.pars) frontPars = fCourse.pars;
              if ((teeKey === 'Black' || teeKey === 'Blue') && fCourse.backDistances && fCourse.backDistances.some(v => v)) frontDists = fCourse.backDistances;
              else if (teeKey === 'Red' && fCourse.frontDistances && fCourse.frontDistances.some(v => v)) frontDists = fCourse.frontDistances;
              else if (fCourse.distances) frontDists = fCourse.distances;
              if (fCourse.layouts) frontLayouts = fCourse.layouts;
              if (fCourse.elevations) frontElevations = fCourse.elevations;
              if (fCourse.greenTypes) frontGreens = fCourse.greenTypes;
              if (fCourse.greenDiffs) frontGreenDiffs = fCourse.greenDiffs;
          }
          const bCourse = courseObj.courses.find(c => (typeof c === 'object' && c.name === backName));
          if (bCourse) {
              if (bCourse.pars) backPars = bCourse.pars;
              if ((teeKey === 'Black' || teeKey === 'Blue') && bCourse.backDistances && bCourse.backDistances.some(v => v)) backDists = bCourse.backDistances;
              else if (teeKey === 'Red' && bCourse.frontDistances && bCourse.frontDistances.some(v => v)) backDists = bCourse.frontDistances;
              else if (bCourse.distances) backDists = bCourse.distances;
              if (bCourse.layouts) backLayouts = bCourse.layouts;
              if (bCourse.elevations) backElevations = bCourse.elevations;
              if (bCourse.greenTypes) backGreens = bCourse.greenTypes;
              if (bCourse.greenDiffs) backGreenDiffs = bCourse.greenDiffs;
          }
      }

      // 좌/우 그린 전환 시 참조할 원본 코스 거리 문자열은 항상 최신 코스로 동기화
      window.rawHoleDistances = [0, ...frontDists, ...backDists];

      if (isResume !== true) { 
          parBoardData = [0, ...frontPars, ...backPars]; 
          
          holeDistanceCache = window.rawHoleDistances.map(d => {
              if (typeof d === 'string' && d.includes('/')) return parseFloat(d.split('/')[0]);
              return parseFloat(d) || 340;
          });
          
          // 레이아웃 데이터 연동
          let combinedLayouts = [0, ...frontLayouts, ...backLayouts];
          window.currentRoundLayouts = {};
          for(let i=1; i<=18; i++) window.currentRoundLayouts[i] = combinedLayouts[i];

          // 경사도 데이터 연동
          let combinedElevations = [0, ...frontElevations, ...backElevations];
          window.currentRoundElevations = {};
          for(let i=1; i<=18; i++) window.currentRoundElevations[i] = combinedElevations[i];

          // 그린 타입 데이터 연동
          let combinedGreens = [0, ...frontGreens, ...backGreens];
          window.currentRoundGreenTypes = {};
          for(let i=1; i<=18; i++) window.currentRoundGreenTypes[i] = combinedGreens[i];

          // 홀별 그린 난이도 데이터 연동
          let combinedGreenDiffs = [0, ...frontGreenDiffs, ...backGreenDiffs];
          window.currentRoundGreenDiffs = {};
          for(let i=1; i<=18; i++) window.currentRoundGreenDiffs[i] = combinedGreenDiffs[i] || '보통';
      } else {
          // 기존 라운드 재편집 시 홀별 그린 난이도가 비어 있으면 코스 기본값으로 보충
          if (!window.currentRoundGreenDiffs || Object.keys(window.currentRoundGreenDiffs).length === 0) {
              let combinedGreenDiffs = [0, ...frontGreenDiffs, ...backGreenDiffs];
              window.currentRoundGreenDiffs = {};
              for(let i=1; i<=18; i++) window.currentRoundGreenDiffs[i] = combinedGreenDiffs[i] || '보통';
          }
      }

      for(let i=1; i<=18; i++) {
         document.getElementById(`par-h${i}`).innerText = parBoardData[i];
         renderScoreBadge(i, scoreBoardData[i], parBoardData[i]);
      }
      calculateTotalPars();

      document.getElementById('round-info-setting-box').classList.add('hidden'); document.getElementById('round-info-summary-bar').classList.remove('hidden');
      document.getElementById('shot-tracker-box').classList.remove('hidden'); document.getElementById('live-scoreboard-box').classList.remove('hidden');
      if (!currentHole) currentHole = 1; updateHoleView();
    };

    function navigateHole(offset) {
      saveCurrentHoleDataSilent();
      if (currentHole === 18 && offset === 1) {
        if(confirm("🎉 18홀 기록이 모두 완료되었습니다. 결과를 저장하시겠습니까?")) { pushRoundToDatabase(); exitCurrentRoundView(true); return; }
      }
      currentHole += offset; if (currentHole < 1) currentHole = 18; else if (currentHole > 18) currentHole = 1; updateHoleView();
    }

    function jumpToHole(holeNum) {
      if(!document.getElementById('shot-tracker-box').classList.contains('hidden')) { saveCurrentHoleDataSilent(); } 
      currentHole = holeNum; updateHoleView();
    }

    function exitCurrentRoundViewBtn() { saveCurrentHoleDataSilent(); exitCurrentRoundView(false); }
    
    window.handleLayoutChange = function() { saveCurrentHoleDataSilent(); };
    window.handleElevationChange = function() { saveCurrentHoleDataSilent(); };
    
    window.handleGreenChange = function() {
        window.lastSelectedGreen = document.getElementById('hole-green-type').value;
        if(!window.currentRoundGreenTypes) window.currentRoundGreenTypes = {};
        window.currentRoundGreenTypes[currentHole] = window.lastSelectedGreen;

        // 좌/우 그린 전환 시 해당 그린의 원본 거리로 갱신
        if (window.rawHoleDistances && window.rawHoleDistances[currentHole]) {
            const rawD = String(window.rawHoleDistances[currentHole]);
            if (rawD.includes('/')) {
                const parts = rawD.split('/');
                const newDist = window.lastSelectedGreen === '우그린' ? (parseFloat(parts[1]) || parseFloat(parts[0])) : parseFloat(parts[0]);
                if (newDist > 0) {
                    holeDistanceCache[currentHole] = newDist;
                    document.getElementById('hole-distance').value = toDisplayField(newDist, 0);
                    handlePinChange();
                    return;
                }
            }
        }
        saveCurrentHoleDataSilent();
        updateHoleView();
    };

    window.toggleCurrentHoleGreenDiff = function() {
        if (!window.currentRoundGreenDiffs) window.currentRoundGreenDiffs = {};
        const cur = window.currentRoundGreenDiffs[currentHole] === '어려움' ? '보통' : '어려움';
        window.currentRoundGreenDiffs[currentHole] = cur;
        renderCurrentHoleGreenDiffBadge();
        saveCurrentHoleDataSilent();
    };

    function renderCurrentHoleGreenDiffBadge() {
        const btn = document.getElementById('hole-green-diff-btn');
        if (!btn) return;
        const val = (window.currentRoundGreenDiffs && window.currentRoundGreenDiffs[currentHole] === '어려움') ? '어려움' : '보통';
        if (val === '어려움') {
            btn.innerHTML = `<span class="inline-block w-1.5 h-1.5 rounded-full bg-red-500 mr-0.5 align-middle"></span>어려움`;
            btn.className = "text-[8.5px] px-1.5 py-0 rounded font-black border bg-red-50 text-red-600 border-red-300 leading-tight";
        } else {
            btn.innerHTML = `<span class="inline-block w-1.5 h-1.5 rounded-full bg-emerald-500 mr-0.5 align-middle"></span>보통`;
            btn.className = "text-[8.5px] px-1.5 py-0 rounded font-bold border bg-emerald-50 text-emerald-700 border-emerald-200 leading-tight";
        }
    }

    window.handlePinChange = function() {
        window.lastSelectedPin = document.getElementById('hole-pin').value;
        if(!window.currentRoundPins) window.currentRoundPins = {};
        window.currentRoundPins[currentHole] = window.lastSelectedPin;

        let shots = window.currentRoundHoleShots[currentHole];
        if (shots && shots.length > 0) {
            let base = holeDistanceCache[currentHole] || 340;
            if (window.lastSelectedPin === '앞핀') base -= 10;
            else if (window.lastSelectedPin === '백핀') base += 10;
            
            for (let i = 0; i < shots.length; i++) {
                shots[i].distance = base;
                if (!shots[i].isMulligan) break;
            }
            saveCurrentHoleDataSilent();
            updateHoleView();
        } else {
            saveCurrentHoleDataSilent();
        }
    };

window.handleHoleDistanceChange = function() { 
      let rawInput = parseFloat(document.getElementById('hole-distance').value);
      let distM = (!isNaN(rawInput) && rawInput > 0) ? fromInputField(rawInput, 1) : 340;
      holeDistanceCache[currentHole] = Math.round(distM * 10) / 10; 
      handlePinChange(); 
    };
    function updateHoleView() {
      document.getElementById('current-hole-title').innerText = `⛳ ${currentHole}번 홀`;
      if(document.getElementById('hole-layout')) document.getElementById('hole-layout').value = (window.currentRoundLayouts && window.currentRoundLayouts[currentHole]) ? window.currentRoundLayouts[currentHole] : '스트레이트';
      if(document.getElementById('hole-elevation')) document.getElementById('hole-elevation').value = (window.currentRoundElevations && window.currentRoundElevations[currentHole]) ? window.currentRoundElevations[currentHole] : '0';
      
      let greenBase = (window.currentRoundGreenTypes && window.currentRoundGreenTypes[currentHole]) ? window.currentRoundGreenTypes[currentHole] : '원';
      let greenSel = document.getElementById('hole-green-type');
      let justResolvedTwoGreen = false;
      if(greenBase === '원' || greenBase === '원그린') {
          greenSel.innerHTML = '<option value="원그린">⛳ 원그린</option>';
          greenSel.value = '원그린';
          greenSel.disabled = true;
          greenSel.classList.add('opacity-50');
      } else {
          greenSel.innerHTML = '<option value="좌그린">⛳ 좌그린</option><option value="우그린">⛳ 우그린</option>';
          greenSel.disabled = false;
          greenSel.classList.remove('opacity-50');
          let restoredGreen = greenBase;
          if (greenBase === '좌/우') {
              restoredGreen = (window.lastSelectedGreen === '우그린') ? '우그린' : '좌그린';
              justResolvedTwoGreen = true;
          }
          if(restoredGreen !== '좌그린' && restoredGreen !== '우그린') restoredGreen = '좌그린';
          greenSel.value = restoredGreen;
          window.currentRoundGreenTypes[currentHole] = restoredGreen;
      }

      renderCurrentHoleGreenDiffBadge();
      renderCurrentHoleYardageBook();
      document.getElementById('hole-par').value = parBoardData[currentHole]; 
      
      // 좌/우 투그린이 처음 열릴 때만 이전 홀 선택(좌/우)에 맞는 거리를 적용하고, 그 외엔 저장된 holeDistanceCache 유지
      let displayDist = holeDistanceCache[currentHole];
      if (justResolvedTwoGreen && window.rawHoleDistances && window.rawHoleDistances[currentHole]) {
          let rawD = String(window.rawHoleDistances[currentHole]);
          if (rawD.includes('/')) {
              let parts = rawD.split('/');
              let resolved = greenSel.value === '우그린' ? (parseFloat(parts[1]) || parseFloat(parts[0])) : parseFloat(parts[0]);
              if (resolved > 0) {
                  displayDist = resolved;
                  holeDistanceCache[currentHole] = resolved;
              }
          }
      }
      const holeDistLbl = document.getElementById('hole-dist-unit-label');
      if (holeDistLbl) holeDistLbl.innerText = `전체거리(${getFieldUnit(true)})`;
      document.getElementById('hole-distance').value = toDisplayField(displayDist, 0);
      
      document.getElementById('hole-pin').value = (window.currentRoundPins && window.currentRoundPins[currentHole]) ? window.currentRoundPins[currentHole] : (window.lastSelectedPin || "중핀");

      for(let i=1; i<=18; i++) {
        const td = document.getElementById(`td-h${i}`);
        if(td) i === currentHole ? td.classList.add('current-hole-highlight') : td.classList.remove('current-hole-highlight');
      }

      const container = document.getElementById('shot-rows-container'); container.innerHTML = '';
      
      let shots = window.currentRoundHoleShots[currentHole] || [];
      
      if (shots.length === 0) {
          const currentPar = parBoardData[currentHole]; 
          const defaultDriver = myClubs.find(c => isDriver(c.name))?.name || myClubs[0]?.name;
          const defaultIron = myClubs.find(c => c.name.includes("7번") || c.name.toUpperCase() === "7I")?.name || myClubs[Math.floor(myClubs.length/2)]?.name;
          const defaultPutter = myClubs.find(c => isPutter(c.name))?.name || myClubs[myClubs.length-1]?.name;
          
          let baseDist = holeDistanceCache[currentHole] || 340;
          let pin = document.getElementById('hole-pin').value;
          if (pin === '앞핀') baseDist -= 10; else if (pin === '백핀') baseDist += 10;

          if (currentPar === 3) {
             shots.push({club: defaultIron, distance: baseDist, trajectory: "ST", landing: "TEE", puttResult: "", isMulligan: false});
          } else {
             shots.push({club: defaultDriver, distance: baseDist, trajectory: "ST", landing: "TEE", puttResult: "", isMulligan: false});
          }
          window.currentRoundHoleShots[currentHole] = shots;
          saveCurrentHoleDataSilent(); 
      }
      
      shots.forEach((shot, idx) => {
         const tr = document.createElement('tr'); 
         tr.className = `border-b transition-colors cursor-pointer ${shot.isMulligan ? 'opacity-50 bg-gray-100' : 'hover:bg-gray-50'}`;
         tr.onclick = () => openShotModal(idx);
         
         let orderHtml = `<span class="shot-order-label text-[9px] font-bold text-gray-500"></span>`;
         if(shot.isMulligan) orderHtml = `<span class="text-red-500 font-black text-[9px]">MG</span>`;
         
         let lieColHtml = formatLie(shot.landing);
         const subTags = [];
         if (shot.windDir && shot.windDir !== '무') {
            const wShort = shot.windDir === '슬라이스' ? 'SL' : (shot.windDir === '훅' ? 'HK' : shot.windDir);
            subTags.push(`<span class="text-sky-600">💨${wShort}</span>`);
         }
         if (shot.undulation && shot.undulation !== '평지') {
            const uShortMap = { '오르막': '오름', '내리막': '내림', '발끝오르막': '발↑', '발끝내리막': '발↓', '트러블': '트러블' };
            subTags.push(`<span class="text-amber-600">${uShortMap[shot.undulation] || shot.undulation}</span>`);
         }
         if (shot.targetMiss) {
            const tmShortMap = { OL:'좌·김', OC:'김', OR:'우·김', ML:'좌측', MR:'우측', SL:'좌·짧', SC:'짧음', SR:'우·짧', TL:'좌심함', TR:'우심함' };
            subTags.push(`<span class="text-rose-600 font-black">${tmShortMap[shot.targetMiss] || shot.targetMiss}</span>`);
         }
         if (shot.shortSide) {
            subTags.push(`<span class="text-red-600 font-black">숏</span>`);
         }
         if (shot.shotElev !== null && shot.shotElev !== undefined && !isNaN(shot.shotElev) && parseInt(shot.shotElev, 10) !== 0) {
            const se = parseInt(shot.shotElev, 10);
            subTags.push(`<span class="text-blue-600 font-bold">${se > 0 ? '+' : ''}${se}m</span>`);
         }
         if (Array.isArray(shot.terrainTags) && shot.terrainTags.length > 0) {
            subTags.push(`<span class="text-emerald-700 font-bold">${shot.terrainTags.join('·')}</span>`);
         }
         if (subTags.length > 0) {
            lieColHtml += `<br><span class="text-[8px] font-bold tracking-tighter">${subTags.join('·')}</span>`;
         }
         if (shot.puttResult) {
            const pr = shot.puttResult;
            const prMap = { OL:'좌·김', OC:'김', OR:'우·김', ML:'좌측', MR:'우측', SL:'좌·짧', SC:'짧음', SR:'우·짧', PUL:'당김', PSH:'밀림' };
            let pCol = 'text-purple-600';
            if (pr === 'SHT' || pr.startsWith('S')) pCol = 'text-blue-500';
            else if (pr === 'LNG' || pr.startsWith('O')) pCol = 'text-red-500';
            else if (pr === 'PRO' || pr === 'PUL') pCol = 'text-purple-500';
            else if (pr === 'AMA' || pr === 'PSH') pCol = 'text-orange-500';
            const prLabel = prMap[pr] || pr;
            const causeShort = shot.puttCause === 'LINE' ? '·라인' : (shot.puttCause === 'SWING' ? '·스윙' : (shot.puttCause === 'SPEED' ? '·스피드' : ''));
            lieColHtml += `<br><span class="${pCol} font-black text-[9px]">${prLabel}${causeShort}</span>`;
         }

         tr.innerHTML = `
            <td class="py-2.5 text-center w-[10%] active:bg-gray-200" onclick="event.stopPropagation(); toggleMulligan(${idx});">${orderHtml}</td>
            <td class="py-2.5 pl-0.5 w-[22%] font-black text-[12px] sm:text-xs text-gray-800">${shot.club}</td>
            <td class="py-2.5 w-[18%] font-black text-center text-emerald-700 text-[12px] sm:text-xs leading-tight">${(isPutter(shot.club) || isConcede(shot.club) || isHoleIn(shot.club)) ? fmtPuttDist(shot.distance, 1) : fmtFieldDist(shot.distance, 0)}${(shot.gpsDistance && parseFloat(shot.gpsDistance) > 0) ? `<br><span class="text-[8.5px] font-black text-indigo-600">📍${fmtFieldDist(shot.gpsDistance, 0)}</span>` : ''}</td>
            <td class="py-2.5 w-[20%] font-bold text-center text-[10px] sm:text-[11px] leading-tight break-keep">${formatTraj(shot.trajectory)}</td>
            <td class="py-2.5 w-[20%] font-bold text-center text-[10px] sm:text-[11px] leading-tight break-keep">${lieColHtml}</td>
            <td class="py-2.5 text-center w-[10%] active:bg-gray-200"><button onclick="event.stopPropagation(); deleteShot(${idx});" class="text-gray-300 hover:text-red-500 font-bold text-lg leading-none transition-colors">×</button></td>
         `;
         container.appendChild(tr);
      });
      reorderLabels();
    }

    // ⛳ 퍼트 결과(신규 9방위 OL~SR + 기존 PRO/AMA/PUL/PSH/SHT/LNG)를 분석용 미스 코드 배열로 통합 변환
    function decodePuttMissComponents(puttResult, traj, stanceOverride) {
        const pr = String(puttResult || '').trim();
        if (!pr) return [];
        if (['PRO', 'AMA', 'SHT', 'LNG', 'PUL', 'PSH'].includes(pr)) return [pr];

        const line = (traj && String(traj).includes('/')) ? String(traj).split('/')[0] : 'ST';
        const stance = stanceOverride || window.playerStance || 'Left';
        const out = [];

        // 1) 거리 성분
        if (pr.startsWith('O')) out.push('LNG');
        else if (pr.startsWith('S')) out.push('SHT');

        // 2) 좌우 성분 (스탠스·라인 반영: 우타 SL은 좌=PRO/우=AMA, 좌타 SL은 우=PRO/좌=AMA)
        const isLeft = pr.endsWith('L');
        const isRight = pr.endsWith('R');
        if (isLeft || isRight) {
            if (line === 'ST') {
                if (stance === 'Right') out.push(isLeft ? 'PUL' : 'PSH');
                else out.push(isRight ? 'PUL' : 'PSH');
            } else if (line === 'SL') {
                if (stance === 'Right') out.push(isLeft ? 'PRO' : 'AMA');
                else out.push(isRight ? 'PRO' : 'AMA');
            } else if (line === 'HK') {
                if (stance === 'Right') out.push(isRight ? 'PRO' : 'AMA');
                else out.push(isLeft ? 'PRO' : 'AMA');
            }
        }
        return out;
    }

    // 기존 저장된 구버전 퍼트 결과(SHT/LNG/PRO/AMA/PUL/PSH)를 9방위 UI 선택값으로 자연스럽게 매핑
    function normalizePuttResultFor9Way(pr, traj) {
        if (!pr) return '';
        if (['OL','OC','OR','ML','MR','SL','SC','SR'].includes(pr)) return pr;
        if (pr === 'LNG') return 'OC';
        if (pr === 'SHT') return 'SC';
        const line = (traj && String(traj).includes('/')) ? String(traj).split('/')[0] : 'ST';
        const stance = window.playerStance || 'Left';
        if (pr === 'PUL') return (stance === 'Right') ? 'ML' : 'MR';
        if (pr === 'PSH') return (stance === 'Right') ? 'MR' : 'ML';
        if (pr === 'PRO') {
            if (line === 'SL') return (stance === 'Right') ? 'ML' : 'MR';
            return (stance === 'Right') ? 'MR' : 'ML';
        }
        if (pr === 'AMA') {
            if (line === 'SL') return (stance === 'Right') ? 'MR' : 'ML';
            return (stance === 'Right') ? 'ML' : 'MR';
        }
        return '';
    }

    function renderPutt9WayGridHtml(currentVal, traj, onclickFnName) {
        const normVal = normalizePuttResultFor9Way(currentVal, traj);
        return PUTT_MISS_3X3_OPTIONS.map(o => {
            const active = normVal === o.v;
            let cls = 'bg-white text-gray-700 border-gray-200 hover:bg-purple-50';
            if (active) {
                if (o.v === '') cls = 'bg-emerald-600 text-white border-emerald-700 shadow-sm';
                else if (o.v.startsWith('O')) cls = 'bg-red-500 text-white border-red-600 shadow-sm';
                else if (o.v.startsWith('S')) cls = 'bg-blue-500 text-white border-blue-600 shadow-sm';
                else cls = 'bg-purple-600 text-white border-purple-700 shadow-sm';
            }
            const szCls = window.isSeniorMode ? 'py-2.5 px-1.5 text-xs font-extrabold' : 'py-1.5 px-1 text-[10px] font-bold';
            return `<button type="button" onclick="${onclickFnName}('${o.v}')" class="border rounded-lg transition-all active:scale-95 ${szCls} ${cls}">${o.n}</button>`;
        }).join('');
    }


    // =========================================================================
    // 🎯 남은 거리 기반 자동 클럽 추천 · 선호 클럽군 · 어프로치 3단계 & 벙커 세팅
    // =========================================================================
    window.DEFAULT_APPROACH_RULES = [
        { maxDist: 70, club: 'AW' },
        { maxDist: 50, club: 'AW' },
        { maxDist: 30, club: 'SW' }
    ];

    window.getApproachRules = function() {
        try {
            const raw = localStorage.getItem('vibe_golf_approach_rules');
            if (raw) {
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed) && parsed.length > 0) {
                    return [0, 1, 2].map(i => {
                        const r = parsed[i] || window.DEFAULT_APPROACH_RULES[i] || { maxDist: 50, club: 'AW' };
                        return {
                            maxDist: Math.max(1, parseFloat(r.maxDist) || (window.DEFAULT_APPROACH_RULES[i]?.maxDist || 50)),
                            club: String(r.club || window.DEFAULT_APPROACH_RULES[i]?.club || 'AW').trim()
                        };
                    }).sort((a, b) => a.maxDist - b.maxDist);
                }
            }
        } catch (e) {}
        return window.DEFAULT_APPROACH_RULES.map(r => ({ ...r }));
    };

    window.getBunkerPreferredClub = function() {
        const saved = localStorage.getItem('vibe_golf_bunker_club');
        if (saved && saved.trim()) return saved.trim();
        const swClub = (typeof myClubs !== 'undefined' && Array.isArray(myClubs))
            ? myClubs.find(c => /SW|56|58|60|샌드|로브|웨지/i.test(c.name))
            : null;
        return swClub ? swClub.name : 'SW';
    };

    window.getPreferredClubKindOrder = function() {
        try {
            const raw = localStorage.getItem('vibe_golf_preferred_club_order');
            if (raw) {
                const arr = JSON.parse(raw);
                const valid = ['WOOD', 'HYBRID', 'IRON'];
                if (Array.isArray(arr) && arr.length > 0) {
                    const cleaned = arr.filter(k => valid.includes(k));
                    valid.forEach(k => { if (!cleaned.includes(k)) cleaned.push(k); });
                    return cleaned;
                }
            }
        } catch (e) {}
        return ['WOOD', 'HYBRID', 'IRON'];
    };

    function _classifyClubGroup(clubName) {
        const n = String(clubName || '').trim().toUpperCase();
        if (!n) return 'OTHER';
        if (typeof isDriver === 'function' && isDriver(clubName)) return 'DRIVER';
        if (typeof isPutter === 'function' && isPutter(clubName)) return 'PUTTER';
        if (n.includes('우드') || n.includes('WOOD') || /^(\d+)W$/.test(n) || n.includes('3W') || n.includes('5W') || n.includes('7W')) {
            return 'WOOD';
        }
        if (n.includes('유틸') || n.includes('하이브리드') || n.includes('HYBRID') || n.includes('UT') || /^\d+H$/.test(n) || /^\d+U$/.test(n)) {
            return 'HYBRID';
        }
        if (n.includes('웨지') || n.includes('WEDGE') || ['PW', 'AW', 'GW', 'SW', 'LW', '50', '52', '54', '56', '58', '60'].some(w => n.startsWith(w))) {
            return 'WEDGE';
        }
        if (n.includes('아이언') || n.includes('IRON') || /^\d{1,2}I$/.test(n) || /^\d{1,2}번$/.test(n)) {
            return 'IRON';
        }
        if (typeof categorizeClub === 'function') {
            const cat = categorizeClub(clubName);
            if (cat === 'Driver') return 'DRIVER';
            if (cat === 'WoodLong') return 'WOOD';
            if (cat === 'MidShort') return 'IRON';
            if (cat === 'Wedge') return 'WEDGE';
            if (cat === 'Putter') return 'PUTTER';
        }
        return 'OTHER';
    }

    function _getClubReferenceDistance(clubName) {
        // 클럽 세팅에서 직접 설정한 비거리 기준을 최우선으로 사용
        if (typeof myClubs !== 'undefined' && Array.isArray(myClubs)) {
            const found = myClubs.find(c => c.name === clubName);
            if (found) {
                const setD = parseFloat(found.distance);
                if (!isNaN(setD) && setD > 0) return setD;
            }
        }
        if (typeof getClubActualAvgDistance === 'function') {
            const actual = parseFloat(getClubActualAvgDistance(clubName));
            if (!isNaN(actual) && actual > 0) return actual;
        }
        return null;
    }

    function _resolveConfiguredClubName(targetName, candidates) {
        if (!targetName) return null;
        const tNorm = String(targetName).trim().toLowerCase();
        const exact = candidates.find(c => String(c.name || '').trim().toLowerCase() === tNorm);
        if (exact) return exact.name;
        const partial = candidates.find(c => String(c.name || '').toLowerCase().includes(tNorm) || tNorm.includes(String(c.name || '').toLowerCase()));
        return partial ? partial.name : targetName;
    }

    function _getRankedFieldClubsByDistance(distM, options = {}) {
        const d = parseFloat(distM) || 0;
        const isFirstShot = !!(options.isFirstShot || options.isFirst);
        const currentPar = parseInt(options.par, 10) || 4;
        const landing = String(options.landing || '').trim();
        const prefOrder = window.getPreferredClubKindOrder();
        const kindRank = (grp) => {
            const idx = prefOrder.indexOf(grp);
            return idx === -1 ? 99 : idx;
        };

        const rawClubs = (typeof myClubs !== 'undefined' && Array.isArray(myClubs)) ? myClubs : [];
        const fieldClubs = rawClubs
            .filter(c => c && c.name && !(typeof isPutter === 'function' && isPutter(c.name)))
            .map(c => {
                const refDist = _getClubReferenceDistance(c.name);
                const grp = _classifyClubGroup(c.name);
                return {
                    name: c.name,
                    grp,
                    refDist,
                    diff: (refDist !== null && d > 0) ? Math.abs(refDist - d) : 9999
                };
            });

        if (fieldClubs.length === 0) return [];

        // 1) 벙커 라이일 때 설정된 벙커 클럽 최우선
        const isBunkerShot = (typeof isBunker === 'function' && isBunker(landing)) || ['FWB', 'GRB'].includes(landing) || landing.includes('벙커');
        if (isBunkerShot) {
            const bClubTarget = window.getBunkerPreferredClub();
            const matchedB = _resolveConfiguredClubName(bClubTarget, fieldClubs);
            if (matchedB) {
                const others = fieldClubs
                    .filter(x => x.name !== matchedB)
                    .sort((a, b) => (a.diff - b.diff) || (kindRank(a.grp) - kindRank(b.grp)));
                const primaryObj = fieldClubs.find(x => x.name === matchedB) || { name: matchedB, grp: 'WEDGE', refDist: null, diff: 0 };
                return [primaryObj, ...others];
            }
        }

        // 2) 어프로치 3단계 규칙(예: 70m↓ AW, 50m↓ AW, 30m↓ SW) 우선 적용 (티샷 제외)
        const isTeeShot = isFirstShot || (typeof isTee === 'function' && isTee(landing)) || landing === 'TEE' || landing === '티박스';
        if (!isTeeShot && d > 0) {
            const rules = window.getApproachRules(); // 오름차순 정렬됨
            const matchedRule = rules.find(r => d <= r.maxDist);
            if (matchedRule && matchedRule.club) {
                const resolvedClub = _resolveConfiguredClubName(matchedRule.club, fieldClubs);
                if (resolvedClub) {
                    const primaryObj = fieldClubs.find(x => x.name === resolvedClub) || { name: resolvedClub, grp: 'WEDGE', refDist: null, diff: 0 };
                    const others = fieldClubs
                        .filter(x => x.name !== resolvedClub)
                        .sort((a, b) => (a.diff - b.diff) || (kindRank(a.grp) - kindRank(b.grp)));
                    return [primaryObj, ...others];
                }
            }
        }

        // 3) 파4/파5 첫 티샷이면 드라이버 우선 (단 200m+ 세컨/필드샷은 아래 2번째로 긴 클럽 규칙 적용)
        if (isTeeShot && currentPar > 3 && !(d >= 200 && !isFirstShot)) {
            const drObj = fieldClubs.find(x => x.grp === 'DRIVER');
            if (drObj) {
                const others = fieldClubs.filter(x => x.name !== drObj.name).sort((a, b) => (b.refDist || 0) - (a.refDist || 0));
                return [drObj, ...others];
            }
        }

        // 4) 200m 이상에서는 드라이버 제외하고 설정 비거리 기준 가장 긴(전체 2번째로 긴) 클럽 우선 추천
        const nonDriverWithDist = fieldClubs.filter(x => x.grp !== 'DRIVER' && x.refDist !== null && x.refDist > 0);
        if (d >= 200 && nonDriverWithDist.length > 0) {
            const sortedNonDriver = [...nonDriverWithDist].sort((a, b) => {
                const gap = Math.abs(b.refDist - a.refDist);
                if (gap <= 4) {
                    const kr = kindRank(a.grp) - kindRank(b.grp);
                    if (kr !== 0) return kr;
                }
                return b.refDist - a.refDist;
            });
            const secondLongest = sortedNonDriver[0];
            const rest = fieldClubs
                .filter(x => x.name !== secondLongest.name)
                .sort((a, b) => {
                    if (a.grp === 'DRIVER') return 1;
                    if (b.grp === 'DRIVER') return -1;
                    return (a.diff - b.diff) || (kindRank(a.grp) - kindRank(b.grp));
                });
            return [secondLongest, ...rest];
        }

        // 5) 일반 거리: 클럽 세팅 비거리에 가장 근접한 클럽 우선, 근접도(오차 4m 이내)가 비슷하면 선호 클럽군(우드/유틸/아이언) 순서
        const poolStep5 = isTeeShot ? fieldClubs : fieldClubs.filter(x => x.grp !== 'DRIVER');
        const targetPool = poolStep5.length > 0 ? poolStep5 : fieldClubs;
        const sorted = [...targetPool].sort((a, b) => {
            if (a.refDist === null && b.refDist === null) return kindRank(a.grp) - kindRank(b.grp);
            if (a.refDist === null) return 1;
            if (b.refDist === null) return -1;
            const dDiff = Math.abs(a.diff - b.diff);
            if (dDiff <= 4) {
                const kr = kindRank(a.grp) - kindRank(b.grp);
                if (kr !== 0) return kr;
            }
            return a.diff - b.diff;
        });
        return sorted;
    }

    window.pickSmartDefaultClubForShot = function(distM, options = {}) {
        const ranked = _getRankedFieldClubsByDistance(distM, options);
        return ranked.length > 0 ? ranked[0].name : null;
    };

    window.getTopRecommendedClubsByDistance = function(distM, options = {}) {
        return _getRankedFieldClubsByDistance(distM, options).slice(0, 3);
    };

    const PUTT_CAUSE_OPTIONS = [
        { v: 'LINE',  n: '🧭 라인(에임)' },
        { v: 'SWING', n: '🏌️ 스윙(밀/당)' },
        { v: 'SPEED', n: '⚡ 스피드(거리)' }
    ];

    function renderPuttCauseGridHtml(currentCause, onclickFnName) {
        return PUTT_CAUSE_OPTIONS.map(o => {
            const active = currentCause === o.v;
            const cls = active
                ? 'bg-indigo-600 text-white border-indigo-700 shadow-sm'
                : 'bg-white text-gray-700 border-gray-200 hover:bg-indigo-50';
            const szCls = window.isSeniorMode ? 'py-2.5 px-1.5 text-xs font-extrabold' : 'py-1.5 px-1 text-[10px] font-bold';
            return `<button type="button" onclick="${onclickFnName}('${o.v}')" class="border rounded-lg transition-all active:scale-95 ${szCls} ${cls}">${o.n}</button>`;
        }).join('');
    }

    window.modalShotState = { club: '', distance: 0, trajectory: '', landing: '', windDir: '무', inheritedWindDir: '무', windTouched: false, undulation: '평지', shotElev: null, terrainTags: [], targetMiss: '', shortSide: false, puttResult: '', puttCause: '', isFirst: false, isStrictFirst: false, shotOrder: 0 };
    window.modalPrevShotState = { prevIdx: -1, club: '', orderTag: '', gpsDistance: 0, isPutter: false, isTeeMode: false, trajectory: 'ST', targetMiss: '', shortSide: false, puttResult: '', puttCause: '' };
    window.modalEditingIdx = -1;

    function formatShotOrdinal(num) {
        const n = Math.max(1, parseInt(num, 10) || 1);
        const suf = (n % 100 >= 11 && n % 100 <= 13) ? 'th' : (n % 10 === 1 ? 'st' : (n % 10 === 2 ? 'nd' : (n % 10 === 3 ? 'rd' : 'th')));
        return `${n}${suf}`;
    }

    function getPrevHoleWindDir(shots, beforeIdx) {
        if (!Array.isArray(shots) || shots.length === 0) return '무';
        const limit = (beforeIdx >= 0) ? Math.min(beforeIdx, shots.length) : shots.length;
        const validWinds = ['앞', '뒤', '슬라이스', '훅', '무'];
        for (let i = limit - 1; i >= 0; i--) {
            const ps = shots[i];
            if (!ps) continue;
            if (isPutter(ps.club) || isHoleIn(ps.club) || isConcede(ps.club) || isPenalty(ps.club) || isSpecialTee(ps.club)) continue;
            if (ps.windDir && validWinds.includes(ps.windDir)) return ps.windDir;
        }
        return '무';
    }


    window.addNewShotRow = function() { openShotModal(-1); };

    window.openShotModal = function(idx, overrideDist = null, gpsTraveledM = null) {
        syncLocalDatabase();
        window.modalEditingIdx = idx;
        const shots = window.currentRoundHoleShots[currentHole] || [];
        const priorShots = idx >= 0 ? shots.slice(0, idx) : shots;
        const priorValidShots = priorShots.filter(s => s && !s.isMulligan);
        const isStrictFirst = (idx === 0) || (idx === -1 && shots.length === 0);
        // 이전 샷이 모두 멀리건(MG)인 경우에도 실질적인 첫 티샷으로 인식
        const isFirst = priorValidShots.length === 0;
        const inheritedWind = getPrevHoleWindDir(shots, idx);
        window.modalShotState.isFirst = isFirst;
        window.modalShotState.isStrictFirst = isStrictFirst;
        window.modalShotState.shotOrder = priorValidShots.length;
        window.modalShotState.inheritedWindDir = inheritedWind;
        window.modalShotState.windTouched = false;
        window.modalShotState.clubManuallyPicked = (idx >= 0);
        
        let defaultLandOverride = "";
        let defaultWindOverride = inheritedWind;
        let defaultUndulOverride = "평지";

        if (idx >= 0) {
            let s = shots[idx];
            window.modalShotState.club = s.club;
            window.modalShotState.distance = s.distance;
            window.modalShotState.trajectory = s.trajectory;
            // 기존에 언듈레이션으로 저장된 '트러블'은 라이(TR)로 자연스럽게 이관
            const wasLegacyTrouble = (s.undulation === '트러블');
            window.modalShotState.landing = wasLegacyTrouble ? 'TR' : s.landing;
            const isFieldClub = !(isPutter(s.club) || isHoleIn(s.club) || isConcede(s.club) || isPenalty(s.club) || isSpecialTee(s.club));
            // 아직 바람이 기록되지 않은 기본 생성 샷은 같은 홀 이전 샷의 바람을 기본값으로 자동 상속
            window.modalShotState.windDir = isFieldClub ? (s.windDir !== undefined ? s.windDir : inheritedWind) : '무';
            window.modalShotState.undulation = wasLegacyTrouble ? '평지' : (s.undulation || '평지');
            window.modalShotState.shotElev = (s.shotElev !== undefined && s.shotElev !== null && s.shotElev !== '') ? parseInt(s.shotElev, 10) : null;
            window.modalShotState.terrainTags = Array.isArray(s.terrainTags) ? [...s.terrainTags] : [];
            window.modalShotState.targetMiss = s.targetMiss || '';
            window.modalShotState.shortSide = !!s.shortSide;
            window.modalShotState.puttResult = s.puttResult || '';
            window.modalShotState.puttCause = s.puttCause || '';
        } else {
            let currentPar = parBoardData[currentHole];
            let defClub = ""; let defDist = 0;
            
            if (shots.length > 0) {
                let prev = shots[shots.length - 1];
                if (prev.isMulligan) {
                    // 직전 샷이 멀리건(MG)이면 같은 위치·같은 클럽·같은 라이·바람·언듈에서 다시 치도록 자동 세팅
                    defClub = prev.club;
                    defDist = prev.distance;
                    defaultLandOverride = prev.landing || (isFirst ? "TEE" : "FW");
                    defaultWindOverride = prev.windDir || inheritedWind;
                    defaultUndulOverride = prev.undulation || "평지";
                } else {
                    defClub = prev.club; 
                    let prevDist = prev.distance;
                    let prevClubObj = myClubs.find(c => c.name === prev.club);
                    let actualAvg = prevClubObj ? parseFloat(getClubActualAvgDistance(prev.club)) || prevClubObj.distance : 100;
                    
                    // 티샷 OB 직후 재티샷 상황 감지 (특설티 없이 티박스에서 다시 치는 경우)
                    const prevBeforeLast = priorValidShots.length >= 2 ? priorValidShots[priorValidShots.length - 2] : null;
                    const isObReTee = isPenalty(prev.club) && String(prev.landing || '').includes('OB') && prevBeforeLast && (isTee(prevBeforeLast.landing) || priorValidShots.length === 2);

                    if (isObReTee) {
                        defClub = prevBeforeLast.club;
                        defDist = prevDist;
                        defaultLandOverride = "TEE";
                        defaultWindOverride = prevBeforeLast.windDir || inheritedWind;
                        defaultUndulOverride = "평지";
                    } else if (isPenalty(prev.club) || isSpecialTee(prev.club)) {
                        defDist = prevDist;
                    } else {
                        defDist = prevDist > 0 ? Math.max(prevDist - actualAvg, 1) : 100;
                    }
                    
                    if (!isObReTee && !isPutter(prev.club) && !isHoleIn(prev.club) && !isConcede(prev.club)) {
                        if (prev.landing === 'GR' || isGreen(prev.landing)) defClub = myClubs.find(c => isPutter(c.name))?.name || 'PT';
                        else if (isDriver(prev.club)) defClub = myClubs.find(c => c.name.includes("7번") || c.name.toUpperCase() === "7I")?.name || myClubs[Math.floor(myClubs.length/2)]?.name;
                    }
                }
            } else {
                let base = holeDistanceCache[currentHole] || 340;
                let pin = document.getElementById('hole-pin').value;
                if (pin === '앞핀') base -= 10; else if (pin === '백핀') base += 10;
                defDist = base;
                if (currentPar === 3) defClub = myClubs.find(c => c.name.includes("7번") || c.name.toUpperCase() === "7I")?.name;
                else defClub = myClubs.find(c => isDriver(c.name))?.name;
            }
            
            if (overrideDist !== null && !isNaN(overrideDist)) {
                defDist = overrideDist;
            }
            if (!defClub || (!isPutter(defClub) && !isHoleIn(defClub) && !isConcede(defClub) && !isPenalty(defClub) && !isSpecialTee(defClub))) {
                const smartClub = window.pickSmartDefaultClubForShot(defDist, {
                    isFirstShot: isFirst,
                    par: currentPar,
                    landing: defaultLandOverride || (isFirst ? "TEE" : "FW")
                });
                if (smartClub) defClub = smartClub;
            }
            if (!defClub) defClub = myClubs[0]?.name;
            
            const isDefFieldClub = !(isPutter(defClub) || isHoleIn(defClub) || isConcede(defClub) || isPenalty(defClub) || isSpecialTee(defClub));
            window.modalShotState.club = defClub;
            window.modalShotState.distance = Math.round(defDist * 10) / 10;
            window.modalShotState.landing = defaultLandOverride;
            window.modalShotState.windDir = isDefFieldClub ? defaultWindOverride : '무';
            window.modalShotState.undulation = defaultUndulOverride;
            window.modalShotState.shotElev = null;
            window.modalShotState.terrainTags = [];
            window.modalShotState.targetMiss = '';
            window.modalShotState.shortSide = false;
            window.modalShotState.trajectory = "";
            window.modalShotState.puttResult = "";
            window.modalShotState.puttCause = "";
        }
        
        syncModalLieOptions(); 
        
        if (!window.modalShotState.landing) {
            let defLand = "FW"; let c = window.modalShotState.club;
            if (isFirst) defLand = "TEE";
            else if (isPenalty(c)) defLand = "HZ";
            else if (isSpecialTee(c)) defLand = "FW";
            else if (isPutter(c) || isHoleIn(c) || isConcede(c)) defLand = "GR";
            window.modalShotState.landing = defLand;
        }
        if (!window.modalShotState.trajectory) {
            window.modalShotState.trajectory = isPutter(window.modalShotState.club) ? "ST/FL" : "ST";
        }
        if (isHoleIn(window.modalShotState.club) || isConcede(window.modalShotState.club)) {
            window.modalShotState.trajectory = "-";
        }
        
        if (overrideDist !== null && !isNaN(overrideDist)) {
            window.modalShotState.distance = overrideDist;
        }
        // 새 샷 추가(idx === -1)일 때 직전 유효 샷의 결과 마감 상태 세팅 (수정 모드일 때는 비활성)
        window.modalPrevShotState = { prevIdx: -1, club: '', orderTag: '', gpsDistance: 0, isPutter: false, isTeeMode: false, trajectory: 'ST', targetMiss: '', shortSide: false, puttResult: '', puttCause: '', penaltyType: '', gpsTraveledM: gpsTraveledM, origNextShotSnapshot: null };
        if (idx === -1 && shots.length > 0) {
            let lastValidIdx = -1;
            for (let i = shots.length - 1; i >= 0; i--) {
                const cand = shots[i];
                if (cand && !cand.isMulligan && !isPenalty(cand.club) && !isSpecialTee(cand.club) && !isHoleIn(cand.club) && !isConcede(cand.club)) {
                    lastValidIdx = i;
                    break;
                }
            }
            if (lastValidIdx !== -1) {
                const ps = shots[lastValidIdx];
                const prevValidOrder = shots.slice(0, lastValidIdx).filter(x => x && !x.isMulligan).length;
                const curPar = parBoardData[currentHole] || 4;
                const prevIsPutt = isPutter(ps.club);
                const prevDistNum = parseFloat(ps.distance) || 0;
                const prevIsTee = (prevValidOrder === 0 || isTee(ps.landing) || ps.landing === '티박스');
                const apprRules = (typeof window.getApproachRules === 'function') ? window.getApproachRules() : [];
                const maxApprDist = apprRules.length > 0 ? Math.max(...apprRules.map(r => parseFloat(r.maxDist) || 0)) : 70;
                const shouldDefaultPrevAP = !prevIsPutt && !prevIsTee && prevDistNum > 0 && prevDistNum <= maxApprDist && (!ps.trajectory || ps.trajectory === 'ST');
                const prevTrajInit = shouldDefaultPrevAP ? 'AP' : (ps.trajectory || (prevIsPutt ? 'ST/FL' : 'ST'));
                window.modalPrevShotState = {
                    prevIdx: lastValidIdx,
                    club: ps.club,
                    orderTag: formatShotOrdinal(prevValidOrder + 1),
                    gpsDistance: parseFloat(ps.gpsDistance) || (gpsTraveledM && gpsTraveledM > 0 ? gpsTraveledM : 0),
                    isPutter: prevIsPutt,
                    isTeeMode: (!prevIsPutt && (prevValidOrder === 0 || isTee(ps.landing) || ps.landing === '티박스' || isDriver(ps.club)) && curPar > 3),
                    trajectory: prevTrajInit,
                    targetMiss: ps.targetMiss || '',
                    shortSide: !!ps.shortSide,
                    puttResult: ps.puttResult || '',
                    puttCause: ps.puttCause || '',
                    penaltyType: '',
                    gpsTraveledM: gpsTraveledM,
                    origNextShotSnapshot: {
                        club: window.modalShotState.club,
                        distance: window.modalShotState.distance,
                        landing: window.modalShotState.landing,
                        windDir: window.modalShotState.windDir,
                        undulation: window.modalShotState.undulation
                    }
                };
            }
        }

        const modalTitleEl = document.getElementById('shot-modal-title');
        if (modalTitleEl) {
            const isEditingMg = (idx >= 0 && shots[idx] && shots[idx].isMulligan);
            const orderTag = isEditingMg ? 'MG' : formatShotOrdinal((window.modalShotState.shotOrder || 0) + 1);
            modalTitleEl.innerText = (gpsTraveledM !== null && !isNaN(gpsTraveledM))
                ? `⛳ ${orderTag} 샷 정보 입력 · 📍GPS ${gpsTraveledM}m`
                : `⛳ ${orderTag} 샷 정보 입력`;
        }
        renderModalUI();
        document.getElementById('shot-input-modal').classList.remove('hidden');
    };

    window.closeShotModal = function() { document.getElementById('shot-input-modal').classList.add('hidden'); }
    
    window.computeModalPlaysLikeInfo = function() {
        const st = window.modalShotState || {};
        const c = st.club;
        const d = parseFloat(st.distance) || 0;
        if (!c || d <= 0 || isPutter(c) || isHoleIn(c) || isConcede(c) || isPenalty(c) || isSpecialTee(c)) {
            return { valid: false, rawDist: d, playsLikeM: d, totalDelta: 0, windDeltaM: 0, elevDeltaM: 0, windTag: '', elevTag: '' };
        }

        // 1) 바람 보정: 실측 풍속(Open-Meteo) 우선, 없으면 라운드 바람 세기 매핑
        const wDir = st.windDir || '무';
        let windDeltaM = 0;
        let windTag = '';
        if (wDir !== '무') {
            let speedMs = 0;
            const rw = window.currentRoundWeather;
            if (rw && typeof rw.windSpeedMs === 'number') {
                const isBack9 = currentHole >= 10;
                speedMs = (isBack9 && typeof rw.backWindMs === 'number') ? rw.backWindMs : (typeof rw.frontWindMs === 'number' ? rw.frontWindMs : rw.windSpeedMs);
            } else {
                const rWind = document.getElementById('round-wind') ? document.getElementById('round-wind').value : '중간';
                const spdMap = { '없음': 1.0, '약함': 2.5, '중간': 4.5, '강함': 7.0 };
                speedMs = spdMap[rWind] !== undefined ? spdMap[rWind] : 4.0;
            }
            if (wDir === '앞') {
                windDeltaM = Math.round(d * Math.min(0.22, speedMs * 0.015));
                if (windDeltaM > 0) windTag = `맞바람 +${fmtFieldDist(windDeltaM, 0)}`;
            } else if (wDir === '뒤') {
                windDeltaM = -Math.round(d * Math.min(0.16, speedMs * 0.011));
                if (windDeltaM < 0) windTag = `뒷바람 -${fmtFieldDist(Math.abs(windDeltaM), 0)}`;
            } else if (wDir === '슬라이스' || wDir === '훅') {
                windDeltaM = Math.round(d * Math.min(0.06, speedMs * 0.004));
                windTag = windDeltaM > 0 ? `${wDir}풍 +${fmtFieldDist(windDeltaM, 0)}` : `${wDir}풍(좌우주의)`;
            }
        }

        // 2) 고도 / 경사 보정 (티샷·세컨샷 공통: 조정 모달 고저차 우선, 10m 이상 시 1.15x 적용)
        let elevDeltaM = 0;
        let elevTag = '';
        const isTeeShotNow = st.isFirst || isTee(st.landing);
        const hasManualShotElev = (st.shotElev !== null && st.shotElev !== undefined && !isNaN(st.shotElev));

        if (hasManualShotElev) {
            const sElev = parseInt(st.shotElev, 10) || 0;
            if (sElev !== 0) {
                const factor = Math.abs(sElev) >= 10 ? 1.15 : 1.0;
                elevDeltaM = Math.round(sElev * factor);
                elevTag = sElev > 0 ? `오르막 +${fmtFieldDist(sElev, 0)}` : `내리막 ${fmtFieldDist(sElev, 0)}`;
            }
        } else if (isTeeShotNow) {
            const holeElev = parseInt(document.getElementById('hole-elevation')?.value, 10) || 0;
            if (holeElev !== 0) {
                const factor = Math.abs(holeElev) >= 10 ? 1.15 : 1.0;
                elevDeltaM = Math.round(holeElev * factor);
                elevTag = holeElev > 0 ? `오르막 +${fmtFieldDist(holeElev, 0)}` : `내리막 ${fmtFieldDist(holeElev, 0)}`;
            }
        } else {
            const und = st.undulation || '평지';
            if (und === '오르막') {
                elevDeltaM = Math.max(2, Math.round(d * 0.05));
                elevTag = `오르막 +${fmtFieldDist(elevDeltaM, 0)}`;
            } else if (und === '내리막') {
                elevDeltaM = -Math.max(2, Math.round(d * 0.04));
                elevTag = `내리막 -${fmtFieldDist(Math.abs(elevDeltaM), 0)}`;
            }
        }

        const totalDelta = windDeltaM + elevDeltaM;
        const playsLikeM = Math.max(1, Math.round(d + totalDelta));
        return { valid: true, rawDist: d, playsLikeM, totalDelta, windDeltaM, elevDeltaM, windTag, elevTag };
    };

    window.getModalRecommendationDistM = function() {
        const st = window.modalShotState || {};
        const rawD = parseFloat(st.distance) || 0;
        const curPar = parBoardData[currentHole] || 4;
        const isPar45Tee = (st.isFirst || isTee(st.landing)) && curPar > 3;
        if (isPar45Tee) return rawD;
        const pl = window.computeModalPlaysLikeInfo();
        return pl.valid ? pl.playsLikeM : rawD;
    };

    window.syncModalAutoClubByPlaysLike = function() {
        const st = window.modalShotState;
        if (!st || st.clubManuallyPicked) return false;
        const c = st.club;
        if (isPutter(c) || isHoleIn(c) || isConcede(c) || isPenalty(c) || isSpecialTee(c)) return false;
        const recDist = window.getModalRecommendationDistM();
        const bestClub = window.pickSmartDefaultClubForShot(recDist, {
            isFirst: st.isFirst,
            par: parBoardData[currentHole] || 4,
            landing: st.landing
        });
        if (bestClub && bestClub !== st.club) {
            st.club = bestClub;
            syncModalLieOptions();
            return true;
        }
        return false;
    };

    window.renderModalPlaysLikeBar = function() {
        const bar = document.getElementById('modal-plays-like-bar');
        const valEl = document.getElementById('modal-plays-like-value');
        const detEl = document.getElementById('modal-plays-like-detail');
        if (!bar || !valEl || !detEl) return;

        const st = window.modalShotState;
        const c = st.club;
        const d = parseFloat(st.distance) || 0;
        if (!c || d <= 0 || isPutter(c) || isHoleIn(c) || isConcede(c) || isPenalty(c) || isSpecialTee(c)) {
            bar.classList.add('hidden');
            return;
        }
        bar.classList.remove('hidden');

        // 1) 바람 보정: 실측 풍속(Open-Meteo) 우선, 없으면 라운드 바람 세기 매핑
        const wDir = st.windDir || '무';
        let windDeltaM = 0;
        let windTag = '';
        if (wDir !== '무') {
            let speedMs = 0;
            const rw = window.currentRoundWeather;
            if (rw && typeof rw.windSpeedMs === 'number') {
                const isBack9 = currentHole >= 10;
                speedMs = (isBack9 && typeof rw.backWindMs === 'number') ? rw.backWindMs : (typeof rw.frontWindMs === 'number' ? rw.frontWindMs : rw.windSpeedMs);
            } else {
                const rWind = document.getElementById('round-wind') ? document.getElementById('round-wind').value : '중간';
                const spdMap = { '없음': 1.0, '약함': 2.5, '중간': 4.5, '강함': 7.0 };
                speedMs = spdMap[rWind] !== undefined ? spdMap[rWind] : 4.0;
            }
            if (wDir === '앞') {
                windDeltaM = Math.round(d * Math.min(0.22, speedMs * 0.015));
                if (windDeltaM > 0) windTag = `맞바람 +${fmtFieldDist(windDeltaM, 0)}`;
            } else if (wDir === '뒤') {
                windDeltaM = -Math.round(d * Math.min(0.16, speedMs * 0.011));
                if (windDeltaM < 0) windTag = `뒷바람 -${fmtFieldDist(Math.abs(windDeltaM), 0)}`;
            } else if (wDir === '슬라이스' || wDir === '훅') {
                windDeltaM = Math.round(d * Math.min(0.06, speedMs * 0.004));
                windTag = windDeltaM > 0 ? `${wDir}풍 +${fmtFieldDist(windDeltaM, 0)}` : `${wDir}풍(좌우주의)`;
            }
        }

        // 2) 고도 / 경사 보정 (티샷·세컨샷 공통: 조정 모달 고저차 우선, 10m 이상 시 1.15x 적용)
        let elevDeltaM = 0;
        let elevTag = '';
        const isTeeShotNow = st.isFirst || isTee(st.landing);
        const hasManualShotElev = (st.shotElev !== null && st.shotElev !== undefined && !isNaN(st.shotElev));

        if (hasManualShotElev) {
            const sElev = parseInt(st.shotElev, 10) || 0;
            if (sElev !== 0) {
                const factor = Math.abs(sElev) >= 10 ? 1.15 : 1.0;
                elevDeltaM = Math.round(sElev * factor);
                elevTag = sElev > 0 ? `오르막 +${fmtFieldDist(sElev, 0)}` : `내리막 ${fmtFieldDist(sElev, 0)}`;
            }
        } else if (isTeeShotNow) {
            const holeElev = parseInt(document.getElementById('hole-elevation')?.value, 10) || 0;
            if (holeElev !== 0) {
                const factor = Math.abs(holeElev) >= 10 ? 1.15 : 1.0;
                elevDeltaM = Math.round(holeElev * factor);
                elevTag = holeElev > 0 ? `오르막 +${fmtFieldDist(holeElev, 0)}` : `내리막 ${fmtFieldDist(holeElev, 0)}`;
            }
        } else {
            const und = st.undulation || '평지';
            if (und === '오르막') {
                elevDeltaM = Math.max(2, Math.round(d * 0.05));
                elevTag = `오르막 +${fmtFieldDist(elevDeltaM, 0)}`;
            } else if (und === '내리막') {
                elevDeltaM = -Math.max(2, Math.round(d * 0.04));
                elevTag = `내리막 -${fmtFieldDist(Math.abs(elevDeltaM), 0)}`;
            }
        }

        const totalDelta = windDeltaM + elevDeltaM;
        const playsLikeM = Math.max(1, Math.round(d + totalDelta));
        const parts = [windTag, elevTag].filter(Boolean);

        valEl.innerText = fmtFieldDist(playsLikeM, 0);
        if (totalDelta > 0) {
            valEl.className = 'text-[12.5px] font-black text-rose-600 whitespace-nowrap';
            bar.className = 'bg-rose-50/80 border border-rose-200 rounded-xl px-2.5 py-1.5 flex items-center justify-between gap-2';
        } else if (totalDelta < 0) {
            valEl.className = 'text-[12.5px] font-black text-emerald-700 whitespace-nowrap';
            bar.className = 'bg-emerald-50/80 border border-emerald-200 rounded-xl px-2.5 py-1.5 flex items-center justify-between gap-2';
        } else {
            valEl.className = 'text-[12.5px] font-black text-sky-700 whitespace-nowrap';
            bar.className = 'bg-sky-50 border border-sky-200 rounded-xl px-2.5 py-1.5 flex items-center justify-between gap-2';
        }
        const tTags = Array.isArray(st.terrainTags) ? st.terrainTags : [];
        const tTagStr = tTags.length > 0 ? ` · <span class="text-emerald-700">${tTags.join(',')}</span>` : '';
        detEl.innerHTML = (parts.length > 0 || tTags.length > 0)
            ? `${parts.length > 0 ? parts.join(' · ') : '정거리'}${tTagStr} <button type="button" onclick="event.stopPropagation(); if(window.openQuickTerrainModal) window.openQuickTerrainModal(event);" class="ml-1 underline decoration-dotted font-black text-current opacity-85 hover:opacity-100">조정 ▾</button>`
            : '정거리 <button type="button" onclick="event.stopPropagation(); if(window.openQuickTerrainModal) window.openQuickTerrainModal(event);" class="ml-1 underline decoration-dotted font-black text-current opacity-85 hover:opacity-100">고저·지형 ▾</button>';
    };

    window.onModalDistInputChanged = function(val) {
        const st = window.modalShotState;
        const isPt = isPutter(st.club) || isConcede(st.club) || isHoleIn(st.club);
        st.distance = isPt ? fromInputPutt(val, 2) : fromInputField(val, 1);
        if (!isPt && window.syncModalAutoClubByPlaysLike()) {
            renderModalUI();
            return;
        }
        renderModalPlaysLikeBar();
        renderModalCaddyInsight();
    };

    window.adjModalDist = function(val) {
        const st = window.modalShotState;
        const isPt = isPutter(st.club) || isConcede(st.club) || isHoleIn(st.club);
        if (isPt) {
            const curDisp = toDisplayPutt(st.distance, 1);
            st.distance = Math.max(0, fromInputPutt(Math.max(0, curDisp + val), 2));
        } else {
            const curDisp = toDisplayField(st.distance, 0);
            st.distance = Math.max(0, fromInputField(Math.max(0, curDisp + val), 1));
            window.syncModalAutoClubByPlaysLike();
        }
        renderModalUI();
    }
    
    window.setModalClub = function(c, isAutoPick = false) {
        window.modalShotState.club = c;
        window.modalShotState.clubManuallyPicked = !isAutoPick;
        if (isHoleIn(c)) window.modalShotState.distance = 0;
        else if (isConcede(c)) window.modalShotState.distance = 1.0;
        
        if (!isPutter(c)) { window.modalShotState.puttResult = ""; window.modalShotState.puttCause = ""; }
        if (isPutter(c) || isHoleIn(c) || isConcede(c) || isPenalty(c) || isSpecialTee(c)) {
            window.modalShotState.windDir = '무';
            window.modalShotState.undulation = '평지';
            window.modalShotState.targetMiss = '';
            window.modalShotState.shortSide = false;
        } else if (!window.modalShotState.windTouched && window.modalShotState.windDir === '무' && window.modalShotState.inheritedWindDir && window.modalShotState.inheritedWindDir !== '무') {
            window.modalShotState.windDir = window.modalShotState.inheritedWindDir;
        }
        
        syncModalLieOptions();
        
        if (isPenalty(c)) window.modalShotState.landing = "HZ";
        else if (isSpecialTee(c)) window.modalShotState.landing = "FW";
        else if (isPutter(c) || isHoleIn(c) || isConcede(c)) window.modalShotState.landing = "GR";
        else if (window.modalShotState.isFirst) window.modalShotState.landing = "TEE";
        else if (!['TEE','FW','RH','FWB','GRB','TR','GR'].includes(window.modalShotState.landing)) window.modalShotState.landing = "FW";
        
        if (isHoleIn(c) || isConcede(c)) window.modalShotState.trajectory = "-";
        else if (isPutter(c) && !window.modalShotState.trajectory.includes('/')) window.modalShotState.trajectory = "ST/FL";
        else if (!isPutter(c) && window.modalShotState.trajectory.includes('/')) window.modalShotState.trajectory = "ST";
        
        renderModalUI();
    }
    
    window.setModalTraj = function(t) { 
        let oldT = window.modalShotState.trajectory || '';
        window.modalShotState.trajectory = t; 
        
        let isNowST = t.startsWith('ST');
        let wasST = oldT.startsWith('ST');
        let pr = window.modalShotState.puttResult;
        
        if (isNowST && !wasST && ['PRO', 'AMA'].includes(pr)) window.modalShotState.puttResult = '';
        else if (!isNowST && wasST && ['PUL', 'PSH'].includes(pr)) window.modalShotState.puttResult = '';
        
        syncModalLieOptions(); 
        renderModalUI(); 
    }
    window.setModalLand = function(l) {
        const st = window.modalShotState;
        st.landing = l;
        window.syncModalAutoClubByPlaysLike();
        renderModalUI();
    }
    window.setModalWindDir = function(w) { window.modalShotState.windDir = w; window.modalShotState.windTouched = true; window.syncModalAutoClubByPlaysLike(); renderModalUI(); }
    window.setModalUndul = function(u) { window.modalShotState.undulation = u; window.syncModalAutoClubByPlaysLike(); renderModalUI(); }
    window.setModalTargetMiss = function(tm) { window.modalShotState.targetMiss = tm; renderModalUI(); }
    window.toggleModalShortSide = function() { window.modalShotState.shortSide = !window.modalShotState.shortSide; renderModalUI(); }
    window.setModalPuttResult = function(pr) {
        window.modalShotState.puttResult = pr;
        if (!pr) window.modalShotState.puttCause = '';
        renderModalUI();
    };
    window.setModalPuttCause = function(cause) {
        window.modalShotState.puttCause = (window.modalShotState.puttCause === cause) ? '' : cause;
        renderModalUI();
    };
    window.setPrevModalTraj = function(t) { window.modalPrevShotState.trajectory = t; renderModalUI(); }
    window.setPrevModalTargetMiss = function(tm) { window.modalPrevShotState.targetMiss = tm; renderModalUI(); }
    window.togglePrevModalShortSide = function() { window.modalPrevShotState.shortSide = !window.modalPrevShotState.shortSide; renderModalUI(); }
    window.setPrevModalPuttResult = function(pr) {
        window.modalPrevShotState.puttResult = pr;
        if (!pr) window.modalPrevShotState.puttCause = '';
        renderModalUI();
    };
    window.setPrevModalPuttCause = function(cause) {
        window.modalPrevShotState.puttCause = (window.modalPrevShotState.puttCause === cause) ? '' : cause;
        renderModalUI();
    };
    window.setPrevModalPenalty = function(penType) {
        const pst = window.modalPrevShotState;
        const st = window.modalShotState;
        if (!pst || pst.prevIdx < 0) return;

        const shots = window.currentRoundHoleShots[currentHole] || [];
        const prevShot = shots[pst.prevIdx];
        const nextType = (pst.penaltyType === penType) ? '' : penType;
        pst.penaltyType = nextType;

        if (!nextType && pst.origNextShotSnapshot) {
            st.club = pst.origNextShotSnapshot.club;
            st.distance = pst.origNextShotSnapshot.distance;
            st.landing = pst.origNextShotSnapshot.landing;
            st.windDir = pst.origNextShotSnapshot.windDir;
            st.undulation = pst.origNextShotSnapshot.undulation;
        } else if (nextType === 'OB_RETEE' && prevShot) {
            // OB 재티/재샷: 직전 샷의 클럽·남은거리·라이·바람·경사를 그대로 복원
            st.club = prevShot.club;
            st.distance = prevShot.distance;
            st.landing = prevShot.landing || (pst.isTeeMode ? 'TEE' : 'FW');
            st.windDir = prevShot.windDir || '무';
            st.undulation = prevShot.undulation || '평지';
        } else if (nextType === 'OB_ST' && pst.origNextShotSnapshot) {
            // OB 특설티 이동: 특설티 페어웨이(FW) 기준 2벌타 추가
            st.club = pst.origNextShotSnapshot.club;
            st.distance = pst.origNextShotSnapshot.distance;
            st.landing = 'FW';
            st.windDir = pst.origNextShotSnapshot.windDir;
            st.undulation = '평지';
        } else if (nextType === 'HZ' && pst.origNextShotSnapshot) {
            // 해저드(HZ): 1벌타 추가, 드롭 후 다음 샷 진행
            st.club = pst.origNextShotSnapshot.club;
            st.distance = pst.origNextShotSnapshot.distance;
            st.landing = pst.origNextShotSnapshot.landing === 'TEE' ? 'RH' : pst.origNextShotSnapshot.landing;
            st.windDir = pst.origNextShotSnapshot.windDir;
            st.undulation = pst.origNextShotSnapshot.undulation;
        }

        syncModalLieOptions();
        renderModalUI();
    };
    
    window.syncModalLieOptions = function() {
        let c = window.modalShotState.club; let isStrictFirst = window.modalShotState.isStrictFirst;
        let t = window.modalShotState.trajectory || '';
        
        let lOptions = [];
        if (isStrictFirst && !isPenalty(c) && !isSpecialTee(c) && !isPutter(c) && !isHoleIn(c) && !isConcede(c)) {
            lOptions = [{n:"티박스(TEE)", v:"TEE"}];
        } else if (isPenalty(c)) {
            lOptions = [{n:"해저드(HZ)",v:"HZ"}, {n:"오비(OB)",v:"OB"}];
        } else if (isSpecialTee(c)) {
            lOptions = [{n:"페어웨이(FW)",v:"FW"}, {n:"러프(RH)",v:"RH"}, {n:"티박스(TEE)",v:"TEE"}];
        } else if (isHoleIn(c) || isConcede(c) || isPutter(c)) {
            lOptions = [{n:"그린온(GR)",v:"GR"}, {n:"에지/프린지(FW)",v:"FW"}];
        } else {
            // 2번째 이후 샷에서도 멀리건/OB 재티샷을 위해 티박스(TEE) 선택지 항상 제공
            lOptions = [{n:"티박스(TEE)",v:"TEE"}, {n:"페어웨이(FW)",v:"FW"}, {n:"러프(RH)",v:"RH"}, {n:"F.벙커(FWB)",v:"FWB"}, {n:"G.벙커(GRB)",v:"GRB"}, {n:"트러블(TR)",v:"TR"}, {n:"그린온(GR)",v:"GR"}];
        }
        window.currentModalLandOptions = lOptions;

        let tOptions = [];
        if (isHoleIn(c) || isConcede(c)) tOptions = [{n:"해당없음", v:"-"}];
        else if (isPutter(c)) tOptions = [
            {n:"ST/평지", v:"ST/FL"}, {n:"ST/오르막", v:"ST/UP"}, {n:"ST/내리막", v:"ST/DN"},
            {n:"SL/평지", v:"SL/FL"}, {n:"SL/오르막", v:"SL/UP"}, {n:"SL/내리막", v:"SL/DN"},
            {n:"HK/평지", v:"HK/FL"}, {n:"HK/오르막", v:"HK/UP"}, {n:"HK/내리막", v:"HK/DN"}
        ];
        else tOptions = [
            {n:"ST(직진)",v:"ST"}, {n:"DW(드로우)",v:"DW"}, {n:"FD(페이드)",v:"FD"}, {n:"PL(풀)",v:"PL"}, 
            {n:"HK(훅)",v:"HK"}, {n:"PSL(푸시슬)",v:"PSL"}, {n:"PS(푸시)",v:"PS"}, {n:"SL(슬라이스)",v:"SL"}, 
            {n:"PHK(풀훅)",v:"PHK"}, {n:"TP(탑핑)",v:"TP"}, {n:"DF(뒷땅)",v:"DF"}, {n:"AP(어프로치)",v:"AP"}
        ];
        window.currentModalTrajOptions = tOptions;

        if (t.startsWith('ST')) {
            window.currentModalPuttResultOptions = [
                {n:"성공", v:""}, {n:"짧음", v:"SHT"}, {n:"길음", v:"LNG"}, {n:"당김", v:"PUL"}, {n:"밀림", v:"PSH"}
            ];
        } else {
            window.currentModalPuttResultOptions = [
                {n:"성공", v:""}, {n:"짧음", v:"SHT"}, {n:"길음", v:"LNG"}, {n:"높게", v:"PRO"}, {n:"낮게", v:"AMA"}
            ];
        }
    }

    // 거리 구간 판별 헬퍼 (200m+ 단일 / 100~199m 10m단위 / 100m↓ 20m단위 온그린·핀접근 모드)
    function getCaddyDistanceBucket(dist) {
        const d = parseFloat(dist) || 0;
        if (d <= 0) return null;
        if (d >= 200) {
            return { id: '200p', label: '200m+', min: 200, max: Infinity, isShort: false, match: (v) => v >= 200 };
        }
        if (d > 100) {
            const base = Math.floor(d / 10) * 10;
            if (base === 100) {
                return { id: '101_109', label: '101~109m', min: 100, max: 110, isShort: false, match: (v) => v > 100 && v < 110 };
            }
            return { id: `${base}_${base + 9}`, label: `${base}~${base + 9}m`, min: base, max: base + 10, isShort: false, match: (v) => v >= base && v < base + 10 };
        }
        if (d <= 20) return { id: 's20', label: '20m↓', min: 0, max: 20, isShort: true, match: (v) => v > 0 && v <= 20 };
        if (d <= 40) return { id: 's40', label: '21~40m', min: 20, max: 40, isShort: true, match: (v) => v > 20 && v <= 40 };
        if (d <= 60) return { id: 's60', label: '41~60m', min: 40, max: 60, isShort: true, match: (v) => v > 40 && v <= 60 };
        if (d <= 80) return { id: 's80', label: '61~80m', min: 60, max: 80, isShort: true, match: (v) => v > 60 && v <= 80 };
        return { id: 's100', label: '81~100m', min: 80, max: 100, isShort: true, match: (v) => v > 80 && v <= 100 };
    }

    // 과거 내 데이터 기반 5줄 캐디 박스 (상단 3줄: 거리별 추천 클럽 TOP 2 상세 / 하단 2줄: 선택 클럽·라이·언듈 미스 예측)
    window.renderModalCaddyInsight = function() {
        const box = document.getElementById('modal-caddy-box');
        const dh = document.getElementById('modal-caddy-dist-header');
        const dt = document.getElementById('modal-caddy-dist-top2');
        const l1 = document.getElementById('modal-caddy-line1');
        const l2 = document.getElementById('modal-caddy-line2');
        if (!box || !l1 || !l2) return;

        const st = window.modalShotState;
        const c = st.club;
        if (!c || isHoleIn(c) || isConcede(c) || isPenalty(c) || isSpecialTee(c)) {
            box.classList.add('hidden');
            return;
        }
        box.classList.remove('hidden');

        // 퍼터 선택 시: 상단 2줄(거리대별 홀인율·경사별 성적) + 하단 2줄(스타트 라인 미스 성향)
        if (isPutter(c)) {
            const curDist = parseFloat(st.distance) || 0;
            if (dh && dt) {
                const pBucket = curDist <= 2
                    ? { label: '2m↓', match: (v) => v > 0 && v <= 2 }
                    : (curDist <= 5
                        ? { label: '2~5m', match: (v) => v > 2 && v <= 5 }
                        : (curDist <= 10
                            ? { label: '5~10m', match: (v) => v > 5 && v <= 10 }
                            : { label: '10m+', match: (v) => v > 10 }));
                let pTot = 0, pSucc = 0, pRemSum = 0, pRemCnt = 0;
                const slopeStat = { UP: { t: 0, s: 0 }, FL: { t: 0, s: 0 }, DN: { t: 0, s: 0 } };
                (roundHistoryDatabase || []).forEach(r => {
                    if (!r || !r.shotDetails) return;
                    Object.entries(r.shotDetails).forEach(([h, rawShots]) => {
                        const valid = (rawShots || []).filter(sh => sh && !sh.isMulligan);
                        valid.forEach((sh, i) => {
                            if (!isPutter(sh.club)) return;
                            if (currentEditingRoundId && r.id === currentEditingRoundId && Number(h) === currentHole && i === window.modalEditingIdx) return;
                            const d = parseFloat(sh.distance) || 0;
                            if (!pBucket.match(d)) return;
                            pTot++;
                            const nxt = valid[i + 1];
                            const isIn = !!(nxt && isHoleIn(nxt.club));
                            if (isIn) pSucc++;
                            else if (nxt) {
                                pRemSum += isConcede(nxt.club) ? (parseFloat(nxt.distance) || 1.0) : (parseFloat(nxt.distance) || 0);
                                pRemCnt++;
                            }
                            const slp = (sh.trajectory && sh.trajectory.includes('/')) ? sh.trajectory.split('/')[1] : 'FL';
                            if (slopeStat[slp]) { slopeStat[slp].t++; if (isIn) slopeStat[slp].s++; }
                        });
                    });
                });
                if (pTot === 0) {
                    dh.innerHTML = `🎯 <span class="text-amber-300">[퍼팅 · ${pBucket.label}]</span> 과거 기록 없음`;
                    dt.innerHTML = `<span class="text-slate-400">퍼트 거리별 기록이 쌓이면 홀인율과 평균 잔여거리를 보여드립니다.</span>`;
                } else {
                    const remTxt = pRemCnt > 0 ? ` · 미스시 잔여 ${(pRemSum / pRemCnt).toFixed(1)}m` : '';
                    dh.innerHTML = `🎯 <span class="text-amber-300">[퍼팅 · ${pBucket.label}]</span> ${pTot}회 · 홀인 <span class="text-emerald-300">${Math.round((pSucc / pTot) * 100)}%</span>${remTxt}`;
                    const slpParts = [
                        { k: 'UP', n: '오르막' }, { k: 'FL', n: '평지' }, { k: 'DN', n: '내리막' }
                    ].filter(x => slopeStat[x.k].t > 0).map(x => {
                        const o = slopeStat[x.k];
                        return `<span class="bg-slate-800 border border-slate-700 px-1.5 py-0.5 rounded text-[9px]">${x.n} <b class="text-emerald-300">${Math.round((o.s / o.t) * 100)}%</b><span class="text-slate-400">(${o.t})</span></span>`;
                    });
                    dt.innerHTML = slpParts.length > 0 ? `<div class="flex flex-wrap items-center gap-1">${slpParts.join('')}</div>` : `<div class="text-[9.5px] text-slate-400">경사별 기록 집계 중</div>`;
                }
            }

            const lineDir = (st.trajectory && st.trajectory.includes('/')) ? st.trajectory.split('/')[0] : 'ST';
            const lineLabelMap = { ST: '똑바로(ST)', SL: '슬라이스(SL)', HK: '훅(HK)' };
            const isShort = curDist <= 5;
            let total = 0, succ = 0;
            const missMap = {};

            const collectPutts = (strictRange) => {
                total = 0; succ = 0;
                Object.keys(missMap).forEach(k => delete missMap[k]);
                (roundHistoryDatabase || []).forEach(r => {
                    if (!r || !r.shotDetails) return;
                    Object.entries(r.shotDetails).forEach(([h, rawShots]) => {
                        const valid = (rawShots || []).filter(sh => sh && !sh.isMulligan);
                        valid.forEach((sh, i) => {
                            if (!isPutter(sh.club)) return;
                            const sLine = (sh.trajectory && sh.trajectory.includes('/')) ? sh.trajectory.split('/')[0] : 'ST';
                            if (sLine !== lineDir) return;
                            const d = parseFloat(sh.distance) || 0;
                            if (strictRange && ((isShort && d > 6) || (!isShort && d <= 5))) return;
                            total++;
                            const nxt = valid[i + 1];
                            if (nxt && isHoleIn(nxt.club)) {
                                succ++;
                            } else if (sh.puttResult) {
                                decodePuttMissComponents(sh.puttResult, sh.trajectory).forEach(code => {
                                    missMap[code] = (missMap[code] || 0) + 1;
                                });
                            }
                        });
                    });
                });
            };

            collectPutts(true);
            let rangeTxt = isShort ? '6m↓' : '5m↑';
            if (total < 3) { collectPutts(false); rangeTxt = '전체거리'; }

            if (total === 0) {
                l1.innerHTML = `<span class="text-slate-300">📊 [퍼터 · ${lineLabelMap[lineDir] || lineDir}] 과거 기록이 아직 없습니다.</span>`;
                l2.innerHTML = `<span class="text-slate-400">퍼트 미스 원인을 함께 기록하면 성향을 미리 알려드립니다.</span>`;
                return;
            }
            const missRate = Math.round(((total - succ) / total) * 100);
            const prName = { SHT: '짧음(SHT)', LNG: '길음(LNG)', PRO: '높게(PRO)', AMA: '낮게(AMA)', PUL: '당김(PUL)', PSH: '밀림(PSH)' };
            const topMisses = Object.entries(missMap).sort((a, b) => b[1] - a[1]).slice(0, 2);

            l1.innerHTML = `📊 <span class="text-amber-300">[PT · ${lineLabelMap[lineDir] || lineDir} · ${rangeTxt}]</span> ${total}회 · 홀인 ${Math.round((succ/total)*100)}% (미스 ${missRate}%)`;
            if (topMisses.length > 0) {
                const mTxt = topMisses.map(([k, v]) => `${prName[k] || k} ${v}회`).join(', ');
                l2.innerHTML = `⚠️ 주된 미스: <span class="text-amber-200 font-bold">${mTxt}</span>`;
            } else {
                l2.innerHTML = `<span class="text-slate-300">💡 미스 원인 기록이 쌓이면 경사/거리 성향을 미리 경고합니다.</span>`;
            }
            return;
        }

        // =====================================================================
        // 상단 3줄: 현재 샷순서 & 남은거리 구간별 과거 클럽 추천 TOP 2 (평균비거리 · 온그린/FIR · 주요 탄착방향)
        // =====================================================================
        if (dh && dt) {
            const rawDist = parseFloat(st.distance) || 0;
            const shotOrder = typeof st.shotOrder === 'number' ? st.shotOrder : (st.isFirst ? 0 : 1);
            const currentPar = parBoardData[currentHole] || 4;
            const isPar45Tee = (shotOrder === 0 && currentPar > 3);
            const plInfo = (!isPar45Tee && typeof window.computeModalPlaysLikeInfo === 'function') ? window.computeModalPlaysLikeInfo() : null;
            const curDist = (plInfo && plInfo.valid) ? plInfo.playsLikeM : rawDist;
            const isPlaysLikeRec = !!(plInfo && plInfo.valid && Math.round(plInfo.playsLikeM) !== Math.round(rawDist));
            const bucket = getCaddyDistanceBucket(curDist);
            const orderLabel = shotOrder === 0 ? (currentPar === 3 ? '파3 티샷' : '티샷') : (shotOrder === 1 ? '세컨샷' : `${shotOrder + 1}rd샷`);

            if (!bucket) {
                dh.innerHTML = `🎯 <span class="text-amber-300">[${orderLabel}]</span> 남은 거리(m)를 입력하세요`;
                dt.innerHTML = `<div class="text-[9.5px] text-slate-400">거리별 과거 클럽 추천 TOP 2 (평균거리·온그린·주탄착)가 표시됩니다.</div>`;
            } else {
                const scanDistClubs = (orderMode, distMatchFn) => {
                    const map = {};
                    let tot = 0;
                    (roundHistoryDatabase || []).forEach(r => {
                        if (!r || !r.shotDetails) return;
                        Object.entries(r.shotDetails).forEach(([h, rawShots]) => {
                            const hNum = Number(h);
                            const hPar = (r.pars && r.pars[hNum]) ? r.pars[hNum] : 4;
                            const valid = (rawShots || []).filter(sh => sh && !sh.isMulligan);
                            valid.forEach((sh, i) => {
                                const sc = sh.club;
                                if (!sc || isPutter(sc) || isPenalty(sc) || isSpecialTee(sc) || isHoleIn(sc) || isConcede(sc)) return;
                                if (currentEditingRoundId && r.id === currentEditingRoundId && hNum === currentHole && i === window.modalEditingIdx) return;

                                if (orderMode === 'EXACT') {
                                    if (shotOrder === 0) {
                                        if (i !== 0) return;
                                        if (isPar45Tee && hPar <= 3) return;
                                        if (!isPar45Tee && hPar > 3) return;
                                    } else if (shotOrder === 1) {
                                        if (i !== 1) return;
                                    } else {
                                        if (i < 2) return;
                                    }
                                } else if (orderMode === 'NON_TEE') {
                                    if (i === 0) return;
                                }

                                const d = parseFloat(sh.distance) || 0;
                                if (!distMatchFn(d)) return;

                                tot++;
                                if (!map[sc]) {
                                    map[sc] = {
                                        club: sc, cnt: 0, distSum: 0, distCnt: 0,
                                        lies: {}, grHit: 0, fwHit: 0, deadCnt: 0,
                                        proxSum: 0, proxCnt: 0,
                                        tmCounts: {}, tmTotal: 0,
                                        trajCounts: {}
                                    };
                                }
                                const item = map[sc];
                                item.cnt++;

                                if (sh.trajectory && sh.trajectory !== '-' && sh.trajectory !== 'AP') {
                                    item.trajCounts[sh.trajectory] = (item.trajCounts[sh.trajectory] || 0) + 1;
                                }

                                const nxt = valid[i + 1];
                                const isDead = !!(nxt && (isPenalty(nxt.club) || isSpecialTee(nxt.club)));
                                let resLie = 'FW';
                                if (isDead) {
                                    item.deadCnt++;
                                    resLie = String(nxt.landing || '').includes('OB') ? 'OB' : 'HZ';
                                    item.lies[resLie] = (item.lies[resLie] || 0) + 1;
                                } else {
                                    let remDist = 0;
                                    if (!nxt || isHoleIn(nxt.club)) {
                                        resLie = 'GR'; remDist = 0; item.grHit++;
                                    } else if (isConcede(nxt.club)) {
                                        resLie = 'GR'; remDist = parseFloat(nxt.distance) || 1.0; item.grHit++;
                                    } else if (isPutter(nxt.club) || isGreen(nxt.landing)) {
                                        resLie = 'GR'; remDist = parseFloat(nxt.distance) || 0; item.grHit++;
                                    } else if (nxt.undulation === '트러블' || isTrouble(nxt.landing)) {
                                        resLie = 'TR'; remDist = parseFloat(nxt.distance) || 0;
                                    } else if (isBunker(nxt.landing)) {
                                        resLie = 'BK'; remDist = parseFloat(nxt.distance) || 0;
                                    } else if (isFairway(nxt.landing)) {
                                        resLie = 'FW'; remDist = parseFloat(nxt.distance) || 0; item.fwHit++;
                                    } else if (isRough(nxt.landing)) {
                                        resLie = 'RH'; remDist = parseFloat(nxt.distance) || 0;
                                    } else {
                                        resLie = nxt.landing || 'FW'; remDist = parseFloat(nxt.distance) || 0;
                                    }
                                    item.lies[resLie] = (item.lies[resLie] || 0) + 1;
                                    const traveled = getShotTraveledDistance(sh, nxt);
                                    if (traveled > 0) { item.distSum += traveled; item.distCnt++; }
                                    item.proxSum += remDist;
                                    item.proxCnt++;
                                }

                                // 타겟 결과(targetMiss) 집계: 명시된 미스 방향은 항상 집계, 정타/중앙('')은 성공 안착 시 집계
                                if (sh.targetMiss !== undefined) {
                                    const tmVal = sh.targetMiss || '';
                                    if (tmVal) {
                                        item.tmCounts[tmVal] = (item.tmCounts[tmVal] || 0) + 1;
                                        item.tmTotal++;
                                    } else if (!isDead && ((isPar45Tee && resLie === 'FW') || (!isPar45Tee && resLie === 'GR'))) {
                                        item.tmCounts['CENTER'] = (item.tmCounts['CENTER'] || 0) + 1;
                                        item.tmTotal++;
                                    }
                                }
                            });
                        });
                    });

                    const list = Object.values(map).map(it => {
                        it.succRate = it.cnt > 0 ? ((isPar45Tee ? it.fwHit : it.grHit) / it.cnt) : 0;
                        return it;
                    }).sort((a, b) => (b.cnt - a.cnt) || (b.succRate - a.succRate) || (a.deadCnt - b.deadCnt));
                    return { tot, list };
                };

                let dRes = scanDistClubs('EXACT', bucket.match);
                let scopeTag = isPlaysLikeRec ? `${orderLabel} · 체감 ${fmtFieldDist(curDist, 0)} (${bucket.label})` : `${orderLabel} · ${bucket.label}`;
                let fbTag = '';

                if (dRes.tot === 0 && shotOrder >= 1) {
                    dRes = scanDistClubs('NON_TEE', bucket.match);
                    if (dRes.tot > 0) fbTag = ' (필드전체)';
                }
                if (dRes.tot === 0 && !bucket.isShort && bucket.min < 200) {
                    dRes = scanDistClubs('ALL', bucket.match);
                    if (dRes.tot > 0) fbTag = ' (전체샷)';
                }
                if (dRes.tot === 0 && bucket.isShort) {
                    dRes = scanDistClubs('NON_TEE', (v) => v > 0 && v <= 100);
                    if (dRes.tot > 0) { scopeTag = `필드샷 · 100m↓`; fbTag = ` (${bucket.label} 0회)`; }
                }

                // 연습데이터 + 실전 통합 클럽 평균 데이터를 보조 후보로 병합 (실전 구간 표본이 부족하거나 연습데이터가 있는 경우)
                const unifiedPracticeRecs = getUnifiedClubShotRecords().filter(r => r.source === 'practice');
                if (unifiedPracticeRecs.length > 0 && !isPar45Tee) {
                    const pClubMap = {};
                    unifiedPracticeRecs.forEach(pr => {
                        if (!pClubMap[pr.club]) pClubMap[pr.club] = { cnt: 0, distSum: 0, devSum: 0 };
                        pClubMap[pr.club].cnt++;
                        pClubMap[pr.club].distSum += pr.distance;
                        pClubMap[pr.club].devSum += pr.deviation;
                    });
                    Object.entries(pClubMap).forEach(([pClub, stP]) => {
                        const pAvgD = stP.distSum / stP.cnt;
                        const pAvgDev = stP.devSum / stP.cnt;
                        const diffFromTarget = Math.abs(pAvgD - curDist);
                        if (diffFromTarget <= 12) {
                            const existing = dRes.list.find(it => it.club === pClub);
                            if (!existing) {
                                dRes.list.push({
                                    club: pClub,
                                    cnt: stP.cnt,
                                    distSum: stP.distSum,
                                    distCnt: stP.cnt,
                                    lies: { GR: 0 },
                                    grHit: 0,
                                    fwHit: 0,
                                    deadCnt: 0,
                                    proxSum: 0,
                                    proxCnt: 0,
                                    tmCounts: {},
                                    tmTotal: 0,
                                    trajCounts: {},
                                    succRate: Math.max(0.25, 1 - (diffFromTarget / 20)),
                                    isPracticeRec: true,
                                    practiceAvgDev: pAvgDev
                                });
                                dRes.tot += stP.cnt;
                                if (!fbTag) fbTag = ' +연습데이터';
                            } else {
                                existing.practiceAvgD = Math.round(pAvgD);
                                existing.practiceAvgDev = pAvgDev;
                            }
                        }
                    });
                    dRes.list.sort((a, b) => (b.cnt - a.cnt) || (b.succRate - a.succRate) || (a.deadCnt - b.deadCnt));
                }

                const smartRanked = _getRankedFieldClubsByDistance(curDist, {
                    isFirst: st.isFirst,
                    par: currentPar,
                    landing: st.landing
                });
                const buildFallbackObj = (scObj) => {
                    const hit = dRes.list.find(x => x.club === scObj.name);
                    if (hit) return hit;
                    return {
                        club: scObj.name,
                        cnt: 0,
                        distSum: scObj.refDist ? scObj.refDist : 0,
                        distCnt: scObj.refDist ? 1 : 0,
                        lies: {},
                        grHit: 0,
                        fwHit: 0,
                        deadCnt: 0,
                        proxSum: 0,
                        proxCnt: 0,
                        tmCounts: {},
                        tmTotal: 0,
                        trajCounts: {},
                        succRate: 0,
                        isSmartSetting: true
                    };
                };

                if (smartRanked.length === 0 && dRes.tot === 0) {
                    dh.innerHTML = `🎯 <span class="text-amber-300">[${scopeTag}]</span> 과거 선택 기록 없음`;
                    dt.innerHTML = `<div class="text-[9.5px] text-slate-400">해당 거리 구간의 과거 데이터가 아직 없습니다.</div>`;
                } else {
                    const recs = [];
                    const primarySmart = smartRanked[0] ? buildFallbackObj(smartRanked[0]) : dRes.list[0];
                    recs.push({ item: primarySmart, tag: '추천1', isEff: false });

                    let hasHighEffSecond = false;
                    if (smartRanked.length >= 2) {
                        const secondSmart = buildFallbackObj(smartRanked[1]);
                        recs.push({ item: secondSmart, tag: '추천2', isEff: true });
                        hasHighEffSecond = true;
                    } else if (dRes.list.length >= 2) {
                        const others = dRes.list.filter(x => x.club !== primarySmart.club);
                        if (others.length > 0) {
                            recs.push({ item: others[0], tag: '추천2', isEff: false });
                        }
                    }

                    const rateShortLabel = isPar45Tee ? 'FIR' : 'ON';
                    const effNote = hasHighEffSecond ? (isPar45Tee ? ' · Top2 고FIR' : ' · Top2 고적중') : '';
                    dh.innerHTML = `🎯 <span class="text-amber-300">[${scopeTag}]</span> 추천 (${dRes.tot}회)<span class="text-[8.5px] text-slate-400 font-normal">${fbTag}${effNote}</span>`;

                    const tmLabelMap = isPar45Tee
                        ? { CENTER: '중앙', TL: '좌심함', ML: '좌미스', MR: '우미스', TR: '우심함', OL: '좌·김', OC: '김', OR: '우·김', SL: '좌·짧', SC: '짧음', SR: '우·짧' }
                        : { CENTER: '정타', OL: '좌·김', OC: '김', OR: '우·김', ML: '좌측', MR: '우측', SL: '좌·짧', SC: '짧음', SR: '우·짧', TL: '좌심함', TR: '우심함' };

                    const lieColor = (l) => {
                        if (l === 'GR' || l === 'FW') return 'text-emerald-300';
                        if (l === 'RH' || l === 'BK') return 'text-amber-300';
                        return 'text-rose-400';
                    };

                    const cardsHtml = recs.map(({ item: it, tag, isEff }) => {
                        const isSel = it.club === c;
                        const cardCls = isSel
                            ? 'bg-emerald-950/90 border-emerald-400/90 ring-1 ring-emerald-400/40'
                            : 'bg-slate-800/90 border-slate-700 hover:border-slate-500';
                        const badgeCls = isEff
                            ? 'bg-sky-500/25 text-sky-300 border-sky-400/50'
                            : (tag === 'Top1' ? 'bg-amber-500/25 text-amber-300 border-amber-400/50' : 'bg-slate-700 text-slate-300 border-slate-600');

                        const avgD = it.distCnt > 0 ? `${Math.round(it.distSum / it.distCnt)}m` : '-';
                        const succPct = Math.round(it.succRate * 100);
                        const succCls = succPct >= 60 ? 'text-emerald-300' : (succPct >= 35 ? 'text-amber-300' : 'text-rose-400');

                        let dirHtml = '';
                        if (it.tmTotal > 0) {
                            const topTm = Object.entries(it.tmCounts).sort((a, b) => b[1] - a[1])[0];
                            const tmCode = topTm[0];
                            const tmPct = Math.round((topTm[1] / it.tmTotal) * 100);
                            const tmName = tmLabelMap[tmCode] || tmCode;
                            const tmCls = tmCode === 'CENTER' ? 'text-emerald-300' : ((tmCode === 'TL' || tmCode === 'TR') ? 'text-red-400' : 'text-rose-300');
                            dirHtml = `<span class="${tmCls} font-bold truncate">${tmName} ${tmPct}%</span>`;
                        } else {
                            if (it.isPracticeRec) {
                                const pDev = it.practiceAvgDev || 0;
                                const pDevStr = Math.abs(pDev) < 0.3 ? '중앙' : (pDev < 0 ? `L${Math.abs(pDev).toFixed(1)}m` : `R${pDev.toFixed(1)}m`);
                                dirHtml = `<span class="text-sky-300 font-bold truncate">연습 ${pDevStr}</span>`;
                            } else {
                                // 타겟 결과 미입력 과거 데이터 폴백: 주안착 라이 + 주구질
                                const topLieEntry = Object.entries(it.lies).sort((a, b) => b[1] - a[1])[0];
                                const topTrajEntry = Object.entries(it.trajCounts).sort((a, b) => b[1] - a[1])[0];
                                const lieCode = topLieEntry ? topLieEntry[0] : '-';
                                const trajTxt = topTrajEntry ? `(${topTrajEntry[0]})` : '';
                                dirHtml = `<span class="${lieColor(lieCode)} font-bold truncate">${lieCode}${trajTxt}</span>`;
                            }
                        }

                        return `<button type="button" onclick="setModalClub('${it.club}')" class="w-full flex flex-col gap-1 px-2 py-1.5 rounded-lg border text-left transition-all active:scale-[0.98] ${cardCls}">
                            <div class="w-full flex items-center justify-between gap-1 leading-none">
                                <div class="flex items-center gap-1 min-w-0">
                                    <span class="px-1 py-0.5 rounded border text-[8px] font-black leading-none shrink-0 ${badgeCls}">${tag}</span>
                                    <span class="font-black text-white text-[11px] truncate">${it.club}</span>
                                    <span class="text-[8px] text-slate-400 shrink-0">(${it.cnt})</span>
                                </div>
                                <span class="font-black text-amber-200 text-[10.5px] shrink-0">${avgD}</span>
                            </div>
                            <div class="w-full flex items-center justify-between gap-1 text-[9px] leading-none pt-0.5 border-t border-slate-700/70">
                                <span class="${it.isPracticeRec ? 'text-sky-300' : succCls} font-black shrink-0">${it.isPracticeRec ? '🎯연습추천' : `${rateShortLabel} ${succPct}%`}</span>
                                ${dirHtml}
                            </div>
                        </button>`;
                    }).join('');

                    const gridColsCls = recs.length === 1 ? 'grid-cols-1' : 'grid-cols-2';
                    dt.innerHTML = `<div class="grid ${gridColsCls} gap-1.5">${cardsHtml}</div>`;
                }
            }
        }

        // =====================================================================
        // 하단 2줄 (기존 유지): 선택한 [클럽 + 라이 + 언듈] 미스 확률 & 주된 미스
        // =====================================================================
        const selLand = st.landing || 'FW';
        const selUndul = st.undulation || '평지';
        const selWind = st.windDir || '무';

        const scanHistory = (mode) => {
            let total = 0, missCnt = 0, distSum = 0, distCnt = 0;
            const missReasons = {};

            (roundHistoryDatabase || []).forEach(r => {
                if (!r || !r.shotDetails) return;
                Object.entries(r.shotDetails).forEach(([h, rawShots]) => {
                    const valid = (rawShots || []).filter(sh => sh && !sh.isMulligan);
                    valid.forEach((sh, i) => {
                        if (sh.club !== c) return;
                        if (currentEditingRoundId && r.id === currentEditingRoundId && Number(h) === currentHole && i === window.modalEditingIdx) return;

                        const wasLegTr = (sh.undulation === '트러블');
                        const shLand = wasLegTr ? 'TR' : (sh.landing || (i === 0 ? 'TEE' : 'FW'));
                        const shUndul = wasLegTr ? '평지' : (sh.undulation || '평지');

                        if (mode === 'EXACT' && (shLand !== selLand || shUndul !== selUndul)) return;
                        if (mode === 'CLUB_LIE' && shLand !== selLand) return;

                        total++;
                        const nxt = valid[i + 1];
                        const isDead = nxt && (isPenalty(nxt.club) || isSpecialTee(nxt.club));
                        let reason = null;
                        if (isDead) {
                            reason = String(nxt.landing || '').includes('OB') ? 'OB(벌타)' : '해저드(벌타)';
                        } else if (sh.trajectory === 'TP') {
                            reason = '탑핑(TP)';
                        } else if (sh.trajectory === 'DF') {
                            reason = '뒷땅(DF)';
                        } else if (sh.trajectory === 'SL' || sh.trajectory === 'PSL') {
                            reason = '슬라이스';
                        } else if (sh.trajectory === 'HK' || sh.trajectory === 'PHK') {
                            reason = '훅';
                        } else if (nxt && isTrouble(nxt.landing)) {
                            reason = '트러블행';
                        } else if (nxt && isBunker(nxt.landing)) {
                            reason = '벙커행';
                        }

                        if (reason) {
                            missCnt++;
                            missReasons[reason] = (missReasons[reason] || 0) + 1;
                        } else if (nxt) {
                            const traveled = getShotTraveledDistance(sh, nxt);
                            if (traveled > 0 && sh.trajectory !== 'AP') { distSum += traveled; distCnt++; }
                        }
                    });
                });
            });
            return { total, missCnt, missReasons, avgDist: distCnt > 0 ? Math.round(distSum / distCnt) : 0 };
        };

        let res = scanHistory('EXACT');
        let tagLabel = `${c}·${selLand}·${selUndul}`;
        let fallbackNote = '';

        if (res.total === 0) {
            res = scanHistory('CLUB_LIE');
            if (res.total > 0) {
                tagLabel = `${c}·${selLand}`;
                fallbackNote = ` (${selUndul} 0회→라이기준)`;
            } else {
                res = scanHistory('CLUB_ONLY');
                if (res.total > 0) {
                    tagLabel = `${c} 전체`;
                    fallbackNote = ` (${selLand} 0회→클럽기준)`;
                }
            }
        }

        const windTag = selWind !== '무' ? ` · 💨${selWind}` : '';
        if (res.total === 0) {
            l1.innerHTML = `<span class="text-slate-300">📊 [${tagLabel}${windTag}] 과거 기록이 아직 없습니다.</span>`;
            l2.innerHTML = `<span class="text-slate-400">샷 데이터가 쌓이면 조건별 미스 확률과 주된 미스를 미리 보여드립니다.</span>`;
            return;
        }

        const missPct = Math.round((res.missCnt / res.total) * 100);
        const pctColor = missPct >= 40 ? 'text-red-400' : (missPct >= 20 ? 'text-amber-300' : 'text-emerald-400');
        l1.innerHTML = `📊 <span class="text-sky-300">[${tagLabel}]</span> ${res.total}회 · 미스율 <span class="${pctColor} font-black">${missPct}%</span>(${res.missCnt}/${res.total})<span class="text-[8.5px] text-slate-400 font-normal">${fallbackNote}${windTag}</span>`;

        // 해당 클럽의 과거 타겟 미스 분포도 함께 스캔
        const tmCounts = {};
        let tmSample = 0;
        (roundHistoryDatabase || []).forEach(r => {
            if (!r || !r.shotDetails) return;
            Object.entries(r.shotDetails).forEach(([h, rawShots]) => {
                const valid = (rawShots || []).filter(sh => sh && !sh.isMulligan);
                valid.forEach((sh, i) => {
                    if (sh.club !== c) return;
                    if (currentEditingRoundId && r.id === currentEditingRoundId && Number(h) === currentHole && i === window.modalEditingIdx) return;
                    if (sh.targetMiss) {
                        tmCounts[sh.targetMiss] = (tmCounts[sh.targetMiss] || 0) + 1;
                        tmSample++;
                    }
                });
            });
        });
        const tmLabelMap = { OL:'좌·김', OC:'김', OR:'우·김', ML:'좌측', MR:'우측', SL:'좌·짧', SC:'짧음', SR:'우·짧', TL:'좌심함', TR:'우심함' };
        const topTM = Object.entries(tmCounts).sort((a, b) => b[1] - a[1])[0];
        const tmHint = (topTM && tmSample >= 1) ? ` <span class="text-rose-300">· 주탄착:${tmLabelMap[topTM[0]] || topTM[0]} ${Math.round((topTM[1] / tmSample) * 100)}%(${topTM[1]})</span>` : '';

        const sortedReasons = Object.entries(res.missReasons).sort((a, b) => b[1] - a[1]).slice(0, 2);
        const avgDistTxt = res.avgDist > 0 ? ` <span class="text-slate-400">· 정타 ${res.avgDist}m</span>` : '';
        if (sortedReasons.length === 0) {
            l2.innerHTML = `✅ <span class="text-emerald-300">스윙 미스 없음</span>${avgDistTxt}${tmHint}`;
        } else {
            const topTxt = sortedReasons.map(([r, cnt]) => `${r} ${Math.round((cnt/res.total)*100)}%(${cnt})`).join(', ');
            l2.innerHTML = `⚠️ 미스: <span class="text-amber-200 font-bold">${topTxt}</span>${avgDistTxt}${tmHint}`;
        }
    };
    
    window.renderModalUI = function() {
        const st = window.modalShotState;
        const pst = window.modalPrevShotState;
        const isNewShotMode = (window.modalEditingIdx === -1);
        const hasPrevCard = (isNewShotMode && pst && pst.prevIdx >= 0);

        const isPuttDistMode = isPutter(st.club) || isConcede(st.club) || isHoleIn(st.club);
        const activeUnitTxt = isPuttDistMode ? getPuttUnit() : getFieldUnit();
        const mDistLbl = document.getElementById('modal-dist-label');
        const mDistUnit = document.getElementById('modal-dist-unit');
        if (mDistLbl) mDistLbl.innerText = `🎯 남은 거리 (${activeUnitTxt})`;
        if (mDistUnit) mDistUnit.innerText = activeUnitTxt;
        document.getElementById('modal-dist-input').value = isPuttDistMode ? toDisplayPutt(st.distance, 1) : toDisplayField(st.distance, 0);

        // 0. ⏮️ 직전 샷 결과 마감 카드 (새 샷 추가 / GPS 종료 시에만 표시)
        const prevCard = document.getElementById('modal-prev-result-card');
        const setupDivider = document.getElementById('modal-current-setup-divider');
        const setupLabel = document.getElementById('modal-current-setup-label');
        if (prevCard) {
            if (hasPrevCard) {
                prevCard.classList.remove('hidden');
                const penOffset = pst.penaltyType === 'OB_ST' ? 2 : ((pst.penaltyType === 'HZ' || pst.penaltyType === 'OB_RETEE') ? 1 : 0);
                const effOrderTag = formatShotOrdinal((st.shotOrder || 0) + 1 + penOffset);
                if (setupDivider) setupDivider.classList.remove('hidden');
                if (setupLabel) {
                    const penBadgeTxt = pst.penaltyType === 'HZ' ? ' (+1벌타)' : (pst.penaltyType === 'OB_RETEE' ? ' (OB 재티 +1)' : (pst.penaltyType === 'OB_ST' ? ' (특설티 +2)' : ''));
                    setupLabel.innerText = `⛳ ${effOrderTag} 샷 준비${penBadgeTxt}`;
                }
                const titleEl = document.getElementById('shot-modal-title');
                if (titleEl && isNewShotMode) {
                    const gDist = pst.gpsTraveledM;
                    titleEl.innerText = (gDist !== null && gDist !== undefined && !isNaN(gDist))
                        ? `⛳ ${effOrderTag} 샷 정보 입력 · 📍GPS ${gDist}m`
                        : `⛳ ${effOrderTag} 샷 정보 입력`;
                }

                const prevTitle = document.getElementById('modal-prev-result-title');
                if (prevTitle) {
                    const gpsTag = pst.gpsDistance > 0 ? ` · 📍${fmtFieldDist(pst.gpsDistance, 0)}` : '';
                    prevTitle.innerText = `⏮️ 직전 샷 결과 (${pst.orderTag} ${pst.club}${gpsTag})`;
                }

                const prevFieldWrap = document.getElementById('modal-prev-field-wrap');
                const prevPuttWrap = document.getElementById('modal-prev-putt-wrap');
                if (!pst.isPutter) {
                    if (prevFieldWrap) prevFieldWrap.classList.remove('hidden');
                    if (prevPuttWrap) prevPuttWrap.classList.add('hidden');

                    const prevTrajSel = document.getElementById('modal-prev-traj-select');
                    if (prevTrajSel) {
                        const fieldTrajOpts = [
                            {n:"ST(직진)",v:"ST"}, {n:"DW(드로우)",v:"DW"}, {n:"FD(페이드)",v:"FD"}, {n:"PL(풀)",v:"PL"},
                            {n:"HK(훅)",v:"HK"}, {n:"PSL(푸시슬)",v:"PSL"}, {n:"PS(푸시)",v:"PS"}, {n:"SL(슬라이스)",v:"SL"},
                            {n:"PHK(풀훅)",v:"PHK"}, {n:"TP(탑핑)",v:"TP"}, {n:"DF(뒷땅)",v:"DF"}, {n:"AP(어프로치)",v:"AP"}
                        ];
                        prevTrajSel.innerHTML = fieldTrajOpts.map(t => `<option value="${t.v}" ${t.v === pst.trajectory ? 'selected' : ''}>${t.n}</option>`).join('');
                        prevTrajSel.value = pst.trajectory || 'ST';
                    }

                    const prevTmLbl = document.getElementById('modal-prev-target-miss-label');
                    const prevSsBtn = document.getElementById('btn-modal-prev-shortside');
                    const prevTmGrid = document.getElementById('modal-prev-target-miss-grid');
                    if (prevTmLbl) {
                        const lp = buildPracticeLateralProfile().getClubSpread(pst.club);
                        const spreadHint = lp.hasAnyPractice ? ` (연습 L${lp.avgLeft}/R${lp.avgRight}m)` : '';
                        prevTmLbl.innerText = (pst.isTeeMode ? '🎯 티샷 타겟 결과' : '🎯 타겟 결과') + spreadHint;
                    }
                    if (prevSsBtn) {
                        if (pst.isTeeMode) {
                            prevSsBtn.classList.add('hidden');
                            pst.shortSide = false;
                        } else {
                            prevSsBtn.classList.remove('hidden');
                            prevSsBtn.className = pst.shortSide
                                ? 'px-2 py-0.5 rounded-full border text-[9px] font-black transition-all active:scale-95 bg-red-600 text-white border-red-700 shadow-sm'
                                : 'px-2 py-0.5 rounded-full border text-[9px] font-bold transition-all active:scale-95 bg-white text-gray-500 border-gray-200 hover:bg-rose-50';
                        }
                    }
                    if (prevTmGrid) {
                        const opts = pst.isTeeMode ? TARGET_MISS_TEE_OPTIONS : TARGET_MISS_3X3_OPTIONS;
                        prevTmGrid.className = pst.isTeeMode ? 'flex-1 min-w-0 grid grid-cols-5 gap-1' : 'flex-1 min-w-0 grid grid-cols-3 gap-1';
                        prevTmGrid.innerHTML = opts.map(o => {
                            const active = (pst.targetMiss || '') === o.v;
                            let cls = 'bg-white text-gray-700 border-gray-200 hover:bg-rose-50';
                            if (active) {
                                if (o.v === '') cls = 'bg-emerald-600 text-white border-emerald-700 shadow-sm';
                                else if (o.v === 'TL' || o.v === 'TR') cls = 'bg-red-600 text-white border-red-700 shadow-sm';
                                else cls = 'bg-rose-500 text-white border-rose-600 shadow-sm';
                            }
                            const szCls = window.isSeniorMode ? 'py-2.5 px-1 text-xs font-extrabold' : 'py-1 px-0.5 text-[10px] font-bold';
                            return `<button type="button" onclick="setPrevModalTargetMiss('${o.v}')" class="border rounded-lg transition-all active:scale-95 ${szCls} ${cls}">${o.n}</button>`;
                        }).join('');
                    }
                    const prevPenCol = document.getElementById('modal-prev-penalty-col');
                    if (prevPenCol) {
                        const penBtns = [
                            { k: 'HZ', label: '🌊 HZ', activeCls: 'bg-amber-500 text-white border-amber-600 shadow-sm' },
                            { k: 'OB_RETEE', label: '🚫 OB재티', activeCls: 'bg-red-600 text-white border-red-700 shadow-sm' },
                            { k: 'OB_ST', label: '🚩 OB특설', activeCls: 'bg-rose-700 text-white border-rose-800 shadow-sm' }
                        ];
                        prevPenCol.innerHTML = penBtns.map(b => {
                            const isAct = pst.penaltyType === b.k;
                            const cls = isAct ? b.activeCls : 'bg-white text-red-700 border-red-200 hover:bg-red-50';
                            return `<button type="button" onclick="setPrevModalPenalty('${b.k}')" class="flex-1 py-1 px-0.5 border rounded-lg font-black text-[9.5px] leading-tight transition-all active:scale-95 whitespace-nowrap ${cls}">${b.label}</button>`;
                        }).join('');
                    }
                } else {
                    if (prevFieldWrap) prevFieldWrap.classList.add('hidden');
                    if (prevPuttWrap) prevPuttWrap.classList.remove('hidden');
                    const prevPuttGrid = document.getElementById('modal-prev-putt-result-grid');
                    if (prevPuttGrid) {
                        prevPuttGrid.innerHTML = renderPutt9WayGridHtml(pst.puttResult, pst.trajectory, 'setPrevModalPuttResult');
                    }
                    const prevCauseWrap = document.getElementById('modal-prev-putt-cause-wrap');
                    const prevCauseGrid = document.getElementById('modal-prev-putt-cause-grid');
                    const normPrevPr = normalizePuttResultFor9Way(pst.puttResult, pst.trajectory);
                    if (prevCauseWrap && prevCauseGrid) {
                        if (normPrevPr) {
                            prevCauseWrap.classList.remove('hidden');
                            prevCauseGrid.innerHTML = renderPuttCauseGridHtml(pst.puttCause || '', 'setPrevModalPuttCause');
                        } else {
                            prevCauseWrap.classList.add('hidden');
                        }
                    }
                }
            } else {
                prevCard.classList.add('hidden');
                if (setupDivider) setupDivider.classList.add('hidden');
            }
        }

        // 1. 클럽 드롭다운 (+ 퍼터 선택 시 퍼트 라인/경사 드롭다운을 샷 전 정보에 나란히 배치)
        let allClubs = [...myClubs, {name: 'PEN'}, {name: 'S.T'}, {name: 'HOLE'}, {name: 'OK'}];
        if (st.club && !allClubs.some(c => c.name === st.club)) {
            allClubs.unshift({ name: st.club });
        }
        const clubSel = document.getElementById('modal-club-select');
        if (clubSel) {
            clubSel.innerHTML = allClubs.map(c => `<option value="${c.name}" ${c.name === st.club ? 'selected' : ''}>${c.name}</option>`).join('');
            clubSel.value = st.club;
        }

        const isPutt = isPutter(st.club);
        const isSys = isHoleIn(st.club) || isConcede(st.club) || isPenalty(st.club) || isSpecialTee(st.club);

        // 2. 클럽 · 라이 · 경사(또는 퍼트 라인/경사) 한 줄 3열 배치
        const clubCol = document.getElementById('modal-club-col');
        const landSection = document.getElementById('modal-land-section');
        const landSel = document.getElementById('modal-land-select');
        const undulSection = document.getElementById('modal-undul-section');
        const undulSel = document.getElementById('modal-undul-select');
        const puttLineCol = document.getElementById('modal-putt-line-col');
        const puttLineSel = document.getElementById('modal-putt-line-select');
        const windSection = document.getElementById('modal-wind-section');

        if (landSel) {
            landSel.innerHTML = window.currentModalLandOptions.map(l => `<option value="${l.v}" ${l.v === st.landing ? 'selected' : ''}>${l.n}</option>`).join('');
            landSel.value = st.landing;
        }
        if (!isPutt && !isSys) {
            // 일반 필드 샷: [클럽] [라이] [경사] 3열 1줄
            if (clubCol) clubCol.className = '';
            if (landSection) landSection.className = '';
            if (undulSection) { undulSection.className = ''; undulSection.classList.remove('hidden'); }
            if (puttLineCol) puttLineCol.classList.add('hidden');
            if (undulSel) {
                undulSel.innerHTML = SHOT_UNDUL_OPTIONS.map(u => `<option value="${u.v}" ${(st.undulation || '평지') === u.v ? 'selected' : ''}>${u.n}</option>`).join('');
                undulSel.value = st.undulation || '평지';
            }
        } else if (isPutt) {
            // 퍼터: [클럽] [라이] [라인/경사] 3열 1줄
            if (clubCol) clubCol.className = '';
            if (landSection) landSection.className = '';
            if (undulSection) undulSection.classList.add('hidden');
            if (puttLineCol) { puttLineCol.className = ''; puttLineCol.classList.remove('hidden'); }
            if (puttLineSel) {
                puttLineSel.innerHTML = window.currentModalTrajOptions.map(t => `<option value="${t.v}" ${t.v === st.trajectory ? 'selected' : ''}>${t.n}</option>`).join('');
                puttLineSel.value = st.trajectory;
            }
        } else {
            // 시스템 샷(PEN/S.T/HOLE/OK): [클럽] [라이(2칸)]
            if (clubCol) clubCol.className = '';
            if (landSection) landSection.className = 'col-span-2';
            if (undulSection) undulSection.classList.add('hidden');
            if (puttLineCol) puttLineCol.classList.add('hidden');
        }

        // 3. 바람 방향 (일반 필드 샷에만 표시)
        if (!isPutt && !isSys) {
            if (windSection) {
                windSection.classList.remove('hidden');
                const hintEl = document.getElementById('modal-wind-weather-hint');
                if (hintEl) {
                    const curWindLvl = document.getElementById('round-wind') ? document.getElementById('round-wind').value : '없음';
                    const rw = window.currentRoundWeather;
                    if (rw && typeof rw.windSpeedMs === 'number') {
                        const isBack9 = currentHole >= 10;
                        const hSpd = isBack9 && typeof rw.backWindMs === 'number' ? rw.backWindMs : (typeof rw.frontWindMs === 'number' ? rw.frontWindMs : rw.windSpeedMs);
                        const hComp = isBack9 && rw.backCompass ? rw.backCompass : (rw.frontCompass || rw.windCompass || '');
                        const halfPrefix = isBack9 ? '후반 ' : '전반 ';
                        hintEl.innerText = `${curWindLvl} · ${halfPrefix}${hSpd.toFixed(1)}m/s${hComp ? ' ' + hComp + '풍' : ''}`;
                        hintEl.classList.remove('hidden');
                    } else if (curWindLvl && curWindLvl !== '없음') {
                        hintEl.innerText = `라운드 바람: ${curWindLvl}`;
                        hintEl.classList.remove('hidden');
                    } else {
                        hintEl.classList.add('hidden');
                    }
                }
                const windGrid = document.getElementById('modal-wind-grid');
                if (windGrid) {
                    windGrid.innerHTML = SHOT_WIND_OPTIONS.map(w => {
                        const active = (st.windDir || '무') === w.v;
                        const cls = active
                            ? (w.v === '무' ? 'bg-slate-600 text-white border-slate-700 shadow-sm' : 'bg-sky-600 text-white border-sky-700 shadow-sm')
                            : 'bg-white text-gray-600 border-gray-200 hover:bg-sky-50';
                        const szCls = window.isSeniorMode ? 'py-2.5 px-1 text-xs font-extrabold' : 'py-1 px-0.5 text-[10px] font-bold';
                        return `<button type="button" onclick="setModalWindDir('${w.v}')" class="border rounded-lg transition-all active:scale-95 ${szCls} ${cls}">${w.n}</button>`;
                    }).join('');
                }
            }
        } else {
            if (windSection) windSection.classList.add('hidden');
        }

        // 4. 현재 샷 결과 섹션 (기존 샷 수정 모드에서만 표시 · 새 샷 추가 시에는 아직 치기 전이므로 숨김)
        const curResultSection = document.getElementById('modal-current-result-section');
        const trajSection = document.getElementById('modal-traj-section');
        const trajSel = document.getElementById('modal-traj-select');
        const targetMissSection = document.getElementById('modal-target-miss-section');
        const puttSection = document.getElementById('modal-putt-result-section');

        const showCurrentResult = (!isNewShotMode && !isSys);
        if (curResultSection) {
            if (showCurrentResult) curResultSection.classList.remove('hidden');
            else curResultSection.classList.add('hidden');
        }

        if (showCurrentResult && !isPutt) {
            if (trajSection) trajSection.classList.remove('hidden');
            if (trajSel) {
                trajSel.innerHTML = window.currentModalTrajOptions.map(t => `<option value="${t.v}" ${t.v === st.trajectory ? 'selected' : ''}>${t.n}</option>`).join('');
                trajSel.value = st.trajectory;
            }
            if (targetMissSection) {
                targetMissSection.classList.remove('hidden');
                const currentPar = parBoardData[currentHole] || 4;
                const isTeeMode = ((st.shotOrder === 0 || isTee(st.landing) || st.landing === '티박스' || isDriver(st.club)) && currentPar > 3);
                const lblEl = document.getElementById('modal-target-miss-label');
                const ssBtn = document.getElementById('btn-modal-shortside');
                const tmGrid = document.getElementById('modal-target-miss-grid');

                if (lblEl) {
                    const lp = buildPracticeLateralProfile().getClubSpread(st.club);
                    const spreadHint = lp.hasAnyPractice ? ` (연습 L${lp.avgLeft}/R${lp.avgRight}m)` : '';
                    lblEl.innerText = (isTeeMode ? '🎯 티샷 타겟 결과' : '🎯 타겟 결과') + spreadHint;
                }
                if (ssBtn) {
                    if (isTeeMode) {
                        ssBtn.classList.add('hidden');
                        st.shortSide = false;
                    } else {
                        ssBtn.classList.remove('hidden');
                        ssBtn.className = st.shortSide
                            ? 'px-2 py-0.5 rounded-full border text-[9px] font-black transition-all active:scale-95 bg-red-600 text-white border-red-700 shadow-sm'
                            : 'px-2 py-0.5 rounded-full border text-[9px] font-bold transition-all active:scale-95 bg-white text-gray-500 border-gray-200 hover:bg-rose-50';
                    }
                }
                if (tmGrid) {
                    const opts = isTeeMode ? TARGET_MISS_TEE_OPTIONS : TARGET_MISS_3X3_OPTIONS;
                    tmGrid.className = isTeeMode ? 'grid grid-cols-5 gap-1' : 'grid grid-cols-3 gap-1';
                    tmGrid.innerHTML = opts.map(o => {
                        const active = (st.targetMiss || '') === o.v;
                        let cls = 'bg-white text-gray-700 border-gray-200 hover:bg-rose-50';
                        if (active) {
                            if (o.v === '') cls = 'bg-emerald-600 text-white border-emerald-700 shadow-sm';
                            else if (o.v === 'TL' || o.v === 'TR') cls = 'bg-red-600 text-white border-red-700 shadow-sm';
                            else cls = 'bg-rose-500 text-white border-rose-600 shadow-sm';
                        }
                        const szCls = window.isSeniorMode ? 'py-2.5 px-1.5 text-xs font-extrabold' : 'py-1 px-1 text-[10px] font-bold';
                        return `<button type="button" onclick="setModalTargetMiss('${o.v}')" class="border rounded-lg transition-all active:scale-95 ${szCls} ${cls}">${o.n}</button>`;
                    }).join('');
                }
            }
            if (puttSection) puttSection.classList.add('hidden');
            st.puttResult = '';
            st.puttCause = '';
        } else if (showCurrentResult && isPutt) {
            if (trajSection) trajSection.classList.add('hidden');
            if (targetMissSection) targetMissSection.classList.add('hidden');
            if (puttSection) {
                puttSection.classList.remove('hidden');
                document.getElementById('modal-putt-result-grid').innerHTML = renderPutt9WayGridHtml(st.puttResult, st.trajectory, 'setModalPuttResult');
                const currCauseWrap = document.getElementById('modal-putt-cause-wrap');
                const currCauseGrid = document.getElementById('modal-putt-cause-grid');
                const normCurrPr = normalizePuttResultFor9Way(st.puttResult, st.trajectory);
                if (currCauseWrap && currCauseGrid) {
                    if (normCurrPr) {
                        currCauseWrap.classList.remove('hidden');
                        currCauseGrid.innerHTML = renderPuttCauseGridHtml(st.puttCause || '', 'setModalPuttCause');
                    } else {
                        currCauseWrap.classList.add('hidden');
                    }
                }
            }
        } else {
            if (trajSection) trajSection.classList.add('hidden');
            if (targetMissSection) targetMissSection.classList.add('hidden');
            if (puttSection) puttSection.classList.add('hidden');
            if (!isPutt) { st.puttResult = ''; st.puttCause = ''; }
        }

        // 저장+GPS 버튼은 퍼터/홀인/컨시드/벌타가 아닌 일반 필드 샷에서 특히 유용 (시스템 샷일 때는 비활성)
        const saveGpsBtn = document.getElementById('btn-modal-save-gps');
        if (saveGpsBtn) {
            if (isHoleIn(st.club) || isConcede(st.club) || isPenalty(st.club)) {
                saveGpsBtn.classList.add('hidden');
            } else {
                saveGpsBtn.classList.remove('hidden');
            }
        }

        // 5. 체감 거리 & AI 클럽 추천 박스 갱신
        renderModalPlaysLikeBar();
        renderModalCaddyInsight();
    }

    window.toggleConcedePuttCause = function(cause) {
        window.modalShotState.puttCause = (window.modalShotState.puttCause === cause) ? '' : cause;
        const cGrid = document.getElementById('concede-putt-cause-grid');
        if (cGrid) cGrid.innerHTML = renderPuttCauseGridHtml(window.modalShotState.puttCause || '', 'toggleConcedePuttCause');
    };

    window.openConcedePuttModal = function() {
        const s = window.modalShotState;
        const sub = document.getElementById('concede-putt-subtitle');
        if (sub) {
            const distTxt = (parseFloat(s.distance) || 0) > 0 ? `${fmtPuttDist(s.distance, 1)} 퍼트` : '방금 퍼트';
            sub.innerText = `${distTxt}의 원인과 멈춘 위치를 선택하세요.`;
        }
        const cGrid = document.getElementById('concede-putt-cause-grid');
        if (cGrid) cGrid.innerHTML = renderPuttCauseGridHtml(s.puttCause || '', 'toggleConcedePuttCause');
        const grid = document.getElementById('concede-putt-9way-grid');
        if (grid) {
            grid.innerHTML = PUTT_MISS_3X3_OPTIONS.map(o => {
                if (o.v === '') {
                    return `<div class="py-2.5 px-1 rounded-xl bg-slate-100 border border-dashed border-slate-300 text-slate-400 font-black text-[10px] flex items-center justify-center select-none">⛳ 홀컵</div>`;
                }
                const colorCls = o.v.startsWith('O')
                    ? 'bg-red-50 hover:bg-red-500 hover:text-white text-red-700 border-red-200'
                    : (o.v.startsWith('S')
                        ? 'bg-blue-50 hover:bg-blue-500 hover:text-white text-blue-700 border-blue-200'
                        : 'bg-purple-50 hover:bg-purple-600 hover:text-white text-purple-700 border-purple-200');
                return `<button type="button" onclick="confirmConcedePuttResult('${o.v}')" class="py-2.5 px-1 border rounded-xl font-black text-[11px] transition-all active:scale-95 shadow-sm ${colorCls}">${o.n}</button>`;
            }).join('');
        }
        const modal = document.getElementById('concede-putt-result-modal');
        if (modal) modal.classList.remove('hidden');
    };

    window.closeConcedePuttModal = function() {
        const modal = document.getElementById('concede-putt-result-modal');
        if (modal) modal.classList.add('hidden');
    };

    window.confirmConcedePuttResult = function(missCode) {
        window.modalShotState.puttResult = missCode || '';
        if (!missCode) window.modalShotState.puttCause = '';
        closeConcedePuttModal();
        saveShotModal('CONCEDE', true);
    };

    window.saveShotModal = function(action = 'SAVE', skipConcedePrompt = false) {
        let s = window.modalShotState;
        // 퍼터에서 컨시드(OK)를 누를 때 미스 방향이 비어 있으면, 숏펏 통계 왜곡 방지를 위해 원터치 9방위 결과를 먼저 받음
        if (action === 'CONCEDE' && !skipConcedePrompt && isPutter(s.club) && !s.puttResult) {
            openConcedePuttModal();
            return;
        }
        let newShot = {
            club: s.club, distance: s.distance, trajectory: s.trajectory, landing: s.landing,
            windDir: s.windDir || '무', undulation: s.undulation || '평지',
            shotElev: (s.shotElev !== null && s.shotElev !== undefined && !isNaN(s.shotElev)) ? parseInt(s.shotElev, 10) : null,
            terrainTags: Array.isArray(s.terrainTags) ? [...s.terrainTags] : [],
            targetMiss: s.targetMiss || '', shortSide: !!s.shortSide,
            puttResult: s.puttResult, puttCause: s.puttResult ? (s.puttCause || '') : '', isMulligan: false
        };
        if (!window.currentRoundHoleShots[currentHole]) window.currentRoundHoleShots[currentHole] = [];
        if (window.modalEditingIdx === -1) {
            // 직전 샷 결과 마감 데이터를 직전 샷 객체에만 안전하게 반영 (distance/gpsDistance/club/landing 등 SG·GIR 핵심 변수는 절대 미변경)
            const pst = window.modalPrevShotState;
            if (pst && pst.prevIdx >= 0 && window.currentRoundHoleShots[currentHole][pst.prevIdx]) {
                const targetPrev = window.currentRoundHoleShots[currentHole][pst.prevIdx];
                if (pst.isPutter) {
                    targetPrev.puttResult = pst.puttResult || '';
                    targetPrev.puttCause = pst.puttResult ? (pst.puttCause || '') : '';
                } else {
                    targetPrev.trajectory = pst.trajectory || 'ST';
                    targetPrev.targetMiss = pst.targetMiss || '';
                    targetPrev.shortSide = !!pst.shortSide;
                }
                // 선택된 페널티(HZ / OB재티 / OB특설)가 있으면 직전 샷과 현재 샷 사이에 PEN(·S.T) 행 자동 삽입
                if (pst.penaltyType === 'HZ') {
                    window.currentRoundHoleShots[currentHole].push({
                        club: 'PEN', distance: s.distance, trajectory: '-', landing: 'HZ', puttResult: '', isMulligan: false
                    });
                } else if (pst.penaltyType === 'OB_RETEE') {
                    window.currentRoundHoleShots[currentHole].push({
                        club: 'PEN', distance: targetPrev.distance, trajectory: '-', landing: 'OB', puttResult: '', isMulligan: false
                    });
                } else if (pst.penaltyType === 'OB_ST') {
                    window.currentRoundHoleShots[currentHole].push({
                        club: 'PEN', distance: targetPrev.distance, trajectory: '-', landing: 'OB', puttResult: '', isMulligan: false
                    });
                    window.currentRoundHoleShots[currentHole].push({
                        club: 'S.T', distance: s.distance, trajectory: '-', landing: 'FW', puttResult: '', isMulligan: false
                    });
                }
            }
            window.currentRoundHoleShots[currentHole].push(newShot);
        } else {
            const prevObj = window.currentRoundHoleShots[currentHole][window.modalEditingIdx];
            newShot.isMulligan = prevObj.isMulligan;
            if (prevObj.gpsDistance && parseFloat(prevObj.gpsDistance) > 0) {
                newShot.gpsDistance = prevObj.gpsDistance;
            }
            window.currentRoundHoleShots[currentHole][window.modalEditingIdx] = newShot;
        }
        
        if (action === 'HOLE' || action === 'CONCEDE') {
            let extraShot = { 
                club: action === 'HOLE' ? 'HOLE' : 'OK', 
                distance: action === 'HOLE' ? 0 : 1.0, 
                trajectory: '-', 
                landing: 'GR', 
                puttResult: '', 
                isMulligan: false 
            };
            window.currentRoundHoleShots[currentHole].push(extraShot);
            
            closeShotModal(); 
            saveCurrentHoleDataSilent(); 
            
            if (currentHole === 18) {
                updateHoleView();
                setTimeout(() => {
                    if(confirm("🎉 18홀 기록이 모두 완료되었습니다. 결과를 저장하시겠습니까?")) { 
                        pushRoundToDatabase(); exitCurrentRoundView(true); 
                    }
                }, 300);
            } else {
                currentHole += 1;
                updateHoleView();
            }
        } else {
            closeShotModal(); 
            saveCurrentHoleDataSilent(); 
            updateHoleView();
            if (action === 'SAVE_GPS' && !window.shotGpsState.active) {
                toggleShotGpsMeasure();
            }
        }
    }

    window.toggleMulligan = function(idx) {
        let shots = window.currentRoundHoleShots[currentHole];
        if(shots && shots[idx]) {
            shots[idx].isMulligan = !shots[idx].isMulligan;
            saveCurrentHoleDataSilent(); updateHoleView();
        }
    }

    window.deleteShot = function(idx) {
        let shots = window.currentRoundHoleShots[currentHole];
        if(shots && shots[idx]) {
            shots.splice(idx, 1);
            saveCurrentHoleDataSilent(); updateHoleView();
        }
    }
    function reorderLabels() { 
        let validIdx = 1;
        document.querySelectorAll('#shot-rows-container tr').forEach((row, rowIdx) => { 
            let shot = window.currentRoundHoleShots[currentHole][rowIdx];
            if (shot && !shot.isMulligan) {
                let suffix = (validIdx === 1) ? "st" : (validIdx === 2) ? "nd" : (validIdx === 3) ? "rd" : "th";
                let labelSpan = row.querySelector('.shot-order-label');
                if (labelSpan) labelSpan.innerText = `${validIdx}${suffix}`; 
                validIdx++;
            }
        }); 
    }

    function saveCurrentHoleDataSilent() {
      if(!document.getElementById('shot-tracker-box') || document.getElementById('shot-tracker-box').classList.contains('hidden')) return;
      const rawHoleDistInp = parseFloat(document.getElementById('hole-distance').value);
      if (!isNaN(rawHoleDistInp) && rawHoleDistInp > 0) holeDistanceCache[currentHole] = fromInputField(rawHoleDistInp, 1);
      window.lastSelectedPin = document.getElementById('hole-pin').value;
      if(!window.currentRoundPins) window.currentRoundPins = {}; window.currentRoundPins[currentHole] = window.lastSelectedPin;
      if(!window.currentRoundLayouts) window.currentRoundLayouts = {}; if(document.getElementById('hole-layout')) window.currentRoundLayouts[currentHole] = document.getElementById('hole-layout').value;
      if(!window.currentRoundElevations) window.currentRoundElevations = {}; if(document.getElementById('hole-elevation')) window.currentRoundElevations[currentHole] = document.getElementById('hole-elevation').value;
      if(!window.currentRoundGreenTypes) window.currentRoundGreenTypes = {}; if(document.getElementById('hole-green-type') && !document.getElementById('hole-green-type').disabled) {
          window.currentRoundGreenTypes[currentHole] = document.getElementById('hole-green-type').value;
      }

      let baseScore = 0;
      let shots = window.currentRoundHoleShots[currentHole] || [];
      shots.forEach(s => { if (!s.isMulligan && !isHoleIn(s.club)) baseScore++; });

      scoreBoardData[currentHole] = baseScore; renderScoreBadge(currentHole, baseScore, parBoardData[currentHole]);

      let outSum = 0; let inSum = 0; let totalParSum = 0;
      for(let i=1; i<=9; i++) outSum += scoreBoardData[i]; for(let i=10; i<=18; i++) inSum += scoreBoardData[i]; for(let i=1; i<=18; i++) totalParSum += parBoardData[i];
      document.getElementById('score-out-sum').innerText = outSum; document.getElementById('score-in-sum').innerText = inSum;
      const overParTotal = (outSum + inSum) - totalParSum; const overParText = overParTotal > 0 ? `(+${overParTotal})` : (overParTotal < 0 ? `(${overParTotal})` : '(E)');
      document.getElementById('live-total-score').innerText = `TOTAL: ${outSum + inSum} 타 ${overParText}`;
    }
    function renderScoreBadge(holeIdx, shotCount, targetPar, prefix = "") {
      const scoreSpan = document.getElementById(`${prefix}score-h${holeIdx}`); if (!scoreSpan) return;
      if(shotCount === 0) { scoreSpan.innerText = "-"; scoreSpan.className = "badge-base"; return; }
      scoreSpan.innerText = shotCount; scoreSpan.className = "badge-base"; const diff = shotCount - targetPar;
      if (diff < 0) scoreSpan.classList.add('score-under'); else if (diff === 0) scoreSpan.classList.add('score-par');
      else if (diff === 1) scoreSpan.classList.add('score-bogey'); else if (diff >= 2) scoreSpan.classList.add('score-double');
    }

    function pushRoundToDatabase() {
      let outSum = 0; let inSum = 0; let totalRoundDist = 0;
      for(let i=1; i<=9; i++) outSum += scoreBoardData[i]; for(let i=10; i<=18; i++) inSum += scoreBoardData[i]; for(let i=1; i<=18; i++) totalRoundDist += holeDistanceCache[i];
      const roundDateVal = document.getElementById('round-date').value;
      const roundPayload = stampCloudMeta({
        id: currentEditingRoundId || 'round_' + Date.now(), date: roundDateVal, time: document.getElementById('round-time').value,
        courseName: document.getElementById('round-course-name').value, courseFront: document.getElementById('round-course-front').value, courseBack: document.getElementById('round-course-back').value,
        tee: document.getElementById('round-tee') ? document.getElementById('round-tee').value : 'White',
        wind: document.getElementById('round-wind') ? document.getElementById('round-wind').value : '없음',
        weather: window.currentRoundWeather ? { ...window.currentRoundWeather } : null,
        greenSpeed: document.getElementById('round-green-speed') ? document.getElementById('round-green-speed').value : '보통',
        seasonCond: document.getElementById('round-season-cond') ? document.getElementById('round-season-cond').value : inferSeasonCondFromDate(roundDateVal),
        totalScore: outSum + inSum, totalDistance: totalRoundDist, scores: [...scoreBoardData], pars: [...parBoardData],
        holeDistances: [...holeDistanceCache], pinPositions: window.currentRoundPins || {}, holeLayouts: window.currentRoundLayouts || {}, holeElevations: window.currentRoundElevations || {}, holeGreenTypes: window.currentRoundGreenTypes || {}, holeGreenDiffs: window.currentRoundGreenDiffs || {}, shotDetails: JSON.parse(JSON.stringify(window.currentRoundHoleShots || {}))
      });
      if(currentEditingRoundId) { const targetIdx = roundHistoryDatabase.findIndex(r => r.id === currentEditingRoundId); if(targetIdx !== -1) roundHistoryDatabase[targetIdx] = roundPayload; } 
      else { roundHistoryDatabase.push(roundPayload); }
      localStorage.setItem('vibe_golf_history_db', JSON.stringify(roundHistoryDatabase)); currentEditingRoundId = null;
    }

    function editSelectedRoundData(roundId) {
      syncLocalDatabase(); const targetRound = roundHistoryDatabase.find(r => r.id === roundId); if(!targetRound) return;
      currentEditingRoundId = targetRound.id;
      window.isEditingTrackerInfo = false;
      document.getElementById('round-date').value = targetRound.date; document.getElementById('round-time').value = targetRound.time || "07:00";
      
      let inferredRegion = "경기/인천";
      for (const [region, courses] of Object.entries(customGolfCourseMap)) { if(courses.find(c => c.name === targetRound.courseName)) { inferredRegion = region; break; } }
      document.getElementById('round-region').value = inferredRegion; updateCourseDropdown(); document.getElementById('round-course-name').value = targetRound.courseName; updateSubCourseDropdowns();

      if (targetRound.courseFront) document.getElementById('round-course-front').value = targetRound.courseFront; if (targetRound.courseBack) document.getElementById('round-course-back').value = targetRound.courseBack;

      const rEnv = getRoundEnvironment(targetRound);
      window.currentRoundWeather = rEnv.weather ? { ...rEnv.weather } : null;
      if (document.getElementById('round-tee')) document.getElementById('round-tee').value = rEnv.tee;
      if (document.getElementById('round-wind')) document.getElementById('round-wind').value = rEnv.wind;
      if (document.getElementById('round-green-speed')) document.getElementById('round-green-speed').value = rEnv.greenSpeed;
      if (document.getElementById('round-season-cond')) document.getElementById('round-season-cond').value = rEnv.seasonCond;
      if (window.updateRoundRatingPreview) updateRoundRatingPreview();
      if (window.updateRoundWindBadge) updateRoundWindBadge();

      scoreBoardData = [...targetRound.scores]; parBoardData = [...targetRound.pars];
      if(targetRound.holeDistances) { holeDistanceCache = [...targetRound.holeDistances]; } 
      else {
          holeDistanceCache = Array(19).fill(340);
          for(let i=1; i<=18; i++) { if(parBoardData[i] === 3) holeDistanceCache[i] = 140; else if(parBoardData[i] === 5) holeDistanceCache[i] = 480; }
      }
      window.currentRoundHoleShots = JSON.parse(JSON.stringify(targetRound.shotDetails || {})); window.currentRoundPins = targetRound.pinPositions || {}; window.currentRoundLayouts = targetRound.holeLayouts || {}; window.currentRoundElevations = targetRound.holeElevations || {}; window.currentRoundGreenTypes = targetRound.holeGreenTypes || {}; window.currentRoundGreenDiffs = targetRound.holeGreenDiffs ? { ...targetRound.holeGreenDiffs } : {}; window.lastSelectedPin = "중핀"; window.lastSelectedGreen = "좌그린";

      for(let i=1; i<=18; i++) { document.getElementById(`par-h${i}`).innerText = parBoardData[i]; renderScoreBadge(i, scoreBoardData[i], parBoardData[i]); }
      calculateTotalPars();
      let totalScore = 0; let parTotal = 0; for(let i=1; i<=18; i++) { totalScore += scoreBoardData[i]; parTotal += parBoardData[i]; }
      const overText = totalScore - parTotal > 0 ? `(+${totalScore - parTotal})` : ''; document.getElementById('live-total-score').innerText = `TOTAL: ${totalScore} 타 ${overText}`;
      document.getElementById('round-history-list-view').classList.add('hidden'); activateShotTracker(true);
    }

    function deleteSelectedRoundData(roundId) { if(!confirm("⚠️ 이 기록을 완전히 삭제할까요?")) return; syncLocalDatabase(); roundHistoryDatabase = roundHistoryDatabase.filter(r => r.id !== roundId); localStorage.setItem('vibe_golf_history_db', JSON.stringify(roundHistoryDatabase)); buildRoundHistoryListView(); }
    function exitCurrentRoundView(isFinished = false) { if (window.cancelShotGpsMeasure) cancelShotGpsMeasure(); if (!isFinished) { saveCurrentHoleDataSilent(); pushRoundToDatabase(); } currentEditingRoundId = null; document.getElementById('round-info-summary-bar').classList.add('hidden'); document.getElementById('shot-tracker-box').classList.add('hidden'); document.getElementById('live-scoreboard-box').classList.add('hidden'); document.getElementById('round-history-list-view').classList.remove('hidden'); buildRoundHistoryListView(); }


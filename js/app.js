// CHANG Golf Shot Tracker Pro v7.5 — App Bootstrap, Tab Navigation & Global Settings
    function switchTab(tabIndex) {
      if(!document.getElementById('shot-tracker-box').classList.contains('hidden')) saveCurrentHoleDataSilent();
      if(!document.getElementById('tab-settings').classList.contains('hidden')) saveMyClubs(); 

      document.querySelectorAll('.tab-content').forEach(el => el.classList.add('hidden'));
      for (let i = 1; i <= 5; i++) {
        const b = document.getElementById(`btn-tab-${i}`);
        if (b) {
          b.classList.remove('text-emerald-600', 'font-bold');
          b.classList.add('text-gray-400', 'font-semibold');
        }
      }

      if (tabIndex === 1) {
        document.getElementById('tab-statistics').classList.remove('hidden'); document.getElementById('btn-tab-1').classList.add('text-emerald-600', 'font-bold'); renderStatisticsDashboard();
      } else if (tabIndex === 5) {
        document.getElementById('tab-precision').classList.remove('hidden'); document.getElementById('btn-tab-5').classList.add('text-emerald-600', 'font-bold'); renderPrecisionDashboard();
      } else if (tabIndex === 2) {
        document.getElementById('tab-input').classList.remove('hidden'); document.getElementById('btn-tab-2').classList.add('text-emerald-600', 'font-bold');
        if (document.getElementById('shot-tracker-box').classList.contains('hidden')) buildRoundHistoryListView();
      } else if (tabIndex === 3) {
        document.getElementById('tab-analysis').classList.remove('hidden'); document.getElementById('btn-tab-3').classList.add('text-emerald-600', 'font-bold');
        const prevSelectorValue = document.getElementById('analysis-round-selector').value;
        initAnalysisTabConfiguration();
        if(prevSelectorValue) { document.getElementById('analysis-round-selector').value = prevSelectorValue; if(document.getElementById('analysis-round-selector').value === prevSelectorValue) loadTargetRoundAnalysisData(); }
      } else if (tabIndex === 4) {
        document.getElementById('tab-settings').classList.remove('hidden'); document.getElementById('btn-tab-4').classList.add('text-emerald-600', 'font-bold'); renderSettingsTab();
      }
    }


    function renderSettingsTab() {
      renderMyClubsList();
      updatePracticeCountBadge();
      syncGeminiKeyUI();
      syncPlayerSettingsUI();
      if (window.GolfDB && window.GolfDB.getStorageStats) {
        window.GolfDB.getStorageStats().then(st => {
          const b = document.getElementById('settings-db-status-badge');
          if (!b) return;
          if (st.connected) {
            b.innerText = `💾 내부DB · ${st.kb}KB`;
            b.className = 'text-[9px] font-black px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap';
          } else {
            b.innerText = '💾 기본저장소';
            b.className = 'text-[9px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200 whitespace-nowrap';
          }
        });
      }
    }


    window.playerStance = localStorage.getItem('vibe_golf_stance') || 'Left';
    window.playerUnit = localStorage.getItem('vibe_golf_unit') || 'm';
    window.playerDefaultTee = localStorage.getItem('vibe_golf_default_tee') || 'White';

    window.syncPlayerSettingsUI = function() {
        const stanceSelect = document.getElementById('setting-stance');
        if (stanceSelect) stanceSelect.value = window.playerStance;
        const unitSelect = document.getElementById('setting-unit');
        if (unitSelect) unitSelect.value = window.playerUnit;
        const teeSelect = document.getElementById('setting-default-tee');
        if (teeSelect) teeSelect.value = window.playerDefaultTee;
    };

    window.changeStance = function(val) {
        window.playerStance = val;
        localStorage.setItem('vibe_golf_stance', val);
        alert((val === 'Left' ? '좌타' : '우타') + ' 설정이 적용되었습니다. 통계가 다시 계산됩니다.');
        if(!document.getElementById('tab-statistics').classList.contains('hidden')) renderStatisticsDashboard();
        if(document.getElementById('tab-precision') && !document.getElementById('tab-precision').classList.contains('hidden')) renderPrecisionDashboard();
        else if(typeof window.renderPuttMissMatrix === 'function') window.renderPuttMissMatrix();
        if(window.currentAnalysisRound && typeof loadTargetRoundAnalysisData === 'function') loadTargetRoundAnalysisData();
    };

    window.changePlayerUnit = function(val) {
        window.playerUnit = (val === 'yd') ? 'yd' : 'm';
        localStorage.setItem('vibe_golf_unit', window.playerUnit);
        // 열려 있는 모든 뷰를 새 단위(m 또는 yd/ft)로 즉시 갱신
        renderMyClubsList();
        if (!document.getElementById('shot-tracker-box').classList.contains('hidden')) updateHoleView();
        if (!document.getElementById('tab-statistics').classList.contains('hidden')) renderStatisticsDashboard();
        if (!document.getElementById('tab-analysis').classList.contains('hidden') && window.currentAnalysisRound) loadTargetRoundAnalysisData();
        if (document.getElementById('tab-precision') && !document.getElementById('tab-precision').classList.contains('hidden')) renderPrecisionDashboard();
        if (document.getElementById('modal-practice-list') && !document.getElementById('modal-practice-list').classList.contains('hidden')) renderPracticeDataList();
    };

    window.changeDefaultTee = function(val) {
        const validTees = ['Black', 'White', 'Red'];
        window.playerDefaultTee = validTees.includes(val) ? val : 'White';
        localStorage.setItem('vibe_golf_default_tee', window.playerDefaultTee);
    };
    
    document.addEventListener('DOMContentLoaded', () => {
        syncPlayerSettingsUI();
        syncSGBenchmarkSelectors();
    });

    function reloadAllInMemoryStoresFromStorage() {
        syncLocalDatabase();
        const savedPrac = localStorage.getItem('vibe_golf_practice_shots');
        if (savedPrac) { try { practiceShotsDatabase = JSON.parse(savedPrac); } catch (_) {} }
        const savedMissions = localStorage.getItem('vibe_golf_mission_progress');
        if (savedMissions) { try { missionProgressMap = JSON.parse(savedMissions); } catch (_) {} }
        const savedCourses = localStorage.getItem('vibe_golf_courses_v2');
        if (savedCourses) { try { customGolfCourseMap = JSON.parse(savedCourses); } catch (_) {} }
        const savedClubs = localStorage.getItem('vibe_golf_my_clubs');
        if (savedClubs) { try { myClubs = JSON.parse(savedClubs); } catch (_) {} }
        const savedNotes = localStorage.getItem('vibe_golf_yardage_notes');
        if (savedNotes) { try { yardageNotesMap = JSON.parse(savedNotes); } catch (_) {} }
        const savedStance = localStorage.getItem('vibe_golf_stance');
        if (savedStance) window.playerStance = savedStance;
        const savedUnit = localStorage.getItem('vibe_golf_unit');
        if (savedUnit) window.playerUnit = savedUnit;
        const savedDefaultTee = localStorage.getItem('vibe_golf_default_tee');
        if (savedDefaultTee) window.playerDefaultTee = savedDefaultTee;
        syncPlayerSettingsUI();
        const savedBench = localStorage.getItem('vibe_golf_sg_benchmark');
        if (savedBench && SG_BENCHMARKS[savedBench]) window.sgBenchmark = savedBench;
    }

    ensureLocalCloudMetadata();
    buildRoundHistoryListView();
    switchTab(1);

    // IndexedDB 비동기 수화(Hydration) & 기존 데이터 자동 이관
    if (window.GolfDB && window.GolfDB.initAndHydrate) {
        window.GolfDB.initAndHydrate().then((info) => {
            reloadAllInMemoryStoresFromStorage();
            ensureLocalCloudMetadata();
            if (info && info.restoredKeys > 0) {
                buildRoundHistoryListView();
                if (!document.getElementById('tab-statistics').classList.contains('hidden')) renderStatisticsDashboard();
                if (!document.getElementById('tab-settings').classList.contains('hidden')) renderSettingsTab();
            }
        }).catch((err) => console.warn('[GolfDB] init error:', err));
    }

    window.APP_VERSION = '8.3';

    // 오프라인 PWA Service Worker 자동 업데이트 (패치 배포 시 자동 감지 → 캐시 교체 → 자동 새로고침)
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
        window.addEventListener('load', () => {
            let swRefreshing = false;
            navigator.serviceWorker.addEventListener('controllerchange', () => {
                if (swRefreshing) return;
                swRefreshing = true;
                window.location.reload();
            });

            navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
                .then((reg) => {
                    if (!reg) return;
                    if (reg.waiting) {
                        reg.waiting.postMessage({ type: 'SKIP_WAITING' });
                    }
                    reg.addEventListener('updatefound', () => {
                        const newWorker = reg.installing;
                        if (!newWorker) return;
                        newWorker.addEventListener('statechange', () => {
                            if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                                newWorker.postMessage({ type: 'SKIP_WAITING' });
                            }
                        });
                    });
                    // 앱을 열 때 & 백그라운드에서 다시 돌아올 때마다 백그라운드 업데이트 자동 확인
                    reg.update().catch(() => {});
                    document.addEventListener('visibilitychange', () => {
                        if (document.visibilityState === 'visible') {
                            reg.update().catch(() => {});
                        }
                    });
                })
                .catch((err) => console.warn('[SW] register failed:', err));
        });
    }

window.resetApp = function() {
    if (confirm("정말 모든 라운드 기록과 클럽 세팅을 삭제하시겠습니까?\n이 작업은 절대 복구할 수 없습니다.")) {
        localStorage.clear(); // 스마트폰에 저장된 모든 데이터 삭제
        alert("데이터가 완전히 초기화되었습니다. 앱을 다시 시작합니다.");
        location.reload(); // 화면 새로고침
    }
};



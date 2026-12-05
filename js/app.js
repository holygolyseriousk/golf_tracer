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


    function renderSettingsTab() { renderMyClubsList(); updatePracticeCountBadge(); syncGeminiKeyUI(); }


    window.playerStance = localStorage.getItem('vibe_golf_stance') || 'Left';
    window.changeStance = function(val) {
        window.playerStance = val;
        localStorage.setItem('vibe_golf_stance', val);
        alert((val === 'Left' ? '좌타' : '우타') + ' 설정이 적용되었습니다. 통계가 다시 계산됩니다.');
        if(!document.getElementById('tab-statistics').classList.contains('hidden')) renderStatisticsDashboard();
        if(document.getElementById('tab-precision') && !document.getElementById('tab-precision').classList.contains('hidden')) renderPrecisionDashboard();
    };
    
    document.addEventListener('DOMContentLoaded', () => {
        const stanceSelect = document.getElementById('setting-stance');
        if(stanceSelect) stanceSelect.value = window.playerStance;
        syncSGBenchmarkSelectors();
    });

    ensureLocalCloudMetadata();
    buildRoundHistoryListView();
    switchTab(1);

window.resetApp = function() {
    if (confirm("정말 모든 라운드 기록과 클럽 세팅을 삭제하시겠습니까?\n이 작업은 절대 복구할 수 없습니다.")) {
        localStorage.clear(); // 스마트폰에 저장된 모든 데이터 삭제
        alert("데이터가 완전히 초기화되었습니다. 앱을 다시 시작합니다.");
        location.reload(); // 화면 새로고침
    }
};



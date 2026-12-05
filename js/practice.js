// CHANG Golf Shot Tracker Pro v7.5 — Practice Mode, Gemini Vision OCR, TrackMan CSV & Club Dispersion
    // =========================================================================
    // 🎯 연습모드 데이터 저장소 · OCR 자동인식 · 탄착군 · 필드 샷시퀀스 연동
    // =========================================================================
    let practiceShotsDatabase = JSON.parse(localStorage.getItem('vibe_golf_practice_shots') || '[]');
    let missionProgressMap = JSON.parse(localStorage.getItem('vibe_golf_mission_progress') || '{}');
    window.activePracticeMission = null;
    window.editingPracticeShotId = null;

    function saveMissionProgressMap() {
        localStorage.setItem('vibe_golf_mission_progress', JSON.stringify(missionProgressMap));
    }

    function getMissionProgress(missionKey, defaultTarget = 10) {
        const cur = missionProgressMap[missionKey];
        if (cur) return { count: cur.count || 0, target: cur.target || defaultTarget, completed: !!cur.completed, completedDate: cur.completedDate || null, lastPracticeDate: cur.lastPracticeDate || null };
        return { count: 0, target: defaultTarget, completed: false, completedDate: null, lastPracticeDate: null };
    }

    function updatePracticeMissionBannerUI() {
        const banner = document.getElementById('practice-mission-banner');
        const titleEl = document.getElementById('practice-mission-banner-title');
        const subEl = document.getElementById('practice-mission-banner-sub');
        const badgeEl = document.getElementById('practice-mission-banner-badge');
        if (!banner) return;
        const m = window.activePracticeMission;
        if (!m || !m.key) {
            banner.classList.add('hidden');
            return;
        }
        const prog = getMissionProgress(m.key, m.target || 10);
        banner.classList.remove('hidden');
        if (titleEl) titleEl.innerText = `🎯 ${m.label || '라운드 복기 미션'}`;
        if (badgeEl) {
            badgeEl.innerText = prog.completed ? `✅ ${prog.count}/${prog.target}` : `${prog.count}/${prog.target}샷`;
            badgeEl.className = prog.completed
                ? 'px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-black shrink-0'
                : 'px-2 py-0.5 rounded-full bg-indigo-600 text-white text-[10px] font-black shrink-0';
        }
        if (subEl) {
            subEl.innerText = prog.completed
                ? `완료됨 (${prog.completedDate || prog.lastPracticeDate || ''}) · 추가 연습도 기록 가능`
                : `목표까지 ${Math.max(0, prog.target - prog.count)}샷 남음 · 저장 시 자동 카운트`;
        }
    }
    window.practiceDevSign = 'L';
    window.currentClubAnalysisCat = 'wood';

    function savePracticeDatabase() {
        localStorage.setItem('vibe_golf_practice_shots', JSON.stringify(practiceShotsDatabase));
        updatePracticeCountBadge();
    }

    function updatePracticeCountBadge() {
        const badge = document.getElementById('practice-mode-count-badge');
        if (badge) badge.innerText = `누적 ${practiceShotsDatabase.length}샷`;
    }

    function populatePracticeClubDropdown(selectEl, selectedVal) {
        if (!selectEl) return;
        const clubs = myClubs.filter(c => c && c.name && !isHoleIn(c.name) && !isConcede(c.name) && !isPenalty(c.name) && !isSpecialTee(c.name));
        const list = clubs.length > 0 ? clubs : [{ name: 'DR' }, { name: '7I' }, { name: 'PW' }, { name: 'PT' }];
        if (selectedVal && !list.some(c => c.name === selectedVal)) {
            list.push({ name: selectedVal });
        }
        selectEl.innerHTML = list.map(c => `<option value="${c.name}" ${c.name === selectedVal ? 'selected' : ''}>${c.name}</option>`).join('');
        if (selectedVal && list.some(c => c.name === selectedVal)) selectEl.value = selectedVal;
    }

    window.setPracticeDevSign = function(sign) {
        window.practiceDevSign = sign;
        const btnL = document.getElementById('btn-prac-dev-L');
        const btnR = document.getElementById('btn-prac-dev-R');
        const inp = document.getElementById('prac-deviation');
        if (btnL && btnR) {
            if (sign === 'L') {
                btnL.className = 'px-1.5 py-0.5 bg-blue-600 text-white';
                btnR.className = 'px-1.5 py-0.5 bg-white text-gray-600';
            } else {
                btnL.className = 'px-1.5 py-0.5 bg-white text-gray-600';
                btnR.className = 'px-1.5 py-0.5 bg-red-600 text-white';
            }
        }
        if (inp && inp.value !== '') {
            const absV = Math.abs(parseFloat(inp.value) || 0);
            if (absV > 0) inp.value = (sign === 'L' ? -absV : absV);
        }
    };

    const PRAC_NUMERIC_FIELDS = [
        { id: 'prac-distance', key: 'distance', isInt: false },
        { id: 'prac-carry', key: 'carry', isInt: false },
        { id: 'prac-deviation', key: 'deviation', isInt: false },
        { id: 'prac-head-speed', key: 'headSpeed', isInt: false },
        { id: 'prac-ball-speed', key: 'ballSpeed', isInt: false },
        { id: 'prac-smash-factor', key: 'smashFactor', isInt: false },
        { id: 'prac-back-spin', key: 'backSpin', isInt: true },
        { id: 'prac-side-spin', key: 'sideSpin', isInt: true },
        { id: 'prac-launch-angle', key: 'launchAngle', isInt: false },
        { id: 'prac-launch-dir', key: 'launchDir', isInt: false },
        { id: 'prac-attack-angle', key: 'attackAngle', isInt: false },
        { id: 'prac-club-path', key: 'clubPath', isInt: false },
        { id: 'prac-face-angle', key: 'faceAngle', isInt: false },
        { id: 'prac-face-to-path', key: 'faceToPath', isInt: false },
        { id: 'prac-dynamic-loft', key: 'dynamicLoft', isInt: false },
        { id: 'prac-spin-axis', key: 'spinAxis', isInt: false },
        { id: 'prac-apex-height', key: 'apexHeight', isInt: false },
        { id: 'prac-landing-angle', key: 'landingAngle', isInt: false },
        { id: 'prac-curve', key: 'curve', isInt: false }
    ];

    function clearPracticeFormInputs() {
        PRAC_NUMERIC_FIELDS.forEach(f => {
            const el = document.getElementById(f.id);
            if (el) {
                el.value = '';
                el.classList.remove('ring-2', 'ring-emerald-400', 'bg-emerald-50');
            }
        });
    }

    window.openPracticeInputModal = function(editId = null, missionContext = null) {
        window.editingPracticeShotId = editId;
        window.activePracticeMission = editId ? null : (missionContext || null);
        const titleEl = document.getElementById('practice-input-modal-title');
        const clubSel = document.getElementById('prac-club');
        const monSel = document.getElementById('prac-monitor');
        const dateInp = document.getElementById('prac-date');
        const prevWrap = document.getElementById('practice-ocr-preview-wrap');
        const dbgDet = document.getElementById('practice-ocr-debug-details');
        const advDet = document.getElementById('prac-advanced-details');
        if (prevWrap) prevWrap.classList.add('hidden');
        if (dbgDet) { dbgDet.classList.add('hidden'); dbgDet.open = false; }

        const lastItem = practiceShotsDatabase.length > 0 ? practiceShotsDatabase[practiceShotsDatabase.length - 1] : null;
        const missionClub = (missionContext && missionContext.club) ? missionContext.club : null;
        const lastClub = missionClub || (lastItem ? lastItem.club : (myClubs[0]?.name || 'DR'));
        populatePracticeClubDropdown(clubSel, lastClub);
        clearPracticeFormInputs();

        if (editId) {
            const item = practiceShotsDatabase.find(p => p.id === editId);
            if (item) {
                if (titleEl) titleEl.innerText = '✏️ 연습데이터 수정';
                populatePracticeClubDropdown(clubSel, item.club);
                if (monSel) monSel.value = item.monitor || 'GDR';
                dateInp.value = item.date || new Date().toISOString().slice(0, 10);
                PRAC_NUMERIC_FIELDS.forEach(f => {
                    const el = document.getElementById(f.id);
                    if (el) el.value = (item[f.key] !== null && item[f.key] !== undefined) ? item[f.key] : '';
                });
                setPracticeDevSign((item.deviation || 0) > 0 ? 'R' : 'L');
                const hasAdv = ['attackAngle','clubPath','faceAngle','faceToPath','dynamicLoft','spinAxis','apexHeight','landingAngle','curve'].some(k => item[k] !== null && item[k] !== undefined);
                if (advDet) advDet.open = hasAdv;
            }
        } else {
            if (titleEl) titleEl.innerText = '📸 연습데이터 입력';
            if (monSel) monSel.value = (lastItem && lastItem.monitor) ? lastItem.monitor : 'GDR';
            dateInp.value = new Date().toISOString().slice(0, 10);
            setPracticeDevSign('L');
            if (advDet) advDet.open = false;
        }
        updatePracticeMissionBannerUI();
        syncGeminiKeyUI();
        toggleModalGeminiKeyBox(!getSavedGeminiApiKey());
        document.getElementById('modal-practice-input').classList.remove('hidden');
    };

    // =========================================================================
    // ✨ Gemini Vision API 연동 (GDR · 트랙맨 고정밀 사진 자동 인식)
    // =========================================================================
    const GEMINI_API_KEY_STORAGE = 'vibe_golf_gemini_api_key';

    function getSavedGeminiApiKey() {
        return (localStorage.getItem(GEMINI_API_KEY_STORAGE) || '').trim();
    }

    window.syncGeminiKeyUI = function() {
        const key = getSavedGeminiApiKey();
        const hasKey = key.length >= 10;

        const setBadge = document.getElementById('settings-gemini-key-badge');
        const setInp = document.getElementById('settings-gemini-api-key');
        if (setBadge) {
            setBadge.innerText = hasKey ? '✅ 연결됨' : '미설정';
            setBadge.className = hasKey
                ? 'text-[9px] font-black px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 border border-emerald-200'
                : 'text-[9px] font-black px-2 py-0.5 rounded-full bg-slate-100 text-slate-500';
        }
        if (setInp && document.activeElement !== setInp) {
            setInp.value = key;
        }

        const pillBtn = document.getElementById('btn-modal-gemini-key-pill');
        const modalInp = document.getElementById('modal-gemini-api-key');
        if (pillBtn) {
            pillBtn.innerText = hasKey ? '✅ AI 연결됨' : '🔑 키 설정';
            pillBtn.className = hasKey
                ? 'px-1.5 py-0.5 rounded-full text-[8.5px] font-black bg-emerald-500/20 text-emerald-300 border border-emerald-400/50 hover:bg-emerald-500/30'
                : 'px-1.5 py-0.5 rounded-full text-[8.5px] font-black bg-amber-500/25 text-amber-200 border border-amber-400/60 hover:bg-amber-500/35';
        }
        if (modalInp && document.activeElement !== modalInp) {
            modalInp.value = key;
        }
    };

    window.toggleModalGeminiKeyBox = function(forceShow = null) {
        const box = document.getElementById('modal-gemini-key-box');
        if (!box) return;
        syncGeminiKeyUI();
        if (forceShow === true) box.classList.remove('hidden');
        else if (forceShow === false) box.classList.add('hidden');
        else box.classList.toggle('hidden');
    };

    window.saveGeminiApiKeyFromSettings = function() {
        const inp = document.getElementById('settings-gemini-api-key');
        const val = (inp ? inp.value : '').trim();
        if (!val) return alert('Google AI Studio에서 발급받은 Gemini API 키를 입력해 주세요.');
        localStorage.setItem(GEMINI_API_KEY_STORAGE, val);
        syncGeminiKeyUI();
        alert('✅ Gemini AI 사진인식 API 키가 기기에 안전하게 저장되었습니다.');
    };

    window.saveGeminiApiKeyFromModal = function() {
        const inp = document.getElementById('modal-gemini-api-key');
        const val = (inp ? inp.value : '').trim();
        if (!val) return alert('Gemini API 키를 입력해 주세요.');
        localStorage.setItem(GEMINI_API_KEY_STORAGE, val);
        syncGeminiKeyUI();
        toggleModalGeminiKeyBox(false);
        const prevWrap = document.getElementById('practice-ocr-preview-wrap');
        const statusEl = document.getElementById('practice-ocr-status');
        if (prevWrap && statusEl) {
            prevWrap.classList.remove('hidden');
            statusEl.innerHTML = '✅ API 키가 저장되었습니다! 이제 <b>📷 촬영</b> 또는 <b>🖼️ 앨범</b>으로 사진을 불러오세요.';
        }
    };

    window.clearGeminiApiKey = function() {
        if (!confirm('저장된 Gemini API 키를 삭제할까요?')) return;
        localStorage.removeItem(GEMINI_API_KEY_STORAGE);
        const setInp = document.getElementById('settings-gemini-api-key');
        const modInp = document.getElementById('modal-gemini-api-key');
        if (setInp) setInp.value = '';
        if (modInp) modInp.value = '';
        syncGeminiKeyUI();
    };

    window.triggerPracticePhotoPick = function(mode) {
        const key = getSavedGeminiApiKey();
        if (!key) {
            toggleModalGeminiKeyBox(true);
            const prevWrap = document.getElementById('practice-ocr-preview-wrap');
            const statusEl = document.getElementById('practice-ocr-status');
            if (prevWrap && statusEl) {
                prevWrap.classList.remove('hidden');
                statusEl.innerHTML = '🔑 먼저 위 칸에 무료 <b>Gemini API 키</b>를 입력·저장한 뒤 사진을 선택해 주세요.';
            }
            return;
        }
        const targetId = mode === 'camera' ? 'practice-ocr-camera-input' : 'practice-ocr-gallery-input';
        const el = document.getElementById(targetId);
        if (el) el.click();
    };

    // 업로드 전 모바일 고화질 사진을 1600px JPEG로 경량화 (업로드 속도 향상 및 EXIF 회전 정규화)
    function compressImageToBase64Jpeg(file, maxDim = 1600, quality = 0.86) {
        return new Promise((resolve, reject) => {
            const img = new Image();
            const objUrl = URL.createObjectURL(file);
            img.onload = () => {
                try {
                    const origW = img.naturalWidth || img.width;
                    const origH = img.naturalHeight || img.height;
                    const scale = Math.min(1.0, maxDim / Math.max(origW, origH));
                    const w = Math.max(1, Math.round(origW * scale));
                    const h = Math.max(1, Math.round(origH * scale));
                    const canvas = document.createElement('canvas');
                    canvas.width = w;
                    canvas.height = h;
                    const ctx = canvas.getContext('2d');
                    ctx.drawImage(img, 0, 0, w, h);
                    const dataUrl = canvas.toDataURL('image/jpeg', quality);
                    const base64 = dataUrl.split(',')[1];
                    URL.revokeObjectURL(objUrl);
                    resolve({ base64, mimeType: 'image/jpeg', dataUrl });
                } catch (err) {
                    URL.revokeObjectURL(objUrl);
                    reject(err);
                }
            };
            img.onerror = () => {
                URL.revokeObjectURL(objUrl);
                reject(new Error('사진을 불러올 수 없습니다.'));
            };
            img.src = objUrl;
        });
    }

    function normalizeAiClubName(rawClub) {
        if (!rawClub) return null;
        const up = String(rawClub).trim().toUpperCase().replace(/\s+/g, '');
        if (!up || up === 'NULL' || up === 'NONE') return null;
        if (up === 'DRIVER' || up === '1W' || up === 'DR' || up === '1WOOD' || up.includes('드라이버')) return 'DR';
        if (/^([2-9])(?:W|WOOD)$/.test(up)) return up.match(/^([2-9])/)[1] + 'W';
        if (/^([2-9])번?우드$/.test(up)) return up.match(/^([2-9])/)[1] + 'W';
        if (/^([1-9])(?:U|H|UT|HY|HYBRID|UTILITY|RESCUE)$/.test(up)) return up.match(/^([1-9])/)[1] + 'U';
        if (/^([1-9])번?(?:유틸|하이브리드)/.test(up)) return up.match(/^([1-9])/)[1] + 'U';
        if (/^([1-9])(?:I|IRON)?$/.test(up)) return up.match(/^([1-9])/)[1] + 'I';
        if (/^([1-9])번?아이언$/.test(up)) return up.match(/^([1-9])/)[1] + 'I';
        if (['PW', 'P', 'PITCHINGWEDGE', 'PITCHING', '피칭', '피칭웨지'].includes(up)) return 'PW';
        if (['AW', 'A', 'GW', 'G', 'UW', 'GAPWEDGE', 'APPROACHWEDGE', '어프로치', '어프로치웨지', '갭웨지'].includes(up)) return 'AW';
        if (['SW', 'S', 'SANDWEDGE', '샌드', '샌드웨지'].includes(up)) return 'SW';
        if (['LW', 'L', 'LOBWEDGE', '로브웨지'].includes(up)) return 'LW';
        if (/^(4[6-9]|5[0-9]|6[0-4])(°|도|W)?$/.test(up)) {
            const deg = parseInt(up.match(/^(\d+)/)[1], 10);
            if (deg <= 48) return 'PW';
            if (deg <= 53) return 'AW';
            if (deg <= 58) return 'SW';
            return 'LW';
        }
        return up;
    }

    function normalizeAiNumber(val, isInt = false) {
        if (val === null || val === undefined || val === '') return null;
        if (typeof val === 'number') {
            if (isNaN(val)) return null;
            return isInt ? Math.round(val) : Math.round(val * 100) / 100;
        }
        const cleaned = String(val).replace(/,/g, '').replace(/[—–−]/g, '-').trim();
        const m = cleaned.match(/^([LR좌우\-+])?\s*(\d+(?:\.\d+)?)\s*([LR좌우])?/i);
        if (!m) return null;
        let num = parseFloat(m[2]);
        if (isNaN(num)) return null;
        const p = (m[1] || '').toUpperCase();
        const s = (m[3] || '').toUpperCase();
        if (p === 'L' || p === '좌' || p === '-' || s === 'L' || s === '좌') num = -Math.abs(num);
        return isInt ? Math.round(num) : Math.round(num * 100) / 100;
    }

    async function callGeminiVisionForGolfShot(apiKey, base64Jpeg) {
        const promptText = `당신은 골프 런치모니터(GDR, 트랙맨 TrackMan 등) 화면 데이터 추출 전문가입니다.
첨부된 사진에서 현재 샷의 수치를 정확히 읽어 아래 JSON 형식으로만 반환하세요.
규칙:
1. 트랙맨(TrackMan) 화면의 각 카드에는 중앙의 **큰 메인 샷 수치**와 그 아래 작은 평균/표준편차(±) 수치가 함께 있습니다. 반드시 각 카드 중앙의 **큰 메인 샷 수치**만 추출하고 하단의 작은 평균값은 무시하세요.
2. 방향 부호 규칙: 왼쪽(L, 좌, -)은 반드시 음수(-), 오른쪽(R, 우, +)은 양수(+) 숫자로 변환하세요.
   - 예: "29.3좌" -> -29.3, "0.6좌" -> -0.6, "L 6.4m" -> -6.4, "5.2우" -> 5.2, "-32.0" -> -32.0
3. 비거리: GDR은 큰 숫자(예: 188m)가 distance(토탈), 아래 앞 숫자(예: 176)가 carry(캐리)입니다. 트랙맨은 "토털"이 distance, "캐리"가 carry입니다.
4. 좌우편차(deviation): GDR은 "벗어난거리", 트랙맨은 "사이드 토털"을 우선 사용하고 없으면 "사이드"를 사용하세요.
5. 클럽(club): 화면에 보이면 "DR"(Driver/1W), "3W", "5W", "4I"~"9I", "PW", "AW", "SW" 형식으로 반환하고, 안 보이면 null로 두세요. (예: 트랙맨 좌하단 "theplaza, 7"처럼 아이언 번호가 보이면 "7I")
6. 화면에 없거나 "---"로 표시된 항목은 추측하지 말고 반드시 null로 반환하세요.

반환할 JSON 스키마:
{
  "monitor": "GDR" | "TrackMan" | "기타",
  "club": string | null,
  "distance": number | null,
  "carry": number | null,
  "deviation": number | null,
  "headSpeed": number | null,
  "ballSpeed": number | null,
  "smashFactor": number | null,
  "backSpin": number | null,
  "sideSpin": number | null,
  "launchAngle": number | null,
  "launchDir": number | null,
  "attackAngle": number | null,
  "clubPath": number | null,
  "faceAngle": number | null,
  "faceToPath": number | null,
  "dynamicLoft": number | null,
  "spinAxis": number | null,
  "apexHeight": number | null,
  "landingAngle": number | null,
  "curve": number | null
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

        const models = ['gemini-3.8-flash', 'gemini-2.5-flash', 'gemini-flash-latest'];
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
                const parsedObj = JSON.parse(cleanJsonStr);
                return { parsed: parsedObj, rawJsonText: cleanJsonStr, modelUsed: cleanName };
            } else {
                let errDetail = `HTTP ${resp.status}`;
                try {
                    const errJson = await resp.json();
                    if (errJson?.error?.message) errDetail = errJson.error.message;
                } catch (_) {}
                lastErrMsg = errDetail;
                if (resp.status === 400 || resp.status === 403) {
                    if (/API key|API_KEY|permission|invalid/i.test(errDetail)) {
                        throw new Error('API 키가 올바르지 않습니다. 키 설정을 다시 확인해 주세요.');
                    }
                }
                if (resp.status === 429) {
                    throw new Error('무료 API 요청 한도(분당 호출)를 잠시 초과했습니다. 잠시 후 다시 시도해 주세요.');
                }
                return null;
            }
        };

        for (const modelName of models) {
            const res = await tryInvokeModel(modelName);
            if (res) return res;
        }

        // 모든 기본 모델이 실패하면 계정의 사용 가능한 최신 Flash 모델을 자동 조회해 재시도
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

    window.handlePracticePhotoOCR = async function(inputEl) {
        const file = inputEl && inputEl.files && inputEl.files[0];
        if (!file) return;

        const apiKey = getSavedGeminiApiKey();
        if (!apiKey) {
            toggleModalGeminiKeyBox(true);
            inputEl.value = '';
            return;
        }

        const prevWrap = document.getElementById('practice-ocr-preview-wrap');
        const prevImg = document.getElementById('practice-ocr-preview-img');
        const statusEl = document.getElementById('practice-ocr-status');
        const dbgDet = document.getElementById('practice-ocr-debug-details');
        const dbgText = document.getElementById('practice-ocr-debug-text');
        if (prevWrap) prevWrap.classList.remove('hidden');
        if (statusEl) statusEl.innerHTML = '✨ Gemini AI가 모니터 사진을 정밀 분석 중입니다... (2~4초 소요)';

        try {
            const { base64, dataUrl } = await compressImageToBase64Jpeg(file, 1600, 0.86);
            if (prevImg) prevImg.src = dataUrl;

            const { parsed, rawJsonText, modelUsed } = await callGeminiVisionForGolfShot(apiKey, base64);

            if (dbgDet && dbgText) {
                dbgText.textContent = rawJsonText;
                dbgDet.classList.remove('hidden');
            }

            clearPracticeFormInputs();
            let filledCount = 0;

            if (parsed.monitor && ['GDR', 'TrackMan', '기타'].includes(parsed.monitor)) {
                const monSel = document.getElementById('prac-monitor');
                if (monSel) monSel.value = parsed.monitor;
            }

            const normClub = normalizeAiClubName(parsed.club);
            if (normClub) {
                const clubSel = document.getElementById('prac-club');
                if (clubSel) {
                    const matchedOpt = [...clubSel.options].find(o => o.value.toUpperCase() === normClub);
                    if (matchedOpt) {
                        clubSel.value = matchedOpt.value;
                        filledCount++;
                    }
                }
            }

            let hasAdvFilled = false;
            const advSet = new Set(['attackAngle','clubPath','faceAngle','faceToPath','dynamicLoft','spinAxis','apexHeight','landingAngle','curve']);

            PRAC_NUMERIC_FIELDS.forEach(f => {
                const val = normalizeAiNumber(parsed[f.key], f.isInt);
                if (val !== null) {
                    const el = document.getElementById(f.id);
                    if (el) {
                        el.value = val;
                        el.classList.add('ring-2', 'ring-emerald-400', 'bg-emerald-50');
                        filledCount++;
                        if (advSet.has(f.key)) hasAdvFilled = true;
                    }
                }
            });

            // 토탈비거리가 없고 캐리만 있으면 토탈비거리에도 채워 저장 가능하게 처리
            const distEl = document.getElementById('prac-distance');
            const carryEl = document.getElementById('prac-carry');
            if (distEl && !distEl.value && carryEl && carryEl.value) {
                distEl.value = carryEl.value;
                distEl.classList.add('ring-2', 'ring-emerald-400', 'bg-emerald-50');
            }

            // 스매시팩터 미포함 시 자동 계산
            const sfEl = document.getElementById('prac-smash-factor');
            const hsVal = parseFloat(document.getElementById('prac-head-speed')?.value);
            const bsVal = parseFloat(document.getElementById('prac-ball-speed')?.value);
            if (sfEl && !sfEl.value && hsVal > 0 && bsVal > 0) {
                sfEl.value = (bsVal / hsVal).toFixed(2);
                sfEl.classList.add('ring-2', 'ring-emerald-400', 'bg-emerald-50');
            }

            const devVal = parseFloat(document.getElementById('prac-deviation')?.value);
            if (!isNaN(devVal)) {
                setPracticeDevSign(devVal > 0 ? 'R' : 'L');
            }

            const advDet = document.getElementById('prac-advanced-details');
            if (advDet && hasAdvFilled) advDet.open = true;

            const monBadge = parsed.monitor ? `[${parsed.monitor}] ` : '';
            if (filledCount > 0) {
                statusEl.innerHTML = `✅ <b>${monBadge}${filledCount}개 항목</b> AI 자동 입력 완료! <span class="text-slate-400">(${modelUsed})</span>`;
            } else {
                statusEl.innerHTML = `⚠️ 사진에서 샷 수치를 찾지 못했습니다. 런치모니터 화면이 선명한 사진으로 시도해 주세요.`;
            }
        } catch (err) {
            if (statusEl) statusEl.innerHTML = `⚠️ ${err.message || 'AI 사진 분석 중 오류가 발생했습니다.'}`;
        } finally {
            inputEl.value = '';
        }
    };

    window.savePracticeShotEntry = function(keepOpen) {
        const club = document.getElementById('prac-club').value;
        const monitor = document.getElementById('prac-monitor') ? document.getElementById('prac-monitor').value : 'GDR';
        const date = document.getElementById('prac-date').value || new Date().toISOString().slice(0, 10);
        const distInput = parseFloat(document.getElementById('prac-distance').value);
        const carryInput = parseFloat(document.getElementById('prac-carry').value);
        const distance = (!isNaN(distInput) && distInput > 0) ? distInput : carryInput;

        if (!club || isNaN(distance) || distance <= 0) {
            return alert('클럽 종류와 비거리(또는 캐리)를 정확히 입력해 주세요.');
        }

        let devRaw = document.getElementById('prac-deviation').value;
        let deviation = 0;
        if (devRaw !== '' && !isNaN(parseFloat(devRaw))) {
            deviation = parseFloat(devRaw);
            if (deviation > 0 && window.practiceDevSign === 'L' && !String(devRaw).trim().startsWith('+')) {
                deviation = -deviation;
            }
        }

        const entry = {
            id: window.editingPracticeShotId || ('prac_' + Date.now() + '_' + Math.floor(Math.random() * 1000)),
            club,
            monitor,
            date,
            distance: Math.round(distance * 10) / 10,
            deviation: Math.round(deviation * 10) / 10
        };

        PRAC_NUMERIC_FIELDS.forEach(f => {
            if (f.key === 'distance' || f.key === 'deviation') return;
            const el = document.getElementById(f.id);
            const v = el ? el.value : '';
            if (v === '' || v === null || v === undefined) {
                entry[f.key] = null;
            } else {
                const parsed = f.isInt ? parseInt(v, 10) : parseFloat(v);
                entry[f.key] = isNaN(parsed) ? null : parsed;
            }
        });

        // 스매시팩터 자동 보완
        if ((entry.smashFactor === null || entry.smashFactor === undefined) && entry.headSpeed > 0 && entry.ballSpeed > 0) {
            entry.smashFactor = Math.round((entry.ballSpeed / entry.headSpeed) * 100) / 100;
        }

        const linkedMission = (!window.editingPracticeShotId && window.activePracticeMission && window.activePracticeMission.key)
            ? window.activePracticeMission
            : null;
        if (linkedMission) {
            entry.missionKey = linkedMission.key;
        }

        stampCloudMeta(entry);
        let justCompletedMission = false;
        let missionProgNow = null;

        if (window.editingPracticeShotId) {
            const idx = practiceShotsDatabase.findIndex(p => p.id === window.editingPracticeShotId);
            if (idx !== -1) practiceShotsDatabase[idx] = entry;
            window.editingPracticeShotId = null;
        } else {
            practiceShotsDatabase.push(entry);
            if (linkedMission) {
                const prevProg = getMissionProgress(linkedMission.key, linkedMission.target || 10);
                const nextCount = prevProg.count + 1;
                const nowCompleted = prevProg.completed || (nextCount >= prevProg.target);
                justCompletedMission = (!prevProg.completed && nowCompleted);
                missionProgressMap[linkedMission.key] = {
                    count: nextCount,
                    target: prevProg.target,
                    completed: nowCompleted,
                    completedDate: nowCompleted ? (prevProg.completedDate || entry.date) : null,
                    lastPracticeDate: entry.date
                };
                missionProgNow = missionProgressMap[linkedMission.key];
                saveMissionProgressMap();
                updatePracticeMissionBannerUI();
                if (window.renderCurrentRoundMissions) window.renderCurrentRoundMissions();
            }
        }
        savePracticeDatabase();

        if (keepOpen) {
            clearPracticeFormInputs();
            const statusEl = document.getElementById('practice-ocr-status');
            const prevWrap = document.getElementById('practice-ocr-preview-wrap');
            if (prevWrap && statusEl) {
                prevWrap.classList.remove('hidden');
                const distDisp = isPutter(club) ? fmtPuttDist(entry.distance, 1) : fmtFieldDist(entry.distance, 1);
                if (justCompletedMission && missionProgNow) {
                    statusEl.innerHTML = `🎉 <b>미션 목표(${missionProgNow.count}/${missionProgNow.target}샷) 달성 완료!</b> (${missionProgNow.completedDate})`;
                } else if (missionProgNow) {
                    statusEl.innerHTML = `✅ <b>${club} ${distDisp}</b> 저장! 미션 진행: <b>${missionProgNow.count}/${missionProgNow.target}샷</b>`;
                } else {
                    statusEl.innerHTML = `✅ <b>${club} ${distDisp}</b> 저장 완료! 다음 샷을 입력하세요.`;
                }
            }
        } else {
            closeSettingModal('modal-practice-input');
            const listModal = document.getElementById('modal-practice-list');
            if (listModal && !listModal.classList.contains('hidden')) renderPracticeDataList();
            if (justCompletedMission && missionProgNow) {
                alert(`🎉 연습 미션 목표(${missionProgNow.count}/${missionProgNow.target}샷)를 달성했습니다!\n완료일: ${missionProgNow.completedDate}`);
            }
        }
    };

    // 📋 연습데이터 보기 (목록 · 필터 · 수정 · 삭제)
    window.openPracticeListModal = function() {
        const clubSel = document.getElementById('prac-list-filter-club');
        const dateSel = document.getElementById('prac-list-filter-date');
        const clubs = [...new Set(practiceShotsDatabase.map(p => p.club).filter(Boolean))];
        const dates = [...new Set(practiceShotsDatabase.map(p => p.date).filter(Boolean))].sort((a, b) => b.localeCompare(a));

        if (clubSel) {
            clubSel.innerHTML = '<option value="ALL">클럽: 전체</option>' + clubs.map(c => `<option value="${c}">${c}</option>`).join('');
        }
        if (dateSel) {
            dateSel.innerHTML = '<option value="ALL">날짜: 전체</option>' + dates.map(d => `<option value="${d}">${d}</option>`).join('');
        }
        renderPracticeDataList();
        document.getElementById('modal-practice-list').classList.remove('hidden');
    };

    function formatDevText(dev) {
        const v = parseFloat(dev) || 0;
        const u = getFieldUnit();
        if (Math.abs(v) < 0.05) return `중앙 0${u}`;
        const disp = Math.abs(toDisplayField(v, 1)).toFixed(1);
        return v < 0 ? `L ${disp}${u}` : `R ${disp}${u}`;
    }

    window.renderPracticeDataList = function() {
        const container = document.getElementById('practice-list-container');
        const sumBar = document.getElementById('prac-list-summary-bar');
        if (!container) return;

        const fClub = document.getElementById('prac-list-filter-club')?.value || 'ALL';
        const fDate = document.getElementById('prac-list-filter-date')?.value || 'ALL';

        const filtered = [...practiceShotsDatabase]
            .filter(p => (fClub === 'ALL' || p.club === fClub) && (fDate === 'ALL' || p.date === fDate))
            .sort((a, b) => (b.date || '').localeCompare(a.date || '') || String(b.id).localeCompare(String(a.id)));

        const avgDist = filtered.length > 0
            ? (filtered.reduce((s, x) => s + (parseFloat(x.distance) || 0), 0) / filtered.length).toFixed(1)
            : '--';
        if (sumBar) {
            sumBar.innerHTML = `<span>조회: <b>${filtered.length}샷</b> (전체 ${practiceShotsDatabase.length}샷)</span><span>평균 비거리: <b>${avgDist === '--' ? '--' : fmtFieldDist(avgDist, 1)}</b></span>`;
        }

        if (filtered.length === 0) {
            container.innerHTML = `<div class="p-8 text-center text-xs text-gray-400 font-bold bg-gray-50 rounded-xl border border-dashed border-gray-200">저장된 연습데이터가 없습니다.<br>상단 '+ 새 샷 추가'를 눌러 기록을 쌓아보세요!</div>`;
            return;
        }

        container.innerHTML = filtered.map(p => {
            const devCls = (p.deviation || 0) < -0.1 ? 'text-blue-600' : ((p.deviation || 0) > 0.1 ? 'text-red-500' : 'text-emerald-600');
            const smash = p.smashFactor || ((p.headSpeed && p.ballSpeed && p.headSpeed > 0) ? (p.ballSpeed / p.headSpeed).toFixed(2) : null);
            const specs = [];
            if (p.carry !== null && p.carry !== undefined) specs.push(`캐리 ${fmtFieldDist(p.carry, 1)}`);
            if (p.headSpeed !== null && p.headSpeed !== undefined) specs.push(`HS ${p.headSpeed}`);
            if (p.ballSpeed !== null && p.ballSpeed !== undefined) specs.push(`BS ${p.ballSpeed}`);
            if (smash) specs.push(`SF ${smash}`);
            if (p.backSpin !== null && p.backSpin !== undefined) specs.push(`스핀 ${p.backSpin}`);
            if (p.sideSpin !== null && p.sideSpin !== undefined) specs.push(`사이드스핀 ${p.sideSpin > 0 ? '+' + p.sideSpin : p.sideSpin}`);
            if (p.launchAngle !== null && p.launchAngle !== undefined) specs.push(`발사 ${p.launchAngle}°`);
            if (p.launchDir !== null && p.launchDir !== undefined) specs.push(`출발 ${p.launchDir > 0 ? '+' + p.launchDir : p.launchDir}°`);
            if (p.attackAngle !== null && p.attackAngle !== undefined) specs.push(`어택 ${p.attackAngle > 0 ? '+' + p.attackAngle : p.attackAngle}°`);
            if (p.clubPath !== null && p.clubPath !== undefined) specs.push(`패스 ${p.clubPath > 0 ? '+' + p.clubPath : p.clubPath}°`);
            if (p.faceAngle !== null && p.faceAngle !== undefined) specs.push(`페이스 ${p.faceAngle > 0 ? '+' + p.faceAngle : p.faceAngle}°`);

            const monBadge = p.monitor === 'TrackMan'
                ? '<span class="px-1.5 py-0.5 bg-amber-100 text-amber-800 rounded text-[8.5px] font-black">TM</span>'
                : (p.monitor === 'GDR' ? '<span class="px-1.5 py-0.5 bg-sky-100 text-sky-800 rounded text-[8.5px] font-black">GDR</span>' : '');

            const safeId = String(p.id).replace(/'/g, "\\'");
            return `<div class="bg-white border border-gray-200 rounded-xl p-2.5 shadow-sm flex justify-between items-center gap-2">
                <div class="min-w-0 flex-1 space-y-1">
                    <div class="flex items-center gap-1.5 flex-wrap">
                        <span class="px-2 py-0.5 bg-slate-800 text-white rounded font-black text-[11px]">${p.club}</span>
                        ${monBadge}
                        <span class="font-black text-emerald-700 text-sm">${fmtFieldDist(p.distance, 1)}</span>
                        <span class="font-black text-[11px] ${devCls}">${formatDevText(p.deviation)}</span>
                        <span class="text-[9.5px] text-gray-400 font-semibold ml-auto">${p.date || ''}</span>
                    </div>
                    <div class="text-[9.5px] text-gray-500 font-semibold leading-snug break-keep">${specs.length > 0 ? specs.join(' · ') : '세부 런치데이터 미입력'}</div>
                </div>
                <div class="flex flex-col gap-1 shrink-0 border-l pl-2 border-gray-100">
                    <button type="button" onclick="openPracticeInputModal('${safeId}')" class="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-[10px] font-bold">수정</button>
                    <button type="button" onclick="deletePracticeShot('${safeId}')" class="px-2 py-1 bg-red-50 hover:bg-red-100 text-red-500 rounded text-[10px] font-bold">삭제</button>
                </div>
            </div>`;
        }).join('');
    };

    window.deletePracticeShot = function(id) {
        if (!confirm('이 연습데이터를 삭제할까요?')) return;
        practiceShotsDatabase = practiceShotsDatabase.filter(p => p.id !== id);
        savePracticeDatabase();
        renderPracticeDataList();
    };

    // =========================================================================
    // 📂 트랙맨(TrackMan) CSV 파일 일괄 가져오기 (USB · 포털 내보내기 지원)
    // =========================================================================
    window.triggerTrackmanCsvImport = function() {
        const inp = document.getElementById('trackman-csv-file-input');
        if (inp) inp.click();
    };

    function splitCsvLine(line, delimiter) {
        const out = [];
        let cur = '';
        let inQuotes = false;
        for (let i = 0; i < line.length; i++) {
            const ch = line[i];
            if (ch === '"') {
                if (inQuotes && line[i + 1] === '"') { cur += '"'; i++; }
                else inQuotes = !inQuotes;
            } else if (ch === delimiter && !inQuotes) {
                out.push(cur.trim());
                cur = '';
            } else {
                cur += ch;
            }
        }
        out.push(cur.trim());
        return out;
    }

    function normalizeCsvDate(raw) {
        if (!raw) return new Date().toISOString().slice(0, 10);
        const s = String(raw).trim();
        let m = s.match(/(\d{4})[-./](\d{1,2})[-./](\d{1,2})/);
        if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
        m = s.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
        if (m) return `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`;
        return new Date().toISOString().slice(0, 10);
    }

    function convertCsvUnitValue(val, unitStr, kind) {
        if (val === null || val === undefined || isNaN(val)) return null;
        const u = String(unitStr || '').toLowerCase().trim();
        if (kind === 'dist') {
            if (u.includes('yd') || u.includes('yard')) return Math.round(val * 0.9144 * 10) / 10;
            if (u === 'ft' || u.includes('feet')) return Math.round(val * 0.3048 * 10) / 10;
            return Math.round(val * 10) / 10;
        }
        if (kind === 'speed') {
            if (u.includes('mph')) return Math.round(val * 0.44704 * 10) / 10;
            if (u.includes('kph') || u.includes('km/h') || u.includes('kmh')) return Math.round((val / 3.6) * 10) / 10;
            return Math.round(val * 10) / 10;
        }
        if (kind === 'int') return Math.round(val);
        return Math.round(val * 100) / 100;
    }

    function parseTrackmanCsvText(rawText) {
        const cleanText = String(rawText || '').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
        const rawLines = cleanText.split('\n').filter(l => l.trim().length > 0);
        if (rawLines.length < 2) throw new Error('CSV 파일에 데이터가 충분하지 않습니다.');

        // 구분자 자동 감지 (쉼표 / 세미콜론 / 탭)
        const sampleText = rawLines.slice(0, Math.min(10, rawLines.length)).join('\n');
        const commaCnt = (sampleText.match(/,/g) || []).length;
        const semiCnt = (sampleText.match(/;/g) || []).length;
        const tabCnt = (sampleText.match(/\t/g) || []).length;
        const delimiter = (tabCnt > commaCnt && tabCnt > semiCnt) ? '\t' : ((semiCnt > commaCnt) ? ';' : ',');

        const rows = rawLines.map(l => splitCsvLine(l, delimiter));

        // 헤더 행 자동 탐색 (Club/Carry/Total/Ball Speed/클럽/캐리 등이 포함된 행)
        let headerIdx = -1;
        for (let i = 0; i < Math.min(20, rows.length); i++) {
            const joined = rows[i].map(c => c.toLowerCase()).join('|');
            if ((joined.includes('carry') || joined.includes('total') || joined.includes('캐리') || joined.includes('비거리')) &&
                (joined.includes('club') || joined.includes('ball speed') || joined.includes('클럽') || joined.includes('볼스피드'))) {
                headerIdx = i;
                break;
            }
        }
        if (headerIdx === -1) throw new Error('트랙맨/런치모니터 CSV 헤더(Club, Carry, Total 등)를 찾을 수 없습니다.');

        const headers = rows[headerIdx].map(h => h.toLowerCase().replace(/\s+/g, ' ').trim());

        // 단위 행 자동 감지 (헤더 바로 다음 줄에 m, yds, mph, rpm, deg 등이 있는 경우)
        let dataStartIdx = headerIdx + 1;
        let units = headers.map(() => '');
        if (dataStartIdx < rows.length) {
            const nextRow = rows[dataStartIdx].map(c => c.toLowerCase().trim());
            const unitTokens = ['m', 'yd', 'yds', 'ft', 'mph', 'm/s', 'kph', 'km/h', 'rpm', 'deg', '°'];
            const unitMatches = nextRow.filter(c => unitTokens.includes(c) || /^\[?(m|yds?|ft|mph|m\/s|rpm|deg)\]?$/.test(c)).length;
            if (unitMatches >= 2) {
                units = nextRow;
                dataStartIdx++;
            }
        }

        // 헤더에 괄호 단위 포함 시 보완 (예: "Carry (yds)")
        headers.forEach((h, idx) => {
            if (!units[idx]) {
                const um = h.match(/\(([^)]+)\)/);
                if (um) units[idx] = um[1].toLowerCase().trim();
            }
        });

        const findCol = (patterns) => {
            for (const p of patterns) {
                const exact = headers.findIndex(h => h.replace(/\([^)]*\)/g, '').trim() === p);
                if (exact !== -1) return exact;
            }
            for (const p of patterns) {
                const partial = headers.findIndex(h => h.includes(p));
                if (partial !== -1) return partial;
            }
            return -1;
        };

        const colMap = {
            club: findCol(['club', 'club type', '클럽']),
            date: findCol(['date', 'timestamp', 'time', '날짜']),
            distance: findCol(['total', 'total length', 'total distance', '토털', '토탈', '토탈비거리', '비거리']),
            carry: findCol(['carry', 'carry length', 'carry flat', '캐리']),
            deviation: findCol(['side total', 'side tot.', 'total side', '사이드 토털', '사이드토털', '벗어난거리', '좌우편차', 'side', 'carry side', '사이드']),
            headSpeed: findCol(['club speed', 'head speed', '클럽스피드', '헤드스피드']),
            ballSpeed: findCol(['ball speed', '볼스피드']),
            smashFactor: findCol(['smash factor', 'smash', '스매시팩터', '스매시']),
            backSpin: findCol(['spin rate', 'back spin', 'backspin', '스핀량', '백스핀']),
            sideSpin: findCol(['side spin', 'sidespin', '사이드스핀']),
            launchAngle: findCol(['launch angle', 'launch ang.', '발사각', '론치앵글']),
            launchDir: findCol(['launch direction', 'launch dir.', '좌우방향각', '론치디렉션']),
            attackAngle: findCol(['attack angle', 'attack ang.', '어택앵글']),
            clubPath: findCol(['club path', '클럽패스']),
            faceAngle: findCol(['face angle', 'face ang.', '페이스앵글']),
            faceToPath: findCol(['face to path', '페이스투패스']),
            dynamicLoft: findCol(['dynamic loft', 'dyn. loft', '다이나믹로프트']),
            spinAxis: findCol(['spin axis', '스핀액시스']),
            apexHeight: findCol(['max height', 'height', 'apex', '최고높이']),
            landingAngle: findCol(['landing angle', 'land. angle', '랜딩앵글']),
            curve: findCol(['curve', '커브'])
        };

        // 파일 상단 메타데이터에서 기본 날짜 추출 시도
        let fallbackDate = new Date().toISOString().slice(0, 10);
        for (let i = 0; i < headerIdx; i++) {
            const lineStr = rows[i].join(' ');
            const dm = lineStr.match(/(\d{4}[-./]\d{1,2}[-./]\d{1,2}|\d{1,2}\/\d{1,2}\/\d{4})/);
            if (dm) { fallbackDate = normalizeCsvDate(dm[1]); break; }
        }

        const parsedShots = [];
        const convertedUnits = new Set();

        for (let r = dataStartIdx; r < rows.length; r++) {
            const row = rows[r];
            if (!row || row.length < 2) continue;

            // 요약 행(Average, Std. Dev., 평균 등) 스킵
            const firstCells = row.slice(0, 3).join(' ').toLowerCase();
            if (/average|avg|std\.?\s*dev|consistency|평균|표준편차|합계/.test(firstCells)) continue;

            const getVal = (key, kind) => {
                const idx = colMap[key];
                if (idx === -1 || idx >= row.length) return null;
                const num = normalizeAiNumber(row[idx], kind === 'int');
                if (num === null) return null;
                const u = units[idx] || '';
                if (kind === 'dist' && (u.includes('yd') || u === 'ft')) convertedUnits.add(u + '→m');
                if (kind === 'speed' && (u.includes('mph') || u.includes('kph') || u.includes('km/h'))) convertedUnits.add(u + '→m/s');
                return convertCsvUnitValue(num, u, kind);
            };

            const totalDist = getVal('distance', 'dist');
            const carryDist = getVal('carry', 'dist');
            const finalDist = (totalDist && totalDist > 0) ? totalDist : carryDist;
            if (!finalDist || finalDist <= 0) continue;

            const rawClub = (colMap.club !== -1 && row[colMap.club]) ? row[colMap.club] : '';
            const normClub = normalizeAiClubName(rawClub) || (myClubs[0]?.name || '7I');
            const dateStr = (colMap.date !== -1 && row[colMap.date]) ? normalizeCsvDate(row[colMap.date]) : fallbackDate;

            const entry = {
                id: 'prac_tm_' + Date.now() + '_' + r + '_' + Math.floor(Math.random() * 1000),
                club: normClub,
                monitor: 'TrackMan',
                date: dateStr,
                distance: finalDist,
                carry: carryDist,
                deviation: getVal('deviation', 'dist') ?? 0,
                headSpeed: getVal('headSpeed', 'speed'),
                ballSpeed: getVal('ballSpeed', 'speed'),
                smashFactor: getVal('smashFactor', 'float'),
                backSpin: getVal('backSpin', 'int'),
                sideSpin: getVal('sideSpin', 'int'),
                launchAngle: getVal('launchAngle', 'float'),
                launchDir: getVal('launchDir', 'float'),
                attackAngle: getVal('attackAngle', 'float'),
                clubPath: getVal('clubPath', 'float'),
                faceAngle: getVal('faceAngle', 'float'),
                faceToPath: getVal('faceToPath', 'float'),
                dynamicLoft: getVal('dynamicLoft', 'float'),
                spinAxis: getVal('spinAxis', 'float'),
                apexHeight: getVal('apexHeight', 'dist'),
                landingAngle: getVal('landingAngle', 'float'),
                curve: getVal('curve', 'dist')
            };

            if ((entry.smashFactor === null || entry.smashFactor === undefined) && entry.headSpeed > 0 && entry.ballSpeed > 0) {
                entry.smashFactor = Math.round((entry.ballSpeed / entry.headSpeed) * 100) / 100;
            }
            stampCloudMeta(entry);
            parsedShots.push(entry);
        }

        return { shots: parsedShots, convertedUnits: [...convertedUnits] };
    }

    window.handleTrackmanCsvImport = function(inputEl) {
        const file = inputEl && inputEl.files && inputEl.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = function(e) {
            const text = e.target.result || '';
            inputEl.value = '';
            try {
                const { shots, convertedUnits } = parseTrackmanCsvText(text);
                if (!shots || shots.length === 0) {
                    return alert('CSV 파일에서 유효한 샷 데이터를 찾지 못했습니다.');
                }

                // 중복 샷 자동 필터링
                const sigOf = (s) => `${s.date}|${s.club}|${s.distance}|${s.carry ?? ''}|${s.ballSpeed ?? ''}|${s.backSpin ?? ''}`;
                const existSigs = new Set((practiceShotsDatabase || []).map(sigOf));
                const newShots = shots.filter(s => !existSigs.has(sigOf(s)));
                const dupCnt = shots.length - newShots.length;

                if (newShots.length === 0) {
                    return alert(`파일의 ${shots.length}개 샷이 이미 모두 등록되어 있습니다.`);
                }

                const clubSummary = {};
                newShots.forEach(s => { clubSummary[s.club] = (clubSummary[s.club] || 0) + 1; });
                const clubTxt = Object.entries(clubSummary).map(([k, v]) => `${k}(${v})`).join(', ');
                const unitTxt = convertedUnits.length > 0 ? `\n• 단위 자동 환산: ${convertedUnits.join(', ')}` : '';
                const dupTxt = dupCnt > 0 ? `\n• 중복 제외: ${dupCnt}샷` : '';

                if (confirm(`📂 트랙맨 CSV 분석 완료!\n• 신규 등록: ${newShots.length}샷${dupTxt}${unitTxt}\n• 클럽별: ${clubTxt}\n\n연습데이터에 일괄 추가할까요?`)) {
                    practiceShotsDatabase.push(...newShots);
                    savePracticeDatabase();
                    const listModal = document.getElementById('modal-practice-list');
                    if (listModal && !listModal.classList.contains('hidden')) {
                        openPracticeListModal();
                    }
                    alert(`✅ 트랙맨 ${newShots.length}샷이 연습데이터에 일괄 등록되었습니다!`);
                }
            } catch (err) {
                alert('CSV 파싱 오류: ' + (err.message || '올바른 트랙맨 CSV 파일인지 확인해 주세요.'));
            }
        };
        reader.onerror = function() {
            inputEl.value = '';
            alert('파일을 읽는 중 오류가 발생했습니다.');
        };
        reader.readAsText(file, 'utf-8');
    };

    // =========================================================================
    // 📊 클럽 데이터분석 (연습데이터 + 실전 샷시퀀스 데이터 통합 집계 엔진)
    // =========================================================================
    // 📍 샷 실제 비거리 산출 헬퍼: GPS 직선 측정값(gpsDistance)을 최우선 사용하고, 미측정 시 (현재 남은거리 - 다음 남은거리) 사용
    function getShotTraveledDistance(shot, nextShot) {
        if (!shot) return 0;
        const gpsD = parseFloat(shot.gpsDistance);
        if (!isNaN(gpsD) && gpsD > 0) return gpsD;
        const curD = parseFloat(shot.distance) || 0;
        const nextD = nextShot
            ? (isConcede(nextShot.club) ? (parseFloat(nextShot.distance) || 1.0) : (parseFloat(nextShot.distance) || 0))
            : 0;
        return Math.max(curD - nextD, 0);
    }

    // 🎯 연습데이터 기반 클럽별 평균 좌우 편차(휘어짐 정도) 프로파일 생성
    function buildPracticeLateralProfile() {
        const byClub = {};
        const globalLeft = [];
        const globalRight = [];
        const globalAbs = [];

        (practiceShotsDatabase || []).forEach(p => {
            if (!p || !p.club) return;
            const rawDev = (p.deviation !== null && p.deviation !== undefined && !isNaN(parseFloat(p.deviation)))
                ? parseFloat(p.deviation)
                : ((p.curve !== null && p.curve !== undefined && !isNaN(parseFloat(p.curve))) ? parseFloat(p.curve) : null);
            if (rawDev === null) return;
            const absV = Math.abs(rawDev);
            if (absV < 0.3) return; // 정중앙(0m) 샷은 좌우 미스 평균 계산에서 제외

            if (!byClub[p.club]) byClub[p.club] = { left: [], right: [], abs: [] };
            byClub[p.club].abs.push(absV);
            globalAbs.push(absV);
            if (rawDev < 0) {
                byClub[p.club].left.push(absV);
                globalLeft.push(absV);
            } else {
                byClub[p.club].right.push(absV);
                globalRight.push(absV);
            }
        });

        const avg = (arr) => arr.length > 0 ? (arr.reduce((s, v) => s + v, 0) / arr.length) : null;
        const gAbs = avg(globalAbs);
        const gLeft = avg(globalLeft) || gAbs || 9.0;
        const gRight = avg(globalRight) || gAbs || 9.0;

        return {
            hasGlobal: globalAbs.length > 0,
            getClubSpread(clubName) {
                const st = byClub[clubName];
                const cAbs = st ? avg(st.abs) : null;
                const avgLeft = (st && avg(st.left)) || cAbs || gLeft;
                const avgRight = (st && avg(st.right)) || cAbs || gRight;
                return {
                    avgLeft: Math.round(avgLeft * 10) / 10,
                    avgRight: Math.round(avgRight * 10) / 10,
                    severeLeft: Math.round(avgLeft * 1.5 * 10) / 10,
                    severeRight: Math.round(avgRight * 1.5 * 10) / 10,
                    hasClubData: !!(st && st.abs.length > 0),
                    hasAnyPractice: globalAbs.length > 0
                };
            }
        };
    }

    function getUnifiedClubShotRecords() {
        syncLocalDatabase();
        const records = [];
        const lateralProfile = buildPracticeLateralProfile();

        // 1) 연습장 런치모니터 데이터
        (practiceShotsDatabase || []).forEach(p => {
            if (!p || !p.club || !(parseFloat(p.distance) > 0)) return;
            records.push({
                source: 'practice',
                club: p.club,
                date: p.date || '',
                distance: parseFloat(p.distance),
                deviation: parseFloat(p.deviation) || 0,
                headSpeed: p.headSpeed,
                ballSpeed: p.ballSpeed,
                backSpin: p.backSpin,
                sideSpin: p.sideSpin,
                launchAngle: p.launchAngle,
                launchDir: p.launchDir
            });
        });

        // 2) 실전 라운드 샷시퀀스 데이터
        const stance = window.playerStance || 'Left';
        (roundHistoryDatabase || []).forEach(r => {
            if (!r || !r.shotDetails) return;
            Object.entries(r.shotDetails).forEach(([h, rawShots]) => {
                const shots = (rawShots || []).filter(sh => sh && !sh.isMulligan);
                shots.forEach((s, idx) => {
                    const c = s.club;
                    if (!c || isPutter(c) || isHoleIn(c) || isConcede(c) || isPenalty(c) || isSpecialTee(c)) return;
                    const traj = s.trajectory || 'ST';
                    if (traj === 'TP' || traj === 'DF' || traj === 'AP') return;
                    const nxt = shots[idx + 1];
                    const isDead = nxt && (isPenalty(nxt.club) || isSpecialTee(nxt.club));
                    if (isDead) return;

                    const dTraveled = getShotTraveledDistance(s, nxt);
                    if (dTraveled <= 0) return;

                    const normDist = getNormalizedDistance(dTraveled, c, traj, h, r, s);
                    // 실전 샷의 타겟미스·구질 좌우편차(m)를 연습데이터 평균 좌우편차 기준으로 환산 (L: 음수, R: 양수)
                    const sp = lateralProfile.getClubSpread(c);
                    let estDev = 0;
                    const tm = s.targetMiss || '';
                    if (tm.includes('L')) estDev = tm === 'TL' ? -sp.severeLeft : -sp.avgLeft;
                    else if (tm.includes('R')) estDev = tm === 'TR' ? sp.severeRight : sp.avgRight;
                    else if (isSlice(traj)) estDev = (stance === 'Right' ? sp.avgRight : -sp.avgLeft);
                    else if (isHook(traj)) estDev = (stance === 'Right' ? -sp.avgLeft : sp.avgRight);
                    else if (isFade(traj)) estDev = Math.round((stance === 'Right' ? sp.avgRight * 0.6 : -sp.avgLeft * 0.6) * 10) / 10;
                    else if (isDraw(traj)) estDev = Math.round((stance === 'Right' ? -sp.avgLeft * 0.6 : sp.avgRight * 0.6) * 10) / 10;

                    records.push({
                        source: 'field',
                        club: c,
                        date: r.date || '',
                        distance: Math.round(normDist * 10) / 10,
                        deviation: estDev,
                        trajectory: traj,
                        targetMiss: tm
                    });
                });
            });
        });

        return records;
    }

    function getClubGroupKey(clubName) {
        const cat = categorizeClub(clubName);
        if (cat === 'Driver' || cat === 'WoodLong') {
            const u = String(clubName || '').trim().toUpperCase();
            if (/^[1-4]I$/.test(u) || u.includes('2번') || u.includes('3번') || u.includes('4번')) return 'iron';
            return 'wood';
        }
        if (cat === 'MidShort') return 'iron';
        if (cat === 'Wedge') return 'wedge';
        return 'iron';
    }

    window.openClubDataAnalysisModal = function(preselectClub = null) {
        const allRecs = getUnifiedClubShotRecords();
        const detailSel = document.getElementById('club-detail-select');
        const clubNames = [];
        myClubs.forEach(c => {
            if (c && c.name && !isPutter(c.name) && !clubNames.includes(c.name)) clubNames.push(c.name);
        });
        allRecs.forEach(r => {
            if (r.club && !clubNames.includes(r.club)) clubNames.push(r.club);
        });

        if (detailSel) {
            detailSel.innerHTML = clubNames.map(cn => {
                const cnt = allRecs.filter(r => r.club === cn).length;
                return `<option value="${cn}">${cn} (${cnt}샷)</option>`;
            }).join('');
            if (preselectClub && clubNames.includes(preselectClub)) {
                detailSel.value = preselectClub;
            } else {
                const firstWithData = clubNames.find(cn => allRecs.some(r => r.club === cn));
                if (firstWithData) detailSel.value = firstWithData;
            }
        }

        switchClubAnalysisCat(window.currentClubAnalysisCat || 'wood');
        renderSingleClubDetailAnalysis();
        document.getElementById('modal-club-data-analysis').classList.remove('hidden');
    };

    window.switchClubAnalysisCat = function(catKey) {
        window.currentClubAnalysisCat = catKey;
        ['wood', 'iron', 'wedge'].forEach(k => {
            const btn = document.getElementById(`btn-club-cat-${k}`);
            if (!btn) return;
            btn.className = (k === catKey)
                ? 'py-1.5 rounded-md bg-white text-emerald-700 shadow-sm font-black transition-all'
                : 'py-1.5 rounded-md text-slate-600 hover:text-slate-800 transition-all';
        });

        const allRecs = getUnifiedClubShotRecords();
        const tbody = document.getElementById('club-cat-compare-tbody');
        const gapEl = document.getElementById('club-cat-gap-insight');
        if (!tbody) return;

        // 해당 카테고리의 클럽 목록 (myClubs 순서 유지)
        const catClubs = [];
        myClubs.forEach(c => {
            if (c && c.name && !isPutter(c.name) && getClubGroupKey(c.name) === catKey && !catClubs.includes(c.name)) {
                catClubs.push(c.name);
            }
        });
        allRecs.forEach(r => {
            if (r.club && getClubGroupKey(r.club) === catKey && !catClubs.includes(r.club)) catClubs.push(r.club);
        });

        const rows = catClubs.map(cn => {
            const list = allRecs.filter(r => r.club === cn);
            const pracList = list.filter(r => r.source === 'practice');
            const n = list.length;
            const avgD = n > 0 ? list.reduce((s, x) => s + x.distance, 0) / n : 0;
            const stdD = n > 1 ? Math.sqrt(list.reduce((s, x) => s + Math.pow(x.distance - avgD, 2), 0) / n) : 0;
            const avgDev = n > 0 ? list.reduce((s, x) => s + x.deviation, 0) / n : 0;
            const absDev = n > 0 ? list.reduce((s, x) => s + Math.abs(x.deviation), 0) / n : 0;

            const sfList = pracList.filter(x => x.headSpeed > 0 && x.ballSpeed > 0);
            const avgSf = sfList.length > 0 ? (sfList.reduce((s, x) => s + (x.ballSpeed / x.headSpeed), 0) / sfList.length).toFixed(2) : null;
            const bsList = pracList.filter(x => x.backSpin > 0);
            const avgBs = bsList.length > 0 ? Math.round(bsList.reduce((s, x) => s + x.backSpin, 0) / bsList.length) : null;

            return { club: cn, n, pracN: pracList.length, fieldN: n - pracList.length, avgD, stdD, avgDev, absDev, avgSf, avgBs };
        });

        if (rows.length === 0) {
            tbody.innerHTML = `<tr><td colspan="5" class="py-5 text-gray-400">해당 카테고리의 클럽이 없습니다.</td></tr>`;
            if (gapEl) gapEl.innerText = '클럽 세팅에서 클럽을 등록하거나 연습데이터를 입력해 주세요.';
            return;
        }

        tbody.innerHTML = rows.map(r => {
            if (r.n === 0) {
                const cfg = myClubs.find(c => c.name === r.club);
                const cfgTxt = cfg ? `설정 ${cfg.distance}m` : '-';
                return `<tr onclick="selectClubInDetailAnalysis('${r.club}')" class="hover:bg-slate-50 cursor-pointer text-gray-400">
                    <td class="py-2 font-black text-gray-700">${r.club}</td>
                    <td class="py-2">${cfgTxt} <span class="text-[8px]">(0)</span></td>
                    <td class="py-2">-</td>
                    <td class="py-2">-</td>
                    <td class="py-2">-</td>
                </tr>`;
            }
            const devDirTxt = Math.abs(r.avgDev) < 0.3 ? '중앙' : (r.avgDev < 0 ? `L${Math.abs(r.avgDev).toFixed(1)}m` : `R${r.avgDev.toFixed(1)}m`);
            const devColor = Math.abs(r.avgDev) < 2.0 ? 'text-emerald-600' : (r.avgDev < 0 ? 'text-blue-600' : 'text-red-500');
            const sfBsTxt = r.avgSf ? `SF ${r.avgSf}${r.avgBs ? `<br><span class="text-[8px] text-gray-400">${r.avgBs}rpm</span>` : ''}` : (r.avgBs ? `${r.avgBs}rpm` : `<span class="text-[8px] text-gray-400">실전 ${r.fieldN}샷</span>`);
            return `<tr onclick="selectClubInDetailAnalysis('${r.club}')" class="hover:bg-emerald-50/70 cursor-pointer transition-colors">
                <td class="py-2 font-black text-slate-800">${r.club}</td>
                <td class="py-2 font-black text-emerald-700">${r.avgD.toFixed(1)}m<br><span class="text-[8px] text-gray-400 font-normal">(${r.n}샷)</span></td>
                <td class="py-2 text-slate-600">±${r.stdD.toFixed(1)}m</td>
                <td class="py-2 font-bold ${devColor}">${devDirTxt}<br><span class="text-[8px] text-gray-400 font-normal">(폭 ±${r.absDev.toFixed(1)}m)</span></td>
                <td class="py-2 text-[9px] text-slate-700 leading-tight">${sfBsTxt}</td>
            </tr>`;
        }).join('');

        // 클럽 간 거리 간격(Gap) 자동 진단
        const activeRows = rows.filter(r => r.n > 0);
        if (gapEl) {
            if (activeRows.length >= 2) {
                const gaps = [];
                for (let i = 0; i < activeRows.length - 1; i++) {
                    const diff = activeRows[i].avgD - activeRows[i + 1].avgD;
                    gaps.push(`${activeRows[i].club}→${activeRows[i + 1].club} ${diff >= 0 ? diff.toFixed(0) : diff.toFixed(0)}m`);
                }
                gapEl.innerHTML = `📏 클럽 간 거리 간격: <b>${gaps.join(' · ')}</b>`;
            } else if (activeRows.length === 1) {
                gapEl.innerHTML = `💡 <b>${activeRows[0].club}</b> 평균 ${activeRows[0].avgD.toFixed(1)}m (좌우폭 ±${activeRows[0].absDev.toFixed(1)}m) — 다른 클럽 데이터도 쌓이면 간격을 비교합니다.`;
            } else {
                gapEl.innerHTML = `💡 아직 누적된 샷 데이터가 없습니다. 연습데이터를 입력하거나 라운드를 기록해 보세요.`;
            }
        }
    };

    window.selectClubInDetailAnalysis = function(clubName) {
        const sel = document.getElementById('club-detail-select');
        if (sel) {
            sel.value = clubName;
            renderSingleClubDetailAnalysis();
        }
    };

    window.renderSingleClubDetailAnalysis = function() {
        const sel = document.getElementById('club-detail-select');
        const kpiGrid = document.getElementById('single-club-kpi-grid');
        const insightEl = document.getElementById('single-club-detail-insight');
        const canvas = document.getElementById('club-practice-dispersion-canvas');
        if (!sel || !kpiGrid || !canvas) return;

        const clubName = sel.value;
        const allRecs = getUnifiedClubShotRecords().filter(r => r.club === clubName);
        const pracRecs = allRecs.filter(r => r.source === 'practice');
        const fieldRecs = allRecs.filter(r => r.source === 'field');

        const n = allRecs.length;
        const avgD = n > 0 ? allRecs.reduce((s, x) => s + x.distance, 0) / n : 0;
        const stdD = n > 1 ? Math.sqrt(allRecs.reduce((s, x) => s + Math.pow(x.distance - avgD, 2), 0) / n) : 0;
        const avgDev = n > 0 ? allRecs.reduce((s, x) => s + x.deviation, 0) / n : 0;
        const stdDev = n > 1 ? Math.sqrt(allRecs.reduce((s, x) => s + Math.pow(x.deviation - avgDev, 2), 0) / n) : 0;

        const sfList = pracRecs.filter(x => x.headSpeed > 0 && x.ballSpeed > 0);
        const avgHs = pracRecs.filter(x => x.headSpeed > 0);
        const avgBs = pracRecs.filter(x => x.ballSpeed > 0);
        const avgSpin = pracRecs.filter(x => x.backSpin > 0);
        const avgLa = pracRecs.filter(x => x.launchAngle > 0);

        const sfVal = sfList.length > 0 ? (sfList.reduce((s, x) => s + (x.ballSpeed / x.headSpeed), 0) / sfList.length).toFixed(2) : '-';
        const spinVal = avgSpin.length > 0 ? Math.round(avgSpin.reduce((s, x) => s + x.backSpin, 0) / avgSpin.length).toLocaleString() : '-';
        const laVal = avgLa.length > 0 ? (avgLa.reduce((s, x) => s + x.launchAngle, 0) / avgLa.length).toFixed(1) + '°' : '-';

        const devTxt = n === 0 ? '-' : (Math.abs(avgDev) < 0.3 ? '중앙 0m' : (avgDev < 0 ? `L ${Math.abs(avgDev).toFixed(1)}m` : `R ${avgDev.toFixed(1)}m`));

        kpiGrid.innerHTML = `
            <div class="bg-slate-50 border border-slate-200 rounded-lg p-1.5">
                <span class="text-[8.5px] font-bold text-gray-400 block">평균 비거리</span>
                <span class="text-xs font-black text-emerald-700">${n > 0 ? avgD.toFixed(1) + 'm' : '-'}</span>
            </div>
            <div class="bg-slate-50 border border-slate-200 rounded-lg p-1.5">
                <span class="text-[8.5px] font-bold text-gray-400 block">거리 편차(±)</span>
                <span class="text-xs font-black text-slate-800">${n > 1 ? '±' + stdD.toFixed(1) + 'm' : '-'}</span>
            </div>
            <div class="bg-slate-50 border border-slate-200 rounded-lg p-1.5">
                <span class="text-[8.5px] font-bold text-gray-400 block">평균 좌우편차</span>
                <span class="text-xs font-black text-blue-700">${devTxt}</span>
            </div>
            <div class="bg-slate-50 border border-slate-200 rounded-lg p-1.5">
                <span class="text-[8.5px] font-bold text-gray-400 block">스매시팩터</span>
                <span class="text-xs font-black text-amber-600">${sfVal}</span>
            </div>
            <div class="bg-slate-50 border border-slate-200 rounded-lg p-1.5">
                <span class="text-[8.5px] font-bold text-gray-400 block">평균 백스핀</span>
                <span class="text-xs font-black text-indigo-700">${spinVal}</span>
            </div>
            <div class="bg-slate-50 border border-slate-200 rounded-lg p-1.5">
                <span class="text-[8.5px] font-bold text-gray-400 block">발사각 / 표본</span>
                <span class="text-xs font-black text-gray-700">${laVal} <span class="text-[8px] font-normal">(${n})</span></span>
            </div>
        `;

        // 탄착군 산포도 차트 (Chart.js scatter)
        if (myCharts['club-practice-dispersion']) myCharts['club-practice-dispersion'].destroy();
        const pracPoints = pracRecs.map(r => ({ x: r.deviation, y: r.distance }));
        const fieldPoints = fieldRecs.map(r => ({ x: r.deviation, y: r.distance }));
        const maxAbsX = Math.max(20, ...allRecs.map(r => Math.abs(r.deviation) + 5));
        const minY = n > 0 ? Math.max(0, Math.floor((Math.min(...allRecs.map(r => r.distance)) - 15) / 10) * 10) : 0;
        const maxY = n > 0 ? Math.ceil((Math.max(...allRecs.map(r => r.distance)) + 15) / 10) * 10 : 250;

        myCharts['club-practice-dispersion'] = new Chart(canvas.getContext('2d'), {
            type: 'scatter',
            data: {
                datasets: [
                    {
                        label: '연습샷',
                        data: pracPoints,
                        backgroundColor: 'rgba(52, 211, 153, 0.85)',
                        borderColor: '#10b981',
                        pointRadius: 5,
                        pointStyle: 'circle'
                    },
                    {
                        label: '실전샷',
                        data: fieldPoints,
                        backgroundColor: 'rgba(251, 191, 36, 0.85)',
                        borderColor: '#f59e0b',
                        pointRadius: 5,
                        pointStyle: 'triangle'
                    },
                    ...(n > 0 ? [{
                        label: '탄착중심',
                        data: [{ x: Math.round(avgDev * 10) / 10, y: Math.round(avgD * 10) / 10 }],
                        backgroundColor: '#ef4444',
                        borderColor: '#ffffff',
                        borderWidth: 2,
                        pointRadius: 7,
                        pointStyle: 'crossRot'
                    }] : [])
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        callbacks: {
                            label: (ctx) => {
                                const x = ctx.parsed.x;
                                const y = ctx.parsed.y;
                                const dir = Math.abs(x) < 0.1 ? '중앙' : (x < 0 ? `L ${Math.abs(x).toFixed(1)}m` : `R ${x.toFixed(1)}m`);
                                return `${ctx.dataset.label}: ${y}m (${dir})`;
                            }
                        }
                    }
                },
                scales: {
                    x: {
                        min: -Math.ceil(maxAbsX),
                        max: Math.ceil(maxAbsX),
                        grid: {
                            color: (ctx) => ctx.tick && ctx.tick.value === 0 ? 'rgba(248, 113, 113, 0.7)' : 'rgba(148, 163, 184, 0.2)'
                        },
                        ticks: {
                            color: '#cbd5e1',
                            font: { size: 9, weight: 'bold' },
                            callback: (v) => v === 0 ? '0(중앙)' : (v < 0 ? `L${Math.abs(v)}` : `R${v}`)
                        }
                    },
                    y: {
                        min: minY,
                        max: maxY,
                        grid: { color: 'rgba(148, 163, 184, 0.2)' },
                        ticks: {
                            color: '#cbd5e1',
                            font: { size: 9, weight: 'bold' },
                            callback: (v) => `${v}m`
                        }
                    }
                }
            }
        });

        if (insightEl) {
            if (n === 0) {
                insightEl.innerHTML = `📌 <b>${clubName}</b>의 누적 데이터가 아직 없습니다. 연습데이터 입력에서 기록을 추가해 보세요.`;
            } else {
                const aimAdvice = Math.abs(avgDev) >= 3.0
                    ? (avgDev < 0
                        ? `평균 <b>L ${Math.abs(avgDev).toFixed(1)}m</b> 좌측 탄착 경향 → 실전 에이밍 시 <b>우측 ${Math.round(Math.abs(avgDev))}m</b> 보정 추천`
                        : `평균 <b>R ${avgDev.toFixed(1)}m</b> 우측 탄착 경향 → 실전 에이밍 시 <b>좌측 ${Math.round(avgDev)}m</b> 보정 추천`)
                    : `타겟 중앙 기준 <b>±${stdDev.toFixed(1)}m</b> 이내로 방향성이 안정적입니다.`;
                const speedTxt = (avgHs.length > 0 && avgBs.length > 0)
                    ? `<br>• 평균 헤드스피드 <b>${(avgHs.reduce((s,x)=>s+x.headSpeed,0)/avgHs.length).toFixed(1)}m/s</b> · 볼스피드 <b>${(avgBs.reduce((s,x)=>s+x.ballSpeed,0)/avgBs.length).toFixed(1)}m/s</b> (스매시 ${sfVal})`
                    : '';
                const rawPracClub = (practiceShotsDatabase || []).filter(p => p && p.club === clubName);
                const cpArr = rawPracClub.filter(x => x.clubPath !== null && x.clubPath !== undefined);
                const aaArr = rawPracClub.filter(x => x.attackAngle !== null && x.attackAngle !== undefined);
                const faArr = rawPracClub.filter(x => x.faceAngle !== null && x.faceAngle !== undefined);
                const clubDynParts = [];
                if (aaArr.length > 0) {
                    const avgAa = aaArr.reduce((s,x)=>s+x.attackAngle,0)/aaArr.length;
                    clubDynParts.push(`어택앵글 <b>${avgAa > 0 ? '+' + avgAa.toFixed(1) : avgAa.toFixed(1)}°</b>`);
                }
                if (cpArr.length > 0) {
                    const avgCp = cpArr.reduce((s,x)=>s+x.clubPath,0)/cpArr.length;
                    const pathDir = avgCp < -0.5 ? 'Out-In' : (avgCp > 0.5 ? 'In-Out' : '스퀘어');
                    clubDynParts.push(`클럽패스 <b>${avgCp > 0 ? '+' + avgCp.toFixed(1) : avgCp.toFixed(1)}°</b>(${pathDir})`);
                }
                if (faArr.length > 0) {
                    const avgFa = faArr.reduce((s,x)=>s+x.faceAngle,0)/faArr.length;
                    clubDynParts.push(`페이스 <b>${avgFa > 0 ? '+' + avgFa.toFixed(1) : avgFa.toFixed(1)}°</b>`);
                }
                const clubDynTxt = clubDynParts.length > 0 ? `<br>• 클럽 궤도 평균: ${clubDynParts.join(' · ')}` : '';
                insightEl.innerHTML = `
                    <div>🎯 <b>${clubName} 탄착 중심:</b> 비거리 <b>${fmtFieldDist(avgD, 1)} (±${fmtFieldDist(stdD, 1)})</b> · ${devTxt} <span class="text-indigo-600">(연습 ${pracRecs.length}샷 + 실전 ${fieldRecs.length}샷)</span></div>
                    <div>🧭 ${aimAdvice}${speedTxt}${clubDynTxt}</div>
                `;
            }
        }

        renderClubSessionTrendChart();
    };

    // 📅 날짜별(세션별) 연습 추이 차트 & 직전 세션 대비 변화 요약
    window.renderClubSessionTrendChart = function() {
        const clubSel = document.getElementById('club-detail-select');
        const metricSel = document.getElementById('club-session-metric-select');
        const canvas = document.getElementById('club-session-trend-canvas');
        const wrap = document.getElementById('club-session-trend-chart-wrap');
        const sumEl = document.getElementById('club-session-trend-summary');
        if (!clubSel || !canvas || !sumEl) return;

        const clubName = clubSel.value;
        const metric = metricSel ? metricSel.value : 'distance';
        const rawList = (practiceShotsDatabase || []).filter(p => p && p.club === clubName && p.date);

        const byDate = {};
        rawList.forEach(p => {
            const dKey = String(p.date).slice(0, 10);
            if (!byDate[dKey]) byDate[dKey] = [];
            byDate[dKey].push(p);
        });

        const sortedDates = Object.keys(byDate).sort((a, b) => a.localeCompare(b)).slice(-10);

        if (myCharts['club-session-trend']) {
            myCharts['club-session-trend'].destroy();
            delete myCharts['club-session-trend'];
        }

        const sessions = sortedDates.map(dt => {
            const arr = byDate[dt];
            const dists = arr.map(x => parseFloat(x.distance)).filter(v => !isNaN(v) && v > 0);
            const devs = arr.map(x => Math.abs(parseFloat(x.deviation) || 0));
            const bss = arr.map(x => parseFloat(x.ballSpeed)).filter(v => !isNaN(v) && v > 0);
            const sfs = arr.map(x => {
                if (x.smashFactor && !isNaN(parseFloat(x.smashFactor))) return parseFloat(x.smashFactor);
                if (x.headSpeed > 0 && x.ballSpeed > 0) return x.ballSpeed / x.headSpeed;
                return null;
            }).filter(v => v !== null && !isNaN(v));

            const avg = (a) => a.length > 0 ? a.reduce((s, v) => s + v, 0) / a.length : null;
            return {
                date: dt,
                label: dt.slice(5),
                count: arr.length,
                distance: avg(dists),
                absDev: avg(devs),
                ballSpeed: avg(bss),
                smashFactor: avg(sfs)
            };
        }).filter(s => s[metric] !== null);

        if (sessions.length < 2) {
            if (wrap) wrap.classList.add('hidden');
            const mNames = { distance: '비거리', absDev: '좌우편차', ballSpeed: '볼스피드', smashFactor: '스매시팩터' };
            sumEl.innerHTML = sessions.length === 1
                ? `📌 <b>${clubName}</b>의 ${mNames[metric]} 연습 기록이 1일(${sessions[0].date}, ${sessions[0].count}샷) 있습니다. 다른 날짜 기록이 추가되면 추이 그래프가 표시됩니다.`
                : `📌 <b>${clubName}</b>의 날짜별 ${mNames[metric]} 연습 데이터가 2일 이상 쌓이면 세션 비교 그래프가 표시됩니다.`;
            return;
        }

        if (wrap) wrap.classList.remove('hidden');

        const isLowerBetter = (metric === 'absDev');
        const labels = sessions.map(s => `${s.label}(${s.count})`);
        const values = sessions.map(s => {
            const v = s[metric];
            if (metric === 'distance' || metric === 'absDev') return toDisplayField(v, 1);
            if (metric === 'smashFactor') return Math.round(v * 100) / 100;
            return Math.round(v * 10) / 10;
        });

        const unitSuffix = (metric === 'distance' || metric === 'absDev') ? getFieldUnit() : (metric === 'ballSpeed' ? 'm/s' : '');
        const lineColor = metric === 'absDev' ? '#f43f5e' : (metric === 'ballSpeed' ? '#3b82f6' : (metric === 'smashFactor' ? '#f59e0b' : '#10b981'));
        const fillColor = metric === 'absDev' ? 'rgba(244, 63, 94, 0.12)' : (metric === 'ballSpeed' ? 'rgba(59, 130, 246, 0.12)' : (metric === 'smashFactor' ? 'rgba(245, 158, 11, 0.12)' : 'rgba(16, 185, 129, 0.14)'));

        myCharts['club-session-trend'] = new Chart(canvas.getContext('2d'), {
            type: 'line',
            data: {
                labels,
                datasets: [{
                    data: values,
                    borderColor: lineColor,
                    backgroundColor: fillColor,
                    fill: true,
                    tension: 0.25,
                    pointRadius: 4,
                    pointBackgroundColor: lineColor,
                    borderWidth: 2
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        callbacks: {
                            label: (ctx) => `${ctx.parsed.y}${unitSuffix}`
                        }
                    }
                },
                scales: {
                    x: {
                        grid: { display: false },
                        ticks: { color: '#64748b', font: { size: 9, weight: 'bold' } }
                    },
                    y: {
                        grid: { color: 'rgba(148, 163, 184, 0.2)' },
                        ticks: {
                            color: '#64748b',
                            font: { size: 9, weight: 'bold' },
                            callback: (v) => `${v}${unitSuffix}`
                        }
                    }
                }
            }
        });

        const latest = sessions[sessions.length - 1];
        const prev = sessions[sessions.length - 2];
        const latestV = values[values.length - 1];
        const prevV = values[values.length - 2];
        const diff = Math.round((latestV - prevV) * 100) / 100;
        const improved = isLowerBetter ? (diff < 0) : (diff > 0);
        const sign = diff > 0 ? '+' : '';
        const diffColor = Math.abs(diff) < 0.01 ? 'text-slate-600' : (improved ? 'text-emerald-600' : 'text-rose-500');
        const statusWord = Math.abs(diff) < 0.01 ? '유지' : (improved ? '개선 ▲' : '아쉬움 ▼');
        const dec = metric === 'smashFactor' ? 2 : 1;

        sumEl.innerHTML = `최근 <b>${latest.label}</b>(${latestV.toFixed(dec)}${unitSuffix}) vs 이전 <b>${prev.label}</b>(${prevV.toFixed(dec)}${unitSuffix}) → <span class="${diffColor} font-black">${sign}${diff.toFixed(dec)}${unitSuffix} (${statusWord})</span>`;
    };


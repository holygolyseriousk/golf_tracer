// CHANG Golf Shot Tracker Pro v7.5 — Open-Meteo Weather & GPS Shot Distance Tracker
    // =========================================================================
    // 🌤️ Open-Meteo 기반 라운드 날씨·풍속·풍향 자동 조회 엔진
    // =========================================================================
    window.currentRoundWeather = null;
    window._weatherAutoFetchTimer = null;


    function resolveCourseCoordinates(region, courseName) {
        const cleanName = String(courseName || '').trim();
        if (customGolfCourseMap && region && Array.isArray(customGolfCourseMap[region])) {
            const cObj = customGolfCourseMap[region].find(c => c && c.name === cleanName);
            if (cObj && typeof cObj.lat === 'number' && typeof cObj.lng === 'number') {
                return { lat: cObj.lat, lng: cObj.lng, label: cleanName, exact: true };
            }
        }
        if (GOLF_COURSE_COORDS[cleanName]) {
            return { ...GOLF_COURSE_COORDS[cleanName], label: cleanName, exact: true };
        }
        const norm = cleanName.replace(/\s+/g, '').replace(/(CC|GC|컨트리클럽|골프클럽)$/i, '');
        for (const [k, coords] of Object.entries(GOLF_COURSE_COORDS)) {
            const kNorm = k.replace(/\s+/g, '').replace(/(CC|GC)$/i, '');
            if (norm && (norm.includes(kNorm) || kNorm.includes(norm))) {
                return { ...coords, label: cleanName || k, exact: true };
            }
        }
        const fb = REGION_FALLBACK_COORDS[region] || REGION_FALLBACK_COORDS['경기/인천'];
        return { ...fb, label: `${region || '경기/인천'} 대표좌표`, exact: false };
    }

    function classifyWindStrengthFromMs(ms) {
        const v = parseFloat(ms);
        if (isNaN(v) || v < 1.5) return '없음';
        if (v < 3.5) return '약함';
        if (v < 6.0) return '중간';
        return '강함';
    }

    function formatWindCompassKo(deg) {
        if (deg === null || deg === undefined || isNaN(deg)) return '';
        const dirs = ['북', '북동', '동', '남동', '남', '남서', '서', '북서'];
        const idx = Math.round((((deg % 360) + 360) % 360) / 45) % 8;
        return dirs[idx];
    }

    function decodeWmoWeatherCode(code) {
        const c = Number(code);
        if (c === 0) return { icon: '☀️', text: '맑음' };
        if (c === 1) return { icon: '🌤️', text: '대체로 맑음' };
        if (c === 2) return { icon: '⛅', text: '구름조금' };
        if (c === 3) return { icon: '☁️', text: '흐림' };
        if (c === 45 || c === 48) return { icon: '🌫️', text: '안개' };
        if ([51, 53, 55, 56, 57].includes(c)) return { icon: '🌦️', text: '이슬비' };
        if ([61, 63, 65, 66, 67, 80, 81, 82].includes(c)) return { icon: '🌧️', text: '비' };
        if ([71, 73, 75, 77, 85, 86].includes(c)) return { icon: '❄️', text: '눈' };
        if ([95, 96, 99].includes(c)) return { icon: '⛈️', text: '뇌우' };
        return { icon: '🌤️', text: '보통' };
    }

    function formatWindStatusWithSpeed(windLevel, weatherObj, compact = false) {
        const lvl = windLevel || '없음';
        const icon = lvl === '없음' ? '🍃' : (lvl === '약함' ? '🌬️' : (lvl === '강함' ? '🌪️' : '💨'));
        if (weatherObj && typeof weatherObj.windSpeedMs === 'number' && !isNaN(weatherObj.windSpeedMs)) {
            const spd = weatherObj.windSpeedMs.toFixed(1);
            const comp = weatherObj.windCompass ? (compact ? `·${weatherObj.windCompass}` : ` · ${weatherObj.windCompass}풍`) : '';
            return compact ? `${icon}${lvl}(${spd}m/s${comp})` : `${icon} ${lvl} (${spd}m/s${comp})`;
        }
        return compact ? `${icon}${lvl}` : `${icon} ${lvl}`;
    }

    window.updateRoundWindBadge = function() {
        const badgeEl = document.getElementById('round-wind-speed-badge');
        const windSel = document.getElementById('round-wind');
        if (!badgeEl || !windSel) return;
        const curLvl = windSel.value || '없음';
        const w = window.currentRoundWeather;
        if (w && typeof w.windSpeedMs === 'number' && !isNaN(w.windSpeedMs)) {
            const compTxt = w.windCompass ? `·${w.windCompass}` : '';
            badgeEl.innerText = `${curLvl} (${w.windSpeedMs.toFixed(1)}m/s${compTxt})`;
            badgeEl.className = 'text-[9.5px] font-black text-sky-700 truncate';
        } else {
            badgeEl.innerText = `현재: ${curLvl}`;
            badgeEl.className = 'text-[9.5px] font-bold text-slate-400 truncate';
        }
        renderRoundWeatherSummaryBox();
    };

    function renderRoundWeatherSummaryBox(customMsgHtml = null) {
        const sumEl = document.getElementById('round-weather-summary');
        if (!sumEl) return;
        if (customMsgHtml !== null) {
            sumEl.innerHTML = customMsgHtml;
            return;
        }
        const w = window.currentRoundWeather;
        const curWindLvl = document.getElementById('round-wind') ? document.getElementById('round-wind').value : '없음';
        if (!w) {
            sumEl.innerHTML = `<span class="text-sky-700/80">구장·날짜·티오프 시간 기준으로 기온과 풍속을 자동 조회합니다.</span>`;
            return;
        }
        const gustTxt = (typeof w.windGustMs === 'number' && w.windGustMs >= w.windSpeedMs + 2.0) ? ` · 돌풍 ${w.windGustMs.toFixed(1)}m/s` : '';
        const halfTxt = (typeof w.frontWindMs === 'number' && typeof w.backWindMs === 'number')
            ? `전반 ${w.frontWindMs.toFixed(1)}m/s(${w.frontCompass || '-'}) → 후반 ${w.backWindMs.toFixed(1)}m/s(${w.backCompass || '-'})`
            : '';
        const locBadge = w.isExactCoord ? `📍${w.locationLabel}` : `📍${w.locationLabel}`;
        const manualDiffNote = (w.windLevel && curWindLvl !== w.windLevel) ? ` <span class="text-amber-700">(수동: ${curWindLvl})</span>` : '';
        sumEl.innerHTML = `
            <div class="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10.5px] font-black text-slate-800">
                <span>${w.weatherIcon || '🌤️'} ${w.weatherText || ''} ${typeof w.tempC === 'number' ? w.tempC.toFixed(1) + '°C' : ''}</span>
                <span class="text-sky-300">|</span>
                <span class="text-sky-700">${formatWindStatusWithSpeed(curWindLvl, w, false)}${manualDiffNote}</span>
            </div>
            <div class="text-[9px] text-slate-500 font-semibold mt-0.5">${halfTxt}${gustTxt} · ${locBadge}</div>
        `;
    }

    function updateTrackerSummaryWeatherLine() {
        const lineEl = document.getElementById('summary-weather-line');
        if (!lineEl) return;
        const curWindLvl = document.getElementById('round-wind') ? document.getElementById('round-wind').value : '없음';
        const w = window.currentRoundWeather;
        if (w && typeof w.windSpeedMs === 'number') {
            const tempTxt = typeof w.tempC === 'number' ? `${w.weatherIcon || '🌤️'} ${Math.round(w.tempC)}°C · ` : '';
            lineEl.innerText = `${tempTxt}${formatWindStatusWithSpeed(curWindLvl, w, false)}`;
            lineEl.classList.remove('hidden');
        } else if (curWindLvl && curWindLvl !== '없음') {
            lineEl.innerText = formatWindStatusWithSpeed(curWindLvl, null, false);
            lineEl.classList.remove('hidden');
        } else {
            lineEl.classList.add('hidden');
        }
    }

    window.onRoundWeatherSourceChanged = function() {
        // 기존 저장된 라운드 수정 중에는 사용자가 직접 '자동 불러오기'를 누를 때만 덮어씀
        if (currentEditingRoundId && window.currentRoundWeather) return;
        const settingBox = document.getElementById('round-info-setting-box');
        if (!settingBox || settingBox.classList.contains('hidden')) return;
        clearTimeout(window._weatherAutoFetchTimer);
        window._weatherAutoFetchTimer = setTimeout(() => {
            fetchRoundWeatherAuto(false);
        }, 350);
    };

    window.fetchRoundWeatherAuto = async function(isManualClick = false) {
        const dateVal = document.getElementById('round-date') ? document.getElementById('round-date').value : '';
        const timeVal = document.getElementById('round-time') ? (document.getElementById('round-time').value || '07:00') : '07:00';
        const regionVal = document.getElementById('round-region') ? document.getElementById('round-region').value : '경기/인천';
        const courseVal = document.getElementById('round-course-name') ? document.getElementById('round-course-name').value : '';
        const btn = document.getElementById('btn-fetch-weather');

        if (!dateVal) {
            if (isManualClick) renderRoundWeatherSummaryBox('<span class="text-amber-700">⚠️ 라운딩 날짜를 먼저 선택해 주세요.</span>');
            return;
        }

        const coord = resolveCourseCoordinates(regionVal, courseVal);
        const startHour = Math.min(23, Math.max(0, parseInt(timeVal.split(':')[0], 10) || 7));

        const now = new Date();
        const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const [yy, mm, dd] = dateVal.split('-').map(Number);
        const targetMidnight = new Date(yy, mm - 1, dd);
        const diffDays = Math.round((targetMidnight - todayMidnight) / 86400000);

        if (diffDays > 15) {
            if (isManualClick) renderRoundWeatherSummaryBox('<span class="text-amber-700">⚠️ 16일 이후 미래 날짜는 기상 예보가 아직 제공되지 않습니다.</span>');
            return;
        }

        if (btn) {
            btn.disabled = true;
            btn.innerText = '⏳ 조회중...';
        }
        renderRoundWeatherSummaryBox('<span class="text-sky-700">⏳ 기상 데이터(기온·풍속·풍향)를 불러오는 중...</span>');

        const params = `latitude=${coord.lat.toFixed(4)}&longitude=${coord.lng.toFixed(4)}&start_date=${dateVal}&end_date=${dateVal}&hourly=temperature_2m,weather_code,wind_speed_10m,wind_direction_10m,wind_gusts_10m&wind_speed_unit=ms&timezone=Asia%2FSeoul`;
        const forecastUrl = `https://api.open-meteo.com/v1/forecast?${params}`;
        const archiveUrl = `https://archive-api.open-meteo.com/v1/archive?${params}`;
        const primaryUrl = (diffDays < -5) ? archiveUrl : forecastUrl;
        const fallbackUrl = (diffDays < -5) ? forecastUrl : archiveUrl;

        const fetchJson = async (url) => {
            const resp = await fetch(url);
            if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
            const data = await resp.json();
            if (!data || !data.hourly || !Array.isArray(data.hourly.wind_speed_10m) || data.hourly.wind_speed_10m.length === 0) {
                throw new Error('시간별 기상 데이터 없음');
            }
            return data;
        };

        try {
            let data = null;
            try {
                data = await fetchJson(primaryUrl);
            } catch (err1) {
                if (diffDays <= 0) {
                    data = await fetchJson(fallbackUrl);
                } else {
                    throw err1;
                }
            }

            const h = data.hourly;
            const maxIdx = h.wind_speed_10m.length - 1;
            const idxStart = Math.min(startHour, maxIdx);
            const idxEnd = Math.min(startHour + 3, maxIdx);
            const idxBack = Math.min(startHour + 2, maxIdx);

            // 티오프 기준 4시간(전·후반 평균) 풍속 및 기온 산출
            let spdSum = 0, spdCnt = 0, tempSum = 0, tempCnt = 0, maxGust = 0;
            let sinSum = 0, cosSum = 0, dirCnt = 0;
            for (let i = idxStart; i <= idxEnd; i++) {
                const ws = h.wind_speed_10m[i];
                const tp = h.temperature_2m ? h.temperature_2m[i] : null;
                const gs = h.wind_gusts_10m ? h.wind_gusts_10m[i] : null;
                const wd = h.wind_direction_10m ? h.wind_direction_10m[i] : null;
                if (typeof ws === 'number' && !isNaN(ws)) { spdSum += ws; spdCnt++; }
                if (typeof tp === 'number' && !isNaN(tp)) { tempSum += tp; tempCnt++; }
                if (typeof gs === 'number' && !isNaN(gs) && gs > maxGust) maxGust = gs;
                if (typeof wd === 'number' && !isNaN(wd)) {
                    const rad = (wd * Math.PI) / 180;
                    sinSum += Math.sin(rad);
                    cosSum += Math.cos(rad);
                    dirCnt++;
                }
            }

            if (spdCnt === 0) throw new Error('풍속 값이 비어 있습니다');

            const avgSpd = Math.round((spdSum / spdCnt) * 10) / 10;
            const avgTemp = tempCnt > 0 ? Math.round((tempSum / tempCnt) * 10) / 10 : null;
            const avgDeg = dirCnt > 0 ? Math.round(((Math.atan2(sinSum, cosSum) * 180) / Math.PI + 360) % 360) : null;
            const frontSpd = typeof h.wind_speed_10m[idxStart] === 'number' ? Math.round(h.wind_speed_10m[idxStart] * 10) / 10 : avgSpd;
            const backSpd = typeof h.wind_speed_10m[idxBack] === 'number' ? Math.round(h.wind_speed_10m[idxBack] * 10) / 10 : avgSpd;
            const frontCompass = formatWindCompassKo(h.wind_direction_10m ? h.wind_direction_10m[idxStart] : avgDeg);
            const backCompass = formatWindCompassKo(h.wind_direction_10m ? h.wind_direction_10m[idxBack] : avgDeg);
            const avgCompass = formatWindCompassKo(avgDeg);

            const wCode = h.weather_code ? h.weather_code[idxStart] : 0;
            const wDecoded = decodeWmoWeatherCode(wCode);
            const windLevel = classifyWindStrengthFromMs(avgSpd);

            window.currentRoundWeather = {
                source: 'open-meteo',
                locationLabel: coord.label,
                isExactCoord: coord.exact,
                tempC: avgTemp,
                weatherCode: wCode,
                weatherIcon: wDecoded.icon,
                weatherText: wDecoded.text,
                windSpeedMs: avgSpd,
                windGustMs: maxGust > 0 ? Math.round(maxGust * 10) / 10 : null,
                windDeg: avgDeg,
                windCompass: avgCompass,
                windLevel: windLevel,
                frontWindMs: frontSpd,
                frontCompass: frontCompass,
                backWindMs: backSpd,
                backCompass: backCompass,
                fetchedAt: new Date().toISOString()
            };

            const windSel = document.getElementById('round-wind');
            if (windSel) windSel.value = windLevel;

            // 실제 기온 기반으로 동계/단단그린 계절 조건도 스마트 보정
            const seasonSel = document.getElementById('round-season-cond');
            if (seasonSel && typeof avgTemp === 'number') {
                if (avgTemp <= 5.0) seasonSel.value = 'winter';
                else if (avgTemp <= 11.0) seasonSel.value = 'firm';
                else seasonSel.value = inferSeasonCondFromDate(dateVal);
            }

            updateRoundWindBadge();
            updateTrackerSummaryWeatherLine();
        } catch (err) {
            if (isManualClick) {
                renderRoundWeatherSummaryBox(`<span class="text-amber-700">⚠️ 날씨 자동 조회 실패 (${err.message || '네트워크 확인 필요'}) — 아래 바람 세기를 직접 선택해 주세요.</span>`);
            } else {
                renderRoundWeatherSummaryBox(`<span class="text-slate-500">오프라인이거나 자동 조회가 지연되었습니다. 필요 시 우측 '자동 불러오기'를 눌러주세요.</span>`);
            }
        } finally {
            if (btn) {
                btn.disabled = false;
                btn.innerText = '🔄 자동 불러오기';
            }
        }
    };

    // 코스 DB에서 해당 라운드의 홀별 그린 난이도 폴백 조회

    // =========================================================================
    // 📍 원버튼 GPS 샷 비거리 자동 측정 (출발 → 도착 직선거리 계산 후 남은거리 자동 환산)
    // =========================================================================
    window.shotGpsState = {
        active: false,
        watchId: null,
        startLat: null,
        startLng: null,
        lastLat: null,
        lastLng: null,
        lastDistM: 0,
        accuracy: null,
        hole: null
    };

    function calcGpsDistanceMeters(lat1, lon1, lat2, lon2) {
        const R = 6371000;
        const toRad = (deg) => (deg * Math.PI) / 180;
        const dLat = toRad(lat2 - lat1);
        const dLon = toRad(lon2 - lon1);
        const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
                  Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
                  Math.sin(dLon / 2) * Math.sin(dLon / 2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return R * c;
    }

    window.toggleLiveScoreboard = function(forceExpand = null) {
        const body = document.getElementById('live-scoreboard-body');
        const btn = document.getElementById('btn-toggle-live-scoreboard');
        const hint = document.getElementById('live-scoreboard-hint');
        if (!body || !btn) return;
        const willCollapse = (forceExpand === true) ? false : (forceExpand === false ? true : !body.classList.contains('hidden'));
        if (willCollapse) {
            body.classList.add('hidden');
            btn.innerText = '펼치기 ▾';
            if (hint) hint.classList.add('hidden');
        } else {
            body.classList.remove('hidden');
            btn.innerText = '접기 ▴';
            if (hint) hint.classList.remove('hidden');
        }
    };

    function updateShotGpsButtonUI(mode, distM = 0) {
        const btn = document.getElementById('btn-gps-shot-measure');
        const cancelBtn = document.getElementById('btn-gps-shot-cancel');
        if (!btn) return;
        if (mode === 'loading') {
            btn.disabled = true;
            btn.innerHTML = '<span class="text-[11px] font-black">⏳ GPS 수신중...</span><span class="text-[8.5px] font-semibold text-amber-600 mt-0.5">위성 좌표 확인 중</span>';
            btn.className = 'flex-1 min-w-0 py-2 px-2 bg-amber-50 text-amber-800 border border-amber-300 rounded-xl shadow-sm transition-all flex flex-col items-center justify-center leading-tight';
            if (cancelBtn) cancelBtn.classList.add('hidden');
        } else if (mode === 'tracking') {
            btn.disabled = false;
            btn.innerHTML = `<span class="text-[11px] font-black">🔴 공 도착 (${Math.round(distM)}m)</span><span class="text-[8.5px] font-semibold text-rose-100 mt-0.5">터치하여 비거리 기록</span>`;
            btn.className = 'flex-1 min-w-0 py-2 px-2 bg-rose-600 hover:bg-rose-700 active:scale-[0.98] text-white border border-rose-700 rounded-xl shadow-sm transition-all flex flex-col items-center justify-center leading-tight';
            if (cancelBtn) cancelBtn.classList.remove('hidden');
        } else {
            btn.disabled = false;
            btn.innerHTML = '<span class="text-[11px] font-black">📍 GPS 샷 측정</span><span class="text-[8.5px] font-semibold text-emerald-600 mt-0.5">샷 직후 시작 → 공 앞 종료</span>';
            btn.className = 'flex-1 min-w-0 py-2 px-2 bg-emerald-50 hover:bg-emerald-100 active:scale-[0.98] text-emerald-800 border border-emerald-200 rounded-xl shadow-sm transition-all flex flex-col items-center justify-center leading-tight';
            if (cancelBtn) cancelBtn.classList.add('hidden');
        }
    }

    window.cancelShotGpsMeasure = function() {
        if (window.shotGpsState.watchId !== null && navigator.geolocation) {
            navigator.geolocation.clearWatch(window.shotGpsState.watchId);
        }
        window.shotGpsState = { active: false, watchId: null, startLat: null, startLng: null, lastLat: null, lastLng: null, lastDistM: 0, accuracy: null, hole: null };
        updateShotGpsButtonUI('idle');
    };

    window.toggleShotGpsMeasure = function() {
        if (!navigator.geolocation) {
            return alert('이 기기/브라우저에서는 GPS 위치 기능을 지원하지 않습니다.');
        }

        if (!window.shotGpsState.active) {
            updateShotGpsButtonUI('loading');
            navigator.geolocation.getCurrentPosition(
                (pos) => {
                    const { latitude, longitude, accuracy } = pos.coords;
                    window.shotGpsState.active = true;
                    window.shotGpsState.startLat = latitude;
                    window.shotGpsState.startLng = longitude;
                    window.shotGpsState.lastLat = latitude;
                    window.shotGpsState.lastLng = longitude;
                    window.shotGpsState.lastDistM = 0;
                    window.shotGpsState.accuracy = accuracy;
                    window.shotGpsState.hole = currentHole;
                    updateShotGpsButtonUI('tracking', 0);

                    window.shotGpsState.watchId = navigator.geolocation.watchPosition(
                        (wPos) => {
                            if (!window.shotGpsState.active) return;
                            const { latitude: lat2, longitude: lng2, accuracy: acc2 } = wPos.coords;
                            window.shotGpsState.lastLat = lat2;
                            window.shotGpsState.lastLng = lng2;
                            window.shotGpsState.accuracy = acc2;
                            const d = calcGpsDistanceMeters(window.shotGpsState.startLat, window.shotGpsState.startLng, lat2, lng2);
                            window.shotGpsState.lastDistM = d;
                            updateShotGpsButtonUI('tracking', d);
                        },
                        () => {},
                        { enableHighAccuracy: true, maximumAge: 2000, timeout: 15000 }
                    );
                },
                (err) => {
                    updateShotGpsButtonUI('idle');
                    let msg = 'GPS 위치를 가져오지 못했습니다.';
                    if (err && err.code === 1) {
                        msg = '위치 권한이 거부되었거나 보안 연결(HTTPS)이 아닙니다.\n스마트폰에서 로컬 HTML 파일로 열면 GPS가 차단될 수 있으니, HTTPS 주소(예: GitHub Pages)에서 열어주세요.';
                    } else if (err && err.code === 3) {
                        msg = 'GPS 신호 수신 시간이 초과되었습니다. 실외에서 다시 시도해 주세요.';
                    }
                    alert(msg);
                },
                { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
            );
            return;
        }

        // 측정 종료(도착) → 최종 좌표 확인 후 다음 샷 남은거리 자동 환산
        const startLat = window.shotGpsState.startLat;
        const startLng = window.shotGpsState.startLng;
        const fallbackDist = window.shotGpsState.lastDistM || 0;

        const finishWithTraveled = (traveledRaw) => {
            const traveledM = Math.max(0, Math.round(traveledRaw));
            cancelShotGpsMeasure();

            const shots = window.currentRoundHoleShots[currentHole] || [];
            let prevDist = parseFloat(document.getElementById('hole-distance')?.value) || holeDistanceCache[currentHole] || 340;
            let prevShotIdx = -1;
            for (let i = shots.length - 1; i >= 0; i--) {
                const s = shots[i];
                if (s && !s.isMulligan && !isPenalty(s.club) && !isSpecialTee(s.club) && !isHoleIn(s.club) && !isConcede(s.club) && parseFloat(s.distance) > 0) {
                    prevDist = parseFloat(s.distance);
                    prevShotIdx = i;
                    break;
                }
            }
            // 직전 샷에 GPS 직선 비거리(gpsDistance)를 분리 저장 (이후 다음 샷 남은거리를 거리측정기로 수정해도 보존됨)
            if (prevShotIdx !== -1 && traveledM > 0) {
                shots[prevShotIdx].gpsDistance = traveledM;
                saveCurrentHoleDataSilent();
                updateHoleView();
            }
            const remainingDist = Math.max(1, Math.round((prevDist - traveledM) * 10) / 10);
            openShotModal(-1, remainingDist, traveledM);
        };

        updateShotGpsButtonUI('loading');
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                const d = calcGpsDistanceMeters(startLat, startLng, pos.coords.latitude, pos.coords.longitude);
                finishWithTraveled(d);
            },
            () => {
                finishWithTraveled(fallbackDist);
            },
            { enableHighAccuracy: true, timeout: 4000, maximumAge: 2000 }
        );
    };


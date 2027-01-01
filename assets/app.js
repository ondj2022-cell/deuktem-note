/* ==========================================================================
   득템노트 (Deuktem Note) — 메인 앱
   - data/events.json 로드 → 히어로 통계 / 오늘 줍기 좋은 3개 / 카드 그리드
   - 뷰 3종: 이벤트 목록 · 내 응모 노트 · 발표 타임라인
   - 필터: 카테고리 · 소요시간 · 로그인 불필요 · 마감 숨기기 / 검색 / 정렬(당첨자 많은 순 등)
   - 응모 트래커: 관심 / 응모 완료 / 당첨 확인 대기 → localStorage 저장
   - 상세 모달, 공유·링크 복사, config.js 기반 AdSense · 쿠팡 파트너스 · GA4
   ========================================================================== */
(function () {
  'use strict';

  var CFG = window.DEUKTEM_CONFIG || {};
  var DN = window.DN || { toast: function () {}, copyText: function () { return Promise.resolve(); }, ensureAdsense: function () { return false; } };

  var BANNER_AD_EVERY = 8; // 카드 8개마다 인피드 광고 1개
  var COUPANG_INFEED_EVERY = 12; // 쿠팡 파트너스 인피드: 카드 12개마다 1개
  var COUPANG_INFEED_MAX = 3; // 한 화면 최대 3개
  var APP_KEY = CFG.APPLICATIONS_STORAGE_KEY || 'deuktemNote.applications.v1';
  var HIDE_KEY = CFG.HIDE_ENDED_STORAGE_KEY || 'deuktemNote.hideEnded.v1';

  var STATUS_META = {
    applied: { label: '응모 완료', short: '응모 완료', emoji: '✅', cls: 'st-applied' },
    waiting: { label: '당첨 확인 대기', short: '발표 대기', emoji: '⏳', cls: 'st-waiting' },
    interested: { label: '관심', short: '관심', emoji: '⭐', cls: 'st-interested' }
  };
  var STATUS_ORDER = ['interested', 'applied', 'waiting'];

  /* ---------- 상태 ---------- */
  var state = {
    data: null,
    events: [],
    catById: {},
    timeFilters: [],
    view: 'list',            // 'list' | 'mine' | 'timeline'
    q: '',
    category: 'all',
    time: 'all',
    onlyNoLogin: false,
    hideEnded: true,
    onlyNewToday: false,
    sort: 'deadline',        // deadline | winners | fast | latest
    applications: {},
    modalId: null,
    lastFocused: null
  };

  /* ---------- 유틸 ---------- */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function startOfDay(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
  function parseDate(iso) {
    if (!iso) return null;
    var d = new Date(iso);
    return isNaN(d.getTime()) ? null : d;
  }
  function fmtDate(iso) {
    var d = parseDate(iso);
    if (!d) return '';
    return d.getFullYear() + '.' + pad(d.getMonth() + 1) + '.' + pad(d.getDate());
  }
  function fmtDateTime(iso) {
    var d = parseDate(iso);
    if (!d) return '';
    return fmtDate(iso) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function weekdayKo(d) { return ['일', '월', '화', '수', '목', '금', '토'][d.getDay()]; }
  function dayDiffFromToday(dateOrIso) {
    var d = typeof dateOrIso === 'string' ? parseDate(dateOrIso) : dateOrIso;
    if (!d) return null;
    var a = startOfDay(d), b = startOfDay(new Date());
    return Math.round((a.getTime() - b.getTime()) / 86400000);
  }
  function isEnded(ev) {
    var d = parseDate(ev.deadline);
    return !d || d.getTime() < Date.now();
  }
  function kstDateKey(d) {
    try {
      return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
    } catch (e) {
      var k = new Date(d.getTime() + 9 * 3600000);
      return k.getUTCFullYear() + '-' + pad(k.getUTCMonth() + 1) + '-' + pad(k.getUTCDate());
    }
  }
  function isAddedToday(ev) {
    if (!ev.addedAt) return false;
    var d = parseDate(ev.addedAt);
    if (!d) return false;
    // 날짜만 있는 값(YYYY-MM-DD)은 그 날짜 자체를 KST 날짜로 본다
    if (/^\d{4}-\d{2}-\d{2}$/.test(String(ev.addedAt).trim())) {
      return String(ev.addedAt).trim() === kstDateKey(new Date());
    }
    return kstDateKey(d) === kstDateKey(new Date());
  }
  function isTodayDeadline(ev) {
    var d = parseDate(ev.deadline);
    if (!d) return false;
    return d.getTime() >= Date.now() && dayDiffFromToday(d) === 0;
  }
  function ddayInfo(ev) {
    var d = parseDate(ev.deadline);
    if (!d) return { ended: true, text: '마감됨', cls: 'is-ended' };
    if (d.getTime() < Date.now()) return { ended: true, text: '마감됨', cls: 'is-ended' };
    var diff = dayDiffFromToday(d);
    if (diff <= 0) return { ended: false, text: '오늘 마감', cls: 'is-today' };
    if (diff === 1) return { ended: false, text: 'D-1', cls: 'is-urgent' };
    if (diff === 2) return { ended: false, text: 'D-2', cls: 'is-urgent' };
    return { ended: false, text: 'D-' + diff, cls: diff <= 5 ? 'is-soon' : 'is-normal' };
  }
  function announceInfo(ev) {
    if (ev.announceDate) {
      var diff = dayDiffFromToday(ev.announceDate);
      var d = parseDate(ev.announceDate);
      var label = d ? (d.getMonth() + 1) + '월 ' + d.getDate() + '일' : ev.announceDate;
      if (diff < 0) return { text: label + ' 발표', rel: '지난 발표', past: true };
      if (diff === 0) return { text: label + ' 발표', rel: '오늘 발표', past: false };
      return { text: label + ' 발표', rel: 'D-' + diff, past: false };
    }
    return { text: ev.announceNote || '발표일 미정', rel: '', past: false };
  }
  function track(name, params) {
    if (typeof window.gtag === 'function' && CFG.GA4_MEASUREMENT_ID) window.gtag('event', name, params || {});
  }
  function safeGet(key, fallback) {
    try { var v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch (e) { return fallback; }
  }
  function safeSet(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* storage blocked */ }
  }
  function categoryOf(ev) { return state.catById[ev.category] || { label: ev.category, emoji: '🎁' }; }
  function winnerText(ev) {
    if (ev.drawType === '전원증정') return '참여자 전원';
    if (typeof ev.winnerCount === 'number') return ev.winnerCount.toLocaleString('ko-KR') + '명';
    return '인원 미표기';
  }
  function prizeMeta(ev) {
    if (ev.drawType === '전원증정') return '참여자 전원';
    if (typeof ev.winnerCount === 'number') return ev.winnerCount.toLocaleString('ko-KR') + '명 · ' + ev.drawType;
    if (ev.drawType === '공모') return '공모 · 인원 미표기';
    return '추첨 · 인원 미표기';
  }
  function catUrl(u) { return String(u || ''); }

  /* ---------- 아이콘 ---------- */
  var I = {
    share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="19" r="2.6"/><path d="m8.4 13.4 7.2 4.2M15.6 6.4 8.4 10.6"/></svg>',
    arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7M9 7h8v8"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/></svg>',
    clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
    gift: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="9" width="16" height="11" rx="2"/><path d="M4 13h16M12 9v11M12 9c-1.6-3.6-6-3.4-6-1 0 1.2 1.6 1.6 6 1Zm0 0c1.6-3.6 6-3.4 6-1 0 1.2-1.6 1.6-6 1Z"/></svg>'
  };

  /* ---------- 배지 ---------- */
  function badgesFor(ev) {
    var out = [];
    if (isAddedToday(ev)) out.push({ text: 'NEW 오늘 추가', cls: 'b-new' });
    if (ev.drawType === '전원증정') out.push({ text: '전원증정', cls: 'b-green' });
    else if (typeof ev.winnerCount === 'number' && ev.winnerCount >= 300) out.push({ text: '고확률 300명+', cls: 'b-green' });
    else if (typeof ev.winnerCount === 'number' && ev.winnerCount >= 100) out.push({ text: '확률 UP 100명+', cls: 'b-mint' });
    if (ev.minutes <= 1) out.push({ text: '1분 컷', cls: 'b-amber' });
    if (ev.drawType === '공모') out.push({ text: '공모', cls: 'b-violet' });
    if (ev.hint) out.push({ text: '정답 힌트', cls: 'b-sky' });
    if (ev.loginRequired === false) out.push({ text: '로그인 불필요', cls: 'b-plain' });
    if (ev.addressRequired) out.push({ text: '주소 필요 주의', cls: 'b-red' });
    if (isEnded(ev)) out.push({ text: '마감됨', cls: 'b-gray' });
    return out;
  }
  function badgesHtml(ev) {
    return badgesFor(ev).map(function (b) {
      return '<span class="badge ' + b.cls + '">' + esc(b.text) + '</span>';
    }).join('');
  }

  /* ---------- 저장소: 응모 상태 ---------- */
  function loadApplications() {
    var raw = safeGet(APP_KEY, {});
    var out = {};
    if (raw && typeof raw === 'object') {
      Object.keys(raw).forEach(function (id) {
        var v = raw[id];
        var st = v && typeof v === 'object' ? v.status : v;
        if (STATUS_META[st]) out[id] = { status: st, ts: (v && v.ts) || null };
      });
    }
    state.applications = out;
  }
  function saveApplications() { safeSet(APP_KEY, state.applications); }
  function statusOf(id) { return state.applications[id] ? state.applications[id].status : null; }
  function setStatus(id, status) {
    if (!STATUS_META[status]) return;
    if (statusOf(id) === status) {
      delete state.applications[id];
      DN.toast('표시를 해제했어요.');
      track('status_clear', { event_id: id });
    } else {
      state.applications[id] = { status: status, ts: new Date().toISOString() };
      var msg = status === 'applied' ? '응모 완료! 내 응모 노트에 담았어요.'
        : status === 'waiting' ? '당첨 확인 대기로 표시했어요. 발표일을 챙겨 볼게요.'
        : '관심 목록에 담았어요.';
      DN.toast(msg);
      track('status_set', { event_id: id, status: status });
    }
    saveApplications();
    renderAll();
  }
  function countByStatus() {
    var c = { applied: 0, waiting: 0, interested: 0, total: 0 };
    Object.keys(state.applications).forEach(function (id) {
      var st = state.applications[id].status;
      if (st === 'applied') { c.applied++; c.total++; }
      else if (st === 'waiting') { c.waiting++; c.total++; }
      else if (st === 'interested') c.interested++;
    });
    return c;
  }

  /* ---------- 필터 · 정렬 ---------- */
  function matchesQuery(ev, q) {
    if (!q) return true;
    var t = q.toLowerCase();
    var cat = categoryOf(ev).label;
    return [ev.title, ev.org, ev.prize, ev.summary, cat, ev.hint || '', ev.announceNote || '']
      .join(' ').toLowerCase().indexOf(t) !== -1;
  }
  function matchesTime(ev, time) {
    if (time === 'all') return true;
    if (time === 't1') return ev.minutes <= 1;
    if (time === 't3') return ev.minutes === 3;
    if (time === 't5') return ev.minutes >= 5;
    return true;
  }
  function filteredEvents() {
    return state.events.filter(function (ev) {
      if (state.category !== 'all' && ev.category !== state.category) return false;
      if (!matchesTime(ev, state.time)) return false;
      if (state.onlyNoLogin && ev.loginRequired) return false;
      if (state.hideEnded && isEnded(ev)) return false;
      if (state.onlyNewToday && !isAddedToday(ev)) return false;
      if (!matchesQuery(ev, state.q)) return false;
      return true;
    });
  }
  function sortEvents(list) {
    var arr = list.slice();
    var byDeadline = function (a, b) {
      var ea = isEnded(a), eb = isEnded(b);
      if (ea !== eb) return ea ? 1 : -1;               // 진행 중 먼저, 마감은 뒤로
      var da = parseDate(a.deadline).getTime(), db = parseDate(b.deadline).getTime();
      return ea ? db - da : da - db;                   // 마감 후는 최근 마감 순
    };
    if (state.sort === 'deadline') arr.sort(byDeadline);
    else if (state.sort === 'winners') {
      arr.sort(function (a, b) {
        var wa = a.drawType === '전원증정' ? 999999 : (typeof a.winnerCount === 'number' ? a.winnerCount : -1);
        var wb = b.drawType === '전원증정' ? 999999 : (typeof b.winnerCount === 'number' ? b.winnerCount : -1);
        if (wa !== wb) return wb - wa;
        return byDeadline(a, b);
      });
    } else if (state.sort === 'fast') {
      arr.sort(function (a, b) {
        if (a.minutes !== b.minutes) return a.minutes - b.minutes;
        return byDeadline(a, b);
      });
    } else if (state.sort === 'latest') {
      arr.sort(function (a, b) {
        var la = a.addedAt || '', lb = b.addedAt || '';
        if (la !== lb) return lb < la ? -1 : 1;
        return byDeadline(a, b);
      });
    }
    return arr;
  }
  function hasActiveFilters() {
    return state.q !== '' || state.category !== 'all' || state.time !== 'all' || state.onlyNoLogin || !state.hideEnded || state.onlyNewToday;
  }

  /* ---------- 광고 슬롯 (미설정 시 박스 자체를 렌더링하지 않음) ---------- */
  function adConfigured(key) {
    var slot = CFG.ADSENSE_SLOTS && CFG.ADSENSE_SLOTS[key];
    return !!(CFG.ADSENSE_CLIENT_ID && slot);
  }
  function mountAdSlot(el) {
    if (!el) return;
    var key = el.getAttribute('data-ad-slot');
    var slot = CFG.ADSENSE_SLOTS && CFG.ADSENSE_SLOTS[key];
    if (adConfigured(key)) {
      DN.ensureAdsense();
      el.hidden = false;
      el.classList.add('is-live');
      el.innerHTML = '<ins class="adsbygoogle" style="display:block" data-ad-client="' + esc(CFG.ADSENSE_CLIENT_ID) +
        '" data-ad-slot="' + esc(slot) + '" data-ad-format="auto" data-full-width-responsive="true"></ins>';
      try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (e) { /* noop */ }
    } else {
      el.remove();
    }
  }
  function adSlotHtml(key) {
    if (!adConfigured(key)) return '';
    return '<div class="ad-slot" data-ad-slot="' + key + '" aria-label="광고"></div>';
  }

  /* ---------- 제휴(쿠팡 파트너스) ---------- */
  function affiliateHref(item) {
    var map = CFG.AFFILIATE_URL_MAP || {};
    if (map[item.id]) return { url: map[item.id], sponsored: true };
    if (item.productKey && CFG.COUPANG_PARTNERS_TAG && CFG.COUPANG_DEEPLINK_TEMPLATE) {
      return {
        url: CFG.COUPANG_DEEPLINK_TEMPLATE.replace('{tag}', encodeURIComponent(CFG.COUPANG_PARTNERS_TAG)).replace('{productKey}', encodeURIComponent(item.productKey)),
        sponsored: true
      };
    }
    if (item.query && CFG.COUPANG_SEARCH_TEMPLATE) {
      // lptag 가 붙은 검색 링크도 파트너스 제휴 링크다.
      var sponsored = !!(CFG.COUPANG_PARTNERS_ENABLED && CFG.COUPANG_PARTNERS_TAG &&
        CFG.COUPANG_SEARCH_TEMPLATE.indexOf('lptag=') !== -1);
      return {
        url: CFG.COUPANG_SEARCH_TEMPLATE
          .replace('{query}', encodeURIComponent(item.query))
          .replace('{tag}', encodeURIComponent(CFG.COUPANG_PARTNERS_TAG || '')),
        sponsored: sponsored
      };
    }
    return null;
  }
  function affiliateBoxHtml() {
    if (!CFG.COUPANG_PARTNERS_ENABLED) return '';
    var items = Array.isArray(CFG.AFFILIATE_ITEMS) ? CFG.AFFILIATE_ITEMS : [];
    if (!items.length) return '';
    var cards = items.map(function (it) {
      var link = affiliateHref(it);
      if (!link) return '';
      var rel = link.sponsored ? 'noopener noreferrer sponsored' : 'noopener noreferrer';
      return '<a class="aff-card" href="' + esc(link.url) + '" target="_blank" rel="' + rel + '" data-affiliate="' + esc(it.id) + '">' +
        '<span class="aff-emoji" aria-hidden="true">' + esc(it.emoji || '🛍️') + '</span>' +
        '<span class="aff-body"><span class="aff-title">' + esc(it.title) + '</span>' +
        '<span class="aff-desc">' + esc(it.desc || '') + '</span></span>' +
        '<span class="aff-go" aria-hidden="true">' + I.arrow + '</span></a>';
    }).join('');
    if (!cards) return '';
    return '<section class="aff-box" aria-label="광고 · 추천 상품">' +
      '<div class="aff-head"><h4>응모 준비하며 함께 보기</h4><span class="ad-tag">광고</span></div>' +
      '<div class="aff-grid">' + cards + '</div>' +
      '<p class="aff-disclosure partners-disclosure">' + esc(CFG.COUPANG_DISCLOSURE_TEXT || '이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.') + '</p>' +
      '</section>';
  }

  // 목록 인피드 광고 자리: 카드 12개마다 1개, 최대 3개, 마지막 카드 뒤에는 넣지 않는다.
  function coupangInfeedSlot(idx, total) {
    var n = idx + 1;
    if (n % COUPANG_INFEED_EVERY !== 0 || idx >= total - 1) return -1;
    var slot = n / COUPANG_INFEED_EVERY - 1;
    return slot < COUPANG_INFEED_MAX ? slot : -1;
  }
  function affiliateInfeedHtml(slot) {
    if (!CFG.COUPANG_PARTNERS_ENABLED || !CFG.COUPANG_PARTNERS_TAG) return '';
    var pool = Array.isArray(CFG.COUPANG_INFEED_ITEMS) && CFG.COUPANG_INFEED_ITEMS.length
      ? CFG.COUPANG_INFEED_ITEMS : (CFG.AFFILIATE_ITEMS || []);
    if (!pool.length) return '';
    var start = ((slot % pool.length) + pool.length) % pool.length;
    var picked = [];
    for (var k = 0; k < Math.min(3, pool.length); k++) picked.push(pool[(start + k) % pool.length]);
    var cards = picked.map(function (it) {
      var link = affiliateHref(it);
      if (!link) return '';
      var rel = link.sponsored ? 'noopener noreferrer sponsored' : 'noopener noreferrer';
      return '<a class="aff-card" href="' + esc(link.url) + '" target="_blank" rel="' + rel + '" data-affiliate="' + esc(it.id) + '">' +
        '<span class="aff-emoji" aria-hidden="true">' + esc(it.emoji || '🛍️') + '</span>' +
        '<span class="aff-body"><span class="aff-title">' + esc(it.title) + '</span></span>' +
        '<span class="aff-go" aria-hidden="true">' + I.arrow + '</span></a>';
    }).join('');
    if (!cards) return '';
    return '<aside class="aff-box aff-infeed" aria-label="광고 · 쿠팡 파트너스 추천 상품">' +
      '<div class="aff-head"><h4>응모 준비물도 함께 보기</h4><span class="ad-tag">광고</span></div>' +
      '<div class="aff-grid">' + cards + '</div>' +
      '<p class="aff-disclosure partners-disclosure">' + esc(CFG.COUPANG_DISCLOSURE_TEXT || '이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.') + '</p>' +
      '</aside>';
  }

  /* ---------- 상태 버튼 묶음 ---------- */
  function statusButtonsHtml(ev, compact) {
    var cur = statusOf(ev.id);
    var btns = STATUS_ORDER.map(function (st) {
      var m = STATUS_META[st];
      var label = compact ? m.short : m.label;
      var pressed = cur === st;
      return '<button type="button" class="st-btn ' + m.cls + (pressed ? ' is-on' : '') + '" data-action="set-status" data-id="' + esc(ev.id) + '" data-status="' + st + '" aria-pressed="' + (pressed ? 'true' : 'false') + '" aria-label="' + esc(ev.title) + ' — ' + m.label + '로 표시">' +
        '<span class="st-emoji" aria-hidden="true">' + m.emoji + '</span><span>' + esc(label) + '</span></button>';
    }).join('');
    return '<div class="st-group" role="group" aria-label="응모 상태 표시">' + btns + '</div>';
  }

  /* ---------- 카드 ---------- */
  function cardHtml(ev) {
    var cat = categoryOf(ev);
    var dd = ddayInfo(ev);
    var ann = announceInfo(ev);
    var ended = isEnded(ev);
    var cur = statusOf(ev.id);
    return '<article class="card' + (ended ? ' is-ended' : '') + '" data-id="' + esc(ev.id) + '" data-category="' + esc(ev.category) + '">' +
      '<div class="card-top">' +
        '<span class="cat-tile cat-' + esc(ev.category) + '" aria-hidden="true">' + esc(cat.emoji) + '</span>' +
        '<span class="card-org">' + esc(ev.org) + '</span>' +
        '<span class="dday ' + dd.cls + '">' + esc(dd.text) + '</span>' +
      '</div>' +
      '<h3 class="card-title"><button type="button" class="title-btn" data-action="open" data-id="' + esc(ev.id) + '">' + esc(ev.title) + '</button></h3>' +
      '<p class="card-prize"><span class="prize-ico" aria-hidden="true">' + I.gift + '</span><b>' + esc(ev.prize) + '</b><span class="prize-who">' + esc(prizeMeta(ev)) + '</span></p>' +
      '<div class="card-badges">' + badgesHtml(ev) + '</div>' +
      '<dl class="card-meta">' +
        '<div><dt>마감</dt><dd>' + esc(fmtDateTime(ev.deadline)) + '</dd></div>' +
        '<div><dt>발표</dt><dd>' + esc(ann.text) + (ann.rel ? ' <span class="ann-rel' + (ann.past ? ' is-past' : '') + '">' + esc(ann.rel) + '</span>' : '') + '</dd></div>' +
        '<div><dt>소요</dt><dd>' + (ev.minutes <= 1 ? '1분 컷' : '약 ' + ev.minutes + '분') + '</dd></div>' +
      '</dl>' +
      (cur ? '<p class="my-status-line"><span class="my-status ' + STATUS_META[cur].cls + '">' + STATUS_META[cur].emoji + ' 내 표시: ' + STATUS_META[cur].label + '</span></p>' : '') +
      statusButtonsHtml(ev, true) +
      '<div class="card-actions">' +
        '<button type="button" class="btn btn-ghost btn-sm" data-action="open" data-id="' + esc(ev.id) + '">자세히 보기</button>' +
        '<a class="btn btn-primary btn-sm" href="' + esc(ev.url) + '" target="_blank" rel="noopener noreferrer" data-action="outbound" data-id="' + esc(ev.id) + '">응모하러 가기' + I.arrow + '</a>' +
      '</div>' +
    '</article>';
  }

  function pickCardHtml(ev, rank) {
    var cat = categoryOf(ev);
    var dd = ddayInfo(ev);
    return '<article class="pick-card" data-id="' + esc(ev.id) + '">' +
      '<span class="pick-rank" aria-hidden="true">' + rank + '</span>' +
      '<div class="pick-body">' +
        '<p class="pick-org"><span aria-hidden="true">' + esc(cat.emoji) + '</span> ' + esc(ev.org) + ' <span class="dday ' + dd.cls + '">' + esc(dd.text) + '</span></p>' +
        '<h3 class="pick-title"><button type="button" class="title-btn" data-action="open" data-id="' + esc(ev.id) + '">' + esc(ev.title) + '</button></h3>' +
        '<p class="pick-prize">' + esc(ev.prize) + ' · ' + esc(prizeMeta(ev)) + '</p>' +
        '<div class="card-badges">' + badgesHtml(ev) + '</div>' +
      '</div>' +
      '<a class="btn btn-primary btn-sm pick-go" href="' + esc(ev.url) + '" target="_blank" rel="noopener noreferrer" data-action="outbound" data-id="' + esc(ev.id) + '">응모하기' + I.arrow + '</a>' +
    '</article>';
  }

  /* ---------- 뷰: 이벤트 목록 ---------- */
  function renderList() {
    var grid = $('#cardGrid');
    if (!grid) return;
    var list = sortEvents(filteredEvents());
    var total = state.events.length;
    var activeCount = state.events.filter(function (e) { return !isEnded(e); }).length;
    $('#resultsCount').textContent = state.hideEnded
      ? '조건에 맞는 이벤트 ' + list.length + '개 (진행 중 ' + activeCount + '개 · 전체 ' + total + '개)'
      : '조건에 맞는 이벤트 ' + list.length + '개 (전체 ' + total + '개 · 진행 중 ' + activeCount + '개)';

    var html = '';
    list.forEach(function (ev, i) {
      html += cardHtml(ev);
      var cpSlot = coupangInfeedSlot(i, list.length);
      // 애드센스 인피드와 같은 자리(24번째 등)에서는 겹치지 않게 애드센스를 우선한다.
      if (cpSlot >= 0 && !((i + 1) % BANNER_AD_EVERY === 0 && adConfigured('INFEED'))) {
        html += affiliateInfeedHtml(cpSlot);
      }
      if ((i + 1) % BANNER_AD_EVERY === 0 && (i + 1) < list.length) {
        var infeedAd = adSlotHtml('INFEED');
        if (infeedAd) html += '<div class="grid-ad-wrap">' + infeedAd + '</div>';
      }
    });
    grid.innerHTML = html;

    // 인피드 광고 슬롯 마운트
    $all('.ad-slot[data-ad-slot="INFEED"]', grid).forEach(mountAdSlot);

    var empty = $('#emptyState');
    if (list.length === 0) {
      empty.hidden = false;
      var msg = $('#emptyDesc');
      if (msg) msg.textContent = state.events.length === 0
        ? '이벤트 데이터를 불러오지 못했습니다. 잠시 후 새로고침해 주세요.'
        : '검색어를 바꾸거나 필터를 초기화해 보세요.';
    } else {
      empty.hidden = true;
    }

    var resetBtn = $('#resetFilters');
    if (resetBtn) resetBtn.hidden = !hasActiveFilters();

    renderChips();
    renderStats();
  }

  function renderChips() {
    var catRow = $('#categoryChips');
    if (catRow) {
      var cats = (state.data && state.data.categories) || [{ id: 'all', label: '전체', emoji: '🎁' }];
      catRow.innerHTML = cats.map(function (c) {
        var count = c.id === 'all' ? state.events.length : state.events.filter(function (e) { return e.category === c.id; }).length;
        var on = state.category === c.id;
        return '<button type="button" class="chip' + (on ? ' is-on' : '') + '" data-action="category" data-value="' + esc(c.id) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
          '<span aria-hidden="true">' + esc(c.emoji || '') + '</span> ' + esc(c.label) + ' <span class="chip-count">' + count + '</span></button>';
      }).join('');
    }
    var timeRow = $('#timeChips');
    if (timeRow) {
      var times = state.timeFilters && state.timeFilters.length ? state.timeFilters : [{ id: 'all', label: '전체' }];
      timeRow.innerHTML = times.map(function (t) {
        var on = state.time === t.id;
        return '<button type="button" class="chip chip-sm' + (on ? ' is-on' : '') + '" data-action="time" data-value="' + esc(t.id) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + esc(t.label) + '</button>';
      }).join('');
    }
  }

  /* ---------- 뷰: 내 응모 노트 ---------- */
  function myEvents() {
    return state.events.filter(function (ev) { return !!statusOf(ev.id); });
  }
  function sortByAnnounce(list) {
    return list.slice().sort(function (a, b) {
      var da = a.announceDate ? parseDate(a.announceDate).getTime() : Infinity;
      var db = b.announceDate ? parseDate(b.announceDate).getTime() : Infinity;
      if (da !== db) return da - db;
      return parseDate(a.deadline).getTime() - parseDate(b.deadline).getTime();
    });
  }
  function myRowHtml(ev) {
    var st = statusOf(ev.id);
    var m = STATUS_META[st];
    var ann = announceInfo(ev);
    var dd = ddayInfo(ev);
    return '<li class="my-row" data-id="' + esc(ev.id) + '">' +
      '<span class="my-row-emoji cat-' + esc(ev.category) + '" aria-hidden="true">' + esc(categoryOf(ev).emoji) + '</span>' +
      '<div class="my-row-main">' +
        '<p class="my-row-top"><span class="my-status ' + m.cls + '">' + m.emoji + ' ' + m.label + '</span>' +
          '<span class="dday ' + dd.cls + '">' + esc(dd.text) + '</span></p>' +
        '<h3 class="my-row-title"><button type="button" class="title-btn" data-action="open" data-id="' + esc(ev.id) + '">' + esc(ev.title) + '</button></h3>' +
        '<p class="my-row-meta">' + esc(ev.org) + ' · ' + esc(ev.prize) + ' · 마감 ' + esc(fmtDateTime(ev.deadline)) + '</p>' +
        '<p class="my-row-ann"><span class="ann-ico" aria-hidden="true">📣</span> ' + esc(ann.text) + (ann.rel ? ' <span class="ann-rel' + (ann.past ? ' is-past' : '') + '">' + esc(ann.rel) + '</span>' : '') + '</p>' +
        statusButtonsHtml(ev, true) +
      '</div>' +
    '</li>';
  }
  function renderMine() {
    var wrap = $('#mineBody');
    if (!wrap) return;
    var c = countByStatus();
    var mine = myEvents();
    var statsEl = $('#mineStats');
    if (statsEl) {
      statsEl.innerHTML =
        '<div class="mstat mstat-total"><span class="mstat-num">' + c.total + '</span><span class="mstat-label">누적 응모 건수</span></div>' +
        '<div class="mstat"><span class="mstat-num">' + c.applied + '</span><span class="mstat-label">✅ 응모 완료</span></div>' +
        '<div class="mstat"><span class="mstat-num">' + c.waiting + '</span><span class="mstat-label">⏳ 당첨 확인 대기</span></div>' +
        '<div class="mstat"><span class="mstat-num">' + c.interested + '</span><span class="mstat-label">⭐ 관심</span></div>';
    }
    if (!mine.length) {
      wrap.innerHTML = '<div class="empty-state"><div class="empty-emoji" aria-hidden="true">📒</div>' +
        '<h3>아직 기록한 이벤트가 없어요</h3>' +
        '<p>이벤트 카드의 <b>관심 · 응모 완료 · 당첨 확인 대기</b> 버튼을 누르면 이 노트에 차곡차곡 모입니다.</p>' +
        '<p style="margin-top:14px"><button type="button" class="btn btn-primary" data-action="go-list">이벤트 보러 가기</button></p></div>';
      return;
    }
    var sorted = sortByAnnounce(mine);
    var applied = sorted.filter(function (e) { return statusOf(e.id) !== 'interested'; });
    var interested = sorted.filter(function (e) { return statusOf(e.id) === 'interested'; });
    var html = '';
    html += '<div class="mine-block"><div class="mine-block-head"><h3>응모한 이벤트 <span class="cnt">' + applied.length + '</span></h3><p>발표 예정일이 가까운 순서로 정리했어요.</p></div>';
    html += applied.length
      ? '<ul class="my-list">' + applied.map(myRowHtml).join('') + '</ul>'
      : '<p class="mine-empty-note">아직 응모 완료로 표시한 이벤트가 없어요. 관심 이벤트를 응모한 뒤 ✅ 버튼을 눌러 주세요.</p>';
    html += '</div>';
    if (interested.length) {
      html += '<div class="mine-block"><div class="mine-block-head"><h3>관심 목록 <span class="cnt">' + interested.length + '</span></h3><p>마음에 든 이벤트를 응모 전까지 모아 둔 곳이에요.</p></div>' +
        '<ul class="my-list">' + interested.map(myRowHtml).join('') + '</ul></div>';
    }
    wrap.innerHTML = html;
  }

  /* ---------- 뷰: 발표 타임라인 ---------- */
  function renderTimeline() {
    var wrap = $('#timelineBody');
    if (!wrap) return;
    var dated = state.events.filter(function (e) { return !!e.announceDate; });
    var groups = {};
    dated.forEach(function (ev) {
      var k = ev.announceDate;
      (groups[k] = groups[k] || []).push(ev);
    });
    var keys = Object.keys(groups).sort();
    var today = startOfDay(new Date()).getTime();
    var future = keys.filter(function (k) { return parseDate(k).getTime() >= today; });
    var past = keys.filter(function (k) { return parseDate(k).getTime() < today; }).reverse();

    function groupHtml(k, isPast) {
      var d = parseDate(k);
      var diff = dayDiffFromToday(d);
      var rel = diff === 0 ? '오늘 발표' : diff > 0 ? 'D-' + diff : Math.abs(diff) + '일 전';
      var items = groups[k].slice().sort(function (a, b) {
        var sa = statusOf(a.id) ? 0 : 1, sb = statusOf(b.id) ? 0 : 1;
        if (sa !== sb) return sa - sb;
        return parseDate(a.deadline).getTime() - parseDate(b.deadline).getTime();
      });
      return '<section class="tl-group' + (isPast ? ' is-past' : '') + '">' +
        '<div class="tl-date"><span class="tl-day">' + (d.getMonth() + 1) + '월 ' + d.getDate() + '일</span>' +
        '<span class="tl-week">' + weekdayKo(d) + '요일</span>' +
        '<span class="tl-rel">' + rel + '</span></div>' +
        '<ul class="tl-items">' + items.map(function (ev) {
          var st = statusOf(ev.id);
          return '<li class="tl-item' + (st ? ' has-status' : '') + '" data-id="' + esc(ev.id) + '">' +
            '<span class="tl-emoji cat-' + esc(ev.category) + '" aria-hidden="true">' + esc(categoryOf(ev).emoji) + '</span>' +
            '<div class="tl-main">' +
              '<button type="button" class="title-btn tl-title" data-action="open" data-id="' + esc(ev.id) + '">' + esc(ev.title) + '</button>' +
              '<p class="tl-meta">' + esc(ev.org) + ' · ' + esc(ev.prize) + (st ? ' · <span class="my-status ' + STATUS_META[st].cls + '">' + STATUS_META[st].emoji + ' ' + STATUS_META[st].label + '</span>' : '') + '</p>' +
              '<p class="tl-note">📣 ' + esc(ev.announceNote || '') + '</p>' +
            '</div>' +
            '<button type="button" class="btn btn-ghost btn-sm" data-action="open" data-id="' + esc(ev.id) + '">보기</button>' +
          '</li>';
        }).join('') + '</ul></section>';
    }

    var html = '<p class="tl-intro">당첨 발표일이 정해진 이벤트를 날짜별로 모았어요. <b>내 응모 상태가 표시된 이벤트</b>가 위에 옵니다. 발표일이 지난 이벤트는 아래에 따로 정리합니다.</p>';
    if (future.length) {
      html += '<div class="tl-future">' + future.map(function (k) { return groupHtml(k, false); }).join('') + '</div>';
    } else {
      html += '<div class="empty-state"><div class="empty-emoji" aria-hidden="true">🗓️</div><h3>예정된 발표 일정이 없습니다</h3></div>';
    }
    // 발표일 미정(날짜 없이 안내 문구만 있는 이벤트)
    var tbd = state.events.filter(function (e) { return !e.announceDate && e.announceNote; });
    if (tbd.length) {
      html += '<section class="tl-tbd"><h3>발표일 미정 · 안내 문구만 있는 이벤트 <span class="cnt">' + tbd.length + '</span></h3>' +
        '<ul class="tl-tbd-list">' + tbd.map(function (ev) {
          return '<li><button type="button" class="tbd-chip" data-action="open" data-id="' + esc(ev.id) + '">' +
            '<span aria-hidden="true">' + esc(categoryOf(ev).emoji) + '</span> ' + esc(ev.title) +
            '<small>' + esc(ev.announceNote) + '</small></button></li>';
        }).join('') + '</ul></section>';
    }
    if (past.length) {
      html += '<details class="tl-past"><summary>지난 발표 (' + past.length + '일)</summary>' +
        past.map(function (k) { return groupHtml(k, true); }).join('') + '</details>';
    }
    wrap.innerHTML = html;
  }
  function renderTimelineDisabled() { renderTimeline(); }

  /* ---------- 상세 모달 ---------- */
  function buildModalHtml(ev) {
    var cat = categoryOf(ev);
    var dd = ddayInfo(ev);
    var ann = announceInfo(ev);
    var cur = statusOf(ev.id);
    var rows = [
      ['주최', esc(ev.org)],
      ['경품', '<b>' + esc(ev.prize) + '</b>'],
      ['당첨 인원', esc(prizeMeta(ev))],
      ['마감', esc(fmtDateTime(ev.deadline)) + (ev.deadlineNote ? '<br><small>' + esc(ev.deadlineNote) + '</small>' : '')],
      ['발표', esc(ann.text) + (ann.rel ? ' <span class="ann-rel' + (ann.past ? ' is-past' : '') + '">' + esc(ann.rel) + '</span>' : '') + (ev.announceNote && ev.announceDate ? '<br><small>' + esc(ev.announceNote) + '</small>' : '')],
      ['예상 소요시간', ev.minutes <= 1 ? '1분 컷' : '약 ' + ev.minutes + '분'],
      ['로그인', ev.loginRequired ? '필요' : '불필요'],
      ['주소 입력', ev.addressRequired ? '필요 (상세 주소·거주동)' : '불필요']
    ];
    var rowsHtml = rows.map(function (r) { return '<div class="md-row"><dt>' + r[0] + '</dt><dd>' + r[1] + '</dd></div>'; }).join('');
    var howTo = (ev.howTo || []).map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('');
    var tips = (ev.tips || []).map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('');
    return '<div class="modal-head">' +
        '<span class="modal-emoji cat-' + esc(ev.category) + '" aria-hidden="true">' + esc(cat.emoji) + '</span>' +
        '<div class="modal-head-text"><p class="modal-org">' + esc(ev.org) + ' · ' + esc(cat.label) + '</p>' +
        '<h2 id="modalTitle">' + esc(ev.title) + '</h2></div>' +
        '<button type="button" class="modal-close" id="modalClose" data-action="close-modal" aria-label="상세 닫기">' + I.close + '</button>' +
      '</div>' +
      '<div class="modal-body" id="modalBody">' +
        '<div class="modal-status-row"><span class="dday ' + dd.cls + '">' + esc(dd.text) + '</span>' + badgesHtml(ev) + '</div>' +
        '<dl class="md-info">' + rowsHtml + '</dl>' +
        '<section class="md-section"><h3>한 줄 요약</h3><p>' + esc(ev.summary) + '</p></section>' +
        (ev.hint ? '<section class="md-hint"><h3><span aria-hidden="true">💡</span> 정답 힌트</h3><p>' + esc(ev.hint) + '</p></section>' : '') +
        (howTo ? '<section class="md-section"><h3>참여 방법</h3><ol>' + howTo + '</ol></section>' : '') +
        (tips ? '<section class="md-section"><h3>챙겨 둘 팁</h3><ul>' + tips + '</ul></section>' : '') +
        (ev.caution ? '<p class="md-caution"><b>꼭 확인하세요.</b> ' + esc(ev.caution) + '</p>' : '') +
        '<section class="md-section md-status"><h3>내 응모 노트에 표시하기</h3><p class="md-status-help">누르면 이 브라우저에만 저장되고 ‘내 응모 노트’ 탭에 모입니다.</p>' +
          statusButtonsHtml(ev, false) + '</section>' +
        adSlotHtml('MODAL') +
        affiliateBoxHtml() +
        '<div class="modal-cta">' +
          '<a class="btn btn-primary btn-lg" href="' + esc(ev.url) + '" target="_blank" rel="noopener noreferrer" data-action="outbound" data-id="' + esc(ev.id) + '">공식 페이지에서 응모하기' + I.arrow + '</a>' +
          '<button type="button" class="btn btn-ghost" data-action="copy-link" data-id="' + esc(ev.id) + '">' + I.copy + ' 링크 복사</button>' +
          '<button type="button" class="btn btn-ghost" data-action="share" data-id="' + esc(ev.id) + '">' + I.share + ' 공유</button>' +
        '</div>' +
        '<p class="md-foot-note">※ 득템노트는 응모를 대행하지 않습니다. 응모·당첨 안내는 주최 기관의 공식 페이지에서 확인하세요.</p>' +
        (cur ? '<p class="md-current"><span class="my-status ' + STATUS_META[cur].cls + '">' + STATUS_META[cur].emoji + ' 현재 표시: ' + STATUS_META[cur].label + '</span></p>' : '') +
      '</div>';
  }

  function openModal(id, pushUrl) {
    var ev = state.events.filter(function (e) { return e.id === id; })[0];
    if (!ev) return;
    state.modalId = id;
    state.lastFocused = document.activeElement;
    var backdrop = $('#modalBackdrop');
    var modal = $('#modal');
    modal.innerHTML = buildModalHtml(ev);
    backdrop.hidden = false;
    document.body.classList.add('modal-open');
    modal.scrollTop = 0;
    $all('.ad-slot', modal).forEach(mountAdSlot);
    var closeBtn = $('#modalClose', modal);
    if (closeBtn) closeBtn.focus();
    if (pushUrl !== false) {
      try {
        var u = new URL(window.location.href);
        u.searchParams.set('event', id);
        history.replaceState(null, '', u.toString());
      } catch (e) { /* file:// 등 */ }
    }
    track('open_event', { event_id: id, title: ev.title });
  }
  function closeModal() {
    var backdrop = $('#modalBackdrop');
    if (!backdrop || backdrop.hidden) return;
    backdrop.hidden = true;
    document.body.classList.remove('modal-open');
    $('#modal').innerHTML = '';
    state.modalId = null;
    try {
      var u = new URL(window.location.href);
      u.searchParams.delete('event');
      history.replaceState(null, '', u.toString());
    } catch (e) { /* noop */ }
    if (state.lastFocused && state.lastFocused.focus) {
      try { state.lastFocused.focus(); } catch (e) { /* noop */ }
    }
  }
  function syncModalStatus(id) {
    if (state.modalId !== id) return;
    var ev = state.events.filter(function (e) { return e.id === id; })[0];
    if (!ev) return;
    var body = $('#modalBody');
    if (!body) return;
    var cur = statusOf(id);
    $all('.st-btn', body).forEach(function (b) {
      var on = b.getAttribute('data-status') === cur;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    var line = $('.md-current', body);
    if (cur) {
      if (!line) {
        line = document.createElement('p');
        line.className = 'md-current';
        body.appendChild(line);
      }
      line.innerHTML = '<span class="my-status ' + STATUS_META[cur].cls + '">' + STATUS_META[cur].emoji + ' 현재 표시: ' + STATUS_META[cur].label + '</span>';
    } else if (line) {
      line.remove();
    }
  }

  /* ---------- 히어로 · 통계 ---------- */
  function renderStats() {
    var active = state.events.filter(function (e) { return !isEnded(e); });
    var today = active.filter(isTodayDeadline);
    var quick = active.filter(function (e) { return e.minutes <= 1; });
    var newToday = state.events.filter(isAddedToday);
    var c = countByStatus();
    var map = {
      heroStatActive: active.length,
      heroStatToday: today.length,
      heroStatQuick: quick.length,
      heroStatMine: c.total,
      heroStatNew: newToday.length
    };
    Object.keys(map).forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.textContent = String(map[id]);
    });
    var eyebrow = $('#heroEyebrowText');
    if (eyebrow && state.data && state.data.meta) {
      var m = state.data.meta;
      eyebrow.textContent = m.dateLabel + ' · ' + fmtDateTime(m.updatedAt) + ' 기준 업데이트';
    }
    var foot = $('#footerUpdated');
    if (foot && state.data && state.data.meta) {
      foot.textContent = '데이터 기준: ' + fmtDateTime(state.data.meta.updatedAt) + ' 스냅샷 · 진행 중 ' + active.length + '건';
    }
    var stamp = $('#heroStampNum');
    if (stamp) stamp.textContent = String(today.length);
    var stampLabel = $('#heroStampLabel');
    if (stampLabel) stampLabel.textContent = today.length ? '오늘 마감 이벤트' : '오늘 마감 없음';
    var newLabel = $('#onlyNewTodayLabel');
    if (newLabel) newLabel.textContent = '오늘 새로 추가된 것만 보기 (' + newToday.length + '건)';
    var badgeMine = $('#navMineCount');
    if (badgeMine) {
      badgeMine.textContent = c.total ? String(c.total) : '';
      badgeMine.hidden = !c.total;
    }
  }

  function renderPicks() {
    var wrap = $('#topPicks');
    if (!wrap) return;
    var active = state.events.filter(function (e) { return !isEnded(e); });
    var scored = active.map(function (e) {
      var days = dayDiffFromToday(e.deadline);
      var score = (typeof e.winnerCount === 'number' ? Math.min(e.winnerCount, 500) : 0)
        + (e.minutes <= 1 ? 220 : 0) + (e.minutes === 3 ? 60 : 0)
        - Math.max(0, days) * 25;
      if (e.drawType === '전원증정') score += 400;
      return { ev: e, score: score };
    }).sort(function (a, b) { return b.score - a.score; }).slice(0, 3);
    if (!scored.length) { wrap.innerHTML = '<p class="picks-empty">지금 진행 중인 이벤트가 없습니다.</p>'; return; }
    wrap.innerHTML = scored.map(function (s, i) { return pickCardHtml(s.ev, i + 1); }).join('');
  }

  /* ---------- 뷰 전환 ---------- */
  function setView(view, opts) {
    if (['list', 'mine', 'timeline'].indexOf(view) === -1) view = 'list';
    state.view = view;
    $all('.view-tab').forEach(function (tab) {
      var on = tab.getAttribute('data-view') === view;
      tab.classList.toggle('is-on', on);
      tab.setAttribute('aria-selected', on ? 'true' : 'false');
      tab.tabIndex = on ? 0 : -1;
    });
    var panels = { list: $('#viewList'), mine: $('#viewMine'), timeline: $('#viewTimeline') };
    Object.keys(panels).forEach(function (k) {
      if (panels[k]) panels[k].hidden = k !== view;
    });
    if (view === 'list') { renderList(); }
    else if (view === 'mine') { renderMine(); }
    else { renderTimeline(); }
    if (!opts || opts.noUrl !== true) {
      try {
        var u = new URL(window.location.href);
        if (view === 'list') u.searchParams.delete('view'); else u.searchParams.set('view', view);
        history.replaceState(null, '', u.toString());
      } catch (e) { /* noop */ }
    }
    track('view_change', { view: view });
  }

  function renderAll() {
    renderStats();
    renderPicks();
    if (state.view === 'list') renderList();
    else if (state.view === 'mine') renderMine();
    else renderTimeline();
    if (state.modalId) syncModalStatus(state.modalId);
  }

  /* ---------- 이벤트 위임 ---------- */
  function bindEvents() {
    document.addEventListener('click', function (e) {
      var t = e.target.closest ? e.target.closest('[data-action]') : null;
      if (!t) return;
      var action = t.getAttribute('data-action');
      var id = t.getAttribute('data-id');

      if (action === 'set-status') {
        setStatus(id, t.getAttribute('data-status'));
      } else if (action === 'open') {
        openModal(id);
      } else if (action === 'close-modal') {
        closeModal();
      } else if (action === 'category') {
        state.category = t.getAttribute('data-value');
        renderList();
      } else if (action === 'time') {
        state.time = t.getAttribute('data-value');
        renderList();
      } else if (action === 'go-list') {
        setView('list');
        var sec = $('#events'); if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else if (action === 'copy-link') {
        var ev = state.events.filter(function (x) { return x.id === id; })[0];
        if (!ev) return;
        var base = (CFG.SITE_URL || location.href.split('?')[0]).replace(/\/+$/, '');
        var shareUrl = base + '/?event=' + encodeURIComponent(id);
        DN.copyText(shareUrl).then(function () { DN.toast('이벤트 링크를 복사했어요.'); });
      } else if (action === 'share') {
        var ev2 = state.events.filter(function (x) { return x.id === id; })[0];
        if (!ev2) return;
        var base2 = (CFG.SITE_URL || location.href.split('?')[0]).replace(/\/+$/, '');
        var shareUrl2 = base2 + '/?event=' + encodeURIComponent(id);
        if (navigator.share) {
          navigator.share({ title: ev2.title + ' — 득템노트', text: ev2.summary, url: shareUrl2 }).catch(function () {});
        } else {
          DN.copyText(shareUrl2).then(function () { DN.toast('공유 링크를 복사했어요.'); });
        }
      } else if (action === 'copy-ai-prompt') {
        var promptEl = $('#aiPromptText');
        if (!promptEl) return;
        var promptText = promptEl.textContent.trim();
        var feedback = $('#aiCopyFeedback');
        var originalLabel = t.textContent;
        var done = function () {
          t.textContent = '✅ 복사됐어요';
          if (feedback) feedback.textContent = '복사됐어요! 내 AI에 붙여넣으세요.';
          DN.toast('AI 맡기기 프롬프트를 복사했어요.');
          setTimeout(function () {
            t.textContent = originalLabel;
            if (feedback) feedback.textContent = '';
          }, 2600);
        };
        // DN.copyText: navigator.clipboard.writeText 우선, 실패 시 textarea fallback (common.js)
        DN.copyText(promptText).then(done).catch(function () {
          var ta = document.createElement('textarea');
          ta.value = promptText;
          ta.setAttribute('readonly', '');
          ta.style.cssText = 'position:fixed;top:-1000px;left:-1000px;opacity:0';
          document.body.appendChild(ta);
          ta.select();
          try { document.execCommand('copy'); } catch (e) {}
          document.body.removeChild(ta);
          done();
        });
      } else if (action === 'outbound') {
        track('outbound_click', { event_id: id });
      } else if (action === 'view-tab') {
        setView(t.getAttribute('data-view'));
      } else if (action === 'reset') {
        resetFilters();
      } else if (action === 'empty-reset') {
        resetFilters();
      }
    });

    // 검색
    var search = $('#searchInput');
    var clear = $('#searchClear');
    var timer = null;
    if (search) {
      search.addEventListener('input', function () {
        clearTimeout(timer);
        timer = setTimeout(function () {
          state.q = search.value.trim();
          if (clear) clear.hidden = !search.value;
          if (state.view !== 'list') setView('list'); else renderList();
        }, 120);
      });
      search.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') { search.value = ''; state.q = ''; if (clear) clear.hidden = true; renderList(); }
      });
    }
    if (clear) {
      clear.addEventListener('click', function () {
        if (search) search.value = '';
        state.q = '';
        clear.hidden = true;
        renderList();
        if (search) search.focus();
      });
    }

    // 정렬
    var sortSel = $('#sortSelect');
    if (sortSel) {
      sortSel.addEventListener('change', function () {
        state.sort = sortSel.value;
        renderList();
      });
    }

    // 마감 숨기기 · 로그인 불필요 필터
    var hideEnded = $('#hideEnded');
    if (hideEnded) {
      state.hideEnded = safeGet(HIDE_KEY, true) !== false;
      hideEnded.checked = state.hideEnded;
      hideEnded.addEventListener('change', function () {
        state.hideEnded = hideEnded.checked;
        safeSet(HIDE_KEY, state.hideEnded);
        renderList();
      });
    }
    var noLogin = $('#onlyNoLogin');
    if (noLogin) {
      noLogin.addEventListener('change', function () {
        state.onlyNoLogin = noLogin.checked;
        renderList();
      });
    }
    var newTodayToggle = $('#onlyNewToday');
    if (newTodayToggle) {
      newTodayToggle.addEventListener('change', function () {
        state.onlyNewToday = newTodayToggle.checked;
        renderList();
      });
    }

    // 뷰 탭 (클릭 + 키보드 좌우)
    var tablist = $('#viewTabs');
    if (tablist) {
      tablist.addEventListener('keydown', function (e) {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        var tabs = $all('.view-tab', tablist);
        var idx = tabs.indexOf(document.activeElement);
        if (idx === -1) return;
        var next = (idx + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
        tabs[next].focus();
        setView(tabs[next].getAttribute('data-view'));
      });
    }

    // 모달: 배경 클릭 · Esc · Tab 포커스 가두기
    var backdrop = $('#modalBackdrop');
    if (backdrop) {
      backdrop.addEventListener('mousedown', function (e) {
        if (e.target === backdrop) closeModal();
      });
    }
    document.addEventListener('keydown', function (e) {
      if (!state.modalId) return;
      if (e.key === 'Escape') { closeModal(); return; }
      if (e.key === 'Tab') {
        var modal = $('#modal');
        var focusables = $all('a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])', modal)
          .filter(function (el) { return el.offsetParent !== null; });
        if (!focusables.length) return;
        var first = focusables[0], last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });
  }

  function resetFilters() {
    state.q = ''; state.category = 'all'; state.time = 'all'; state.onlyNoLogin = false; state.hideEnded = true; state.onlyNewToday = false;
    var search = $('#searchInput'); if (search) search.value = '';
    var clear = $('#searchClear'); if (clear) clear.hidden = true;
    var hideEnded = $('#hideEnded'); if (hideEnded) hideEnded.checked = true;
    var noLogin = $('#onlyNoLogin'); if (noLogin) noLogin.checked = false;
    var newTodayToggle = $('#onlyNewToday'); if (newTodayToggle) newTodayToggle.checked = false;
    safeSet(HIDE_KEY, true);
    renderList();
  }

  /* ---------- 초기화 ---------- */
  function readUrlState() {
    var p;
    try { p = new URLSearchParams(window.location.search); } catch (e) { p = null; }
    if (!p) return { view: 'list', event: null, q: '' };
    var view = p.get('view') || 'list';
    var eventId = p.get('event');
    var q = p.get('q') || '';
    if (q) {
      state.q = q;
      var s = $('#searchInput');
      if (s) { s.value = q; var c = $('#searchClear'); if (c) c.hidden = false; }
    }
    return { view: view, event: eventId };
  }

  function mountStaticAds() {
    ['#adTop', '#adBottom'].forEach(function (sel) {
      var el = $(sel);
      if (el) mountAdSlot(el);
    });
  }

  function init() {
    loadApplications();
    bindEvents();
    mountStaticAds();
    var urlState = readUrlState();
    setView(urlState.view === 'mine' || urlState.view === 'timeline' ? urlState.view : 'list', { noUrl: true });

    fetch(CFG.DATA_PATH || 'data/events.json')
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (data) {
        state.data = data;
        state.events = (data.events || []).map(function (e, i) { return Object.assign({ _order: i }, e); });
        state.catById = {};
        (data.categories || []).forEach(function (c) { state.catById[c.id] = c; });
        state.timeFilters = data.timeFilters || [];
        renderAll();
        setView(state.view, { noUrl: true });
        if (urlState.event) {
          setTimeout(function () { openModal(urlState.event, false); }, 60);
        }
      })
      .catch(function (err) {
        var grid = $('#cardGrid');
        if (grid) grid.innerHTML = '<div class="empty-state"><div class="empty-emoji" aria-hidden="true">😵</div><h3>이벤트를 불러오지 못했어요</h3><p>잠시 후 새로고침해 주세요.</p></div>';
        var rc = $('#resultsCount'); if (rc) rc.textContent = '이벤트를 불러오지 못했습니다';
        var picks = $('#topPicks'); if (picks) picks.innerHTML = '';
        console.error('[득템노트] data load failed', err);
      });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

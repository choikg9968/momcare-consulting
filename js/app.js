/* ==========================================================================
   맘케어컨설팅 모유수유센터 — app.js
   - 데이터 기반 활동 아카이브(data/activities.json) / 모유수유 Q&A(data/faq.json)
   - 문자 예약 메시지 도우미 / 주소·메시지 복사 / 모바일 메뉴
   - PWA 설치 안내 + 서비스 워커 등록
   ========================================================================== */
(function () {
  'use strict';

  var PHONE_TEL = '01088924925';
  var ADDRESS = '경기도 성남시 분당구 야탑로 65번길 16, 분당차여성병원 6F';

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  /* ---------- tiny DOM helper ---------- */
  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v === null || v === undefined || v === false) return;
        if (k === 'class') node.className = v;
        else if (k === 'text') node.textContent = v;
        else if (k.indexOf('on') === 0 && typeof v === 'function') node.addEventListener(k.slice(2), v);
        else node.setAttribute(k, v === true ? '' : v);
      });
    }
    if (children !== undefined && children !== null) {
      (Array.isArray(children) ? children : [children]).forEach(function (c) {
        if (c === null || c === undefined || c === false) return;
        node.append(c.nodeType ? c : document.createTextNode(String(c)));
      });
    }
    return node;
  }

  function svgIcon(id) {
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('class', 'icon');
    svg.setAttribute('aria-hidden', 'true');
    var use = document.createElementNS(ns, 'use');
    use.setAttribute('href', '#' + id);
    svg.append(use);
    return svg;
  }

  /* ---------- toast ---------- */
  var toast = $('#toast');
  var toastTimer = null;
  function showToast(message, duration) {
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('show');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () { toast.classList.remove('show'); }, duration || 2400);
  }

  /* ---------- copy to clipboard (with fallback) ---------- */
  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).then(function () { return true; }).catch(fallbackCopy);
    }
    return Promise.resolve(fallbackCopy());
    function fallbackCopy() {
      try {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.top = '-1000px';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        ta.setSelectionRange(0, ta.value.length);
        var ok = document.execCommand('copy');
        document.body.removeChild(ta);
        return ok;
      } catch (err) {
        return false;
      }
    }
  }

  /* ==========================================================================
     Header / mobile navigation
     ========================================================================== */
  var header = $('.site-header');
  var navToggle = $('#nav-toggle');
  var nav = $('#primary-nav');
  var navBackdrop = $('#nav-backdrop');

  function setNav(open) {
    if (!navToggle || !nav) return;
    navToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    navToggle.setAttribute('aria-label', open ? '메뉴 닫기' : '메뉴 열기');
    nav.classList.toggle('open', open);
    if (navBackdrop) navBackdrop.classList.toggle('show', open);
  }

  if (navToggle && nav) {
    navToggle.addEventListener('click', function () {
      setNav(navToggle.getAttribute('aria-expanded') !== 'true');
    });
    $$('a', nav).forEach(function (a) {
      a.addEventListener('click', function () { setNav(false); });
    });
    if (navBackdrop) navBackdrop.addEventListener('click', function () { setNav(false); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') setNav(false);
    });
    window.addEventListener('resize', function () {
      if (window.innerWidth > 880) setNav(false);
    });
  }

  if (header) {
    var onScroll = function () { header.classList.toggle('scrolled', window.scrollY > 8); };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  /* ==========================================================================
     JSON loading
     ========================================================================== */
  function fetchJSON(path) {
    return fetch(path, { cache: 'no-cache' }).then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    });
  }

  /* ==========================================================================
     활동 내용 아카이브 — 강연·교육 / 수상·경력 / 동영상 / Shorts
     (구민진 컨설턴트 본인 활동으로 확인된 기록만)
     ========================================================================== */
  var activityFilters = $('#activity-filters');
  var activityList = $('#activity-list');
  var activitiesNote = $('#activities-note');
  var activityItems = [];
  var activityCats = ['강연 · 교육', '수상 · 경력', '동영상', 'Shorts'];
  var activeActivity = '전체';
  var VIDEO_CAT = '동영상';
  var SHORTS_CAT = 'Shorts';
  var activityVideoNote = '';
  var activityShortsNote = '';
  var MEDIA_FLAG_DEFAULT = '구민진 컨설턴트 출연';

  function renderActivityChips() {
    if (!activityFilters) return;
    activityFilters.replaceChildren();
    ['전체'].concat(activityCats).forEach(function (cat) {
      var count = cat === '전체' ? activityItems.length : activityItems.filter(function (i) { return i.category === cat; }).length;
      activityFilters.append(el('button', {
        class: 'chip',
        type: 'button',
        'data-category': cat,
        'aria-pressed': cat === activeActivity ? 'true' : 'false',
        onclick: function () {
          if (activeActivity === cat) return;
          activeActivity = cat;
          renderActivityChips();
          renderActivities();
        }
      }, [cat, el('span', { class: 'chip-count', text: String(count) })]));
    });
  }

  function buildActivityCard(item) {
    var children = [];
    var top = el('div', { class: 'activity-top' }, [
      el('span', { class: 'activity-date' }, [svgIcon('i-cal'), item.date || '']),
      el('span', { class: 'activity-cat', text: item.category || '' })
    ]);
    children.push(top);
    children.push(el('h3', { class: 'activity-title', text: item.title || '' }));
    if (item.subtitle) children.push(el('p', { class: 'activity-subtitle', text: item.subtitle }));
    if (item.summary) children.push(el('p', { class: 'activity-summary', text: item.summary }));
    if (item.note) children.push(el('p', { class: 'activity-note', text: item.note }));

    var meta = [];
    if (item.place) meta.push(el('span', {}, [svgIcon('i-pin'), item.place]));
    if (item.affiliation) meta.push(el('span', {}, [svgIcon('i-award'), item.affiliation]));
    if (meta.length) children.push(el('p', { class: 'activity-meta' }, meta));

    if (item.link && item.link.url) {
      children.push(el('a', {
        class: 'activity-link',
        href: item.link.url,
        target: '_blank',
        rel: 'noopener'
      }, [item.link.label || '자세히 보기', svgIcon('i-external')]));
    }
    return el('article', { class: 'activity-card' }, children);
  }

  function mediaThumbUrl(item, variant) {
    if (!item.youtubeId) return '';
    // Official YouTube thumbnail hosts only (i.ytimg.com) — no re-uploaded files.
    return variant === 'short'
      ? 'https://i.ytimg.com/vi/' + item.youtubeId + '/oar2.jpg'
      : 'https://i.ytimg.com/vi/' + item.youtubeId + '/hq720.jpg';
  }

  function buildMediaImage(item, variant, alt) {
    var fallback = 'https://i.ytimg.com/vi/' + item.youtubeId + '/hqdefault.jpg';
    return el('img', {
      src: mediaThumbUrl(item, variant),
      alt: alt,
      width: variant === 'short' ? 1080 : 1280,
      height: variant === 'short' ? 1920 : 720,
      loading: 'lazy',
      decoding: 'async',
      'data-ytid': item.youtubeId,
      onerror: function () {
        if (this.dataset.fallback === '1') return;
        this.dataset.fallback = '1';
        this.src = fallback;
      }
    });
  }

  function buildVideoCard(item) {
    var url = (item.link && item.link.url) || ('https://www.youtube.com/watch?v=' + item.youtubeId);
    var flag = item.flag || MEDIA_FLAG_DEFAULT;
    var metaBits = [];
    if (item.date) metaBits.push(el('span', { text: item.date }));
    if (item.views) metaBits.push(el('span', { text: '조회 ' + item.views }));

    var thumb = el('a', {
      class: 'media-thumb video-thumb',
      href: url,
      target: '_blank',
      rel: 'noopener',
      'aria-label': item.title + ' — 유튜브에서 보기'
    }, [
      buildMediaImage(item, 'video', item.title + ' 영상 썸네일'),
      el('span', { class: 'media-flag-badge', text: flag }),
      el('span', { class: 'media-play', 'aria-hidden': 'true' }, [svgIcon('i-play')])
    ]);

    var body = el('div', { class: 'media-body' }, [
      metaBits.length ? el('div', { class: 'media-meta' }, metaBits) : null,
      el('h3', { class: 'media-title' }, [
        el('a', { href: url, target: '_blank', rel: 'noopener', text: item.title || '' })
      ]),
      item.subtitle ? el('p', { class: 'media-sub', text: item.subtitle }) : null
    ]);

    return el('article', { class: 'media-card video-card', 'data-ytid': item.youtubeId }, [thumb, body]);
  }

  function buildShortCard(item) {
    var url = (item.link && item.link.url) || ('https://www.youtube.com/shorts/' + item.youtubeId);
    var flag = item.flag || MEDIA_FLAG_DEFAULT;
    var thumb = el('a', {
      class: 'media-thumb short-thumb',
      href: url,
      target: '_blank',
      rel: 'noopener',
      'aria-label': item.title + ' — YouTube Shorts에서 보기'
    }, [
      buildMediaImage(item, 'short', item.title + ' Shorts 썸네일'),
      el('span', { class: 'short-badge' }, [svgIcon('i-shorts'), 'Shorts']),
      el('span', { class: 'media-play media-play--sm', 'aria-hidden': 'true' }, [svgIcon('i-play')])
    ]);

    return el('article', { class: 'short-card', 'data-ytid': item.youtubeId }, [
      thumb,
      el('h3', { class: 'short-title' }, [
        el('a', { href: url, target: '_blank', rel: 'noopener', text: item.title || '' })
      ]),
      item.views ? el('span', { class: 'media-meta media-flag--sm', text: '조회 ' + item.views }) : null,
      el('span', { class: 'media-flag media-flag--sm', text: flag })
    ]);
  }

  function buildArchiveSubhead(title, desc) {
    return el('div', { class: 'archive-subhead' }, [
      el('h3', { text: title }),
      desc ? el('p', { text: desc }) : null
    ]);
  }

  function isMediaCategory(cat) {
    return cat === VIDEO_CAT || cat === SHORTS_CAT;
  }

  function renderActivities() {
    if (!activityList) return;
    activityList.replaceChildren();
    var filtered = activeActivity === '전체'
      ? activityItems.slice()
      : activityItems.filter(function (i) { return i.category === activeActivity; });

    if (!filtered.length) {
      activityList.append(el('div', { class: 'empty-state' }, [
        el('strong', { text: '‘' + activeActivity + '’ 활동 자료를 준비하고 있습니다' }),
        el('span', { text: '추가 자료가 업데이트되면 이곳에 표시됩니다.' })
      ]));
      return;
    }

    var cards = filtered.filter(function (i) { return !isMediaCategory(i.category); });
    var videos = filtered.filter(function (i) { return i.category === VIDEO_CAT; });
    var shorts = filtered.filter(function (i) { return i.category === SHORTS_CAT; });

    cards.forEach(function (item) { activityList.append(buildActivityCard(item)); });

    if (videos.length) {
      activityList.append(buildArchiveSubhead('유튜브 · 구민진 컨설턴트가 직접 출연한 영상', activityVideoNote));
      var videoGrid = el('div', { class: 'video-grid' });
      videos.forEach(function (item) { videoGrid.append(buildVideoCard(item)); });
      activityList.append(videoGrid);
    }

    if (shorts.length) {
      activityList.append(buildArchiveSubhead('Shorts · 짧은 모유수유 팁', activityShortsNote));
      var shortsGrid = el('div', { class: 'shorts-grid' });
      shorts.forEach(function (item) { shortsGrid.append(buildShortCard(item)); });
      activityList.append(shortsGrid);
    }
  }

  function initActivities() {
    if (!activityList || !activityFilters) return;
    fetchJSON('./data/activities.json').then(function (data) {
      activityItems = Array.isArray(data.items) ? data.items : [];
      var cats = Array.isArray(data.categories) ? data.categories.slice() : [];
      activityItems.forEach(function (item) {
        if (item.category && cats.indexOf(item.category) === -1) cats.push(item.category);
      });
      if (!cats.length) cats = ['강연 · 교육', '수상 · 경력', '동영상', 'Shorts'];
      activityCats = cats;
      activityVideoNote = data.videoNote || '';
      activityShortsNote = data.shortsNote || '';
      if (data.note && activitiesNote) activitiesNote.textContent = data.note;
      renderActivityChips();
      renderActivities();
    }).catch(function () {
      renderActivityChips();
      activityList.replaceChildren(el('div', { class: 'empty-state' }, [
        el('strong', { text: '활동 내용을 불러오지 못했습니다' }),
        el('span', { text: '전화·문자로 문의해 주시면 안내해 드립니다.' })
      ]));
    });
  }

  /* ==========================================================================
     산모 후기
     ========================================================================== */
  var reviewList = $('#review-list');
  var reviewNote = $('#reviews-note');
  var reviewCta = $('#review-cta');

  function dotDate(iso) {
    return String(iso || '').replace(/-/g, '.');
  }

  function buildReviewCard(item) {
    var children = [];
    children.push(el('div', { class: 'review-top' }, [
      el('span', { class: 'review-source', text: item.source || '산모 후기' }),
      el('span', { class: 'review-date', text: dotDate(item.date) })
    ]));
    if (item.title) children.push(el('h3', { class: 'review-title', text: item.title }));
    children.push(el('blockquote', { class: 'review-quote' }, [
      el('span', { class: 'review-mark', 'aria-hidden': 'true' }, [svgIcon('i-quote')]),
      el('p', { text: item.quote || '' })
    ]));
    if (item.author) children.push(el('p', { class: 'review-author', text: item.author }));
    if (item.url) {
      children.push(el('a', {
        class: 'review-link',
        href: item.url,
        target: '_blank',
        rel: 'noopener'
      }, [item.linkLabel || '원문 보기', svgIcon('i-external')]));
    }
    return el('article', { class: 'review-card review-card--' + (item.sourceType || 'link') }, children);
  }

  function initReviews() {
    if (!reviewList) return;
    fetchJSON('./data/reviews.json').then(function (data) {
      var items = Array.isArray(data.items) ? data.items : [];
      if (data.note && reviewNote) reviewNote.textContent = data.note;
      if (data.cta && reviewCta) {
        reviewCta.setAttribute('href', data.cta.href || ('sms:' + PHONE_TEL));
        var label = $('span', reviewCta);
        if (label && data.cta.label) label.textContent = data.cta.label;
      }
      reviewList.replaceChildren();
      if (!items.length) {
        reviewList.append(el('div', { class: 'empty-state' }, [
          el('strong', { text: '산모 후기를 준비하고 있습니다' }),
          el('span', { text: '공개 후기가 등록되면 이곳에 표시됩니다.' })
        ]));
        return;
      }
      items.forEach(function (item) { reviewList.append(buildReviewCard(item)); });
    }).catch(function () {
      reviewList.replaceChildren(el('div', { class: 'empty-state' }, [
        el('strong', { text: '산모 후기를 불러오지 못했습니다' }),
        el('span', { text: '전화·문자로 문의해 주시면 안내해 드립니다.' })
      ]));
    });
  }

  /* ==========================================================================
     모유수유 Q&A
     ========================================================================== */
  var faqFilters = $('#faq-filters');
  var faqList = $('#faq-list');
  var faqDisclaimer = $('#faq-disclaimer span');
  var faqItems = [];
  var faqCats = [];
  var activeFaq = '전체';

  function renderFaqChips() {
    if (!faqFilters) return;
    faqFilters.replaceChildren();
    ['전체'].concat(faqCats).forEach(function (cat) {
      var count = cat === '전체' ? faqItems.length : faqItems.filter(function (i) { return i.category === cat; }).length;
      faqFilters.append(el('button', {
        class: 'chip',
        type: 'button',
        'aria-pressed': cat === activeFaq ? 'true' : 'false',
        onclick: function () {
          if (activeFaq === cat) return;
          activeFaq = cat;
          renderFaqChips();
          renderFaqList();
        }
      }, [cat, el('span', { class: 'chip-count', text: String(count) })]));
    });
  }

  function buildFaqItem(item, openByDefault) {
    var uid = item.id || ('q' + Math.random().toString(36).slice(2, 8));
    var panelId = 'faq-panel-' + uid;
    var btnId = 'faq-btn-' + uid;

    var btn = el('button', {
      class: 'faq-q',
      type: 'button',
      id: btnId,
      'aria-expanded': openByDefault ? 'true' : 'false',
      'aria-controls': panelId
    }, [
      el('span', { class: 'faq-qmark', text: 'Q' }),
      el('span', { class: 'faq-qtext', text: item.question || '' }),
      el('span', { class: 'faq-toggle-icon', 'aria-hidden': 'true' })
    ]);

    var body = el('div', { class: 'faq-a-body' });
    String(item.answer || '').split('\n').forEach(function (par) {
      if (par.trim()) body.append(el('p', { text: par.trim() }));
    });

    var panel = el('div', {
      class: 'faq-a',
      id: panelId,
      role: 'region',
      'aria-labelledby': btnId
    }, [el('div', { class: 'faq-a-inner' }, body)]);

    var root = el('div', { class: 'faq-item' + (openByDefault ? ' open' : '') }, [btn, panel]);

    btn.addEventListener('click', function () {
      var isOpen = root.classList.contains('open');
      $$('.faq-item.open', faqList).forEach(function (other) {
        if (other !== root) {
          other.classList.remove('open');
          var b = $('.faq-q', other);
          if (b) b.setAttribute('aria-expanded', 'false');
        }
      });
      root.classList.toggle('open', !isOpen);
      btn.setAttribute('aria-expanded', !isOpen ? 'true' : 'false');
    });

    return root;
  }

  function renderFaqList() {
    if (!faqList) return;
    faqList.replaceChildren();
    var filtered = activeFaq === '전체'
      ? faqItems
      : faqItems.filter(function (i) { return i.category === activeFaq; });

    if (!filtered.length) {
      faqList.append(el('div', { class: 'empty-state' }, [
        el('strong', { text: '질문을 준비하고 있습니다' }),
        el('span', { text: '다른 주제를 선택해 주세요.' })
      ]));
      return;
    }
    filtered.forEach(function (item, index) {
      faqList.append(buildFaqItem(item, index === 0));
    });
  }

  function initFaq() {
    if (!faqList || !faqFilters) return;
    fetchJSON('./data/faq.json').then(function (data) {
      faqItems = Array.isArray(data.items) ? data.items : [];
      var cats = Array.isArray(data.categories) ? data.categories.slice() : [];
      faqItems.forEach(function (item) {
        if (item.category && cats.indexOf(item.category) === -1) cats.push(item.category);
      });
      faqCats = cats;
      if (data.disclaimer && faqDisclaimer) faqDisclaimer.textContent = data.disclaimer;
      renderFaqChips();
      renderFaqList();
    }).catch(function () {
      renderFaqChips();
      faqList.replaceChildren(el('div', { class: 'empty-state' }, [
        el('strong', { text: '질문을 불러오지 못했습니다' }),
        el('span', { text: '전화·문자로 문의해 주시면 안내해 드립니다.' })
      ]));
    });
  }

  /* ==========================================================================
     문자 예약 메시지 도우미
     ========================================================================== */
  var smsProgram = $('#sms-program');
  var smsStage = $('#sms-stage');
  var smsDay = $('#sms-day');
  var smsTime = $('#sms-time');
  var smsPreview = $('#sms-preview');
  var smsSend = $('#sms-send');
  var smsCopy = $('#sms-copy');
  var smsDayNote = $('#sms-day-note');

  var DAY_NOTE_DEFAULT = '※ 목요일·일요일은 휴무입니다.';
  var DAY_NOTE_WARN = '목요일·일요일은 휴무입니다. 월·화·수·금·토 중에서 선택해 주세요.';

  function isClosedDay(value) {
    return /^(목요일|일요일)/.test(value || '');
  }

  /* iOS/iPadOS는 sms:<번호>&body=<본문>, Android 등은 sms:<번호>?body=<본문> */
  function isIOSDevice() {
    var ua = navigator.userAgent || '';
    if (/iPad|iPhone|iPod/.test(ua)) return true;
    // iPadOS 13+는 Macintosh UA + 멀티터치로 iPad를 구분
    return /Macintosh/.test(ua) && (navigator.maxTouchPoints || 0) > 1;
  }

  function buildSmsHref(message) {
    var body = encodeURIComponent(message);
    return isIOSDevice()
      ? 'sms:' + PHONE_TEL + '&body=' + body
      : 'sms:' + PHONE_TEL + '?body=' + body;
  }

  function buildSmsMessage() {
    var lines = ['[맘케어컨설팅 예약 문의]'];
    var program = smsProgram ? smsProgram.value : '';
    var stage = smsStage ? smsStage.value : '';
    var day = smsDay ? smsDay.value : '';
    var time = smsTime ? smsTime.value : '';
    if (program) lines.push('· 프로그램: ' + program);
    if (stage) lines.push('· 현재 시기: ' + stage);
    if (day) lines.push('· 희망 요일: ' + day);
    if (time) lines.push('· 희망 시간: ' + time);
    lines.push('');
    lines.push('안녕하세요, 구민진 컨설턴트님. 예약 가능한 일정을 문의드립니다. 감사합니다.');
    return lines.join('\n');
  }

  function updateSms() {
    var msg = buildSmsMessage();
    if (smsPreview) smsPreview.textContent = msg;
    if (smsSend) smsSend.setAttribute('href', buildSmsHref(msg));

    var closed = smsDay ? isClosedDay(smsDay.value) : false;
    if (smsDay) smsDay.classList.toggle('is-warn', closed);
    if (smsDayNote) {
      smsDayNote.textContent = closed ? DAY_NOTE_WARN : DAY_NOTE_DEFAULT;
      smsDayNote.classList.toggle('warn', closed);
    }
  }

  if (smsPreview) {
    [smsProgram, smsStage, smsDay, smsTime].forEach(function (field) {
      if (field) field.addEventListener('change', updateSms);
    });
    updateSms();
  }

  if (smsCopy && smsPreview) {
    smsCopy.addEventListener('click', function () {
      copyText(smsPreview.textContent).then(function (ok) {
        showToast(ok ? '예약 메시지가 복사되었습니다' : '복사에 실패했습니다. 길게 눌러 직접 복사해 주세요');
      });
    });
  }

  if (smsSend) {
    smsSend.addEventListener('click', function () {
      showToast("문자 앱으로 연결 중이에요. 안 열리면 '메시지 복사'를 이용해 주세요.", 4000);
    });
  }

  /* ---------- 주소 복사 ---------- */
  var addrCopy = $('#addr-copy');
  if (addrCopy) {
    addrCopy.addEventListener('click', function () {
      copyText(ADDRESS).then(function (ok) {
        showToast(ok ? '주소가 복사되었습니다' : '복사에 실패했습니다. 길게 눌러 직접 복사해 주세요');
      });
    });
  }

  /* ==========================================================================
     오시는 길 — OpenStreetMap 파스텔 미니 지도 (Leaflet)
     분당차여성병원 · 경기도 성남시 분당구 야탑로 65번길 16
     ========================================================================== */
  var MAP_LAT = 37.4109829;
  var MAP_LNG = 127.1263496;

  function initMiniMap() {
    var mapEl = $('#mini-map');
    var mapBox = $('#map-box');
    if (!mapEl) return;
    if (!window.L) {
      if (mapBox) mapBox.classList.add('is-fallback');
      return;
    }
    try {
      var L = window.L;
      var map = L.map(mapEl, {
        scrollWheelZoom: false,
        zoomControl: true,
        attributionControl: true
      }).setView([MAP_LAT, MAP_LNG], 16);

      // 줌 버튼은 지도 왼쪽 아래로 — 위쪽에 뜨는 팝업(마커 위 234px)이
      // 왼쪽 위 줌 버튼과 겹치지 않도록 (모든 폭 320~430px에서 안전)
      if (map.zoomControl) map.zoomControl.setPosition('bottomleft');

      // Official OpenStreetMap tiles (keyless) + CSS pastel filter in style.css
      // — CartoDB Voyager now returns an "API KEY REQUIRED" placeholder without a key.
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors'
      }).addTo(map);

      var pinHtml = '<span class="mc-marker-pin"><svg viewBox="0 0 24 24" aria-hidden="true" fill="#FFFFFF"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3" fill="#5E2C12"/></svg></span>';
      var icon = L.divIcon({
        className: 'mc-marker',
        html: pinHtml,
        iconSize: [38, 44],
        iconAnchor: [19, 42],
        popupAnchor: [0, -40]
      });

      var marker = L.marker([MAP_LAT, MAP_LNG], {
        icon: icon,
        title: '맘케어컨설팅 · 분당차여성병원 6F',
        alt: '맘케어컨설팅 · 분당차여성병원 6F',
        keyboard: true
      }).addTo(map);

      marker.bindPopup('<strong>맘케어컨설팅</strong> · 분당차여성병원 6F', {
        closeButton: true,
        autoClose: true,
        closeOnClick: true,
        autoPan: false
      });
      marker.openPopup();

      window.setTimeout(function () { map.invalidateSize(); }, 300);
      window.setTimeout(function () { map.invalidateSize(); }, 1200);
    } catch (err) {
      if (mapBox) mapBox.classList.add('is-fallback');
      console.warn('Mini map init failed:', err);
    }
  }

  /* ==========================================================================
     PWA: 설치 안내 + 서비스 워커
     ========================================================================== */
  var installBtn = $('#install-btn');
  var installModal = $('#install-modal');
  var deferredPrompt = null;

  function isStandalone() {
    return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  }

  function openModal() {
    if (!installModal) return;
    installModal.hidden = false;
    document.body.style.overflow = 'hidden';
    var closeBtn = $('.modal-close', installModal);
    if (closeBtn) closeBtn.focus();
  }

  function closeModal() {
    if (!installModal) return;
    installModal.hidden = true;
    document.body.style.overflow = '';
    if (installBtn) installBtn.focus();
  }

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferredPrompt = e;
    if (installBtn) installBtn.hidden = false;
  });

  window.addEventListener('appinstalled', function () {
    deferredPrompt = null;
    showToast('홈 화면에 앱으로 추가되었습니다');
  });

  if (installBtn) {
    if (isStandalone()) installBtn.hidden = true;
    installBtn.addEventListener('click', function () {
      if (deferredPrompt) {
        deferredPrompt.prompt();
        try {
          deferredPrompt.userChoice.then(function () {}, function () {});
        } catch (err) { /* ignore */ }
        deferredPrompt = null;
      } else {
        openModal();
      }
    });
  }

  if (installModal) {
    $$('[data-close-modal]', installModal).forEach(function (node) {
      node.addEventListener('click', closeModal);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !installModal.hidden) closeModal();
    });
  }

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(function (err) {
        console.warn('Service worker registration failed:', err);
      });
    });
  }

  /* ---------- init ---------- */
  initActivities();
  initReviews();
  initFaq();
  initMiniMap();
})();

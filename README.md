# 맘케어컨설팅 모유수유센터 — 홈페이지 · 모바일 PWA

**MOM CARE CONSULTING** · 구민진 컨설턴트 (간호사(RN) · 국제인증 모유수유전문가 IBCLC)
경기도 성남시 분당구 야탑로 65번길 16, 분당차여성병원 6F · 010-8892-4925 · 100% 예약제

- 라이브: https://choikg9968.github.io/momcare-consulting/
- 저장소: https://github.com/choikg9968/momcare-consulting

## 구성

| 경로 | 설명 |
| --- | --- |
| `index.html` | 홈페이지 전체 (Hero → 전문가 소개 → 산모 후기 → 프로그램(+리플릿 접기) → 전문성 비교 + 차별화 → 활동(구민진 본인 기록만) → Q&A → 예약·오시는 길(미니 지도) 순) |
| `css/style.css` | 디자인 토큰과 반응형 스타일 (크림 `#FAF5EC` · 테라코타 `#9E4B20` · 에스프레소 `#5E2C12`) |
| `js/app.js` | JSON 렌더링 · 필터/아코디언 · 문자 예약 도우미 · 복사/토스트 · PWA 설치 · 서비스 워커 등록 |
| `data/activities.json` | 활동 아카이브 데이터 — 강연·교육 / 수상·경력 / 동영상 / Shorts (구민진 컨설턴트 본인 활동으로 확인된 것만. 여기에 항목을 추가하면 사이트에 자동 반영) |
| `data/reviews.json` | 산모 후기 데이터 — 공개 게시판·블로그 후기 출처 링크 |
| `data/faq.json` | 모유수유 Q&A 데이터 (9문항) |
| `manifest.webmanifest` · `sw.js` | 설치형 PWA 매니페스트 · 오프라인 캐시 서비스 워커 |
| `assets/` | 로고(투명 PNG·WebP), PWA 아이콘, 파비콘, OG 이미지, 안내 리플릿, 히어로 일러스트 |

## 운영 정보 (사이트 반영 내용)

- **운영 시간**: 월·화·수·금·토 08:00 ~ 18:00 (1회 50분 집중 케어 · 10분 정비 · 하루 최대 10명 1:1 예약제)
- **휴무일**: 목요일 · 일요일
- **참고**: 18:00 이후 일정은 사전 문의 시 일부 추가 가능
- **비용**: 전화·문자 문의 (사이트에 금액 미기재)

## 변경 이력

- **v1.2.7 (2026-12-31) — 후기 닉네임 마스킹·토스트/지도 팝업 UI 마감**
  - **후기 닉네임 마스킹**: `data/reviews.json`의 네이버 카페 회원 닉네임 1건을 `토***` 형태로 마스킹(다른 후기의 공개 게시판·강의 후기 표기는 그대로 유지)
  - **토스트 모양 마감**: 긴 문구 토스트가 `left: 50%` + shrink-to-fit 때문에 195px 폭에 갇혀 4줄 타원(`border-radius: 999px`)으로 뜨던 문제 수정 → `width: max-content` · `max-width: min(260px, calc(100% - 32px))` · `border-radius: 14px` · `word-break: keep-all`로 2줄 라운드 바로 표시
  - **지도 줌 버튼 겹침 수정**: Leaflet 줌 컨트롤을 왼쪽 위 → 왼쪽 아래(`bottomleft`)로 이동해 마커 위 팝업과 겹치지 않게 정리(320~430px 모두 겹침 0, 닫기 X·마커 재열기 유지)
  - `css/style.css?v=1.2.7` · `js/app.js?v=1.2.7` · 자산 URL `?v=1.2.7`, Service Worker `momcare-v1.2.7`

- **v1.2.6 (2026-12-31) — QA P1/P2 버그·호환·경량화 패치**
  - **[P1] 모바일 메뉴 바깥 탭 닫기 수정**: `.nav-backdrop`을 `.site-header`(backdrop-filter로 fixed 자손의 containing block이 되던 곳) 안에서 빼내 `body` 직속으로 이동 → 390×844에서 백드롭이 화면 전체(헤더 아래~하단)를 덮고 바깥을 탭하면 메뉴가 닫힘
  - **[P1] 문자 `sms:` iOS 호환 + 클릭 피드백**: iOS/iPadOS는 `sms:<번호>&body=<본문>`, Android 등은 `sms:<번호>?body=<본문>`으로 생성. "문자로 보내기" 클릭 시 토스트로 `문자 앱으로 연결 중이에요. 안 열리면 '메시지 복사'를 이용해 주세요.` 안내
  - **[P1] 입력값 비전송 안내**: 문자 예약 도우미 하단에 `입력하신 내용은 서버로 전송·저장되지 않고 문자 앱으로만 연결됩니다.` 한 줄 추가
  - **[P2] 마감**: 미사용 preconnect `a.basemaps.cartocdn.com` → `tile.openstreetmap.org` 교체 · 앵커 이중 오프셋 해소(`scroll-margin-top` 제거, `scroll-padding-top`만 유지) · 지도 팝업 `closeButton`/`closeOnClick`/`autoClose` 허용(닫기 버튼 34px) · 원문보기 링크·푸터 전화·지도 줌 버튼 터치 타깃 확대(40px) · Service Worker `momcare-v1.2.6`
  - **로고 경량화**: `logo-lockup.png`·`logo-lockup-light.png`를 773×417 → **400×216 손실 리사이즈**(표시 최대 58px×DPR3 = 174px 기준 선명도 유지 확인)하고 무손실 WebP를 병행(`<picture>`), 전송량 341KB → 약 99KB
  - `css/style.css?v=1.2.6` · `js/app.js?v=1.2.6` · 자산 URL `?v=1.2.6`, Service Worker `momcare-v1.2.6`

- **v1.2.5 (2026-12-27) — 전문성 비교표를 한 장으로 압축**
  - `#expertise`(왜 전문가에게 맡겨야 할까요?): 세로로 길게 쌓이던 카드 2장(일반 마사지 / 간호사·IBCLC 직접 케어) → **3열 비교표 한 장**으로 교체
    - 열 구성: `항목`(20%) · `일반 마사지`(36%, muted) · `맘케어`(44%, 에스프레소 `#5E2C12` 헤더 + `#FFF8F0` 강조 열, 굵은 글씨 + 체크)
    - 행 4개: 시술자 · 방식 · 진단 · 목적 (모바일 320px까지 가로 넘침 없이 한 화면에 들어오도록 폰트·패딩 축소)
    - 실제 `<table>` + `scope`(col/row) + `sr-only` caption으로 접근성 유지
  - `css/style.css?v=1.2.5` · `js/app.js?v=1.2.5` · 자산 URL `?v=1.2.5`, Service Worker `momcare-v1.2.5`

- **v1.2.4 (2026-12-27) — 소개 로고 카드 IBCLC 배지·테두리 제거**
  - 전문가 소개 `.logo-card`: 하단 경계 `IBCLC` 배지(`.logo-card-badge`) 삭제, 카드 테두리(`border`)·바깥 그림자(`box-shadow`) 제거 → 리넨 배경 위 매끄러운 둥근 모서리(18px)만 남김
  - 배지가 걸쳐 있던 만큼 과했던 캡션 위 여백 정리(`.logo-caption` margin-top 0, `.about-visual` gap 18px)
  - `css/style.css?v=1.2.4` · `js/app.js?v=1.2.4` · 자산 URL `?v=1.2.4`, Service Worker `momcare-v1.2.4`

- **v1.2.3 (2026-12-27) — 로즈골드 포일 로고로 전체 교체 · 모바일 캐시 갱신 강화**
  - 새 로즈골드/코퍼 포일 로고 원본(`1955…jpg`, 1408×768)에서 자산 파생
    - `assets/logo-lockup-full.jpg` (960×520, 원본 리넨 질감·비율 그대로) — 전문가 소개 섹션 카드
    - `assets/logo-lockup.png` (773×417, 투명 PNG) — 헤더 락업(엠블럼 + 워드마크)
    - `assets/logo-lockup-light.png` (773×417, 투명, 로즈골드→샴페인 크림) — 에스프레소 푸터용 밝은 락업
    - `assets/icon-192.png` · `icon-512.png` · `icon-maskable-512.png` · `apple-touch-icon.png` · `favicon.png` · `favicon-32.png` — 리넨 배경 위 엠블럼
    - `assets/og-image.jpg` (1200×630) — 새 락업 + 구민진 컨설턴트 자격/위치 문구
  - 전문가 소개 섹션: 늘어나던 타원형 `.crest` 프레임 제거 → 원본 비율(960:520) 그대로의 둥근 직사각형 `18px` 카드(`max-width: 360px`), `IBCLC` 배지를 카드 하단 경계 중앙에 배치, 의미 설명 캡션 유지
  - 헤더: 기존 아이콘 + 워드마크 2장 → 투명 락업 1장(데스크톱 58px / 모바일 48px), 푸터: 56px 밝은 락업
  - 이전 로고 파일(`logo-icon.png` · `logo-wordmark*.png` · `logo-full.png`) 삭제
  - **모바일 Chrome 옛 CSS 캐시 문제 해결**: `css/style.css?v=1.2.3` · `js/app.js?v=1.2.3` · 로고/아이콘 URL에 `?v=1.2.3` 부여, Service Worker `momcare-v1.2.3`에서 HTML·CSS·JS·JSON을 **network-first**(`cache: 'no-cache'`)로 전환, `skipWaiting()` + 이전 캐시 전부 삭제 + `clients.claim()`

- **v1.2.2 (2026-12-27) — 로고 원본 비율 복원 · 로고 의미 설명 · 섹션 순서 개편(신뢰 우선 흐름)**
  - 전문가 소개 로고 프레임: 그리드 내용 높이 때문에 세로로 늘어나던 타원(260×343.8)을 정원(1:1, 260×260)으로 고정 — 로고 원본(311×412) 비율 그대로(`object-fit: contain`, 절대 배치)
  - `IBCLC` 배지가 로고 선과 겹치지 않게 프레임 아래 가장자리에 배치, 헤더·푸터 로고 비율도 전수 검증
  - 로고 아래에 의미 설명 추가: `맘케어컨설팅 로고의 의미` — 엄마(M)가 아기를 품에 안고 수유하는 곡선에 ‘엄마 케어 · 엄마 마음케어’(C)의 마음을 담고, 함께 자라는 새싹으로 엄마와 아기의 건강한 시작을 그렸습니다.
  - **홈 섹션 순서를 1안(신뢰 우선 흐름)으로 개편**: 첫 화면(Hero) → 구민진 컨설턴트 소개(`#about`) → 산모 후기(`#reviews`) → 시기별 프로그램(`#programs`) → 전문성 비교(`#expertise`) + 차별점(어두운 섹션) → 활동 내용(`#activities`) → 모유수유 Q&A(`#faq`) → 예약·오시는 길(`#booking`)
    - 배경 교대: Hero(크림) → 소개(흰) → 후기(크림) → 프로그램(흰) → 전문성(크림) → 차별점(어두움) → 활동(흰) → Q&A(크림) → 예약·오시는 길(흰) — 흰 섹션 카드는 크림색, 크림 섹션 카드는 아이보리로 대비 조정
    - 상단 메뉴 순서 통일: `전문가 · 산모 후기 · 프로그램 · 활동 · Q&A · 오시는 길`
  - Service Worker 캐시 `momcare-v1.2.2`로 갱신

- **v1.2.1 (2026-12-27) — 구민진 본인 링크만**
  - 활동 아카이브를 구민진 컨설턴트 본인 활동으로 확인된 항목만 남김: 강연·교육 5건 + 수상·경력 2건 + 공식 유튜브 영상 6편 + Shorts 3편 = 전체 16건
  - 세인트마리여성병원 공식 유튜브(`@stmary00`)에서 사용자 확인(두 장의 표시 스크린샷)으로 구민진 컨설턴트 출연이 확인된 영상만 유지
    - 동영상 6편: `FXgiZkrx40c` · `fUldNFe5IlE` · `YBJoNKid4YM` · `TJIcG-OHme0` · `9CcGsG8rTK8` · `X1ULYMJF-gU`
    - Shorts 3편: `A_lEubs8hOc` · `0ngc340MZ0U` · `r0ecd6qf9Zk`
  - 다른 출연자(빨간 X 표시)로 확인된 영상·Shorts 7편 제거 (`cXskLYMTSSQ` · `9z9k13FmGp4` · `9jhO7mwJ3TA` · `WHte-f2pM_o` · `Twt2YW5v4Uo` · `tgAlZxsctlY` · `1Nn7px_C_Ag`)
  - 미확인 배지 `참고 영상 · 출연 확인 중` 제거 → `구민진 컨설턴트 출연` 표기, 섹션 문구를 `세인트마리여성병원 공식 기록 중 구민진 컨설턴트 본인이 직접 출연·진행한 활동만 모았습니다.`로 변경
  - 필터 칩 `전체 16 / 강연 · 교육 5 / 수상 · 경력 2 / 동영상 6 / Shorts 3`
  - `이달의 친절직원 3회 선정` 카드에 `세인트마리 공지 내 구민진 선정 내역` 주석 표시(병원 공지에는 부서별 선정 직원이 함께 안내됨)
  - 산모 후기 3건(모두 구민진 컨설턴트에 대한 칭찬·후기임을 원문으로 확인), 오시는 길 OSM 미니 지도, 브랜드 표기·v1.1 레이아웃 유지
  - Service Worker 캐시 `momcare-v1.2.1`로 갱신

- **v1.2.0 (2026-12-27) — 영상·숏츠·산모 후기·지도**
  - 활동 아카이브: 필터 `전체 / 강연 · 교육 / 수상 · 경력 / 동영상 / Shorts`, 공식 출처로 확인한 강연 후기 5건 + 이달의 친절직원 3회 선정·경력
  - 세인트마리여성병원 공식 유튜브(`@stmary00`) 영상 6편(hq720 썸네일) + Shorts 6편(oar2 9:16 썸네일) 카드 — 공식 썸네일 핫링크만 사용, 재업로드 없음
  - 유튜브 영상은 출연자 이름이 표기돼 있지 않아 `참고 영상 · 출연 확인 중`으로 표기
  - **산모 후기** 섹션 신설 (`data/reviews.json`): 세인트마리 칭찬해주세요 2건 + 네이버 블로그 공개 후기 1건, 원문 링크·날짜·출처 표기, `후기·상담 문자 보내기` 버튼
  - **오시는 길**: Leaflet + 공식 OpenStreetMap 타일(키 불필요) 미니 지도(232px / 모바일 220px, 타일에 따뜻한 파스텔 CSS 필터, 에스프레소 커스텀 마커·팝업 `맘케어컨설팅 · 분당차여성병원 6F`) + `카카오맵 길안내 / 네이버지도 / 구글지도 / 주소 복사` 버튼
    - CartoDB Voyager 타일은 API 키 없이 요청하면 `API KEY REQUIRED` 플레이스홀더(2KB)가 내려와, 키 없이 동작하는 공식 OSM 타일 + CSS 파스텔 처리로 대체했습니다.
  - 브랜드 표기 통일: `구민진 컨설턴트` + 자격 `간호사(RN) · 국제인증 모유수유전문가(IBCLC)` (문자 미리보기 포함. 후기 원문의 `구민진 선생님`은 원문 그대로 유지)
  - Service Worker 캐시 `momcare-v1.2.0`로 갱신, `data/reviews.json` network-first 추가

- **v1.1.0 (2026-12-27) — 심플화(중복 제거)**
  - Hero: 안내 문구를 `월·화·수·금·토 08:00~18:00 · 목·일 휴무 · 100% 예약제` 한 줄로 통합, 중복 칩(trust-strip) 제거
  - 헤더: 컴팩트 `예약` 버튼 1개(→ #booking), 모바일 하단 바 `전화 / 문자 / 오시는 길`
  - 프로그램: 3개 카드 유지 + 안내 리플릿은 `<details>` 접기 토글(`안내 리플릿 크게 보기`)로
  - 예약·오시는 길 통합: 운영·휴무·정원 요약 박스 1곳 + 문자 예약 도우미 + 주소·지도 링크 (반복 시간/휴무/전화/3단계 카드/중간 CTA 제거)
  - Footer: 로고·이름·주소·전화·앱 추가만 남긴 초간단 구성
  - Service Worker 캐시 `momcare-v1.1.0`로 갱신

## 활동 자료 추가 방법

`data/activities.json`의 `items` 배열에 아래 형태로 항목을 추가하면 활동 아카이브에 바로 표시됩니다.

```json
{
  "id": "lecture-2026-01-example",
  "date": "2026.01",
  "category": "강연 · 교육",
  "title": "특강 제목",
  "subtitle": "주제: 「…」",
  "place": "장소",
  "affiliation": "소속 표기",
  "summary": "한두 줄 요약",
  "link": { "label": "후기 원문 보기", "url": "https://…" }
}
```

- `category`는 `강연 · 교육`, `수상 · 경력`, `동영상`, `Shorts` 중 하나를 사용합니다. 새 분류를 쓰면 `categories` 배열에 추가하세요.
- 계속 구민진 컨설턴트 본인에 대한 공식 출처만 추가해 주세요. (다른 강사·직원·다른 출연자의 기록은 넣지 않습니다)
- YouTube 항목은 `youtubeId`와 `views`, `flag`를 넣고 `link.url`에 유튜브 주소를 적으면 공식 썸네일(`i.ytimg.com/vi/{id}/hq720.jpg` 또는 Shorts `oar2.jpg`) 카드로 표시됩니다. (구민진 컨설턴트 출연이 확인된 영상만 추가)
- 산모 후기는 `data/reviews.json`의 `items` 배열에 `date`, `source`, `title`, `quote`, `url`을 추가하세요. (공개된 실제 후기만, 원문 인용 그대로)
- 이미지가 필요하면 `assets/`에 넣고, `date`/`place` 등 기존 필드를 활용해 주세요.
- 수정 후 커밋·푸시하면 GitHub Pages에 자동 배포됩니다. (서비스 워커는 JSON을 network-first로 받아 즉시 반영)

## 라이브 배포 방법

GitHub Pages는 `gh-pages` 브랜치 루트(`/`)에서 배포됩니다. (피클 GitHub 연결 토큰에 Pages 관리 권한이 없어 Pages API로 `main` 소스를 지정하지 못했고, `gh-pages` 브랜치 푸시로 Pages가 자동 활성화되었습니다.)

```bash
# main에 커밋·푸시한 뒤, 같은 내용을 gh-pages로도 올리면 배포됩니다
git push origin main && git push origin main:gh-pages
```

- 저장소 Settings → Pages → Source를 `Deploy from a branch: main / (root)`로 바꾸시면 이후에는 `git push origin main`만으로 배포됩니다.
- 배포 후 1분 안에 https://choikg9968.github.io/momcare-consulting/ 에 반영됩니다.

## 로컬 미리보기

```bash
python3 -m http.server 8000
# http://localhost:8000/
```

## 준비되어 있는 확장 자리

- 프로필 사진(현재는 브랜드 심볼 크레스트로 대체)
- 상세 약력·경력 연수·자격 세부 정보
- 상세 비용표 (현재는 "전화·문자 문의")
- 카카오톡/네이버 예약 링크 (현재는 전화·문자 예약)

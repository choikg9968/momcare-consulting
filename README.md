# 맘케어컨설팅 모유수유센터 — 홈페이지 · 모바일 PWA

**MOM CARE CONSULTING** · 간호사 · 국제인증 모유수유전문가(IBCLC) 구민진
경기도 성남시 분당구 야탑로 65번길 16, 분당차여성병원 6F · 010-8892-4925 · 100% 예약제

- 라이브: https://choikg9968.github.io/momcare-consulting/
- 저장소: https://github.com/choikg9968/momcare-consulting

## 구성

| 경로 | 설명 |
| --- | --- |
| `index.html` | 홈페이지 전체 (Hero · 전문성 비교 · 프로그램(+리플릿 접기) · 차별화 · 전문가 소개 · 활동 · Q&A · 예약·오시는 길 통합) |
| `css/style.css` | 디자인 토큰과 반응형 스타일 (크림 `#FAF5EC` · 테라코타 `#9E4B20` · 에스프레소 `#5E2C12`) |
| `js/app.js` | JSON 렌더링 · 필터/아코디언 · 문자 예약 도우미 · 복사/토스트 · PWA 설치 · 서비스 워커 등록 |
| `data/activities.json` | 활동 아카이브 데이터 (여기에 항목을 추가하면 사이트에 자동 반영) |
| `data/faq.json` | 모유수유 Q&A 데이터 (9문항) |
| `manifest.webmanifest` · `sw.js` | 설치형 PWA 매니페스트 · 오프라인 캐시 서비스 워커 |
| `assets/` | 로고(투명 PNG), PWA 아이콘, 파비콘, OG 이미지, 안내 리플릿, 히어로 일러스트 |

## 운영 정보 (사이트 반영 내용)

- **운영 시간**: 월·화·수·금·토 08:00 ~ 18:00 (1회 50분 집중 케어 · 10분 정비 · 하루 최대 10명 1:1 예약제)
- **휴무일**: 목요일 · 일요일
- **참고**: 18:00 이후 일정은 사전 문의 시 일부 추가 가능
- **비용**: 전화·문자 문의 (사이트에 금액 미기재)

## 변경 이력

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
  "category": "특강·산모교실",
  "title": "특강 제목",
  "subtitle": "주제: 「…」",
  "place": "장소",
  "affiliation": "소속 표기",
  "summary": "한두 줄 요약",
  "link": { "label": "후기 원문 보기", "url": "https://…" }
}
```

- `category`는 `특강·산모교실`, `교육·상담`, `병원 활동` 중 하나를 사용합니다. 새 분류를 쓰면 `categories` 배열에 추가하세요.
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

# v0.12.0 — 이미 구현된 기능의 확인 가능성 개선

## 확인 가능한 증거

- 첫 화면: 빠른 여행 조건 4개(지역·날짜·시작/종료), 선택 가능한 기본 조건 명시. 입력값이 잘못되면 이전 결과를 유지하며 검증 오류 표시. API 갱신 중 사용자가 입력하던 값도 유지. 고정 예약·필수 일정 추가는 별도 동작.
- [390px 홈](evidence/v012-mobile-home.jpg), [최적 결과](evidence/v012-mobile-result.jpg), [실행 동작 및 시간표](evidence/v012-mobile-actions.jpg), [1440px 홈](evidence/v012-desktop-home.jpg).
- 고정 사례 정적 HTML은 화면과 같은 src/trip.mjs의 알고리즘을 사용하고, data/archive.json의 실제 지정 주 응답과 보존 공간 데이터를 빌드 시 사용한다. 계산 결과 2/4(개별 답변 최선), 3/4(실제 후보 합집합), 4/4(최소 종료 +27분); 고정 일정 2/2. [정적 사례](https://lightmap-6t4.pages.dev/examples/fixed-trip/) · [화면](evidence/v012-case.jpg). 실제 방문 결과 또는 사진 품질 보증이 아님.
- 장소·질문별 이름과 측정 주, 질문별 원문 및 확인된 명소 원문 링크. [탐색 디렉터리](https://lightmap-6t4.pages.dev/explore/) · [화면](evidence/v012-directory.jpg). 45개 페이지별 unique title/description/canonical/OG image 및 sitemap 확인. 검색엔진의 실제 색인/순위를 보증하는 것은 아님.
- 503, 4초 이상 지연, 정상 API 빈 결과와 사용자 재시도: [공개 연결 도움말](https://lightmap-6t4.pages.dev/help/data/). [503](../public/assets/qa-v012/error-503.jpg), [지연](../public/assets/qa-v012/error-slow.jpg), [빈 결과](../public/assets/qa-v012/error-empty.jpg). 오류를 브라우저에서 의도적으로 주입한 것이며 실제 운영 장애를 주장하지 않음.

## 재현 방법

    npm run build
    npm test
    PORT=8012 npm start
    # 다른 셸에서, Python Playwright와 Chromium 설치 후:
    LIGHTMAP_QA_URL=http://localhost:8012/ LIGHTMAP_QA_BROWSER=/path/to/chromium LIGHTMAP_QA_CAPTURE=/path/to/genuine-api-data.json python scripts/verify-v012.py

CAPTURE는 공개 서비스의 /api/data에서 저장한 실제 응답 JSON. 검증 당시 운영 v0.11.0: status=cached / storageStatus=ready / 30 질문-주 / 10주 / 최신 2026-12-27. Chromium 개발 검증에서는 버전 호환을 위해 응답의 version 필드만 0.12.0으로 조정하고 정상 응답은 그대로 재생했다. 새 API 호출을 했다고 주장하지 않는다. 실제 운영 확인은 CAPTURE를 지정하지 않아야 한다. 오류 주입은 CAPTURE 사용 시 독립 브라우저 컨텍스트에서만 실행된다. 로컬 지도 타일이 외부 접속 제한으로 로드되지 않을 수 있으며, 지도 핀·순서 및 외부 경로 링크는 별도로 유지된다.

검증 범위: 390px/320px/1440px 수평 overflow 없음, 첫 화면 CTA, 빠른 입력, 오류 검증, 실제 질문 원문, 고정 일정 최적 결과, 실제 저장 개수, .ics 6개 이벤트, 공유 조건 재실행, JavaScript 비활성화 사례/탐색 페이지, 503·지연·빈 응답 후 정상 복구, 페이지 JavaScript 실행 오류 없음. 데이터 수집이나 최적화 모형 자체는 기존 실제 운영 로직을 유지한다.

npm test는 서버·최적화·실제 자료·번들 UI 회귀 테스트를 포함한다. 테스트 코드 안의 합성 응답은 운영 archive에 포함되지 않는다.

# LightMap v0.10.0 — 화면·발견·오류 처리 검증

## 실제 데이터로 발견 재현

- [고정된 측정 주와 여행 조건으로 바로 실행](https://lightmap-6t4.pages.dev/?city=%EC%84%9C%EC%9A%B8&date=2027-01-01&start=13%3A00&end=17%3A30&goals=front%2Cside%2Csilhouette%2Cblue&question=all&week=2026-12-27&transport=car&shift=30&margin=10&shadow=1&visit=15#journeySection)
- [GenRank 측정 주와 전체 답변](https://lightmap-6t4.pages.dev/api/data) · [국내 관광 명소 질문](https://www.genrank.com/ko-kr/q/travel-attractions-best-general) · [야경 질문](https://www.genrank.com/ko-kr/q/travel-attractions-best-general-3) · [데이트 질문](https://www.genrank.com/ko-kr/q/travel-attractions-best-general-4)
- 2026-12-27 측정, 서울 / 2027-01-01, 13:00–17:30, 270분, 자동차·여유 10분, 각 촬영 15분, 확인된 차폐 반영, 네 목표.
- 위치 연결이 된 답변 11건 중 한 응답만으로 네 목표를 충족한 건수 0건. 개별 답변 최대 2/4: anthropic/claude-haiku-5.5의 국내 관광 명소 질문 답변(연결된 서울 후보 3곳).
- 결합 후보 9곳에서 원래 시각 3/4, 결합 후보를 **바꾸지 않고** 13:27–17:57으로 옮기면 4/4. 원래 종료 전에 블루아워 단독 창도 없음. DDP 17:42–17:57이 최소 15분 조건을 만족. 후보를 합친 효과와 시작 시각을 조정한 효과를 분리한 모델 계산이다.
- 이는 AI 답변 정확도, 실제 관광객 행동 또는 사진 촬영 성공률을 실측한 결과가 아니다. 날씨, 입장 제한 및 실시간 교통은 별도 확인이 필요하다.

## 화면 확인

| 검증 | 확인 내용 | 화면 |
|---|---|---|
| 390×844 첫 화면 | 한 번의 체험 버튼, 현재 측정 주와 연결 상태, 조건 상세 접힘 | [모바일 홈](evidence/mobile-home.jpg) |
| 390×844 결과 | 시간 비교, 놓친 목표/장소/시각, 동일 체류 시간, 근거 링크 | [모바일 여정](evidence/mobile-journey.jpg) |
| 1440×900 | 실제 모델·질문 및 단계별 방문 시간과 동일 제약 조건 | [발견 근거](evidence/desktop-discovery.jpg) |
| 320×700 | 가로 넘침 없음, 체험 결과 확인 | 자동 브라우저 검사 |
| HTTP 503 | 최종 확인 자료 표기, 계산 유지, 다시 확인 후 정상 복구 | [503](evidence/error-503.jpg) |
| 응답 4초 이상 지연 | 기다리는 동안 마지막 확인 자료 활용, 응답 후 정상 복구 | [지연](evidence/error-slow.jpg) |
| 성공하였으나 정상 답변 0건 | 기존 추천·통계 비교 삭제, 자료 없음 안내 | [빈 응답](evidence/error-empty.jpg) |

### 증거의 종류 및 재현 방법

화면은 Chromium의 실제 렌더링(390/320/1440 CSS px)으로 확인했다. 개발 단계에서 공개 v0.9.0의 인증된 GenRank 보존 응답을 재생해 검증한 후, 2027-01-01 공개 v0.10.0에 직접 접속해 실제 서버 응답으로 정상 홈·여정·데이터 발견 화면을 재검증하고 위 정상 화면을 교체했다. 공개 서버는 API 상태 live, KV ready, 10주·30 질문-주·216 정상 답변(2026-12-27 최신 주)이었으며 390px 및 320px 화면에서 동일한 고정 사례를 재현했다. 68개 Node 테스트도 통과했다. 42개 독립 페이지의 제목·canonical 고유성, 설명 및 공유 이미지 존재를 확인했다. 오류·지연·빈 데이터는 공개 배포 환경의 테스트 브라우저 경로에만 주입했고, 복구·빈 결과 처리를 모두 통과했다. 해당 공개 배포 화면도 위 증거에 포함했다. 운영 API, KV, 보존본에는 오류/가상 응답을 저장하지 않는다. 외부 지도 타일은 검증 환경의 네트워크에 의존하며 이 자료는 지도 배경 정상 로딩을 보증하지 않는다.

기본 설치 및 실행:
```sh
npm test
npm run build
npm start
```

별도 터미널(선택적 Chromium 검증, Python Playwright 개발 의존성):
```sh
python -m pip install playwright
python -m playwright install chromium
LIGHTMAP_QA_URL=https://lightmap-6t4.pages.dev/ LIGHTMAP_QA_DIR=/tmp/lightmap-qa python scripts/verify-ui.py
```

정상 브라우저 응답으로 공개 배포를 직접 검사한다. HTTP 503, 지연, 빈 응답은 같은 브라우저에서 격리된 새 컨텍스트에 주입된다. 로컬 서버 검증 시에는 `LIGHTMAP_QA_CAPTURE`에 공개 API의 실제 응답 JSON을 지정할 수 있다. 테스트는 2026-12-27 측정 자료가 유지되는 동안 고정 발견 사례를 재현한다. 파일 내 버전과 동일한 공개 소스가 필요하다.

`npm test`는 분석 로직/GenRank 서버 오류·캐시/번들 UI를 검증한다. DOM 스텁 기반 단위 테스트와 실제 Chromium 화면 테스트의 범위는 다르다. 모바일 OS/기기 전체 실기 검증이나 촬영 현장 실측을 의미하지 않는다.

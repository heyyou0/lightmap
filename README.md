# LightMap — 빛이 드는 시간

**AI가 추천한 관광지 중, 내가 원하는 사진을 찍을 수 있는 위치·시간·방향을 역탐색하는 서비스.** RankRipple과 별개의 새 프로젝트다.

## 현재 개발 범위 / v0.7.1
- 서울·부산·경주·제주·전주·수원·단양·강릉·순천·우도 27개 촬영 사례 (기존 18개 + 검증한 공개 사진 9개). Wikimedia Commons 공개 사진의 카메라 좌표와 피사체 중심 좌표 또는 공개 사진 방위값을 사용한다. 방향만 확인된 사례에 가상 피사체 좌표를 부여하지 않는다. 사진은 960px 썸네일로 저장하며, 원본·작가·라이선스 링크는 개별 가이드에 제공한다.
- 순광, 측광, 노을·역광, 블루아워 유형과 가능한 날짜·시간에 맞는 장소 역탐색. 진북 기준 각도, 일별 태양 고도 그래프와 스크러버, Leaflet/OpenStreetMap 실제 지도, 후보별 색상 핀, 촬영 방향과 태양 위치 표시, Google 스트리트뷰와 카카오 로드뷰 좌표 연결, 카카오맵 목적지 길찾기, 시간별 Open-Meteo 예보 조회.
- **시간 재설계:** 선택한 여행 시간의 길이를 고정하고 가능한 시작 시각 전체(1분 단위)를 탐색한다. 검토된 촬영 지점 수를 최대화하고 동률이면 실제 AI 응답의 포함 건수, 시간 이동량 최소화 순으로 결정한다. 선택한 시간과 대안의 후보 수·추가/제외 장소 및 질문별 실제 AI 답변 수를 보여 준다. 각 지점 최소 5개 연속 1분 관측을 기준으로 삼으며 동시에 모두 방문 가능하다는 뜻은 아니다.
- 질문별 필터와 실측 주차별 기록: 최신 수집 주 또는 사용자가 선택한 과거 측정 주의 정상 API 응답만 추천 후보에 사용한다. 질문·주별 언급/응답 및 미연결 장소를 표시한다. 미수집은 미수집, 정상 응답에서 한 번도 언급되지 않은 경우만 0으로 표시한다.
- 실제 API 응답에서 발견한 장소만 관측 후보로 취급한다. API 수집 전 또는 정상 답변과 촬영 좌표가 연결되지 않은 경우에는 추천 수치·시간 최적화·일정 제안을 제공하지 않는다. 고정 참조 수치는 삭제했다. 최초 커밋의 API archive는 비어 있었고 이후 인증된 실제 API 응답을 자동 수집했다. 가상 응답은 테스트에서만 사용한다.
- 여러 지점의 시간 창과 OSRM 자동차/도보 도로망 시간, 도로 접근 시간, 사용자 추가 여유를 고려해 촬영 순서를 구성한다. 도로망 자료가 없는 경우 보수적 직선거리 기반 근사로 표시하며, 실제 교통·입장시간은 길찾기에서 확인한다. 일정은 브라우저 로컬에 저장하며 .ics 다운로드를 지원한다.

## 검증

`npm test`: 태양 위치, 기준 시간대, 실제 사진 데이터, 질문별 통계, 미수집/0 구분, API 요청·오류·완료 주 캐싱, HTML 번들 동작 테스트. UI 테스트는 브라우저가 아니라 DOM/canvas 스텁으로 실제 번들 JS를 실행하므로 배포 후 휴대폰 실제 렌더링을 별도로 확인한다. 테스트 파일 안에서만 합성 API 응답을 사용하여 추천 결과가 API 내용과 측정 주에 맞춰 달라지는지 검증한다. 운영 데이터에 합성 응답을 포함하지 않는다. 실제 인증된 API 응답 및 배포 검증은 별도로 수행한다.

## 실행
Node.js 24 권장, 외부 npm 런타임 의존성 없음.
```bash
npm test
npm run build
npm start
# http://localhost:8000
```
`preview.html`은 빌드 시 생성하는 오프라인 검토용 HTML(사진 포함). 웹사이트 운영의 핵심 통계는 `/api/data`가 반환하는 API 기반 자료다. 오프라인 파일도 실제 수집된 보존본이 없으면 추천을 표시하지 않는다.

## GenRank 데이터
출처: [GenRank.com](https://www.genrank.com/ko-kr/) 및 [공식 API 문서](https://www.genrank.com/api/v2/docs.md).
- [국내 관광 명소](https://www.genrank.com/ko-kr/q/travel-attractions-best-general)
- [야경 예쁜 명소](https://www.genrank.com/ko-kr/q/travel-attractions-best-general-3)
- [데이트하기 좋은 명소](https://www.genrank.com/ko-kr/q/travel-attractions-best-general-4)

직접 호출:
- `GET /api/v2/runs?language=ko&scope=national&weeks=26`
- `GET /api/v2/questions/{slug}/results?language=ko&week=YYYY-MM-DD`

Cloudflare Pages Function은 서버에서 최신 완료 주의 개별 응답을 직접 읽는다. 6시간 캐시가 만료된 경우 /runs로 최신 완료 주를 확인하고 그 주의 질문별 결과를 직접 재검증한다. 기존 보존본이 있어도 서버 측 재검증을 수행하며, 새 응답을 수신하면 실제 API 응답으로 갱신한다. 오래된 실행 상태라는 헤더가 붙은 응답은 최신 확인에서 제외한다. 캐시와 동시 요청 합치기, 오류/부분 응답 안내 및 검증된 보존본을 제공한다. GitHub Actions workflow가 기존 보존본에 없는 완료 주를 수집하여 점진적으로 가능한 최대 26주를 쌓는다. 실패/빈 응답은 분모에 넣지 않는다. 한 답변에서 같은 장소가 반복 등장해도 한 번만 센다. 공통 패널/공통 질문 조건이 아닌 서로 다른 주를 같은 표본으로 합산하지 않는다.

실제 API 데이터를 받은 뒤에는 질문·주차별 정상 응답 중 검토된 장소가 등장한 답변, 그중 선택한 빛·시간 조건이 맞는 지점이 하나 이상 등장한 답변을 계산한다. 이 통계는 실제 촬영 성공률이나 장소 품질을 뜻하지 않는다.

## 새 Cloudflare Pages 프로젝트 만들기
1. Workers & Pages → Pages → GitHub 저장소 `heyyou0/lightmap` 연결. 기존 RankRipple 프로젝트는 수정하지 않는다.
2. Project name: `lightmap` (이미 사용 중인 이름이면 `lightmap-kr` 등 가용 이름 사용), Production branch: `main`, Framework: None.
3. Build command: `npm run build`, output: `dist`, root: 비워둠. Node 24 권장. Pages Functions는 저장소 루트의 `functions` 디렉터리를 사용한다. 빌드할 때 실제 `data/archive.json`에서 `data/archive.generated.mjs`를 자동 생성해 Cloudflare의 구형 Wrangler 3 번들러와도 호환한다. 생성 파일은 커밋하지 않는다.
4. 프로젝트 Settings → Variables and Secrets → Production Secret: `GENRANK_API_KEY`. 키는 사용자 본인이 입력하고 GitHub 코드나 채팅으로 공유하지 않는다. 현재 공개 주소는 https://lightmap-6t4.pages.dev/ 이다. 환경 변수 `LIGHTMAP_URL`은 실제 Pages 도메인(마지막 슬래시 없이)으로 설정하며 canonical·sitemap·공유 이미지를 생성한다. 화면 사진은 항상 현재 사이트의 /assets/ 경로로 제공된다.
5. (권장) Cloudflare KV namespace를 새로 만들고 같은 Pages 프로젝트에 binding name `LIGHTMAP_DATA`로 연결. 영구 응답 및 전역 최신 확인 캐시를 사용한다. KV를 설정하지 않아도 Pages edge cache와 GitHub 보존본을 사용할 수 있으나 에지 캐시에는 지역별 차이가 있을 수 있다.
6. GitHub repository Settings → Secrets and variables → Actions → New repository secret: `GENRANK_API_KEY`. Actions → Refresh measured GenRank data → Run workflow로 검증된 원본 수집 시작. 첫 확인은 max_questions=3(최신 주), 이후 최대 78까지 선택해 과거 주를 수집한다. 키 없이 실행하면 실패 메시지만 남기고 자료는 변경하지 않는다. 완료 주 목록에 있어도 질문별 API가 404를 반환하면 실제 응답 없음(미제공)으로 기록하고 7일 뒤 재확인하며, 언급률 0으로 집계하지 않는다. 수집 자료는 Actions artifact로 7일간 보관하고 main이 업데이트됐을 때 rebase 후 다시 push한다.
7. 배포 후 `/api/data`에서 version, status(live/cached), source(genrank_api_v2), historyWeeks, records, latest를 확인한다. `/release.json`은 정적 빌드 시점의 자료를 나타낸다. 최초 검토 시 키 미설정 상태라면 재제출하지 않는다.

## 물리 계산·한계
NOAA/Meeus 태양 위치 공식(기하학적 고도)과 지구 구면 방위각을 사용한다. [NOAA Solar Calculator](https://gml.noaa.gov/grad/solcalc/).
- 순광: 카메라 방향과 태양 방향의 수평 차이 145–180°, 태양 고도 10–55°.
- 측광: 65–115°, 고도 8–45°.
- 노을·역광: 0–35°, 고도 −0.8–12°.
- 블루아워: 고도 −8~−4°.
연속 5분 이상 조건이 맞는 구간만 출력한다. 임계값은 프로젝트가 정한 촬영 계획용 근사 기준이다. 산·건물이 햇빛이나 피사체를 가리는지, 인공조명 가동 여부 및 카메라 높이, 기상 상태는 계산하지 않는다. 공개 사진 좌표의 정확성과 현재 보행 가능 여부는 현장 답사가 필요하다. 카메라에서 피사체까지 구면 직선거리이며 도보 이동 경로가 아니다.

## 사진·도구
사진은 src/catalog.mjs의 각 Wikimedia Commons 원본 링크 및 라이선스에 표시한 CC0, CC BY 2.0, CC BY 4.0, CC BY-SA 2.0, CC BY-SA 3.0, CC BY-SA 4.0 저작물을 원본의 리사이즈된 썸네일로 사용한다. 이미지와 코드의 라이선스는 별개다. 외부 사진은 사실적인 촬영 사례의 참고이며 예상 촬영 결과를 합성한 것이 아니다. OpenStreetMap으로 실제 지도와 카카오맵 목적지 링크를 제공하며, Open-Meteo를 선택적 공개 날씨 예보에 사용한다. 
ChatGPT를 기획·소스 개발·검증·문서화에 활용했다. 

### 지도와 빛 모식도 (v0.5)
- 지도는 Leaflet 1.9.4(BSD-2-Clause, public/vendor/LICENSE)와 OpenStreetMap 표준 타일을 사용한다. 지도 데이터 저작권 표시를 지도에 노출하며 타일의 대량 수집이나 사전 로딩은 하지 않는다.
- 카메라 위치의 Google Maps URLs(map_action=pano, viewpoint, heading)와 Kakao 지도 roadview 링크를 생성한다. 제공사 영상의 존재, 가장 가까운 파노라마 위치, 현재 현장 상태는 보장하지 않는다. 별도 지도 API 키 없이 외부 서비스에서 로드뷰를 연다.
- 촬영 방향·태양 방향은 실제 계산 값이며 선의 끝점은 방향 표시용이다. 공식 지오태그가 있는 기존 10개만 피사체 기준점을 표시한다. 밝기 모식도는 각도에 따른 개념 그림이며 실제 촬영 사진을 합성한 것이 아니다.
- 데이터 패널에 KV 연결 상태를 구분해 표시한다. 바인딩 이름은 정확히 LIGHTMAP_DATA여야 하며 단순 환경 변수/문자열은 사용할 수 없다. KV 읽기 오류 시 원본 자료를 덮어쓰지 않고 GitHub 보존본 및 서버 캐시를 사용한다.
- 참고: https://leafletjs.com/examples-v1/quick-start/ · https://operations.osmfoundation.org/policies/tiles/ · https://developers.google.com/maps/documentation/urls/get-started · https://apis.map.kakao.com/web/guide/


## v0.6 심사 기준 개선 (2026-12-31)
- **실사용자:** 여행 전날 또는 여행 중 촬영을 준비하는 사람. 오늘 오후·내일 노을·이번 주말 프리셋 및 최근 계획 다시 열기. 현재 조건의 답변 비교와 시간표가 지도보다 먼저 나온다.
- **실제 데이터 발견:** 같은 방문 날짜·지역·시간·빛을 고정하고, 최대 26개 측정주에 대해 각 주 정상 답변 중 해당 지역의 지오태그 연결 장소가 언급된 답변을 분모로, 조건에 맞는 장소가 하나라도 등장한 답변을 분자로 재계산한다. 미수집/무연결은 비교 불가이며, 서로 다른 AI 패널/방법론의 변화가 실제 여행 수요 변화라는 뜻은 아니다. 실제 답변 사례와 출처 질문·측정 주를 제공한다.
- **두 가지 시간 최적화:** 후보 수 최적화는 5개 연속 1분 관측 기준이다. 방문 시간표 최적화는 15분 연속 촬영, 자동차·도보별 도로망 시간 + 도로 접근 + 사용자 지정 추가 여유, 동일 도시·체류길이·빛 조건을 가정해 가능한 시작 분 전체를 비교하고 방문 지점 수를 최대화한다. 동률이면 가장 가까운 시작 시각을 선택한다. Google Maps 길찾기에서 실제 경로와 시간을 확인한다. 실제 도로 이동시간·개장시간·날씨를 보장하지 않는다.
- **관측 사례:** 실제 2026-12-27 측정 응답을 사용하고 2026-12-31 서울 14:00–16:30 순광, 지점간 30분을 가정하면 관측 지점 6곳 가운데 2곳의 빛 조건이 맞고, 지역 연결 정상 답변 11건 가운데 4건이 적합한 장소를 언급한다. 같은 체류 길이에서 후보 최대화와 방문 최대화의 최적 시각은 서로 다르다. 이 결과는 당시 보존본을 재계산한 예이며 입장·교통·현장 가림을 검증한 일정은 아니다.
- **검증:** 자동 테스트에는 API 실제 요청 경로, 인증/빈 응답/오류, 기존 보존본이 있는 경우에도 최신 질문 재검증, 요청 캐싱, 선택 주별 비교, 시간표 제약, 경로 URL, 실제 페이지 번들·독립 주소 및 로컬 저장을 포함한다. 공개 페이지에는 API 확인 시각, 수신 질문 수 및 서버 JSON 응답 링크가 있다.


## v0.7.0: 실제 도로망과 지형·건물 가림
- `data/spatial.json`은 외부 API에서 실제 수집한 보존 자료로, GenRank API 자료를 대체하지 않는다. `python3 scripts/spatial-refresh.py`는 공개 API를 낮은 빈도로 이용해 별도 갱신한다. 요청에 실패한 위치는 데이터 없음으로 남기거나 마지막 보존 자료를 유지한다.
- 이동: FOSSGIS OSRM의 OSM 기반 car/foot table API에서 같은 지역의 방향별 이동시간(초), 거리(m), 스냅 거리(m)를 보존한다. 도로 접근 거리는 4km/h 도보로 별도 더하고, 사용자 지정 여유가 추가된다. 도로망 응답이 명시적으로 연결 불가이면 일정에서 제외한다. 우도는 배편이 필요한 별도 지역으로 관리한다. 미수집 이동만 보수적 거리×1.5 및 자동차 25km/h·도보 4km/h 근사로 표시한다. 실시간 교통·주차·입장·선박·대중교통은 미지원.
- 고도면: Open-Meteo Elevation API(Copernicus GLO-90, 90m 해상도)의 중심 고도 및 16개 방위 × 6개 거리(100,250,500,1000,2000,4000m) 실측 기반 고도면 표본으로 지평선 고도각을 계산한다. 지구 곡률·대기 굴절·정밀 지형·나무·시설물은 고려하지 않는다.
- 건물: OSM API 0.6 map의 250m 이내 건물 폴리곤을 10도 간격 방위 광선과 교차시켜 height 수치 또는 building:levels×3m 추정 높이를 적용한다. 동일 지반의 평지 근사, 기준 높이 1.6m, 해당 좌표를 포함하는 건물 제외. 피사체 기준점은 자체 건물의 가림으로 오판하지 않도록 25m 이내 교차도 제외한다. 높이 미등록 다각형이 걸리는 방향은 불확실. 층수 추정과 실제 높이 태그 개수를 분리한다. 건물 높이 태그는 공식 측량 보증이 아니며 정확한 피사체 표면 그림자 예측이 아니다.
- 순광/측광은 피사체 기준점(있는 경우), 역광은 카메라 위치, 박명은 직접광 차폐 제외. 카메라 차폐와 피사체 차폐는 서로 다르다. 알려진 차폐만 제외하며, 확인 제한은 별도 표시한다. 전망대 내부 촬영 층 높이는 모르므로 두 전망대의 고도·건물 차폐는 미확인으로 둔다. 위치·방향·사진만 확인된 경우 피사체 좌표는 추정하지 않는다.
- 출처: [Open-Meteo Elevation](https://open-meteo.com/en/docs/elevation-api), [OSM contributors / ODbL](https://www.openstreetmap.org/copyright), [FOSSGIS routing](https://routing.openstreetmap.de/). 공간 스냅샷은 OSM에서 파생된 데이터가 포함되어 ODbL 1.0 조건을 따른다.
- KV 설정 및 GenRank API 수집 경로는 변경하지 않았다.

## v0.7.1: KV 최초 연결 안정화
- 새 KV namespace가 비어 있으면 기존 메모리/edge cache를 사용하지 않고 GenRank API를 재검증해 원본 아카이브와 응답 캐시를 저장한다. 이전 비연결 응답을 KV 연결 성공으로 오인하지 않는다.

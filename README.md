# 만들기 하네스 · ChatGPT + Codex 버전

**ChatGPT에서 무엇을 만들지 정리하고, Codex가 파일을 작성·실행·검증하는 워크숍 스타터입니다.** 7개 역할, 진행 대시보드, 실행 절차와 검증 스크립트를 제공합니다.

칸반 보드, 습관 체크표, 회의 액션 아이템처럼 **한 화면 웹 도구**를 만듭니다. 결과물은 `product/index.html`, `logic.js`, 테스트와 사용법입니다. 외부 패키지·로그인·백엔드 없이 브라우저의 localStorage에 저장합니다. 아직 특정 도구가 구현된 제품은 아닙니다.

진행 상황은 **Build Studio** 대시보드에서 확인합니다. 작업 단계, 역할, 테스트, 미리보기와 활동 기록을 한 화면에 모으고 모바일 화면에도 맞춥니다.

## 5분 안에 시작하기

1. 이 폴더를 Codex의 프로젝트/작업 폴더로 엽니다. 로컬 앱·CLI 또는 이 저장소를 연결한 Codex 클라우드에서 사용합니다. Node.js 20 이상과 Git이 필요합니다. `npm install`과 API 키는 필요 없습니다.
2. ChatGPT의 새 대화에 [`prompts/chatgpt-interview.md`](prompts/chatgpt-interview.md)를 붙이고, 만들고 싶은 도구를 말합니다. 답변이 모이면 “정리해줘”라고 합니다. 반복 사용하려면 [`prompts/chatgpt-project.md`](prompts/chatgpt-project.md)를 ChatGPT 프로젝트 지침에 넣으세요.
3. ChatGPT가 만든 **요구 정리**를 Codex에 붙여 아래처럼 요청합니다.

   ```text
   $build-harness
   아래 요구 정리로 한 화면 웹 도구를 만들어줘.
   테스트와 검토를 마친 결과를 보여주고, 수용 여부는 내가 결정하게 해줘.

   [ChatGPT에서 받은 요구 정리]
   ```

   스킬이 목록에 없으면 프로젝트를 다시 열어보세요. 자동 발견을 지원하지 않는 클라이언트에서는 “`.agents/skills/build-harness/SKILL.md`를 읽고 그 절차로 진행해줘”라고 요청하면 됩니다. 설치되지 않은 플러그인이나 숨겨진 도구가 있다고 가정하지 않습니다.
4. Codex가 `output/`에 근거를 기록하고 `dashboard.html`을 갱신합니다. 로컬에서는 대시보드를 브라우저로 열 수 있습니다. 클라우드에서는 Codex의 진행 보고와 파일을 확인하고, 필요하면 폴더를 내려받아 여세요. 이 템플릿은 클라우드 미리보기 URL을 만들지 않습니다.
5. 완료되면 `product/index.html`과 `output/DELIVERY.md`를 확인하고 수용 여부를 답합니다. **수용은 결과물에 대한 판단입니다. Git 병합·push·배포를 자동 실행하지 않습니다.** 원한다면 후속 요청으로 지정하세요.

ChatGPT를 거치지 않고 Codex에 바로 아이디어를 말해도 됩니다. Codex가 묻기 역할부터 수행합니다. 바로 연습하려면 [`examples/kanban/interview.md`](examples/kanban/interview.md)의 요구 정리를 붙여 넣으세요.

## 구성과 동작

| 구성 | 하는 일 |
|---|---|
| `AGENTS.md` | 프로젝트 공통 작업 규칙 |
| `roles/`와 Codex 스킬 | Codex 한 세션이 7개 역할을 순서대로 수행 |
| 실행 모델 | 사용 중인 Codex 모델 사용 |
| 테스트 게이트 | 실제 Node 테스트 이벤트·종료 코드·skip/TODO 검사 |
| Git 작업 | 기존 저장소 사용, 사용자 작업 보존, 명시적 요청 시 실행 |
| 대시보드 | JSON 상태 파일과 HTML 삽입 이스케이프를 적용한 렌더러 |

역할 분리는 점검 관점을 나누는 절차이며, 서로 독립적인 모델 검증을 보장하지 않습니다. 일반 ChatGPT 대화가 이 폴더를 자동 수정하거나 Codex와 실시간 동기화하지도 않습니다. 요구 정리는 사람이 옮기고, 실행은 Codex가 담당합니다. 실행 방식은 [`docs/workflow.md`](docs/workflow.md)에 있습니다.

## 역할과 기록

| 역할 | 담당 | 주요 기록 |
|---|---|---|
| 묻기 | ChatGPT 또는 Codex | `output/interview.md` |
| 완료 조건 | Codex | `output/contract.json`, `contract.md` |
| 설계 | Codex | `output/design.md` — T1 로직 / T2 화면 / T3 저장 |
| 만들기 | Codex | `product/` |
| 확인 | Codex + Node 테스트 | `output/test-results.json` |
| 검토 | Codex, 최종 사용성은 사람 | `output/review.json`, `gate.json`, `browser-check.md` |
| 전달 | Codex | `product/README.md`, `output/DELIVERY.md` |

## 명령어

모든 명령은 **이 저장소 루트**에서 실행합니다. npm은 Node에 포함된 명령 실행기로만 사용합니다.

```sh
npm test            # 하네스 자체의 회귀 테스트 (product를 만들지 않음)
npm run init        # starter → product 복사와 상태 초기화 (기존 product 덮어쓰기 거부)
npm run check       # product의 실제 테스트 실행, 결과 JSON 저장
npm run dashboard   # output/state.json을 dashboard.html에 반영
npm run gate        # 테스트 재실행 + 완료 조건 + 최신 코드 검토 기록 확인
```

초기 `npm run check`의 로딩 테스트 1개 통과는 시작 상태 확인일 뿐입니다. 요구사항을 충족하는 제품의 완료 판정이 아닙니다. `npm run gate`는 완료 조건과 검토가 없으면 실패하는 것이 정상입니다. 하네스 자체 테스트는 임시 폴더에서 통과·실패·skip·TODO·오래된 검토 등의 경로를 검증합니다.

제품 테스트는 루트의 `npm test`와 다릅니다. 루트 테스트가 통과했다고 만들어진 제품도 통과했다고 보고하지 않습니다. 제품 테스트는 이름이 고유한 최상위 `node:test` 테스트로 작성합니다. 건너뛰기·TODO는 게이트 통과로 인정하지 않습니다.

## 저장과 브라우저 확인

대시보드는 화면을 보고 있을 때 3초마다 새로 고칩니다. 상단의 **갱신 일시정지** 버튼으로 멈추거나 다시 켤 수 있고, 같은 탭에서는 이 선택을 유지합니다. 입력을 시험할 때는 **`product/index.html`을 별도 탭에서 여는 방법**도 있습니다. localStorage의 `file://` 동작은 브라우저에 따라 다르고 차단될 수도 있습니다. 제품은 저장 실패를 사용자에게 알리도록 구현해야 합니다.

필요하면 로컬에서 `python3 -m http.server 8000 --directory product`로 정적 서버를 띄우고 `http://localhost:8000`에서 확인할 수 있습니다. Python은 선택 사항이고 앱 백엔드는 아닙니다. `file://`와 HTTP, 다른 포트는 저장 영역이 다릅니다. 테스트 후 자신이 띄운 서버는 Ctrl+C로 종료하세요.

순수 함수 테스트만으로 DOM 연결·키보드 조작·실제 브라우저 저장을 검증할 수는 없습니다. 브라우저 도구가 있으면 실제 조작을 확인하고, 없으면 전달 문서에 **미실행**으로 표시하고 사람이 확인할 절차를 적습니다.

## 폴더

```text
.agents/skills/build-harness/SKILL.md  Codex 실행 절차
AGENTS.md                            프로젝트 공통 작업 규칙
prompts/                             ChatGPT 인터뷰·프로젝트·인계 프롬프트
roles/                               7개 역할별 기준
scripts/                             초기화·테스트·게이트·렌더러
starter/                             빈 제품의 시작 파일
examples/kanban/                      입력과 완료 조건 예시 (실제 실행 결과 아님)
dashboard/template.html              대시보드 템플릿
dashboard.html                       로컬에서 열 수 있는 대시보드
test/                                하네스 회귀 테스트
product/ · output/                   하네스 실행 후 생성
```

이 파일들은 프로젝트용 템플릿입니다. ChatGPT GPT 스토어 앱이나 OpenAI 공식 플러그인 등록 파일은 포함하지 않습니다.

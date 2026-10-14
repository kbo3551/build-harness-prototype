# 검토

완료 조건과 실제 최종 파일을 다시 읽는다. 구현 중의 자신감이나 과거 테스트 결과 대신 현재 근거를 사용한다. 같은 Codex 세션의 다른 역할이므로 독립 모델 검토라고 주장하지 않는다.

루브릭마다 범위, DOM 이벤트와 공개 함수 연결, 사용자 입력 표시, 저장 실패 안내를 검토한다. Node 함수 테스트가 보장하지 않는 실제 화면·새로고침·키보드 동작은 브라우저 도구로 확인한다. 사용할 도구가 없으면 `output/browser-check.md`에 미실행 사유와 사람이 따라 할 체크리스트를 쓴다. 실행하지 않은 브라우저 검사를 pass라고 적지 않는다.

모든 제품 파일(README 포함)을 마무리한 뒤 `npm run check`로 얻은 `output/test-results.json`의 fingerprint와 contractFingerprint를 기록한다. 둘은 각각 제품 파일과 완료 조건 파일의 해시다. 다음은 형식 예시이며 통과 기록으로 복사하지 않는다.

```json
{
  "fingerprint": "실제 test-results.json의 fingerprint",
  "contractFingerprint": "실제 test-results.json의 contractFingerprint",
  "checks": [
    { "condition": "C8", "result": "pass", "note": "실제 읽은 파일·함수·행동에 대한 구체적인 근거" }
  ],
  "verdict": "pass",
  "rework": [],
  "opinion": "남은 한계와 사람이 확인할 것"
}
```

위 checks에는 계약의 모든 rubric ID를 정확히 한 번씩 넣는다. 하나라도 미충족 또는 미확인이면 fail로 기록하고 재작업을 요청한다. 필수 브라우저 검증을 계약의 루브릭에 명시했다면 미실행은 fail이다. 제품 파일을 바꾸면 새 해시로 다시 검토한다. 마지막에 `npm run gate`를 실행한다. 자동 게이트는 이 판단의 기록과 최신성을 확인하며 판단 자체의 정확성을 증명하지 않는다.

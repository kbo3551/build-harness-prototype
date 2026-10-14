'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { init, render, runTests, gate, fingerprint, contractFingerprint, validateContract } = require('../scripts/harness.cjs');
const source = path.resolve(__dirname, '..');

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'build-harness-test-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  for (const dir of ['starter', 'dashboard']) fs.cpSync(path.join(source, dir), path.join(root, dir), { recursive: true });
  init(root);
  return root;
}
function put(root, file, value) { fs.writeFileSync(path.join(root, file), typeof value === 'string' ? value : JSON.stringify(value)); }
function get(root, file) { return JSON.parse(fs.readFileSync(path.join(root, file), 'utf8')); }
function ready(root) {
  put(root, 'product/logic.js', `'use strict';\nconst Logic = { add: (a, b) => a + b };\nif (typeof window !== 'undefined') window.Logic = Logic;\nif (typeof module !== 'undefined') module.exports = Logic;\n`);
  put(root, 'product/test/logic.test.js', `const test=require('node:test'); const assert=require('node:assert/strict'); const L=require('../logic');
test('양수 합',()=>assert.equal(L.add(1,2),3));
test('음수 합',()=>assert.equal(L.add(-1,-2),-3));
test('영 합',()=>assert.equal(L.add(0,0),0));`);
  put(root, 'output/contract.json', { conditions: ['양수 합', '음수 합', '영 합'].map((name, i) =>
    ({ id: `C${i + 1}`, kind: 'test', description: name, testName: name })).concat({ id: 'C4', kind: 'rubric', description: '외부 연결 없음' }) });
  put(root, 'output/review.json', { fingerprint: fingerprint(root), contractFingerprint: contractFingerprint(root), verdict: 'pass', checks: [{ condition: 'C4', result: 'pass', note: '테스트 fixture의 HTML과 JS에 외부 연결이 없다.' }] });
}

test('초기화는 스타터를 복사하고 기존 결과물을 덮어쓰지 않는다', t => {
  const root = fixture(t);
  const target = path.join(root, 'product/logic.js');
  fs.appendFileSync(target, '\n// user work\n');
  assert.throws(() => init(root), /이미 있습니다/);
  assert.match(fs.readFileSync(target, 'utf8'), /user work/);
  assert.equal(fs.existsSync(path.join(root, 'product/.git')), false);
});

test('시작 테스트 1개는 실행되지만 계약 없는 제품은 게이트를 통과하지 못한다', t => {
  const root = fixture(t), report = runTests(root);
  assert.equal(report.valid, true);
  assert.equal(report.pass, 1);
  assert.equal(report.names[0].name, 'logic.js가 로드된다');
  assert.equal(gate(root).verdict, 'fail');
});

test('실제 테스트와 현재 코드 검토가 있는 fixture는 게이트를 통과한다', t => {
  const root = fixture(t); ready(root);
  const result = gate(root);
  assert.equal(result.verdict, 'pass', JSON.stringify(result));
  assert.equal(get(root, 'output/test-results.json').pass, 3);
  assert.equal(get(root, 'output/state.json').approval.pending, true);
});

test('테스트 실패는 CLI 종료 코드와 게이트 실패로 전파된다', t => {
  const root = fixture(t); ready(root);
  fs.appendFileSync(path.join(root, 'product/test/logic.test.js'), "\ntest('실패',()=>assert.equal(1,2));");
  const run = spawnSync(process.execPath, [path.join(source, 'scripts/harness.cjs'), 'test'], { cwd: root, encoding: 'utf8' });
  assert.equal(run.status, 1);
  assert.equal(JSON.parse(run.stdout).fail, 1);
  assert.equal(gate(root).verdict, 'fail');
});

for (const kind of ['skip', 'todo']) test(`${kind}는 통과로 세지 않고 게이트를 막는다`, t => {
  const root = fixture(t); ready(root);
  fs.appendFileSync(path.join(root, 'product/test/logic.test.js'), `\ntest.${kind}('미완료',()=>{});`);
  const report = runTests(root);
  assert.equal(report.valid, false);
  assert.equal(report.pass, 3);
  assert.equal(report[kind === 'skip' ? 'skipped' : 'todo'], 1);
  assert.equal(gate(root).verdict, 'fail');
});

test('테스트 이름이 주석에만 있으면 완료 조건을 충족하지 않는다', t => {
  const root = fixture(t); ready(root);
  const file = path.join(root, 'product/test/logic.test.js');
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace("test('양수 합'", "// 양수 합\ntest('다른 이름'"));
  const result = gate(root);
  assert.equal(result.checks.find(c => c.condition === 'C1').result, 'fail');
});

test('완료 조건 이름이 중복 실행되어도 통과하지 않는다', t => {
  const root = fixture(t); ready(root);
  fs.appendFileSync(path.join(root, 'product/test/logic.test.js'), "\ntest('양수 합',()=>assert.equal(L.add(2,2),4));");
  const result = gate(root);
  assert.equal(result.checks.find(c => c.condition === 'C1').result, 'fail');
});

test('제품 README 변경도 오래된 검토를 무효화한다', t => {
  const root = fixture(t); ready(root);
  fs.appendFileSync(path.join(root, 'product/README.md'), '\n사용법 변경\n');
  const result = gate(root);
  assert.equal(result.checks.find(c => c.condition === 'review').result, 'fail');
});

test('과거 테스트 JSON을 위조해도 게이트는 테스트를 다시 실행한다', t => {
  const root = fixture(t); ready(root);
  put(root, 'output/test-results.json', { valid: true, pass: 999 });
  fs.appendFileSync(path.join(root, 'product/test/logic.test.js'), "\ntest('실패',()=>assert.fail('broken'));");
  assert.equal(gate(root).verdict, 'fail');
  assert.equal(get(root, 'output/test-results.json').fail, 1);
});

test('미허용 파일과 외부 연결 패턴을 감지한다', t => {
  const root = fixture(t); ready(root);
  put(root, 'product/extra.js', '');
  fs.appendFileSync(path.join(root, 'product/index.html'), '<script src="https://example.com/app.js"></script>');
  const result = gate(root);
  assert.equal(result.checks.find(c => c.condition === 'files').result, 'fail');
  assert.equal(result.checks.find(c => c.condition === 'offline-static').result, 'fail');
});

test('검토 근거가 없거나 루브릭이 누락되면 실패한다', t => {
  const root = fixture(t); ready(root);
  put(root, 'output/review.json', { fingerprint: fingerprint(root), contractFingerprint: contractFingerprint(root), verdict: 'pass', checks: [] });
  assert.equal(gate(root).checks.find(c => c.condition === 'review').result, 'fail');
});

test('대시보드 JSON은 닫는 script와 치환 문자열을 안전하게 보존한다', t => {
  const root = fixture(t), state = get(root, 'output/state.json');
  state.title = '</script><script>alert(1)</script> $&';
  put(root, 'output/state.json', state); render(root);
  const html = fs.readFileSync(path.join(root, 'dashboard.html'), 'utf8');
  assert.equal(html.includes(state.title), false);
  const embedded = html.match(/<script id="state" type="application\/json">([\s\S]*?)<\/script>/)[1];
  assert.equal(JSON.parse(embedded).title, state.title);
});

test('계약의 중복 ID와 잘못된 유형을 거절한다', () => {
  assert.throws(() => validateContract({ conditions: [{ id: 'C1', description: 'x', kind: 'unknown' }] }), /kind/);
  assert.throws(() => validateContract({ conditions: [
    { id: 'C1', description: 'x', kind: 'test', testName: 'a' },
    { id: 'C1', description: 'y', kind: 'test', testName: 'b' }
  ] }), /ID/);
});

test('빈 테스트 파일은 0개 실행으로 보고하고 실패시킨다', t => {
  const root = fixture(t);
  put(root, 'product/test/logic.test.js', '// 테스트 없음\n');
  const result = runTests(root);
  assert.equal(result.total, 0);
  assert.equal(result.valid, false);
});

test('테스트 파일 구문 오류는 실행 실패로 기록한다', t => {
  const root = fixture(t);
  put(root, 'product/test/logic.test.js', 'test( { invalid');
  const result = runTests(root);
  assert.equal(result.valid, false);
  assert.notEqual(result.exitCode, 0);
});

test('완료 조건 변경은 기존 리뷰를 무효화한다', t => {
  const root = fixture(t); ready(root);
  const contract = get(root, 'output/contract.json');
  contract.conditions[3].description = '새 브라우저 검증 요구';
  put(root, 'output/contract.json', contract);
  assert.equal(gate(root).checks.find(c => c.condition === 'review').result, 'fail');
});

test('다시 검사할 때 이전 수용 상태와 게이트 표시를 초기화한다', t => {
  const root = fixture(t); ready(root);
  const state = get(root, 'output/state.json');
  state.result.accepted = true; state.approval.pending = true;
  state.checks = [{ condition: 'old', result: 'pass' }];
  put(root, 'output/state.json', state);
  runTests(root);
  const next = get(root, 'output/state.json');
  assert.equal(next.result.accepted, false);
  assert.equal(next.approval.pending, false);
  assert.deepEqual(next.checks, []);
});

test('외부 의존성을 추가한 package.json은 게이트에서 거절한다', t => {
  const root = fixture(t); ready(root);
  const pkg = get(root, 'product/package.json'); pkg.dependencies = { unwanted: '1.0.0' };
  put(root, 'product/package.json', pkg);
  assert.equal(gate(root).checks.find(c => c.condition === 'fixed-config').result, 'fail');
});

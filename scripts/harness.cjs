'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');

const FILES = ['.gitignore', 'README.md', 'index.html', 'logic.js', 'package.json', 'test/logic.test.js'];
const ROLES = [['interviewer', '묻기'], ['contract-writer', '완료 조건'], ['designer', '설계'],
  ['developer', '만들기'], ['tester', '확인'], ['reviewer', '검토'], ['writer', '전달']];
function read(root, file) { return JSON.parse(fs.readFileSync(path.join(root, file), 'utf8')); }
function write(root, file, value) {
  const target = path.join(root, file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, JSON.stringify(value, null, 2) + '\n');
}
function initialState() {
  return { title: 'ChatGPT + Codex · 만들기 하네스', startedAt: '', updatedAt: '', stage: 1,
    stages: ['준비', '완료 조건', '설계', '만들기·확인', '검토', '전달', '받아들이기']
      .map((name, i) => ({ id: i + 1, name })),
    now: null, crew: ROLES.map(([role, label]) => ({ role, label, status: '대기', runs: 0, last: '' })),
    tasks: [], tests: {}, checks: [], commits: [], files: [], log: [], preview: 'starter/index.html',
    approval: { pending: false, question: '' }, result: { branch: '', delivery: 'output/DELIVERY.md', accepted: false } };
}
function render(root) {
  const state = fs.existsSync(path.join(root, 'output/state.json')) ? read(root, 'output/state.json') : initialState();
  // JSON is embedded in HTML: a user-supplied title must not close the script tag.
  const json = JSON.stringify(state).replace(/</g, '\\u003c').replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  const template = fs.readFileSync(path.join(root, 'dashboard/template.html'), 'utf8');
  if (template.split('__STATE_JSON__').length !== 2) throw new Error('대시보드 템플릿의 상태 자리표시자는 하나여야 합니다.');
  fs.writeFileSync(path.join(root, 'dashboard.html'), template.replace('__STATE_JSON__', () => json));
}
function walk(dir, base = '') {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const rel = base ? `${base}/${e.name}` : e.name;
    if (e.isSymbolicLink()) throw new Error(`심볼릭 링크는 결과물에 허용하지 않습니다: ${rel}`);
    return e.isDirectory() ? walk(path.join(dir, e.name), rel) : [rel];
  }).sort();
}
function fingerprint(root) {
  const dir = path.join(root, 'product');
  const hash = crypto.createHash('sha256');
  for (const file of walk(dir)) {
    const bytes = fs.readFileSync(path.join(dir, file));
    hash.update(JSON.stringify([file, bytes.length])); hash.update(bytes);
  }
  return hash.digest('hex');
}
function contractFingerprint(root) {
  const file = path.join(root, 'output/contract.json');
  return fs.existsSync(file) ? crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex') : null;
}
function init(root) {
  if (fs.existsSync(path.join(root, 'product'))) throw new Error('product/가 이미 있습니다. 기존 작업을 계속하세요. 초기화는 덮어쓰지 않습니다.');
  if (fs.existsSync(path.join(root, 'output/state.json'))) throw new Error('기존 output/state.json을 보존합니다. 별도 폴더에서 새 실행을 시작하세요.');
  fs.cpSync(path.join(root, 'starter'), path.join(root, 'product'), { recursive: true, errorOnExist: true, force: false });
  const state = initialState();
  state.startedAt = state.updatedAt = new Date().toTimeString().slice(0, 8);
  state.preview = 'product/index.html';
  write(root, 'output/state.json', state); render(root);
  return { initialized: true, next: 'output/interview.md와 output/contract.json을 작성하세요.' };
}
function runTests(root) {
  if (!fs.existsSync(path.join(root, 'product/test/logic.test.js'))) throw new Error('먼저 npm run init을 실행하세요.');
  const before = fingerprint(root);
  // A fresh test runner must not inherit Node's internal nested-runner protocol.
  const childEnv = { ...process.env };
  delete childEnv.NODE_TEST_CONTEXT;
  const run = spawnSync(process.execPath, ['--test', '--test-reporter', path.join(__dirname, 'reporter.cjs'), 'test/logic.test.js'],
    { cwd: path.join(root, 'product'), env: childEnv, encoding: 'utf8', timeout: 60000, maxBuffer: 4 * 1024 * 1024 });
  let data = {};
  try { data = JSON.parse(run.stdout); } catch { /* Recorded as an invalid run below. */ }
  const names = Array.isArray(data.tests) ? data.tests : [];
  const report = { timestamp: new Date().toISOString(), fingerprint: before, contractFingerprint: contractFingerprint(root), exitCode: run.status,
    pass: names.filter(t => t.ok && !t.skipped && !t.todo).length,
    fail: names.filter(t => !t.ok && !t.skipped && !t.todo).length,
    skipped: names.filter(t => t.skipped).length, todo: names.filter(t => t.todo).length,
    total: names.length, names, stderr: run.stderr || '', error: run.error?.message || null };
  report.valid = run.status === 0 && names.length > 0 && report.fail === 0 &&
    report.skipped === 0 && report.todo === 0 && before === fingerprint(root);
  write(root, 'output/test-results.json', report);
  if (fs.existsSync(path.join(root, 'output/state.json'))) {
    const state = read(root, 'output/state.json'); state.tests = report;
    state.checks = []; state.approval.pending = false; state.result.accepted = false;
    state.held = !report.valid;
    state.updatedAt = new Date().toTimeString().slice(0, 8);
    write(root, 'output/state.json', state); render(root);
  }
  return report;
}
function validateContract(contract) {
  if (!Array.isArray(contract.conditions)) throw new Error('contract.json에 conditions 배열이 필요합니다.');
  const ids = new Set(), names = new Set();
  for (const c of contract.conditions) {
    if (!/^C[1-9][0-9]*$/.test(c.id) || ids.has(c.id) || !c.description?.trim()) throw new Error('조건 ID 또는 설명이 잘못되었습니다.');
    ids.add(c.id);
    if (c.kind === 'test') {
      if (typeof c.testName !== 'string' || !c.testName.trim() || names.has(c.testName)) throw new Error('테스트 이름은 비어 있지 않고 고유해야 합니다.');
      names.add(c.testName);
    } else if (c.kind !== 'rubric') throw new Error('조건 kind는 test 또는 rubric입니다.');
  }
  const rubric = contract.conditions.filter(c => c.kind === 'rubric').length;
  if (names.size < 3 || names.size > 7 || rubric < 1 || rubric > 2) throw new Error('자동 조건 3~7개와 루브릭 1~2개가 필요합니다.');
}
function gate(root) {
  const report = runTests(root); // Never approve an old test report.
  const checks = [{ condition: 'execution', result: report.valid ? 'pass' : 'fail', note: '실행 종료 코드·실제 테스트·skip/TODO·실행 중 파일 변경 확인' }];
  let contract;
  try { contract = read(root, 'output/contract.json'); validateContract(contract); }
  catch (e) { checks.push({ condition: 'contract', result: 'fail', note: e.message }); }
  if (contract && !checks.some(c => c.condition === 'contract')) {
    for (const c of contract.conditions.filter(c => c.kind === 'test')) {
      const matches = report.names.filter(t => t.name === c.testName);
      checks.push({ condition: c.id, result: matches.length === 1 && matches[0].ok && !matches[0].skipped && !matches[0].todo ? 'pass' : 'fail', note: c.testName });
    }
  }
  const files = walk(path.join(root, 'product'));
  checks.push({ condition: 'files', result: JSON.stringify(files) === JSON.stringify([...FILES].sort()) ? 'pass' : 'fail', note: '정해진 결과물 파일 6개만 존재' });
  const fixed = ['package.json', '.gitignore'].every(file => fs.existsSync(path.join(root, 'product', file)) && fs.readFileSync(path.join(root, 'product', file), 'utf8') === fs.readFileSync(path.join(root, 'starter', file), 'utf8'));
  checks.push({ condition: 'fixed-config', result: fixed ? 'pass' : 'fail', note: '제품 의존성·실행 설정이 스타터와 동일' });
  const html = fs.readFileSync(path.join(root, 'product/index.html'), 'utf8');
  const js = fs.readFileSync(path.join(root, 'product/logic.js'), 'utf8');
  const forbidden = /https?:\/\/|\bfetch\s*\(|\bXMLHttpRequest\b|\bWebSocket\b|console\s*\.\s*log\s*\(|(?:src|href)\s*=\s*["']\/\//i;
  const localScript = /<script\s+src=["']logic\.js["']\s*>\s*<\/script>/i.test(html);
  checks.push({ condition: 'offline-static', result: localScript && !forbidden.test(html + '\n' + js) ? 'pass' : 'fail', note: '외부 연결의 흔한 패턴과 로컬 script 참조 확인. 완전한 네트워크·보안 검증은 아님' });
  try {
    const review = read(root, 'output/review.json');
    const rubric = contract?.conditions?.filter(c => c.kind === 'rubric') || [];
    const ok = review.fingerprint === report.fingerprint && review.contractFingerprint === report.contractFingerprint && review.verdict === 'pass' && rubric.length > 0 && rubric.every(c => {
      const matched = Array.isArray(review.checks) ? review.checks.filter(r => r.condition === c.id) : [];
      return matched.length === 1 && matched[0].result === 'pass' && typeof matched[0].note === 'string' && matched[0].note.trim();
    });
    checks.push({ condition: 'review', result: ok ? 'pass' : 'fail', note: '현재 결과물 해시에 대한 루브릭 판정과 근거 확인' });
  } catch (e) { checks.push({ condition: 'review', result: 'fail', note: '검토 기록이 없거나 읽을 수 없습니다: ' + e.message }); }
  const result = { timestamp: new Date().toISOString(), fingerprint: report.fingerprint, contractFingerprint: report.contractFingerprint,
    verdict: checks.every(c => c.result === 'pass') ? 'pass' : 'fail', checks };
  write(root, 'output/gate.json', result);
  if (fs.existsSync(path.join(root, 'output/state.json'))) {
    const state = read(root, 'output/state.json'); state.checks = checks;
    state.held = result.verdict !== 'pass';
    state.approval.pending = result.verdict === 'pass';
    state.approval.question = result.verdict === 'pass' ? '이 결과물을 받아들일까요? (병합·배포는 별도)' : '';
    write(root, 'output/state.json', state); render(root);
  }
  return result;
}
function main() {
  const command = process.argv[2], root = process.cwd();
  try {
    let result;
    if (command === 'init') result = init(root);
    else if (command === 'test') result = runTests(root);
    else if (command === 'gate') result = gate(root);
    else if (command === 'render') { render(root); result = { rendered: 'dashboard.html' }; }
    else throw new Error('사용법: node scripts/harness.cjs init|test|gate|render (저장소 루트에서 실행)');
    console.log(JSON.stringify(result, null, 2));
    if (result.valid === false || result.verdict === 'fail') process.exitCode = 1;
  } catch (e) { console.error(e.message); process.exitCode = 1; }
}
if (require.main === module) main();
module.exports = { init, render, runTests, gate, fingerprint, contractFingerprint, validateContract };

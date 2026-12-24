// Offline contract tests. All tools are fixtures; only synthetic keys are used.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { constants, generateKeyPairSync, privateDecrypt, randomUUID } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { parse } from 'yaml';

const read = (file) => readFileSync(file, 'utf8');
const image = 'ghcr.io/stationpc-technology/stationospro-docs@sha256:' + 'a'.repeat(64);
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const secret = randomUUID();
const key = 'DEEPSEEK_API_KEY';
const base = 'FEEDBACK_API_URL=https://example.invalid\nFEEDBACK_API_TOKEN=dummy\nOTHER=preserved\n';

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'deploy-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = (file) => join(dir, file);
  const put = (file, value) => writeFileSync(path(file), value, { mode: 0o600 });
  const mock = (file, code) => writeFileSync(path(file), '#!/bin/sh\nset -eu\n' + code, { mode: 0o700 });
  put('base.env', base);
  put('public', publicKey.export({ type: 'spki', format: 'pem' }));
  put('calls', '');
  const env = {
    PATH: dir + ':/usr/bin:/bin', HOME: dir, ENV_FILE: path('base.env'),
    IMAGE: image, ALIYUN_REGION: 'test-1', ECS_INSTANCE_ID: 'i-test1',
  };
  // PUBLIC DATA ONLY: emulate the CLI response and capture the transport payloads.
  writeFileSync(path('aliyun'), '#!' + process.execPath + '\n' + String.raw`
const fs = require('node:fs');
const args = process.argv.slice(2);
const mode = process.env.MODE;
const here = process.env.HOME + '/';
if (process.env.DEEPSEEK_API_KEY) process.exit(5);
const value = (name) => args[args.indexOf(name)+1];
const out = (obj) => console.log(JSON.stringify(obj));
const InstanceId = 'i-test1';
if (args[1] === 'DescribeCloudAssistantStatus') {
  out({InstanceCloudAssistantStatusSet:{InstanceCloudAssistantStatus:[{
    InstanceId, CloudAssistantStatus:'true', CloudAssistantVersion: mode === 'old' ? '2.2.3.397' : '2.2.3.398'
  }]}});
} else if (args[1] === 'RunCommand') {
  const payload = value('--CommandContent');
  if (payload.length > 24576 || value('--ContentEncoding') !== 'Base64') process.exit(6);
  const script = Buffer.from(payload, 'base64').toString();
  const id = script.includes('data-encryption -g -t 300 --json') ? 'pair' : 'deploy';
  fs.writeFileSync(here + id, script);
  out({InvokeId:id});
} else if (args[1] === 'DescribeInvocationResults') {
  const now = Math.floor(Date.now()/1000);
  if (mode === 'transient' && !fs.existsSync(here+'retry')) {
    fs.writeFileSync(here+'retry', '');
    console.error('NEVER_PRINT');
    process.exit(1);
  }
  const Output = value('--InvokeId') === 'pair' ? JSON.stringify({
    publicKey: mode === 'invalid' ? 'bad' : fs.readFileSync(here+'public','utf8'),
    createdTimestamp:now, expiredTimestamp:now + (mode === 'expired' ? 2 : 300),
    id:mode === 'inject' ? "bad';false" : 't-test'
  }) : 'NEVER_PRINT';
  out({Invocation:{InvocationResults:{InvocationResult:[{
    InstanceId, InvocationStatus:mode === 'failed' ? 'Failed' : 'Success',
    ExitCode:mode === 'nonzero' ? 1 : 0, Output, ErrorInfo:'NEVER_PRINT'
  }]}}});
} else process.exit(7);
`, { mode: 0o700 });
  for (const tool of ['sleep', 'flock']) mock(tool, 'exit 0');
  mock('stat', 'echo "$(id -u):600"');
  mock('timeout', 'shift; exec "$@"');
  mock('mv', 'test "$MODE" != commit; exec /bin/mv "$3" "$4"');
  mock('curl', 'test "$MODE" != unhealthy; echo 200');
  mock('aliyun-service', `
echo "$*" >> "$HOME/calls"
if [ "$2" = -d ]; then
  echo NEVER_PRINT >&2
  case "$MODE" in
    decrypt) cat; exit 1 ;;
    empty) exit 0 ;;
    *) cat ;;
  esac
else
  test "$2" = --remove-keypair
  test "$MODE" != cleanup
fi
`);
  mock('docker', `
echo "$*" >> "$HOME/calls"
case "$1" in
  ps)
    case "$*" in
      *rollback*|*preview-next*) ;;
      *) echo abc123 ;;
    esac ;;
  pull) test "$MODE" != pull ;;
  exec) test "$MODE" != probe ;;
  run)
    name=$4
    shift 4
    if [ "$1" = --restart ]; then shift 4; fi
    test "$1" = --env-file && test "$2" = "$HOME/base.env"
    if [ "$3" = --env-file ]; then cp "$4" "$HOME/injected"; fi
    if [ "$name" = stationnas-docs ] && [ "$MODE" = run ]; then echo NEVER_PRINT >&2; exit 1; fi ;;
  compose)
    case "$*" in
      *' up '*) echo NEVER_PRINT >&2; test "$MODE" != preview ;;
    esac ;;
esac
`);
  function run(command, args, extra = {}, success = true, input) {
    const result = spawnSync(command, args, {
      env: { ...env, MODE: '', ...extra }, input, encoding: 'utf8', timeout: 15000,
    });
    const output = result.stdout + result.stderr + read(path('calls'));
    assert.ok(!output.includes('NEVER_PRINT') && !output.includes(secret), 'sensitive output or arguments');
    assert.ok(!result.error && (success ? result.status === 0 : result.status > 0), 'unexpected exit: ' + result.status);
  }
  const send = (extra = {}, ok = true) =>
    run(process.execPath, ['scripts/deploy/cloud-assistant.mjs'], { [key]: secret, ...extra }, ok);
  const remote = (mode = '', ok = true, input = secret) =>
    run('/bin/bash', [path('deploy')], { MODE: mode }, ok, input);
  return { put, path, run, send, remote, calls: () => read(path('calls')) };
}

test('only protected main deployments receive the repository secret and branch OIDC', () => {
  const workflow = parse(read('.github/workflows/deploy.yml'));
  assert.deepEqual(Object.keys(workflow.on).sort(), ['push', 'workflow_dispatch']);
  assert.deepEqual(workflow.on.push.branches, ['main']);
  const input = workflow.on.workflow_dispatch.inputs.build_only;
  assert.equal(input.type, 'boolean');
  assert.equal(input.default, false);

  const { deploy, 'build-and-push': build } = workflow.jobs;
  assert.equal(deploy.environment, undefined);
  assert.equal(deploy.needs, 'build-and-push');
  assert.equal(deploy.permissions['id-token'], 'write');
  assert.equal(build.permissions['id-token'], undefined);
  const guard = build.steps[0];
  assert.equal(guard.if, '${{ !inputs.build_only }}');
  for (const ref of ['refs/heads/main', 'refs/heads/Main', 'refs/tags/main']) {
    const result = spawnSync('/bin/sh', ['-c', guard.run], { env: { GITHUB_REF: ref } });
    assert.equal(result.status, ref === 'refs/heads/main' ? 0 : 1);
  }
  const handoff = deploy.steps.at(-1);
  assert.match(handoff.run, /node scripts\/deploy\/cloud-assistant\.mjs/);
  assert.deepEqual(handoff.env, {
    DEEPSEEK_API_KEY: '${{ secrets.DEEPSEEK_API_KEY }}',
    DEEPSEEK_MODEL: "${{ vars.DEEPSEEK_MODEL || 'deepseek-flash' }}",
  });
  // No other step, job or workflow-level field may reference either value.
  delete handoff.env;
  assert.doesNotMatch(JSON.stringify(workflow), /DEEPSEEK|toJSON\(secrets\)/i);

  // These two guards use only boolean operators and string equality, shared with JS.
  for (const [event, ref, protectedRef, candidate, builds, deploys] of [
    ['push', 'heads/main', true, undefined, true, true],
    ['push', 'heads/main', false, undefined, false, false],
    ['push', 'heads/topic', true, undefined, false, false],
    ['workflow_dispatch', 'heads/main', true, false, true, true],
    ['workflow_dispatch', 'heads/main', true, true, true, false],
    ['workflow_dispatch', 'heads/main', false, false, false, false],
    ['workflow_dispatch', 'heads/topic', true, true, true, false],
    ['workflow_dispatch', 'heads/topic', true, false, false, false],
    ['workflow_dispatch', 'tags/main', true, false, false, false],
  ]) {
    const context = {
      github: { event_name: event, ref: 'refs/' + ref, ref_protected: protectedRef },
      inputs: { build_only: candidate },
    };
    for (const [job, expected] of [[build, builds], [deploy, deploys]]) {
      const expression = job.if.slice(3, -2).trim();
      assert.equal(runInNewContext(expression, context, { timeout: 100 }), expected,
        JSON.stringify({ job: job.name, ...context }));
    }
  }
});

test('preview scope, runtime-only injection, and shell syntax', () => {
  const gitlab = parse(read('.gitlab-ci.yml'));
  assert.match(gitlab.workflow.rules[0].if, /push.*CI_DEFAULT_BRANCH.*CI_COMMIT_REF_PROTECTED/);
  assert.equal(gitlab['build-preview'].environment, undefined);
  assert.equal(gitlab['deploy-preview'].environment.name, 'preview');
  const docs = parse(read('compose.preview.yaml')).services.docs;
  assert.ok(docs.environment[key] && !JSON.stringify(docs.build).includes('DEEPSEEK'));
  assert.doesNotMatch(read('Dockerfile'), /DEEPSEEK/);
  for (const [cmd, path] of [['bash','scripts/deploy-remote.sh'], ['sh','scripts/deploy/preview-compose.sh']]) {
    assert.equal(spawnSync(cmd, ['-n', path]).status, 0);
  }
});

test('Compose health requires the document and the expected no-cost chat status', async () => {
  const command = parse(read('compose.preview.yaml')).services.docs.healthcheck.test.at(-1);
  for (const configured of [false, true]) {
    for (const status of [204, 503, 500]) {
      const result = await new Promise((exit) => runInNewContext(command, {
        process: { env: { [key]: configured ? secret : '' }, exit },
        AbortSignal,
        fetch: async (url, options) => {
          if (url.endsWith('/api/chat') && options.method === 'HEAD') return { status };
          return { status: url.endsWith('/zh/desktop') ? 200 : 500 };
        },
      }));
      assert.equal(result, status === (configured ? 204 : 503) ? 0 : 1);
    }
  }
});

test('encrypted command interoperates with RSA-OAEP SHA-256 and commits after health', (t) => {
  const f = fixture(t);
  f.send();
  const script = read(f.path('deploy'));
  assert.ok(!script.includes(secret) && !script.includes(Buffer.from(secret).toString('base64')));
  const cipher = /CIPHER='([^']+)'/.exec(script)[1];
  const clear = privateDecrypt({ key: privateKey, padding: constants.RSA_PKCS1_OAEP_PADDING,
    oaepHash: 'sha256' }, Buffer.from(cipher, 'base64'));
  assert.ok(clear.equals(Buffer.from(secret)));
  f.remote('', true, clear);
  assert.ok(read(f.path('base-ai.env')) === key + '=' + secret + '\nDEEPSEEK_MODEL=deepseek-flash\n');
  assert.equal(statSync(f.path('base-ai.env')).mode & 0o777, 0o600);
  assert.match(f.calls(), /--remove-keypair -i t-test[\s\S]*pull /);
  const next = randomUUID();
  f.send({ [key]: next, DEEPSEEK_MODEL: 'next-model' });
  f.remote('', true, next);
  assert.ok(read(f.path('base-ai.env')) === key + '=' + next + '\nDEEPSEEK_MODEL=next-model\n');
  assert.equal(read(f.path('base.env')), base);
});

test('old Agent, invalid, expired or injected inputs and failed invocations stop safely', (t) => {
  const f = fixture(t);
  for (const MODE of ['old', 'invalid', 'expired', 'inject', 'failed', 'nonzero']) f.send({ MODE }, false);
  for (const extra of [{ [key]: 'example\nx=y' }, { DEEPSEEK_MODEL: "bad';false" }, { IMAGE: 'invalid' }]) f.send(extra, false);
  assert.ok(!existsSync(f.path('deploy')));
});

test('failure preserves the original config and restores the exact previous container', (t) => {
  const f = fixture(t);
  const old = 'DEEPSEEK_API_KEY=' + randomUUID() + '\n';
  f.put('base-ai.env', old);
  f.send();
  for (const mode of ['empty', 'decrypt', 'cleanup', 'malformed', 'pull', 'probe', 'run', 'unhealthy', 'commit']) {
    f.put('calls', '');
    f.remote(mode, false, mode === 'malformed' ? 'invalid\nINJECT=1' : secret);
    assert.ok(read(f.path('base-ai.env')) === old);
    assert.ok(!readdirSync(f.path('.')).some(name => name.startsWith('base-ai.env.')));
    assert.match(f.calls(), /--remove-keypair/);
    if (['run', 'unhealthy', 'commit'].includes(mode)) assert.match(f.calls(), /start stationnas-docs/);
    else assert.doesNotMatch(f.calls(), /stop stationnas-docs/);
  }
});

test('absent secret skips key generation and preserves a previous runtime file if present', (t) => {
  const f = fixture(t);
  f.send({ [key]: '', MODE: 'transient' });
  assert.ok(existsSync(f.path('retry')));
  assert.ok(!existsSync(f.path('pair')));
  f.remote();
  assert.ok(!existsSync(f.path('base-ai.env')));
  f.put('base-ai.env', key + '=' + secret + '\n');
  f.remote();
  assert.ok(read(f.path('injected')) === read(f.path('base-ai.env')));
});

test('GitLab refuses untrusted refs and rolls back unhealthy Compose updates', (t) => {
  const f = fixture(t);
  const env = {
    CI_PIPELINE_SOURCE: 'push', CI_DEFAULT_BRANCH: 'main', CI_COMMIT_BRANCH: 'main',
    CI_COMMIT_REF_PROTECTED: 'true', CI_ENVIRONMENT_NAME: 'preview', CI_PIPELINE_ID: '123',
    PREVIEW_IP: '127.0.0.1', [key]: secret,
  };
  const preview = (extra, success) => f.run('/bin/sh', ['scripts/deploy/preview-compose.sh'], { ...env, ...extra }, success);
  preview({ CI_COMMIT_REF_PROTECTED: 'false' }, false);
  preview({ CI_COMMIT_BRANCH: 'topic' }, false);
  preview({ CI_ENVIRONMENT_NAME: 'other' }, false);
  preview({ CI_PIPELINE_SOURCE: 'merge_request_event' }, false);
  preview({ [key]: 'invalid\nkey' }, false);
  assert.equal(f.calls(), '');
  preview({ MODE: 'preview' }, false);
  assert.match(f.calls(), /start abc123/);
  preview({}, true);
  preview({ [key]: '' }, true);
  assert.match(f.calls(), /up -d --no-build --pull never --wait/);
});

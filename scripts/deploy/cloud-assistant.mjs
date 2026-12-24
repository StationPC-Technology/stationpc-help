// Production only. Never log CLI responses, commands, environment or exceptions.
import { spawnSync } from 'node:child_process';
import { constants, createPublicKey, publicEncrypt } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';

const { ALIYUN_REGION: region, ECS_INSTANCE_ID: instance, IMAGE: image } = process.env;
const secret = process.env.DEEPSEEK_API_KEY || '';
const model = process.env.DEEPSEEK_MODEL || 'deepseek-flash';
// The CLI needs its OIDC credentials, never the model credential.
delete process.env.DEEPSEEK_API_KEY;
let stage = 'validate deployment inputs';

function check(ok) {
  if (!ok) throw new Error('Invalid deployment state');
}

function ecs(operation, ...args) {
  const result = spawnSync('aliyun', ['ecs', operation, '--RegionId', region, ...args], {
    encoding: 'utf8', timeout: 30_000, maxBuffer: 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'],
  });
  check(result.status === 0);
  return JSON.parse(result.stdout);
}

async function run(script, seconds) {
  const payload = Buffer.from(script).toString('base64');
  check(payload.length <= 24 * 1024);
  const { InvokeId: id } = ecs('RunCommand', '--InstanceId.1', instance,
    '--Type', 'RunShellScript', '--ContentEncoding', 'Base64', '--CommandContent', payload,
    '--KeepCommand', 'false', '--Timeout', String(seconds));
  check(typeof id === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(id));
  const deadline = Date.now() + (seconds + 30) * 1000;
  let readFailures = 0;
  while (Date.now() < deadline) {
    // Retry transient read failures, never replay a possibly accepted deployment.
    let response;
    try {
      response = ecs('DescribeInvocationResults', '--InstanceId', instance,
        '--InvokeId', id, '--ContentEncoding', 'PlainText');
      readFailures = 0;
    } catch {
      if (++readFailures >= 3) throw new Error('Invocation status unavailable');
      await delay(1500);
      continue;
    }
    const result = response.Invocation?.InvocationResults?.InvocationResult?.[0];
    if (!result || ['Pending', 'Running', 'Stopping', 'Scheduled'].includes(result.InvocationStatus)) {
      await delay(seconds < 120 ? 1000 : 5000);
      continue;
    }
    check(result.InstanceId === instance && result.InvocationStatus === 'Success'
      && (result.ExitCode === 0 || result.ExitCode === '0'));
    return result.Output;
  }
  throw new Error('Unknown invocation outcome');
}

async function deploy() {
  check(/^[a-z0-9-]+$/.test(region || '') && /^i-[a-zA-Z0-9]+$/.test(instance || ''));
  check(/^ghcr\.io\/stationpc-technology\/stationospro-docs@sha256:[a-f0-9]{64}$/.test(image || ''));
  check(!secret || (/^[A-Za-z0-9._=-]{8,190}$/.test(secret)
    && /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(model)));
  const script = readFileSync(new URL('../deploy-remote.sh', import.meta.url), 'utf8');
  check(script.includes('# DEPLOY_INPUTS'));
  const params = [`IMAGE='${image}'`];
  stage = 'check Cloud Assistant on target instance';
  const status = ecs('DescribeCloudAssistantStatus', '--InstanceId.1', instance)
    .InstanceCloudAssistantStatusSet?.InstanceCloudAssistantStatus?.[0];
  check(status?.InstanceId === instance && String(status.CloudAssistantStatus) === 'true');

  if (secret) {
    stage = 'check Agent >= 2.x.3.398 and generate temporary key';
    const version = /^(\d+)\.\d+\.(\d+)\.(\d+)$/.exec(status.CloudAssistantVersion);
    check(version);
    const [major, revision, build] = version.slice(1).map(Number);
    check(major > 2 || (major === 2 && (revision > 3 || (revision === 3 && build >= 398))));
    const pair = JSON.parse(await run(
      '#!/bin/sh\nset +x\nexec aliyun-service data-encryption -g -t 300 --json 2>/dev/null\n', 60));
    stage = 'validate temporary key and encrypt credential';
    check(typeof pair.id === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}$/.test(pair.id));
    check(Number.isSafeInteger(pair.expiredTimestamp) && Number.isSafeInteger(pair.createdTimestamp)
      && pair.expiredTimestamp > Date.now() / 1000 + 45
      && pair.expiredTimestamp - pair.createdTimestamp <= 300
      && pair.createdTimestamp <= Date.now() / 1000 + 30);
    check(typeof pair.publicKey === 'string' && pair.publicKey.startsWith('-----BEGIN PUBLIC KEY-----'));
    const key = createPublicKey(pair.publicKey);
    check(key.asymmetricKeyType === 'rsa' && key.asymmetricKeyDetails.modulusLength >= 2048);
    const cipher = publicEncrypt({
      key, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256',
    }, Buffer.from(secret)).toString('base64');
    params.push(`PAIR_ID='${pair.id}'`, `CIPHER='${cipher}'`, `AI_MODEL='${model}'`);
  } else {
    console.log('No credential supplied. Keep the existing server configuration.');
  }

  stage = 'run deployment and confirm health (check invocation before retrying)';
  await run(script.replace('# DEPLOY_INPUTS', () => params.join('\n')), 1800);
  console.log('Production health check passed.');
}

try {
  await deploy();
} catch {
  console.error('Deployment failed at stage: ' + stage);
  process.exitCode = 1;
}

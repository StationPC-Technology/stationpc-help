import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

function check(message, label) {
  const lines = message.trim().split(/\r?\n/);
  const subject = lines[0].replace(/^[a-z]+(?:\([^)]+\))?!?:\s*/i, '');
  // Allow punctuation, symbols and numbers, but restrict letters to A-Z and a-z.
  const invalid = lines.findIndex(line => /[\p{L}&&[^A-Za-z]]/v.test(line));
  if (invalid >= 0 || !/[a-z]/i.test(subject)) {
    console.error(`${label}, line ${invalid < 0 ? 1 : invalid + 1}: use English for the commit subject and body. Use only A-Z or a-z for letters and include words in the subject.`);
    process.exitCode = 1;
  }
}

const [mode, base, head] = process.argv.slice(2);
if (mode === '--range') {
  if (![base, head].every(value => /^[a-f0-9]{40}$/.test(value))) {
    throw new Error('Expected base and head commit hashes.');
  }
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8' });
  // A new branch has no base. A force push can also leave the old tip
  // unreachable in a fresh checkout. In both cases check all of HEAD.
  let range = head;
  if (!/^0+$/.test(base)) {
    const result = spawnSync('git', ['cat-file', '-e', `${base}^{commit}`], { stdio: 'ignore' });
    if (result.error) throw result.error;
    if (result.status === 0) {
      range = `${base}..${head}`;
    } else {
      console.warn(`Base ${base} is unavailable. Checking all commits reachable from ${head}.`);
    }
  }
  const commits = git('rev-list', range);
  for (const sha of commits.split('\n').filter(Boolean)) {
    check(git('show', '-s', '--format=%B', sha), sha.slice(0, 12));
  }
} else {
  const message = readFileSync(mode, 'utf8');
  // Git's editor includes commented instructions and may show a verbose diff.
  check(message.split(/^# -+ >8 -+\s*$/m)[0].replace(/^#.*$/gm, ''), 'Commit message');
}

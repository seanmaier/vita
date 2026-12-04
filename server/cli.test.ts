import { execFileSync } from 'node:child_process';
import { expect, it } from 'vitest';
import './db.ts';

// Runs the CLI as the admin would, against this test file's throwaway database
// (DB_PATH, which db.ts above has already created the schema in).
function cli(...args: string[]): string {
  return execFileSync(process.execPath, ['--disable-warning=ExperimentalWarning', 'server/cli.ts', ...args], {
    env: process.env,
    encoding: 'utf8',
  });
}

const eventOf = (output: string, message: string) =>
  output.split('\n').find((line) => line.includes(`msg="${message}"`) || line.includes(`msg=${message} `));

it('logs user, role and token changes as cli events, never a password or token', () => {
  const created = cli('add', 'cli-user', 'a long enough password');
  expect(eventOf(created, 'User created')).toContain('auth=cli user=cli-user');
  expect(created).not.toMatch(/level=.*a long enough password/);

  const passwd = cli('passwd', 'cli-user');
  expect(eventOf(passwd, 'Password changed')).toContain('auth=cli user=cli-user');
  const generated = /Password: (\S+)/.exec(passwd)?.[1] ?? '';
  expect(eventOf(passwd, 'Password changed')).not.toContain(generated);

  expect(eventOf(cli('admin', 'cli-user', 'on'), 'Role changed')).toContain('user=cli-user role=admin');

  const token = cli('token-add', 'cli-user', 'radar', '--scope', 'job-leads:radar');
  const tokenEvent = eventOf(token, 'API token created');
  expect(tokenEvent).toContain('auth=cli user=cli-user tokenName=radar tokenScope=job-leads:radar');
  expect(tokenEvent).not.toContain('jat_');

  expect(eventOf(cli('token-rotate', 'cli-user', 'radar'), 'API token rotated')).toContain('tokenName=radar');
  expect(eventOf(cli('token-revoke', 'cli-user', 'radar'), 'API token revoked')).toContain('tokenName=radar');
  expect(eventOf(cli('remove', 'cli-user'), 'User removed')).toContain('auth=cli user=cli-user');
});

it('logs nothing for a read-only command', () => {
  expect(cli('list')).not.toContain('level=');
});

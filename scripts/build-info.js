// بيكتب build-info.json وقت البناء عشان /api/health يقول اللينك شغال على أنهي نسخة.
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

function git(cmd) {
  try { return execSync(cmd, { cwd: __dirname + '/..' }).toString().trim(); } catch { return ''; }
}

const commit = (process.env.RENDER_GIT_COMMIT || git('git rev-parse HEAD') || 'unknown').slice(0, 7);
const info = {
  commit,
  branch: process.env.RENDER_GIT_BRANCH || git('git rev-parse --abbrev-ref HEAD') || 'unknown',
  built_at: new Date().toISOString(),
};
fs.writeFileSync(path.join(__dirname, '..', 'build-info.json'), JSON.stringify(info, null, 2) + '\n');
console.log('build-info', info);

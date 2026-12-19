'use strict';

// هوية البناء: أي كوميت بالظبط اللي شغال في الحاوية.
// الترتيب: متغير Railway (بيتحط لو النشر من GitHub)، وبعده متغير البناء من
// Dockerfile، وبعده ملف build.json اللي بيتكتب وقت البناء، وبعده "unknown".

const fs = require('node:fs');
const path = require('node:path');

function readBuildFile() {
  try {
    const file = path.join(__dirname, '..', 'build.json');
    const j = JSON.parse(fs.readFileSync(file, 'utf8'));
    return { sha: j.sha || null, builtAt: j.builtAt || null, source: 'build.json' };
  } catch {
    return null;
  }
}

function info() {
  const env = process.env;
  if (env.RAILWAY_GIT_COMMIT_SHA) {
    return {
      commit: String(env.RAILWAY_GIT_COMMIT_SHA),
      short: String(env.RAILWAY_GIT_COMMIT_SHA).slice(0, 7),
      builtAt: env.RAILWAY_GIT_COMMIT_TIME || env.BUILD_TIME || null,
      branch: env.RAILWAY_GIT_BRANCH || null,
      source: 'railway'
    };
  }
  if (env.BUILD_SHA) {
    return {
      commit: String(env.BUILD_SHA),
      short: String(env.BUILD_SHA).slice(0, 7),
      builtAt: env.BUILD_TIME || null,
      branch: env.RAILWAY_GIT_BRANCH || null,
      source: 'dockerfile'
    };
  }
  const f = readBuildFile();
  if (f && f.sha) {
    return { commit: f.sha, short: f.sha.slice(0, 7), builtAt: f.builtAt, branch: null, source: f.source };
  }
  return { commit: 'unknown', short: 'unknown', builtAt: null, branch: null, source: 'none' };
}

// سطر واحد يتحط في الفوتر وفي رسالة تيليجرام
function line() {
  const i = info();
  const when = i.builtAt ? new Date(i.builtAt).toISOString().slice(0, 16).replace('T', ' ') : null;
  const id = i.source === 'none' ? 'بناء محلي' : i.short;
  return id + (when ? ' · ' + when : '');
}

module.exports = { info, line };

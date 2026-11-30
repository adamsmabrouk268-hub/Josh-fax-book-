import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesContent = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');

test('firestore.rules enforces rules_version 2 and global default-deny catch-all', () => {
  assert.match(rulesContent, /rules_version\s*=\s*'2'/);
  assert.match(rulesContent, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
});

test('firestore.rules verifies email_verified and strict owner UID', () => {
  assert.match(rulesContent, /request\.auth\.token\.email_verified\s*==\s*true/);
  assert.match(rulesContent, /request\.auth\.uid\s*==\s*userId/);
});

test('firestore.rules enforces list query filter, immutable fields, and server timestamps', () => {
  assert.match(rulesContent, /allow list: if isOwner\(userId\)[\s\S]*resource\.data\.userId == request\.auth\.uid/);
  assert.match(rulesContent, /incoming\(\)\.userId == existing\(\)\.userId/);
  assert.match(rulesContent, /incoming\(\)\.createdAt == existing\(\)\.createdAt/);
  assert.match(rulesContent, /incoming\(\)\.updatedAt == request\.time/);
  assert.match(rulesContent, /allow update: if false;/);
});

test('firestore.rules blocks shadow fields and oversized screenshot payloads', () => {
  assert.match(rulesContent, /data\.keys\(\)\.hasAll\(/);
  assert.match(rulesContent, /data\.keys\(\)\.hasOnly\(/);
  assert.match(rulesContent, /350000/);
  assert.match(rulesContent, /isValidId\(tradeId\)/);
  assert.match(rulesContent, /isValidId\(messageId\)/);
  assert.match(rulesContent, /isValidRiskGuardSettings/);
  assert.match(rulesContent, /match \/users\/\{userId\}\/settings\/\{settingId\}/);
  assert.match(rulesContent, /isValidDailyBiasNote/);
  assert.match(rulesContent, /match \/users\/\{userId\}\/dailyBias\/\{noteId\}/);
  assert.match(rulesContent, /runnerOutcome in \['Breakeven', 'TP2 Hit', 'Stopped Out', 'Running'\]/);
  assert.match(rulesContent, /setupGrade in \['A\+', 'B', 'C'\]/);
});

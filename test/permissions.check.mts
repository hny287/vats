import assert from 'node:assert/strict';
import { API_KEY_PERMISSIONS, BUILT_IN_ROLES, allows, clean } from '../lib/permissions';

const { admin, member, viewer } = BUILT_IN_ROLES;
assert.ok(allows(admin.permissions, 'team', 'manage'));
assert.ok(allows(member.permissions, 'run', 'create') && !allows(member.permissions, 'connection', 'manage') && !allows(member.permissions, 'team', 'manage'));
assert.ok(allows(viewer.permissions, 'run', 'read') && !allows(viewer.permissions, 'run', 'create') && !allows(viewer.permissions, 'ai', 'draft'));
// form/DB input is cleaned: unknown resources and actions dropped, duplicates removed
assert.deepEqual(clean({ run: ['read', 'read', 'fly'], nope: ['read'], suite: 'read' }), { run: ['read'] });
// API keys can't be given more than the public API offers
assert.deepEqual(clean({ team: ['manage'], run: ['create', 'delete'] }, API_KEY_PERMISSIONS), { run: ['create'] });
assert.ok(!allows(null, 'run', 'read'));
assert.ok(allows(admin.permissions, 'audit', 'read') && !allows(member.permissions, 'audit', 'read') && !allows(viewer.permissions, 'audit', 'read'));
console.log('permissions ok');

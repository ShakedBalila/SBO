import test from 'node:test';
import assert from 'node:assert/strict';
import {moduleIds,visibleModules,orderedModules,navigationCapacity} from '../src/lib/module-preferences.ts';

test('legacy hidden Tasks becomes visible without mutating any saved optional selections',()=>{
 const settings={modulePreferencesInitialized:true,enabledModules:['car','nutrition']};
 assert.deepEqual(visibleModules(settings),['tasks','car','nutrition']);
 assert.deepEqual(settings.enabledModules,['car','nutrition']);
 assert.deepEqual(visibleModules({modulePreferencesInitialized:true,enabledModules:[]}),['tasks']);
 assert.deepEqual(visibleModules(null),moduleIds);
});

test('personal ordering retains priority, removes retired shortcuts and includes each current module once',()=>{
 const saved=['car','overview','tasks','car','work'];
 const normalized=orderedModules(saved);
 assert.deepEqual(normalized.slice(0,3),['car','tasks','work']);
 assert.equal(normalized.length,moduleIds.length);
 assert.equal(new Set(normalized).size,moduleIds.length);
 assert.deepEqual(saved,['car','overview','tasks','car','work']);
});

test('responsive shortcut allocation reserves More and contracts for enlarged labels',()=>{
 assert.equal(navigationCapacity(304),4);
 assert.equal(navigationCapacity(374),5);
 assert.ok(navigationCapacity(374,120)<navigationCapacity(374,60));
 for(const width of [0,160,304,374,800,1200]){
  const slots=navigationCapacity(width);
  assert.ok(slots>=0&&slots<=moduleIds.length);
  assert.ok((slots+1)*60<=width||width<60);
 }
});

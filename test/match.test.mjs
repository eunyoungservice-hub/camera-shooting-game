import assert from 'assert';import {Body,Gun,score,cleanTally} from '../js/match.js';
const b=new Body();for(let i=0;i<4;i++)assert.equal(b.take('h'+i,'head',0),i<3?'hit':'ko');
assert.equal(b.take('h3','head',9999999),null);assert.equal(b.take('x','body',100),null);assert.equal(score(b.t),150);
assert.equal(b.tick(5001),true);assert.equal(b.t.hp,100);assert.equal(b.take('y','constructor',6000),null);assert.equal(b.take('z','body',6000),'hit');
const g=new Gun();let n=0;for(let t=0;t<12*300;t+=300)n+=g.fire(t);assert.equal(n,12);assert.equal(g.fire(3600),false);assert.equal(g.fire(3300+1500),true);assert.equal(g.ammo,11);
assert.deepEqual(cleanTally({hits:-5,hp:1e9,kos:'x'}),{hits:0,heads:0,damage:0,kos:0,hp:100});console.log('unit ok');

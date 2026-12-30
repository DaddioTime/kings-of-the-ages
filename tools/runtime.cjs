'use strict'
for(const name of require('./simulation.json'))require('../src/'+name+'.js')
module.exports=globalThis.KF

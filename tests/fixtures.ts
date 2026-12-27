import { readFileSync } from 'node:fs'
import { parseTask, type Action } from '../src/index.js'
export const task=parseTask(readFileSync('examples/team-console/task.yaml','utf8'))
export const wave=parseTask(readFileSync('examples/wave-lab/task.yaml','utf8'))
export const preview=parseTask(readFileSync('examples/wave-lab/preview.yaml','utf8'))
export const bulk: Action[]=[{type:'import_csv',input:{csv:'email,role\nlee@example.test,viewer'}}]
export const bad: Action[]=[{type:'open_menu'},{type:'invite',input:{email:'lee@example.test',role:'admin'}}]

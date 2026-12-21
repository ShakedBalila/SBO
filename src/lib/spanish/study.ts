import {z} from 'zod';
import {expressionById, sceneTurnIds, type Level} from './catalog';

const fields = {
  dialect: z.enum(['paisa','mexico']),
  level: z.enum(['beginner','intermediate','advanced']),
  captions: z.boolean(),
  strong: z.boolean(),
  adaptive: z.boolean(),
};
export const preferencesSchema=z.object({
  dialect:fields.dialect.default('paisa'),
  level:fields.level.default('beginner'),
  captions:fields.captions.default(false),
  strong:fields.strong.default(false),
  adaptive:fields.adaptive.default(false),
}).strict();
const preferencesPatch=z.object(fields).partial().strict();
export type Preferences=z.infer<typeof preferencesSchema>;
export type Progress=Record<string,{attempts:number; correct:number; difficult:boolean}>;
export type Study={preferences:Preferences;saved:string[];progress:Progress};

const expressId = z.string().max(48).refine(id=>expressionById.has(id));
export const studyAction=z.discriminatedUnion('action',[
  z.object({action:z.literal('preferences'),change:preferencesPatch}).strict(),
  z.object({action:z.literal('save'),id:expressId,saved:z.boolean()}).strict(),
  z.object({action:z.literal('answer'),id:z.string().max(48).refine(id=>expressionById.has(id)||sceneTurnIds.has(id)),correct:z.boolean()}).strict(),
]);

export const initialStudy:Study={preferences:preferencesSchema.parse({}),saved:[],progress:{}};

export function effectiveLevel(study:Study):Level{
  if(!study.preferences.adaptive)return study.preferences.level;
  const samples=Object.entries(study.progress)
    .filter(([id])=>expressionById.get(id)?.dialect===study.preferences.dialect)
    .map(([,entry])=>entry);
  const attempts=samples.reduce((sum,entry)=>sum+entry.attempts,0);
  if(attempts<5)return study.preferences.level;
  const rate=samples.reduce((sum,entry)=>sum+entry.correct,0)/attempts;
  return rate>=.8?'advanced':rate>=.55?'intermediate':'beginner';
}

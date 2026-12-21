export type Assessment =
  | {status:'assessed'; meaningMatches:boolean; explanation:string; styleTip?:string}
  | {status:'unassessed'; reason:'unavailable'|'uncertain'|'no-speech'};

export interface SpeakingProvider {
  assess(audio:Blob, expectedMeaning:string, dialect:string, signal:AbortSignal):Promise<Assessment>;
}
export interface TranslationProvider {
  translate(text:string, source:'he'|'es', signal:AbortSignal):Promise<{text:string;audio?:Blob}>;
}
export interface ConversationProvider {
  reply(text:string, topic:string, dialect:string, signal:AbortSignal):Promise<{reply:string;explanation?:string;audio?:Blob}>;
}
export interface SynthesisProvider {
  resolve(id:string, rate:number):{src:string; rate:number};
}

export const bundledSpeech:SynthesisProvider = {
  resolve(id,rate){return {src:'/spanish/audio/'+encodeURIComponent(id)+'.mp3',rate};},
};

export const levels = { beginner: 'מתחילים', intermediate: 'ביניים', advanced: 'מתקדמים' } as const;
export type Level = keyof typeof levels;
export const dialects = { paisa: 'קולומביה · מדיין', mexico: 'מקסיקו' } as const;
export type Dialect = keyof typeof dialects;
export const registers = { everyday: 'יומיומי', informal: 'חברי', strong: 'גס'} as const;

export type Expression = {
  id:string; es:string; he:string; literal?:string; context:string;
  dialect:Dialect; level:Level; register:keyof typeof registers; alternatives:string[];
};

export const expressions:Expression[] = [
  {id:'coffee',es:'¿Me regala un tinto, por favor?',he:'אפשר קפה שחור, בבקשה?',literal:'אפשר לקבל קפה קטן?',context:'בקולומביה טינטו הוא קפה שחור קטן. Me regala היא דרך מנומסת לבקש משהו בתשלום.',dialect:'paisa',level:'beginner',register:'everyday',alternatives:['Un tinto, por favor.','¿Me da un café negro?']},
  {id:'milk',es:'Sí, con leche, por favor.',he:'כן, עם חלב בבקשה.',context:'כשהמלצר מציע חלב, אפשר לענות בקצרה.',dialect:'paisa',level:'beginner',register:'everyday',alternatives:['Con leche, por favor.','Sí, gracias.']},
  {id:'bill',es:'¿Me trae la cuenta, por favor?',he:'אפשר לקבל את החשבון?',context:'בקשה בסוף הארוחה בבית קפה או במסעדה.',dialect:'paisa',level:'beginner',register:'everyday',alternatives:['La cuenta, por favor.','¿Me regala la cuenta?']},
  {id:'parce',es:'¡Quiubo, parce! Todo bien.',he:'מה נשמע אחי? הכול טוב.',literal:'מה היה, חבר? הכול בסדר.',context:'פתיחה חברית נפוצה במדיין. Parce הוא חבר קרוב, ו־quiubo הוא קיצור של qué hubo.',dialect:'paisa',level:'beginner',register:'informal',alternatives:['Hola, ¿todo bien?','Bien, ¿y vos?']},
  {id:'mero',es:'¡Qué chimba de plan!',he:'איזו תוכנית מעולה!',literal:'איזו תוכנית מגניבה בטירוף!',context:'מחמאה לצד חברים קרובים. chimba עלולה להישמע גסה; מול זרים עדיף bacano.',dialect:'paisa',level:'intermediate',register:'strong',alternatives:['¡Qué buen plan!','¡Qué plan tan bacano!']},
  {id:'bacano',es:'¡Qué plan tan bacano!',he:'איזו תוכנית כיפית!',literal:'איזו תוכנית מגניבה!',context:'תגובה נלהבת להצעה של חבר, בלי לשון גסה.',dialect:'paisa',level:'intermediate',register:'informal',alternatives:['¡Qué buen plan!','Me gusta la idea.']},
  {id:'joke',es:'¿En serio o estás molestando?',he:'ברצינות או שאתה צוחק?',literal:'ברצינות או שאתה מתלוצץ?',context:'שאלה ידידותית כשקשה להבין אם מישהו מתבדח.',dialect:'paisa',level:'advanced',register:'informal',alternatives:['¿Es en serio o es un chiste?','¿Me estás tomando el pelo?']},
  {id:'intro',es:'Hola, soy Dani. ¿Cómo te llamás?',he:'היי, אני דני. איך קוראים לך?',context:'פתיחה קלה ונעימה. Te llamás היא צורת voseo ששומעים במדיין.',dialect:'paisa',level:'beginner',register:'everyday',alternatives:['Hola, me llamo Dani. ¿Y vos?','Hola, ¿cómo te llamas?']},
  {id:'compliment',es:'Me gusta tu sentido del humor.',he:'אני אוהב את חוש ההומור שלך.',context:'מחמאה על השיחה. אפשר להגיד אותה ברוגע ולהשאיר מקום לתגובה.',dialect:'paisa',level:'intermediate',register:'everyday',alternatives:['Me hacés reír.','Me gusta hablar con vos.']},
  {id:'boundary',es:'Entiendo, no hay problema. Que estés bien.',he:'הבנתי, אין בעיה. שיהיה לך יום טוב.',context:'כשהצד השני לא מעוניין, מכבדים את התשובה ומסיימים בנימוס.',dialect:'paisa',level:'intermediate',register:'everyday',alternatives:['Está bien, gracias.','Claro, que te vaya bien.']},
  {id:'embarrassed',es:'¡Qué pena! ¿Me lo repetís?',he:'סליחה, אפשר לחזור על זה?',literal:'איזו מבוכה, תחזור על זה בשבילי?',context:'Qué pena משמש בקולומביה גם להתנצלות קלה. Repetís מתאים לצורת vos.',dialect:'paisa',level:'advanced',register:'informal',alternatives:['Perdón, ¿podés repetir?','¿Me lo decís otra vez?']},
  {id:'late',es:'Me cogió la tarde. Ya voy en camino.',he:'התעכבתי. אני כבר בדרך.',literal:'אחר הצהריים תפס אותי.',context:'דרך יומיומית להסביר שאיחרת ואתה בדרך.',dialect:'paisa',level:'advanced',register:'informal',alternatives:['Se me hizo tarde. Ya voy.','Me atrasé, pero ya salí.']},
  {id:'mx-coffee',es:'¿Me da un cafecito, por favor?',he:'אפשר קפה קטן, בבקשה?',context:'ביטוי יומיומי במקסיקו. Cafecito נשמע חם ומנומס.',dialect:'mexico',level:'beginner',register:'everyday',alternatives:['Un café, por favor.','¿Me puede dar un café?']},
  {id:'mx-cool',es:'¡Qué padre! Me late el plan.',he:'איזה יופי! אני בעניין של התוכנית.',literal:'כמה מגניב! התוכנית מוצאת חן בעיניי.',context:'Qué padre ו־me late הם ביטויים לא רשמיים במקסיקו.',dialect:'mexico',level:'intermediate',register:'informal',alternatives:['¡Qué bueno! Me gusta el plan.','Va, me gusta la idea.']},
  {id:'mx-repeat',es:'¿Mande? No alcancé a oír bien.',he:'סליחה? לא הצלחתי לשמוע טוב.',context:'Mande הוא מענה מנומס לבקשה לחזור על משהו במקסיקו.',dialect:'mexico',level:'advanced',register:'everyday',alternatives:['Disculpa, ¿puedes repetir?','¿Me lo dices otra vez?']},
];

type Turn = {id:string; prompt:string; intent:string; distractors:[string,string]; expression:string; strongExpression?:string};
export const scenes:{id:string; title:string; intro:string; dialect:Dialect; turns:Turn[]}[] = [
  {id:'cafe',title:'בית קפה',intro:'מזמינים, עונים לשאלה ומבקשים חשבון.',dialect:'paisa',turns:[
    {id:'cafe-order',prompt:'Buenos días, ¿qué va a tomar?',intent:'המלצר שואל מה תרצה לשתות.',distractors:['המלצר מציע לשלם.','המלצר שואל אם כבר הזמנת.'],expression:'coffee'},
    {id:'cafe-followup',prompt:'¿Lo quiere con leche?',intent:'המלצר שואל אם תרצה חלב.',distractors:['המלצר שואל אם תרצה קרח.','המלצר שואל אם אתה ממהר.'],expression:'milk'},
    {id:'cafe-check',prompt:'¿Le traigo algo más?',intent:'המלצר מציע להזמין עוד משהו.',distractors:['המלצר מבקש שתעבור שולחן.','המלצר שואל אם הסוכר נגמר.'],expression:'bill'},
  ]},
  {id:'friends',title:'מפגש עם חברים',intro:'פותחים שיחה, מגיבים להצעה ומבינים בדיחה.',dialect:'paisa',turns:[
    {id:'friends-hi',prompt:'¡Quiubo! ¿Cómo vas, parce?',intent:'החבר שואל מה שלומך.',distractors:['החבר שואל לאן אתה נוסע.','החבר מודיע שהוא עוזב.'],expression:'parce'},
    {id:'friends-plan',prompt:'¿Y si nos vamos a bailar esta noche?',intent:'החבר מציע לצאת לרקוד הערב.',distractors:['החבר מבקש שתישאר בבית.','החבר כבר הלך לרקוד אתמול.'],expression:'bacano',strongExpression:'mero'},
    {id:'friends-joke',prompt:'¡Me gané la lotería! ¿Sí me creés?',intent:'החבר טוען שזכה בלוטו ושואל אם אתה מאמין.',distractors:['החבר מבקש הלוואה.','החבר רוצה שתבחר מספר.'],expression:'joke'},
  ]},
  {id:'flirt',title:'היכרות ופלרטוט קל',intro:'פותחים שיחה, נותנים מחמאה ומכבדים חוסר עניין.',dialect:'paisa',turns:[
    {id:'flirt-hi',prompt:'Hola, no creo que nos conozcamos.',intent:'הצד השני אומר שנראה לו שטרם הכרתם.',distractors:['הצד השני מזמין אותך לשבת לידו.','הצד השני שואל מה השעה.'],expression:'intro'},
    {id:'flirt-chat',prompt:'Me la estoy pasando muy bien hablando con vos.',intent:'הצד השני אומר שכיף לו לדבר איתך.',distractors:['הצד השני אומר שהוא צריך ללכת.','הצד השני אומר שלא שמע אותך.'],expression:'compliment'},
    {id:'flirt-boundary',prompt:'Gracias, pero prefiero dejarlo aquí.',intent:'הצד השני מעדיף לסיים את השיחה.',distractors:['הצד השני מציע להיפגש מחר.','הצד השני מבקש את מספר הטלפון שלך.'],expression:'boundary'},
  ]},
];

export const expressionById = new Map(expressions.map(expression => [expression.id,expression]));
export const sceneTurnIds = new Set(scenes.flatMap(scene=>scene.turns.map(turn=>turn.id)));
export const rights = {
  kind:'synthetic',
  source:'https://huggingface.co/OpenVoiceOS/phoonnx_es-CO_dii_espeak',
  heSource:'https://huggingface.co/thewh1teagle/piper-he-noa',
  g2pSource:'https://huggingface.co/renikud/renikud',
  mxSource:'https://huggingface.co/rhasspy/piper-voices/blob/97f2183611472245675bc257b5849a85ad0e853e/es/es_MX/ald/medium/MODEL_CARD',
};
export type SongAsset = {id:string; title:string; artist:string; license:string; source:string; path:string};
export const songs:readonly SongAsset[] = [];
export const gameIds = ['identify','translate','respond','slang','fast','mistakes'] as const;
export type Game = typeof gameIds[number];
export const gameNames:Record<Game,string> = {
  identify:'מה נאמר?',translate:'איך אומרים בספרדית?',respond:'תגובה לסיטואציה',
  slang:'אתגר סלנג',fast:'דיבור מהיר',mistakes:'חזרה על מה שהיה קשה',
};

export function audioEntries(){
  const lines:{id:string; text:string; lang:'es-CO'|'es-MX'|'he'}[]=[];
  for(const item of expressions){
    lines.push({id:item.id+'-es',text:item.es,lang:item.dialect==='paisa'?'es-CO':'es-MX'},
      {id:item.id+'-he',text:item.he,lang:'he'},
      {id:item.id+'-context',text:item.context,lang:'he'});
    item.alternatives.forEach((text,i)=>lines.push({id:item.id+'-alt-'+i,text,lang:item.dialect==='paisa'?'es-CO':'es-MX'}));
  }
  for(const scene of scenes)for(const turn of scene.turns){
    lines.push({id:turn.id,text:turn.prompt,lang:'es-CO'});
    [turn.intent,...turn.distractors].forEach((text,i)=>lines.push({id:turn.id+'-intent-'+i,text,lang:'he'}));
  }
  return lines;
}

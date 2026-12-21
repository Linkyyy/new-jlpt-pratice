import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {readFileSync} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import {createRequire} from 'node:module';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
import {convertListeningPractice,importListeningPractice} from './import-listening-practice.mjs';

const require=createRequire(import.meta.url);
const layout=React.createContext(undefined);
const testLocale=React.createContext('zh');
const modules=new Map();
function loadTs(filename){
  if(modules.has(filename))return modules.get(filename);
  const source=readFileSync(new URL(`../${filename}`,import.meta.url),'utf8'),exports={};
  modules.set(filename,exports);
  function resolve(name){
    if(!name.startsWith('@/')&&!name.startsWith('.'))return require(name);
    const id=name.startsWith('@/')?name.replace('@/','src/'):path.posix.join(path.posix.dirname(filename),name);
    switch(id){
      case 'src/app/(study)/icons':return loadTs(id+'.tsx');
      case 'src/lib/i18n':return {useI18n(){
        const locale=React.useContext(testLocale);
        const {translate}=loadTs('src/lib/i18n/translate.ts');
        return {locale,t:(text,params)=>translate(text,locale,params)};
      }};
      case 'src/lib/user-preferences':return {useUserPreferences:()=>({data:{practice:{playbackRate:1,listeningLayout:React.useContext(layout)}}})};
      case 'src/lib/audio-url.mjs':return {getAudioUrl:reference=>reference};
      case 'src/components/rich-content':return {default:({text})=>React.createElement('p',null,text)};
      case 'src/components/japanese-dictionary':return {JapaneseDictionaryHint:()=>null,JapaneseWordText:({text})=>text};
      case 'src/components/passage-translation':return {default:()=>null};
      case 'src/data/passage-translation':return {};
    }
    if(id.endsWith('.mjs'))return require(`../${id}`);
    if(id.endsWith('.json'))return {default:require(`../${id}`)};
    return loadTs(id+(id.startsWith('src/components/')?'.tsx':'.ts'));
  }
  const compilerOptions={module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022};
  vm.runInNewContext(ts.transpileModule(source,{compilerOptions}).outputText,{exports,require:resolve});
  return exports;
}

test('listening papers use one inline player and load subtitles only during review',()=>{
  const {default:QuestionAnswer}=loadTs('src/app/practice/question-answer.tsx');
  const {default:ListeningPlayer,ListeningWorkspace}=loadTs('src/components/listening-player.tsx');
  const render=(question,revealAnswer,value)=>renderToStaticMarkup(React.createElement(layout.Provider,{value},
    React.createElement(ListeningWorkspace,{question,reviewing:revealAnswer},
      React.createElement(ListeningPlayer,{reference:question.media.audio,questionId:question.id}),
      React.createElement(QuestionAnswer,{question,selectedOptionId:'C',locked:revealAnswer,revealAnswer,showTranslation:false,onSelect(){}})
    )));
  for(const paper of ['201007-N1','201107-N2','201907-N3','202607-N1','202607-N2','202512-N1','201312-N4','202512-N5']){
    const {questions}=require(`../src/data/imported-bank/questions/${paper}-4.json`);
    for(const question of [questions[0],...questions.slice(-2)]){
      assert.doesNotMatch(render(question,false),/逐句精听|listening-bar-pinned/);
      for(const value of [undefined,'dialog']){
        const html=render(question,true,value);
        assert.equal(html.match(/<audio /g)?.length,1);
        assert.equal(html.match(/type="range"/g)?.length,1);
        assert.doesNotMatch(html,/<dialog|aria-haspopup="dialog"/);
        assert.match(html,/listening-bar-pinned.*<\/fieldset>.*listening-inline.*<\/section><section aria-labelledby="result-title".*题库解析/s);
      }
    }
  }
});

test('every supported bank recording has ordered, translated cues, including shuffled and shared questions',async()=>{
  const {listeningSource,loadListeningTrack,cueIndexAt,sentenceSeek}=loadTs('src/data/listening-subtitles.ts');
  const {groups}=require('../src/data/imported-bank/index.json');
  const catalog=require('../src/data/listening-subtitle-index.json');
  const missing=[],seen=new Set(),papers=new Set();
  let count=0,shared=0,totalCues=0,playable=0,options=0;
  for(const {file} of groups.filter(group=>group.type==='listening')){
    const {questions}=require('../src/data/imported-bank/questions/'+file);
    if(!questions.length)continue;
    const paper=file.slice(0,6)+file.slice(7,9).toLowerCase();
    papers.add(paper);
    const exam=require('../src/data/listening-subtitles/'+paper+'.json');
    const bilingual=exam.level==='N4'||exam.level==='N5';
    assert.equal(exam.exam_id,paper);
    assert.equal(exam.session.replace('-',''),file.slice(0,6));
    assert.equal(exam.level,file.slice(7,9));
    assert.equal(exam.questions.length,Object.keys(catalog[paper]).length);
    for(const q of questions.toReversed()){
      const source=listeningSource(q);
      if(!source){missing.push(q.id);continue;}
      count++;
      assert.equal(source.reference,q.media.audio);
      assert.equal('audio/'+paper+'/'+source.file,q.media.audio);
      const siblings=questions.filter(item=>item.media.audio===source.reference);
      const ask=siblings.length>1?siblings.indexOf(q)+1:undefined;
      const track=await loadListeningTrack(source);
      assert.equal(track.ask,ask,q.id);
      if(ask){
        if(ask===1)shared++;
        const markers=track.cues.filter(cue=>cue.ask===ask);
        // This incomplete draft jumps from the dialogue to the second question.
        if(paper==='202307n2'&&ask===1)assert.ok(track.incomplete&&!markers.length);
        else assert.ok(markers.length&&markers.every(cue=>cue.speakerLabel==='Q'),q.id);
      }
      if(seen.has(source.reference))continue;
      seen.add(source.reference);
      const rows=exam.subtitles.filter(r=>r.audio_file===source.file);
      const three=bilingual||track.section===4||(track.section===5&&exam.level==='N3');
      const expectedCount=ask||track.section<3?0:three?3:4;
      if(expectedCount)assert.equal(q.options.length,expectedCount,q.id);
      const numbered=track.cues.filter(c=>c.optionNumber!==undefined);
      assert.deepEqual(Array.from(numbered,c=>c.optionNumber),[1,2,3,4].slice(0,expectedCount),source.reference);
      options+=numbered.length;
      playable+=track.cues.length;
      const bodies=expectedCount?rows.filter(r=>r.type!=='option_number'):rows;
      assert.equal(track.cues.length,bodies.length,source.reference);
      totalCues+=rows.length;
      let next=0;
      for(const [i,cue] of track.cues.entries()){
        assert.ok((track.cues[i-1]?.end??0)<=cue.start&&cue.start<cue.end&&cue.end<=track.duration,q.id);
        assert.equal(cue.start,rows[next].start_ms/1000,q.id);
        if(rows[next]!==bodies[i])assert.ok(cue.optionNumber,q.id);
        next=rows.indexOf(bodies[i],next)+1;
        assert.equal(cue.end,bodies[i].end_ms/1000,q.id);
        assert.equal(cue.speaker,bodies[i].speaker,q.id);
        assert.equal(cue.zh,bodies[i].text_zh,q.id);
        assert.equal(cue.en,bodies[i].text_en,q.id);
        if(cue.optionNumber){
          assert.equal(bodies[i].type,'option',q.id);
          assert.doesNotMatch(cue.text,/^[.。]|^[1-4一二三四][.。]?$|^[1-4][.。]/u,q.id);
          assert.equal(cueIndexAt(track.cues,bodies[i].start_ms/1000),i,q.id);
        }
        assert.equal(cueIndexAt(track.cues,cue.start),i);
        assert.equal(sentenceSeek(track.cues,cue.start).index,i);
        assert.ok(cue.text.trim()&&cue.zh.trim()&&cue.speakerLabel.trim(),q.id);
        if(bilingual)assert.equal(cue.en,undefined,q.id);
        else assert.ok(cue.en.trim(),q.id);
      }
      assert.equal(next,rows.length,q.id);
    }
  }
  assert.deepEqual(missing.sort(),[
    'imported:201312:N4:4:160438049621662:95',
    'imported:201807:N1:4:4758:104','imported:201807:N1:4:4759:105','imported:201912:N2:4:993:82',
  ]);
  assert.deepEqual(Object.keys(catalog).sort(),[...papers].sort());
  assert.deepEqual([papers.size,count,seen.size,shared,totalCues,playable,options],[106,3233,3170,63,46219,40844,6030]);
});

test('listening cues follow the printed script without moving the audio or losing spoken options',async()=>{
  const {listeningSource,loadListeningTrack,cueIndexAt}=loadTs('src/data/listening-subtitles.ts');
  const {questions}=require('../src/data/imported-bank/questions/202207-N3-4.json');
  const spoon=questions.find(q=>q.sourceQuestionNumber===88);
  const track=await loadListeningTrack(listeningSource(spoon));
  const cue=track.cues[cueIndexAt(track.cues,10.27)];
  assert.deepEqual([cue.start,cue.end,cue.text],[10.27,12.2,'店員に何と言いますか。']);
  assert.ok(spoon.explanation.join('').includes(cue.text));
  assert.match(cue.zh,/店员/);
  assert.match(cue.en,/server/);
  assert.deepEqual(Array.from(track.cues.slice(-3),c=>c.optionNumber),[1,2,3]);
  assert.match(track.cues.at(-2).text,/お使いください/);
  const snack=await loadListeningTrack({reference:'audio/201112n1/16.mp3',file:'16.mp3'});
  assert.equal(snack.cues.find(c=>c.start===13.93).text,'飴、');
  const delivery=await loadListeningTrack({reference:'audio/202012n1/13.mp3',file:'13.mp3'});
  assert.ok(delivery.cues.some(c=>c.text.startsWith('スーパーなどが野菜')));
  const partial=await loadListeningTrack({reference:'audio/201212n1/9.mp3',file:'9.mp3'});
  assert.equal(partial.incomplete,true);
  assert.equal(partial.cues[0].start,64.13);
});

test('reviewed transcript corrections survive import at the original recording offsets',()=>{
  const repairs=require('./listening-transcript-repairs.json');
  for(const [key,changes] of Object.entries(repairs)){
    const [paper,file]=key.split('/');
    const exam=require(`../src/data/listening-subtitles/${paper}.json`);
    const rows=new Map(exam.subtitles.filter(r=>r.audio_file===file+'.mp3').map(r=>[r.start_ms,r]));
    assert.ok(rows.size,key);
    for(const [ms,changeset] of Object.entries(changes)){
      const cue=rows.get(Number(ms));
      if(changeset===null)assert.equal(cue,undefined,key+' '+ms);
      else for(const [field,value] of Object.entries(changeset))assert.equal(cue?.[field],value,key+' '+ms);
    }
  }
});

test('N4/N5 preserve local recording times, translation language and numbering around untimed recordings',async()=>{
  const {listeningSource,loadListeningTrack}=loadTs('src/data/listening-subtitles.ts');
  const {default:Transcript}=loadTs('src/components/listening-transcript.tsx');
  const n4=require('../src/data/imported-bank/questions/201312-N4-4.json').questions;
  assert.equal(listeningSource(n4[24]),null);
  assert.equal(listeningSource(n4[25]).file,'26.mp3');
  const n5=require('../src/data/imported-bank/questions/201007-N5-4.json').questions;
  const first=await loadListeningTrack(listeningSource(n5[0]));
  assert.deepEqual(Array.from(first.cues,c=>c.speakerLabel),['Q','女','男','女','男','女','Q']);
  assert.deepEqual([first.cues[1].start,first.cues[1].end],[17.22,20.84]);
  assert.equal(first.cues[1].text,'子供の靴下、ありますか。');
  assert.equal(first.cues[1].zh,'你们有给孩子穿的袜子吗？');
  const track=await loadListeningTrack(listeningSource(n5[18]));
  assert.equal(track.cues.at(-1).text,'3時です。');
  assert.equal(track.cues.at(-1).zh,'3点。');
  const html=renderToStaticMarkup(React.createElement(testLocale.Provider,{value:'en'},
    React.createElement(Transcript,{track,current:0,playing:false,continuous:true})));
  assert.equal(html.match(/lang="zh-CN"/g)?.length,track.cues.length);
  assert.doesNotMatch(html,/lang="en"/);
});

test('spoken answer numbers share a single playable, translatable row with the body, even when the last marker is missing',async()=>{
  const {default:Transcript}=loadTs('src/components/listening-transcript.tsx');
  const {loadListeningTrack,cueIndexAt,sentenceSeek}=loadTs('src/data/listening-subtitles.ts');
  const track=await loadListeningTrack({reference:'audio/201712n1/13.mp3',file:'13.mp3'});
  assert.deepEqual(Array.from(track.cues.slice(-4),c=>[c.optionNumber,c.start,c.end,c.text]),[
    [1,62.89,67.2,'古い民家を改築しないで保存する意義'],
    [2,70.17,73.12,'古い民家の住みやすさ'],
    [3,76.09,79.84,'古い民家を再利用するメリット'],
    [4,82.79,86.96,'古い民家を再生することの難しさ'],
  ]);
  for(const t of [62.89,63.22,64.27,67.19]){
    assert.equal(cueIndexAt(track.cues,t),8);
    assert.equal(sentenceSeek(track.cues,t).index,8);
  }
  const html=renderToStaticMarkup(React.createElement(Transcript,{track,current:11,playing:true,continuous:true}));
  const rows=html.split('<li ').slice(1);
  assert.equal(rows.length,12);
  for(const [i,row] of rows.slice(-4).entries()){
    assert.ok(row.includes(`class="listening-option-number">${i+1}</span>`));
    assert.ok(row.includes(`data-ja-lookup="">${track.cues[i+8].text}</span>`));
    assert.equal(row.match(/aria-label="显示本句译文"/g)?.length,1);
  }
});

test('answer numbers preserve numbers inside the original text and do not renumber follow-up sentences',async()=>{
  const {loadListeningTrack}=loadTs('src/data/listening-subtitles.ts');
  const track=(paper,file)=>loadListeningTrack({reference:'audio/'+paper+'/'+file,file});
  const model=await track('201312n2','29.mp3');
  assert.deepEqual(Array.from(model.cues.slice(-4),c=>c.text),['モデル1','モデル2','モデル3','モデル4']);
  const response=await track('202607n1','26.mp3');
  assert.deepEqual(Array.from(response.cues.slice(-4),c=>c.optionNumber),[1,2,undefined,3]);
  const dentist=await track('202407n2','12.mp3');
  assert.equal(dentist.incomplete,false);
  assert.deepEqual(Array.from(dentist.cues.slice(-4),c=>c.start),[45.26,50.805,56.075,62.445]);
});

test('revised tracks restore the festival and pen questions without reusing another transcript',async()=>{
  const {listeningSource,loadListeningTrack}=loadTs('src/data/listening-subtitles.ts');
  async function track(paper,number,file){
    const {questions}=require(`../src/data/imported-bank/questions/${paper}-4.json`);
    const source=listeningSource(questions.find(q=>q.sourceQuestionNumber===number));
    assert.equal(source.file,file);
    return loadListeningTrack(source);
  }
  const festival=await track('201207-N2',87,'12.mp3');
  const pen=await track('201512-N3',95,'21.mp3');
  const dinner=await track('201512-N3',98,'24.mp3');
  assert.deepEqual([festival,pen,dinner].map(t=>[t.number,t.duration,t.cues.length,t.draft]),
    [[1,84,11,false],[2,23,5,false],[5,26.201,5,false]]);
  assert.equal(festival.cues[2].speakerLabel,'播音员');
  const third=festival.cues.find(cue=>cue.optionNumber===3);
  assert.equal(third.text,'夏祭りの延期');
  assert.equal(third.start,74.67);
  assert.match(pen.cues[1].text,/ペンか何かない/);
  assert.equal(pen.cues[1].start,5.85);
  assert.equal(pen.cues.find(cue=>cue.optionNumber===1).text,'鉛筆ならあるけど。');
  assert.match(dinner.cues[1].text,/食事に誘って/);
  assert.equal(dinner.cues[1].start,6.02);
  const vacuum=await track('201207-N1',84,'14.mp3');
  assert.equal(vacuum.draft,true);
  assert.ok(vacuum.cues.some(cue=>cue.text.includes('掃除機')));
  assert.equal((await track('201512-N3',94,'20.mp3')).draft,true);
});

test('recording identity prevents mismatched subjects, years, tracks and mislabeled speakers',async()=>{
  const {listeningSource,loadListeningTrack}=loadTs('src/data/listening-subtitles.ts');
  const question=(paper,n)=>require('../src/data/imported-bank/questions/'+paper+'-4.json').questions.find(q=>q.sourceQuestionNumber===n);
  const q=question('201007-N2',100);
  assert.equal(listeningSource(q).file,'26.mp3');
  assert.equal(listeningSource(question('201007-N2',101)).file,'25.mp3');
  assert.equal(listeningSource({...q,category:'语法'}),null);
  assert.equal(listeningSource({...q,level:'N1'}),null);
  for(const audio of ['audio/201007n2/25.mp3','audio/201012n2/26.mp3','audio/../26.mp3','audio/201007n2/99.mp3']){
    assert.equal(listeningSource({...q,media:{audio}}),null);
  }
  await assert.rejects(loadListeningTrack({reference:q.media.audio,file:'25.mp3'}),/Unknown listening source/);
  const shared=listeningSource(question('202112-N2',101));
  assert.equal(shared.file,'29.mp3');
  assert.equal(shared.ask,2);
  const track=await loadListeningTrack(listeningSource(question('201907-N3',97)));
  assert.ok(track.draft);
  assert.deepEqual(Array.from(track.cues,c=>c.speakerLabel),['Q','男','男','男','女','女','女']);
  assert.equal(track.cues[1].en,'Kato,');
  const intro=await loadListeningTrack(listeningSource(require('../src/data/imported-bank/questions/202607-N2-4.json').questions.at(-1)));
  assert.equal(intro.cues.find(c=>c.speaker==='女电视播音员').speakerLabel,'播音员');
  assert.equal(intro.cues.find(c=>c.speaker==='女观众').speakerLabel,'女');
});

test('the transcript highlights one row and keeps keyboard playback, lookup and quiet translation controls without extra transport buttons',async()=>{
  const {default:Transcript}=loadTs('src/components/listening-transcript.tsx');
  const {listeningSource,loadListeningTrack}=loadTs('src/data/listening-subtitles.ts');
  const {questions}=require('../src/data/imported-bank/questions/202607-N1-4.json');
  const track=await loadListeningTrack(listeningSource(questions[0]));
  const html=renderToStaticMarkup(React.createElement(Transcript,{track,current:7,playing:true,continuous:true}));
  for(const marker of ['listening-speaker','data-ja-lookup','aria-label="显示本句译文"','aria-keyshortcuts="Enter Space"']){
    assert.equal(html.split(marker).length-1,track.cues.length,marker);
  }
  assert.doesNotMatch(html,/\d+:\d\d|listening-play-line|上一句|下一句|重听本句/);
  assert.match(html,/aria-pressed="true">连续播放/);
  assert.equal(html.match(/aria-current="true"/g)?.length,1);
  const active=html.split('<li ').find(row=>row.startsWith('aria-current="true"'));
  assert.match(active,/data-playing=""[^>]*>.*あ、はい。/);
  assert.equal(html.split('<ol ')[1].match(/<button /g)?.length,track.cues.length);
});

test('all 29 recordings use Q for narration, roles for monologues and numbering only for dialogue',async()=>{
  const {listeningSource,loadListeningTrack}=loadTs('src/data/listening-subtitles.ts');
  const {questions}=require('../src/data/imported-bank/questions/202607-N1-4.json');
  const narrators=new Set(['男报题员','女旁白','女提问员','男选项报号员','女选项报号员','女选项朗读者']);
  const roles={'男导游':'导游','男专家':'专家','男播音员':'播音员','女营养师':'营养师','女大学教师':'教师','男教师':'教师'};
  const numbered={'女店长1':'女1','女店长2':'女2'};
  const totals={narration:0,monologue:0,dialogue:0};
  const seen=new Set();
  for(const question of questions){
    const source=listeningSource(question);
    if(seen.has(source.file))continue;
    seen.add(source.file);
    const {cues}=await loadListeningTrack(source);
    for(const cue of cues){
      const expected=narrators.has(cue.speaker)?'Q':roles[cue.speaker]??numbered[cue.speaker]??cue.speaker[0];
      assert.equal(cue.speakerLabel,expected,question.id+' '+cue.speaker);
      totals[expected==='Q'?'narration':roles[cue.speaker]?'monologue':'dialogue']++;
    }
  }
  assert.equal(seen.size,29);
  assert.deepEqual(totals,{narration:101,monologue:42,dialogue:230});
});

test('a lecture before a dialogue keeps the teacher role and a multi-line reply keeps its speaker',async()=>{
  const {default:Transcript}=loadTs('src/components/listening-transcript.tsx');
  const {loadListeningTrack}=loadTs('src/data/listening-subtitles.ts');
  for(const [file,expected] of [
    ['2.mp3',['Q','Q','Q',...Array(5).fill('导游'),'Q']],
    ['26.mp3',['Q','男','女','女','女','女']],
    ['29.mp3',['Q',...Array(11).fill('教师'),'女','男','男','女','男','男','男','男','女','女','女','女','男','女','女','女','Q','Q','Q','Q']],
  ]){
    const track=await loadListeningTrack({reference:'audio/202607n1/'+file,file});
    const html=renderToStaticMarkup(React.createElement(Transcript,{track,current:3,playing:true,continuous:true}));
    const rows=html.split('<li ').slice(1);
    assert.deepEqual(rows.map(row=>row.match(/class="listening-speaker"[^>]*>([^<]*)</)?.[1]??null),expected);
    assert.deepEqual(rows.map(row=>row.match(/data-speaker="([^"]*)"/)?.[1]??null),expected);
    assert.equal(html.match(/aria-current="true"/g)?.length,1);
  }
});

test('every cue displays a localized speaker badge while preserving its styling key',async()=>{
  const {default:Transcript}=loadTs('src/components/listening-transcript.tsx');
  const {loadListeningTrack}=loadTs('src/data/listening-subtitles.ts');
  const {questions}=require('../src/data/listening-subtitles/202607n1.json');
  const labels={
    ja:{'教师':'先生','导游':'ガイド','专家':'専門家','播音员':'アナ','营养师':'栄養士'},
    en:{'教师':'Teacher','导游':'Guide','专家':'Expert','播音员':'Announcer','营养师':'Dietitian','男':'M','女':'F','女1':'F1','女2':'F2'},
  };
  for(const recording of questions){
    const track=await loadListeningTrack({reference:'audio/202607n1/'+recording.audio_file,file:recording.audio_file});
    for(const locale of ['zh','ja','en']){
      const html=renderToStaticMarkup(React.createElement(testLocale.Provider,{value:locale},
        React.createElement(Transcript,{track,current:0,playing:false,continuous:true})));
      const rows=html.split('<li ').slice(1);
      assert.equal(rows.length,track.cues.length);
      for(const [index,row] of rows.entries()){
        const key=track.cues[index].speakerLabel;
        assert.equal(row.match(/data-speaker="([^"]+)"/)?.[1],key);
        assert.equal(row.match(/class="listening-speaker"[^>]*>([^<]+)</)?.[1],labels[locale]?.[key]??key);
      }
    }
  }
});

test('all 30 questions retain source timing, speaker and translations when 430 rows form 373 playable sentences',async()=>{
  const {listeningSource,loadListeningTrack,cueIndexAt}=loadTs('src/data/listening-subtitles.ts');
  const {questions}=require('../src/data/imported-bank/questions/202607-N1-4.json');
  const exam=require('../src/data/listening-subtitles/202607n1.json');
  const tracks=new Map();
  assert.equal(questions.length,30);
  for(const question of questions){
    const source=listeningSource(question);
    assert.equal(source.reference,question.media.audio);
    const track=await loadListeningTrack(source);
    const raw=exam.subtitles.filter(row=>'audio/202607n1/'+row.audio_file===question.media.audio);
    const original=raw.filter(row=>row.type!=='option_number');
    assert.ok(track.cues.length>0);
    assert.equal(track.cues.length,original.length);
    for(const [index,cue] of track.cues.entries()){
      assert.ok(cue.start>=(track.cues[index-1]?.end ?? 0) && cue.start<cue.end && cue.end<=track.duration);
      const before=raw[raw.indexOf(original[index])-1];
      assert.equal(cue.start,(before?.type==='option_number'?before:original[index]).start_ms/1000);
      assert.equal(cue.end,original[index].end_ms/1000);
      assert.equal(cue.text,original[index].text);
      assert.equal(cue.speaker,original[index].speaker);
      assert.ok(cue.zh.trim() && cue.en.trim());
      assert.equal(cue.zh,original[index].text_zh);
      assert.equal(cue.en,original[index].text_en);
      assert.equal(cueIndexAt(track.cues,cue.start),index);
      assert.equal(cueIndexAt(track.cues,cue.end-0.001),index);
    }
    if(source.file==='29.mp3'){
      const ask=question.sourceQuestionNumber===95?1:2;
      assert.equal(track.ask,ask);
      assert.equal(track.cues.find(cue=>cue.ask===ask)?.text,`質問${ask}`);
    }else assert.equal(track.ask,undefined);
    tracks.set(source.file,track);
  }
  assert.equal(tracks.size,29);
  assert.equal(exam.subtitles.length,430);
  assert.equal([...tracks.values()].flatMap(track=>track.cues).length,373);
  const first=tracks.get('1.mp3').cues;
  assert.equal(cueIndexAt(first,0),0);
  assert.equal(cueIndexAt(first,24.969),6);
  assert.equal(first[cueIndexAt(first,24.97)].text,'あ、はい。');
});

test('seeking during the long prep pause keeps continuous playback in place and moves single playback forward',async()=>{
  const {listeningSource,loadListeningTrack,cueIndexAt,sentenceSeek}=loadTs('src/data/listening-subtitles.ts');
  const {questions}=require('../src/data/imported-bank/questions/202607-N1-4.json');
  const {cues}=await loadListeningTrack(listeningSource(questions[6]));
  const before=cueIndexAt(cues,35);
  assert.equal(cues[before].end,11.82);
  assert.equal(sentenceSeek(cues,35).index,before+1);
  assert.equal(sentenceSeek(cues,35).time,35.85);
  assert.equal(sentenceSeek(cues,36).time,36);
  assert.equal(sentenceSeek(cues,0).time,cues[0].start);
  assert.equal(sentenceSeek(cues,Infinity).time,cues.at(-1).end);
});

test('feedback and score UI show pending answer keys without red wrong-answer states or a fabricated zero score',async()=>{
  const question=convertListeningPractice(fixture()).questions[0];
  const component=loadTs('src/app/practice/question-answer.tsx');
  const html=renderToStaticMarkup(React.createElement(component.default,{question,selectedOptionId:'B',locked:true,revealAnswer:true,onSelect(){}}));
  assert.match(html,/参考答案待补充/);assert.doesNotMatch(html,/回答错误|回答正确|bg-rose-50/);
  const scoring=loadTs('src/lib/practice-scoring.ts'),report=loadTs('src/components/score-report.tsx');
  const result=scoring.calculatePracticeScore({level:'N1',questions:[question]},{[question.id]:'B'});
  const summary=renderToStaticMarkup(React.createElement(report.default,{result}));
  assert.match(summary,/未计分/);assert.doesNotMatch(summary,/得分 0\/60|待补充|待核对/);
  const {ResultScore}=loadTs('src/app/(study)/result-report.tsx');
  const modern=renderToStaticMarkup(React.createElement(ResultScore,{result,title:'N1'}));
  assert.match(modern,/未计分/);
  assert.doesNotMatch(modern,/得分 0\/60/);
  assert.match(modern,/<dt>答错<\/dt><dd>0<\/dd>/);
});

test('completed exam report separates blanks from mistakes and shows the elapsed time',()=>{
  const {calculatePracticeScore}=loadTs('src/lib/practice-scoring.ts');
  const {ResultScore}=loadTs('src/app/(study)/result-report.tsx');
  const questions=['a','b','c'].map(id=>({id,category:'听力',correctOptionId:'A'}));
  const result=calculatePracticeScore({level:'N1',questions},{a:'A',b:'B'});
  const html=renderToStaticMarkup(React.createElement(ResultScore,{
    title:'N1',result,exam:{timedOut:true,elapsedSeconds:3723},
  }));
  assert.match(html,/得分 20\/60/);
  assert.match(html,/<dt>正确率<\/dt><dd>33%<\/dd>/);
  for(const label of ['答对','答错','未答']) assert.ok(html.includes(`<dt>${label}</dt><dd>1</dd>`));
  assert.match(html,/1:02:03/);
  assert.match(html,/自动交卷/);
});

test('July 2026 listening reviews display every current answer even with null keys in a prior attempt',()=>{
  const {restorePracticePaper}=loadTs('src/lib/restore-practice-paper.ts');
  const {default:QuestionAnswer}=loadTs('src/app/practice/question-answer.tsx');
  for(const level of ['N1','N2']){
    const {questions}=require(`../src/data/imported-bank/questions/202607-${level}-4.json`);
    const paper={id:`imported-${level}-202607-listening`,source:'imported',level,year:'202607',questions};
    const saved={paperId:paper.id,source:paper.source,level,year:paper.year,type:'listening',mode:'practice',status:'completed',
      questions:questions.map(q=>({id:q.id,category:q.category,level,optionIds:q.options.map(o=>o.id),correctOptionId:null})),
      answers:Object.fromEntries(questions.map(q=>[q.id,{selectedOptionId:'B',submitted:true}]))};
    const reviewed=restorePracticePaper(paper,saved,'practice');
    assert.equal(reviewed.questions.length,30);
    for(const [i,question] of reviewed.questions.entries()){
      const html=renderToStaticMarkup(React.createElement(QuestionAnswer,{question,selectedOptionId:'B',locked:true,revealAnswer:true,onSelect(){}}));
      const label=question.options.find(option=>option.id===questions[i].correctOptionId).label;
      assert.ok(html.includes('正确答案：'+label),question.id);
      assert.doesNotMatch(html,/待补充|待核对|回答错误|回答正确/);
      if(level==='N1' && question.sourceQuestionNumber===67)assert.match(html,/你的选择：2 · 正确答案：3/);
    }
  }
});

test('an answer added later is visible only at review and does not regrade a saved choice',()=>{
  const question={...convertListeningPractice(fixture()).questions[0],reviewOptionId:'A'};
  const component=loadTs('src/app/practice/question-answer.tsx');
  const render=revealAnswer=>renderToStaticMarkup(React.createElement(component.default,{question,selectedOptionId:'B',locked:revealAnswer,revealAnswer,onSelect(){}}));
  assert.doesNotMatch(render(false),/正确答案|待补充|bg-emerald-50/);
  const review=render(true);
  assert.match(review,/未计分/);assert.match(review,/正确答案：1/);
  assert.doesNotMatch(review,/待补充|回答错误|回答正确|bg-rose-50/);
  const scoring=loadTs('src/lib/practice-scoring.ts');
  assert.equal(scoring.calculatePracticeScore({level:'N1',questions:[question]},{[question.id]:'B'}).gradedTotal,0);
});

test('reviewed production keys grade choices and display complete listening results',async()=>{
  const registry=JSON.parse(await fs.readFile(new URL('../src/data/listening-answer-review/entries.json',import.meta.url),'utf8'));
  const component=loadTs('src/app/practice/question-answer.tsx');
  const scoring=loadTs('src/lib/practice-scoring.ts'),report=loadTs('src/components/score-report.tsx');
  for(const name of new Set(registry.entries.map(row=>`${row.period}-${row.level}`))){
    const bank=JSON.parse(await fs.readFile(new URL(`../src/data/imported-bank/questions/${name}-4.json`,import.meta.url),'utf8'));
    const question=bank.questions.find(q=>q.correctOptionId!==null);
    for(const selectedOptionId of [question.correctOptionId,question.options.find(o=>o.id!==question.correctOptionId).id]){
      const html=renderToStaticMarkup(React.createElement(component.default,{question,selectedOptionId,locked:true,revealAnswer:true,onSelect(){}}));
      assert.match(html,selectedOptionId===question.correctOptionId?/回答正确/:/回答错误/);
      assert.match(html,/推导参考答案（非官方）/);
    }
    const answers=Object.fromEntries(bank.questions.map(q=>[q.id,q.correctOptionId]));
    const result=scoring.calculatePracticeScore(bank,answers);
    assert.equal(result.correct,bank.questions.length);assert.equal(result.gradedTotal,bank.questions.length);
    assert.equal(result.pendingAnswers,0);assert.equal(result.maxScore,60);
    const html=renderToStaticMarkup(React.createElement(report.default,{result}));
    assert.equal(result.score,60);assert.match(html,/得分 60\/60/);
  }
});

function fixture(){
  return {period:'202507',level:'N1',sourceFile:'source.json',checksum:'source-hash',questionCount:3,
    questions:[67,68,69].map((number,index)=>({id:`imported:202507:N1:4:${100+index}:${number}`,level:'N1',category:'听力',
      sourceObjectId:`question-${index}`,sourceParentId:index<2?'shared-parent':'next-parent',sourceIdentity:`source-${index}`,
      sourceQuestionNumber:number,instruction:'問題1 用紙の1から4',prompt:'',options:['A','B','C','D'].map((id,i)=>({id,label:String(i+1),text:String(i+1)})),explanation:['<p>听力原文</p>これは共有の音声です。']}))};
}

test('filename convention numbers parent recordings once and preserves source question IDs and missing answers',()=>{
  const source=fixture(),bank=convertListeningPractice(source);
  assert.deepEqual(bank.questions.map(q=>q.media.audio),['audio/202507n1/1.mp3','audio/202507n1/1.mp3','audio/202507n1/2.mp3']);
  assert.deepEqual(bank.questions.map(q=>q.id),source.questions.map(q=>q.id));
  assert.ok(bank.questions.every(q=>q.correctOptionId===null));
  assert.deepEqual(bank.questions[0].media.images,['pic/120250767.jpg']);
  assert.equal(bank.unavailable.length,0);
});

test('source audio and answer keys take priority; blank spoken options remain selectable without unnecessary images',()=>{
  const source=fixture();source.questions[0].media={audio:'audio/202507n1/original.mp3',images:[]};source.questions[0].correctOptionId='C';
  source.questions[1].instruction='問題4 用紙に何も印刷されていません。';source.questions[1].options.forEach(q=>q.text='<br>');
  const bank=convertListeningPractice(source);
  assert.equal(bank.questions[0].correctOptionId,'C');assert.equal(bank.questions[0].media.audio,'audio/202507n1/original.mp3');
  assert.deepEqual(bank.questions[1].media.images,[]);
  assert.ok(bank.questions[1].options.every(option=>option.text.includes('以音频为准')));
  source.questions[0].media.audio='audio/../bad.mp3';assert.throws(()=>convertListeningPractice(source),/audio path/);
});

test('illustrated N3 speech-response questions keep their picture path even when all three options are blank HTML',()=>{
  const source=fixture();source.questions[0].instruction='問題4 では、えを見ながら質問を聞いてください。';
  source.questions[0].options=source.questions[0].options.slice(0,3).map(option=>({...option,text:'<br>'}));
  const question=convertListeningPractice(source).questions[0];
  assert.deepEqual(question.media.images,['pic/120250767.jpg']);assert.equal(question.options.length,3);
});

test('numeric HTML entities in printed options still retain the required diagram path',()=>{
  const source=fixture();source.questions[0].options.forEach((option,index)=>option.text=index===3?'&#9315;':['①','②','③'][index]);
  const question=convertListeningPractice(source).questions[0];
  assert.deepEqual(question.media.images,['pic/120250767.jpg']);
});

test('all eight real exams expose 236 playable questions and 230 recording paths with six shared final recordings',async()=>{
  const drawer=loadTs('src/app/practice/article-questions.ts');
  const directory=new URL('../src/data/frequency-listening/',import.meta.url);
  const index=JSON.parse(await fs.readFile(new URL('index.json',directory),'utf8'));
  let count=0,recordings=0,shared=0;
  for(const group of index.groups){
    const source=JSON.parse(await fs.readFile(new URL(`exams/${group.file}`,directory),'utf8'));
    const bank=JSON.parse(await fs.readFile(new URL(`../src/data/imported-bank/questions/${group.period}-${group.level}-4.json`,import.meta.url),'utf8'));
    assert.equal(bank.questions.length,source.questionCount);assert.equal(bank.unavailable.length,0);
    const paths=new Map();
    for(const q of bank.questions){const audio=q.media.audio;paths.set(audio,(paths.get(audio)??0)+1);assert(q.prompt.length);assert(q.options.every(o=>o.text.replace(/<[^>]*>/g,'').trim()));}
    const ids=new Set(source.questions.map(q=>q.id));assert.ok(bank.questions.every(q=>ids.has(q.id)));
    if(group.level!=='N3'){
      assert.equal(bank.questions.at(-1).media.audio,bank.questions.at(-2).media.audio);assert(bank.questions.at(-1).media.audio.endsWith('/29.mp3'));
      assert.equal(drawer.usesArticleDrawer(bank.questions.at(-1),bank.questions),true);
      assert.equal(drawer.articleGroup(bank.questions,bank.questions.at(-1)).length,2);
    }
    count+=bank.questions.length;recordings+=paths.size;shared+=[...paths.values()].filter(n=>n===2).length;
  }
  assert.equal(count,236);assert.equal(recordings,230);assert.equal(shared,6);
});

test('reimports are idempotent and preserve subsequently supplied reference answer keys',async()=>{
  const temp=await fs.mkdtemp(path.join(os.tmpdir(),'jlpt-listening-practice-'));
  try{
    const sourceDirectory=path.join(temp,'source'),outputDirectory=path.join(temp,'bank');
    await fs.mkdir(path.join(sourceDirectory,'exams'),{recursive:true});await fs.mkdir(path.join(outputDirectory,'questions'),{recursive:true});
    await fs.writeFile(path.join(sourceDirectory,'index.json'),JSON.stringify({groups:[{file:'202507-N1.json',period:'202507',level:'N1'}]}));
    await fs.writeFile(path.join(sourceDirectory,'exams/202507-N1.json'),JSON.stringify(fixture()));
    await fs.writeFile(path.join(outputDirectory,'index.json'),JSON.stringify({groups:[],report:{sourceRecords:0,containers:0}}));
    const first=await importListeningPractice({sourceDirectory,outputDirectory});assert.equal(first.questions,3);
    const filename=path.join(outputDirectory,'questions/202507-N1-4.json');
    const before=await fs.readFile(filename,'utf8'),manifest=await fs.readFile(path.join(outputDirectory,'index.json'),'utf8');
    await importListeningPractice({sourceDirectory,outputDirectory});assert.equal(await fs.readFile(filename,'utf8'),before);assert.equal(await fs.readFile(path.join(outputDirectory,'index.json'),'utf8'),manifest);
    const bank=JSON.parse(before);bank.questions[0].correctOptionId='B';await fs.writeFile(filename,JSON.stringify(bank));
    const result=await importListeningPractice({sourceDirectory,outputDirectory});assert.equal(result.pendingAnswers,2);
    assert.equal(JSON.parse(await fs.readFile(filename,'utf8')).questions[0].correctOptionId,'B');
    const updated=fixture();updated.questions[0].correctOptionId='D';await fs.writeFile(path.join(sourceDirectory,'exams/202507-N1.json'),JSON.stringify(updated));
    await importListeningPractice({sourceDirectory,outputDirectory});assert.equal(JSON.parse(await fs.readFile(filename,'utf8')).questions[0].correctOptionId,'D');
  }finally{await fs.rm(temp,{recursive:true,force:true});}
});

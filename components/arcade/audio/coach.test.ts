import {existsSync} from "node:fs";
import {expect,it} from "vitest";
import lines from "../../../scripts/voice-lines.json";
import english from "../../../scripts/voice-lines.en.json";
import {clip,counts,topicFor,type Topic} from "./coach";

it("keeps ordinary hands quiet in important mode",()=>{
  expect(topicFor("off","all_in",.8,null,"turn",true,false)).toBeNull();
  expect(topicFor("important","check",.5,null,"flop",false,false)).toBeNull();
  expect(topicFor("important","fold",.22,.25,"flop",false,false)).toBe("price");
  expect(topicFor("important","call",.6,.2,"turn",true,false)).toBe("risk");
});

it("matches the advice to the action and pot odds",()=>{
  expect(topicFor("all","call",.45,.3,"turn",false,false)).toBe("odds");
  expect(topicFor("all","check",.2,null,"flop",false,false)).toBe("free");
  expect(topicFor("all","raise_big",.8,null,"river",false,true)).toBe("bet");
  expect(topicFor("all","raise_big",.8,.4,"river",false,false)).toBe("raise");
});

it("ships the same topics and variants in English and Russian",()=>{
  expect(Object.keys(english).sort()).toEqual(Object.keys(lines).sort());
  for(const [topic,phrases] of Object.entries(english)){
    expect(phrases).toHaveLength(lines[topic as keyof typeof lines].length);
    phrases.forEach((text,index)=>{
      expect(text).toMatch(/[a-z]/i);
      expect(existsSync(`public/voice/en/${topic}-${index}.mp3`)).toBe(true);
    });
  }
});

it("ships every clip and avoids consecutive repeats",()=>{
  for(const topic of Object.keys(counts) as Topic[]){
    expect(lines[topic]).toHaveLength(counts[topic]);
    expect(clip(topic)).not.toBe(clip(topic));
  }
  for(const [topic,phrases] of Object.entries(lines)){
    phrases.forEach((phrase,index)=>{
      expect(phrase).not.toMatch(/мой совет/i);
      expect(existsSync(`public/voice/${topic}-${index}.mp3`)).toBe(true);
    });
  }
});

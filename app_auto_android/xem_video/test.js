const cleanXPath = //android.widget.TextView[starts-with(@resource-id, 'com.ss.android.ugc.trill:id/')];
const stepPattern = /^\/\/([a-zA-Z0-9_.*$]+)(?:\[(.+)\])?$/;
const match = cleanXPath.match(stepPattern);
console.log('match:', match[0]);
console.log('group 1:', match[1]);
console.log('group 2:', match[2]);

const p = match[2];
const startsWithMatch = p.match(/starts-with\s*\(\s*@([a-zA-Z0-9_-]+)\s*,\s*['"](.*?)['"]\s*\)/i);
console.log('startsWithMatch:', startsWithMatch[0]);
console.log('starts group 1:', startsWithMatch[1]);
console.log('starts group 2:', startsWithMatch[2]);

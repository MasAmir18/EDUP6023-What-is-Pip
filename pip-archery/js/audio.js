export class Audio {
  constructor(settings){this.settings=settings;this.bar=0;}
  start(){
    if(!this.context){
      const Context=window.AudioContext||window.webkitAudioContext;
      if(!Context)return;
      this.context=new Context();
      this.loop=setInterval(()=>this.music(),520);
    }
    this.context.resume().catch(()=>{});
  }
  tone(freq,duration,volume,type='sine',delay=0,end=freq){
    if(!this.context||this.context.state!=='running'||volume<=0)return;
    const c=this.context,o=c.createOscillator(),g=c.createGain(),start=c.currentTime+delay;
    o.type=type;o.frequency.setValueAtTime(freq,start);o.frequency.exponentialRampToValueAtTime(end,start+duration);
    g.gain.setValueAtTime(.001,start);g.gain.linearRampToValueAtTime(volume,start+.013);g.gain.exponentialRampToValueAtTime(.001,start+duration);
    o.connect(g);g.connect(c.destination);o.start(start);o.stop(start+duration+.01);
  }
  music(){
    if(document.hidden)return;
    const vol=this.settings.music*.084;
    const melody=[261.63,329.63,392,440,392,329.63,293.66,349.23,392,523.25,440,392,329.63,293.66,261.63,196];
    const note=melody[this.bar%melody.length];
    this.tone(note,.22,vol,'sine');
    this.tone(note*2,.12,vol*.28,'sine',.018);
    if(this.bar%4===0)this.tone(note/2,.43,vol*.47,'triangle');
    this.bar++;
  }
  cue(key){
    const val=this.settings.effects*.13;
    switch(key){
      case 'draw':this.tone(118,.22,val*.38,'triangle',0,166);break;
      case 'release':this.tone(350,.15,val*.62,'triangle',0,115);break;
      case 'miss':this.tone(107,.18,val*.53,'sine',0,68);break;
      case 'wrong':this.tone(220,.23,val*.7,'triangle',0,165);break;
      case 'correct':[440,554.37,659.25].forEach((n,i)=>this.tone(n,.22,val*.55,'sine',i*.069));break;
      case 'victory':[392,523.25,659.25,784,1046.5].forEach((n,i)=>this.tone(n,.52,val*.45,'triangle',i*.115));break;
      case 'impact':this.tone(164,.13,val*.67,'triangle',0,82);break;
    }
  }
  say(line){
    if(!this.settings.voice||!window.speechSynthesis||!window.SpeechSynthesisUtterance)return;
    speechSynthesis.cancel();const cue=new SpeechSynthesisUtterance(line);cue.lang='en';cue.rate=.88;speechSynthesis.speak(cue);
  }
}

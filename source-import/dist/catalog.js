export const categories=[
 {id:'lottery',title:'Lottery',art:'wingo',icon:'sparkles',description:'Numbers, colours & quick rounds'},
 {id:'original',title:'Original',art:'motorace',icon:'play',description:'Original arcade collection'},
 {id:'slots',title:'Slots',art:'fived',icon:'grid',description:'Reels & themed adventures'},
 {id:'sports',title:'Sports',art:null,icon:'ball',description:'Sports collection'},
 {id:'popular',title:'Popular',art:'k3',icon:'star',description:'Your most-played practice games'},
 {id:'casino',title:'Casino',art:null,icon:'diamond',description:'Table-game collection'},
 {id:'rummy',title:'Rummy',art:null,icon:'cards',description:'Card-game collection'},
 {id:'fishing',title:'Fishing',art:null,icon:'fish',description:'Underwater game collection'}
];
export const games=[
 {id:'wingo',title:'Win Go',category:'lottery',art:'wingo',description:'Pick a colour or number. Watch the round unfold.',durations:[30,60,180,300],label:'COLOUR & NUMBER',accent:'#16805a'},
 {id:'fived',title:'5D',category:'lottery',art:'fived',description:'Five positions. A new combination every round.',durations:[60,180,300,600],label:'FIVE DIGITS',accent:'#9c477c'},
 {id:'k3',title:'K3',category:'lottery',art:'k3',description:'Three dice. Choose a sum, size or parity.',durations:[60,180,300,600],label:'THREE DICE',accent:'#24754f'},
 {id:'trx',title:'Trx Win Go',category:'lottery',art:'trx',description:'An independent number-round practice game.',durations:[60,180,300,600],label:'NUMBER ORBIT',accent:'#22778c'},
 {id:'motorace',title:'MotoRace',category:'lottery',art:'motorace',description:'Five lanes. Follow the race to the finish.',durations:[60],label:'RACE DAY',accent:'#b36437'}
];
export const durationLabel=s=>s<60?`${s}s`:`${s/60}Min`;

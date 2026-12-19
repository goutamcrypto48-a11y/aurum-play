// Tree-shake the vanilla icon pack. Keep optional UI effects out of gameplay logic.
import {gsap} from 'gsap';
import {Howler} from 'howler/dist/howler.core.min.js';
import confetti from 'canvas-confetti';
import {createElement,ChevronLeft,RotateCcw,CircleHelp,Volume2,VolumeX,Trophy,History,LayoutGrid,Clock3,Gamepad2,ChartNoAxesCombined,Check,Play,Pause} from 'lucide';
const icons={ChevronLeft,RotateCcw,CircleHelp,Volume2,VolumeX,Trophy,History,LayoutGrid,Clock3,Gamepad2,ChartNoAxesCombined,Check,Play,Pause};
globalThis.aurumKit=Object.freeze({gsap,Howler,confetti,icon(name){
  const icon=createElement(icons[name]);
  icon.setAttribute('aria-hidden','true');
  icon.setAttribute('class','ui-icon');
  return icon;
}});

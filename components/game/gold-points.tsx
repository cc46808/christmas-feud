// Original block figures in a 76 × 100 grid. Fixed outlines keep the bevel and
// the gold edge aligned even on TVs with a very limited set of installed fonts.
const figures: Record<string, string> = {
  "+": "M20 25H38V45H58V64H38V84H20V64H0V45H20Z",
  "0": "M38 0C11 0 0 16 0 50S11 100 38 100 76 84 76 50 65 0 38 0ZM38 21C48 21 49 32 49 50S48 79 38 79 27 68 27 50 28 21 38 21Z",
  "1": "M9 20Q27 15 33 2H55V77H71V98H9V77H28V33L9 40Z",
  "2": "M1 32C2 11 16 0 39 0Q75 0 75 30C75 53 53 60 32 77H75V98H1V81C1 62 25 54 42 39Q49 34 49 28C49 17 28 15 27 34Z",
  "3": "M1 27C4 7 20 0 39 0Q74 0 74 27Q74 41 60 48Q76 53 76 70C76 91 59 100 38 100C16 100 3 91 0 72L25 68C26 76 31 80 38 80Q50 80 50 69Q50 58 35 58H25V40H35Q48 40 48 30Q48 20 38 20Q28 20 26 31Z",
  "4": "M0 60L39 2H66V59H76V80H66V98H41V80H0ZM22 59H42V27Z",
  "5": "M8 2H72V23H29L27 39Q34 34 46 34Q76 34 76 65C76 88 60 100 38 100C15 100 4 91 0 74L25 69C28 78 32 80 38 80Q50 80 50 66Q50 53 38 53Q29 53 25 60L2 56Z",
  "6": "M74 26L50 29C47 15 26 15 26 42Q34 34 48 34Q76 34 76 65C76 87 60 100 39 100C10 100 0 81 0 52C0 16 14 0 41 0Q69 0 74 26ZM38 53C22 53 22 80 38 80S54 53 38 53Z",
  "7": "M1 2H75V22Q42 58 40 98H12Q15 57 48 24H1Z",
  "8": "M38 0Q73 0 73 27Q73 41 60 47Q76 53 76 71Q76 100 38 100Q0 100 0 71Q0 53 16 47Q3 41 3 27Q3 0 38 0ZM38 18C23 18 23 39 38 39S53 18 38 18ZM38 57C21 57 21 81 38 81S55 57 38 57Z",
  "9": "M2 74L26 71C29 85 50 85 50 58Q42 66 28 66Q0 66 0 35C0 13 16 0 37 0C66 0 76 19 76 48C76 84 62 100 35 100Q7 100 2 74ZM38 47C54 47 54 20 38 20S22 47 38 47Z"
};

export default function GoldPoints({points}:{points:number}) {
  const text="+"+points;
  const width=58+(text.length-1)*85+22;
  return <svg viewBox={`-11 -9 ${width} 132`} className="award-gold" aria-hidden="true"
    style={{width:`min(82vw, ${width*0.29}vh)`}} strokeLinejoin="round">
    <defs>
      <g id="award-figures" fillRule="evenodd">
        {[...text].map((digit,i)=><path key={i} d={figures[digit]} transform={`translate(${i?67+(i-1)*85:0})`}/>)}
      </g>
      <linearGradient id="award-face" x2="0%" y2="100%">
        <stop stopColor="#fffffc"/><stop offset=".13" stopColor="#fff8b6"/>
        <stop offset=".44" stopColor="#ffcf43"/><stop offset=".55" stopColor="#ffb214"/>
        <stop offset=".82" stopColor="#ffda49"/><stop offset="1" stopColor="#fff6a0"/>
      </linearGradient>
      <linearGradient id="award-edge" x2="0%" y2="100%">
        <stop stopColor="#fffbe0"/><stop offset=".22" stopColor="#ffde73"/>
        <stop offset=".52" stopColor="#e99111"/><stop offset="1" stopColor="#bb5309"/>
      </linearGradient>
    </defs>
    <use href="#award-figures" y="13" fill="#521412" stroke="#491331" strokeWidth="9"/>
    {["#8a280c","#b53704","#d96003","#ff9410"].map((color,i)=>
      <use key={i} href="#award-figures" y={11-i*2.8} fill={color} stroke={color} strokeWidth="6"/>)}
    <use href="#award-figures" fill="url(#award-face)" stroke="#fff5c3" strokeWidth="5"/>
    <use href="#award-figures" y="1" fill="url(#award-face)" stroke="url(#award-edge)" strokeWidth="3"/>
    <use href="#award-figures" fill="url(#award-face)" stroke="#fff9ce" strokeWidth=".8"/>
  </svg>;
}

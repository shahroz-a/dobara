import { useEffect, useState } from 'react'

/** One word, as you'd hear it in six places. */
const PLACES = [
  ['Bengaluru', 'kn', 'ನೀರು', 'neeru'],
  ['Pune', 'mr', 'पाणी', 'paani'],
  ['Chennai', 'ta', 'தண்ணீர்', 'thanneer'],
  ['Kolkata', 'bn', 'জল', 'jol'],
  ['Hyderabad', 'te', 'నీళ్ళు', 'neellu'],
  ['Kochi', 'ml', 'വെള്ളം', 'vellam'],
]
const BARS = [10, 26, 52, 34, 64, 40, 74, 46, 58, 30, 44, 20, 12]

/** Someone says a word. It arrives as sound, then you can read it, then you know it. */
export function Speaking() {
  const [i, setI] = useState(0)
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const t = setInterval(() => setI((n) => (n + 1) % PLACES.length), 3600)
    return () => clearInterval(t)
  }, [])
  const [place, lang, script, roman] = PLACES[i]
  return (
    <div className="speaking" role="img" aria-label="Someone says the word for water in one Indian language after another, and its meaning appears.">
      <svg key={`h${i}`} viewBox="0 0 190 230" aria-hidden="true">
        <circle cx="38" cy="62" r="20" />
        <path d={HEAD} />
        <path className="jaw" d={JAW} />
        <path className="lines-in" d={LINES} />
      </svg>
      <svg key={`b${i}`} className="sound" viewBox="0 0 126 80" aria-hidden="true">
        {BARS.map((h, n) => <rect key={n} x={n * 10} y={40 - h / 2} width="4" height={h} rx="2" style={{ animationDelay: `${n * 55}ms` }} />)}
      </svg>
      <p key={i}>
        <span className="there" lang={lang}>{script}</span>
        <span className="roman">{roman}, water</span>
        <span className="note">{place}</span>
      </p>
    </div>
  )
}

const HEAD = 'M14 230C16 204 32 192 54 185C63 181 66 173 65 162C44 150 33 128 36 101C40 66 67 45 99 46C129 47 146 66 147 90C147 97 149 102 153 109L162 123C164 127 162 130 156 131L154 132C154 136 155 138 157 140C158 142 156 144 153 144L120 145L118 176C119 183 124 187 134 191C154 198 166 210 168 230Z'
const JAW = 'M112 140L153 146C156 147 156 150 153 152C151 154 151 156 152 159C154 170 148 177 137 178C128 179 121 178 116 178L98 172Z'
/** Hairline, eye and ear. */
const LINES = 'M139 68C128 88 110 88 100 98M126 101C130 105 135 105 139 101M86 126C78 126 74 119 76 112C78 105 88 105 90 112C91 117 86 117 85 121'

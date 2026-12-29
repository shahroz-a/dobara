const icon = (d: string, fill = true) => ({ size = 24 }: { size?: number }) => (
  <svg className="icon" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...(fill ? { fill: 'currentColor' } : { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const })}><path d={d} /></svg>
)
export const Play = icon('M7 4.6c0-.9 1-1.5 1.8-1l11 6.9c.8.5.8 1.6 0 2l-11 7c-.8.5-1.8 0-1.8-1V4.6Z')
export const Pause = icon('M7 4h2.5c.6 0 1 .4 1 1v14c0 .6-.4 1-1 1H7c-.6 0-1-.4-1-1V5c0-.6.4-1 1-1Zm7.500 0H17c.6 0 1 .4 1 1v14c0 .6-.4 1-1 1h-2.500c-.6 0-1-.4-1-1V5c0-.6.4-1 1-1Z')
export const Back = icon('M15 4.500 7.500 12l7.500 7.500', false)
export const Next = icon('m9 5 7 7-7 7', false)
export const Arrow = icon('m9 4.500 7.500 7.500L9 19.500', false)
export const Close = icon('M6 6l12 12M18 6 6 18', false)
export const Down = icon('m5 9 7 7 7-7', false)
export const Mic = icon('M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3ZM5.500 11a6.500 6.500 0 0 0 13 0M12 17.500V21', false)
export const LinkedIn = icon('M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z')
export const X = icon('M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.600-9.830L0 1.154h7.594l5.243 6.932ZM17.610 20.644h2.039L6.486 3.240H4.298Z')

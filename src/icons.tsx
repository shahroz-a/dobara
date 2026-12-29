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
